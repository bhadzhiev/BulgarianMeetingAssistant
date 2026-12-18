// Today at a glance and Up next (2026-12-18): the date, counts by code and the next calendar meeting as one card.
// Both use what Today already read: no new request, no AI.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const UX=require('../web/ux.js'),T=require('../web/task-model.js');

// ISO weeks, also at the turn of a year.
for(const [day,week] of [['2026-12-18',51],['2026-01-01',1],['2025-12-29',1],['2027-01-03',53],['2027-01-04',1],['2021-01-03',53]])
 assert.equal(UX.isoWeek(new Date(day+'T12:00:00')),week,day);

const make=(tag,cls,text)=>({tag,className:cls,textContent:text,children:[],append(...n){this.children.push(...n);}});
const text=node=>[node.textContent||'',...(node.children||[]).map(text)].join('|');
const calls=[];
const c=vm.createContext({el:make,actionBtn:(cls,label,fn)=>Object.assign(make('button',cls,label),{run:fn}),
 AtlantaUX:UX,AtlantaTasks:T,date:UX.date,clockTime:v=>v.slice(11,16),
 openPrepare:()=>calls.push('prepare'),$:id=>({onclick:async()=>calls.push('new:'+id),value:'',dispatchEvent(){},focus(){}}),Event:class{},
 managerSelf:'',state:{people:[{id:'me',name:'Ana'}]},itemsData:{items:[]}});
vm.runInContext(slice('async function recordEvent(','function renderToday('),c);

// Up next: the time, the people and the two actions; a meeting that started says Now.
const later=new Date(Date.now()+36e5).toISOString(),end=new Date(Date.now()+72e5).toISOString(),past=new Date(Date.now()-6e5).toISOString();
const today=UX.iso(new Date());
let card=c.upNextCard({title:'Garden sync',start:later,end,people:4,online:true,response:'needsAction'},today);
assert.equal(card.className,'card today-up-next');
assert.match(text(card),/Up next · (Today|Tomorrow) \d\d:\d\d–\d\d:\d\d/);
assert.match(text(card),/Garden sync\|4 people · Online · Not answered yet/);
const [prepare,record]=card.children[3].children;assert.equal(prepare.textContent,'Prepare me');assert.equal(record.textContent,'Record');assert.equal(record.className,'primary');
card=c.upNextCard({title:'Now call',start:past,end,people:1},today);assert.match(text(card),/Now · until \d\d:\d\d/);assert.match(text(card),/1 person/);

// The glance: the person's own open tasks once a profile is chosen, overdue in amber, decisions that wait.
const task=(id,extra)=>({id,kind:'task',status:'open',acceptance_state:'accepted',workflow_state:'todo',...extra});
c.itemsData={items:[task('1',{due_date:'2000-01-01'}),task('2'),task('3',{dismissed:true}),task('4',{acceptance_state:'proposed'}),task('5',{status:'done',workflow_state:'done'}),task('6',{owner_person_id:'me'})]};
const glance=(attention,upcoming)=>text(c.todayGlance(attention,upcoming,today,new Set()));
let out=glance({groups:{decisions:[{},{}]}},{enabled:true,connected:true,events:[{start:later},{start:'2000-01-01T10:00:00Z'}]});
assert.doesNotMatch(out,/Week \d+/,'the date moved to the page eyebrow (2026-12-18)');
// Metric tiles (2026-12-18): a label, a big number and a line of context.
assert.match(out,/Meetings today\|\d+\|(Next at \d\d:\d\d|None left today)/);assert.match(out,/Open tasks\|3\|1 task past due/,'hidden, proposed and done tasks stay out');
assert.match(out,/Overdue\|1\|Due date has passed/);assert.match(out,/Decisions waiting\|2\|They wait for you/);
out=glance({groups:{}},{enabled:true,connected:true,error:'offline',events:[]});
assert.doesNotMatch(out,/Meetings today/,'no meeting count without a calendar that was read');assert.match(out,/Overdue\|1\|Due date has passed/);assert.match(out,/Decisions waiting\|0\|Nothing waits/);
c.managerSelf='me';out=glance({groups:{}},{});assert.match(out,/My open tasks\|1\|None past due/,'with a profile, the own tasks');

// Wiring: Record works from both places, the card replaces the first row, the rest keep their list.
const render=slice('function renderToday(','// Opens My Work');
assert.match(render,/body\.prepend\(todayGlance\(attention,upcoming,today,archived\)\);/);
assert.match(render,/next=upcoming\.error\?null:events\.find\(event=>Date\.parse\(event\.end\)>Date\.now\(\)\),later=events\.filter\(event=>event!==next\);/);
assert.match(render,/emptyNote\('No other meetings until the end of tomorrow\.'\)/);
assert.match(app,/line\.append\(actionBtn\('secondary small-action','Record',\(\)=>recordEvent\(event\)\)\);/);
assert.doesNotMatch(slice('async function recordEvent(','function renderToday('),/api\(/,'no new request');
assert.match(css,/\.today-up-next-when\{[^}]*color:var\(--ok\);background:var\(--ok-soft\)/);
assert.match(css,/\.today-tile\.late\{border-color:var\(--warn-line\)\}/);
// Recent conversations and the timeline rows (2026-12-18): the meeting list in memory, no new read; a chip for a missing reply.
const recent=slice('// Recent conversations (2026-12-18','// Upcoming meetings show only');
assert.match(recent,/\(state\.meetings\|\|\[\]\)\.filter\(m=>m\.status==='ready'\)\.slice\(0,3\)/);assert.doesNotMatch(recent,/api\(/);
assert.match(app,/if\(event\.response==='needsAction'\)line\.append\(el\('span','today-chip warn','Not answered yet'\)\);/);
assert.match(css,/\.today-recent-card\{display:grid;grid-template-columns:minmax\(0,1fr\);/,'a long title never pushes the duration out');
assert.match(css,/\.today-up-next\{[^}]*box-shadow:inset 0 3px 0 var\(--accent-fill\)\}/,'the next meeting stands apart');
console.log('Today glance PASS: ISO week, counts by code, Up next with Prepare me and Record, no new request.');
