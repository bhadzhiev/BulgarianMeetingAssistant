const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),progress=fs.readFileSync('web/task-progress.js','utf8');
// Questions PR 5 (2026-12-19): a question blocks tasks and decisions while it is Open or Asked; Make decision from the answer.
const helpers=app.slice(app.indexOf('function blockingQuestions('),app.indexOf('function blockerFact('));
const c=vm.createContext({questionOpen:q=>['open','asked'].includes(q.status),itemsData:{graph:{relationships:[{kind:'blocks',from_id:'q1',to_id:'t'},{kind:'blocks',from_id:'q2',to_id:'t'},{kind:'derives_from',from_id:'t',to_id:'q3'}]},items:[{id:'q1',kind:'question',status:'asked'},{id:'q2',kind:'question',status:'answered'},{id:'q3',kind:'question',status:'open'},{id:'t',kind:'task'}]}});
vm.runInContext(helpers,c);
assert.equal(JSON.stringify(c.blockingQuestions({id:'t'}).map(q=>q.id)),'["q1"]','an answered question no longer blocks; other links never block');
assert.equal(c.questionBlocks({id:'q2'}).length,1,'the link stays after the answer, for a reopen');
assert.match(app,/\{const blocker=typeof blockerFact==='function'\?blockerFact\(item\):null;if\(blocker\)stateFact\.after\(blocker\);\}/,'the task card');
assert.match(app,/meta\.append\(decisionBadge\(item\)\);\{const blocker=typeof blockerFact==='function'\?blockerFact\(item\):null;if\(blocker\)meta\.append\(blocker\);\}/,'the decision row');
assert.match(app,/taskFormLayout\(\[label\('Title',area\),\.\.\.\[questionBlockers\(item\)\]\.filter\(Boolean\),/,'the top of the task editor');
// The panel: Blocks with Add and Remove, applied on Save with fresh revisions; Make decision from a saved answer.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(panel,/const targetName=item=>\(item\.kind==='task'\?'Task · ':'Decision · '\)\+item\.text\+' · #'\+String\(item\.id\)\.slice\(0,6\);/,'two items with one title stay apart');
assert.match(panel,/await api\('\/api\/work\/unblock',\{id:key,revision:current\.revision\}\);current=\(await api\('\/api\/items\/'\+current\.id\)\)\.item;/);
assert.match(panel,/await api\('\/api\/work\/relate',\{from_id:current\.id,to_id:target\.id,kind:'blocks',from_revision:current\.revision,to_revision:fresh\.revision\}\);/);
assert.match(panel,/blockAdds\.length>0\|\|blockRemoves\.size>0/,'an unsaved link asks before it goes');
assert.match(panel,/await api\('\/api\/work\/make_decision',\{id:q\.id,revision:q\.revision,text:wording\.trim\(\)\}\);/);
assert.match(panel,/if\(editing\)throw new Error\('Save the question before you make a decision from it\.'\);/);
for(const kind of ['question_blocks','question_block_removed','question_answered','question_not_needed','question_reopened'])assert.match(progress,new RegExp(kind+":'"),kind+' has a label in the timeline');
console.log('Question blocking regression PASS: blocks while open, the card, the editor, Blocks in the panel, Make decision.');
