const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('web/app.js','utf8');
// Owner choices: my team first, then the others; each group in alphabetical order (Bulgarian collation).
const start=src.indexOf('function inTeam('),end=src.indexOf('function personOptions(',start);
const c=vm.createContext({AtlantaUX:{iso:()=> '2026-11-09'},state:{people:[
 {id:'1',name:'Яна',team:[{start:'2026-01-01',end:null}]},{id:'2',name:'Борис',team:[]},{id:'3',name:'Ангел',team:[{start:'2026-01-01',end:null}]},
 {id:'4',name:'Виктор',team:[{start:'2025-01-01',end:'2026-01-01'}]},{id:'5',name:'Алекс'}]}});
vm.runInContext(src.slice(start,end),c);
const groups=JSON.parse(JSON.stringify(vm.runInContext('peopleByTeam()',c)));
assert.deepEqual(groups.team.map(p=>p.name),['Ангел','Яна']);
assert.deepEqual(groups.others.map(p=>p.name),['Алекс','Борис','Виктор'],'a person who left the team is with the others');
// Every owner picker uses the grouped list.
assert.equal((src.match(/option\('No owner',''\),\.\.\.personOptions\(/g)||[]).length,3);
// The bulk bar (2026-12-17): No owner means nobody, and the next person takes over only as a choice of its own.
assert.match(src,/option\(shared\?'No owner · remove everyone':'No owner',''\)\);if\(shared\)value\.append\(option\('Remove the owner · the next person takes over \('\+shared\+' shared\)','__next__'\)\);value\.append\(\.\.\.personOptions\(\)\)/);
assert.match(src,/if\(!value\.value\)\{delete changes\.owner_person_id;Object\.assign\(changes,\{assignee_person_ids:\[\],owner:null\}\);\}else if\(value\.value==='__next__'\)Object\.assign\(changes,\{owner_person_id:null,owner:null\}\);/);
{
 const p=vm.createContext({AtlantaUX:require('../web/ux.js')});vm.runInContext(src.slice(src.indexOf('function personImpactText('),src.indexOf("$('person-delete').onclick")),p);
 assert.equal(p.personImpactText('Ana',{owned:0,passed_on:0,shared:0,waiting:0,projects:0}).split('\n').length,3);
 assert.match(p.personImpactText('Ana',{owned:2,passed_on:1,shared:1,waiting:1,projects:1}),/• 2 open tasks owned \(1 shared: the next person becomes the owner\)\n• 1 open task shared with others\n• 1 open task waiting on Ana\n• 1 project owned$/);
}
console.log('Owner order PASS: team first, then the others, each alphabetical.');
