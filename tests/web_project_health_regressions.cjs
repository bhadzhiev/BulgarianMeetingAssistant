const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Overview order: health, owner and dates, risks, milestones.
assert.match(app,/box\.append\(\.\.\.projectHeader\(current\),projectStage\(current,data\.items\|\|\[\]\),\.\.\.\[projectSetup\(current,data\),projectNowBlock\(current\),healthBlock\(current\)\]\.filter\(Boolean\),milestoneBlock\(current\),riskBlock\(current\)\);/);
assert.match(app,/const PROJECT_HEALTH=\{off_track:\['danger','Off track'\],attention:\['warn','Needs attention'\],on_track:\['ok','On track'\],no_dates:\['muted','Not enough dates'\],no_plan:\['muted','No plan yet'\]\};/);
// The health shows every reason from the server; the card shows the badge unless there is no plan.
assert.match(slice('function healthBlock(','async function changeRisk('),/list\.append\(\.\.\.\(project\.health\?\.reasons\|\|\[\]\)\.map\(reason=>el\('li','',reason\)\)\)/);
assert.match(app,/if\(!ended&&health&&project\.health\.state!=='no_plan'\)head\.append\(statusBadge\(\{tone:health\[0\],label:health\[1\]\}\)\);/);
console.log('Project health PASS: order, states, reasons, card badge.');
// Risks: open first by impact; close or reopen; edit; delete asks first.
const risks=slice('function riskBlock(','// Project owner and dates');
assert.match(risks,/sort\(\(a,b\)=>Number\(b\.open\)-Number\(a\.open\)\|\|order\[a\.impact\]-order\[b\.impact\]/);
assert.match(risks,/row\.open\?'Close':'Reopen'/);
assert.match(risks,/await ask\('Delete the risk "'\+row\.text\+'"\?',\{ok:'Delete',danger:true\}\)/);
assert.match(risks,/'No risks recorded\.':'No risks recorded\. Add what may go wrong, its impact and how you plan to handle it\.'\)\)/);
assert.match(slice('function riskForm(','function riskBlock('),/changeRisk\(\{project_id:project\.id,action:row\?'edit':'add',id:row\?\.id,text:text\.value,impact:impact\.value,mitigation:mitigation\.value\}\)/);
assert.match(app,/async function changeRisk\(body\)\{state\.projects=\(await api\('\/api\/projects\/risk',body\)\)\.projects;/);
assert.match(css,/\.risk-row\.closed strong\{/);
console.log('Project risks PASS: order, close/reopen, edit, delete asks, empty note.');
