const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};

// Since 2026-12-19 the views and the state filter choose the tracked questions; note candidates follow, collapsed.
const panel=slice("const questions=$('work-questions');",'\n}');
assert.match(panel,/questions\.append\(views,tools\)[\s\S]*trackedQuestionCard\(q\)[\s\S]*el\('details','meeting-question-candidates'\)/);
const rows=slice('function renderMeetingQuestions(','\n}\n');
assert.match(rows,/itemsData\.meeting_questions/);
assert.match(rows,/q\.kind==='decide'\?\{tone:'warn',label:'Needs your decision'\}:\{tone:'muted',label:'Open question'\}/);
// Answer and Track keep the meeting and the moment of the question.
// Since 2026-12-19 Answer… opens the draft panel, which tracks the question only on Save.
assert.match(rows,/answerQuestion\(\{text:q\.text,source\}\)/);
assert.match(rows,/graphAction\('question',\{text:q\.text,source\}\)/);
assert.match(rows,/listenButton\(q\.meeting_id,stampSeconds\(q\.evidence_timestamp\)/);
assert.doesNotMatch(html,/Open questions from your meeting notes, and the questions that you track\./);
console.log('Meeting questions PASS: My Work shows note questions, Answer and Track keep the source.');
