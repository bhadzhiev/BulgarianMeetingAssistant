const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const T=require('../web/task-model.js');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// The reviewers are the distinct owners of the task's projects (2026-12-16); without one, nobody in particular.
const projects=[{id:'p1'},{id:'p2',owner_person_id:'maria'},{id:'p3',owner_person_id:'ivan'},{id:'p4',owner_person_id:'maria'}];
assert.deepEqual(T.reviewers({effective_project_ids:['p1','p2','p3']},projects),['maria','ivan']);
assert.deepEqual(T.reviewers({effective_project_ids:['p2','p4']},projects),['maria']);
assert.deepEqual(T.reviewers({effective_project_ids:['p1']},projects),[]);
// Any owner accepts: the order of the projects decides nothing.
assert.ok(T.inView({kind:'task',text:'E',workflow_state:'review',effective_project_ids:['p2','p3']},'review',{self:'ivan',projects}));
const tasks=[{id:'a',kind:'task',text:'A',workflow_state:'review',effective_project_ids:['p2']},{id:'b',kind:'task',text:'B',workflow_state:'review',effective_project_ids:['p3']},
 {id:'c',kind:'task',text:'C',workflow_state:'review',effective_project_ids:['p1']},{id:'d',kind:'task',text:'D',workflow_state:'todo',effective_project_ids:['p2']}];
// Review view and Today: the results I accept, and those with no project owner; without "me", every result.
assert.deepEqual(tasks.filter(t=>T.inView(t,'review',{self:'maria',projects})).map(t=>t.id),['a','c']);
assert.deepEqual(tasks.filter(t=>T.inView(t,'review',{projects})).map(t=>t.id),['a','b','c']);
assert.deepEqual(T.todayGroups(tasks,{self:'maria',people:[{id:'maria',name:'Maria'}],projects,today:'2026-12-15'}).review.map(t=>t.id),['a','c']);
console.log('Review acceptance model PASS: project owner reviews; no owner means anyone.');
// Every way to mark done passes the shared api call, which asks another owner first and records the acceptor.
const accept=slice('async function acceptReview(body,review){','// Done is a labelled action');
assert.match(app,/async function acceptReview\(body,review\)\{\n if\(!review\.length\)return body;/);
assert.match(accept,/const by=reviewersOf\(t\);return by\.length&&!by\.includes\(managerSelf\);/);
assert.match(accept,/' results are accepted by other project owners\. Mark them done anyway\?'/);
assert.match(accept,/return managerSelf\?\{\.\.\.body,changes:\{\.\.\.body\.changes,reviewed_by_person_id:managerSelf\}\}:body;/);
assert.match(app,/check=await api\('\/api\/items\/open-subtasks\?ids='\+ids\.join\(','\)\),open=body\.confirm_subtasks\?\[\]:check\.parents\|\|\[\];/);
assert.match(app,/if\(body\.changes\?\.workflow_state==='done'\)body=await acceptReview\(body,check\.review\|\|\[\]\);/);
assert.doesNotMatch(slice('async function acceptReview(','// Done is a labelled action'),/itemsData/,'the check reads the store, not the page list (2026-12-16)');
assert.doesNotMatch(app,/await acceptReview\(item,changes\)/);
// The vm check: a bulk selection with one review task of another owner asks once and adds the acceptor.
const vm=require('node:vm');let asked=[];const ctx={AtlantaTasks:T,
 state:{projects:{projects},people:[{id:'ivan',name:'Ivan'}]},managerSelf:'maria',ask:async q=>{asked.push(q);return true;}};
vm.runInNewContext(slice('function reviewersOf(','// Done is a labelled action')+';this.run=acceptReview;',ctx);
ctx.run({items:[{id:'a'},{id:'b'}],changes:{workflow_state:'done'}},[{id:'a',effective_project_ids:['p3']}]).then(body=>{
 assert.deepEqual(asked,['Ivan owns the project and accepts this result. Mark it done anyway?']);
 assert.equal(body.changes.reviewed_by_person_id,'maria');console.log('Review acceptance vm PASS: one question, the acceptor recorded.');});
assert.match(app,/const fact=el\('span','task-fact task-reviewer','Accepts: '\+reviewerNames\(item\)\);/);
assert.match(app,/reviewed_by_person_id:'Accepted by',start_date:'Start',waiting_on:'Waiting on',waiting_on_person_id:'Waiting on'\}\[key\]/);
assert.match(app,/const context=\{self:managerSelf,people:state\.people\|\|\[\],today,search:stored\('task-search'\)\|\|'',projects:state\.projects\?\.projects\|\|\[\]\};/);
console.log('Review acceptance UI PASS: ask another person, record the acceptor, card and history labels.');
// A cancelled question sent nothing (2026-12-16): the bulk bar shows no uncertain result and keeps the selection.
assert.match(app,/if\(e\.status>=400&&e\.status<500\)\{bulkPending=null;taskSelection\.clear\(\);\}\n   \/\/ A question that the person cancelled sent nothing \(2026-12-16\): no uncertain result, the selection stays\.\n   if\(e\.cancelled\)bulkPending=null;throw e;\}/);
{const send=slice('async function sendBulkTasks(body){','\n}\n');const c2={bulkSaving:false,bulkPending:{request_id:'x'},taskSelection:new Map([['a',{}]]),$:()=>({}),renderBulkTasks(){},refreshAfterItemChange:async()=>{},toast(){},AtlantaUX:{count:n=>String(n)},
 withEditorSave:async(box,save)=>save(),api:async()=>{throw Object.assign(new Error('Review acceptance cancelled'),{cancelled:true});}};
 vm.runInNewContext(send+'\n}\nthis.run=()=>sendBulkTasks({items:[{id:"a"}]}).catch(e=>e);this.state=()=>[bulkPending,taskSelection.size];',c2);
 c2.run().then(e=>{assert.equal(e.cancelled,true);const [pending,size]=c2.state();assert.equal(pending,null);assert.equal(size,1);console.log('Bulk cancel PASS: no uncertain retry, the selection stays.');});}
