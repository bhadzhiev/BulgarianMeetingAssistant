// The project at a glance (2026-12-20): type, owner and dates, GitHub and named links, the goal and the description.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,className:cls,textContent:text??'',children:[],append(...n){this.children.push(...n);}});
const c=vm.createContext({el:node,state:{people:[{id:'a1',name:'Ana'}]},date:v=>v,statusBadge:({label})=>node('span','badge',label),
 PROJECT_SCHEDULE:{late:['danger','Late'],at_risk:['warn','At risk'],set:['ok','Planned']}});
vm.runInContext(slice('const LINK_CATEGORIES=','function linkProblem(')+slice('function projectHeader(','function fieldLabel('),c);
const parts=c.projectHeader({id:'l',name:'LINKIN Infrastructure For Teams',short_code:'LIFT',kind:'ongoing',owner_person_id:'a1',start_date:'2026-08-10',goal:'One platform for the APIs',
 description:'Integration platform',other_names:['Lift'],repositories:['org/client'],links:[{title:'Architecture',url:'https://docs.example.com/a',category:'documentation'}],schedule:{state:'set',notes:['Starts in 2 days']}});
const [facts,notes,links,goal,desc,names]=parts;
assert.equal(facts.textContent,'LIFT · Ongoing · Owner Ana · Started 2026-08-10');assert.equal(facts.children.at(-1).textContent,'Planned');
assert.equal(notes.textContent,'Starts in 2 days');
assert.deepEqual(JSON.parse(JSON.stringify(links.children.map(a=>[a.textContent,a.href,a.target]))),[['GitHub · org/client ↗','https://github.com/org/client','_blank'],['Architecture ↗','https://docs.example.com/a','_blank']]);
assert.equal(goal.textContent,'One platform for the APIs');assert.equal(desc.tag,'details');assert.equal(desc.children[0].textContent,'Project description');
assert.equal(names.textContent,'Also called: Lift');
const bare=c.projectHeader({id:'p',name:'Pond'});
assert.deepEqual([...bare].map(p=>p.textContent),['Delivery · No owner','No goal yet. Edit project to write what this project exists to deliver.'],'no links, no description: only facts and the goal');
assert(app.includes("box.append(...projectHeader(current),projectStage(current,data.items||[]),"),'the header comes first in the Overview');
assert(!app.includes('function projectDetails('),'the details list is replaced by the header');
console.log('Project header PASS: facts, schedule, GitHub and named links, goal, folded description.');
