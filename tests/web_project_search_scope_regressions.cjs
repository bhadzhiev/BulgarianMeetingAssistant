// Project search and archive (2026-12-20): search covers every stage and says so; each card shows its stage; an archived
// project shows its milestones and risks without controls.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,className:cls,textContent:text??'',children:[],style:{setProperty(){}},classList:{add(){}},append(...n){this.children.push(...n);}});
const c=vm.createContext({el:node,state:{people:[]},AtlantaUX:require('../web/ux.js'),date:v=>v,projectDot:()=>node('span','dot'),statusBadge:({label})=>node('span','badge',label),leaveEdits:async()=>true,perform:fn=>fn()});
vm.runInContext("const PROJECT_STAGE={planning:['muted','Planning'],active:['ok','Active'],on_hold:['warn','On hold'],completed:['ok','Completed'],cancelled:['muted','Cancelled']};const PROJECT_HEALTH={};"
 +slice('function stageBadge(','\n')+slice('function projectCard(','function renderProjectBrowser('),c);
const badges=(project,everyStage)=>c.projectCard(project,{everyStage}).children[0].children.filter(n=>n.className==='badge').map(n=>n.textContent);
assert.deepEqual(badges({id:'a',name:'Alpha'},false),[],'an Active card shows no badge in its own stage');
assert.deepEqual(badges({id:'a',name:'Alpha'},true),['Active'],'in a search every card shows its stage');
assert.deepEqual(badges({id:'d',name:'Done',lifecycle:'completed'},true),['Completed']);
assert.deepEqual(badges({id:'x',name:'Old',lifecycle:'completed',archived:true},true),['Completed','Archived']);
assert(app.includes("cards.replaceChildren(...(searching?[el('p','project-search-scope','Search covers every stage.')]:[]),...rows.map(project=>projectCard(project,{everyStage:searching})));"));
assert(app.includes("search.value.trim()?'':projectStageShown"),'no stage stays selected while a search runs');
// The archive lock, in the page and in the backend.
assert.equal((app.match(/line\.append\(main,\.\.\.\(project\.archived\?\[\]:\[actions\]\)\);/g)||[]).length,2,'milestones and risks of an archived project have no controls');
const service=fs.readFileSync('app/service.py','utf8');assert.equal((service.match(/self\.projects\.require_unarchived\(body\.get\('project_id'\)\)/g)||[]).length,2);
assert.match(fs.readFileSync('web/index.html','utf8'),/aria-label="Project menu" title="Project menu: Sources and project actions"/);
console.log('Project search scope PASS: every stage, badges on each card, the archive lock, the Project menu name.');
