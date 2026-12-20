(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AtlantaTasks=api;})(globalThis,()=>{
 // Blocked and Ready for review (2026-12-14): an obstacle is not a delay, and delivered work waits for its check.
 const STATES={todo:'To do',in_progress:'In progress',waiting:'Waiting',blocked:'Blocked',review:'Ready for review',done:'Done',cancelled:'Cancelled'};
 const workflow=item=>item.workflow_state||(item.status==='done'?'done':'todo');
 // The same person and the same search for every row of one render: keep their derived values until the inputs change.
 let identity={people:null,self:null,names:[]},needle={text:null,value:''};
 // Review acceptance (2026-12-15): the owner of the task's project accepts delivered work. A task without a project
 // owner can be accepted by anyone. The first project of the task that has an owner decides.
 function reviewers(item,projects=[]){const owners=new Map(projects.filter(p=>p.owner_person_id).map(p=>[p.id,p.owner_person_id]));return [...new Set((item.effective_project_ids||item.project_ids||[]).map(id=>owners.get(id)).filter(Boolean))];}
 function inView(item,view,{self='',people=[],today='',search='',proposalFilter='pending',projects=[]}={}){
  if(search){if(needle.text!==search)needle={text:search,value:search.toLowerCase()};if(![item.text,item.details,item.owner].join(' ').toLowerCase().includes(needle.value))return false;}
  const proposed=item.acceptance_state==='proposed';if(view==='inbox')return proposalFilter!=='stale'&&proposed&&(proposalFilter==='all'||(proposalFilter==='dismissed'?!!item.dismissed:!item.dismissed&&(proposalFilter==='snoozed'?item.snoozed_until>today:!item.snoozed_until||item.snoozed_until<=today)));
  if(proposed)return false;
  if(identity.people!==people||identity.self!==self){const me=people.find(p=>p.id===self);identity={people,self,names:me?[me.name,...(me.aliases||[])].map(n=>n.toLowerCase()):[]};}
  const names=identity.names;
  // My tasks include shared tasks: a person who works on a task sees it, not only the accountable owner (2026-11-23).
  const mine=!!self&&(item.owner_person_id===self||(item.assignee_person_ids||[]).includes(self)||!!item.manual?.includes('owner')&&names.includes((item.owner||'').toLowerCase()));
  if(view==='mine')return mine;
  if(view==='delegated')return !!self&&item.assigned_by_person_id===self&&!mine;
  if(view==='followup')return !['done','cancelled'].includes(workflow(item))&&((item.follow_up_date&&item.follow_up_date<=today)||(item.due_date&&item.due_date<today)||['waiting','blocked'].includes(workflow(item))&&!item.follow_up_date);
  if(view==='review'){const by=reviewers(item,projects);return workflow(item)==='review'&&(!self||!by.length||by.includes(self));}
  return true;
 }
 const isOpen=item=>!['done','cancelled'].includes(workflow(item));
 const inActiveProjects=(item,archived)=>{
  const ids=item.effective_project_ids||[];
  return !ids.length||ids.some(id=>!archived.has(id));
 };
 // Paused work (2026-12-16): every live project of the task is On hold. One active project keeps the task active.
 function onHold(item,projects){const live=(item.effective_project_ids||[]).map(id=>projects.find(p=>p.id===id)).filter(p=>p&&!p.archived);return live.length>0&&live.every(p=>p.lifecycle==='on_hold');}
 // Today leaves paused tasks to one line. The person's own choices stay: a Focus task, a next check that came, and a
 // promise or an agreement (it opens a daily or a review, not only a task). Focus is the first section and never changes.
 // Open work in finished projects (2026-12-20): no live project of the task takes work, and it is not only paused.
 // Today shows it as an exception of its own, so it never disappears from attention.
 function finished(item,projects){const live=(item.effective_project_ids||[]).map(id=>projects.find(p=>p.id===id)).filter(p=>p&&!p.archived);return live.length>0&&!onHold(item,projects)&&live.every(p=>['on_hold','completed','cancelled'].includes(p.lifecycle));}
 function splitOnHold(sections,items,{projects=[],today='',focus=[]}={}){
  const byId=new Map(items.map(item=>[item.id,item])),own=row=>{const item=!row.review_id&&!row.meeting_id&&byId.get(row.task_id);return item&&!focus.includes(item.id)&&!(item.follow_up_date&&item.follow_up_date<=today)?item:null;};
  const paused=row=>{const item=own(row);return !!item&&onHold(item,projects);},ended=row=>{const item=own(row);return !!item&&finished(item,projects);};
  const held=sections.slice(1).flatMap(rows=>rows.filter(paused)),stopped=sections.slice(1).flatMap(rows=>rows.filter(ended));
  return {sections:sections.map((rows,i)=>i?rows.filter(row=>!paused(row)&&!ended(row)):rows),held:mergeToday([{rows:held}])[0],finished:mergeToday([{rows:stopped}])[0]};
 }
 function completedAt(item){
  // A light list row carries the answer; the editor's full item still has the history to scan.
  if(item.completed_at!==undefined)return item.completed_at;
  const event=[...(item.history||[])].reverse().find(entry=>entry.changes?.workflow_state?.[1]==='done'||entry.changes?.status?.[1]==='done');
  return event?.at||item.created||'';
 }
 function historyPage(items,limit){
  const ids=new Set(items.map(item=>item.id)),groups=new Set();
  const key=item=>ids.has(item.parent_task_id)?item.parent_task_id:item.id;
  for(const item of items){if(groups.size===limit)break;groups.add(key(item));}
  return items.filter(item=>groups.has(key(item)));
 }
 function focusSuggestions(items,today){
  if(!today)return [];
  const after=new Date(today+'T00:00:00Z');
  after.setUTCDate(after.getUTCDate()+7);
  const horizon=after.toISOString().slice(0,10);
  const priority={critical:0,high:1,normal:2,low:3};
  return items.filter(item=>item.due_date&&item.due_date<=horizon)
   .sort((a,b)=>a.due_date.localeCompare(b.due_date)||(priority[a.priority]??2)-(priority[b.priority]??2)||a.id.localeCompare(b.id));
 }
 // The first due date: a light row carries it; the editor's full item reads the first due date change of its history.
 function originalDue(item){
  if(item.original_due_date!==undefined)return item.original_due_date;
  const change=(item.history||[]).map(entry=>entry.changes?.due_date).find(value=>Array.isArray(value)&&value.length>1);
  return change?change[0]||change[1]:item.due_date||null;
 }
 // Dependencies (2026-12-14): the tasks that a task waits for, open and finished. A cancelled one no longer holds it.
 // A missing one is not finished work (2026-12-17): nobody knows, so the task is not ready.
 function dependencies(item,byId){const ids=item.depends_on||[],rows=ids.map(id=>byId.get(id)).filter(Boolean);return {open:rows.filter(isOpen),done:rows.filter(row=>!isOpen(row)),missing:ids.length-rows.length};}
 // Today (2026-12-14): the tasks that need the person now, from the saved list only (no request, no new data).
 // Focus keeps the person's order; delegated work shows only when it needs a check; review is delivered work.
 function todayGroups(items,{self='',people=[],today='',focus=[],archived=new Set(),projects=[]}={}){
  const active=items.filter(item=>item.kind==='task'&&!item.dismissed&&inActiveProjects(item,archived)&&(!item.snoozed_until||item.snoozed_until<=today));
  const accepted=active.filter(item=>item.acceptance_state!=='proposed'&&isOpen(item)),byId=new Map(accepted.map(item=>[item.id,item]));
  const delegated=[];
  for(const item of accepted){
   if(!inView(item,'delegated',{self,people,today}))continue;
   const state=workflow(item),check=item.follow_up_date;
   const reason=state==='blocked'?'Blocked':check&&check<=today?'Next check is due':item.due_date&&item.due_date<today?'Deadline has passed':state==='waiting'&&!check?'Waiting with no check date':'';
   if(reason)delegated.push({item,reason,date:check&&check<=today?check:item.due_date||null});
  }
  // Ready to continue: my waiting or blocked task whose every dependency is finished.
  const all=new Map(items.map(item=>[item.id,item]));
  const ready=accepted.filter(item=>['waiting','blocked'].includes(workflow(item))&&(item.depends_on||[]).length&&inView(item,'mine',{self,people,today})&&(deps=>!deps.open.length&&!deps.missing)(dependencies(item,all))).sort((a,b)=>a.text.localeCompare(b.text));
  delegated.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.item.text.localeCompare(b.item.text));
  return {focus:focus.map(id=>byId.get(id)).filter(Boolean).slice(0,3),delegated,
   review:accepted.filter(item=>inView(item,'review',{self,people,today,projects})).sort((a,b)=>a.text.localeCompare(b.text)),
   inbox:active.filter(item=>item.acceptance_state==='proposed').length,ready,
   // Time to start: my tasks still To do whose planned start is today or came in the last 7 days.
   starting:accepted.filter(item=>item.start_date&&item.start_date<=today&&workflow(item)==='todo'&&inView(item,'mine',{self,people,today})&&(Date.parse(today)-Date.parse(item.start_date))/864e5<7).sort((a,b)=>a.start_date.localeCompare(b.start_date)||a.text.localeCompare(b.text)),
   // Starts soon (2026-12-15): my To do tasks whose planned start comes in the next 7 days, nearest first.
   soon:accepted.filter(item=>item.start_date&&item.start_date>today&&workflow(item)==='todo'&&inView(item,'mine',{self,people,today})&&(Date.parse(item.start_date)-Date.parse(today))/864e5<=7).sort((a,b)=>a.start_date.localeCompare(b.start_date)||a.text.localeCompare(b.text))};
 }
 // Today consolidation (2026-12-15): a task shows once, in the first section that lists it; the reasons of the later
 // sections join its reason, so one card says everything. A kept section (Focus, the person's own choice, and Starts
 // soon, a look ahead) shows its rows unchanged and does not hide them elsewhere.
 function mergeToday(sections){
  const first=new Map(),out=sections.map(section=>{
   if(section.keep)return section.rows;
   const rows=[];
   for(const row of section.rows){
    const kept=row.task_id&&first.get(row.task_id);
    if(kept){if(row.reason&&!kept.reasons.includes(row.reason))kept.reasons.push(row.reason);continue;}
    const copy={...row,reasons:row.reason?[row.reason]:[]};if(row.task_id)first.set(row.task_id,copy);rows.push(copy);
   }
   return rows;
  });
  return out.map((rows,i)=>sections[i].keep?rows:rows.map(({reasons,...row})=>({...row,reason:reasons.join(' · ')})));
 }
 // Sort by start date (2026-12-15): the nearest planned start first, tasks without one after them, then by due date.
 function byStart(a,b){return (a.start_date||'9999').localeCompare(b.start_date||'9999')||(a.due_date||'9999').localeCompare(b.due_date||'9999');}
 // Subtask start dates (2026-12-15): a soft check, never a refusal. A subtask that starts before its main task, and
 // the subtasks of a main task that start before it. The person decides; Atlanta only says so.
 function startConflicts(item,items,start=item.start_date){
  const parent=item.parent_task_id&&items.find(other=>other.id===item.parent_task_id);
  const early=parent&&parent.start_date&&start&&start<parent.start_date?parent.start_date:null;
  const children=start?items.filter(other=>other.parent_task_id===item.id&&other.start_date&&other.start_date<start&&isOpen(other)).length:0;
  return {parent:early,children};
 }
 // The impact of Move to project (2026-12-15), counted before the person confirms: who already is there, who loses a
 // milestone of another project, and who leaves other projects (a move keeps one project). milestoneProject gives the
 // project ID of a milestone ID.
 function moveImpact(items,target,milestoneProject=()=>null){
  const projects=item=>item.effective_project_ids||item.project_ids||[];
  const already=items.filter(item=>target?projects(item).length===1&&projects(item)[0]===target:!projects(item).length).length;
  const milestone=items.filter(item=>item.milestone_id&&milestoneProject(item.milestone_id)!==target).length;
  const others=items.filter(item=>projects(item).length>1).length;
  return {total:items.length,moving:items.length-already,already,milestone,others};
 }
 function lastUpdate(item){
  if('last_update' in item)return item.last_update;
  return [...(item.history||[])].reverse().filter(e=>e.event==='progress_update'&&e.text).sort((a,b)=>(b.at||'').localeCompare(a.at||''))[0]||null;
 }
 // A deadline said in words that names a clear date: one click applies it as the due date.
 const MONTHS={януари:0,февруари:1,март:2,април:3,май:4,юни:5,юли:6,август:7,септември:8,октомври:9,ноември:10,декември:11};
 const WEEKDAYS={понеделник:1,вторник:2,сряда:3,четвъртък:4,петък:5,събота:6,неделя:0};
 function suggestDueDate(text,meetingDay){
  if(!text||!/[\dпонвтсрчпетън]/.test(text))return null;
  const meeting=new Date(String(meetingDay||'').slice(0,10)+'T12:00:00');
  if(isNaN(meeting))return null;
  const lower=text.toLocaleLowerCase('bg');
  const iso=/\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  const numeric=/\b(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?\b/.exec(text);
  const named=new RegExp('\\b(\\d{1,2})(?:-и|-ти|ти)?\\s+('+Object.keys(MONTHS).join('|')+')','i').exec(lower);
  const weekday=Object.keys(WEEKDAYS).find(name=>lower.includes(name));
  const valid=(y,m,d)=>{const date=new Date(y,m,d,12);return date.getFullYear()===y&&date.getMonth()===m&&date.getDate()===d?date:null;};
  const asISO=date=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
  if(iso){const date=valid(Number(iso[1]),Number(iso[2])-1,Number(iso[3]));return date&&date>=meeting?asISO(date):null;}
  if(numeric){const year=numeric[3]?(numeric[3].length<=2?2000:0)+Number(numeric[3]):meeting.getFullYear();
   const date=valid(year,Number(numeric[2])-1,Number(numeric[1]));
   if(!date)return null;
   if(!numeric[3]&&date<meeting)return asISO(valid(date.getFullYear()+1,date.getMonth(),date.getDate()));
   return date>=meeting?asISO(date):null;}
  if(named){const date=valid(meeting.getFullYear(),MONTHS[named[2]],Number(named[1]));
   if(!date)return null;
   const next=date<meeting?valid(date.getFullYear()+1,date.getMonth(),date.getDate()):date;
   return next?asISO(next):null;}
  if(weekday){const delta=(WEEKDAYS[weekday]-meeting.getDay()+7)%7||7;const date=new Date(meeting.getTime()+delta*86400000);return asISO(date);}
  return null;
 }
 function personMatches(item,{owner='',requester='',follower=''}={}){
  return (!owner||(owner==='__none__'?!item.owner:item.owner===owner))&&(!requester||(requester==='__none__'?!item.requester_person_id:item.requester_person_id===requester))&&(!follower||(follower==='__none__'?!item.follower_person_id:item.follower_person_id===follower));
 }
 function visibleSelection(selection,rows){const visible=new Set(rows.filter(i=>i.acceptance_state!=='proposed'&&!i.dismissed).map(i=>i.id));return new Map([...selection].filter(([id])=>visible.has(id)));}
 // The notes at a glance (2026-12-16): the outcome, then what needs the reader, from the saved statements. No AI request.
 const firstSentence=text=>String(text||'').split(/(?<=[.!?])\s+(?=[„“"«]?[A-ZА-Я])/u)[0].trim();
 function glance(minutes,limit=2){
  const rows=[],add=(label,items,key='text')=>{const found=(items||[]).filter(item=>item?.[key]?.trim());if(found.length)rows.push({label,items:found.slice(0,limit).map(item=>({text:item[key].trim(),stamp:item.evidence_timestamp||null})),more:Math.max(0,found.length-limit)});};
  const outcome=(minutes.summary||[]).find(item=>item?.text?.trim());
  if(outcome)rows.push({label:'Outcome',items:[{text:firstSentence(outcome.text),stamp:outcome.evidence_timestamp||null}],more:0});
  add('Decided',meetingGroups(minutes.decisions||[]).map(group=>group.task));add('Blocked',minutes.blockers);add('Needs your decision',minutes.needs_decision);
  if(minutes.next_steps?.some(item=>item?.text?.trim()))add('Next',minutes.next_steps);else add('Next',meetingGroups(minutes.tasks||[]).map(group=>group.task),'task');
  return rows;
 }
 // A daily by person: the progress, the stated plan and the blockers of each one. The notes name the person in the
 // line, in the owner or at the start of the text; a line without a known name stays in the last row.
 function dailyByPerson(minutes,names=[]){
  const people=new Map(),key=name=>name.trim().toLocaleLowerCase(),first=name=>key(name).split(/\s+/)[0];
  const known=name=>{if(!name?.trim())return '';const exact=names.find(item=>key(item)===key(name));if(exact)return exact;const close=names.filter(item=>first(item)===first(name)&&(!/\s/.test(item.trim())||!/\s/.test(name.trim())));return close.length===1?close[0]:name.trim();};
  const opens=(text,name)=>{const start=key(name);return text.toLocaleLowerCase().startsWith(start)&&!/[\p{L}\p{N}]/u.test(text.slice(start.length,start.length+1));};
  const spoken=text=>[...names].sort((a,b)=>b.length-a.length).find(name=>opens(text,name))||names.filter(name=>opens(text,first(name))).reduce((found,name,index)=>index?'':name,'');
  for(const [field,column] of [['updates','progress'],['today','today'],['blockers','blocked']])for(const item of minutes[field]||[]){
   const text=item?.text?.trim();if(!text)continue;
   const person=known(item.person||item.owner||spoken(text)),id=key(person);
   if(!people.has(id))people.set(id,{person,progress:[],today:[],blocked:[]});
   people.get(id)[column].push({text,stamp:item.evidence_timestamp||null});
  }
  return [...people.values()].sort((a,b)=>!a.person-!b.person);
 }
 // A question mark or a question word finds far more than the open questions of the notes: answered ones,
 // clarifications and wrong words too. A mark is the better sign, so those come first.
 function possibleQuestions(questions){const rows=(questions||[]).filter(item=>item?.text?.trim()),marked=item=>/[?？]/.test(item.text);return [...rows.filter(marked),...rows.filter(item=>!marked(item))].map(item=>({...item,marked:marked(item)}));}
 function meetingGroups(mentions){const groups=[],byId=new Map();mentions.forEach((mention,index)=>{const key=mention.item_id;if(key&&byId.has(key)){byId.get(key).mentions.push(mention);return;}const group={task:mention,index,mentions:[mention]};groups.push(group);if(key)byId.set(key,group);});return groups;}
 // The tasks of one meeting by owner, in the order each owner first appears; tasks without an owner come last.
 // One spelling of a name with other letter case is the same owner (2026-11-13).
 function ownerGroups(groups,ownerOf){const byOwner=new Map();for(const group of groups){const name=String(ownerOf(group)||'').trim(),key=name.toLocaleLowerCase();if(!byOwner.has(key))byOwner.set(key,{owner:name,groups:[]});byOwner.get(key).groups.push(group);}const rows=[...byOwner.values()];return [...rows.filter(r=>r.owner),...rows.filter(r=>!r.owner)];}
 return {STATES,workflow,inView,isOpen,inActiveProjects,finished,completedAt,historyPage,focusSuggestions,dependencies,reviewers,todayGroups,mergeToday,byStart,startConflicts,moveImpact,originalDue,lastUpdate,suggestDueDate,personMatches,visibleSelection,meetingGroups,ownerGroups,glance,onHold,splitOnHold,dailyByPerson,possibleQuestions};
});
