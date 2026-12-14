const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// The date and time stay on one line beside the event.
assert.match(css,/\.history-date\{flex:none;width:auto;min-width:118px;white-space:nowrap;/);
// Every event reads as words; a confirmation reads "Confirmed for".
const c=vm.createContext({});vm.runInContext(slice('const EVENT_LABELS=','\nfunction historyBlock'),c);
assert.equal(vm.runInContext('eventLabel',c)('meeting_review_confirm'),'Confirmed for');
assert.equal(vm.runInContext('eventLabel',c)('some_new_event'),'Some new event');
// A repeated event right after itself shows once, with the count; a change or a text is never folded.
const block=slice('function historyBlock(','\n}\n');
assert.match(block,/last\.times=\(last\.times\|\|1\)\+1;continue;/);
assert.match(block,/!Object\.keys\(event\.changes\|\|\{\}\)\.length&&!Object\.keys\(last\.changes\|\|\{\}\)\.length&&!event\.text&&!last\.text/);
assert.match(block,/' · '\+event\.times\+' times'/);
// A status change reads as its label.
assert.match(block,/name==='status'\?\(\{\.\.\.DECISION_LABELS,open:'Open',done:'Done'\}\)\[value\]\|\|value:/);
console.log('History PASS: one-line date, readable event names, repeated events folded with a count, status labels.');
// A light list row (projects, decisions, questions) has no history: the block reads the full item when it opens.
{const calls=[],errors=[];class Box{constructor(tag,cls,text){this.tag=tag;this.children=[];this.textContent=text||'';this.dataset={};this.open=false;this.listeners={};}append(...n){this.children.push(...n);}addEventListener(k,f){this.listeners[k]=f;}get firstChild(){return this.children[0];}get lastChild(){return this.children.at(-1);}}
 const v=vm.createContext({el:(t,c,x)=>new Box(t,c,x),calls,errors,error:m=>errors.push(m),dateTime:x=>x,eventLabel:x=>x,meetingLabel:()=>'',projectList:()=>[],state:{},DECISION_LABELS:{},
  api:async url=>{calls.push(url);return {item:{id:'i1',history:[{event:'created',at:'2026-12-01'},{event:'updated',at:'2026-12-02'}]}};}});
 vm.runInContext(block+'\n}',v);
 const box=vm.runInContext("historyBlock({id:'i1',links:[]},{})",v);
 assert.equal(box.children[0].textContent,'History');assert.equal(calls.length,0,'nothing is read before the person opens it');
 box.listeners.toggle();assert.equal(calls.length,0,'a close does not read');
 box.open=true;box.listeners.toggle();box.listeners.toggle();
 setTimeout(()=>{assert.deepEqual(calls,['/api/items/i1']);assert.equal(box.children[0].textContent,'History · 2');assert.equal(box.children.at(-1).tag,'ol');assert.equal(box.children.at(-1).children.length,2);assert.deepEqual(errors,[]);
  console.log('History PASS: a light row reads its history once, when it opens.');},0);}
