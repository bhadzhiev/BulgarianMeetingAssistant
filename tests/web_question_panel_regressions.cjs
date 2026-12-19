const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
// Questions PR 1 (2026-12-19): one question panel from every place, its address, Copy link and Jump to.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(app,/function questionLink\(id\)\{return location\.origin\+'\/\?view=work&tab=questions&question='\+encodeURIComponent\(id\);\}/);
assert.match(panel,/if\(!q\|\|q\.kind!=='question'\)throw new Error\('This question is no longer available\.'\);/);
assert.match(panel,/navigator\.clipboard\.writeText\(questionLink\(q\.id\)\)/,'Copy link');
assert.match(panel,/taskFormLayout\(\[label\('Question',text\),answerBox,possible,finder,attribution,\.\.\.\(versions\.length\?\[history_\]:\[\]\),context,history\],\[status,reasonLabel,askedLabel,raisedLabel,dueLabel,projectAssignment\(q\),blockBox,tasks\],'Question parameters'\)/,'the Edit task layout');
// Save writes only what changed: the text through the item, the answer through the question action.
assert.match(panel,/if\(!draft&&value!==q\.text\)current=await api\('\/api\/items\/'\+q\.id,\{text:q\.text,revision:q\.revision,changes:\{text:value\}\}\);/);
assert.match(panel,/if\(!draft&&answerChanged&&\(written\|\|q\.answer\)\)current=await api\('\/api\/work\/question',written\?\{id:current\.id,revision:current\.revision,\.\.\.answerBody\(\)\}:\{id:current\.id,revision:current\.revision,answer:null\}\);/);
assert.match(panel,/answerBody=\(\)=>\(\{answer:written,answered_by:answerPerson\(by\.value\),answer_sources:sources,recorded_by:managerSelf\?\{person_id:managerSelf\}:null,partial:partial\.checked\}\)/);
assert.match(panel,/editorDirty\.set\('question-panel',editing\)/,'unsaved edits ask before they go');
assert.match(panel,/taskPanelId='';questionPanelId=q\.id;showTaskPanel\(dialog\);syncRoute\(true\);/);
// The address opens the panel; closing it or opening a task removes the address.
assert.match(app,/q\.set\('tab',workTab\);if\(questionPanelId\)q\.set\('question',questionPanelId\);/);
assert.match(app,/if\(\/\^\[a-f0-9\]\{16\}\$\/\.test\(q\.get\('question'\)\|\|''\)\)await openQuestionPanel\(q\.get\('question'\)\);/);
assert.match(app,/editorDirty\.clear\('question-panel'\);if\(questionPanelId\)\{questionPanelId='';syncRoute\(true\);\}/);
// Jump to lists open questions; the card text and Answer… open the panel.
assert.match(app,/filter\(i=>i\.kind==='question'&&questionOpen\(i\)&&!i\.dismissed\)\.map\(i=>\(\{group:'Questions',[^\n]*run:\(\)=>openQuestionPanel\(i\.id\)\}\)\)/);
assert.match(app,/qText\.onclick=\(\)=>perform\(\(\)=>openQuestionPanel\(q\.id\)\);/);
assert.match(app,/function taskDocks\(\)\{return view==='tasks'&&\['task','questions'\]\.includes\(workTab\)&&TASK_DOCK\.matches;\}/);
assert.match(css,/\.question-context>button>span\{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis\}/);
console.log('Question panel regression PASS: one panel, its address, Copy link, Jump to and the card.');
