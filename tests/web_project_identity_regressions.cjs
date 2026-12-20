// One project identity (2026-12-20): the short code in compact places, the full name and the stage on hover.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,className:cls,textContent:text??'',title:'',children:[],style:{setProperty(){}},attrs:{},setAttribute(k,v){this.attrs[k]=v;},append(...n){this.children.push(...n);}});
const c=vm.createContext({el:node,option:(t,v)=>({t,v}),projectList:()=>[],document:{createTextNode:text=>({text})},projectTone:()=>null});
vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('function projectDot(','\n')+slice('function projectChip(','\n'),c);
const lift={id:'l',name:'LINKIN Infrastructure For Teams',short_code:'LIFT'},plain={id:'p',name:'Pond',lifecycle:'completed'};
assert.equal(c.projectShort(lift),'LIFT');assert.equal(c.projectShort(plain),'Pond','without a short code, the name');
assert.equal(c.projectTitle(lift),'LINKIN Infrastructure For Teams (LIFT) · Active');assert.equal(c.projectTitle(plain),'Pond · Completed');
assert.equal(c.projectOptionText(lift),'LIFT — LINKIN Infrastructure For Teams');assert.equal(c.projectLabel(plain),'Pond · Completed');
const chip=c.projectChip(lift);assert.equal(chip.children[1].text,'LIFT');assert.equal(chip.title,'LINKIN Infrastructure For Teams (LIFT) · Active');assert.equal(chip.attrs['aria-label'],'Project LINKIN Infrastructure For Teams (LIFT) · Active');
assert.equal(c.projectChip(lift,{full:true}).children[1].text,'LINKIN Infrastructure For Teams · LIFT','search results show the full name and the code');
// Lists use "CODE — Name"; the selectors take their text from projectLabel.
const options=[...c.projectOptions({purpose:'work',keep:null})].map(o=>o.t);assert.deepEqual(options,[]);
c.projectList=()=>[lift];assert.deepEqual([...c.projectOptions()].map(o=>o.t),['LIFT — LINKIN Infrastructure For Teams']);
for(const use of ["if(project)chips.append(projectChip(project,{full:true}));","'Projects: '+projects.map(projectShort).join(', ')","const rest=projects.slice(3).map(projectTitle).join(', ')","summary.append(document.createTextNode(projectShort(project)))"])assert(app.includes(use),use);
assert(!/chip\.title=project\.name/.test(app),'no chip sets only the name as its title');
console.log('Project identity PASS: short code in chips, full name and stage on hover, CODE — Name in lists.');
