const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync('web/app.js','utf8');
const calls=[],tasks=[{id:'one'},{id:'shared',role:'shared'},{id:'held',on_hold:true},{id:'old',finished:true}];
const c=vm.createContext({api:async()=>({members:[{person_id:'p',tasks}]}),openTaskEmail:(...args)=>calls.push(args)});
vm.runInContext(src.slice(src.indexOf('async function emailWorkload('),src.indexOf('function renderWorkload(')),c);
(async()=>{
 await c.emailWorkload('p','Person');
 assert.deepEqual([...calls[0][0]],['one','shared']);
 const data={tasks:tasks.slice(0,2),available_tasks:tasks,recipients:[{person_id:'other',suggested:true},{person_id:'p',suggested:true},{person_id:'p',suggested:false}]};
 const result=c.scopeWorkloadEmail(data,calls[0][2]);
 assert.deepEqual(result.recipients.map(r=>r.suggested),[false,true,false]);
 assert.equal(result.available_tasks,data.tasks);
 assert.equal(c.scopeWorkloadEmail({...data,tasks:[tasks[0]]},result.workloadScope).available_tasks,data.tasks);
 await assert.rejects(c.emailWorkload('missing','Nobody'));
 console.log('Workload email PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
