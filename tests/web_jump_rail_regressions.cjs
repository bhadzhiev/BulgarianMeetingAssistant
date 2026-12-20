// The slim rail and Jump to (2026-12-18): the sidebar folds to its icons at any width, and ⌘K finds a view, action,
// project, person, meeting or task that is already on this Mac. Jump to sends no AI request.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const {jumpMatches}=require('../web/ux.js');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};

// Matching: every word must occur, groups keep their order, a title that starts with the query comes first.
const entries=[
 {group:'Go to',title:'Today',always:true},{group:'Go to',title:'Projects',always:true},
 {group:'Projects',title:'Garden tools',detail:'Project'},{group:'Projects',title:'Old garden',detail:'Archived'},
 {group:'Meetings',title:'Weekly sync: garden plan',detail:'01.02.2026'},{group:'Meetings',title:'Синхронизация градина',detail:'02.02.2026'},
];
assert.deepEqual(jumpMatches(entries,'').map(e=>e.title),['Today','Projects'],'an empty query shows the views only');
assert.deepEqual(jumpMatches(entries,'garden').map(e=>e.title),['Garden tools','Old garden','Weekly sync: garden plan'],'groups keep their order; the title start ranks first');
assert.deepEqual(jumpMatches(entries,'GARDEN plan').map(e=>e.title),['Weekly sync: garden plan'],'every word must occur, in any case');
assert.deepEqual(jumpMatches(entries,'archived').map(e=>e.title),['Old garden'],'the detail counts too');
assert.deepEqual(jumpMatches(entries,'градина').map(e=>e.title),['Синхронизация градина'],'Cyrillic matches');
assert.equal(jumpMatches(Array.from({length:20},(_,i)=>({group:'Tasks',title:'Task '+i})),'task').length,6,'six rows per group');
assert.equal(jumpMatches(Array.from({length:8},(_,i)=>({group:'Go to',title:'View '+i,always:true})),'').length,8,'an empty query shows every view');

// The list: views and actions always, the data that the page already has, and Search & ask as the last row.
const calls=[],elements={};
const node=id=>elements[id]??={id,value:'',attrs:{},children:[],options:[],open:false,textContent:'',
 setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...n){this.children=n;},append(...n){this.children.push(...n);},querySelector:()=>null,
 showModal(){this.open=true;},close(){this.open=false;},focus(){calls.push('focus:'+id);},onclick:()=>calls.push('click:'+id)};
const make=(tag,cls,text)=>({tag,className:cls,textContent:text,attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v;},append(...n){this.children.push(...n);}});
const c=vm.createContext({
 $:node,el:make,btn:(cls,label,onclick)=>Object.assign(make('button',cls,label),{onclick}),emptyNote:text=>make('p','hint empty-note',text),
 option:(t,v)=>({text:t,value:v}),date:v=>'D'+v,store:(k,v)=>calls.push('store:'+k+'='+v),stored:()=>'',
 perform:fn=>fn(),api:async url=>{calls.push('api:'+url);return {items:[{id:'t1',kind:'task',text:'Order seeds',status:'open',acceptance_state:'accepted',effective_project_ids:['p1']},{id:'t2',kind:'task',text:'Hidden seeds',dismissed:true},{id:'t3',kind:'task',text:'Proposed seeds',acceptance_state:'proposed'}]};},
 AtlantaUX:{jumpMatches,count:(n,w)=>n+' '+w+(n===1?'':'s')},
 AtlantaTasks:{isOpen:i=>i.status==='open',workflow:()=>'todo',STATES:{todo:'To do'}},
 projectList:()=>[{id:'p1',name:'Garden'},{id:'p2',name:'Attic',archived:true}],
 state:{people:[{id:'u1',name:'Ana Petrova'}],meetings:[{id:'m1',title:'Seed planning',created:'2026-02-01',project_id:'p1'}]},
 itemsData:null,workspaceSection:'work',workspaceWorkKind:'task',
 openFind:q=>calls.push('find:'+q),openMeeting:id=>calls.push('meeting:'+id),openTaskPanel:id=>calls.push('task:'+id),openTeamPerson:id=>calls.push('person:'+id),
 openManualTask:()=>calls.push('new task'),openWeekly:()=>calls.push('weekly'),openSettings:()=>calls.push('settings'),openShortcuts:()=>calls.push('shortcuts'),
 document:{body:{classList:{set:new Set(),toggle(n,on){on?this.set.add(n):this.set.delete(n);},contains(n){return this.set.has(n);}}}},
});
vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('// Slim rail (2026-12-18)','const settingsGlyph='),c);
(async()=>{
 await vm.runInContext('openJump()',c);
 assert.deepEqual(calls.filter(x=>x.startsWith('api:')),['api:/api/items?light=1'],'a view without the task list reads it once, from this Mac');
 assert.equal(elements['jump-dialog'].open,true);assert(calls.includes('focus:jump-query'));
 const titles=()=>elements['jump-results'].children.filter(n=>n.tag==='button').map(n=>n.children[0].textContent);
 assert.deepEqual(titles().slice(0,3),['Today','My Work','Projects'],'an empty query lists the views first, in sidebar order');
 assert(titles().includes('Search & ask')&&titles().includes('Calendar')&&titles().includes('Keyboard shortcuts'),'all eight views and every action show');
 elements['jump-query'].value='seed';elements['jump-query'].oninput();
 assert.deepEqual(titles(),['Seed planning','Order seeds','Search everything for “seed”'],'hidden and proposed tasks stay out; Search & ask comes last');
 assert.equal(elements['jump-count'].textContent,'3 results','the count is announced');
 const rows=elements['jump-results'].children.filter(n=>n.tag==='button');
 assert.equal(rows[0].attrs['aria-current'],'true');assert.equal(rows[0].tabIndex,-1,'the field keeps the focus');
 const key=k=>elements['jump-query'].onkeydown({key:k,preventDefault(){}});
 key('ArrowDown');key('Enter');
 assert.deepEqual(calls.slice(-1),['task:t1'],'Enter opens the marked row');assert.equal(elements['jump-dialog'].open,false,'and closes the list');
 await vm.runInContext('openJump()',c);elements['jump-query'].value='seed';elements['jump-query'].oninput();key('ArrowUp');key('Enter');
 assert.deepEqual(calls.slice(-1),['find:seed'],'the arrow wraps to Search & ask');
 await vm.runInContext('openJump()',c);elements['jump-query'].value='attic';elements['jump-query'].oninput();key('Enter');
 assert.equal(elements['workspace-project'].value,'p2');assert.equal(c.workspaceSection,'overview');assert(calls.includes('click:open-projects'),'a project opens on its overview, archived too');
 // The rail: the choice is stored, and the button says what it does next.
 vm.runInContext('toggleRail()',c);
 assert(c.document.body.classList.contains('rail-collapsed'));assert(calls.includes('store:rail-collapsed=1'));
 assert.equal(elements['rail-toggle'].attrs['aria-expanded'],'false');assert.equal(elements['rail-toggle'].attrs['aria-label'],'Expand sidebar');
 vm.runInContext('toggleRail()',c);assert(!c.document.body.classList.contains('rail-collapsed'));assert(calls.includes('store:rail-collapsed='));
 // No AI and no request other than the local task list.
 assert.doesNotMatch(slice('// Jump to (2026-12-18)','const settingsGlyph='),/\/api\/(ai|ask|find)|openai|anthropic/i);
 // Markup and style.
 assert.match(html,/<aside id="sidebar" class="sidebar">/);
 // Calendar in the rail (2026-12-18): its own entry after Library; Library is current for the other Library pages only.
 assert.match(html,/Library<\/a>\n  <a href="\/\?view=calendar" id="open-calendar" class="tasks-link sidebar-link" tabindex="0">/);
 assert.match(app,/const library=LIBRARY_VIEWS\.includes\(which\)&&!\['find','calendar'\]\.includes\(which\);/);
 assert.match(app,/\['open-conversations',library\],\['open-calendar',which==='calendar'\]\]/);
 assert.match(app,/\$\('open-calendar'\)\.onclick=\(\)=>perform\(\(\)=>openCalendar\(\)\);/);
 assert(app.indexOf("$('open-calendar').onclick=")<app.indexOf("for(const link of document.querySelectorAll('.primary-navigation a'))"),'the link wrapper keeps the Calendar action');
 assert.match(html,/id="rail-toggle"[^>]*aria-controls="sidebar" aria-expanded="true"/);
 assert.match(html,/id="jump-open" class="jump-trigger"[^>]*aria-keyshortcuts="Meta\+K"/);
 assert.match(html,/<dialog id="jump-dialog"[\s\S]*?id="jump-results" class="jump-results" role="group" aria-label="Results"/);
 assert.match(html,/<kbd>⌘K<\/kbd><\/td><td>Jump to/);assert.match(html,/<kbd>⌘\\<\/kbd><\/td><td>Collapse or expand the sidebar/);
 assert.match(css,/@media\(min-width:1001px\)\{\n body\.rail-collapsed\{--rail-size:72px\}/,'the folded rail reuses the narrow rail');
 assert.match(css,/@media\(max-width:1000px\)\{\.sidebar footer #rail-toggle\{display:none\}\}/,'narrow windows are a rail already');
 console.log('Jump and rail regression PASS: local matching, views first, Search & ask last, stored rail choice.');
})().catch(e=>{console.error(e);process.exitCode=1;});
