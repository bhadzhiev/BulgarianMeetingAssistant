const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
// Before Create task, a similar open task or one closed in the last 30 days is offered (2026-12-02).
const at=app.indexOf('async function openManualTask(');assert.notEqual(at,-1);
const dialog=app.slice(at,app.indexOf('\nasync function ',at+10));
assert.match(dialog,/if\(!similarSeen&&!submitted\)\{\n   const found=\(\(await api\('\/api\/items\/similar',\{text:text\.value\.trim\(\),owner:ownerName\(\)\|\|null,project_id:project\.value\|\|null\}\)\)\?\.tasks\|\|\[\]\)\.filter\(t=>t\.strong\);/);
assert.match(dialog,/if\(found\.length\)\{showSimilar\(found\);return;\}/);
// The check runs before the create request, and a second Create task creates the task anyway.
assert.ok(dialog.indexOf("api('/api/items/similar'")<dialog.indexOf("api('/api/items/create'"));
assert.match(dialog,/'Choose Create task again to make a new task anyway\.'/);
// Open task, and Reopen with the same ID for a closed task; editing the title asks again.
assert.match(dialog,/btn\('secondary small-action','Open task'\)/);
assert.match(dialog,/if\(t\.state!=='open'&&item\)\{const again=btn\('secondary small-action','Reopen'\);/);
assert.match(dialog,/changeItem\(item,\{workflow_state:'todo'\}\)/);
assert.match(dialog,/text\.oninput=\(\)=>\{text\.setCustomValidity\(''\);editorDirty\.set\(dirtyKey,true\);similarSeen=false;/);
assert.match(css,/\.similar-tasks\{/);
console.log('Similar tasks PASS: Create task offers a similar open or recently closed task first; Reopen keeps the ID.');
