// One project editor (2026-12-20): New project and Edit project share one dialog. Only the name is required.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const dialog=html.match(/<dialog id="project-dialog"[\s\S]*?<\/dialog>/)[0];
for(const id of ['project-repos','project-repos-field','project-repos-known','project-name','project-stage','project-color','project-goal','project-owner','project-start','project-target','project-names','project-matching','project-error'])assert(dialog.includes('id="'+id+'"'),id);
assert.match(dialog,/<input id="project-name" maxlength="80"[^>]*required>/);assert.match(dialog,/id="project-goal" maxlength="500"/);
assert(dialog.includes('The goal goes with the project name when the AI matches work to projects.'),'the hint says where the goal goes');
assert.match(dialog,/<select id="project-stage"><option value="active">Active<\/option><option value="planning">Planning<\/option><\/select>/,'a new project starts as Active or Planning');
(async()=>{
 const nodes={};const node=id=>nodes[id]??={id,value:'',hidden:false,open:false,textContent:'',children:[],replaceChildren(...n){this.children=n;},append(...n){this.children.push(...n);},focus(){},reportValidity(){}};
 const dialogNode=node('project-dialog');dialogNode.showModal=()=>{dialogNode.isOpen=true;};dialogNode.close=value=>{dialogNode.returnValue=value;dialogNode.isOpen=false;dialogNode.onclose();};
 const calls=[];
 const c=vm.createContext({$:node,state:{people:[{id:'p1',name:'Ana'}]},projectList:()=>[],PROJECT_PALETTE:['#111111'],option:(t,v)=>({t,v}),personOptions:people=>people.map(p=>({t:p.name,v:p.id})),
  validDates:()=>true,URL,AtlantaUX:require('../web/ux.js'),dateTime:v=>v,workspaceData:null,ask:async()=>true,setTimeout,el:(tag,cls,text)=>({tag,className:cls,textContent:text??'',value:'',children:[],append(...n){this.children.push(...n);},setAttribute(){},remove(){}}),btn:(cls,text,run)=>({text,onclick:run,setAttribute(){}}),perform:async fn=>fn(),api:async(path,body)=>{calls.push([path,body??null]);return path==='/api/github/repos/status'?{repositories:[{full_name:'org/print'}]}:{projects:{projects:[]}};},syncProjects(){},lastProjects:'',toast(){}});
 vm.runInContext(slice('// One project editor (2026-12-20)','// A name in use never makes')+slice('async function createProject(','\n'),c);
 // New project: empty fields, the stage choice, and every field returned.
 let done=c.askProject(null,async values=>values);
 assert.equal(nodes['project-dialog-title'].textContent,'New project');assert.equal(nodes['project-ok'].textContent,'Create project');assert.equal(nodes['project-stage-field'].hidden,false);
 assert.equal(nodes['project-name'].value,'');assert.equal(nodes['project-color'].value,'#111111');assert.equal(nodes['project-owner'].children.length,2);
 nodes['project-form'].onsubmit({preventDefault(){}});assert.equal(dialogNode.isOpen,true,'without a name the dialog stays open');
 Object.assign(nodes['project-name'],{value:' Garden '});nodes['project-goal'].value='Grow food';nodes['project-owner'].value='p1';nodes['project-start'].value='2026-03-01';nodes['project-names'].value='Beds, , Veg';nodes['project-stage'].value='planning';
 nodes['project-form'].onsubmit({preventDefault(){}});await new Promise(setImmediate);
 assert.deepEqual(JSON.parse(JSON.stringify(await done)),{kind:'delivery',description:'',short_code:'',links:[],repositories:[],name:'Garden',color:'#111111',goal:'Grow food',owner_person_id:'p1',start_date:'2026-03-01',target_date:null,other_names:['Beds','Veg'],lifecycle:'planning'});
 // Repositories (2026-12-20): pasted addresses become owner/name; a wrong one keeps the dialog open with the reason.
 assert.deepEqual(['org/print','https://github.com/org/print.git','git@github.com:org/print.git','https://www.github.com/org/print/'].map(c.repoFromInput),['org/print','org/print','org/print','org/print']);
 assert.deepEqual(['https://gitlab.com/org/print','https://github.com/org/print/issues','org','org/..'].map(c.repoFromInput),['','','','']);
 done=c.askProject(null,async values=>values);assert.equal(nodes['project-repos-field'].hidden,false);
 nodes['project-name'].value='Print';nodes['project-names'].value='';nodes['project-repos'].value='https://github.com/org/print.git, gitlab.com/x/y';nodes['project-form'].onsubmit({preventDefault(){}});
 assert.equal(dialogNode.isOpen,true);assert.match(nodes['project-error'].textContent,/Not a GitHub repository: gitlab\.com\/x\/y/);assert.equal(nodes['project-error'].hidden,false);
 nodes['project-repos'].value='https://github.com/org/print.git git@github.com:ORG/print.git, org/labels';nodes['project-form'].onsubmit({preventDefault(){}});await new Promise(setImmediate);
 assert.deepEqual(JSON.parse(JSON.stringify((await done).repositories)),['org/print','org/labels']);
 assert.deepEqual(JSON.parse(JSON.stringify(calls.find(([path])=>path==='/api/github/repos/status'))),['/api/github/repos/status',null],'the choices come from the cache');
 assert(!app.slice(app.indexOf('function askProject('),app.indexOf('async function editProject(')).includes('/api/github/repos/sync'),'the editor never asks GitHub');
 // Edit project: the current values, no stage, and one save with the values seen at the start.
 const project={id:'g',name:'Garden',color:'#222222',goal:'Grow food',owner_person_id:'p1',target_date:'2026-09-30',other_names:['Beds'],short_code:'GDN',description:'Beds',links:[{title:'Runbook',url:'https://docs.example.com',category:'documentation'}],repositories:['org/print'],kind:'delivery'};
 done=c.editProject(project);
 assert.equal(nodes['project-dialog-title'].textContent,'Edit project');assert.equal(nodes['project-repo-chips'].children[0].children[0].textContent,'org/print','Edit shows the linked repositories as chips');assert.equal(nodes['project-repos-field'].open,true);assert.equal(nodes['project-ok'].textContent,'Save project');assert.equal(nodes['project-stage-field'].hidden,true);
 assert.equal(nodes['project-names'].value,'Beds');assert.equal(nodes['project-matching'].open,true);assert.equal(nodes['project-target'].value,'2026-09-30');
 assert.equal(nodes['project-code'].value,'GDN');assert.equal(nodes['project-links'].children.length,1);assert.equal(nodes['project-links-field'].open,true);
 // A link with credentials keeps the dialog open; the backend checks the same.
 const [row]=nodes['project-links'].children;row.children[2].value='https://ana:secret@docs.example.com';nodes['project-form'].onsubmit({preventDefault(){}});
 assert.equal(nodes['project-error'].textContent,'A link cannot contain a user name or password');assert.equal(dialogNode.isOpen,true);row.children[2].value='http://docs.example.com';nodes['project-form'].onsubmit({preventDefault(){}});assert.equal(nodes['project-error'].textContent,'Enter a link as an https address');
 row.children[2].value='https://docs.example.com/run';
 nodes['project-goal'].value='Grow more food';nodes['project-stage'].value='planning';nodes['project-form'].onsubmit({preventDefault(){}});await done;
 const [path,body]=JSON.parse(JSON.stringify(calls.at(-1)));
 assert.equal(path,'/api/projects/profile');assert.deepEqual(body.values.links,[{title:'Runbook',url:'https://docs.example.com/run',category:'documentation'}]);assert.equal(body.values.goal,'Grow more food');assert.equal(body.values.lifecycle,undefined,'Edit never changes the stage');
 assert.deepEqual(body.expected,{name:'Garden',color:'#222222',goal:'Grow food',owner_person_id:'p1',start_date:null,target_date:'2026-09-30',other_names:['Beds'],description:'Beds',short_code:'GDN',links:[{title:'Runbook',url:'https://docs.example.com',category:'documentation'}],repositories:['org/print'],kind:'delivery'});
 assert(app.includes("if(current?.short_code)title.append(' ',el('span','project-code',current.short_code));"),'the short code shows by the name');
 assert(app.includes("(p.short_code||'').toLocaleLowerCase().includes(words)"),'project search finds the short code');
 assert(app.includes("detail:(p.short_code?p.short_code+' · ':'')+"),'Jump to finds the short code');
 assert.deepEqual(body.values.repositories,['org/print'],'the repositories save with the profile');
 // Removing a repository that tasks use asks first; Keep editing saves nothing and keeps the dialog open.
 c.workspaceData={projects:[{id:'g',repository_usage:{'org/print':2}}]};let asked=null;c.ask=async(text,options)=>{asked=[text,options];return false;};
 const count=calls.length;done=c.editProject(project);nodes['project-repo-chips'].children[0].children[1].onclick();
 nodes['project-form'].onsubmit({preventDefault(){}});await new Promise(setImmediate);
 assert.match(asked[0],/Unlink org\/print from Garden\?\n\n2 tasks use org\/print as their destination/);assert.equal(asked[1].ok,'Unlink and save');
 assert.equal(calls.filter(([path])=>path==='/api/projects/profile').length,calls.slice(0,count).filter(([path])=>path==='/api/projects/profile').length,'nothing saved');assert.equal(dialogNode.isOpen,true);
 c.ask=async()=>true;nodes['project-form'].onsubmit({preventDefault(){}});await done;assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1)[1].values.repositories)),[]);
 // Delivery or Ongoing (2026-12-20): Ongoing setup asks only for the goal and the owner.
 assert.equal(nodes['project-kind'].value,'delivery');
 const steps=vm.runInContext(slice('// An Ongoing project (2026-12-20) needs no target date','function setupCandidates(')+';setupSteps',c);
 assert.deepEqual([...steps({kind:'ongoing'})].map(([key])=>key),['goal','owner']);assert.deepEqual([...steps({})].map(([key])=>key),['goal','owner','target','milestone']);
 // The places that edit a project open this editor, and nothing is edited in two places.
 assert(app.includes("top.append(actionBtn('secondary small-action project-edit','Edit project',()=>editProject(projectList().find(p=>p.id===current.id)||current,loadWorkspace)))"),'the Overview header opens the editor');
 assert(app.includes("action('Edit project',()=>editProject(projectList().find(p=>p.id===project.id)||project,loadWorkspace))"),'the ⋯ menu opens the editor');
 assert.doesNotMatch(app,/action:'(goal|names|details)',value/,'the goal, other names, owner and dates are saved only by the editor');
 assert.match(app,/const PROJECT_SCHEDULE=\{late:\['danger','Late'\],at_risk:\['warn','At risk'\],set:\['ok','Planned'\]\};/);
 assert.match(css,/\.project-editor-row>label:not\(\[hidden\]\)\{display:grid;/);
 assert(css.indexOf('/* One project editor (2026-12-20)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
 console.log('Project editor PASS: one dialog for New and Edit, only the name required, one save with a concurrent check.');
})().catch(e=>{console.error(e);process.exitCode=1;});
