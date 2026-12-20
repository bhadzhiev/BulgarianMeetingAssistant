// Approval of a conversation (2026-12-20, Ask Atlanta PR 4): one preview, reused inside the same context, asked again on 409.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const calls=[];let answer=true;
const preview={approval:'tok1',target:{provider:'local',model:'kimi',endpoint:'https://api.example.com/v1'},scope:{label:'All meetings'},included:['notes','transcript passages'],excluded:['Gmail, Google Chat and GitHub'],meetings:66,passages:120,sent_passages:40,characters:15800,note:'Follow-up questions may send other passages.'};
const c=vm.createContext({AtlantaUX:require('../web/ux.js'),api:async(path,body)=>{calls.push([path,body]);return preview;},ask:async(text,options)=>{calls.push(['ask',text,options.ok]);return answer;}});
vm.runInContext(slice('let askApproval=null;','// The check for confirmed decisions'),c);
(async()=>{
 const text=c.askPreviewText(preview);
 for(const part of ['Provider: Configured API · kimi · https://api.example.com/v1','Reads: All meetings','Includes: notes, transcript passages','Never included: Gmail, Google Chat and GitHub','Eligible: 66 meetings · 120 passages · the first request sends 40 passages, about 15,800 characters','Follow-up questions'])assert(text.includes(part),part);
 assert.equal(await c.askApprovalFor('q',{kind:'all'}),'tok1');assert.equal(calls[1][2],'Send to kimi');
 calls.length=0;assert.equal(await c.askApprovalFor('another question',{kind:'all'}),'tok1');assert.deepEqual(calls,[],'a follow-up in the same context asks nothing');
 assert.equal(await c.askApprovalFor('q',{kind:'person',person_id:'p'}),'tok1');assert.equal(calls[0][0],'/api/ask/preview','another context asks again');
 answer=false;vm.runInContext('askApproval=null',c);assert.equal(await c.askApprovalFor('q',{kind:'all'}),null,'Not now sends nothing');
 for(const use of ["const approval=await askApprovalFor(question,scope);if(!approval){written.append(el('p','hint','Nothing was sent to the AI.'));return;}","body:JSON.stringify({question,project,related,scope,approval})",
  "if(response.status===409&&/Approve/.test(full.error||'')){askApproval=null;"])assert(app.includes(use),use);
 console.log('Ask approval PASS: the preview text, reuse inside one context, a new context asks, Not now sends nothing, 409 asks again.');
})().catch(e=>{console.error(e);process.exitCode=1;});
