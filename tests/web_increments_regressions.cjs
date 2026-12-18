const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Team → Increments: a tab, its panel and its route.
assert.match(html,/data-team-tab="reviews">Reviews<\/button><button role="tab" data-team-tab="increments">Increments<\/button>/);
assert.match(html,/<div id="team-increments-panel" role="tabpanel" hidden><\/div>/);
assert.match(app,/\['reviews','members','attention','workload','increments'\]\.includes\(q\.get\('tab'\)\)/);
assert.match(app,/if\(teamTab==='increments'\)\{await loadIncrements\(sequence\);return;\}/);
// Every other Team view hides the increments panel.
assert.match(app,/\$\('team-increments-panel'\)\.hidden=true;\n if\(teamTab==='attention'\)/);
assert.match(app,/\$\('team-reviews-panel'\)\.hidden=teamTab!=='reviews';\$\('team-increments-panel'\)\.hidden=true;/);
console.log('Increments tab PASS: tab, panel, route and hiding.');
// Nothing is sent before the person sees the model, the address and the size, and confirms.
const read=slice('async function readIncrementDailies(','function pollIncrementJob(');
assert.match(read,/api\('\/api\/increments\/preview'/);
assert.ok(read.indexOf("await ask(")<read.indexOf("/api/increments/start"),'confirm before start');
assert.match(read,/preview\.model\+' at '\+where/);
assert.match(read,/to this cloud service/);
assert.match(read,/The work found stays on this Mac, with the quote and moment of each line\./);
console.log('Increments consent PASS: preview and confirmation before any request.');
// Each line of work keeps its quote, a listen button and an open link at its moment.
const mention=slice('function incrementMention(','function incrementThread(');
assert.match(mention,/el\('q','',row\.quote\)/);
assert.match(mention,/listenButton\(row\.meeting_id,at\)/);
assert.match(mention,/await openMeeting\(row\.meeting_id\);showSeconds\(at\);/);
// Work in several dailies first; the rest behind a toggle.
assert.match(app,/const repeated=data\.threads\.filter\(thread=>thread\.dailies>1\),shown=incrementShowAll\?data\.threads:repeated;/);
assert.match(app,/A daily changed after it was read\. Read the dailies again to update this work\./);
assert.match(css,/\.increment-state\.state-waiting,\.increment-state\.state-blocked\{background:var\(--warn-soft\);color:var\(--warn-ink\)\}/);
console.log('Increments evidence PASS: quote, listen and open at the moment; repeated work first.');
// The period label: an open increment runs until now.
const c=vm.createContext({AtlantaUX:{date:v=>v}});vm.runInContext('function date(value){return AtlantaUX.date(value);}\n'+slice('function incrementPeriod(','async function startIncrement('),c);
assert.equal(vm.runInContext("incrementPeriod({start:'2026-11-03',end:null})",c),'2026-11-03 – now');
assert.equal(vm.runInContext("incrementPeriod({start:'2026-11-03',end:'2026-11-17'})",c),'2026-11-03 – 2026-11-17');
console.log('Increments period PASS: open and closed periods.');
// A failed daily is skipped and named at the end; three failures in a row stop the reading.
assert.match(app,/const skipped=\(incrementJob\?\.failed\|\|\[\]\)\.map\(f=>f\.date\+' '\+f\.title\+': '\+f\.error\)\.join\(' · '\);/);
assert.match(app,/' not read: '\+skipped\+' Read dailies with AI… tries them again\.'/);
assert.match(app,/'Reading the dailies stopped after '\+\(incrementJob\.failed\|\|\[\]\)\.length\+' failures in a row: '/);
// Planned to start (2026-12-15): the tasks whose start date falls in the increment, before the dailies; each opens its task.
assert.match(app,/const planned=data\.planned\|\|\[\];/);
assert.match(app,/box\.append\(el\('summary','','Planned to start · '\+planned\.length\+\(late\?' · '\+late\+' not started':''\)\)\);/);
assert.match(app,/row\.not_started\?'Not started':AtlantaTasks\.STATES\[row\.state\]\|\|row\.state/);
assert.ok(app.indexOf("const planned=data.planned||[];")<app.indexOf("if(!c.total){panel.append(el('p','hint','No daily stand-up in this period yet."));
console.log('Increments failures PASS: skipped dailies are named; a run of failures stops.');
// Coverage tiles and the state timeline (2026-12-18, Stitch).
{
 const fs=require('node:fs'),app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
 assert.match(app,/tiles\.append\(tile\('Dailies',c\.total\),tile\('Read',c\.ready,c\.ready&&!toRead\?'decision':''\),tile\('To read',toRead,toRead\?'late':''\)\);if\(c\.no_transcript\)tiles\.append\(tile\('Without a transcript',c\.no_transcript\)\);/);
 assert.match(css,/\.increment-strip\{position:relative;display:inline-flex;align-self:flex-start;max-width:100%;/,'the line ends at the last state');
 assert.match(css,/\.increment-strip::before\{content:'';position:absolute;/);
 console.log('Increments tiles PASS: dailies, read, to read; the states as a timeline.');
}
