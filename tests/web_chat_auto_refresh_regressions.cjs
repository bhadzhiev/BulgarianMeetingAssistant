const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
// Chat PR 2 (2026-12-20): Chat refreshes itself while it is visible, never during a recording or processing, waits after a
// failure, and a refresh keeps the reading place.
const pick=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const c=vm.createContext({state:{active:null,meetings:[{status:'ready'}]},Date});vm.runInContext(pick('function chatMacBusy(','\nfunction renderChatList(')+';this.busy=chatMacBusy;this.due=chatRetryDue;',c);
assert.equal(c.busy(),false);c.state.active={id:'x'};assert.equal(c.busy(),true,'a recording pauses Chat');c.state.active=null;c.state.meetings=[{status:'processing'}];assert.equal(c.busy(),true,'processing pauses Chat');
assert.equal(c.due({}),true);assert.equal(c.due({sync_error:{retry_after:Date.now()/1000+60}}),false,'a failure waits');assert.equal(c.due({sync_error:{retry_after:Date.now()/1000-1}}),true);
assert.match(app,/const CHAT_LIST_AGE=10\*60000,CHAT_QUIET_DAYS=30,CHAT_OPEN_AGE=2\*60000,CHAT_AUTO_GAP=60000,CHAT_TICK=60000;/);
assert.match(app,/if\(status\.connected&&view==='tasks'&&workTab==='chat'&&!document\.hidden\)chatTimer=setTimeout\(\(\)=>perform\(loadChat\),status\.job\.running\?1500:CHAT_TICK\);/,'a tick each minute while Chat is visible');
assert.match(app,/document\.addEventListener\('visibilitychange',\(\)=>\{if\(!document\.hidden&&view==='tasks'&&workTab==='chat'\)perform\(loadChat\);\}\);/,'back to the window checks at once');
assert.match(app,/!status\.job\.running&&!chatMacBusy\(\)&&chatRetryDue\(discovery\)&&Date\.now\(\)-chatDiscoveredAt>CHAT_LIST_AGE/,'the list waits for recordings and failures too');
// The reader keeps its place and focus on a refresh of the same conversation.
const reader=pick('async function renderConversation(','\n// A click picks');
assert.match(reader,/if\(same&&shown===chatShown\)\{renderChatActions\(picked\);return;\}/,'an unchanged conversation is not drawn again');
assert.match(reader,/if\(same\)\{body\.scrollTop=atBottom\?body\.scrollHeight:top;return;\}\n readerFocus\(box\);/,'the same conversation keeps its place and focus');
assert.match(reader,/'Sync failed: '\+sync\.sync_error\.message\+' Atlanta tries again at '/);
assert.match(app,/\?' · new activity':''/,'the list marks newer activity than the last sync');
console.log('Chat auto refresh regression PASS: visible ticks, pauses, waits after failures, keeps the reading place.');
