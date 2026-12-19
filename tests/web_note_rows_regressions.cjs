// Notes and Tasks & decisions (2026-12-18, Stitch): statements as inset rows with their review edge; Edit and Delete show
// on hover, on keyboard focus and always on a touch screen; Create task and the moments always show.
const fs=require('node:fs'),assert=require('node:assert/strict');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
const at=css.indexOf('/* Notes and Tasks & decisions (2026-12-18, Stitch)');assert.notEqual(at,-1);
const block=css.slice(at,css.indexOf('/* One button scale'));
const icons=':is\\(:has\\(>\\[data-icon="edit"\\]\\),:has\\(>\\[data-icon="trash"\\]\\)\\)';
assert.match(block,/:is\(#notes,#outcomes,#summary-panel\) \.note-item\{margin:0 0 8px;padding:12px 14px;border-radius:0 10px 10px 0;background:var\(--surface\)\}/);
assert.match(block,new RegExp(':is\\(#notes,#outcomes\\) :is\\(\\.note-item,\\.discussion-point\\) \\.card-action'+icons+'\\{opacity:0;'),'only Edit and Delete wait for hover');
assert.match(block,new RegExp(':is\\(\\.note-item,\\.discussion-point\\):is\\(:hover,:focus-within\\) \\.card-action'+icons+'\\{opacity:1\\}'),'keyboard focus shows them too');
assert.match(block,new RegExp('@media\\(pointer:coarse\\)\\{:is\\(#notes,#outcomes\\) :is\\(\\.note-item,\\.discussion-point\\) \\.card-action'+icons+'\\{opacity:1\\}\\}'),'a touch screen always shows them');
assert.doesNotMatch(block,/display:none|visibility:hidden/,'the buttons stay in the Tab order and for assistive technology');
assert.match(app,/return \[compactAction\(edit,'edit'\),compactAction\(remove,'trash'\)\];/,'the icons that the rules name');
console.log('Note rows PASS: inset rows, Edit and Delete on hover and focus, always on touch, still in the Tab order.');
