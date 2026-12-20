// The AI stops at the meeting notes unless Settings → AI turns meeting tasks on (decision of 2026-11-12).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(start,end)=>{const i=app.indexOf(start);assert(i>=0,start);return app.slice(i,end?app.indexOf(end,i):undefined);};
// Settings: one switch, off unless saved on; task matching shows only with it.
assert.match(html,/<input id="meeting-task-ai" type="checkbox"> Let AI propose tasks and decisions from meeting notes and match them with existing tasks<\/label>/);
assert.match(app,/\$\('meeting-task-ai'\)\.checked=!!s\.meeting_task_ai;/);
assert.match(app,/meeting_task_ai:\$\('meeting-task-ai'\)\.checked,/);
assert.match(slice('function renderTaskMatching(){'),/\$\('task-matching-field'\)\.hidden=!\$\('meeting-task-ai'\)\.checked;/);
// A task line of the notes: hidden AI proposals show as plain lines, and Create task opens the editor for that line.
const row=slice('function taskRow(task,index,busy,mentions=[task]) {','\nfunction renderNotes(');
assert.match(row,/const handMade=!state\.settings\?\.meeting_task_ai;/);
assert.match(row,/item=handMade&&linked\?\.acceptance_state==='proposed'\?undefined:linked/);
assert.match(row,/if\(!item\)\{const create=btn\('secondary small-action','Create task in My Work…'\)/);
assert.match(row,/openManualTask\(detail\.id,\{text:task\.task\|\|'',details:task\.details\|\|'',owner:task\.owner\|\|'',due:task\.due_date\|\|'',mention:index\}\)/);
// The meeting checklist asks nothing about task links, owners or matching without AI meeting tasks.
const attention=slice('function renderAttention(busy){');
assert.match(attention,/if\(d\.task_matching\?\.status==='needs_permission'&&state\.settings\?\.meeting_task_ai\)/);
assert.match(attention,/if\(tasks&&state\.settings\?\.meeting_task_ai\)add\('info','Give an owner/);
// Notes editor: a task line is text with Remove; no owner, dates, state or a second way to add a task.
const notes=slice('function renderNotes(busy=false) {','\nfunction ');
assert.doesNotMatch(notes,/'＋ Add task'|'Deadline as said'|' Done'\)/);
// No review badges on hand-made tasks and task lines; no Manually added badge.
assert.match(row,/meta\.append\(item\?workReviewBadge\(item\.review_state,item\):handMade\?'':reviewBadge\(task,busy\),/);
assert.doesNotMatch(app,/'Manually added'/);
// Decisions are text: no registry card, link card, review checklist or My Work tab without AI meeting items.
assert.match(app,/decision=field==='decisions'&&state\.settings\?\.meeting_task_ai&&detail\.items\?\.\[item\.item_id\]/);
assert.match(app,/if\(\(proposedDecisions\|\|recheckDecisions\)&&state\.settings\?\.meeting_task_ai\)add\(/);
assert.match(slice('function showWorkTab(tab){'),/decisionsTab\.hidden=!state\?\.settings\?\.meeting_task_ai;if\(tab==='decision'&&decisionsTab\.hidden\)tab='task';/);
// Unused roles: no Assigned by me view, no Received from or Followed by filters, no requester in the source editor.
assert.doesNotMatch(app,/'Assigned by me'|managerPersonFilter|task-draft-requester|taskRequester|taskFollower/i);assert.doesNotMatch(html,/task-draft-requester/);
// The editor for a line: prefilled, fixed to its meeting, no AI draft, and the request names the line.
function node(tag,cls,text){return {tag,cls,text,value:'',children:[],attrs:{},isConnected:true,append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},insertBefore(x,before){this.children.splice(this.children.indexOf(before),0,x)},setAttribute(k,v){this.attrs[k]=v},querySelectorAll(){return []},focus(){},showModal(){this.open=true},close(){this.open=false}};}
const nodes={'manual-task-dialog':node('dialog'),'manual-task-body':node('div'),'work-project':{value:''}},requests=[];
const c=vm.createContext({detail:{minutes_revision:'notes-v1'},taskEvidenceTarget:null,taskFieldMark:s=>s,TASK_MARKS:{},taskFormClose:()=>({tag:'button',children:[]}),taskFormLayout:(main,side)=>({tag:'div',children:[...main,...side]}),renderTaskEvidenceContext(){},view:'detail',contextProject:()=>'',el:node,$:id=>nodes[id],state:{meetings:[{id:'meeting',title:'Daily',project_id:''}],people:[{id:'p1',name:'Мария'}]},personOptions:()=>[Object.assign(node('option','','Мария'),{value:'p1'})],crypto:{randomUUID:()=>'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},
 option:(text,value)=>Object.assign(node('option','',text),{value}),fillProjects:(e,value)=>e.value=value,projectList:()=>[],projectTakes:()=>true,projectField:(p,...more)=>({tag:'label',text:'Project',children:[p,...more]}),projectPicker:ids=>{let s=[...ids];return {tag:'div',children:[],ids:()=>[...s],set(n){s=[...n];},state:()=>({changed:false,inherit:false,ids:[...s]}),get value(){return s[0]||'';},setAttribute(){}};},leaveEdits:async()=>true,validDates:()=>true,editorDirty:{clear(){}},requestDialogClose:async(d,fn)=>fn(),
 withDialogAction:async(d,fn)=>fn(),withEditorSave:async(box,fn)=>fn(),perform:async fn=>fn(),toast(){},error(){},refreshAfterItemChange:async()=>{},showCreatedTask(){},revealTask(){},
 api:async(path,body)=>{if(path==='/api/items/similar')return {tasks:[]};requests.push({path,body});return {id:'task'};}});
vm.runInContext(app.slice(app.indexOf('function btn('),app.indexOf('function option(')),c);
vm.runInContext(slice('async function openManualTask(',"$('new-task').onclick="),c);
(async()=>{
 await vm.runInContext("openManualTask('meeting',{priority:'normal',text:'Изпрати оферта',details:'До петък',owner:'Иван',due:'',mention:2})",c);
 const body=nodes['manual-task-body'],fields=Object.fromEntries((function all(n){return [n,...(n.children||[]).flatMap(all)];})(body).filter(n=>n.tag==='label').map(n=>[n.text,n.children[0]]));
 // A name from the notes that is not in People stays as said.
 assert.deepEqual([fields.Title.value,fields.Description.value,fields.Owner.value,fields.Meeting.value,fields.Meeting.disabled],['Изпрати оферта','До петък','__named__','meeting',true]);
 c.detail.minutes_revision='changed-after-editor-opened';
 const buttons=body.children.at(-1).children;assert.deepEqual(buttons.map(b=>b.text),['Cancel','Draft with AI…','Improve with AI','Create task']);
 await buttons[3].onclick();
 assert.equal(requests[0].path,'/api/items/create');
 assert.deepEqual({...requests[0].body,request_id:''},{priority:'normal',text:'Изпрати оферта',details:'До петък',owner:'Иван',due_date:null,meeting_id:'meeting',project_ids:[],request_id:'',mention_index:2,minutes_revision:'notes-v1'});
 console.log('Manual meeting tasks PASS: setting, Create task on a notes line, hidden proposals, quiet checklist, linked editor.');
})().catch(e=>{console.error(e);process.exitCode=1});
