// A source list is a group of buttons: the open row says so with aria-current, it is the one tab stop,
// and the arrow keys, Home and End move through the rows like a mail client.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const document={activeElement:null};
const c=vm.createContext({document,el:(tag,cls,text)=>({tag,cls,text,children:[],append(...n){this.children.push(...n)}}),
 btn:(cls,label)=>({cls,label,attrs:{},tabIndex:0,clicks:0,focused:0,append(){},setAttribute(k,v){this.attrs[k]=v;},focus(){this.focused++;document.activeElement=this;},click(){this.clicks++;}}),
 perform:fn=>fn()});
vm.runInContext(slice('function sourceRow(','// A source that already has a task')+slice('// Arrow keys move through a source list','function emptyState('),c);
const list=()=>({rows:[],onkeydown:null,querySelectorAll(){return this.rows;}});
const fill=(l,selected)=>{l.rows=[0,1,2].map(i=>c.sourceRow(i===selected,[],()=>{}));return l;};
// No listbox role is left in the page or in a row.
assert.doesNotMatch(html,/role="listbox"/);assert.doesNotMatch(app,/role','option'/);
for(const id of ['agentmail-list','gmail-threads','chat-spaces','github-items','github-link-results'])assert.match(html,new RegExp('id="'+id+'"[^>]*role="group"'),id+' is a labelled group');
// The open row is the tab stop and says it is current; the others wait for the arrow keys.
const l=fill(list(),1);
assert.equal(l.rows[1].attrs['aria-current'],'true');assert.equal(l.rows[0].attrs['aria-current'],undefined);
assert.deepEqual(l.rows.map(r=>r.tabIndex),[-1,0,-1]);
c.listKeys(l);assert.equal(typeof l.onkeydown,'function');
l.rows[1].focus();
let event={key:'ArrowDown',preventDefault(){this.prevented=true;}};l.onkeydown(event);
assert.equal(document.activeElement,l.rows[2]);assert.equal(l.rows[2].clicks,1);assert.equal(event.prevented,true);
assert.deepEqual(l.rows.map(r=>r.tabIndex),[-1,-1,0],'the tab stop follows the arrow keys');
l.onkeydown({key:'Home',preventDefault(){}});assert.equal(document.activeElement,l.rows[0]);
l.onkeydown({key:'ArrowUp',preventDefault(){}});assert.equal(document.activeElement,l.rows[0],'the first row stays first');
l.onkeydown({key:'End',preventDefault(){}});assert.equal(document.activeElement,l.rows[2]);
l.onkeydown({key:'ArrowDown',preventDefault(){}});assert.equal(document.activeElement,l.rows[2],'the last row stays last');
l.onkeydown({key:'a',preventDefault(){this.prevented=true;}});assert.equal(document.activeElement,l.rows[2],'typing does not move the row');
// A list with no open row keeps its first row reachable.
const none=fill(list(),-1);c.listTabStop(none);assert.deepEqual(none.rows.map(r=>r.tabIndex),[0,-1,-1]);
// The focus must be in the list for the keys to act.
const other=fill(list(),0);c.listKeys(other);document.activeElement={};other.onkeydown({key:'ArrowDown',preventDefault(){}});assert.equal(other.rows[1].clicks,0);
console.log('Source list PASS: a group of buttons, one tab stop, arrows with Home and End.');
