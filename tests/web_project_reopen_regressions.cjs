// Reopen and duplicate names (2026-12-20): a finished project takes new work only after one explicit step.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
function setup(projects,answer){
 const calls=[],asked=[],select={options:[],value:'',append(o){this.options.push(o);}};
 const c=vm.createContext({el:(tag,cls,text)=>({tag,text,children:[],append(...n){this.children.push(...n);}}),option:(text,value)=>({text,value}),
  projectList:()=>projects,state:{},date:v=>v.slice(0,10),syncProjects:()=>calls.push('sync'),lastProjects:'x',workspaceSection:'work',
  ask:async(text,options)=>{asked.push([text,options]);return answer;},api:async(path,body)=>{calls.push([path,body]);return {projects:{projects}};},
  $:id=>id==='workspace-project'?select:{onclick:async()=>calls.push('open')}});
 vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('async function sameNameProject(','async function createProject('),c);
 return {c,calls,asked,select};
}
(async()=>{
 const done={id:'d',name:'Labels',lifecycle:'completed',lifecycle_at:'2026-12-19'};
 let t=setup([done],true);
 assert.equal(await t.c.sameNameProject({name:' labels '}),true,'the same name with other case and spaces is the same project');
 assert.match(t.asked[0][0],/A project with this name already exists\.\n\nLabels · Completed\nCompleted since 2026-12-19/);
 assert.deepEqual(JSON.parse(JSON.stringify(t.asked[0][1])),{ok:'Reopen project',extra:'Open project',cancel:'Cancel'});
 assert.deepEqual(JSON.parse(JSON.stringify(t.calls[0])),['/api/projects/change',{kind:'projects',id:'d',action:'lifecycle',value:'active'}],'Reopen makes it Active');
 assert.equal(t.select.value,'d');assert.equal(t.calls.at(-1),'open');
 t=setup([done],'extra');await t.c.sameNameProject({name:'Labels'});
 assert.deepEqual(t.calls,['open'],'Open project changes nothing');
 t=setup([done],false);await t.c.sameNameProject({name:'Labels'});assert.deepEqual(t.calls,[],'Cancel does nothing');
 t=setup([{id:'x',name:'Old',archived:true,lifecycle:'completed',lifecycle_at:'2026-01-01'}],true);await t.c.sameNameProject({name:'old'});
 assert.equal(t.asked[0][1].ok,'Restore project');assert.deepEqual(JSON.parse(JSON.stringify(t.calls[0][1])),{kind:'projects',id:'x',action:'restore'},'an archived project is restored first');
 t=setup([{id:'a',name:'Live'}],true);assert.equal(await t.c.sameNameProject({name:'live'}),false,'an active project with the name is not asked about');assert.equal(t.asked.length,0);
 // Reopen in the project and the completion warning.
 assert(app.includes("box.append(actionBtn('primary small-action project-reopen',project.lifecycle==='on_hold'?'Resume project':'Reopen project'"));
 assert(app.includes("box.append(el('span','hint','Restore the project before you reopen it.'))"));
 assert(app.includes("'\\n\\nAfter this, the project takes no new work until you reopen it.'"));
 assert(app.includes("async function createProject(){const spec=await askProject();if(!spec)return null;if(await sameNameProject(spec))return null;"));
 assert(app.includes("$('scope-project-history').hidden=!projectList().some(p=>p.id!==d.project_id&&!projectTakes(p,'meeting')&&projectTakes(p,'meeting',d.started_at||d.created));"),'the scope dialog explains a correction');
 // PR 5: a finished project shows its final stage, not health; Focus suggests none of its tasks.
 assert(app.includes("'. Atlanta no longer checks dates, milestones and risks.'"));
 assert(app.includes("if(!ended&&health&&project.health.state!=='no_plan')"));
 assert(app.includes("!(AtlantaTasks.finished&&AtlantaTasks.finished(i,projectList()))"));
 // PR 6: an archived project shows no settings to change, and its stage is read-only.
 assert(app.includes("'This project is archived. Restore it to change its settings or its stage.'"));
 assert(app.includes("stage.value=project.lifecycle||'active';stage.disabled=!!project.archived;"));
 assert(app.includes("...(project.archived?[el('p','hint','Restore the project in Projects to change it.')]:[goalBlock(project),namesBlock(project)])"));
 console.log('Project reopen PASS: duplicate names open, reopen or restore; Reopen and the completion warning.');
})().catch(e=>{console.error(e);process.exit(1);});
