const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Recent meetings without a meeting (2026-12-19, in Library since the same day): the note shows in a dashed box across the row.
assert.match(app,/\$\('library'\)\.classList\.toggle\('empty',!rows\.length\);if\(!rows\.length\) \$\('library'\)\.append\(el\('p','empty-library',query\|\|filter\?'No matching meetings\.':'No recent meetings\.'\)\);/);
const rule=css.indexOf('.recent-meetings .empty-library{grid-column:1/-1;margin:0;padding:8px 10px;border:1px dashed var(--line);border-radius:8px}');
assert.notEqual(rule,-1);assert(rule<css.indexOf('/* One button scale'),'the button scale stays the last word');
assert(!css.includes('.sidebar #library'),'the sidebar has no recent list');
console.log('Recent empty regression PASS: the note has room and a dashed box.');
