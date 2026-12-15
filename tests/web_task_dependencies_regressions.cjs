const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const T=require('../web/task-model.js');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// The model: open dependencies hold a task; finished and cancelled ones do not.
const self='aaaaaaaaaaaa',people=[{id:self,name:'Me'}];
const items=[{id:'a',kind:'task',text:'A',workflow_state:'blocked',owner_person_id:self,depends_on:['b','c']},{id:'b',kind:'task',text:'B',workflow_state:'done',status:'done'},
 {id:'c',kind:'task',text:'C',workflow_state:'cancelled'},{id:'d',kind:'task',text:'D',workflow_state:'waiting',owner_person_id:self,depends_on:['e']},{id:'e',kind:'task',text:'E',workflow_state:'in_progress'},
 {id:'f',kind:'task',text:'F',workflow_state:'todo',owner_person_id:self,depends_on:['b']}];
const byId=new Map(items.map(i=>[i.id,i]));
assert.deepEqual(T.dependencies(items[3],byId).open.map(i=>i.id),['e']);
assert.deepEqual(T.dependencies(items[0],byId).open,[]);
// Today: only my waiting or blocked task whose dependencies all finished is ready to continue.
assert.deepEqual(T.todayGroups(items,{self,people,today:'2026-12-14'}).ready.map(i=>i.id),['a']);
assert.match(app,/\['Ready to continue',groups\.ready\.map\(item=>task\(item,'Every task it waited for is finished',item\.due_date\)\),'',null\]/);
console.log('Dependencies model PASS: open dependencies hold, finished ones free a blocked task for Today.');
// The card: Waits for N with the names, or Ready to continue; the row re-renders when a dependency changes.
const card=slice('// Dependencies (2026-12-14): an open one','\n const ');
assert.match(card,/fact\.append\(document\.createTextNode\('Waits for '\+deps\.open\.length\)\);fact\.title='Waits for: '\+deps\.open\.map\(d=>d\.text\)\.join\(' · '\)/);
assert.match(card,/else if\(\['waiting','blocked'\]\.includes\(AtlantaTasks\.workflow\(item\)\)\)\{fact\.classList\.add\('ready'\);fact\.append\(document\.createTextNode\('Ready to continue'\)\)/);
assert.match(card,/stateFact\.after\(fact\)/);
assert.match(app,/\(item\.depends_on\|\|\[\]\)\.map\(id=>\{const d=index\.byId\.get\(id\);return d\?\[d\.text,AtlantaTasks\.workflow\(d\)\]:null;\}\),\['waiting','blocked'\]\.includes\(item\.workflow_state\)\?waitingOnName\(item\):''\]\);/);
console.log('Dependencies card PASS: waits for N with names, ready to continue, fresh row when a dependency changes.');
// The editor: Waits for lists the chosen tasks, offers other open tasks, shows Needed by, and saves only a change.
const editor=slice('// Waits for (2026-12-14)','waitsPick.onchange');
assert.match(editor,/const waitsSection=section\('Waits for',waitsList,waitsPick/);
assert.match(editor,/hierarchyTasks\(\)\.filter\(t=>t\.id!==item\.id&&!waits\.includes\(t\.id\)&&AtlantaTasks\.isOpen\(t\)\)/);
assert.match(editor,/'Needed by: '\+neededBy\.map\(t=>t\.text\)\.join\(' · '\)/);
assert.match(editor,/btn\('quiet small-action','Remove',\(\)=>\{waits\.splice\(waits\.indexOf\(id\),1\);drawWaits\(\);dirty\(\);\}\)/);
assert.match(app,/peopleSection\]\),footer\);peopleSection\.after\(waitsSection\);/);
assert.match(app,/if\(JSON\.stringify\(waits\)!==JSON\.stringify\(item\.depends_on\|\|\[\]\)\)changes\.depends_on=waits;/);
assert.match(css,/\.task-fact\.task-waits\.ready\{color:var\(--ok\)\}/);
// New task: the same Waits for list; it works without a loaded task list; sent only when tasks are chosen.
assert.match(app,/const open=\(\)=>\(typeof itemsData!=='undefined'&&itemsData\?\.items\|\|\[\]\)\.filter\(t=>t\.kind==='task'&&t\.acceptance_state!=='proposed'&&!t\.dismissed&&t\.status!=='done'&&!\['done','cancelled'\]\.includes\(t\.workflow_state\)\);/);
assert.match(app,/const choices=open\(\)\.filter\(t=>!waits\.includes\(t\.id\)\)/);
assert.match(app,/grid\.append\(label\('Waits for',waitsPick\),waitsList\);drawWaits\(\);/);
assert.equal((app.match(/\.\.\.\(waits\.length\?\{depends_on:\[\.\.\.waits\]\}:\{\}\),/g)||[]).length,2);
console.log('Dependencies editor PASS: chosen list, open tasks to add, needed by, save on change.');
