// Split pane (2026-12-18): in My Work, a window at least 1360px wide docks Edit task beside the task list. Elsewhere,
// and in a narrow window, the editor stays a modal dialog. A switch between the two keeps the open edits.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};

const classes=()=>({set:new Set(),toggle(n,on){(on??!this.set.has(n))?this.set.add(n):this.set.delete(n);},remove(n){this.set.delete(n);},contains(n){return this.set.has(n);}});
const listeners={},calls=[];
const panel={open:false,classList:classes(),onclose:null,
 addEventListener(type,fn){(listeners[type]??=[]).push(fn);},
 dispatchEvent(event){calls.push('event:'+event.type);return true;},
 show(){this.open=true;calls.push('show');},showModal(){this.open=true;calls.push('modal');},
 // As in WebKit, the close event comes after close() returns.
 close(){if(!this.open)return;this.open=false;calls.push('close');queueMicrotask(()=>{this.onclose?.();for(const fn of listeners.close||[])fn();});}};
const tick=()=>new Promise(r=>setTimeout(r,0));
const rows=['a','b'].map(id=>({dataset:{itemId:id},classList:classes()}));
const media={matches:true,addEventListener(type,fn){this.change=fn;}};
const c=vm.createContext({queueMicrotask,$:()=>panel,matchMedia:()=>media,view:'tasks',workTab:'task',editorDirty:{clear(){}},syncRoute(){},questionPanelId:'',
 document:{body:{classList:classes()},querySelectorAll:()=>rows},Event:class{constructor(type,o){this.type=type;Object.assign(this,o);}}});
const block=slice('// Split pane (2026-12-18)',"TASK_DOCK.addEventListener('change'");
vm.runInContext(block+app.slice(app.indexOf("TASK_DOCK.addEventListener('change'"),app.indexOf('\n',app.indexOf("TASK_DOCK.addEventListener('change'")))+';globalThis.setId=id=>{taskPanelId=id;};',c);
const body=c.document.body.classList;

(async()=>{
// My Work in a wide window: docked, not modal, and the open card is marked.
c.setId('a');vm.runInContext('showTaskPanel($("task-panel"))',c);
assert.deepEqual(calls,['show']);assert(panel.classList.contains('docked'));assert(body.contains('task-docked'));
assert(rows[0].classList.contains('task-in-editor'));assert(!rows[1].classList.contains('task-in-editor'));
// Another card replaces the task in the same docked editor.
calls.length=0;c.setId('b');vm.runInContext('showTaskPanel($("task-panel"))',c);
assert.deepEqual(calls,[],'the open dock is reused');assert(rows[1].classList.contains('task-in-editor'));assert(!rows[0].classList.contains('task-in-editor'));
// The window narrows: the same editor becomes a dialog without its close handlers, so the edits stay.
let cleared=0;panel.onclose=()=>cleared++;calls.length=0;media.matches=false;media.change();await tick();
assert.deepEqual(calls,['close','modal']);assert.equal(cleared,0,'the switch keeps the unsaved-changes flag');
assert(!panel.classList.contains('docked'));assert(!body.contains('task-docked'));assert(rows[1].classList.contains('task-in-editor'),'the card stays marked');
// Closing ends the dock and the mark.
calls.length=0;media.matches=true;media.change();await tick();assert.deepEqual(calls,['close','show']);assert(panel.classList.contains('docked'),'the dock survives the late close event');assert.equal(cleared,0);
panel.close();await tick();assert.equal(cleared,1);assert(!panel.classList.contains('docked'));assert(!body.contains('task-docked'));assert(!rows[1].classList.contains('task-in-editor'));
// Outside My Work the editor stays modal.
calls.length=0;c.view='today';c.setId('a');vm.runInContext('showTaskPanel($("task-panel"))',c);assert.deepEqual(calls,['modal']);panel.close();await tick();
calls.length=0;c.view='tasks';c.workTab='review';vm.runInContext('showTaskPanel($("task-panel"))',c);assert.deepEqual(calls,['modal']);panel.close();await tick();
// The question panel docks in the Questions tab too (2026-12-19).
calls.length=0;c.workTab='questions';vm.runInContext('showTaskPanel($("task-panel"))',c);assert.deepEqual(calls,['show']);panel.close();await tick();c.workTab='task';
// Escape asks the docked editor to close through its cancel handler; a modal dialog gets cancel from the browser.
const esc=()=>{const e={key:'Escape',defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};listeners.keydown[0](e);return e;};
vm.runInContext('showTaskPanel($("task-panel"))',c);calls.length=0;assert(esc().defaultPrevented);assert.deepEqual(calls,['event:cancel']);
panel.close();await tick();vm.runInContext('view="today";showTaskPanel($("task-panel"))',c);calls.length=0;assert(!esc().defaultPrevented);assert.deepEqual(calls,[]);

// Wiring in the editor and the app.
assert.match(app,/if\(\$\('task-panel'\)\.open&&taskPanelId!==id&&!\(await leaveEdits\(\)\)\)return;/,'another card asks before it drops edits');
assert.match(app,/box\.append\(footer\);if\(questionPanelId\)\{questionPanelId='';syncRoute\(true\);\}taskPanelId=item\.id;showTaskPanel\(dialog\);/);
assert.match(app,/function show\(which\) \{const changed=view!==which;if\(which!=='tasks'&&\$\('task-panel'\)\.open&&\$\('task-panel'\)\.classList\.contains\('docked'\)\)\$\('task-panel'\)\.close\(\);/,'leaving My Work closes the dock');
assert.match(app,/rowTarget\.append\(decisionRow\(item,byId\)\);markOpenTask\(\);/,'a new list keeps the mark');
assert.doesNotMatch(app,/querySelector\('dialog\[open\]'\)\)return;/,'shortcuts and Inbox keys stop only for a modal dialog');
assert.equal((app.match(/document\.querySelector\('dialog:modal'\)/g)||[]).length,3);
assert.match(css,/:root:has\(dialog:modal\) #activity\{display:none\}/);
assert.match(css,/#task-panel\.docked\{position:fixed;inset:0 0 0 auto;/);
// A dialog opened with show() gets no scroll from the browser, so the dock scrolls by itself (2026-12-19).
assert.match(css,/#task-panel\.docked\{[^}]*;overflow-y:auto;overscroll-behavior:contain\}/,'the docked editor scrolls');
assert.match(css,/body\.task-docked main\{padding-right:calc\(var\(--task-dock\) \+ var\(--workspace-gutter\)\)\}/);
assert(css.indexOf('/* Split pane (2026-12-18)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
// Beside the dock the list takes the narrow forms: one header row, the tabs on one row, the tools below them.
assert.match(css,/body\.task-docked main:has\(#tasks:not\(\[hidden\]\)\) \.page-header>\.heading\{display:grid;grid-template-columns:minmax\(0,1fr\) auto auto;/);
assert.match(css,/body\.task-docked main:has\(#tasks:not\(\[hidden\]\)\) \.page-header>\.heading>button\{grid-row:1\/3;grid-column:auto\}/,'each header button keeps its own column');
assert.match(css,/body\.task-docked \.jump-trigger :is\(\.jump-label,kbd\)\{display:none\}/);
assert.match(css,/body\.task-docked \.work-tabs-row\{flex-wrap:wrap\}body\.task-docked \.work-tools\{flex:1 1 100%\}/);
assert(css.indexOf('body.task-docked .work-tabs-row')<css.indexOf('/* One button scale'));
console.log('Split pane regression PASS: docked in wide My Work, modal elsewhere, edits kept across a switch, Escape closes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
