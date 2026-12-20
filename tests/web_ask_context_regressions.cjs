// What the answer may read (2026-12-20, Ask Atlanta PR 3): one explicit context, sent with the question and shown.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const nodes={};const node=id=>nodes[id]??={value:'',checked:false,hidden:false,options:[],children:[],replaceChildren(...n){this.children=n;this.options=n;}};
const c=vm.createContext({$:node,state:{projects:{series:[{id:'s1',name:'Daily',project_id:null}]},people:[{id:'p1',name:'Ana'}],meetings:[]},option:(t,v)=>({t,v}),personOptions:people=>people.map(p=>({t:p.name,v:p.id})),
 projectShort:p=>p.name,projectList:()=>[],withDate:t=>t,el:()=>({}),findRelated:()=>false,document:{createTextNode:t=>({t})}});
vm.runInContext(slice('const askChosenMeetings=','async function runFind('),c);
const scope=()=>JSON.parse(JSON.stringify(c.askScope()));
node('find-context').value='all';assert.deepEqual(scope(),{kind:'all'});
node('find-context').value='project';node('find-project').value='lift';assert.deepEqual(scope(),{kind:'project',project_id:'lift',related:false});
node('find-project').value='';assert.throws(()=>c.askScope(),/Choose a project/);
node('find-context').value='series';c.drawAskContext();assert.equal(node('find-series').hidden,false);node('find-series').value='s1';assert.deepEqual(scope(),{kind:'series',series_id:'s1'});
node('find-context').value='person';c.drawAskContext();node('find-person').value='p1';assert.deepEqual(scope(),{kind:'person',person_id:'p1'});
node('find-context').value='range';node('find-from').value='2026-12-01';assert.throws(()=>c.askScope(),/both dates/);node('find-to').value='2026-12-20';assert.deepEqual(scope(),{kind:'range',from:'2026-12-01',to:'2026-12-20'});
node('find-context').value='meetings';assert.throws(()=>c.askScope(),/at least one meeting/);vm.runInContext("askChosenMeetings.add('m1')",c);assert.deepEqual(scope(),{kind:'meetings',meeting_ids:['m1']});
assert.match(html,/<option value="person">A person · work facts only<\/option>/);
for(const use of ["scope=askScope(),result=await api('/api/ask',{question,project,ai:false,related,scope});","body:JSON.stringify({question,project,related,scope,approval})","'Reads: '+(result.scope?.label||'All meetings')"])assert(app.includes(use),use);
console.log('Ask context PASS: every context builds its scope, missing choices are named, the label shows what the answer reads.');
