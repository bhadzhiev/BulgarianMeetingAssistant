const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const T=require('../web/task-model.js');
// Today: my To do tasks whose planned start is today or came in the last 7 days, oldest start first.
const self='me',people=[{id:'me',name:'Me'}];
const items=[{id:'today',kind:'task',text:'A',owner_person_id:'me',start_date:'2026-12-15'},{id:'old',kind:'task',text:'B',owner_person_id:'me',start_date:'2026-12-01'},
 {id:'later',kind:'task',text:'C',owner_person_id:'me',start_date:'2026-12-16'},{id:'started',kind:'task',text:'D',owner_person_id:'me',start_date:'2026-12-14',workflow_state:'in_progress'},
 {id:'week',kind:'task',text:'E',owner_person_id:'me',start_date:'2026-12-10'},{id:'other',kind:'task',text:'F',owner_person_id:'x',start_date:'2026-12-15'}];
assert.deepEqual(T.todayGroups(items,{self,people,today:'2026-12-15'}).starting.map(i=>i.id),['week','today']);
// Starts soon: my To do tasks that start in the next 7 days, nearest first; it does not count as work that needs me.
const ahead=[...items,{id:'d7',kind:'task',text:'G',owner_person_id:'me',start_date:'2026-12-22'},{id:'d8',kind:'task',text:'H',owner_person_id:'me',start_date:'2026-12-23'},
 {id:'mine-begun',kind:'task',text:'I',owner_person_id:'me',start_date:'2026-12-18',workflow_state:'in_progress'}];
assert.deepEqual(T.todayGroups(ahead,{self,people,today:'2026-12-15'}).soon.map(i=>i.id),['later','d7']);
assert.match(app,/\['Starts soon',groups\.soon\.map\(item=>task\(item,\(Date\.parse\(item\.start_date\)-Date\.parse\(today\)\)\/864e5===1\?'Starts tomorrow':'Starts '\+date\(item\.start_date\),item\.due_date\)\),'',null,true\]/);
assert.match(app,/for\(const \[title,rows,empty,more,ahead\] of sections\)/);
assert.match(app,/body\.append\(section\);if\(rows\.length&&!ahead\)shown\+\+;/);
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
// My Work sort (2026-12-15): Start date puts the nearest start first, no start after, then the due date; Reset filters keeps it.
const html=fs.readFileSync('web/index.html','utf8');
assert.match(html,/<select id="task-sort" aria-label="Sort tasks"><option value="">Due date<\/option><option value="start">Start date<\/option><\/select>/);
const order=[{id:'none',due_date:'2026-12-16'},{id:'late',start_date:'2026-12-20'},{id:'soon2',start_date:'2026-12-17',due_date:'2026-12-30'},{id:'soon1',start_date:'2026-12-17',due_date:'2026-12-18'}].sort(T.byStart).map(t=>t.id);
assert.deepEqual(order,['soon1','soon2','late','none']);
assert.match(app,/\(sort\.value==='start'\?AtlantaTasks\.byStart\(a,b\):\(a\.due_date\|\|'9999'\)\.localeCompare\(b\.due_date\|\|'9999'\)\)/);
assert.match(app,/sort\.onchange=\(\)=>\{store\('task-sort',sort\.value\);renderTasks\(\);\};/);
assert.doesNotMatch(app.slice(app.indexOf('function resetTaskFilters'),app.indexOf('function resetTaskFilters')+600),/task-sort/);
// Daily review (2026-12-15): a note can set the start date of the task it updates; sent only when chosen.
assert.match(app,/field\('State',workflow\),field\('New start date \(optional\)',start\),field\('New due date \(optional\)',due\),/);
assert.match(app,/if\(start\.value\)changes\.start_date=start\.value;/);
console.log('Start date editor and card PASS: field order, save on change, later start on the card, history date.');
