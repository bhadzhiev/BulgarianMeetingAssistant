const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Project timeline (2026-12-19, Stitch): mono stage labels, an arrow before a later stage, a mono line for missing links.
assert.match(app,/column\.append\(el\('h4','',title\),content\)/);
assert.match(css,/\.trace-stage h4\{font:500 10px var\(--mono\);/);
// The arrow sits in the label, so a wrapped column on a narrow window never starts with a stray arrow on its line.
assert.match(css,/\.trace-stage\+\.trace-stage h4::before\{content:'→';/);
assert.match(css,/\.trace-card>\.trace-missing\{font:500 11px var\(--mono\);/);
assert(css.indexOf('/* Project timeline (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Trace look regression PASS: mono stage labels, arrow between stages, mono missing line.');
