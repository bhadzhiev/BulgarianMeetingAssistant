const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(from,to)=>{const start=app.indexOf(from),end=app.indexOf(to,start);assert.ok(start>=0&&end>start,from);return app.slice(start,end);};
(async()=>{
// Finished background work never discards open edits: the notice shows and the page stays.
const notice={hidden:true},c=vm.createContext({view:'detail',detail:{id:'a'},detailChangedWhileEditing:false,edits:true,opened:[],$:()=>notice});
vm.runInContext('const hasEdits=()=>edits;async function openMeeting(id,force){opened.push([id,force]);}'+slice('async function reloadMeeting(','async function openMeeting('),c);
await c.reloadMeeting('a');assert.equal(c.opened.length,0);assert.equal(notice.hidden,false);assert.equal(c.detailChangedWhileEditing,true);
c.edits=false;await c.reloadMeeting('b');assert.equal(c.opened.length,0,'another meeting stays open');
await c.reloadMeeting('a');assert.deepEqual(JSON.parse(JSON.stringify(c.opened)),[['a',true]]);
const poll=slice('function pollTeamAnalysis(','function renderMeetingAnalytics(');assert.match(poll,/await reloadMeeting\(teamAnalysisJob\.meeting_id\)/);assert.doesNotMatch(poll,/openMeeting\(/);
for(const id of ['edit-title','generate-title','sync-calendar'])assert.match(app.split('\n').find(line=>line.startsWith("$('"+id+"').onclick")),/reloadMeeting\(selected\)/);
// Links that the page builds later are Tab stops in WebKit, like the ones in index.html.
const d=vm.createContext({document:{createElement:tag=>({tag})}});vm.runInContext(slice('function el(','// Reusable components'),d);
assert.equal(d.el('a').tabIndex,0);assert.equal(d.el('p').tabIndex,undefined);
// White initials stay readable on every avatar colour.
const a=vm.createContext({});vm.runInContext(slice('function speakerColor(','function paintAvatar('),a);
for(let n=0;n<400;n++){const [,hue,light]=/hsl\((\d+) 48% (\d+)%\)/.exec(a.speakerColor('Name '+n)).map(Number);assert.ok(a.whiteContrast(hue,light)>=4.5);assert.ok(light>=20);}
// A milestone suggests Mark reached; only the button marks it.
assert.match(app,/if\(row\.ready\)main\.append\(el\('p','milestone-ready'/);assert.match(app,/Check the result, then choose Mark reached\./);
// Printing leaves the window and the tools out; a running action keeps a sign without motion.
const print=css.slice(css.lastIndexOf('@media print'));for(const part of ['.sidebar','.tabs','#playback','--ink:#000','--card:#fff'])assert.ok(print.includes(part),part);
assert.match(css,/@keyframes activity\{from\{transform/);assert.doesNotMatch(css,/#2dd4bf|--placeholder:#71717a/);
console.log('Small fixes PASS: edits survive finished work, links are Tab stops, readable avatars, milestone help, print and reduced motion.');
})().catch(e=>{console.error(e);process.exit(1);});
