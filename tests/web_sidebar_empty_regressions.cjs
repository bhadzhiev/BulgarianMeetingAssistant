const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Sidebar, no recent meetings (2026-12-19): the note shows; before, the empty list had no height and hid it.
assert.match(app,/\$\('library'\)\.classList\.toggle\('empty',!rows\.length\);if\(!rows\.length\) \$\('library'\)\.append\(el\('p','empty-library',query\|\|filter\?'No matching meetings\.':'No recent meetings\.'\)\);/);
assert.match(css,/\.sidebar #library\.empty\{flex:0;margin-top:0\}/,'the older rule that collapsed the list');
const fix=css.indexOf('.sidebar #library.empty{flex:none}');assert(fix>css.indexOf('.sidebar #library.empty{flex:0;'),'the fix comes later, so it wins');
assert.match(css,/\.sidebar #library \.empty-library\{margin:4px 0 0;border:1px dashed var\(--side-line\);border-radius:8px\}/);
assert(fix<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Sidebar empty regression PASS: the note has room and a dashed box.');
