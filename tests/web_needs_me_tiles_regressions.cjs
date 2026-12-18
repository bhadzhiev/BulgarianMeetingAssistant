// Needs me and Search & ask (2026-12-18, Stitch): the profile and the counts in one row of tiles, an empty group takes no
// section, and the privacy line of Search & ask is an info row, not a success row.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const at=app.indexOf('function renderManagerAttention(');const code=app.slice(at,app.indexOf('\n}\n',at)+3);
const node=(tag,cls,text)=>({tag,className:cls||'',textContent:text||'',children:[],value:'',append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;},setAttribute(){}});
const box=node('div','panel'),text=n=>[n.textContent,...n.children.map(text)].join('|');
const c=vm.createContext({$:()=>box,el:node,option:(t,v)=>node('option','',t),actionBtn:(cls,label)=>node('button',cls,label),state:{people:[{id:'p',name:'Ana'}]},
 selfPrompt:()=>null,attentionLine:row=>node('div','line',row.text),emptyNote:t=>node('p','empty',t),perform:f=>f(),loadTeam:()=>{},store(){},managerSelf:''});
vm.runInContext(code,c);
c.renderManagerAttention({series:[],person_id:'p',groups:{decisions:[{text:'Pick a vendor'}],help:[],checks:[]}});
const me=box.children.find(n=>n.className==='attention-me');
assert.deepEqual(me.children.map(text).slice(1),['|Decisions waiting|1|See below','|Promises open|0|Nothing now','|Results to check|0|Nothing now']);
assert.equal(me.children[0].className,'today-tile attention-pick','the profile picker leads the row');
assert.deepEqual(box.children.filter(n=>n.tag==='section').map(n=>text(n).split('|').find(Boolean)),['Daily stand-ups','Waiting for a decision · 1'],'empty groups take no section');
c.renderManagerAttention({series:[],person_id:'',groups:{decisions:[],help:[],checks:[]}});
assert.match(text(box.children.find(n=>n.className==='attention-me')),/Results to check\|0\|Choose a profile/);
assert(box.children.some(n=>n.tag==='section'&&n.children[0].textContent==='Results to check'),'without a profile the checks still ask for one');
assert.doesNotMatch(code,/api\(/);
assert.match(html,/<p class="below-card prepare-source info">The answer uses only the passages/);
assert.match(css,/\.prepare-source\.info\{justify-content:flex-start;max-width:none;text-align:left;color:var\(--info\);background:var\(--info-soft\)/);
console.log('Needs me tiles PASS: profile and counts in one row, no empty sections, the search privacy line in the info tone.');
