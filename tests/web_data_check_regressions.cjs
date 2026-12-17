const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Settings → Help (2026-12-17): the installed version and a check that only reads.
assert.match(html,/data-tab="help"[^>]*><h3>Version<\/h3><p id="app-version"[^]*It changes nothing and sends nothing\.[^]*id="data-check"/);
assert.match(app,/if\(name==='help'\) perform\(loadVersion\);/);assert.match(app,/version:versionText\(await api\('\/api\/version'\)\)/);
const node=(tag,cls,text)=>({tag,cls,text:text||'',children:[],append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;}}),flat=n=>[n,...n.children.flatMap(flat)];
const controls={},opened=[];const c=vm.createContext({$:id=>controls[id]||=node('div'),el:node,actionBtn:(cls,text,run)=>({...node('button',cls,text),run}),AtlantaUX:require('../web/ux.js'),dateTime:v=>v,perform(){},api(){},
 closeSettings:async()=>{controls['settings-dialog'].open=c.keep;},openTaskPanel:id=>opened.push(id),openMeeting:id=>opened.push(id)});controls['settings-dialog']=node('dialog');
vm.runInContext(slice('function versionText(','function showSettingsTab('),c);
assert.equal(c.versionText({commit:'abc1234',installed:true,built_at:'17.12.2026 10:00'}),'Version abc1234 · built 17.12.2026 10:00');
assert.equal(c.versionText({commit:'abc1234',modified:true,installed:false}),'Version abc1234 with local changes · runs from the source folder');
assert.equal(c.versionText({commit:null,installed:true}),'Unknown version');
(async()=>{
 c.renderDataCheck({problems:0,groups:[],checked:{items:2,meetings:1,projects:1}});assert.equal(flat(controls['data-check-result'])[1].text,'No broken references · checked 2 items, 1 meeting, 1 project.');
 c.renderDataCheck({problems:60,checked:{items:2,meetings:1,projects:1},groups:[{title:'Missing milestone',count:60,rows:[{subject:'Dig',text:'Gone',item_id:'t'},{subject:'Round',text:'Gone',meeting_id:'m'},{subject:'Link',text:'Gone'}]}]});
 const all=flat(controls['data-check-result']),buttons=all.filter(n=>n.tag==='button');assert.deepEqual(buttons.map(b=>b.text),['Open task','Open meeting']);assert.ok(all.some(n=>n.text==='The first 3 are shown.'));
 c.keep=true;await buttons[0].run();assert.deepEqual(opened,[],'unsaved settings stay open');c.keep=false;for(const b of buttons)await b.run();assert.deepEqual(opened,['t','m']);
 console.log('Data check PASS: version text, counts, rows that open, unsaved settings kept.');
})().catch(e=>{console.error(e);process.exit(1);});
