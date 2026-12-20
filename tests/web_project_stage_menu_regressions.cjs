// Stage changes in the project ⋯ menu (2026-12-20): one way, only the changes that the backend allows.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>{const n={tag,className:cls||'',textContent:text??'',dataset:{},children:[],classes:new Set((cls||'').split(' ').filter(Boolean)),append(...c){this.children.push(...c);}};n.classList={add:c=>n.classes.add(c)};n.remove=()=>{menu.children.splice(menu.children.indexOf(n),1);};return n;};
const marker={tag:'button',dataset:{projectSection:'settings'}},menu={children:[marker],querySelectorAll:()=>menu.children.filter(n=>n.classes?.has('project-menu-stage')),querySelector:()=>marker,
 insertBefore(n,ref){menu.children.splice(menu.children.indexOf(ref),0,n);},append(n){menu.children.push(n);}},more={open:true,querySelector:()=>menu};
const calls=[],answers=[];
const c=vm.createContext({leaveEdits:async()=>true,editProject:async()=>calls.push(['edit']),projectList:()=>[],syncRoute(){},el:node,btn:(cls,text,run)=>Object.assign(node('button',cls,text),{run}),$:id=>id==='workspace-more'?more:id==='workspace-project'?{value:'p'}:null,perform:fn=>fn(),
 ask:async(text,options)=>{calls.push(['ask',text,options.ok]);return answers.shift();},api:async(path,body)=>{calls.push(['api',body.value]);return {projects:{projects:[]}};},
 state:{},syncProjects(){},lastProjects:'',loadWorkspace:async()=>{},toast(){},questionOpen:()=>false,AtlantaTasks:require('../web/task-model.js'),AtlantaUX:require('../web/ux.js'),date:v=>v});
vm.runInContext("const PROJECT_STAGE={planning:['muted','Planning'],active:['ok','Active'],on_hold:['warn','On hold'],completed:['ok','Completed'],cancelled:['muted','Cancelled']};"+slice('function closingSummary(','function projectStage('),c);
const labels=project=>{c.renderProjectMenu(project,[]);return menu.children.filter(n=>n.dataset?.stage).map(n=>n.textContent);};
const all=()=>menu.children.filter(n=>n.tag==='button'&&n!==marker).map(n=>n.textContent);
assert.deepEqual(labels({id:'p',name:'P',lifecycle:'planning'}),['Start project','Put on hold','Cancel project…']);
assert.deepEqual(labels({id:'p',name:'P'}),['Put on hold','Complete project…','Cancel project…'],'a second render replaces the first');
assert.deepEqual(labels({id:'p',name:'P',lifecycle:'on_hold'}),['Resume project','Complete project…','Cancel project…']);
assert.deepEqual(labels({id:'p',name:'P',lifecycle:'completed'}),['Reopen project…']);assert.deepEqual(labels({id:'p',name:'P',lifecycle:'cancelled'}),['Reopen project…']);
assert.deepEqual(labels({id:'p',name:'P',lifecycle:'completed',archived:true}),[]);assert.equal(menu.children.find(n=>n.tag==='p').textContent,'Restore the project to change it or its stage.');
assert.deepEqual(all(),['Restore project','Delete project…'],'an archived project: Restore and Delete only');
assert.deepEqual((labels({id:'p',name:'P'}),all()),['Edit project','Put on hold','Complete project…','Cancel project…','Archive project…','Delete project…'],'Edit, the stage actions, Archive, then Delete apart');
assert.equal(menu.children.at(-1).className,'danger-text');assert.equal(menu.children[0],marker,'Sources stays first');
assert.deepEqual(labels({id:'__none__',name:'Unassigned'}),[]);assert.deepEqual(menu.children,[marker],'Unassigned has no stage actions');
// The backend table is the same.
const backend=fs.readFileSync('app/projects.py','utf8');assert.match(backend,/STAGE_ACTIONS = dict\(planning=\('active', 'on_hold', 'cancelled'\), active=\('on_hold', 'completed', 'cancelled'\),\n\s+on_hold=\('active', 'completed', 'cancelled'\), completed=\('active',\), cancelled=\('active',\)\)/);
(async()=>{
 // Complete warns with the remaining work and says Complete anyway; Not now changes nothing.
 c.renderProjectMenu({id:'p',name:'P'},[{kind:'task',status:'open',workflow_state:'todo'}]);const complete=menu.children.find(n=>n.dataset.stage==='completed');
 answers.push(false);await complete.run();assert.deepEqual(calls.map(x=>x[0]),['ask']);assert.equal(calls[0][2],'Complete anyway');assert.match(calls[0][1],/⚠ 1 open task/);assert.equal(more.open,false,'the menu closes');
 calls.length=0;answers.push(true);await complete.run();assert.deepEqual(calls.at(-1),['api','completed']);
 // Reopen asks; Put on hold and Start do not.
 calls.length=0;c.renderProjectMenu({id:'p',name:'P',lifecycle:'completed'},[]);answers.push(true);await menu.children.find(n=>n.dataset.stage==='active').run();
 assert.equal(calls[0][2],'Reopen project');assert.deepEqual(calls.at(-1),['api','active']);
 calls.length=0;c.renderProjectMenu({id:'p',name:'P'},[]);await menu.children.find(n=>n.dataset.stage==='on_hold').run();assert.deepEqual(calls,[['api','on_hold']]);
 // Archive asks, Delete asks with danger; Edit opens the editor.
 calls.length=0;c.renderProjectMenu({id:'p',name:'P',open_tasks:2},[]);const by=a=>menu.children.find(n=>n.dataset?.action===a);
 answers.push(true);await by('archive').run();assert.match(calls[0][1],/Archive P\?\n2 open tasks/);assert.deepEqual(calls.at(-1),['api',undefined]);
 calls.length=0;answers.push(false);await by('delete').run();assert.equal(calls[0][2],'Delete project');assert.equal(calls.length,1,'Delete waits for its confirmation');
 calls.length=0;await by('edit').run();assert.deepEqual(calls,[['edit']]);
 assert.doesNotMatch(app,/aria-label','Project stage'/,'no Stage list');
 console.log('Project stage menu PASS: actions by stage, the backend table, warnings before Complete and Reopen.');
})().catch(e=>{console.error(e);process.exitCode=1;});
