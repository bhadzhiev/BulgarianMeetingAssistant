const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
// GitHub PR 4 (2026-12-20): an approval counts as current only for the head commit; reviews refresh when an item opens.
const pick=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const c=vm.createContext({state:{people:[]},Date});vm.runInContext(pick('function ghPerson(','function renderGitHubList(')+';this.groups=ghReviews;this.meta=ghRowMeta;',c);
const p=login=>({id:login,login});
const reviews=[{state:'APPROVED',commit:'h2',person:p('now')},{state:'APPROVED',commit:'h1',person:p('before')},{state:'CHANGES_REQUESTED',commit:'h2',person:p('fix')},{state:'DISMISSED',commit:'h1',person:p('gone')}];
const g=c.groups({reviews:{reviewers:reviews}},'h2');
assert.equal(JSON.stringify([g.approved,g.earlier,g.changes,g.dismissed].map(x=>x.map(y=>y.login))),'[["now"],["before"],["fix"],["gone"]]','current, earlier, changes, dismissed');
assert.equal(c.groups({reviews},'h2').approved.length,1,'the list summary form works too');
assert.equal(c.meta({kind:'pull_request',meta:{head_sha:'h2',reviews,requested_reviewers:[],labels:[]}}),'Changes requested','changes requested wins in the list');
assert.equal(c.meta({kind:'pull_request',meta:{head_sha:'h2',reviews:[reviews[0]],requested_reviewers:[],labels:[]}}),'Approved');
assert.equal(c.meta({kind:'pull_request',meta:{head_sha:'h3',reviews:[reviews[0]],requested_reviewers:[],labels:[]}}),'','an approval of an older commit is no approval in the list');
const facts=pick('function ghFacts(','async function openGitHubItem(');
for(const label of ['Approved','Approved an earlier commit','Changes requested','Last review','Reviews read'])assert(facts.includes("add('"+label+"'"),label);
assert.match(facts,/add\('Reviews','Read when you open this pull request'\)/);
const open=pick('async function openGitHubItem(','\n const head=');
assert.match(open,/r\.kind==='pull_request'&&r\.available&&\(!r\.meta\?\.reviews\|\|Date\.now\(\)\/1000-r\.meta\.reviews\.fetched_at>600\)&&Date\.now\(\)-\(ghReviewAsked\[key\]\|\|0\)>600000&&!chatMacBusy\(\)/,'refresh on open, once per ten minutes, not while recording');
console.log('GitHub reviews regression PASS: current and earlier approvals, list form, refresh on open.');
