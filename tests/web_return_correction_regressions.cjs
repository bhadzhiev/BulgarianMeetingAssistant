const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
// Return for correction (2026-12-16): only a result in review; the reason goes to the history; a new state, no new field.
assert.match(app,/if\(item\.acceptance_state!=='proposed'&&AtlantaTasks\.workflow\(item\)==='review'\)\{const back=btn\('secondary footer-aside','Return for correction…'\);/);
assert.match(app,/const reason=await ask\('What needs to change\?',\{value:'',ok:'Return to owner'\}\);if\(!reason\?\.trim\(\)\)return;/);
assert.match(app,/changes:\{workflow_state:'in_progress',update_note:'Returned for correction: '\+reason\.trim\(\)\}/);
assert.match(app,/if\(editing\)throw new Error\('Save task edits before you return the task\.'\);/);
console.log('Return for correction PASS: review only, reason in the history, back to In progress.');
// A reopened dependency of a started task is a fact on the card; the state stays.
assert.match(app,/const back=deps\.open\.filter\(d=>d\.reopened_at\);/);
assert.match(app,/if\(back\.length&&\['in_progress','review'\]\.includes\(AtlantaTasks\.workflow\(item\)\)\)\{fact\.classList\.add\('reopened'\);fact\.append\(document\.createTextNode\(back\.length===1\?'A task it needs reopened':back\.length\+' tasks it needs reopened'\)\);/);
assert.match(app,/'\. The state of this task stays as it is\.'/);
assert.match(app,/else if\(deps\.open\.length\)\{fact\.append\(document\.createTextNode\('Waits for '\+deps\.open\.length\)\);/);
assert.match(css,/\.task-fact\.task-waits\.reopened\{color:var\(--red\);font-weight:[^;}]*\}/);
assert.match(css,/\.task-tile \.task-tile-facts>\.task-fact\.task-waits\.reopened\{--tone:var\(--tone-rose\)\}/);
console.log('Reopened dependency PASS: a fact on a started task, no state change.');
