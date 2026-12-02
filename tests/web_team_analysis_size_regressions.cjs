const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const at=app.indexOf('async function runTeamAnalysis(){');assert.notEqual(at,-1);
const source=app.slice(at,app.indexOf('\n}\n',at)+3);
// A meeting larger than the model context stops before the confirmation, and nothing is sent (2026-12-02).
const calls=[],errors=[];let asked=false;
const c=vm.createContext({detail:{id:'m1'},state:{settings:{}},errors,calls,
 api:async(path)=>{calls.push(path);return {characters:60000,model:'m',base_url:'',unnamed:[],size:{tokens:30000,context:16384,fits:false}};},
 error:m=>{errors.push(m);},ask:async()=>{asked=true;return false;}});
vm.runInContext(source+';this.run=runTeamAnalysis;',c);
c.run().then(()=>{
 assert.deepEqual(calls,['/api/team-analysis/preview']);assert.equal(asked,false);
 assert.match(errors[0],/needs about 30,000 tokens, and the model context is 16,384 tokens\. Increase the model context in Settings → Notes & AI/);
 console.log('Team analysis size PASS: a meeting larger than the model context stops before anything is sent.');
});
