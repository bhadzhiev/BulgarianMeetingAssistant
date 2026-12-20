// Saved chats (2026-12-20, Ask Atlanta PR 8): saved after each answer unless temporary; reopened with a changed-evidence note.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const nodes={};const node=id=>nodes[id]??={value:'',checked:false,open:true,children:[],options:[],replaceChildren(...n){this.children=n;this.options=n;}};
const calls=[];
const c=vm.createContext({$:node,api:async(path,body)=>{calls.push([path,body]);if(path.startsWith('/api/ask/chat?'))return {id:'c1',title:'Pump',scope:{kind:'all'},scope_label:'All meetings',turns:[{question:'Q',evidence_changed:true,result:{}}]};return {id:'c1',title:'Pump'};},
 option:(t,v)=>({textContent:t,value:v}),askContexts:()=>[['all','All meetings',{kind:'all'}]],renderAskPanel(){},el:()=>({}),btn:()=>({}),ask:async()=>true,AtlantaUX:require('../web/ux.js'),perform:fn=>fn()});
vm.runInContext('let askChat={scopeKey:null,turns:[]},askPanelContexts=[["all","All meetings",{kind:"all"}]];function askPanelScope(){return {kind:"all"};}'+slice('async function saveAskChat(','async function drawAskHistory('),c);
vm.runInContext(slice('async function openAskChat(','\n}\n')+'\n}',c);
(async()=>{
 node('ask-context').value='all';node('ask-context').options=[{value:'all',textContent:'All meetings'}];
 vm.runInContext("askChat={scopeKey:'x',turns:[{question:'Q',state:'done',result:{sources:[]}}]}",c);
 node('ask-temporary').checked=true;await c.saveAskChat();assert.equal(calls.length,0,'a temporary chat is never saved');
 node('ask-temporary').checked=false;await c.saveAskChat();assert.equal(calls[0][0],'/api/ask/chats/save');assert.equal(calls[0][1].scope_label,'All meetings');assert.equal(vm.runInContext('askChat.id',c),'c1');
 await c.openAskChat('c1');assert.equal(node('ask-context').value,'saved');assert.match(vm.runInContext('askChat.turns[0].note',c),/evidence of this answer changed/);
 assert.match(html,/<input id="ask-temporary" type="checkbox"> Temporary chat · not saved/);assert.match(html,/<details id="ask-history" class="ask-history"><summary class="quiet small-action">History<\/summary>/);
 assert(app.includes("if(turn.result)await saveAskChat()"),'each answered turn saves the chat');
 console.log('Ask history PASS: temporary chats stay unsaved, a saved chat keeps its context, a reopened answer says when its evidence changed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
