const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const T=require('../web/task-model.js');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Today is the first entry of the navigation and the start page; New meeting keeps its own address.
assert.match(html,/<nav class="primary-navigation" aria-label="Primary navigation">\n  <p class="nav-group">Personal<\/p>\n  <a href="\/\?view=today" id="open-today" class="tasks-link sidebar-link" tabindex="0">/);
assert.match(html,/<section id="today" hidden>\n    <div class="heading"><h1>Today<\/h1>/);
assert.match(app,/else if\(target==='today'\)await perform\(openToday\);/);
assert.match(app,/else if\(target==='new'\)\{if\(view!=='setup'&&view!=='recording'\)await \$\('new-meeting'\)\.onclick\(\);else syncPageHeader\(view\);\}/);
assert.match(app,/else if\(view!=='recording'\)await perform\(openToday\);/);
assert.match(app,/ else if\(view==='today'\)q\.set\('view','today'\);\n \/\/ New meeting has its own address, because the start page is Today \(2026-12-14\)\.\n else if\(view==='setup'\)q\.set\('view','new'\);/);
assert.match(app,/\['open-today',which==='today'\],\['open-tasks',which==='tasks'&&!SOURCE_TABS\.includes\(workTab\)\]/);
assert.match(app,/\$\('open-today'\)\.onclick=\(\)=>perform\(openToday\);/);
console.log('Today route PASS: first nav entry, start page, New meeting keeps its address.');
// It reads the saved list and Needs me only: no AI request and no data of its own.
const load=slice('async function loadToday(','function renderToday(');
assert.match(load,/Promise\.all\(\[api\('\/api\/team\/attention\?'\+new URLSearchParams\(\{person:stored\('manager-self'\)\}\)\),api\('\/api\/items\?light=1'\),api\('\/api\/calendar\/upcoming'\)\.catch\(problem=>\(\{enabled:true,connected:true,events:\[\],error:problem\.message\}\)\)\]\)/);
// Three reads, and the calendar Refresh: no write and no AI request.
assert.deepEqual(slice('async function openToday(','// Opens My Work').match(/api\('[^']*/g),["api('/api/team/attention?","api('/api/items?light=1","api('/api/calendar/upcoming","api('/api/calendar/upcoming?refresh=1"]);
assert.doesNotMatch(slice('async function openToday(','// Opens My Work'),/store\('(?!manager-self)/);
assert.match(app,/else if\(view==='today'\) await loadToday\(\);/);
console.log('Today data PASS: three reads, nothing stored but the chosen profile, refresh after a task change.');
// The sections, in order; empty ones hide except Focus.
const render=slice('function renderToday(','// Opens My Work');
const order=['Focus','Waiting for a decision','Checks due','Delegated work','Ready for review','I promised to help'].map(t=>render.indexOf("['"+t+"'"));
assert.ok(order.every((at,i)=>at>0&&(i===0||at>order[i-1])),'section order');
assert.match(render,/if\(!rows\.length&&!empty\)continue;/);
assert.match(render,/emptyNote\('Nothing else needs you now\.'\)/);
assert.match(render,/AtlantaUX\.count\(groups\.inbox,'proposed task'\)\+' wait in the Inbox\.'/);
assert.match(app,/for\(const row of rows\)section\.append\(attentionLine\(row\)\);/);
assert.match(css,/\.today-body\{display:grid;gap:12px;max-width:980px\}/);
console.log('Today sections PASS: order, empty sections, inbox note and the shared Needs me row.');
// The task groups.
const self='aaaaaaaaaaaa',other='bbbbbbbbbbbb',people=[{id:self,name:'Me'}],today='2026-12-14';
const d=(id,extra)=>({id,kind:'task',text:'T'+id,assigned_by_person_id:self,owner_person_id:other,...extra});
const items=[d('1',{workflow_state:'blocked'}),d('2',{workflow_state:'in_progress',due_date:'2026-12-01'}),d('3',{workflow_state:'in_progress',follow_up_date:'2026-12-10'}),
 d('4',{workflow_state:'in_progress',due_date:'2026-12-30'}),d('5',{workflow_state:'waiting'}),d('6',{workflow_state:'done',due_date:'2026-12-01'}),
 {id:'7',kind:'task',text:'R',workflow_state:'review'},{id:'8',kind:'task',text:'P',acceptance_state:'proposed'},{id:'9',kind:'task',text:'F',workflow_state:'todo'},
 {id:'10',kind:'task',text:'Hidden',workflow_state:'review',dismissed:true},{id:'11',kind:'decision',text:'D'}];
const g=T.todayGroups(items,{self,people,today,focus:['9','6','missing']});
assert.deepEqual(g.focus.map(i=>i.id),['9']);
assert.deepEqual(g.delegated.map(r=>[r.item.id,r.reason]),[['2','Deadline has passed'],['3','Next check is due'],['1','Blocked'],['5','Waiting with no check date']]);
assert.deepEqual(g.review.map(i=>i.id),['7']);assert.equal(g.inbox,1);
assert.deepEqual(T.todayGroups(items,{people,today}).delegated,[],'no profile, no delegated work');
console.log('Today groups PASS: focus, delegated checks, review and the inbox count.');
// Upcoming meetings: only with a connected calendar and the setting on; an error shows in its place; Record fills the title.
const upcoming=slice('// Upcoming meetings show only','const sections=[');
assert.match(upcoming,/if\(upcoming\.enabled&&upcoming\.connected\)\{/);
assert.match(upcoming,/'The calendar could not be read: '\+upcoming\.error/);
assert.match(upcoming,/emptyNote\('No meetings with other people until the end of tomorrow\.'\)/);
assert.ok(render.indexOf('Upcoming meetings')<render.indexOf("['Focus'"),'meetings first');
const line=slice('function upcomingLine(','function renderToday(');
assert.match(line,/AtlantaUX\.count\(event\.people,'person','people'\),event\.online&&'Online',event\.response==='needsAction'&&'Not answered yet'/);
assert.match(line,/await \$\('new-meeting'\)\.onclick\(\);const title=\$\('meeting-title'\);title\.value=event\.title==='\(No title\)'\?'':event\.title;title\.dispatchEvent\(new Event\('input'\)\)/);
assert.match(html,/<label class="checkbox"><input id="calendar-upcoming" type="checkbox"> Show my upcoming meetings in Today and the top bar<\/label>/);
assert.equal((app.match(/calendar_upcoming:\$\('calendar-upcoming'\)\.checked/g)||[]).length,2);
assert.match(app,/\$\('calendar-upcoming'\)\.checked=s\.calendar_upcoming!==false/);
console.log('Today meetings PASS: connected and on only, error in place, Record with the title, the setting.');
// One task, one card (2026-12-15): the first section keeps the task and the later reasons join it; Focus and
// Starts soon keep their rows and do not hide them elsewhere.
{
 const T=require('../web/task-model.js');
 const merged=T.mergeToday([
  {keep:true,rows:[{task_id:'a',reason:'In progress'}]},
  {rows:[{task_id:'a',reason:'Next check is due'},{text:'Decision',reason:'Raised at a daily'}]},
  {rows:[{task_id:'a',reason:'Blocked'},{task_id:'b',reason:'Blocked'},{task_id:'a',reason:'Next check is due'}]},
  {keep:true,rows:[{task_id:'b',reason:'Starts tomorrow'}]},
  {rows:[{task_id:'b',reason:'The work is delivered and waits for your check'}]}]);
 assert.deepEqual(merged,[[{task_id:'a',reason:'In progress'}],
  [{task_id:'a',reason:'Next check is due · Blocked'},{text:'Decision',reason:'Raised at a daily'}],
  [{task_id:'b',reason:'Blocked · The work is delivered and waits for your check'}],
  [{task_id:'b',reason:'Starts tomorrow'}],[]]);
 const app=require('node:fs').readFileSync('web/app.js','utf8');
 assert.match(app,/AtlantaTasks\.mergeToday\(sections\.map\(\(\[,rows,,,ahead\],i\)=>\(\{rows,keep:i===0\|\|!!ahead\}\)\)\)\.forEach\(\(rows,i\)=>\{sections\[i\]\[1\]=rows;\}\);/);
 console.log('Today one task one card PASS: first section keeps it, later reasons join, Focus and Starts soon apart.');
}
// Paused work (2026-12-16): behind one line, except Focus, a next check that came, and a promise to a person.
{
 const projects=[{id:'h',lifecycle:'on_hold'},{id:'live'},{id:'old',archived:true}],t=(id,ids,extra)=>({id,effective_project_ids:ids,...extra});
 const items=[t('a',['h']),t('b',['h','live']),t('c',['h'],{follow_up_date:'2026-12-14'}),t('d',['h']),t('e',[]),t('f',['h','old']),t('g',['h'],{follow_up_date:'2026-12-20'})];
 assert.deepEqual(items.map(i=>T.onHold(i,projects)),[true,false,true,true,false,true,true]);
 const row=(id,extra)=>({task_id:id,text:id,reason:'R'+(extra?.n||''),...extra});
 const out=T.splitOnHold([[row('d')],[row('a'),row('b'),row('c'),{text:'Decision',meeting_id:'m'}],[row('a',{n:2}),row('d'),row('e'),row('f'),row('g'),row('a',{review_id:'r'})]],items,{projects,today:'2026-12-14',focus:['d']});
 assert.deepEqual(out.sections.map(rows=>rows.map(r=>r.task_id||r.text)),[['d'],['b','c','Decision'],['d','e','a']]);
 assert.deepEqual(out.held.map(r=>[r.task_id,r.reason]),[['a','R · R2'],['f','R'],['g','R']]);
 assert.match(render,/AtlantaUX\.count\(split\.held\.length,'task'\)\+' in On hold projects'/);assert.ok(render.indexOf('splitOnHold(')<render.indexOf('mergeToday('));
 // Finished projects (2026-12-20): their open work is an exception of its own, with the same exceptions as paused work.
 const ends=[{id:'done',lifecycle:'completed'},{id:'stop',lifecycle:'cancelled'},{id:'h',lifecycle:'on_hold'},{id:'live'}];
 const work=[t('x',['done']),t('y',['stop','h']),t('z',['done','live']),t('w',['h']),t('v',['done'],{follow_up_date:'2026-12-14'})];
 assert.deepEqual(work.map(i=>T.finished(i,ends)),[true,true,false,false,true]);
 const split=T.splitOnHold([[],[row('x'),row('y'),row('z'),row('w'),row('v')]],work,{projects:ends,today:'2026-12-14'});
 assert.deepEqual(split.sections[1].map(r=>r.task_id),['z','v']);assert.deepEqual(split.finished.map(r=>r.task_id),['x','y']);assert.deepEqual(split.held.map(r=>r.task_id),['w']);
 assert.match(render,/AtlantaUX\.count\(split\.finished\.length,'open task'\)\+' in finished projects'/);
 console.log('Today On hold PASS: one line, and Focus, due checks and promises stay.');
}
