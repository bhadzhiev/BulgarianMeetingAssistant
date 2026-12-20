// Claims with their sources (2026-12-20, Ask Atlanta PR 7): confirmed, said in a meeting, or AI interpretation, each with moments.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,cls,text,children:[],append(...n){this.children.push(...n);},prepend(n){this.children.unshift(n);}});
const c=vm.createContext({el:node,statusBadge:({label})=>node('span','badge',label),markdownBlock:t=>node('div','md',t),sourceChip:s=>({textContent:s.meeting_title}),sourceListen:s=>node('button','listen',s.timestamp)});
vm.runInContext(slice('const CLAIM_LABELS=','function coverageText('),c);
const sources=[{meeting_title:'Weekly · 00:01:00',timestamp:'00:01:00'},{meeting_title:'Daily · 00:05:00',timestamp:'00:05:00'}];
const box=c.answerBlock({answer:'x',cited:[1,2],claims:[{text:'The pump is replaced.',kind:'confirmed',sources:[1]},{text:'Ben said it is fine.',kind:'reported',sources:[2]},{text:'The work seems finished.',kind:'interpretation',sources:[1,2]}]},sources);
const rows=box.children[0].children;
assert.deepEqual(rows.map(r=>r.children[0].text),['Confirmed','Said in a meeting','AI interpretation']);
assert.equal(rows[0].children[2].children[0].textContent,'[1] Weekly · 00:01:00');assert.equal(rows[2].children[2].children.length,4,'two citations with playback');
const plain=c.answerBlock({answer:'Plain answer',cited:[2]},sources);assert.equal(plain.children[0].text,'Plain answer');assert.equal(plain.children[1].children[0].text,'Sources');
assert(app.includes("if(full.ai?.found)written.append(answerBlock(full.ai,full.sources));")&&app.includes("if(r?.ai?.found)item.append(answerBlock(r.ai,r.sources));"),'Search & ask and the panel share the renderer');
console.log('Answer claims PASS: three kinds with their sources and playback, the plain answer without claims.');
