const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
// Questions PR 2 (2026-12-19): a Markdown answer with Write and Preview, who answered, who recorded, sources, versions.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(panel,/const write=btn\('selected','Write'\),look=btn\('','Preview'\);/);
assert.match(panel,/preview\.replaceChildren\(answer\.value\.trim\(\)\?markdownBlock\(answer\.value\):el\('p','hint','Nothing to preview yet\.'\)\)/);
assert.match(panel,/by\.placeholder='A person, a name or an email'/);
assert.match(panel,/recorded_by:managerSelf\?\{person_id:managerSelf\}:null/,'the recorder is the person of This is me, never guessed');
assert.match(panel,/sources\.push\(\{kind:'link',url:value\}\)/);assert.match(panel,/sources\.push\(\{kind:'meeting',meeting_id:meetingPick\.value,/);
assert.match(panel,/history_\.append\(el\('summary','','Answer versions · '\+versions\.length\)\)/);
assert.match(panel,/el\('p','hint','No source\. An answer may stand without one\.'\)/);
// The helpers: a known name is a person, an address is an email, other words are a name; the card shows plain text.
const helpers=app.slice(app.indexOf('function answerPerson('),app.indexOf("let questionPanelId=''"));
const c=vm.createContext({state:{people:[{id:'p1',name:'Maria Ivanova'}]}});vm.runInContext(helpers,c);
assert.equal(JSON.stringify(c.answerPerson('maria ivanova')),'{"person_id":"p1"}');
assert.equal(JSON.stringify(c.answerPerson('ivan@example.com')),'{"email":"ivan@example.com"}');
assert.equal(JSON.stringify(c.answerPerson('Ivan from finance')),'{"name":"Ivan from finance"}');
assert.equal(c.answerPerson('  '),null);
assert.equal(c.answerPersonName({person_id:'p1'}),'Maria Ivanova');
assert.equal(c.plainAnswer('**Plan B** applies.\n\n- weekly copies\n- see the [plan](https://example.com/plan)'),'Plan B applies. weekly copies see the plan');
assert.match(app,/el\('p','question-answer',plainAnswer\(q\.answer\)\)/);
const at=css.indexOf('/* Answers in the question panel (2026-12-19, questions PR 2)');assert.notEqual(at,-1);assert(at<css.indexOf('/* One button scale'));
console.log('Question answers regression PASS: Markdown with preview, attribution, sources and versions.');
