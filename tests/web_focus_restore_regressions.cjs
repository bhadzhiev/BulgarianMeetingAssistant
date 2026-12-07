// A re-render replaces the focused node. The same control in the same row, or in the row that took its place, gets the focus back.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const start=app.indexOf('const FOCUSABLE='),end=app.indexOf('function renderTasks() {',start);
assert.ok(start>=0&&end>start,'the focus helpers sit in front of renderTasks');
const document={activeElement:null,body:{}};
let rows=[],boxes={};
const c=vm.createContext({document,$:id=>id==='task-list'?{querySelectorAll:()=>rows}:boxes[id]||null});
vm.runInContext(app.slice(start,end),c);
const control=owner=>({owner,focus(){document.activeElement=this;}});
const row=(id,count)=>{const controls=Array.from({length:count},()=>control(id));return {dataset:{itemId:id},controls,querySelectorAll:()=>controls};};
const box=(id,count)=>{const controls=Array.from({length:count},()=>control(id));return {id,controls,querySelectorAll:()=>controls};};
// A control inside a row: the same row keeps the focus on the same control.
rows=[row('a',3),row('b',3)];document.activeElement=rows[1].controls[2];document.activeElement.closest=()=>rows[1];
const spot=JSON.parse(JSON.stringify(c.captureFocus()));assert.deepEqual(spot,{row:'b',at:1,index:2});
const fresh=[row('a',3),row('b',3)];rows=fresh;c.restoreFocus(spot);
assert.equal(document.activeElement,fresh[1].controls[2],'the same control of the same row');
// The row is gone (Mark done under the Open filter): the row that took its place gets the focus.
const moved=[row('a',3),row('c',3)];rows=moved;c.restoreFocus({row:'b',at:1,index:2});
assert.equal(document.activeElement,moved[1].controls[2],'the row that took the place');
// The list shrank past that position: the last row.
const shorter=[row('a',3)];rows=shorter;c.restoreFocus({row:'b',at:1,index:0});
assert.equal(document.activeElement,shorter[0].controls[0],'the last row');
// Nothing left: no error and no focus change.
rows=[];const before=document.activeElement;c.restoreFocus({row:'b',at:1,index:0});assert.equal(document.activeElement,before);
// A filter control outside the rows.
boxes['status-filter']=box('status-filter',4);document.activeElement=boxes['status-filter'].controls[1];document.activeElement.closest=selector=>selector.includes('status-filter')?boxes['status-filter']:null;
const filterSpot=JSON.parse(JSON.stringify(c.captureFocus()));assert.deepEqual(filterSpot,{box:'status-filter',index:1});
boxes['status-filter']=box('status-filter',4);c.restoreFocus(filterSpot);assert.equal(document.activeElement,boxes['status-filter'].controls[1],'the same filter control');
// No focus, or focus somewhere that is not rebuilt: nothing is captured and nothing is moved.
document.activeElement=document.body;assert.equal(c.captureFocus(),null);c.restoreFocus(null);
document.activeElement={closest:()=>null};assert.equal(c.captureFocus(),null);
console.log('Focus restore PASS: a re-render keeps the keyboard in the row, the filter, or the row that replaced it.');
