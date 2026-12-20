const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
// Chat PR 3 (2026-12-20): you are users/<account id> from the server; names come from the people by id.
assert(!app.includes('guessChatSelf'),'no guess from the most frequent name');
assert.match(app,/chatSelf=status\.self_id\|\|'';/);
assert.match(app,/\(chatSelf&&m\.sender_id===chatSelf\?' mine':''\)/,'your messages by id');
assert.match(app,/const grouped=previous&&\(previous\.sender_id\|\|previous\.sender\)===\(m\.sender_id\|\|m\.sender\)/,'grouping by id');
const pick=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const c=vm.createContext({});vm.runInContext(pick('function chatPeople(','\nasync function chatAction(')+';this.label=chatLabel;',c);
const people=[{id:'users/me',name:'Owner',me:true},{id:'users/1',name:'Maria Ivanova',me:false},{id:'users/2',name:'Maria',me:false}];
assert.equal(c.label({label:'Team room',people}),'Team room','a named space keeps its name');
assert.equal(c.label({label:'spaces/x',people}),'Maria Ivanova, Maria','you are left out of the name');
assert.equal(c.label({label:'spaces/x',people:[people[0]]}),'Owner','a chat with only your messages shows you');
assert.equal(c.label({label:'spaces/x',type:'DIRECT_MESSAGE',people:[],count:0}),'Direct message · not synced yet');
assert.equal(c.label({label:'spaces/x',type:'GROUP_CHAT',people:[],count:3}),'Group chat');
console.log('Chat identity regression PASS: you by id, names by the people of the conversation.');
