const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
// Questions PR 4 (2026-12-19): Answer… from the meeting notes, My Work, Prepare me, Search and Today. A question of the notes
// that nobody tracks opens as a draft and becomes tracked only on Save; a tracked one of the same line opens instead.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(panel,/if\(draft\)q=\{id:'',kind:'question',text:draft\.text,status:'open',origin:draft\.source,/);
assert.match(panel,/el\('span','task-panel-id',draft\?'Not tracked yet':/);
assert.match(panel,/text\.readOnly=!!draft;/,'the text must match the meeting line');
assert.match(panel,/if\(draft\)current=await api\('\/api\/work\/question',\{text:q\.text,source:q\.origin,\.\.\.\(written\?answerBody\(\):\{\}\)\}\);/,'Save tracks the draft');
assert.match(panel,/if\(!editing\)\{dialog\.close\(\);return;\}/,'Save without a change tracks nothing');
assert.match(panel,/footer\.append\(\.\.\.\(questionOpen\(q\)&&!draft\?\[make,linkTask\]:\[\]\),\.\.\.\(q\.answer&&!draft\?\[decide\]:\[\]\),\.\.\.\(draft\?\[\]:\[mail\]\),close,save\);/);
// The tracked question of the same meeting line wins.
const find=app.slice(app.indexOf('function trackedQuestionFor('),app.indexOf('async function openQuestionPanel('));
const c=vm.createContext({itemsData:{items:[{id:'q1',kind:'question',text:'Which port? ',origin:{meeting_id:'m',evidence_timestamp:'00:01:02'}}]},openQuestionPanel:x=>x});vm.runInContext(find,c);
assert.equal(c.answerQuestion({text:'Which port?',source:{meeting_id:'m',evidence_timestamp:'00:01:02'}}),'q1');
assert.equal(typeof c.answerQuestion({text:'Which port?',source:{meeting_id:'m',evidence_timestamp:'00:09:09'}}),'object','another moment is another question');
assert.equal(c.answerQuestion({text:'x',source:{meeting_id:'m'},item_id:'q9'}),'q9');
// The entry points.
assert.match(app,/const answerNow=btn\('secondary small-action',question\?'Open question':'Answer…',\(\)=>perform\(\(\)=>answerQuestion\(\{text:item\.text,source:\{meeting_id:detail\.id,evidence_timestamp:item\.evidence_timestamp\|\|null\},item_id:questionId\|\|null\}\)\)\)/);
assert.match(app,/btn\('secondary small-action','Answer…',\(\)=>perform\(\(\)=>answerQuestion\(\{text:q\.text,source\}\)\)\)/);
assert.match(app,/actionBtn\('secondary small-action prepare-answer','Answer…',\(\)=>answerQuestion\(\{text:question\.text,source:\{meeting_id:question\.source\.meeting_id,evidence_timestamp:question\.source\.timestamp\|\|null\}\}\)\)/);
assert.match(app,/if\(result\.kind==='question'&&\['open_questions','needs_decision'\]\.includes\(result\.field\)\)main\.append\(actionBtn\('secondary small-action result-answer','Answer…'/);
assert.match(app,/\['Questions for me',todayQuestions\(today\),'',\(\)=>openQuestionsView\('mine'\)\]/);
assert.match(app,/else if\(row\.question_id\)line\.append\(actionBtn\('secondary small-action','Answer…',\(\)=>openQuestionPanel\(row\.question_id\)\)\);/);
const today=app.slice(app.indexOf('function todayQuestions('),app.indexOf('async function openQuestionsView('));
const t=vm.createContext({itemsData:{items:[{id:'a',kind:'question',status:'asked',text:'A',asked_to:{person_id:'me'}},{id:'b',kind:'question',status:'open',text:'B',due_date:'2026-12-01'},{id:'c',kind:'question',status:'answered',text:'C',asked_to:{person_id:'me'}},{id:'d',kind:'question',status:'open',text:'D',due_date:'2026-12-30'}]},managerSelf:'me',questionOpen:q=>['open','asked'].includes(q.status),answerPersonName:p=>p?.name||''});
vm.runInContext(today,t);assert.equal(JSON.stringify(t.todayQuestions('2026-12-19').map(r=>r.question_id)),'["a","b"]','asked to me, then overdue; closed and future ones stay out');
console.log('Question entry points regression PASS: drafts, the same line once, Answer… everywhere, Today.');
