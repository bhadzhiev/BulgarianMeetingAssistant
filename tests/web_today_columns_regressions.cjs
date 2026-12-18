// Today in two columns (2026-12-18, Spatial Dock): the meetings of the day left, the work right; a narrow window and a
// page without a calendar keep one column.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const start=app.indexOf(' // Two columns (2026-12-18, Spatial Dock)');assert.notEqual(start,-1);
const step=app.slice(start,app.indexOf('\n}',start));
const make=cls=>{const n={className:cls,children:[],parent:null,
 matches(sel){return sel.split(',').some(s=>s.trim().slice(1)===this.className);},
 append(...nodes){for(const x of nodes){if(x.parent)x.parent.children.splice(x.parent.children.indexOf(x),1);x.parent=this;this.children.push(x);}}};return n;};
const run=(classes,recent)=>{const body=make('today-body');body.append(...classes.map(make));vm.runInNewContext(step,{body,recentSection:recent?make('today-recent'):null,el:(tag,cls)=>make(cls)});return body;};
const names=n=>n.children.map(c=>c.className);

let body=run(['today-glance','today-top','notice today-profile','today-up-next','today-upcoming','today-section','today-section','today-on-hold','today-inbox']);
assert.deepEqual(names(body),['today-glance','today-top','today-columns'],'the strip and the actions stay above both columns');
const [meetings,work]=body.children[2].children;
assert.deepEqual(names(meetings),['today-up-next','today-upcoming']);
assert.deepEqual(names(work),['notice today-profile','today-section','today-section','today-on-hold','today-inbox'],'the work keeps its order');
body=run(['today-glance','today-top','today-section','empty-note']);
assert.deepEqual(names(body),['today-glance','today-top','today-section','empty-note'],'without a calendar the page keeps one column');
body=run(['today-glance','today-top','today-upcoming','today-section']);
assert.deepEqual(names(body.children[2].children[0]),['today-upcoming'],'an error or an empty list still stands left');
// Recent conversations (2026-12-18) stand left under the meetings, also without a calendar.
body=run(['today-glance','today-top','today-up-next','today-upcoming','today-section'],true);
assert.deepEqual(names(body.children[2].children[0]),['today-up-next','today-upcoming','today-recent']);
body=run(['today-glance','today-top','today-section'],true);
assert.deepEqual(names(body.children[2].children[0]),['today-recent']);assert.deepEqual(names(body.children[2].children[1]),['today-section']);

assert.match(css,/@media\(min-width:1280px\)\{\n \.today-body:has\(\.today-columns\)\{max-width:1320px\}\n \.today-columns\{grid-template-columns:minmax\(280px,360px\) minmax\(0,1fr\);/);
assert.match(css,/\.today-meetings\{position:sticky;top:12px\}/,'the meetings stay in view while the work scrolls');
assert(!/today-columns\{grid-template-columns/.test(css.slice(0,css.indexOf('@media(min-width:1280px){\n .today-body'))),'one column below 1280px');
console.log('Today columns PASS: meetings left and sticky, work right in its order, one column without a calendar.');
