const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Earlier on this topic: a folded part under each discussion topic, loaded when opened (2026-12-02).
const section=slice('function discussionSection(','\nfunction ');
assert.match(section,/const earlier=el\('details','discussion-earlier'\);earlier\.append\(el\('summary','','Earlier on this topic'\)\);/);
assert.match(section,/api\('\/api\/topics\/earlier',\{meeting_id:detail\.id,topic:topic\.topic\}\)/);
assert.match(section,/if\(!earlier\.open\|\|loaded\)return;/);
// The rendering: newest earlier meetings with their points; an empty answer says the scope.
const node=(tag,cls,text)=>{const n={tag,className:cls||'',textContent:text||'',children:[],append(...k){n.children.push(...k);}};return n;};
const c=vm.createContext({el:node,date:v=>v.slice(0,10),openMeetingBtn:(title,id)=>({tag:'button',textContent:title,id})});
vm.runInContext(slice('function renderEarlier(','function discussionSection(')+';this.renderEarlier=renderEarlier;',c);
const empty=node('details');c.renderEarlier(empty,{scope:'project',meetings:[],more:0});
assert.equal(empty.children[0].textContent,'No earlier meeting in this project discussed this topic.');
const box=node('details');c.renderEarlier(box,{scope:'all',more:1,meetings:[{meeting_id:'m1',title:'Ops 2',date:'2026-11-10T10:00',topic:'Backups',points:[{text:'Six hours.',evidence_timestamp:'00:01:02'}],more:2}]});
const [part,tail]=box.children;assert.equal(part.children[0].children[0].textContent,'Ops 2');
assert.equal(part.children[0].children[1].textContent,'2026-11-10 · Backups');
assert.equal(part.children[1].children[0].children[0].textContent,'Six hours.');
assert.equal(part.children[1].children[1].textContent,'+2 more in that meeting');assert.equal(tail.textContent,'+1 earlier meeting.');
console.log('Earlier on topic PASS: folded under each topic, loaded when opened, newest meetings with points.');
