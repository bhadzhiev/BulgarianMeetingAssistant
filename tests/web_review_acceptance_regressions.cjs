const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const T=require('../web/task-model.js');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// The reviewer is the owner of the first project of the task that has one; without one, nobody in particular.
const projects=[{id:'p1'},{id:'p2',owner_person_id:'maria'},{id:'p3',owner_person_id:'ivan'}];
assert.equal(T.reviewer({effective_project_ids:['p1','p2','p3']},projects),'maria');
assert.equal(T.reviewer({effective_project_ids:['p1']},projects),'');
const tasks=[{id:'a',kind:'task',text:'A',workflow_state:'review',effective_project_ids:['p2']},{id:'b',kind:'task',text:'B',workflow_state:'review',effective_project_ids:['p3']},
 {id:'c',kind:'task',text:'C',workflow_state:'review',effective_project_ids:['p1']},{id:'d',kind:'task',text:'D',workflow_state:'todo',effective_project_ids:['p2']}];
// Review view and Today: the results I accept, and those with no project owner; without "me", every result.
assert.deepEqual(tasks.filter(t=>T.inView(t,'review',{self:'maria',projects})).map(t=>t.id),['a','c']);
assert.deepEqual(tasks.filter(t=>T.inView(t,'review',{projects})).map(t=>t.id),['a','b','c']);
assert.deepEqual(T.todayGroups(tasks,{self:'maria',people:[{id:'maria',name:'Maria'}],projects,today:'2026-12-15'}).review.map(t=>t.id),['a','c']);
console.log('Review acceptance model PASS: project owner reviews; no owner means anyone.');
// Mark done from Ready for review: another person is asked first; the acceptor is recorded.
const accept=slice('async function acceptReview(','// Done is a labelled action');
assert.match(accept,/if\(AtlantaTasks\.workflow\(item\)!=='review'\|\|changes\.workflow_state!=='done'\)return true;/);
assert.match(accept,/if\(by&&by!==managerSelf&&!\(await ask\(name\+' owns the project and accepts this result\. Mark it done anyway\?',\{ok:'Mark done'\}\)\)\)return false;/);
assert.match(accept,/if\(managerSelf\)changes\.reviewed_by_person_id=managerSelf;/);
assert.match(app,/const changes=\{workflow_state:'done'\};if\(!\(await acceptReview\(item,changes\)\)\)return;/);
assert.match(app,/  if\(!\(await acceptReview\(item,changes\)\)\)return;\n  if\(changes\.workflow_state==='cancelled'/);
assert.match(app,/const fact=el\('span','task-fact task-reviewer','Accepts: '\+/);
assert.match(app,/reviewed_by_person_id:'Accepted by',start_date:'Start',waiting_on:'Waiting on',waiting_on_person_id:'Waiting on'\}\[key\]/);
assert.match(app,/const context=\{self:managerSelf,people:state\.people\|\|\[\],today,search:stored\('task-search'\)\|\|'',projects:state\.projects\?\.projects\|\|\[\]\};/);
console.log('Review acceptance UI PASS: ask another person, record the acceptor, card and history labels.');
