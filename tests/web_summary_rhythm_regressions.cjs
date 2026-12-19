const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Summary tab (2026-12-19): one statement style for Summary, Notes and Tasks & decisions; sections 20px apart from the top.
assert.match(css,/:is\(#notes,#outcomes,#summary-panel\) \.note-item\{margin:0 0 8px;padding:12px 14px;border-radius:0 10px 10px 0;background:var\(--surface\)\}/);
const at=css.indexOf('/* Summary tab rhythm (2026-12-19)');assert.notEqual(at,-1);assert(at<css.indexOf('/* One button scale'),'the button scale stays the last word');
assert.match(css,/\.meeting-summary \.note-section\{margin:0 0 20px\}\n\.meeting-summary \.note-section:last-child\{margin-bottom:0\}\n\.meeting-summary \.note-section>h3:first-child\{margin-top:0\}/);
console.log('Summary rhythm regression PASS: one statement style, sections from the top.');
