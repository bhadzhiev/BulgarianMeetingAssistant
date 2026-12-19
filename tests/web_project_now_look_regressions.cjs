const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Project → Now (2026-12-19, Stitch): two inset parts with mono labels, as the tiles above them.
assert.match(app,/const part=\(title,rows,empty\)=>\{const wrap=el\('div','project-now-part'\);wrap\.append\(el\('h4','',title\)\);/);
assert.match(css,/\.project-now \.project-now-part\{padding:12px 14px;border-radius:10px;background:var\(--surface\)\}/);
assert.match(css,/\.project-now \.project-now-part>h4\{margin:0 0 6px;font:500 10px var\(--mono\);/);
assert(css.indexOf('/* Project → Now (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Project now look regression PASS: inset parts with mono labels.');
