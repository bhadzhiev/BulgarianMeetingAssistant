const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
// Waiting on (2026-12-15): a team member's current name, else the saved text; only for a waiting or blocked task.
const c=vm.createContext({state:{people:[{id:'p1',name:'Maria'}]}});vm.runInContext(slice('function waitingOnName(','function personOptions(')+';this.waitingOnName=waitingOnName;',c);
assert.equal(c.waitingOnName({workflow_state:'blocked',waiting_on_person_id:'p1',waiting_on:'old'}),'Maria');
assert.equal(c.waitingOnName({workflow_state:'waiting',waiting_on:'SAP consultants'}),'SAP consultants');
assert.equal(c.waitingOnName({workflow_state:'waiting',waiting_on_person_id:'gone'}),'');
assert.equal(c.waitingOnName({workflow_state:'in_progress',waiting_on:'SAP consultants'}),'');
// The editor shows the field only in Waiting and Blocked, with the people and "Someone outside the team…".
assert.match(app,/waitWho\.append\(option\('Not set',''\),\.\.\.personOptions\(\),option\('Someone outside the team…','__outside__'\)\);/);
assert.match(app,/const drawWait=\(\)=>\{waitField\.hidden=!\['waiting','blocked'\]\.includes\(workflow\.value\);waitText\.hidden=waitWho\.value!=='__outside__';\};/);
assert.match(app,/if\(!waitField\.hidden\)\{const person=waitWho\.value&&waitWho\.value!=='__outside__'\?waitWho\.value:null,text=waitWho\.value==='__outside__'&&waitText\.value\.trim\(\)\|\|null;/);
// The card, Today's delegated work and the person's tasks in Workload name it.
assert.match(app,/if\(waitingOn\)stateFact\.after\(el\('span','task-fact task-waiting-on','Waiting on '\+waitingOn\)\);/);
assert.match(app,/task\(row\.item,row\.reason\+\(waitingOnName\(row\.item\)\?' · waiting on '\+waitingOnName\(row\.item\):''\),row\.date\)/);
assert.match(app,/waitingOnName\(\{\.\.\.task,workflow_state:task\.state\}\)&&'Waiting on '\+waitingOnName\(\{\.\.\.task,workflow_state:task\.state\}\)/);
console.log('Waiting on PASS: name or text, only while waiting, the editor, the card, Today and Workload.');
// Project Now: the next milestone, then Requires attention and the last 7 days; nothing without an overview.
const nodes=[];function el(tag,cls,text){const n={tag,cls,text:text||'',children:[],append(...k){this.children.push(...k);return this;}};nodes.push(n);return n;}
const d=vm.createContext({el,btn:(c,l,f)=>el('button',c,l),date:v=>v.split('-').reverse().join('.'),statusBadge:b=>el('span','badge',b.label),MILESTONE_STATES:{at_risk:['warn','At risk']}});
vm.runInContext(slice('function projectNowBlock(','function healthBlock(')+';this.projectNowBlock=projectNowBlock;',d);
assert.equal(d.projectNowBlock({}),null);
const box=d.projectNowBlock({overview:{next_milestone:{name:'XML contract',target_date:'2026-12-18',state:'at_risk',done:1,total:3},recent_days:7,
 attention:[{key:'blocked',text:'2 tasks blocked or waiting · on SAP consultants'}],recent:[]}});
const text=n=>typeof n==='string'?n:(n.text||'')+(n.children||[]).map(text).join('');
// Metric tiles come first (2026-12-18): the next milestone, attention and the recent changes, counted by code.
assert.equal(text(box),'NowNext milestone1/3XML contractNeeds attention1See the list belowLast 7 days0No changesNext milestone: XML contract · Due 18.12.2026 · 1 of 3 tasks done At riskRequires attention2 tasks blocked or waiting · on SAP consultantsLast 7 daysNo recorded changes.');
const none=d.projectNowBlock({overview:{next_milestone:null,recent_days:7,attention:[],recent:[]}});
assert.equal(text(none),'NowNext milestone–No open milestoneNeeds attention0Nothing nowLast 7 days0No changesRequires attentionNothing needs attention.Last 7 daysNo recorded changes.','no milestone is said once');
// The numbered jump row names the sections that the overview shows (2026-12-18).
assert.match(app,/milestoneBlock\(current\),riskBlock\(current\)\);addProjectJump\(box\);\}/);
assert.match(app,/nav\.append\(btn\('quiet project-jump-item',String\(i\+1\)\.padStart\(2,'0'\)\+' '\+title,\(\)=>section\.scrollIntoView\(\{block:'start'\}\)\)\);/);
assert.match(app,/box\.append\(\.\.\.projectHeader\(current\),projectStage\(current,data\.items\|\|\[\]\),\.\.\.\[projectSetup\(current,data\),projectNowBlock\(current\),healthBlock\(current\)\]\.filter\(Boolean\),milestoneBlock\(current\),riskBlock\(current\)\);/);
assert.match(css,/\.project-now-grid\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(240px,1fr\)\)/);
console.log('Project Now PASS: next milestone, attention, the last 7 days, above Health.');
// The weekly review adds the changes of the week; risks and milestones do not open a task.
assert.match(app,/\['newly_blocked','Became blocked or waiting'\],\['unblocked','Moved on from blocked or waiting'\],\['risks','Risks opened or closed'\],\['reached','Milestones reached'\]/);
assert.match(app,/\['milestones','risks','reached','ended'\]\.includes\(key\)\?null:\(\)=>openTaskPanel\(row\.id\)/);
console.log('Weekly changes PASS: four sections, only tasks open the editor.');
