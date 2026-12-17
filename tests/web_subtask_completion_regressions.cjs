const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('web/app.js','utf8'),requests=[],answers=[],asked=[];let left;
const c=vm.createContext({beginActivity(){},endActivity(){},actionWrites:0,actionFailures:0,AtlantaUX:require('../web/ux.js'),AtlantaTasks:require('../web/task-model.js'),ask:async text=>{asked.push(text);return answers.shift();},readApiResponse:async response=>response,offerVocabulary(){},acceptReview:async body=>body,fetch:async(path,options)=>{requests.push({path,options});return path.startsWith('/api/items/open-subtasks')?{parents:path.includes('abc')?['abc']:[],unfinished:left}:{id:'abc'};}});
vm.runInContext(source.slice(source.indexOf('async function api(path,body)'),source.indexOf('// The desktop window',source.indexOf('async function api(path,body)'))),c);
(async()=>{
 answers.push(false);await assert.rejects(vm.runInContext("api('/api/items/abc',{changes:{workflow_state:'done'}})",c),e=>e.cancelled===true);
 assert.equal(requests.length,1,'completion asks the server which parents still have open subtasks');
 assert.equal(requests[0].path,'/api/items/open-subtasks?ids=abc','the check reads the parents, not the whole item list');
 answers.push(true);await vm.runInContext("api('/api/items/abc',{changes:{workflow_state:'done'}})",c);
 assert.equal(JSON.parse(requests.at(-1).options.body).confirm_subtasks,true);
 // After the daily: Done on a task with open subtasks asks too, and the answer goes with the update.
 answers.push(true);await vm.runInContext("api('/api/daily/m1/review',{action:'update',task_id:'abc',changes:{workflow_state:'done'}})",c);
 assert.equal(requests.at(-2).path,'/api/items/open-subtasks?ids=abc');assert.equal(JSON.parse(requests.at(-1).options.body).confirm_subtasks,true);
 const before=requests.length;await vm.runInContext("api('/api/daily/m1/review',{action:'update',task_id:'other',changes:{workflow_state:'done'}})",c);
 assert.equal(JSON.parse(requests.at(-1).options.body).confirm_subtasks,undefined);assert.equal(requests.length,before+2);
 // A bulk completion asks once for every selected task.
 answers.push(true);await vm.runInContext("api('/api/items/bulk',{items:[{id:'abc'},{id:'other'},{id:'abc'}],changes:{status:'done'}})",c);
 assert.equal(requests.at(-2).path,'/api/items/open-subtasks?ids=abc,other','repeated ids are asked once');
 assert.equal(JSON.parse(requests.at(-1).options.body).confirm_subtasks,true);
 // The question counts the subtasks, not their main tasks (2026-12-17); nothing to ask when the selection has them all.
 left=2;answers.push(true);await vm.runInContext("api('/api/items/abc',{changes:{workflow_state:'done'}})",c);assert.match(asked.at(-1),/^2 unfinished subtasks will stay open\. Mark the main task done anyway/);
 left=0;const n=asked.length;await vm.runInContext("api('/api/items/bulk',{items:[{id:'abc'},{id:'child'}],changes:{workflow_state:'done'}})",c);assert.equal(asked.length,n);assert.equal(JSON.parse(requests.at(-1).options.body).confirm_subtasks,true);
 console.log('Subtask completion PASS: fresh hierarchy, quiet cancellation and explicit completion acknowledgement.');
})().catch(e=>{console.error(e);process.exitCode=1});
