// Work first (2026-12-17): the first screen shows what the next decision needs; controls and setup open on request.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls='',text='')=>({tag,className:cls,textContent:text,children:[],attrs:{},hidden:false,classList:{on:new Set(),add(...k){for(const x of k)this.on.add(x);},toggle(k,v){v?this.on.add(k):this.on.delete(k);}},style:{setProperty(){}},append(...k){this.children.push(...k);},prepend(...k){this.children.unshift(...k);},replaceChildren(...k){this.children=k;},setAttribute(k,v){this.attrs[k]=v;}});
const flat=n=>typeof n==='string'?[]:[n,...n.children.flatMap(flat)],texts=n=>flat(n).map(x=>x.textContent).filter(Boolean);
// My Work: closed filters, an active one always as a chip that removes it.
assert.match(html,/<details id="manager-all-filters" class="manager-all-filters">/);assert.match(css,/#manager-all-filters:not\(\[open\]\)\{display:none\}/);
{
 const boxes={},saved={},c=vm.createContext({$:id=>boxes[id]||=node('div'),btn:(cls,text,onclick)=>Object.assign(node('button',cls,text),{onclick}),stored:k=>saved[k]||'',store:(k,v)=>{saved[k]=v;},renderTasks(){c.rendered=true;}});
 vm.runInContext(slice('let taskFiltersOpen=','async function sendBulkTasks('),c);
 let cleared=false;c.renderFilterChips(false,[['x','Owner: Ana',()=>{cleared=true;}]]);
 assert.equal(boxes['task-filters-toggle'].textContent,'Filters · 1');assert.equal(boxes['manager-all-filters'].open,false);
 const chip=boxes['task-filter-chips'].children[0];assert.equal(chip.textContent,'Owner: Ana ×');assert.equal(chip.attrs['aria-label'],'Remove the filter Owner: Ana');chip.onclick();assert.ok(cleared&&c.rendered);
 boxes['task-filters-toggle'].onclick();assert.equal(boxes['manager-all-filters'].open,true);assert.equal(saved['task-filters-open'],'1');assert.equal(boxes['task-filters-toggle'].attrs['aria-expanded'],'true');
 c.renderFilterChips(false,[]);assert.equal(boxes['task-filter-chips'].hidden,true);c.renderFilterChips(true,[['x','a',()=>{}]]);assert.equal(boxes['task-filters-toggle'].hidden,true);assert.equal(boxes['manager-all-filters'].open,false,'the Inbox has no filters');
}
assert.match(slice('function globalTaskRow(','\n}\n'),/priorityBadge\.hidden=priority==='normal';/);
assert.match(slice('function renderTaskFocus(','// The debounce'),/box\.hidden=!pinned\.length&&!taskFocusPicking;if\(box\.hidden\)return;/);
console.log('My Work PASS: filters on request, chips, no Normal badge, an empty Focus takes no room.');
// Projects: cards first, the ones that need attention first, with the reason.
{
 const c=vm.createContext({});vm.runInContext(slice('let projectStageShown=','function projectCard('),c);
 const P=[{id:'a',name:'Alpha',open_tasks:1,health:{state:'on_track'}},{id:'b',name:'Beta',open_tasks:1,health:{state:'attention'}},{id:'c',name:'Gamma',open_tasks:5,health:{state:'attention'}},{id:'d',name:'Delta',health:{state:'off_track'}},{id:'e',name:'Held',lifecycle:'on_hold',other_names:['Yard']},{id:'f',name:'Old',archived:true},{id:'__none__',name:'Unassigned'}],names=(stage,q='')=>[...c.shownProjects(P,stage,q)].map(p=>p.name);
 assert.deepEqual(names('active'),['Delta','Gamma','Beta','Alpha']);assert.deepEqual(names('on_hold'),['Held']);assert.deepEqual(names('archived'),['Old']);
 assert.deepEqual(names('active','yar'),['Held'],'a search looks in every stage and in the other names');
 const card=slice('function projectCard(','function renderProjectBrowser(');assert.match(card,/\['off_track','attention'\]\.includes\(project\.health\?\.state\)&&project\.health\.reasons\?\.length\)card\.append\(el\('span','project-card-why',project\.health\.reasons\.slice\(0,2\)\.join\(' · '\)\)\)/);
}
assert.match(app,/box\.hidden=!data\.project_id&&workspaceSection==='overview';if\(box\.hidden\)return;/,'without a project the cards are the page');
{
 const page=slice('function renderWorkspace(','\n}\n'),at=x=>{const i=page.indexOf(x);assert.notEqual(i,-1,x);return i;};
 assert.ok(at('projectNowBlock(current)')<at('milestoneBlock(current)')&&at('milestoneBlock(current)')<at("Object.entries(kinds)){\n   const rows")&&at("Object.entries(kinds)){\n   const rows")<at("}else if(workspaceSection==='meetings'){"),'now, milestones and open work');
 assert(!page.includes("workspaceSection==='settings'"),'no Project settings section (2026-12-20): the details and the setup are in the Overview');
 assert.match(page,/box\.append\(\.\.\.projectHeader\(current\),projectStage\(current,data\.items\|\|\[\]\),\.\.\.\[projectSetup\(current,data\),/,'the project at a glance, then the setup, in the Overview');
}
console.log('Projects PASS: cards by attention with reasons, stages and search, delivery first, the setup and details in the Overview.');
// The task editor: what holds the task, then the update; nothing for plain work without an update.
{
 const c=vm.createContext({el:node,AtlantaTasks:{workflow:i=>i.workflow_state,STATES:{blocked:'Blocked',review:'Ready for review'}},waitingOnName:i=>i.waiting_on||'',date:d=>d});vm.runInContext(slice('function taskNow(','async function openTaskPanel('),c);
 const said=[{event:'progress_update',text:'Old',at:'1'},{event:'progress_update',text:'No examples',at:'2'},{event:'changed'}];
 assert.deepEqual(texts(c.taskNow({workflow_state:'blocked',waiting_on:'Business',history:said})),['Blocked · waiting on Business','2 · No examples']);
 assert.deepEqual(texts(c.taskNow({workflow_state:'in_progress',history:said})),['2 · No examples']);assert.equal(c.taskNow({workflow_state:'todo',history:[]}),null);
}
assert.match(app,/update\.autofocus=!area\.autofocus&&innerWidth>900;/);assert.match(css,/#task-panel \.task-panel-side\{order:1;/,'in one column the fields follow the title');
// Today and Needs me: no empty sections.
assert.match(app,/if\(!groups\.focus\.length\)top\.append\(actionBtn\('quiet small-action','Choose focus tasks'/);assert.match(app,/action:'Review result'/);
// An empty group takes no section; its tile shows the 0 (2026-12-18).
assert.match(slice('function renderManagerAttention(','\n}\n'),/if\(!rows\.length&&\(key!=='checks'\|\|data\.person_id\)\)continue;/);
assert.match(slice('function renderManagerAttention(','\n}\n'),/el\('strong','today-tile-value',String\(count\)\)/);
// Before the daily: the known series waits behind one button; another preparation shows its fields again.
assert.match(html,/<div id="prepare-scope-card" class="card prepare-scope">/);assert.match(slice('async function loadPrepare(','function renderPrepare('),/\$\('prepare-scope-card'\)\.hidden=false;/);assert.match(app,/'Change series…'/);
console.log('Editor, Today and daily PASS: the blocker first, no empty sections, a known series stays closed.');
