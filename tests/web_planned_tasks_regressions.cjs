const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Planned tasks in Tasks & decisions (2026-12-19): the label and the title stand left of the Create button. Before, the
// button kept row 1 alone, because the label spanned both columns.
const at=css.indexOf('/* Planned tasks in Tasks & decisions (2026-12-19)');assert.notEqual(at,-1);
const block=css.slice(at,css.indexOf('/* One button scale'));
assert.match(block,/@media\(min-width:701px\)\{\n \.note-section \.tracked-task \.tracked-main>\.meeting-task-stage\{grid-column:1;grid-row:1;margin:0\}/,'one column below 701px, as before');
assert.match(block,/\.note-section \.tracked-task \.tracked-main>\.tracked-text\{grid-row:2\}/);
assert.match(block,/\.note-section \.tracked-task \.tracked-main>\.task-item-actions\{grid-row:1\/3;align-self:center\}/);
assert.match(block,/\.note-section \.tracked-task \.meeting-task-stage>\.hint\{margin:0\}/,'the hint adds no height to the label row');
console.log('Planned tasks regression PASS: label and title beside the Create button.');
