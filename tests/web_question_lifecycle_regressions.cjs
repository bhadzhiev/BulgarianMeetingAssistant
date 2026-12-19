const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
// Questions PR 3 (2026-12-19): Open, Asked, Answered and Not needed; asked to, raised by, due date, partial answers.
assert.match(app,/const QUESTION_STATES=\{open:'Open',asked:'Asked',answered:'Answered',not_needed:'Not needed'\};/);
const list=app.slice(app.indexOf('function renderTrackedQuestions('),app.indexOf('\n}\n',app.indexOf('function renderTrackedQuestions(')));
assert.match(list,/\[\['all','All questions'\],\['raised','Raised by me'\],\['mine','For me'\],\['waiting','Waiting for others'\]\]/,'the views of My Work');
assert.match(list,/questionView==='waiting'\?q\.status==='asked'&&!mine\(q\.asked_to\)/);
assert.match(list,/Object\.entries\(QUESTION_STATES\)\.map\(\(\[key,label\]\)=>\[key,label\+' · '\+counted\.filter\(q=>q\.status===key\)\.length\]\)/);
assert.match(list,/questionSearchBox\.placeholder='Search questions…'/);
assert.match(list,/sort\(\(a,b\)=>Number\(questionOverdue\(b\)\)-Number\(questionOverdue\(a\)\)/,'overdue questions first');
assert(!/Previous|Next page|Show more/.test(list),'no paging');
// The helpers: Asked counts as open; a past due date of an open question is overdue; a closed one never is.
const helpers=app.slice(app.indexOf('function questionOpen('),app.indexOf('function questionBadge('));
const c=vm.createContext({state:{task_summary:{today:'2026-12-19'}}});vm.runInContext(helpers,c);
assert.equal(c.questionOpen({status:'asked'}),true);assert.equal(c.questionOpen({status:'not_needed'}),false);
assert.equal(c.questionOverdue({status:'asked',due_date:'2026-12-18'}),true);assert.equal(c.questionOverdue({status:'answered',due_date:'2026-12-18'}),false);
// The panel: the state, the people, the due date, the reason for Not needed and the partial mark; one save for each part.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(panel,/stateSelect\.append\(option\('Open','open'\),option\('Asked','asked'\),option\('Not needed','not_needed'\)\);/,'Answered comes only with an answer');
assert.match(panel,/personField\('Asked to',q\.asked_to\)/);assert.match(panel,/personField\('Raised by',q\.raised_by\)/);
assert.match(panel,/partialLabel\.append\(partial,' Partial answer · the question stays open'\);/);
assert.match(panel,/current=await api\('\/api\/work\/question_meta',\{id:current\.id,revision:current\.revision,changes\}\);/);
assert(panel.indexOf("'/api/work/question_meta'")<panel.indexOf("'/api/work/question',written"),'the lifecycle saves before the answer, with its revision');
assert.match(app,/changes:\{state:q\.asked_to\?'asked':'open'\}/,'Open again goes back to the person it was asked to');
assert.match(css,/\.question-due\.overdue\{color:var\(--danger-ink\);font-weight:var\(--weight-medium\)\}/);
console.log('Question lifecycle regression PASS: four states, views, filters, search, people, due date and partial answers.');
