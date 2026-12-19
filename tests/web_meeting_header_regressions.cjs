const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 6 (2026-12-19): the meeting header is a title row, one facts line, the notices, the playback, the tabs.
const detail=html.slice(html.indexOf('<section id="detail"'),html.indexOf('id="detail-tabs"'));
const at=id=>{const i=detail.indexOf('id="'+id+'"');assert.notEqual(i,-1,id);return i;};
assert(at('detail-title')<at('meeting-add-task')&&at('meeting-add-task')<at('meeting-email')&&at('meeting-email')<at('more-menu'),'the title row');
assert(at('more-menu')<at('detail-date')&&at('detail-date')<at('detail-scope')&&at('detail-scope')<at('calendar-ok'),'the facts line after the title row');
assert(at('calendar-ok')<at('detail-error')&&at('detail-error')<at('playback'),'notices and errors, then the playback');
assert.match(detail,/<button id="meeting-add-task" type="button" class="secondary" title="Add a task to this meeting">＋ Task<\/button><button id="meeting-email" type="button" class="secondary" title="Email this meeting">Email<\/button>/);
assert.match(detail,/<div class="detail-facts"><p id="detail-date" class="detail-date"><\/p><p id="detail-scope" class="detail-scope"><\/p><span id="calendar-ok" class="calendar-ok" hidden><\/span><\/div>/);
// The ⋯ menu: one order, kept by code after the next step leaves for the header.
assert.match(app,/const MENU_ORDER=\['edit-title','generate-title','sync-calendar','followup-email','open-processing-details','process','correct','summarize','recover','files-menu','detail-secondary-actions','delete-meeting'\];/);
assert.match(app,/for\(const id of MENU_ORDER\)if\(\$\(id\)\.parentElement!==\$\('primary-action'\)\)\$\('more-actions'\)\.append\(\$\(id\)\);/);
for(const [id,label] of [['edit-title','Edit title'],['generate-title','Generate title'],['open-processing-details','Processing details'],['correct','Correct transcript']])assert.match(detail,new RegExp('<button id="'+id+'"[^>]*>'+label+'</button>'));
assert.match(detail,/<details id="files-menu" class="files-submenu"><summary>Files &amp; exports<\/summary>/);
assert.match(app,/\$\('process'\)\.textContent=d\.transcript\.length\?'Reprocess':'Transcribe';/);
// Processing details stay in Analytics (#459); the menu item only goes there.
assert.match(app,/\$\('open-processing-details'\)\.onclick=\(\)=>\{\$\('more-menu'\)\.open=false;switchTab\('analytics'\);\$\('processing-details'\)\.scrollIntoView\(\{block:'start'\}\);\};/);
assert.equal((html.match(/id="processing-details"/g)||[]).length,1);
// Calendar ✓ only for a saved event; a pending or failed sync stays a visible notice.
assert.match(app,/\$\('calendar-status'\)\.hidden=!sync\|\|synced;\$\('calendar-ok'\)\.hidden=!synced;/);
assert.match(css,/\.detail-facts\{display:flex;flex-wrap:wrap;align-items:center;/);
console.log('Meeting header regression PASS: title row, facts line, menu order, Processing details shortcut.');
