const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Sidebar groups (2026-12-19, Plane-like navigation): destinations only, in four groups, in this order.
const nav=html.slice(html.indexOf('<nav class="primary-navigation"'),html.indexOf('</nav>',html.indexOf('<nav class="primary-navigation"')));
const items=[...nav.matchAll(/<p class="nav-group">([^<]+)<\/p>|id="(open-[a-z]+)"/g)].map(m=>m[1]||m[2]);
assert.deepEqual(items,['Personal','open-today','open-tasks','Workspace','open-projects','open-team','Meetings','open-conversations','open-calendar','open-prepare','open-find','Sources','open-gmail','open-chat','open-github','open-agentmail']);
// Sources keep their addresses, so links, ⌘K and badges still open them.
for(const s of ['gmail','chat','github','agentmail'])assert.match(nav,new RegExp('<a href="/\\?view=work&amp;tab='+s+'" id="open-'+s+'" class="tasks-link sidebar-link source-link" data-source="'+s+'"'));
assert.match(app,/const SOURCE_TABS=\['gmail','chat','github','agentmail'\]/);
assert.match(app,/for\(const link of document\.querySelectorAll\('\.source-link'\)\)link\.onclick=\(\)=>perform\(async\(\)=>\{if\(!\(await leaveEdits\(\)\)\)return;workTab=link\.dataset\.source;await \$\('open-tasks'\)\.onclick\(\);\}\);/);
assert(app.indexOf("document.querySelectorAll('.source-link'))link.onclick")<app.indexOf("for(const link of document.querySelectorAll('.primary-navigation a'))"),'the link wrapper keeps the source actions');
// My Work comes back to its own tabs; a link to My Work without a tab never opens a source.
// Only a real click on My Work (or its ⌘K entry) comes back from a source; code that opens a source calls the same handler.
assert.match(app,/if\(event&&link\.id==='open-tasks'&&SOURCE_TABS\.includes\(workTab\)\)workTab=stored\('last-work-tab'\)\|\|'task';/);
assert.match(app,/\{\.\.\.go\('My Work','open-tasks'\),run:\(\)=>\{if\(SOURCE_TABS\.includes\(workTab\)\)workTab=stored\('last-work-tab'\)\|\|'task';return \$\('open-tasks'\)\.onclick\(\);\}\}/);
assert.match(app,/else if\(SOURCE_TABS\.includes\(workTab\)\)workTab=stored\('last-work-tab'\)\|\|'task';await \$\('open-tasks'\)\.onclick\(\);/);
assert.match(app,/\['open-tasks',which==='tasks'&&!SOURCE_TABS\.includes\(workTab\)\]/);
// A source page shows the source alone.
assert.match(app,/\$\('tasks'\)\.classList\.toggle\('source-mode',!!source\);\$\('tasks-title'\)\.textContent=source\?SOURCE_NAMES\[source\]:'My Work';/);
assert.match(app,/link\.classList\.toggle\('current',link\.dataset\.source===source\)/);
assert.match(app,/\$\('open-tasks'\)\.classList\.toggle\('current',view==='tasks'&&!source\)/);
assert.match(html,/<h1 id="tasks-title">My Work<\/h1>/);
assert.match(css,/#tasks\.source-mode \.work-tabs-row,#tasks\.source-mode #source-tabs\{display:none\}/);
// ⌘K lists the destinations in sidebar order, sources included.
assert.match(app,/go\('Search & ask','open-find'\),go\('Gmail','open-gmail'\),go\('Google Chat','open-chat'\),go\('GitHub','open-github'\),go\('AgentMail','open-agentmail'\),/);
// Group labels are quiet sentence case; the folded rail and a narrow window show thin separators instead.
assert.match(css,/\.primary-navigation \.nav-group\{margin:14px 0 2px;padding:0 12px;font-size:var\(--font-xs\);font-weight:var\(--weight-semibold\);/);
assert.match(css,/body\.rail-collapsed \.primary-navigation \.nav-group\{width:28px;height:1px;[^}]*font-size:0;background:var\(--side-line\)\}/);
assert.match(css,/@media\(max-width:1000px\)\{\.primary-navigation \.nav-group\{width:28px;height:1px;/);
console.log('Nav groups regression PASS: four groups in order, sources as destinations with their addresses, rail separators.');
