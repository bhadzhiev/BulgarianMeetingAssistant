const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Project setup (2026-12-16): four steps; the section leaves when all are done.
const ctx={AtlantaTasks:require('../web/task-model.js')};
vm.runInNewContext(slice('function setupSteps(','function projectSetup(')+';this.steps=setupSteps;this.candidates=setupCandidates;',ctx);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.steps({}))).map(([, ,ok])=>ok),[false,false,false,false]);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.steps({goal:'G',owner_person_id:'p',target_date:'2027-01-01',milestones:[{}]}))).map(([, ,ok])=>ok),[true,true,true,true]);
// Candidates come from code: open, accepted, visible tasks without a project in one of the project's repositories.
const items=[{id:'a',kind:'task',status:'open',destination_repository:'Org/Lift'},{id:'b',kind:'task',status:'open',destination_repository:'org/lift',effective_project_ids:['p2']},
 {id:'c',kind:'task',status:'open',destination_repository:'org/lift',acceptance_state:'proposed'},{id:'d',kind:'task',status:'done',workflow_state:'done',destination_repository:'org/lift'},
 {id:'e',kind:'task',status:'open',destination_repository:'org/other'},{id:'f',kind:'task',status:'open',destination_repository:'org/lift',dismissed:true}];
assert.deepEqual(JSON.parse(JSON.stringify(ctx.candidates({repositories:["org/LIFT"]},items).map(t=>t.id))),['a']);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.candidates({},items).map(t=>t.id))),[]);
console.log('Project setup model PASS: four steps, repository candidates only.');
const setup=slice('function projectSetup(','function fieldLabel(');
assert.match(setup,/const steps=setupSteps\(project\),done=steps\.filter\(\(\[, ,ok\]\)=>ok\)\.length;if\(done===steps\.length\)return null;/);
// The goal, owner and target date steps open the one project editor (2026-12-20).
assert.match(setup,/key==='milestone'\?'Add milestone':'Edit project'/);assert.match(setup,/perform\(\(\)=>editProject\(projectList\(\)\.find\(p=>p\.id===project\.id\)\|\|project,loadWorkspace\)\)/);
assert.match(setup,/btn\('secondary small-action','Add to '\+project\.name,/);
assert.match(setup,/changes:\{project_ids:\[project\.id\]\}/);
assert.match(setup,/'Review '\+AtlantaUX\.count\(loose\.length,'task'\)\+' without a project'/);
assert.match(setup,/\$\('workspace-project'\)\.value='__none__';await loadWorkspace\(\);/);
assert.match(app,/box\.append\(\.\.\.projectHeader\(current\),projectStage\(current,data\.items\|\|\[\]\),\.\.\.\[projectSetup\(current,data\),projectNowBlock\(current\),healthBlock\(current\)\]\.filter\(Boolean\),milestoneBlock\(current\),riskBlock\(current\)\);/);
assert.match(css,/\.project-setup\{display:grid;gap:8px;/);
console.log('Project setup UI PASS: steps open the editor, existing work, candidates added one by one.');
