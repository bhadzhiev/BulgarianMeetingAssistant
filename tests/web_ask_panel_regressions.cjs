// Ask Atlanta (2026-12-20, Ask Atlanta PR 5): the panel beside every page, contexts from the page, multi-turn chat.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const nodes={};const node=id=>nodes[id]??={value:'',hidden:true,checked:false,children:[],attrs:{},addEventListener(){},options:[],setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...n){this.children=n;},append(...n){this.children.push(...n);},focus(){},prepend(){},scrollTop:0,scrollHeight:0};
const calls=[];let approval='tok';
const c=vm.createContext({$:node,view:'detail',detail:{id:'m1',series_id:'s1',project_id:'p1'},state:{settings:{summarizer:'local'}},option:(t,v)=>({t,v}),icon:()=>({}),
 el:(tag,cls,text)=>({tag,cls,text,children:[],append(...n){this.children.push(...n);}}),btn:(cls,text,run)=>({text,run}),markdownBlock:t=>({md:t}),answerBlock:ai=>({answer:ai.answer}),sourceChip:s=>({textContent:s.meeting_title}),sourceListen:()=>({}),askEvidence:()=>[],
 askApprovalFor:async()=>approval,api:async(path,body)=>{calls.push([path,body]);if(body.fail)throw Object.assign(new Error('Approve again.'),{status:409});return {ai:{found:true,answer:'Answer '+calls.length,cited:[1]},sources:[{meeting_title:'Weekly'}]};},
 perform:fn=>fn(),time:s=>String(s),document:{body:{classList:{add(){},remove(){}}}},askApproval:null});
vm.runInContext('let excerptSelection=null,notesSelection=null;'+slice('let askChat={scopeKey:null,turns:[]}','function renderProcessingTime(){'),c);
(async()=>{
 const asks=()=>calls.filter(x=>x[0]==='/api/ask');
 assert.deepEqual([...c.askContexts()].map(x=>x[0]),['meeting','transcript','notes','series','project','all'],'a meeting offers its own contexts');
 c.openAskPanel();assert.equal(node('ask-panel').hidden,false);assert.equal(node('ask-context').value,'meeting');
 await c.sendAskPanel('What was decided?');await c.sendAskPanel('Who had to do it?');
 assert.deepEqual(JSON.parse(JSON.stringify(asks()[0][1])),{question:'What was decided?',scope:{kind:'meeting',meeting_id:'m1'},approval:'tok',history:[]});
 assert.deepEqual(JSON.parse(JSON.stringify(asks()[1][1].history)),[{question:'What was decided?',answer:'Answer 1'}],'the follow-up carries the earlier turn');
 // Another context starts a new chat; Not now sends nothing; no provider gives passages only.
 node('ask-context').value='all';node('ask-context').onchange();assert.equal(vm.runInContext('askChat.turns.length',c),0);
 approval=null;await c.sendAskPanel('What changed?');assert.equal(vm.runInContext('askChat.turns[0].note',c),'Nothing was sent to the AI.');assert.equal(asks().length,2);
 c.state.settings.summarizer='none';await c.sendAskPanel('Risks?');assert.equal(asks().at(-1)[1].ai,false);
 c.view='projects';node('workspace-project').value='p9';assert.deepEqual([...c.askContexts()].map(x=>x[0]),['project','project-related','all']);
 // Ask AI on a selection: the selected words are the only source, with their own suggestions.
 c.view='detail';vm.runInContext("excerptSelection=null;notesSelection={quote:'The pump must be replaced.'}",c);c.state.settings.summarizer='local';approval='tok';calls.length=0;
 vm.runInContext('askAboutSelection()',c);assert.equal(node('ask-context').value,'selection');
 assert.equal(node('ask-suggestions').children[0].text,'Explain this');
 await c.sendAskPanel('Explain this');assert.deepEqual(JSON.parse(JSON.stringify(asks()[0][1].scope)),{kind:'selection',meeting_id:'m1',text:'The pump must be replaced.',start:null});
 assert.match(html,/data-selection-act="ask">Ask AI<\/button>/);
 assert.match(html,/<button id="ask-open" class="ask-trigger secondary small-action" type="button" aria-controls="ask-panel" aria-expanded="false" title="Ask Atlanta">Ask<\/button>/);
 assert.match(html,/<aside id="ask-panel" class="ask-panel" aria-labelledby="ask-panel-title" hidden>/);
 console.log('Ask panel PASS: contexts from the page, follow-ups carry earlier turns, a new context starts a new chat, Not now and no provider.');
})().catch(e=>{console.error(e);process.exitCode=1;});
