// Project setup actions (2026-12-20): advice only for Planning and Active, and Add milestone goes to the Overview form.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,className:cls,textContent:text??'',children:[],append(...n){this.children.push(...n);}});
const calls=[],form={open:false,scrolled:false,scrollIntoView(){this.scrolled=true;},querySelector:()=>({focus(){calls.push('focus');}})};
const c=vm.createContext({el:node,option:(t,v)=>({t,v}),projectList:()=>[],icon:name=>node('svg',name),document:{createTextNode:text=>({text}),querySelector:selector=>{calls.push(selector);return form;}},
 btn:(cls,text,run)=>({...node('button',cls,text),run}),AtlantaTasks:require('../web/task-model.js'),AtlantaUX:require('../web/ux.js'),itemsData:{items:[]},
 workspaceSection:'settings',renderWorkspace:()=>calls.push('render:'+c.workspaceSection),syncRoute:()=>calls.push('route'),perform:fn=>fn(),editProject:()=>calls.push('edit'),loadWorkspace(){}});
vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('function setupSteps(','function fieldLabel('),c);
const buttons=box=>box.children.flatMap(child=>child.children||[]).flatMap(row=>row.children||[]).filter(n=>n.tag==='button');
for(const stage of ['on_hold','completed','cancelled'])assert.equal(c.projectSetup({id:'p',name:'P',lifecycle:stage},{items:[]}),null,stage+' gets no setup advice');
assert.equal(c.projectSetup({id:'p',name:'P',archived:true},{items:[]}),null,'an archived project gets no setup advice');
for(const stage of [undefined,'planning'])assert.notEqual(c.projectSetup({id:'p',name:'P',lifecycle:stage},{items:[]}),null);
const box=c.projectSetup({id:'p',name:'P',goal:'G'},{items:[]}),[owner,target,milestone]=buttons(box);
assert.deepEqual([owner.textContent,target.textContent,milestone.textContent],['Edit project','Edit project','Add milestone']);
milestone.run();
assert.deepEqual(calls,['render:overview','route','.project-milestones .milestone-add','focus'],'Add milestone opens the Overview, then its form');
assert.equal(form.open,true);assert.equal(form.scrolled,true);
calls.length=0;c.workspaceSection='overview';milestone.run();assert.deepEqual(calls,['.project-milestones .milestone-add','focus'],'on the Overview it only opens the form');
owner.run();assert.equal(calls.at(-1),'edit');
console.log('Project setup actions PASS: advice only for Planning and Active, Add milestone opens the Overview form.');
