const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// A team series has no project (2026-12-16) and is offered with each project and without one.
const series=[{id:'t',name:'Morning round',project_id:null,type:'daily'},{id:'g',name:'Garden round',project_id:'garden',type:'daily'}];
const controls={};const $=id=>controls[id]||=({value:'',options:[],replaceChildren(...o){this.options=o;}});
const stored={},c=vm.createContext({state:{projects:{projects:[{id:'garden'}],series}},option:(text,value)=>({text,value}),$,stored:k=>stored[k]||'',renderRecordMore(){},seriesType:id=>series.find(s=>s.id===id)?.type||'general'});
vm.runInContext(slice('const seriesOf=','// Meeting types: the purpose')+slice('function fillSeries(','function syncProjects(')+slice('const syncRecordPrepare=','$(\'record-prepare\').onclick'),c);
const fill=(project,value)=>{c.fillSeries($('x'),project,value,'No series');return $('x').options.map(o=>o.text);};
assert.deepEqual(fill('','t'),['No series','Morning round · team']);assert.equal($('x').value,'t');assert.equal($('x').disabled,false);
assert.deepEqual(fill('garden',''),['No series','Garden round','Morning round · team']);
// Choosing Daily selects the one team series; a changed project keeps it; a chosen series or project is never replaced.
c.fillSeries($('record-series'),'','','No series');$('record-type').value='daily';$('record-type').onchange();assert.equal($('record-series').value,'t');assert.equal($('record-prepare').disabled,false);
$('record-project').value='garden';$('record-project').onchange();assert.equal($('record-series').value,'t');assert.equal($('record-type').value,'daily');
$('record-series').value='';$('record-type').onchange();assert.equal($('record-series').value,'');
series.push({id:'u',name:'Second',project_id:null,type:'daily'});$('record-project').value='';$('record-type').onchange();assert.equal($('record-series').value,'','two series, no guess');
stored['daily-series']='u';c.fillSeries($('record-series'),'','','No series');$('record-type').onchange();assert.equal($('record-series').value,'u');
console.log('Team series choice PASS: offered everywhere, one clear choice for a daily, nothing replaced.');
// Prepare opens a team series without a project; the daily view creates, converts and fills it.
const prepare=slice('async function openPrepare(','// The daily\'s context');
assert.match(prepare,/isTeamSeries\(wanted\)\?\{project:'',series:wanted,type:kind\|\|''\}/);
assert.match(prepare,/if\(!prepareScope\.project&&!prepareScope\.series\)/);
assert.match(slice('function dailyOpen(','async function openDailyReview('),/if\(!project&&!series&&saved\)/);
const before=slice('function renderDailyBefore(','function renderDailyAfter(');
assert.match(before,/'Create team series…',\(\)=>create\(null\)/);assert.match(before,/'Make team series…'/);
assert.match(before,/if\(daily\.earlier\?\.length\)box\.append\(earlierDailies\(data\.series_id,daily\.earlier\)\);/);
assert.match(slice('function earlierDailies(','function renderDailyBefore('),/They keep their project, notes and tasks\./);
assert.match(app,/series:m\.series_id&&\(pick\.value&&pick\.value===m\.project_id\|\|isTeamSeries\(m\.series_id\)\)\?\{id:m\.series_id\}:null/);
assert.match(app,/option\(project\?'New series…':'New team series…','__new__'\)/);
assert.match(html,/A team series needs no project, for people who work in several projects\./);
console.log('Team series screens PASS: prepare, create, convert, earlier dailies, scope dialog.');
