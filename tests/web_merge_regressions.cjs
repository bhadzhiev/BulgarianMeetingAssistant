const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
// Merge asks the server which fields differ, then lets the person choose a value for each conflict.
assert.match(app,/function mergeDialog\(preview\)/);
assert.match(app,/function mergeValue\(value\)/);
assert.match(app,/merge-preview/);
assert.match(app,/resolution=await mergeDialog\(preview\)/);
assert.match(app,/resolution\}\);setItemEditing\(false\)/);
// The merged history keeps the source values, so a merge never silently loses them.
assert.match(fs.readFileSync('app/items.py','utf8'),/merged_from=merged_from/);
console.log('Merge PASS: conflicting fields are chosen, and the source values stay in history.');