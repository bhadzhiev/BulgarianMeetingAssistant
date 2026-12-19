const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Statement controls (2026-12-19): Undo check on hover and focus, always on touch; tools without borders and fills.
const at=css.indexOf('/* Statement controls (2026-12-19)');assert.notEqual(at,-1);
const block=css.slice(at,css.indexOf('/* One button scale'));
assert.match(block,/\.note-item \.review-state>\.card-action\{opacity:0;/);
assert.match(block,/\.note-item:is\(:hover,:focus-within\) \.review-state>\.card-action\{opacity:1\}/,'the keyboard still reaches it');
assert.match(block,/@media\(hover:none\)\{\.note-item \.review-state>\.card-action\{opacity:1\}\}/);
assert(!/display:none|visibility:hidden/.test(block),'the button stays in the Tab order');
assert.match(block,/\.note-item \.review-state>\.card-action,\.note-item \.source-quote>summary\.detail-control\{border-color:transparent;background:transparent\}/);
assert.match(block,/\.note-item \.note-meta \.stamp\{background:transparent;padding-inline:6px\}/);
console.log('Statement controls regression PASS: quiet tools, Undo check on hover and focus.');
