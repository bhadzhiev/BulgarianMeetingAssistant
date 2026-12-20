// Selection actions (2026-12-20): Create task, Link to existing task and Add to project on a transcript or notes selection,
// in a toolbar beside the text and in the panel header for the keyboard.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const calls=[],nodes={};const node=id=>nodes[id]??={id,hidden:false,textContent:'',children:[],replaceChildren(...n){this.children=n;},click(){calls.push(['click',id]);},showModal(){this.open=true;},close(){this.open=false;}};
const c=vm.createContext({$:node,detail:{id:'m1',minutes_revision:'r1',project_id:'p'},projectList:()=>[{id:'p',name:'Garden'}],projectTakes:()=>true,projectShort:p=>p.name,
 suggestTask:async(button,source)=>calls.push(['task',source]),api:async(path,body)=>{calls.push([path,body]);return {};},toast(){},perform:fn=>fn(),
 conversationProjectChoices:ids=>({box:{},value:()=>[...ids]}),window:{getSelection:()=>null},document:{querySelectorAll:()=>[]},addEventListener(){}});
vm.runInContext('let excerptSelection=null,notesSelection=null;'+slice('async function runSelectionAction(','for(const button of document.querySelectorAll(\'[data-selection-act]\'))')+slice('// Add to project from the notes:',' dialog.showModal();\n}')+' dialog.showModal();\n}',c);
(async()=>{
 // A transcript selection uses the transcript buttons.
 vm.runInContext("excerptSelection={first:1,last:2}",c);for(const act of ['create','link','project'])await c.runSelectionAction(act,{});
 assert.deepEqual(calls.map(x=>x[1]),['task-from-selection','link-from-selection','save-excerpt']);
 // A notes selection: the lines, the words and the notes version go to the task dialog; Link opens it in link mode.
 calls.length=0;vm.runInContext("excerptSelection=null;notesSelection={lines:[{field:'summary',index:0}],quote:'water every'}",c);
 await c.runSelectionAction('create',{});await c.runSelectionAction('link',{});
 assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['task',{provider:'notes',id:'m1',revision:'r1',lines:[{field:'summary',index:0}],quote:'water every'}],['task',{provider:'notes',id:'m1',revision:'r1',lines:[{field:'summary',index:0}],quote:'water every',link_only:true}]]);
 // Add to project: the passage becomes project evidence; nothing is sent without a project.
 calls.length=0;await c.runSelectionAction('project',{});assert.equal(nodes['notes-project-dialog'].open,true);assert.equal(nodes['notes-project-quote'].textContent,'water every');
 await nodes['notes-project-ok'].onclick();assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),['/api/conversations/attach',{provider:'notes',meeting_id:'m1',revision:'r1',lines:[{field:'summary',index:0}],quote:'water every',project_ids:['p']}]);
 // The same three buttons in the toolbar and in the headers of Summary, Notes and Tasks & decisions.
 assert.match(html,/<div id="selection-toolbar" class="selection-toolbar" role="toolbar" aria-label="Actions for the selected text" hidden><button type="button" data-selection-act="ask">Ask AI<\/button><button type="button" data-selection-act="create">＋ Create task<\/button><button type="button" data-selection-act="link">Link to existing task<\/button><button type="button" data-selection-act="project">Add to project<\/button><\/div>/);
 assert.equal((html.match(/<div class="selection-actions" hidden role="group" aria-label="Actions for the selected text">/g)||[]).length,3);
 assert(app.includes("li.setAttribute('data-note-field',field);li.setAttribute('data-note-index',String(index));"),'each notes line knows its place');
 assert(app.includes("button.addEventListener('mousedown',event=>event.preventDefault())"),'a click on the toolbar keeps the selection');
 assert(app.includes("The notes of this meeting changed after this quote. The quote keeps what they said then."));
 console.log('Selection actions PASS: transcript and notes, the toolbar and the header buttons, Add to project from the notes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
