// Reopen and duplicate names (2026-12-20): a finished project takes new work only after one explicit step.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
function setup(projects,answer){
 const calls=[],asked=[],select={options:[],value:'',append(o){this.options.push(o);}};
 const c=vm.createContext({el:(tag,cls,text)=>({tag,text,children:[],append(...n){this.children.push(...n);}}),option:(text,value)=>({text,value}),
  projectList:()=>projects,state:{},date:v=>v.slice(0,10),syncProjects:()=>calls.push('sync'),lastProjects:'x',workspaceSection:'work',
  ask:async(text,options)=>{asked.push([text,options]);return answer;},api:async(path,body)=>{calls.push([path,body]);return {projects:{projects}};},
  $:id=>id==='workspace-project'?select:id==='project-dialog'?{close:()=>calls.push('close')}:{onclick:async()=>calls.push('open')}});
 vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('async function sameNameProject(','async function createProject('),c);
 return {c,calls,asked,select};
}
(async()=>{
 const done={id:'d',name:'Labels',lifecycle:'completed',lifecycle_at:'2026-12-19'};
 let t=setup([done],true);
 assert.equal(await t.c.sameNameProject({name:' labels '}),'left','the same name with other case and spaces is the same project');
 assert.match(t.asked[0][0],/A project with this name already exists\.\n\nLabels · Completed\nCompleted since 2026-12-19\n\nYour entries are not saved\./);
 assert.deepEqual(JSON.parse(JSON.stringify(t.asked[0][1])),{ok:'Reopen project',extra:'Open existing project',cancel:'Continue editing'});
 assert.equal(t.calls[0],'close','the draft closes only when the person leaves it');assert.deepEqual(JSON.parse(JSON.stringify(t.calls[1])),['/api/projects/change',{kind:'projects',id:'d',action:'lifecycle',value:'active'}],'Reopen makes it Active');
 assert.equal(t.select.value,'d');assert.equal(t.calls.at(-1),'open');
 t=setup([done],'extra');await t.c.sameNameProject({name:'Labels'});
 assert.deepEqual(t.calls,['close','open'],'Open existing project changes nothing');
 t=setup([done],false);assert.equal(await t.c.sameNameProject({name:'Labels'}),'keep');assert.deepEqual(t.calls,[],'Continue editing keeps the draft');
 t=setup([{id:'x',name:'Old',archived:true,lifecycle:'completed',lifecycle_at:'2026-01-01'}],true);await t.c.sameNameProject({name:'old'});
 assert.equal(t.asked[0][1].ok,'Restore project');assert.deepEqual(JSON.parse(JSON.stringify(t.calls[1][1])),{kind:'projects',id:'x',action:'restore'},'an archived project is restored first');
 // An active project with the name (2026-12-20): Open existing project or Continue editing; nothing is saved or changed.
 t=setup([{id:'a',name:'Live'}],false);assert.equal(await t.c.sameNameProject({name:'live'}),'keep');assert.deepEqual(JSON.parse(JSON.stringify(t.asked[0][1])),{ok:'Open existing project',cancel:'Continue editing'});assert.deepEqual(t.calls,[]);
 t=setup([{id:'a',name:'Live'}],true);assert.equal(await t.c.sameNameProject({name:'live'}),'left');assert.deepEqual(t.calls,['close','open'],'opening an active project changes no stage');
 t=setup([{id:'a',name:'Live'}],true);assert.equal(await t.c.sameNameProject({name:'Other'}),'none');assert.equal(t.asked.length,0);
 // Reopen in the project and the completion warning.
 assert(app.includes("completed:[['active','Reopen project…']],cancelled:[['active','Reopen project…']]"),'Reopen is a ⋯ menu action');
 assert(app.includes("if(project.archived)add(el('p','hint','Restore the project to change it or its stage.'));"));
 assert(app.includes("'\\n\\nAfter this, the project takes no new work until you reopen it.'"));
 assert(app.includes("async function createProject(){return askProject(null,async values=>{if(await sameNameProject(values)!=='none')return false;"));
 assert(app.includes("$('scope-project-history').hidden=!projectList().some(p=>p.id!==d.project_id&&!projectTakes(p,'meeting')&&projectTakes(p,'meeting',d.started_at||d.created));"),'the scope dialog explains a correction');
 // PR 5: a finished project shows its final stage, not health; Focus suggests none of its tasks.
 assert(app.includes("'. Atlanta no longer checks dates, milestones and risks.'"));
 assert(app.includes("if(!ended&&health&&project.health.state!=='no_plan')"));
 assert(app.includes("!(AtlantaTasks.finished&&AtlantaTasks.finished(i,projectList()))"));
 // PR 6: an archived project shows no settings to change, and its stage is read-only.
 assert(app.includes("action(project.archived?'Restore project':'Archive project…',()=>archiveProject(project))"),'Restore is in the ⋯ menu');
 assert.doesNotMatch(app,/aria-label','Project stage'/,'the Stage list is gone (2026-12-20)');
 assert(app.includes("box.append(projectRow(project),"),'Settings → Projects is a directory that opens each project in Projects (2026-12-20)');
 console.log('Project reopen PASS: duplicate names open, reopen or restore; Reopen and the completion warning.');
})().catch(e=>{console.error(e);process.exit(1);});
