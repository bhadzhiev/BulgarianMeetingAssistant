const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 5 (2026-12-19): the meeting tabs form three groups; Transcript is always first.
const tabs=html.match(/<div class="tabs" id="detail-tabs"[^]*?<\/div>/)[0];
assert.deepEqual([...tabs.matchAll(/id="tab-([a-z]+)" data-group="([a-z]+)"/g)].map(m=>m[1]+':'+m[2]),
 ['transcript:content','summary:content','notes:content','outcomes:content','review:followup','daily:followup','team:analysis','analytics:analysis']);
assert.match(app,/\$\('tab-daily'\)\.hidden=!detail\.daily_review;markTabGroups\(\$\('detail-tabs'\)\);/);
assert.match(css,/#detail-tabs button\.group-start::before\{content:'';position:absolute;left:-9px;top:30%;bottom:30%;width:1px;background:var\(--line-strong\)\}/);
// A line starts a group only after a visible tab of another group.
const fn=app.slice(app.indexOf('function markTabGroups('),app.indexOf('\nfunction renderDetail'));
const make=(id,group,hidden)=>({id,hidden,dataset:{group},cls:new Set(),classList:{toggle(c,on){on?this.o.cls.add(c):this.o.cls.delete(c);}}});
const run=hidden=>{const list=[['transcript','content'],['summary','content'],['notes','content'],['outcomes','content'],['review','followup'],['daily','followup'],['team','analysis'],['analytics','analysis']].map(([id,g])=>{const t=make(id,g,hidden.includes(id));t.classList.o=t;return t;});
 const c=vm.createContext({});vm.runInContext(fn,c);c.markTabGroups({querySelectorAll:()=>list});return list.filter(t=>t.cls.has('group-start')).map(t=>t.id);};
assert.deepEqual(run(['daily']),['review','team']);
assert.deepEqual(run(['review','daily']),['team'],'a hidden group leaves no line');
assert.deepEqual(run([]),['review','team']);
console.log('Meeting tab groups regression PASS: three groups, one thin line before each later group.');
