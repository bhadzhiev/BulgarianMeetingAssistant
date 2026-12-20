const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// The Overview of a project shows its milestones; Unassigned and All projects do not.
assert.match(app,/box\.append\(\.\.\.projectHeader\(current\),projectStage\(current,data\.items\|\|\[\]\),\.\.\.\[projectSetup\(current,data\),projectNowBlock\(current\),healthBlock\(current\)\]\.filter\(Boolean\),milestoneBlock\(current\),riskBlock\(current\)\);/);
const block=slice('function milestoneBlock(','async function loadWorkspace(');
// Open milestones first, then by target date; every row shows the state from code and its reasons.
assert.match(block,/sort\(\(a,b\)=>Number\(a\.reached\)-Number\(b\.reached\)\|\|\(a\.target_date\|\|'9999'\)\.localeCompare\(b\.target_date\|\|'9999'\)/);
assert.match(block,/\[row\.start_date\?'Start '\+date\(row\.start_date\):'',row\.target_date\?'Target '\+date\(row\.target_date\):'No target date',\.\.\.row\.reasons\]\.filter\(Boolean\)\.join\(' · '\)/);
// The form has the start date before the target, and sends both (2026-12-15).
assert.match(app,/form\.append\(name,start,target,save\);/);
assert.match(app,/name:name\.value,start_date:start\.value\|\|null,target_date:target\.value\|\|null\}\);/);
assert.match(app,/const MILESTONE_STATES=\{reached:\['ok','Reached'\],late:\['danger','Late'\],at_risk:\['warn','At risk'\],on_track:\['ok','On track'\],no_tasks:\['muted','No tasks'\]\};/);
assert.match(block,/row\.reached\?'Reopen':'Mark reached'/);
// Delete asks first and says that the tasks stay.
assert.match(block,/await ask\('Delete the milestone '\+row\.name\+'\? '\+AtlantaUX\.count\(row\.total,'linked task'\)\+' stay in the project without it\.',\{ok:'Delete',danger:true\}\)/);
assert.match(block,/'No milestones\.':'No milestones yet\. Add one, then link tasks to it in the task editor\.'\)\)/);
assert.match(app,/async function changeMilestone\(body\)\{state\.projects=\(await api\('\/api\/projects\/milestone',body\)\)\.projects;/);
console.log('Milestones overview PASS: order, state and reasons, reach/reopen, delete keeps the tasks.');
// The task editor: one milestone of the task's project; the list follows the project chosen in the editor.
const editor=slice("// A task links to one milestone of its project (2026-12-14)","const owner=el('select');owner.setAttribute('aria-label','Owner')");
assert.match(editor,/const ids=project\.value==='keep'\?\(item\.effective_project_ids\|\|\[\]\):project\.value==='none'\?\[\]:\[project\.value\]/);
assert.match(editor,/filter\(m=>!m\.reached\|\|m\.id===chosen\)/);
assert.match(editor,/milestone\.closest\?\.\('label'\)\?\.toggleAttribute\('hidden',!rows\.length&&!item\.milestone_id\)/);
assert.match(editor,/project\.addEventListener\('change',milestoneOptions\);/);
assert.match(app,/if\(milestone\.value!==\(item\.milestone_id\|\|''\)\)changes\.milestone_id=milestone\.value\|\|null;/);
assert.match(app,/for\(const control of \[\.\.\.coChecks,area,details,criterion,owner,priority,start,due,follow,waitWho,waitText,project,milestone,workflow,update\]\)/);
assert.match(css,/\.milestone-row\{display:flex;justify-content:space-between;/);
// New task: the same field after Project; the list follows the project and the meeting's project; sent only when set.
const newTask=slice("// A task links to one milestone of its project (2026-12-14), here as in Edit task","const label=(name,input)");
assert.match(newTask,/find\(p=>p\.id===project\.value\)\?\.milestones\|\|\[\]\)\.filter\(m=>!m\.reached\)/);
assert.match(newTask,/project\.onchange=\(\)=>\{projectEdited=true;editorDirty\.set\(dirtyKey,true\);milestoneOptions\(\);finishedNote\(\);\}/);
assert.match(newTask,/\{purpose:'work',keep:null\}\);milestoneOptions\(\);\}finishedNote\(\);\}/);
assert.match(app,/field\.append\(projectNote\);return field;\}\)\(\),label\('Milestone',milestone\)\);milestoneOptions\(\);/);
assert.equal((app.match(/\.\.\.\(milestone\.value\?\{milestone_id:milestone\.value\}:\{\}\),/g)||[]).length,2);
console.log('Milestones editor PASS: project milestones only, follows the project, hidden without milestones, saved when changed.');
