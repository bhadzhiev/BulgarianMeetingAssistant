// Add existing work to a project (2026-12-20): one item, several projects, never a copy; Keep their other projects by default.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const projects=[{id:'lift',name:'LINKIN Infrastructure For Teams',short_code:'LIFT'},{id:'gws',name:'Google Workspace',short_code:'GWS'}];
const t=(id,more)=>({id,kind:'task',text:'Task '+id,status:'open',workflow_state:'todo',revision:3,effective_project_ids:[],...more});
const items=[t('a1b2c3d4',{text:'Sync users',effective_project_ids:['gws'],owner:'Ana'}),t('b2',{text:'Print labels'}),t('c3',{effective_project_ids:['lift']}),
 t('d4',{workflow_state:'done',status:'done'}),t('e5',{acceptance_state:'proposed'}),t('f6',{dismissed:true}),{id:'q1',kind:'question',text:'Which API?',status:'open',revision:1,effective_project_ids:[]},
 {id:'d1',kind:'decision',text:'Use OAuth',status:'accepted',revision:2,effective_project_ids:['gws']}];
const calls=[],nodes={};const node=id=>nodes[id]??={id,value:'',checked:true,textContent:'',disabled:false,hidden:false,children:[],replaceChildren(...n){this.children=n;},append(...n){this.children.push(...n);},close(){calls.push('close');},showModal(){},focus(){}};
const c=vm.createContext({$:node,projectList:()=>projects,AtlantaTasks:require('../web/task-model.js'),AtlantaUX:require('../web/ux.js'),questionOpen:q=>['open','asked'].includes(q.status),
 itemsData:{items},api:async(path,body)=>{calls.push([path,body]);return path.startsWith('/api/items?')?{items}:{};},ask:async()=>true,loadWorkspace:async()=>calls.push('reload'),toast:text=>calls.push(['toast',text]),
 lastTasks:'',crypto:{randomUUID:()=>'00000000-0000-0000-0000-000000000000'},perform:fn=>fn(),segmentedChoice(){},emptyNote:text=>({text}),projectTakes:()=>true,
 el:(tag,cls,text)=>({tag,className:cls,textContent:text??'',children:[],append(...n){this.children.push(...n);}}),
 projectShort:p=>p.short_code||p.name});
vm.runInContext(slice('let addExisting=null;','$(\'add-existing-ok\').onclick'),c);
const ids=(scope,words='',kind='task')=>[...c.addExistingCandidates({project:projects[0],kind,scope},words,items)].map(i=>i.id);
assert.deepEqual(ids('all'),['a1b2c3d4','b2'],'open, accepted, visible tasks that are not in the project');
assert.deepEqual(ids('none'),['b2']);assert.deepEqual(ids('other'),['a1b2c3d4']);
assert.deepEqual(ids('all','gws'),['a1b2c3d4'],'search finds a project by its short code');assert.deepEqual(ids('all','ana'),['a1b2c3d4'],'and the owner');
assert.deepEqual(ids('all','task-a1b2c3'),['a1b2c3d4'],'and the ID as #TASK-…');assert.deepEqual(ids('all','print'),['b2'],'and the title');
assert.deepEqual(ids('all','','question'),['q1']);assert.deepEqual(ids('all','','decision'),['d1']);
(async()=>{
 await c.openAddExisting(projects[0]);assert.equal(nodes['add-existing-title'].textContent,'Add existing work to LIFT');assert.equal(nodes['add-existing-keep'].checked,true);
 const state=()=>vm.runInContext('addExisting',c);state().selected.add('a1b2c3d4');state().selected.add('b2');c.countAddExisting();assert.equal(nodes['add-existing-ok'].textContent,'Add 2 tasks');
 calls.length=0;await c.saveAddExisting();
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),['/api/items/bulk',{items:[{id:'a1b2c3d4',revision:3},{id:'b2',revision:3}],changes:{add_project_ids:['lift']},request_id:'00000000000000000000000000000000'}],'tasks keep their other projects');
 assert(calls.includes('close')&&calls.includes('reload'));
 // Decisions and questions: one project change each; without Keep, the work moves (after a question).
 state().kind='decision';state().selected=new Set(['d1']);nodes['add-existing-keep'].checked=false;calls.length=0;await c.saveAddExisting();
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),['/api/work/project',{id:'d1',revision:2,project_ids:['lift']}]);
 state().selected=new Set(['d1']);nodes['add-existing-keep'].checked=true;calls.length=0;await c.saveAddExisting();
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1].project_ids)),['gws','lift'],'Keep adds the project to the decision');
 assert(app.includes("actionBtn('secondary add-existing-open','Add existing work',()=>openAddExisting(projectList().find(p=>p.id===data.project_id)))"),'only a project that takes work shows the button');
 console.log('Add existing work PASS: candidates, search by title, ID, owner and code, Keep adds, Move replaces, decisions and questions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
