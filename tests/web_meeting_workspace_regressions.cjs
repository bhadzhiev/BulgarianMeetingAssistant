// Meeting workspace (2026-12-18, Spatial Dock): a facts line, a Summary tab from the saved notes as the first tab of a
// meeting with notes, the transcript times in a column, and processing and playback in one strip.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const UX=require('../web/ux.js'),T=require('../web/task-model.js');

// The facts line: a recording has its time range; an import keeps none.
const facts=vm.createContext({AtlantaUX:UX,date:UX.date,clockTime:v=>new Date(v).toISOString().slice(11,16),shortDuration:s=>Math.round(s/60)+'m'});
vm.runInContext(slice('function meetingFacts(','function renderDetail('),facts);
assert.equal(facts.meetingFacts({created:'2026-12-17T10:00:00Z',duration:1920,mode:'online',transcript:[{speaker:'A'},{speaker:'B'},{speaker:'A'},{speaker:''}]}),
 '17.12.2026 · 10:00–10:32 · 32m · 2 participants · Online meeting');
assert.equal(facts.meetingFacts({created:'2026-12-17T10:00:00Z',duration:600,mode:'audio',transcript:[]}),'17.12.2026 · 10m · Imported audio','an import has no time range and no empty count');
assert.equal(facts.meetingFacts({created:'2026-12-17T10:00:00Z',mode:'in_person',transcript:[{speaker:'A'}]}),'17.12.2026 · 10:00 · 1 participant · In-person meeting');

// Summary: the renderers of Notes and Tasks & decisions, read-only, in two columns.
const make=(tag,cls,text)=>({tag,className:cls,textContent:text,children:[],hidden:false,append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;}});
const box=make('div','meeting-summary'),calls=[];
const c=vm.createContext({$:()=>box,el:make,btn:(cls,label,fn)=>Object.assign(make('button',cls,label),{onclick:fn}),emptyNote:t=>make('p','hint empty-note',t),
 AtlantaTasks:T,notesEditing:false,detail:null,
 noteSection:(m,field,title)=>{calls.push('section:'+field);return make('section','note-section',title);},
 taskRow:task=>{calls.push('task:'+task.task);return make('div','task-row',task.task);},
 proposalBanner:()=>make('div','notice','proposal'),transcriptRefreshBanner:()=>make('div','notice','refresh'),
 meetingType:()=>({task_title:'Tasks'}),switchTab:t=>calls.push('tab:'+t)});
vm.runInContext(slice('function renderSummary(','function renderNotes('),c);
c.detail={minutes:{tasks:[{task:'Order seeds',item_id:'t1'},{task:'Hidden one',item_id:'t2'},{task:'Water plan'}]},items:{t2:{dismissed:true}}};
c.renderSummary(false);
const [main,side]=box.children;
assert.deepEqual(calls.slice(0,3),['section:summary','section:decisions','section:open_questions'],'summary, decisions and questions left');
assert.deepEqual(side.children[0].children.filter(n=>n.className==='task-row').map(n=>n.textContent),['Order seeds','Water plan'],'hidden tasks stay out');
assert(calls.includes('section:next_steps'));
side.children[0].children.at(-1).onclick();assert.equal(calls.at(-1),'tab:outcomes','one click to edit in Tasks & decisions');
c.detail={minutes:{tasks:[]},notes_need_refresh:true};calls.length=0;c.renderSummary(false);assert.equal(box.children[0].textContent,'refresh','the refresh banner shows here too');
c.detail={minutes:null};c.renderSummary(false);assert.match(box.children[0].textContent,/^Generate meeting notes/);
vm.runInContext('notesEditing=true',c);c.detail={minutes:{tasks:[]}};c.renderSummary(false);assert.equal(box.children[0].textContent,'Save or cancel your note edits in Notes first.');

// The first tab, the order and the route.
const tabs=vm.createContext({});vm.runInContext(slice('function defaultMeetingTab(','function renderState('),tabs);
assert.equal(tabs.defaultMeetingTab({minutes:{}}),'summary');assert.equal(tabs.defaultMeetingTab({}),'transcript');
assert.equal(tabs.defaultMeetingTab({minutes:{},daily_review:{status:'ready'}}),'daily');assert.equal(tabs.defaultMeetingTab({minutes:{},daily_review:{status:'pending'}}),'summary');
assert.match(app,/if\(!routing\)meetingTab=defaultMeetingTab\(fresh\);/);
assert.match(app,/if\(firstNotes\)switchTab\(defaultMeetingTab\(fresh\)\);/,'the first notes open the same first tab');
// The address names a tab only when it is not the first tab of that meeting; a link without one opens that first tab.
assert.match(app,/q\.set\('meeting',selected\);if\(meetingTab!==defaultMeetingTab\(detail\)\)q\.set\('tab',meetingTab\);/);
assert.match(app,/if\(view==='detail'\)switchTab\(\[[^\]]*\]\.includes\(tab\)\|\|tab==='transcript'\?tab:defaultMeetingTab\(detail\)\);/);
assert.match(app,/\['summary','summary-panel'\],\['transcript','transcript-panel'\]/);
assert.match(app,/else if\(meetingTab==='summary'\)renderSummary\(busy\);/);
assert.match(app,/for\(const tab of \['review','daily','summary','transcript','outcomes','notes','team','analytics'\]\) \$\('tab-'\+tab\)\.onclick=\(\)=>switchTab\(tab\);/,'the Summary tab answers a click');
// Tab order (2026-12-19): Transcript first, then Summary, Notes and Tasks & decisions in every meeting type; the meeting-specific
// tabs (Review, After the daily) after them; Team analysis and Analytics last. A hidden tab keeps the order of the others.
assert.match(html,/<div class="tabs" id="detail-tabs"[^>]*><button id="tab-transcript"[^>]*>Transcript<\/button><button id="tab-summary"[^>]*>Summary<\/button><button id="tab-notes"[^>]*>Notes<\/button><button id="tab-outcomes"[^>]*>Tasks &amp; decisions<\/button><button id="tab-review"[^>]*>Review<\/button><button id="tab-daily"[^>]*>After the daily<\/button><button id="tab-team"[^>]*>Team analysis<\/button><button id="tab-analytics"[^>]*>Analytics<\/button><\/div>/);
assert.match(html,/<div id="summary-panel" class="card summary-panel" role="tabpanel" hidden><div class="selection-actions" hidden[^>]*>[\s\S]*?<\/div><div id="summary" class="meeting-summary"><\/div><\/div>/);
assert.match(html,/<div class="detail-strip"><button id="cancel-processing"[\s\S]*?<div id="playback" class="card playback-card">[\s\S]*?<\/audio><p id="audio-unavailable"[^>]*>[^<]*<\/p><\/div><\/div>/);
assert.doesNotMatch(slice('function renderSummary(','function renderNotes('),/api\(/,'no request and no AI');
assert.match(css,/#transcript \.dialogue-heading \.dialogue-time\{order:-1;flex:none;width:96px;/);
assert.match(css,/@media\(min-width:1100px\)\{\.meeting-summary\{grid-template-columns:minmax\(0,7fr\) minmax\(0,5fr\)\}/);
assert(css.indexOf('/* Meeting workspace (2026-12-18')<css.indexOf('/* One button scale'));
assert.match(css,/#transcript \.dialogue-turn \.dialogue-time\{opacity:1\}/,'every time shows in its column');
assert.match(css,/\.meeting-summary \.card-action:has\(>\[data-icon="edit"\]\),\.meeting-summary \.card-action:has\(>\[data-icon="trash"\]\)\{display:none!important\}/,'Summary keeps no Edit and Delete');
assert.match(app,/return \[compactAction\(edit,'edit'\),compactAction\(remove,'trash'\)\];/,'the icons that the Summary rule hides');
console.log('Meeting workspace PASS: facts line, Summary from the notes first, tab order, transcript times, compact strip.');
