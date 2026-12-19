const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Weekly priorities (2026-12-19, Stitch): numbered rows; the number is decoration, the field keeps its "Priority n" label.
assert.match(app,/input\.setAttribute\('aria-label','Priority '\+\(i\+1\)\)/);
assert.match(app,/const rows=inputs\.map\(\(input,i\)=>\{const row=el\('div','weekly-priority'\),n=el\('span','weekly-priority-n',String\(i\+1\)\.padStart\(2,'0'\)\);n\.setAttribute\('aria-hidden','true'\);row\.append\(n,input\);return row;\}\);/);
assert.match(app,/form\.append\(el\('h2','','Priorities for next week'\),\.\.\.rows,note,actions\);/);
// Saving still reads the same three fields.
assert.match(app,/const values=\(\)=>inputs\.map\(i=>i\.value\.trim\(\)\)\.filter\(Boolean\);/);
assert.match(css,/\.weekly-priority\{display:grid;grid-template-columns:30px minmax\(0,1fr\);/);
assert.match(css,/\.weekly-priority:has\(input:not\(:placeholder-shown\)\)>\.weekly-priority-n\{color:var\(--green\)\}/);
assert(css.indexOf('/* Weekly priorities (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Weekly priorities look regression PASS: numbered rows, labels kept, save unchanged.');
