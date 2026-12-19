const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 9 (2026-12-19): record lists load while you scroll. No page numbers, Previous/Next or Show more.
assert(!/Previous page|Next page|conversation-pagination|conversation-prev|conversation-next/.test(html+app),'no page buttons');
assert(!app.includes("'Show more · '")&&!app.includes("'Show more timeline events'"),'no Show more for record lists');
assert.match(html,/<p id="conversation-more" class="hint scroll-sentinel" role="status" hidden>Loading more conversations…<\/p>/);
assert.match(html,/<button id="conversation-select-page" class="quiet" type="button">Select shown<\/button>/);
// The helper: one watch per end mark, the next batch when the mark comes into view, a hidden mark stops.
const helper=app.slice(app.indexOf('function loadOnScroll('),app.indexOf('\n// conversationOffset is'));
const watches=[];class IO{constructor(cb,opts){this.cb=cb;this.opts=opts;this.off=false;watches.push(this);}observe(t){this.t=t;}disconnect(){this.off=true;}}
const c=vm.createContext({IntersectionObserver:IO,queueMicrotask:f=>f()});vm.runInContext(helper,c);
let calls=0;const mark={isConnected:true,hidden:false};c.loadOnScroll(mark,()=>calls++);c.loadOnScroll(mark,()=>calls++);
assert.equal(watches[0].off,true,'a new render replaces the old watch');assert.equal(watches[0].opts.rootMargin,'0px 0px 400px 0px');
watches[1].cb([{isIntersecting:false}]);assert.equal(calls,0);watches[1].cb([{isIntersecting:true}]);assert.equal(calls,1);assert.equal(watches[1].off,true,'one batch per sight of the mark');
const hidden={isConnected:true,hidden:true};c.loadOnScroll(hidden,()=>calls++);watches[2].cb([{isIntersecting:true}]);assert.equal(calls,1,'a hidden mark loads nothing');
// Library: batches of 50 stay internal; a refresh or a return loads as many rows as were shown, then the scroll follows.
assert.match(app,/do\{const batch=await api\('\/api\/conversations\?'\+conversationQuery\(rows\.length\)\);[^\n]*\}while\(rows\.length<conversationOffset&&rows\.length<result\.total\);/);
assert.match(app,/async function loadMoreConversations\(\)\{/);
assert.match(app,/const more=\$\('conversation-more'\);more\.hidden=result\.rows\.length>=result\.total;if\(!more\.hidden\)loadOnScroll\(more,\(\)=>perform\(loadMoreConversations\)\);/);
assert.match(app,/if\(changed&&view==='conversations'\)conversationScroll=window\.scrollY;/);
assert.match(app,/if\(conversationScroll&&view==='conversations'\)\{const y=conversationScroll;requestAnimationFrame\(\(\)=>window\.scrollTo\(0,y\)\);\}/);
// A row that arrives twice between two batches shows once.
const merge=app.slice(app.indexOf('function mergeConversationRows('),app.indexOf('\nasync function loadConversations('));const m=vm.createContext({});vm.runInContext(merge,m);
assert.equal(JSON.stringify(m.mergeConversationRows([{provider:'meeting',external_id:'a'}],[{provider:'meeting',external_id:'a'},{provider:'gmail',external_id:'a'}]).map(r=>r.provider)),'["meeting","gmail"]');
// Project history and the task timeline use the same helper.
assert.match(app,/loadOnScroll\(end,\(\)=>\{workspaceHistoryLimit\+=20;draw\(\);\}\);/);
assert.match(app,/if\(!more\.hidden\)loadOnScroll\(more,\(\)=>\{limit\+=60;draw\(\);\}\);/);
console.log('Scroll loading regression PASS: no page controls; batches load at the end of Library, project history and the timeline.');
