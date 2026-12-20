const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Project → Work (2026-12-19, Stitch): New task, the kind and the task state stand in one toolbar row.
assert.match(app,/const tools=el\('div','workspace-work-tools'\);box\.append\(tools\);/);
assert.match(app,/,'work'\)\)tools\.append\(actionBtn\('primary','New task in this project',\(\)=>openManualTask\(\)\),actionBtn\('secondary add-existing-open','Add existing work',/);
assert.match(app,/renderWorkspace\(\);syncRoute\(true\);\};tools\.append\(filter\);/);
assert.match(app,/   tools\.append\(choices\);\n/);
// The history search and the lists stay below the row.
assert.match(app,/search\.oninput=\(\)=>\{workspaceHistoryQuery=search\.value;workspaceHistoryLimit=20;draw\(\);\};box\.append\(search\);/);
assert.match(css,/\.workspace-work-tools\{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 12px\}/);
assert.match(css,/\.workspace-work-tools>select\{width:auto;min-width:180px;max-width:280px;margin:0\}/);
assert(css.indexOf('/* Project → Work (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Project work tools regression PASS: one toolbar row, search and lists below.');
