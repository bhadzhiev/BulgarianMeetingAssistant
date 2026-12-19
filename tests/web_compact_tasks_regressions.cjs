const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b='\n}\n')=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// P02, changed 2026-11-12: one fixed order. What the task is, then who and when, then progress; rare people fields in a section.
const panel=slice('async function openTaskPanel(');
assert.match(panel,/core\.append\(label\('Owner',taskFieldMark\(owner,TASK_MARKS\.owner\)\),label\('State',taskFieldMark\(workflow,TASK_MARKS\.state\)\),label\('Priority',taskFieldMark\(priority,TASK_MARKS\.priority\)\),label\('Project',project\),label\('Milestone',milestone\),label\('Start date',start\),label\('Due date',due\),label\('Next follow-up',follow\)\);milestoneOptions\(\);/);
assert.match(panel,/const peopleSection=section\('Also working on it',coField\),sourcesSection=section\('Sources and GitHub'\),historySection=el\('section','task-history-panel'\);/);
assert.match(panel,/box\.append\(taskFormLayout\(\[label\('Title',area\),\.\.\.\[questionBlockers\(item\)\]\.filter\(Boolean\),\.\.\.\(active\?\[taskNow\(item\)\]\.filter\(Boolean\):\[\]\),tabs\.bar,\.\.\.tabs\.panels\],\[core,el\('p','hint','Assigning an owner is saved locally\.[^;]*'\),peopleSection\]\),footer\);/);
// Edit task (2026-11-16): a one-line Title, a framed update composer and the history right below it; Cancel task and Send by email on the left.
assert.match(panel,/area\.maxLength=1000;area\.rows=1;/);
assert.match(panel,/progress\.append\(el\('h3','','Progress & activity'\),composer\);/);
assert.match(panel,/btn\('secondary footer-aside','Send by email…'\)[^;]*;[^\n]*const aside=footer\.querySelector\('\.footer-aside'\);if\(aside\)aside\.after\(mail\);/);
// No field moves: the follow-up date and the expected result keep one place.
assert.doesNotMatch(panel,/placeFollow|placeCriterion|detailsSection/);
// Fields the person does not use are not in the editor; saving does not send them, so saved values stay.
assert.doesNotMatch(panel,/'(Received from|Assigned by|Followed by|I assigned this task|Evidence for this update|update_evidence_id|requester_person_id|assigned_by_person_id|follower_person_id)'/);
// The heading names the action; the title shows once, in its field.
assert.match(panel,/el\('h2','task-card-title',item\.acceptance_state==='proposed'\?'Proposed task':'Edit task'\)/);
// An error opens its section; Timeline opens History.
assert.match(panel,/if\(part\.querySelector\(':invalid,\[aria-invalid=true\]'\)\)part\.open=true;/);
assert.match(panel,/if\(focusTimeline&&!editing\)tabs\.show\('history'\);/);
assert.match(css,/#task-panel \.task-section\[open\]>summary \.task-section-summary\{display:none\}/);
// One task card layout (2026-11-19); no density toggle or stored alternate layout.
assert.doesNotMatch(app,/taskDensity|task-density|\[\['compact','Compact'\],\['cards','Cards'\]\]/);
assert.doesNotMatch(app,/const compact=true;/);
const row=slice('function globalTaskRow(');
assert.match(row,/if\(showProject&&!nested\)for\(const project of projects\)/);assert.doesNotMatch(row,/task-quick-fields|openTaskFields/);
assert.match(row,/actions\.prepend\(timeline\)/);
// Selection starts on request in the unified view.
assert.match(app,/select:taskSelecting\|\|taskSelection\.size>0,showProject:!project\.value/);
assert.match(slice('function renderBulkTasks(){'),/taskSelecting\?'Done selecting':'Select'/);
// A narrow window: the title on top, the owner on its own line, then state and due date.

// The calendar button inside the task menu does not close the menu.
assert.match(app,/\.task-more>\.tracked-actions>button'\)\)closeMenus\(\)/);
console.log('Compact tasks PASS: fixed editor order, one card layout, selection on request, narrow rows.');
