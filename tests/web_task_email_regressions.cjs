const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),progress=fs.readFileSync('web/task-progress.js','utf8');
// The dialog exists and closes through the shared dirty-edit guard.
for(const id of ['task-email-dialog','task-email-people','task-email-extra','task-email-subject','task-email-body','task-email-save','task-email-connect','task-email-cancel'])assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(src.includes("'task-email-dialog':{close:'task-email-close',cancel:'task-email-cancel'}"));
// One task from its card, its editor and its … menu; several tasks from the selection bar in one email.
assert.equal((src.match(/'Send by email…'/g)||[]).length,3);
assert.ok(src.includes("openTaskEmail([...taskSelection.keys()])"));
assert.ok(src.includes("api('/api/task-email/draft',{item_ids:taskEmailItems,"));
// The history names the event in words.
assert.ok(src.includes("email_draft:'Email draft saved in Gmail'"));assert.ok(progress.includes("email_draft:'Email draft saved in Gmail'"));
// The envelope distinguishes a confirmed send from a Gmail draft.
const start=src.indexOf('function emailMark('),end=src.indexOf('let taskEmailItems',start);
class Node{constructor(cls){this.className=cls;this.children=[];this.attrs={};}append(...n){this.children.push(...n);}setAttribute(k,v){this.attrs[k]=v;}}
const c=vm.createContext({el:(t,cls)=>new Node(cls),icon:()=>'svg',dateTime:v=>v,document:{createTextNode:t=>t}});
vm.runInContext(src.slice(start,end),c);
assert.equal(vm.runInContext('emailMark({})',c),null);
const mark=vm.runInContext("emailMark({email_draft:{saved_at:'09.11.2026',to:['a@b.test']}})",c);
assert.deepEqual(mark.children,['svg']);assert.ok(mark.attrs['aria-label'].includes('Email draft saved in Gmail'));assert.ok(mark.title.includes('a@b.test'));
const sent=vm.runInContext("emailMark({email_draft:{saved_at:'09.11.2026',to:['a@b.test']},history:[{event:'email_sent',at:'10.11.2026',email:{to:['c@d.test']}}]})",c);
assert.equal(sent.attrs['aria-label'],'Email sent from Atlanta · 10.11.2026 · to c@d.test');
// A light list row carries the last send as {at, email}; a send record without its email draws no recipients, not a crash.
const light=vm.runInContext("emailMark({email_sent:{at:'11.11.2026',email:{to:['e@f.test']}}})",c);
assert.equal(light.attrs['aria-label'],'Email sent from Atlanta · 11.11.2026 · to e@f.test');
assert.equal(vm.runInContext("emailMark({email_sent:{at:'11.11.2026'}})",c).attrs['aria-label'],'Email sent from Atlanta · 11.11.2026');

console.log('Task email PASS: dialog, three entry points, history label and envelope mark.');
