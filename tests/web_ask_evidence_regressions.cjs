// The evidence of an answer (2026-12-20, Ask Atlanta PR 1): coverage in words and each passage as it goes to the model.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const node=(tag,cls,text)=>({tag,className:cls,textContent:text??'',children:[],append(...n){this.children.push(...n);}});
const c=vm.createContext({el:node,AtlantaUX:require('../web/ux.js'),sourceChip:s=>node('button','chip',s.meeting_title),sourceListen:()=>node('span','listen')});
vm.runInContext(slice('function coverageText(','// The check for confirmed decisions'),c);
assert.equal(c.coverageText({used:6,meetings_used:3,matched:6,meetings_matched:3,complete:true}),'Uses 6 passages from 3 meetings');
assert.equal(c.coverageText({used:9,meetings_used:4,matched:80,meetings_matched:20,complete:false}),'Uses 9 passages from 4 meetings · 80 matches in 20 meetings; the rest did not fit. Ask a narrower question for more.');
const parts=c.askEvidence({sources:[{meeting_title:'Weekly',text:'[00:00:10] Ana: Friday?\n[00:00:15] Ben: Yes.'}],coverage:{used:1,meetings_used:1,matched:1,meetings_matched:1,complete:true}});
assert.equal(parts.length,2);assert.equal(parts[1].children[0].textContent,'Evidence for the answer · 1 passage');assert.equal(parts[1].children[1].children[0].children[0].textContent,'[1] Weekly');
assert.equal(parts[1].children[1].children[1].textContent,'[00:00:10] Ana: Friday?\n[00:00:15] Ben: Yes.','the window keeps its turns');
assert.deepEqual([...c.askEvidence({sources:[]})],[]);
assert(app.includes("box.append(written,...askEvidence(result)); await runFind();"),'Search & ask shows the evidence before the written answer');
console.log('Ask evidence PASS: coverage in words, incomplete coverage said, each passage with its turns.');
