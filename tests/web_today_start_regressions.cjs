const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Today, Start here (2026-12-19, Stitch): a library without meetings and work shows three first steps.
assert.match(app,/const fresh=!\(state\.meetings\|\|\[\]\)\.length&&!\(itemsData\.items\|\|\[\]\)\.length;/);
assert.match(app,/\['01','Record a meeting',[^\]]*'New meeting',\(\)=>\$\('new-meeting'\)\.click\(\)\]/);
assert.match(app,/\['02','Import a recording',[^\]]*'Import…',\(\)=>perform\(\(\)=>openImport\(\)\)\]/);
assert.match(app,/\['03','Add your people',[^\]]*'Open People',\(\)=>openSettings\('speakers'\)\]/);
// Start here replaces the quiet note; a library with work keeps it.
assert.match(app,/start\.append\(el\('h2','','Start here'\),steps\);body\.append\(start\);\}\n else if\(!shown\)body\.append\(emptyNote\('Nothing else needs you now\.'\)\);/);
assert.match(css,/\.today-start-steps\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(200px,1fr\)\);gap:10px\}/);
assert.match(fs.readFileSync('AGENTS.md','utf8'),/A library without meetings and work shows Start here/);
assert(css.indexOf('/* Today, Start here (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Today start regression PASS: three first steps for a new library, quiet note otherwise.');
