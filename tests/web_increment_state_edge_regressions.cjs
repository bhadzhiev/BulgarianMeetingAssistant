const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Increment work (2026-12-19, Stitch): the latest state colours the card edge; Waiting on is an inset amber row.
assert.match(app,/card\.dataset\.state=thread\.mentions\.at\(-1\)\?\.state\|\|'';/);
assert.match(css,/\.entity-card\.increment-thread\{border-left:3px solid var\(--line-strong\)\}/,'outweighs the border of .entity-card');
assert.match(css,/\.entity-card\.increment-thread\[data-state=done\]\{border-left-color:var\(--ok\)\}/);
assert.match(css,/\.entity-card\.increment-thread:is\(\[data-state=waiting\],\[data-state=blocked\]\)\{border-left-color:var\(--warn\)\}/);
assert.match(css,/\.entity-card\.increment-thread:is\(\[data-state=started\],\[data-state=continues\]\)\{border-left-color:var\(--info\)\}/);
assert.match(css,/\.increment-thread \.increment-waiting\{display:flex;[^}]*background:var\(--warn-soft\);/);
assert(css.indexOf('/* Increment work (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Increment state edge regression PASS: latest state edge, waiting row.');
