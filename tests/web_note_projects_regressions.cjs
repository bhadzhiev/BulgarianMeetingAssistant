// Projects of single notes lines (2026-12-20): a compact picker on each line, saved at once with Undo; the project shows them.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const calls=[];let picked=null;
const c=vm.createContext({detail:{id:'m1',minutes_revision:'r1',note_projects:{'summary:0':['lift']},note_projects_revision:'n1',started_at:'2026-12-10T09:00:00Z'},
 projectPicker:(ids,options)=>{picked={ids:[...ids],options,classList:{add(){}},ids_:()=>picked.ids};picked.ids=()=>['lift','print'];return picked;},
 api:async(path,body)=>{calls.push([path,body]);return {note_projects:{'summary:0':body.choices[0].project_ids},note_projects_revision:'n2'};},renderDetail(){},lastFingerprint:'x',
 undoToast:(text,undo)=>calls.push(['undo',text,undo]),perform:fn=>fn(),projectShort:p=>p.short,projectList:()=>[{id:'lift',short:'LIFT'},{id:'print',short:'PRINT'}]});
vm.runInContext(slice('function noteProjectPicker(','// A passage of the saved notes'),c);
(async()=>{
 const picker=c.noteProjectPicker('summary',0);
 assert.deepEqual(JSON.parse(JSON.stringify(picked.options)),{purpose:'meeting',day:'2026-12-10T09:00:00Z',tools:false,label:'＋'},'the projects that take this meeting');
 await picker.onchange();
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),['/api/meetings/m1/note-projects',{revision:'r1',projects_revision:'n1',choices:[{field:'summary',index:0,project_ids:['lift','print']}]}]);
 assert.equal(calls[1][1],'Projects of the line: LIFT, PRINT');assert.equal(c.detail.note_projects_revision,'n2');
 await calls[1][2]();assert.deepEqual(JSON.parse(JSON.stringify(calls[2][1].choices[0].project_ids)),['lift'],'Undo puts the earlier projects back');
 assert(app.includes("if(typeof noteProjectPicker==='function'&&!busy)meta.append(noteProjectPicker(field,index));"),'every notes line has the picker');
 assert(app.includes("box.append(el('h3','','Discussed in other meetings · '+data.discussed.length))"),'the project lists the lines of other meetings');
 assert(app.includes("if(event.kind==='notes'){row.append("),'the timeline shows them');
 console.log('Note projects PASS: picker on each line, save with Undo, project and timeline.');
})().catch(e=>{console.error(e);process.exitCode=1;});
