const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Project lifecycle (2026-12-16): five stages; active is the default and shows no badge.
assert.match(app,/const PROJECT_STAGE=\{planning:\['muted','Planning'\],active:\['ok','Active'\],on_hold:\['warn','On hold'\],completed:\['ok','Completed'\],cancelled:\['muted','Cancelled'\]\};/);
assert.match(app,/const stage=project\.lifecycle\|\|'active';if\(stage==='active'\)return null;/);
// The completion review counts the done and the remaining work, from the data the page already has.
const ctx={questionOpen:q=>['open','asked'].includes(q.status),AtlantaTasks:require('../web/task-model.js'),AtlantaUX:{count:(n,label)=>n+' '+label+(n===1?'':'s')}};
vm.runInNewContext(slice('function closingSummary(','function projectStage(')+';this.run=closingSummary;',ctx);
const items=[{kind:'task',status:'done',workflow_state:'done'},{kind:'task',status:'open',workflow_state:'review'},{kind:'task',status:'open',workflow_state:'todo'},
 {kind:'task',status:'open',acceptance_state:'proposed'},{kind:'task',status:'open',dismissed:true},{kind:'question',status:'open'},{kind:'question',status:'answered'}];
const project={milestones:[{state:'reached'},{state:'late'}],risks:[{open:true},{open:false}]};
assert.deepEqual(JSON.parse(JSON.stringify(ctx.run(project,items))),{done:['✓ 1 completed task','✓ 1 answered question','✓ 1 reached milestone'],
 left:['⚠ 2 open tasks','⚠ 1 result awaiting acceptance','⚠ 1 open question','⚠ 1 open risk','⚠ 1 milestone not reached']});
assert.deepEqual(JSON.parse(JSON.stringify(ctx.run({},[]))),{done:[],left:[]});
console.log('Project lifecycle summary PASS: done and remaining work, proposed and hidden tasks left out.');
// Completing or cancelling asks first and closes nothing (the ⋯ menu actions, 2026-12-20).
const stage=slice('async function changeProjectStage(','function renderProjectMenu(');
assert.match(stage,/if\(\['completed','cancelled'\]\.includes\(value\)\)/);
assert.match(stage,/'\\n\\nOpen work stays open\. Close or move it yourself\.':'\\n\\nNo open work remains\.'/);
assert.match(stage,/if\(!\(await ask\(text,\{ok:left\.length\?verb\+' anyway':verb\+' project',cancel:'Not now'\}\)\)\)return;/);
assert.match(stage,/api\('\/api\/projects\/change',\{kind:'projects',id:project\.id,action:'lifecycle',value\}\)/);
assert.match(app,/if\(current&&stageBadge\(current\)\)title\.append\(' ',stageBadge\(current\)\);/);
assert.match(app,/box\.append\(\.\.\.projectHeader\(current\),projectStage\(current,data\.items\|\|\[\]\),\.\.\.\[projectSetup\(current,data\),projectNowBlock\(current\),healthBlock\(current\)\]\.filter\(Boolean\),milestoneBlock\(current\),riskBlock\(current\)\);/);
assert.match(app,/el\('strong','',project\.name\)\);[\s\S]*?if\(stageBadge\(project\)\)head\.append\(stageBadge\(project\)\);/);
assert.match(css,/\.project-stage\{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin:8px 0\}/);
console.log('Project lifecycle UI PASS: menu actions, badges, review before completing.');
