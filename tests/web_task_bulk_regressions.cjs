const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('web/app.js','utf8');
(async()=>{
 let finish;const requests=[],body={request_id:'a'.repeat(32),items:[{id:'one',revision:1}],changes:{workflow_state:'waiting'}};
 const c=vm.createContext({AtlantaUX:require('../web/ux.js'),$:()=>({}),api:(path,payload)=>{requests.push({path,payload});return new Promise((resolve,reject)=>finish=e=>e?reject(e):resolve({count:1}));},withEditorSave:async(_,fn)=>fn(),renderBulkTasks(){},toast(){},refreshAfterItemChange:async()=>{}});
 vm.runInContext('let bulkSaving=false,bulkPending=null,taskSelection=new Map();'+src.slice(src.indexOf('async function sendBulkTasks('),src.indexOf('function renderBulkTasks(')),c);c.body=body;
 vm.runInContext('bulkPending=body;taskSelection.set("one",body.items[0]);',c);
 const first=vm.runInContext('sendBulkTasks(body)',c);await vm.runInContext('sendBulkTasks(body)',c);assert.equal(requests.length,1,'double click cannot submit twice');
 finish(new Error('Network lost'));await assert.rejects(first);assert.equal(vm.runInContext('bulkPending.request_id',c),body.request_id);assert(!vm.runInContext('bulkSaving',c));
 const retry=vm.runInContext('sendBulkTasks(bulkPending)',c);assert.deepEqual(requests[0],requests[1]);finish();await retry;assert.equal(vm.runInContext('taskSelection.size',c),0);assert.equal(vm.runInContext('bulkPending',c),null);
 vm.runInContext('bulkPending=body;taskSelection.set("one",body.items[0]);',c);const conflict=vm.runInContext('sendBulkTasks(body)',c);finish(Object.assign(new Error('Changed'),{status:409}));await assert.rejects(conflict);assert.equal(vm.runInContext('taskSelection.size',c),0);assert.equal(vm.runInContext('bulkPending',c),null);
 console.log('Bulk task UI PASS: duplicate submission guard, exact uncertain retry and conflict resets.');
})().catch(e=>{console.error(e);process.exitCode=1});
// Move to project (2026-12-15): active projects only, "No project" sends an empty list, one project otherwise.
assert.match(src,/option\('Move to project','project_ids'\),option\('Set start date','start_date'\)/);
assert.match(src,/else if\(action\.value==='project_ids'\)\{value=el\('select'\);fillProjects\(value,'','No project',\[\],\{activeOnly:true\}\);\}/);
assert.match(src,/action\.value==='project_ids'\?\{project_ids:value\.value\?\[value\.value\]:\[\]\}:/);
console.log('Bulk Move to project PASS: active projects, one or none.');
// Move to project confirmation (2026-12-15): counted from the selected tasks before anything changes.
{
 const T=require('../web/task-model.js');
 const owners={m1:'old',m2:'new'},rows=[{id:'a',effective_project_ids:['old'],milestone_id:'m1'},{id:'b',effective_project_ids:['old','new']},
  {id:'c',effective_project_ids:['new'],milestone_id:'m2'},{id:'d',effective_project_ids:[]}];
 assert.deepEqual(T.moveImpact(rows,'new',id=>owners[id]),{total:4,moving:3,already:1,milestone:1,others:1});
 assert.deepEqual(T.moveImpact(rows,null,id=>owners[id]),{total:4,moving:3,already:1,milestone:2,others:1});
 const start=src.indexOf('function moveQuestion('),end=src.indexOf('function renderBulkTasks(');
 const c=vm.createContext({AtlantaUX:{count:(n,w)=>n+' '+w+(n===1?'':'s')}});vm.runInContext(src.slice(start,end),c);
 const q=vm.runInContext('moveQuestion',c)({total:4,moving:3,already:1,milestone:1,others:1},'SAP');
 assert.equal(q.ok,'Move 4 tasks');
 assert.equal(q.text,'Move 4 tasks to SAP?\n\n• 3 tasks get the project SAP.\n• 1 task already belongs only to SAP.\n• 1 task loses its milestone.\n• 1 task belongs to more than one project. Only SAP stays.\n\nIDs, history, meetings and sources stay.');
 const none=vm.runInContext('moveQuestion',c)({total:2,moving:2,already:0,milestone:0,others:0},'');
 assert.equal(none.ok,'Remove project');assert.match(none.text,/^Remove the project from 2 tasks\?\n\n• 2 tasks show No project\.\n\nIDs/);
 assert.match(src,/if\(action\.value==='project_ids'\)\{const target=value\.value\|\|null,owners=new Map\(projectList\(\)\.flatMap\(p=>\(p\.milestones\|\|\[\]\)\.map\(m=>\[m\.id,p\.id\]\)\)\);/);
 console.log('Bulk Move to project confirmation PASS: counts of moved, kept, milestone and multi-project tasks.');
}
