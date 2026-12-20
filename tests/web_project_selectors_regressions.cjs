// Project selectors (2026-12-20): an assignment lists only the projects that take the work; a history filter lists all, by stage.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const el=(tag,cls,text)=>({tag,text,label:'',children:[],append(...nodes){this.children.push(...nodes);}});
const projects=[{id:'a',name:'Alpha'},{id:'p',name:'Plan',lifecycle:'planning'},{id:'h',name:'Held',lifecycle:'on_hold'},
 {id:'d',name:'Done',lifecycle:'completed',lifecycle_at:'2026-03-01'},{id:'c',name:'Stopped',lifecycle:'cancelled'},{id:'x',name:'Old',archived:true}];
const c=vm.createContext({el,option:(text,value)=>({text,value}),projectList:()=>projects});
vm.runInContext(slice('// Which projects take new work','function fillSeries('),c);
const flat=nodes=>[...nodes].flatMap(n=>n.tag==='optgroup'?n.children:[n]);
const ids=options=>flat(options).map(o=>o.value);

assert.deepEqual(projects.map(p=>c.projectTakes(p,'work')),[true,true,false,false,false,false],'only Planning and Active take new work');
assert.deepEqual(projects.map(p=>c.projectTakes(p,'meeting')),[true,true,true,false,false,false],'On hold also takes a meeting');
assert.equal(c.projectTakes(projects[3],'meeting','2026-03-01T18:00:00+02:00'),true,'a meeting of the last day corrects the history');
assert.equal(c.projectTakes(projects[3],'meeting','2026-03-02T08:00:00+02:00'),false);
assert.equal(c.projectTakes(projects[4],'meeting','2020-01-01'),false,'without the day of the stage, no correction');

assert.deepEqual(ids(c.projectOptions({purpose:'work'})),['a','p'],'an assignment list has only the projects that take work');
const kept=flat(c.projectOptions({purpose:'work',keep:'d'}));
assert.deepEqual(kept.map(o=>o.value),['a','p','d'],'the current project of existing work stays');
assert.equal(kept.at(-1).text,'Done · Completed · current','and it is marked with its stage');
assert.deepEqual(ids(c.projectOptions({purpose:'meeting'})),['a','p','h']);
const history=c.projectOptions();
assert.deepEqual([...history].map(g=>g.label),['Active','Planning','On hold','Completed','Cancelled','Archived'],'a history filter groups every project by stage');
assert.deepEqual(flat(history).map(o=>o.text),['Alpha','Plan · Planning','Held · On hold','Done · Completed','Stopped · Cancelled','Old · Archived']);
assert.equal(c.projectOptions({purpose:'work'}).some(n=>n.tag==='optgroup'),true,'Active and Planning stand in their own groups');

// Every assignment uses its purpose; filters keep the whole history.
for(const call of ["fillProjects($('record-project'),$('record-project').value,'No project',[],{purpose:'meeting',keep:null});",
 "fillProjects($('import-project'),project,'No project',[],{purpose:'meeting',keep:null});",
 "{purpose:'meeting',day:d.started_at||d.created}","fillProjects(pick,ids[0]||'','No project',[],{purpose:'meeting',day:m.started_at||m.created});",
 "fillProjects(value,'','No project',[],{purpose:'work'});","project=projectPicker(takesWork(initialId)?[initialId]:[])",
 "choose.append(option('Choose a project…',''),...projectOptions({purpose:'work'}));",
 "const project=projectPicker(item.effective_project_ids||[],{canInherit:Array.isArray(item.project_ids)&&(item.links||[]).length>0});",
 "...projectOptions({purpose:'work',keep:item.project_ids?.length===1?item.project_ids[0]:null})",
 "projectList().some(p=>p.id===value&&projectTakes(p,'meeting'))",
 "if(projectTakes(project,'work'))add.append(el('summary','','＋ Risk')","if(projectTakes(project,'work'))add.append(el('summary','','＋ Milestone')"])
 assert(app.includes(call),call);
for(const filter of ["fillProjects($('project-filter'),$('project-filter').value,'All projects'","fillProjects($('find-project'),$('find-project').value,'All projects');",
 "fillProjects($('team-project'),$('team-project').value,'All projects');"])
 assert(app.includes(filter),filter);
// A new task never takes a finished project from its meeting; New task says so (PR 3).
assert(app.includes("projectNote.textContent='The meeting belongs to '+projectLabel(own)+'. Choose another project, or reopen that one.'"));
assert(app.includes("if(!repos.size||typeof projectTakes==='function'&&!projectTakes(project,'work'))return [];"),'project setup offers no task to a finished project');
assert(app.includes("const choicesFor=id=>projectOptions({purpose:'meeting',day,keep:id});"),'a daily topic lists the projects that take the meeting');
assert.doesNotMatch(app,/activeOnly/,'no list means "not archived" any more');
console.log('Project selectors PASS: assignment lists by stage, the current project marked, history filters grouped.');
