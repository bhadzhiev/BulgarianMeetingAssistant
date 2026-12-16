const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),Tasks=require('../web/task-model.js');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(from,to)=>{const start=app.indexOf(from),end=app.indexOf(to,start);assert.ok(start>=0&&end>start,from);return app.slice(start,end);};
const at=(text,stamp='00:00:01',extra={})=>({text,evidence_timestamp:stamp,...extra});
// At a glance: the first sentence of the summary, then the statements that need the reader; empty groups stay out.
const rows=Tasks.glance({summary:[at('Оградата е готова. Остава портата.')],decisions:[at('А'),at('Б'),at('В')],blockers:[],tasks:[{task:'Купи боя',evidence_timestamp:'00:00:07'}]});
assert.deepEqual(rows.map(r=>[r.label,r.items.map(i=>i.text),r.more]),[['Outcome',['Оградата е готова.'],0],['Decided',['А','Б'],1],['Next',['Купи боя'],0]]);
assert.equal(Tasks.glance({summary:[],next_steps:[at('Стъпка')],tasks:[{task:'Друго'}]})[0].items[0].text,'Стъпка');
assert.deepEqual(Tasks.glance({}),[]);
// By person: the person field, the owner or the name at the start; a first name joins its one full name.
const people=Tasks.dailyByPerson({updates:[at('Готово е.','00:00:02',{person:'Ана Петрова'}),at('Без име')],today:[at('Ана ще боядиса.')],blockers:[at('Чака боя.','00:00:03',{owner:'Борис'}),at('Анализът спря.')]},['Ана Петрова','Борис']);
assert.deepEqual(people.map(p=>[p.person,p.progress.length,p.today.length,p.blocked.length]),[['Ана Петрова',1,1,0],['Борис',0,0,1],['',1,0,1]]);
// Two people with one first name are never joined by a guess.
assert.equal(Tasks.dailyByPerson({today:[at('Ана ще боядиса.')]},['Ана Петрова','Ана Илиева'])[0].person,'');
assert.deepEqual(Tasks.possibleQuestions([{text:'Как стана така.'},{text:'Кой идва?'}]).map(q=>[q.text,q.marked]),[['Кой идва?',true],['Как стана така.',false]]);
// The comparison: the person sees the source, the model and the size first, and the approved source is sent back.
const run=slice('async function runMeetingChanges(','function pollMeetingChanges(');
assert.ok(run.indexOf("/api/meeting-changes/preview")<run.indexOf('await ask(')&&run.indexOf('await ask(')<run.indexOf("/api/meeting-changes/start"));
assert.match(run,/It does not send the transcripts or your private observations/);assert.match(run,/approval:preview\.approval/);
const poll=slice('function pollMeetingChanges(','// The notes open with');assert.ok(poll.indexOf('if(hasEdits())return')>0&&poll.indexOf('if(hasEdits())return')<poll.indexOf('await openMeeting('),'a finished comparison keeps open edits');
assert.match(app,/This does not mean that they are done or forgotten\./);
// The request numbers: cut and failed requests are named, and missing tokens are not zero.
const c=vm.createContext({AtlantaUX:{count:(n,word)=>n+' '+word+(n===1?'':'s'),dateTime:()=>'now'},time:n=>n+'s'});vm.runInContext(slice('const USAGE_LABELS=','// The elapsed time only moves'),c);
const row=(result,input,output)=>({model:'m',seconds:4,result,input_tokens:input,output_tokens:output});
const text=c.usageLines([{action:'summarize',at:'',requests:[row('cut',null,null),row('ok',1200,30)]},{action:'title',at:'',requests:[row('ok',null,null)]}]);
assert.match(text,/Notes · now · 2 requests · 1 cut at the output limit · tokens in 1,200, out 30 · longest 4s · m/);assert.match(text,/Title · now · 1 request · tokens in not reported/);
assert.equal(c.usageLines(undefined),'');
for(const name of ['.notes-glance','.daily-table','.change-list','.possible-questions'])assert.ok(css.includes(name),name+' is styled');
console.log('Notes reading PASS: at a glance, daily by person, confirmed comparison, possible questions and AI request numbers.');
