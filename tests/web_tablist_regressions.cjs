// Every tab strip behaves the same: arrows move and activate, Home and End jump, only the open tab is a tab stop,
// and a tab names the panel it controls.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const start=app.indexOf('function tabStops('),end=app.indexOf('function switchTab(',start);
assert.ok(start>=0&&end>start,'the tab helpers sit in front of switchTab');
const document={activeElement:null};
const c=vm.createContext({document});
vm.runInContext(app.slice(start,end),c);
const tab=(id,selected,hidden=false)=>({id,dataset:{},hidden,tabIndex:0,attrs:selected?{'aria-selected':'true'}:{},clicks:0,focused:0,
 getAttribute(k){return this.attrs[k]??null;},setAttribute(k,v){this.attrs[k]=v;},focus(){this.focused++;document.activeElement=this;},click(){this.clicks++;}});
const bar=id=>({id,dataset:{},onkeydown:null,tabs:[],querySelectorAll(){return this.tabs;}});
const key=(b,key)=>b.onkeydown({key,preventDefault(){this.prevented=true;}});
// The open tab is the only tab stop, and each tab names its panel.
const panel=id=>({id,attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;}});
const work=bar('work-tabs'),panels={task:panel('items-panel'),questions:panel('questions-panel')};
work.tabs=[tab('work-tabs-tab-task',true),tab('work-tabs-tab-questions',false)];work.tabs[0].dataset.workTab='task';work.tabs[1].dataset.workTab='questions';
c.wireTablist(work,t=>panels[t.dataset.workTab]);
assert.deepEqual(work.tabs.map(t=>t.tabIndex),[0,-1]);
assert.equal(work.tabs[0].attrs['aria-controls'],'items-panel');assert.equal(panels.task.attrs['aria-labelledby'],'work-tabs-tab-task');
assert.equal(work.tabs[1].attrs['aria-controls'],'questions-panel');
// ArrowRight moves the focus and activates; Home and End jump to the ends.
work.tabs[0].focus();
let event={key:'ArrowRight',preventDefault(){this.prevented=true;}};work.onkeydown(event);
assert.equal(document.activeElement,work.tabs[1]);assert.equal(work.tabs[1].clicks,1);assert.equal(event.prevented,true);
assert.deepEqual(work.tabs.map(t=>t.tabIndex),[-1,0],'the tab stop follows the focus');
work.onkeydown({key:'Home',preventDefault(){}});assert.equal(document.activeElement,work.tabs[0]);assert.equal(work.tabs[0].clicks,1);
work.onkeydown({key:'End',preventDefault(){}});assert.equal(document.activeElement,work.tabs[1]);
work.onkeydown({key:'ArrowRight',preventDefault(){}});assert.equal(document.activeElement,work.tabs[0],'the strip wraps');
work.onkeydown({key:'ArrowLeft',preventDefault(){}});assert.equal(document.activeElement,work.tabs[1],'the strip wraps');
// An existing handler on the strip still runs, and an unrelated key is left alone.
let ran=0;const chained=bar('team-tabs');chained.tabs=[tab('a',true),tab('b',false)];chained.onkeydown=()=>ran++;
c.wireTablist(chained);chained.tabs[0].focus();chained.onkeydown({key:'ArrowRight',preventDefault(){}});assert.equal(ran,1);
chained.onkeydown({key:'a',preventDefault(){this.prevented=true;}});assert.equal(document.activeElement,chained.tabs[1],'typing does not move the tab');
// A hidden tab is skipped, and a strip with no open tab keeps its first tab reachable.
const settings=bar('settings-tabs');settings.tabs=[tab('x',false,true),tab('y',false)];
c.wireTablist(settings);assert.deepEqual(settings.tabs.map(t=>t.tabIndex),[-1,0]);
settings.tabs[1].focus();settings.onkeydown({key:'ArrowLeft',preventDefault(){}});assert.equal(document.activeElement,settings.tabs[1],'a hidden tab is not a target');
// The selection is changed by the app in many places: the tab stop follows aria-selected.
const detail=bar('detail-tabs');detail.tabs=[tab('tab-review',false),tab('tab-transcript',true)];
c.wireTablist(detail);assert.deepEqual(detail.tabs.map(t=>t.tabIndex),[-1,0]);
detail.tabs[1].attrs['aria-selected']='false';detail.tabs[0].attrs['aria-selected']='true';c.tabStops(detail);
assert.deepEqual(detail.tabs.map(t=>t.tabIndex),[0,-1]);
// Two tabs share one panel (Tasks and Decisions): the open one names it, and a hidden tab never does.
const shared=bar('work-tabs'),items=panel('items-panel');
shared.tabs=[tab('t',true),tab('d',false,true)];
c.wireTablist(shared,()=>items);assert.equal(items.attrs['aria-labelledby'],'t');
shared.tabs[1].hidden=false;shared.tabs[1].attrs['aria-selected']='true';shared.tabs[0].attrs['aria-selected']='false';c.labelPanels(shared);
assert.equal(items.attrs['aria-labelledby'],'d','the open tab names the shared panel');
// A strip that is not there is not an error.
c.wireTablist(null);c.wireTablist(undefined);
console.log('Tablist PASS: one tab stop, arrows and Home/End, panels named, hidden tabs skipped.');
// WebKit leaves plain links out of the Tab order, so the skip link has an explicit tab stop (2026-12-15).
assert.match(require('node:fs').readFileSync('web/index.html','utf8'),/<a class="skip-link" href="#main-content" tabindex="0">Skip to content<\/a>/);
console.log('Skip link PASS: reachable with Tab in WebKit.');
// Every link of the page has the explicit tab stop, so the sidebar is reachable with Tab in the desktop app.
{const html=require('node:fs').readFileSync('web/index.html','utf8'),links=html.match(/<a [^>]*>/g);assert.ok(links.length>10);for(const tag of links)assert.match(tag,/tabindex="0"/,tag);}
console.log('Links PASS: every page link is a tab stop in WebKit.');
