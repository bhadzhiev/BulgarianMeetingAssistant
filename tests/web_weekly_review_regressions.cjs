const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// A view of its own, opened from Today and by its address; a past week keeps its address.
assert.match(html,/<section id="weekly" hidden>/);
assert.match(app,/top\.append\(actionBtn\('secondary small-action today-weekly','Weekly review →',\(\)=>openWeekly\(''\)\)\);/);
assert.match(app,/else if\(view==='weekly'\)\{q\.set\('view','weekly'\);if\(weeklyWeek&&weeklyWeek!==weeklyData\?\.this_week\)q\.set\('week',weeklyWeek\);\}/);
assert.match(app,/else if\(target==='weekly'\)await perform\(\(\)=>openWeekly\(/);
assert.match(app,/const data=await api\('\/api\/weekly\?'\+new URLSearchParams\(\{week:weeklyWeek\}\)\);if\(sequence!==weeklySequence\|\|view!=='weekly'\)return;/);
console.log('Weekly review view PASS: Today link, address, stale load ignored.');
// The facts: one section each, with a count; the page says no AI reads them. Only this week or earlier.
const render=slice('function renderWeekly(','// Today (2026-12-14)');
assert.match(app,/const WEEKLY_SECTIONS=\[\['done','Done'\],\['new','New tasks'\],\['decisions','Decisions'\],\['moved','Due dates moved later'\],\['newly_blocked','Became blocked or waiting'\],\['unblocked','Moved on from blocked or waiting'\],\['risks','Risks opened or closed'\],\['reached','Milestones reached'\],\['ended','Projects completed or cancelled'\],\['late','Past due'\],\['blocked','Blocked or waiting'\],\['review','Ready for review'\],\['unstarted','Not started on time'\],\['milestones','Milestones at risk'\],\['upcoming','Due next week'\],\['starting','Starts next week'\],\['meetings','Meetings'\]\];/);
assert.match(render,/No AI reads them\. Past due, blocked, review and next week list the tasks open now, with their dates compared to '\+date\(data\.as_of\)/);
assert.match(render,/if\(data\.week<data\.this_week\)nav\.append\(actionBtn\('secondary small-action','Next week →'/);
// The priorities: three fields and a note, saved with a revision; unsaved edits hold the page.
assert.match(render,/api\('\/api\/weekly\/save',\{week:data\.week,priorities:values\(\),note:note\.value,revision:data\.review\.revision\}\)/);
assert.match(render,/control\.oninput=\(\)=>editorDirty\.set\('weekly-review',true\)/);
assert.match(app,/const EDITOR_NAMES=\{'weekly-review':'weekly priorities',/);
assert.match(css,/\.weekly-grid\{display:grid;/);
assert.match(render,/empty=WEEKLY_SECTIONS\.filter\(\(\[key\]\)=>!data\.counts\[key\]\)/);
assert.match(render,/'Nothing this week in: '\+empty\.join\(', '\)\+'\.'/);
console.log('Weekly review page PASS: sections, no AI, priorities with a revision, unsaved edits kept.');
// The copied text: the range, the priorities, the note, then each section that has rows.
const context={date:d=>d.split('-').reverse().join('.')};vm.createContext(context);
vm.runInContext(slice('const WEEKLY_SECTIONS=','async function openWeekly(')+slice('function weeklyText(','function renderWeekly(')+';this.weeklyText=weeklyText;',context);
const counts={done:1,new:0,decisions:0,moved:1,late:0,blocked:0,review:0,unstarted:0,milestones:0,upcoming:0,starting:0,meetings:0};
const sections=Object.fromEntries(Object.keys(counts).map(k=>[k,[]]));sections.done=[{text:'Ship',owner:'Maria',detail:'',date:'2026-12-09'}];sections.moved=[{text:'Pilot',owner:'',detail:'11.12.2026 → 18.12.2026',date:'2026-12-10'}];
assert.equal(context.weeklyText({start:'2026-12-07',end:'2026-12-13',sections,counts},['Close the pilot'],'Calm week'),
 'Weekly review 07.12.2026 – 13.12.2026\n\nPriorities for next week:\n1. Close the pilot\n\nCalm week\n\nDone (1):\n- Ship · Maria · 09.12.2026\n\nDue dates moved later (1):\n- Pilot · 11.12.2026 → 18.12.2026\n');
console.log('Weekly review text PASS: range, priorities, note and the sections with rows.');
