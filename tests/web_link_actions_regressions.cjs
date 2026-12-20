// Create task, Link to existing task, Add to project (2026-12-20): the same three actions and one searchable choice.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const projects=[{id:'lift',name:'LINKIN Infrastructure For Teams',short_code:'LIFT'},{id:'gws',name:'Google Workspace',short_code:'GWS'},{id:'old',name:'Old',lifecycle:'completed'}];
const t=(id,more)=>({id,kind:'task',text:'Task '+id,status:'open',workflow_state:'todo',revision:1,effective_project_ids:[],...more});
const items=[t('a1b2c3',{text:'Sync users',effective_project_ids:['gws'],owner:'Ana'}),t('b2',{text:'Print labels'}),t('c3',{workflow_state:'done',status:'done',text:'Old work'}),t('d4',{acceptance_state:'proposed'}),
 {id:'q1',kind:'question',text:'Which API?',status:'open',effective_project_ids:['lift']}];
const nodes={};const node=id=>nodes[id]??={id,value:'',checked:false,textContent:'',disabled:false,hidden:false,returnValue:'',children:[],replaceChildren(...n){this.children=n;},append(...n){this.children.push(...n);},showModal(){this.open=true;},close(v){this.returnValue=v;this.open=false;this.onclose?.();},focus(){}};
const el=(tag,cls,text)=>({tag,className:cls,textContent:text??'',value:'',checked:false,hidden:false,children:[],attrs:{},setAttribute(k,v){this.attrs[k]=v;},append(...n){this.children.push(...n);}});
const c=vm.createContext({$:node,el,option:(t,v)=>({t,v}),projectList:()=>projects,AtlantaTasks:require('../web/task-model.js'),questionOpen:q=>['open','asked'].includes(q.status),
 itemsData:{items},emptyNote:text=>({text}),projectShort:p=>p.short_code||p.name,fillProjects(select,value){select.value=value;},document:{createTextNode:text=>({text})}});
vm.runInContext(slice('// Which projects take new work','function fillSeries(')+'function projectShort(p){return p.short_code||p.name;}'+slice('let pickItem=null;','// Add existing work to a project')+slice('let excerptChoices=null;','function attachmentCard('),c);
const ids=(kind,words='',project='',closed=false,exclude=[])=>[...c.pickCandidates(kind,words,project,closed,items,exclude)].map(i=>i.id);
assert.deepEqual(ids('task'),['a1b2c3','b2'],'open, accepted, visible tasks');assert.deepEqual(ids('task','',"",true),['a1b2c3','b2','c3'],'Also finished adds closed work');
assert.deepEqual(ids('task','gws'),['a1b2c3'],'search finds the short code');assert.deepEqual(ids('task','task-a1b2'),['a1b2c3'],'and the ID');assert.deepEqual(ids('task','ana'),['a1b2c3'],'and the owner');
assert.deepEqual(ids('task','','__none__'),['b2']);assert.deepEqual(ids('task','','gws'),['a1b2c3']);assert.deepEqual(ids('task','','',false,['b2']),['a1b2c3'],'the source item is left out');
assert.deepEqual(ids('question'),['q1']);
(async()=>{
 // The dialog returns the chosen item, or null after Cancel; linking changes nothing by itself.
 let done=c.chooseWorkItem({kind:'task'});await new Promise(setImmediate);assert.equal(nodes['pick-item-dialog'].open,true);assert.equal(nodes['pick-item-title'].textContent,'Link to existing task');
 const rows=nodes['pick-item-list'].children;rows[1].children[0].onchange();assert.equal(nodes['pick-item-ok'].disabled,false);nodes['pick-item-ok'].onclick();assert.equal((await done).id,'b2');
 done=c.chooseWorkItem({kind:'task'});await new Promise(setImmediate);nodes['pick-item-cancel'].onclick();assert.equal(await done,null);
 // Add to project: the projects that take work, searchable by name or code.
 const choices=c.conversationProjectChoices(['old']);assert.deepEqual(choices.box.children.filter(n=>n.tag==='label').map(n=>n.children[1].text),['LIFT — LINKIN Infrastructure For Teams','GWS — Google Workspace','Old · Completed']);
 assert.deepEqual([...choices.value()],['old'],'an existing link stays chosen');
 // The words on the transcript selection and in the dialogs.
 assert.match(html,/<button id="task-from-selection" hidden class="secondary" type="button">Create task<\/button><button id="link-from-selection" hidden class="secondary" type="button">Link to existing task<\/button><button id="save-excerpt" hidden class="secondary" type="button">Add to project<\/button>/);
 assert.match(html,/<h2 id="excerpt-title">Add to project<\/h2>/);
 assert(app.includes("...range,link_only:true});});"),'Link to existing task opens the source dialog in link mode');
 assert(app.includes("button('Link to existing '+p.kind+'…',async()=>{const target=await chooseWorkItem({kind:p.kind,title:'Link to existing '+p.kind});"),'proposals link through the same dialog');
 assert(app.includes("const target=await chooseWorkItem({kind:'task',exclude:source.proposal_item_id?[source.proposal_item_id]:[]});"),'the task dialog links through the same dialog');
 assert.doesNotMatch(app,/option\('Link to existing…',''\)/,'no long unsearchable list');
 console.log('Link actions PASS: one searchable choice, Create/Link/Add on the selection, searchable Add to project.');
})().catch(e=>{console.error(e);process.exitCode=1;});
