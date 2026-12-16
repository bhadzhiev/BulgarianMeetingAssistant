// A summary paragraph links to each fact it joins: its other moments play or show their own segment (2026-12-16).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
class Node{
 constructor(tag,cls='',text=''){this.tag=tag;this.className=cls;this.text=text;this.children=[];this.attrs={};}
 get textContent(){return this.text+this.children.map(x=>x.textContent||'').join('');}
 append(...xs){this.children.push(...xs);}setAttribute(k,v){this.attrs[k]=v;}
}
let shown=null;const played=[];
const c=vm.createContext({el:(...a)=>new Node(...a),btn:(cls,text)=>new Node('button',cls,text),detail:{id:'m1',files:[]},
 segmentAt:stamp=>({'00:02:00':{start:120,end:124},'00:03:00':{start:180,end:184}})[stamp],stampSeconds:()=>0,showMoment:s=>shown=s,
 listenButton:(id,start,options)=>{played.push([id,start,options.until,options.label]);return new Node('button','listen',options.label);}});
vm.runInContext(app.slice(app.indexOf('function sourceBlock('),app.indexOf('let notesBase=')),c);
assert.equal(vm.runInContext("moreMoments({text:'A'})",c),'');
assert.equal(vm.runInContext("moreMoments({text:'A',evidence_timestamps:[]})",c),'');
c.item={text:'A',evidence_timestamp:'00:01:00',evidence_timestamps:['00:02:00','00:03:00']};
let box=vm.runInContext('moreMoments(item)',c);
assert.equal(box.className,'note-moments');assert.equal(box.children[0].textContent,'Also at');
assert.deepEqual(box.children.slice(1).map(n=>n.textContent),['00:02:00','00:03:00']);
box.children[2].onclick();assert.equal(shown,'00:03:00');
// With a recording each moment plays only its own segment.
c.detail.files=['recording.wav'];box=vm.runInContext('moreMoments(item)',c);
assert.deepEqual(JSON.parse(JSON.stringify(played)),[['m1',120,124,'00:02:00'],['m1',180,184,'00:03:00']]);
// The notes line shows them after its main source; the editor can remove one and keeps them apart from the main moment.
assert(app.includes("mentions.length===1?sourceBlock(item.evidence_timestamp):'',mentions.length===1?moreMoments(item):'',"));
assert(app.includes("item.evidence_timestamps=item.evidence_timestamps.filter(m=>m!==item.evidence_timestamp)"));
assert(app.includes("btn('quiet small-action note-moment-remove',stamp+' ×')"));
assert(fs.readFileSync('web/style.css','utf8').includes('.note-moments{'));
console.log('summary moments regressions passed');
