const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// By project (2026-12-17): the person chooses, a suggestion needs a click, and lines without a topic wait in one place.
const node=(tag,cls,text)=>({tag,cls,text:text||'',children:[],append(...n){this.children.push(...n);},prepend(...n){this.children.unshift(...n);},setAttribute(k,v){this[k]=v;}});
const flat=n=>typeof n==='string'?[]:[n,...n.children.flatMap(flat)];
const c=vm.createContext({dailyLooseOpen:true,dailyTopicsOpen:new Set(),AtlantaUX:require('../web/ux.js'),el:node,option:(text,value)=>({...node('option','',text),value}),btn:(cls,text,run)=>({...node('button',cls,text),run}),actionBtn:(cls,text,run)=>({...node('button',cls,text),run}),perform:run=>run(),date:d=>d,showMoment(){},
 projectList:()=>[{id:'p',name:'Pond'},{id:'g',name:'Garden'},{id:'o',name:'Old',archived:true}]});
vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('function dailyByProject(','function renderDailyAfter('),c);
const line=(text,field='updates')=>({key:text,field,text,person:'Vera',timestamp:'00:01:00'}),saved=[];
const units=[{id:'1',topic:'Pump',chosen:false,suggestion:{project_id:'p',reason:'The notes name this project'},lines:[line('Fixed'),line('Test','today')]},{id:'2',topic:'Lunch',chosen:false,suggestion:{project_id:null,reason:'Earlier'},lines:[line('Pizza')]},
 {id:'3',topic:'Soil',chosen:true,project_id:'g',kept:'moment',lines:[line('Dug')]},{id:'4',topic:'Talk',chosen:true,project_id:null,lines:[line('News')]},{id:'5',topic:null,chosen:false,suggestion:{project_id:'g',reason:'A line mentions it',weak:true},lines:[line('Buy seeds','decisions')]}];
const box=c.dailyByProject(units,{updates:'Update',today:'Plan',decisions:'Decision'},false,async rows=>{saved.push(JSON.parse(JSON.stringify(rows)));}),all=flat(box);
assert.deepEqual(all.filter(n=>n.tag==='h3').map(n=>n.text),['Not chosen yet · 2','Garden · 1','No project · 1']);
// A topic with several lines closes to its first one; a single line shows as it is (2026-12-17).
assert.deepEqual(all.filter(n=>n.tag==='summary').map(n=>n.text),['Fixed · and 1 more line','Lines without a topic · 1 · 1 with a suggestion']);
assert.ok(all.findIndex(n=>/^Use all/.test(n.text))>all.findIndex(n=>n.text==='Use Pond'),'the person reads the suggestions before Use all');
const picks=all.filter(n=>n.tag==='select');assert.deepEqual(picks.map(p=>p.value),['__open__','__open__','__open__','g','']);
assert.deepEqual(picks[0].children.map(o=>o.text),['Choose a project…','No project','Pond','Garden'],'no archived project');
assert.equal(saved.length,0);
all.find(n=>n.text==='Use Pond').run();all.find(n=>n.text==='Use No project').run();all.find(n=>n.text==='Use all 2 suggestions').run();
picks[3].value='__open__';picks[3].onchange();picks[4].value='p';picks[4].onchange();
assert.deepEqual(saved,[[{id:'1',project_id:'p'}],[{id:'2',project_id:null}],[{id:'1',project_id:'p'},{id:'2',project_id:null}],[{id:'3',clear:true}],[{id:'4',project_id:'p'}]]);
assert.ok(all.some(n=>/changed the name of this topic/.test(n.text)));
// One line of a topic with its own project stands under that project, and can follow its topic again.
{
 saved.length=0;const rows=[{id:'6',topic:'Yard',chosen:true,project_id:'g',lines:[{...line('Dug'),id:'line:a'},{...line('Filter'),id:'line:b',own:true,chosen:true,project_id:'p'}]}];
 const box=c.dailyByProject(rows,{updates:'Update'},false,async x=>{saved.push(JSON.parse(JSON.stringify(x)));}),nodes=flat(box);
 assert.deepEqual(nodes.filter(n=>n.tag==='h3').map(n=>n.text),['Garden · 1','Pond · 1']);assert.equal(nodes.filter(n=>/Filter/.test(n.text)).length,1);
 const other=nodes.find(n=>n.text==='Other project…');let pick;other.replaceWith=n=>{pick=n;n.focus=()=>{};};other.onclick();assert.equal(pick.value,'__open__');pick.value='p';pick.onchange();
 const back=nodes.find(n=>/Project of the line Filter/.test(n['aria-label']||''));assert.equal(back.value,'p');back.value='__open__';back.onchange();
 assert.deepEqual(saved,[[{id:'line:a',project_id:'p'}],[{id:'line:b',clear:true}]]);
 console.log('Line project PASS: other project, its own place, back to the topic.');
}
{
 const loose=['a','b'].map(id=>({id,topic:null,chosen:false,suggestion:{project_id:'p',reason:'Close',weak:true},lines:[line(id)]}));saved.length=0;
 flat(c.dailyByProject(loose,{},false,async x=>{saved.push(x.length);})).find(n=>n.text==='Use the 2 suggestions below').run();assert.deepEqual(saved,[2]);
 assert.equal(flat(c.dailyByProject(loose,{},false,async()=>{})).find(n=>n.cls==='daily-loose').open,true,'the list stays open after a choice');
}
console.log('Daily by project PASS: sections, suggestions by click, take back, renamed topic.');
assert.match(app,/projectId:project\?\.id\|\|null\}\)/);assert.match(app,/const initialId=projectId\?projectId:source\?/);
assert.match(slice('function renderTimeline(','const TIMELINE_EVENTS='),/if\(event\.kind==='daily'\)/);
assert.match(slice('function projectStage(','// Project setup'),/'Make project active',\(\)=>change\(\{action:'lifecycle',value:'active'\}[^]*'Keep Completed',\(\)=>change\(\{action:'lifecycle_keep'\}/);
assert.match(app,/other_names:\$\('project-names'\)\.value\.split\(','\)/,'other names are saved in the project editor');
console.log('Project timeline, task project, completed offer and other names PASS.');
