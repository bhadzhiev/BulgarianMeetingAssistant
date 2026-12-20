// One project field for a task (2026-12-20): chips with ×, ＋ Project with a search by name or code, explicit Use meeting
// projects and No project. Add keeps the other projects; only projects that take work are offered.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,className:cls,textContent:text??'',value:'',children:[],style:{setProperty(){}},attrs:{},setAttribute(k,v){this.attrs[k]=v;},append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;}});
const projects=[{id:'l',name:'LINKIN Infrastructure For Teams',short_code:'LIFT'},{id:'g',name:'Google Workspace',short_code:'GWS'},{id:'d',name:'Done',lifecycle:'completed'},{id:'n',name:'Network'}];
const c=vm.createContext({el:node,option:(t,v)=>({t,v}),projectList:()=>projects,document:{createTextNode:text=>({text})},projectTone:()=>null,projectDot:()=>node('span','dot'),
 btn:(cls,text,run)=>Object.assign(node('button',cls,text),{onclick:run,type:''})});
vm.runInContext(slice('// Which projects take new work','function fillSeries(')+slice('// One project field for a task (2026-12-20,','// The field around the project picker')+slice('function projectChip(','\n'),c);
const options=p=>p.children[1].children[1].children[1].children.filter(n=>n.tag==='button').map(n=>n.textContent);
const chipText=p=>p.children[0].children.map(n=>n.children?.[1]?.text??n.textContent);
let changes=0;const picker=c.projectPicker(['l','d'],{canInherit:true});picker.onchange=()=>changes++;
assert.deepEqual(chipText(picker),['LIFT','Done'],'a finished project stays as a chip on existing work');
assert.deepEqual(options(picker),['GWS — Google Workspace','Network'],'the list offers only other projects that take work');
const search=picker.children[1].children[1].children[0];search.value='gws';search.oninput();assert.deepEqual(options(picker),['GWS — Google Workspace'],'search finds the short code');
search.value='net';search.oninput();assert.deepEqual(options(picker),['Network'],'search finds the name');
picker.children[1].children[1].children[1].children[0].onclick();
assert.deepEqual([...picker.ids()],['l','d','n'],'Add keeps the other projects');assert.equal(changes,1);assert.equal(picker.state().changed,true);assert.equal(search.value,'');
picker.children[0].children[1].children.at(-1).onclick();assert.deepEqual([...picker.ids()],['l','n'],'× removes only that project');
assert.equal(picker.children[0].children[0].children.at(-1).attrs['aria-label'],'Remove LINKIN Infrastructure For Teams (LIFT) · Active');
const [useMeeting,none]=picker.children[1].children[1].children[2].children;assert.deepEqual([useMeeting.textContent,none.textContent],['Use meeting projects','No project']);
useMeeting.onclick();assert.deepEqual(JSON.parse(JSON.stringify(picker.state())),{changed:true,inherit:true,ids:[]});assert.equal(picker.children[0].children[0].textContent,'The projects of its meetings, after Save');
none.onclick();assert.deepEqual(JSON.parse(JSON.stringify(picker.state())),{changed:true,inherit:false,ids:[]});
const fresh=c.projectPicker([]);assert.equal(fresh.children[1].children[1].children[2].children.length,1,'without meetings there is no Use meeting projects');assert.equal(fresh.state().changed,false);assert.equal(fresh.value,'');
fresh.set(['g']);assert.equal(fresh.value,'g');assert.equal(fresh.state().changed,false,'set from the meeting is no change by the person');
// Edit task saves only a change: the list of projects, or null for the meeting projects. New task sends every chosen project.
assert(app.includes("const projectState=project.state();if(projectState.changed)changes.project_ids=projectState.inherit?null:projectState.ids;"));
assert(app.includes("meeting_id:meeting.value||null,project_ids:project.ids(),request_id:requestId};"));
assert(app.includes("option('Add to project','add_project_ids'),option('Move to project','project_ids')"),'the bulk tools have Add and Move');
console.log('Project picker PASS: chips, search by name and code, add keeps, × removes one, explicit meeting projects and none, bulk Add.');
