// Weekly review, Analytics and Prepare me (2026-12-18, Stitch): metric tiles counted by code, a mono count per weekly
// section, and the source of Prepare me as an info row. No new request and no AI.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const weekly=slice('function renderWeekly(','// Today (2026-12-14)');
assert.match(weekly,/for\(const \[key,label,tone\] of \[\['done','Done',''\],\['new','New tasks',''\],\['decisions','Decisions','decision'\],\['late','Past due','late'\],\['blocked','Blocked or waiting','late'\],\['meetings','Meetings',''\]\]\)/);
assert.match(weekly,/tile\.disabled=!count;/,'a tile without a count does nothing');
assert.match(weekly,/body\.querySelector\('\.weekly-section\[data-section="'\+key\+'"\]'\)\?\.scrollIntoView/,'a tile leads to its section');
assert.match(weekly,/head\.append\(el\('span','',title\),el\('span','weekly-count',String\(data\.counts\[key\]\)\)\);/);
assert.doesNotMatch(slice('// Metric tiles (2026-12-18, Stitch): the main counts','body.append(tiles);'),/api\(/,'the tiles read nothing new');
// Analytics tiles from the saved analytics.
const node=(tag,cls,text)=>({tag,className:cls,textContent:text,children:[],hidden:false,disabled:false,append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;}});
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,node('div',id));return nodes.get(id);};
const c=vm.createContext({$:get,el:node,AtlantaTasks:require('../web/task-model.js'),AtlantaUX:{count:(n,w)=>n+' '+w+(n===1?'':'s')},emptyNote:t=>node('p','empty',t),
 shortDuration:s=>Math.round(s/60)+'m',participantLabel:n=>n,speakerStats:()=>{},citedLine:({text})=>node('p','',text),time:String,
 detail:{transcript:[{}],analytics:{total_speech_seconds:600,speakers:[{speaker:'A',talk_seconds:450},{speaker:'B',talk_seconds:150},{speaker:'C',talk_seconds:0}],questions:[]}}});
vm.runInContext(slice('function renderMeetingAnalytics(','async function loadAnalytics('),c);c.renderMeetingAnalytics();
const section=get('meeting-analytics-content').children[0],tiles=section.children.find(n=>n.className==='analytics-tiles');
assert.equal(section.children[0].textContent,'Talk time','the section keeps its head first');
const read=t=>t.children.map(n=>n.textContent).join('|');
assert.deepEqual(tiles.children.map(read),['Talk time|10m|Silence excluded','Speakers|2|With diarized speech','Largest share|75%|A']);
c.detail.analytics={speakers:[{speaker:'A',talk_seconds:0}],questions:[]};c.renderMeetingAnalytics();
assert(!get('meeting-analytics-content').children[0].children.some(n=>n.className==='analytics-tiles'),'no talk time, no tiles');
assert.match(html,/<p class="below-card prepare-source">Built from saved notes/);
assert.match(css,/\.weekly-tiles,\.analytics-tiles\{display:grid;/);assert.match(css,/\.prepare-source\{display:flex;/);
console.log('Review tiles PASS: weekly tiles lead to sections, section counts, analytics tiles by code, Prepare me source row.');
// Library Analytics (2026-12-18, Stitch): four tiles counted by code, and the metric boxes styled as the shared tiles.
{
 const g=slice('function renderGlobalAnalytics(','function renderTrackers(');
 assert.match(g,/const speakers=\(data\.speakers\|\|\[\]\)\.filter\(row=>row\.talk_seconds>0\)\.length,average=data\.meeting_count&&data\.total_speech_seconds\?shortDuration\(data\.total_speech_seconds\/data\.meeting_count\):'—';/);
 assert.match(g,/replaceChildren\(metric\('Meetings',data\.meeting_count\),metric\('Diarized speech',speech\),metric\('Speakers',speakers\),metric\('Speech per meeting',average\)\);/);
 assert.match(css,/\.metric-grid \.metric\{display:flex;flex-direction:column-reverse;/,'the label stands above the number');
 console.log('Library Analytics tiles PASS: meetings, speech, speakers, speech per meeting.');
}
// Prepare me (2026-12-18, Stitch): four tiles outside the page heading, none for Before the daily; a count per section.
{
 const html=fs.readFileSync('web/index.html','utf8');
 const prep=slice('function renderPrepare(','\nfunction ');
 assert.match(prep,/\$\('prepare-tiles'\)\.hidden=daily\|\|!data\.meetings\.length;\$\('prepare-tiles'\)\.replaceChildren\(tile\('Meetings',data\.meetings\.length\),tile\('Open tasks',data\.tasks\.length\),tile\('Agenda items',data\.agenda\.length\),tile\('Points to raise',points\)\);/);
 assert.match(prep,/head=el\('h3','',section\.title\);head\.append\(el\('span','prepare-count',String\(section\.items\.length\)\)\);/);
 const heading=html.slice(html.indexOf('<section id="prepare"'),html.indexOf('<div id="prepare-scope-card"'));
 assert.doesNotMatch(heading,/prepare-tiles/,'the tiles stay out of the heading that moves into the top bar');
 assert.match(html,/<div id="prepare-tiles" class="prepare-tiles" hidden><\/div>\n    <div id="daily-before" hidden><\/div>/);
 console.log('Prepare me tiles PASS: four tiles outside the heading, none for the daily, section counts.');
}
