const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Team → Workload: a tab and a panel of its own, reachable by its route.
assert.match(html,/<button role="tab" data-team-tab="workload">Workload<\/button>/);
assert.match(html,/<div id="team-workload-panel" role="tabpanel" hidden><\/div>/);
assert.match(app,/ \$\('team-workload-panel'\)\.hidden=true;\n if\(teamTab==='workload'\)\{await loadWorkload\(sequence\);return;\}/);
assert.match(app,/\$\('team-increments-panel'\)\.hidden=\$\('team-workload-panel'\)\.hidden=true;box\.hidden=false;/);
const load=slice('async function loadWorkload(','function renderWorkload(');
assert.match(load,/const data=await api\('\/api\/team\/workload'\);if\(sequence!==teamSequence\|\|view!=='team'\|\|teamTab!=='workload'\)return;/);
console.log('Workload tab PASS: tab, panel, route and a stale load ignored.');
// The table: counts by code, a note that a count does not judge a person, and the tasks of a person on request.
const render=slice('function renderWorkload(','function teamPeriodText(');
assert.match(app,/const WORKLOAD_COLUMNS=\[\['open','Open'\],\['in_progress','In progress'\],\['waiting','Waiting or blocked'\],\['review','Ready for review'\],\['overdue','Past due'\],\['overdue_blocked','Past due while blocked'\],\['on_hold','In On hold projects'\],\['finished','In finished projects'\]\];/);
assert.match(app,/const WORKLOAD_MORE=\[\['shared','shared with others'\],\['later','start later'\],\['due_soon','due in 7 days'\],\['no_due','without a due date'\],\['high','high priority'\]\];/,'the other counts stand in the opened row');
assert.match(render,/const row=\{\.\.\.person,open:person\.owned\+person\.shared\}/,'Open has the shared tasks, as the states do');
assert.match(render,/a count does not judge a person\. Tasks in On hold projects have their own column and do not count in the others\. Open a person to see the work\./);
assert.match(render,/emptyNote\('Nobody is in your team today\. Add people in My team\.'\)/);
assert.match(render,/toggle\.onclick=\(\)=>\{detail\.hidden=!detail\.hidden;toggle\.setAttribute\('aria-expanded',String\(!detail\.hidden\)\)/);
assert.match(render,/btn\('quiet workload-task-title',task\.text,\(\)=>perform\(\(\)=>openTaskPanel\(task\.id\)\)\)/);
assert.match(render,/AtlantaUX\.count\(data\.unowned,'open task'\)\+' with no owner\. Choose owners in My Work\.'/);
assert.match(css,/\.workload-count\{text-align:right;font-variant-numeric:tabular-nums\}/);
// State bars (2026-12-18, Stitch): counted by code, hidden from assistive technology (the numbers stay in their cells),
// with a legend; a row with past-due work has an amber edge. Colours stand for states, never for a judgement of a person.
assert.match(render,/if\(row\.open\)\{const bar=el\('span','workload-mix'\),known=\[\['in_progress',row\.in_progress\],\['waiting',row\.waiting\],\['review',row\.review\]\],rest=Math\.max\(0,row\.open-known\.reduce\(/);
assert.match(render,/bar\.setAttribute\('aria-hidden','true'\)/);
assert.match(render,/part\.style\.setProperty\('--share',String\(n\/row\.open\)\)/);
assert.match(render,/if\(row\.overdue\)line\.classList\.add\('late'\);/);
assert.match(render,/\[\['in_progress','In progress'\],\['waiting','Waiting or blocked'\],\['review','Ready for review'\],\['todo','To do'\]\]/);
assert.match(css,/\.workload-mix i\{flex:var\(--share\) 1 0;min-width:4px\}/);
assert.match(render,/task\.start_date&&task\.start_date>data\.today&&task\.state==='todo'\?'Starts '\+date\(task\.start_date\):''/);
console.log('Workload table PASS: columns, no judgement, tasks on request, unowned count.');
// Blocked is not late (2026-12-15): a past-due task that is Blocked or Waiting says so in the task list of a person.
assert.match(app,/\(\['waiting','blocked'\]\.includes\(task\.state\)\?'Past due while blocked ':'Past due '\)/);
console.log('Workload past due split PASS.');
