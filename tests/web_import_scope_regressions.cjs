const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Import asks for the type, the project and the series before the file (2026-12-17).
assert.match(html,/id="import-type"[^]*id="import-project"[^]*id="import-series"[^]*id="import-file"/);
const controls={},$=id=>controls[id]||=({value:'',options:[],replaceChildren(...o){this.options=o;}});
const series=[{id:'t',name:'Round',project_id:null,type:'daily'}],c=vm.createContext({view:'conversations',selected:null,state:{projects:{projects:[{id:'g',name:'Garden'}],series}},option:(text,value)=>({text,value}),$,stored:()=>'',renderRecordMore(){},renderLibrary(){},leaveEdits:async()=>true,show(v){c.view=v;},
 seriesType:id=>series.find(s=>s.id===id)?.type||'general',fillTypes:(control,value)=>{control.value=value;}});
vm.runInContext(slice('const projectList=','// Meeting types: the purpose')+slice('function fillProjects(','function syncProjects(')+slice('const syncRecordPrepare=',"$('record-prepare').onclick")+slice('async function openImport(',"$('open-import').onclick"),c);
const scope=()=>JSON.parse(JSON.stringify(vm.runInContext('importScope()',c)));
(async()=>{
 await c.openImport();assert.deepEqual(scope(),{project_id:null,series_id:null,meeting_type:'general'});
 $('import-type').value='daily';$('import-type').onchange();assert.deepEqual(scope(),{project_id:null,series_id:'t',meeting_type:'daily'});
 $('import-project').value='g';$('import-project').onchange();assert.deepEqual(scope(),{project_id:'g',series_id:'t',meeting_type:'daily'});
 await c.openImport();assert.equal(scope().series_id,null,'a new visit starts empty');
 await c.openImport({project:'',series:'t',type:'daily'});assert.deepEqual(scope(),{project_id:null,series_id:'t',meeting_type:'daily'});
 c.view='setup';$('record-project').value='g';$('record-series').value='';$('record-type').value='planning';await c.openImport();assert.deepEqual(scope(),{project_id:'g',series_id:null,meeting_type:'planning'});
 assert.match(app,/api\('\/api\/import',\{text,filename,modified,scope:importScope\(\)\}\)/);
 assert.match(app,/setRequestHeader\('X-Scope',encodeURIComponent\(JSON\.stringify\(importScope\(\)\)\)\)/);
 assert.match(app,/'Import this daily…',\(\)=>openImport\(\{project:data\.project_id\|\|'',series:data\.series_id,type:'daily'\}\)/);
 console.log('Import scope PASS: choices before the file, team daily, New meeting choices, Before the daily button.');
})().catch(e=>{console.error(e);process.exit(1);});
