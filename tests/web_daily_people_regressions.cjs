const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// A team daily goes person by person (2026-12-16); people with nothing open share one line.
const node=(tag,cls,text)=>({tag,cls,text:text||'',children:[],append(...n){this.children.push(...n);}});
const all=n=>typeof n==='string'?n:[n.text,...n.children.map(all)].join('|');
const pins=[];
const c=vm.createContext({el:node,btn:(cls,text)=>node('button',cls,text),actionBtn:(cls,text)=>node('button',cls,text),statusBadge:({label})=>node('span','',label),avatar:name=>node('span','avatar','@'+name),
 document:{createTextNode:t=>t},date:d=>d.slice(0,10),perform(){},openTaskPanel(){},openMeeting(){},attentionLine:row=>node('div','',row.text)});
vm.runInContext(slice('function dailyMomentLink(','function renderDailyBefore('),c);
const source={meeting_id:'m',timestamp:'00:01:00'},empty={said:[],tasks:[]};
const cards=c.dailyRound({promises:[{text:'Bring the key'}],round:{said_at:{date:'2026-12-10T09:00'},nobody:{name:null,said:[{kind:'Blocked',text:'Gate',name:'Someone',source}],tasks:[]},people:[
 {name:'Boris',...empty},{name:'Vera',said:[{kind:'Agreed',text:'Pump',topic:'Water',name:'Vera',source}],tasks:[{item_id:'t',text:'Fence',reasons:['Past due'],projects:['Garden'],due_date:'2026-12-01',name:'Vera'}]}]}},(text,id)=>{pins.push([text,id]);return node('button','','pin');});
const text=cards.map(all);
assert.equal(text.length,4);
assert.match(text[0],/@Vera\|Vera\|Tasks\|.*Fence\|Past due · Garden · Due 2026-12-01\|.*Last daily · 2026-12-10\|.*Agreed\| Pump\|Water\|.*00:01:00/);
assert.match(text[1],/^\|+No person named\|.*Gate\|Someone/);
assert.match(text[2],/I promised to help\|Bring the key/);
assert.equal(text[3],'Nothing open from the last daily or the tasks: Boris.');
assert.deepEqual(pins,[['Fence','t'],['Pump',null],['Gate',null]]);
assert.match(slice('function renderDailyBefore(','function renderDailyAfter('),/daily\.round\?\[\['decisions','Decisions needed'\],\['round',''\],\['changed','Changes since the last daily'\]\]/);
console.log('Daily round PASS: person cards, tasks before words, no person named, promises, one quiet line.');
