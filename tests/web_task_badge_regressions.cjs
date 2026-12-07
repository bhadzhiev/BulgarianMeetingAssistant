const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const at=app.indexOf('const summary=state.task_summary');
assert.notEqual(at,-1,'task badge block');
const code=app.slice(at,app.indexOf('setConnection(',at));
const badge=()=>{const node={hidden:false,textContent:'',title:'',classes:{},children:[]};
 node.classList={toggle:(name,on)=>{node.classes[name]=on;}};
 node.replaceChildren=(...parts)=>{node.children=parts;node.textContent=parts.map(part=>typeof part==='string'?part:part.textContent).join('');};
 return node;}
function render(summary){
 const node=badge();
 const context=vm.createContext({state:{task_summary:summary},$:()=>node,el:(tag,cls,text)=>({tag,cls,textContent:text}),
  AtlantaUX:{count:(n,word)=>n+' '+word+(n===1?'':'s')}});
 vm.runInContext(code,context);
 return node;
}
// A proposed task waits in the Inbox: the badge must not say zero (2026-12-07).
let node=render({open:0,overdue:0,review:0,proposed:1,suggested:0,waiting:1});
assert.equal(node.hidden,false);assert.equal(String(node.textContent),'1');
assert.match(node.title,/1 item waits for your decision/);
// Every decision queue adds up; the review tone marks it.
node=render({open:2,overdue:0,review:1,proposed:2,suggested:3,waiting:6});
assert.equal(String(node.textContent),'6');assert.equal(node.classes.review,true);
// No decision: open tasks, then overdue, as before.
node=render({open:2,overdue:0,review:0,proposed:0,suggested:0,waiting:0});
assert.equal(String(node.textContent),'2');assert.equal(node.classes.review,false);
node=render({open:2,overdue:2,review:0,proposed:0,suggested:0,waiting:0});
assert.equal(node.textContent,'2 overdue');assert.equal(node.classes.late,true);
// The word is its own element so the icon rail can hide it (2026-12-07).
assert.deepEqual(node.children.map(part=>part.cls),[undefined,'badge-word']);
console.log('Task badge PASS: proposed tasks and every review queue count toward the Tasks badge.');