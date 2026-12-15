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
assert.match(view,/api\('\/api\/increments\/report\/'\+path,\{increment_id:incrementId,revision:report\.revision,\.\.\.body\}\)/);
assert.match(view,/await change\('save',\{text:area\.value\}\)/);
assert.match(view,/Read it before you share it: it names people\./);
assert.match(view,/btn\('secondary','Copy'/);
assert.match(view,/btn\('quiet','Download \.md'/);
assert.match(view,/The dailies changed after this draft\./);
assert.match(slice('function incrementSignal(','function downloadIncrementReport('),/incrementMention\(mention\)/);
// Unsaved edits are not lost by switching the view or the increment.
assert.equal((app.match(/editorDirty\.keys\(\)\.includes\('increment-report'\)&&!\(await ask\('Leave the report without saving your edits\?'/g)||[]).length,2);
assert.match(css,/\.increment-report-text\{width:100%;min-height:420px;/);
console.log('Increment report edit PASS: code signals with quotes, save with revision, copy, download, dirty guard.');
// Lines for each person: "to improve" is 1:1-only until the manager shares it, after a warning (2026-12-14).
const people=slice('function incrementPeople(','function renderIncrements(');
assert.match(people,/team\?'To improve · team':'To improve · 1:1 only'/);
assert.match(people,/The whole team reads it\. Talk with '\+row\.person\+' first if it is new to them\./);
assert.ok(people.indexOf('await ask(')<people.indexOf("await change('share'"),'confirm before sharing');
assert.match(people,/if\(!final\)item\.append/);
assert.match(people,/Choose any line for a person’s 1:1 in Team → Reviews → Private preparation context\./);
console.log('Increment report people PASS: 1:1-only default, confirmed sharing, no change when final.');
// Finalize fixes a version; a final report is read-only until a new version; the next increment shows last time.
assert.match(view,/area\.readOnly=final;/);
assert.match(view,/if\(!final\)actions\.append\(actionBtn\('primary','Save'/);
assert.match(view,/It becomes the text the team got\. The next increment checks whether its problems are still seen\./);
assert.match(view,/if\(final\)actions\.append\(actionBtn\('secondary','New version'/);
assert.match(view,/row\.still\?'Still seen':'Not seen now'/);
assert.match(slice('function incrementSignal(','function downloadIncrementReport('),/if\(row\.kind\.includes\('no_task'\)\)main\.append\(btn\('secondary small-action','Create task…',\(\)=>perform\(\(\)=>openManualTask\(null,\{text:row\.title/);
// Planned starts (2026-12-15): the not started count of the tasks planned to start in the increment.
assert.match(app,/metric\(n\.planned_starts==null\?null:n\.not_started\+' of '\+n\.planned_starts,'Planned starts not begun','not_started'\)\);/);
console.log('Increment report versions PASS: finalize, read-only final, new version, last time, create task.');
