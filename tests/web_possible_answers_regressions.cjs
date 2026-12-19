const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
// Questions PR 6 (2026-12-19): possible answers by code in the question panel; never an answer until the person saves.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(panel,/api\('\/api\/questions\/possible-answers',draft\?\{text:q\.text,source:q\.origin\}:\{id:q\.id\}\)/,'a draft finds them too');
assert.match(panel,/el\('p','hint','Found by words in later meetings, decisions and saved sources\. None of them answers the question until you save it\.'\)/);
assert.match(panel,/const use=btn\('secondary small-action','Use as answer',\(\)=>\{answer\.value=/,'Use as answer fills the field');
assert(!/Use as answer[^\n]*api\(/.test(panel.slice(panel.indexOf("'Use as answer'"),panel.indexOf("const drop="))),'Use as answer sends nothing');
assert.match(panel,/const drop=btn\('quiet small-action','Skip',\(\)=>\{pendingDismiss\.push\(row\.id\);/,'Skip, the word for a proposal');
assert.match(panel,/if\(pendingDismiss\.length\)current=await api\('\/api\/work\/question_meta',\{id:current\.id,revision:current\.revision,changes:\{dismiss_answers:\[\.\.\.pendingDismiss\]\}\}\);/,'a skip is kept on Save');
assert.match(panel,/\|\|pendingDismiss\.length>0;/,'an unsaved skip asks before it goes');
assert.match(panel,/row\.kind==='meeting'\?'Meeting · '\+withDate\(row\.meeting_title,row\.meeting_date\)/,'the original evidence shows');
assert.match(css,/\.possible-answer\{display:grid;gap:4px;padding:8px 12px;border:1px dashed var\(--line-strong\);/);
assert.match(css,/#task-panel label\.answer-partial\{display:flex;/);
console.log('Possible answers regression PASS: found on request, evidence shown, Use fills the field, Skip kept on Save.');
