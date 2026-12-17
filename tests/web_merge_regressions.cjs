const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
// Merge asks the server which fields differ, then lets the person choose a value for each conflict.
assert.match(app,/function mergeDialog\(preview\)/);
assert.match(app,/function mergeValue\(value\)/);
assert.match(app,/merge-preview/);
assert.match(app,/resolution=await mergeDialog\(preview\)/);
assert.match(app,/resolution\}\);setItemEditing\(false\)/);
// The merged history keeps the source values, so a merge never silently loses them.
assert.match(fs.readFileSync('app/items.py','utf8'),/merged_from=merged_from/);
{
 const vm=require('node:vm'),slice=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a))),c=vm.createContext({AtlantaTasks:require('../web/task-model.js'),date:v=>v.split('-').reverse().join('.')});
 vm.runInContext(slice('function mergeValue(','// A merge keeps the target'),c);
 assert.equal(c.mergeShown({field:'due_date',source:'2026-12-10',target:null},'source'),'10.12.2026');assert.equal(c.mergeShown({field:'due_date',source:'2026-12-10',target:null},'target'),'empty');
 assert.equal(c.mergeShown({field:'workflow_state',source:'review'},'source'),'Ready for review');assert.equal(c.mergeShown({field:'milestone_id',source:'abc',source_label:'Pilot'},'source'),'Pilot');
 // A missing dependency is not finished work (2026-12-17).
 const T=c.AtlantaTasks,me='aaaaaaaaaaaa',task=(id,deps)=>({id,kind:'task',text:id,workflow_state:'blocked',owner_person_id:me,depends_on:deps}),ready=items=>T.todayGroups(items,{self:me,people:[{id:me,name:'Me'}],today:'2026-12-17'}).ready.map(i=>i.id),done={id:'d',kind:'task',text:'d',workflow_state:'done',status:'done'};
 assert.deepEqual(ready([task('a',['d']),task('b',['gone']),task('c',['d','gone']),done]),['a']);assert.match(app,/'Waits for a missing task'/);
}
// People who cannot share a task with a named owner leave it only after a yes (2026-12-17).
assert.match(app,/go\.disabled=!!names\.length&&!tick\.checked/);assert.match(app,/if\(leaves\(\)\.length\)resolution\.people='leave'/);assert.match(app,/preview\.conflicts\.length\|\|preview\.leaves\?\.target\?\.length/);
assert.match(app,/Atlanta stopped during '\+state\.recovered_operation/);
console.log('Merge PASS: conflicting fields are chosen, and the source values stay in history.');