// One action has one word in every place, and the words follow docs/terminology.md (2026-12-17).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),status=fs.readFileSync('web/status.js','utf8'),terms=fs.readFileSync('docs/terminology.md','utf8'),page=app+html+status;
for(const old of ['Accept into My Work',"'Reject'","'Dismissed'",'Dismissed: ','Proposal dismissed','Clear all local','Clear reports','Remove the GitHub token','snooze, dismiss'])assert.ok(!page.includes(old),'the page does not say '+old);
// A background job is not a proposal: it keeps Dismiss, and nothing else says it.
assert.equal(app.split("'Dismiss'").length-1,1);assert.match(app,/actionBtn\('quiet small-action','Dismiss',async\(\)=>\{jobsData=await api\('\/api\/jobs\/dismiss'/);
// The Inbox holds proposals (Skipped); the lists hold accepted items (Hidden). The stored state stays `dismissed`.
const filters=vm.runInNewContext('('+app.match(/const STATUS_FILTERS=(\{.*?\});/)[1]+')');
for(const kind of ['task','decision'])assert.equal(filters[kind].find(([key])=>key==='dismissed')[1],'Hidden');
assert.match(app,/value==='dismissed'\?'Skipped':value\[0\]\.toUpperCase\(\)\+value\.slice\(1\)\);b\.onclick=\(\)=>\{proposalFilter=value;/);
assert.match(app,/item\.dismissed\?'Restore to My Work':'Hide item'/);assert.match(app,/\{dismissed:true\},'Hidden: '\+item\.text/);
assert.equal(app.split("'Restore to My Work'").length-1,1,'a proposal says Restore proposal');
assert.match(app,/ask\('Delete all local repository reports[^']*',\{ok:'Delete reports',danger:true\}\)/);assert.match(app,/ask\('Disconnect GitHub on this Mac\?[^']*',\{ok:'Disconnect',danger:true\}\)/);
for(const term of ['Accept task','Skip proposal','Hide item','Dismiss','Forget key','Disconnect','Backup'])assert.ok(terms.includes('| **'+term+'** |'),'the list has '+term);
console.log('One word PASS: accept, skip, hide, delete and disconnect each have one label.');
