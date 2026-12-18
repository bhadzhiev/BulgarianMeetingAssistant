const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Meeting review card (2026-12-19, Stitch): an amber edge, a mono head, each check as an inset row.
assert.match(app,/const head=el\('div','attention-head'\);head\.append\(el\('strong','',items\.length\?'Needs attention · '\+items\.length/);
assert.match(css,/#attention\{padding:12px 16px 14px;border-color:var\(--line\);box-shadow:inset 3px 0 0 var\(--warn\)\}/);
assert.match(css,/#attention \.attention-head>strong\{font:500 11px var\(--mono\);/);
assert.match(css,/#attention \.attention-item\{margin-top:6px;padding:10px 12px;border:0;border-radius:10px;background:var\(--surface\)\}/);
assert(css.indexOf('/* Meeting review card (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Attention look regression PASS: amber edge, mono head, inset checks.');
