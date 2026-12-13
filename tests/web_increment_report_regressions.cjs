const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Team → Increments → Report: the facts by code, one confirmed AI draft, the person's edit (2026-12-13).
assert.match(app,/segmentedChoice\(choice,\[\['work','Work across dailies'\],\['report','Report'\]\],incrementView/);
assert.match(app,/if\(incrementView==='report'\)\{renderIncrementReport\(panel\);return;\}/);
console.log('Increment report view PASS: Work and Report choice.');
// Nothing is sent before the person sees the model, the host, the size and that names go with the quotes.
const draft=slice('async function draftIncrementReport(','function pollIncrementReport(');
assert.ok(draft.indexOf('await ask(')<draft.indexOf('/api/increments/report/start'),'confirm before start');
assert.match(draft,/api\('\/api\/increments\/report\/preview'/);
assert.match(draft,/their quotes with names/);
assert.match(draft,/No transcript is sent\. The draft stays on this Mac until you copy it\./);
assert.match(draft,/It replaces the saved draft and your edits to it\./);
console.log('Increment report consent PASS: preview, names and replace warning before any request.');
// The signals come from code and keep their quotes; the text is edited, saved with its revision, copied or downloaded.
const view=slice('function renderIncrementReport(','function renderIncrements(');
assert.match(view,/Found by Atlanta from the read dailies and the tasks, without AI\./);
assert.match(view,/\/api\/increments\/report\/save',\{increment_id:incrementId,text:area\.value,revision:report\.revision\}/);
assert.match(view,/Read it before you share it: it names people\./);
assert.match(view,/btn\('secondary','Copy'/);
assert.match(view,/btn\('quiet','Download \.md'/);
assert.match(view,/The dailies changed after this draft\./);
assert.match(slice('function incrementSignal(','function downloadIncrementReport('),/incrementMention\(mention\)/);
// Unsaved edits are not lost by switching the view or the increment.
assert.equal((app.match(/editorDirty\.keys\(\)\.includes\('increment-report'\)&&!\(await ask\('Leave the report without saving your edits\?'/g)||[]).length,2);
assert.match(css,/\.increment-report-text\{width:100%;min-height:420px;/);
console.log('Increment report edit PASS: code signals with quotes, save with revision, copy, download, dirty guard.');
