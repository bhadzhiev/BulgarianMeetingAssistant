const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Notes overview (2026-12-19, Stitch): the mono labels of At a glance; the counts are an accent link to Tasks & decisions.
assert.match(app,/const box=el\('dl','notes-overview'\)/);
assert.match(app,/const holds=btn\('quiet notes-holds',counts\);holds\.title='Show the tasks and decisions';holds\.onclick=\(\)=>switchTab\('outcomes'\);/);
assert.match(css,/dl\.notes-overview>dt\{font:500 10px var\(--mono\);letter-spacing:\.08em;text-transform:uppercase;color:var\(--muted\)\}/);
assert.match(css,/dl\.notes-overview \.notes-holds\{color:var\(--green\);font-weight:600\}/);
assert(css.indexOf('/* Notes overview (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Notes overview look regression PASS: mono labels, accent counts link.');
