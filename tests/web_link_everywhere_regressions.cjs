// The same actions everywhere (2026-12-20): Create task and Link to existing task on questions, decisions and sources.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const calls=[];
const c=vm.createContext({itemsData:{graph:{relationships:[{kind:'derives_from',from_id:'t-old',to_id:'q1'}]}},chooseWorkItem:async options=>{calls.push(['choose',options]);return {id:'t2',text:'Check backups',revision:4};},
 api:async(path,body)=>{calls.push([path,body]);return path.startsWith('/api/items/')?{item:{id:'q1',revision:9}}:{};},toast(){},refreshAfterItemChange:async()=>calls.push('refresh')});
vm.runInContext(slice('async function linkExistingTask(','// Add existing work to a project'),c);
(async()=>{
 await c.linkExistingTask({id:'q1',revision:8},'derives_from');
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1].exclude)),['t-old'],'a task that is linked already is not offered again');
 assert.deepEqual(JSON.parse(JSON.stringify(calls[2])),['/api/work/relate',{from_id:'t2',to_id:'q1',kind:'derives_from',from_revision:4,to_revision:9}],'the current revision of the question');
 assert.equal(calls.at(-1),'refresh');
 assert.equal((app.match(/'Make task'/g)||[]).length,0,'no "Make task" left');assert.equal((app.match(/'Suggest a task'/g)||[]).length,0,'no "Suggest a task" left');
 for(const use of ["perform(()=>linkExistingTask(question,'derives_from'))","perform(()=>linkExistingTask(detail.items[decisionId],'implements'))","await linkExistingTask(q,'derives_from');",
  "{provider:'gmail',id:thread.id,revision:thread.revision,message_id:message.id,link_only:true}","{provider:'github',id:key,revision:r.revision,link_only:true}","{provider:'report',id:r.id,finding_id:f.id,link_only:true}",
  "revision:first.revision}),link_only:true}","'Add to project';"])assert(app.includes(use),use);
 console.log('Link everywhere PASS: questions and decisions link existing tasks; Gmail, Chat, GitHub and findings use the same words.');
})().catch(e=>{console.error(e);process.exitCode=1;});
