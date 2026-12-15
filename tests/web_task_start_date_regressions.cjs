const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const T=require('../web/task-model.js');
// Today: my To do tasks whose planned start is today or came in the last 7 days, oldest start first.
const self='me',people=[{id:'me',name:'Me'}];
const items=[{id:'today',kind:'task',text:'A',owner_person_id:'me',start_date:'2026-12-15'},{id:'old',kind:'task',text:'B',owner_person_id:'me',start_date:'2026-12-01'},
 {id:'later',kind:'task',text:'C',owner_person_id:'me',start_date:'2026-12-16'},{id:'started',kind:'task',text:'D',owner_person_id:'me',start_date:'2026-12-14',workflow_state:'in_progress'},
 {id:'week',kind:'task',text:'E',owner_person_id:'me',start_date:'2026-12-10'},{id:'other',kind:'task',text:'F',owner_person_id:'x',start_date:'2026-12-15'}];
assert.deepEqual(T.todayGroups(items,{self,people,today:'2026-12-15'}).starting.map(i=>i.id),['week','today']);
assert.match(app,/\['Time to start',groups\.starting\.map\(item=>task\(item,item\.start_date===today\?'The planned start is today':'The planned start was '\+date\(item\.start_date\),item\.due_date\)\),'',null\]/);
console.log('Start date Today PASS: my To do tasks, start today or in the last week.');
// The editor saves a changed start date; the card names a later start of work that has not begun.
assert.match(app,/const start=el\('input'\);start\.type='date';start\.value=item\.start_date\|\|'';start\.setAttribute\('aria-label','Start date'\);/);
assert.match(app,/for\(const \[key,value\] of \[\['start_date',start\.value\|\|null\],\['due_date',due\.value\|\|null\],/);
assert.match(app,/if\(item\.start_date&&item\.start_date>today&&AtlantaTasks\.isOpen\(item\)&&!\['in_progress','review'\]\.includes\(item\.workflow_state\)\)\{const fact=el\('span','task-fact task-start','Starts '\+date\(item\.start_date\)\);/);
assert.match(app,/\['due_date','follow_up_date','start_date'\]\.includes\(key\)&&value\?date\(value\)/);
// New task has the same field before the due date; both create paths send it only when it is set.
assert.match(app,/label\('Priority',taskFieldMark\(priority,TASK_MARKS\.priority\)\),label\('Start date',start\),label\('Due date',due\),label\('Project',project\),label\('Milestone',milestone\)\);/);
assert.equal((app.match(/due_date:due\.value\|\|null,\.\.\.\(start\.value\?\{start_date:start\.value\}:\{\}\),/g)||[]).length,2);
assert.match(app,/due\.onchange=start\.onchange=\(\)=>editorDirty\.set\(dirtyKey,true\);/);
console.log('Start date editor and card PASS: field order, save on change, later start on the card, history date.');
