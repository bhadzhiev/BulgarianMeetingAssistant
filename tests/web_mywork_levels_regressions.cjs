const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 3 (2026-12-19): My Work has three levels. The Sources tab leaves; sources are sidebar entries.
const tabs=html.match(/<div id="work-tabs"[^]*?<\/div>/)[0];
assert.deepEqual([...tabs.matchAll(/data-work-tab="([a-z]+)"/g)].map(m=>m[1]),['task','decision','questions','review'],'level 1: the tabs');
assert(!html.includes('id="source-tabs"')&&!app.includes("$('source-tabs')"),'no second row of source tabs');
assert.match(app,/for\(const \[key,title\] of \[\['inbox','Inbox'\],\['mine','My tasks'\],\['delegated','Delegated'\],\['followup','Follow-up'\],\['review','Review'\],\['all','All tasks'\]\]\)/,'level 2: the views');
assert.match(app,/const STATUS_FILTERS=\{task:\[\['open','Open'\],\['overdue','Overdue'\],\['done','Done'\],\['all','All'\],\['snoozed','Snoozed'\],\['dismissed','Hidden'\]\]/,'level 3: the filters');
assert(html.indexOf('id="manager-controls"')<html.indexOf('id="status-filter"'),'the views come before the filters');
// An old address with tab=sources still opens a source.
assert.match(app,/if\(q\.get\('tab'\)==='sources'\)workTab=stored\('last-source-tab'\)\|\|'gmail';else if\(WORK_PANELS\[q\.get\('tab'\)\]\)/);
assert.match(app,/if\(tab==='sources'\)tab=stored\('last-source-tab'\)\|\|'gmail';/);
console.log('My Work levels regression PASS: tabs, views and filters; no Sources tab.');
