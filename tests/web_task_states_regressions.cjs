const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const T=require('../web/task-model.js');
// Blocked and Ready for review are task states; both stay open.
assert.deepEqual(Object.keys(T.STATES),['todo','in_progress','waiting','blocked','review','done','cancelled']);
assert.equal(T.STATES.review,'Ready for review');
assert.ok(T.isOpen({workflow_state:'blocked'})&&T.isOpen({workflow_state:'review'}));
console.log('Task states PASS: blocked and ready for review, both open.');
// Views: Review lists the delivered work; Follow-up takes a blocked task without a check date; Delegated has a button.
const today='2026-12-14',self='aaaaaaaaaaaa',people=[{id:self,name:'Me'}];
assert.ok(T.inView({workflow_state:'review'},'review',{self,people,today}));
assert.ok(!T.inView({workflow_state:'in_progress'},'review',{self,people,today}));
assert.ok(T.inView({workflow_state:'blocked'},'followup',{self,people,today}));
assert.ok(!T.inView({workflow_state:'blocked',follow_up_date:'2026-12-20'},'followup',{self,people,today}));
assert.ok(T.inView({workflow_state:'todo',assigned_by_person_id:self,owner_person_id:'bbbbbbbbbbbb'},'delegated',{self,people,today}));
assert.match(app,/\['inbox','Inbox'\],\['mine','My tasks'\],\['delegated','Delegated'\],\['followup','Follow-up'\],\['review','Review'\],\['all','All tasks'\]/);
assert.match(app,/let managerView=\['inbox','mine','delegated','followup','review','all'\]\.includes\(/);
console.log('Task views PASS: Delegated, Follow-up with blocked, Review.');
// The first due date: a light row carries it; a full item reads the first due date change of its history.
assert.equal(T.originalDue({due_date:'2026-12-20',original_due_date:'2026-12-10'}),'2026-12-10');
assert.equal(T.originalDue({due_date:'2026-12-20',history:[{changes:{owner:['a','b']}},{changes:{due_date:['2026-12-10','2026-12-15']}},{changes:{due_date:['2026-12-15','2026-12-20']}}]}),'2026-12-10');
assert.equal(T.originalDue({due_date:'2026-12-20',history:[{changes:{due_date:[null,'2026-12-12']}}]}),'2026-12-12');
assert.equal(T.originalDue({due_date:'2026-12-20',history:[]}),'2026-12-20');
assert.match(app,/if\(item\.due_date&&firstDue&&firstDue!==item\.due_date\)\{dueFact\.classList\.add\('due-moved'\);dueFact\.title\+=' · first due '\+date\(firstDue\);if\(!nested\)dueFact\.append\(el\('span','task-due-first','was '\+date\(firstDue\)\)\);\}/);
assert.match(app,/due\.closest\('label'\)\.append\(el\('small','hint task-first-due','First due '\+date\(firstDue\)\)\)/);
assert.match(css,/\.task-due-first\{[^}]*text-decoration:line-through\}/);
console.log('Task deadline PASS: the first due date stays in view when it moved.');
// Blocked says what blocks it: the editor asks for the update before it saves.
assert.match(app,/if\(workflow\.value==='blocked'&&AtlantaTasks\.workflow\(item\)!=='blocked'&&!update\.value\.trim\(\)\)\{update\.focus\(\);throw new Error\('Say what blocks the task in Add an update\.'\);\}/);
assert.match(app,/blocked:'blocked',review:'verified',done:'check'/);
assert.match(css,/\[data-state=blocked\]\{color:var\(--action-danger\)\}\[data-state=review\]\{color:var\(--state-done\)\}/);
console.log('Task blocked PASS: a reason is required; blocked and review have their own colour and icon.');
