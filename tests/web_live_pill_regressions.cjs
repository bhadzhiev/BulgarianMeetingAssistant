// Live meeting pill (2026-12-18, Spatial Dock): the next calendar meeting in the top bar on every page, from two hours
// before it starts until it ends, with Record. It reads the 5-minute server cache that Today reads, and hides while a
// recording runs and on the pages that start one.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const nodes={},calls=[],timers=[];
const node=id=>nodes[id]??={id,hidden:true,textContent:'',classList:{set:new Set(),toggle(n,on){on?this.set.add(n):this.set.delete(n);},contains(n){return this.set.has(n);}}};
let answer={enabled:true,connected:true,events:[]};
const c=vm.createContext({$:node,state:{},view:'today',clockTime:v=>new Date(v).toISOString().slice(11,16),
 perform:fn=>fn(),openToday:()=>calls.push('today'),recordEvent:e=>calls.push('record:'+e.title),
 api:async path=>{calls.push(path);if(answer instanceof Error)throw answer;return answer;},
 setInterval:(fn,ms)=>timers.push(ms)});
vm.runInContext(slice('// Live meeting pill (2026-12-18','// Per-viewer conveniences'),c);
const tick=()=>new Promise(r=>setTimeout(r,0));
const at=min=>new Date(Date.now()+min*6e4).toISOString();
(async()=>{
 await tick();
 assert.deepEqual(calls,['/api/calendar/upcoming'],'one read at start, from the local server');
 assert.deepEqual(timers.sort((a,b)=>a-b),[30000,300000],'the minutes count every 30 seconds; a read every 5 minutes, as the server cache');
 const pill=node('next-meeting');assert.equal(pill.hidden,true,'no meeting, no pill');
 // A meeting in 3 hours waits; within two hours it shows with its minutes; once it started it is now.
 c.setUpcoming({enabled:true,connected:true,events:[{title:'Later',start:at(180),end:at(240)}]});assert.equal(pill.hidden,true);
 c.setUpcoming({enabled:true,connected:true,events:[{title:'Ended',start:at(-90),end:at(-30)},{title:'Garden sync',start:at(12),end:at(42)}]});
 assert.equal(pill.hidden,false);assert.equal(node('next-meeting-open').textContent,'Garden sync');assert.equal(node('next-meeting-when').textContent,'in 12 min');assert.match(pill.title,/^Garden sync · \d\d:\d\d–\d\d:\d\d$/,'the tooltip keeps the title when it hides');
 assert(!pill.classList.contains('live'));
 node('next-meeting-record').onclick();node('next-meeting-open').onclick();assert.deepEqual(calls.slice(-2),['record:Garden sync','today']);
 c.setUpcoming({enabled:true,connected:true,events:[{title:'Seed call',start:at(-5),end:at(25)}]});
 assert.equal(node('next-meeting-when').textContent,'now');assert(pill.classList.contains('live'));
 c.setUpcoming({enabled:true,connected:true,events:[{title:'Plan',start:at(95),end:at(120)}]});assert.match(node('next-meeting-when').textContent,/^at \d\d:\d\d$/);
 // A recording, New meeting and the recording page hide it; so do a calendar that is off, not connected or failed.
 vm.runInContext('state={active:{status:"recording"}}',c);c.renderNextMeeting();assert.equal(pill.hidden,true);
 vm.runInContext('state={};view="setup"',c);c.renderNextMeeting();assert.equal(pill.hidden,true);
 vm.runInContext('view="recording"',c);c.renderNextMeeting();assert.equal(pill.hidden,true);
 vm.runInContext('view="tasks"',c);c.renderNextMeeting();assert.equal(pill.hidden,false);
 for(const data of [{enabled:false,connected:false,events:[{title:'x',start:at(5),end:at(30)}]},{enabled:true,connected:false,events:[{title:'x',start:at(5),end:at(30)}]},{enabled:true,connected:true,error:'offline',events:[{title:'x',start:at(5),end:at(30)}]}]){c.setUpcoming(data);assert.equal(pill.hidden,true,JSON.stringify(data));}
 answer=new Error('offline');await c.refreshUpcoming();assert.equal(pill.hidden,true,'a failed read hides it quietly');
 // Wiring: every page refresh renders it, Today shares its read, and the setting names both places.
 assert.match(app,/function renderRecordingBar\(\)\{\n renderNextMeeting\(\);/);
 assert.match(app,/itemsData=items;setUpcoming\(upcoming\);renderToday\(attention,upcoming\);/);
 assert.doesNotMatch(slice('// Live meeting pill (2026-12-18','// Per-viewer conveniences'),/api\('\/api\/(?!calendar\/upcoming')/,'no other request');
 assert.match(html,/<div id="next-meeting" class="next-meeting" role="group" aria-label="Next meeting" hidden>/);
 assert.match(html,/Show my upcoming meetings in Today and the top bar/);
 assert.match(css,/\.next-meeting\.live \.next-meeting-dot\{/);
 assert.match(css,/@media\(max-width:1500px\)\{\.next-meeting-title\{display:none\}\}/,'the page header keeps its row');
 console.log('Live pill PASS: two hours ahead to the end, minutes and now, Record and Today, hidden while recording.');
})().catch(e=>{console.error(e);process.exitCode=1;});
