const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Overview: owner and dates before the milestones; the schedule state and notes come from the server.
const form=slice('function projectDetails(','function fieldLabel(');
assert.match(app,/const PROJECT_SCHEDULE=\{late:\['danger','Late'\],at_risk:\['warn','At risk'\],set:\['ok','Planned'\]\};/);
assert.match(form,/owner\.append\(option\('No owner',''\),\.\.\.personOptions\(state\.people\|\|\[\]\)\)/);
assert.match(form,/box\.append\(head,fields\);if\(project\.schedule\?\.notes\?\.length\)box\.append\(el\('p','hint project-schedule',project\.schedule\.notes\.join\(' · '\)\)\)/);
assert.match(form,/if\(!validDates\(box\)\)return;state\.projects=\(await api\('\/api\/projects\/change',\{kind:'projects',id:project\.id,action:'details',value:\{owner_person_id:owner\.value\|\|null,start_date:start\.value\|\|null,target_date:target\.value\|\|null\}\}\)\)\.projects;/);
// The project card shows the owner and the target date when they are set.
assert.match(app,/plan=\[owner&&'Owner '\+owner,project\.start_date&&'Start '\+date\(project\.start_date\),project\.target_date&&'Target '\+date\(project\.target_date\)\]\.filter\(Boolean\);if\(plan\.length\)card\.append\(el\('span','hint project-card-plan',plan\.join\(' · '\)\)\);/);
assert.match(css,/\.project-details-fields\{display:flex;/);
console.log('Project details PASS: owner from People, dates checked, schedule notes, card line.');
