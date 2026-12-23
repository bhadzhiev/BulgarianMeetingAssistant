'use strict';
const $ = id => document.getElementById(id);
const readers=AtlantaUX.requests(),editorDirty=AtlantaUX.dirtyRegistry();
let meetingLoadSequence=0,detailChangedWhileEditing=false;
let desktopStatus='';
function disconnectedMessage(){return desktopStatus||(state?.desktop_mode?'Disconnected · check the desktop app':'Disconnected · reopen the launcher');}
let state, selected = null, detail = null, view = 'setup', dirtyTranscript = false, dirtyNotes = false;
let lastFingerprint = '', lastLibrary = '', lastDevices = '', pending = false;
let timingDefault = null;
let liveMeetingId = null, liveSignature = '', lastSpeakers = '', settingsTab = 'recording';
let lastTasks = '', itemEditing = false;
let speakerNaming=false;
let analyticsData = null, trackersData = [];
let notesEditing = false;
let initialRouteHandled=false, lastGoogleConnected=false;
const statusNames = {starting:'Starting',recording:'Recording',paused:'Paused',stopping:'Saving',recorded:'Recorded',processing:'Processing',ready:'Ready',error:'Needs attention',interrupted:'Interrupted'};
function el(tag, className, text) { const node = document.createElement(tag); if(className) node.className=className; if(text!==undefined) node.textContent=text; if(tag==='a') node.tabIndex=0; return node; } // WebKit leaves plain links out of the Tab order.
// Reusable components: a button is always type="button"; actionBtn wires it into perform; emptyNote is the standard empty-state line.
function btn(className, label, onclick, title) { const b = el('button', className, label); b.type='button'; if(title) b.title=title; if(onclick) b.onclick=onclick; return b; }
function actionBtn(className, label, fn, title) { return btn(className, label, () => perform(fn), title); }
function openMeetingBtn(title, id, className='quiet') { return btn(className, title, () => perform(() => openMeeting(id)), 'Open the meeting'); }
function emptyNote(text) { return el('p', 'hint empty-note', text); }
// Inline SVG icons on a 24px grid in the nav-icon style: 2px stroke, currentColor, no fill.
const ICON_PATHS={video:'M3 7h12v10H3zM15 10l6-3v10l-6-3',quote:'M4 5h6v7H6v3l-3 3M14 5h6v7h-4v3l-3 3',branch:'M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0M20 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0M6 8v8M18 11c0 4-6 3-12 5',link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-3 3M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l3-3',copy:'M8 8h13v13H8zM16 8V3H3v13h5',plus:'M12 4v16M4 12h16',transcript:'M4 5h16M4 10h10M4 15h16M4 20h10',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7',taskAdd:'M4 4h11v5M4 4v16h11v-5M7 9h4M7 13h3M18 10v10M13 15h10',update:'M4 4h16v12H9l-5 4V4zM8 8h8M8 12h5',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a8 8 0 0 1 16 0v2',circle:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',progress:'M12 3a9 9 0 1 0 9 9M12 3v9h9',blocked:'M6 3h12l3 3v12l-3 3H6l-3-3V6zM12 7v6M12 16v1',verified:'M12 2l8 4v6c0 5-8 10-8 10S4 17 4 12V6l8-4zM8 12l3 3 5-6',warning:'M12 3l10 18H2L12 3zM12 9v5M12 17v1',notes:'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5',close:'M6 6l12 12M18 6L6 18',calendar:'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',mail:'M4 6h16v12H4zM4 7l8 6 8-6',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',jump:'M5 12h14m0 0-5-5m5 5-5 5',external:'M7 17 17 7M9 7h8v8',download:'M12 4v11m0 0-4-4m4 4 4-4M5 20h14',restore:'M4 10h9a5 5 0 0 1 0 10h-3M4 10l4-4M4 10l4 4',edit:'M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z',gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1',flag:'M5 21V3h13l-3 4 3 4H5',sparkle:'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',star:'M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8z',check:'M5 13l4 4 10-10',mic:'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',screen:'M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 20h6M12 16v4'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('icon');svg.setAttribute('data-icon',name);const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',ICON_PATHS[name]||ICON_PATHS.sparkle);svg.append(path);return svg;}
// Status marks never look like controls; compact actions always keep their accessible name.
function compactAction(button,name,{label=false}={}){
 const text=button.textContent;button.replaceChildren(icon(name),el('span',label?'':'sr-only',text));
 button.classList.add('card-action');if(!label)button.classList.add('icon-action');
 button.setAttribute('aria-label',text);button.title=text+(button.title&&button.title!==text?' · '+button.title:'');return button;
}
function statusMark(name,label,className=''){
 const mark=el('span','status-mark '+className);mark.title=label;mark.setAttribute('aria-label',label);mark.append(icon(name),el('span','sr-only',label));return mark;
}
function workflowIcon(value){return {todo:'circle',in_progress:'progress',doing:'progress',waiting:'clock',blocked:'blocked',review:'verified',done:'check',cancelled:'close'}[value]||'circle';}
// Context stays on the facts line while closed and expands to the card width when opened.
function cardContext(label,name,parts,{text=false}={}){
 const box=el('details','card-context'),summary=el('summary','detail-control');summary.title=label;summary.setAttribute('aria-label',label);summary.append(icon(name),el('span',text?'':'sr-only',label));box.append(summary);for(const part of parts)if(part)box.append(part);return box;
}
let cardPanelSequence=0;
// Expanded context has its own row, so opening it never displaces the facts or their controls.
function cardDisclosure(label,name,content,host){
 const button=compactAction(btn('quiet',label),name),panel=el('section','card-expansion-panel');panel.id='card-context-'+(++cardPanelSequence);panel.hidden=true;panel.setAttribute('aria-label',label);panel.append(el('div','card-expansion-label',label),...content);
 button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-expanded','false');host.hidden=true;host.append(panel);const group=host.cardDisclosures||(host.cardDisclosures=[]);group.push({button,panel});
 button.onclick=()=>{const opening=panel.hidden;for(const entry of group){const show=opening&&entry.button===button;entry.panel.hidden=!show;entry.button.setAttribute('aria-expanded',String(show));}host.hidden=!opening;};return button;
}
function option(text, value) { const node = el('option', '', text); node.value = value; return node; }
// People for an owner choice: my team first, then the others. Each group is in alphabetical order.
function inTeam(person,day=AtlantaUX.iso(new Date())){return (person.team||[]).some(p=>p.start<=day&&(!p.end||day<p.end));}
function peopleByTeam(people=state.people||[]){const byName=(a,b)=>a.name.localeCompare(b.name,'bg',{sensitivity:'base'});
 return {team:people.filter(p=>inTeam(p)).sort(byName),others:people.filter(p=>!inTeam(p)).sort(byName)};}
// Waiting on (2026-12-15): the team member or the outside party that a waiting or blocked task waits for. A removed
// person shows nothing; the state still says that the task waits.
function waitingOnName(item){if(!['waiting','blocked'].includes(item?.workflow_state))return '';const person=item.waiting_on_person_id&&(state.people||[]).find(p=>p.id===item.waiting_on_person_id);return person?person.name:item.waiting_on||'';}
function personOptions(people){const {team,others}=peopleByTeam(people);if(!team.length)return others.map(p=>option(p.name,p.id));
 const group=(label,rows)=>{const node=el('optgroup');node.label=label;node.append(...rows.map(p=>option(p.name,p.id)));return node;};
 return [group('My team',team),...(others.length?[group('Others',others)]:[])];}
// Imported titles often contain the date already; do not show it two times.
function withDate(title, value) { const day = date(value); return title.includes(day) ? title : title + ' · ' + day; }
function time(seconds) { seconds=Math.max(0,Math.floor(seconds||0)); return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,'0')).join(':'); }
function date(value) { return AtlantaUX.date(value); }
function dateTime(value){return AtlantaUX.dateTime(value);}
function showError(target,message){
 const previous=document.activeElement,close=btn('dismiss-error','×',null,'Dismiss error');close.setAttribute('aria-label','Dismiss error');
 close.onclick=()=>{target.hidden=true;if(previous?.isConnected&&!previous.disabled)previous.focus();};
 target.classList.add('dismissible-error');target.replaceChildren(el('span','error-message',message),close);target.hidden=false;
}
function error(message) {const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);let target=dialog?.querySelector('[role=alert],.dialog-error');if(dialog&&!target){target=el('p','notice dialog-error');target.setAttribute('role','alert');dialog.prepend(target);}target=target||$('error');showError(target,message);target.scrollIntoView({block:'nearest'});}
function clearError() {for(const node of [$('error'),...document.querySelectorAll('dialog [role=alert],dialog .dialog-error')])node.hidden=true;}
let toastTimer=null;
function toast(message) { clearTimeout(toastTimer); $('toast').textContent=message; $('toast').hidden=false; toastTimer=setTimeout(()=>$('toast').hidden=true,3000); }
// A change that finishes or hides an item is saved at once; Undo stays available for a few seconds.
function undoToast(message,undo){
 const box=$('toast'),button=btn('','Undo');clearTimeout(toastTimer);
 box.replaceChildren(document.createTextNode(message+' · '),button);box.hidden=false;
 button.onclick=()=>{clearTimeout(toastTimer);box.hidden=true;undo();};toastTimer=setTimeout(()=>box.hidden=true,8000);
}
function participantLabel(name){if(!name)return 'Unidentified participant';const match=/^SPEAKER[ _-]?(\d+)$/i.exec(name);return match?'Participant '+(Number(match[1])+1):knownSpeaker(name)||name;}
function knownSpeaker(name) { const person=personFor(name);if(person)return person.name;if(Array.isArray(state?.people))return null;const key=(name||'').trim().toLocaleLowerCase();if(/^speaker[ _-]?\d+$/i.test(key))return null; return key?(state?.speakers||[]).find(n=>n.toLocaleLowerCase()===key):undefined; }
// One avatar color per person (2026-11-20): the color comes from the name, so the same person has the same color in
// every list. Eight fixed tones gave two people the same color too often; a hue from 360 and three lightness levels keep them apart.
function speakerColor(name){const key=String(name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();let hash=2166136261;for(const c of key){hash^=c.codePointAt(0);hash=Math.imul(hash,16777619)>>>0;}const hue=hash%360;let light=[28,34,40][(hash>>>16)%3];while(whiteContrast(hue,light)<4.6)light--;return 'hsl('+hue+' 48% '+light+'%)';}
// Yellow and green look lighter than blue at one lightness, so white initials need a darker shade there (2026-12-16).
function whiteContrast(hue,light){const l=light/100,a=.48*Math.min(l,1-l),part=n=>{const k=(n+hue/30)%12,v=l-a*Math.max(-1,Math.min(k-3,9-k,1));return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return 1.05/(.2126*part(0)+.7152*part(8)+.0722*part(4)+.05);}
function paintAvatar(node,name){const color=name?speakerColor(name):'';node.style.background=color;node.style.color=name?'#fff':'';if(color)node.style.setProperty('--avatar',color);else node.style.removeProperty('--avatar');return node;}
function initials(name) { return name.split(/\s+/).filter(Boolean).slice(0,2).map(word=>[...word][0].toLocaleUpperCase()).join(''); }
function speakerBadge(target,name) {
 const known=knownSpeaker(name); name=(name||'').trim();if(/^SPEAKER[ _-]?\d+$/i.test(name))name='';
 target.className='speaker-badge'+(known?'':name?' new':' empty');paintAvatar(target,known||'');
 target.textContent=known?initials(known):name?'NEW':'?';
 target.title=known?'Person · '+known:name?'Participant · added to People when you save a name':'Unidentified participant';
 return target;
}
function syncSpeakers() {
 const signature=JSON.stringify([state.speakers||[],state.people||[]]); if(signature===lastSpeakers) return; lastSpeakers=signature;
 {const {team,others}=peopleByTeam(),names=[...team,...others].map(p=>p.name),known=new Set(names.map(n=>n.toLowerCase()));
 $('known-speakers').replaceChildren(...[...names,...(state.speakers||[]).filter(n=>!known.has(String(n).toLowerCase()))].map(name=>{const option=document.createElement('option');option.value=name;return option;}));}
 if($('settings-dialog').open){ renderSpeakerSettings(); renderPeople(); }
 // Re-annotate the open meeting unless that would discard typing.
 if(view==='detail'&&detail&&!hasEdits()) renderDetail();
}
function renderSpeakerLegend() {
 const target=$('speaker-legend'), counts=new Map(); target.replaceChildren();
 for(const s of detail.transcript) { if(!s.speaker) continue; const name=knownSpeaker(s.speaker)||s.speaker.trim(); counts.set(name,(counts.get(name)||0)+1); }
 target.hidden=!counts.size;
 for(const [name,count] of counts) { const chip=el('span','speaker-chip'); chip.append(speakerBadge(el('span'),name),el('span','',participantLabel(name)+' · '+count)); target.append(chip); }
}
// After the meeting: one list of what still needs a person, each with the step that resolves it.
function renderAttention(busy){
 const d=detail,box=$('attention');box.replaceChildren();
 if(busy||!d.transcript.length&&!d.error){box.hidden=true;return;}
 const items=[],minutes=d.minutes||{};
 const add=(tone,text,label,run)=>{const row=el('div','attention-item '+tone),go=btn('secondary small-action',label);go.onclick=()=>perform(run);row.append(el('i'),el('span','',text),go);items.push(row);};
 const toOutcomes=()=>{switchTab('outcomes');$('outcomes-panel').scrollIntoView({block:'start'});};
 if(d.error)add('bad','Processing stopped: '+d.error,'Show details',async()=>$('detail-error').scrollIntoView({block:'center'}));
 const generic=[...new Set(d.transcript.map(s=>s.speaker).filter(name=>name&&/^SPEAKER[ _-]?\d+$/i.test(name)))];
 const voiced=generic.filter(name=>d.voice_suggestions?.[name]).length;
 if(generic.length)add('warn','Name '+generic.length+(generic.length===1?' speaker':' speakers')+' so tasks and talk time use real names'+(voiced?' · '+voiced+' voice '+(voiced===1?'suggestion':'suggestions'):''),'Name speakers',async()=>{switchTab('transcript');$('speaker-review-container').open=true;$('speaker-review').scrollIntoView({block:'center'});});
 if(d.minutes_proposal?.changes?.length)add('warn','New AI notes are ready · '+d.minutes_proposal.changes.length+' changes to review','Review changes',async()=>openReview());
 else if(d.notes_need_refresh||d.notes_refresh_error)add('warn',d.notes_refresh_error||'The transcript changed after the notes were made','Review update',async()=>{switchTab('transcript');$('primary-action').scrollIntoView({block:'center'});});
 if(d.task_matching?.status==='needs_permission'&&state.settings?.meeting_task_ai)add('warn',d.task_matching.reason||'Task matching needs your permission for the notes API','Allow and match now',async()=>{
  const host=apiHost(state.settings.local_ai_base_url);
  const approved=await ask('Allow task context for '+host+' and match the notes of this meeting now? Titles, owners, states, due dates, expected results and up to 2 updates of at most 30 similar existing tasks are sent to this API. Proposed and hidden tasks, email and chat text are never sent.',{ok:'Allow and match',cancel:'Cancel'});
  if(approved===null)return;
  await api('/api/task-matching/allow',{id:d.id});toast('Permission saved for '+host+' · matching runs in the background');});
 const links=(state.settings?.meeting_task_ai?['tasks','decisions']:['decisions']).reduce((n,field)=>n+(minutes[field]||[]).filter(m=>m.link&&!m.item_id).length,0);
 if(links)add('warn',links+(links===1?' mention looks':' mentions look')+' like existing work · link or keep as new','Check links',async()=>toOutcomes());
 // The same state as the decision badges, so the count and the list agree.
 const decisionStates=AtlantaTasks.meetingGroups(minutes.decisions||[]).map(group=>group.task).filter(m=>!m.link).map(m=>{const item=d.items?.[m.item_id];return item?decisionState(item).cls:m.review==='verified'?'accepted':'proposed';});
 const proposedDecisions=decisionStates.filter(s=>s==='proposed').length,recheckDecisions=decisionStates.filter(s=>s==='recheck').length;
 if((proposedDecisions||recheckDecisions)&&state.settings?.meeting_task_ai)add('warn',[proposedDecisions&&'Accept '+AtlantaUX.count(proposedDecisions,'decision')+' that the AI proposed',recheckDecisions&&'Check '+AtlantaUX.count(recheckDecisions,'accepted decision')+' again after a change'].filter(Boolean).join(' · '),'Review decisions',async()=>toOutcomes());
 const tasks=AtlantaTasks.meetingGroups(minutes.tasks||[]).map(group=>group.task).filter(t=>!d.items?.[t.item_id]?.dismissed&&t.status!=='done'&&!t.link&&(!t.owner||!t.due_date)).length;
 if(tasks&&state.settings?.meeting_task_ai)add('info','Give an owner and a due date to '+tasks+(tasks===1?' task':' tasks'),'Add owners and dates',async()=>toOutcomes());
 // Each meeting type asks its own review questions, for example to confirm the hypotheses of an incident.
 for(const section of meetingType(d).sections){if(!section.attention)continue;const count=(minutes[section.key]||[]).filter(m=>m.review!=='verified').length;
  if(count)add('info',section.attention[count===1?0:1].replace('{n}',count),'Open notes',async()=>{switchTab('notes');$('notes-panel').scrollIntoView({block:'start'});});}
 box.hidden=false;
 const head=el('div','attention-head');head.append(el('strong','',items.length?'Needs attention · '+items.length:'No outstanding flags'));
 if(!items.length){
  head.append(el('span','hint',d.minutes?'No automatic checks are flagged. Review AI statements against their source.':'Generate notes to collect decisions and tasks.'));
  if(d.project_id||isTeamSeries(d.series_id)){const next=actionBtn('secondary small-action','Prepare the next meeting',()=>openPrepare(d.project_id,d.series_id||''));head.append(next);}
 }
 box.append(head,...items);box.classList.toggle('done',!items.length);
}
function renderSpeakerReview(busy) {
 const target=$('speaker-review');target.replaceChildren();$('speaker-review-count').textContent=AtlantaUX.count(new Set(detail.transcript.map(s=>s.speaker).filter(Boolean)).size,'participant');
 const hasAudio=detail.files.includes('recording.wav'), names=[...new Set(detail.transcript.map(s=>s.speaker).filter(Boolean))];
 if(!detail.transcript.length)return;
 target.append(el('h3','','Participants · after recording'));
 const runtime=state.diarization||{}, meta=detail.transcript_metadata?.speaker_alignment;
 const description=el('p','hint',detail.diarization_error?'Speaker separation could not finish · '+detail.diarization_error:
  meta?'Aligned using '+meta.method+'. Speaker boundaries are estimates; listen and confirm names.':
  'Separate voices after the meeting, then listen to a sample and name each speaker. Names are not inferred from the participant list.');target.append(description);
 if(hasAudio&&!runtime.available)target.append(el('p','notice warning',runtime.message||'Speaker model is not installed in this build.'));
 if(hasAudio){const identify=btn('secondary','Identify speakers after recording');
  identify.disabled=busy||!runtime.available||names.some(n=>!/^SPEAKER[ _-]?\d+$/i.test(n));
  identify.title=names.some(n=>!/^SPEAKER[ _-]?\d+$/i.test(n))?'Confirmed participant names are kept; speaker separation will not overwrite them.':'';
  identify.onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;await api('/api/meetings/'+detail.id+'/process',{action:'speakers'});await openMeeting(detail.id,true);});target.append(identify);}
 if(!names.length){target.append(el('p','hint',hasAudio?'No speaker labels yet. The transcript remains available.':'Speaker separation needs recorded audio. You can add labels manually.'));return;}
 for(const name of names){
  const sample=detail.transcript.find(s=>s.speaker===name), row=el('div','input-row speaker-review-row'), label=el('strong','',participantLabel(name)), listen=listenButton(detail.id,sample.start,{label:'Listen from '+time(sample.start),className:'quiet'});
  const apply=async value=>{if(dirtyTranscript||dirtyNotes||itemEditing){error('Save other corrections before naming speakers.');return false;}
   detail=await api('/api/meetings/'+detail.id+'/edit',{speaker_name:{speaker:name,name:value,revision:detail.transcript_revision}});speakerNaming=false;lastFingerprint=JSON.stringify(detail);state=await api('/api/state');renderState();renderDetail();return true;};
  row.append(label,listen,thisIs(name,busy,apply));target.append(row);
  // A voice suggestion is only a hint: listen first, and nothing changes until a person applies it.
  const voice=detail.voice_suggestions?.[name];
  if(voice){const hint=el('p','hint voice-hint','Sounds like '+voice.name+' from '+AtlantaUX.count(voice.meetings,'earlier meeting')+' · similarity '+voice.similarity.toFixed(2)+' '),use=el('button','secondary small-action','Use '+voice.name);
   use.type='button';use.disabled=busy;use.onclick=()=>perform(async()=>{if(await apply(voice.name))toast('Speaker name applied to this meeting');});hint.append(use);target.append(hint);}
 }
}
// The person that a speaker name belongs to: the same name or one of the person's other names.
function personFor(name) { const key=(name||'').trim().toLocaleLowerCase();if(!key||/^SPEAKER[ _-]?\d+$/i.test(key))return null;const matches=(state.people||[]).filter(p=>[p.name,...p.aliases].some(n=>n.toLocaleLowerCase()===key));return matches.length===1?matches[0]:null; }
// "This is …" links a speaker of this meeting to a person. A numbered speaker takes the person's name;
// changing a participant affects this meeting only. Global aliases are edited in People.
let pendingSpeaker=null;
function thisIs(name,busy,apply) {
 const linked=personFor(name), generic=/^SPEAKER[ _-]?\d+$/i.test(name), select=el('select','this-is');
 select.setAttribute('aria-label','Link '+participantLabel(name)+' to a person'); select.disabled=busy; select.title=linked?'Linked to '+linked.name+'. Choose another person to change it.':'Choose the person who speaks here';
 select.append(option(linked?'✓ '+linked.name:'This is…',''),...(state.people||[]).filter(p=>p!==linked).map(p=>option(p.name,p.id)),option('＋ New person…','__new__'));
 select.onchange=()=>perform(async()=>{
  const value=select.value; select.value='';
  if(value==='__new__'){await openPerson(null);if(!generic)$('person-name').value=name;$('person-name').focus();pendingSpeaker={meeting:detail.id,name,generic,apply};return;}
  const person=(state.people||[]).find(p=>p.id===value); if(!person) return;
  if(await apply(person.name))toast('Participant linked to '+person.name+' in this meeting');
 });
 return select;
}
function renderVoiceStatus(){
 const voice=state.voices||{},available=state.diarization?.available;
 $('voice-status').textContent=!available?'Voice learning needs the speaker model, which this build does not include.':voice.running?'Learning voices · '+voice.done+' of '+AtlantaUX.count(voice.total,'meeting'):voice.total?'Learned voices from '+AtlantaUX.count(voice.done-voice.failed,'meeting')+(voice.failed?' · '+voice.failed+' failed, see backend.log':''):'';
 $('learn-voices').disabled=!available||voice.running;
}
function renderSpeakerSettings() {
 renderVoiceStatus();
 const notice=$('people-migration'),report=state.people_migration||{};
 notice.hidden=!report.error&&!report.unresolved?.length;
 notice.textContent=report.error||((report.unresolved||[]).length?'These old participant names need review: '+report.unresolved.join(', ')+'. Review their People profiles and choose the person in each meeting.':'');
}
// People: one real person behind names, task owners and a GitHub account. Confirmed by a person only.
// The row shows the one most useful identity: the GitHub account, else a second name, else an email. The profile shows the rest.
function personIdentity(person){
 const github=person.github?'@'+person.github.login+(person.github.id?'':' · not checked'):'',aliases=person.aliases||[],emails=person.emails||[];
 const first=github||(aliases[0]?'Also '+aliases[0]:'')||emails[0]||'',more=(github?aliases.length+emails.length:aliases.length?aliases.length-1+emails.length:Math.max(0,emails.length-1));
 return first+(more?' · +'+more:'');
}
function renderPeople(){
 const list=$('people-list');list.replaceChildren();
 for(const person of state.people||[]){
  const row=btn('person-row');row.append(avatar(person.name),el('strong','',person.name),
   el('span','hint',personIdentity(person)));
  row.onclick=()=>perform(()=>openPerson(person.id));list.append(row);
 }
 if(!(state.people||[]).length)list.append(el('p','hint','No people yet. Add a person here or name a participant in a meeting. The same profile is used for tasks and connected sources.'));
}
let personEditing=null,personGitHub=null,personSequence=0;
const splitList=value=>value.split(',').map(x=>x.trim()).filter(Boolean);
async function openPerson(id){
 const sequence=++personSequence;
 if(id)pendingSpeaker=null;
 const person=id?(state.people||[]).find(p=>p.id===id):null;personEditing=person;personGitHub=person?.github||null;
 $('person-title').textContent=person?person.name:'New person';$('person-error').hidden=true;
 $('person-name').value=person?.name||'';$('person-aliases').value=(person?.aliases||[]).join(', ');$('person-emails').value=(person?.emails||[]).join(', ');
 $('person-github').value=person?.github?.login||'';$('person-notes').value=person?.notes||'';$('person-delete').hidden=!person;
 $('person-github-status').textContent=person?.github?(person.github.id?'GitHub ID '+person.github.id+' · a renamed account stays this person':'Not checked on GitHub yet'):'';
 renderPersonIdentities(person);$('person-profile').replaceChildren();
 if(!$('person-dialog').open)$('person-dialog').showModal();
 if(person){const profile=await api('/api/people/profile?id='+person.id);if(sequence===personSequence&&$('person-dialog').open&&personEditing?.id===person.id)renderProfile(profile);}
}
function renderProfile(profile){
 const box=$('person-profile');box.replaceChildren(el('h3','','What '+profile.person.name+' said and took on'));
 if(profile.voice_samples?.length)box.append(el('p','hint','Voice profile · samples from '+AtlantaUX.count(profile.voice_samples.length,'meeting')+' on this Mac. Matching only suggests a person; you confirm it.'));
 box.append(el('p','hint',profile.statements+(profile.statements===1?' statement':' statements')+' in '+profile.meetings+(profile.meetings===1?' meeting':' meetings')+', from transcripts where a speaker has one of the names above.'));
 const list=(title,rows,render,empty)=>{const section=el('section','profile-section');section.append(el('h4','',title));if(!rows.length)section.append(el('p','hint',empty));for(const row of rows)section.append(render(row));box.append(section);};
 renderChannelProfile(profile);
 list('Commitments',profile.commitments,task=>el('p','profile-row',task.text+(task.due_date?' · due '+date(task.due_date):'')+(task.status==='done'?' · done':'')),'No task with an owner that a person confirmed.');
 if(profile.shared?.length)list('Also working on (shared tasks)',profile.shared,task=>el('p','profile-row',task.text+(task.due_date?' · due '+date(task.due_date):'')+(task.status==='done'?' · done':'')),'');
 if(profile.suggested.length)list('Suggested by the AI, not confirmed',profile.suggested,task=>el('p','profile-row muted',task.text),'');
 list('Recent statements',profile.said.slice(0,10),row=>{const line=el('div','profile-said');line.append(listenButton(row.meeting_id,row.start,{label:'',className:'chip-listen'}),el('span','',row.text),el('small','hint',row.meeting_title));return line;},'No transcript uses these names yet.');
 if(profile.person.github)list('Assigned on GitHub (cached)',profile.github,item=>el('p','profile-row',item.repository+' #'+item.number+' · '+item.title+' · '+item.state),'Nothing in the GitHub cache. Sync the GitHub tab to see assigned issues.');
}
$('learn-voices').onclick=()=>perform(async()=>{const job=await api('/api/voices/learn',{});state.voices=job;renderSpeakerSettings();toast(job.total?'Learning voices from '+AtlantaUX.count(job.total,'meeting'):'Every saved meeting already has voice prints');});
$('add-person').onclick=()=>perform(()=>openPerson(null));
$('person-close').onclick=()=>$('person-dialog').close();
$('person-dialog').addEventListener('close',()=>{++personSequence;pendingSpeaker=null;});
$('person-github').oninput=()=>{personGitHub=null;$('person-github-status').textContent=$('person-github').value.trim()?'Check the username on GitHub to keep its stable ID.':'';};
$('person-github-check').onclick=()=>perform(async()=>{
 const login=$('person-github').value.trim().replace(/^@/,''),sequence=personSequence;if(!login)return;
 const current=()=>sequence===personSequence&&$('person-dialog').open&&$('person-github').value.trim().replace(/^@/,'')===login;
 try{const found=await api('/api/github/user',{login});if(!current())return;personGitHub=found;$('person-github').value=found.login;$('person-github-status').textContent='✓ @'+found.login+' · GitHub ID '+found.id;}
 catch(e){if(current())$('person-github-status').textContent='Could not check: '+e.message+' The username is saved without an ID.';}
});
$('person-form').onsubmit=event=>{event.preventDefault();return perform(async()=>{
 const login=$('person-github').value.trim().replace(/^@/,'');
 const github=login?(personGitHub&&personGitHub.login.toLowerCase()===login.toLowerCase()?personGitHub:{login,id:null}):null;
 try{const result=await api('/api/people/save',{id:personEditing?.id,revision:personEditing?.revision,name:$('person-name').value,aliases:splitList($('person-aliases').value),emails:splitList($('person-emails').value),github,notes:$('person-notes').value});
  // A person created from "This is …" is linked to that speaker at once.
  const link=pendingSpeaker;pendingSpeaker=null;
  state.people=result.people;state.speakers=result.speakers||state.speakers;renderPeople();syncSpeakers();$('person-dialog').close();toast('Saved '+result.person.name);
  if(link&&!personEditing&&detail?.id===link.meeting){if(link.generic||!personFor(link.name)){if(await link.apply(result.person.name))toast(link.name+' is '+result.person.name+' in this meeting');}else renderDetail();}}
 catch(e){showError($('person-error'),e.message);}});};
// What points to the person, before the question (2026-12-17). The names stay as text; only the links go.
function personImpactText(name,impact){
 const many=(n,one)=>AtlantaUX.count(n,one),lines=[impact.owned&&many(impact.owned,'open task')+' owned'+(impact.passed_on?' ('+impact.passed_on+' shared: the next person becomes the owner)':''),impact.shared&&many(impact.shared,'open task')+' shared with others',impact.waiting&&many(impact.waiting,'open task')+' waiting on '+name,impact.projects&&many(impact.projects,'project')+' owned'].filter(Boolean);
 return 'Delete '+name+'?\n\nMeetings and speaker names stay. Tasks stay too, with the name as text and without the link to the person.'+(lines.length?'\n\n'+lines.map(line=>'• '+line).join('\n'):'');
}
$('person-delete').onclick=()=>perform(async()=>{if(!personEditing)return;const impact=await api('/api/people/impact?id='+personEditing.id);if(!(await ask(personImpactText(personEditing.name,impact),{ok:'Delete',danger:true})))return;
 const result=await api('/api/people/delete',{id:personEditing.id,revision:personEditing.revision});state.people=result.people;state.speakers=result.speakers||state.speakers;renderPeople();syncSpeakers();$('person-dialog').close();});

async function readApiResponse(response){
 const text=await response.text();let data;
 const sessionMessage='Your Atlanta session is no longer valid. Open Atlanta again using its launcher. Your saved work is kept.';
 const fail=message=>{const failure=new Error(message);failure.status=response.status;throw failure;};
 try{data=JSON.parse(text);}catch{
  if(response.status===401||response.status===403)fail(sessionMessage);
  fail(response.ok?'The local server returned an unreadable response. Try again.':'The local server could not complete the request (HTTP '+response.status+'). Try again.');
 }
 if(!response.ok){if(response.status===403&&/Invalid app session or origin|Open the app using its launcher/i.test(data?.error||''))fail(sessionMessage);fail(typeof data?.error==='string'?data.error:'Request failed (HTTP '+response.status+')');}
 return data;
}
async function api(path,body) {
 // A save outside perform() (a select, a checkbox) also shows that it runs.
 if(body!==undefined)beginActivity('Saving');
 // Only a save that the server accepted counts for the check mark. A refused save counts as a failure,
 // also when the caller catches the error and shows it in a form.
 let ok=false;
 try{
  // The update from After the daily asks the same question as the task editor (2026-11-23).
  const daily=/^\/api\/daily\/[^/]+\/review$/.test(path)&&body?.action==='update';
  if(body&&(daily||/^\/api\/items(?:\/[a-f0-9]{1,64}|\/bulk)$/.test(path))&&(body.changes?.workflow_state==='done'||body.changes?.status==='done')){
   // Only the parents that still have an open subtask matter; the whole item list would be megabytes for one count.
   // The same answer names the tasks that wait for acceptance, read from the store (2026-12-16), not from the page.
   const ids=[...new Set(body.items?.map(t=>t.id)||[daily?body.task_id:path.split('/').at(-1)])],check=await api('/api/items/open-subtasks?ids='+ids.join(',')),open=body.confirm_subtasks?[]:check.parents||[];
   const left=check.unfinished??open.length;
   if(open.length){if(left&&!(await ask(AtlantaUX.count(left,'unfinished subtask')+' will stay open. Mark the main '+(open.length===1?'task':'tasks')+' done anyway?',{ok:open.length===1?'Mark main task done':'Mark main tasks done',cancel:'Keep editing'})))throw Object.assign(new Error('Main task completion cancelled'),{cancelled:true});body={...body,confirm_subtasks:true};}
   // Review acceptance on every path (2026-12-16): the card, the editor, the bulk bar and a daily ask the same question.
   if(body.changes?.workflow_state==='done')body=await acceptReview(body,check.review||[]);
  }
  const response=await fetch(path, body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await readApiResponse(response);ok=true;
  // A correction of a term in a task or decision offers that term for the vocabulary.
  if(data&&Array.isArray(data.vocabulary_suggestions)&&data.vocabulary_suggestions.length)offerVocabulary(data.vocabulary_suggestions);
  return data;
 }finally{if(body!==undefined){if(ok)actionWrites++;else actionFailures++;endActivity();}}
}
// The desktop window (WKWebView) ignores target=_blank links. The backend opens them in the default browser.
document.addEventListener('click',event=>{
 const link=event.target.closest?.('a[target="_blank"]');
 if(!link||event.defaultPrevented||event.button!==0||!link.href.startsWith('https://'))return;
 event.preventDefault();perform(()=>api('/api/open-external',{url:link.href}));
});
// A pressed control shows that its action runs, and a saved change shows a check mark.
// The capture listener runs before the control's own handler, so perform() sees the control.
let actionTrigger=null,actionWrites=0,actionFailures=0,runningActions=0,activityTimer=null;
const busyTriggers=new WeakSet(),BUSY_DELAY=250,DONE_TIME=1500;
for(const type of ['click','change','submit'])document.addEventListener(type,event=>{
 const node=type==='submit'?event.submitter||event.target.querySelector?.('[type=submit]'):event.target.closest?.('button,select,input');
 actionTrigger=node||null;setTimeout(()=>{if(actionTrigger===node)actionTrigger=null;});
},true);
let activityLabel='';
// The name of a pressed control, in its own words, for the activity status.
function actionLabel(trigger){
 if(!trigger)return '';
 const text=String((trigger.matches('button,[type=submit]')&&trigger.textContent)||'').replace(/\s+/g,' ').replace(/[✓…]/g,'').trim();
 return (text||trigger.getAttribute?.('aria-label')||trigger.title||'').slice(0,60);
}
// One status line: an action that a person started wins; otherwise a background job of a meeting shows.
let foregroundShown=false,backgroundJob=null;
function paintActivity(){
 const status=$('activity-status'),text=foregroundShown?(activityLabel||'Working')+' · in progress…':backgroundJob?backgroundJob.text:'';
 $('activity-status-text').textContent=text;status.hidden=!text;status.classList?.toggle('background',!foregroundShown&&!!backgroundJob);status.classList?.toggle('failed',!foregroundShown&&backgroundJob?.tone==='failed');
 status.title=!foregroundShown&&backgroundJob?'Show the background jobs':'';
 try{if(text){if(status.showPopover&&!status.matches(':popover-open'))status.showPopover();}else if(status.hidePopover&&status.matches(':popover-open'))status.hidePopover();}catch{}
}
// A dialog that opens later covers the status line in the top layer. Showing the popover again puts it above the dialog.
function raiseActivity(){const status=$('activity-status');try{if(status.matches(':popover-open')){status.hidePopover();status.showPopover();}}catch{}}
function showActivity(){activityTimer=null;if(!runningActions)return;$('activity').hidden=false;foregroundShown=true;paintActivity();}
function beginActivity(label){
 if(!runningActions)activityLabel=label||'';else if(label&&!activityLabel)activityLabel=label;
 runningActions++;if(!activityTimer&&$('activity').hidden)activityTimer=setTimeout(showActivity,BUSY_DELAY);
}
function endActivity(){
 runningActions--;if(runningActions)return;
 clearTimeout(activityTimer);activityTimer=null;$('activity').hidden=true;activityLabel='';foregroundShown=false;paintActivity();
}
// A long step inside an action names itself, for example "Importing transcript".
function activityStep(label){activityLabel=label;if(foregroundShown)paintActivity();}
// Processing after a recording or an import runs on the server: its current step and the meeting show here.
if(typeof document.getElementById==='function'&&document.getElementById('activity-status'))document.getElementById('activity-status').addEventListener('click',()=>{if(!foregroundShown&&backgroundJob)perform(backgroundJob.open);});
// Background jobs come from one registry on the server (/api/jobs): meetings, 1:1 AI and GitHub, the prompt test,
// email AI and repository reports. It is the single source of their state: queued, running, completed, failed, cancelled.
// The status line sums them up; a click opens the list. A failure stays there until it is dismissed.
let jobsData={jobs:[],summary:{}},jobsTimer=null,jobsLoading=null;
function refreshJobs(){
 if(jobsLoading)return jobsLoading;
 jobsLoading=(async()=>{
  try{jobsData=await api('/api/jobs');}catch{}finally{jobsLoading=null;}
  renderBackgroundActivity();clearTimeout(jobsTimer);jobsTimer=null;
  if(jobsData.summary?.running||jobsData.summary?.queued)jobsTimer=setTimeout(refreshJobs,2000);
 })();return jobsLoading;
}
function backgroundJobText(job){return job.label+(job.phase&&!job.label.includes(job.phase)&&!['running','queued'].includes(job.phase.toLowerCase())?' · '+job.phase:'')+(job.progress&&job.progress.total>1?' · '+job.progress.done+' of '+job.progress.total:'');}
function jobsSummary(){
 const sum=jobsData.summary||{},active=(sum.running||0)+(sum.queued||0),failed=sum.failed||0,list=jobsData.jobs||[];
 if(!active&&!failed)return null;
 // One running job and no failure: its own words. Otherwise the counts; a failure is never hidden by a success.
 if(active===1&&!failed)return {text:backgroundJobText(list.find(j=>['running','queued'].includes(j.state))),tone:'running'};
 return {text:[active&&AtlantaUX.count(active,'job')+' running',failed&&AtlantaUX.count(failed,'job')+' failed'].filter(Boolean).join(' · '),tone:failed?'failed':'running'};
}
function renderBackgroundActivity(){
 const summary=jobsSummary();
 backgroundJob=summary?{text:summary.text,tone:summary.tone,open:()=>toggleJobsPanel(true)}:null;
 paintActivity();if($('jobs-panel')?.matches?.(':popover-open'))renderJobsPanel();
}
function openJob(job){
 const t=job.target||{};toggleJobsPanel(false);
 if(t.view==='meeting')return openMeeting(t.id);
 if(t.view==='team')return openTeamReview(t.id);
 if(t.view==='settings'){if(!$('settings-dialog').open)openSettings(t.id);showSettingsTab(t.id);return;}
 if(t.view==='work'){workTab=t.id==='github-reports'?'github':t.id;return $('open-tasks').onclick().then(()=>{if(t.id==='github-reports'){showGitHubSection('reports');return loadRepoReports();}});}
}
const JOB_STATES={queued:'Queued',running:'Running',completed:'Completed',failed:'Failed',cancelled:'Cancelled'};
function renderJobsPanel(){
 const panel=$('jobs-panel');panel.replaceChildren(el('h2','','Background jobs'));
 const jobs=jobsData.jobs||[];if(!jobs.length){panel.append(el('p','hint','No background jobs.'));return;}
 for(const job of jobs){
  const row=el('div','job-row job-'+job.state),head=el('div','job-head');
  head.append(el('span','job-state',JOB_STATES[job.state]||job.state),el('strong','',job.label));row.append(head);
  const phase=job.phase&&!job.label.includes(job.phase)&&job.phase.toLowerCase()!==job.state?job.phase:'';if(phase||job.progress)row.append(el('p','hint',[phase,job.progress&&job.progress.total>1&&job.progress.done+' of '+job.progress.total].filter(Boolean).join(' · ')));
  if(job.error)row.append(el('p','error',job.error));
  const actions=el('div','action-group');actions.append(actionBtn('quiet small-action','Open',()=>openJob(job)));
  if(['failed','completed','cancelled'].includes(job.state))actions.append(actionBtn('quiet small-action','Dismiss',async()=>{jobsData=await api('/api/jobs/dismiss',{id:job.id});renderBackgroundActivity();}));
  row.append(actions);panel.append(row);
 }
}
function toggleJobsPanel(open){
 const panel=$('jobs-panel');if(!panel?.showPopover)return;
 try{if(open&&!panel.matches(':popover-open')){renderJobsPanel();panel.showPopover();panel.focus({preventScroll:true});}else if(!open&&panel.matches(':popover-open'))panel.hidePopover();}catch{}
}
// The jobs list is a dialog: it takes the focus while it is open and gives it back to the pill when it closes (2026-12-07).
if(typeof document.getElementById==='function'&&document.getElementById('jobs-panel'))document.getElementById('jobs-panel').addEventListener('toggle',event=>{if(event.newState)return;const pill=document.getElementById('activity-status');if(pill&&!pill.hidden&&(document.activeElement===document.body||event.target.contains?.(document.activeElement)))pill.focus({preventScroll:true});});
async function perform(fn) {
 // Nested and later calls do not take the control of the first press.
 const trigger=actionTrigger;actionTrigger=null;
 const button=trigger?.matches('button,[type=submit]')?trigger:null;
 // A second press of the same button waits for the first action. Selects and checkboxes always apply.
 if(button&&busyTriggers.has(button))return;
 if(trigger)busyTriggers.add(trigger);
 const writes=actionWrites,failures=actionFailures;let failed=false;
 beginActivity(actionLabel(trigger));
 const busy=trigger&&setTimeout(()=>{trigger.classList.add('is-busy');trigger.setAttribute('aria-busy','true');},BUSY_DELAY);
 clearError();
 try { await fn(); } catch(e) { failed=true; if(!e.cancelled)error(e.message); }
 finally {
  endActivity();
  if(trigger){clearTimeout(busy);busyTriggers.delete(trigger);trigger.classList.remove('is-busy');trigger.removeAttribute('aria-busy');}
  // A button that saved or started something confirms it in place, also when the action was fast.
  if(button&&!failed&&actionFailures===failures&&actionWrites!==writes&&button.isConnected&&button.getClientRects().length){
   button.classList.add('is-done');setTimeout(()=>button.classList.remove('is-done'),DONE_TIME);
  }
 }
}
function hasEdits() { return dirtyTranscript || dirtyNotes || itemEditing || speakerNaming || editorDirty.has(); }
// What a person would lose, in their words, so the question says what it is about.
const EDITOR_NAMES={'weekly-review':'weekly priorities','task-draft':'task draft','task-panel':'task changes','meeting-review':'review edit','inline-edit':'note edit',
 'team-review':'1:1 review edit','team-notes':'conversation notes','team-agreements':'actions and goals','team-previous':'states of the last 1:1','team-context':'private preparation context','team-conversation':'conversation date','type-prompt':'meeting-type instructions','ai-prompts':'AI instructions','turn-speaker':'speaker change',
 'capture-setup':'meeting name','import-text':'pasted transcript','marker-note':'marker note'};
function unsavedNames(){
 const names=[dirtyTranscript&&'transcript corrections',dirtyNotes&&'notes changes',itemEditing&&'task changes',speakerNaming&&'speaker name',
  ...editorDirty.keys().map(key=>key.startsWith('dialog:')?'changes in the open window':EDITOR_NAMES[key]||'changes')];
 return [...new Set(names.filter(Boolean))];
}
// The desktop window (WKWebView) does not show confirm() or prompt(): they return "no" at once. This dialog works everywhere.
let askQueue=Promise.resolve();
// With extra, a third button answers 'extra'.
function ask(message,{ok='OK',cancel='Cancel',danger=false,value=null,extra=null,multiline=false,label=null}={}) {
 const open=()=>new Promise(resolve=>{
  const dialog=$('ask-dialog'), input=$('ask-input');
  $('ask-message').textContent=message; $('ask-ok').textContent=ok; $('ask-cancel').textContent=cancel; $('ask-ok').className=danger?'danger':'primary';
  $('ask-extra').hidden=!extra; $('ask-extra').textContent=extra||'';
  // A dangerous question carries its own tone (2026-12-18, Stitch): a red edge, so it never looks like a plain OK.
  dialog.classList?.toggle('ask-danger',danger);dialog.classList?.toggle('ask-multiline',multiline);input.rows=multiline?7:1;input.maxLength=multiline?10000:160;input.setAttribute?.('aria-label',label||(multiline?'Answer':'Name'));
  input.hidden=value===null; input.value=value??''; dialog.returnValue='';
  dialog.onclose=()=>{ if(extra&&dialog.returnValue==='extra'){resolve('extra');return;} const yes=dialog.returnValue==='ok'; resolve(value===null?yes:yes?input.value:null); };
  dialog.showModal(); if(value===null) $(danger?'ask-cancel':'ask-ok').focus(); else { input.focus(); input.select(); }
 });
 const answer=askQueue.then(open,open);askQueue=answer.then(()=>{},()=>{});return answer;
}
$('ask-input').onkeydown=event=>{if(event.key==='Enter'&&$('ask-input').rows===1){event.preventDefault();$('ask-dialog').close('ok');}};
let taskDraftPending=false,taskEvidenceTarget=null,taskPanelSequence=0;
function renderTaskEvidenceContext(){const box=$('task-evidence-context');box.replaceChildren();box.hidden=!taskEvidenceTarget;if(!taskEvidenceTarget)return;box.append(el('strong','','Link evidence to: '+taskEvidenceTarget.text.slice(0,160)),el('p','hint','Select a transcript passage or open a source and choose Suggest a task. The editor will link it to this task.'));const cancel=btn('quiet','Cancel linking');cancel.onclick=()=>{taskEvidenceTarget=null;renderTaskEvidenceContext();};box.append(cancel);}
let taskModelLoading=null;
function ensureTaskModel(){
 if(typeof AtlantaTasks!=='undefined')return Promise.resolve();
 if(!taskModelLoading){
  // A failed asset request should be recoverable without giving up an open source or draft.
  taskModelLoading=new Promise((resolve,reject)=>{
   const script=el('script');script.src='/task-model.js';
   const finish=()=>{script.remove();if(typeof AtlantaTasks==='undefined')reject(new Error('Task controls could not load. Try again.'));else resolve();};
   script.onload=script.onerror=finish;
   document.head.append(script);
  }).finally(()=>{taskModelLoading=null;});
 }
 return taskModelLoading;
}
async function suggestTask(button,source){
 if(taskDraftPending){toast('Finish the current task draft first');return;}
 if(taskEvidenceTarget&&source.provider!=='manual')source={...source,link_only:true,capture_target:taskEvidenceTarget.id};
 taskDraftPending=true;button.disabled=true;
 // One task dialog for every source (2026-11-14): the draft opens in the same editor as a manual task.
 // The action ends when the dialog opens (2026-11-22): the dialog shows its own progress, and the page must not
 // show "Suggest a task · in progress" while the person reads and edits. The source stays locked until it closes.
 let opened=null;const release=()=>{taskDraftPending=false;button.disabled=false;};
 try{await ensureTaskModel();itemsData=await api('/api/items?light=1');const preview=await api('/api/task-draft/preview',source);opened=openManualTask(null,{source,sourcePreview:preview});}
 finally{if(opened)opened.catch(e=>error(e.message)).finally(release);else release();}
}
// Improve with AI returns a sharper card as a suggestion; the person reviews it before saving — nothing is written (2026-11-14).
// The fields stay editable while the AI works: a card the person changed meanwhile is replaced only after a confirmation.
async function improveWithAI(read,context,apply,button,alive){
 const before=read(),source={provider:'task_edit',id:crypto.randomUUID().replaceAll('-',''),...before,context};
 const preview=await api('/api/task-draft/preview',source);
 if(preview.ai_available===false)throw new Error(preview.ai_unavailable_reason);
 if(!(await ask('Send the current card to '+preview.target.local_ai_model+' at '+preview.target.local_ai_base_url+'? '+preview.characters+' characters. The result is a suggestion you review before saving.',{ok:'Improve with AI'})))return;
 button.disabled=true;const label=button.textContent;
 const job=await api('/api/task-draft/start',{...source,preview_token:preview.preview_token,approved:true});
 // A job that did not finish is cancelled, also after a failed status request: it holds the processing slot.
 let open=true;const stop=()=>{if(open){open=false;api('/api/task-draft/cancel',{id:job.id}).catch(()=>{});}};
 try{
  for(;;){await new Promise(r=>setTimeout(r,700));if(!alive())return stop();
   const status=await api('/api/task-draft/status?id='+encodeURIComponent(job.id));if(!alive())return stop();
   if(status.running){button.textContent=status.status+'…';continue;}
   open=false;
   if(status.error)throw new Error(status.error);
   if(status.text){if(JSON.stringify(read())!==JSON.stringify(before)&&!(await ask('You changed the card while the AI worked. Replace your changes with the suggestion?',{ok:'Use the suggestion'})))return;
    if(!alive())return;apply(status);toast('Suggestion applied · review it before saving');}
   break;}
 }catch(e){stop();throw e;}finally{button.disabled=false;button.textContent=label;}
}
// A new task is never hidden: My Work clears the filters that hide it, then scrolls to it.
function revealTask(id){
 if(view!=='tasks'||itemKind!=='task'||!itemsData)return;
 const item=itemsData.items.find(i=>i.id===id);if(!item||item.acceptance_state==='proposed')return;
 if(!taskVisibleRows.some(i=>i.id===id)){resetTaskFilters({all:true});toast('Filters cleared to show the new task');}
 const row=[...$('task-list').querySelectorAll('[data-item-id]')].find(node=>node.dataset.itemId===id);if(!row)return;
 row.scrollIntoView({block:'center'});row.classList.add('just-created');setTimeout(()=>row.classList.remove('just-created'),2500);
}
// One offer at a time: "Add linkin.eu (heard as Link in Elo) to the vocabulary?" Nothing changes without Add.
// The offer has its own box, so the toast of the save does not hide it.
let vocabularyOffers=[];
function offerVocabulary(rows){
 for(const r of rows)if(!vocabularyOffers.some(o=>o.term===r.term&&o.variant===r.variant))vocabularyOffers.push(r);
 let box=document.getElementById('vocabulary-offer');
 if(box&&!box.hidden)return;
 if(!box){box=el('div','vocabulary-offer');box.id='vocabulary-offer';box.setAttribute('role','status');document.body.append(box);}
 const row=vocabularyOffers[0];if(!row){box.hidden=true;return;}
 const add=el('button','primary small-action','Add to vocabulary'),skip=el('button','secondary small-action','Not now');add.type=skip.type='button';
 const next=()=>{vocabularyOffers.shift();box.hidden=true;offerVocabulary([]);};
 add.onclick=()=>perform(async()=>{await api('/api/vocabulary/add',{term:row.term,variant:row.variant});next();toast('Added to the vocabulary. The next transcription uses it.');});
 skip.onclick=next;
 box.replaceChildren(el('span','','Add “'+row.term+'”'+(row.variant?' (heard as “'+row.variant+'”)':'')+' to the vocabulary?'),add,skip);box.hidden=false;
}
function showCreatedTask(id,linked=false){const box=$('toast');box.replaceChildren(document.createTextNode(linked?'Evidence linked. ':'Task created. '));const open=el('button','quiet','Open task');open.onclick=()=>perform(()=>openTaskPanel(id));box.append(open);box.hidden=false;setTimeout(()=>{if(box.contains(open))box.hidden=true;},15000);}
function contextProject(){if(view==='projects'){const key=$('workspace-project').value;return key&&key!=='__none__'?key:'';}return view==='detail'?detail?.project_id||'':$('record-project').value||'';}
async function askDate(message,initial){let current=AtlantaUX.display(initial);for(;;){const value=await ask(message,{ok:'Apply date',value:current,label:'Date'});if(value===null)return null;const iso=AtlantaUX.inputISO(value);if(iso)return iso;current=value;message='Enter a valid date as dd.mm.yyyy.';}}
async function leaveEdits() {
 if(editorDirty.keys().some(key=>key==='saving'||key.startsWith('dialog-save:'))){toast('Wait for the current save to finish');return false;}
 const edited=hasEdits();
 if(edited&&!(await ask('Leave without saving the '+unsavedNames().join(', ')+'?',{ok:'Leave without saving',cancel:'Stay'})))return false;
 // Navigation checks hasEdits() again after loading. Discard both the edits and
 // their flags now; typing after this point must still block a late response.
 if(dirtyTranscript&&detail&&transcriptBaseline)detail.transcript=structuredClone(transcriptBaseline);
 if(dirtyNotes&&detail&&notesBase)detail.minutes=structuredClone(notesBase);
 dirtyTranscript=dirtyNotes=false;transcriptEditing=notesEditing=false;
 transcriptBaseline=notesBase=null;speakerNaming=false;
 for(const key of editorDirty.keys())editorDirty.clear(key);
 teamDrafts={};
 if(itemEditing){setItemEditing(false);lastTasks='';}
 if(edited&&view==='detail'&&detail)renderDetail();
 editorHeartbeat();return true;
}
// The active recording stays in reach from every view: status, time, level, a microphone warning,
// Pause/Resume, Stop, and a way back to the live transcript.
function renderRecordingBar(){
 renderNextMeeting();
 const a=state?.active,bar=$('recording-bar');bar.hidden=!a||view==='recording';
 // The meeting tabs stick below the bar while a recording runs, so its height goes to CSS (2026-12-07).
 document.querySelector('main').style.setProperty('--bar-h',bar.hidden?'0px':bar.offsetHeight+'px');
 if(!a)return;
 const missing=a.microphone_status&&a.microphone_status!=='connected',enabled=['recording','paused'].includes(a.status);
 bar.classList.toggle('paused',a.status!=='recording');bar.classList.toggle('alert',!!missing);
 $('bar-title').textContent=a.title||'Recording';$('bar-status').textContent=statusNames[a.status]||a.status;
 $('bar-timer').textContent=time(a.duration);showLevel('bar-meter',a.level||0);
 const warning=missing?'Microphone unavailable · retrying':(a.warnings||[]).join(' ');$('bar-warning').hidden=!warning;$('bar-warning').textContent=warning;
 $('bar-pause').disabled=$('bar-stop').disabled=!enabled;$('bar-pause').textContent=a.status==='paused'?'▶ Resume':'Ⅱ Pause';
}
// Live meeting pill (2026-12-18, Spatial Dock): the next calendar meeting in the top bar on every page, from two hours
// before it starts until it ends, with Record. It reads the same 5-minute server cache as Today, so Google is asked no
// more often; nothing goes to AI. It hides while a recording runs, because the recording bar shows that, and on the
// pages that start one.
let upcomingEvents=null;
function setUpcoming(data){upcomingEvents=data?.enabled&&data.connected&&!data.error?data.events||[]:null;renderNextMeeting();}
async function refreshUpcoming(){try{setUpcoming(await api('/api/calendar/upcoming'));}catch{setUpcoming(null);}}
function nextMeeting(events,now){return (events||[]).find(event=>Date.parse(event.end)>now&&Date.parse(event.start)-now<=2*36e5)||null;}
function renderNextMeeting(){
 const box=$('next-meeting'),now=Date.now(),event=state?.active||['recording','setup'].includes(view)?null:nextMeeting(upcomingEvents,now);
 box.hidden=!event;if(!event)return;
 const minutes=Math.ceil((Date.parse(event.start)-now)/6e4);
 box.classList.toggle('live',minutes<=0);
 $('next-meeting-open').textContent=event.title;box.title=event.title+' · '+clockTime(event.start)+'–'+clockTime(event.end);
 $('next-meeting-when').textContent=minutes<=0?'now':minutes<60?'in '+minutes+' min':'at '+clockTime(event.start);
 $('next-meeting-record').onclick=()=>perform(()=>recordEvent(event));
}
$('next-meeting-open').onclick=()=>perform(openToday);
setInterval(renderNextMeeting,30000);setInterval(refreshUpcoming,300000);refreshUpcoming();
// Per-viewer conveniences: the last microphone and meeting type. Storage can be unavailable.
function stored(key){try{return localStorage.getItem(key)||'';}catch{return '';}}
function store(key,value){try{localStorage.setItem(key,value);}catch{}}
// Before Start: what the next recording needs, in plain words.
let readinessSignature='';
function renderReadiness(){
 if(!state)return;const r=state.readiness||{},online=document.querySelector('input[name=mode]:checked')?.value==='online',box=$('readiness');
 const chip=(ok,label,title)=>{const item=el('span','ready-chip '+(ok===true?'ok':ok===false?'bad':'wait'),label);if(title)item.title=title;return item;};
 const mic=$('microphone').selectedOptions[0]?.textContent;
 const items=[chip(!state.device_error&&!!state.devices.length&&!!$('microphone').value,state.device_error?'Microphone unavailable':state.devices.length?'Mic · '+mic:'No microphone')];
 if(online)items.push(chip(r.system_audio?null:false,r.system_audio?'System audio · macOS asks once':'System audio helper missing','Online meetings record all Mac audio. macOS asks for Screen & System Audio Recording permission on the first use.'));
 if(r.model)items.push(chip(r.model.ready?true:null,r.model.label));
 if(r.disk_free!==undefined){const gb=r.disk_free/1e9;items.push(chip(r.disk_hours>=4?true:r.disk_hours>=1?null:false,'Disk · '+(gb>=10?Math.round(gb):gb.toFixed(1))+' GB free',`About ${Math.floor(r.disk_hours)} hours of recording`));}
 // A state event every few seconds must not rewrite the live region when nothing changed.
 const signature=JSON.stringify([state.device_error,state.devices.length,mic,$('microphone').value,online,r.system_audio,r.model?.ready,r.model?.label,r.disk_free,r.disk_hours]);
 if(signature===readinessSignature)return;readinessSignature=signature;
 box.replaceChildren(...items);
}
// The choices under More options, in one line, so a closed section still shows what will happen.
function renderRecordMore(){
 const mode=document.querySelector('input[name=mode]:checked')?.value;
 const parts=[mode==='online'?'Online · Mac audio + mic':'In person',$('transcription-timing').value==='live'?'Live captions':'After recording'];
 const type=typeOf($('record-type').value),inherited=seriesType($('record-series').value);
 $('record-type-help').textContent=type.description+($('record-series').value&&type.id===inherited?' The default of this series.':'');
 $('record-series-summary').textContent=$('record-series').value?'Series: '+$('record-series').selectedOptions[0]?.textContent:'Series and preparation';
 if($('fallback-microphone').value)parts.push('Backup: '+$('fallback-microphone').value);
 parts.push($('processing-name').textContent);$('record-more-summary').textContent=parts.join(' · ');
}
// Library: one place for finding past conversations. Its views keep their own sections and loaders.
const LIBRARY_VIEWS=['conversations','calendar','find','analytics'];
// Calendar and Search & ask have their own sidebar entries (2026-12-19), so the Library tabs and Import stay with the other two.
const LIBRARY_TABS=['conversations','analytics'];
// Each view and tab has its own address: Back and Forward work, and a reload keeps the place.
let routing=false,meetingTab='transcript';
function currentRoute(){
 const q=new URLSearchParams();
 if(view==='detail'&&selected){q.set('meeting',selected);if(meetingTab!==defaultMeetingTab(detail))q.set('tab',meetingTab);}
 else if(view==='today')q.set('view','today');
 // New meeting has its own address, because the start page is Today (2026-12-14).
 else if(view==='setup')q.set('view','new');
 else if(view==='weekly'){q.set('view','weekly');if(weeklyWeek&&weeklyWeek!==weeklyData?.this_week)q.set('week',weeklyWeek);}
 else if(view==='tasks'){q.set('view','work');q.set('tab',workTab);if(questionPanelId)q.set('question',questionPanelId);if(workTab==='gmail'&&mailThread)q.set('source',mailThread);if(workTab==='chat'&&chatSpace)q.set('source',chatSpace);if(workTab==='github'){if(ghSection==='reports'){q.set('section','reports');if(repoReportId)q.set('report',repoReportId);}else if(ghItem)q.set('source',String(ghItem));}}
 else if(view==='projects'){q.set('view','projects');const project=$('workspace-project').value;if(project)q.set('project',project);if(workspaceSection!=='overview')q.set('section',workspaceSection);if(workspaceSection==='work'&&workspaceWorkKind)q.set('kind',workspaceWorkKind);}
 else if(view==='team'){q.set('view','team');if(teamHistoryPersonId)q.set('person',teamHistoryPersonId);if(teamReviewId)q.set('review',teamReviewId);else if(teamTab!=='attention')q.set('tab',teamTab);}
 else if(view==='prepare'){q.set('view','prepare');if(prepareScope.project)q.set('project',prepareScope.project);if(prepareScope.series)q.set('series',prepareScope.series);if(prepareScope.type)q.set('type',prepareScope.type);}
 else if(view==='importing')q.set('view','importing');
 else if(view==='calendar'){q.set('view','calendar');q.set('day',calendarDay);if($('calendar-project').value)q.set('project',$('calendar-project').value);}
 else if(LIBRARY_VIEWS.includes(view))q.set('view',view);
 const text=q.toString();return text?'/?'+text:'/';
}
// A new view adds a history step; a tab or filter inside the view only updates the address.
function syncRoute(replace=false){
 if(routing)return;const url=currentRoute();
 if(url!==location.pathname+location.search)history[replace?'replaceState':'pushState'](null,'',url);
}
async function applyRoute(){
 const q=new URLSearchParams(location.search),target=q.get('view'),meeting=q.get('meeting');
 routing=true;
 try{
  if(meeting&&/^[a-f0-9]{32}$/.test(meeting)){
   try{await openMeeting(meeting);}catch(e){if(e.status!==404)throw e;await openConversations();error('This meeting is no longer on this Mac. It may have been deleted.');return;}
   // No tab in the address means the meeting's own first tab, so a link and a reload open what a click opens.
   const tab=q.get('tab');if(view==='detail')switchTab(['review','daily','summary','outcomes','notes','team','analytics'].includes(tab)||tab==='transcript'?tab:defaultMeetingTab(detail));}
  else if(target==='work'){if(q.get('tab')==='suggested')await openTaskInbox();else{if(q.get('tab')==='sources')workTab=stored('last-source-tab')||'gmail';else if(WORK_PANELS[q.get('tab')])workTab=q.get('tab');else if(SOURCE_TABS.includes(workTab))workTab=stored('last-work-tab')||'task';await $('open-tasks').onclick();if(/^[a-f0-9]{16}$/.test(q.get('question')||''))await openQuestionPanel(q.get('question'));}const source=q.get('source');if(workTab==='gmail'&&source)await openMail(source);else if(workTab==='chat'&&source){chatSpace=source;await loadChat();}else if(workTab==='github'){if(q.get('section')==='reports'){showGitHubSection('reports');if(q.get('report'))await openRepoReport(q.get('report'));}else if(source&&/^\d+$/.test(source))await openGitHubItem(Number(source));}}
  else if(target==='projects'){
   const project=q.get('project')||'',select=$('workspace-project');
   if(project&&![...select.options].some(o=>o.value===project))select.append(option(project,project));select.value=project;
   // An old Project settings address opens the Overview, where the details and the setup now are (2026-12-20).
   workspaceSection=!q.get('section')||q.get('section')==='settings'?'overview':q.get('section');workspaceWorkKind=['task','decision','question'].includes(q.get('kind'))?q.get('kind'):'';await $('open-projects').onclick();
  }
  else if(target==='team'){const review=q.get('review');if(review&&/^[a-f0-9]{12}$/.test(review))await openTeamReview(review);else if(q.get('person'))await openTeamPerson(q.get('person'));else await openTeam(['reviews','members','attention','workload','increments'].includes(q.get('tab'))?q.get('tab'):'attention');}
  else if(target==='prepare')await perform(()=>openPrepare(q.get('project')||'',q.get('series')||'',q.get('type')||''));
  else if(target==='importing')await openImport();
  else if(target==='calendar')await openCalendar(q.get('day'),q.get('project')||'');
  else if(target==='find')await openFind();
  else if(target==='analytics')await $('open-analytics').onclick();
  else if(target==='conversations')await perform(openConversations);
  else if(target==='today')await perform(openToday);
  else if(target==='weekly')await perform(()=>openWeekly(/^\d{4}-\d{2}-\d{2}$/.test(q.get('week')||'')?q.get('week'):''));
  else if(target==='new'){if(view!=='setup'&&view!=='recording')await $('new-meeting').onclick();else syncPageHeader(view);}
  // Today is the start page (2026-12-14). A recording in progress keeps its own screen.
  else if(view!=='recording')await perform(openToday);
  // The first screen is shown without show(); its header joins the top bar like every other view.
  else syncPageHeader(view);
 }finally{routing=false;syncRoute(true);}
}
window.addEventListener('popstate',()=>perform(applyRoute));
function historyKeys(event){
 const typing=event.target.closest?.('input,textarea,select,[contenteditable]');
 if(typing||!(event.metaKey&&['[',']'].includes(event.key)||event.altKey&&['ArrowLeft','ArrowRight'].includes(event.key)))return;
 event.preventDefault();if(event.key==='['||event.key==='ArrowLeft')history.back();else history.forward();
}
document.addEventListener('keydown',historyKeys);
$('history-back').onclick=()=>history.back();$('history-forward').onclick=()=>history.forward();
// App-wide shortcuts in the macOS slots: Cmd+N new meeting, Cmd+, settings, Cmd+F find.
// Browsers keep Cmd+N for a new window, so there Cmd+Option+N is the form that reaches the page.
// Option changes event.key on macOS (Option+N is a dead key), so match the physical key.
function appKeys(event){
 if(event.ctrlKey||event.shiftKey||!event.metaKey||document.querySelector('dialog:modal'))return;
 if(event.code==='KeyN'){event.preventDefault();perform(()=>$('new-meeting').onclick());}
 else if(event.code==='Comma'&&!event.altKey){event.preventDefault();openSettings();}
 else if(event.code==='KeyF'&&!event.altKey){event.preventDefault();if(view==='find'){$('find-query').focus();$('find-query').select();}else perform(()=>openFind());}
 else if(event.code==='KeyK'&&!event.altKey){event.preventDefault();perform(openJump);}
 else if(event.code==='Backslash'&&!event.altKey){event.preventDefault();toggleRail();}
}
document.addEventListener('keydown',appKeys);
// The shortcuts are invisible otherwise: ? lists them, and Settings → Help links to the same window.
function openShortcuts(){const dialog=$('shortcuts-dialog');if(!dialog.open)dialog.showModal();}
$('shortcuts-close').onclick=()=>$('shortcuts-dialog').close();
$('shortcuts-open').onclick=openShortcuts;
document.addEventListener('keydown',event=>{if(event.key!=='?'||event.metaKey||event.ctrlKey||event.altKey||document.querySelector('dialog:modal')||event.target?.closest?.('input,textarea,select,[contenteditable]'))return;event.preventDefault();openShortcuts();});
// The app's WKWebView has no Safari token in its user agent; browsers do.
$('new-meeting').title=!/Safari\//.test(navigator.userAgent)?'New meeting (⌘N)':'New meeting (⌥⌘N)';
$('settings-open').title='Settings (⌘,)';
$('open-find').title='Search (⌘F)';
// Move the existing heading and action, preserving handlers and field identities.
let mountedPageHeader=null;
function syncPageHeader(which){
 if(mountedPageHeader?.view===which)return;
 if(mountedPageHeader){const {heading,home,action,actionHome}=mountedPageHeader;home.prepend(heading);if(action)actionHome.append(action);mountedPageHeader=null;}
 const slot=$('page-header');slot.replaceChildren();
 const compact=['setup','importing','prepare','today','weekly','tasks','team','projects',...LIBRARY_VIEWS].includes(which),home=$(which),heading=compact?home.querySelector('.heading'):null;
 slot.hidden=!heading;document.querySelector('main').classList.toggle('compact-header',!!heading);
 if(!heading)return;
 const action=which==='projects'?$('workspace-new'):LIBRARY_TABS.includes(which)?$('header-import'):null,actionHome=action?.parentElement;
 slot.append(pageEyebrow(),heading);if(action)heading.append(action);mountedPageHeader={view:which,heading,home,action,actionHome};
}
// The eyebrow of every page head (2026-12-18, Studio OS): the day and the ISO week in mono above the title, made new
// each time a page mounts its head, so the pages share one pattern and Today needs no date of its own.
function pageEyebrow(){const now=new Date();return el('p','page-eyebrow',now.toLocaleDateString('en-GB',{weekday:'long'})+' · '+date(AtlantaUX.iso(now))+' · Week '+AtlantaUX.isoWeek(now));}
// The status line is a live region: write it only when the message changes, so a state event does not repeat it (2026-12-07).
function setConnection(message){const node=$('connection');if(node.textContent===message)return;node.textContent=message;node.title=message;node.dataset.status=/disconnected|stopped|failed/i.test(message)?'error':/recording/i.test(message)?'recording':/connecting/i.test(message)?'pending':'connected';}
function show(which) {const changed=view!==which;if(which!=='tasks'&&$('task-panel').open&&$('task-panel').classList.contains('docked'))$('task-panel').close();if(changed&&view==='conversations')conversationScroll=window.scrollY;if(changed)readers.invalidate();for(const timer of [mailTimer,chatTimer,ghTimer,repoTimer])if(timer)clearTimeout(timer);mailTimer=chatTimer=ghTimer=repoTimer=null;view=which; if(LIBRARY_VIEWS.includes(which))store('library-view',which); // Search & ask has its own entry, so Library is current for its other tabs only.
 // Calendar has its own rail entry (2026-12-18), so the Library entry is current for the other Library pages only.
 const library=LIBRARY_VIEWS.includes(which)&&!['find','calendar'].includes(which); for(const id of ['setup','recording','detail','today','weekly','tasks','team','analytics','prepare','find','projects','conversations','calendar','importing']) $(id).hidden=id!==which; $('open-today').classList.toggle('current',which==='today'); $('open-tasks').classList.toggle('current',which==='tasks'); $('open-team').classList.toggle('current',which==='team'); $('open-projects').classList.toggle('current',which==='projects'); $('open-conversations').classList.toggle('current',library);$('open-calendar').classList.toggle('current',which==='calendar');
 syncPageHeader(which);for(const [id,on] of [['open-today',which==='today'],['open-tasks',which==='tasks'&&!SOURCE_TABS.includes(workTab)],['open-team',which==='team'],['open-projects',which==='projects'],['open-conversations',library],['open-calendar',which==='calendar']]){if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');}markSourceLinks();if(LIBRARY_TABS.includes(which))$(which).prepend($('library-tabs'));$('library-tabs').hidden=!LIBRARY_TABS.includes(which);for(const b of $('library-tabs').querySelectorAll('button')){const on=b.dataset.library===which;b.classList.toggle('selected',on);b.setAttribute('aria-selected',String(on));} $('open-analytics').classList.toggle('current',which==='analytics'); $('open-prepare').classList.toggle('current',which==='prepare'); $('open-find').classList.toggle('current',which==='find'); renderRecordingBar();if(changed)window.scrollTo(0,0); syncRoute();
 // A view change is a page change for the keyboard and the screen reader: the new heading takes the focus (2026-12-07).
 // The compact views keep their heading in the top bar, so it is looked up there first.
 if(changed&&document.activeElement){const heading=$('page-header')?.querySelector?.('h1')||$(which)?.querySelector?.('h1');if(heading){heading.tabIndex=-1;heading.focus?.({preventScroll:true});}} }
function renderLibrary() {
 const query='';
 const meetings=state.meetings;
 // Server searches transcript content on demand; retain the regular status snapshot.
 const filter=$('project-filter').value;
 const rows=(query && window.searchResults ? window.searchResults : meetings).filter(m=>!filter||(filter==='__none__'?!m.project_id:m.project_id===filter));
 const signature=JSON.stringify([rows,selected,view]); if(signature===lastLibrary) return; lastLibrary=signature;
 $('library').replaceChildren();
 $('library').classList.toggle('empty',!rows.length);if(!rows.length) $('library').append(el('p','empty-library',query||filter?'No matching meetings.':'No recent meetings.'));
 for(const m of rows.slice(0,5)) { const button=el('button','meeting-item'+(m.id===selected&&view==='detail'?' current':''));if(m.id===selected&&view==='detail')button.setAttribute('aria-current','true'); button.dataset.state=m.error?'error':m.status; button.append(el('strong','',m.title),el('small','',(m.title.includes(date(m.created))?'':date(m.created)+' · ')+(statusNames[m.status]||m.status)+(m.done?' · Done':''))); button.onclick=()=>perform(()=>openMeeting(m.id)); $('library').append(button); }
}
// The page follows finished background work. A reload would discard open edits, so then only the notice shows (2026-12-16).
async function reloadMeeting(id){
 if(view!=='detail'||detail?.id!==id)return;
 if(hasEdits()){detailChangedWhileEditing=true;$('detail-refresh-notice').hidden=false;return;}
 await openMeeting(id,true);
}
async function openMeeting(id,force=false) {
 const sequence=++meetingLoadSequence;
 if(!force&&!(await leaveEdits()))return false;
 if($('task-panel')?.open)$('task-panel').close();
 if(sequence!==meetingLoadSequence)return false;
 const request=readers.start('meeting');
 if(state.active?.id===id){selected=id;show('recording');renderState();return true;}
 const fresh=await api('/api/meetings/'+id);
 if(sequence!==meetingLoadSequence||!readers.current(request)||(!force&&hasEdits()))return false;
  if(detail?.id!==id){notesEditing=false;if(!routing)meetingTab=defaultMeetingTab(fresh);}
 selected=id;detail=fresh;dirtyTranscript=dirtyNotes=false;detailChangedWhileEditing=false;
 lastFingerprint=JSON.stringify(fresh);renderDetail();show('detail');switchTab(meetingTab);renderLibrary();return true;
}
// The workspace opens on Summary once a meeting has notes (2026-12-18); a ready daily review still comes first.
function defaultMeetingTab(d){return d?.daily_review?.status==='ready'?'daily':d?.minutes?'summary':'transcript';}
function renderState() {
 // The meetings changed: the job registry gives the new state of their processing.
 if(typeof refreshJobs==='function')refreshJobs();
 const metadataErrors=Object.values(state.storage_errors||{});$('metadata-warning').hidden=!metadataErrors.length&&!state.settings_error;$('metadata-warning-text').textContent=[state.settings_error,...metadataErrors].filter(Boolean).join('\n');
 // Once after a start (2026-12-17): Atlanta stopped in the middle of a change and took it back.
 if(state.recovered_operation&&!renderState.told){renderState.told=true;toast('Atlanta stopped during '+state.recovered_operation+'. Your data is as it was before. You can do it again.');}
 // A settings error leads to Settings; a store error leads to Backup.
 $('metadata-recover').textContent=metadataErrors.length?'Open Backup settings':'Open Settings';
 syncSpeakers();
 if($('settings-dialog').open)renderVoiceStatus();
 syncProjects();
 const summary=state.task_summary||{open:0,overdue:0};
 // Everything that waits for a decision comes first: meeting mentions and proposed tasks, then source suggestions.
 const waiting=summary.waiting??((summary.review||0)+(summary.proposed||0)+(summary.suggested||0));
 $('tasks-badge').hidden=!summary.open&&!waiting; $('tasks-badge').classList.toggle('late',!waiting&&summary.overdue>0); $('tasks-badge').classList.toggle('review',!!waiting);
 // The word belongs to the wide sidebar; the icon rail keeps the number alone (2026-12-07).
 $('tasks-badge').replaceChildren(...(summary.overdue&&!waiting?[String(summary.overdue),el('span','badge-word',' overdue')]:[String(waiting||summary.open)]));
 $('tasks-badge').title=waiting?AtlantaUX.count(waiting,'item')+(waiting===1?' waits':' wait')+' for your decision':summary.overdue?AtlantaUX.count(summary.overdue,'task')+(summary.overdue===1?' is':' are')+' late':AtlantaUX.count(summary.open,'open task');
 setConnection(desktopStatus|| (state.active?'● Recording workspace':'● Connected to this Mac'));
 const signature=JSON.stringify(state.devices);
 if(signature!==lastDevices) { lastDevices=signature; const oldName=$('microphone').selectedOptions[0]?.textContent; $('microphone').replaceChildren(); for(const d of state.devices) { const option=el('option','',d.name); option.value=d.id; $('microphone').append(option); } if(!state.devices.length){const option=el('option','','No microphone available');option.value='';$('microphone').append(option);} else { const saved=stored('record-mic'),preferred=state.devices.find(d=>d.name===oldName)||state.devices.find(d=>d.name===saved)||state.devices.find(d=>/iphone/i.test(d.name)); if(preferred) $('microphone').value=preferred.id; } }
 const backup=$('fallback-microphone'), previousBackup=backup.value, primaryName=$('microphone').selectedOptions[0]?.textContent;
 backup.replaceChildren(option('Retry the selected microphone only',''),...state.devices.filter(d=>d.name!==primaryName).map(d=>option(d.name,d.name)));
 if([...backup.options].some(o=>o.value===previousBackup))backup.value=previousBackup;
 $('start').disabled=!!state.active||!state.devices.length||pending;
 $('check-mic').disabled=!!state.active||!state.devices.length;
 showLevel('setup-meter',state.preview_level);
 $('mic-hint').textContent=state.preview_active?'Listening for 10 seconds · nothing is saved':state.device_error||'Test your microphone before recording';
 renderReadiness();renderRecordMore();
 const s=state.settings;
 $('meeting-title').placeholder=s.auto_title!==false?'Leave blank for an AI-generated title':'Meeting name (optional)';
 $('processing-name').textContent=(s.transcription==='parakeet_sherpa'?'Local Parakeet + vocabulary':s.transcription==='parakeet'?'Local Parakeet v3':s.transcription==='local'?'Local Whisper':s.transcription==='elevenlabs'?'ElevenLabs Scribe v3':s.transcription==='mai'?'MAI Transcribe 2.5 · OpenRouter':'OpenAI cloud')+' · '+(s.summarizer==='none'?'transcript only':s.summarizer==='local'?'notes via configured API':'cloud notes');
 $('privacy-copy').textContent=privacy(s);
 renderTranscriptionTiming();
 if($('settings-dialog').open){renderGoogleStatus();if(calendarConnected()&&!lastGoogleConnected)perform(loadCalendars);}
 lastGoogleConnected=calendarConnected();
 if(state.active) {
  const a=state.active; $('recording-title').textContent=a.title; $('recording-mode').textContent=a.mode==='online'?'Online · Mac audio + microphone':'In person · microphone';
  // A state snapshot can be older than the last live event; the timer never goes back.
  if(lastLive?.meeting_id===a.id){a.duration=Math.max(a.duration||0,lastLive.duration);a.level=lastLive.level;}
  $('recording-status').textContent=statusNames[a.status]||a.status; $('timer').textContent=time(a.duration); showLevel('recording-meter',a.level||0);
  if(a.microphone_status&&a.microphone_status!=='connected')$('recording-status').textContent='Microphone unavailable · retrying';
  const enabled=['recording','paused'].includes(a.status); $('pause').disabled=$('stop').disabled=!enabled;
  $('pause').textContent=a.status==='paused'?'▶ Resume':'Ⅱ Pause'; $('recording-indicator').classList.toggle('paused',a.status!=='recording');
  $('recording-help').textContent=a.status==='starting'?'Preparing audio capture. macOS may request recording permission.':a.status==='paused'?'Paused. Audio during the pause is discarded.':a.status==='stopping'?'Finishing audio files. Please keep the app open.':'Audio is being saved continuously on this Mac.';
  if(a.warnings?.length) $('recording-help').textContent+=' '+a.warnings.join(' ');
  if(a.microphone_name)$('recording-help').textContent+=' Input: '+a.microphone_name+'.';
  renderLive(a);
  renderMarkerList($('marker-list'),a.markers||[],false);
  if(view==='setup') { selected=a.id; show('recording'); }
 } else if(view==='recording' && selected) { perform(()=>openMeeting(selected,true)); }
 renderRecordingBar();
 renderLibrary();
 renderCaptureSetup();
}
const MARKER_LABELS={important:'★ Important',decision:'✓ Decision',check:'? Check later'};
// Recording markers during the meeting, and review shortcuts after it.
function renderMarkerList(target,markers,review) {
 target.replaceChildren();
 for(const marker of [...markers].sort((a,b)=>a.time-b.time)) {
  const row=el('div','marker-row '+marker.kind), when=el(review?'button':'span','marker-time',time(marker.time)+(review?' ▶':''));
  if(review){when.type='button';when.title='Show and play this moment';when.onclick=()=>showSeconds(marker.time);}
  row.append(when,el('span','marker-kind',MARKER_LABELS[marker.kind]||marker.kind));
  if(marker.note) row.append(el('span','marker-note',marker.note));
  if(review){const remove=btn('quiet');remove.append(icon('close'));remove.setAttribute('aria-label','Remove marker');remove.onclick=()=>perform(async()=>{detail=await api('/api/meetings/'+detail.id+'/marker-delete',{id:marker.id});lastFingerprint=JSON.stringify(detail);renderDetail();});row.append(remove);}
  target.append(row);
 }
}
async function addMarker(kind) {
 const note=$('marker-note').value.trim(), result=await api('/api/marker',{kind,note});
 $('marker-note').value='';editorDirty.clear('marker-note'); if(state.active) state.active.markers=result.markers; renderMarkerList($('marker-list'),result.markers,false); toast(MARKER_LABELS[kind]+' · '+time(result.markers.at(-1).time));
}
for(const button of document.querySelectorAll('[data-marker]')) button.onclick=()=>perform(()=>addMarker(button.dataset.marker));
$('marker-note').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();perform(()=>addMarker('important'));}};
document.addEventListener('keydown',event=>{
 if(view!=='recording'||!state?.active||event.metaKey||event.ctrlKey||event.altKey||event.target.closest('input,textarea,select,[contenteditable]')) return;
 const kind={'1':'important','2':'decision','3':'check'}[event.key]; if(kind){event.preventDefault();perform(()=>addMarker(kind));}
});
function captionRow(segment, provisional=false, ended=false) {
 const row=el('div','live-segment'+(provisional?' provisional':''));
 row.append(el('span','live-time',time(segment.start)),el('p','',segment.text));
 if(provisional) row.append(el('span','live-provisional',ended?'Unconfirmed draft':'Still speaking…'));
 return row;
}
function renderTranscriptionTiming(reset=false) {
 if(!state)return;
 const s=state.settings, preferred=s.live_transcription===false?'after':'live';
 if(reset||timingDefault!==preferred){$('transcription-timing').value=preferred;timingDefault=preferred;}
 const live=$('transcription-timing').value==='live';
 $('transcription-timing-help').textContent=(live?'Whisper shows draft captions during the meeting. ':'Only audio is saved during the meeting; no live speech model runs. ')+
  (s.auto_process?'After you stop, ':'When you choose Transcribe after saving, ')+
  (s.transcription.startsWith('parakeet')?'Parakeet v3 transcribes the full saved recording.':s.transcription==='local'?'Whisper transcribes the full saved recording.':'the selected cloud provider transcribes the full saved recording.')+
  ' Any enabled spelling correction runs after final transcription. This choice applies only to this meeting.';
}
$('transcription-timing').onchange=()=>renderTranscriptionTiming();
function renderLive(active) {
 const live=active.live;
 const disabled=active.settings?.live_transcription===false;
 $('live-card').hidden=disabled;
 const final=active.settings?.transcription?.startsWith('parakeet')?'Parakeet v3':['openai','elevenlabs','mai'].includes(active.settings?.transcription)?'the selected cloud provider':'Whisper';
 const next=active.settings?.auto_process===false?'After saving, choose Transcribe to process the full recording with '+final+'.':'After you stop, '+final+' will transcribe the full saved recording.';
 $('recording-transcription-plan').hidden=!disabled;
 $('recording-transcription-plan').textContent='Audio only during this meeting · no live captions. '+next;
 $('recording-next-step').textContent='Keep the app running. '+next+' Any enabled spelling correction follows final transcription.';
 const target=$('live-transcript');
 if(liveMeetingId!==active.id){liveMeetingId=active.id;liveSignature='';target.replaceChildren();}
 let message=disabled?'Live captions are switched off for this meeting.':live?.message||'Preparing local live captions…';
 if(active.status==='paused' && live?.status!=='error') message='Paused · transcript is kept; captions resume with recording.';
 const lag=Math.max(0,(active.duration||0)-(live?.processed_until||0));
 if(active.status==='recording'&&(live?.status==='listening'||live?.status==='transcribing')) message += lag>15?' · Catching up ('+Math.round(lag)+' seconds behind).':' · Updates every few seconds';
 if(live?.error) message += ' '+live.error;
 if($('live-status').textContent!==message)$('live-status').textContent=message;
 const signature=JSON.stringify([live?.segments,live?.partial,disabled]);
 if(signature===liveSignature)return;
 liveSignature=signature;
 const follow=target.scrollHeight-target.scrollTop-target.clientHeight<70;
 const segments=live?.segments||[];
 // Keep existing committed rows in place; changing partials must never duplicate them.
 for(const partial of target.querySelectorAll('.provisional,.live-empty'))partial.remove();
 while(target.children.length>segments.length)target.lastElementChild.remove();
 for(let i=target.children.length;i<segments.length;i++)target.append(captionRow(segments[i]));
 if(live?.partial)target.append(captionRow(live.partial,true));
 if(!target.children.length)target.append(el('p','live-empty',disabled?'You can transcribe the saved recording later.':'Your words will appear here as you speak.'));
 if(follow)target.scrollTop=target.scrollHeight;
}
function renderSavedDraft(meeting) {
 const target=$('saved-live-draft');target.replaceChildren();
 const live=meeting.live;
 target.hidden=!!meeting.transcript.length||!live;
 if(target.hidden)return;
 target.append(el('h3','','Live draft'),el('p','hint','Saved during recording. Use Transcribe to create the final version.'));
 for(const segment of live.segments||[])target.append(captionRow(segment));
 if(live.partial)target.append(captionRow(live.partial,true,true));
 if(!live.segments?.length&&!live.partial)target.append(el('p','hint',live.message||'No live speech was recognized.'));
}

// Outside this Mac and its local network, so meeting text leaves them. Mirrors app/local_ai.is_remote.
function remoteAPI(url){let host='';try{host=new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g,'');}catch{return false;}
 if(!host||host==='localhost'||host.endsWith('.local')||host==='::1')return false;
 const v4=host.split('.').map(Number);if(v4.length===4&&v4.every(n=>Number.isInteger(n)&&n>=0&&n<=255))return !(v4[0]===127||v4[0]===10||v4[0]===192&&v4[1]===168||v4[0]===172&&v4[1]>=16&&v4[1]<=31||v4[0]===169&&v4[1]===254);
 return !/^(fc|fd|fe80)/.test(host);}
function apiHost(url){try{return new URL(url).host;}catch{return url;}}
function privacy(s) { let text=s.transcription==='mai'?'Audio and vocabulary terms are sent to OpenRouter for MAI Transcribe 2.5 transcription.'+(s.summarizer==='openai'?' Transcript text is sent to OpenAI for notes.':''):s.transcription==='elevenlabs'?'Audio and vocabulary terms are sent to ElevenLabs for Scribe v3 transcription.'+(s.summarizer==='openai'?' Transcript text is sent to OpenAI for notes.':''):s.transcription==='openai'?'Audio is sent to OpenAI for transcription.'+(s.summarizer==='openai'?' Transcript text is also sent for notes.':''):s.summarizer==='openai'?'Transcription stays local. Transcript text is sent to OpenAI for notes.':'Transcription stays on this Mac. Notes use the configured API.';if(s.transcript_correction==='openai')text+=s.transcription==='elevenlabs'?' Transcript text is sent to OpenAI only when you run AI correction.':' Transcript text is sent to OpenAI for AI correction.';if(s.auto_title&&s.title_provider==='openai')text+=' Transcript excerpts are sent to OpenAI for titles.';if(remoteAPI(s.local_ai_base_url)){const host=apiHost(s.local_ai_base_url),uses=[s.summarizer==='local'&&'notes',s.transcript_correction==='local'&&s.transcription!=='elevenlabs'&&'AI correction',s.auto_title&&s.title_provider==='local'&&'titles'].filter(Boolean);if(uses.length)text+=' Transcript text is sent to '+host+' for '+uses.join(', ')+'.';text=text.replace(' Notes use the configured API.','');}
 // Task matching adds the context of similar existing tasks, only with the permission for this address.
 if(s.meeting_task_ai&&s.summarizer==='local'&&remoteAPI(s.local_ai_base_url)&&s.task_matching_target===s.local_ai_base_url)text+=' Titles and short updates of similar existing tasks are sent to '+apiHost(s.local_ai_base_url)+' for task matching.';
 if(s.calendar_enabled)text+=' Meeting titles, times and local links are saved in Google Calendar.';return text; }
function meetingReviewCount(d){return d?.meeting_review_count||0;}
// One behaviour for every tab strip (2026-12-07): arrows move, Home and End jump, only the open tab is a tab stop,
// and a tab names the panel it controls. The strips set aria-selected in many places, so the tab stop follows the attribute.
function tabStops(bar){
 const all=[...bar.querySelectorAll('[role=tab]')],open=all.find(tab=>!tab.hidden&&tab.getAttribute('aria-selected')==='true')||all.find(tab=>!tab.hidden);
 for(const tab of all)tab.tabIndex=tab===open?0:-1;
}
function labelPanels(bar){
 // Two tabs can share one panel (Tasks and Decisions): the open one names it, and a hidden tab never does.
 for(const tab of bar.querySelectorAll('[role=tab]')){
  const panel=bar.__panels?.get(tab);if(!panel?.id||tab.hidden)continue;
  if(tab.getAttribute('aria-selected')==='true'||!panel.getAttribute('aria-labelledby'))panel.setAttribute('aria-labelledby',tab.id);
 }
}
function wireTablist(bar,panelFor){
 if(!bar||bar.dataset.tablist==='wired')return;bar.dataset.tablist='wired';
 bar.__panels=new Map();
 [...bar.querySelectorAll('[role=tab]')].forEach((tab,index)=>{
  if(!tab.id)tab.id=bar.id+'-tab-'+(tab.dataset.tab||tab.dataset.teamTab||tab.dataset.section||tab.dataset.library||tab.dataset.workTab||index);
  const panel=panelFor?.(tab);if(panel?.id){tab.setAttribute('aria-controls',panel.id);bar.__panels.set(tab,panel);}
 });
 labelPanels(bar);
 const previous=bar.onkeydown;
 bar.onkeydown=event=>{
  previous?.(event);
  // A vertical strip (the Settings tree) also moves with the up and down arrows.
  const vertical=bar.getAttribute?.('aria-orientation')==='vertical';
  if(!['ArrowLeft','ArrowRight','Home','End',...(vertical?['ArrowUp','ArrowDown']:[])].includes(event.key))return;
  const tabs=[...bar.querySelectorAll('[role=tab]')].filter(tab=>!tab.hidden),at=tabs.indexOf(document.activeElement);
  if(at<0)return;
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(at+(['ArrowRight','ArrowDown'].includes(event.key)?1:tabs.length-1))%tabs.length;
  event.preventDefault();for(const tab of tabs)tab.tabIndex=tab===tabs[next]?0:-1;tabs[next].focus();tabs[next].click();
 };
 tabStops(bar);
 if(typeof MutationObserver==='function')new MutationObserver(()=>{tabStops(bar);labelPanels(bar);}).observe(bar,{attributes:true,subtree:true,attributeFilter:['aria-selected','hidden']});
}
function switchTab(name) {
 if(name==='review'&&!meetingReviewCount(detail))name='outcomes';
 if(name==='daily'&&!detail?.daily_review)name='outcomes';
 for(const [tab,panel] of [['review','review-panel'],['daily','daily-panel'],['summary','summary-panel'],['transcript','transcript-panel'],['outcomes','outcomes-panel'],['notes','notes-panel'],['team','team-analysis-panel'],['analytics','meeting-analytics-panel']]) { const yes=tab===name; $(panel).hidden=!yes; $('tab-'+tab).classList.toggle('selected',yes); $('tab-'+tab).setAttribute('aria-selected',String(yes)); }
 const changed=meetingTab!==name;
 meetingTab=name;syncRoute(true);
 if(detail&&view==='detail'){placeActions(detail);if(changed)renderMeetingTab();}
 if(name==='review')perform(openMeetingReview);
}
function markTranscript() { dirtyTranscript=true; $('save-transcript').disabled=false; $('save-transcript').textContent='Save corrections'; }
async function withEditorSave(container,save){if(!validDates(container))return;editorDirty.set('saving',true);container.inert=true;try{return await save();}finally{container.inert=false;editorDirty.clear('saving');editorHeartbeat();}}
function validDates(container){const bad=[...container.querySelectorAll('[data-date-display]')].find(input=>input.getClientRects().length&&!input.checkValidity());if(bad){bad.reportValidity();bad.focus();return false;}return true;}
function markNotes() { dirtyNotes=true; $('save-notes').disabled=$('save-outcomes').disabled=false; }
let transcriptEditing=false,refreshNotesAfterEdit=true,transcriptBaseline=null;
// Group only adjacent segments: a participant returning later starts a new turn.
function transcriptTurns(segments) {
 const turns=[];
 segments.forEach((segment,index)=>{
  const speaker=(segment.speaker||'').trim(), previous=turns[turns.length-1];
  if(previous&&previous.speaker===speaker)previous.segments.push({segment,index});
  else turns.push({speaker,segments:[{segment,index}]});
 });
 return turns;
}
function transcriptElement(index) { return $('transcript').querySelector('[data-segment-index="'+index+'"]'); }
function renderTranscript(d,busy) {
 const target=$('transcript');target.replaceChildren();if(transcriptEditing&&!dirtyTranscript)transcriptBaseline=structuredClone(d.transcript);
 $('edit-transcript').disabled=busy||!d.transcript.length;$('save-transcript').hidden=!transcriptEditing;$('save-transcript').disabled=!dirtyTranscript||busy;$('save-excerpt').hidden=$('task-from-selection').hidden=$('link-from-selection').hidden=true;
 // The participant count shows once, in the Participants disclosure below (2026-11-23).
 $('transcript-heading').textContent='Transcript · '+AtlantaUX.count(d.transcript.length,'segment');
 if(!d.transcript.length){target.append(emptyNote(d.live?.segments?.length?'Your saved live draft is below. The final transcript appears after processing.':busy?'Your transcript will appear here when processing finishes.':'Your recording is saved. Choose Transcribe to turn it into text.'));return;}
 $('edit-transcript').disabled=busy||!d.transcript.length;$('edit-transcript').textContent=transcriptEditing?'Cancel editing':'Edit transcript';$('edit-transcript').setAttribute('aria-pressed',String(transcriptEditing));$('save-transcript').hidden=!transcriptEditing;
 const toolbar=el('div','transcript-view-actions');if(transcriptEditing)target.append(toolbar);
 if(transcriptEditing){
 toolbar.append(el('p','hint','After saving, choose whether to update notes and tasks from the corrected text.'));
 d.transcript.forEach((s,index)=>{ const row=el('div','segment');row.dataset.segmentIndex=String(index);const seek=listenButton(d.id,s.start); const content=el('div');const speaker=el('input','speaker');speaker.placeholder='Speaker (optional)';speaker.value=s.speaker||'';speaker.setAttribute('list','known-speakers');speaker.setAttribute('aria-label','Speaker for segment '+(index+1));speaker.disabled=busy;const badge=el('span');const annotate=()=>{speakerBadge(badge,speaker.value);row.classList.toggle('known-speaker',!!knownSpeaker(speaker.value));};annotate();speaker.oninput=()=>{s.speaker=speaker.value.trim()||null;annotate();renderSpeakerLegend();markTranscript();};const who=el('div','speaker-line');who.append(badge,speaker);const original=d.transcript_raw?.length===d.transcript.length?d.transcript_raw[index]:null;if(original&&original.text!==s.text){row.classList.add('ai-corrected');const restore=btn('quiet restore-original');restore.append(icon('restore'),document.createTextNode('AI'));restore.title='Restore original transcription: '+original.text;restore.setAttribute('aria-label','Restore original transcription for segment '+(index+1));restore.disabled=busy;restore.onclick=()=>{s.text=original.text;text.value=original.text;row.classList.remove('ai-corrected');restore.remove();markTranscript();};who.append(restore);}const text=el('textarea');text.value=s.text;text.setAttribute('aria-label','Transcript segment '+(index+1));text.disabled=busy;text.rows=Math.max(2,Math.ceil(s.text.length/85));text.oninput=()=>{s.text=text.value;markTranscript();};content.append(who,text,transcriptSegmentTools(d,index,text,busy));row.append(seek,content);$('transcript').append(row); });
 return;
 }
 for(const turn of transcriptTurns(d.transcript)) {
  const row=el('article','dialogue-turn'+(!turn.speaker||/^SPEAKER[ _-]?\d+$/i.test(turn.speaker)?' uncertain':'')),header=el('div','dialogue-heading'),first=turn.segments[0].segment;
  const seek=listenButton(d.id,first.start,{className:'quiet dialogue-time'});
  const speakerChoice=btn('quiet dialogue-speaker',participantLabel(turn.speaker));speakerChoice.disabled=busy;speakerChoice.title='Change speaker for this turn only';speakerChoice.setAttribute('aria-label','Change speaker at '+time(first.start));
  speakerChoice.onclick=()=>openTurnSpeakerEditor(d,turn,row,speakerChoice,busy);
  header.append(speakerBadge(el('span'),turn.speaker),speakerChoice,seek);
  const text=el('p','dialogue-text');
  for(const {segment,index} of turn.segments){if(text.childNodes.length)text.append(document.createTextNode(' '));const fragment=el('span','transcript-fragment',segment.text.trim());fragment.dataset.segmentIndex=String(index);text.append(fragment);}
  row.append(header,text);target.append(row);
 }
}

function transcriptSegmentTools(d,index,textarea,busy){
 const tools=el('div','segment-tools'),split=el('button','quiet small-action','Split at cursor'),merge=el('button','quiet small-action','Merge with next');split.type=merge.type='button';split.disabled=busy;merge.disabled=busy||index>=d.transcript.length-1;
 split.onclick=()=>perform(async()=>{const segment=d.transcript[index],cursor=textarea.selectionStart;if(cursor<=0||cursor>=segment.text.length)throw new Error('Place the cursor inside the text before splitting.');const value=await ask('Exact audio boundary for the split (HH:MM:SS). Listen first; the time must be inside this segment.',{ok:'Split segment',value:time((segment.start+segment.end)/2)});if(value===null)return;if(!/^\d{2,}:\d{2}:\d{2}$/.test(value)||value.split(':').slice(1).some(n=>Number(n)>59))throw new Error('Use HH:MM:SS.');const at=stampSeconds(value);if(!(segment.start<at&&at<segment.end))throw new Error('Choose a time strictly inside the segment.');d.transcript.splice(index,1,{...segment,end:at,text:segment.text.slice(0,cursor).trim()},{...segment,start:at,text:segment.text.slice(cursor).trim()});markTranscript();renderTranscript(d,busy);});
 merge.onclick=()=>perform(async()=>{const first=d.transcript[index],next=d.transcript[index+1];if(!next)return;if(first.speaker!==next.speaker&&!(await ask('Merge both segments under '+(first.speaker||'Unidentified speaker')+'? Confirm the voice by listening first.',{ok:'Merge and keep this speaker'})))return;d.transcript.splice(index,2,{...first,end:Math.max(first.end,next.end),text:first.text.trim()+' '+next.text.trim()});markTranscript();renderTranscript(d,busy);});
 tools.append(split,merge);return tools;
}
// The facts line of the workspace (2026-12-18): date, the time range of a recording, duration, participants and the kind
// of meeting. An import keeps no time range, because its saved time is the import, not the meeting.
function meetingFacts(d){
 const recorded=!['imported','audio'].includes(d.mode),start=Date.parse(d.created);
 const range=recorded&&Number.isFinite(start)?clockTime(d.created)+(d.duration?'–'+clockTime(new Date(start+d.duration*1000).toISOString()):''):'';
 const people=new Set((d.transcript||[]).map(s=>s.speaker).filter(Boolean)).size;
 return [date(d.created),range,d.duration&&shortDuration(d.duration),people&&AtlantaUX.count(people,'participant'),d.mode==='online'?'Online meeting':d.mode==='imported'?'Imported transcript':d.mode==='audio'?'Imported audio':'In-person meeting'].filter(Boolean).join(' · ');
}
// Tab groups (2026-12-19): Content, Follow-up and Analysis. A thin line starts each group that has a visible tab, so a
// hidden tab never leaves a line at the edge or two lines side by side.
function markTabGroups(list){let last='';for(const tab of list.querySelectorAll('[role=tab]')){if(tab.hidden)continue;tab.classList.toggle('group-start',!!last&&tab.dataset.group!==last);last=tab.dataset.group;}}
function renderDetail() {
 $('tab-review').hidden=!meetingReviewCount(detail);
 $('tab-daily').hidden=!detail.daily_review;markTabGroups($('detail-tabs'));
 if(meetingTab==='review'&&!meetingReviewCount(detail)||meetingTab==='daily'&&!detail.daily_review)switchTab('outcomes');
 syncReviewPanel();
 $('detail-refresh-notice').hidden=!detailChangedWhileEditing;
 const d=detail, busy=['starting','recording','paused','stopping','processing'].includes(d.status);
 $('meeting-add-task').disabled=busy;
 $('detail-title').textContent=d.title;$('detail-title').title=d.title; $('detail-date').textContent=meetingFacts(d); $('detail-status').textContent=d.status==='ready'?(d.notes_need_refresh?'Notes need update':d.minutes_proposal?'Review notes':d.minutes?(meetingReviewCount(d)?'Items to review':'Ready'):'Transcript ready'):statusNames[d.status]||d.status;
 const titleMessages={pending:'AI title pending',generating:'Generating AI title…',generated:'AI-generated title',waiting:'AI title waiting for a transcript',manual:'',error:'AI title could not be generated'};
 const titleNote=d.title_status==='generated'&&!d.title_error;if(titleNote)$('detail-date').textContent+=' · AI title';
 $('title-status').textContent=titleNote?'':(titleMessages[d.title_status]||'')+(d.title_error?' · '+d.title_error:'');$('title-status').hidden=!$('title-status').textContent;
 // The state marks the look (2026-12-19, Stitch): a saved event is a quiet chip, an error keeps the danger tone.
 // A saved calendar event is one fact of the meeting (2026-12-19): Calendar ✓ in the facts line. A pending or failed sync
 // stays a notice, so an error stays visible.
 $('open-processing-details').hidden=!d.processing_stage;
 const sync=d.calendar_sync,synced=sync?.status==='synced'; $('calendar-status').hidden=!sync||synced;$('calendar-ok').hidden=!synced;$('calendar-ok').replaceChildren();
 if(synced){const url=sync.html_link&&new URL(sync.html_link),safe=url&&url.protocol==='https:'&&['www.google.com','calendar.google.com'].includes(url.hostname),chip=el(safe?'a':'span','calendar-ok-chip','Calendar ✓');chip.title='Saved in Google Calendar'+(safe?'. Open the event.':'');if(safe){chip.href=url.href;chip.target='_blank';chip.rel='noopener noreferrer';}$('calendar-ok').append(chip);}
$('calendar-status').replaceChildren();$('calendar-status').dataset.state=sync?.status||'';
 if(sync){$('calendar-status').append(el('span','',sync.status==='synced'?'Saved in Google Calendar':sync.status==='error'?'Calendar sync needs attention: '+sync.error:'Calendar sync pending…'));if(sync.status==='synced'&&sync.html_link){const url=new URL(sync.html_link);if(url.protocol==='https:'&&['www.google.com','calendar.google.com'].includes(url.hostname)){const link=el('a','','Open event');link.append(icon('external'));link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';$('calendar-status').append(' · ',link);}}}
 renderScope(d);
 $('generate-title').disabled=busy||d.title_status==='generating'||(!d.transcript.length&&!d.live?.segments?.length);
 $('sync-calendar').disabled=busy||(!sync&&!state.settings.calendar_enabled);
 $('sync-calendar').textContent=sync?.status==='synced'?'Update calendar event':'Sync to Google Calendar';
 $('meeting-email').hidden=!d.minutes&&!Object.keys(d.items||{}).length;$('meeting-email').disabled=busy||!!d.notes_need_refresh;
 $('meeting-email').title=d.notes_need_refresh?'Update or review the notes before sharing them':'Notes, decisions and tasks in one email to participants, excluding you';
 $('followup-email').hidden=!d.minutes;$('followup-email').disabled=busy||!!d.notes_need_refresh;
 $('followup-email').title=d.notes_need_refresh?'Update or review the notes first: they changed after your review.':'';
 // An open draft keeps its text; it only says that its source changed.
 if($('followup-dialog').open&&followupEmailMeeting===d.id&&d.notes_need_refresh)followupEmailStatus('The notes changed after this draft was made. Update the notes, then check this text before you save it.',true);
 // The status badge already says Ready; the bar is only for progress and extra advice.
 $('cancel-processing').hidden=d.status!=='processing';
 $('cancel-processing').disabled=!!d.processing_cancel_requested;
 $('cancel-processing').textContent=d.processing_cancel_requested?'Cancelling…':'Cancel processing';
 renderProcessingTime();
 const gaps=$('capture-gaps');gaps.replaceChildren();gaps.hidden=!d.input_gaps?.length;
 if(d.input_gaps?.length){gaps.append(el('p','','Microphone audio is missing in these intervals:'));for(const gap of d.input_gaps){const seek=el('button','quiet',time(gap.start)+'–'+time(gap.end??d.duration)+' · Play');seek.onclick=()=>{$('audio').currentTime=gap.start;$('audio').play().catch(e=>error(e.message));};gaps.append(seek);}}
 $('job-progress').textContent=d.progress||''; $('job-progress').hidden=!busy||!d.progress||d.progress===statusNames[d.status]||['Imported','Recording saved','Audio imported'].includes(d.progress); $('detail-error').hidden=!d.error; $('detail-error').textContent=d.error||'';
 const prepared=d.files.includes('transcription.wav'), selector=$('audio-source'), sameMeeting=$('audio').dataset.meeting===d.id;
 const source=prepared&&sameMeeting&&selector.value==='transcription.wav'?'transcription.wav':'recording.wav';
 selector.replaceChildren(option('Original recording','recording.wav'),...(prepared?[option('Prepared for transcription','transcription.wav')]:[]));selector.value=source;
 selector.hidden=$('audio-source-label').hidden=!prepared;$('audio').dataset.meeting=d.id;
 const audioURL='/files/'+d.id+'/'+source;
 if(d.files.includes('recording.wav')) { if(!$('audio').src.endsWith(audioURL)) $('audio').src=audioURL; $('audio').hidden=false; $('audio-unavailable').hidden=true; }
 else { $('audio').removeAttribute('src'); $('audio').hidden=true; $('audio-unavailable').hidden=false; }
 $('playback').hidden=d.mode==='imported';
 $('exports').replaceChildren(); $('files-menu').hidden=!d.files.length;
 if(d.minutes){ const row=el('div','file-row'), open=el('button','view-file type-export',meetingType(d).export+' …'); open.type='button'; open.title='The result in the format of this meeting type'; open.onclick=()=>perform(()=>openTypeExport(d.id)); row.append(open); $('exports').append(row); } for(const name of d.files) { const row=el('div','file-row'), a=el('a','');a.append(icon('download'),document.createTextNode(name==='recording.wav'?'Audio (WAV)':name)); a.href='/files/'+d.id+'/'+name; a.download=name; row.append(a); if(name.endsWith('.md')) { const v=el('button','view-file','View'); v.type='button'; v.setAttribute('aria-label','View '+name); v.onclick=()=>perform(()=>openViewer(d.id,name)); row.append(v); } $('exports').append(row); }
 for(const id of ['process','summarize','recover','edit-title','delete-meeting']) $(id).disabled=busy;
 $('correct').disabled=busy||!d.transcript.length; $('correct').hidden=state.settings.transcript_correction==='none'&&!d.transcript_raw;
 const preparation=d.transcript_metadata?.audio_preparation;
 $('audio-preparation-status').hidden=preparation?.profile!=='light';
 $('audio-preparation-status').textContent=preparation?.source==='recording.wav'&&d.mode==='online'?'Light audio preparation used the mixed recording because separate raw tracks were unavailable.':'Transcribed with Light audio preparation. Playback keeps the original unless you select Prepared.';
 const fix=d.transcript_metadata?.correction;
 $('correction-status').hidden=!fix&&!d.correction_error;
 $('correction-status').textContent=d.correction_error?'AI correction failed · the original transcript is shown. '+d.correction_error:fix?'AI corrected '+fix.changed+(fix.changed===1?' segment':' segments')+(fix.rejected?' · '+fix.rejected+' larger changes were refused':'')+'. Marked segments show the original transcription; the restore button brings it back.':'';
 $('correction-status').classList.toggle('warning',!!d.correction_error);
 $('recover').hidden=d.mode==='imported'||d.mode==='audio'||!!d.files.includes('recording.wav')&&!['interrupted','error'].includes(d.status);$('process').hidden=d.mode==='imported';
 $('summarize').disabled=busy||!d.transcript.length; $('summarize').textContent=d.notes_need_refresh||d.notes_refresh_error?'Update notes & tasks':'Generate notes';
 $('process').textContent=d.transcript.length?'Reprocess':'Transcribe';
 placeActions(d);
 $('timestamp-note').hidden=!transcriptEditing;
 $('timestamp-note').textContent=d.transcript_metadata?.timestamps==='approximate chunk boundaries'?'Cloud timestamps mark approximate audio chunks. Click a time to listen.':'Consecutive speech is grouped by participant. Click a time to listen; choose Edit transcript to make corrections.';
 renderAttention(busy);
 $('save-transcript').disabled=!dirtyTranscript||busy;$('save-transcript').textContent='Save corrections';
 renderMeetingTab();
}
// Only the open tab is built; switching tabs builds its panel (2026-12-07). A refresh used to rebuild all seven.
function renderMeetingTab(){
 if(!detail)return;
 const d=detail,busy=['starting','recording','paused','stopping','processing'].includes(d.status);
 if(meetingTab==='transcript'){
  renderTranscript(d,busy);renderSpeakerLegend();renderSpeakerReview(busy);renderTranscriptRefresh(busy);renderSavedDraft(d);
  $('detail-markers').hidden=!d.markers?.length;$('detail-markers').replaceChildren();
  if(d.markers?.length){$('detail-markers').append(el('h3','','Moments you marked'));const list=el('div','marker-list');renderMarkerList(list,d.markers,true);$('detail-markers').append(list);}
 }else if(meetingTab==='notes'||meetingTab==='outcomes')renderNotes(busy);
 else if(meetingTab==='summary')renderSummary(busy);
 else if(meetingTab==='team')renderTeamAnalysis(busy);
 else if(meetingTab==='analytics')renderMeetingAnalytics(busy);
 else if(meetingTab==='daily')renderDailyAfter(d,busy);
}
const ACTIONS=['process','correct','summarize','recover','edit-title','generate-title','sync-calendar','followup-email','delete-meeting'];
// The ⋯ menu order (2026-12-19): the meeting itself, then processing, then files and other tools, Delete last.
const MENU_ORDER=['edit-title','generate-title','sync-calendar','followup-email','open-processing-details','process','correct','summarize','recover','files-menu','detail-secondary-actions','delete-meeting'];
// One clear next step is a button; the other actions wait in the More menu.
function placeActions(d) {
 const action=$('review-primary'),count=meetingReviewCount(d);action.hidden=!d.minutes_proposal&&(!count||d.notes_need_refresh||d.notes_refresh_error);action.textContent=d.minutes_proposal?'Review updated notes':'Review '+AtlantaUX.count(count,'item');action.disabled=d.status==='processing';
 if(!d.minutes_proposal&&meetingTab==='review')action.hidden=true;
 const audio=d.files.includes('recording.wav');
 const primary=d.minutes_proposal?null:!$('recover').hidden&&!audio?'recover':!$('process').hidden&&!d.transcript.length?'process':d.transcript.length&&(d.notes_need_refresh||d.notes_refresh_error)?'summarize':d.transcript.length&&!d.minutes?'summarize':null;
 for(const id of ACTIONS) { const button=$(id); if(id===primary){button.className=action.hidden?'primary':'secondary';$('primary-action').append(button);} else {button.className=id==='delete-meeting'?'danger-text':'';$('more-actions').append(button);} }
 for(const id of MENU_ORDER)if($(id).parentElement!==$('primary-action'))$('more-actions').append($(id));
}
// Floating menus: the "…" menus of meetings, rows, sources, projects and tasks. One menu is open at a time.
// A click outside, a choice or Escape closes it; Escape returns the focus to its trigger.
// Accordions (Filters, Participants, Sources, Audio options) are other details elements and stay as they are.
const FLOATING_MENUS='details.menu,details.task-more';
function openMenus(){return [...document.querySelectorAll(FLOATING_MENUS)].filter(menu=>menu.open);}
function closeMenus(except) { for(const menu of openMenus()) if(menu!==except&&!(except&&menu.contains(except))) menu.open=false; }
document.addEventListener('click',event=>{closeMenus(event.target.closest?.(FLOATING_MENUS));if(event.target.closest?.('.menu-items button,.menu-items a,.task-more>.tracked-actions>button'))closeMenus();});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape')return;const open=openMenus();if(!open.length)return;
 // The menu closes first; the dialog around it stays open until the next Escape.
 event.preventDefault();const last=open.at(-1);closeMenus();last.querySelector(':scope>summary')?.focus();
});
// A menu opens below its trigger. Without room below it opens above, and it moves left or right to stay in the window.
function placeMenu(menu){
 const pop=[...menu.children].find(node=>node.matches('.menu-items,.tracked-actions'));if(!pop)return;
 pop.style.top=pop.style.bottom=pop.style.transform=pop.style.maxHeight=pop.style.overflowY='';
 if(getComputedStyle(pop).position!=='absolute')return;
 const edge=8,trigger=menu.querySelector(':scope>summary').getBoundingClientRect();let box=pop.getBoundingClientRect();
 if(box.bottom>innerHeight-edge){
  const above=trigger.top-edge-6,below=innerHeight-edge-trigger.bottom-6;
  if(above>below){pop.style.top='auto';pop.style.bottom='calc(100% + 6px)';if(box.height>above){pop.style.maxHeight=Math.floor(above)+'px';pop.style.overflowY='auto';}}
  else{pop.style.maxHeight=Math.floor(Math.max(below,120))+'px';pop.style.overflowY='auto';}
 }
 box=pop.getBoundingClientRect();
 const shift=box.right>innerWidth-edge?innerWidth-edge-box.right:box.left<edge?edge-box.left:0;
 if(shift)pop.style.transform='translateX('+Math.round(shift)+'px)';
}
document.addEventListener('toggle',event=>{const menu=event.target;if(!menu.matches?.(FLOATING_MENUS)||!menu.open)return;closeMenus(menu);placeMenu(menu);},true);
if(typeof window!=='undefined'&&typeof window.addEventListener==='function')window.addEventListener('resize',()=>{for(const menu of openMenus())placeMenu(menu);});
function stampSeconds(stamp) { const [h,m,sec]=stamp.split(':').map(Number); return h*3600+m*60+sec; }
// One player for every listen button: the first click plays from the moment, the next click stops it.
// Only one moment plays at a time. In the open meeting it drives the meeting's own player, so the
// player bar shows the same position; elsewhere a hidden player reads the meeting's recording.
const moment={audio:new Audio(),player:null,button:null,render:null,key:'',until:null};
moment.audio.preload='none';
// A listen button asks for every meeting it links; the library list is scanned once per state instead of once per button.
let audioIndex=null;
function hasRecording(meetingId){
 if(detail?.id===meetingId)return detail.files.includes('recording.wav');
 const meetings=state?.meetings;
 if(meetings){
  if(audioIndex?.meetings!==meetings)audioIndex={meetings,byId:new Map(meetings.map(m=>[m.id,!!m.has_audio]))};
  const known=audioIndex.byId.get(meetingId);if(known!==undefined)return known;
 }
 return !!itemsData?.meetings?.[meetingId]?.has_audio;
}
function finishMoment(){ if(moment.render)moment.render(false); Object.assign(moment,{player:null,button:null,render:null,key:'',until:null}); }
function stopMoment(){ const player=moment.player; finishMoment(); if(player&&!player.paused)player.pause(); }
function listenButton(meetingId,seconds,{label,until,className='',title}={}){
 const button=btn('listen '+className),key=meetingId+'@'+seconds+'@'+(until??'');
 const text=label??time(seconds);
 const render=playing=>{button.classList.toggle('playing',playing);button.setAttribute('aria-pressed',String(playing));
  button.replaceChildren(el('span','listen-icon',playing?'■':'▶'),...(text?[el('span','listen-label',text)]:[]));
  button.setAttribute('aria-label',(playing?'Stop playback at ':'Play from ')+time(seconds));button.title=title||(playing?'Stop':'Play from '+time(seconds));};
 render(false);
 if(!meetingId||!hasRecording(meetingId)){button.disabled=true;button.title='This meeting has no recording';if(!text)button.hidden=true;return button;}
 // A list that renders again keeps showing the moment that plays.
 if(moment.key===key&&moment.player&&!moment.player.paused){moment.button=button;moment.render=render;render(true);}
 button.onclick=event=>{event.stopPropagation();
  if(moment.button===button){stopMoment();return;}
  stopMoment();
  const player=detail?.id===meetingId&&view==='detail'?$('audio'):moment.audio;
  if(player===moment.audio){const src='/files/'+meetingId+'/recording.wav';if(!player.src.endsWith(src)){player.src=src;player.preload='auto';}}
  Object.assign(moment,{player,button,render,key,until:until??null});render(true);
  const start=()=>{player.currentTime=seconds;player.play().catch(e=>{if(moment.button===button)finishMoment();error('The recording could not play: '+e.message);});};
  if(player.readyState>=1)start();else player.addEventListener('loadedmetadata',start,{once:true});
 };
 return button;
}
function watchPlayer(player){
 // The pause event arrives after a new moment may already play; only a stopped player ends the moment.
 player.addEventListener('pause',()=>{if(moment.player===player&&player.paused)finishMoment();});
 player.addEventListener('ended',()=>{if(moment.player===player)finishMoment();});
 player.addEventListener('timeupdate',()=>{if(moment.player===player&&moment.until!==null&&player.currentTime>=moment.until)player.pause();});
}
watchPlayer(moment.audio);watchPlayer($('audio'));
// Show the transcript at this moment and play it when the meeting has audio.
function showMoment(stamp) {
 const seconds=stampSeconds(stamp); let index=detail.transcript.findIndex(s=>time(s.start)===stamp);
 if(index<0) index=detail.transcript.findIndex(s=>s.end>=seconds);
 switchTab('transcript'); const row=transcriptElement(index);
 if(row){row.scrollIntoView({block:'center'});row.classList.add('evidence-highlight');setTimeout(()=>row.classList.remove('evidence-highlight'),1800);}
 if(detail.files.includes('recording.wav')&&$('audio').paused)$('audio').currentTime=seconds;
}
function showSeconds(seconds) {
 let index=-1; detail.transcript.forEach((segment,i)=>{if(segment.start<=seconds+0.5)index=i;});
 switchTab('transcript'); const row=transcriptElement(Math.max(0,index));
 if(row&&detail.transcript.length){row.scrollIntoView({block:'center'});row.classList.add('evidence-highlight');setTimeout(()=>row.classList.remove('evidence-highlight'),1800);}
 if(detail.files.includes('recording.wav')&&$('audio').paused)$('audio').currentTime=seconds;
}
// A note's time: listen in place, or show the moment in the transcript.
function stampButton(stamp) {
 const box=el('span','stamp-group'),show=btn('quiet stamp-show');show.append(icon('jump'));show.title='Show '+stamp+' in the transcript';show.setAttribute('aria-label',show.title);show.onclick=()=>showMoment(stamp);
 const segment=segmentAt(stamp);box.append(listenButton(detail.id,segment?segment.start:stampSeconds(stamp),{label:stamp,until:segment?.end,className:'stamp'}),show);return box;
}
// AI notes cite moments as (00:29:46); make them links to the transcript.
function linkedText(target,text) { text.split(/\(?\b(\d{2}:\d{2}:\d{2})\b\)?/).forEach((part,i)=>target.append(i%2?stampButton(part):document.createTextNode(part))); return target; }
const FIELD_TITLES={summary:'Summary',decisions:'Decisions',updates:'Updates on work in progress',next_steps:'Agreed next steps',needs_decision:'Questions for your decision',tasks:'Tasks',open_questions:'Unresolved questions',observations:'Private observations',discussion:'Discussion'};
// A discussion topic holds its points, so it is no list of statements like the other fields.
const ITEM_FIELDS=Object.keys(FIELD_TITLES).filter(field=>!['tasks','discussion'].includes(field));
// Notes cite a segment's start in whole seconds, and the previous segment often still runs then.
// So a segment that starts in that second wins; more of them form one span.
function segmentAt(stamp) {
 const seconds=stampSeconds(stamp); let rows=detail.transcript.filter(s=>Math.floor(s.start)===seconds);
 if(!rows.length) rows=detail.transcript.filter(s=>s.start<=seconds&&seconds<s.end).slice(0,1);
 if(!rows.length) return null;
 const speakers=new Set(rows.map(s=>s.speaker||''));
 return {start:rows[0].start,end:rows.at(-1).end,text:rows.map(s=>s.text.trim()).join(' '),speaker:speakers.size===1?rows[0].speaker:''};
}
function sourceBlock(stamp,{panels=null}={}) {
 const box=el('div','note-source');
 if(!stamp) { box.append(el('span','no-source','No source moment')); return box; }
 const segment=segmentAt(stamp);
 box.append(momentButton(stamp,segment));
 if(segment) { const quote=el('button','quote',(segment.speaker?segment.speaker+': ':'')+'“'+segment.text+'”'); quote.type='button'; quote.title='Show in the transcript'; quote.onclick=()=>showMoment(stamp);if(panels){box.append(cardDisclosure('Source quotation','quote',[quote],panels));return box;}const evidence=el('details','source-quote'),summary=el('summary','detail-control');summary.title='Source quotation';summary.setAttribute('aria-label','Source quotation');summary.append(icon('quote'),el('span','sr-only','Source quotation'));evidence.append(summary,quote);box.append(evidence); }
 return box;
}
function momentButton(stamp,segment=segmentAt(stamp)) {
 // Play only the cited segment and stay in the notes.
 if(detail.files.includes('recording.wav'))return listenButton(detail.id,segment?segment.start:stampSeconds(stamp),{label:stamp,until:segment?.end,className:'quiet stamp',title:'Play this moment'});
 const show=btn('quiet stamp',stamp);show.title='Show this moment in the transcript';show.onclick=()=>showMoment(stamp);return show;
}
// A summary paragraph joins facts said at different moments: each one links to where it was said (2026-12-16).
function moreMoments(item) {
 const more=item.evidence_timestamps||[];if(!more.length)return '';
 const box=el('div','note-moments');box.append(el('span','hint','Also at'),...more.map(stamp=>momentButton(stamp)));return box;
}
let notesBase=null;
const NOTE_FIELDS=['summary','decisions','updates','next_steps','needs_decision','tasks','open_questions','observations','discussion'];
// Send only the sections that changed, with how they looked before. The server refuses a section that
// someone else changed meanwhile, so an older copy never undoes newer changes.
async function saveMinutes(base) {
 const fields={}, before={};
 for(const field of NOTE_FIELDS) if(JSON.stringify(detail.minutes[field]||[])!==JSON.stringify(base[field]||[])){fields[field]=detail.minutes[field]||[];before[field]=base[field]||[];}
 if(Object.keys(fields).length) detail=await api('/api/meetings/'+selected+'/edit',{minutes_fields:fields,minutes_base:before,minutes_revision:detail.minutes_revision});
 dirtyNotes=false;detailChangedWhileEditing=false; notesBase=null; lastFingerprint=JSON.stringify(detail); renderDetail();
}
function reviewBadge(item,busy) {
 const checked=item.review==='verified', badge=el('span','review-state'),action=btn('quiet small-action',checked?'Undo check':'Check against source');
 badge.append(checked?statusMark('verified','Checked against the source','verified'):statusBadge({tone:'warn',label:'Needs check'}));
 action.disabled=busy||notesEditing;action.title=checked?'Undo your source check':'Mark as checked after comparing with the source';
 action.onclick=()=>perform(async()=>{const base=structuredClone(detail.minutes),previous=item.review;item.review=checked?'ai':'verified';try{await saveMinutes(base);}catch(e){item.review=previous;throw e;}});
 badge.append(compactAction(action,checked?'restore':'verified'));return badge;
}

// Edit or delete one statement of the saved notes without the full notes editor.
function noteButtons(items,index,textNode,busy,title){
 const item=items[index],edit=el('button','quiet small-action','Edit'),remove=el('button','quiet small-action danger-text','Delete');edit.type=remove.type='button';edit.disabled=remove.disabled=busy||notesEditing;
 const commit=async change=>{const base=structuredClone(detail.minutes);change();try{await saveMinutes(base);}catch(e){detail.minutes=base;renderDetail();throw e;}};
 // A person wrote the new wording, so it counts as checked.
 edit.onclick=()=>inlineEdit(textNode,item.text,value=>commit(()=>{item.text=value;item.review='verified';}),'Edit '+title);
 remove.onclick=()=>perform(async()=>{if(!(await ask('Delete this statement from '+title+'?\n\n'+item.text,{ok:'Delete',danger:true})))return;await commit(()=>items.splice(index,1));toast('Deleted');});
 return [compactAction(edit,'edit'),compactAction(remove,'trash')];
}
// A decision keeps why it was taken, an open question what is known about it (2026-11-13). Null means that the
// meeting gave none; notes from before these fields have no key and show nothing.
const EXPLANATIONS={decisions:'rationale',open_questions:'context'};
function noteExplanation(field,item){
 const name=EXPLANATIONS[field];if(!name||!(name in item))return null;
 const text=String(item[name]||'').trim();
 if(!text)return name==='rationale'?el('p','note-explanation empty','No reason was given in the meeting.'):null;
 return linkedText(el('p','note-explanation'),text);
}
function noteSection(minutes,field,title,busy,hint) {
 const section=el('section','note-section'+(field==='observations'?' private-notes':''));
 section.append(el('h3','',title)); if(hint) section.append(el('p','hint',hint));
 const items=minutes[field]=minutes[field]||[];
 if(!notesEditing) {
  if(!items.length) section.hidden=true;
  else { const list=el('ul','note-list');const entries=field==='decisions'?AtlantaTasks.meetingGroups(items).map(({task,index,mentions})=>({item:task,index,mentions})):items.map((item,index)=>({item,index,mentions:[item]})); entries.forEach(({item,index,mentions})=>{ const li=el('li','note-item'+(item.review==='verified'?' verified':'')), meta=el('div','note-meta'), decision=field==='decisions'&&state.settings?.meeting_task_ai&&detail.items?.[item.item_id];
   if(decision) meta.append(decisionBadge(decision));
   // The line and its place (2026-12-20): a selection in the notes knows which lines it covers.
   li.setAttribute('data-note-field',field);li.setAttribute('data-note-index',String(index));
   // The projects of this line (2026-12-20): the person's choice in any meeting; the meeting keeps its own project.
   if(typeof noteProjectPicker==='function'&&!busy)meta.append(noteProjectPicker(field,index));
   const noteText=linkedText(el('p','note-text'),decision?.text||item.text),actions=decision?editDeleteButtons(decision,noteText):noteButtons(items,index,noteText,busy,title);for(const action of actions){action.disabled=busy;for(const inner of action.querySelectorAll?.('button')||[])inner.disabled=busy||inner.disabled;}meta.append(decision?'':reviewBadge(item,busy),mentions.length===1?sourceBlock(item.evidence_timestamp):'',mentions.length===1?moreMoments(item):'',...actions);
   // An unanswered question of the notes is often work in disguise: Make task turns it into a task for
   // someone, and the task keeps this meeting and moment as its source (2026-11-14).
   if(['open_questions','needs_decision'].includes(field)&&!decision){
    const questionId=detail.question_items?.[field+':'+index],question=detail.items?.[questionId];
    if(questionId)li.setAttribute('data-question-id',questionId);
    // Answer… opens the question panel from the notes line (2026-12-19); an untracked line becomes tracked only on Save.
    const answerNow=btn('secondary small-action',question?'Open question':'Answer…',()=>perform(()=>answerQuestion({text:item.text,source:{meeting_id:detail.id,evidence_timestamp:item.evidence_timestamp||null},item_id:questionId||null})));answerNow.disabled=busy;meta.append(compactAction(answerNow,question?'external':'check',{label:true}));
    if(question?.status==='answered')meta.append(statusBadge({tone:'ok',label:'Answered'}),el('span','question-answer',question.answer));
    else{const make=btn('secondary small-action','Create task');make.disabled=busy;make.title='Turn this question into a task for someone; the task stays linked to the question';make.onclick=()=>perform(()=>openManualTask(detail.id,{text:item.text,evidence:item.evidence_timestamp||null,questionSource:{field,index,text:item.text,evidence_timestamp:item.evidence_timestamp||null},minutesRevision:detail.minutes_revision}));meta.append(compactAction(make,'taskAdd'));
     if(questionId){const link=btn('secondary small-action','Link to existing task',()=>perform(()=>linkExistingTask(question,'derives_from')));link.disabled=busy;meta.append(compactAction(link,'link'));}}
    for(const id of detail.question_tasks?.[questionId]||[]){const task=detail.items[id];if(task)meta.append(btn('quiet small-action','Task: '+task.text,()=>perform(()=>openTaskPanel(id))));}
   }
   if(field==='decisions'){
    const decisionId=detail.decision_items?.[String(index)]||item.item_id;
    if(decisionId)li.setAttribute('data-decision-id',decisionId);
    const make=btn('secondary small-action','Create task');make.disabled=busy;make.title='Create a task to carry out this decision; the task stays linked to the decision';
    make.onclick=()=>perform(()=>openManualTask(detail.id,{text:item.text,details:item.rationale||'',evidence:item.evidence_timestamp||null,decisionSource:{index,text:item.text,evidence_timestamp:item.evidence_timestamp||null},minutesRevision:detail.minutes_revision}));meta.append(compactAction(make,'taskAdd'));
    if(decisionId&&detail.items?.[decisionId]){const link=btn('secondary small-action','Link to existing task',()=>perform(()=>linkExistingTask(detail.items[decisionId],'implements')));link.disabled=busy;meta.append(compactAction(link,'link'));}
    for(const id of detail.decision_tasks?.[decisionId]||[]){const task=detail.items[id];if(task)meta.append(btn('quiet small-action','Task: '+task.text,()=>perform(()=>openTaskPanel(id))));}
   }
   if(decision&&decisionState(decision).action){const accept=btn('primary small-action',decisionState(decision).action);accept.disabled=busy;accept.onclick=()=>perform(()=>changeItem(decision,{status:'accepted'}));meta.append(compactAction(accept,'verified'));} const tools=el('div','card-tools');for(const action of actions)tools.append(action);for(const action of meta.querySelectorAll(':scope > .card-action'))tools.append(action);li.append(noteText,tools);const why=noteExplanation(field,item);if(why)li.append(why);li.append(meta);if(mentions.length>1){const evidence=el('details','item-history meeting-task-evidence');evidence.append(el('summary','',mentions.length+' mentions in this meeting'));for(const mention of mentions)evidence.append(el('p','',mention.text),sourceBlock(mention.evidence_timestamp));li.append(evidence);}
   if(decision&&decision.links.length>1){const also=meetingChips(decision,detail.item_meetings,detail.id);also.prepend(el('span','hint','Also in'));li.append(also);}
   if(field==='decisions'&&state.settings?.meeting_task_ai&&item.link&&!item.item_id) li.append(linkCard({meeting_id:detail.id,kind:'decision',field,index,mention:item,text:item.text,candidates:item.link.candidates},detail.item_meetings,detail.items||{}));
   list.append(li); }); section.append(list); }
  return section;
 }
 const list=el('div','item-editors'), stamps=[...new Set(detail.transcript.map(s=>time(s.start)))];
 function draw() { list.replaceChildren(); items.forEach((item,index)=>{
  const row=el('div','task-editor'), area=el('textarea');
  area.value=item.text; area.rows=Math.max(2,Math.ceil(item.text.length/90)); area.disabled=busy; area.setAttribute('aria-label',title+' '+(index+1));
  area.oninput=()=>{item.text=area.value;markNotes();};
  const bottom=el('div','task-bottom'), select=el('select'), remove=el('button','quiet','Remove');
  select.setAttribute('aria-label','Source for '+title+' '+(index+1)); select.disabled=busy; select.append(option('No source moment',''),...stamps.map(stamp=>option(stamp,stamp)));
  select.value=item.evidence_timestamp||''; select.onchange=()=>{item.evidence_timestamp=select.value||null;if(item.evidence_timestamps)item.evidence_timestamps=item.evidence_timestamps.filter(m=>m!==item.evidence_timestamp);markNotes();draw();};
  remove.type='button'; remove.disabled=busy; remove.onclick=()=>{items.splice(index,1);markNotes();draw();};
  bottom.append(el('label','','Source'),select);
  for(const stamp of item.evidence_timestamps||[]){const drop=btn('quiet small-action note-moment-remove',stamp+' ×');drop.disabled=busy;drop.title='Remove this moment';drop.setAttribute('aria-label','Remove the moment '+stamp);drop.onclick=()=>{item.evidence_timestamps=item.evidence_timestamps.filter(m=>m!==stamp);markNotes();draw();};bottom.append(drop);}
  bottom.append(remove); row.append(area);
  const name=EXPLANATIONS[field];if(name){const label=el('label','note-explanation-editor'),why=el('textarea');why.value=item[name]||'';why.rows=2;why.disabled=busy;why.placeholder=name==='rationale'?'Why it was decided, and how people reacted':'Who asked, what is known, what is unclear';why.oninput=()=>{if(why.value.trim())item[name]=why.value;else delete item[name];markNotes();};label.append(el('span','',name==='rationale'?'Reason':'Context'),why);row.append(label);}
  row.append(bottom); list.append(row); }); }
 draw();
 // A statement that you write yourself needs no AI check.
 const add=el('button','secondary','＋ Add'); add.type='button'; add.disabled=busy; add.onclick=()=>{items.push({text:'',evidence_timestamp:null,review:'verified'});markNotes();draw();list.lastElementChild?.querySelector('textarea').focus();};
 section.append(list,add); return section;
}
// Old one-line tasks: the AI writes a title, the text becomes the description, and only the titles a person keeps are saved.
// The same rule as the server: accepted, visible tasks without a description. Proposals and hidden tasks are never sent.
function untitledTask(item){return item.kind==='task'&&item.acceptance_state!=='proposed'&&!item.dismissed&&!String(item.details||'').trim()&&!!String(item.text||'').trim();}
let taskTitleRun=null,taskTitlePreview=null;
async function openTaskTitles(){
 const preview=await api('/api/task-titles/preview',{});taskTitlePreview=preview;taskTitleRun=null;
 $('task-titles-list').replaceChildren();$('task-titles-status').hidden=true;$('task-titles-apply').hidden=$('task-titles-stop').hidden=true;
 $('task-titles-target').textContent=!preview.count?'Every task already has a description.':preview.ai_available?'Atlanta sends the text of '+AtlantaUX.count(preview.count,'task')+' ('+preview.characters+' characters) to '+preview.target.model+(preview.target.base_url?' at '+preview.target.base_url:'')+'. Proposals and hidden tasks are not sent.':preview.ai_unavailable_reason;
 $('task-titles-generate').hidden=false;$('task-titles-generate').disabled=!preview.ai_available||!preview.count;
 editorDirty.clear('dialog:task-titles-dialog');$('task-titles-dialog').showModal();
}
async function pollTaskTitles(id){
 while(taskTitleRun===id&&$('task-titles-dialog').open){
  const job=await api('/api/task-titles/status?id='+encodeURIComponent(id));if(taskTitleRun!==id)return;
  $('task-titles-status').hidden=false;$('task-titles-status').textContent=job.error?job.status+' · '+job.error:job.status;
  if(!job.running){taskTitleRun=null;$('task-titles-stop').hidden=true;if(job.proposals?.length)renderTaskTitles(job.proposals);else{$('task-titles-generate').hidden=false;if(!job.error&&job.status!=='Cancelled')$('task-titles-status').textContent='The AI returned no new titles.';}return;}
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
}
function renderTaskTitles(rows){
 const list=$('task-titles-list');list.replaceChildren(el('p','hint',AtlantaUX.count(rows.length,'title')+' to review. Edit a title, or clear its check box to keep the task as it is.'));
 for(const row of rows){
  const line=el('label','task-title-row'),check=el('input'),title=el('input'),fields=el('div','task-title-fields');
  check.type='checkbox';check.checked=true;check.setAttribute('aria-label','Apply the title for: '+row.text);
  title.value=row.title;title.maxLength=200;title.setAttribute('aria-label','Title for: '+row.text);title.oninput=()=>{check.checked=!!title.value.trim();};
  fields.append(title,el('p','task-description',row.text));line.append(check,fields);line.taskTitle={row,check,title};list.append(line);
 }
 $('task-titles-apply').hidden=false;
}
$('task-titles-open').onclick=()=>perform(openTaskTitles);
$('task-titles-generate').onclick=()=>perform(async()=>{const job=await api('/api/task-titles/start',{approved:true,preview_token:taskTitlePreview.preview_token});taskTitleRun=job.id;$('task-titles-generate').hidden=true;$('task-titles-stop').hidden=false;pollTaskTitles(job.id);});
$('task-titles-stop').onclick=()=>perform(async()=>{if(taskTitleRun)await api('/api/task-titles/cancel',{id:taskTitleRun});});
$('task-titles-close').onclick=()=>$('task-titles-dialog').close();
$('task-titles-dialog').addEventListener('close',()=>{if(taskTitleRun)api('/api/task-titles/cancel',{id:taskTitleRun}).catch(()=>{});taskTitleRun=null;});
$('task-titles-apply').onclick=()=>perform(async()=>{
 const changes=[...$('task-titles-list').querySelectorAll('.task-title-row')].map(line=>line.taskTitle).filter(t=>t.check.checked&&t.title.value.trim()).map(t=>({id:t.row.id,revision:t.row.revision,text:t.row.text,title:t.title.value.trim()}));
 if(!changes.length){toast('Choose at least one title');return;}
 const result=await api('/api/task-titles/apply',{changes});
 editorDirty.clear('dialog:task-titles-dialog');$('task-titles-dialog').close();await refreshAfterItemChange();
 toast(AtlantaUX.count(result.applied,'task')+' updated'+(result.skipped?' · '+result.skipped+' changed meanwhile and stayed as they were':''));
});
function changeText(field,item) { return field==='tasks'?[item.task,item.details,item.owner,item.topic,item.deadline&&'said: '+item.deadline,item.due_date&&date(item.due_date)].filter(Boolean).join(' · '):field==='discussion'?item.topic+': '+item.points.map(point=>point.text).join(' · '):[item.text,item.person,item.topic,item.rationale&&'Reason: '+item.rationale,item.context&&'Context: '+item.context].filter(Boolean).join(' · '); }
async function reviewNotes(action,accept) {
 detail=await api('/api/meetings/'+selected+'/notes-review',{action,accept,revision:detail.minutes_proposal.revision});
 lastFingerprint=JSON.stringify(detail); if($('review-dialog').open) $('review-dialog').close(); renderDetail();
}
function consolidationProof(audit){
 if(audit.status==='failed'){const note=el('p','notice warning consolidation-failed','Some statements may appear twice. The AI could not merge the repeated statements of '+AtlantaUX.count(audit.parts||0,'part')+' of this long meeting. Choose Generate notes to try again; finished parts are reused.');
  // The technical reason helps support, not the reader of the notes.
  if(audit.error)note.title='Technical reason: '+audit.error;return note;}
 const box=el('details','consolidation-proof'),groups=Object.values(audit.groups||{}).filter(group=>(group.members||[]).length>1);
 box.append(el('summary','','Consolidation evidence · '+(audit.merged||0)+((audit.merged||0)===1?' repeated statement grouped':' repeated statements grouped')));
 box.append(el('p','hint','AI grouped extracted statements. Review the original wording and moments below; grouping does not confirm a task or decision.'));
 const candidates=new Map((audit.candidates||[]).map(fact=>[fact.id,fact]));
 for(const group of groups){const row=el('section','consolidation-group');row.append(el('strong','',FIELD_TITLES[group.field]||group.field));
  for(const id of group.members||[]){const fact=candidates.get(id);if(!fact)continue;const item=el('div','consolidation-source'),value=fact.value||{};item.append(el('span','',value.task||value.text||''));
   if(value.owner)item.append(el('span','hint',' · '+value.owner));if(value.evidence_timestamp)item.append(stampButton(value.evidence_timestamp));
   const quotes=el('details');quotes.append(el('summary','','Original transcript'));for(const evidence of fact.evidence||[])quotes.append(el('blockquote','',evidence.text));item.append(quotes);row.append(item);
  }box.append(row);
 }
 if(audit.rejected?.length)box.append(el('p','notice',audit.rejected.length+' proposed merges were kept separate because their details differ. Review tasks, owners, dates and environments.'));
 return box;
}
function openReview() {
 const proposal=detail.minutes_proposal, body=$('review-body'), choices=new Map(); body.replaceChildren(); clearError();
 if(proposal.consolidation)body.append(consolidationProof(proposal.consolidation));
 for(const field of Object.keys(FIELD_TITLES)) {
  const list=proposal.changes.filter(change=>change.field===field); if(!list.length) continue;
  const section=el('section','review-section'); section.append(el('h3','',meetingType(detail).sections.find(s=>s.key===field)?.title||FIELD_TITLES[field]));
  for(const change of list) {
   const row=el('label','review-change '+change.kind), box=el('input'), main=el('div'), checked=change.current?.review==='verified';
   // Additions and AI-only edits are preselected; edits of checked statements are not. A removal is preselected only
   // for an unchecked AI statement that is no task or decision: otherwise a reworded statement stayed next to the new one.
   // Removing a task or decision can delete its item, so a person chooses it.
   box.type='checkbox'; box.checked=change.kind==='added'||['changed','source','replace'].includes(change.kind)&&!checked||change.kind==='removed'&&!checked&&!['tasks','decisions'].includes(field); choices.set(change.id,box);
   main.append(el('span','change-kind',{added:'New',changed:'Changed',source:'Source changed',removed:'Not in the new notes',replace:'Replace overview'}[change.kind]+(checked?' · you checked the saved version':'')));
   if(change.kind==='source'){
    // The same words with another moment or quote: show the old and the new proof.
    main.append(el('p','',changeText(field,change.current)));
    const proof=item=>[...(field==='discussion'?item.points.map(point=>point.evidence_timestamp).filter(Boolean):[item.evidence_timestamp,...(item.evidence_timestamps||[])]),item.quote&&'„'+item.quote+'“'].filter(Boolean).join(' · ')||'no source';
    main.append(el('del','',proof(change.current)),el('ins','',proof(change.proposed)));
   } else {
    if(change.current) main.append(el(['removed','changed','replace'].includes(change.kind)?'del':'p','',changeText(field,change.current)));
    if(change.proposed) main.append(el('ins','',changeText(field,change.proposed)));
   }
   const stamp=(change.proposed||change.current).evidence_timestamp; if(stamp) main.append(sourceBlock(stamp));
   if(change.kind==='replace')main.append(el('p','hint','Apply the new overview as a whole. The saved version is kept in history.'));
   row.append(box,main); section.append(row);
  }
  body.append(section);
 }
 $('review-apply').onclick=()=>perform(async()=>{await reviewNotes('apply',[...choices].filter(([,box])=>box.checked).map(([id])=>id));toast('Notes updated · the previous version is kept in versions/');});
 $('review-discard').onclick=()=>perform(async()=>{if(!(await ask('Discard the new AI notes? Your saved notes stay as they are.',{ok:'Discard',danger:true})))return;await reviewNotes('discard',[]);toast('New AI notes discarded');});
 for(const id of ['review-apply','review-discard'])protectDialogAction($('review-dialog'),$(id));
 $('review-dialog').showModal();
}
$('review-close').onclick=()=>$('review-dialog').close();
function transcriptRefreshBanner(busy) {
 const banner=el('div','notice proposal-banner'),button=btn('secondary','Update notes & tasks');button.disabled=busy||dirtyTranscript||dirtyNotes||itemEditing;
 banner.append(el('span','',detail.notes_refresh_error|| (busy?'Updating notes and tasks from the corrected transcript…':'The transcript changed. When you finish your corrections, update the notes and tasks.')));if(!busy)banner.append(button);
 button.onclick=()=>perform(async()=>{if(state.settings.summarizer==='none'){openSettings('notes');return;}await api('/api/meetings/'+detail.id+'/process',{action:'summarize'});await openMeeting(detail.id,true);});return banner;
}
function renderTranscriptRefresh(busy) {
 const target=$('transcript-refresh-status');target.replaceChildren();target.hidden=!(detail.minutes_proposal||detail.notes_need_refresh||detail.notes_refresh_error);
 if(!target.hidden)target.append(detail.minutes_proposal?proposalBanner(busy):transcriptRefreshBanner(busy));
}
function proposalBanner(busy) {
 const proposal=detail.minutes_proposal, count=proposal.changes.length, banner=el('div','notice proposal-banner');
 banner.append(el('span','',count?'New AI notes are ready · '+count+(count===1?' change':' changes')+' to review. Your saved notes have not changed.':'The new AI notes match your saved notes.'));
 const button=el('button','secondary',count?'Review changes':'Clear update'); button.type='button'; button.disabled=busy||notesEditing;
 button.onclick=count?openReview:()=>perform(()=>reviewNotes('discard',[]));
 banner.append(button); return banner;
}
function taskRow(task,index,busy,mentions=[task]) {
 // Since 2026-11-12 the AI stops at the notes unless Settings → AI turns meeting tasks on: a task line is text,
 // and the person makes the tasks they keep with Create task. Hidden AI proposals show as plain lines.
 const handMade=!state.settings?.meeting_task_ai;
 if(task.link&&!task.item_id&&!handMade){const box=el('div','link-card');box.append(el('span','meeting-task-kind','Possible task match'),el('p','link-text',task.task),el('p','hint','Not linked yet. Review the suggested match in My Work → Inbox.'));const go=btn('secondary small-action','Open Inbox');go.onclick=()=>perform(openTaskInbox);box.append(go);return box;}
 // The persistent task holds the current state; the mention holds what this meeting said.
 const linked=detail.items?.[task.item_id], item=handMade&&linked?.acceptance_state==='proposed'?undefined:linked, current=item||{text:task.task,owner:task.owner,deadline:task.deadline,due_date:task.due_date,status:task.status};
 const saved=!!item&&item.acceptance_state!=='proposed',pending=item?.acceptance_state==='proposed';
 const today=state.task_summary?.today||new Date().toISOString().slice(0,10), [kind,label]=saved?dueInfo(current,today):['normal',''];
 const row=el('div','tracked-task meeting-task '+kind+(saved?' meeting-task-saved':' meeting-task-suggestion'));row.setAttribute('data-task-stage',saved?'task':pending?'proposal':'suggestion');
 const main=el('div','tracked-main'), meta=el('div','tracked-meta'), panels=el('div','card-expansions'), who=el('span','tracked-owner');
 who.append(avatar(current.owner||''),el('span','',saved?(current.owner||'No owner'):(current.owner?'Suggested owner: '+current.owner:'Owner not specified in notes')));
 meta.append(item?workReviewBadge(item.review_state,item):handMade?'':reviewBadge(task,busy),who,el('span','due-label '+kind,saved?(current.due_date&&current.status!=='done'?label+' · '+date(current.due_date):label):current.due_date?'Suggested due: '+date(current.due_date):current.deadline?'Suggested deadline: '+current.deadline:'No deadline proposed'));
 if(saved&&current.deadline) meta.append(el('span','hint','Said: '+current.deadline));
 if(item&&!current.due_date&&current.deadline){const suggested=AtlantaTasks.suggestDueDate(current.deadline,(detail.created||'').slice(0,10));if(suggested){const applyDue=btn('secondary small-action','Set due '+date(suggested));applyDue.title='Apply the date said in the meeting as the due date';applyDue.onclick=()=>perform(()=>changeItem(item,{due_date:suggested}));meta.append(applyDue);}}
 const evidenceStamp=task.evidence_timestamp||item?.links?.find(l=>l.meeting_id===detail.id&&!l.detached)?.evidence_timestamp;if(evidenceStamp&&mentions.length===1)meta.append(sourceBlock(evidenceStamp,{panels}));
 const stage=el('div','meeting-task-stage');stage.append(el('span','meeting-task-kind',saved?'Task in My Work':pending?'Task proposal':'Suggestion from notes'));if(!saved)stage.append(el('span','hint',pending?'Waiting for acceptance in Inbox':'Not in My Work · create a task to track it'));
 main.append(stage,el('p','tracked-text',current.text||'Untitled task'));
 const description=String((item?item.details:task.details)||'').trim();if(description)meta.append(cardDisclosure('Description','notes',[taskDescription(description)],panels));
 if(item&&item.text!==task.task&&String(item.details||'').trim()!==task.task.trim()) main.append(el('p','hint said-here','Said here: '+task.task));
 if(saved){const workflow=AtlantaTasks.workflow(item),status=el('span','meeting-task-state',AtlantaTasks.STATES[workflow]);status.setAttribute?.('data-state',workflow);status.prepend(icon(workflowIcon(workflow)));meta.prepend(status);}
 panels.hidden=true;main.append(meta,panels);
 if(mentions.length>1){const evidence=el('details','item-history meeting-task-evidence');evidence.append(el('summary','',mentions.length+' mentions in this meeting'));for(const mention of mentions){const citation=el('div','meeting-task-citation');citation.append(el('p','',mention.task),sourceBlock(mention.evidence_timestamp));evidence.append(citation);}main.append(evidence);}
 if(item&&item.links.length>1) { const also=meetingChips(item,detail.item_meetings,detail.id); also.prepend(el('span','hint','Also in')); main.append(also,historyBlock(item,detail.item_meetings)); }
 // A task, for example a corrective action, becomes a GitHub draft or links to an existing issue.
 if(item){const edit=el('button','secondary small-action','Edit task'),remove=el('button','quiet small-action danger-text','Delete');edit.type=remove.type='button';edit.disabled=remove.disabled=busy;edit.onclick=()=>perform(()=>openTaskPanel(item.id));remove.onclick=()=>perform(()=>deleteItem(item));if(item.acceptance_state!=='proposed'){const actions=el('div','action-group task-item-actions');actions.append(compactAction(doneButton(item,busy),item.status==='done'?'restore':'check'),compactAction(edit,'edit'),compactAction(remove,'trash'));main.append(actions);}else main.append(compactAction(edit,'edit'));}
 if(item?.acceptance_state==='proposed'){const accept=el('button','primary small-action','Accept task'),skip=el('button','secondary small-action','Skip proposal');accept.type=skip.type='button';accept.disabled=skip.disabled=busy;accept.onclick=()=>perform(()=>changeItem(item,{acceptance_state:'accepted'}));skip.onclick=()=>perform(()=>changeWithUndo(item,{dismissed:true},'Proposal skipped: '+item.text,{dismissed:false}));const link=btn('secondary small-action','Link to existing task');link.disabled=busy;link.onclick=()=>perform(async()=>{const at=stampSeconds(task.evidence_timestamp||'00:00:00'),first=detail.transcript.findIndex(s=>s.start<=at&&s.end>=at);if(first<0)throw new Error('Select the supporting transcript passage to link this action.');await suggestTask(link,{provider:'meeting',id:detail.id,revision:detail.transcript_revision,first,last:first,link_only:true,proposal_item_id:item.id,proposal_item_revision:item.revision});});const actions=el('div','action-group proposal-actions');compactAction(accept,'check',{label:true});compactAction(link,'link',{label:true});compactAction(skip,'close',{label:true});actions.append(accept,link,skip);main.append(actions);}
 if(item&&item.acceptance_state!=='proposed') meta.append(githubActions({kind:'item',id:item.id},(detail.github_links||[]).filter(l=>l.resource.id===item.id)));
 if(!item){const create=btn('secondary small-action','Create task in My Work…');create.disabled=busy;create.title='Review the title, owner and deadline, then create a task in My Work';create.onclick=()=>perform(()=>openManualTask(detail.id,{text:task.task||'',details:task.details||'',owner:task.owner||'',due:task.due_date||'',mention:index}));const actions=el('div','action-group task-item-actions');actions.append(compactAction(create,'taskAdd',{label:true}));main.append(actions);}
 row.append(el('span'),main); return row;
}
function meetingTaskEmailButton(busy=false){
 const tasks=Object.values(detail.items||{}).filter(item=>item.kind==='task'&&item.acceptance_state!=='proposed'&&!item.dismissed&&(item.links||[]).some(link=>link.meeting_id===detail.id&&!link.detached));
 const button=btn('secondary small-action','Email tasks…');button.disabled=busy||!tasks.length;button.title='Choose tasks from this meeting for one email';
 button.onclick=()=>{
  const list=$('meeting-email-tasks'),save=$('meeting-email-continue'),selected=new Set();list.replaceChildren();
  $('meeting-email-context').textContent=detail.title||'Meeting tasks';
  const update=()=>{save.disabled=!selected.size;save.textContent='Compose email · '+selected.size+' selected';};
  const checks=[];
  for(const task of tasks){const label=el('label','meeting-email-choice'),check=el('input');check.type='checkbox';check.value=task.id;check.onchange=()=>{if(check.checked){if(selected.size>=100){check.checked=false;toast('Select up to 100 tasks');return;}selected.add(task.id);}else selected.delete(task.id);update();};
   const info=el('span');info.append(el('strong','',task.text),el('span','hint',(task.owner||'No owner')+' · '+(task.due_date?date(task.due_date):'No due date')));label.append(check,info);list.append(label);checks.push(check);}
  $('meeting-email-all').onclick=()=>{const all=selected.size===Math.min(tasks.length,100);selected.clear();checks.forEach((check,index)=>{check.checked=!all&&index<100;if(check.checked)selected.add(check.value);});update();};
  save.onclick=()=>perform(async()=>{if(save.disabled)return;save.disabled=true;try{await openTaskEmail([...selected],detail.id);$('meeting-email-dialog').close();}finally{update();}});
  update();$('meeting-email-dialog').showModal();
 };return button;
}
// Summary (2026-12-18, meeting workspace): the summary, decisions and open questions left, the tasks of this meeting and
// the next steps right. It reads the saved notes with the renderers of Notes and Tasks & decisions, so a point keeps its
// moment, a task its round control and a note line its Create task. It sends nothing to AI; edits stay in those tabs.
function renderSummary(busy=false){
 const box=$('summary');box.replaceChildren();const minutes=detail.minutes;
 if(!minutes){box.append(emptyNote('Generate meeting notes to see the summary, decisions and tasks of this meeting.'));return;}
 if(notesEditing){box.append(emptyNote('Save or cancel your note edits in Notes first.'));return;}
 const main=el('div','summary-main'),side=el('div','summary-side');
 if(detail.minutes_proposal||detail.notes_need_refresh||detail.notes_refresh_error)box.append(detail.minutes_proposal?proposalBanner(busy):transcriptRefreshBanner(busy));
 main.append(noteSection(minutes,'summary','Summary',busy),noteSection(minutes,'decisions','Decisions',busy),noteSection(minutes,'open_questions','Unresolved questions',busy));
 const tasks=el('section','note-section summary-tasks'),shown=AtlantaTasks.meetingGroups(minutes.tasks||[]).filter(({task})=>!detail.items?.[task.item_id]?.dismissed);
 tasks.append(el('h3','',meetingType(detail).task_title));
 for(const {task,index,mentions} of shown)tasks.append(taskRow(task,index,busy,mentions));
 if(!shown.length)tasks.append(emptyNote('These notes have no tasks.'));
 tasks.append(btn('quiet small-action','Open Tasks & decisions',()=>switchTab('outcomes')));
 side.append(tasks,noteSection(minutes,'next_steps','Agreed next steps',busy));
 box.append(main,side);
}
function renderNotes(busy=false) {
 $('notes').replaceChildren();$('outcomes').replaceChildren();
 if(!detail.minutes||busy) notesEditing=false;
 for(const name of ['notes','outcomes']) { $('edit-'+name).hidden=notesEditing||!detail.minutes; $('edit-'+name).disabled=busy; $('save-'+name).hidden=$('cancel-'+name).hidden=!notesEditing; $('save-'+name).disabled=!dirtyNotes; }
 if(!detail.minutes) {
  const manual=Object.values(detail.items||{}).filter(i=>i.kind==='task'&&i.links.some(l=>l.meeting_id===detail.id&&l.manual_task));
  for(const item of manual)$('outcomes').append(taskRow({item_id:item.id,task:item.text,review:'verified'},0,busy));
 }
 if(!detail.minutes&&!notesEditing)$('outcomes').prepend(meetingTaskEmailButton(busy));
 if(!detail.minutes) { for(const id of ['notes','outcomes']) $(id).append(emptyNote('Generate meeting notes to see the decisions, tasks, unresolved questions and next steps.')); return; }
 const minutes=detail.minutes;
 if(!notesEditing)$('notes').append(...[notesOverview(minutes),glanceSection(minutes),meetingType(detail).id==='daily'&&dailyTable(minutes),changesSection(busy)].filter(Boolean));
 if(detail.notes_consolidation&&!notesEditing&&!busy)$('notes').append(consolidationProof(detail.notes_consolidation));
 if(detail.minutes_proposal||detail.notes_need_refresh||detail.notes_refresh_error)for(const id of ['notes','outcomes']) $(id).append(detail.minutes_proposal?proposalBanner(busy):transcriptRefreshBanner(busy));
 $('notes').append(noteSection(minutes,'summary','Summary',busy),...(minutes.discussion?.length||notesEditing?[discussionSection(minutes,busy)]:[]),...foldDailySections(typeSections(meetingType(detail),minutes).map(s=>[s.key,noteSection(minutes,s.key,s.title,busy)])),noteSection(minutes,'needs_decision','Questions for your decision',busy));
 $('outcomes').append(noteSection(minutes,'decisions','Decisions',busy));
 // Updates on work that started before the meeting. Older notes have none, so the section shows only when it has content.
 if(minutes.updates?.length||notesEditing)$('outcomes').append(noteSection(minutes,'updates','Updates on work in progress',busy,state.settings?.meeting_task_ai?'Progress, blockers and clarifications about work that started before this meeting. A later step suggests the task each one belongs to.':'Progress, blockers and clarifications about work that started before this meeting. Use them to update your tasks.'));
 const section=el('section','note-section');section.append(el('h3','',meetingType(detail).task_title));if(!notesEditing)section.append(meetingTaskEmailButton(busy));
 const taskLegend=el('p','hint meeting-task-legend');taskLegend.hidden=notesEditing;const taskList=el('div');section.append(taskLegend,taskList);
 function drawTasks() { taskList.replaceChildren(); AtlantaTasks.meetingGroups(minutes.tasks).forEach(({task,index,mentions})=>{
  if(detail.items?.[task.item_id]){taskList.append(taskRow(task,index,true,mentions));return;}
  // A task line of the notes is text (2026-11-12). Owner, dates and state belong to the task, set in its card.
  const box=el('div','task-editor');const text=el('textarea');text.value=task.task;text.disabled=busy;text.setAttribute('aria-label','Task '+(index+1));text.oninput=()=>{task.task=text.value;markNotes();};
  const remove=el('button','quiet','Remove');remove.type='button';remove.disabled=busy;remove.onclick=()=>{minutes.tasks.splice(index,1);markNotes();drawTasks();};
  const bottom=el('div','task-bottom');bottom.append(remove);box.append(text,bottom);taskList.append(box);}); }
 if(!notesEditing) {
  section.hidden=!minutes.tasks.length;
  // Who does what: the tasks by owner, as written meeting notes list them (2026-11-13). One owner needs no headings.
  const shown=AtlantaTasks.meetingGroups(minutes.tasks).filter(({task})=>!detail.items?.[task.item_id]?.dismissed);
  const savedCount=shown.filter(({task})=>{const item=detail.items?.[task.item_id];return item&&item.acceptance_state!=='proposed';}).length;
  taskLegend.textContent=AtlantaUX.count(savedCount,'task')+' in My Work · '+AtlantaUX.count(shown.length-savedCount,'suggestion')+'. Suggestions stay in these notes until you create or accept a task.';
  const owners=AtlantaTasks.ownerGroups(shown,({task})=>detail.items?.[task.item_id]?.owner||task.owner);
  for(const {owner,groups} of owners){
   if(owners.length>1){const head=el('h4','owner-group');head.append(avatar(owner||''),el('span','',owner||'No owner'),el('span','hint',(()=>{const saved=groups.filter(({task})=>{const item=detail.items?.[task.item_id];return item&&item.acceptance_state!=='proposed';}).length;return [saved&&AtlantaUX.count(saved,'task'),groups.length>saved&&AtlantaUX.count(groups.length-saved,'suggestion')].filter(Boolean).join(' · ');})()));taskList.append(head);}
   for(const {task,index,mentions} of groups){const row=taskRow(task,index,busy,mentions);if(owners.length>1)row.classList.add('owner-grouped');taskList.append(row);}
  }
 } else {
  if(minutes.tasks.some(task=>detail.items?.[task.item_id]))section.append(el('p','hint','Linked tasks are edited in their task card. Save or cancel these note edits first.'));
  // New tasks come from Add task or Create task, not from the notes editor: one way to add a task.
  drawTasks();
 }
 $('outcomes').append(section,noteSection(minutes,'open_questions','Unresolved questions',busy),noteSection(minutes,'next_steps','Agreed next steps',busy));
 $('notes').append(
  noteSection(minutes,'observations','Private observations',busy,'Only for you. AI interpretation of risks, unrealistic promises and disagreement. Check it against the recording. Not included in the Markdown export.'));
 if(!notesEditing)$('notes').append(el('p','hint notes-footer','AI notes from the recording of '+date(detail.created)+'. Each point links to the moment it comes from. Check it there before you rely on it.'));
}
// The details of the meeting by topic (2026-11-13): what was said that is no decision, task or question.
// A point has its source moment like any statement; a topic is only a heading.
function renderEarlier(box,data){
 if(!data.meetings.length){box.append(el('p','hint','No earlier meeting '+(data.scope==='project'?'in this project ':'')+'discussed this topic.'));return;}
 for(const row of data.meetings){
  const part=el('div','earlier-meeting'),head=el('p','earlier-head');head.append(openMeetingBtn(row.title,row.meeting_id),el('span','hint',date(row.date)+' · '+row.topic));
  const list=el('ul','discussion-points');
  for(const point of row.points){const li=el('li','discussion-point');li.append(el('span','note-text',point.text));if(point.evidence_timestamp)li.append(el('span','hint',point.evidence_timestamp));list.append(li);}
  if(row.more)list.append(el('li','hint','+'+row.more+' more in that meeting'));
  part.append(head,list);box.append(part);
 }
 if(data.more)box.append(el('p','hint','+'+data.more+' earlier '+(data.more===1?'meeting':'meetings')+'.'));
}
function discussionSection(minutes,busy){
 const section=el('section','note-section discussion-notes'),head=el('h3','','Discussion');section.append(head);
 if(!notesEditing){
  const topics=minutes.discussion||[];head.append(el('span','hint section-count',AtlantaUX.count(topics.length,'topic')));
  for(const topic of topics){
   const box=el('section','discussion-topic'),title=el('h4');title.append(el('span','',topic.topic),el('span','hint',AtlantaUX.count(topic.points.length,'point')));
   const list=el('ul','discussion-points');
   topic.points.forEach((point,index)=>{const li=el('li','discussion-point'),text=linkedText(el('span','note-text'),point.text),actions=noteButtons(topic.points,index,text,busy,'Discussion');li.append(text);if(point.evidence_timestamp)li.append(stampButton(point.evidence_timestamp));for(const action of actions)action.disabled=busy||action.disabled;li.append(...actions);list.append(li);});
   box.append(title,list);
   // Earlier on this topic: the saved notes of earlier meetings, loaded when opened; no AI request (2026-12-02).
   if(detail?.id&&topic.topic){
    const earlier=el('details','discussion-earlier');earlier.append(el('summary','','Earlier on this topic'));let loaded=false;
    earlier.ontoggle=()=>{if(!earlier.open||loaded)return;loaded=true;perform(async()=>{try{renderEarlier(earlier,await api('/api/topics/earlier',{meeting_id:detail.id,topic:topic.topic}));}catch(e){loaded=false;throw e;}});};
    box.append(earlier);
   }
   section.append(box);
  }
  return section;
 }
 const topics=minutes.discussion=minutes.discussion||[],list=el('div','item-editors');
 // A point that you write yourself needs no AI check.
 const point=()=>({text:'',evidence_timestamp:null,review:'verified'});
 function draw(){list.replaceChildren();topics.forEach((topic,t)=>{
  const box=el('div','discussion-editor'),name=el('input'),top=el('div','task-bottom'),removeTopic=btn('quiet','Remove topic');
  name.value=topic.topic;name.disabled=removeTopic.disabled=busy;name.setAttribute('aria-label','Topic '+(t+1));name.oninput=()=>{topic.topic=name.value;markNotes();};
  removeTopic.onclick=()=>{topics.splice(t,1);markNotes();draw();};top.append(name,removeTopic);box.append(top);
  topic.points.forEach((item,p)=>{const row=el('div','task-editor'),area=el('textarea'),bottom=el('div','task-bottom'),remove=btn('quiet','Remove');area.value=item.text;area.rows=Math.max(1,Math.ceil(item.text.length/90));area.disabled=remove.disabled=busy;area.setAttribute('aria-label','Topic '+(t+1)+', point '+(p+1));area.oninput=()=>{item.text=area.value;markNotes();};remove.onclick=()=>{topic.points.splice(p,1);markNotes();draw();};bottom.append(remove);row.append(area,bottom);box.append(row);});
  const add=btn('secondary small-action','＋ Add point');add.disabled=busy;add.onclick=()=>{topic.points.push(point());markNotes();draw();list.children[t]?.querySelectorAll('textarea').forEach((area,i,all)=>{if(i===all.length-1)area.focus();});};box.append(add);list.append(box);});}
 draw();
 const addTopic=btn('secondary','＋ Add topic');addTopic.disabled=busy;addTopic.onclick=()=>{topics.push({topic:'',points:[point()]});markNotes();draw();list.lastElementChild?.querySelector('input').focus();};
 section.append(list,addTopic);return section;
}
// Empty points go; a topic without points goes; a topic without a name keeps its points under "Other".
function cleanDiscussion(topics){return topics.map(topic=>({...topic,topic:topic.topic.trim()||'Other',points:topic.points.filter(point=>point.text.trim())})).filter(topic=>topic.points.length);}
// The outcome and what needs the reader, before the details (2026-12-16). It repeats saved statements; nothing is new here.
function glanceSection(minutes){
 const rows=AtlantaTasks.glance(minutes);if(rows.length<2)return null;
 const section=el('section','note-section notes-glance'),list=el('dl');section.append(el('h3','','At a glance'),list);
 for(const row of rows){const value=el('dd');for(const item of row.items)value.append(citedLine(item));if(row.more)value.append(el('p','hint','+'+row.more+' more'));list.append(el('dt','',row.label),value);}
 return section;
}
function citedLine({text,stamp}){const line=linkedText(el('p','cited-line'),text);if(stamp)line.append(' ',stampButton(stamp));return line;}
const DAILY_COLUMNS=[['progress','Progress'],['today','Today'],['blocked','Blocked by']];
function dailyTable(minutes){
 const rows=AtlantaTasks.dailyByPerson(minutes,[...new Set(detail.transcript.map(s=>s.speaker).filter(name=>name&&!/^SPEAKER[ _-]?\d+$/i.test(name)))]);if(!rows.length)return null;
 const section=el('section','note-section daily-people'),table=el('table','daily-table'),head=el('tr'),body=el('tbody'),top=el('thead');
 for(const title of ['Person',...DAILY_COLUMNS.map(([,label])=>label)]){const cell=el('th','',title);cell.scope='col';head.append(cell);}
 for(const row of rows){const line=el('tr'),person=el('th','',row.person||'No name in the line');person.scope='row';line.append(person);
  for(const [key,label] of DAILY_COLUMNS){const cell=el('td');cell.dataset.label=label;if(row[key].length)cell.append(...row[key].map(citedLine));else cell.append(el('span','hint','—'));line.append(cell);}body.append(line);}
 top.append(head);table.append(top,body);section.append(el('h3','','By person'),table);return section;
}
// The table already shows the plans and the blockers of a daily; the lines with their review controls wait closed.
function foldDailySections(sections){
 const folded=!notesEditing&&meetingType(detail).id==='daily'?sections.filter(([key,section])=>['today','blockers'].includes(key)&&!section.hidden):[];
 if(!folded.length)return sections.map(([,section])=>section);
 const box=el('details','daily-lines');box.append(el('summary','','Plans and blockers, line by line'),...folded.map(([,section])=>section));
 return [box,...sections.filter(row=>!folded.includes(row)).map(([,section])=>section)];
}
// Changes since the previous meeting (2026-12-16): the AI compares two sets of saved notes after the person confirms.
const CHANGE_KINDS={resolved:['Resolved','ok'],changed:['Changed','warn'],progress:['Progress','muted'],continuing:['Still open','warn'],new:['New','muted']};
let changesJob=null,changesTimer=null;
function changesSection(busy=false){
 const data=detail.meeting_changes,saved=data?.saved,job=changesJob?.meeting_id===detail.id?changesJob:null,running=!!job?.running;
 if(!data?.previous&&!saved)return null;
 const section=el('section','note-section meeting-changes'),head=el('div','card-heading');head.append(el('h3','','Changes since the previous meeting'));section.append(head);
 if(data.previous){const run=actionBtn('secondary small-action',running?'Comparing…':saved?'Compare again…':'Compare…',runMeetingChanges);run.disabled=busy||running;head.append(run);}
 if(running){const line=el('p','notice','The AI compares the notes of the two meetings.');line.append(' ',actionBtn('quiet small-action','Stop',async()=>{changesJob=await api('/api/meeting-changes/stop',{job:job.id});renderMeetingTab();}));section.append(line);}
 else if(job?.error)section.append(el('p','error',job.error));
 if(!saved){const line=el('p','hint','Compare these notes with ');line.append(openMeetingBtn(data.previous.title,data.previous.id),' · '+date(data.previous.date)+'. Atlanta shows what it sends before it asks the AI.');section.append(line);return section;}
 const previous=row=>sourceChip({meeting_id:saved.previous.id,meeting_title:'Before',timestamp:row.timestamp});
 section.append(el('p','hint','Compared with '+saved.previous.title+' · '+date(saved.previous.date)+' · by '+saved.model+' · check both moments before you rely on a change'));
 if(saved.stale)section.append(el('p','notice warning','The notes changed after this comparison, or there is a newer earlier meeting. Choose Compare again to include the changes.'));
 const list=el('ul','change-list');
 for(const row of saved.changes){const li=el('li'),[label,tone]=CHANGE_KINDS[row.kind],facts=el('div','note-meta');facts.append(statusBadge({tone,label}));if(row.previous?.timestamp)facts.append(previous(row.previous));if(row.current.timestamp)facts.append(stampButton(row.current.timestamp));
  li.append(el('p','note-text',row.text));const said=line=>[line.person||line.owner,line.topic].filter(Boolean).join(' · ');if(row.previous)li.append(el('p','hint','Before: '+[said(row.previous),row.previous.text].filter(Boolean).join(' · ')));li.append(el('p','hint','Now: '+[said(row.current),row.current.text].filter(Boolean).join(' · ')),facts);list.append(li);}
 section.append(saved.changes.length?list:emptyNote('The AI found no changes between these notes.'));
 if(saved.unmatched.length){const box=el('details','changes-unmatched'),open=el('ul','change-list');box.append(el('summary','',AtlantaUX.count(saved.unmatched.length,'earlier open point')+' without a match'),el('p','hint','The comparison found nothing about these in the new notes. This does not mean that they are done or forgotten.'),open);
  for(const row of saved.unmatched){const li=el('li');li.append(el('p','note-text',[row.text,row.person||row.owner,row.topic].filter(Boolean).join(' · ')));if(row.timestamp)li.append(previous(row));open.append(li);}section.append(box);}
 return section;
}
async function runMeetingChanges(){
 const meetingId=detail.id,preview=await api('/api/meeting-changes/preview',{meeting_id:meetingId});
 if(!preview.size.fits)return error('These notes need about '+preview.size.tokens.toLocaleString('en-GB')+' tokens, and the model context is '+preview.size.context.toLocaleString('en-GB')+' tokens. Increase the model context in Settings → Notes & AI, or use a model with a larger context.');
 if(!(await ask('Compare with the previous meeting?\n\nPrevious meeting: '+preview.previous.title+' · '+date(preview.previous.date)+'.\nAtlanta sends the saved notes of both meetings ('+preview.characters+' characters) to '+preview.model+(preview.base_url?' at '+preview.base_url:'')+'. The notes hold names.\nIt does not send the transcripts or your private observations.\nThe result stays on this Mac and changes no task.',{ok:'Compare'})))return;
 changesJob=await api('/api/meeting-changes/start',{meeting_id:meetingId,approval:preview.approval});
 if(detail?.id===meetingId)renderMeetingTab();
 pollMeetingChanges();
}
function pollMeetingChanges(){
 clearTimeout(changesTimer);if(!changesJob)return;
 changesTimer=setTimeout(()=>perform(async()=>{
  changesJob=await api('/api/meeting-changes/status?job='+changesJob.id);
  if(changesJob.running){pollMeetingChanges();return;}
  if(changesJob.status==='Ready')toast('Comparison ready');
  else if(changesJob.error)toast('Comparison failed: '+changesJob.error);
  await reloadMeeting(changesJob.meeting_id);
 }),2000);
}
// The notes open with who spoke and what they hold, as written meeting notes do (2026-11-13).
// Speaker labels that nobody named (SPEAKER_00) are not people, so they are not listed.
function notesOverview(minutes){
 const box=el('dl','notes-overview'),names=[...new Set(detail.transcript.map(s=>s.speaker).filter(name=>name&&!/^SPEAKER[ _-]?\d+$/i.test(name)))];
 if(names.length)box.append(el('dt','','Present'),el('dd','',names.join(', ')));
 const counts=[[AtlantaTasks.meetingGroups(minutes.tasks||[]).length,'task'],[AtlantaTasks.meetingGroups(minutes.decisions||[]).length,'decision'],[(minutes.open_questions||[]).length,'open question']].map(([n,word])=>AtlantaUX.count(n,word)).join(' · ');
 const holds=btn('quiet notes-holds',counts);holds.title='Show the tasks and decisions';holds.onclick=()=>switchTab('outcomes');
 const value=el('dd');value.append(holds);box.append(el('dt','','Holds'),value);return box;
}
function shortDuration(seconds) {
 seconds=Math.max(0,Math.round(seconds||0));const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60,rest=seconds%60;
 return (hours?hours+'h ':'')+(minutes||hours?minutes+'m ':'')+rest+'s';
}
function metric(label,value) { const box=el('div','metric');box.append(el('strong','',String(value)),el('span','',label));return box; }
function seekEvidence(item) {
 if(detail.files.includes('recording.wav')&&$('audio').paused) $('audio').currentTime=item.timestamp||0;
 switchTab('transcript');const row=transcriptElement(item.segment_index);if(row){row.scrollIntoView({block:'center'});row.classList.add('evidence-highlight');setTimeout(()=>row.classList.remove('evidence-highlight'),1800);}
}
function speakerStats(target,rows,global=false) {
 target.replaceChildren();if(!rows.length){target.append(emptyNote('No diarized speaker time is available for this recording.'));return;}
 // Without diarized audio every talk-time number is zero; show only what is known.
 const timed=rows.some(row=>row.talk_seconds>0);
 if(!timed)target.append(el('p','hint','No talk time. Talk time needs a recording with speaker diarization; imported transcripts have none.'));
 for(const row of rows) {
  const box=el('div','speaker-stat'),heading=el('div','speaker-stat-heading'),name=el('div','tracked-owner');
  name.append(speakerBadge(el('span'),row.speaker),el('strong','',row.speaker));if(row.meeting_title)name.append(el('span','hint speaker-meeting','· '+row.meeting_title));heading.append(name);box.append(heading);
  if(timed){heading.append(el('span','',shortDuration(row.talk_seconds)+' · '+row.talk_percent+'%'));const bar=el('div','talk-bar'),fill=el('span');fill.style.width=Math.max(0,Math.min(100,row.talk_percent))+'%';bar.append(fill);box.append(bar);}
  const facts=timed?['Speech intervals: '+row.turns,'Longest interval: '+shortDuration(row.longest_monologue_seconds)]:[];
  if(global)facts.push('Meetings: '+row.meetings);
  box.append(el('p','speaker-stat-meta',facts.join(' · ')));target.append(box);
 }
}
// Team analysis (2026-11-13): the person who runs Atlanta asked for it about their own meetings. It is private:
// not in the notes, exports, search or emails. Two requests go to the Notes & AI provider after the person confirms.
const TEAM_PERSON_FIELDS=[['ownership','Ownership'],['proactivity','Proactivity'],['reporting','Reporting']];
const TEAM_COACHING=[['keep','Keep'],['change','Change'],['develop','Develop']];
let teamAnalysisJob=null,teamAnalysisTimer=null;
function teamObservations(rows){
 if(!rows?.length)return el('p','empty-note','Nothing in this meeting.');
 const list=el('ul','team-observations');
 for(const row of rows){const li=el('li');if(row.speaker)li.append(el('strong','',row.speaker+': '));li.append(linkedText(el('span'),row.text));if(row.evidence_timestamp)li.append(stampButton(row.evidence_timestamp));list.append(li);}
 return list;
}
function teamSection(title,...content){const section=el('section','team-section');section.append(el('h3','',title),...content.filter(Boolean));return section;}
function renderTeamAnalysis(busy=false){
 const target=$('team-analysis-content'),saved=detail.team_analysis,names=[...new Set(detail.transcript.map(s=>s.speaker).filter(Boolean))],job=teamAnalysisJob&&teamAnalysisJob.meeting_id===detail.id?teamAnalysisJob:null,running=!!job?.running;
 target.replaceChildren();
 $('team-analysis-run').textContent=running?'Analyzing…':saved?'Analyze again':'Analyze';$('team-analysis-run').disabled=busy||running||!detail.transcript.length;
 // The coaching is for the person who runs Atlanta: they choose their own name among the speakers once.
 const who=el('label','team-self'),select=el('select');select.append(option('Choose your name',''),...names.map(name=>option(name,name)));
 select.value=names.includes(state.settings.self_name)?state.settings.self_name:'';select.disabled=busy||running;
 select.onchange=()=>perform(async()=>{await api('/api/settings',{self_name:select.value});state.settings.self_name=select.value;toast(select.value?'Saved: you are '+select.value:'Your name is cleared');});
 who.append(el('span','','You in this meeting'),select);target.append(who);
 const generic=names.filter(name=>/^SPEAKER[ _-]?\d+$/i.test(name));
 if(generic.length)target.append(el('p','notice warning','Name the speakers first: '+generic.join(', ')+'. The analysis describes each person by what the transcript says they said.'));
 target.append(el('p','hint','Only for you. The transcript can confuse speakers and words, so check each observation at its moment before you act on it.'));
 if(running){const line=el('p','notice','The AI analyzes the people, the team and the coaching in two parallel requests: '+job.status+(job.total>1?' · '+job.done+' of '+job.total+' ready':''));line.append(' ',actionBtn('quiet small-action','Stop',async()=>{teamAnalysisJob=await api('/api/team-analysis/stop',{job:job.id});renderTeamAnalysis();}));target.append(line);}
 else if(job?.error)target.append(el('p','error',job.error));
 if(!saved){if(!running)target.append(emptyNote(detail.transcript.length?'Choose Analyze for work behavior by person, team dynamics, discourse and coaching for you.':'Transcribe the meeting first.'));return;}
 target.append(el('p','hint team-meta','By '+saved.model+' · '+AtlantaUX.dateTime(saved.created_at)+(saved.manager?' · coaching for '+saved.manager:'')));
 if(saved.stale)target.append(el('p','notice warning','The transcript changed after this analysis. Choose Analyze again to include the changes.'));
 if(saved.talk?.length)target.append(el('p','hint team-talk','Talk: '+saved.talk.map(row=>row.speaker+' '+row.percent+'% · '+AtlantaUX.count(row.turns,'turn')).join(' · ')));
 const analysis=saved.analysis,people=analysis.people.map(person=>{
  const box=el('section','team-person'),head=el('h4');head.append(avatar(person.name),el('span','',person.name));box.append(head);
  if(person.summary)box.append(el('p','team-summary',person.summary));
  for(const [key,label] of TEAM_PERSON_FIELDS)box.append(el('h5','',label),teamObservations(person[key]));
  return box;});
 target.append(
  teamSection('Work behavior by person',...(people.length?people:[el('p','empty-note','No other participant spoke.')])),
  teamSection('Communication and team dynamics',analysis.dynamics.overview&&el('p','team-summary',analysis.dynamics.overview),teamObservations(analysis.dynamics.observations)),
  teamSection('Discourse: words, wording and implied meanings',analysis.discourse.overview&&el('p','team-summary',analysis.discourse.overview),teamObservations(analysis.discourse.observations)),
  teamSection('Coaching: your management practice',...TEAM_COACHING.flatMap(([key,label])=>[el('h4','',label),teamObservations(analysis.coaching[key])])));
}
async function runTeamAnalysis(){
 const meetingId=detail.id,preview=await api('/api/team-analysis/preview',{meeting_id:meetingId});
 // A request larger than the model context stops here, before anything is sent (2026-12-02).
 if(preview.size&&!preview.size.fits)return error('This meeting needs about '+preview.size.tokens.toLocaleString('en-GB')+' tokens, and the model context is '+preview.size.context.toLocaleString('en-GB')+' tokens. Increase the model context in Settings → Notes & AI, or use a model with a larger context.');
 const lines=['Atlanta sends the transcript ('+preview.characters+' characters) with the speaker names to '+preview.model+(preview.base_url?' at '+preview.base_url:'')+'.','The analysis stays on this Mac.'];
 if(preview.unnamed.length)lines.push('Not named yet: '+preview.unnamed.join(', ')+'.');
 if(!state.settings.self_name)lines.push('Choose your name first if you want coaching for you; otherwise the coaching is for the person who leads the meeting.');
 if(!(await ask('Analyze the team in this meeting?\n\n'+lines.join('\n'),{ok:'Analyze'})))return;
 teamAnalysisJob=await api('/api/team-analysis/start',{meeting_id:meetingId,self_name:state.settings.self_name||''});
 if(detail?.id===meetingId)renderTeamAnalysis();
 pollTeamAnalysis();
}
// The analysis runs in the background; the page follows it and reloads the meeting when it ends.
function pollTeamAnalysis(){
 clearTimeout(teamAnalysisTimer);if(!teamAnalysisJob)return;
 teamAnalysisTimer=setTimeout(()=>perform(async()=>{
  teamAnalysisJob=await api('/api/team-analysis/status?job='+teamAnalysisJob.id);
  const here=view==='detail'&&detail?.id===teamAnalysisJob.meeting_id;
  if(teamAnalysisJob.running){if(here)renderTeamAnalysis();pollTeamAnalysis();return;}
  if(teamAnalysisJob.status==='Ready')toast('Team analysis ready');
  else if(teamAnalysisJob.error)toast('Team analysis failed: '+teamAnalysisJob.error);
  if(here)renderTeamAnalysis();
  await reloadMeeting(teamAnalysisJob.meeting_id);
 }),2000);
}
function renderMeetingAnalytics(busy=false) {
 const data=detail.analytics,target=$('meeting-analytics-content');target.replaceChildren();
 $('reanalyze').disabled=busy||!detail.transcript.length;
 $('diarization-status').hidden=!detail.diarization_error;$('diarization-status').textContent=detail.diarization_error?'Speaker diarization unavailable · '+detail.diarization_error:'';
 $('meeting-analytics-error').hidden=!detail.analytics_error;$('meeting-analytics-error').textContent=detail.analytics_error?'Some analytics need attention · '+detail.analytics_error:'';
 if(!data){target.append(emptyNote(detail.transcript.length?'Choose Reanalyze to refresh speaking-time statistics.':'Transcribe or import a meeting to build conversation analytics.'));return;}
 const speakers=el('section','analytics-section'),speakerRows=el('div');speakers.append(el('h3','','Talk time'));
 // The tiles say the total and that silence is excluded; the sentence stays only when no tile shows.
 if(data.total_speech_seconds&&!(data.speakers||[]).some(row=>row.talk_seconds>0))speakers.append(el('p','hint',shortDuration(data.total_speech_seconds)+' of diarized speech. Silence is excluded.'));
 // Metric tiles (2026-12-18, Stitch): talk time, speakers and the largest share, by code from the saved analytics.
 const timed=(data.speakers||[]).filter(row=>row.talk_seconds>0),total=data.total_speech_seconds||timed.reduce((sum,row)=>sum+row.talk_seconds,0);
 if(timed.length&&total){const top=timed.reduce((a,b)=>b.talk_seconds>a.talk_seconds?b:a),tiles=el('div','analytics-tiles');
  const tile=(label,value,note)=>{const box=el('div','today-tile');box.append(el('span','today-tile-label',label),el('strong','today-tile-value',value),el('span','today-tile-note',note));return box;};
  tiles.append(tile('Talk time',shortDuration(total),'Silence excluded'),tile('Speakers',String(timed.length),'With diarized speech'),tile('Largest share',Math.round(top.talk_seconds/total*100)+'%',participantLabel(top.speaker)));speakers.append(tiles);}
 speakers.append(speakerRows);speakerStats(speakerRows,data.speakers||[]);target.append(speakers);
 // Topic hits stay in saved analytics. Detected questions are no work queue: they show apart from the open questions of
 // the notes, closed and without actions (2026-12-16), because the two counts measure different things.
 const open=(detail.minutes?.open_questions||[]).filter(item=>item.text),possible=AtlantaTasks.possibleQuestions(data.questions);
 if(!open.length&&!possible.length)return;
 const questions=el('section','analytics-section');questions.append(el('h3','','Questions'));
 questions.append(el('p','',detail.minutes?AtlantaUX.count(open.length,'open question')+' in the notes':'Generate meeting notes to see the open questions.'));
 if(open.length){const list=el('ul','question-list');for(const item of open){const li=el('li');li.append(citedLine({text:item.text,stamp:item.evidence_timestamp}));list.append(li);}questions.append(list);}
 if(possible.length){const box=el('details','possible-questions'),list=el('ul','question-list');box.append(el('summary','',AtlantaUX.count(possible.length,'possible question')+' in the transcript'),el('p','hint','Atlanta finds these by a question mark or a question word. Most are answered in the conversation or only clarify something, so they are not open work.'),list);
  for(const item of possible){const li=el('li');li.append(citedLine({text:(item.speaker?item.speaker+': ':'')+item.text,stamp:time(item.timestamp)}));list.append(li);}questions.append(box);}
 target.append(questions);
}

async function loadAnalytics() {
 const params=new URLSearchParams();for(const [key,id] of [['from','analytics-from'],['to','analytics-to'],['speaker','analytics-speaker']]){const value=$(id).value;if(value)params.set(key,value);}
 analyticsData=await api('/api/analytics'+(params.size?'?'+params:''));renderGlobalAnalytics();
}
function renderGlobalAnalytics() {
 const data=analyticsData;if(!data)return;
 for(const [id,values,placeholder] of [['analytics-speaker',data.available_speakers,'All speakers'],['analytics-topic',data.available_topics,'All topics']]) {const select=$(id),current=select.value;select.replaceChildren(option(placeholder,''),...values.map(value=>option(value,value)));select.value=[...select.options].some(option=>option.value===current)?current:'';}
 const speech=data.total_speech_seconds?shortDuration(data.total_speech_seconds):'—';
 $('analytics-summary').textContent=data.meeting_count+(data.meeting_count===1?' meeting':' meetings')+(data.total_speech_seconds?' · '+speech+' diarized speech':'');
 // Four tiles (2026-12-18, Stitch), counted by code from the saved analytics: the meetings, the speech, the speakers with
 // speech, and the speech of an average meeting.
 const speakers=(data.speakers||[]).filter(row=>row.talk_seconds>0).length,average=data.meeting_count&&data.total_speech_seconds?shortDuration(data.total_speech_seconds/data.meeting_count):'—';
 $('analytics-overview').replaceChildren(metric('Meetings',data.meeting_count),metric('Diarized speech',speech),metric('Speakers',speakers),metric('Speech per meeting',average));
 speakerStats($('analytics-speakers'),data.speakers,true);
 $('analytics-meetings').replaceChildren();if(!data.meetings.length)$('analytics-meetings').append(emptyNote('No generated analytics match these filters.'));
 for(const meeting of data.meetings){const row=el('div','analytics-meeting'),button=el('button','quiet tracked-source',meeting.title);button.onclick=()=>perform(async()=>{await openMeeting(meeting.id);switchTab('analytics');});row.append(button,el('span','',date(meeting.date)),el('span','',meeting.talk_seconds?shortDuration(meeting.talk_seconds):'No talk time'));$('analytics-meetings').append(row);}
}
function renderTrackers() {
 const target=$('tracker-list');target.replaceChildren();if(!trackersData.length)target.append(emptyNote('No topic trackers yet. Add topics such as Бюджет, Продажби or Риск.'));
 trackersData.forEach((tracker,index)=>{const box=el('fieldset','tracker-editor'),name=el('input');name.value=tracker.name;name.placeholder='Topic name, for example Бюджет';name.maxLength=100;name.setAttribute('aria-label','Topic name '+(index+1));name.oninput=()=>tracker.name=name.value;
  const phrases=el('textarea');phrases.value=(tracker.phrases||[]).join('\n');phrases.rows=3;phrases.placeholder='One phrase per line\nбюджет\nразходи';phrases.setAttribute('aria-label','Phrases for topic '+(index+1));phrases.oninput=()=>tracker.phrases=phrases.value.split('\n').map(value=>value.trim()).filter(Boolean);
  const label=el('label','checkbox'),semantic=el('input');semantic.type='checkbox';semantic.checked=!!tracker.semantic_matching;semantic.onchange=()=>tracker.semantic_matching=semantic.checked;label.append(semantic,document.createTextNode(' Also match by meaning with the Configured API'));
  const remove=btn('quiet danger-text','Remove topic');remove.onclick=()=>{trackersData.splice(index,1);renderTrackers();};box.append(name,phrases,label,remove);target.append(box);});
}
async function saveTrackers() {
 for(const tracker of trackersData)if(!tracker.name.trim()||!tracker.phrases.length)throw new Error('Every topic needs a name and at least one phrase.');
 const result=await api('/api/trackers',{trackers:trackersData});trackersData=result.trackers;state.trackers=result.trackers;renderTrackers();toast('Topic trackers saved · reanalyze meetings to refresh them');
}
function settingsFields() { const parakeet=$('provider').value.startsWith('parakeet');$('parakeet-runtime').hidden=!parakeet;$('parakeet-runtime').textContent=(state[$('provider').value]?.message)||'Parakeet v3 requires an Apple Silicon build with Parakeet support.'; $('local-model-field').hidden=false;$('cloud-model-field').hidden=$('provider').value!=='openai';$('notes-model-field').hidden=$('summarizer').value!=='openai'&&$('transcript-correction').value!=='openai';$('title-model-field').hidden=$('title-provider').value!=='openai';$('settings-privacy').textContent=privacy({transcription:$('provider').value,summarizer:$('summarizer').value,transcript_correction:$('transcript-correction').value,auto_title:$('auto-title').checked,title_provider:$('title-provider').value,local_ai_base_url:$('local-ai-base-url').value,calendar_enabled:$('calendar-enabled').checked,calendar_upcoming:$('calendar-upcoming').checked});$('title-privacy').textContent=$('title-provider').value==='openai'?'Transcript excerpts are sent to OpenAI for title generation.':'Uses the configured API and its model above.'; }
function fileSize(bytes) { return bytes>=1e9?(bytes/1e9).toFixed(1)+' GB':bytes>=1e6?Math.round(bytes/1e6)+' MB':Math.max(1,Math.round(bytes/1e3))+' KB'; }
function renderBackups(data) {
 $('backup-folder').textContent=data.folder; const list=$('backup-list'); list.replaceChildren();
 if(!data.archives.length) list.append(emptyNote('No archives yet.'));
 // Backup in numbers (2026-12-18, Stitch): the archives, how many passed the restore test, the newest and the total size.
 else{const tiles=el('div','backup-tiles'),tile=(label,value,tone='')=>{const t=el('div','today-tile '+tone);t.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(value)));return t;};
  const verified=data.archives.filter(a=>a.verified).length,newest=data.archives.map(a=>a.created).filter(Boolean).sort().at(-1);
  tiles.append(tile('Archives',data.archives.length),tile('Restore tests passed',verified+'/'+data.archives.length,verified===data.archives.length?'decision':'late'),tile('Last backup',newest?date(newest):'—'),tile('Total size',fileSize(data.archives.reduce((sum,a)=>sum+(a.bytes||0),0))));list.append(tiles);}
 for(const archive of data.archives) {
  const row=el('div','backup-row'), main=el('div'), actions=el('div','backup-actions');
  main.append(el('strong','',archive.created?dateTime(archive.created):archive.name),
   el('span','backup-meta '+(archive.verified?'ok':'bad'),fileSize(archive.bytes)+' · '+(archive.verified?'✓ Restore test passed · '+archive.meetings+(archive.meetings===1?' meeting':' meetings'):'✗ '+(archive.error||'Restore test failed'))));
  const reveal=el('button','quiet','Show in Finder'); reveal.type='button'; reveal.onclick=()=>perform(()=>api('/api/backups/reveal',{name:archive.name}));
  const restore=el('button','secondary','Restore'); restore.type='button'; restore.disabled=!archive.verified;
  restore.onclick=()=>perform(async()=>{const damaged=Object.keys(state.storage_errors||{});const recovery=damaged.length?'\n\nRecover these metadata files: '+damaged.join(', ')+'. The original bytes are preserved in separate .corrupt-*.json files.':'';if(!(await ask('Restore this archive?\n\nMissing meetings are added. Existing meetings and settings stay as they are.'+recovery,{ok:'Restore'})))return;
   restore.disabled=true;$('backup-status').textContent='Restoring and checking…';
   try{const result=await api('/api/backups/restore',{name:archive.name});renderBackups(result);$('backup-status').textContent=AtlantaUX.count(result.restored.length,'meeting')+' restored · '+result.skipped.length+' already in the library'+(result.recovered_metadata?.length?' · Metadata recovered: '+result.recovered_metadata.join(', '):'')+(result.unlinked_milestones?' · '+AtlantaUX.count(result.unlinked_milestones,'task')+' without a milestone, because the archive does not have it':'');state=await api('/api/state');renderState();}
   finally{restore.disabled=false;}});
  actions.append(reveal,restore); row.append(main,actions); list.append(row);
 }
}
async function loadBackups() { renderBackups(await api('/api/backups')); }
$('backup-now').onclick=()=>perform(async()=>{const button=$('backup-now');button.disabled=true;$('backup-status').textContent='Archiving and running the restore test… Large libraries take a few minutes.';
 try{const result=await api('/api/backups/create',{});renderBackups(result);$('backup-status').textContent='Archive created and verified · '+AtlantaUX.count(result.created.meetings,'meeting')+(result.created.skipped_meetings?.length?' · '+result.created.skipped_meetings.length+' active or processing meetings left out':'');}
 catch(e){$('backup-status').textContent='';throw e;}finally{button.disabled=false;}});
// Version and data check (2026-12-17): what is installed, and which references lead nowhere. Both only read.
function versionText(v){return (v.commit?'Version '+v.commit:'Unknown version')+(v.modified?' with local changes':'')+(v.installed?v.built_at?' · built '+dateTime(v.built_at):'':' · runs from the source folder');}
async function loadVersion(){$('app-version').textContent=versionText(await api('/api/version'));}
function renderDataCheck(data){
 const box=$('data-check-result'),counts=[[data.checked.items,'item'],[data.checked.meetings,'meeting'],[data.checked.projects,'project']].map(([n,name])=>AtlantaUX.count(n,name)).join(', ');box.replaceChildren();
 box.append(el('p',data.problems?'notice warning':'notice',(data.problems?AtlantaUX.count(data.problems,'broken reference')+' found':'No broken references')+' · checked '+counts+'.'));
 for(const group of data.groups){const part=el('details','data-check-group'),list=el('ul','daily-rows');part.append(el('summary','',group.title+' · '+group.count),list);
  for(const row of group.rows){const line=el('li','daily-row'),main=el('div');main.append(el('span','',row.subject),el('p','hint',row.text));line.append(main);
   const open=row.item_id?()=>openTaskPanel(row.item_id):row.meeting_id?()=>openMeeting(row.meeting_id):null;
   if(open)line.append(actionBtn('quiet small-action',row.item_id?'Open task':'Open meeting',async()=>{await closeSettings();if(!$('settings-dialog').open)await open();}));list.append(line);}
  if(group.count>group.rows.length)part.append(el('p','hint','The first '+group.rows.length+' are shown.'));box.append(part);}
}
$('data-check').onclick=()=>perform(async()=>{const button=$('data-check');button.disabled=true;$('data-check-result').replaceChildren(el('p','hint','Checking…'));try{renderDataCheck(await api('/api/data-check'));}catch(problem){$('data-check-result').replaceChildren();throw problem;}finally{button.disabled=false;}});
function showSettingsTab(name) {
 // One tree rail (2026-12-19) replaces the groups and the sub-tabs: the group names are labels, every section is a tab.
 settingsTab=name; $('settings-save').hidden=!['recording','vocabulary','notes','calendar'].includes(name); document.querySelector('.advanced-toggle').hidden=!['recording','notes'].includes(name);document.querySelector('.settings-footer').hidden=!['recording','vocabulary','notes','calendar'].includes(name); if(name==='prompts')perform(loadPromptEditor); if(name==='backup') perform(loadBackups); if(name==='help') perform(loadVersion); if(name==='projects') renderProjectSettings(); if(name==='types') renderTypeSettings();
 for(const tab of document.querySelectorAll('.settings-tree [role=tab]')) { const yes=tab.dataset.tab===name; tab.classList.toggle('selected',yes); tab.setAttribute('aria-selected',String(yes)); if(yes)tab.scrollIntoView?.({block:'nearest',inline:'nearest'}); }
 for(const panel of document.querySelectorAll('.settings-panel')) panel.hidden=panel.dataset.tab!==name;
 document.querySelector('.settings-body').scrollTop=0;
}
// Links open in the default browser (the click handler above); only https links are made, after all HTML is escaped (2026-11-21).
function inlineMarkdown(text) {
 // A label keeps its code marks (a GitHub user name is often `@name` inside a link), already escaped with the rest.
 const links=[],keep=(href,label)=>'\u0000'+(links.push('<a href="'+href+'" target="_blank" rel="noopener noreferrer" tabindex="0">'+label.replace(/`([^`]+)`/g,'<code>$1</code>')+'</a>')-1)+'\u0000';
 return text.replace(/\u0000/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  // A Markdown image loads nothing here: it becomes a link with its text (2026-12-20).
  .replace(/\[!\[([^\]\n]*)\]\(https:\/\/[^\s)]+\)\]\((https:\/\/[^\s)]+)\)/g,(m,alt,href)=>'['+(alt||'image').replace(/[\[\]]/g,'')+']('+href+')')
  .replace(/!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)/g,(m,alt,href)=>'['+('Image: '+(alt||'image')).replace(/[\[\]]/g,'')+']('+href+')')
  .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<]+?)(?=[.,;:!?)\]]*(?:\s|$|&quot;|&gt;|&lt;))/g,(m,label,href,bare)=>keep(href||bare,label||bare))
  .replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g,'$1<em>$2</em>')
  // _Italic_ as the review texts write it (2026-12-19), only at word edges, so snake_case names such as SAP_SECRET_ARN stay text.
  .replace(/(^|[\s(])_([^_\s](?:[^_]*[^_\s])?)_(?=$|[\s.,;:!?)])/g,'$1<em>$2</em>')
  .replace(/\u0000(\d+)\u0000/g,(m,i)=>links[i]);
}
function renderMarkdown(source,raw=[]) {
 const lines=source.replace(/\r\n?/g,'\n').split('\n'), out=[]; let i=0;
 // A line of only placeholders is a block that htmlToMarkdown made (details, summary): it stands as it is, not in a paragraph.
 const rawLine=/^\s*(?:\u0001\d+\u0001\s*)+$/;
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(cell=>inlineMarkdown(cell.trim()));
 while(i<lines.length) {
  const line=lines[i];
  if(!line.trim()) { i++; continue; }
  if(raw.length&&rawLine.test(line)) { out.push(line.trim()); i++; continue; }
  if(line.startsWith('```')) { const code=[]; i++; while(i<lines.length&&!lines[i].startsWith('```')) code.push(lines[i++]); i++; out.push('<pre><code>'+inlineMarkdown(code.join('\n')).replace(/<\/?(?:code|strong|em|a)(?:\s[^>]*)?>/g,'')+'</code></pre>'); continue; }
  const heading=line.match(/^(#{1,6})\s+(.*)$/);
  if(heading) { const level=heading[1].length; out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`); i++; continue; }
  if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
  if(line.trim().startsWith('|')&&/^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i+1]||'')&&lines[i+1].includes('-')) {
   const head=cells(line); i+=2; const rows=[]; while(i<lines.length&&lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
   out.push('<div class="table-wrap"><table><thead><tr>'+head.map(c=>`<th>${c}</th>`).join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>`<td>${c}</td>`).join('')+'</tr>').join('')+'</tbody></table></div>'); continue;
  }
  const item=/^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/;
  if(item.test(line)) { const ordered=!!line.match(item)[1], items=[]; while(i<lines.length&&item.test(lines[i])) items.push('<li>'+inlineMarkdown(lines[i++].match(item)[2])+'</li>'); const tag=ordered?'ol':'ul'; out.push(`<${tag}>${items.join('')}</${tag}>`); continue; }
  if(line.startsWith('>')) { const quote=[]; while(i<lines.length&&lines[i].startsWith('>')) quote.push(inlineMarkdown(lines[i++].replace(/^>\s?/,''))); out.push('<blockquote>'+quote.join('<br>')+'</blockquote>'); continue; }
  const para=[]; while(i<lines.length&&lines[i].trim()&&!/^(#{1,6}\s|```|>|\s*(?:[-*+]|\d+[.)])\s|\s*\|)/.test(lines[i])) para.push(inlineMarkdown(lines[i++]));
  if(!para.length) para.push(inlineMarkdown(lines[i++]));
  out.push('<p>'+para.join('<br>')+'</p>');
 }
 const html=out.join('');return raw.length?html.replace(/\u0001(\d+)\u0001/g,(m,n)=>raw[Number(n)]??''):html;
}
// Rendered markdown for texts authored in markdown (GitHub, drafts, AI output). renderMarkdown escapes all HTML first.
function markdownBlock(source){const box=el('div','markdown compact');box.innerHTML=renderMarkdown(source||'');return box;}
// Gmail, Chat and GitHub text share one view: Markdown as written, and HTML mail converted to Markdown by the backend (2026-11-21).
// Mail and source text often carry raw tracking links: "<[[https://…]]>", "<https://…>" or a bare address of several lines
// (2026-12-19). They read as the name of their site; the full address stays the link target. A Markdown link keeps its label.
function linkHost(url){try{return new URL(url).hostname.replace(/^www\./,'');}catch{return '';}}
function tidySourceLinks(text){
 const short=(url,more)=>{const host=linkHost(url);return host?'['+host+(more?'…':'')+']('+url+')':url;};
 return String(text||'')
  .replace(/<?\[\[(https:\/\/[^\s\]<>]+)\]\]>?/g,(m,url)=>short(url,false))
  .replace(/<(https:\/\/[^\s<>]+)>/g,(m,url)=>short(url,false))
  .replace(/(^|[^\(\[\w`])(https:\/\/[^\s<>()\[\]`]{60,}?)(?=[.,;:!?]*(?:\s|$))/gm,(m,lead,url)=>lead+short(url,true));
}
// HTML inside source text (2026-12-20): GitHub bodies mix Markdown with HTML, and some are HTML only (release notes, bot
// comments). The tags become the Markdown that renderMarkdown draws, and details and summary become real folds. Nothing of
// the HTML is kept as written: every element is made new, without attributes, and a link keeps only an https address.
// Code spans and code blocks stay literal, and an unknown tag keeps only its text.
const HTML_ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ','#39':"'",'#x27':"'",'#x2F':'/','#47':'/'};
function htmlToMarkdown(text,raw){
 const place=html=>'\u0001'+(raw.push(html)-1)+'\u0001',block=html=>'\n\n'+place(html)+'\n\n';
 const decode=value=>value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,name)=>HTML_ENTITIES[name]??(name[0]==='#'?String.fromCodePoint(name[1]==='x'||name[1]==='X'?parseInt(name.slice(2),16):Number(name.slice(1))):m));
 const attr=(attrs,name)=>{const m=attrs.match(new RegExp('\\b'+name+'\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i'));return m?decode(m[2]??m[3]??m[4]??''):'';};
 let pre=0;const link=[];
 const parts=String(text||'').replace(/\u0001/g,'').split(/^(```.*)$/m);let fenced=false;
 return parts.map(part=>{
  if(/^```/.test(part)){fenced=!fenced;return part;}
  if(fenced)return part;
  if(!/<\/?[a-z][\w-]*[^<>]*>|<!--/i.test(part))return part;
  const converted=part.replace(/(`[^`\n]+`)|<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w-]*)((?:\s[^<>]*)?)\/?>/gi,(m,code,close,tagName,attrs)=>{
   if(code)return code;if(!tagName)return '';const tag=tagName.toLowerCase();
   if(pre&&tag!=='pre')return '';
   switch(tag){
    case 'br':return '\n';
    case 'p':case 'div':case 'section':case 'article':case 'ul':case 'ol':case 'table':case 'thead':case 'tbody':return '\n\n';
    case 'h1':case 'h2':case 'h3':case 'h4':case 'h5':case 'h6':return close?'\n\n':'\n\n'+'#'.repeat(Number(tag[1]))+' ';
    case 'li':return close?'':'\n- ';
    case 'tr':return close?'':'\n';
    case 'td':case 'th':return close?' ':'| ';
    case 'strong':case 'b':return '**';
    case 'em':case 'i':return '*';
    case 'code':return '`';
    case 'pre':pre=close?0:1;return close?'\n```\n':'\n```\n';
    case 'blockquote':return block(close?'</blockquote>':'<blockquote>');
    case 'hr':return '\n\n---\n\n';
    case 'details':return block(close?'</details>':'<details class="source-fold">');
    case 'summary':return close?'\u0002':'\u0003';
    case 'a':{if(close){const href=link.pop();return href?']('+href+')':'';}const href=attr(attrs,'href');const ok=/^https:\/\/[^\s<>()]+$/.test(href);link.push(ok?href:'');return ok?'[':'';}
    case 'img':{const src=attr(attrs,'src'),alt=attr(attrs,'alt')||'image';return /^https:\/\/[^\s<>()]+$/.test(src)?'[Image: '+alt.replace(/[\[\]]/g,'')+']('+src+')':'Image: '+alt;}
    default:return '';
   }
  });
  // A summary is one line of its own: its words are drawn as inline Markdown inside a real summary element.
  return decode(converted).replace(/\u0003([\s\S]*?)(?:\u0002|$)/g,(m,words)=>block('<summary>'+inlineMarkdown(words.replace(/\s+/g,' ').trim()||'Details')+'</summary>'))
   .replace(/[\u0002\u0003]/g,'').replace(/(^|\n)- *\n+(?=\S)/g,'$1- ').replace(/\n[ \t]+(?=\n)/g,'\n').replace(/(?<=(?:^|\n)- [^\n]*)\n{2,}(?=- )/g,'\n').replace(/\n{3,}/g,'\n\n');
 }).join('');
}
// A Markdown comment line such as "[//]: # (note)" is for the author, not for the reader.
function sourceText(text){const raw=[],box=el('div','markdown compact source-text');box.innerHTML=renderMarkdown(htmlToMarkdown(tidySourceLinks(String(text||'').replace(/^[ \t]*\[\/\/\]:\s*#.*$/gm,'')),raw),raw);return box;}
// The result of a meeting in the format of its type. Built from saved notes; nothing is saved as a file.
let viewerUrl=null;
async function openTypeExport(id) {
 const result=await api('/api/meetings/'+id+'/type-export',{});
 if(viewerUrl)URL.revokeObjectURL(viewerUrl); viewerUrl=URL.createObjectURL(new Blob([result.markdown],{type:'text/markdown'}));
 $('viewer-title').textContent=result.title; $('viewer-download').href=viewerUrl; $('viewer-download').download=result.filename;
 $('viewer-body').innerHTML=renderMarkdown(result.markdown); $('viewer-body').prepend(el('p','hint',result.note)); $('viewer-body').scrollTop=0;
 $('viewer-copy').hidden=false; $('viewer-copy').onclick=()=>perform(async()=>{await navigator.clipboard.writeText(result.markdown);toast('Copied · paste it into a chat, an email or a document');});
 $('viewer-dialog').showModal();
}
async function openViewer(id,name) { $('viewer-copy').hidden=true; const url='/files/'+id+'/'+name; const response=await fetch(url); if(!response.ok) throw new Error('Could not open '+name); $('viewer-title').textContent=name; $('viewer-download').href=url; $('viewer-download').download=name; $('viewer-body').innerHTML=renderMarkdown(await response.text()); $('viewer-body').scrollTop=0; $('viewer-dialog').showModal(); }
$('viewer-close').onclick=()=>$('viewer-dialog').close();
$('viewer-dialog').onclick=event=>{const dialog=$('viewer-dialog'),rect=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom))dialog.close();};
// The fields that Save settings sends. Speakers, topics and projects save with their own buttons.
function settingsValues(){
 const fields=$('settings-form').querySelectorAll('.settings-panel:is([data-tab=recording],[data-tab=vocabulary],[data-tab=notes],[data-tab=calendar]) :is(input:not([type=file]):not([type=button]),select,textarea)');
 return JSON.stringify([...fields].map(f=>f.type==='checkbox'?f.checked:f.value));
}
let settingsOpened='';
// One question names everything that closing loses; the editors then discard without asking again.
async function closeSettings(){
 const lost=[settingsValues()!==settingsOpened&&'settings',typePromptDirty()&&'meeting-type instructions',promptDirty()&&'AI instructions'].filter(Boolean);
 const running=promptJob||promptPending;
 if(lost.length||running){
  const message=(lost.length?'Close Settings without saving the '+lost.join(', ')+'?':'Close Settings?')+(running?'\n\nThe running prompt test stops.':'');
  if(!(await ask(message,{ok:lost.length?'Discard and close':'Stop test and close',cancel:'Keep editing',danger:!!lost.length})))return;
 }
 await leaveTypePrompt(true);await leavePromptEditor(true);
 editorDirty.clear('ai-prompts');$('settings-dialog').close();
}
function openSettings(tab) { if(!state)return; clearError(); const s=state.settings;$('local-ai-base-url').value=s.local_ai_base_url;$('local-ai-model').value=s.local_ai_model;$('local-ai-format').value=s.local_ai_format;$('local-ai-reasoning').value=s.local_ai_reasoning;$('local-ai-max-tokens').value=s.local_ai_max_tokens;$('local-ai-status').textContent='';localModels=[];renderLocalModels();$('provider').value=s.transcription;$('local-model').value=s.local_model;$('audio-preparation').value=s.audio_preparation||'off';$('whisper-vad').checked=s.whisper_vad!==false;$('whisper-vocabulary').value=s.whisper_vocabulary||'';$('cloud-model').value=s.cloud_model;$('summarizer').value=s.summarizer;$('transcript-correction').value=s.transcript_correction||'none';$('llm-model').value=s.llm_model;$('auto-process').checked=s.auto_process;$('live-enabled').checked=s.live_transcription!==false;$('diarization-enabled').checked=s.diarization_enabled!==false;$('diarization-runtime').textContent=state.diarization?.message||'Speaker separation is checked after recording.';$('auto-title').checked=s.auto_title!==false;$('title-provider').value=s.title_provider||'local';$('title-model').value=s.title_model||'gpt-4.1-mini';$('calendar-enabled').checked=!!s.calendar_enabled;$('calendar-upcoming').checked=s.calendar_upcoming!==false;$('calendar-id').replaceChildren();const initialCalendar=el('option','',s.calendar_name||'Choose a calendar…');initialCalendar.value=s.calendar_id||'';$('calendar-id').append(initialCalendar);$('elevenlabs-api-key').value='';$('forget-elevenlabs-key').disabled=!state.elevenlabs_api_key_configured;$('openrouter-api-key').value='';$('forget-openrouter-key').disabled=!state.openrouter_api_key_configured;$('openrouter-key-state').textContent=state.openrouter_key_error?'· '+state.openrouter_key_error:state.openrouter_api_key_configured?'· configured':'';$('local-ai-api-key').value='';$('forget-local-ai-key').disabled=!state.local_ai_api_key_configured;$('local-ai-key-state').textContent=state.local_ai_key_error?'· '+state.local_ai_key_error:state.local_ai_api_key_configured?'· configured':'';$('local-ai-context').value=s.local_ai_context||16384;$('local-ai-temperature').value=s.local_ai_temperature||'zero';$('task-matching-allow').checked=!!s.task_matching_target&&s.task_matching_target===s.local_ai_base_url;$('meeting-task-ai').checked=!!s.meeting_task_ai;renderCloudNote();renderTaskMatching();$('elevenlabs-key-state').textContent=state.elevenlabs_key_error?'· '+state.elevenlabs_key_error:state.elevenlabs_api_key_configured?'· configured':'';$('api-key').value='';$('forget-key').disabled=!state.api_key_configured;$('key-state').textContent=state.api_key_configured?'· configured':'';settingsFields();renderGoogleStatus();renderSpeakerSettings();trackersData=JSON.parse(JSON.stringify(state.trackers||[]));renderTrackers();showSettingsTab(typeof tab==='string'?tab:settingsTab);$('settings-dialog').showModal();document.querySelector('.settings-tree .selected')?.scrollIntoView?.({block:'nearest',inline:'nearest'});markProfile();renderPeople();settingsOpened=settingsValues();
 // Loading the calendar list can change the calendar field; that is not an edit by the person.
 if(calendarConnected())perform(async()=>{const untouched=settingsValues()===settingsOpened;await loadCalendars();if(untouched)settingsOpened=settingsValues();}); }
function daysBetween(from,to) { return Math.round((Date.parse(to)-Date.parse(from))/86400000); }
function dueInfo(task,today) {
 if(task.status==='done') return ['done','Done'];
 if(!task.due_date) return ['undated','No date'];
 const days=daysBetween(today,task.due_date);
 if(days<0) return ['overdue','Overdue · '+(-days)+(days===-1?' day':' days')];
 if(days===0) return ['today','Due today'];
 return [days<=7?'soon':'later','Due in '+days+(days===1?' day':' days')];
}
let itemKind='task', sourceFilter=stored('tasks-source')||'', itemsData={items:[],pending:[],meetings:{}};
const STATUS_FILTERS={task:[['open','Open'],['overdue','Overdue'],['done','Done'],['all','All'],['snoozed','Snoozed'],['dismissed','Hidden']],decision:[['current','In force'],['proposed','Proposed'],['accepted','Accepted'],['superseded','Replaced'],['all','All'],['snoozed','Snoozed'],['dismissed','Hidden']]};
const statusFilter={task:stored('tasks-status')||'open',decision:'current'};
const DECISION_LABELS={proposed:'Proposed',accepted:'Accepted',superseded:'Replaced'};
// One state for a decision: what was decided, and whether a person must look at it again.
// The status and the review state stay separate in the data; one badge shows both.
function decisionState(item){
 // A person hid it in My Work; it asks for nothing until it is restored there.
 if(item.dismissed)return {cls:'dismissed',label:'Hidden in My Work',title:'Restore it in My Work to work with it again.',action:null};
 if(item.status==='accepted'&&['needs_review','edited'].includes(item.review_state))
  return {cls:'recheck',label:'Accepted · check again',title:'The notes or the transcript changed after this decision was accepted. Confirm that it still holds.',action:'Confirm decision'};
 if(item.status==='proposed')return {cls:'proposed',label:'Proposed',title:'The AI proposed this decision. Accept it if it was agreed.',action:'Accept decision'};
 return {cls:item.status,label:DECISION_LABELS[item.status]||item.status,title:'',action:null};
}
function decisionBadge(item){const s=decisionState(item),badge=el('span','decision-status '+s.cls);badge.append(icon(item.status==='accepted'?'verified':item.status==='superseded'?'restore':'circle'),el('span','',s.label));if(s.title)badge.title=s.title;return badge;}
const FIELD_LABELS={text:'text',owner:'owner',deadline:'deadline as said',due_date:'due date',status:'status'};
const EVENT_LABELS={source_linked:'Source linked',proposal_linked:'Linked to task',projects_changed:'Projects changed',confirmed:'Owner confirmed',edited_on_accept:'Text edited on accept',created:'Created in',discussed:'Discussed in',duplicate:'Mentioned again in',changed:'Changed',removed:'Removed from',merged:'Merged with another item',superseded:'Replaced in',detached:'Waits for the new notes of',meeting_review_confirm:'Confirmed for',progress_update:'Update',owner_linked:'Owner linked to People',speaker_named:'Speaker named in',meeting_update_removed:'Update from the meeting removed',email_draft:'Email draft saved in Gmail',email_draft_removed:'Removed from shared email draft',email_sent:'Email sent from Atlanta',parent_changed:'Main task changed',subtask_added:'Subtask added',subtask_removed:'Subtask detached'};
// An event without a label reads as words, never as its code name.
const eventLabel=name=>EVENT_LABELS[name]||String(name||'Event').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
function meetingLabel(id,meetings) { const meeting=meetings?.[id]; return meeting?withDate(meeting.title,meeting.date):'a deleted meeting'; }
// The task card lists its meetings as rows: the meeting, its date, and the moment the task was said.
function taskMeetingList(item,meetings){
 const links=[...item.links].sort((a,b)=>(meetings[a.meeting_id]?.date||'').localeCompare(meetings[b.meeting_id]?.date||''));if(!links.length)return null;
 const box=el('div','task-meetings');box.append(el('p','task-meetings-title','Linked meetings · '+links.length));
 for(const link of links){const meeting=meetings[link.meeting_id],row=el('div','task-meeting');
  row.append(icon('calendar'),meeting?actionBtn('quiet task-meeting-title',meeting.title,async()=>{await openMeeting(link.meeting_id);switchTab('outcomes');}):el('span','task-meeting-title hint','A deleted meeting'),el('span','task-meeting-date',meeting?date(meeting.date):''));
  row.append(link.evidence_timestamp?listenButton(link.meeting_id,stampSeconds(link.evidence_timestamp),{label:link.evidence_timestamp.replace(/^00:(?=\d\d:)/,''),className:'task-meeting-listen'}):el('span'));box.append(row);}
 return box;
}
function meetingChips(item,meetings,except) {
 const box=el('div','item-meetings');
 for(const link of item.links.filter(link=>link.meeting_id!==except).sort((a,b)=>(meetings[a.meeting_id]?.date||'').localeCompare(meetings[b.meeting_id]?.date||''))) {
  box.append(originChip('meeting',meetingLabel(link.meeting_id,meetings)+(link.evidence_timestamp?' · at '+link.evidence_timestamp:''),async()=>{await openMeeting(link.meeting_id);switchTab('outcomes');}));
  if(link.evidence_timestamp)box.append(listenButton(link.meeting_id,stampSeconds(link.evidence_timestamp),{label:'',className:'chip-listen'}));
 }
 return box;
}
// The external sources (Gmail, Chat, GitHub) behind an item, from its saved source quotes.
// One index per payload: a row asks for its sources two or three times, and searching every source for each made that quadratic.
let graphIndex=null;
function graphIndexFor(data){
 if(graphIndex?.data===data)return graphIndex;
 const graph=data?.graph||{};
 return graphIndex={data,evidence:new Map((graph.source_evidence||[]).map(e=>[e.id,e])),sources:new Map((graph.sources||[]).map(s=>[s.id,s]))};
}
function itemSources(item){
 const index=graphIndexFor(itemsData),found=new Map();
 for(const id of item.source_evidence||[]){const evidence=index.evidence.get(id),source=evidence&&index.sources.get(evidence.source_id);if(source)found.set(source.id,source);}
 return [...found.values()];
}
function sourceLabel(source){return source.remote?.authority==='github_code'?source.remote.repository+' · code':source.remote?.authority==='github'?source.remote.repository+' #'+source.remote.number:'';}
function itemProviders(item){return new Set([...(item.created_by==='user'?['manual']:[]),...(item.links.length?['meeting']:[]),...itemSources(item).map(s=>s.provider)]);}
function sourceChips(item,meetings,{withMeetings=true}={}){const box=withMeetings?meetingChips(item,meetings):el('div','item-meetings');for(const source of itemSources(item))box.append(originChip(source.provider,sourceLabel(source),()=>openSource(source)));if(item.source_deleted&&!item.links?.length)box.append(el('span','hint','Its meeting was deleted on '+date(item.source_deleted)));return box;}
function historyBlock(item,meetings) {
 const box=el('details','item-history'), list=el('ol');
 // A light list row has no history (2026-12-14): the block reads the full item when the person opens it.
 if(!item.history){const summary=el('summary','','History');box.append(summary);
  box.addEventListener('toggle',()=>{if(!box.open||box.dataset.loaded)return;box.dataset.loaded='1';
   api('/api/items/'+item.id).then(full=>{const filled=historyBlock(full.item,meetings);summary.textContent=filled.firstChild.textContent;box.append(filled.lastChild);}).catch(problem=>{box.dataset.loaded='';error(problem.message);});});
  return box;}
 box.append(el('summary','','History · '+item.history.length));
 // The same event right after itself (for example a confirmation that was repeated) shows once, with how many times.
 const events=[];for(const event of [...item.history].reverse()){const last=events.at(-1);
  if(last&&last.event===event.event&&last.meeting_id===event.meeting_id&&last.by===event.by&&!Object.keys(event.changes||{}).length&&!Object.keys(last.changes||{}).length&&!event.text&&!last.text){last.times=(last.times||1)+1;continue;}
  events.push({...event});}
 for(const event of events) {
  const changes=Object.entries(event.changes||{}).map(([name,[from,to]])=>{if(name==='project_ids'){const label=ids=>ids===null?'Meeting projects':ids.map(id=>projectList().find(p=>p.id===id)?.name||'Removed project').join(', ')||'Unassigned';return 'Projects: '+label(from)+' → '+label(to);}const labelValue=value=>name==='assignee_person_ids'?(value||[]).map(id=>(state.people||[]).find(p=>p.id===id)?.name||'Removed person').join(', ')||'—':name.endsWith('_person_id')?(state.people||[]).find(p=>p.id===value)?.name||(value?'Removed person':'—'):name==='status'?({...DECISION_LABELS,open:'Open',done:'Done'})[value]||value:name==='workflow_state'?AtlantaTasks.STATES[value]||value:['due_date','follow_up_date'].includes(name)&&value?date(value):value??'—';return ({workflow_state:'State',status:'Status',text:'Text',requester_person_id:'Received from',assigned_by_person_id:'Assigned by',follower_person_id:'Followed by',owner_person_id:'Owner',follow_up_date:'Follow-up',acceptance_state:'Acceptance',details:'Details',completion_criteria:'Expected result'}[name]||FIELD_LABELS[name]||name)+': '+labelValue(from)+' → '+labelValue(to);}).join(' · ');
  // Date the action itself; the meeting remains its evidence reference.
  const when=event.at;
  const entry=el('li'); entry.append(el('span','history-date',dateTime(when)),
   el('span','',(event.event==='created'&&!event.meeting_id?'Created locally':eventLabel(event.event))+(event.meeting_id?' '+meetingLabel(event.meeting_id,meetings):'')+(changes?' · '+changes:'')+(event.text?' · '+event.text:'')+(event.by==='user'?' · by you':' · AI')+(event.times?' · '+event.times+' times':'')));
  list.append(entry);
 }
 box.append(list); return box;
}
async function refreshAfterItemChange() { lastTasks=''; if(view==='projects'){ itemsData=await api('/api/items?light=1'); await loadWorkspace(); } else if(view==='tasks') await loadTasks(); else if(view==='prepare') await loadPrepare(); else if(view==='today') await loadToday(); else if(view==='detail'&&selected) await openMeeting(selected,true); state=await api('/api/state'); renderState(); }
async function changeWithUndo(item,changes,message,undo){
 if(!validDates($('tasks')))return;
 const saved=await api('/api/items/'+item.id,{text:item.text,revision:item.revision,changes});await refreshAfterItemChange();
 undoToast(message,()=>perform(async()=>{await api('/api/items/'+saved.id,{text:saved.text,revision:saved.revision,changes:undo});await refreshAfterItemChange();toast('Undone');}));
}
// Review acceptance (2026-12-15): the owner of the task's project accepts work that is Ready for review. The app has one
// user, so this routes the check and records who accepted it; another person is asked first, not stopped. A task in
// projects with different owners (2026-12-16): any of them accepts; the order of the projects decides nothing.
function reviewersOf(item){return AtlantaTasks.reviewers(item,state.projects?.projects||[]);}
function reviewerNames(item){return reviewersOf(item).map(id=>(state.people||[]).find(p=>p.id===id)?.name||'Removed person').join(' or ');}
async function acceptReview(body,review){
 if(!review.length)return body;
 const others=review.filter(t=>{const by=reviewersOf(t);return by.length&&!by.includes(managerSelf);});
 if(others.length&&!(await ask(others.length===1?reviewerNames(others[0])+(reviewersOf(others[0]).length>1?' own the projects and accept':' owns the project and accepts')+' this result. Mark it done anyway?':others.length+' results are accepted by other project owners. Mark them done anyway?',{ok:'Mark done'})))throw Object.assign(new Error('Review acceptance cancelled'),{cancelled:true});
 return managerSelf?{...body,changes:{...body.changes,reviewed_by_person_id:managerSelf}}:body;
}
// The fields that a change of state can clear by itself: who or what the task waits for (2026-12-17).
function waitingUndo(item){return item.waiting_on||item.waiting_on_person_id?{waiting_on:item.waiting_on||null,waiting_on_person_id:item.waiting_on_person_id||null}:{};}
// Done is a labelled action with Undo, never an unlabelled checkbox.
function doneButton(item,busy=false){
 const finished=item.status==='done',previous=AtlantaTasks.workflow(item),button=el('button','secondary small-action task-done',finished?'Reopen':'Mark done');
 button.type='button';button.disabled=busy;
 button.onclick=()=>perform(async()=>{if(finished)return changeWithUndo(item,{workflow_state:'todo'},'Reopened: '+item.text,{workflow_state:'done'});
  const changes={workflow_state:'done'};
  return changeWithUndo(item,changes,'Marked done: '+item.text,{workflow_state:previous==='done'?'todo':previous,...waitingUndo(item)});});
 return button;
}
async function changeItem(item,changes,finishEdit=false) {if(!validDates($('tasks')))return; await api('/api/items/'+item.id,{text:item.text,revision:item.revision,changes});if(finishEdit)setItemEditing(false);await refreshAfterItemChange(); }
// A new mention that looks like an existing item: the person decides, nothing is linked before that.
function linkCard(entry,meetings,itemsById) {
 const kind=entry.kind, mention=entry.mention, card=el('div','link-card'), head=el('div','link-head');
 head.append(el('span','change-kind','Is this an existing '+kind+'?'),el('span','hint','From '+meetingLabel(entry.meeting_id,meetings)));
 const details=kind==='task'?[mention.owner,mention.deadline&&'said: '+mention.deadline,mention.due_date&&date(mention.due_date)].filter(Boolean):[];
 card.append(head,el('p','link-text',entry.text+(details.length?' · '+details.join(' · '):'')));
 const resolve=(action,itemId,extra={})=>perform(async()=>{await api('/api/meetings/'+entry.meeting_id+'/link',{field:entry.field,index:entry.index,text:entry.text,action,item_id:itemId,...extra});await refreshAfterItemChange();toast(action==='new'?'Added as a new '+kind:extra.fields?.length?'Linked · '+AtlantaUX.count(extra.fields.length,'field')+' changed':'Linked · the history shows this meeting');});
 for(const candidate of entry.candidates) {
  const item=itemsById[candidate.item_id]; if(!item) continue;
  const row=el('div','link-candidate'), main=el('div'), actions=el('div','link-actions');
  const facts=kind==='task'?[item.status==='done'?'Done':'Open',item.owner,item.due_date&&'due '+date(item.due_date)]:[DECISION_LABELS[item.status]];
  const factsRow=el('div','entity-meta');factsRow.append(el('span','hint',facts.filter(Boolean).join(' · ')+' · '+Math.round(candidate.score*100)+'% similar'),cardContext('Sources','link',[meetingChips(item,meetings)]));main.append(el('p','',item.text),factsRow);
  // A task: what the meeting said differently. Nothing changes unless you check it; a field that you edited stays.
  const changes=el('div','link-changes'),checks=[];
  if(kind==='task')for(const [name,label] of [['owner','Owner'],['deadline','Deadline as said'],['due_date','Due date']]){
   const said=mention[name],now=item[name];if(said==null||said===now)continue;
   const show=value=>value==null||value===''?'none':name==='due_date'?date(value):value;
   if((item.manual||[]).includes(name)){changes.append(el('p','hint',label+' stays '+show(now)+' · you edited it'));continue;}
   const line=el('label','checkbox link-change'),box=el('input');box.type='checkbox';box.value=name;
   line.append(box,document.createTextNode(label+': '+show(now)+' → '+show(said)));changes.append(line);checks.push(box);
  }
  if(checks.length)changes.prepend(el('p','hint','The meeting said something different. Check only what should change:'));
  const choices=kind==='task'?[['same','Same task','primary','Links this meeting as evidence. Only the checked fields change. The status stays.'],['duplicate','Duplicate','secondary','Links this meeting and changes nothing.']]
   :[['same','Same decision','primary','Links this meeting to the decision.'],['replaces','Replaces it','secondary','Saves this as a new decision; the older one becomes replaced.']];
  for(const [action,label,style,title] of choices){const button=btn(style,label);button.title=title;
   button.onclick=()=>resolve(action,item.id,{revision:item.revision,...(action==='same'&&kind==='task'?{fields:checks.filter(c=>c.checked).map(c=>c.value)}:{})});actions.append(compactAction(button,action==='same'?'link':action==='duplicate'?'copy':'restore'));}
  if(changes.childNodes.length)main.append(changes);
  row.append(main,actions); card.append(row);
 }
 const fresh=el('button','quiet','No, it is a new '+kind); fresh.type='button'; fresh.onclick=()=>resolve('new');head.append(compactAction(fresh,'plus'));
 return card;
}
function evidenceBlock(item,meetings){
 const snapshots=item.evidence||[],graphEvidence=(itemsData.graph?.source_evidence||[]).filter(e=>(item.source_evidence||[]).includes(e.id)),box=el('details','item-history');box.append(el('summary','','Saved quotes · '+(snapshots.length+graphEvidence.length)));
 for(const evidence of graphEvidence){const row=el('div','work-evidence'),source=itemsData.graph.sources.find(s=>s.id===evidence.source_id);row.append(el('small','hint','Saved source quote · '+(source?source.provider+' · '+source.external_id:'Unavailable source')+' · revision '+evidence.source_revision.slice(0,12)),el('p','',evidence.quote));box.append(row);}
 for(const evidence of [...snapshots].reverse()){
  const row=el('div','work-evidence'),main=el('div');main.append(el('small','hint',evidence.quote_kind==='meeting_note'?'Saved meeting note · historical wording':'Saved item text · source quote unavailable'),el('p','',evidence.quote));
  const source=btn('quiet');source.append(icon('jump'),document.createTextNode(meetingLabel(evidence.source_id,meetings)+(evidence.timestamp?' · '+evidence.timestamp:'')));source.disabled=!meetings[evidence.source_id];
  source.onclick=()=>perform(async()=>{await openMeeting(evidence.source_id);switchTab('outcomes');if(evidence.timestamp&&detail.files.includes('recording.wav'))$('audio').currentTime=evidence.timestamp.split(':').reduce((n,v)=>n*60+Number(v),0);toast('Showing the current meeting. This quote is a saved note snapshot.');});
  row.append(main,source);if(evidence.timestamp&&meetings[evidence.source_id])row.append(listenButton(evidence.source_id,stampSeconds(evidence.timestamp),{label:'',className:'chip-listen'}));box.append(row);
 }
 return box;
}
function setItemEditing(active,row=null){
 itemEditing=active;
 for(const other of $('task-list').children)other.inert=active&&other!==row;
 for(const node of [...$('work-tabs').querySelectorAll('button'),...$('status-filter').querySelectorAll('button'),$('work-project'),$('task-owner')])node.disabled=active;
 if(active&&row)for(const node of row.querySelectorAll('input,button'))node.disabled=true;
}
// A person can change or remove anything that the AI suggested, with or without saved sources.
const deleteWarning=item=>'Delete this '+item.kind+' everywhere?\n\n'+item.text+(item.links?.length?'\n\nIt is removed from the notes of '+item.links.length+(item.links.length===1?' meeting.':' meetings.'):'')+(item.source_evidence?.length?'\n\nSaved source quotes stay; links to other items are removed.':'');
async function deleteItem(item){if(!(await ask(deleteWarning(item),{ok:'Delete',danger:true})))return;await api('/api/items/'+item.id+'/delete',{text:item.text,revision:item.revision});await refreshAfterItemChange();toast('Deleted');}
// Replace a text node with an editor in place. save(value) returns a promise; Escape or Cancel keeps the text.
function inlineEdit(node,text,save,label='Text'){
 if(!node.isConnected||editorDirty.keys().includes('inline-edit'))return;
 const form=el('div','inline-editor'),area=el('textarea','tracked-edit'),bar=el('div','tracked-edit-bar'),ok=el('button','primary small-action','Save'),cancel=el('button','secondary small-action','Cancel');
 area.value=text;area.rows=Math.max(2,Math.ceil(text.length/90));area.setAttribute('aria-label',label);ok.type=cancel.type='button';bar.append(cancel,ok);form.append(area,bar);
 const close=()=>{editorDirty.clear('inline-edit');form.replaceWith(node);};
 cancel.onclick=()=>perform(async()=>{if(area.value!==text&&!(await ask('Discard these unsaved edits?',{ok:'Discard',cancel:'Keep editing',danger:true})))return;close();});area.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel.click();}if(event.key==='Enter'&&(event.metaKey||event.ctrlKey))ok.click();};
 ok.onclick=()=>perform(async()=>{const value=area.value.trim();if(!value){area.focus();return;}if(value===text){close();return;}ok.disabled=cancel.disabled=true;try{await save(value);editorDirty.clear('inline-edit');}finally{ok.disabled=cancel.disabled=false;}});
 editorDirty.set('inline-edit',true);node.replaceWith(form);
 // The field shows the whole text at once: it grows to its content, up to the CSS limit.
 area.style.height=area.scrollHeight+2+'px';area.focus();
}
// Rare and destructive actions wait in a small menu; the row keeps its main action in view.
function rowMenu(label,...buttons){
 const menu=el('details','menu row-menu'),summary=el('summary','overflow-trigger','...'),items=el('div','menu-items');
 summary.setAttribute('aria-label',label);summary.title=label;
 for(const button of buttons){button.classList.remove('quiet','small-action','secondary');items.append(button);}
 items.addEventListener('click',()=>{menu.open=false;});menu.append(summary,items);
 // A click elsewhere closes an open row menu. One listener serves every menu.
 if(!rowMenu.watching){rowMenu.watching=true;document.addEventListener('click',event=>{for(const open of document.querySelectorAll('details.row-menu[open]'))if(!open.contains(event.target))open.open=false;});}
 return menu;
}
function editDeleteButtons(item,textNode){
 const edit=el('button','quiet','Edit'),remove=el('button','quiet danger-text','Delete');edit.type=remove.type='button';
 edit.onclick=()=>inlineEdit(textNode,item.text,async value=>{const saved=await api('/api/items/'+item.id,{text:item.text,revision:item.revision,changes:{text:value}});await refreshAfterItemChange();undoToast('Saved',()=>perform(async()=>{await api('/api/items/'+saved.id,{text:saved.text,revision:saved.revision,changes:{text:item.text}});await refreshAfterItemChange();toast('Undone');}));},'Edit '+item.kind);
 remove.onclick=()=>perform(()=>deleteItem(item));return [compactAction(edit,'edit'),compactAction(remove,'trash')];
}
function mergeValue(value){if(value==null||value==='')return 'empty';if(Array.isArray(value))return value.join(', ')||'empty';return String(value).slice(0,120)}
// The words of the task editor for each field and value (2026-12-17), not the names in the data.
const MERGE_LABELS={text:'Title',owner:'Owner',start_date:'Start date',due_date:'Due date',deadline:'Deadline as said',follow_up_date:'Next check',workflow_state:'State',waiting_on:'Waiting on',status:'Status',priority:'Priority',milestone_id:'Milestone',details:'Description',completion_criteria:'Expected result'};
function mergeShown(conflict,side){const value=conflict[side];if(conflict[side+'_label'])return conflict[side+'_label'];if(value&&/_date$/.test(conflict.field))return date(value);return mergeValue(conflict.field==='workflow_state'?AtlantaTasks.STATES[value]||value:value);}
// A merge keeps the target values unless the person chooses the other value for a conflict.
function mergeDialog(preview){
 return new Promise(resolve=>{
  const dialog=el('dialog','merge-dialog'),box=el('div','dialog-body'),title=el('h3','','Merge tasks');
  title.id='merge-dialog-title';dialog.setAttribute('aria-labelledby',title.id);
  box.append(title,el('p','hint','Choose which value to keep for each field. Both histories are kept; a merge cannot be undone.'+(preview.kind==='task'?' The projects, the people who share the tasks and the dependencies are combined. Who it waits for follows the state, unless both tasks wait.':'')));
  const picks={};
  for(const conflict of preview.conflicts){
   const row=el('label','merge-conflict'),select=el('select');
   select.setAttribute('aria-label',MERGE_LABELS[conflict.field]||conflict.field);
   select.append(option('Keep: '+mergeShown(conflict,'target'),'target'),option('Use: '+mergeShown(conflict,'source'),'source'));
   picks[conflict.field]=select;
   row.append(el('span','merge-field',MERGE_LABELS[conflict.field]||conflict.field),select);box.append(row);
  }
  const actions=el('div','editor-actions'),cancel=btn('secondary','Cancel'),go=btn('primary','Merge');
  // An owner who is only a name cannot share a task (2026-12-17): the person sees who leaves, and agrees to it.
  const agree=el('label','checkbox merge-leaves'),tick=el('input'),who=el('span','');tick.type='checkbox';agree.append(tick,who);
  const leaves=()=>(preview.leaves||{})[picks.owner?.value||'target']||[],sync=()=>{const names=leaves();agree.hidden=!names.length;who.textContent=' '+names.join(', ')+(names.length===1?' leaves':' leave')+' this task, because the chosen owner is not in People';go.disabled=!!names.length&&!tick.checked;};
  tick.onchange=sync;picks.owner?.addEventListener('change',()=>{tick.checked=false;sync();});box.append(agree);sync();
  cancel.type=go.type='button';
  let done=false;
  const finish=value=>{if(done)return;done=true;dialog.close();resolve(value);};
  cancel.onclick=()=>finish(null);
  go.onclick=()=>{const resolution={};for(const [field,select] of Object.entries(picks))resolution[field]=select.value;if(leaves().length)resolution.people='leave';finish(resolution);};
  dialog.onclose=()=>{if(!done){done=true;resolve(null);}dialog.remove();};
  actions.append(cancel,go);box.append(actions);dialog.append(box);document.body.append(dialog);dialog.showModal();
 });
}
function itemActions(item,row,{direct=false}={}) {
 const actions=el('div','tracked-actions'); actions.append(projectAssignment(item)); const edit=el('button','quiet','Edit'), merge=el('button','quiet','Merge…'), remove=el('button','quiet danger-text','Delete');
 const main=row.querySelector('.tracked-main'), text=main.querySelector('.tracked-text');
 edit.onclick=()=>item.kind==='task'?perform(()=>openTaskPanel(item.id)):inlineEdit(text,item.text,async value=>{await changeItem(item,{text:value});},'Edit '+item.kind);
 merge.onclick=()=>{const others=itemsData.items.filter(other=>other.kind===item.kind&&other.id!==item.id);if(!others.length){toast('There is no other '+item.kind+' to merge with');return;}
  if(itemEditing)return;setItemEditing(true,row);
  const bar=el('div','tracked-edit-bar'),select=el('select'),go=el('button','primary','Merge'),cancel=el('button','secondary','Cancel');
  select.setAttribute('aria-label','Merge into');select.append(option('Same as…',''),...others.map(other=>option(other.text.slice(0,100),other.id)));
  go.onclick=()=>{if(!select.value)return;perform(async()=>{const target=itemsData.items.find(other=>other.id===select.value);
   const preview=await api('/api/items/'+item.id+'/merge-preview',{into:select.value});
   let resolution=null;
   if(preview.conflicts.length||preview.leaves?.target?.length){resolution=await mergeDialog(preview);if(!resolution)return;}
   else if(!(await ask('Merge "'+item.text+'" into "'+(select.selectedOptions[0]?.textContent||'the chosen item')+'"? Both histories are kept. A merge cannot be undone.',{ok:'Merge',danger:true})))return;
   await api('/api/items/'+item.id+'/merge',{into:select.value,revision:item.revision,into_revision:target?.revision,resolution});setItemEditing(false);await refreshAfterItemChange();toast('Merged · both histories are kept');});};
  cancel.onclick=()=>{setItemEditing(false);bar.remove();actions.hidden=false;lastTasks='';perform(loadTasks);};bar.append(select,cancel,go);main.append(bar);actions.hidden=true;};
 remove.onclick=()=>perform(()=>deleteItem(item));
 const snooze=el('button','quiet',item.snoozed_until?'Unsnooze':'Snooze'),dismiss=el('button','quiet',item.dismissed?'Restore to My Work':'Hide item');
 snooze.onclick=()=>perform(async()=>{if(item.snoozed_until){await changeItem(item,{snoozed_until:null});return;}const day=new Date();day.setDate(day.getDate()+1);const value=await askDate('Snooze in My Work until dd.mm.yyyy. The item status and sources stay unchanged.',AtlantaUX.iso(day));if(value!==null)await changeItem(item,{snoozed_until:value});});
 dismiss.title='Hides this item in My Work and every linked meeting. Undo is available.';dismiss.onclick=()=>perform(()=>item.dismissed?changeItem(item,{dismissed:false}):changeWithUndo(item,{dismissed:true},'Hidden: '+item.text,{dismissed:false}));
 if(item.kind==='task'&&item.acceptance_state!=='proposed'){const group=el('button','quiet','Add to main task…');group.onclick=()=>perform(()=>openTaskHierarchy({childIds:[item.id]}));actions.append(group);const mail=el('button','quiet','Send by email…');mail.onclick=()=>perform(()=>openTaskEmail(item.id));actions.append(mail);}
 if(!direct&&item.kind!=='task')actions.append(edit);actions.append(snooze,dismiss,merge);if(!direct)actions.append(remove);return actions;
}
// GitHub, without writing to it: copy a draft, open GitHub prefilled, or link an existing issue on this Mac.
function githubActions(resource,links){
 links=links??(itemsData.github_links||[]).filter(l=>l.resource.kind===resource.kind&&l.resource.id===resource.id);
 const box=el('div','github-actions');
 for(const link of links){
  const chip=el('span','source-chip src-github linked-issue'),open=el('a','',link.repository+' #'+link.number);open.href=link.url;open.target='_blank';open.rel='noopener noreferrer';
  chip.append(el('i'),el('b','',link.kind==='pull_request'?'PR':'Issue'),open);
  if(link.title)chip.append(el('span','',link.title));if(link.state)chip.append(el('span','',link.state));chip.append(el('span','hint',githubVerificationLabel(link)));
  const check=btn('quiet','Check in GitHub');check.onclick=()=>perform(async()=>{check.disabled=true;try{await api('/api/github/link',{resource,reference:link.url,verify_live:true});await afterGitHubLink(resource);}finally{check.disabled=false;}});chip.append(compactAction(check,'restore'));
  const remove=btn('quiet');remove.append(icon('close'));remove.title='Remove this link from Atlanta (GitHub is not changed)';remove.setAttribute('aria-label','Remove link');
  remove.onclick=()=>perform(async()=>{await api('/api/github/unlink',{id:link.id,revision:link.revision});await afterGitHubLink(resource);});chip.append(remove);box.append(chip);
 }
 const menu=el('details','menu github-menu'),items=el('div','menu-items'),summary=el('summary','detail-control');summary.title='GitHub actions';summary.setAttribute('aria-label','GitHub actions');summary.append(icon('branch'),el('span','sr-only','GitHub actions'));menu.append(summary,items);
 for(const [label,run] of [['Create GitHub issue…',()=>openDraft(resource,'issue')],['Draft GitHub comment…',()=>openDraft(resource,'comment')],['Link existing issue or PR…',()=>openLink(resource)]]){
  const b=btn('',label);b.onclick=()=>{menu.open=false;perform(run);};items.append(b);
 }
 box.append(menu);return box;
}
async function afterGitHubLink(resource){
 if(resource.kind==='attachment'&&$('conversation-reader').open)return openAttachment(resource.id);
 await refreshAfterItemChange();
}
let draftResource=null,draftFormat='issue',draftSequence=0,draftActiveKey='',draftLatest=null;
const draftBuffers=new Map();
function captureDraft(){if(draftActiveKey&&draftBuffers.has(draftActiveKey))draftBuffers.get(draftActiveKey).capture($('github-draft-issue-title').value,$('github-draft-body').value);}
function draftEditNotice(){const buffer=draftBuffers.get(draftActiveKey);$('github-draft-edits').hidden=!buffer?.edited;}
async function openDraft(resource,format){captureDraft();draftResource=resource;draftFormat=format;draftActiveKey='';$('github-draft-repo').replaceChildren();$('github-draft-assignee').replaceChildren();$('github-draft-assignee').dataset.chosen='';$('github-draft-preview').hidden=true;$('github-draft-body').hidden=false;$('github-draft-preview-toggle').textContent='Preview rendered text';await renderDraft();if(!$('github-draft-dialog').open)$('github-draft-dialog').showModal();}
async function renderDraft(){
 captureDraft();const sequence=++draftSequence,key=JSON.stringify([draftResource,draftFormat]),format=draftFormat;
 if(!draftBuffers.has(key)){if(draftBuffers.size>=20){const clean=[...draftBuffers].find(([,buffer])=>!buffer.edited);if(clean)draftBuffers.delete(clean[0]);}draftBuffers.set(key,new DraftBuffer());}
 const buffer=draftBuffers.get(key);draftActiveKey=key;
 if(buffer.values.body!==undefined){$('github-draft-issue-title').value=buffer.values.title;$('github-draft-body').value=buffer.values.body;}
 else {$('github-draft-issue-title').value='';$('github-draft-body').value='';}
 $('github-draft-copy').disabled=$('github-draft-copy-title').disabled=$('github-draft-review').disabled=true;
 try{
 const draft=await api('/api/github/draft',{resource:draftResource,format,repository:$('github-draft-repo').value||undefined,include_meeting:$('github-draft-meeting').checked,include_speaker:$('github-draft-speaker').checked});
 if(sequence!==draftSequence||key!==draftActiveKey)return;
 // Capture edits made while the request was in flight, before accepting generated fields.
 buffer.capture($('github-draft-issue-title').value,$('github-draft-body').value);
 const values=buffer.accept(draft);draftLatest=draft;
 segmentedChoice($('github-draft-format'),[['issue','Issue draft'],['comment','Comment']],format,value=>{captureDraft();draftFormat=value;perform(renderDraft);});
 const repos=[...new Set([...draft.repositories,...(draft.repository?[draft.repository]:[])])],select=$('github-draft-repo');select.replaceChildren(option(repos.length?'Repository…':'No repository in the project',''),...repos.map(r=>option(r,r)));select.value=draft.repository||'';
 $('github-draft-issue-title').value=values.title;$('github-draft-body').value=values.body;$('github-draft-issue-title').hidden=$('github-draft-title-label').hidden=format!=='issue';
 renderDraftRouting(draft);renderDraftAssignee(draft,format);
 $('github-draft-notes').textContent=[...draft.notes,draft.assignee?'Assignee suggestion: '+draft.assignee+' (a confirmed owner).':''].filter(Boolean).join(' ');draftEditNotice();updateDraftLink();
 }finally{if(sequence===draftSequence)$('github-draft-copy').disabled=$('github-draft-copy-title').disabled=$('github-draft-review').disabled=false;}
}
// No repository to choose: show why, and fix it here. A task gets a project; a project gets a repository.
function renderDraftRouting(draft){
 const box=$('github-draft-routing'),resource=draftResource,key=JSON.stringify([resource,draft.projects,draft.repositories]);
 // Option changes refresh the draft; staged repository links stay while the routing is the same.
 if(box.dataset.key===key)return;box.dataset.key=key;box.replaceChildren();box.hidden=!!draft.repositories.length;
 if(box.hidden)return;
 if(!draft.projects.length){
  if(resource.kind!=='item'||!projectList().length){box.append(el('p','notice warning',projectList().length?'This conversation has no project. Assign it to a project to choose a repository.':'Create a project in Projects, then link a repository to it.'));return;}
  const choose=el('select'),apply=el('button','primary small-action','Use this project'),row=el('div','work-actions');
  choose.setAttribute('aria-label','Project for this item');choose.append(option('Choose a project…',''),...projectOptions({purpose:'work'}));apply.type='button';apply.disabled=true;
  choose.onchange=()=>{apply.disabled=!choose.value;};
  apply.onclick=()=>perform(async()=>{apply.disabled=true;try{await api('/api/work/project',{id:resource.id,revision:draft.revision,project_ids:[choose.value]});await renderDraft();perform(refreshAfterItemChange);}finally{apply.disabled=!choose.value;}});
  row.append(choose,apply);box.append(el('p','notice warning','This item has no project, so there is no repository to choose. Choose its project.'),row);return;
 }
 for(const project of draft.projects){
  // The one project editor links the repository (2026-12-20), with its address check and the save of the whole project.
  box.append(el('p','notice warning','No repository is linked to '+project.name+'.'),actionBtn('secondary small-action','Link a repository',()=>editProject(projectList().find(p=>p.id===project.id)||project,async()=>{await renderDraft();perform(refreshAfterItemChange);},{section:'repos'})));
 }
}
// Who the issue goes to: a person in Atlanta with a GitHub username. A confirmed owner is the default.
function renderDraftAssignee(draft,format){
 const select=$('github-draft-assignee'),people=draft.people||[],suggested=(draft.assignee||'').replace(/^@/,'');
 const chosen=select.dataset.chosen,keep=chosen!==undefined&&chosen!==''?chosen:null;
 select.replaceChildren(option(people.length?'No assignee':'No person with a GitHub username',''),...people.map(p=>option(p.name+' · @'+p.login+(p.checked?'':' · not checked'),p.login)));
 const value=keep!==null?keep:suggested;select.value=people.some(p=>p.login===value)?value:'';
 select.hidden=format!=='issue';select.disabled=!people.length;
}
function updateDraftLink(){
 const repo=$('github-draft-repo').value,open=$('github-draft-open'),assignee=$('github-draft-assignee').value;open.hidden=draftFormat!=='issue'||!repo;
 if(!open.hidden)open.href='https://github.com/'+repo+'/issues/new?'+new URLSearchParams({title:$('github-draft-issue-title').value,body:$('github-draft-body').value,...(assignee?{assignees:assignee}:{}),...(draftLatest?.labels?.length?{labels:draftLatest.labels.join(',')}:{})});
}
$('github-draft-assignee').onchange=()=>{const select=$('github-draft-assignee');select.dataset.chosen=select.value||'-';updateDraftLink();};
async function copyText(text){
 try{await navigator.clipboard.writeText(text);}catch{const area=el('textarea');area.value=text;document.body.append(area);area.select();document.execCommand('copy');area.remove();}
 toast('Copied · paste it in GitHub');
}
$('github-draft-close').onclick=()=>{captureDraft();$('github-draft-dialog').close();};
$('github-draft-dialog').addEventListener('close',captureDraft);
for(const id of ['github-draft-meeting','github-draft-speaker','github-draft-repo'])$(id).onchange=()=>{updateDraftLink();perform(renderDraft);};
$('github-draft-body').oninput=$('github-draft-issue-title').oninput=()=>{captureDraft();draftEditNotice();updateDraftLink();};
$('github-draft-preview-toggle').onclick=()=>{const area=$('github-draft-body'),view=$('github-draft-preview'),show=view.hidden;if(show)view.innerHTML=renderMarkdown(area.value);view.hidden=!show;area.hidden=show;$('github-draft-preview-toggle').textContent=show?'Back to editing':'Preview rendered text';};
$('github-draft-copy').onclick=()=>perform(()=>copyText($('github-draft-body').value));
$('github-draft-copy-title').onclick=()=>perform(()=>copyText($('github-draft-issue-title').value));
let linkResource=null,linkCandidates=[];
async function openLink(resource){
 linkResource=resource;$('github-link-error').hidden=true;$('github-link-ref').value='';$('github-link-results').replaceChildren();
 let draft={repositories:[]};try{draft=await api('/api/github/draft',{resource,format:'comment'});}catch{}
 try{linkCandidates=(await api('/api/github/overview?filter=all')).items;}catch{linkCandidates=[];}
 const repos=[...new Set([...draft.repositories,...linkCandidates.map(r=>r.repository)])];
 $('github-link-repo').replaceChildren(option('Any repository',''),...repos.map(r=>option(r,r)));$('github-link-repo').value=draft.repositories[0]||'';
 renderLinkResults();$('github-link-dialog').showModal();$('github-link-ref').focus();
}
function renderLinkResults(){
 const query=$('github-link-ref').value.trim().toLocaleLowerCase(),repo=$('github-link-repo').value,list=$('github-link-results');
 const rows=query&&!/^#?\d+$|github\.com|\/.+#/.test(query)?linkCandidates.filter(r=>(!repo||r.repository===repo)&&(r.title+' #'+r.number).toLocaleLowerCase().includes(query)).slice(0,30):[];
 list.replaceChildren(...rows.map(r=>sourceRow(false,[el('span','row-tag '+(r.kind==='issue'?'issue':'pr'),r.kind==='issue'?'Issue':'PR'),el('span','row-who',r.repository.split('/')[1]),el('span','row-number','#'+r.number),el('strong','row-title',r.title),el('span','row-when',r.state)],async()=>{$('github-link-ref').value=r.repository+'#'+r.number;renderLinkResults();})));
 list.hidden=!rows.length;listTabStop(list);
}
$('github-link-ref').oninput=$('github-link-repo').onchange=renderLinkResults;
$('github-link-close').onclick=()=>$('github-link-dialog').close();
$('github-link-form').onsubmit=event=>{event.preventDefault();return perform(async()=>{
 try{await api('/api/github/link',{resource:linkResource,reference:$('github-link-ref').value,repository:$('github-link-repo').value});$('github-link-dialog').close();toast('Linked in Atlanta · GitHub is not changed');await afterGitHubLink(linkResource);}
 catch(e){showError($('github-link-error'),e.message);}});};
// Statuses come from one vocabulary (status.js).
function statusBadge(status,detail){const badge=el('span','status-badge status-'+status.tone);badge.append(icon(status.icon||(status.tone==='danger'?'warning':status.tone==='warn'?'warning':status.tone==='ok'?'check':'circle')),el('span','',status.label+(detail?' · '+detail:'')));return badge;}
function workReviewBadge(state,item){return ['needs_review','edited'].includes(state)&&!(item&&item.kind==='task'&&(item.status==='done'||['done','cancelled'].includes(item.workflow_state)))?statusBadge(AtlantaStatus.status('review',state)):'';}
// The people who work on a shared task: the owner first (accountable), then the others.
function taskCoAssignees(item){return (item.assignee_person_ids||[]).slice(1).map(id=>(state.people||[]).find(p=>p.id===id)).filter(Boolean);}
function taskPeopleNames(item){return [item.owner,...taskCoAssignees(item).map(p=>p.name)].filter(Boolean);}
// The compact task card (approved 2026-11-21): sources, created and due dates with the tools; the title alone; the last update; then state, priority, owner and project as small badges.
// Subtasks sit inside the card of their main task. Facts stay read-only; the task editor is the one place to change them.
function globalTaskRow(item,today,{select=true,showProject=true,nested=false}={}) {
 const [kind,label]=dueInfo(item,today),row=el('div','tracked-task task-tile '+kind+(nested?' task-tile-nested':''));row.dataset.itemId=item.id;
 const main=el('div','tracked-main'),meta=el('div','tracked-meta task-tile-facts'),who=el('span','tracked-owner');
 const projects=(item.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
 const co=taskCoAssignees(item),ownerName=item.owner||'No owner';
 const face=avatar(item.owner||'');if(!item.owner)face.classList.add('no-owner');who.append(face,el('span','task-owner-name',nested&&item.owner?ownerName.split(/\s+/)[0]:ownerName));if(co.length)who.append(el('span','task-owner-more','+'+co.length));
 who.title='Owner: '+(item.owner||'none')+(co.length?' · Also working on it: '+co.map(p=>p.name).join(', '):'');
 const title=actionBtn('quiet tracked-text task-title',item.text,()=>openTaskPanel(item.id));
 const stateName=AtlantaTasks.STATES[AtlantaTasks.workflow(item)]||'';
 // Facts are read-only. Opening a task is the single place for editing its owner, state, priority and dates.
 const stateFact=el('span','task-fact task-state',stateName),dueFact=el('span','task-fact due-label '+kind),ownerFact=el('span','task-fact owner-fact');ownerFact.append(who);
 stateFact.setAttribute('data-state',AtlantaTasks.workflow(item));stateFact.prepend(icon(workflowIcon(AtlantaTasks.workflow(item))));
 dueFact.title=item.due_date?date(item.due_date)+' · '+label:label;
 const relative=dueShort(item,today);
 dueFact.append(icon('calendar'),el('span','task-due-date',item.due_date?(nested?date(item.due_date).slice(0,5):date(item.due_date)):label));
 if(item.due_date&&relative)dueFact.append(el('span','task-due-relative',nested?relative:'('+relative+')'));
 // A moved deadline keeps the first one in view (2026-12-14): a renegotiated date is not the same as an on-time one.
 const firstDue=AtlantaTasks.originalDue(item);if(item.due_date&&firstDue&&firstDue!==item.due_date){dueFact.classList.add('due-moved');dueFact.title+=' · first due '+date(firstDue);if(!nested)dueFact.append(el('span','task-due-first','was '+date(firstDue)));}
 const priority=item.priority||'normal',priorityLabel=({critical:'Critical',high:'High',normal:'Normal',low:'Low'})[priority]||'Normal';
 const priorityBadge=el('span','task-fact task-priority '+priority,priorityLabel);priorityBadge.prepend(el('span','sr-only','Priority: '),icon('flag'));
 meta.append(stateFact,priorityBadge,ownerFact);
 // Normal says nothing, so only another priority takes a place (2026-12-17).
 priorityBadge.hidden=priority==='normal';
 // A task that starts later says when (2026-12-15); it is planned work, not late work.
 if(item.start_date&&item.start_date>today&&AtlantaTasks.isOpen(item)&&!['in_progress','review'].includes(item.workflow_state)){const fact=el('span','task-fact task-start','Starts '+date(item.start_date));fact.prepend(icon('calendar'));stateFact.after(fact);}
 // Waiting on (2026-12-15): who or what a waiting or blocked task waits for, next to its state.
 if(['waiting','blocked'].includes(item.workflow_state)){const waitingOn=waitingOnName(item);if(waitingOn)stateFact.after(el('span','task-fact task-waiting-on','Waiting on '+waitingOn));}
 // Ready for review shows who accepts the result: the owner of the task's project (2026-12-15).
 if(item.workflow_state==='review'){if(reviewersOf(item).length){const fact=el('span','task-fact task-reviewer','Accepts: '+reviewerNames(item));fact.title='The project owner accepts this result';stateFact.after(fact);}}
 // Dependencies (2026-12-14): an open one shows what holds the task; a blocked task whose dependencies finished can go on.
 if((item.depends_on||[]).length){const deps=AtlantaTasks.dependencies(item,hierarchyIndexFor().byId),fact=el('span','task-fact task-waits');fact.append(icon('branch'));
  // A dependency that reopened after this task started (2026-12-16): a fact, not a change; the person decides if it blocks.
  const back=deps.open.filter(d=>d.reopened_at);
  if(back.length&&['in_progress','review'].includes(AtlantaTasks.workflow(item))){fact.classList.add('reopened');fact.append(document.createTextNode(back.length===1?'A task it needs reopened':back.length+' tasks it needs reopened'));fact.title='Reopened: '+back.map(d=>d.text).join(' · ')+'. The state of this task stays as it is.';stateFact.after(fact);}
  else if(deps.open.length){fact.append(document.createTextNode('Waits for '+deps.open.length));fact.title='Waits for: '+deps.open.map(d=>d.text).join(' · ');stateFact.after(fact);}
  else if(deps.missing){fact.append(document.createTextNode('Waits for a missing task'));fact.title='A task it waits for no longer exists. Open the task and check its dependencies.';stateFact.after(fact);}
  else if(['waiting','blocked'].includes(AtlantaTasks.workflow(item))){fact.classList.add('ready');fact.append(document.createTextNode('Ready to continue'));fact.title='Every task it waited for is finished';stateFact.after(fact);}}
 {const blocker=typeof blockerFact==='function'?blockerFact(item):null;if(blocker)stateFact.after(blocker);}
 const head=el('div','entity-top task-tile-head'),tags=el('div','task-tile-tags'),chips=el('div','entity-chips'),tools=el('div','task-tile-tools');
 if(showProject&&!nested)for(const project of projects){const chip=projectChip(project);chip.querySelector('.project-dot').style.background='currentColor';chips.append(chip);}
 // The project closes the facts row (2026-11-21), so the title reads from edge to edge.
 if(chips.childNodes.length)meta.append(chips);
 const panels=el('div','card-expansions'),contextTools=el('div','task-context-tools');panels.hidden=true;
 // Sources and the Gmail draft are icons (approved 2026-11-19): green when linked, dimmed when not. The source icon opens the sources.
 const linked=taskMeetingList(item,itemsData.meetings),others=sourceChips(item,itemsData.meetings,{withMeetings:false});
 const origins=[...itemProviders(item)].filter(p=>TASK_ORIGINS[p]);
 if(linked||others.childNodes.length){const [name,glyph]=TASK_ORIGINS[origins[0]]||['Sources','link'],control=cardDisclosure('Sources','link',[...(linked?[linked]:[]),...(others.childNodes.length?[others]:[])],panels);
  control.classList.add('task-sources-control','task-origin','task-link-icon');control.replaceChildren(icon(glyph),el('span','sr-only',name));const names=origins.map(p=>TASK_ORIGINS[p][0]).join(', ')||'Sources';control.setAttribute('aria-label','Sources: '+names);control.title='Sources: '+names;if(!nested)tags.append(control);}
 else if(!nested)tags.append(missingLink('video','No linked meeting or source'));
 const mailed=emailMark(item);if(mailed)tags.append(mailed);else if(!nested)tags.append(missingLink('mail','No Gmail draft'));
 if(!nested){if(item.created&&Number.isFinite(Date.parse(item.created)))tags.append(el('span','task-created',date(item.created)));tags.append(dueFact);}
 if(typeof taskHierarchyBadge==='function'&&!nested){const hierarchy=taskHierarchyBadge(item);if(hierarchy)tags.append(hierarchy);}
 const review=workReviewBadge(item.review_state,item);if(review)tags.append(review);
 if(item.legacy_unreviewed&&item.review_state!=='confirmed')tags.append(el('span','badge','Existing task · review gradually'));
 if(item.follow_up_date)tags.append(el('span','task-follow-up'+(item.follow_up_date<=today?' check-due':''),'Next check · '+date(item.follow_up_date)));
 const description=String(item.details||'').trim();
 if(description){const control=cardDisclosure('Description','notes',[taskDescription(description)],panels);control.classList.add('task-description-control');contextTools.append(control);}
 const open=compactAction(actionBtn('quiet task-open','Open task',()=>openTaskPanel(item.id)),'external');tools.append(contextTools,open);
 // The comment and all expanded content belong to the task, above its facts line.
 const update=nested?null:AtlantaTasks.lastUpdate(item);let box=null;
 if(update){box=el('div','task-update');const last=el('p','task-last-line');last.textContent=String(update.text||'').replace(/[*_`#>\[\]]/g,'').replace(/\s+/g,' ').trim();
  box.append(icon('update'),el('span','task-last-when',dateTime(update.at)),last);box.title='Last update · '+dateTime(update.at)+' · '+update.text;}
 if(nested){const line=el('div','task-tile-line');line.append(tags,title,ownerFact,dueFact,tools);main.append(line,panels);}
 else{head.append(tags,tools);main.append(head,title);if(box)main.append(box);main.append(panels,meta);}
 if(item.acceptance_state==='proposed'){const actions=el('div','action-group proposal-actions');if(item.dismissed){const restore=el('button','secondary small-action','Restore proposal');restore.onclick=()=>perform(()=>changeItem(item,{dismissed:false}));actions.append(compactAction(restore,'restore'));}else{const accept=el('button','primary small-action','Accept task'),edit=el('button','secondary small-action','Edit'),skip=el('button','secondary small-action','Skip proposal');accept.onclick=()=>perform(()=>changeItem(item,{acceptance_state:'accepted'}));edit.type='button';edit.onclick=()=>perform(()=>openTaskPanel(item.id));skip.onclick=()=>perform(()=>changeWithUndo(item,{dismissed:true},'Proposal skipped: '+item.text,{dismissed:false}));compactAction(accept,'check');compactAction(edit,'edit');compactAction(skip,'close');actions.append(accept,edit,skip);}main.append(actions);}
 const marks=el('div','task-row-marks');if(select&&item.acceptance_state!=='proposed'&&!item.dismissed){const pick=el('label','task-pick'),select=el('input');select.type='checkbox';pick.title='Select for a bulk change';select.checked=taskSelection.has(item.id);select.setAttribute('aria-label','Select task: '+item.text);select.onchange=()=>{if(select.checked){if(taskSelection.size>=100){select.checked=false;toast('Select up to 100 tasks');return;}taskSelection.set(item.id,{id:item.id,revision:item.revision});}else taskSelection.delete(item.id);renderBulkTasks();};pick.append(select,el('span','sr-only','Select'));marks.append(pick);}
 // The round control marks the task done (Undo in the toast) or reopens it; selection replaces it while tasks are selected.
 else if(item.acceptance_state!=='proposed'&&!item.dismissed){const finished=item.status==='done',done=compactAction(doneButton(item),finished?'check':'circle');done.classList.add('task-done-toggle');marks.append(done);}
 cardLifecycle(row,['done','cancelled'].includes(AtlantaTasks.workflow(item))?'closed':item.acceptance_state==='proposed'?'proposed':'active');
 row.append(marks,main);
 if(item.acceptance_state!=='proposed'&&!nested){
  const more=el('details','task-more'),trigger=el('summary','overflow-trigger','...');trigger.setAttribute('aria-label','More task actions');trigger.title='More task actions';
  const actions=itemActions(item,row),timeline=actionBtn('quiet','Timeline',()=>openTaskPanel(item.id,{focusTimeline:true}));actions.prepend(timeline);more.append(trigger,actions);tools.append(more);
 }
 return row;
}
// A short due fact for the card: the date and how far away it is (6d overdue, today, in 3d).
function dueShort(item,today){if(item.status==='done')return 'done';if(!item.due_date)return '';const days=daysBetween(today,item.due_date);return days<0?(-days)+'d overdue':days===0?'today':'in '+days+'d';}
const TASK_ORIGINS={meeting:['Meeting','video'],gmail:['Gmail thread','mail'],google_chat:['Chat','update'],github:['GitHub','branch'],agentmail:['AgentMail','mail']};
function missingLink(name,label){const mark=el('span','task-link-icon inactive');mark.title=label;mark.setAttribute('role','img');mark.setAttribute('aria-label',label);mark.append(icon(name));return mark;}
function taskDescription(text){const node=el('p','task-description',text);node.title=text;return node;}
// Secondary tools share one disclosure; content and the current action stay outside it.
function cardDetails(...parts){const box=el('details','card-details');box.append(el('summary','','More details'));for(const part of parts)if(part)box.append(part);return box;}
function cardLifecycle(row,state){row.classList.add('work-card','work-card-'+state);row.setAttribute('data-lifecycle',state);}
function decisionRow(item,byId) {
 const row=el('div','tracked-task decision entity-card task-card '+item.status), main=el('div','tracked-main'), meta=el('div','tracked-meta');
 // The shared card: wording with its project, the state, only the action that waits for a person, the source.
 const projects=(item.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
 if(projects.length===1&&projects[0].color){row.classList.add('has-project-line');row.style.setProperty('--project-color',projects[0].color);}
 meta.append(decisionBadge(item));{const blocker=typeof blockerFact==='function'?blockerFact(item):null;if(blocker)meta.append(blocker);}
 // A decision that waits for a person has one clear button; the status change stays next to it.
 if(item.status==='accepted'&&decisionState(item).action)meta.append(compactAction(actionBtn('primary small-action',decisionState(item).action,()=>changeItem(item,{status:'accepted'})),'verified'));
 if(item.superseded_by&&byId[item.superseded_by]) meta.append(el('span','hint','Replaced by: '+byId[item.superseded_by].text));
 for(const id of item.supersedes||[]) if(byId[id]) meta.append(el('span','hint','Replaces: '+byId[id].text));
 const next={proposed:['accepted','Accept'],accepted:['proposed','Mark as proposed'],superseded:[item.superseded_previous_status==='accepted'?'accepted':'proposed',item.superseded_previous_status==='accepted'?'Restore as accepted':'Restore as proposed']}[item.status];
 // Accept is the action that waits; Mark as proposed and Restore are rare and live in the … menu.
 const change=actionBtn(item.status==='proposed'?'primary small-action':'quiet',next[1],()=>changeItem(item,{status:next[0]}));if(item.status==='proposed')compactAction(change,'check');if(item.status==='proposed')meta.append(change);
 const head=el('div','entity-top'),chips=el('div','entity-chips'),text=el('p','tracked-text',item.text);for(const project of projects)chips.append(projectChip(project));const tools=el('div','card-tools');tools.append(...editDeleteButtons(item,text));head.append(text,tools);meta.append(chips);
 const sources=sourceChips(item,itemsData.meetings);if(sources.childNodes.length)meta.append(cardContext('Sources','link',[sources]));meta.append(cardContext('More details','gear',[githubActions({kind:'item',id:item.id}),historyBlock(item,itemsData.meetings),evidenceBlock(item,itemsData.meetings)]));main.append(head,meta);
 cardLifecycle(row,item.status==='superseded'?'closed':item.status==='proposed'?'proposed':'active');
 row.append(el('span'),main);
 const more=el('details','task-more'),trigger=el('summary','overflow-trigger','...');trigger.setAttribute('aria-label','More decision actions');trigger.title='More decision actions';const menuActions=itemActions(item,row,{direct:true});if(item.status!=='proposed')menuActions.prepend(change);more.append(trigger,menuActions);row.append(more); return row;
}
async function loadTasks() { const busy=()=>itemEditing||editorDirty.keys().includes('inline-edit');if(busy())return;await ensureTaskModel();const fresh=await api('/api/items?light=1'); if(busy())return;const signature=JSON.stringify(fresh); if(signature===lastTasks) return; lastTasks=signature; itemsData=fresh; renderTasks(); refreshSourceTaskMarks(); }
// Source identity: every item, proposal and inbox row names where it came from.
const SOURCES={manual:['Manual',''],meeting:['Meeting','src-meeting'],gmail:['Gmail','src-gmail'],google_chat:['Chat','src-chat'],github:['GitHub','src-github'],excerpt:['Excerpt','src-meeting'],agentmail:['AgentMail','src-gmail']};
function originChip(provider,label,open){
 const chip=el(open?'button':'span','source-chip '+(SOURCES[provider]?.[1]||''));chip.append(el('i'),el('b','',SOURCES[provider]?.[0]||provider));
 if(label)chip.append(el('span','',label));
 if(open){chip.type='button';chip.title='Open the source';chip.onclick=()=>perform(open);}
 return chip;
}
function relTime(ms){
 if(!ms)return '';const minutes=Math.round((Date.now()-ms)/60000);
 if(minutes<1)return 'now';if(minutes<60)return minutes+' min';if(minutes<24*60)return Math.round(minutes/60)+' h';
 const day=new Date(ms);return date(ms);
}
function dayLabel(ms){return date(ms);}
// A person in Gmail or Chat: initials on a colour that stays the same for the same name.
function avatar(name){const node=el('span','speaker-badge',initials(name||'?')||'?');node.title=name||'';return paintAvatar(node,name);}
function personName(from){const match=(from||'').match(/^\s*"?([^"<]+?)"?\s*</);return (match?match[1]:from||'Unknown').trim();}
function jobText(job){return job.running?'Syncing…':{continue:'More to sync',synced:'Up to date',error:'Sync failed',idle:''}[job.status]??job.status;}
// The bar on top of a source: who is connected, what the sync does, and any problem in plain words.
function sourceState(name,connected,parts,problem){
 $(name+'-panel').classList.toggle('disconnected',!connected);
 $(name+'-status').textContent=connected?parts.filter(Boolean).join(' · '):'Not connected';
 $(name+'-notice').hidden=!problem;$(name+'-notice').textContent=problem||'';
}
// A plain button in a labelled group, not a listbox option: the open row says so with aria-current and is the one tab stop (2026-12-07).
function sourceRow(selected,cells,onopen){
 const row=btn('source-row'+(selected?' selected':''));if(selected)row.setAttribute('aria-current','true');row.tabIndex=selected?0:-1;
 row.append(...cells);row.onclick=()=>perform(onopen);return row;
}
function listTabStop(list){const rows=[...list.querySelectorAll('.source-row')];if(rows.length&&!rows.some(row=>row.tabIndex===0))rows[0].tabIndex=0;}
// A source that already has a task shows a green task mark in its row (2026-11-22). The mark opens the task;
// the rest of the row still opens the source. Hidden (dismissed) tasks do not count.
let sourceTaskData=null,sourceTaskMap=new Map();
function sourceTasks(provider,externalId){
 if(sourceTaskData!==itemsData){sourceTaskData=itemsData;sourceTaskMap=new Map();
  for(const item of itemsData?.items||[])if(item.kind==='task'&&!item.dismissed)for(const source of itemSources(item)){const key=source.provider+'\n'+source.external_id;sourceTaskMap.set(key,[...(sourceTaskMap.get(key)||[]),item]);}}
 return sourceTaskMap.get(provider+'\n'+externalId)||[];
}
function sourceTaskMark(tasks){
 if(!tasks.length)return null;const open=tasks.filter(t=>t.status!=='done'),target=open[0]||tasks[0];
 const mark=el('span','row-task-link'+(open.length?'':' done'));mark.append(icon('check'));if(tasks.length>1)mark.append(el('span','row-task-count',String(tasks.length)));
 const label=(tasks.length>1?tasks.length+' tasks from this source. ':'')+'Open task: '+target.text;mark.title=label;mark.setAttribute('aria-label',label);mark.setAttribute('role','link');
 mark.onclick=event=>{event.stopPropagation();perform(()=>openTaskPanel(target.id));};return mark;
}
function sourceTitle(className,text,tasks){const cell=el('span','row-title-cell'),title=el(className==='strong'?'strong':'span','row-title',text);cell.append(title);const mark=sourceTaskMark(tasks);if(mark)cell.append(mark);return cell;}
// The marks follow the tasks: a task made from the open source appears in the list at once.
function refreshSourceTaskMarks(){
 if(view!=='tasks')return;
 if(workTab==='github'&&ghSection==='items')renderGitHubList();else if(workTab==='gmail')renderMailList();
 else if(workTab==='chat')for(const row of document.querySelectorAll('#chat-detail .chat-msg[data-name]')){row.querySelector(':scope>.row-task-link')?.remove();const mark=sourceTaskMark(sourceTasks('google_chat',row.dataset.name));if(mark)row.append(mark);}
}
// Arrow keys move through a source list like in a mail client.
function listKeys(list){list.onkeydown=event=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;const rows=[...list.querySelectorAll('.source-row')],at=rows.indexOf(document.activeElement);if(at<0)return;const next=event.key==='Home'?rows[0]:event.key==='End'?rows.at(-1):rows[Math.max(0,Math.min(rows.length-1,at+(event.key==='ArrowDown'?1:-1)))];if(next){event.preventDefault();for(const row of rows)row.tabIndex=row===next?0:-1;next.focus();next.click();}};listTabStop(list);}
function emptyState(box,text){box.replaceChildren(el('p','source-empty',text));}
// Opening a thread is a content change, not a status message: the reader's heading takes the focus (2026-12-07).
function readerFocus(box){const head=box?.querySelector?.('h3');if(head){head.tabIndex=-1;head.focus({preventScroll:true});}}
function segmentedChoice(box,choices,current,choose){
 box.replaceChildren(...choices.map(([value,label])=>{const b=btn(value===current?'selected':'',label);b.setAttribute('aria-pressed',String(value===current));b.onclick=()=>choose(value);return b;}));
}
function cacheAccounts(select,button,accounts,running){
 const old=select.value;select.replaceChildren(...accounts.map(([label,value])=>option(label,value)));
 if(accounts.some(a=>a[1]===old))select.value=old;button.disabled=running||!accounts.length;
}
async function openSource(source){
 if(source.provider==='meeting')return openMeeting(source.external_id);
 if(source.provider==='manual'){toast('Your original text is saved under Sources in the task card.');return;}if($('task-panel').open){if(!(await leaveEdits()))return;$('task-panel').close();}
 if(source.remote?.authority==='conversation'){const link=(itemsData.graph?.conversation_links||[]).find(a=>a.source_id===source.id);if(link)return openAttachment(link.id);}
 if(view==='projects'){show('tasks');lastTasks='';await loadTasks();}
 if(source.provider==='gmail'){showWorkTab('gmail');await openMail(source.external_id);}
 else if(source.provider==='agentmail'){showWorkTab('agentmail');await loadAgentMail();await openAgentMail(source.external_id,source.account,source);}
 else if(source.provider==='google_chat'){chatSpace=source.external_id.split('/messages/')[0];chatMessage=source.external_id;showWorkTab('chat');}
 else if(source.provider==='github'&&source.remote?.authority==='github_code'){
  showWorkTab('github');showGitHubSection('reports');
  try{await openRepoReport(source.remote.report_id);}catch(exc){const box=$('repo-report-detail'),snapshot=(itemsData.graph?.source_revisions||[]).find(r=>r.id===source.current_revision);box.replaceChildren(el('h3','','Saved code evidence'),el('p','hint','The local report is unavailable. Saved source evidence is kept.'),el('pre','report-source',snapshot?.text||''));const link=reportLink(source.remote.url,'Open code on GitHub');if(link)box.append(link);}
 }
 else if(source.provider==='github'){showWorkTab('github');showGitHubSection('items');await openGitHubItem(Number(source.external_id.split(':')[1]));}
}

let agentMailInbox='', agentMailRows=[], agentMailId='';
async function loadAgentMail(refresh=false){
 const request=readers.start('agentmail-list'),status=await api('/api/agentmail');
 if(!readers.current(request))return;
 if(status.inbox!==agentMailInbox){agentMailInbox=status.inbox;agentMailRows=[];agentMailId='';$('agentmail-detail').replaceChildren();}
 const connected=!!agentMailInbox;
 $('agentmail-status').textContent=connected?agentMailInbox:'Connect your test inbox';
 $('agentmail-connect').hidden=connected;
 for(const id of ['agentmail-refresh','agentmail-disconnect','agentmail-content'])$(id).hidden=!connected;
 if(!connected)return;
 if(refresh||!agentMailRows.length){
  const response=await api('/api/agentmail/messages');
  if(!readers.current(request)||response.inbox!==agentMailInbox)return;
  agentMailRows=response.messages;
 }
 renderAgentMailList();
}
function renderAgentMailList(){
 const list=$('agentmail-list');
 list.replaceChildren(...agentMailRows.map(row=>sourceRow(row.id===agentMailId,
  [el('strong','row-title',row.subject),el('span','hint',row.sender)],()=>openAgentMail(row.id,agentMailInbox))));
 if(!agentMailRows.length)emptyState(list,'No incoming messages in this inbox.');
 listTabStop(list);
}
async function openAgentMail(id,inbox,saved=null){
 const request=readers.start('agentmail-message'),box=$('agentmail-detail');
 let row;
 try{row=await api('/api/agentmail/message?'+new URLSearchParams({id,inbox}));}
 catch(error){
  if(!readers.current(request))return;
  if(!saved)throw error;
  const revision=(itemsData.graph?.source_revisions||[]).find(value=>value.id===saved.current_revision);
  $('agentmail-content').hidden=false;
  box.replaceChildren(el('h3','','Saved AgentMail evidence'),el('p','hint','The live message is unavailable.'),el('pre','message-text',revision?.text||''));
  return;
 }
 if(!readers.current(request)||view!=='tasks'||workTab!=='agentmail')return;
 agentMailId=id;renderAgentMailList();
 const capture=(button,linkOnly)=>suggestTask(button,{provider:'agentmail',inbox,id,revision:row.revision,link_only:linkOnly});
 const create=btn('secondary','Create task…'),update=btn('secondary','Add update to task…');
 create.onclick=()=>perform(()=>capture(create,false));update.onclick=()=>perform(()=>capture(update,true));
 create.disabled=update.disabled=!row.body;
 const actions=el('div','action-group');actions.append(create,update);
 box.replaceChildren(el('h3','',row.subject),el('p','hint',[row.sender,row.timestamp&&dateTime(row.timestamp)].filter(Boolean).join(' · ')),
  el('pre','message-text',row.body||'No inline text. Attachments are not loaded.'),actions);
 if(row.truncated)box.append(el('p','hint','The message is longer than the local preview.'));
}
$('agentmail-connect').onsubmit=event=>{
 event.preventDefault();
 perform(async()=>{
  const field=$('agentmail-key'),key=field.value;
  field.value='';
  await api('/api/agentmail/connect',{inbox:$('agentmail-inbox').value,key});
  if(view==='tasks'&&workTab==='agentmail')await loadAgentMail(true);
 });
};
$('agentmail-refresh').onclick=()=>perform(()=>loadAgentMail(true));
$('agentmail-disconnect').onclick=()=>perform(async()=>{
 if(!(await ask('Disconnect this AgentMail inbox from Atlanta?',{ok:'Disconnect',cancel:'Keep connected'})))return;
 await api('/api/agentmail/disconnect',{});
 if(view==='tasks'&&workTab==='agentmail')await loadAgentMail();
});

let mailView='needs_reply',mailTimer=null,mailAIWasRunning=false,mailThread='',mailThreads=[],mailAutoSyncedAt=0,mailAIStatus={},mailAISeenJob='';
async function loadMail(){
 const status=await api('/api/gmail'),ai=await api('/api/gmail/ai');
 mailAIStatus=ai;
 const aiText=ai.running?'Email AI is reading the approved message'+(ai.model?' with '+ai.model:'')+'…':ai.error?'Email AI: '+ai.error:['complete','reused'].includes(ai.status)?mailAIResultText(ai):'';
 sourceState('gmail',status.connected,[status.account,AtlantaUX.count(status.count,'thread'),jobText(status.job),status.sync.last_sync&&'updated '+relTime(status.sync.last_sync*1000),status.sync.limited&&'first 200 threads'],status.job.error||aiText);
 $('gmail-ai-cancel').hidden=!ai.running;
 if(ai.running||ai.error)refreshJobs();
 if(!ai.running&&(mailAIWasRunning||(['complete','reused'].includes(ai.status)&&ai.job_id!==mailAISeenJob))){lastTasks='';await loadTasks();if(['complete','reused'].includes(ai.status)){mailAISeenJob=ai.job_id;toast(mailAIResultText(ai));}}
 mailAIWasRunning=ai.running;
 $('gmail-sync').disabled=!status.connected||status.job.running;$('gmail-sync').textContent=status.job.running?'Syncing…':status.job.status==='continue'?'Continue sync':'Sync';
 $('gmail-cancel').disabled=!status.job.running;
 cacheAccounts($('gmail-cache-account'),$('gmail-clear'),status.cached_accounts.map(a=>[a,a]),status.job.running);
 // The open Gmail tab keeps the cache current: a sync starts when the last one is old or did not finish.
 if(mailSyncDue(status,Date.now())){mailAutoSyncedAt=Date.now();try{await api('/api/gmail/sync',{});return loadMail();}catch(e){/* A recording or processing has priority; the next check tries again. */}}
 segmentedChoice($('gmail-filters'),[['needs_reply','Needs reply'],['waiting','Waiting for'],['all','All']],mailView,value=>{mailView=value;perform(loadMail);});
 mailThreads=status.connected?await api('/api/gmail/threads?view='+mailView):[];
 renderMailList();renderMailAI();
 if(!mailThread)emptyState($('gmail-detail'),mailThreads.length?'Choose a thread above to read it here.':'');
 if(mailTimer)clearTimeout(mailTimer);mailTimer=null;
 // While a job runs, the list updates every 2 s. Otherwise a quiet check each minute; a failed check shows no error.
 if(view==='tasks'&&workTab==='gmail'&&!document.hidden)mailTimer=status.job.running||ai.running?setTimeout(()=>perform(loadMail),2000):setTimeout(()=>loadMail().catch(()=>{}),MAIL_CHECK_MS);
}
const MAIL_CHECK_MS=60000,MAIL_STALE_MS=5*60000;
function mailSyncDue(status,now){
 if(!status.connected||status.job.running||now-mailAutoSyncedAt<MAIL_STALE_MS)return false;
 const last=(status.sync?.last_sync||0)*1000;
 return !status.count||status.job.status==='continue'||!last||now-last>=MAIL_STALE_MS;
}
function renderMailList(){
 const query=$('gmail-search').value.trim().toLocaleLowerCase(),list=$('gmail-threads');const focused=list.contains(document.activeElement);
 const rows=mailThreads.filter(t=>!query||(t.subject+' '+t.sender).toLocaleLowerCase().includes(query));
 list.replaceChildren(...rows.map(t=>sourceRow(t.id===mailThread,[el('span','row-tag '+t.view,t.view==='waiting'?'Waiting':'Reply'),el('strong','row-who',personName(t.sender)),sourceTitle('span',t.subject,sourceTasks('gmail',t.id)),el('span','row-when',relTime(t.date))],()=>openMail(t.id))));
 if(focused)list.querySelector('.selected')?.focus();
 if(!rows.length)emptyState(list,mailThreads.length?'No thread matches this filter.':'No threads in this view. Choose Sync to fetch the latest page.');
}
$('gmail-search').oninput=renderMailList;listKeys($('gmail-threads'));listKeys($('agentmail-list'));listKeys($('github-link-results'));
async function openMail(key){
 const request=readers.start('mail'),thread=await api('/api/gmail/thread?id='+encodeURIComponent(key));if(!readers.current(request)||view!=='tasks'||workTab!=='gmail')return;const box=$('gmail-detail');mailThread=key;syncRoute(true);renderMailList();
 const head=el('div','reader-head'),attach=actionBtn('secondary small-action','Attach to project',()=>attachExternal('gmail',thread.id));showReaderProjects('gmail',thread.id,attach,request);
 head.append(attach,el('h3','',thread.subject),el('p','hint',AtlantaUX.count(thread.messages.length,'message')+' · cached '+relTime(thread.fetched_at*1000)+(thread.omitted?' · '+AtlantaUX.count(thread.omitted,'message')+' too large to load':thread.partial?' · only the latest 100 messages':'')));
 const body=el('div','reader-body');
 for(const message of thread.messages){
  const card=el('article','mail-message'+(message.sent?' sent':'')),top=el('div','message-top');card.dataset.threadId=thread.id;card.dataset.messageId=message.id;
  top.append(avatar(personName(message.sender)),el('strong','',personName(message.sender)),el('span','hint',dateTime(message.date)));
  if(message.identity)top.append(senderIdentityButton(message.identity,message.sender));
  card.append(top,message.body?sourceText(message.body):el('p','message-text',message.omitted?'This message is too large to load here. Open it in Gmail.':'No inline text body. Attachments are not fetched.'));
  if(message.body){
   const actions=el('div','message-actions'),suggest=el('button','secondary small-action','Create task'),analyze=el('button','quiet small-action','Analyze with AI');
   suggest.onclick=()=>perform(()=>suggestTask(suggest,{provider:'gmail',id:thread.id,revision:thread.revision,message_id:message.id}));
   const status=el('p','hint gmail-message-ai-status');status.hidden=true;status.setAttribute('role','status');
   suggest.type=analyze.type='button';analyze.dataset.messageAi='';
   analyze.onclick=()=>perform(()=>analyzeMail(thread,message,analyze,status));
   // Create task and Link to existing task (2026-12-20), the same words as on every selection.
   const linkTask=btn('secondary small-action','Link to existing task',()=>perform(()=>suggestTask(linkTask,{provider:'gmail',id:thread.id,revision:thread.revision,message_id:message.id,link_only:true})));actions.append(suggest,linkTask,analyze);card.append(actions,status);
  }
  body.append(card);
 }
 box.replaceChildren(head,body);renderMailAI();body.scrollTop=body.scrollHeight;readerFocus(box);
}
function mailAIResultText(ai){const count=ai.proposal_ids?.length||0;return count?AtlantaUX.count(count,'AI suggestion')+(count===1?' is':' are')+' waiting in Suggestions.':'Analysis complete. No supported task commitments were found; no suggestions were created.';}
function renderMailAI(){
 for(const card of $('gmail-detail').querySelectorAll('.mail-message')){
  const button=card.querySelector('[data-message-ai]'),note=card.querySelector('.gmail-message-ai-status');if(!button||!note)continue;
  const selected=card.dataset.threadId===mailAIStatus.thread_id&&card.dataset.messageId===mailAIStatus.message_id;
  button.disabled=!!mailAIStatus.running;button.textContent=selected&&mailAIStatus.running?'Analyzing…':'Analyze with AI';button.setAttribute('aria-busy',String(selected&&!!mailAIStatus.running));
  note.hidden=!selected;if(!selected)continue;
  const complete=['complete','reused'].includes(mailAIStatus.status);
  note.replaceChildren(document.createTextNode(mailAIStatus.running?'Analyzing the approved message…':mailAIStatus.error|| (complete?mailAIResultText(mailAIStatus):mailAIStatus.status||'')));
  if(complete&&mailAIStatus.proposal_ids?.length){const open=btn('quiet small-action','Open Inbox');open.onclick=()=>perform(openTaskInbox);note.append(' ',open);}
 }
}
async function analyzeMail(thread,message,button,note){
 if(button){button.disabled=true;button.textContent='Preparing analysis…';}if(note){note.hidden=false;note.textContent='Preparing the message-specific AI approval…';}
 try{
 const body={id:thread.id,revision:thread.revision,message_id:message.id},preview=await api('/api/gmail/ai/preview',body);
 const prompt=preview.cached?'Reuse the saved analysis for this exact message and AI settings? No new AI request will be sent. Existing review states stay unchanged.':'Send this selected email message to the AI endpoint below?\n\nAccount: '+preview.account+'\nSubject: '+preview.subject+'\nSize: '+preview.characters+' characters including sender and subject\nEndpoint: '+preview.endpoint+'\nModel: '+preview.model+'\nReasoning: '+preview.reasoning+' · Output limit: '+preview.max_tokens+' tokens\n\nThis endpoint may be remote. Approval applies only to this message revision and these settings. Proposals require your later Accept/Link.';
 if(!(await ask(prompt,{ok:preview.cached?'Show saved analysis':'Approve and analyze',cancel:'Cancel'}))){if(note)note.hidden=true;return;}
 const result=await api('/api/gmail/ai/start',{...body,preview_token:preview.preview_token,approved:true});
 mailAIWasRunning=!!result.running;
 if(result.status==='reused'){await refreshAfterItemChange();toast('Saved analysis reused · review state kept');}
 await loadMail();
 }catch(exc){if(note){note.hidden=false;note.textContent=exc.message;}throw exc;}finally{if(button){button.disabled=!!mailAIStatus.running;button.textContent=mailAIStatus.running?'Analyzing…':'Analyze with AI';}}
}
async function gmailConnect(){const result=await api('/api/calendar/connect',{capability:'gmail'});$('gmail-auth-link').href=result.authorization_url;$('gmail-auth-link').hidden=false;toast('Approve Gmail read-only access in your browser, then come back here');}
$('gmail-ai-cancel').onclick=()=>perform(async()=>{await api('/api/gmail/ai/cancel',{});await loadMail();});
$('gmail-refresh').onclick=()=>perform(loadMail);
$('gmail-connect').onclick=$('gmail-connect-again').onclick=()=>perform(gmailConnect);
$('gmail-sync').onclick=()=>perform(async()=>{await api('/api/gmail/sync',{});await loadMail();});
$('gmail-cancel').onclick=()=>perform(async()=>{await api('/api/gmail/cancel',{});await loadMail();});
$('gmail-clear').onclick=()=>perform(async()=>{const account=$('gmail-cache-account').value;if(await ask('Clear the local email cache for '+account+'? It can be synced again. Saved work item source quotes and archives remain.',{ok:'Clear cache',danger:true})){await api('/api/gmail/clear',{account});mailThread='';$('gmail-detail').replaceChildren();await loadMail();}});
function calendarConnected(google=state?.google){return google?.capabilities?.calendar??!!google?.connected;}

let chatSpace='',chatMessage='',chatAccount='',chatTimer=null,chatWasRunning=false,chatSpaces=[],chatSelf='',chatDiscoveredAt=0,chatPicked=[],chatStates={},chatShown='';const chatLastAuto={};
const CHAT_TYPES={DIRECT_MESSAGE:'Direct',GROUP_CHAT:'Group',SPACE:'Space'};
// The signed-in person is users/<Google account id>, sent by the server (2026-12-20); before, the name seen in most
// conversations was taken as "you", which another frequent participant could win. Names come from the people of the
// conversation by their user id, newest display name first; an unnamed conversation without messages says what it is.
function chatPeople(space,{me=false}={}){return (space.people||[]).filter(p=>me||!p.me).map(p=>p.name);}
function chatLabel(space){if(!space.label.startsWith('spaces/'))return space.label;const others=chatPeople(space);if(others.length)return others.join(', ');const all=chatPeople(space,{me:true});if(all.length)return all.join(', ');return (space.type==='DIRECT_MESSAGE'?'Direct message':space.type==='GROUP_CHAT'?'Group chat':'Conversation')+(space.count?'':' · not synced yet');}
async function chatAction(path,body={}){await api('/api/chat/'+path,body);chatWasRunning=true;await loadChat();}
async function loadChat(){
 const status=await api('/api/chat');
 if(chatAccount!==status.account_id){chatMessage='';chatSpace=chatSpace&&chatAccount===''?chatSpace:'';chatAccount=status.account_id;}
 const discovery=status.states['']||{};
 sourceState('chat',status.connected,[status.account,jobText(status.job),discovery.limited&&'first 500 conversations'],status.job.error);
 chatSpaces=status.connected?await api('/api/chat/spaces'):[];chatSelf=status.self_id||'';
 $('chat-cancel').disabled=!status.job.running;$('chat-discover').disabled=$('chat-restart').disabled=!status.connected||status.job.running;
 $('chat-discover').textContent='Refresh conversation list';
 cacheAccounts($('chat-cache-account'),$('chat-clear'),status.cached_accounts.map(a=>[a.label+' · '+a.id.slice(0,8),a.id]),status.job.running);
 // The list refreshes itself when Chat opens and the last refresh is older than 10 minutes (2026-11-23):
 // a group chat started after the first visit used to stay missing until a manual refresh.
 chatStates=status.states;
 if(status.connected&&!status.job.running&&!chatMacBusy()&&chatRetryDue(discovery)&&Date.now()-chatDiscoveredAt>CHAT_LIST_AGE&&(!chatSpaces.length||Date.now()/1000-(discovery.last_sync||0)>CHAT_LIST_AGE/1000)){chatDiscoveredAt=Date.now();return chatAction('discover');}
 if(chatSpace&&!chatSpaces.some(s=>s.name===chatSpace))chatSpace='';
 const sync=status.states[chatSpace]||{};
 $('chat-sync').disabled=!status.connected||!chatSpace||status.job.running;$('chat-sync').textContent=status.job.running?'Syncing…':'Sync conversation';
 renderChatList();
 // An open conversation reads its new messages when it was never synced, Google shows newer activity, or its last sync
 // is older than two minutes (2026-12-20). Never while a recording or processing runs, and after a failure only when
 // its wait has passed; one automatic try per minute at most.
 const open=chatSpaces.find(s=>s.name===chatSpace),now=Date.now();
 const due=chatSpace&&(!sync.last_sync||(open?.active||0)>sync.last_sync||now-sync.last_sync*1000>CHAT_OPEN_AGE)&&chatRetryDue(sync)&&now-(chatLastAuto[chatSpace]||0)>CHAT_AUTO_GAP;
 if(due&&status.connected&&!status.job.running&&!chatMacBusy()){chatLastAuto[chatSpace]=now;return chatAction('sync',{space:chatSpace});}
 if(chatSpace)await renderConversation(sync);else emptyState($('chat-detail'),chatSpaces.length?'Choose a conversation above to read it here.':'');
 if(chatWasRunning&&!status.job.running){lastTasks='';await loadTasks();}
 chatWasRunning=status.job.running;
 // While Chat is visible it checks again each minute; a running sync is followed closely.
 if(chatTimer)clearTimeout(chatTimer);chatTimer=null;if(status.connected&&view==='tasks'&&workTab==='chat'&&!document.hidden)chatTimer=setTimeout(()=>perform(loadChat),status.job.running?1500:CHAT_TICK);
}
const CHAT_LIST_AGE=10*60000,CHAT_QUIET_DAYS=30,CHAT_OPEN_AGE=2*60000,CHAT_AUTO_GAP=60000,CHAT_TICK=60000;
function chatMacBusy(){return !!state?.active||(state?.meetings||[]).some(m=>m.status==='processing');}
function chatRetryDue(sync){return !sync?.sync_error||Date.now()>=sync.sync_error.retry_after*1000;}
// A direct message without activity in the last 30 days is hidden (2026-11-23); a search still finds it.
function chatQuiet(space,now=Date.now()){return space.type==='DIRECT_MESSAGE'&&(!space.last||now-space.last*1000>CHAT_QUIET_DAYS*86400000);}
function renderChatList(){
 const query=$('chat-search').value.trim().toLocaleLowerCase(),list=$('chat-spaces');const focused=list.contains(document.activeElement);
 // A search also finds a conversation by the name of one of its people (2026-12-20).
 const rows=chatSpaces.filter(s=>query?[chatLabel(s),...chatPeople(s,{me:true})].join(' ').toLocaleLowerCase().includes(query):!chatQuiet(s)||s.name===chatSpace);
 list.replaceChildren(...rows.map(s=>{const label=chatLabel(s);return sourceRow(s.name===chatSpace,[avatar(label),el('strong','row-who',label),el('span','row-tag',CHAT_TYPES[s.type]||'Chat'),el('span','row-title',s.count?AtlantaUX.count(s.count,'message')+((s.active||0)>(chatStates[s.name]?.last_sync||0)?' · new activity':''):'Not synced yet'),el('span','row-when',relTime(s.last*1000))],async()=>{chatSpace=s.name;chatMessage='';await loadChat();});}));
 if(focused)list.querySelector('.selected')?.focus();
 const quiet=query?0:chatSpaces.filter(s=>chatQuiet(s)&&s.name!==chatSpace).length;
 if(!rows.length&&!quiet)emptyState(list,chatSpaces.length?'No conversation matches this filter.':'No conversations yet. Open the ... menu and choose Refresh conversation list.');
 if(quiet)list.append(el('p','source-empty chat-quiet-note',AtlantaUX.count(quiet,'direct message')+' without activity in the last 30 days hidden. Search to find one.'));
}
$('chat-search').oninput=renderChatList;listKeys($('chat-spaces'));
// Back to Atlanta or to the window: Chat checks at once instead of at the next tick (2026-12-20).
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&view==='tasks'&&workTab==='chat')perform(loadChat);});
async function renderConversation(sync){
 const key=chatSpace,request=readers.start('chat-conversation'),space=chatSpaces.find(s=>s.name===key),messages=await api('/api/chat/conversation?space='+encodeURIComponent(key));if(!readers.current(request)||chatSpace!==key||view!=='tasks'||workTab!=='chat'||!space)return;const box=$('chat-detail');syncRoute(true);
 const head=el('div','reader-head'),attach=btn('secondary small-action','Attach to project');attach.disabled=!messages.some(m=>m.available&&m.body);attach.onclick=()=>perform(()=>attachExternal('google_chat',key));showReaderProjects('google_chat',key,attach,null);head.append(attach,el('h3','',chatLabel(space)),el('p','hint',[(space.people||[]).length?space.people.map(p=>p.name+(p.me?' (you)':'')).join(', '):space.participants.join(', '),(sync.last_sync?'synced '+relTime(sync.last_sync*1000):'not synced yet'),sync.limited&&'200-message limit'].filter(Boolean).join(' · ')));
 const body=el('div','reader-body chat-body');let previous=null,day='';
 for(const m of messages){
  const stamp=m.date*1000,today=dayLabel(stamp);
  if(today!==day){day=today;body.append(el('div','chat-day',today));previous=null;}
  const grouped=previous&&(previous.sender_id||previous.sender)===(m.sender_id||m.sender)&&stamp-previous.date*1000<5*60000;
  const row=el('div','chat-msg'+(grouped?' grouped':'')+(chatSelf&&m.sender_id===chatSelf?' mine':'')+(m.name===chatMessage?' selected':'')+(m.available?'':' gone'));row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-pressed',String(m.name===chatMessage));row.dataset.name=m.name;
  const text=m.available&&m.body?sourceText(m.body):el('p','message-text',m.available?'No plain text. Cards and attachments are not fetched.':'This message is unavailable or deleted.');
  if(grouped)row.append(el('span','chat-time',new Date(stamp).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})),text);
  else{const top=el('div','message-top');top.append(el('strong','',m.sender),el('span','hint',new Date(stamp).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})));const main=el('div');main.append(top,text);row.append(avatar(m.sender),main);}
  row.onclick=event=>{const picked=chatPick(messages,messages.indexOf(m),event.shiftKey);chatPicked=picked.map(p=>p.name);chatMessage=chatPicked[0];const names=new Set(chatPicked);for(const other of body.querySelectorAll('.chat-msg')){const on=names.has(other.dataset.name);other.classList.toggle('selected',on);other.setAttribute('aria-pressed',String(on));}renderChatActions(picked);};
  row.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();row.click();}};
  if(m.identity)row.append(senderIdentityButton(m.identity,m.sender));
  const taskMark=sourceTaskMark(sourceTasks('google_chat',m.name));if(taskMark)row.append(taskMark);
  body.append(row);previous=m;
 }
 // Older history is its own read (2026-12-20): it never holds back new messages.
 if(sync.latest&&sync.history&&!sync.history.complete){const older=actionBtn('quiet small-action chat-older','Load older messages',()=>chatAction('older',{space:key}));body.prepend(older);}
 if(!messages.length)body.append(el('p','source-empty','No messages in the last 30 days. Choose Sync conversation to check again.'));
 const actions=el('div','reader-actions');
 // A pick survives a refresh while its messages are still there; a link to one message picks only that message.
 const kept=chatPicked[0]===chatMessage?messages.filter(m=>chatPicked.includes(m.name)):[];const picked=kept.length===chatPicked.length&&kept.length?kept:messages.filter(m=>m.name===chatMessage);chatPicked=picked.map(m=>m.name);
 for(const row of body.querySelectorAll('.chat-msg')){const on=chatPicked.includes(row.dataset.name);row.classList.toggle('selected',on);row.setAttribute('aria-pressed',String(on));}
 // A refresh of the same conversation keeps the reading place and the focus (2026-12-20): at the bottom it follows new
 // messages, elsewhere it stays. An unchanged conversation is not drawn again.
 const shown=key+'|'+messages.map(m=>m.name+':'+m.revision).join(',')+'|'+JSON.stringify(sync.sync_error||null)+'|'+(sync.history?.complete?1:0),old=box.querySelector('.chat-body'),same=box.dataset.space===key&&!!old;
 if(same&&shown===chatShown){renderChatActions(picked);return;}
 const atBottom=same&&old.scrollHeight-old.scrollTop-old.clientHeight<40,top=same?old.scrollTop:0;
 if(sync.sync_error)head.append(el('p','notice warning chat-sync-error','Sync failed: '+sync.sync_error.message+' Atlanta tries again at '+new Date(sync.sync_error.retry_after*1000).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})+'.'));
 box.replaceChildren(head,body,actions);box.dataset.space=key;chatShown=shown;renderChatActions(picked);
 if(same){body.scrollTop=atBottom?body.scrollHeight:top;return;}
 readerFocus(box);
 const chosen=body.querySelector('.chat-msg.selected');if(chosen)chosen.scrollIntoView({block:'center'});else body.scrollTop=body.scrollHeight;
}
// A click picks the whole burst: consecutive messages of one sender less than 5 minutes apart (2026-11-23), because
// people write one request as several short messages. Shift+click extends the pick to the clicked message, also
// across senders. Suggest a task uses every picked message as one source.
const CHAT_PICK_LIMIT=30;
function chatBurst(messages,index){const same=(a,b)=>(a.sender_id||a.sender)===(b.sender_id||b.sender)&&b.date-a.date<300;let first=index,last=index;while(first>0&&same(messages[first-1],messages[first]))first--;while(last<messages.length-1&&same(messages[last],messages[last+1]))last++;return messages.slice(first,last+1);}
function chatPick(messages,index,extend){
 const at=chatPicked.length?messages.findIndex(m=>m.name===chatPicked[0]):-1,end=chatPicked.length?messages.findIndex(m=>m.name===chatPicked.at(-1)):-1;
 let picked=extend&&at>=0&&end>=0?messages.slice(Math.min(at,index),Math.max(end,index)+1):chatBurst(messages,index);
 if(picked.length>CHAT_PICK_LIMIT){toast('A task can use up to '+CHAT_PICK_LIMIT+' messages');picked=index<at?picked.slice(0,CHAT_PICK_LIMIT):picked.slice(-CHAT_PICK_LIMIT);}
 return picked;
}
function renderChatActions(picked){
 const bar=$('chat-detail').querySelector('.reader-actions');if(!bar)return;picked=(picked||[]).filter(Boolean);
 if(!picked.length){bar.replaceChildren(el('span','hint','Select a message to turn it into a task. Shift-click adds more messages.'));return;}
 const usable=picked.filter(m=>m.available&&m.body),first=usable[0]||picked[0];
 const suggest=el('button','primary small-action','Create task'),refresh=el('button','secondary small-action','Refresh this message');
 suggest.disabled=!usable.length;
 suggest.onclick=()=>perform(()=>suggestTask(suggest,usable.length>1?{provider:'chat',name:usable[0].name,names:usable.map(m=>m.name),revisions:usable.map(m=>m.revision)}:{provider:'chat',name:first.name,revision:first.revision}));
 refresh.onclick=()=>perform(()=>chatAction('refresh',{name:first.name}));
 const quote=(picked.length>1?AtlantaUX.count(picked.length,'message')+' · ':'')+first.sender+': '+(first.body||'').slice(0,90);
 const linkTask=btn('secondary small-action','Link to existing task',()=>perform(()=>suggestTask(linkTask,{...(usable.length>1?{provider:'chat',name:usable[0].name,names:usable.map(m=>m.name),revisions:usable.map(m=>m.revision)}:{provider:'chat',name:first.name,revision:first.revision}),link_only:true})));
 bar.replaceChildren(el('span','reader-quote',quote),suggest,linkTask,...(picked.length===1?[refresh]:[]));
}
async function chatConnect(){const result=await api('/api/calendar/connect',{capability:'chat'});$('chat-auth-link').href=result.authorization_url;$('chat-auth-link').hidden=false;toast('Approve Chat read-only permission in your browser, then come back here');}
$('chat-connect').onclick=$('chat-connect-again').onclick=()=>perform(chatConnect);
$('chat-connection').onclick=()=>perform(loadChat);
$('chat-discover').onclick=()=>perform(()=>chatAction('discover'));
$('chat-sync').onclick=()=>perform(()=>chatAction('sync',{space:chatSpace}));
$('chat-restart').onclick=()=>perform(()=>chatAction('sync',{space:chatSpace,restart:true}));
$('chat-cancel').onclick=()=>perform(()=>chatAction('cancel'));
$('chat-clear').onclick=()=>perform(async()=>{const account=$('chat-cache-account').value;if(await ask('Clear this local Chat account cache? Saved work item source quotes and archives remain.',{ok:'Clear cache',danger:true})){await api('/api/chat/clear',{account});chatMessage='';chatSpace='';await loadChat();}});

let ghAccount='',ghItem=0,ghTimer=null,ghWasRunning=false,ghFilter='all',ghKind='all',ghItems=[],ghState={},ghOpen='open';const ghAutoSynced=new Set();
async function loadGitHub(){
 const status=await api('/api/github'),connection=status.connection;
 if(ghAccount!==connection.account_id){ghAccount=connection.account_id;ghItem=0;ghAutoSynced.clear();$('github-detail').replaceChildren();}
 const overview=connection.connected?await api('/api/github/overview?'+new URLSearchParams({filter:ghFilter,state:ghOpen})):{items:[],state:{}};ghItems=overview.items;ghState=overview.state;
 // Coverage (2026-12-20): a complete sync says so; a limited one names its limit. Closed items cover the last 90 days.
 sourceState('github',connection.connected,['@'+connection.login,ghItems.length+(ghOpen==='open'?' open':' closed in 90 days'),jobText(status.job),ghState.last_sync&&'updated '+relTime(ghState.last_sync*1000),ghState.limited?'first 2000 items':ghState.complete&&ghState.last_sync?'complete':''],connection.error||status.job.error);
 $('github-sync').disabled=!connection.connected||status.job.running;$('github-sync').textContent=status.job.running?'Syncing…':ghState.complete===false?'Continue sync':'Sync';
 $('github-cancel').disabled=!status.job.running;$('github-disconnect').disabled=!connection.connected;
 cacheAccounts($('github-cache-account'),$('github-clear'),status.cached_accounts.map(a=>[a.login+' · '+a.id,a.id]),status.job.running);
 // Each filter syncs by itself the first time that you open it.
 if(connection.connected&&!ghState.last_sync&&!ghState.count&&!ghState.page&&!status.job.running&&!ghAutoSynced.has(ghOpen+':'+ghFilter)&&!state?.active&&!(state?.meetings||[]).some(m=>m.status==='processing')){ghAutoSynced.add(ghOpen+':'+ghFilter);await api('/api/github/overview/sync',{filter:ghFilter,state:ghOpen});ghWasRunning=true;return loadGitHub();}
 segmentedChoice($('github-filters'),[['all','All open'],['assigned','Assigned to me'],['created','Created by me'],['mentioned','Mentioning me']],ghFilter,value=>{ghFilter=value;ghItem=0;perform(loadGitHub);});
 renderGitHubKinds();segmentedChoice($('github-states'),[['open','Open'],['closed','Closed']],ghOpen,value=>{ghOpen=value;ghItem=0;perform(loadGitHub);});
 const repos=[...new Set(ghItems.map(r=>r.repository))].sort((a,b)=>a.localeCompare(b)),select=$('github-repo-filter'),old=select.value;
 select.replaceChildren(option('All repositories · '+ghItems.length,''),...repos.map(name=>option(name+' · '+ghItems.filter(r=>r.repository===name).length,name)));select.value=repos.includes(old)?old:'';
 if(typeof fillGitHubFilters==='function')fillGitHubFilters();renderGitHubList();
 if(!ghItem)emptyState($('github-detail'),ghItems.length?'Choose an issue or a pull request above to read it here.':'');
 if(ghWasRunning&&!status.job.running){lastTasks='';await loadTasks();if(ghItem)await openGitHubItem(ghItem);}ghWasRunning=status.job.running;
 if(ghTimer)clearTimeout(ghTimer);ghTimer=null;if(status.job.running&&view==='tasks'&&workTab==='github'&&!document.hidden)ghTimer=setTimeout(()=>perform(loadGitHub),1500);
}
function renderGitHubKinds(){segmentedChoice($('github-kinds'),[['all','All'],['issue','Issues'],['pull_request','PRs']],ghKind,value=>{ghKind=value;renderGitHubKinds();renderGitHubList();});}
// GitHub metadata in the list and the detail (2026-12-20, GitHub PR 2): who made it, who owns it, who should review it,
// how old it is. A person of People with the same GitHub id shows by name; the GitHub login always stays.
function ghPerson(person){if(!person)return '';const known=(state?.people||[]).find(p=>p.github?.id!=null&&String(p.github.id)===String(person.id));return (known?known.name:'@'+(person.login||person.id))+(person.bot&&!String(person.login||'').endsWith('[bot]')?' (bot)':'');}
function ghAge(stamp){const t=Date.parse(stamp||'');if(!t)return '';const days=Math.floor((Date.now()-t)/86400000);return days<1?'today':days+'d';}
// Reviews (2026-12-20, GitHub PR 4): the latest decision of each reviewer. An approval counts as current only for the head
// commit; an approval of an earlier commit shows apart. The list has a short form, the detail the full one.
function ghReviews(meta,head){const rows=Array.isArray(meta?.reviews)?meta.reviews:meta?.reviews?.reviewers||[],groups={approved:[],earlier:[],changes:[],dismissed:[],commented:[]};
 for(const row of rows){if(row.state==='APPROVED')(head&&row.commit&&row.commit!==head?groups.earlier:groups.approved).push(row.person);else if(row.state==='CHANGES_REQUESTED')groups.changes.push(row.person);else if(row.state==='DISMISSED')groups.dismissed.push(row.person);else groups.commented.push(row.person);}
 return groups;}
function ghRowMeta(r){const m=r.meta;if(!m)return '';const parts=[m.author&&'by '+ghPerson(m.author)];
 if(r.kind==='pull_request'){const reviews=ghReviews(m,m.head_sha);parts.push(m.draft?'Draft':reviews.changes.length?'Changes requested':reviews.approved.length&&!(m.requested_reviewers||[]).length?'Approved':(m.requested_reviewers||[]).length?'Review: '+m.requested_reviewers.map(ghPerson).join(', '):reviews.approved.length?'Approved':'');if(m.mergeable==='no')parts.push('Conflicts');}
 else parts.push((m.assignees||[]).length?'→ '+m.assignees.map(ghPerson).join(', '):'Unassigned');
 parts.push(m.created&&ghAge(m.created)+' old',...(m.labels||[]).slice(0,2).map(l=>typeof l==='string'?l:l.name));return parts.filter(Boolean).join(' · ');}
// Filters on the open items (2026-12-20, GitHub PR 3): author, assignee, label, created, no activity and bots, from the
// metadata of the cached items. They narrow the list on this Mac and send nothing to GitHub.
const GH_FILTERS=['author','assignee','label','created','idle'];
function ghLabels(m){return (m?.labels||[]).map(l=>typeof l==='string'?l:l.name);}
function ghFilterValues(){const f={};for(const key of GH_FILTERS)f[key]=$('github-'+key+'-filter').value;f.bots=$('github-hide-bots').checked;return f;}
function ghMatches(r,f,now=Date.now()){const m=r.meta||{},assignees=m.assignees||[];
 if(f.author&&m.author?.id!==f.author)return false;
 if(f.assignee==='__none__'?assignees.length>0:f.assignee&&!assignees.some(p=>p.id===f.assignee))return false;
 if(f.label&&!ghLabels(m).includes(f.label))return false;
 if(f.created){const t=Date.parse(m.created||'');if(!t)return false;const days=(now-t)/864e5;if(f.created==='older'?days<=30:days>Number(f.created))return false;}
 if(f.idle){const t=Date.parse(r.updated||m.updated||'');if(!t||now-t<Number(f.idle)*864e5)return false;}
 if(f.bots&&m.author?.bot)return false;
 return true;}
function ghSearchText(r){const m=r.meta||{},people=[m.author,...(m.assignees||[]),...(m.requested_reviewers||[])].filter(Boolean);
 return [r.title,'#'+r.number,r.repository,...people.flatMap(p=>[p.login,ghPerson(p)]),...ghLabels(m),m.milestone?.title||m.milestone].filter(Boolean).join(' ').toLocaleLowerCase();}
function fillGitHubFilters(){
 const people=new Map(),assignees=new Map(),labels=new Set();
 for(const r of ghItems){const m=r.meta||{};if(m.author)people.set(m.author.id,m.author);for(const p of m.assignees||[])assignees.set(p.id,p);for(const l of ghLabels(m))labels.add(l);}
 const fill=(id,first,extra,rows)=>{const select=$(id),old=select.value;select.replaceChildren(option(first,''),...extra,...rows);select.value=[...select.options].some(o=>o.value===old)?old:'';};
 const byName=map=>[...map.values()].map(p=>[ghPerson(p),p.id]).sort((a,b)=>a[0].localeCompare(b[0])).map(([name,id])=>option(name,id));
 fill('github-author-filter','Anyone',[],byName(people));fill('github-assignee-filter','Anyone',[option('Unassigned','__none__')],byName(assignees));
 fill('github-label-filter','Any label',[],[...labels].sort((a,b)=>a.localeCompare(b)).map(l=>option(l,l)));
}
const ghReviewAsked={};
function renderGitHubList(){
 const query=$('github-search').value.trim().toLocaleLowerCase(),repo=$('github-repo-filter').value,list=$('github-items');const focused=list.contains(document.activeElement);
 const filters=ghFilterValues(),active=GH_FILTERS.filter(key=>filters[key]).length+(filters.bots?1:0);$('github-filter-count').textContent=active?'('+active+')':'';
 const rows=ghItems.filter(r=>(ghKind==='all'||r.kind===ghKind)&&(!repo||r.repository===repo)&&(!query||ghSearchText(r).includes(query))&&ghMatches(r,filters));
 list.replaceChildren(...rows.map(r=>sourceRow(r.issue_id===ghItem,[el('span','row-tag '+(r.kind==='issue'?'issue':'pr'),r.kind==='issue'?'Issue':'PR'),el('span','row-who',r.repository.split('/')[1]),el('span','row-number','#'+r.number),(()=>{const cell=el('span','row-main'),line=ghRowMeta(r);cell.append(sourceTitle('strong',r.title,sourceTasks('github','issue:'+r.issue_id)));if(line)cell.append(el('span','row-meta',line));return cell;})(),el('span','row-when',relTime(Date.parse(r.updated)))],()=>openGitHubItem(r.issue_id))));
 if(focused)list.querySelector('.selected')?.focus();
 if(!rows.length)emptyState(list,ghItems.length?'No item matches this filter.':ghState.last_sync?'Nothing open here. Good news.':ghWasRunning?'Syncing the open items…':'No cached items. Choose Sync to try again.');
}
$('github-search').oninput=$('github-repo-filter').onchange=renderGitHubList;
for(const key of GH_FILTERS)$('github-'+key+'-filter').onchange=renderGitHubList;$('github-hide-bots').onchange=renderGitHubList;
$('github-filter-reset').onclick=()=>{for(const key of GH_FILTERS)$('github-'+key+'-filter').value='';$('github-hide-bots').checked=false;renderGitHubList();};listKeys($('github-items'));
function ghFacts(r){
 const m=r.meta,box=el('dl','gh-facts');if(!m){box.append(el('dd','hint','People, dates and labels show after the next sync.'));return box;}
 const add=(label,value)=>{if(value==null||value==='')return;box.append(el('dt','',label));const dd=el('dd');if(value instanceof Node)dd.append(value);else dd.textContent=value;box.append(dd);};
 const when=stamp=>stamp?date(stamp.slice(0,10))+' · '+ghAge(stamp)+(ghAge(stamp)==='today'?'':' ago'):'';
 add('Created by',ghPerson(m.author));add('Assigned to',(m.assignees||[]).length?m.assignees.map(ghPerson).join(', '):'Nobody');
 add('Created',when(m.created));add('Last activity',when(m.updated));if(m.closed)add('Closed',when(m.closed)+(m.state_reason?' · '+m.state_reason.replace('_',' '):''));
 if((m.labels||[]).length){const chips=el('span','gh-labels');for(const l of m.labels)chips.append(el('span','gh-label',l.name));add('Labels',chips);}
 if(m.milestone)add('Milestone',m.milestone.title+(m.milestone.due?' · due '+date(m.milestone.due.slice(0,10)):''));
 if(m.comments!=null)add('Comments',String(m.comments));
 if(r.kind==='pull_request'){
  add('State',m.draft?'Draft':'Ready for review');
  const reviewers=[...(m.requested_reviewers||[]).map(ghPerson),...(m.requested_teams||[]).map(t=>'team '+(t.name||t.slug))];add('Requested review',reviewers.length?reviewers.join(', '):'Nobody');
  const reviews=ghReviews(m,r.head_sha),names=list=>list.map(ghPerson).join(', ');
  if(m.reviews){if(reviews.approved.length)add('Approved',names(reviews.approved));if(reviews.earlier.length)add('Approved an earlier commit',names(reviews.earlier));
   if(reviews.changes.length)add('Changes requested',names(reviews.changes));if(m.reviews.last_review)add('Last review',when(m.reviews.last_review));
   add('Reviews read',relTime(m.reviews.fetched_at*1000)+(relTime(m.reviews.fetched_at*1000)==='now'?'':' ago'));}
  else add('Reviews','Read when you open this pull request');
  if(m.head_ref)add('Branch',m.head_ref+' → '+(m.base_ref||'?'));
  // GitHub computes mergeability later; this says what GitHub reports, not that every merge rule is met.
  add('Mergeable on GitHub',{yes:'Yes',no:'No · conflicts',unknown:'Unknown yet'}[m.mergeable]||'Unknown yet');
  if(m.changed_files!=null)add('Changes',AtlantaUX.count(m.changed_files,'file')+' · +'+(m.additions??0)+' −'+(m.deletions??0)+(m.commits!=null?' · '+AtlantaUX.count(m.commits,'commit'):''));
  if(m.merged_at)add('Merged',when(m.merged_at)+(m.merged_by?' by '+ghPerson(m.merged_by):''));
 }
 return box;
}
async function openGitHubItem(key){
 const request=readers.start('github-item'),r=await api('/api/github/item?id='+key);if(!readers.current(request)||view!=='tasks'||workTab!=='github')return;ghItem=key;syncRoute(true);renderGitHubList();
 // An open pull request reads its reviews again when they are missing or older than ten minutes, also with the same head:
 // a decision can change without a new commit. Once per ten minutes, never during a recording or processing.
 if(r.kind==='pull_request'&&r.available&&(!r.meta?.reviews||Date.now()/1000-r.meta.reviews.fetched_at>600)&&Date.now()-(ghReviewAsked[key]||0)>600000&&!chatMacBusy()){ghReviewAsked[key]=Date.now();api('/api/github/refresh',{id:key}).then(()=>{ghWasRunning=true;return loadGitHub();}).catch(()=>{});}
 const head=el('div','reader-head'),title=el('h3','',r.title),meta=el('div','entity-meta');
 // The GitHub state and the age of the local copy are two facts: a badge and a separate note.
 meta.append(el('span','',r.repository+' #'+r.number+' · '+(r.kind==='issue'?'Issue':'Pull request')),statusBadge({tone:r.state==='open'?'muted':'ok',label:r.state?r.state[0].toUpperCase()+r.state.slice(1):'State unknown'}),r.available?el('span','','Local copy from '+dateTime(r.fetched_at*1000)):statusBadge({tone:'warn',label:'Source unavailable'}));head.append(title,meta);
 const body=el('div','reader-body');body.append(ghFacts(r),r.available&&r.body?sourceText(r.body):el('p','message-text',r.available?'No description.':'Access or source unavailable. Saved work item source quotes remain.'));
 const actions=el('div','reader-actions'),suggest=el('button','primary small-action','Create task'),refresh=el('button','secondary small-action','Refresh'),link=el('a','secondary small-action button-link','Open on GitHub ');link.append(icon('external'));
 link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';suggest.disabled=!r.available;
 suggest.onclick=()=>perform(()=>suggestTask(suggest,{provider:'github',id:key,revision:r.revision}));
 refresh.onclick=()=>perform(async()=>{await api('/api/github/refresh',{id:key});ghWasRunning=true;await loadGitHub();});
 const linkTask=btn('secondary small-action','Link to existing task',()=>perform(()=>suggestTask(linkTask,{provider:'github',id:key,revision:r.revision,link_only:true})));linkTask.disabled=!r.available;
 actions.append(el('span','reader-quote','Local task status stays independent of GitHub.'),suggest,linkTask,refresh,link);
 const linked=await api('/api/github/links?'+new URLSearchParams({repository:r.repository,number:String(r.number)}));
 if(linked.length){const box=el('div','linked-in-atlanta');box.append(el('h4','','Linked in Atlanta · on this Mac'));for(const l of linked)box.append(el('p','profile-row',(l.resource_kind==='deleted'?'':l.resource_kind+' · ')+l.resource_text));body.prepend(box);}
 if(readers.current(request)&&view==='tasks'&&workTab==='github'){$('github-detail').replaceChildren(head,body,actions);readerFocus($('github-detail'));}
}
$('github-connect').onclick=()=>perform(async()=>{const token=$('github-token').value.trim();try{await api('/api/github/connect',{token});await loadGitHub();await loadRepoReports();}finally{$('github-token').value='';}});
$('github-disconnect').onclick=()=>perform(async()=>{if(!(await ask('Disconnect GitHub on this Mac? Atlanta deletes the saved token. The token stays valid on GitHub until you revoke it there.',{ok:'Disconnect',danger:true})))return;await api('/api/github/disconnect',{});await loadGitHub();repoReport=null;repoReportId='';$('repo-report-detail').replaceChildren();});
$('github-connection').onclick=()=>perform(loadGitHub);
$('github-sync').onclick=()=>perform(async()=>{await api('/api/github/overview/sync',{filter:ghFilter,state:ghOpen});ghWasRunning=true;await loadGitHub();});
$('github-cancel').onclick=()=>perform(async()=>{await api('/api/github/cancel',{});await loadGitHub();});
$('github-clear').onclick=()=>perform(async()=>{if(await ask('Clear the local GitHub cache for the selected account? Saved source quotes and archives remain.',{ok:'Clear cache',danger:true})){await api('/api/github/clear',{account:$('github-cache-account').value});ghItem=0;$('github-detail').replaceChildren();await loadGitHub();}});

let ghSection='items',repoTimer=null,repoAccount='',repoReportId='',repoReport=null,repoJob={},repoLoadSequence=0;
function showGitHubSection(section){
 ghSection=section;$('github-open-items').hidden=section!=='items';$('repo-reports').hidden=section!=='reports';
 $('github-show-items').classList.toggle('selected',section==='items');$('github-show-reports').classList.toggle('selected',section==='reports');
 syncRoute(true);if(section==='reports')perform(loadRepoReports);
}
$('github-show-items').onclick=()=>showGitHubSection('items');$('github-show-reports').onclick=()=>showGitHubSection('reports');
function reportLink(url,label){
 try{const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.hostname!=='github.com'||parsed.username||parsed.password)return null;
 const a=el('a','',label);a.href=parsed.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return null;}
}
async function loadRepoReports(){
 const sequence=++repoLoadSequence;
 if(repoTimer)clearTimeout(repoTimer);repoTimer=null;
 const connection=(await api('/api/github')).connection;
 if(!connection.connected){$('report-job-status').textContent='Connect GitHub to collect or open reports.';$('repo-report-detail').replaceChildren();return;}
 const data=await api('/api/github/reports');if(sequence!==repoLoadSequence)return;repoJob=data.job;
 if(repoAccount!==data.account){repoAccount=data.account;repoReport=null;if(!data.reports.some(r=>r.id===repoReportId))repoReportId='';}
 const maximum=AtlantaUX.iso(new Date());$('report-start').max=maximum;$('report-end').max=maximum;
 if(!$('report-start').value){$('report-start').value=data.defaults.start;$('report-end').value=data.defaults.end;}
 const repos=[...new Set(ghItems.map(i=>i.repository))];$('report-repositories').replaceChildren(...repos.map(name=>option(name,name)));
 if(!data.reports.some(r=>r.id===repoReportId))repoReportId=data.reports[0]?.id||'';
 $('report-list').replaceChildren(option('Choose a saved report',''),...data.reports.map(r=>option(r.repository+' · '+r.branch+' · '+date(r.period.start)+' → '+date(r.period.end)+' · '+r.status,r.id)));$('report-list').value=repoReportId;
 $('report-collect').disabled=!!data.job.running;$('report-cancel').hidden=!data.job.running;
 if(data.job.running||data.job.error)refreshJobs();
 $('report-job-status').textContent=data.error||data.job.error||data.job.status||'';
 if(repoReportId){const selectedId=repoReportId,meta=data.reports.find(r=>r.id===selectedId);if(repoReport?.id===selectedId&&repoReport.revision===meta?.revision){if(data.job.running&&view==='tasks'&&workTab==='github'&&ghSection==='reports'&&!document.hidden)repoTimer=setTimeout(()=>perform(loadRepoReports),1500);return;}const detail=await api('/api/github/reports/detail?id='+encodeURIComponent(selectedId));if(sequence!==repoLoadSequence||selectedId!==repoReportId)return;repoReport=detail;renderRepoReport();syncRoute(true);}
 else $('repo-report-detail').replaceChildren(emptyNote('Choose a repository and period to collect its changes. Collection does not send code to AI.'));
 if(data.job.running&&view==='tasks'&&workTab==='github'&&ghSection==='reports'&&!document.hidden)repoTimer=setTimeout(()=>perform(loadRepoReports),1500);
}
async function openRepoReport(id){const sequence=++repoLoadSequence;repoReportId=id;$('report-list').value=id;if(!id){repoReport=null;$('repo-report-detail').replaceChildren();return;}const detail=await api('/api/github/reports/detail?id='+encodeURIComponent(id));if(sequence!==repoLoadSequence||id!==repoReportId)return;repoReport=detail;renderRepoReport();syncRoute(true);}
$('report-list').onchange=()=>perform(()=>openRepoReport($('report-list').value));
$('report-clear-all').onclick=()=>perform(async()=>{if(await ask('Delete all local repository reports, cached diffs and AI results for every cached account? Saved work item source quotes and existing archives remain.',{ok:'Delete reports',danger:true})){await api('/api/github/reports/clear',{confirmed:true});repoReportId='';repoReport=null;$('repo-report-detail').replaceChildren();toast('Local repository reports deleted');}});
$('report-cancel').onclick=()=>perform(async()=>{await api('/api/github/reports/cancel',{});await loadRepoReports();});
$('repo-report-form').onsubmit=event=>{event.preventDefault();perform(async()=>{const result=await api('/api/github/reports/collect',{repository:$('report-repository').value.trim(),branch:$('report-branch').value.trim(),start:$('report-start').value,end:$('report-end').value});repoReportId=result.report_id;await loadRepoReports();});};
async function analyzeRepoReport(){
 const id=repoReport.id,preview=await api('/api/github/reports/preview',{id}),t=preview.target;
 const approved=await ask('Send this repository snapshot to AI?\n'+repoReport.repository+' · '+repoReport.branch+'\n'+date(repoReport.period.start)+' → '+date(repoReport.period.end)+'\nEndpoint: '+t.local_ai_base_url+'\nModel: '+t.local_ai_model+' · reasoning: '+t.local_ai_reasoning+' · output: '+t.local_ai_max_tokens+'\n'+preview.parts+' parts · '+preview.characters+' characters'+(preview.omitted_parts?' · '+preview.omitted_parts+' parts excluded by the AI limit':'')+(preview.partial?'\nCollection is partial; check the coverage below.':'')+'\nCode, PR descriptions and diff context will be sent. Suggestions require review. No GitHub writes.',{ok:'Approve & analyze',cancel:'Cancel'});
 if(!approved)return;
 await api('/api/github/reports/analyze',{id,preview_token:preview.preview_token,approved:true});await loadRepoReports();
}
function reportFindings(parts){
 const combined=new Map();
 for(const finding of Object.values(parts).flat()){
  const key=finding.kind+'|'+finding.certainty+'|'+finding.text.trim().toLocaleLowerCase().replace(/\s+/g,' '),existing=combined.get(key);
  if(!existing){combined.set(key,{...finding,evidence:[...finding.evidence]});continue;}
  for(const ref of finding.evidence)if(existing.evidence.length<3&&!existing.evidence.some(r=>r.id===ref.id&&r.quote===ref.quote))existing.evidence.push(ref);
 }
 return [...combined.values()];
}
// A finding on the shared card: the short conclusion, whether it is an observation or an AI inference, the code evidence on request, and Suggest a task.
function findingCard(f,r,busy){
 const card=el('article','entity-card finding-card'),main=el('div','entity-main'),meta=el('div','entity-meta'),text=markdownBlock(f.text);text.classList.add('finding-text');
 meta.append(statusBadge(f.certainty==='inference'?{tone:'warn',label:'AI inference'}:{tone:'muted',label:'Observation from the source'}));
 main.append(text,meta);
 if(f.evidence.length){
  const box=el('details','finding-evidence');box.append(el('summary','','Code evidence · '+f.evidence.length));
  for(const ref of f.evidence){const ev=r.evidence.find(e=>e.id===ref.id);box.append(el('blockquote','',ref.quote));const link=ev&&reportLink(ev.url,ev.filename||ev.kind);if(link)box.append(link);}
  main.append(box);
 }
 // Suggest a task opens an editable draft; nothing is saved before you accept it.
 const suggest=btn('secondary small-action','Create task');suggest.disabled=busy;suggest.onclick=()=>perform(()=>suggestTask(suggest,{provider:'report',id:r.id,finding_id:f.id}));
 const linkTask=btn('secondary small-action','Link to existing task',()=>perform(()=>suggestTask(linkTask,{provider:'report',id:r.id,finding_id:f.id,link_only:true})));linkTask.disabled=busy;
 const actions=el('div','action-group');actions.append(suggest,linkTask);main.append(actions);card.append(main);return card;
}
function renderRepoReport(){
 const r=repoReport,box=$('repo-report-detail'),expanded=new Set([...box.querySelectorAll('details[open]')].map(node=>node.querySelector('summary')?.textContent));const activeId=document.activeElement?.id;box.replaceChildren();if(!r)return;
 const busy=!!repoJob.running,head=el('div','card-heading');head.append(el('h3','',r.repository+' · '+r.branch));
 const remove=btn('quiet danger-text','Delete report');remove.disabled=busy;remove.onclick=()=>perform(async()=>{if(await ask('Delete this local report and its cached code? Saved work item source quotes and existing archives remain.',{ok:'Delete report',danger:true})){await api('/api/github/reports/delete',{id:r.id});repoReportId='';await loadRepoReports();}});head.append(remove);box.append(head);
 // The period, the zone and the state as one mono line; the state is a chip in its tone (2026-12-19, Stitch).
 const meta=el('p','report-meta');meta.append(el('span','',date(r.period.start)+' → '+date(r.period.end)),el('span','','Europe/Sofia'),el('span','report-status report-status-'+String(r.status||'').replace(/[^a-z_]/g,''),r.status));box.append(meta);
 if(r.head){const link=reportLink('https://github.com/'+r.repository+'/commit/'+r.head,'Pinned branch head '+r.head.slice(0,8));if(link)box.append(link);}
 if(r.error)box.append(el('p','notice',r.error));
 const actions=el('div','work-actions');
 if(!r.collection_complete){const resume=btn('secondary','Continue collection');resume.disabled=busy;resume.onclick=()=>perform(async()=>{await api('/api/github/reports/collect',{id:r.id});await loadRepoReports();});actions.append(resume);}
 else {const ai=btn('primary',r.analysis?.complete?'Analyze / use cached result':'Analyze with AI');ai.disabled=busy||!r.evidence.length;ai.onclick=()=>perform(analyzeRepoReport);actions.append(ai);}
 const inbox=btn('quiet','Open Inbox');inbox.onclick=()=>perform(openTaskInbox);actions.append(inbox);box.append(actions);
 const coverage=el('details','report-coverage'),omitted=r.coverage?.omitted||[],warnings=r.coverage?.warnings||[];
 const count=Object.values(r.changes||{}).filter(c=>!c.skipped).length,partial=omitted.length||warnings.length||r.evidence.length>80;
 // The counts of the coverage line as tiles above it (2026-12-19, Stitch); the line keeps the details.
 const tiles=el('div','report-tiles');for(const [label,value,note] of [['Logical changes',count,''],['Files',r.coverage?.files||0,''],['Evidence parts',r.evidence.length,r.evidence.length>80?'AI reads the first 80':''],['Coverage',partial?'Partial':'Collected','']]){const tile=el('div','today-tile'+(label==='Coverage'&&partial?' late':''));tile.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(value)));if(note)tile.append(el('span','today-tile-note',note));tiles.append(tile);}box.append(tiles);
 coverage.append(el('summary','',(partial?'Partial coverage':'Collected coverage')+' · '+count+' logical changes · '+(r.coverage?.files||0)+' files · '+r.evidence.length+' evidence parts'));
 coverage.append(el('p','hint','PRs use merge time; other commits use committer time. Historic push times and complete branch history are not reconstructed. File context is bounded. CI and deployment status are not collected; AI findings are not proof of completed work.'));
 if(r.evidence.length>80)coverage.append(el('p','notice','AI reads the first 80 parts. '+(r.evidence.length-80)+' collected parts are excluded from analysis.'));
 for(const text of warnings)coverage.append(el('p','notice',text));
 for(const entry of omitted)coverage.append(el('p','hint',entry.change+' · '+entry.file+' · '+entry.reason));box.append(coverage);
 const association=el('div','work-actions'),meeting=el('select');meeting.setAttribute('aria-label','Link report to a meeting');meeting.append(option('No linked meeting',''),...(state.meetings||[]).map(m=>option(m.title,m.id)));meeting.value=r.meeting_id||'';
 const linkMeeting=btn('secondary','Link meeting');linkMeeting.disabled=busy;linkMeeting.onclick=()=>perform(async()=>{repoReport=await api('/api/github/reports/associate',{id:r.id,meeting_id:meeting.value||null});renderRepoReport();});association.append(meeting,linkMeeting);
 if(r.meeting_id){association.append(openMeetingBtn('Open linked meeting',r.meeting_id));}box.append(association);
 if(r.related_items?.length){const related=el('section','report-findings');related.append(el('h4','','Related work (same repository or linked meeting)'));for(const item of r.related_items)related.append(el('p','hint',item.kind+' · '+item.status+' · '+item.text));const open=btn('quiet','Open My Work');open.onclick=()=>{sourceFilter='';showWorkTab('task');};related.append(open);box.append(related);}
 if(r.analysis){box.append(el('p','hint','AI interpretation · '+r.analysis.target.local_ai_model+' · '+r.analysis.target.local_ai_base_url+' · '+Object.keys(r.analysis.parts).length+' parts completed. Check conclusions against their source.'));
  const findings=r.analysis.summary||reportFindings(r.analysis.parts);
  if(r.analysis.metrics)box.append(el('p','hint',r.analysis.metrics.worker_steps+' AI worker steps · '+Math.round(r.analysis.metrics.elapsed_seconds||0)+' s measured processing time'));
  if(r.analysis.summary_omitted_sources)box.append(el('p','notice','Overall summary has bounded coverage; '+r.analysis.summary_omitted_sources+' source passages are omitted. Review all group findings below.'));
  if(r.analysis.summary){const groups=el('details','report-groups');groups.append(el('summary','','Per-change findings'));groups.ontoggle=()=>{if(groups.open&&groups.children.length===1)for(const f of reportFindings(r.analysis.parts))groups.append(findingCard(f,r,busy));};box.append(groups);}
  const groups={change:'What changed',impact:'Practical effect',risk:'Risks and uncertainties',verification:'Checks to make',follow_up:'Suggested follow-ups'};
  if(!findings.length)box.append(el('p','empty-note',r.analysis.complete?'Analysis complete. No supported findings were returned.':'No completed analysis parts yet.'));
  for(const [kind,title] of Object.entries(groups)){
   const rows=findings.filter(f=>f.kind===kind);if(!rows.length)continue;const section=el('section','report-findings');section.dataset.kind=kind;section.append(el('h4','',title));
   for(const f of rows)section.append(findingCard(f,r,busy));box.append(section);
  }
 }
 const sources=el('details','report-sources');sources.append(el('summary','','Collected evidence · '+r.evidence.length));
 for(const ev of r.evidence){const entry=el('details');entry.append(el('summary','',ev.filename||ev.kind),evidenceSource(ev));const link=reportLink(ev.url,'Open on GitHub');if(link)entry.append(link);sources.append(entry);}box.append(sources);for(const node of box.querySelectorAll('details'))if(expanded.has(node.querySelector('summary')?.textContent))node.open=true;if(activeId)document.getElementById(activeId)?.focus({preventScroll:true});
}

// Collected evidence of a repository report (2026-12-19): a diff marks added, removed and edited lines by colour; a run of
// removed lines that added lines follow at once is an edit, so both sides take the edit tone. A description renders its
// Markdown after the label lines, which say that it is intent, not proof. All text goes in as text or through renderMarkdown.
function diffKinds(lines){
 const kinds=lines.map(line=>line.startsWith('@@')?'hunk':line.startsWith('+')&&!line.startsWith('+++')?'add':line.startsWith('-')&&!line.startsWith('---')?'del':'ctx');
 // The label lines that the collector writes before the first hunk (the change, File, Status) are not file content.
 const first=kinds.indexOf('hunk');for(let i=0;i<first;i++)if(kinds[i]==='ctx')kinds[i]='meta';
 for(let i=0;i<kinds.length;){if(kinds[i]!=='del'){i++;continue;}let j=i;while(kinds[j]==='del')j++;let k=j;while(kinds[k]==='add')k++;
  if(k>j)for(let n=i;n<k;n++)kinds[n]=n<j?'edit-del':'edit-add';i=k>j?k:j;}
 return kinds;
}
function diffBlock(text){
 const lines=String(text||'').replace(/\n$/,'').split('\n'),kinds=diffKinds(lines),box=el('div','report-diff-wrap'),pre=el('pre','report-source report-diff');
 lines.forEach((line,i)=>pre.append(el('span','diff-line diff-'+kinds[i],line+'\n')));
 const legend=el('p','diff-legend');for(const [kind,label] of [['add','Added'],['del','Removed'],['edit','Edited']])if(kinds.some(k=>k===kind||k.startsWith(kind+'-')))legend.append(el('span','diff-key diff-'+kind,label));
 box.append(...(legend.children.length?[legend]:[]),pre);return box;
}
function descriptionBlock(text){
 const lines=String(text||'').split('\n'),at=lines.findIndex(line=>/\(intent, not proof\):\s*$/.test(line)),box=el('div','report-source report-description');
 if(at<0){box.append(markdownBlock(text));return box;}
 box.append(el('p','report-description-head',lines.slice(0,at+1).join(' · ').replace(/:\s*$/,'')),markdownBlock(lines.slice(at+1).join('\n')));return box;
}
function evidenceSource(ev){return ev.kind==='diff'?diffBlock(ev.text):ev.kind==='description'?descriptionBlock(ev.text):el('pre','report-source',ev.text);}
// A long saved quote shows a few lines first; the full text is one click away.
function evidenceQuote(quote){const block=el('blockquote','',quote);if(quote.length<=320)return[block];
 const clamp=()=>{block.textContent=quote.slice(0,320).replace(/\s+\S*$/,'')+'…';};clamp();
 const more=btn('quiet small-action','Show more');more.setAttribute('aria-expanded','false');
 more.onclick=()=>{if(block.textContent===quote){clamp();more.textContent='Show more';more.setAttribute('aria-expanded','false');}else{block.textContent=quote;more.textContent='Show less';more.setAttribute('aria-expanded','true');}};
 return[block,more];}
let proposalFilter='pending';
// The proposal lists render inside the Inbox view; the nodes are captured once because renderTasks re-parents them on every render.
const proposalFiltersEl=$('proposal-filters'),proposalListEl=$('proposal-list'),meetingProposalListEl=$('meeting-proposal-list');
// A meeting mention that may be an existing task: what was said, the suggested task, why, and the result of each choice.
const MATCH_PRIMARY={existing_mention:['link','Link to this task'],existing_update:['update','Add the update'],proposed_change:['change','Apply the checked changes'],new_task:['new','Create task'],uncertain:['link','Link to the chosen task']};
function meetingMatchCard(p,ev){
 const m=p.match,card=el('div','work-proposal meeting-match'),byId=Object.fromEntries(itemsData.items.map(i=>[i.id,i]));
 const top=el('div','proposal-top');top.append(originChip('meeting',meetingLabel(m.meeting_id,itemsData.meetings),()=>openMeeting(m.meeting_id)),el('span','hint',(m.basis==='ai'?'AI suggestion':'Close wording')+' · '+(m.field==='updates'?'update':'task')));
 card.append(top,el('p','hint','Said in the meeting'),el('strong','proposal-text',p.text));
 if(ev)card.append(...evidenceQuote(ev.quote));
 const review=(action,extra={})=>graphAction('meeting-review',{id:p.id,revision:p.revision,action,...extra});
 const facts=t=>[t.owner||'No owner',AtlantaTasks.STATES[AtlantaTasks.workflow(t)],t.due_date&&'due '+date(t.due_date)].filter(Boolean).join(' · ');
 // The suggested task, or for an uncertain match a choice between the candidates. The AI's new_task has no
 // suggested target: Create task is the primary action, and the other-task list is the alternative.
 const isNew=m.type==='new_task';
 const ids=isNew?[]:m.type==='uncertain'?[...new Set([m.task_id,...(m.candidates||[])].filter(id=>byId[id]))]:[m.task_id].filter(id=>byId[id]);
 let chosen=ids[0];const targets=el('div','match-targets');
 for(const id of ids){const t=byId[id],row=el('label',ids.length>1?'checkbox match-target':'match-target');
  if(ids.length>1){const radio=el('input');radio.type='radio';radio.name='match-'+p.id;radio.value=id;radio.checked=id===chosen;radio.onchange=()=>{chosen=id;};row.append(radio);}
  const open=btn('quiet small-action','Open task');open.onclick=event=>{event.preventDefault();perform(()=>openTaskPanel(id));};
  row.append(el('span','',(ids.length>1?'':'Suggested task: ')+t.text),el('span','hint',facts(t)),open);targets.append(row);}
 if(!ids.length)targets.append(el('p','hint',isNew?'The AI says this is separate work. Create it, or choose an existing task below.':'The suggested task is no longer available. Choose another task or make a new one.'));
 card.append(targets);if(m.reason)card.append(el('p','hint','Why: '+m.reason));
 let update=null;const checks=[];
 if(m.type==='existing_update'){update=el('textarea');update.rows=2;update.value=m.update_text||'';update.setAttribute('aria-label','Update to add');const l=el('label','','Update to add to the task history');l.append(update);card.append(l);}
 if(m.type==='proposed_change'&&byId[m.task_id]){const t=byId[m.task_id],box=el('div','link-changes');box.append(el('p','hint','The meeting proposed a change. Check only what should change:'));
  const show=(field,value)=>value==null||value===''?'none':field==='due_date'?date(value):field==='workflow_state'?AtlantaTasks.STATES[value]||value:value;
  for(const c of m.changes||[]){const now=c.field==='workflow_state'?AtlantaTasks.workflow(t):t[c.field];const line=el('label','checkbox link-change'),check=el('input');check.type='checkbox';check.value=c.field;
   line.append(check,document.createTextNode(({owner:'Owner',due_date:'Due date',workflow_state:'State'})[c.field]+': '+show(c.field,now)+' → '+show(c.field,c.value)));box.append(line);checks.push(check);}card.append(box);}
 const actions=el('div','work-actions');
 if(p.state==='pending'){
  const [action,label]=MATCH_PRIMARY[m.type]||MATCH_PRIMARY.uncertain;
  if(isNew){const primary=btn('primary small-action',label);primary.onclick=()=>perform(()=>review('new'));actions.append(primary);}
  else if(ids.length){const primary=btn('primary small-action',label);primary.onclick=()=>perform(async()=>{const t=byId[chosen];
   await review(action,{task_id:t.id,task_revision:t.revision,...(action==='update'?{update_text:update.value}:{}),...(action==='change'?{fields:checks.filter(c=>c.checked).map(c=>c.value)}:{})});});actions.append(primary);
   if(action!=='link'){const plain=btn('secondary small-action','Link only');plain.title='Link the meeting as evidence. Nothing else changes.';plain.onclick=()=>perform(()=>review('link',{task_id:byId[chosen].id,task_revision:byId[chosen].revision}));actions.append(plain);}}
  const other=el('select');other.setAttribute('aria-label','Other task');other.append(option('Other task…',''),...itemsData.items.filter(i=>i.kind==='task'&&i.acceptance_state!=='proposed'&&!i.dismissed&&!ids.includes(i.id)).map(i=>option(i.text.slice(0,90),i.id)));
  other.onchange=()=>{const t=byId[other.value];if(t)perform(()=>review('other',{task_id:t.id,task_revision:t.revision}));};actions.append(other);
  if(m.field==='tasks'&&!isNew)actions.append(actionBtn('secondary small-action','New task',()=>review('new')));
  actions.append(actionBtn('quiet small-action','Skip proposal',()=>review('reject')));
 }else if(p.state==='stale'){const open=btn('secondary small-action','Open meeting');open.onclick=()=>perform(()=>openMeeting(m.meeting_id));const skip=btn('secondary small-action','Skip proposal');skip.onclick=()=>perform(()=>review('reject'));actions.append(el('span','hint','The notes changed after this proposal'),open,skip);}
 else actions.append(el('span','hint',p.state==='linked'?'Linked':p.state==='accepted'?'New task':p.state==='dismissed'?'Skipped':p.state));
 card.append(actions);return card;
}
// Link to existing task (2026-12-20): one searchable choice for every place that links evidence to existing work. It
// returns the chosen item, or null; the caller links it, and linking never changes the item's facts.
let pickItem=null;
const PICK_KINDS={task:'task',decision:'decision',question:'question'};
function pickCandidates(kind,words,project,closed,items,exclude=[]){
 const open=i=>kind==='task'?AtlantaTasks.isOpen(i):kind==='question'?questionOpen(i):i.status==='accepted';
 return items.filter(i=>i.kind===kind&&!i.dismissed&&i.acceptance_state!=='proposed'&&!exclude.includes(i.id)&&(closed||open(i)))
  .filter(i=>!project||(project==='__none__'?!(i.effective_project_ids||[]).length:(i.effective_project_ids||[]).includes(project)))
  .filter(i=>{if(!words)return true;const projects=(i.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
   return [i.text,i.id,i.kind+'-'+i.id.slice(0,6),i.owner||'',...projects.flatMap(p=>[p.name,p.short_code||''])].some(value=>String(value).toLocaleLowerCase().includes(words));});
}
function renderPickItem(){
 const {kind,exclude}=pickItem,rows=pickCandidates(kind,$('pick-item-search').value.trim().toLocaleLowerCase(),$('pick-item-project').value,$('pick-item-closed').checked,itemsData?.items||[],exclude);
 $('pick-item-list').replaceChildren(...rows.map(item=>{const row=el('label','add-existing-row'),radio=el('input'),projects=(item.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
  radio.type='radio';radio.name='pick-item';radio.checked=pickItem.chosen===item.id;radio.onchange=()=>{pickItem.chosen=item.id;$('pick-item-ok').disabled=false;};
  const text=el('span','add-existing-text');text.append(el('strong','',item.text),el('span','hint',['#'+(item.kind==='task'?'TASK':item.kind==='question'?'Q':'D')+'-'+item.id.slice(0,6),projects.map(projectShort).join(', ')||'No project',item.owner,item.kind==='task'?AtlantaTasks.STATES[AtlantaTasks.workflow(item)]:item.status].filter(Boolean).join(' · ')));
  row.append(radio,text);return row;}));
 if(!rows.length)$('pick-item-list').append(emptyNote($('pick-item-search').value.trim()?'Nothing matches the search.':'Nothing to link here.'));
 $('pick-item-ok').disabled=!rows.some(i=>i.id===pickItem.chosen);
}
async function chooseWorkItem({kind='task',title='Link to existing task',ok='Link',exclude=[],project=''}={}){
 if(!itemsData?.items)itemsData=await api('/api/items?light=1');
 return new Promise(resolve=>{
  pickItem={kind,exclude,chosen:null};$('pick-item-title').textContent=title;$('pick-item-ok').textContent=ok;$('pick-item-search').value='';$('pick-item-closed').checked=false;
  fillProjects($('pick-item-project'),project,'All projects',[option('No project','__none__')]);
  $('pick-item-search').oninput=$('pick-item-project').onchange=$('pick-item-closed').onchange=renderPickItem;renderPickItem();
  const dialog=$('pick-item-dialog');dialog.returnValue='';
  $('pick-item-ok').onclick=()=>dialog.close('ok');$('pick-item-cancel').onclick=$('pick-item-close').onclick=()=>dialog.close('');
  dialog.onclose=()=>resolve(dialog.returnValue==='ok'?(itemsData.items||[]).find(i=>i.id===pickItem.chosen)||null:null);dialog.showModal();$('pick-item-search').focus();
 });
}
// Link to existing task from a question or a decision (2026-12-20): the task derives from the question or implements the
// decision. The link changes nothing else: the task, the question and the decision keep their facts.
async function linkExistingTask(item,kind){
 if(!item)return;const linked=(itemsData?.graph?.relationships||[]).filter(e=>e.kind===kind&&e.to_id===item.id).map(e=>e.from_id);
 const task=await chooseWorkItem({kind:'task',title:'Link to existing task',exclude:linked});if(!task)return;
 const fresh=(await api('/api/items/'+item.id)).item;await api('/api/work/relate',{from_id:task.id,to_id:item.id,kind,from_revision:task.revision,to_revision:fresh.revision});
 toast('Linked to '+task.text);await refreshAfterItemChange();
}
// Add existing work to a project (2026-12-20): one item, several projects, never a copy. The list holds the open tasks,
// accepted decisions or open questions that are not in the project; search finds a title, an ID, an owner or a project
// (name or short code). Keep their other projects is the default; without it the work moves here, after a question.
let addExisting=null;
const ADD_EXISTING_KINDS={task:['Tasks','task','tasks'],decision:['Decisions','decision','decisions'],question:['Questions','question','questions']};
function addExistingCandidates({project,kind,scope},words,items){
 const open=i=>kind==='task'?AtlantaTasks.isOpen(i):kind==='question'?questionOpen(i):i.status==='accepted';
 return items.filter(i=>i.kind===kind&&!i.dismissed&&i.acceptance_state!=='proposed'&&open(i)&&!(i.effective_project_ids||[]).includes(project.id))
  .filter(i=>scope==='all'||(scope==='none'?!(i.effective_project_ids||[]).length:!!(i.effective_project_ids||[]).length))
  .filter(i=>{if(!words)return true;const projects=(i.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
   return [i.text,i.id,i.kind+'-'+i.id.slice(0,6),i.owner||'',...projects.flatMap(p=>[p.name,p.short_code||''])].some(value=>String(value).toLocaleLowerCase().includes(words));});
}
function renderAddExisting(){
 const state_=addExisting,[,one,many]=ADD_EXISTING_KINDS[state_.kind],rows=addExistingCandidates(state_,$('add-existing-search').value.trim().toLocaleLowerCase(),itemsData?.items||[]);
 segmentedChoice($('add-existing-kind'),Object.entries(ADD_EXISTING_KINDS).map(([key,[label]])=>[key,label]),state_.kind,value=>{state_.kind=value;state_.selected.clear();renderAddExisting();});
 segmentedChoice($('add-existing-scope'),[['all','All'],['none','No project'],['other','Other projects']],state_.scope,value=>{state_.scope=value;renderAddExisting();});
 $('add-existing-list').replaceChildren(...rows.map(item=>{const row=el('label','add-existing-row'),check=el('input'),projects=(item.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
  check.type='checkbox';check.checked=state_.selected.has(item.id);check.onchange=()=>{check.checked?state_.selected.add(item.id):state_.selected.delete(item.id);countAddExisting();};
  const text=el('span','add-existing-text');text.append(el('strong','',item.text),el('span','hint',['#'+(item.kind==='task'?'TASK':item.kind==='question'?'Q':'D')+'-'+item.id.slice(0,6),projects.map(projectShort).join(', ')||'No project',item.owner,item.kind==='task'?AtlantaTasks.STATES[AtlantaTasks.workflow(item)]:''].filter(Boolean).join(' · ')));
  row.append(check,text);return row;}));
 if(!rows.length)$('add-existing-list').append(emptyNote($('add-existing-search').value.trim()?'Nothing matches the search.':'No '+many+' to add.'));
 countAddExisting();
}
function countAddExisting(){const n=addExisting.selected.size,[,one,many]=ADD_EXISTING_KINDS[addExisting.kind];$('add-existing-count').textContent=n?n+' selected':'';$('add-existing-ok').disabled=!n;$('add-existing-ok').textContent=n?($('add-existing-keep').checked?'Add ':'Move ')+AtlantaUX.count(n,one,many):'Add';}
async function openAddExisting(project){
 if(!project||!projectTakes(project,'work'))return;
 itemsData=await api('/api/items?light=1');addExisting={project,kind:'task',scope:'all',selected:new Set()};
 $('add-existing-title').textContent='Add existing work to '+projectShort(project);$('add-existing-search').value='';$('add-existing-keep').checked=true;$('add-existing-error').hidden=true;
 $('add-existing-search').oninput=renderAddExisting;$('add-existing-keep').onchange=countAddExisting;renderAddExisting();$('add-existing-dialog').showModal();$('add-existing-search').focus();
}
async function saveAddExisting(){
 const {project,kind,selected}=addExisting,keep=$('add-existing-keep').checked,rows=[...selected].map(id=>(itemsData?.items||[]).find(i=>i.id===id)).filter(Boolean),[,one,many]=ADD_EXISTING_KINDS[kind];if(!rows.length)return;
 if(!keep&&!(await ask('Move '+AtlantaUX.count(rows.length,one,many)+' to '+project.name+'?\n\nTheir other projects leave them.',{ok:'Move',cancel:'Keep editing'})))return;
 if(kind==='task')for(let at=0;at<rows.length;at+=100)await api('/api/items/bulk',{items:rows.slice(at,at+100).map(t=>({id:t.id,revision:t.revision})),changes:keep?{add_project_ids:[project.id]}:{project_ids:[project.id]},request_id:crypto.randomUUID().replaceAll('-','')});
 else for(const row of rows)await api('/api/work/project',{id:row.id,revision:row.revision,project_ids:keep?[...new Set([...(row.effective_project_ids||[]),project.id])]:[project.id]});
 $('add-existing-dialog').close();lastTasks='';itemsData=await api('/api/items?light=1');await loadWorkspace();toast(AtlantaUX.count(rows.length,one,many)+(keep?' added to ':' moved to ')+projectShort(project));
}
$('add-existing-ok').onclick=()=>perform(saveAddExisting);
$('add-existing-cancel').onclick=$('add-existing-close').onclick=()=>$('add-existing-dialog').close();
async function graphAction(action,body){await api('/api/work/'+action,body);await refreshAfterItemChange();}
function renderWorkGraph(){
 // The proposals exist only in the Inbox and the questions only in their tab; the other views paid for both on every task change (2026-12-07).
 proposalCursor=-1;
 const graph=itemsData.graph||{},today=state.task_summary?.today||new Date().toLocaleDateString('en-CA');
 const sources=Object.fromEntries((graph.sources||[]).map(s=>[s.id,s])),evidence=Object.fromEntries((graph.source_evidence||[]).map(e=>[e.id,e]));
 if(itemKind==='task'&&managerView==='inbox')renderProposals(graph,sources,evidence,today);
 if(workTab==='questions')renderTrackedQuestions();
}
function renderProposals(graph,sources,evidence,today){
 proposalFiltersEl.replaceChildren();
 for(const value of ['pending','stale','snoozed','dismissed','all']){const b=el('button',proposalFilter===value?'selected':'',value==='dismissed'?'Skipped':value[0].toUpperCase()+value.slice(1));b.onclick=()=>{proposalFilter=value;renderTasks();};proposalFiltersEl.append(b);}
 meetingProposalListEl.replaceChildren();proposalListEl.replaceChildren();
 const proposals=(graph.proposals||[]).filter(p=>proposalFilter==='all'||(proposalFilter==='dismissed'?p.state==='dismissed':proposalFilter==='stale'?p.state==='stale':p.state==='pending'&&(proposalFilter==='snoozed'?p.snoozed_until>today:!p.snoozed_until||p.snoozed_until<=today)));
 for(const p of proposals){
  if(itemKind==='task'&&managerView==='inbox'&&stored('task-search')&&!p.text.toLowerCase().includes(stored('task-search').toLowerCase()))continue;
  if(p.origin==='meeting_match'&&p.match){meetingProposalListEl.append(meetingMatchCard(p,evidence[p.evidence_id]));continue;}
  const card=el('div','work-proposal'),ev=evidence[p.evidence_id],source=sources[ev?.source_id];
  const top=el('div','proposal-top');top.append(source?originChip(source.provider,sourceLabel(source),()=>openSource(source)):originChip('','Unavailable source'),el('span','hint',(['gmail_ai','repo_ai'].includes(p.origin)?'AI suggestion · ':'')+p.kind+' · '+(p.state==='stale'?'stale · the source changed':p.state==='dismissed'?'skipped':p.state)+(p.snoozed_until?' · snoozed until '+p.snoozed_until:'')));
  card.append(top,el('strong','proposal-text',p.text));
  if(p.fields&&Object.keys(p.fields).length)card.append(el('p','hint',Object.entries(p.fields).map(([name,value])=>(name==='due_date'?'Due date':name==='owner'?'Owner':'Deadline')+': '+(name==='due_date'?date(value):value)).join(' · ')));
  if(source?.remote?.authority==='github')card.append(el('p','hint','GitHub '+(source.remote.kind==='pull_request'?'PR':'issue')+' state: '+source.remote.state+' · local task status is independent'+(!source.available?' · Source unavailable':'')));
  if(ev){card.append(...evidenceQuote(ev.quote),el('p','hint',(source?source.account:'Unavailable source')+' · saved revision '+ev.source_revision.slice(0,12)));}
  const actions=el('div','work-actions'),review=(action,extra={})=>graphAction('review',{id:p.id,revision:p.revision,action,...extra}).then(()=>toast(action==='accept'?'Accepted: '+p.text.slice(0,120):action==='link'?'Linked: '+p.text.slice(0,120):action==='dismiss'?'Proposal skipped: '+p.text.slice(0,120):action==='restore'?'Proposal restored':extra.snoozed_until?'Snoozed until '+date(extra.snoozed_until):'Snooze cleared'));
  const button=(label,run,kb)=>{const b=el('button','secondary small-action',label);if(kb)b.dataset.kb=kb;b.onclick=()=>perform(run);actions.append(b);return b;};
  if(p.state==='pending'){
   button('Edit & accept',()=>{const title=card.querySelector('.proposal-text');inlineEdit(title,p.text,async value=>{await review('accept',{text:value});},p.kind+' text');});
   button('Accept',()=>review('accept'),'accept');actions.lastChild.className='primary small-action';
   button('Link to existing '+p.kind+'…',async()=>{const target=await chooseWorkItem({kind:p.kind,title:'Link to existing '+p.kind});if(target)await review('link',{target_id:target.id,target_revision:target.revision});});
   button(p.snoozed_until?'Unsnooze':'Snooze',async()=>{if(p.snoozed_until)return review('snooze',{snoozed_until:null});const day=new Date();day.setDate(day.getDate()+1);const value=await askDate('Snooze proposal until dd.mm.yyyy',AtlantaUX.iso(day));if(value!==null)await review('snooze',{snoozed_until:value});},'snooze');
   button('Skip proposal',()=>review('dismiss'),'dismiss');
  }else if(p.state==='stale'){if(source)button('Open source',()=>openSource(source));button('Skip proposal',()=>review('dismiss'),'dismiss');}
  else if(p.state==='dismissed')button('Restore',()=>review('restore'),'restore');
  if(p.result_id)actions.append(el('span','hint','Item '+p.result_id));
  card.append(actions);proposalListEl.append(card);
 }
}
// Questions in My Work (2026-12-19, questions PR 3): views for whose question it is, a filter for each state and a search,
// in the hierarchy of My Work. Overdue questions come first; a partial answer keeps a question in Open or Asked.
const QUESTION_STATES={open:'Open',asked:'Asked',answered:'Answered',not_needed:'Not needed'};
let questionView=['all','raised','mine','waiting'].includes(stored('question-view'))?stored('question-view'):'all',questionFilter=Object.keys(QUESTION_STATES).includes(stored('question-filter'))?stored('question-filter'):'open',questionSearchBox=null;
function questionOpen(q){return ['open','asked'].includes(q.status);}
function questionOverdue(q){const today=state?.task_summary?.today||new Date().toLocaleDateString('en-CA');return questionOpen(q)&&!!q.due_date&&q.due_date<today;}
function questionBadge(q){return statusBadge(q.status==='answered'?{tone:'ok',label:'Answered'}:q.status==='not_needed'?{tone:'muted',label:'Not needed',icon:'close'}:q.status==='asked'?{tone:'muted',label:'Asked',icon:'mail'}:{tone:'muted',label:'Open'});}
function renderTrackedQuestions(){
 const questions=$('work-questions');questions.replaceChildren();
 const tracked=itemsData.items.filter(i=>i.kind==='question'&&!i.dismissed),mine=person=>!!managerSelf&&person?.person_id===managerSelf;
 const inView=q=>questionView==='raised'?mine(q.raised_by):questionView==='mine'?mine(q.asked_to):questionView==='waiting'?q.status==='asked'&&!mine(q.asked_to):true;
 const counted=tracked.filter(inView),views=el('div','segmented question-views'),filters=el('div','segmented question-filters'),tools=el('div','question-tools');
 views.setAttribute('role','group');views.setAttribute('aria-label','Question views');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter by state');
 segmentedChoice(views,[['all','All questions'],['raised','Raised by me'],['mine','For me'],['waiting','Waiting for others']],questionView,value=>{questionView=value;store('question-view',value);renderTrackedQuestions();});
 segmentedChoice(filters,Object.entries(QUESTION_STATES).map(([key,label])=>[key,label+' · '+counted.filter(q=>q.status===key).length]),questionFilter,value=>{questionFilter=value;store('question-filter',value);renderTrackedQuestions();});
 // The search box stays the same element, so typing keeps its place while the list changes.
 if(!questionSearchBox){questionSearchBox=el('input');questionSearchBox.type='search';questionSearchBox.placeholder='Search questions…';questionSearchBox.setAttribute('aria-label','Search questions');questionSearchBox.oninput=()=>renderTrackedQuestions();}
 tools.append(filters,questionSearchBox);questions.append(views,tools);
 if(!managerSelf&&questionView!=='all')questions.append(el('p','hint','Choose your profile in This is me to see whose questions these are.'));
 const words=questionSearchBox.value.trim().toLocaleLowerCase();
 const shown=counted.filter(q=>q.status===questionFilter&&(!words||[q.text,q.answer,answerPersonName(q.asked_to),answerPersonName(q.raised_by),q.not_needed_reason].join(' ').toLocaleLowerCase().includes(words)))
  .sort((a,b)=>Number(questionOverdue(b))-Number(questionOverdue(a))||(a.due_date||'9999').localeCompare(b.due_date||'9999')||String(b.created||'').localeCompare(String(a.created||'')));
 for(const q of shown)questions.append(trackedQuestionCard(q));
 // Questions from meeting notes wait below; an empty state must not say there is nothing to do (2026-11-23).
 const fromNotes=(itemsData.meeting_questions||[]).length;
 if(!shown.length)questions.append(el('p','hint',words?'No question matches the search.':questionFilter==='open'&&fromNotes?'No open tracked questions. '+AtlantaUX.count(fromNotes,'question')+' from meeting notes '+(fromNotes===1?'waits':'wait')+' below: track the ones that still need an answer.':'No questions in '+QUESTION_STATES[questionFilter]+'.'));
 const candidates=el('details','meeting-question-candidates');candidates.open=!counted.some(questionOpen);candidates.append(el('summary','','From meeting notes · '+fromNotes));renderMeetingQuestions(candidates);if(fromNotes)questions.append(candidates);
}
// Single keys review the Inbox once a card is chosen: j/k move, a accept, s snooze, d dismiss, r restore.
let proposalCursor=-1;
function proposalKeys(event){
 if(event.ctrlKey||event.metaKey||event.altKey||event.target?.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('dialog:modal'))return;
 if(view!=='tasks'||workTab!=='task'||managerView!=='inbox')return;
 const cards=[...meetingProposalListEl.querySelectorAll('.work-proposal'),...proposalListEl.querySelectorAll('.work-proposal')];
 if(!cards.length)return;
 if(event.key==='j'||event.key==='k'){const delta=event.key==='j'?1:-1;proposalCursor=Math.min(cards.length-1,Math.max(0,(proposalCursor<0?delta>0?-1:0:proposalCursor)+delta));cards.forEach((card,index)=>card.classList.toggle('kb-focus',index===proposalCursor));cards[proposalCursor].scrollIntoView({block:'nearest'});event.preventDefault();return;}
 const action=proposalCursor>=0&&proposalCursor<cards.length?{a:'accept',s:'snooze',d:'dismiss',r:'restore'}[event.key]:null;
 if(action){const button=cards[proposalCursor].querySelector('[data-kb="'+action+'"]');if(button&&!button.disabled){button.click();event.preventDefault();}}
}
document.addEventListener('keydown',proposalKeys);
// A tracked question: the shared card in My Work and in a project.
function trackedQuestionCard(q){
  const row=el('div','entity-card question-card'),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta'),chips=el('div','entity-chips'),qText=el('p','question-text',q.text);
  const projects=(q.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);for(const project of projects)chips.append(projectChip(project));
  if(projects.length===1&&projects[0].color){row.classList.add('has-project-line');row.style.setProperty('--project-color',projects[0].color);}
  // A single Delete action stays visible next to Edit, without an empty overflow menu.
  const [edit,remove]=editDeleteButtons(q,qText),tools=el('div','card-tools');tools.append(edit,remove);
  top.append(qText,tools);meta.append(chips);
  meta.append(questionBadge(q));if(q.answer_partial)meta.append(statusBadge({tone:'warn',label:'Partial answer'}));
  if(q.asked_to)meta.append(el('span','hint question-person','Asked to '+answerPersonName(q.asked_to)));
  if(q.due_date&&questionOpen(q))meta.append(el('span','question-due'+(questionOverdue(q)?' overdue':''),(questionOverdue(q)?'Overdue · ':'Due ')+date(q.due_date)));
  const origin=questionOrigin(q.origin);
  if(q.origin&&itemsData.meetings?.[q.origin.meeting_id])meta.append(compactAction(btn('quiet small-action','Meeting · '+date(itemsData.meetings[q.origin.meeting_id].date),()=>perform(()=>openMeetingQuestion(q)),origin),'external',{label:true}));
  main.append(top,meta);if(q.answer)main.append(el('p','question-answer',plainAnswer(q.answer)));
  // Answer… opens the question panel (2026-12-19); Reopen stays one click on the card.
  const b=el('button','secondary small-action',q.status==='answered'?'Reopen':q.status==='not_needed'?'Open again':'Answer…');b.onclick=()=>perform(async()=>{if(questionOpen(q))return openQuestionPanel(q.id);if(q.status==='not_needed')return graphAction('question_meta',{id:q.id,revision:q.revision,changes:{state:q.asked_to?'asked':'open'}});await graphAction('question',{id:q.id,revision:q.revision,answer:null});});
  qText.classList.add('question-open');qText.tabIndex=0;qText.setAttribute('role','button');qText.title='Open the question';qText.onclick=()=>perform(()=>openQuestionPanel(q.id));qText.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();qText.click();}};
  const actions=el('div','action-group');actions.append(b);
  // An open question that is really work becomes a task; the task keeps a link back to the question (2026-11-14).
  if(questionOpen(q)){const make=el('button','secondary small-action',(itemsData.graph?.relationships||[]).some(e=>e.kind==='derives_from'&&e.to_id===q.id)?'Add another task':'Create task');make.type='button';make.title='Turn this question into a task for someone; the task stays linked to the question';make.onclick=()=>perform(()=>openManualTask(null,{text:q.text,question:q}));actions.append(compactAction(make,'taskAdd'));}
  const spawned=(itemsData.graph?.relationships||[]).filter(edge=>edge.kind==='derives_from'&&edge.to_id===q.id).map(edge=>itemsData.items.find(i=>i.id===edge.from_id)).filter(i=>i&&i.kind==='task');
  const linkedTasks=el('div','context-links');for(const task of spawned){const open=el('button','quiet relation-line','Task: '+task.text);open.type='button';open.onclick=()=>perform(()=>openTaskPanel(task.id));linkedTasks.append(open);}
  if(spawned.length)meta.append(cardContext('Tasks · '+spawned.length,'taskAdd',[linkedTasks],{text:true}));
  tools.prepend(compactAction(b,questionOpen(q)?'check':'restore'));for(const action of [...actions.children])tools.append(action);
  meta.append(cardContext('More details','gear',[projectAssignment(q),githubActions({kind:'item',id:q.id}),historyBlock(q,itemsData.meetings),evidenceBlock(q,itemsData.meetings)]));cardLifecycle(row,questionOpen(q)?'active':'closed');row.append(main);return row;
}
// The question panel (2026-12-19, questions PR 1): one panel for a tracked question from every place, in the layout of Edit
// task. It has its own address and a Copy link. Save writes only what changed: the text, then the answer. An answer
// marks the question answered; an empty answer opens it again. The history keeps every change.
// Answers (2026-12-19, questions PR 2): Markdown text, who gave the answer (a person, a name or an email) and who recorded
// it, sources, and every earlier version. The card shows a plain excerpt; the panel shows the whole answer.
function answerPerson(value){value=String(value||'').trim();if(!value)return null;const person=(state.people||[]).find(p=>p.name.toLocaleLowerCase()===value.toLocaleLowerCase());if(person)return {person_id:person.id};if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))return {email:value};return {name:value.slice(0,200)};}
function answerPersonName(person){if(!person)return '';if(person.person_id)return (state.people||[]).find(p=>p.id===person.person_id)?.name||person.name||'Removed person';return person.name||person.email||'';}
function plainAnswer(value){return String(value||'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/^\s{0,3}(#{1,6}|[-*+]|\d+\.)\s+/gm,'').replace(/[*_`>]+/g,'').replace(/\s+/g,' ').trim().slice(0,400);}
function answerSourceLabel(source){if(source.kind==='link')return source.title||source.url;const meeting=itemsData?.meetings?.[source.meeting_id]||(state.meetings||[]).find(m=>m.id===source.meeting_id);return 'Meeting · '+(meeting?withDate(meeting.title,meeting.date||meeting.created):'Removed meeting')+(source.timestamp?' · '+source.timestamp:'');}
// Question blocks (2026-12-19, questions PR 5): a question can block several tasks and decisions. The block counts only while
// the question is Open or Asked; an answer ends it without changing the task, and the link stays for a reopen.
function blockingQuestions(item){const rel=itemsData?.graph?.relationships||[];return rel.filter(e=>e.kind==='blocks'&&e.to_id===item.id).map(e=>(itemsData.items||[]).find(i=>i.id===e.from_id)).filter(q=>q&&questionOpen(q));}
function questionBlocks(q){const rel=itemsData?.graph?.relationships||[];return rel.filter(e=>e.kind==='blocks'&&e.from_id===q.id).map(edge=>({edge,item:(itemsData.items||[]).find(i=>i.id===edge.to_id)})).filter(row=>row.item);}
function blockerFact(item){const open=blockingQuestions(item);if(!open.length)return null;const fact=btn('task-fact task-question-blocker',open.length===1?'Waits for a question':'Waits for '+open.length+' questions',()=>perform(()=>openQuestionPanel(open[0].id)));fact.type='button';fact.prepend(icon('flag'));fact.title='Waits for: '+open.map(q=>q.text).join(' · ');return fact;}
function questionBlockers(item){const open=blockingQuestions(item);if(!open.length)return null;const box=el('div','notice question-blockers');box.append(el('strong','','Waits for '+(open.length===1?'a question':open.length+' questions')));for(const q of open){const go=btn('quiet small-action',q.text,()=>perform(()=>openQuestionPanel(q.id)));go.type='button';box.append(go);}return box;}
let questionPanelId='';
function questionLink(id){return location.origin+'/?view=work&tab=questions&question='+encodeURIComponent(id);}
// A question of the meeting notes that nobody tracks yet opens as a draft (2026-12-19, questions PR 4). Only Save tracks it,
// with its meeting and moment; Close and Cancel leave nothing behind. A tracked question of the same line opens instead.
function trackedQuestionFor(draft){const stamp=draft.source?.evidence_timestamp||null;return (itemsData?.items||[]).find(i=>i.kind==='question'&&i.origin?.meeting_id===draft.source?.meeting_id&&(i.origin?.evidence_timestamp||null)===stamp&&i.text.trim()===draft.text.trim())||null;}
function answerQuestion(draft){const known=draft.item_id||trackedQuestionFor(draft)?.id;return openQuestionPanel(known||draft);}
async function openQuestionPanel(id){
 const draft=typeof id==='object'&&id?id:null;
 if($('task-panel').open&&(draft||(questionPanelId||taskPanelId)!==id)&&!(await leaveEdits()))return;
 const sequence=++taskPanelSequence;let q;
 if(draft)q={id:'',kind:'question',text:draft.text,status:'open',origin:draft.source,history:[],answers:[],answer_sources:[]};
 else{const fresh=await api('/api/items/'+id);if(sequence!==taskPanelSequence)return;q=fresh.item;if(!q||q.kind!=='question')throw new Error('This question is no longer available.');
  itemsData??={items:[],meetings:{},graph:{}};const at=(itemsData.items||[]).findIndex(row=>row.id===id);if(at<0)itemsData.items.push(q);else itemsData.items[at]=q;}
 const dialog=$('task-panel'),box=$('task-panel-body');
 const head=el('div','task-panel-head'),tags=el('div','task-panel-tags'),title=el('h2','task-card-title','Question');title.id='task-panel-title';
 for(const key of q.effective_project_ids||[]){const project=projectList().find(x=>x.id===key);if(project)tags.append(projectChip(project));}tags.append(el('span','task-panel-id',draft?'Not tracked yet':'#Q-'+String(q.id).slice(0,6)));
 const copy=compactAction(btn('quiet small-action question-copy-link','Copy link',()=>perform(async()=>{await navigator.clipboard.writeText(questionLink(q.id));toast('Link copied');})),'link',{label:true});
 head.append(tags,title,...(draft?[]:[copy]),taskFormClose(()=>close.click()));box.replaceChildren(head);
 const label=(name,input)=>{const l=el('label','',name);l.append(input);return l;};
 const text=el('textarea');text.value=q.text;text.maxLength=1000;text.rows=2;text.required=true;text.readOnly=!!draft;text.setAttribute('aria-label','Question');
 const answer=el('textarea','question-answer-field');answer.value=q.answer||'';answer.maxLength=10000;answer.rows=6;answer.setAttribute('aria-label','Answer');answer.placeholder='Write the answer. Save marks the question answered.';
 const preview=el('div','answer-preview');preview.hidden=true;const modes=el('div','segmented answer-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Answer view');
 const write=btn('selected','Write'),look=btn('','Preview');write.type=look.type='button';write.setAttribute('aria-pressed','true');look.setAttribute('aria-pressed','false');
 const mode=shown=>{answer.hidden=shown;preview.hidden=!shown;write.classList.toggle('selected',!shown);look.classList.toggle('selected',shown);write.setAttribute('aria-pressed',String(!shown));look.setAttribute('aria-pressed',String(shown));if(shown)preview.replaceChildren(answer.value.trim()?markdownBlock(answer.value):el('p','hint','Nothing to preview yet.'));};
 write.onclick=()=>{mode(false);answer.focus();};look.onclick=()=>mode(true);modes.append(write,look);
 const answerBox=el('div','answer-editor'),answerHead=el('div','answer-head');answerHead.append(el('span','task-section-title','Answer'),modes);const partial=el('input');partial.type='checkbox';partial.checked=!!q.answer_partial;const partialLabel=el('label','checkbox answer-partial');partialLabel.append(partial,' Partial answer · the question stays open');
 answerBox.append(answerHead,answer,preview,partialLabel,el('p','hint','Markdown: **bold**, lists with -, links. Save marks the question answered unless the answer is partial.'));
 const people=el('datalist');people.id='answer-people-'+q.id;people.append(...(state.people||[]).map(p=>option(p.name,p.name)));
 const by=el('input');by.type='text';by.maxLength=320;by.setAttribute('list',people.id);by.setAttribute('aria-label','Answered by');by.placeholder='A person, a name or an email';by.value=answerPersonName(q.answered_by)||q.answered_by?.email||'';
 let sources=[...(q.answer_sources||[])];const sourceList=el('div','answer-sources');
 const kind=el('select');kind.setAttribute('aria-label','Source kind');kind.append(option('Meeting moment','meeting'),option('Link','link'));
 const meetingPick=el('select');meetingPick.setAttribute('aria-label','Meeting');meetingPick.append(...(state.meetings||[]).map(m=>option(withDate(m.title,m.created),m.id)));if(q.origin?.meeting_id)meetingPick.value=q.origin.meeting_id;
 const moment=el('input');moment.type='text';moment.placeholder='00:14:32';moment.maxLength=8;moment.setAttribute('aria-label','Moment (optional)');
 const url=el('input');url.type='url';url.placeholder='https://…';url.maxLength=2000;url.setAttribute('aria-label','Link');url.hidden=true;
 kind.onchange=()=>{const link=kind.value==='link';url.hidden=!link;meetingPick.hidden=moment.hidden=link;};
 const addSource=btn('secondary small-action','Add source',()=>{
  if(kind.value==='link'){const value=url.value.trim();if(!/^https?:\/\/\S+$/.test(value)){toast('Enter a link that starts with https://');return;}sources.push({kind:'link',url:value});url.value='';}
  else{const time=moment.value.trim();if(time&&!/^\d{2}:\d{2}:\d{2}$/.test(time)){toast('Write the moment as 00:14:32');return;}if(!meetingPick.value)return;sources.push({kind:'meeting',meeting_id:meetingPick.value,...(time?{timestamp:time}:{})});moment.value='';}
  sources=sources.filter((source,index)=>sources.findIndex(other=>JSON.stringify(other)===JSON.stringify(source))===index).slice(0,10);drawSources();dirty();});addSource.type='button';
 const drawSources=()=>{sourceList.replaceChildren(...sources.map((source,index)=>{const row=el('div','answer-source'),name=source.kind==='link'?el('a','',answerSourceLabel(source)):el('span','',answerSourceLabel(source));if(source.kind==='link'){name.href=source.url;name.target='_blank';name.rel='noopener noreferrer';}
  const remove=btn('quiet small-action','Remove',()=>{sources.splice(index,1);drawSources();dirty();});remove.type='button';remove.setAttribute('aria-label','Remove source '+answerSourceLabel(source));row.append(name,remove);return row;}));if(!sources.length)sourceList.append(el('p','hint','No source. An answer may stand without one.'));};
 const addRow=el('div','answer-source-add');addRow.append(kind,meetingPick,moment,url,addSource);
 const attribution=el('div','answer-attribution');const byLabel=el('label','','Answered by');byLabel.append(by,people);attribution.append(byLabel,el('span','task-section-title','Sources'),sourceList,addRow);
 // Possible answers (2026-12-19, questions PR 6): found by code on request, each with its evidence. Use as answer fills the
 // field and the source; only Save answers the question. Skip is kept on Save, and a skipped one never returns.
 const possible=el('section','note-section possible-answers'),pendingDismiss=[];possible.hidden=true;
 const drawPossible=rows=>{const shown=rows.filter(row=>!pendingDismiss.includes(row.id));possible.replaceChildren();possible.hidden=!shown.length;if(!shown.length)return;
  possible.append(el('h3','','Possible answers · '+shown.length),el('p','hint','Found by words in later meetings, decisions and saved sources. None of them answers the question until you save it.'));
  for(const row of shown){const line=el('div','possible-answer'),where=row.kind==='meeting'?'Meeting · '+withDate(row.meeting_title,row.meeting_date)+(row.timestamp?' · '+row.timestamp:''):row.kind==='decision'?'Decision'+(row.date?' · '+date(row.date):''):'Saved source quote · '+(row.provider||'source');
   const use=btn('secondary small-action','Use as answer',()=>{answer.value=(answer.value.trim()?answer.value.trim()+'\n\n':'')+row.text;if(row.kind==='meeting'){const source={kind:'meeting',meeting_id:row.meeting_id,...(row.timestamp?{timestamp:row.timestamp}:{})};if(!sources.some(s=>JSON.stringify(s)===JSON.stringify(source)))sources.push(source);drawSources();}mode(false);dirty();answer.focus();});use.type='button';
   const drop=btn('quiet small-action','Skip',()=>{pendingDismiss.push(row.id);drawPossible(rows);dirty();});drop.type='button';
   const actions=el('div','action-group');actions.append(use,drop);line.append(el('p','',row.text),el('small','hint',where),actions);possible.append(line);}};
 api('/api/questions/possible-answers',draft?{text:q.text,source:q.origin}:{id:q.id}).then(result=>{if(sequence===taskPanelSequence&&dialog.open)drawPossible(result.candidates||[]);}).catch(()=>{});
 // Find answer (2026-12-19, questions PR 7): the passages that search finds; nothing is sent. Draft with AI runs only for the
 // passages the person selects, after a preview of the model, its address and the exact text. The draft fills the field.
 const finder=el('section','note-section find-answer'),findList=el('div','find-answer-list'),aiBox=el('div','find-answer-ai'),askBody=()=>draft?{text:q.text}:{id:q.id};
 let found=[];const chosen=()=>[...findList.querySelectorAll('input[type=checkbox]:checked')].map(box=>box.value);
 const useSources=rows=>{for(const row of rows){if(!row.meeting_id)continue;const source={kind:'meeting',meeting_id:row.meeting_id,...(row.timestamp?{timestamp:row.timestamp}:{})};if(!sources.some(s=>JSON.stringify(s)===JSON.stringify(source)))sources.push(source);}sources=sources.slice(0,10);drawSources();};
 const putAnswer=(words,rows)=>{answer.value=(answer.value.trim()?answer.value.trim()+'\n\n':'')+words;useSources(rows);mode(false);dirty();answer.focus();};
 const aiButton=btn('secondary small-action','Draft with AI…',()=>perform(async()=>{const keys=chosen();if(!keys.length)throw new Error('Select the passages the draft may use.');
  const seen=await api('/api/questions/ai-preview',{...askBody(),keys});const text=el('pre','find-answer-text',seen.text),more=el('details','item-history');more.append(el('summary','','The text that is sent · '+seen.characters+' characters'),text);
  const send=btn('primary small-action','Send to AI',()=>perform(async()=>{send.disabled=true;aiBox.replaceChildren(el('p','hint','Writing a draft from '+AtlantaUX.count(seen.passages,'passage')+'…'));
   const result=await api('/api/questions/ai-draft',{...askBody(),keys,approval:seen.approval});
   if(!result.found){aiBox.replaceChildren(el('p','hint','The selected passages do not answer this question.'));return;}
   putAnswer(result.answer,result.cited);aiBox.replaceChildren(el('p','hint','The AI draft is in the answer field with its sources. Check it, then save.'));}));send.type='button';
  const cancel=btn('quiet small-action','Cancel',()=>aiBox.replaceChildren());cancel.type='button';const actions=el('div','action-group');actions.append(send,cancel);
  aiBox.replaceChildren(el('p','','Atlanta sends '+AtlantaUX.count(seen.passages,'selected passage')+' and the question to '+seen.model+(seen.base_url?' at '+seen.base_url:'')+'. Nothing else is sent.'),more,actions);}));aiButton.type='button';aiButton.hidden=true;
 const findButton=btn('secondary small-action','Find answer',()=>perform(async()=>{findList.replaceChildren(el('p','hint','Searching your meetings…'));aiBox.replaceChildren();found=(await api('/api/questions/find-answer',askBody())).passages||[];findList.replaceChildren();aiButton.hidden=!found.length;
  if(!found.length){findList.append(el('p','hint','Nothing in your meetings matches this question.'));return;}
  for(const row of found){const line=el('div','find-answer-row'),pick=el('input');pick.type='checkbox';pick.value=row.key;pick.setAttribute('aria-label','Use this passage for the AI draft');
   const body=el('div');body.append(el('p','',row.text),el('small','hint',[RESULT_LABELS[row.kind]||row.kind,withDate(row.meeting_title,row.meeting_date),row.timestamp,row.speaker].filter(Boolean).join(' · ')));
   const use=btn('quiet small-action','Use as answer',()=>putAnswer(row.text,[row]));use.type='button';line.append(pick,body,use);findList.append(line);}}));findButton.type='button';
 const findHead=el('div','answer-head');findHead.append(el('h3','','Find answer'),findButton);finder.append(findHead,findList,aiButton,aiBox);
 const versions=q.answers||[],history_=el('details','item-history answer-versions');if(versions.length){history_.append(el('summary','','Answer versions · '+versions.length));
  for(const version of [...versions].reverse()){const row=el('div','answer-version');row.append(el('small','hint',[version.at?dateTime(version.at):'Earlier answer',version.answered_by&&'Answered by '+answerPersonName(version.answered_by),version.recorded_by&&'Recorded by '+answerPersonName(version.recorded_by),(version.sources||[]).length&&AtlantaUX.count(version.sources.length,'source')].filter(Boolean).join(' · ')),markdownBlock(version.answer));history_.append(row);}}

 const context=el('section','note-section question-context');context.append(el('h3','','Context'));
 if(q.origin&&itemsData.meetings?.[q.origin.meeting_id]){const meeting=itemsData.meetings[q.origin.meeting_id];context.append(compactAction(btn('quiet small-action','Meeting · '+withDate(meeting.title,meeting.date)+(q.origin.evidence_timestamp?' · '+q.origin.evidence_timestamp:''),()=>perform(async()=>{if(editing&&!(await leaveEdits()))return;dialog.close();await openMeetingQuestion(q);})),'external',{label:true}));}
 if((q.evidence||[]).length||(q.source_evidence||[]).length)context.append(evidenceBlock(q,itemsData.meetings));if(context.children.length===1)context.append(el('p','hint','No source is linked to this question.'));
 const history=el('section','note-section question-history-panel');history.append(historyBlock(q,itemsData.meetings));
 // Lifecycle (2026-12-19, questions PR 3): Answered comes only with an answer, so an answered question shows its state.
 const answered=q.status==='answered',status=el('div','question-status'),stateSelect=el('select');stateSelect.setAttribute('aria-label','State');
 stateSelect.append(option('Open','open'),option('Asked','asked'),option('Not needed','not_needed'));stateSelect.value=answered?'open':q.status;
 status.append(el('span','task-section-title','Status'),answered?questionBadge(q):stateSelect);
 const personField=(name,value)=>{const input=el('input');input.type='text';input.maxLength=320;input.setAttribute('list','answer-people-'+q.id);input.setAttribute('aria-label',name);input.placeholder='A person, a name or an email';input.value=answerPersonName(value)||value?.email||'';const l=el('label','',name);l.append(input);return [l,input];};
 const [askedLabel,askedTo]=personField('Asked to',q.asked_to),[raisedLabel,raisedBy]=personField('Raised by',q.raised_by);
 const due=el('input');due.type='date';due.value=q.due_date||'';due.setAttribute('aria-label','Due date');const dueLabel=el('label','','Due date');dueLabel.append(due);
 const reason=el('textarea');reason.rows=2;reason.maxLength=500;reason.value=q.not_needed_reason||'';reason.setAttribute('aria-label','Why it is not needed');reason.placeholder='Why the question needs no answer';
 const reasonLabel=el('label','question-reason','Why it is not needed');reasonLabel.append(reason);const showReason=()=>{reasonLabel.hidden=answered||stateSelect.value!=='not_needed';};showReason();
 const original=JSON.stringify([q.answer||'',by.value.trim(),q.answer_sources||[],!!q.answer_partial]),metaOriginal=JSON.stringify([stateSelect.value,askedTo.value.trim(),raisedBy.value.trim(),due.value,reason.value.trim()]);
 const metaNow=()=>JSON.stringify([stateSelect.value,askedTo.value.trim(),raisedBy.value.trim(),due.value,reason.value.trim()]);
 let editing=false;const dirty=()=>{editing=text.value!==q.text||JSON.stringify([answer.value.trim(),by.value.trim(),sources,partial.checked])!==original||metaNow()!==metaOriginal||blockAdds.length>0||blockRemoves.size>0||pendingDismiss.length>0;editorDirty.set('question-panel',editing);};
 text.oninput=answer.oninput=by.oninput=askedTo.oninput=raisedBy.oninput=due.oninput=reason.oninput=dirty;partial.onchange=dirty;stateSelect.onchange=()=>{showReason();dirty();};drawSources();
 const spawned=(itemsData.graph?.relationships||[]).filter(edge=>edge.kind==='derives_from'&&edge.to_id===q.id).map(edge=>itemsData.items.find(i=>i.id===edge.from_id)).filter(i=>i&&i.kind==='task');
 const decided=(itemsData.graph?.relationships||[]).filter(edge=>edge.kind==='derives_from'&&edge.to_id===q.id).map(edge=>itemsData.items.find(i=>i.id===edge.from_id)).filter(i=>i&&i.kind==='decision');
 const tasks=el('div','question-tasks');tasks.append(el('span','task-section-title','Tasks and decisions from this question'));if(!spawned.length&&!decided.length)tasks.append(el('p','hint','None yet.'));
 for(const task of spawned){const open=btn('quiet relation-line','Task: '+task.text,()=>perform(async()=>{if(editing&&!(await leaveEdits()))return;await openTaskPanel(task.id);}));tasks.append(open);}
 for(const decision of decided)tasks.append(el('p','relation-line','Decision: '+decision.text));
 // Blocks (2026-12-19): the tasks and decisions that wait for this question; Save adds and removes the links.
 const blocked=draft?[]:questionBlocks(q),blockAdds=[],blockRemoves=new Set(),blockBox=el('div','question-blocks'),blockRows=el('div','question-block-rows');
 // The short id tells two items with the same title apart.
 const targetName=item=>(item.kind==='task'?'Task · ':'Decision · ')+item.text+' · #'+String(item.id).slice(0,6);
 const targets=()=>(itemsData?.items||[]).filter(i=>!i.dismissed&&(i.kind==='task'&&AtlantaTasks.isOpen(i)&&i.acceptance_state!=='proposed'||i.kind==='decision'&&i.status!=='superseded')&&!blocked.some(row=>row.item.id===i.id)&&!blockAdds.some(t=>t.id===i.id));
 const blockList=el('datalist');blockList.id='question-block-targets-'+(q.id||'draft');blockList.append(...targets().slice(0,400).map(i=>option(targetName(i),targetName(i))));
 const blockInput=el('input');blockInput.type='text';blockInput.setAttribute('list',blockList.id);blockInput.setAttribute('aria-label','A task or decision that waits for this question');blockInput.placeholder='Find a task or decision';
 const drawBlocks=()=>{blockRows.replaceChildren();const rows=[...blocked.filter(row=>!blockRemoves.has(row.edge.id)).map(row=>({item:row.item,remove:()=>{blockRemoves.add(row.edge.id);}})),...blockAdds.map(item=>({item,remove:()=>{blockAdds.splice(blockAdds.indexOf(item),1);}}))];
  for(const row of rows){const line=el('div','answer-source'),name=el('span','',targetName(row.item)),remove=btn('quiet small-action','Remove',()=>{row.remove();drawBlocks();dirty();});remove.type='button';remove.setAttribute('aria-label','Remove the block of '+row.item.text);line.append(name,remove);blockRows.append(line);}
  if(!rows.length)blockRows.append(el('p','hint','Nothing waits for this question.'));};
 const addBlock=btn('secondary small-action','Add',()=>{const target=targets().find(i=>targetName(i)===blockInput.value.trim());if(!target){toast('Choose a task or decision from the list');return;}blockAdds.push(target);blockInput.value='';drawBlocks();dirty();});addBlock.type='button';
 const blockAdd=el('div','answer-source-add');blockAdd.append(blockInput,blockList,addBlock);blockBox.append(el('span','task-section-title','Blocks'),blockRows,blockAdd);blockBox.hidden=!!draft;drawBlocks();
 const footer=el('div','task-card-footer'),close=btn('secondary','Close'),save=btn('primary','Save');close.type=save.type='button';
 close.onclick=()=>perform(async()=>{if(editing&&!(await leaveEdits()))return;editorDirty.clear('question-panel');dialog.close();});
 save.onclick=()=>perform(async()=>{const value=text.value.trim();if(!value)throw new Error('Enter the question first.');if(!editing){dialog.close();return;}
  await withEditorSave(box,async()=>{let current=q;
   const written=answer.value.trim(),answerChanged=JSON.stringify([written,by.value.trim(),sources,partial.checked])!==original,answerBody=()=>({answer:written,answered_by:answerPerson(by.value),answer_sources:sources,recorded_by:managerSelf?{person_id:managerSelf}:null,partial:partial.checked});
   // A draft becomes a tracked question here, with its answer when there is one; the meeting line keeps the link.
   if(draft)current=await api('/api/work/question',{text:q.text,source:q.origin,...(written?answerBody():{})});
   if(!draft&&value!==q.text)current=await api('/api/items/'+q.id,{text:q.text,revision:q.revision,changes:{text:value}});
   if(metaNow()!==metaOriginal){const changes={};const [state0,asked0,raised0,due0,reason0]=JSON.parse(metaOriginal);
    if(askedTo.value.trim()!==asked0)changes.asked_to=answerPerson(askedTo.value);if(raisedBy.value.trim()!==raised0)changes.raised_by=answerPerson(raisedBy.value);if(due.value!==due0)changes.due_date=due.value||null;
    if(current.status!=='answered'&&(stateSelect.value!==state0||stateSelect.value==='not_needed'&&reason.value.trim()!==reason0)){changes.state=stateSelect.value;if(stateSelect.value==='not_needed')changes.reason=reason.value.trim()||null;}
    if(Object.keys(changes).length)current=await api('/api/work/question_meta',{id:current.id,revision:current.revision,changes});}
   if(!draft&&answerChanged&&(written||q.answer))current=await api('/api/work/question',written?{id:current.id,revision:current.revision,...answerBody()}:{id:current.id,revision:current.revision,answer:null});
   // Each link reads the question again: a link changes the blocked item, and the next step needs fresh revisions.
   if(pendingDismiss.length)current=await api('/api/work/question_meta',{id:current.id,revision:current.revision,changes:{dismiss_answers:[...pendingDismiss]}});
   for(const key of blockRemoves){await api('/api/work/unblock',{id:key,revision:current.revision});current=(await api('/api/items/'+current.id)).item;}
   for(const target of blockAdds){const fresh=(await api('/api/items/'+target.id)).item;await api('/api/work/relate',{from_id:current.id,to_id:target.id,kind:'blocks',from_revision:current.revision,to_revision:fresh.revision});current=(await api('/api/items/'+current.id)).item;}
   editorDirty.clear('question-panel');editing=false;dialog.close();await refreshAfterItemChange();if(view==='detail'&&detail?.id===q.origin?.meeting_id)await reloadMeeting(detail.id);toast(written&&answerChanged?(partial.checked?'Partial answer saved':'Answer saved'):'Question saved');});});
 save.prepend(icon('check'));
 const make=btn('secondary footer-aside',spawned.length?'Add another task':'Create task',()=>perform(async()=>{if(editing&&!(await leaveEdits()))return;dialog.close();await openManualTask(null,{text:q.text,question:q});}));make.type='button';
 const linkTask=btn('secondary footer-aside','Link to existing task',()=>perform(async()=>{if(editing)throw new Error('Save the question before you link a task.');await linkExistingTask(q,'derives_from');}));linkTask.type='button';
 // Make decision (2026-12-19): the person writes the decision from the saved answer; it is accepted and comes from the question.
 const decide=btn('secondary footer-aside','Make decision…',()=>perform(async()=>{if(editing)throw new Error('Save the question before you make a decision from it.');const wording=await ask('The decision from this question',{ok:'Make decision',value:plainAnswer(q.answer).slice(0,1000),multiline:true});if(!wording?.trim())return;await api('/api/work/make_decision',{id:q.id,revision:q.revision,text:wording.trim()});dialog.close();await refreshAfterItemChange();toast('Decision made');}));decide.type='button';
 // Email draft (2026-12-19): a draft to review, copy or open in the mail app. Atlanta never sends it.
 const mail=btn('secondary footer-aside','Draft email…',()=>questionEmail(q));mail.type='button';
 footer.append(...(questionOpen(q)&&!draft?[make,linkTask]:[]),...(q.answer&&!draft?[decide]:[]),...(draft?[]:[mail]),close,save);
 if(answered){const reopen=btn('secondary footer-aside','Reopen',()=>perform(async()=>{if(editing)throw new Error('Save or close your edits before you reopen the question.');await api('/api/work/question',{id:q.id,revision:q.revision,answer:null});dialog.close();await refreshAfterItemChange();toast('Question reopened');}));reopen.type='button';footer.prepend(reopen);}
 box.append(taskFormLayout([label('Question',text),answerBox,possible,finder,attribution,...(versions.length?[history_]:[]),context,history],[status,reasonLabel,askedLabel,raisedLabel,dueLabel,projectAssignment(q),blockBox,tasks],'Question parameters'),footer);
 taskPanelId='';questionPanelId=q.id;showTaskPanel(dialog);syncRoute(true);if(draft)history.hidden=true;
 if(!answered)answer.focus();
}
function questionEmail(q){
 const answered=q.status==='answered'&&q.answer,to=(answered?q.raised_by:q.asked_to)?.email||'',meeting=q.origin&&itemsData?.meetings?.[q.origin.meeting_id];
 const subject=(answered?'Answer: ':'Question: ')+q.text.slice(0,120);
 const body=answered?'Hello,\n\nThe question has an answer.\n\nQuestion: '+q.text+'\n\nAnswer:\n'+q.answer+'\n\nBest regards':'Hello,\n\nCould you help with this question?\n\n'+q.text+(meeting?'\n\nIt came up in '+withDate(meeting.title,meeting.date)+(q.origin.evidence_timestamp?' at '+q.origin.evidence_timestamp:'')+'.':'')+(q.due_date?'\n\nAn answer by '+date(q.due_date)+' would help.':'')+'\n\nThank you.';
 const dialog=el('dialog','question-email-dialog'),box=el('div','dialog-body'),toField=el('input'),subjectField=el('input'),bodyField=el('textarea');
 toField.type='email';toField.value=to;toField.setAttribute('aria-label','To');subjectField.value=subject;subjectField.setAttribute('aria-label','Subject');bodyField.value=body;bodyField.rows=12;bodyField.setAttribute('aria-label','Email text');
 const field=(name,input)=>{const l=el('label','',name);l.append(input);return l;};
 const copy=btn('secondary','Copy text',()=>perform(async()=>{await navigator.clipboard.writeText('Subject: '+subjectField.value+'\n\n'+bodyField.value);toast('Email text copied');}));copy.type='button';
 const open=el('a','button secondary','Open in mail app');open.href='#';open.onclick=()=>{open.href='mailto:'+encodeURIComponent(toField.value.trim())+'?subject='+encodeURIComponent(subjectField.value)+'&body='+encodeURIComponent(bodyField.value);};
 const done=btn('primary','Close',()=>dialog.close());done.type='button';const actions=el('div','editor-actions');actions.append(copy,open,done);
 box.append(el('h2','','Email draft'),el('p','hint','Atlanta does not send this email. Review it, then copy it or open it in your mail app.'),field('To',toField),field('Subject',subjectField),field('Text',bodyField),actions);
 dialog.append(box);dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();bodyField.focus();
}
// The questions in meeting notes: the same list as Prepare me, from every meeting. Track or answer one to keep it here.
async function openMeetingDecision(decision,meetingId){
 await openMeeting(meetingId);switchTab('outcomes');
 const row=document.querySelector('[data-decision-id="'+decision.id+'"]');
 if(row){row.scrollIntoView({block:'center'});row.classList.add('evidence-highlight');setTimeout(()=>row.classList.remove('evidence-highlight'),1800);}
 else toast('The saved decision is kept as the task source. Its original line is no longer in these notes.');
}
async function openMeetingQuestion(question){
 await openMeeting(question.origin.meeting_id);
 const row=document.querySelector('[data-question-id="'+question.id+'"]');
 if(row){switchTab(row.closest('#outcomes')?'outcomes':'notes');row.scrollIntoView({block:'center'});row.classList.add('evidence-highlight');setTimeout(()=>row.classList.remove('evidence-highlight'),1800);}
 else{switchTab('outcomes');toast('The saved question is kept in My Work. Its original line is no longer in these notes.');}
}
function questionOrigin(origin){const meeting=origin&&itemsData.meetings?.[origin.meeting_id];return meeting?' · '+withDate(meeting.title,meeting.date):'';}
function renderMeetingQuestions(target){
 const list=itemsData.meeting_questions||[];if(!list.length)return;
 target.append(el('p','hint','Choose a question to track, or save an answer.'));
 for(const q of list){
  const meeting=itemsData.meetings?.[q.meeting_id],row=el('div','entity-card question-card meeting-question'),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta'),actions=el('div','action-group');
  const source={meeting_id:q.meeting_id,evidence_timestamp:q.evidence_timestamp||null};
  top.append(el('p','question-text',q.text),compactAction(btn('quiet','Open meeting',()=>perform(()=>openMeeting(q.meeting_id))),'external'));
  meta.append(statusBadge(q.kind==='decide'?{tone:'warn',label:'Needs your decision'}:{tone:'muted',label:'Open question'}),el('span','',meeting?withDate(meeting.title,meeting.date):'Meeting'));
  if(q.evidence_timestamp&&meeting?.has_audio)meta.append(listenButton(q.meeting_id,stampSeconds(q.evidence_timestamp),{label:q.evidence_timestamp,className:'quiet'}));
  actions.append(btn('secondary small-action','Answer…',()=>perform(()=>answerQuestion({text:q.text,source}))),
   btn('secondary small-action','Track',()=>perform(async()=>{await graphAction('question',{text:q.text,source});toast('Question tracked in My Work');})),
   btn('secondary small-action','Create task',()=>perform(()=>openManualTask(q.meeting_id,{text:q.text,evidence:q.evidence_timestamp||null,questionSource:{field:q.field,index:q.index,text:q.text,evidence_timestamp:q.evidence_timestamp||null},minutesRevision:q.minutes_revision}))));
  actions.classList.add('card-tools');for(const button of [...actions.children])compactAction(button,button.textContent==='Create task'?'taskAdd':button.textContent==='Track'?'star':'check');top.append(actions);main.append(top,meta);row.append(main);target.append(row);
 }
}
$('new-work-question').onclick=()=>perform(async()=>{const value=await ask('New question',{ok:'Add question',value:''});if(value!==null)await graphAction('question',{text:value});});

let bulkSaving=false,taskSelection=new Map(),taskVisibleRows=[],bulkPending=null,taskWorkflow=stored('tasks-workflow')||'',taskSearchTimer=null;
// Assigned by me is gone (2026-11-12): nobody sets Assigned by now. A saved choice of it shows All tasks.
// "Are you …?" (2026-11-23): My tasks, Results to check and the team views need to know who you are, and the choice
// sat unnoticed in a closed control. The connected Google account names the likely person; one click confirms it.
// Not me hides the question for that person on this Mac.
function likelySelf(){const account=(state?.google?.account||'').trim().toLocaleLowerCase();if(!account||managerSelf)return null;const person=(state.people||[]).find(p=>(p.emails||[]).some(e=>String(e).trim().toLocaleLowerCase()===account));return person&&stored('manager-self-declined')!==person.id?person:null;}
function selfPrompt(after){
 const person=likelySelf();if(!person)return null;
 const box=el('div','notice self-prompt'),yes=btn('primary small-action','Yes, this is me'),no=btn('quiet small-action','Not me');
 yes.onclick=()=>{managerSelf=person.id;store('manager-self',person.id);after();};no.onclick=()=>{store('manager-self-declined',person.id);after();};
 box.append(el('span','','Are you '+person.name+'? My tasks and Results to check use your profile.'),yes,no);return box;
}
let managerView=['inbox','mine','delegated','followup','review','all'].includes(stored('manager-view'))?stored('manager-view'):'all',managerSelf=stored('manager-self')||'';
let taskFocusPicking=false;
function renderTaskFocus(today,archived){
 const box=$('task-focus');box.replaceChildren();$('task-focus-slot').replaceChildren();
 box.hidden=itemKind!=='task'||managerView==='inbox';
 if(box.hidden)return;
 const active=itemsData.items.filter(i=>i.kind==='task'&&i.acceptance_state!=='proposed'&&!i.dismissed&&AtlantaTasks.isOpen(i)&&(!i.snoozed_until||i.snoozed_until<=today)&&AtlantaTasks.inActiveProjects(i,archived));
 const byId=new Map(active.map(i=>[i.id,i]));
 const saved=stored('task-focus-ids').split(',').filter(Boolean);
 const pinned=saved.filter(id=>byId.has(id)).slice(0,3);
 if(saved.join(',')!==pinned.join(','))store('task-focus-ids',pinned.join(','));
 // Focus suggests no task of a finished project (2026-12-20); the person can still pin one.
 const suggestions=AtlantaTasks.focusSuggestions(active.filter(i=>!pinned.includes(i.id)&&!(AtlantaTasks.finished&&AtlantaTasks.finished(i,projectList()))),today);
 // Focus takes no room until it holds a task (2026-12-17): then one line for each task. The button opens the choice.
 const slot=$('task-focus-slot'),choose=btn('secondary small-action task-focus-toggle','Focus '+pinned.length+'/3',()=>{taskFocusPicking=!taskFocusPicking;renderTaskFocus(today,archived);});choose.prepend(icon('star'));
 choose.setAttribute('aria-expanded',String(taskFocusPicking));choose.setAttribute('aria-controls','task-focus');choose.title='Up to three tasks for today';slot.replaceChildren(...(pinned.length<3&&active.length>pinned.length?[choose]:[]));
 box.hidden=!pinned.length&&!taskFocusPicking;if(box.hidden)return;
 if(pinned.length)box.append(el('h2','','Focus · '+pinned.length+' / 3'));
 for(const id of pinned){
  const item=byId.get(id),row=el('div','task-focus-row');
  const remove=btn('quiet small-action','Remove from focus',()=>{store('task-focus-ids',pinned.filter(key=>key!==id).join(','));renderTaskFocus(today,archived);});
  remove.setAttribute('aria-label','Remove '+item.text+' from focus');
  row.append(actionBtn('quiet task-focus-title',item.text,()=>openTaskPanel(id)),remove);box.append(row);
 }
 if(pinned.length===3||!taskFocusPicking)return;
 const select=el('select');select.setAttribute('aria-label','Task to add to focus');select.append(option('Choose a task…',''));
 const recommended=new Set(suggestions.map(i=>i.id));
 for(const [label,tasks] of [['Overdue or due in the next 7 days',suggestions],['Other open tasks',active.filter(i=>!pinned.includes(i.id)&&!recommended.has(i.id))]]){
  if(!tasks.length)continue;
  const group=el('optgroup');group.label=label;group.append(...tasks.map(i=>option(i.text,i.id)));select.append(group);
 }
 if(select.options.length===1){if(!pinned.length)box.hidden=true;return;}
 const add=btn('secondary small-action','Add to focus',()=>{if(!select.value)return;store('task-focus-ids',[...pinned,select.value].join(','));taskFocusPicking=false;renderTaskFocus(today,archived);});
 add.disabled=true;select.onchange=()=>{add.disabled=!select.value;};
 const controls=el('div','task-focus-row');controls.append(select,add);box.append(controls);
}
// The debounce keeps one render per pause in typing.
$('task-search').oninput=()=>{clearTimeout(taskSearchTimer);taskSearchTimer=setTimeout(()=>{store('task-search',$('task-search').value);renderTasks();},200);};
function renderManagerControls(){
 if(managerSelf&&!(state.people||[]).some(p=>p.id===managerSelf)){managerSelf='';store('manager-self','');}
 const controls=$('manager-controls');controls.replaceChildren();const person=el('select');person.setAttribute('aria-label','This is me');person.append(option('Choose who you are',''),...(state.people||[]).map(p=>option(p.name,p.id)));person.value=managerSelf;
 person.onchange=()=>{managerSelf=person.value;store('manager-self',managerSelf);renderTasks();};const label=el('label','hint manager-identity','This is me');label.append(person);label.hidden=managerView==='inbox';const identity=el('details','manager-identity-details');identity.hidden=label.hidden;identity.append(el('summary','',managerSelf?(state.people||[]).find(p=>p.id===managerSelf)?.name||'My profile':'Choose my profile'),label);const tools=$('work-tools');tools.hidden=itemKind!=='task';
 const views=el('div','manager-views');views.setAttribute('role','group');views.setAttribute('aria-label','Task views');
 for(const [key,title] of [['inbox','Inbox'],['mine','My tasks'],['delegated','Delegated'],['followup','Follow-up'],['review','Review'],['all','All tasks']]){const button=btn('manager-view-button'+(managerView===key?' selected':''),title);button.setAttribute('aria-pressed',String(managerView===key));button.onclick=()=>{managerView=key;store('manager-view',key);renderTasks();};views.append(button);}controls.append(views);
 // The search box is static HTML, so a background refresh cannot destroy the field someone is typing in (2026-12-07).
 const search=$('task-search');if(search.value!==(stored('task-search')||''))search.value=stored('task-search')||'';
 // Search and the profile sit at the right of the section tabs (approved 2026-11-19); the views and the status share one row.
 $('work-identity').replaceChildren(identity);
 const prompt=$('self-prompt'),ask=itemKind==='task'?selfPrompt(renderTasks):null;prompt.replaceChildren(...(ask?[ask]:[]));prompt.hidden=!ask;
 const filters=$('manager-person-filters');filters.replaceChildren();filters.hidden=itemKind!=='task';
 if(managerView!=='inbox'){
  const field=el('select'),box=el('label','filter-field');field.setAttribute('aria-label','Task state filter');field.append(option('All',''),...Object.entries(AtlantaTasks.STATES).map(([key,label])=>option(label,key)));field.value=taskWorkflow;field.onchange=()=>{taskWorkflow=field.value;store('tasks-workflow',taskWorkflow);if(taskWorkflow){statusFilter.task=taskWorkflow==='done'?'done':taskWorkflow==='cancelled'?'all':'open';store('tasks-status',statusFilter.task);}renderTasks();};box.append(el('span','','State:'),field);filters.append(box);
 }
}

// The less used filters open on request (2026-12-17). An active one always shows as a chip that removes it.
let taskFiltersOpen=stored('task-filters-open')==='1';
function renderFilterChips(hidden,active){
 const toggle=$('task-filters-toggle'),chips=$('task-filter-chips'),panel=$('manager-all-filters');toggle.hidden=hidden;panel.open=taskFiltersOpen&&!hidden;
 toggle.textContent='Filters'+(active.length?' · '+active.length:'');toggle.setAttribute('aria-expanded',String(panel.open));toggle.classList.toggle('selected',panel.open);
 chips.replaceChildren(...active.map(([,label,clear])=>{const chip=btn('quiet filter-chip',label+' ×',()=>{clear();renderTasks();});chip.setAttribute('aria-label','Remove the filter '+label);return chip;}));chips.hidden=hidden||!active.length;
}
$('task-filters-toggle').onclick=()=>{taskFiltersOpen=!taskFiltersOpen;store('task-filters-open',taskFiltersOpen?'1':'');$('manager-all-filters').open=taskFiltersOpen;const toggle=$('task-filters-toggle');toggle.setAttribute('aria-expanded',String(taskFiltersOpen));toggle.classList.toggle('selected',taskFiltersOpen);};

async function sendBulkTasks(body){
 if(bulkSaving)return;bulkSaving=true;
 try{
  await withEditorSave($('task-bulk-bar'),async()=>{try{await api('/api/items/bulk',body);}catch(e){if(e.status>=400&&e.status<500){bulkPending=null;taskSelection.clear();}
   // A question that the person cancelled sent nothing (2026-12-16): no uncertain result, the selection stays.
   if(e.cancelled)bulkPending=null;throw e;}});
  taskSelection.clear();bulkPending=null;toast(AtlantaUX.count(body.items.length,'task')+' updated on this Mac');
 }finally{bulkSaving=false;renderBulkTasks();}
 await refreshAfterItemChange();
}
// One compact task view; selection starts on request.
let taskSelecting=false,bulkDefault='';
// Overdue triage (2026-11-23): most open tasks were overdue and could only be moved one by one. Select overdue picks
// the overdue tasks on this list and opens Set due date with quick dates; the person still confirms the change.
function overdueRows(today=AtlantaUX.iso(new Date())){return taskVisibleRows.filter(t=>t.acceptance_state!=='proposed'&&!t.dismissed&&t.status==='open'&&t.workflow_state!=='cancelled'&&t.due_date&&t.due_date<today);}
function selectOverdue(){taskSelecting=true;taskSelection.clear();for(const item of overdueRows().slice(0,100))taskSelection.set(item.id,{id:item.id,revision:item.revision});bulkDefault='due_date';overdueTriage=true;renderTasks();}
// An overdue task needs a next step, not only a later date (2026-11-25): log progress, wait for a reply until a
// check date, or agree a new due date. History keeps the old due date.
let overdueTriage=false;
const OVERDUE_STEPS=[['update_note','Log progress'],['waiting','Waiting for a reply'],['due_date','Agree a new due date']];
function quickDates(now=new Date()){const day=n=>{const d=new Date(now);d.setDate(d.getDate()+n);return AtlantaUX.iso(d);};const monday=((8-now.getDay())%7)||7;return [['Tomorrow',day(1)],['Next Monday',day(monday)],['In a week',day(7)],['In two weeks',day(14)]];}
// The confirmation of Move to project (2026-12-15) says what the move removes, counted from the selected tasks.
function moveQuestion(impact,name){
 const n=impact.total,count=AtlantaUX.count;
 const lines=[name?'Move '+count(n,'task')+' to '+name+'?':'Remove the project from '+count(n,'task')+'?',''];
 if(impact.moving)lines.push('• '+(name?count(impact.moving,'task')+' get the project '+name+'.':count(impact.moving,'task')+' show No project.'));
 if(impact.already)lines.push('• '+count(impact.already,'task')+(name?' already '+(impact.already===1?'belongs':'belong')+' only to '+name+'.':' already have no project.'));
 if(impact.milestone)lines.push('• '+count(impact.milestone,'task')+(impact.milestone===1?' loses its milestone.':' lose their milestone.'));
 if(impact.others)lines.push('• '+count(impact.others,'task')+' '+(impact.others===1?'belongs':'belong')+' to more than one project. '+(name?'Only '+name+' stays.':'All projects are removed.'));
 lines.push('','IDs, history, meetings and sources stay.');
 return {text:lines.join('\n'),ok:name?'Move '+count(n,'task'):'Remove project'};
}
function renderBulkTasks(){
 const box=$('task-bulk-bar'),slot=$('task-select-slot');box.replaceChildren();slot.replaceChildren();box.hidden=itemKind!=='task'||managerView==='inbox'||(!taskVisibleRows.length&&!taskSelection.size&&!bulkPending);if(box.hidden)return;
 // The bulk tools appear with the selection (2026-12-17); until then one button stands beside the filters.
 if(!taskSelection.size&&!bulkPending){
  const start=btn('secondary small-action',taskSelecting?'Done selecting':'Select');start.setAttribute('aria-pressed',String(taskSelecting));start.title='Select tasks to change several at once';start.onclick=()=>{taskSelecting=!taskSelecting;renderTasks();};slot.append(start);
  if(!taskSelecting){box.hidden=true;return;}
  const late=overdueRows().length;if(late)box.append(btn('secondary small-action overdue-select','Select overdue · '+late,selectOverdue,'Select the overdue tasks on this list and move their due date'));
 }
 const count=bulkPending?.items.length||taskSelection.size,choose=el('button','secondary small-action','Select shown tasks'),clear=el('button','secondary small-action','Clear selection');choose.type=clear.type='button';
 choose.onclick=()=>{for(const item of taskVisibleRows.filter(i=>i.acceptance_state!=='proposed'&&!i.dismissed).slice(0,100))taskSelection.set(item.id,{id:item.id,revision:item.revision});renderTasks();};clear.onclick=()=>{taskSelection.clear();bulkPending=null;overdueTriage=false;renderTasks();};
 box.append(choose);const late=taskSelection.size?overdueRows().length:0;if(late&&!bulkPending)box.append(btn('secondary small-action overdue-select','Select overdue · '+late,selectOverdue));
 box.append(el('strong','',count+' selected'));if(!count)return;box.append(clear);
 if(bulkPending){choose.disabled=true;const retry=actionBtn('secondary','Retry the same update',()=>sendBulkTasks(bulkPending));box.append(el('p','notice','The previous result is uncertain. Retry the exact approved update, or clear the selection and inspect the list.'),retry);return;}
 const action=el('select');action.setAttribute('aria-label','Bulk field');action.append(option('Change state','workflow_state'),option('Change owner','owner_person_id'),option('Add to project','add_project_ids'),option('Move to project','project_ids'),option('Set start date','start_date'),option('Set due date','due_date'),option('Set next follow-up','follow_up_date'),option('Waiting → next check','waiting'),option('Add progress note','update_note'));
 const input=el('span'),apply=el('button','secondary','Apply to '+AtlantaUX.count(count,'selected task')),note=el('span','hint','Only the selected tasks on this list. Saved locally; nothing is sent.');apply.type='button';let value;
 function editor(){input.replaceChildren();if(action.value==='workflow_state'){value=el('select');value.append(...Object.entries(AtlantaTasks.STATES).map(([key,label])=>option(label,key)));}
 else if(action.value==='owner_person_id'){value=el('select');
  // No owner takes everybody off (2026-12-17). Only a shared task can pass to the next person, so that choice needs one.
  const shared=(itemsData?.items||[]).filter(t=>taskSelection.has(t.id)&&(t.assignee_person_ids||[]).length>1).length;
  value.append(option(shared?'No owner · remove everyone':'No owner',''));if(shared)value.append(option('Remove the owner · the next person takes over ('+shared+' shared)','__next__'));value.append(...personOptions());}
 // Move to project (2026-12-15): active projects only; "No project" clears the choice. The server drops a milestone of another project.
 else if(action.value==='project_ids'){value=el('select');fillProjects(value,'','No project',[],{purpose:'work'});}
 // Add to project keeps the projects that each task has (2026-12-20); Move to project replaces them.
 else if(action.value==='add_project_ids'){value=el('select');value.append(...projectOptions({purpose:'work'}));}
 else if(action.value==='update_note'){value=el('input');value.type='text';value.maxLength=5000;value.placeholder='What changed?';}
 else{value=el('input');value.type='date';}value.setAttribute('aria-label','Bulk value');input.append(value);
  if(['start_date','due_date','waiting'].includes(action.value))for(const [label,day] of quickDates()){const quick=btn('quiet small-action quick-date',label,()=>{value.value=day;},date(day));input.append(quick);}}
 if(bulkDefault){action.value=bulkDefault;bulkDefault='';}
 action.onchange=()=>{editor();steps.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.step===action.value)));};editor();
 const steps=el('div','overdue-steps');steps.setAttribute('role','group');steps.setAttribute('aria-label','Next step for the overdue tasks');steps.hidden=!overdueTriage;
 for(const [key,label] of OVERDUE_STEPS){const step=btn('secondary small-action overdue-step',label,()=>{action.value=key;action.onchange();(value.focus||(()=>{})).call(value);});step.dataset.step=key;step.setAttribute('aria-pressed',String(action.value===key));steps.append(step);}
 apply.onclick=()=>perform(async()=>{
  if(bulkSaving||!validDates(box))return;
  bulkSaving=true;apply.disabled=true;try{
  if(action.value==='add_project_ids'&&!value.value)throw new Error('Choose a project');
  if(['waiting','update_note'].includes(action.value)&&!value.value.trim())throw new Error(action.value==='waiting'?'Choose the date of the next check':'Write the progress note');
  const changes=action.value==='waiting'?{workflow_state:'waiting',follow_up_date:value.value}:action.value==='update_note'?{update_note:value.value.trim()}:action.value==='project_ids'?{project_ids:value.value?[value.value]:[]}:action.value==='add_project_ids'?{add_project_ids:[value.value]}:{[action.value]:value.value||null};if(action.value==='owner_person_id'){if(!value.value){delete changes.owner_person_id;Object.assign(changes,{assignee_person_ids:[],owner:null});}else if(value.value==='__next__')Object.assign(changes,{owner_person_id:null,owner:null});}
  const body={items:[...taskSelection.values()],changes,request_id:bulkPending?.request_id||crypto.randomUUID().replaceAll('-','')};
  if(bulkPending&&JSON.stringify({...body,request_id:''})!==JSON.stringify({...bulkPending,request_id:''}))throw new Error('Previous result uncertain. Retry the same action, or clear the selection and check the list.');
  const summary=action.selectedOptions[0].textContent+': '+(value.tagName==='SELECT'?value.selectedOptions[0]?.textContent:action.value==='update_note'?'“'+value.value.trim()+'”':value.value?date(value.value):'Clear date');
  if(action.value==='project_ids'){const target=value.value||null,owners=new Map(projectList().flatMap(p=>(p.milestones||[]).map(m=>[m.id,p.id])));
   const question=moveQuestion(AtlantaTasks.moveImpact((itemsData?.items||[]).filter(t=>taskSelection.has(t.id)),target,id=>owners.get(id)||null),target?value.selectedOptions[0].textContent:'');
   if(!(await ask(question.text,{ok:question.ok,cancel:'Cancel'})))return;}
  else if(!(await ask(summary+' for '+body.items.length+' selected tasks?\n'+taskVisibleRows.filter(t=>taskSelection.has(t.id)).slice(0,6).map(t=>'• '+t.text).join('\n')+(body.items.length>6?'\n…':''),{ok:'Apply to '+body.items.length,cancel:'Cancel',danger:action.value==='workflow_state'&&value.value==='cancelled'})))return;
  bulkPending=body;bulkSaving=false;overdueTriage=false;await sendBulkTasks(body);
  }finally{bulkSaving=false;apply.disabled=false;}
 });
 const mail=btn('secondary','Send by email…');mail.type='button';mail.title='Compose one email for the selected tasks.';
 mail.onclick=()=>perform(()=>openTaskEmail([...taskSelection.keys()]));
 const group=btn('secondary','Add to main task…');group.onclick=()=>perform(()=>openTaskHierarchy({childIds:[...taskSelection.keys()]}));
 box.append(steps,group,action,input,apply,mail,note);
}
// Only the Tasks and Decisions tabs show task counts; the other tabs keep their own subtitle.
function taskSummary(text){if(['task','decision'].includes(workTab))$('tasks-summary').textContent=text;}
// A re-render replaces the node that had focus. The same control in the same row, or in the row that took its place, gets it back (2026-12-07).
const FOCUSABLE='button,summary,select,input,a[href],[tabindex]';
function captureFocus(){
 const active=document.activeElement;if(!active||active===document.body)return null;
 const row=active.closest?.('#task-list [data-item-id]');
 if(row){const rows=[...$('task-list').querySelectorAll('[data-item-id]')],index=[...row.querySelectorAll(FOCUSABLE)].indexOf(active);return index<0?null:{row:row.dataset.itemId,at:rows.indexOf(row),index};}
 const box=active.closest?.('#status-filter,#source-filter,#manager-controls,#task-bulk-bar,#task-focus');
 if(!box)return null;const index=[...box.querySelectorAll(FOCUSABLE)].indexOf(active);return index<0?null:{box:box.id,index};
}
function restoreFocus(spot){
 if(!spot)return;
 let box=null;
 if(spot.box)box=$(spot.box);
 else{const list=$('task-list'),rows=list?.querySelectorAll?[...list.querySelectorAll('[data-item-id]')]:[];box=rows.find(row=>row.dataset.itemId===spot.row)||rows[Math.min(spot.at,rows.length-1)];}
 const target=box?.querySelectorAll&&[...box.querySelectorAll(FOCUSABLE)][spot.index];
 if(target&&target!==document.activeElement)target.focus({preventScroll:true});
}
function renderTasks() {
 if(itemEditing||bulkSaving)return;
 const spot=captureFocus();
 const untitled=(itemsData.items||[]).filter(untitledTask).length;$('task-titles-open').hidden=!untitled;$('task-titles-open').textContent='Add titles · '+untitled;
 renderWorkGraph();renderManagerControls();$('manager-controls').hidden=itemKind!=='task';
 const today=state.task_summary?.today||new Date().toISOString().slice(0,10), meetings=itemsData.meetings, byId=Object.fromEntries(itemsData.items.map(item=>[item.id,item]));
 const project=$('work-project'), oldProject=project.value||stored('tasks-project')||'';
 project.replaceChildren(option('All',''),option('Unassigned','__none__'),...projectOptions());
 if([...project.options].some(o=>o.value===oldProject))project.value=oldProject;
 const inbox=itemKind==='task'&&managerView==='inbox';
 const archived=new Set((state.projects?.projects||[]).filter(p=>p.archived).map(p=>p.id));
 renderTaskFocus(today,archived);
 const inProject=item=>inbox||(project.value?project.value==='__none__'?!item.effective_project_ids?.length:item.effective_project_ids?.includes(project.value):AtlantaTasks.inActiveProjects(item,archived));
 const context={self:managerSelf,people:state.people||[],today,search:stored('task-search')||'',projects:state.projects?.projects||[]};
 const tasks=itemsData.items.filter(item=>item.kind==='task'&&inProject(item)&&AtlantaTasks.inView(item,managerView,{...context,proposalFilter})), decisions=itemsData.items.filter(item=>item.kind==='decision'&&inProject(item));
 const open=tasks.filter(t=>t.acceptance_state!=='proposed'&&t.workflow_state!=='cancelled'&&t.status==='open'&&!t.dismissed&&(!t.snoozed_until||t.snoozed_until<=today)), late=open.filter(t=>t.due_date&&t.due_date<today), pending=itemsData.pending.filter(entry=>!project.value||meetings[entry.meeting_id]?.project_id===project.value);
 const accepted=decisions.filter(d=>d.status==='accepted'&&!d.dismissed&&(!d.snoozed_until||d.snoozed_until<=today)).length;
 const noWork=!itemsData.items.length&&!itemsData.pending.length;
 taskSummary(noWork?'Your tasks and decisions from every meeting and source.':open.length+' open task'+(open.length===1?'':'s')+' · '+late.length+' overdue · '+accepted+' accepted decision'+(accepted===1?'':'s')+(pending.length?' · '+pending.length+' to review':''));
 if(itemKind==='task'&&managerView==='inbox'&&!noWork)taskSummary(state.settings?.meeting_task_ai?(meetingProposalListEl.children.length+tasks.length)+' from meetings · '+proposalListEl.children.length+' from sources':AtlantaUX.count(proposalListEl.children.length,'suggestion')+' from sources');
 for(const button of document.querySelectorAll('[data-kind]')) { const count=pending.filter(p=>p.kind===button.dataset.kind).length; button.textContent=(button.dataset.kind==='task'?'Tasks':'Decisions')+(count?' · '+count+' to review':''); }
 const review=pending.filter(entry=>entry.kind===itemKind); $('link-review').hidden=!review.length; $('link-review').replaceChildren();
 if(review.length) { $('link-review').append(el('h2','',review.length+' to review'),el('p','hint','These mentions have wording close to existing items (text similarity). Nothing is linked until you choose.')); for(const entry of review) $('link-review').append(linkCard(entry,meetings,byId)); }
 const noKindItems=!itemsData.items.some(item=>item.kind===itemKind);
 $('manager-all-filters').hidden=noKindItems||inbox;$('source-filter').hidden=noKindItems||inbox;$('status-filter').hidden=noKindItems||inbox;
 const filter=itemKind==='task'&&managerView==='inbox'?'all':statusFilter[itemKind];
 $('status-filter').replaceChildren(...STATUS_FILTERS[itemKind].map(([key,label])=>{const button=btn(key===filter?'selected':'',label);button.setAttribute('aria-pressed',String(key===filter));
  // Open and Overdue carry their counts as a mark next to the label.
  const count=itemKind==='task'?({open:open.length,overdue:late.length})[key]:undefined;if(count!==undefined){button.dataset.count=String(count);button.dataset.filter=key;}button.onclick=()=>{statusFilter[itemKind]=key;if(itemKind==='task'){store('tasks-status',key);taskWorkflow='';store('tasks-workflow','');}renderTasks();};return button;}));
 segmentedChoice($('source-filter'),[['','All sources'],['manual','Manual'],['meeting','Meetings'],['gmail','Gmail'],['agentmail','AgentMail'],['google_chat','Chat'],['github','GitHub']],sourceFilter,value=>{sourceFilter=value;store('tasks-source',value);renderTasks();});
 const sourceSelect=$('task-source-select');sourceSelect.replaceChildren(...[['','All'],['manual','Manual'],['meeting','Meetings'],['gmail','Gmail'],['agentmail','AgentMail'],['google_chat','Chat'],['github','GitHub']].map(([value,label])=>option(label,value)));sourceSelect.value=sourceFilter;sourceSelect.onchange=()=>{sourceFilter=sourceSelect.value;store('tasks-source',sourceFilter);renderTasks();};
 $('task-owner').hidden=itemKind!=='task';
 // The order of the task list (2026-12-15): Due date by default, or Start date. A preference, so Reset filters keeps it.
 const sort=$('task-sort');sort.value=stored('task-sort')==='start'?'start':'';$('task-sort-field').hidden=itemKind!=='task';sort.onchange=()=>{store('task-sort',sort.value);renderTasks();};
 const owner=$('task-owner').value||stored('tasks-owner')||'', owners=[...new Set(tasks.flatMap(taskPeopleNames))].sort((a,b)=>a.localeCompare(b));
 $('task-owner').replaceChildren(option('All',''),...owners.map(name=>option(name,name)),option('No owner','__none__'));
 $('task-owner').value=[...$('task-owner').options].some(o=>o.value===owner)?owner:'';
 // The newest meeting of a task, or its creation time: a manual task sorts with recent work, not last.
 const latest=item=>[...item.links.map(link=>meetings[link.meeting_id]?.date||''),(item.created||'').slice(0,10)].sort().at(-1)||'';
 let rows;
 const personal=item=>filter==='snoozed'?!!item.snoozed_until&&item.snoozed_until>today&&!item.dismissed:filter==='dismissed'?!!item.dismissed:filter==='all'||!item.dismissed&&(!item.snoozed_until||item.snoozed_until<=today);
 if(itemKind==='task') rows=tasks.filter(personal).filter(t=>['all','snoozed','dismissed'].includes(filter)||(filter==='done'?t.status==='done':t.status==='open'&&(filter==='open'&&t.workflow_state!=='cancelled'||t.workflow_state!=='cancelled'&&t.due_date&&t.due_date<today)))
  .filter(t=>inbox||!$('task-owner').value||($('task-owner').value==='__none__'?!t.owner:taskPeopleNames(t).includes($('task-owner').value)))
  .sort((a,b)=>(a.status===b.status?0:a.status==='open'?-1:1)||(sort.value==='start'?AtlantaTasks.byStart(a,b):(a.due_date||'9999').localeCompare(b.due_date||'9999'))||latest(b).localeCompare(latest(a)));
 else rows=decisions.filter(personal).filter(d=>['all','snoozed','dismissed'].includes(filter)||(filter==='current'?d.status==='accepted':d.status===filter)).sort((a,b)=>latest(b).localeCompare(latest(a)));
 if(itemKind==='task'&&managerView==='mine'&&!managerSelf)taskSummary('Choose “This is me” to show your responsibilities.');
 if(sourceFilter&&!inbox)rows=rows.filter(item=>itemProviders(item).has(sourceFilter));
 if(itemKind==='task'&&!inbox)rows=rows.filter(item=>!taskWorkflow||AtlantaTasks.workflow(item)===taskWorkflow);
 const activeFilters=[sourceFilter&&SOURCES[sourceFilter]?.[0],project.value&&project.selectedOptions[0]?.textContent,$('task-owner').value&&'Owner: '+$('task-owner').selectedOptions[0]?.textContent,itemKind==='task'&&taskWorkflow&&AtlantaTasks.STATES[taskWorkflow],filter!==(itemKind==='task'?'open':'current')&&filter].filter(Boolean);$('manager-filter-summary').textContent='Filters'+(activeFilters.length?' · '+activeFilters.join(' · '):'');
 renderFilterChips(noKindItems||inbox,[[sourceFilter,'Source: '+(SOURCES[sourceFilter]?.[0]||'Manual'),()=>{sourceFilter='';store('tasks-source','');}],[itemKind==='task'&&taskWorkflow,'State: '+AtlantaTasks.STATES[taskWorkflow],()=>{taskWorkflow='';store('tasks-workflow','');}],[project.value,'Project: '+project.selectedOptions[0]?.textContent,()=>{project.value='';store('tasks-project','');}],[itemKind==='task'&&$('task-owner').value,'Owner: '+$('task-owner').selectedOptions[0]?.textContent,()=>{$('task-owner').value='';store('tasks-owner','');}]].filter(([on])=>on));
 taskVisibleRows=itemKind==='task'&&!inbox?rows:[];taskSelection=AtlantaTasks.visibleSelection(taskSelection,taskVisibleRows);renderBulkTasks();
 if(itemKind==='task'&&!inbox&&!noWork){const active=rows.filter(t=>!t.dismissed&&t.acceptance_state!=='proposed'&&!['done','cancelled'].includes(AtlantaTasks.workflow(t))&&(!t.snoozed_until||t.snoozed_until<=today));const overdue=active.filter(t=>t.due_date&&t.due_date<today).length;taskSummary(rows.length+' shown · '+active.length+' open · '+overdue+' overdue');
  // Overdue work stands out in the header as its own red mark.
  if(overdue&&workTab==='task')$('tasks-summary').replaceChildren(rows.length+' shown · '+active.length+' open · ',el('span','summary-overdue',overdue+' overdue'));}
 $('task-list').replaceChildren();
 // The Inbox groups what waits for a decision in two queues: actions and matches from meetings first, then suggestions from connected sources.
 let rowTarget=$('task-list');
 if(inbox){
  const meetingCount=meetingProposalListEl.children.length+rows.length,sourceCount=proposalListEl.children.length,list=$('task-list');
  list.append(el('h2','','Inbox'),el('p','hint',state.settings?.meeting_task_ai?'Everything the AI proposed and waits for your decision. Accept, link or skip each one — nothing changes until you decide.':'Suggestions from Gmail, Google Chat and GitHub wait here for your decision. Accept, link or skip each one — nothing changes until you decide.'),proposalFiltersEl);
  if(meetingCount||sourceCount)list.append(el('p','hint','Keys: j and k move · a accept · s snooze · d dismiss · r restore'));
  if(meetingCount)list.append(el('h3','work-section','From meetings · '+meetingCount),meetingProposalListEl);
  rowTarget=el('div','task-rows');list.append(rowTarget);
  if(sourceCount)list.append(el('h3','work-section','From connected sources · '+sourceCount),proposalListEl);
  if(!meetingCount&&!sourceCount){const box=el('div','empty-content no-match');box.append(el('p','','Nothing to review for this filter.'),el('p','hint',state.settings?.meeting_task_ai?'New proposals arrive after each meeting and each source sync.':'New suggestions arrive after each source sync.'));if(proposalFilter!=='pending')box.append(actionBtn('secondary small-action','Show pending',()=>{proposalFilter='pending';renderTasks();}));list.append(box);}
 }

 if(!rows.length&&!inbox){if(noKindItems){const box=el('div','empty-work');box.append(el('h2','',itemKind==='task'?'No tasks yet':'No decisions yet'),el('p','',itemKind==='task'?'Add a task from your day, or collect actions from a meeting.':'Open a meeting and generate notes to review its decisions.'));if(itemKind!=='task'){const next=el('button','secondary','Open library');next.onclick=()=>perform(openConversations);box.append(next);}$('task-list').append(box);}else{
  // 0 results: the conditions that are active, and an action for each scope.
  const search=itemKind==='task'?stored('task-search')||'':'',view=itemKind==='task'&&managerView!=='all'?{inbox:'Inbox',mine:'My tasks',followup:'Follow-up'}[managerView]:'';
  const conditions=[view&&'View: '+view,...activeFilters,search&&'Search: “'+search+'”'].filter(Boolean),box=el('div','empty-content no-match');
  box.append(el('p','',itemKind==='task'?'No tasks match.':'No decisions match.'));
  if(conditions.length)box.append(el('p','hint','Active: '+conditions.join(' · ')));
  const actions=el('div','action-group'),filtered=!!view||activeFilters.length>0;
  if(filtered)actions.append(actionBtn('secondary small-action','Reset filters',()=>resetTaskFilters()));
  if(search)actions.append(actionBtn('secondary small-action','Clear search',()=>{store('task-search','');renderTasks();}));
  if(actions.childNodes.length)box.append(actions);$('task-list').append(box);
 }}
 if(itemKind==='task')rowTarget.append(...renderTaskTree(rows,today,{select:taskSelecting||taskSelection.size>0,showProject:!project.value}));else for(const item of rows)rowTarget.append(decisionRow(item,byId));markOpenTask();
 restoreFocus(spot);
}
// My Work shows one section at a time. Tasks and Decisions share one panel; each source loads when its tab opens.
// Sources are sidebar destinations of their own (2026-12-19); they keep their addresses (?view=work&tab=gmail), so every
// link, ⌘K entry and badge still opens them. A source page shows the source alone, without the My Work tabs.
const SOURCE_TABS=['gmail','chat','github','agentmail'],SOURCE_NAMES={gmail:'Gmail',chat:'Google Chat',github:'GitHub',agentmail:'AgentMail'};
function markSourceLinks(){const source=view==='tasks'&&SOURCE_TABS.includes(workTab)?workTab:'';
 for(const link of document.querySelectorAll('.source-link')){link.classList.toggle('current',link.dataset.source===source);if(link.dataset.source===source)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
 $('open-tasks').classList.toggle('current',view==='tasks'&&!source);if(source)$('open-tasks').removeAttribute('aria-current');else if(view==='tasks')$('open-tasks').setAttribute('aria-current','page');
 $('tasks').classList.toggle('source-mode',!!source);$('tasks-title').textContent=source?SOURCE_NAMES[source]:'My Work';}
const WORK_PANELS={task:'items-panel',decision:'items-panel',questions:'questions-panel',review:'review-queue-panel',gmail:'gmail-panel',chat:'chat-panel',github:'github-panel',agentmail:'agentmail-panel'};
let workTab='task';try{workTab=WORK_PANELS[localStorage.getItem('work-tab')]?localStorage.getItem('work-tab'):'task';}catch{}
// The Inbox is the Inbox view of the Tasks tab: everything that waits for a decision in one place.
let inboxOnPurpose=false;
function openTaskInbox(){managerView='inbox';store('manager-view','inbox');workTab='task';inboxOnPurpose=true;return $('open-tasks').onclick();}
function showWorkTab(tab){
 // Decisions are text in the meeting notes unless AI meeting items are on (2026-11-12); My Work then has no Decisions tab.
 const decisionsTab=$('work-tabs').querySelector('[data-work-tab=decision]');decisionsTab.hidden=!state?.settings?.meeting_task_ai;if(tab==='decision'&&decisionsTab.hidden)tab='task';
 // Sources are sidebar entries (2026-12-19); an old address with tab=sources opens the last source.
 if(tab==='sources')tab=stored('last-source-tab')||'gmail';if(['gmail','chat','github','agentmail'].includes(tab))store('last-source-tab',tab);
 if(tab!==workTab)readers.invalidate();workTab=tab;if(!SOURCE_TABS.includes(tab))store('last-work-tab',tab);syncRoute(true);markSourceLinks();try{localStorage.setItem('work-tab',tab);}catch{}
 for(const button of $('work-tabs').querySelectorAll('button')){const current=button.dataset.workTab===tab;button.classList.toggle('selected',current);button.setAttribute('aria-selected',String(current));}
 for(const id of new Set(Object.values(WORK_PANELS)))$(id).hidden=id!==WORK_PANELS[tab];
 for(const timer of [mailTimer,chatTimer,ghTimer,repoTimer])if(timer)clearTimeout(timer);mailTimer=chatTimer=ghTimer=repoTimer=null;
 if(tab==='task'||tab==='decision'){itemKind=tab;renderTasks();}
 else if(tab==='questions')renderTrackedQuestions();
 else if(tab==='review')perform(loadReviewQueue);
 else if(tab==='agentmail')perform(loadAgentMail);
 else if(tab==='gmail')perform(loadMail);else if(tab==='chat')perform(loadChat);else if(tab==='github')perform(async()=>{await loadGitHub();showGitHubSection(ghSection);});
 // The subtitle describes the tab that is shown; Tasks and Decisions set their own counts.
 const summaries={questions:()=>AtlantaUX.count((itemsData?.items||[]).filter(i=>i.kind==='question'&&questionOpen(i)&&!i.dismissed).length,'open tracked question')+((itemsData?.meeting_questions||[]).length?' · '+(itemsData.meeting_questions.length)+' from notes':''),
  review:()=>'Meetings that still wait for your review',agentmail:()=>'Incoming mail for Atlanta',gmail:()=>'Read-only sources on this Mac: Gmail, Chat and GitHub',chat:()=>'Read-only sources on this Mac: Gmail, Chat and GitHub',github:()=>'Read-only sources on this Mac: Gmail, Chat and GitHub'};
 if(summaries[tab])$('tasks-summary').textContent=summaries[tab]();
}
for(const button of document.querySelectorAll('#work-tabs button')) button.onclick=()=>showWorkTab(button.dataset.workTab);
// One queue for the whole library: each row opens the meeting at the step that resolves it.
async function loadReviewQueue(){
 const request=readers.start('review-queue'),data=await api('/api/review-queue');if(!readers.current(request))return;
 const count=$('review-queue-count');count.textContent=data.totals.meetings;count.hidden=!data.totals.meetings;
 if(view!=='tasks'||workTab!=='review')return;
 const box=$('review-queue');box.replaceChildren();
 if(!data.meetings.length){box.append(emptyNote('Nothing waits for review. A processed meeting appears here while it has open steps.'));return;}
 for(const row of data.meetings){
  const card=el('div','attention review-queue-row'),head=el('div','attention-head'),title=el('button','quiet review-queue-title',withDate(row.title,row.created));
  title.type='button';title.onclick=()=>row.repair?.length?openSettings('backup'):perform(()=>openMeeting(row.id));head.append(title);card.append(head);
  const add=(tone,text,label,run)=>{const line=el('div','attention-item '+tone),go=btn('secondary small-action',label);
   go.onclick=()=>perform(async()=>{await openMeeting(row.id);if(view==='detail'&&detail?.id===row.id)await run();});line.append(el('i'),el('span','',text),go);card.append(line);};
  if(row.repair?.length){const line=el('div','attention-item warn'),go=btn('secondary small-action','Open Backup settings');go.onclick=()=>openSettings('backup');line.append(el('i'),el('span','','Needs repair · '+row.repair.join(', ')+'. Original files are preserved.'),go);card.append(line);box.append(card);continue;}
  // Names change the transcript and new notes change the items, so a confirm comes last.
  if(row.speakers)add('warn','Name '+AtlantaUX.count(row.speakers,'speaker'),'Name speakers',async()=>{switchTab('transcript');$('speaker-review-container').open=true;$('speaker-review').scrollIntoView({block:'center'});});
  if(row.notes==='proposal')add('info','New AI notes are ready','Review changes',async()=>openReview());
  else if(row.notes)add('info','The transcript changed after the notes were made','Review update',async()=>{switchTab('transcript');$('primary-action').scrollIntoView({block:'center'});});
  if(row.items&&!row.review_blocked)add('warn',AtlantaUX.count(row.items,'item')+' to confirm or dismiss','Review items',async()=>switchTab('review'));
  else if(row.items){const line=el('div','attention-item info');line.append(el('i'),el('span','',AtlantaUX.count(row.items,'item')+' wait for review after the notes update'));card.append(line);}
  box.append(card);
 }
}
// Projects group meetings; a series groups the meetings that repeat, inside a project or for the team (2026-12-16).
let lastProjects='', prepareScope={project:'',series:'',type:''}, prepareData=null;
const projectList=()=>state?.projects?.projects||[];
const seriesOf=projectId=>(state?.projects?.series||[]).filter(series=>series.project_id===projectId);
const seriesById=id=>(state?.projects?.series||[]).find(series=>series.id===id);
// A team series has no project: its people work in several projects, and each meeting keeps its own project.
const isTeamSeries=id=>{const series=seriesById(id);return !!series&&!series.project_id;};
const teamSeries=()=>(state?.projects?.series||[]).filter(series=>!series.project_id);
// Meeting types: the purpose of a meeting adds sections to its notes and changes Prepare me.
const typeList=()=>state?.meeting_types||[];
const typeOf=id=>typeList().find(t=>t.id===id)||typeList()[0]||{id:'general',label:'General',description:'',task_title:'Tasks',export:'Meeting summary',sections:[]};
// A meeting with an own template uses its own copy of the template, even after the template changes.
function meetingType(d) {
 const template=d?.meeting_template; if(!template) return typeOf(d?.meeting_type);
 return {id:d.meeting_type,label:template.label,description:template.description||'',task_title:'Tasks',export:template.label+' summary',custom:true,
  sections:template.sections.map((s,i)=>({key:'custom_'+(i+1),title:s.title,attention:s.review?['Check {n} item in '+s.title,'Check {n} items in '+s.title]:null}))};
}
const seriesType=id=>(state?.projects?.series||[]).find(s=>s.id===id)?.type||'general';
function fillTypes(select,value,extra=[]) {
 const group=(label,types)=>{const box=el('optgroup');box.label=label;box.append(...types.map(t=>option(t.label,t.id)));return box;}, own=typeList().filter(t=>t.custom);
 select.replaceChildren(group('Built-in',typeList().filter(t=>!t.custom)),...(own.length?[group('Your templates',own)]:[]),...extra);
 select.value=[...select.options].some(o=>o.value===value)?value:'general';
}
// The sections of every type are note fields, so editing, review and saving treat them like the summary.
let lastTypes='';
function registerTypes() {
 for(const [key,title] of [...typeList().filter(t=>!t.custom).flatMap(t=>t.sections.map(s=>[s.key,s.title])),['custom_1','Section 1'],['custom_2','Section 2'],['custom_3','Section 3']])
  if(!(key in FIELD_TITLES)){FIELD_TITLES[key]=title;ITEM_FIELDS.push(key);NOTE_FIELDS.push(key);}
 const signature=JSON.stringify(typeList()); if(signature===lastTypes) return; lastTypes=signature;
 fillTypes($('record-type'),$('record-type').value||seriesType($('record-series').value)); if($('settings-dialog').open) renderTypeSettings();
}
// The sections of this meeting's type, and sections of an earlier type that still hold notes.
function typeSections(type,minutes) {
 const own=type.sections, other=[...typeList().filter(t=>!t.custom).flatMap(t=>t.sections),...['custom_1','custom_2','custom_3'].map(key=>({key,title:FIELD_TITLES[key]}))].filter(s=>!own.some(o=>o.key===s.key)&&(minutes[s.key]||[]).length);
 return [...own,...other.filter((s,i)=>other.findIndex(o=>o.key===s.key)===i)];
}
// New projects pick from muted colours that read on the dark surfaces; a saved project colour never changes (2026-11-16).
const PROJECT_PALETTE=['#79afff','#79c995','#d9c56f','#d97bac','#b69af5','#e6a36b','#64c7ba','#d98282','#929d96'];
function projectDot(project){const dot=el('span','project-dot');if(project?.color)dot.style.background=project.color;dot.title=project?.color?'Project color':'No project color';return dot;}
function fillProjects(select,value,none,extra=[],{purpose=null,day=null,keep=value}={}) { select.replaceChildren(option(none,''),...projectOptions({purpose,day,keep}),...extra); select.value=[...select.options].some(o=>o.value===value)?value:''; }
// Which projects take new work (2026-12-20), as app/projects.py decides: Planning and Active take tasks and conversations;
// On hold also takes meetings; a Completed or Cancelled project takes a meeting of its last day or earlier. The backend checks too.
const STAGE_ORDER=['active','planning','on_hold','completed','cancelled','archived'],STAGE_LABEL={active:'Active',planning:'Planning',on_hold:'On hold',completed:'Completed',cancelled:'Cancelled',archived:'Archived'};
function projectTakes(project,purpose,day){
 if(!project||project.archived)return false;const stage=project.lifecycle||'active';
 if(purpose==='work')return stage==='active'||stage==='planning';
 if(stage==='active'||stage==='planning'||stage==='on_hold')return true;
 return !!day&&!!project.lifecycle_at&&String(day).slice(0,10)<=project.lifecycle_at;
}
function projectStageOf(project){return project.archived?'archived':project.lifecycle||'active';}
// One project identity (2026-12-20): the short code where space is small, with the full name and the stage on hover;
// the name alone when a project has no short code. Lists show "CODE — Name". Every chip, list and selector uses these.
function projectShort(project){return project?.short_code||project?.name||'';}
function projectTitle(project){return project.name+(project.short_code?' ('+project.short_code+')':'')+' · '+STAGE_LABEL[projectStageOf(project)];}
function projectOptionText(project){return project.short_code?project.short_code+' — '+project.name:project.name;}
function projectLabel(project){const stage=projectStageOf(project);return projectOptionText(project)+(stage==='active'?'':' · '+STAGE_LABEL[stage]);}
// Three kinds of project list: an assignment ('work' or 'meeting') lists only the projects that take it; the current project
// of existing work stays as a marked option. A history filter (no purpose) lists every project, grouped by its stage.
function projectOptions({purpose=null,day=null,keep=null}={}){
 const rows=projectList().filter(p=>!purpose||projectTakes(p,purpose,day)||p.id===keep),groups=STAGE_ORDER.map(stage=>[stage,rows.filter(p=>projectStageOf(p)===stage)]).filter(([,list])=>list.length);
 const item=p=>{const node=option(purpose&&!projectTakes(p,purpose,day)?projectLabel(p)+' · current':projectLabel(p),p.id);return node;};
 if(groups.length<2)return rows.map(item);
 return groups.map(([stage,list])=>{const group=el('optgroup');group.label=STAGE_LABEL[stage];group.append(...list.map(item));return group;});
}
function fillSeries(select,projectId,value,none,extra=[]) { select.replaceChildren(option(none,''),...(projectId?seriesOf(projectId):[]).map(s=>option(s.name,s.id)),...teamSeries().map(s=>option(s.name+' · team',s.id)),...extra); select.value=[...select.options].some(o=>o.value===value)?value:''; select.disabled=select.options.length<2&&!projectId; }
function syncProjects() {
 registerTypes();
 const signature=JSON.stringify(state.projects); if(signature===lastProjects) return; lastProjects=signature;
 fillProjects($('project-filter'),$('project-filter').value,'All projects',projectList().length?[option('No project','__none__')]:[]); $('project-filter').hidden=!projectList().length;
 fillProjects($('record-project'),$('record-project').value,'No project',[],{purpose:'meeting',keep:null}); fillSeries($('record-series'),$('record-project').value,$('record-series').value,'No series');
 fillImportScope();syncRecordPrepare();
 if($('settings-dialog').open) renderProjectSettings();
 if(view==='detail'&&detail) renderScope(detail);
}
$('project-filter').onchange=()=>{lastLibrary='';renderLibrary();};
const syncRecordPrepare=()=>{$('record-prepare').disabled=!$('record-project').value&&!$('record-series').value;};
// A team series stays when the project changes: it does not depend on the project.
$('record-project').onchange=()=>{const team=isTeamSeries($('record-series').value)?$('record-series').value:'';fillSeries($('record-series'),$('record-project').value,team,'No series');syncRecordPrepare();if(!team)$('record-type').value=seriesType('');renderRecordMore();};
// A daily goes to the team series by itself when there is one clear choice; the person can still choose No series.
function pickTeamDaily(form){
 if($(form+'-type').value!=='daily'||$(form+'-project').value||$(form+'-series').value)return false;
 const rows=teamSeries().filter(s=>s.type==='daily'),series=rows.find(s=>s.id===stored('daily-series'))||(rows.length===1?rows[0]:null);if(series)$(form+'-series').value=series.id;return !!series;
}
$('record-type').onchange=()=>{if(pickTeamDaily('record')){syncRecordPrepare();renderRecordMore();}};
// Import has the same three choices (2026-12-17), so the first notes of an imported daily have the format of a daily.
$('import-type').onchange=()=>pickTeamDaily('import');
$('import-project').onchange=()=>{const team=isTeamSeries($('import-series').value)?$('import-series').value:'';fillSeries($('import-series'),$('import-project').value,team,'No series');if(!team)$('import-type').value=seriesType('');};
$('import-series').onchange=()=>{$('import-type').value=seriesType($('import-series').value);};
function fillImportScope({project=$('import-project').value,series=$('import-series').value,type=$('import-type').value}={}){
 fillTypes($('import-type'),type||'general');fillProjects($('import-project'),project,'No project',[],{purpose:'meeting',keep:null});fillSeries($('import-series'),$('import-project').value,series,'No series');
}
const importScope=()=>({project_id:$('import-project').value||null,series_id:$('import-series').value||null,meeting_type:$('import-type').value||null});
// A series brings its default type; the person can still choose another one for this meeting.
$('record-series').onchange=()=>{$('record-type').value=seriesType($('record-series').value);syncRecordPrepare();renderRecordMore();};
$('record-prepare').onclick=()=>perform(()=>openPrepare($('record-project').value,$('record-series').value,$('record-type').value));
function renderScope(d) {
 const box=$('detail-scope'), project=projectList().find(p=>p.id===d.project_id), series=seriesById(d.series_id); box.replaceChildren();
 const edit=el('button','quiet scope-chip'); if(project?.color)edit.append(projectDot(project)); if(project)edit.append(document.createTextNode('Project: '+project.name+(series?' · '+series.name:'')+' '),icon('edit'));else if(series)edit.append(document.createTextNode('Series: '+series.name+' '),icon('edit'));else edit.append(document.createTextNode('＋ Add to a project')); edit.type='button'; edit.title='Project and series of this meeting'; edit.onclick=()=>openScopeDialog(d); box.append(edit);
 const type=el('select','scope-chip scope-type'); type.setAttribute('aria-label','Meeting type'); type.title='Meeting type · changes the notes sections and Prepare me'; fillTypes(type,d.meeting_type||'general',d.meeting_template&&!typeList().some(t=>t.id===d.meeting_type)?[option(d.meeting_template.label+' · deleted template',d.meeting_type)]:[]);
 type.onchange=()=>perform(async()=>{
  const value=type.value,previous=d.meeting_type||'general',label=typeOf(value).label;
  const setType=async kind=>{const saved=await api('/api/meetings/'+d.id+'/type',{meeting_type:kind});if(detail?.id!==d.id)return;detail=saved;lastFingerprint=JSON.stringify(detail);renderDetail();};
  // Saved notes stay; new notes for the type become a proposal that the person reviews. The question comes before the change.
  let notes=false;
  if(d.minutes&&!['starting','recording','paused','stopping','processing'].includes(d.status)){
   const answer=await ask('Change the meeting type to "'+label+'"?\n\nYour saved notes stay as they are. New notes for this type are a proposal: you review each change before it is applied.',{ok:'Change and make new notes',extra:'Change type only'});
   if(!answer){type.value=previous;return;}
   notes=answer===true;
  }
  try{await setType(value);}catch(e){type.value=previous;throw e;}
  if(notes){
   if(state.settings.summarizer==='none'){toast('Meeting type saved. Choose a notes provider to make new notes.');openSettings('notes');return;}
   await api('/api/meetings/'+d.id+'/process',{action:'summarize'});await openMeeting(d.id,true);toast('Meeting type saved · new notes are being made');
  } else undoToast('Meeting type: '+label,()=>perform(async()=>{await setType(previous);toast('Undone');}));});
 const typeLabel=el('label','scope-type-label','Type');typeLabel.append(type);box.append(typeLabel);
 const instructions=btn('quiet scope-chip','AI instructions');instructions.onclick=()=>{promptRequestedScope='meeting:'+d.id;openSettings('prompts');};$('detail-secondary-actions').replaceChildren(instructions);
 if(project||isTeamSeries(d.series_id)){const prepare=actionBtn('quiet','Prepare the next meeting',()=>openPrepare(d.project_id,d.series_id||''));$('detail-secondary-actions').append(prepare);}
}
function syncScopeSeries(value) {
 const project=$('scope-project').value; $('scope-project-name').hidden=project!=='__new__';
 fillSeries($('scope-series'),project==='__new__'?null:project,value,'No series',[option(project?'New series…':'New team series…','__new__')]);
 $('scope-series-name').hidden=$('scope-series').value!=='__new__';
}
function openScopeDialog(d) {
 clearError(); fillProjects($('scope-project'),d.project_id,'No project',[option('New project…','__new__')],{purpose:'meeting',day:d.started_at||d.created});$('scope-project-history').hidden=!projectList().some(p=>p.id!==d.project_id&&!projectTakes(p,'meeting')&&projectTakes(p,'meeting',d.started_at||d.created)); syncScopeSeries(d.series_id);
 $('scope-project-name').value=''; $('scope-series-name').value=''; $('scope-dialog').showModal();
}
$('scope-project').onchange=()=>{syncScopeSeries(isTeamSeries($('scope-series').value)?$('scope-series').value:'');if($('scope-project').value==='__new__')$('scope-project-name').focus();};
$('scope-series').onchange=()=>{$('scope-series-name').hidden=$('scope-series').value!=='__new__';if(!$('scope-series-name').hidden)$('scope-series-name').focus();};
$('scope-close').onclick=()=>$('scope-dialog').close();
$('scope-form').onsubmit=event=>{event.preventDefault();return perform(async()=>{
 const projectValue=$('scope-project').value, seriesValue=$('scope-series').value;
 const project=!projectValue?null:projectValue==='__new__'?{name:$('scope-project-name').value}:{id:projectValue};
 const series=!seriesValue?null:seriesValue==='__new__'?{name:$('scope-series-name').value}:{id:seriesValue};
 detail=await api('/api/meetings/'+selected+'/scope',{project,series}); lastFingerprint=JSON.stringify(detail);
 state=await api('/api/state'); $('scope-dialog').close(); renderState(); renderDetail(); lastLibrary=''; renderLibrary(); toast('Saved');});};
// Settings → Meeting types: the built-in types, read-only, and your own templates.
function renderTypeSettings(){
 const select=$('type-prompt-select'),wanted=select.value||'general';
 select.replaceChildren(...typeList().map(type=>option(type.label+(type.custom?' · custom':''),type.id)));select.value=typeList().some(t=>t.id===wanted)?wanted:'general';
 if(!typePromptDirty())perform(loadTypePrompt);
}
let templateEditing=null;
function openTemplate(template) {
 templateEditing=template||null; $('template-error').hidden=true; $('template-title').textContent=template?template.label:'New template';
 $('template-label').value=template?.label||''; $('template-description').value=template?.description||''; $('template-delete').hidden=!template;
 $('template-prepare').replaceChildren(...typeList().filter(t=>!t.custom).map(t=>option(t.label,t.id))); $('template-prepare').value=template?.prepare||'general';
 const sections=template?.sections||[];
 $('template-sections').replaceChildren(...[0,1,2].map(i=>{const box=el('fieldset','template-section'),s=sections[i]||{};box.append(el('legend','','Section '+(i+1)+(i?' (optional)':'')));
  const title=el('input');title.className='template-section-title';title.maxLength=60;title.placeholder=['For example Options','For example Trade-offs','For example Follow-ups'][i];title.value=s.title||'';title.setAttribute('aria-label','Title of section '+(i+1));
  const instruction=el('input');instruction.className='template-section-instruction';instruction.maxLength=300;instruction.placeholder='What the AI writes here, for example: the options that were compared';instruction.value=s.instruction||'';instruction.setAttribute('aria-label','Instruction for section '+(i+1));
  const review=el('label','checkbox'),box2=el('input');box2.type='checkbox';box2.className='template-section-review';box2.checked=!!s.review;review.append(box2,document.createTextNode(' Ask me to check these items after the meeting'));
  box.append(title,instruction,review);return box;}));
 if(!$('template-dialog').open)$('template-dialog').showModal(); $('template-label').focus();
}
$('add-template').onclick=()=>openTemplate(null);
$('template-close').onclick=()=>$('template-dialog').close();
$('template-form').onsubmit=event=>{event.preventDefault();return perform(async()=>{
 const sections=[...$('template-sections').querySelectorAll('.template-section')].map(box=>({title:box.querySelector('.template-section-title').value.trim(),instruction:box.querySelector('.template-section-instruction').value.trim(),review:box.querySelector('.template-section-review').checked})).filter(s=>s.title||s.instruction);
 try{const result=await api('/api/templates/save',{id:templateEditing?.id,revision:templateEditing?.revision,label:$('template-label').value,description:$('template-description').value,prepare:$('template-prepare').value,sections});
  state.meeting_types=result.meeting_types;registerTypes();renderTypeSettings();$('template-dialog').close();toast('Saved '+result.template.label);}
 catch(e){showError($('template-error'),e.message);}});};
$('template-delete').onclick=()=>perform(async()=>{if(!templateEditing||!(await ask('Delete the template "'+templateEditing.label+'"?\n\nSaved meetings keep their notes and their copy of the template. Series that use it become General.',{ok:'Delete',danger:true})))return;
 const result=await api('/api/templates/delete',{id:templateEditing.id,revision:templateEditing.revision});state.meeting_types=result.meeting_types;state.projects=result.projects;lastProjects='';registerTypes();syncProjects();renderTypeSettings();$('template-dialog').close();toast('Template deleted');});
// The meetings, the type and the agenda stay; only the link between the series and the project goes away.
async function makeTeamSeries(series,done){
 if(!(await ask('Make "'+series.name+'" a team series?\n\nIt then belongs to no project, for people who work in several projects. Its meetings and tasks do not change.',{ok:'Make team series'})))return;
 state.projects=(await api('/api/projects/change',{kind:'series',id:series.id,action:'team'})).projects;lastProjects='';syncProjects();toast('"'+series.name+'" is a team series');await done();
}
function renderProjectSettings() {
 const list=$('project-list'); list.replaceChildren();
 if(!projectList().length) list.append(emptyNote('No projects yet. Choose ＋ New project.'));
 const row=(kind,entry)=>{const line=el('div','scope-entry '+kind),rename=el('button','quiet','Rename'),remove=el('button','quiet danger-text','Delete');rename.type=remove.type='button';
  line.append(el(kind==='projects'?'strong':'span','',entry.name),rename,remove);
  const change=async body=>{state.projects=(await api('/api/projects/change',Object.assign({kind,id:entry.id},body))).projects;lastProjects='';syncProjects();renderProjectSettings();};
  if(kind==='series'){const type=el('select');type.setAttribute('aria-label','Default meeting type of '+entry.name);type.title='New meetings of this series start with this type';fillTypes(type,entry.type||'general');
   type.onchange=()=>perform(async()=>{const previous=entry.type||'general';await change({action:'type',name:type.value});undoToast('New meetings of "'+entry.name+'" start as '+typeOf(type.value).label,()=>perform(async()=>{await change({action:'type',name:previous});toast('Undone');}));});line.insertBefore(type,rename);
   if(entry.project_id){const team=btn('quiet','Make team series',()=>perform(()=>makeTeamSeries(entry,renderProjectSettings)));team.title='The series no longer belongs to one project';line.insertBefore(team,rename);}}
  rename.onclick=()=>perform(async()=>{const name=await ask('New name',{value:entry.name,ok:'Rename'});if(name?.trim()&&name.trim()!==entry.name)await change({action:'rename',name});});
  remove.onclick=()=>perform(async()=>{if(await ask('Delete "'+entry.name+'"?\n\nMeetings stay; they only leave this group.',{ok:'Delete',danger:true}))await change({action:'delete'});});
  return line;};
 // A directory of the projects (2026-12-20): Projects edits and manages a project, so each one opens there. Series stay here.
 const projectRow=project=>{const line=el('div','scope-entry projects'),open=btn('quiet','Open in Projects',()=>perform(async()=>{if(!(await leaveEdits()))return;const select=$('workspace-project');if(![...select.options].some(o=>o.value===project.id))select.append(option(project.name,project.id));select.value=project.id;workspaceSection='overview';await $('open-projects').onclick();}));
  open.setAttribute('aria-label','Open '+project.name+' in Projects');line.append(projectDot(project),el('strong','',project.name),...(project.short_code?[el('span','project-code',project.short_code)]:[]),el('span','hint',STAGE_LABEL[projectStageOf(project)]),open);return line;};
 for(const project of projectList()) { const box=el('div','project-entry'); box.append(projectRow(project),...seriesOf(project.id).map(series=>row('series',series))); list.append(box); }
 if(teamSeries().length){const box=el('div','project-entry team-series');box.append(el('strong','','Team series'),el('p','hint','Recurring meetings of people who work in several projects.'),...teamSeries().map(series=>row('series',series)));list.append(box);}
}
function sourceListen(source){return source?.meeting_id&&source.timestamp?listenButton(source.meeting_id,source.start??stampSeconds(source.timestamp),{label:'',until:source.end,className:'chip-listen'}):'';}
function sourceChip(source) {
 const chip=btn('meeting-chip');chip.append(icon('jump'),document.createTextNode(withDate(source.meeting_title,source.meeting_date)+(source.timestamp?' · '+source.timestamp:''))); chip.title='Open the meeting at this moment';
 chip.onclick=()=>perform(async()=>{await openMeeting(source.meeting_id);if(source.timestamp&&detail.transcript.length)showMoment(source.timestamp);else switchTab('outcomes');});
 return chip;
}
// The project of the newest meeting that has one. Without such a meeting, the person chooses.
function latestMeetingProject(){
 const known=new Set(projectList().filter(p=>!p.archived).map(p=>p.id));
 return [...(state?.meetings||[])].filter(m=>known.has(m.project_id)).sort((a,b)=>String(b.started_at||b.created).localeCompare(String(a.started_at||a.created)))[0]?.project_id||'';
}
async function openPrepare(projectId,seriesId,kind) {
 if(!(await leaveEdits())) return; dirtyTranscript=dirtyNotes=false; selected=null; show('prepare');
 const wanted=seriesId||(projectId?'':prepareScope.series);
 prepareScope=isTeamSeries(wanted)?{project:'',series:wanted,type:kind||''}:{project:projectId||prepareScope.project||latestMeetingProject(),series:projectId?seriesId||'':prepareScope.series,type:kind||''};
 renderLibrary(); await loadPrepare();
}
async function loadPrepare() {
 const request=readers.start('prepare');syncRoute(true);
 fillProjects($('prepare-project'),prepareScope.project,isTeamSeries(prepareScope.series)?'All projects':'Choose a project'); fillSeries($('prepare-series'),prepareScope.project,prepareScope.series,prepareScope.project?'All meetings of the project':'Choose a series');
 $('prepare-scope-card').hidden=false;$('prepare-empty').hidden=!!projectList().length||!!teamSeries().length; $('prepare-content').hidden=true;$('daily-before').hidden=true;
 $('prepare-title').textContent=prepareScope.type==='daily'?'Before the daily':'Prepare me';
 if(!prepareScope.project&&!prepareScope.series){$('prepare-summary').textContent='Choose a project or a series.';if(prepareScope.type==='daily'){$('daily-before').hidden=false;renderDailyBefore({project_id:null});}return;}
 const query=prepareScope.series?{series:prepareScope.series}:{project:prepareScope.project};if(prepareScope.type)query.type=prepareScope.type;
 // The tasks of Prepare me use the My Work card, so they need the full work items.
 const [fresh,items]=await Promise.all([api('/api/prepare?'+new URLSearchParams(query)),api('/api/items?light=1')]);if(!readers.current(request)||view!=='prepare')return;prepareData=fresh;itemsData=items;
 const picker=$('prepare-type');picker.replaceChildren(option('Choose the upcoming meeting type…',''),...(state.meeting_types||[]).map(t=>option(t.label,t.id)));picker.value=prepareData.requires_type?'':prepareScope.type||prepareData.meeting_type;
 if(prepareData.requires_type){$('prepare-summary').textContent='This project contains different meeting types. Choose the upcoming meeting before preparing its agenda.';return;}
 renderPrepare(prepareData);
}
$('prepare-project').onchange=()=>{prepareScope={project:$('prepare-project').value,series:'',type:prepareScope.type==='daily'?'daily':''};perform(loadPrepare);};
$('prepare-series').onchange=()=>{prepareScope.series=$('prepare-series').value;if(isTeamSeries(prepareScope.series))prepareScope.project='';prepareScope.type='';perform(loadPrepare);};
$('open-prepare').onclick=()=>perform(()=>openPrepare());
$('prepare-next-meeting').onclick=()=>{prepareScope.type=$('prepare-type').value||prepareData?.meeting_type||'';$('new-meeting').click();};
$('copy-agenda').onclick=()=>perform(async()=>{await navigator.clipboard.writeText(prepareData.markdown);toast('Agenda copied · paste it into the invitation or a chat');});
// The daily's context is shared by preparation and the saved meeting review.
function dailyOpen(project='',series=''){
 const saved=(state.projects?.series||[]).find(row=>row.id===stored('daily-series')&&row.type==='daily'&&!projectList().find(p=>p.id===row.project_id)?.archived);
 if(!project&&!series&&saved){project=saved.project_id;series=saved.id;}
 if(!project&&!series){const first=teamSeries().find(row=>row.type==='daily')||(state.projects?.series||[]).find(row=>row.type==='daily'&&projectList().some(p=>p.id===row.project_id&&!p.archived));if(first){project=first.project_id;series=first.id;}}
 return openPrepare(project,series,'daily');
}
async function openDailyReview(id){
 if(await openMeeting(id))switchTab('daily');
}
function dailyTopicRows(topics,remove,after=false,busy=false){
 const list=el('ul','daily-rows');
 for(const topic of topics){
  const row=el('li','daily-row'),actions=el('div','action-group');
  if(topic.task_id)actions.append(actionBtn('quiet small-action','Open task',()=>openTaskPanel(topic.task_id)));
  const close=actionBtn('secondary small-action',after?'Mark discussed':'Remove',()=>remove(topic.id));
  close.disabled=busy;actions.append(close);row.append(el('span','',topic.text),actions);list.append(row);
 }
 return list;
}
// Saved dailies without a series: the person chooses which ones belong to the team series. They keep their project.
function earlierDailies(seriesId,rows){
 const card=el('details','card daily-panel earlier-dailies'),list=el('ul','daily-rows'),chosen=new Set(rows.map(row=>row.id));
 const add=actionBtn('primary small-action','',async()=>{
  const result=await api('/api/daily/series/meetings',{series_id:seriesId,meetings:rows.filter(row=>chosen.has(row.id)).map(({id,revision})=>({id,revision}))});
  state=await api('/api/state');renderState();lastLibrary='';renderLibrary();toast(AtlantaUX.count(result.updated,'daily','dailies')+' added to the series');if(view==='prepare'&&prepareScope.series===seriesId)await loadPrepare();});
 const sync=()=>{add.textContent='Add '+AtlantaUX.count(chosen.size,'daily','dailies');add.disabled=!chosen.size;};
 for(const row of rows){const line=el('li','daily-row'),label=el('label','checkbox'),box=el('input');box.type='checkbox';box.checked=true;box.onchange=()=>{box.checked?chosen.add(row.id):chosen.delete(row.id);sync();};
  label.append(box,el('span','',' '+withDate(row.title,row.date)+(row.project?' · '+row.project:'')));line.append(label);list.append(line);}
 sync();card.append(el('summary','',AtlantaUX.count(rows.length,'earlier daily','earlier dailies')+' without a series'),el('p','hint','Choose the dailies of this team. They keep their project, notes and tasks.'),list,add);return card;
}
function dailyMomentLink(meetingId,stamp){const open=btn('quiet small-action',stamp,()=>perform(async()=>{await openMeeting(meetingId);if(detail.transcript.length)showMoment(stamp);}));open.title='Open this moment';return open;}
// The round of a team daily: for each person, what they said last time and the tasks that need a word. Facts by code.
function dailyRound(daily,pinButton){
 const {people,nobody,said_at:last}=daily.round,cards=[],quiet=[];
 const said=(row,owner)=>{const line=el('li','daily-row'),main=el('div'),actions=el('div','action-group'),facts=[row.topic,row.project,row.due_date&&'Due '+date(row.due_date),!owner&&row.name].filter(Boolean).join(' · ');
  main.append(statusBadge({tone:row.kind==='Blocked'?'warn':'muted',label:row.kind}),el('span','',' '+row.text));if(facts)main.append(el('p','hint',facts));
  if(row.source.timestamp)actions.append(dailyMomentLink(row.source.meeting_id,row.source.timestamp));
  actions.append(pinButton(row.text,null));line.append(main,actions);return line;};
 const task=(row,owner)=>{const line=el('li','daily-row'),main=el('div'),actions=el('div','action-group');
  main.append(el('span','',row.text),el('p','hint',[row.reasons.join(' · '),row.projects.join(', '),row.due_date&&'Due '+date(row.due_date),!owner&&row.name].filter(Boolean).join(' · ')));
  actions.append(actionBtn('quiet small-action','Open task',()=>openTaskPanel(row.item_id)),pinButton(row.text,row.item_id));line.append(main,actions);return line;};
 for(const person of [...people,nobody]){
  if(!person.said.length&&!person.tasks.length){if(person.name)quiet.push(person.name);continue;}
  const card=el('section','card daily-panel daily-person'),head=el('h2','daily-person-head');if(person.name)head.append(avatar(person.name));head.append(document.createTextNode(person.name||'No person named'));card.append(head);
  if(person.tasks.length){const list=el('ul','daily-rows');list.append(...person.tasks.map(row=>task(row,person.name)));card.append(el('h3','','Tasks'),list);}
  if(person.said.length){const list=el('ul','daily-rows');list.append(...person.said.map(row=>said(row,person.name)));card.append(el('h3','','Last daily · '+date(last.date)),list);}
  cards.push(card);
 }
 if(daily.promises?.length){const card=el('section','card daily-panel');card.append(el('h2','','I promised to help'),...daily.promises.map(attentionLine));cards.push(card);}
 if(quiet.length)cards.push(el('p','hint daily-quiet','Nothing open from the last daily or the tasks: '+quiet.join(', ')+'.'));
 return cards;
}
function renderDailyBefore(data){
 const box=$('daily-before');box.replaceChildren();
 if(!data.daily){
  const create=async projectId=>{
   const name=await ask('Name this recurring daily',{value:'Daily stand-up',ok:'Create series'});
   if(!name?.trim())return;
   const result=await api('/api/daily/series',{project_id:projectId,name:name.trim()});
   state.projects=result.projects;lastProjects='';syncProjects();
   prepareScope={project:projectId||'',series:result.series_id,type:'daily'};await loadPrepare();
  };
  const card=el('section','card'),buttons=el('div','action-group');buttons.append(actionBtn('primary','Create team series…',()=>create(null)));
  if(data.project_id)buttons.append(actionBtn('secondary','Create series for this project…',()=>create(data.project_id)));
  card.append(el('p','','A daily series carries agenda topics between meetings. Choose a team series when people work in several projects.'),buttons);box.append(card);return;
 }
 const daily=data.daily;store('daily-series',data.series_id);
 async function change(action,fields){
  await api('/api/daily/agenda',{series_id:data.series_id,revision:daily.agenda_revision,action,...fields});
  if(view==='prepare'&&prepareScope.series===data.series_id)await loadPrepare();
 }
 async function add(text='',taskId=null){
  const value=await ask('What do you want to discuss?',{value:text.slice(0,500),ok:'Add to agenda'});
  if(value?.trim())await change('add',{text:value.trim(),task_id:taskId});
 }
 const card=el('section','card daily-panel'),head=el('div','card-heading');
 head.append(el('h2','','Daily agenda · '+daily.topics.length+' / 3'));
 const addTopic=actionBtn('secondary small-action','Add a topic…',()=>add());addTopic.disabled=daily.topics.length>=3;
 const start=actionBtn('primary','Start next daily',()=>{$('prepare-next-meeting').click();});
 // The series is known (2026-12-17), so its three fields wait behind one button.
 const scope=$('prepare-scope-card'),pickSeries=btn('quiet small-action','Change series…',()=>{scope.hidden=!scope.hidden;pickSeries.setAttribute('aria-expanded',String(!scope.hidden));if(!scope.hidden)$('prepare-series').focus();});scope.hidden=true;pickSeries.setAttribute('aria-expanded','false');pickSeries.setAttribute('aria-controls','prepare-scope-card');
 const bring=actionBtn('secondary','Import this daily…',()=>openImport({project:data.project_id||'',series:data.series_id,type:'daily'}));
 head.append(pickSeries,addTopic,bring,start);card.append(head);
 if(daily.topics.length)card.append(dailyTopicRows(daily.topics,id=>change('remove',{id})));
 if(daily.latest_meeting)card.append(actionBtn('quiet small-action','Review the last daily',()=>openDailyReview(daily.latest_meeting.id)));
 const own=seriesById(data.series_id);
 if(!daily.team&&own)card.append(actionBtn('quiet small-action','Make team series…',()=>makeTeamSeries(own,()=>openPrepare('',own.id,'daily'))));
 box.append(card);
 if(daily.earlier?.length)box.append(earlierDailies(data.series_id,daily.earlier));
 const pinButton=(text,taskId)=>{const pin=actionBtn('secondary small-action','Add to agenda…',()=>add(text,taskId));pin.disabled=daily.topics.length>=3||daily.topics.some(topic=>topic.text===text||(taskId&&topic.task_id===taskId));return pin;};
 // A team series goes person by person (2026-12-16); the blockers and checks then stand with their person.
 const groups=daily.round?[['decisions','Decisions needed'],['round',''],['changed','Changes since the last daily']]:[['decisions','Decisions needed'],['blockers','Blockers and waiting'],['checks','Checks due'],['changed','Changes since the last daily']];
 for(const [key,title] of groups){
  if(key==='round'){box.append(...dailyRound(daily,pinButton));continue;}
  const rows=daily.groups[key]||[];if(!rows.length)continue;
  const group=el('section','card daily-panel'),list=el('ul','daily-rows');
  group.append(el('h2','',title));
  for(const row of rows){
   const line=el('li','daily-row'),main=el('div'),actions=el('div','action-group'),taskId=row.kind==='task'&&key!=='changed'?row.item_id:null;
   main.append(el('span','',row.text));if(row.owner)main.append(el('span','hint',' · '+row.owner));
   if(row.source)main.append(sourceChip(row.source));
   if(row.kind==='task'&&row.item_id)actions.append(actionBtn('quiet small-action','Open task',()=>openTaskPanel(row.item_id)));
   actions.append(pinButton(row.text,taskId));line.append(main,actions);list.append(line);
  }
  group.append(list);box.append(group);
 }
}
let dailyView='person',dailyLooseOpen=false;const dailyTopicsOpen=new Set();
// The topics of a daily by project. The person chooses; code suggests with a reason, and nothing is saved before a click.
function dailyByProject(units,labels,busy,save,day=null){
 const box=el('div','daily-projects'),projects=projectList(),name=id=>id?projects.find(p=>p.id===id)?.name||'Unknown project':'No project';
 const open=units.filter(unit=>!unit.chosen),offered=open.filter(unit=>unit.suggestion&&!unit.suggestion.weak);
 // A line with its own project leaves the card of its topic and stands under that project.
 const apart=(unit,line)=>!!unit.topic&&line.own&&(!unit.chosen||line.project_id!==unit.project_id);
 // A topic is a part of the meeting (2026-12-20): the projects that take this meeting, and the project it has.
 const choicesFor=id=>projectOptions({purpose:'meeting',day,keep:id});
 const lineRow=(unit,item,extra)=>{const line=el('li','daily-row'),actions=el('div','action-group');line.append(el('span','',[item.person,unit.topic&&labels[item.field]].filter(Boolean).join(' · ')+(item.person||unit.topic?': ':'')+item.text));
  if(item.timestamp){const at=btn('quiet small-action',item.timestamp,()=>showMoment(item.timestamp));at.title='Open this moment';actions.append(at);}if(extra)actions.append(extra);line.append(actions);return line;};
 const ownPick=(unit,item)=>{const pick=el('select');pick.setAttribute('aria-label','Project of the line '+item.text);pick.append(option('Same as the topic','__open__'),option('No project',''),...choicesFor(item.project_id));pick.value=item.own?item.project_id||'':'__open__';pick.disabled=busy;
  pick.onchange=()=>perform(()=>save([pick.value==='__open__'?{id:item.id,clear:true}:{id:item.id,project_id:pick.value||null}]));return pick;};
 const card=unit=>{
  const lines=unit.lines.filter(line=>!apart(unit,line));
  const row=el('article','daily-topic'),head=el('div','card-heading'),pick=el('select'),title=unit.topic||unit.lines[0].text;
  pick.setAttribute('aria-label','Project of '+title);pick.append(option('Choose a project…','__open__'),option('No project',''),...choicesFor(unit.project_id));
  pick.value=unit.chosen?unit.project_id||'':'__open__';pick.disabled=busy;
  pick.onchange=()=>perform(()=>save([pick.value==='__open__'?{id:unit.id,clear:true}:{id:unit.id,project_id:pick.value||null}]));
  const people=[...new Set(lines.map(line=>line.person).filter(Boolean))];
  head.append(el('strong','',unit.topic||labels[unit.lines[0].field]||'Line'));if(unit.topic&&lines.length>1&&people.length)head.append(el('span','hint daily-topic-people',people.join(', ')));
  if(unit.kept==='moment')row.append(el('p','hint','The notes changed the name of this topic. Your choice came with its moment in the recording.'));
  if(!unit.chosen&&unit.suggestion){const use=actionBtn('secondary small-action','Use '+name(unit.suggestion.project_id),()=>save([{id:unit.id,project_id:unit.suggestion.project_id}]));use.disabled=busy;head.append(use,el('span','hint daily-topic-reason',unit.suggestion.reason+(unit.suggestion.date?' · '+date(unit.suggestion.date):'')));}
  head.append(pick);row.prepend(head);
  const list=el('ul','daily-rows');
  for(const item of lines){
   // One topic can hold several jobs: a line can go to another project, and the others stay.
   const other=unit.topic&&unit.lines.length>1?btn('quiet small-action','Other project…'):null;if(other){other.disabled=busy;other.onclick=()=>{const pick=ownPick(unit,item);other.replaceWith(pick);pick.focus();};}
   list.append(lineRow(unit,item,other));}
  // A topic is one line (2026-12-17); its statements open on request. A line without a topic is its own text.
  if(unit.topic&&lines.length>1){const said=el('details','daily-topic-lines');said.append(el('summary','',lines[0].text+' · and '+AtlantaUX.count(lines.length-1,'more line')),list);said.open=dailyTopicsOpen.has(unit.id);said.ontoggle=()=>{said.open?dailyTopicsOpen.add(unit.id):dailyTopicsOpen.delete(unit.id);};row.append(said);}else row.append(list);
  return row;
 };
 const lineCard=({unit,line})=>{const row=el('article','daily-topic'),list=el('ul','daily-rows');row.append(el('strong','',unit.topic),el('p','hint','One line of this topic has its own project.'));list.append(lineRow(unit,line,ownPick(unit,line)));row.append(list);return row;};
 const alone=units.flatMap(unit=>unit.lines.filter(line=>apart(unit,line)).map(line=>({unit,line}))),whole=unit=>unit.lines.some(line=>!apart(unit,line));
 const section=(title,rows,lines=[])=>{if(!rows.length&&!lines.length)return;const part=el('section','note-section');part.append(el('h3','',title+' · '+(rows.length+lines.length)),...rows.map(card),...lines.map(lineCard));box.append(part);};
 box.append(el('p','hint','Choose the project of a topic once. Its lines then show in the timeline of the project, and Atlanta suggests the project at the next daily. No AI reads them, and no task changes.'));
 section('Not chosen yet',open.filter(unit=>unit.topic&&whole(unit)));
 // After the list (2026-12-17): the person reads the suggestions first.
 if(offered.length>1){const all=actionBtn('primary small-action','Use all '+offered.length+' suggestions',()=>save(offered.map(unit=>({id:unit.id,project_id:unit.suggestion.project_id}))));all.disabled=busy;box.append(all);}
 const loose=open.filter(unit=>!unit.topic);if(loose.length){const more=el('details','daily-loose');more.open=dailyLooseOpen;more.ontoggle=()=>{dailyLooseOpen=more.open;};const ready=loose.filter(unit=>unit.suggestion);more.append(el('summary','','Lines without a topic · '+loose.length+(ready.length?' · '+ready.length+' with a suggestion':'')));
  // Most of these come from the nearest topic, so the person reads them here and can take them together.
  if(ready.length>1){const all=actionBtn('secondary small-action','Use the '+ready.length+' suggestions below',()=>save(ready.map(unit=>({id:unit.id,project_id:unit.suggestion.project_id}))));all.disabled=busy;more.append(all);}
  more.append(...loose.map(card));box.append(more);}
 const under=(id,list)=>list.filter(unit=>unit.chosen&&(unit.project_id||null)===id&&whole(unit)),linesOf=id=>alone.filter(({line})=>(line.project_id||null)===id);
 for(const id of [...new Set([...units.map(unit=>unit.project_id),...alone.map(({line})=>line.project_id)].filter(Boolean))].sort((a,b)=>name(a).localeCompare(name(b))))section(name(id),under(id,units),linesOf(id));
 section('No project',under(null,units),linesOf(null));
 return box;
}
function renderDailyAfter(meeting,busy){
 const box=$('daily-panel'),daily=meeting.daily_review;box.replaceChildren();
 if(!daily)return;
 const head=el('div','card-heading');head.append(el('h2','','After the daily'));
 if(daily.series_id)head.append(actionBtn('secondary small-action','Prepare the next daily',()=>openPrepare(daily.project_id,daily.series_id,'daily')));
 box.append(head);
 if(daily.status!=='ready'){
  box.append(el('p','hint',daily.status==='stale'?'Review the updated notes before applying changes.':'Changes will appear here when the meeting notes are ready.'));
  if(daily.status==='stale'&&meeting.minutes_proposal)box.append(actionBtn('secondary','Review updated notes',()=>openReview()));
  return;
 }
 async function reload(){
  await reloadMeeting(meeting.id);
 }
 async function review(row,action,extra={}){
  await api('/api/daily/'+meeting.id+'/review',{revision:daily.revision,key:row.key,action,...extra});
  lastTasks='';await reload();
 }
 if(daily.topics.length){
  const topics=el('section','note-section');
  topics.append(el('h3','','Agenda from before the daily'));
  topics.append(dailyTopicRows(daily.topics,async id=>{
   await api('/api/daily/agenda',{series_id:daily.series_id,revision:daily.agenda_revision,meeting_id:meeting.id,action:'remove',id});await reload();
  },true,busy));
  box.append(topics);
 }
 const pending=daily.rows.filter(row=>row.state==='pending');
 const reviewed=daily.rows.filter(row=>row.state!=='pending');
 if(!pending.length&&!(daily.context||[]).length)box.append(el('p','hint',reviewed.length?'All daily suggestions reviewed.':'There are no changes to review in the saved notes.'));
 const labels={decisions:'Decision',tasks:'Commitment',updates:'Update',blockers:'Blocker',needs_decision:'Decision needed',open_questions:'Open question',today:'Plan',coordination:'Coordination'};
 // By project (2026-12-17): the same lines by the project of their topic. The review actions stay in By person.
 const units=daily.projects||[],projectOf=new Map(units.flatMap(unit=>unit.lines.filter(line=>line.project_id).map(line=>[line.key,projectList().find(p=>p.id===line.project_id)])));
 if(units.length){
  const picker=el('div','segmented');segmentedChoice(picker,[['person','By person'],['project','By project']],dailyView,value=>{dailyView=value;renderDailyAfter(meeting,busy);});box.append(picker);
  if(dailyView==='project'){box.append(dailyByProject(units,labels,busy,async choices=>{await api('/api/daily/'+meeting.id+'/projects',{revision:daily.revision,projects_revision:daily.projects_revision,choices});await reload();},meeting.started_at||meeting.created));return;}
 }
 const draw=row=>{
  const card=el('article','daily-review-row'),actions=el('div','action-group'),project=projectOf.get(row.key);
  card.append(el('strong','',[row.topic,labels[row.field],project?.name].filter(Boolean).join(' · ')),el('p','',row.text));
  if(row.details)card.append(el('p','hint',row.details));
  if(row.owner||row.due_date)card.append(el('p','hint',[row.owner,row.due_date&&date(row.due_date)].filter(Boolean).join(' · ')));
  if(row.timestamp)card.append(sourceBlock(row.timestamp));
  if(row.field==='today'||row.field==='coordination')return card;
  if(row.source_changed)card.append(el('p','hint','Saved from an earlier version of these notes.'));
  if(row.state!=='pending'){
   actions.append(el('span','hint',row.state==='applied'?'Applied to task':row.state==='confirmed'?'Confirmed':row.state==='changed'?'No longer in the notes':'Skipped'));
   if(row.task_id)actions.append(actionBtn('quiet small-action','Open task',()=>openTaskPanel(row.task_id)));
   if(['confirmed','skipped'].includes(row.state)&&row.field!=='decisions')actions.append(actionBtn('quiet small-action','Review again',()=>review(row,'reopen')));
  }else{
   if(row.field==='tasks')actions.append(actionBtn('secondary small-action','Create task…',()=>openManualTask(meeting.id,{text:row.text,details:row.details||'',owner:row.owner||'',due:row.due_date||'',mention:row.index,minutesRevision:meeting.minutes_revision,projectId:project?.id||null})));
   if(row.field!=='tasks')actions.append(actionBtn('secondary small-action',row.field==='decisions'?'Confirm decision':'Mark reviewed',()=>review(row,'confirm')));
   actions.append(actionBtn('quiet small-action','Skip',()=>review(row,'skip')));
   if(row.field!=='decisions'&&row.quote&&daily.tasks.length===0)card.append(el('p','hint','There are no open tasks to update.'));
  }
  // A promise to help is separate from the review of the line: the line can still update a task (2026-11-23).
  if(row.help)actions.append(el('span','hint daily-help',row.help.state==='promise'?'You promised to help':'Help provided'));
  if(row.help?.state==='promise')actions.append(actionBtn('secondary small-action','Mark help provided',()=>review(row,'helped')));
  else if(row.quote&&['tasks','updates','blockers'].includes(row.field)&&row.state!=='changed'){
   actions.append(actionBtn('quiet small-action','I promised to help',()=>review(row,'promise')));
  }
  if(busy)for(const control of actions.querySelectorAll('button'))control.disabled=true;
  card.append(actions);
  if(row.state==='pending'&&row.field!=='decisions'&&row.quote&&daily.tasks.length){
   const edit=el('details','daily-update'),form=el('form','daily-update-form'),target=el('select'),workflow=el('select'),start=el('input'),due=el('input'),check=el('input');
   const search=el('input');search.type='search';search.placeholder='Search title, project or owner';
   const taskLabel=task=>[task.text,task.projects?.join(', ')||'No project',task.owner].filter(Boolean).join(' · ');
   target.required=true;
   function choices(){
    const selectedTask=target.options.length?target.value:row.task_match||'',words=search.value.trim().toLocaleLowerCase().split(/\s+/);
    const matches=daily.tasks.filter(task=>words.every(word=>taskLabel(task).toLocaleLowerCase().includes(word)));
    target.replaceChildren(option(matches.length?'Choose a task…':'No matching tasks',''),...matches.map(task=>option(taskLabel(task),task.id)));
    if(matches.some(task=>task.id===selectedTask))target.value=selectedTask;
   }
   edit.addEventListener('toggle',()=>{if(edit.open&&!target.options.length)choices();});
   search.oninput=choices;
   workflow.append(option('Keep current state',''),...Object.entries(AtlantaTasks.STATES).filter(([key])=>key!=='cancelled').map(([id,label])=>option(label,id)));
   start.type=due.type=check.type='date';
   const field=(label,input)=>{const wrapper=el('label','filter-field',label);wrapper.append(input);return wrapper;};
   const save=btn('primary small-action','Apply to task');save.type='submit';
   form.append(field('Find an open task',search),field('Task',target),field('State',workflow),field('New start date (optional)',start),field('New due date (optional)',due),field('Next check (optional)',check),save);
   edit.append(el('summary','','Update an existing task'),form);card.append(edit);
   form.onsubmit=event=>{event.preventDefault();perform(async()=>{
    const task=daily.tasks.find(item=>item.id===target.value);if(!task)return;
    const changes={};if(workflow.value)changes.workflow_state=workflow.value;if(start.value)changes.start_date=start.value;if(due.value)changes.due_date=due.value;if(check.value)changes.follow_up_date=check.value;
    const message='Apply this update to “'+taskLabel(task)+'”?\n\n'+row.text;
    if(!(await ask(message,{ok:'Apply update'})))return;
    await withEditorSave(form,()=>review(row,'update',{task_id:task.id,task_revision:task.revision,changes}));
   });};
   if(busy)for(const control of form.elements)control.disabled=true;
  }
  return card;
 };
 function grouped(container,rows){
  const groups=new Map();
  for(const row of rows){
   const person=row.person||'';
   if(!groups.has(person))groups.set(person,[]);
   groups.get(person).push(row);
  }
  const people=[...groups.keys()].filter(Boolean).sort((a,b)=>a.localeCompare(b));
  for(const person of [...people,'']){
   const entries=groups.get(person);if(!entries?.length)continue;
   const group=el('section','daily-person-group');
   entries.sort((a,b)=>(a.topic||'').localeCompare(b.topic||''));
   // A person card (2026-12-18, Stitch): the avatar, the name and the count of lines in the head.
   const title=el('h3','',person||'Shared and unassigned');if(person)title.prepend(avatar(person));title.append(el('span','daily-person-count',String(entries.length)));
   group.append(title,...entries.map(draw));container.append(group);
  }
 }
 // Rows that ask for an action come first: commitments, blockers, decisions and updates that name an open task.
 // Other status lines wait under Context, with one Mark all reviewed (2026-11-25). Both parts group by person.
 const acts=row=>['tasks','blockers','needs_decision','decisions'].includes(row.field)||!!row.task_match;
 const first=pending.filter(acts),context=pending.filter(row=>!acts(row)),extra=daily.context||[];
 grouped(box,first);
 if(context.length||extra.length){
  const more=el('details','daily-context');more.open=!first.length;
  more.append(el('summary','','Status and context · '+(context.length+extra.length)),el('p','hint','Status lines and questions without a matching open task.'));
  if(context.length){const all=actionBtn('quiet small-action','Mark all reviewed',async()=>{for(const row of context)await api('/api/daily/'+meeting.id+'/review',{revision:daily.revision,key:row.key,action:'confirm'});lastTasks='';await reload();});all.disabled=busy;more.append(all);}
  grouped(more,[...context,...extra]);box.append(more);
 }
 if(reviewed.length){const archive=el('details','daily-reviewed');archive.append(el('summary','','Reviewed · '+reviewed.length));grouped(archive,reviewed);box.append(archive);}
}
function todayQuestions(today){
 const open=(itemsData?.items||[]).filter(q=>q.kind==='question'&&questionOpen(q)&&!q.dismissed),mine=q=>!!managerSelf&&q.asked_to?.person_id===managerSelf;
 return [...open.filter(mine).map(q=>({text:q.text,reason:'Asked to you'+(q.answer_partial?' · partial answer':''),date:q.due_date,question_id:q.id})),
  ...open.filter(q=>!mine(q)&&q.due_date&&q.due_date<today).map(q=>({text:q.text,reason:'Overdue'+(q.asked_to?' · asked to '+answerPersonName(q.asked_to):''),date:q.due_date,question_id:q.id}))];
}
async function openQuestionsView(view){questionView=view;store('question-view',view);questionFilter='open';store('question-filter','open');workTab='questions';await $('open-tasks').onclick();}
// One row of Needs me and Today: the text, why it is here, and the one action that opens it.
function attentionLine(row){
 const line=el('div','daily-row'),main=el('div'),meta=[row.reason,row.project||row.person,row.date&&date(row.date)].filter(Boolean).join(' · ');
 main.append(el('span','',row.text),el('p','hint',meta));line.append(main);
 if(row.review_id)line.append(actionBtn('secondary small-action','Open agreement',()=>openTeamReview(row.review_id)));
 else if(row.meeting_id)line.append(actionBtn('secondary small-action','Review daily',()=>openDailyReview(row.meeting_id)));
 else if(row.task_id)line.append(actionBtn('secondary small-action',row.action||'Open task',()=>openTaskPanel(row.task_id)));
 else if(row.question_id)line.append(actionBtn('secondary small-action','Answer…',()=>openQuestionPanel(row.question_id)));
 return line;
}
// Weekly review (2026-12-15): the facts of one week by code, and up to three priorities with a note that the person
// writes. No AI. The text leaves the Mac only when the person copies it.
let weeklyWeek='',weeklyData=null,weeklySequence=0;
const WEEKLY_SECTIONS=[['done','Done'],['new','New tasks'],['decisions','Decisions'],['moved','Due dates moved later'],['newly_blocked','Became blocked or waiting'],['unblocked','Moved on from blocked or waiting'],['risks','Risks opened or closed'],['reached','Milestones reached'],['ended','Projects completed or cancelled'],['late','Past due'],['blocked','Blocked or waiting'],['review','Ready for review'],['unstarted','Not started on time'],['milestones','Milestones at risk'],['upcoming','Due next week'],['starting','Starts next week'],['meetings','Meetings']];
async function openWeekly(week){
 if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;weeklyWeek=week||'';show('weekly');renderLibrary();await loadWeekly();
}
async function loadWeekly(){
 const sequence=++weeklySequence,body=$('weekly-body');if(!body.childNodes.length)body.append(el('p','hint','Loading the week…'));
 const data=await api('/api/weekly?'+new URLSearchParams({week:weeklyWeek}));if(sequence!==weeklySequence||view!=='weekly')return;
 weeklyData=data;weeklyWeek=data.week;editorDirty.clear('weekly-review');renderWeekly();syncRoute(true);
}
function shiftWeek(days){const d=new Date(weeklyData.week+'T12:00:00');d.setDate(d.getDate()+days);return AtlantaUX.iso(d);}
function weeklyText(data,priorities,note){
 const lines=['Weekly review '+date(data.start)+' – '+date(data.end),''];
 if(priorities.length)lines.push('Priorities for next week:',...priorities.map((p,i)=>(i+1)+'. '+p),'');
 if(note)lines.push(note,'');
 for(const [key,title] of WEEKLY_SECTIONS){const rows=data.sections[key]||[];if(!rows.length)continue;lines.push(title+' ('+data.counts[key]+'):');
  for(const row of rows)lines.push('- '+row.text+[row.owner,row.detail,row.date&&key!=='moved'?date(row.date):''].filter(Boolean).map(x=>' · '+x).join(''));lines.push('');}
 return lines.join('\n').trim()+'\n';
}
function renderWeekly(){
 const data=weeklyData,body=$('weekly-body');body.replaceChildren();
 const nav=el('div','action-group weekly-nav');
 nav.append(actionBtn('secondary small-action','← Previous week',()=>openWeekly(shiftWeek(-7))),el('strong','weekly-range',date(data.start)+' – '+date(data.end)));
 if(data.week<data.this_week)nav.append(actionBtn('secondary small-action','Next week →',()=>openWeekly(shiftWeek(7))),actionBtn('quiet small-action','This week',()=>openWeekly('')));
 body.append(nav,el('p','hint','Atlanta finds these facts in your tasks, meetings and milestones. No AI reads them. Past due, blocked, review and next week list the tasks open now, with their dates compared to '+date(data.as_of)+'. Work created after that day is not here.'));
 // Metric tiles (2026-12-18, Stitch): the main counts of the week, by code; a tile with a count leads to its section.
 const tiles=el('div','weekly-tiles');
 for(const [key,label,tone] of [['done','Done',''],['new','New tasks',''],['decisions','Decisions','decision'],['late','Past due','late'],['blocked','Blocked or waiting','late'],['meetings','Meetings','']]){
  const count=data.counts[key]||0,tile=btn('weekly-tile '+(count?tone:''),'',()=>body.querySelector('.weekly-section[data-section="'+key+'"]')?.scrollIntoView({block:'start'}));
  tile.disabled=!count;tile.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(count)));tiles.append(tile);
 }
 body.append(tiles);
 // Priorities: what the person writes. Saved locally with a revision, so a second window cannot overwrite them.
 const form=el('form','weekly-priorities'),inputs=[0,1,2].map(i=>{const input=el('input');input.maxLength=200;input.placeholder='Priority '+(i+1);input.setAttribute('aria-label','Priority '+(i+1));input.value=data.review.priorities[i]||'';return input;});
 const note=el('textarea');note.rows=3;note.maxLength=4000;note.placeholder='A note for the week (optional)';note.setAttribute('aria-label','Weekly note');note.value=data.review.note||'';
 const save=el('button','primary small-action','Save priorities');save.type='submit';
 const values=()=>inputs.map(i=>i.value.trim()).filter(Boolean);
 for(const control of [...inputs,note])control.oninput=()=>editorDirty.set('weekly-review',true);
 form.onsubmit=event=>{event.preventDefault();perform(async()=>{const result=await api('/api/weekly/save',{week:data.week,priorities:values(),note:note.value,revision:data.review.revision});data.review=result.review;editorDirty.clear('weekly-review');toast('Priorities saved');});};
 const copy=actionBtn('secondary small-action','Copy as text',()=>copyText(weeklyText(data,values(),note.value.trim())));
 const actions=el('div','action-group');actions.append(save,copy);
 // Each priority is a numbered row (2026-12-19, Stitch); the number is decoration, the field keeps its "Priority n" label.
 const rows=inputs.map((input,i)=>{const row=el('div','weekly-priority'),n=el('span','weekly-priority-n',String(i+1).padStart(2,'0'));n.setAttribute('aria-hidden','true');row.append(n,input);return row;});
 form.append(el('h2','','Priorities for next week'),...rows,note,actions);body.append(form);
 // Empty sections share one line, so the week shows what happened.
 const grid=el('div','weekly-grid'),empty=WEEKLY_SECTIONS.filter(([key])=>!data.counts[key]).map(([,title])=>title);
 for(const [key,title] of WEEKLY_SECTIONS){
  const rows=data.sections[key]||[];if(!rows.length)continue;
  const box=el('section','weekly-section');box.dataset.section=key;
  const head=el('h3');head.append(el('span','',title),el('span','weekly-count',String(data.counts[key])));box.append(head);
  for(const row of rows){
   const line=el('div','weekly-row'),open=key==='meetings'?()=>openMeeting(row.id):['milestones','risks','reached','ended'].includes(key)?null:()=>openTaskPanel(row.id);
   line.append(open?btn('quiet weekly-title',row.text,()=>perform(open)):el('span','weekly-title',row.text),el('span','hint',[row.owner,row.detail,row.date&&key!=='moved'?date(row.date):''].filter(Boolean).join(' · ')));
   box.append(line);
  }
  if(data.counts[key]>rows.length)box.append(el('p','hint','And '+(data.counts[key]-rows.length)+' more.'));
  grid.append(box);
 }
 body.append(grid);if(empty.length)body.append(el('p','hint weekly-empty','Nothing this week in: '+empty.join(', ')+'.'));
}
// Today (2026-12-14): the start page joins what already exists: Focus, Needs me, delegated checks and results to review,
// and the upcoming meetings of the Google calendar. It sends no AI request and keeps no data of its own.
let todaySequence=0;
async function openToday(){
 if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;show('today');renderLibrary();await loadToday();
}
async function loadToday(){
 const sequence=++todaySequence,body=$('today-body');if(!body.childNodes.length)body.append(el('p','hint','Loading what needs you today…'));
 await ensureTaskModel();
 // The calendar is optional: when it fails, Today still shows the rest.
 const [attention,items,upcoming]=await Promise.all([api('/api/team/attention?'+new URLSearchParams({person:stored('manager-self')})),api('/api/items?light=1'),api('/api/calendar/upcoming').catch(problem=>({enabled:true,connected:true,events:[],error:problem.message}))]);
 if(sequence!==todaySequence||view!=='today')return;
 itemsData=items;setUpcoming(upcoming);renderToday(attention,upcoming);
}
// One upcoming meeting: when, what, how many people; Record starts New meeting with its title.
function upcomingLine(event,today){
 // A timeline row (2026-12-18, Stitch): the start in a mono column, the title and facts, a chip when a reply is missing.
 const day=AtlantaUX.iso(new Date(event.start))===today?'Today':'Tomorrow',line=el('div','daily-row today-meeting'),main=el('div','today-meeting-main'),when=el('span','today-meeting-when',clockTime(event.start));
 const meta=[day!=='Today'&&day,clockTime(event.start)+'–'+clockTime(event.end),AtlantaUX.count(event.people,'person','people'),event.online&&'Online'].filter(Boolean).join(' · ');
 main.append(el('span','',event.title),el('p','hint',meta));line.append(when,main);
 if(event.response==='needsAction')line.append(el('span','today-chip warn','Not answered yet'));
 line.append(actionBtn('secondary small-action','Record',()=>recordEvent(event)));
 return line;
}
async function recordEvent(event){await $('new-meeting').onclick();const title=$('meeting-title');title.value=event.title==='(No title)'?'':event.title;title.dispatchEvent(new Event('input'));title.focus();}
// Up next (2026-12-18): the first calendar meeting that has not ended, as one card with its actions; the rest stay in
// Upcoming meetings. It uses the calendar rows that Today already read.
function upNextCard(event,today){
 const started=Date.parse(event.start)<=Date.now(),day=AtlantaUX.iso(new Date(event.start))===today?'Today':'Tomorrow',card=el('section','card today-up-next');
 const when=el('span','today-up-next-when',started?'Now · until '+clockTime(event.end):'Up next · '+day+' '+clockTime(event.start)+'–'+clockTime(event.end));
 const meta=[AtlantaUX.count(event.people,'person','people'),event.online&&'Online',event.response==='needsAction'&&'Not answered yet'].filter(Boolean).join(' · ');
 const actions=el('div','action-group');actions.append(actionBtn('secondary','Prepare me',()=>openPrepare()),actionBtn('primary','Record',()=>recordEvent(event)));
 card.append(when,el('h2','today-up-next-title',event.title),el('p','hint',meta),actions);return card;
}
// The day at a glance (2026-12-18): counts by code from what Today already read. Open tasks are the
// person's own once a profile is chosen; meetings count only with a calendar that was read.
function todayGlance(attention,upcoming,today,archived){
 // The date stands in the page eyebrow above the title (2026-12-18); the strip keeps the counts.
 const box=el('div','today-glance'),counts=el('div','today-counts');
 const open=(itemsData.items||[]).filter(i=>i.kind==='task'&&!i.dismissed&&i.acceptance_state!=='proposed'&&AtlantaTasks.isOpen(i)&&(!i.snoozed_until||i.snoozed_until<=today)&&AtlantaTasks.inActiveProjects(i,archived)&&(!managerSelf||AtlantaTasks.inView(i,'mine',{self:managerSelf,people:state.people||[],today})));
 const late=open.filter(i=>i.due_date&&i.due_date<today).length,decisions=(attention.groups?.decisions||[]).length;
 // Metric tiles (2026-12-18, Stitch): a label, a big number and one line of context, all counted by code.
 const tile=(label,value,note,tone='')=>{const t=el('div','today-tile '+tone);t.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(value)),el('span','today-tile-note',note));return t;};
 if(upcoming.enabled&&upcoming.connected&&!upcoming.error){const day=(upcoming.events||[]).filter(e=>AtlantaUX.iso(new Date(e.start))===today),next=day.find(e=>Date.parse(e.end)>Date.now());
  counts.append(tile('Meetings today',day.length,next?'Next at '+clockTime(next.start):'None left today'));}
 counts.append(tile(managerSelf?'My open tasks':'Open tasks',open.length,late?AtlantaUX.count(late,'task')+' past due':'None past due'),
  tile('Overdue',late,late?'Due date has passed':'All on time',late?'late':''),
  tile('Decisions waiting',decisions,decisions?'They wait for you':'Nothing waits',decisions?'decision':''));
 box.append(counts);return box;
}
function renderToday(attention,upcoming={}){
 const body=$('today-body'),top=el('div','action-group today-top');body.replaceChildren();
 top.append(actionBtn('secondary small-action today-weekly','Weekly review →',()=>openWeekly('')));body.append(top);
 const today=AtlantaUX.iso(new Date()),archived=new Set((state.projects?.projects||[]).filter(p=>p.archived).map(p=>p.id));
 const groups=AtlantaTasks.todayGroups(itemsData.items||[],{self:managerSelf,people:state.people||[],projects:state.projects?.projects||[],today,focus:stored('task-focus-ids').split(',').filter(Boolean),archived});
 body.prepend(todayGlance(attention,upcoming,today,archived));
 // Checks and delegated work need the person's profile, as in Needs me.
 if(!attention.person_id){const ask=selfPrompt(()=>perform(loadToday));const select=el('select');select.setAttribute('aria-label','My profile');select.append(option('Choose my profile…',''),...(state.people||[]).map(p=>option(p.name,p.id)));
  select.onchange=()=>{managerSelf=select.value;store('manager-self',select.value);perform(loadToday);};const note=el('div','notice today-profile');note.append(el('span','','Choose your profile to see the checks on your tasks and the work you delegated.'),select);body.append(ask||note);}
 const task=(item,reason,day)=>({text:item.text,task_id:item.id,reason,date:day,project:(item.effective_project_ids||[]).map(id=>projectShort(projectList().find(p=>p.id===id))).filter(Boolean).join(', ')});
 // Recent conversations (2026-12-18, Stitch): the last three ready meetings from the list the app already holds, as small
// cards with the duration in mono. No new read.
 let recentSection=null;const recent=(state.meetings||[]).filter(m=>m.status==='ready').slice(0,3);
 if(recent.length){const section=el('section','card daily-panel today-section today-recent'),head=el('div','card-heading'),list=el('div','today-recent-list');
  head.append(el('h2','','Recent conversations'),actionBtn('quiet small-action','All meetings',()=>openConversations()));
  for(const m of recent){const card=btn('today-recent-card','',()=>perform(()=>openMeeting(m.id))),top=el('span','today-recent-top');top.append(el('strong','',m.title),el('span','today-recent-time',m.duration?shortDuration(m.duration):''));
   card.append(top,el('span','hint',[date(m.created),projectList().find(p=>p.id===m.project_id)?.name].filter(Boolean).join(' · ')));list.append(card);}
  section.append(head,list);recentSection=section;}
// Upcoming meetings show only with a connected calendar and the setting on; a read error says so in its place.
 if(upcoming.enabled&&upcoming.connected){
  const events=upcoming.events||[],next=upcoming.error?null:events.find(event=>Date.parse(event.end)>Date.now()),later=events.filter(event=>event!==next);
  if(next)body.append(upNextCard(next,today));
  const section=el('section','card daily-panel today-section today-upcoming'),head=el('div','card-heading');
  head.append(el('h2','','Upcoming meetings'+(later.length?' · '+later.length:'')),actionBtn('quiet small-action','Refresh',()=>perform(async()=>{await api('/api/calendar/upcoming?refresh=1');await loadToday();})));section.append(head);
  if(upcoming.error)section.append(el('p','notice warning','The calendar could not be read: '+upcoming.error));
  else if(!events.length)section.append(emptyNote('No meetings with other people until the end of tomorrow.'));
  else if(!later.length)section.append(emptyNote('No other meetings until the end of tomorrow.'));
  for(const event of later)section.append(upcomingLine(event,today));
  body.append(section);
 }
 const sections=[
  ['Focus',groups.focus.map(item=>task(item,AtlantaTasks.STATES[AtlantaTasks.workflow(item)],item.due_date)),'',()=>openWorkView('mine')],
  ['Waiting for a decision',attention.groups.decisions||[],'',null],
  ['Checks due',attention.groups.checks||[],'',()=>openWorkView('followup')],
  ['Delegated work',groups.delegated.map(row=>task(row.item,row.reason+(waitingOnName(row.item)?' · waiting on '+waitingOnName(row.item):''),row.date)),'',()=>openWorkView('delegated')],
  ['Time to start',groups.starting.map(item=>task(item,item.start_date===today?'The planned start is today':'The planned start was '+date(item.start_date),item.due_date)),'',null],
  // Starts soon is a look ahead, not a call to act: it does not hide "Nothing else needs you now".
  ['Starts soon',groups.soon.map(item=>task(item,(Date.parse(item.start_date)-Date.parse(today))/864e5===1?'Starts tomorrow':'Starts '+date(item.start_date),item.due_date)),'',null,true],
  ['Ready to continue',groups.ready.map(item=>task(item,'Every task it waited for is finished',item.due_date)),'',null],
  ['Ready for review',groups.review.map(item=>({...task(item,'The work is delivered and waits for your check',item.due_date),action:'Review result'})),'',()=>openWorkView('review')],
  ['I promised to help',attention.groups.help||[],'',null],
  // Questions on Today (2026-12-19): the ones asked to the person, then the overdue ones asked to others.
  ['Questions for me',todayQuestions(today),'',()=>openQuestionsView('mine')],
 ];
 const split=AtlantaTasks.splitOnHold(sections.map(([,rows])=>rows),itemsData.items||[],{projects:projectList(),today,focus:groups.focus.map(item=>item.id)});split.sections.forEach((rows,i)=>{sections[i][1]=rows;});
 // One task, one card (2026-12-15): later sections add their reason to the first card instead of repeating the task.
 AtlantaTasks.mergeToday(sections.map(([,rows,,,ahead],i)=>({rows,keep:i===0||!!ahead}))).forEach((rows,i)=>{sections[i][1]=rows;});
 // An empty Focus is one button, not a section (2026-12-17): the work that needs the person comes first.
 if(!groups.focus.length)top.append(actionBtn('quiet small-action','Choose focus tasks',()=>perform(async()=>{taskFocusPicking=true;await openWorkView('mine');})));
 let shown=0;
 for(const [title,rows,empty,more,ahead] of sections){
  if(!rows.length&&!empty)continue;
  const section=el('section','card daily-panel today-section'),head=el('div','card-heading');head.append(el('h2','',title+(rows.length?' · '+rows.length:'')));
  if(more)head.append(actionBtn('quiet small-action',rows.length?'Show in My Work':'Open My Work',()=>perform(more)));
  section.append(head);if(!rows.length)section.append(emptyNote(empty));for(const row of rows)section.append(attentionLine(row));
  body.append(section);if(rows.length&&!ahead)shown++;
 }
 // A new library starts with its first steps (2026-12-19, Stitch): without a meeting and without work, Today shows how to
 // begin instead of "Nothing else needs you now".
 const fresh=!(state.meetings||[]).length&&!(itemsData.items||[]).length;
 if(fresh){const start=el('section','card today-start'),steps=el('div','today-start-steps');
  for(const [n,title,note,label,run] of [['01','Record a meeting','Atlanta records it and writes the transcript and notes.','New meeting',()=>$('new-meeting').click()],
   ['02','Import a recording','Bring an audio file or a transcript that you already have.','Import…',()=>perform(()=>openImport())],
   ['03','Add your people','Names, email and GitHub accounts, so notes and tasks know who is who.','Open People',()=>openSettings('speakers')]]){
   const step=el('div','today-start-step');step.append(el('span','today-start-n',n),el('strong','',title),el('p','hint',note),btn(n==='01'?'primary small-action':'secondary small-action',label,run));steps.append(step);}
  start.append(el('h2','','Start here'),steps);body.append(start);}
 else if(!shown)body.append(emptyNote('Nothing else needs you now.'));
 // Paused work does not call for action, but it never disappears without a word (2026-12-16).
 if(split.held.length){const held=el('details','today-on-hold');held.append(el('summary','',AtlantaUX.count(split.held.length,'task')+' in On hold projects'),el('p','hint','These tasks would show above if their project was active. Put one in Focus, or set its next check, to keep it in Today.'),...split.held.map(attentionLine));body.append(held);}
 if(split.finished?.length){const ended=el('details','today-on-hold today-finished');ended.append(el('summary','',AtlantaUX.count(split.finished.length,'open task')+' in finished projects'),el('p','hint','Their projects are Completed or Cancelled. Finish each task, move it to another project, or reopen the project.'),...split.finished.map(attentionLine));body.append(ended);}
 if(groups.inbox){const inbox=el('div','notice today-inbox');inbox.append(el('span','',AtlantaUX.count(groups.inbox,'proposed task')+' wait in the Inbox.'),actionBtn('secondary small-action','Open Inbox',()=>perform(()=>openWorkView('inbox'))));body.append(inbox);}
 // Two columns (2026-12-18, Spatial Dock): the meetings of the day stand left as a timeline and the work that needs the
 // person right. A narrow window keeps one column, meetings first; without a calendar the page keeps its one column.
 if(recentSection)body.append(recentSection);
 const day=[...body.children].filter(node=>node.matches('.today-up-next,.today-upcoming,.today-recent'));
 if(day.length){const columns=el('div','today-columns'),meetings=el('div','today-meetings'),work=el('div','today-work');
  work.append(...[...body.children].filter(node=>!node.matches('.today-glance,.today-top')&&!day.includes(node)));meetings.append(...day);columns.append(meetings,work);body.append(columns);}
}
// Opens My Work on one task view, as its view buttons do.
async function openWorkView(key){managerView=key;store('manager-view',key);workTab='task';inboxOnPurpose=key==='inbox';await $('open-tasks').onclick();}
function renderManagerAttention(data){
 const box=$('team-attention-panel');box.replaceChildren();
 const schedule=el('section','card daily-panel'),header=el('div','card-heading');
 header.append(el('h2','','Daily stand-ups'),actionBtn('primary small-action','Before the daily',()=>dailyOpen()));
 schedule.append(header);
 for(const series of data.series){
  const row=el('div','daily-row'),actions=el('div','action-group');
  actions.append(actionBtn('secondary small-action','Prepare',()=>dailyOpen(series.project_id,series.id)));
  if(series.latest)actions.append(actionBtn('quiet small-action','Review last daily',()=>openDailyReview(series.latest.id)));
  row.append(el('span','',series.project+' · '+series.name),actions);schedule.append(row);
 }
 box.append(schedule);
 const select=el('select');select.setAttribute('aria-label','My profile');select.append(option('Choose my profile…',''),...(state.people||[]).map(p=>option(p.name,p.id)));select.value=data.person_id||'';
 select.onchange=()=>{managerSelf=select.value;store('manager-self',select.value);perform(loadTeam);};const ask=selfPrompt(()=>perform(loadTeam));if(ask)box.append(ask);
 // The person and the counts in one row (2026-12-18, Stitch): the profile picker and a tile for each group. An empty group
 // takes no section (2026-12-17), so the page still starts with what needs the person.
 const GROUPS=[['decisions','Waiting for a decision','Decisions waiting'],['help','I promised to help','Promises open'],['checks','Results to check','Results to check']];
 const me=el('div','attention-me'),pick=el('label','today-tile attention-pick');pick.append(el('span','today-tile-label','Showing for'),select);me.append(pick);
 for(const [key,,label] of GROUPS){const count=(data.groups[key]||[]).length,tile=el('div','today-tile'+(count?key==='decisions'?' decision':' late':''));tile.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(count)),el('span','today-tile-note',count?'See below':key==='checks'&&!data.person_id?'Choose a profile':'Nothing now'));me.append(tile);}
 box.append(me);
 for(const [key,title] of GROUPS){
  const section=el('section','card daily-panel'),rows=data.groups[key]||[];
  if(!rows.length&&(key!=='checks'||data.person_id))continue;
  section.append(el('h2','',title+(rows.length?' · '+rows.length:'')));
  if(!rows.length)section.append(emptyNote('Choose your profile to see checks on tasks you own or follow.'));
  for(const row of rows)section.append(attentionLine(row));
  box.append(section);
 }
}

function renderPrepare(data) {
 const daily=data.meeting_type==='daily';
 $('prepare-title').textContent=daily?'Before the daily':'Prepare me';
 $('daily-before').hidden=!daily;
 if(daily)renderDailyBefore(data);
 renderFollowup(data);
 const last=data.meetings.at(-1);
 // A series title often already names its type ("SAP · Daily stand-up"); the type then shows once (2026-11-23).
 const type=typeOf(data.meeting_type), label=type.id==='general'||data.title.toLocaleLowerCase().includes(type.label.toLocaleLowerCase())?'':' · '+type.label;
 $('prepare-summary').textContent=data.meetings.length?data.title+label+' · '+data.meetings.length+(data.meetings.length===1?' meeting':' meetings')+' · last: '+withDate(last.title,last.date):data.title+label+' · no meetings yet';
 $('prepare-content').hidden=daily;
 // The preparation in numbers (2026-12-18, Stitch): meetings, open tasks, agenda items and the points of its sections, by
 // code from the saved notes. Before the daily has its own page and no tiles.
 const points=(data.sections||[]).reduce((sum,section)=>sum+section.items.length,0),tile=(label,value)=>{const t=el('div','today-tile');t.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(value)));return t;};
 $('prepare-tiles').hidden=daily||!data.meetings.length;$('prepare-tiles').replaceChildren(tile('Meetings',data.meetings.length),tile('Open tasks',data.tasks.length),tile('Agenda items',data.agenda.length),tile('Points to raise',points));
 const sources=list=>{const box=el('div','item-meetings');for(const source of list.filter(Boolean))box.append(sourceChip(source),sourceListen(source));return box;};
 $('prepare-sections-card').hidden=!data.sections?.length;
 $('prepare-sections').replaceChildren(...(data.sections||[]).map(section=>{const box=el('section','note-section'),head=el('h3','',section.title);head.append(el('span','prepare-count',String(section.items.length)));box.append(head,...section.items.map(entry=>{const row=el('div','prepare-question');row.append(el('p','',entry.text),sources([entry.source]));return row;}));return box;}));
 $('prepare-tasks-title').textContent=type.id==='incident'?'Open corrective actions':type.id==='daily'?'Open tasks by person':'Open tasks';
 $('prepare-agenda').replaceChildren(...data.agenda.map(entry=>{const item=el('li');item.append(el('span','agenda-title',entry.title));if(entry.sources.length)item.append(sources(entry.sources));return item;}));
 const today=state.task_summary?.today||new Date().toISOString().slice(0,10);
 $('prepare-tasks').replaceChildren(...(data.tasks.length?data.tasks.map(task=>{
  // A known task gets the shared task card. The hints of Prepare me join its metadata row.
  const full=itemsData?.items?.find(i=>i.id===task.item_id);
  if(full){const card=globalTaskRow(full,today,{select:false}),facts=card.querySelector('.tracked-meta');if(task.deadline)facts.append(el('span','hint','Said: '+task.deadline));if(task.stalled)facts.append(statusBadge({tone:'warn',label:'No change for '+task.idle_days+' days'}));if(task.not_started)facts.append(statusBadge({tone:'warn',label:'Not started on time'}));return card;}
  const [kind,label]=dueInfo(Object.assign({status:'open'},task),today), row=el('div','tracked-task '+kind), main=el('div','tracked-main'), meta=el('div','tracked-meta'), who=el('span','tracked-owner');
  who.append(avatar(task.owner||''),el('span','',task.owner||'No owner')); meta.append(who,el('span','due-label '+kind,task.due_date?label+' · '+date(task.due_date):label));
  if(task.deadline) meta.append(el('span','hint','Said: '+task.deadline));
  if(task.stalled) meta.append(el('span','hint','No change for '+task.idle_days+' days'));
  if(task.not_started) meta.append(el('span','hint','Not started on time · planned '+date(task.start_date)));
  main.append(el('p','tracked-text',task.text),meta,sources([task.source])); if(!task.source){const open=actionBtn('quiet','Open source-backed task',()=>openTaskPanel(task.item_id));main.append(open);}main.append(doneButton({id:task.item_id,text:task.text,revision:task.revision,status:'open',workflow_state:task.workflow_state}));row.append(el('span'),main); return row;}):[emptyNote('No open tasks.')]));
 // A daily goes person by person, so its tasks are grouped by owner.
 if(type.id==='daily'&&data.tasks.length){const rows=[...$('prepare-tasks').children],groups=new Map();data.tasks.forEach((task,i)=>{const owner=task.owner||'No owner';if(!groups.has(owner))groups.set(owner,[]);groups.get(owner).push(rows[i]);});
  $('prepare-tasks').replaceChildren(...[...groups].sort(([a],[b])=>(a==='No owner')-(b==='No owner')||a.localeCompare(b)).flatMap(([owner,list])=>[el('h3','prepare-owner',owner+' · '+list.length),...list]));}
 $('prepare-questions').replaceChildren(...(data.questions.length?data.questions.map(question=>{
  const row=el('div','prepare-question'); row.append(el('span','change-kind',question.kind==='decide'?'Needs a decision':'Open question'),el('p','',question.text),sources([question.source]));
  if(question.source?.meeting_id)row.append(actionBtn('secondary small-action prepare-answer','Answer…',()=>answerQuestion({text:question.text,source:{meeting_id:question.source.meeting_id,evidence_timestamp:question.source.timestamp||null}})));
  if(question.maybe_answered_by){row.classList.add('maybe-answered');row.append(el('p','hint','A later decision may answer it: '+question.maybe_answered_by.text),sources([question.maybe_answered_by.source]));}
  return row;}):[emptyNote('No open questions in the last meetings.')]));
 $('prepare-decisions').replaceChildren(...(data.decisions.length?data.decisions.map(decision=>{const row=el('div','prepare-question');row.append(el('p','',decision.text),sources([decision.source]));return row;}):[emptyNote('No accepted decisions yet. Accept decisions in Tasks & decisions.')]));
 $('prepare-proposed').replaceChildren();
 if(data.proposed.length){const box=el('details','item-history');box.append(el('summary','','Not confirmed yet · '+data.proposed.length));for(const decision of data.proposed){const row=el('div','prepare-question');row.append(el('p','',decision.text),sources([decision.source]));box.append(row);}$('prepare-proposed').append(box);}
}
// Search returns passages; "Answer from sources" writes an answer only from them.
const FIND_KINDS=[['','All'],['decisions','Decisions'],['tasks','Tasks'],['notes','Notes'],['transcript','Transcript']];
const RESULT_GROUPS=[['Decisions',['decision']],['Tasks',['task']],['Notes',['summary','next_step','question','observation','marker']],['Transcript',['transcript','draft']],['Meetings',['meeting']]];
const RESULT_LABELS={decision:'Decision',task:'Task',summary:'Summary',next_step:'Next step',question:'Question',observation:'Private observation',marker:'Marker',transcript:'Transcript',draft:'Live draft',meeting:'Meeting'};
const STATUS_LABELS={accepted:'Accepted',proposed:'Proposed',superseded:'Replaced',open:'Open',done:'Done',pending:'Waits for review'};
let findKind='';
function highlighted(snippet) { const box=el('p','result-text'); snippet.split(/(\x02[^\x03]*\x03)/).forEach(part=>box.append(part.startsWith('\x02')?el('mark','',part.slice(1,-1)):document.createTextNode(part))); return box; }
// A search result on the shared card: its meeting, its project, what kind of passage it is, and the passage with the match marked.
function resultRow(result) {
 const project=result.project_id&&projectList().find(p=>p.id===result.project_id),row=el('article','entity-card result-card '+result.kind),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta'),chips=el('div','entity-chips');
 if(project?.color){row.classList.add('has-project-line');row.style.setProperty('--project-color',project.color);}
 const title=btn('entity-title',withDate(result.meeting_title,result.meeting_date),()=>perform(async()=>{await openMeeting(result.meeting_id);if(result.timestamp&&detail.transcript.length)showMoment(result.timestamp);else switchTab('outcomes');}));title.title='Open the meeting at this moment';
 if(project)chips.append(projectChip(project,{full:true}));
 if(result.scope==='related')chips.append(statusBadge({tone:'muted',label:'Related discussion'}));else if(result.scope==='confirmed')chips.append(statusBadge({tone:'ok',label:'Put into the project'}));
 top.append(title,chips);
 meta.append(el('span','change-kind',RESULT_LABELS[result.kind]||result.kind));
 if(result.status)meta.append(el('span','decision-status '+result.status,STATUS_LABELS[result.status]||result.status));
 const facts=[result.speaker,result.timestamp].filter(Boolean);if(facts.length)meta.append(el('span','',facts.join(' · ')));
 meta.append(sourceListen(result));
 main.append(top,meta,highlighted(result.snippet));
 if(result.kind==='question'&&['open_questions','needs_decision'].includes(result.field))main.append(actionBtn('secondary small-action result-answer','Answer…',()=>answerQuestion({text:result.text,source:{meeting_id:result.meeting_id,evidence_timestamp:result.timestamp||null},item_id:result.item_id&&(itemsData?.items||[]).some(i=>i.id===result.item_id&&i.kind==='question')?result.item_id:null})));
 row.append(main);return row;
}
async function openFind(query) {
 if(!(await leaveEdits())) return; dirtyTranscript=dirtyNotes=false; selected=null; show('find'); renderLibrary();
 fillProjects($('find-project'),$('find-project').value,'All projects');
 $('find-kinds').replaceChildren(...FIND_KINDS.map(([key,label])=>{const button=btn(key===findKind?'selected':'',label);button.onclick=()=>{findKind=key;openFind($('find-query').value);};return button;}));
 if(query!==undefined) $('find-query').value=query;
 $('find-query').focus(); if($('find-query').value.trim()) perform(runFind);
}
let findSequence=0;
// A project scope (2026-12-20, Ask Atlanta PR 2): its meetings and the confirmed parts of other meetings; related
// discussions from every meeting only when the person turns them on, and marked as related.
function findRelated(){const project=$('find-project').value;$('find-related-field').hidden=!project||project==='__none__';return !$('find-related-field').hidden&&$('find-related').checked;}
// What the answer may read (2026-12-20, Ask Atlanta PR 3): one explicit context, checked again by the backend. A person
// context keeps work facts only; connected sources are never part of it in Phase 1.
const askChosenMeetings=new Set();
function drawAskContext(){
 const kind=$('find-context').value;$('find-series').hidden=kind!=='series';$('find-person').hidden=kind!=='person';$('find-range').hidden=kind!=='range';$('find-meetings').hidden=kind!=='meetings';
 if(kind==='series'&&!$('find-series').options.length)$('find-series').replaceChildren(...(state.projects?.series||[]).map(s=>option(s.name+(s.project_id?' · '+projectShort(projectList().find(p=>p.id===s.project_id)||{name:''}):' · team'),s.id)));
 if(kind==='person'&&!$('find-person').options.length)$('find-person').replaceChildren(...personOptions(state.people||[]));
 if(kind==='meetings'){const words=$('find-meetings-search').value.trim().toLocaleLowerCase(),rows=(state.meetings||[]).filter(m=>!words||m.title.toLocaleLowerCase().includes(words)).slice(0,200);
  $('find-meetings-list').replaceChildren(...rows.map(m=>{const label=el('label','project-choice'),check=el('input');check.type='checkbox';check.checked=askChosenMeetings.has(m.id);check.onchange=()=>{check.checked?askChosenMeetings.add(m.id):askChosenMeetings.delete(m.id);};label.append(check,document.createTextNode(withDate(m.title,m.started_at||m.created)));return label;}));}
}
function askScope(){
 const kind=$('find-context').value,project=$('find-project').value;
 if(kind==='project'&&project&&project!=='__none__')return {kind:'project',project_id:project,related:findRelated()};
 if(kind==='series'&&$('find-series').value)return {kind:'series',series_id:$('find-series').value};
 if(kind==='person'&&$('find-person').value)return {kind:'person',person_id:$('find-person').value};
 if(kind==='range'&&$('find-from').value&&$('find-to').value)return {kind:'range',from:$('find-from').value,to:$('find-to').value};
 if(kind==='meetings'&&askChosenMeetings.size)return {kind:'meetings',meeting_ids:[...askChosenMeetings]};
 if(kind!=='all')throw new Error(kind==='project'?'Choose a project in the project list first.':kind==='meetings'?'Choose at least one meeting.':kind==='range'?'Choose both dates of the period.':'Choose the '+kind+' first.');
 return {kind:'all'};
}
$('find-context').onchange=drawAskContext;$('find-meetings-search').oninput=drawAskContext;
async function runFind() {
 findRelated();const query=$('find-query').value.trim(),sequence=++findSequence; $('find-results').replaceChildren(); if(!query) return;
 const results=await api('/api/find?'+new URLSearchParams({q:query,kind:findKind,project:$('find-project').value,...(findRelated()?{related:'1'}:{})}));
 // A slower answer to an earlier search must not replace the newer results.
 if(sequence!==findSequence)return;
 if(!results.length){$('find-results').append(el('p','empty-content card find-empty','Nothing matches. Try fewer or other words.'));return;}
 for(const [title,kinds] of RESULT_GROUPS) { const rows=results.filter(r=>kinds.includes(r.kind)); if(!rows.length) continue;
  const group=el('section','result-group'),list=el('div','entity-list'); list.append(...rows.map(resultRow)); group.append(el('h2','',title+' · '+rows.length),list); $('find-results').append(group); }
}
let askController=null;
// The evidence of an answer (2026-12-20, Ask Atlanta PR 1): how much of what matched the answer uses, and each passage as it
// goes to the model, transcript windows with their turns. Incomplete coverage is said, never hidden.
// Claims with their sources (2026-12-20, Ask Atlanta PR 7): each statement says what it is — a confirmed fact, something said
// or written in a meeting, or an AI interpretation — and cites its passages with their moments and playback.
const CLAIM_LABELS={confirmed:['ok','Confirmed'],reported:['muted','Said in a meeting'],interpretation:['warn','AI interpretation']};
function citeChips(numbers,sources){const box=el('span','item-meetings claim-sources');for(const n of numbers){const source=sources[n-1];if(!source)continue;const chip=sourceChip(source);chip.textContent='['+n+'] '+chip.textContent;box.append(chip,sourceListen(source));}return box;}
function answerBlock(ai,sources){
 const box=el('div','ai-answer-body');
 if(ai.claims?.length){const list=el('ul','answer-claims');for(const claim of ai.claims){const row=el('li','answer-claim'),[tone,label]=CLAIM_LABELS[claim.kind]||CLAIM_LABELS.interpretation;row.append(statusBadge({tone,label}),el('span','answer-claim-text',claim.text),citeChips(claim.sources,sources));list.append(row);}box.append(list);}
 else{box.append(markdownBlock(ai.answer));const cites=citeChips(ai.cited,sources);cites.prepend(el('span','hint','Sources'));box.append(cites);}
 return box;
}
function coverageText(c){if(!c)return '';const parts=['Uses '+AtlantaUX.count(c.used,'passage')+' from '+AtlantaUX.count(c.meetings_used,'meeting')];
 if(!c.complete)parts.push(c.matched+' matches in '+AtlantaUX.count(c.meetings_matched,'meeting')+'; the rest did not fit. Ask a narrower question for more.');return parts.join(' · ');}
function askEvidence(result){
 if(!result.sources?.length)return [];const box=el('details','ask-evidence');box.append(el('summary','','Evidence for the answer · '+AtlantaUX.count(result.sources.length,'passage')));
 result.sources.forEach((source,i)=>{const row=el('div','ask-evidence-row'),chips=el('div','item-meetings');const chip=sourceChip(source);chip.textContent='['+(i+1)+'] '+chip.textContent;chips.append(chip,sourceListen(source));row.append(chips,el('p','ask-evidence-text',source.text));box.append(row);});
 return [el('p','hint ask-coverage',coverageText(result.coverage)),box];
}
// Approval of a conversation (2026-12-20, Ask Atlanta PR 4): one preview names the provider, model, endpoint, context,
// the kinds of passages in and out, and the size. Follow-ups in the same context and model reuse it; the backend refuses a
// request that reads more, and the page then asks again.
let askApproval=null;
function askPreviewText(p){return ['Send this question and its passages to the AI?','Provider: '+({local:'Configured API',openai:'OpenAI'}[p.target.provider]||p.target.provider)+' · '+p.target.model+' · '+p.target.endpoint,'Reads: '+p.scope.label,
 'Includes: '+p.included.join(', '),'Never included: '+p.excluded.join('; '),'Eligible: '+AtlantaUX.count(p.meetings,'meeting')+' · '+AtlantaUX.count(p.passages,'passage')+' · the first request sends '+AtlantaUX.count(p.sent_passages,'passage')+', about '+p.characters.toLocaleString('en-GB')+' characters',p.note].join('\n');}
async function askApprovalFor(question,scope){
 const key=JSON.stringify(scope);if(askApproval?.key===key)return askApproval.token;
 const preview=await api('/api/ask/preview',{question,scope});
 if(!(await ask(askPreviewText(preview),{ok:'Send to '+preview.target.model,cancel:'Not now'})))return null;
 askApproval={key,token:preview.approval};return preview.approval;
}
// The check for confirmed decisions and the passages come at once; the written answer can take minutes.
async function runAsk() {
 const question=$('find-query').value.trim(); if(!question) return;
 askController?.abort(); const controller=askController=new AbortController();
 const box=$('find-answer'), project=$('find-project').value; box.hidden=false; box.replaceChildren(el('p','hint','Searching…'));
 const related=findRelated(),scope=askScope(),result=await api('/api/ask',{question,project,ai:false,related,scope});
 $('find-also').hidden=!result.also_searched?.length;$('find-also').textContent=result.also_searched?.length?'Also searched: '+result.also_searched.join(', '):'';
 box.replaceChildren(el('p','eyebrow','Answer from your meetings'),el('h2','',result.question),el('p','hint ask-context-label','Reads: '+(result.scope?.label||'All meetings')));
 const list=entries=>{const wrap=el('div');for(const entry of entries){const row=el('div','prepare-question'),chips=el('div','item-meetings');chips.append(sourceChip(entry),sourceListen(entry));row.append(el('p','',entry.text),chips);wrap.append(row);}return wrap;};
 if(result.decision_question) {
  const status=el('div','decision-check '+(result.confirmed.length?'ok':'none'));
  status.append(el('strong','',result.confirmed.length?'✓ Confirmed decision found':'No confirmed decision found'));
  box.append(status); if(result.confirmed.length) box.append(list(result.confirmed));
  if(result.proposed.length) box.append(el('p','hint','Proposed or waiting for review, not confirmed:'),list(result.proposed));
 }
 const written=el('div','ai-answer'); box.append(written,...askEvidence(result)); await runFind();
 if(!result.sources.length){written.append(el('p','hint','Nothing in your meetings matches this question.'));return;}
 if(result.provider==='none'){written.append(el('p','hint','Choose a notes provider in Settings → Notes & AI to get a written answer. The passages below are the sources.'));return;}
 const approval=await askApprovalFor(question,scope);if(!approval){written.append(el('p','hint','Nothing was sent to the AI.'));return;}
 const waiting=el('p','hint'), stop=el('button','quiet','Stop waiting'), started=Date.now(); stop.type='button'; stop.onclick=()=>controller.abort();
 const tick=()=>{waiting.textContent='Writing the answer from '+result.sources.length+' passages · '+Math.round((Date.now()-started)/1000)+' s. A local model can take several minutes.';};
 tick(); const timer=setInterval(tick,1000); written.append(waiting,stop);
 try {
  const response=await fetch('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,project,related,scope,approval}),signal:controller.signal});
  const full=await response.json();
  if(response.status===409&&/Approve/.test(full.error||'')){askApproval=null;written.replaceChildren(el('p','notice',full.error),actionBtn('secondary small-action','Review and send',()=>runAsk()));return;}
  if(!response.ok) throw new Error(full.error||'Request failed');
  written.replaceChildren();
  if(full.ai?.found)written.append(answerBlock(full.ai,full.sources));
  else if(full.ai) written.append(el('p','hint','The found passages do not answer this question.'));
  else if(full.ai_error) written.append(el('p','notice warning','No written answer: '+full.ai_error));
 } catch(e) {
  if(e.name!=='AbortError') throw e;
  written.replaceChildren(el('p','hint','You stopped waiting. The model server may still finish this request before it starts the next one.'));
 } finally { clearInterval(timer); }
}

// Ask Atlanta (2026-12-20, Ask Atlanta PR 5): one panel beside every page, no new destination. The context comes from the
// page and can be changed; a new context starts a new chat. Follow-ups carry the earlier turns as data, inside the approval.
let askChat={scopeKey:null,turns:[]},askPanelContexts=[],askSelection=null;
const ASK_SUGGESTIONS=['What was decided?','What remains unresolved?','What did I promise?','What are the risks?','What changed?'];
// Ask AI on a selection (2026-12-20, Ask Atlanta PR 6): the selected words are the only source; nothing is made from the
// answer by itself, so a commitment or a risk stays a suggestion until the person acts on it.
const SELECTION_SUGGESTIONS=['Explain this','Summarize this','What is being requested?','Is this a commitment or a decision?','What are the risks?','What information is missing?'];
function askAboutSelection(){
 let text='',start=null;
 if(excerptSelection){const rows=(detail?.transcript||[]).slice(excerptSelection.first,excerptSelection.last+1);text=rows.map(r=>'['+time(r.start)+'] '+(r.speaker||'Speaker')+': '+r.text).join('\n');start=rows[0]?.start??null;}
 else if(notesSelection)text=notesSelection.quote;
 if(!text.trim()||!detail)return;
 askSelection={meeting_id:detail.id,text:text.slice(0,6000),start};$('selection-toolbar').hidden=true;askChat={scopeKey:null,turns:[]};openAskPanel();$('ask-context').value='selection';renderAskPanel();
}
function askContexts(){
 const list=[];
 if(view==='detail'&&detail&&askSelection?.meeting_id===detail.id)list.push(['selection','The selected text',{kind:'selection',meeting_id:askSelection.meeting_id,text:askSelection.text,start:askSelection.start}]);
 if(view==='detail'&&detail){list.push(['meeting','This meeting',{kind:'meeting',meeting_id:detail.id}],['transcript','Its transcript',{kind:'transcript',meeting_id:detail.id}],['notes','Its notes',{kind:'notes',meeting_id:detail.id}]);
  if(detail.series_id)list.push(['series','Its series',{kind:'series',series_id:detail.series_id}]);if(detail.project_id)list.push(['project','Its project',{kind:'project',project_id:detail.project_id,related:false}]);}
 const project=view==='projects'?$('workspace-project').value:'';
 if(project&&project!=='__none__')list.push(['project','This project · assigned and confirmed',{kind:'project',project_id:project,related:false}],['project-related','This project · with related discussions',{kind:'project',project_id:project,related:true}]);
 list.push(['all','All meetings',{kind:'all'}]);return list;
}
function openAskPanel(){
 const previous=$('ask-context').value;askPanelContexts=askContexts();$('ask-context').replaceChildren(...askPanelContexts.map(([value,label])=>option(label,value)));
 $('ask-context').value=askPanelContexts.some(c=>c[0]===previous)?previous:askPanelContexts[0][0];
 $('ask-panel').hidden=false;$('ask-open').setAttribute('aria-expanded','true');document.body.classList.add('ask-open');renderAskPanel();$('ask-panel-input').focus();
}
function closeAskPanel(){$('ask-panel').hidden=true;$('ask-open').setAttribute('aria-expanded','false');document.body.classList.remove('ask-open');}
function askPanelScope(){return (askPanelContexts.find(c=>c[0]===$('ask-context').value)||[])[2]||{kind:'all'};}
// Saved chats (2026-12-20, Ask Atlanta PR 8): on this Mac only, never in search, exports or another chat's context. A
// temporary chat is never saved. A reopened chat marks the answers whose evidence changed; a new question asks for approval
// again after a restart, because approvals live in memory.
async function saveAskChat(){
 if($('ask-temporary').checked||!askChat.turns.some(t=>t.result))return;
 const option=[...$('ask-context').options].find(o=>o.value===$('ask-context').value);
 const saved=await api('/api/ask/chats/save',{id:askChat.id||null,title:askChat.title||null,scope:askPanelScope(),scope_label:option?.textContent||'',turns:askChat.turns.filter(t=>t.state==='done')});
 askChat.id=saved.id;askChat.title=saved.title;
}
async function drawAskHistory(){
 const rows=await api('/api/ask/chats'),box=$('ask-history-list');box.replaceChildren();
 if(!rows.length)box.append(el('p','hint','No saved chats.'));
 for(const row of rows){const line=el('div','ask-history-row'),open=btn('quiet ask-history-open',row.title,()=>perform(()=>openAskChat(row.id)));open.title=row.scope_label+' · '+AtlantaUX.count(row.turns,'question');
  line.append(open,btn('quiet small-action','Rename',()=>perform(async()=>{const title=await ask('Title of the chat',{value:row.title,ok:'Rename'});if(title?.trim()){await api('/api/ask/chats/rename',{id:row.id,title});if(askChat.id===row.id)askChat.title=title.trim();await drawAskHistory();}})),
   btn('quiet danger-text small-action','Delete',()=>perform(async()=>{if(!(await ask('Delete the chat "'+row.title+'"?',{ok:'Delete',danger:true})))return;await api('/api/ask/chats/delete',{id:row.id});if(askChat.id===row.id){askChat={scopeKey:null,turns:[]};renderAskPanel();}await drawAskHistory();})));box.append(line);}
}
async function openAskChat(id){
 const chat=await api('/api/ask/chat?id='+encodeURIComponent(id));
 askPanelContexts=[['saved',chat.scope_label||'The saved context',chat.scope],...askContexts().filter(c=>c[0]!=='saved')];
 $('ask-context').replaceChildren(...askPanelContexts.map(([value,label])=>option(label,value)));$('ask-context').value='saved';
 askChat={id:chat.id,title:chat.title,scopeKey:JSON.stringify(chat.scope),turns:chat.turns.map(t=>({...t,state:'done',note:t.evidence_changed?'The evidence of this answer changed since it was given. Ask again for a current answer.':t.note}))};
 $('ask-history').open=false;$('ask-temporary').checked=false;renderAskPanel();
}
function renderAskPanel(){
 const box=$('ask-messages');box.replaceChildren();
 for(const turn of askChat.turns){
  const item=el('article','ask-turn');item.append(el('p','ask-question',turn.question));
  if(turn.state==='asking')item.append(el('p','hint','Reading the passages…'));
  const r=turn.result;
  if(r?.ai?.found)item.append(answerBlock(r.ai,r.sources));
  else if(r?.ai)item.append(el('p','hint','The found passages do not answer this question.'));
  if(r)item.append(...askEvidence(r));
  if(turn.note)item.append(el('p','notice ask-note',turn.note));
  box.append(item);
 }
 const selected=$('ask-context').value==='selection';if(selected&&askSelection&&!askChat.turns.length)box.append(el('blockquote','ask-selection',askSelection.text));
 $('ask-suggestions').replaceChildren(...(askChat.turns.length?[]:(selected?SELECTION_SUGGESTIONS:ASK_SUGGESTIONS).map(text=>btn('quiet small-action',text,()=>perform(()=>sendAskPanel(text))))));
 box.scrollTop=box.scrollHeight;
}
async function sendAskPanel(question){
 question=question.trim();if(!question)return;const scope=askPanelScope(),key=JSON.stringify(scope);
 if(askChat.scopeKey!==key)askChat={scopeKey:key,turns:[]};
 const turn={question,state:'asking',at:new Date().toISOString()};askChat.turns.push(turn);renderAskPanel();
 try{
  if(!['local','openai'].includes(state.settings?.summarizer)){turn.result=await api('/api/ask',{question,scope,ai:false});turn.note='No AI provider is set, so these are the passages only.';}
  else{const approval=await askApprovalFor(question,scope);
   if(!approval)turn.note='Nothing was sent to the AI.';
   else{const history=askChat.turns.slice(0,-1).filter(t=>t.answer).map(t=>({question:t.question,answer:t.answer}));turn.result=await api('/api/ask',{question,scope,approval,history});turn.answer=turn.result.ai?.found?turn.result.ai.answer:null;}}
 }catch(problem){if(problem.status===409){askApproval=null;turn.note=problem.message+' Ask again to review what is sent.';}else turn.note=problem.message;}
 finally{turn.state='done';renderAskPanel();}
 if(turn.result)await saveAskChat().catch(problem=>{turn.note=(turn.note?turn.note+' ':'')+'The chat was not saved: '+problem.message;renderAskPanel();});
}
$('ask-open').prepend(icon('sparkle'));$('ask-open').onclick=()=>$('ask-panel').hidden?openAskPanel():closeAskPanel();$('ask-close').onclick=closeAskPanel;
$('ask-history').addEventListener('toggle',()=>{if($('ask-history').open)perform(drawAskHistory);});
$('ask-new').onclick=()=>{askChat={scopeKey:null,turns:[]};renderAskPanel();$('ask-panel-input').focus();};
$('ask-context').onchange=()=>{askChat={scopeKey:null,turns:[]};renderAskPanel();};
$('ask-panel-form').onsubmit=event=>{event.preventDefault();const question=$('ask-panel-input').value;$('ask-panel-input').value='';perform(()=>sendAskPanel(question));};
$('ask-panel-input').onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();$('ask-panel-form').requestSubmit();}};
function renderProcessingTime(){
 if(!detail)return;
 const d=detail, active=d.status==='processing', now=Date.now()/1000;
 const elapsed=active&&d.processing_started_at?Math.max(0,now-d.processing_started_at):d.processing_elapsed||0;
 const timings=Object.entries(d.processing_timings||{}).map(([name,seconds])=>name+': '+time(seconds));
 $('processing-details').hidden=!d.processing_stage;$('processing-time').hidden=false;
 $('processing-time').textContent=d.processing_stage+' · '+time(elapsed)+(active&&d.processing_stage_started_at?' · this stage '+time(Math.max(0,now-d.processing_stage_started_at)):'')+(timings.length?'\n'+timings.join('\n'):'')+usageLines(d.ai_usage);
}
// The AI requests of this meeting in numbers (2026-12-16): a cut answer or a repeated request explains a long run.
const USAGE_LABELS={summarize:'Notes',correct:'Transcript correction',analytics:'Topics',task_matching:'Task matching',title:'Title',team_analysis:'Team analysis',meeting_changes:'Comparison',daily_work:'Increment'};
function usageLines(runs){
 const total=(rows,key)=>rows.every(row=>row[key]===null)?'not reported':rows.reduce((sum,row)=>sum+(row[key]||0),0).toLocaleString('en-GB');
 const lines=(runs||[]).slice(-8).reverse().map(run=>{const rows=run.requests,count=result=>rows.filter(row=>row.result===result).length;
  return (USAGE_LABELS[run.action]||run.action)+' · '+AtlantaUX.dateTime(run.at)+' · '+AtlantaUX.count(rows.length,'request')+(count('cut')?' · '+count('cut')+' cut at the output limit':'')+(count('failed')?' · '+count('failed')+' failed':'')+' · tokens in '+total(rows,'input_tokens')+', out '+total(rows,'output_tokens')+' · longest '+time(Math.max(...rows.map(row=>row.seconds)))+' · '+[...new Set(rows.map(row=>row.model))].join(', ');});
 return lines.length?'\n\nAI requests\n'+lines.join('\n'):'';
}
// The elapsed time only moves while a job runs, so a finished meeting costs no layout per second (2026-12-07).
let processingPainted=false;
setInterval(()=>{if(document.hidden||view!=='detail')return;const active=detail?.status==='processing';if(active||processingPainted){renderProcessingTime();processingPainted=active;}},1000);
// A calendar link reaches the desktop window through atlanta://; open the meeting in place.
window.addEventListener('desktop-open',event=>{const id=String(event.detail?.meeting||'');if(/^[a-f0-9]{32}$/.test(id))perform(()=>openMeeting(id));});
window.addEventListener('desktop-status',event=>{desktopStatus=String(event.detail||'');setConnection(desktopStatus);error(desktopStatus);});
$('cancel-processing').onclick=()=>perform(async()=>{await api('/api/meetings/'+selected+'/cancel',{});toast('Cancellation requested');await openMeeting(selected,true);});
// Profiles fill the form; nothing changes until Save settings.
const PROFILES={
 fast:{provider:'local','local-model':'large-v3-turbo','live-enabled':false,'transcript-correction':'none','diarization-enabled':false,'whisper-vad':true},
 balanced:{provider:'local','local-model':'large-v3-turbo','live-enabled':true,'transcript-correction':'none','diarization-enabled':true,'whisper-vad':true},
 best:{provider:'local','local-model':'large-v3','live-enabled':true,'transcript-correction':'local','diarization-enabled':true,'whisper-vad':true},
};
const CLOUD_FIELDS=['provider','summarizer','transcript-correction','title-provider'];
function applyProfile(name){
 if(name==='private'){for(const id of CLOUD_FIELDS)if(['openai','elevenlabs','mai'].includes($(id).value))$(id).value='local';}
 else for(const [id,value] of Object.entries(PROFILES[name]))$(id)[typeof value==='boolean'?'checked':'value']=value;
 if(name==='fast'&&/qwen3\.5/i.test($('local-ai-model').value))$('local-ai-reasoning').value='none';
 settingsFields();markProfile();toast('Profile filled in. Save settings to apply.');
}
// Fast, Balanced and Best quality are one choice: the first that fits the fields is selected, or none (custom settings).
// Maximum privacy is a property of the settings, not a choice among them: it shows "In effect" when no step uses a cloud provider.
function markProfile(){
 const fits=name=>name==='private'?CLOUD_FIELDS.every(id=>!['openai','elevenlabs','mai'].includes($(id).value)):Object.entries(PROFILES[name]).every(([id,value])=>(typeof value==='boolean'?$(id).checked:$(id).value)===value);
 const chosen=['fast','balanced','best'].find(fits);
 for(const b of document.querySelectorAll('.profile')){
  const privacy=b.dataset.profile==='private',on=privacy?fits('private'):b.dataset.profile===chosen;
  b.classList.toggle('selected',!privacy&&on);b.classList.toggle('in-effect',privacy&&on);b.setAttribute('aria-pressed',String(!privacy&&on));
 }
}
for(const b of document.querySelectorAll('.profile'))b.onclick=()=>applyProfile(b.dataset.profile);
$('settings-form').addEventListener('change',markProfile);
function showAdvanced(on){$('settings-advanced').checked=on;$('settings-form').classList.toggle('simple',!on);store('settings-advanced',on?'1':'');}
$('settings-advanced').onchange=()=>showAdvanced($('settings-advanced').checked);
showAdvanced(stored('settings-advanced')==='1');

$('find-form').onsubmit=event=>{event.preventDefault();$('find-answer').hidden=true;perform(runFind);};
$('find-ask').onclick=()=>perform(runAsk);
$('find-project').onchange=()=>perform(runFind);$('find-related').onchange=()=>perform(runFind);
$('open-find').onclick=()=>openFind();
// The server says when something changed; the tab loads data only then, and not at all while it is hidden.
let events=null, refreshing=false, refreshPending=false, pendingChanged=[];
// changed is the list of meetings that changed, or null for "anything may have changed".
async function refresh(changed) {
 if(refreshing){refreshPending=true;pendingChanged=pendingChanged===null||changed===null?null:[...pendingChanged,...changed];return;}
 refreshing=true;
 try {
  state=await api('/api/state'); renderState();
  // The first route loads its own view; reloading it here would download the same payload twice.
  let routed=false;
  if(!initialRouteHandled){initialRouteHandled=true;routed=true;await perform(applyRoute);}
  if(view==='calendar')renderCalendar();
  if(view==='tasks'&&!routed) await loadTasks();
  if(view==='detail'&&selected&&!routed&&!hasEdits()&&(!changed||changed.includes(selected))) {
   const key=selected,request=readers.start('meeting-refresh'),generation=meetingLoadSequence;
   const fresh=await api('/api/meetings/'+key);const fingerprint=JSON.stringify(fresh);
   if(view!=='detail'||selected!==key||generation!==meetingLoadSequence||!readers.current(request))return;
   if(hasEdits()){if(fingerprint!==lastFingerprint){detailChangedWhileEditing=true;$('detail-refresh-notice').hidden=false;}return;}
   if(fingerprint!==lastFingerprint){const firstNotes=!detail.minutes&&!!fresh.minutes&&fresh.status==='ready'&&meetingTab==='transcript';detail=fresh;lastFingerprint=fingerprint;if(notesEditing)notesBase=structuredClone(fresh.minutes);renderDetail();if(firstNotes)switchTab(defaultMeetingTab(fresh));}
  }
 } catch(e) { setConnection(disconnectedMessage()); }
 finally { refreshing=false; if(refreshPending){const next=pendingChanged;refreshPending=false;pendingChanged=[];refresh(next);} }
}
let lastLive=null;
function showLive(values) {
 if(values.preview_level!==undefined){showLevel('setup-meter',values.preview_level);return;}
 lastLive=values;
 if(!state?.active||state.active.id!==values.meeting_id) return;
 state.active.duration=Math.max(state.active.duration||0,values.duration); state.active.level=values.level;
 $('timer').textContent=time(state.active.duration); showLevel('recording-meter',values.level||0);
 if(!$('recording-bar').hidden){$('bar-timer').textContent=$('timer').textContent;showLevel('bar-meter',values.level||0);}
}
function listen() {
 if(events||document.hidden) return;
 events=new EventSource('/api/events');
 events.addEventListener('hello',()=>refresh(null));
 events.addEventListener('state',event=>refresh(JSON.parse(event.data).changed));
 events.addEventListener('live',event=>showLive(JSON.parse(event.data)));
 events.onerror=()=>{ setConnection(disconnectedMessage()); };
}
document.addEventListener('visibilitychange',()=>{ if(document.hidden){events?.close();events=null;} else listen(); });
// The microphone list is scanned only while the new-meeting form is visible.
setInterval(()=>{ if(view!=='setup'||document.hidden||!state) return;
 api('/api/devices').then(result=>{if(JSON.stringify(result.devices)!==JSON.stringify(state.devices)||result.device_error!==state.device_error){state.devices=result.devices;state.device_error=result.device_error;renderState();}}).catch(()=>{}); },3000);
$('open-tasks').onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;show('tasks');lastTasks='';await loadTasks();
 // My Work opens on All tasks when the saved view is an empty Inbox (2026-11-12); a link to the Inbox still opens it.
 const waiting=(itemsData?.graph?.proposals||[]).some(p=>p.state==='pending')||(itemsData?.items||[]).some(i=>i.acceptance_state==='proposed'&&!i.dismissed);
 if(managerView==='inbox'&&!inboxOnPurpose&&!waiting){managerView='all';store('manager-view','all');}inboxOnPurpose=false;showWorkTab(workTab);renderLibrary();if(workTab!=='review')perform(loadReviewQueue);});
for(const link of document.querySelectorAll('.source-link'))link.onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;workTab=link.dataset.source;await $('open-tasks').onclick();});
$('open-analytics').onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;show('analytics');await loadAnalytics();renderLibrary();});
$('analytics-apply').onclick=()=>perform(loadAnalytics);
$('analytics-reset').onclick=()=>perform(async()=>{for(const id of ['analytics-from','analytics-to','analytics-speaker','analytics-topic'])$(id).value='';await loadAnalytics();});
// Reset filters: every filter and the task view (they change the results); the search stays.
// Clear all: also the search, back to the first state. "This is me" is who you are, not a filter: neither clears it.
function resetTaskFilters({all=false}={}){
 taskWorkflow=sourceFilter='';$('work-project').value=$('task-owner').value='';statusFilter.task='open';statusFilter.decision='current';
 for(const key of ['tasks-workflow','tasks-source','tasks-project','tasks-owner'])store(key,'');store('tasks-status','open');
 managerView='all';store('manager-view','all');
 if(all){store('task-search','');taskSelecting=false;taskSelection.clear();}
 renderTasks();
}
$('task-reset-filters').onclick=()=>resetTaskFilters();
$('work-project').onchange=()=>{store('tasks-project',$('work-project').value);renderTasks();};
$('task-owner').onchange=()=>{store('tasks-owner',$('task-owner').value);renderTasks();};
// Transcript rows grow with their text instead of showing an inner scroll bar.
document.addEventListener('input',event=>{const area=event.target;if(area.matches?.('.segment textarea')){area.style.height='auto';area.style.height=area.scrollHeight+2+'px';}});
$('new-meeting').onclick=async()=>{const context=view==='prepare'?{project_id:prepareScope.project||null,series_id:prepareScope.series||null,meeting_type:prepareScope.type||'general'}:view==='projects'?{project_id:$('workspace-project').value==='__none__'?null:$('workspace-project').value||null}:view==='detail'?{project_id:detail.project_id||null,series_id:detail.series_id||null,meeting_type:detail.meeting_type||'general'}:{};const project=contextProject();if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;show(state?.active?'recording':'setup');window.scrollTo(0,0);if(state?.active)selected=state.active.id;else{if(project){fillProjects($('record-project'),project,'No project');fillSeries($('record-series'),project,'','No series');renderRecordMore();}renderTranscriptionTiming(true);captureContext=context;if(Object.keys(context).length)applyCaptureSetup(recordingSetupDraft(context),false);renderCaptureSetup();}renderLibrary();};
$('record-form').addEventListener('change',()=>{renderReadiness();renderRecordMore();});
{const mode=document.querySelector(`input[name=mode][value="${stored('record-mode')}"]`);if(mode)mode.checked=true;}
for(const radio of document.querySelectorAll('input[name=mode]'))radio.onchange=()=>{$('mode-help').textContent=radio.value==='online'?'Captures audio from all Mac apps plus your microphone. Use headphones to avoid echo. macOS requires Screen & System Audio Recording permission.':'Place your iPhone near the centre of the table, or use your Mac microphone.';};
// A remembered meeting type shows its own help text.
document.querySelector('input[name=mode]:checked')?.onchange?.();
// Typed capture and import text is lost on navigation too, so it counts as an edit until the form is sent (2026-12-07).
for(const [id,key] of [['meeting-title','capture-setup'],['import-text','import-text'],['marker-note','marker-note']])$(id).addEventListener('input',()=>editorDirty.set(key,!!$(id).value.trim()));
$('check-mic').onclick=()=>perform(async()=>{await api('/api/check-mic',{device:Number($('microphone').value),device_name:$('microphone').selectedOptions[0]?.textContent});toast('Microphone test started · 10 seconds');});
$('microphone').onchange=()=>{captureWantedMic=null;renderState();};
// The microphone test stands beside the readiness tiles (2026-12-18, Stitch), not only in the closed options.
$('readiness-test-mic').onclick=()=>$('check-mic').click();
// Level bars (2026-12-18, Stitch): the last 18 level values as bars, so the person sees the voice move. They draw the
// values the app already reads, on this Mac; the <meter> keeps the value for assistive technology.
const levelHistory={};
function showLevel(id,value){
 $(id).value=value;const boxes=document.querySelectorAll('.level-bars[data-meter="'+id+'"]');if(!boxes.length)return;
 const history=levelHistory[id]??=Array(18).fill(0);history.push(Math.max(0,Math.min(1,Number(value)||0)));history.shift();
 for(const box of boxes){if(box.children.length!==history.length)box.replaceChildren(...history.map(()=>el('i')));history.forEach((level,i)=>box.children[i].style.setProperty('--level',level.toFixed(3)));}
}
$('record-form').onsubmit=event=>{event.preventDefault();perform(async()=>{pending=true;$('start').disabled=true;editorDirty.clear('capture-setup');store('record-mode',document.querySelector('input[name=mode]:checked').value);store('record-mic',$('microphone').selectedOptions[0]?.textContent||'');try{const m=await api('/api/start',{title:$('meeting-title').value,mode:document.querySelector('input[name=mode]:checked').value,device:Number($('microphone').value),device_name:$('microphone').selectedOptions[0]?.textContent,fallback_device_name:$('fallback-microphone').value,transcription_timing:$('transcription-timing').value,project_id:$('record-project').value||null,series_id:$('record-series').value||null,meeting_type:$('record-type').value||null});selected=m.id;state.active=m;renderState();show('recording');}finally{pending=false;}});};
async function importTranscript(text,filename,modified=null) {
 if(!(await approveImport(filename||'pasted transcript')))return;
 activityStep('Importing the transcript and building analytics');
 const d=await api('/api/import',{text,filename,modified,scope:importScope()});activityStep('Opening the meeting');
 $('import-file').value='';$('import-text').value='';editorDirty.clear('import-text');$('import-button').disabled=$('import-paste-button').disabled=true;
 toast('Transcript imported · '+d.transcript.length+' segments');state=await api('/api/state');renderState();await openMeeting(d.id,true);
}
$('import-file').onchange=()=>{$('import-button').disabled=!$('import-file').files.length;};
const AUDIO_FILE=/\.(m4a|mp3|wav|aac|ogg|opus|flac|webm|mp4|mov|caf|aiff?|amr|3gp)$/i;
// XMLHttpRequest reports upload progress; a long phone recording takes a while to send.
function uploadAudio(file) {
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest(); xhr.open('POST','/api/import-audio');
  xhr.setRequestHeader('Content-Type','application/octet-stream'); xhr.setRequestHeader('X-Filename',encodeURIComponent(file.name)); xhr.setRequestHeader('X-Last-Modified',String(file.lastModified||''));xhr.setRequestHeader('X-Scope',encodeURIComponent(JSON.stringify(importScope())));
  xhr.upload.onprogress=event=>{if(event.lengthComputable)$('import-button').textContent=event.loaded<event.total?'Uploading '+Math.floor(100*event.loaded/event.total)+'%':'Converting audio…';};
  xhr.onload=()=>{let data;try{data=JSON.parse(xhr.responseText);}catch{data={error:'The import failed.'};}xhr.status===200?resolve(data):reject(new Error(data.error||'The import failed.'));};
  xhr.onerror=()=>reject(new Error('The upload stopped. Check that the app is still running, then try again.'));
  xhr.send(file);
 });
}
$('import-button').onclick=()=>perform(async()=>{const file=$('import-file').files[0];if(!file)return;$('import-button').disabled=true;
 try{
  validateImportFile(file);if(AUDIO_FILE.test(file.name)){if(!(await approveImport(file.name)))return;const d=await uploadAudio(file);$('import-file').value='';toast('Audio imported · '+shortDuration(d.duration));state=await api('/api/state');renderState();await openMeeting(d.id,true);return;}
  if(file.size>5_000_000)throw new Error('Choose a transcript file of at most 5 MB');
  await importTranscript(await file.text(),file.name,file.lastModified||null);
 }finally{$('import-button').textContent='Import file';$('import-button').disabled=!$('import-file').files.length;}});
$('import-text').oninput=()=>{$('import-paste-button').disabled=!$('import-text').value.trim();};
$('import-paste-button').onclick=()=>perform(async()=>{$('import-paste-button').disabled=true;try{await importTranscript($('import-text').value,'');}finally{$('import-paste-button').disabled=!$('import-text').value.trim();}});
$('pause').onclick=$('bar-pause').onclick=()=>perform(()=>api('/api/pause',{paused:state.active.status!=='paused'}));$('stop').onclick=()=>perform(()=>api('/api/stop',{}));
// The bar is always on screen, so its Stop asks first; the recording view's Stop is the deliberate one.
$('bar-stop').onclick=()=>perform(async()=>{if(await ask('Stop and save “'+(state.active?.title||'this recording')+'”?',{ok:'Stop & save',cancel:'Keep recording'}))await api('/api/stop',{});});
$('bar-open').onclick=()=>perform(async()=>{if(!state.active||!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=state.active.id;show('recording');renderState();});
for(const [id,action] of [['process','transcribe'],['summarize','summarize'],['recover','recover'],['correct','correct']])$(id).onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;if(action==='summarize'&&state.settings.summarizer==='none'){openSettings('notes');toast('Choose a meeting-notes provider first');return;}await api('/api/meetings/'+selected+'/process',{action});dirtyNotes=dirtyTranscript=false;toast('Processing queued');await openMeeting(selected,true);});
$('edit-title').onclick=()=>perform(async()=>{const title=await ask('Meeting name',{value:detail.title,ok:'Rename'});if(title?.trim()){await api('/api/meetings/'+selected+'/edit',{title});await reloadMeeting(selected);}});
$('save-transcript').onclick=()=>perform(async()=>{await withEditorSave($('detail'),async()=>{if(!detail||detail.id!==selected)throw new Error('Reopen the meeting before saving.');if(dirtyNotes||itemEditing||speakerNaming)throw new Error('Save other edits before updating the transcript.');detail=await api('/api/meetings/'+selected+'/edit',{transcript:detail.transcript,transcript_revision:detail.transcript_revision,refresh_notes:false,defer_analysis:true});dirtyTranscript=false;detailChangedWhileEditing=false;transcriptEditing=false;lastFingerprint=JSON.stringify(detail);renderDetail();toast('Transcript corrections saved');});});
$('save-notes').onclick=$('save-outcomes').onclick=()=>perform(()=>withEditorSave($('detail'),async()=>{if(!validDates($('detail')))return;for(const field of ITEM_FIELDS)detail.minutes[field]=(detail.minutes[field]||[]).filter(item=>item.text.trim());if(detail.minutes.discussion)detail.minutes.discussion=cleanDiscussion(detail.minutes.discussion);notesEditing=false;try{await saveMinutes(notesBase);}catch(e){notesEditing=true;throw e;}toast('Meeting notes saved');}));
for(const name of ['notes','outcomes']) {
 $('edit-'+name).onclick=()=>{notesBase=structuredClone(detail.minutes);notesEditing=true;renderNotes(false);};
 $('cancel-'+name).onclick=()=>perform(async()=>{if(dirtyNotes&&!(await ask('Discard your changes to the notes?',{ok:'Discard',cancel:'Keep editing',danger:true})))return;notesEditing=false;await openMeeting(selected,true);});
}
$('reanalyze').onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;await api('/api/meetings/'+selected+'/reanalyze',{});dirtyTranscript=dirtyNotes=false;toast('Analytics queued');await openMeeting(selected,true);});
for(const tab of ['review','daily','summary','transcript','outcomes','notes','team','analytics']) $('tab-'+tab).onclick=()=>switchTab(tab);
$('team-analysis-run').onclick=()=>perform(runTeamAnalysis);
$('settings-open').onclick=()=>openSettings();$('settings-inline').onclick=()=>openSettings('recording');
for(const tab of document.querySelectorAll('.settings-tree [role=tab]')) tab.onclick=()=>showSettingsTab(tab.dataset.tab);
// A required field on a hidden tab would block saving without a visible message.
$('settings-save').onclick=event=>{const invalid=$('settings-form').querySelector('input:invalid,select:invalid,textarea:invalid');if(invalid){event.preventDefault();if(invalid.closest('.advanced-setting'))showAdvanced(true);showSettingsTab(invalid.closest('.settings-panel').dataset.tab);invalid.reportValidity();}};$('settings-close').onclick=()=>perform(closeSettings);
$('provider').onchange=settingsFields;$('summarizer').onchange=()=>{$('llm-model').value=$('summarizer').value==='openai'?'gpt-4.1-mini':'gpt-4.1-mini';settingsFields();};$('transcript-correction').onchange=settingsFields;
$('settings-form').onsubmit=event=>{event.preventDefault();if(settingsTab==='prompts')return;return perform(async()=>{if(!(await leaveTypePrompt()))return;if(!(await leavePromptEditor()))return;const vocabularyChanged=$('whisper-vocabulary').value.trim()!==state.settings.whisper_vocabulary;const body={local_ai_base_url:$('local-ai-base-url').value.trim(),local_ai_model:$('local-ai-model').value.trim(),local_ai_format:$('local-ai-format').value,local_ai_reasoning:$('local-ai-reasoning').value,local_ai_max_tokens:Number($('local-ai-max-tokens').value),local_ai_context:Number($('local-ai-context').value),local_ai_temperature:$('local-ai-temperature').value,meeting_task_ai:$('meeting-task-ai').checked,task_matching_target:$('task-matching-allow').checked&&remoteAPI($('local-ai-base-url').value)?$('local-ai-base-url').value.trim():'',transcription:$('provider').value,local_model:$('local-model').value,audio_preparation:$('audio-preparation').value,whisper_vad:$('whisper-vad').checked,whisper_vocabulary:$('whisper-vocabulary').value.trim(),cloud_model:$('cloud-model').value,summarizer:$('summarizer').value,transcript_correction:$('transcript-correction').value,llm_model:$('llm-model').value,auto_process:$('auto-process').checked,live_transcription:$('live-enabled').checked,diarization_enabled:$('diarization-enabled').checked,auto_title:$('auto-title').checked,title_provider:$('title-provider').value,title_model:$('title-model').value,calendar_enabled:$('calendar-enabled').checked,calendar_upcoming:$('calendar-upcoming').checked,calendar_id:$('calendar-id').value};if($('elevenlabs-api-key').value.trim())body.elevenlabs_api_key=$('elevenlabs-api-key').value.trim();if($('openrouter-api-key').value.trim())body.openrouter_api_key=$('openrouter-api-key').value.trim();if($('api-key').value.trim())body.api_key=$('api-key').value.trim();if($('local-ai-api-key').value.trim())body.local_ai_api_key=$('local-ai-api-key').value.trim();const saved=await api('/api/settings',body);$('api-key').value='';$('elevenlabs-api-key').value='';$('openrouter-api-key').value='';$('local-ai-api-key').value='';$('settings-dialog').close();toast(saved.elevenlabs_key_error||saved.openrouter_key_error||'Settings saved');state=await api('/api/state');renderState();if(vocabularyChanged)await offerReprocess({scope:'global',action:'correction_notes',reason:'Vocabulary saved. Choose whether to correct existing transcripts or explicitly recognize audio again.'});});};

function renderGoogleStatus() {
 const google=state.google||{};
 $('google-status').textContent=(google.connected?'Signed in as '+google.account:google.sign_in_available?'Not signed in. Sign in with your Google account to add meetings to your calendar.':'Google sign-in is not set up for this app yet. See docs/calendar-and-titles.md, or use Advanced below.')+(google.error?' · '+google.error:'');
 $('google-connect').disabled=!google.sign_in_available;$('google-connect').textContent=google.connected?(calendarConnected(google)?'Switch Google account':'Connect Calendar permission'):'Sign in with Google';$('google-disconnect').disabled=!google.connected;
 if(!google.sign_in_available) $('google-advanced').open=true;
 $('refresh-calendars').disabled=!calendarConnected(google);
 $('sync-all-meetings').disabled=!state.settings.calendar_enabled||!calendarConnected(google);
}
async function loadCalendars() {
 const selected=$('calendar-id').value||state.settings.calendar_id;
 const calendars=await api('/api/calendar/calendars');$('calendar-id').replaceChildren();
 const empty=el('option','','Choose a calendar…');empty.value='';$('calendar-id').append(empty);
 for(const calendar of calendars){const option=el('option','',calendar.name+(calendar.primary?' · primary':''));option.value=calendar.id;$('calendar-id').append(option);}
 // After first sign-in, suggest the primary calendar.
 $('calendar-id').value=selected||calendars.find(c=>c.primary)?.id||'';
}
$('google-client-file').onchange=()=>perform(async()=>{const file=$('google-client-file').files[0];if(!file)return;if(file.size>50000)throw new Error('Choose a Google Desktop OAuth client JSON file.');const credentials=JSON.parse(await file.text());await api('/api/calendar/credentials',{credentials});$('google-client-file').value='';state=await api('/api/state');renderGoogleStatus();toast('OAuth client saved in macOS Keychain · you can sign in now');});
$('google-connect').onclick=()=>perform(async()=>{const result=await api('/api/calendar/connect',{});$('google-auth-link').href=result.authorization_url;$('google-auth-link').hidden=false;toast('Continue Google sign-in in your browser');});
$('google-disconnect').onclick=()=>perform(async()=>{await api('/api/calendar/disconnect',{});state=await api('/api/state');renderGoogleStatus();$('google-auth-link').hidden=true;toast('Signed out of Google');});
$('refresh-calendars').onclick=()=>perform(loadCalendars);

$('add-tracker').onclick=()=>{trackersData.push({id:'',name:'',phrases:[],semantic_matching:false});renderTrackers();$('tracker-list').lastElementChild.querySelector('input').focus();};
$('save-trackers').onclick=()=>perform(saveTrackers);
$('delete-meeting').onclick=()=>perform(async()=>{
 const id=selected, title=detail.title;
 const hasEvent=!!detail.calendar_sync?.event_id;
 const answer=await ask('Delete "'+title+'"?\n\nThe recording, transcript, notes and all other files of this meeting are removed from this Mac. You cannot undo this.\n\nAccepted tasks and decisions stay in My Work, without their quotes from this meeting. Suggestions that you did not accept are removed.'+(hasEvent?'\n\nThe meeting also has a Google Calendar event.':''),
  hasEvent?{ok:'Delete meeting and event',extra:'Delete meeting, keep event',danger:true}:{ok:'Delete meeting',danger:true});
 if(!answer) return;
 const calendar_event=answer===true&&hasEvent;
 await api('/api/meetings/'+id+'/delete',{calendar_event});
 $('audio').pause();$('audio').removeAttribute('src');
 dirtyTranscript=dirtyNotes=false;detail=null;selected=null;
 if(window.searchResults) window.searchResults=window.searchResults.filter(m=>m.id!==id);
 state=await api('/api/state');lastLibrary='';
 // Back to the list the meeting came from, not to a new recording. An active recording stays in front.
 if(state.active){selected=state.active.id;show('recording');renderState();}else{renderState();await openConversations();}
 window.scrollTo(0,0);toast('Meeting deleted');
});
$('sync-all-meetings').onclick=()=>perform(async()=>{const result=await api('/api/calendar/sync-all',{});toast(result.queued+' saved meetings queued for calendar sync');});
$('auto-title').onchange=$('calendar-enabled').onchange=settingsFields;
$('title-provider').onchange=()=>{$('title-model').value=$('title-provider').value==='openai'?'gpt-4.1-mini':'gpt-4.1-mini';settingsFields();};
$('generate-title').onclick=()=>perform(async()=>{await api('/api/meetings/'+selected+'/title',{});toast('AI title queued');await reloadMeeting(selected);});
$('sync-calendar').onclick=()=>perform(async()=>{await api('/api/meetings/'+selected+'/calendar',{});toast('Calendar sync queued');await reloadMeeting(selected);});
$('forget-elevenlabs-key').onclick=()=>perform(async()=>{const saved=await api('/api/settings',{elevenlabs_api_key:''});state.elevenlabs_api_key_configured=false;state.elevenlabs_key_error=saved.elevenlabs_key_error;$('elevenlabs-api-key').value='';$('elevenlabs-key-state').textContent=saved.elevenlabs_key_error?'· '+saved.elevenlabs_key_error:'';$('forget-elevenlabs-key').disabled=true;toast(saved.elevenlabs_key_error||'ElevenLabs key removed from Keychain');});
$('forget-openrouter-key').onclick=()=>perform(async()=>{const saved=await api('/api/settings',{openrouter_api_key:''});state.openrouter_api_key_configured=false;state.openrouter_key_error=saved.openrouter_key_error;$('openrouter-api-key').value='';$('openrouter-key-state').textContent=saved.openrouter_key_error?'· '+saved.openrouter_key_error:'';$('forget-openrouter-key').disabled=true;toast(saved.openrouter_key_error||'OpenRouter key removed from Keychain');});
$('forget-local-ai-key').onclick=()=>perform(async()=>{const saved=await api('/api/settings',{local_ai_api_key:''});state.local_ai_api_key_configured=false;state.local_ai_key_error=saved.local_ai_key_error;$('local-ai-api-key').value='';$('local-ai-key-state').textContent=saved.local_ai_key_error?'· '+saved.local_ai_key_error:'';$('forget-local-ai-key').disabled=true;toast(saved.local_ai_key_error||'API key removed from Keychain');});
// A cloud endpoint says so next to its address, and the key becomes required.
function renderCloudNote(){const url=$('local-ai-base-url').value,remote=remoteAPI(url),note=$('local-ai-cloud-note');note.hidden=!remote;$('settings-form').classList.toggle('cloud-api',remote);note.textContent=remote?'This API is outside this Mac. Meeting text for notes, correction and titles goes to '+apiHost(url)+'. '+(state?.local_ai_api_key_configured||$('local-ai-api-key').value.trim()?'':'Add its API key below.'):'';}
// Task matching sends the context of existing tasks. A remote API needs a permission for its own address;
// another address clears it. An API on this Mac or the local network needs none.
function renderTaskMatching(){
 const url=$('local-ai-base-url').value.trim(),remote=remoteAPI(url),host=apiHost(url),allow=$('task-matching-allow');
 // Task matching runs only with AI meeting tasks; without them no task context leaves this Mac.
 $('task-matching-field').hidden=!$('meeting-task-ai').checked;
 allow.closest('label').hidden=!remote;
 if(remote&&url!==state?.settings?.task_matching_target&&document.activeElement!==allow)allow.checked=false;
 $('task-matching-label').textContent='Send task context to '+host+' to match meeting tasks with existing tasks';
 $('task-matching-hint').textContent=remote?'Per meeting: titles, owners, states, due dates, expected results and up to 2 updates of at most 30 similar existing tasks. Proposed and hidden tasks, email and chat text are never sent. Turned off, task matching waits. The permission ends when the API address changes.'
  :'Task matching uses this API on this Mac or your network. No permission is needed.';
}
$('local-ai-base-url').addEventListener('input',()=>{renderCloudNote();settingsFields();renderTaskMatching();});$('meeting-task-ai').addEventListener('change',renderTaskMatching);$('local-ai-api-key').addEventListener('input',renderCloudNote);
$('forget-key').onclick=()=>perform(async()=>{await api('/api/settings',{api_key:''});state.api_key_configured=false;$('key-state').textContent='';$('forget-key').disabled=true;toast('API key removed from app memory');});
window.addEventListener('beforeunload',event=>{if(state?.active||hasEdits()){event.preventDefault();event.returnValue='';}});
listen();

// A visible list: the desktop window (WKWebView) shows datalist suggestions poorly or not at all.
let localModels=[];
function renderLocalModels() {
 const current=$('local-ai-model').value.trim();
 $('local-ai-model-list').replaceChildren(...localModels.map(id=>{
  const button=el('button','model-option'+(id===current?' selected':''),id); button.type='button'; button.setAttribute('role','listitem'); button.setAttribute('aria-pressed',String(id===current));
  if(/embed/i.test(id)) button.append(el('span','model-tag','embedding'));
  button.onclick=()=>{$('local-ai-model').value=id;renderLocalModels();$('local-ai-status').textContent='Selected '+id+'. Save settings to use it.';};
  return button;}));
}
$('local-ai-model').addEventListener('input',renderLocalModels);
$('load-local-models').onclick=()=>perform(async()=>{const button=$('load-local-models');button.disabled=true;$('local-ai-status').textContent='Connecting…';try{const result=await api('/api/local-ai/models',{base_url:$('local-ai-base-url').value.trim()});$('local-ai-models').replaceChildren(...result.models.map(id=>{const option=document.createElement('option');option.value=id;return option;}));localModels=result.models;$('local-ai-status').textContent=result.models.length+' models available. Click one to use it; embedding models cannot generate notes.';if(result.models.length===1)$('local-ai-model').value=result.models[0];renderLocalModels();}catch(error){$('local-ai-status').textContent='Could not load models: '+error.message;throw error;}finally{button.disabled=false;}});

$('audio-source').onchange=()=>{if(!detail)return;const audio=$('audio'),position=audio.currentTime,playing=!audio.paused;audio.src='/files/'+detail.id+'/'+$('audio-source').value;audio.currentTime=position;if(playing)audio.play().catch(e=>error(e.message));};


let workspaceData=null, workspaceSection='overview', workspaceSequence=0;
function projectAssignment(item){
 const box=el('details','project-assignment'), projects=(item.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
 const summary=el('summary'); if(projects.length){summary.append(document.createTextNode('Project: '));projects.forEach((project,i)=>{if(i)summary.append(document.createTextNode(' · '));if(project.color)summary.append(projectDot(project));summary.append(document.createTextNode(projectShort(project)));});}else summary.textContent='Project: none · assign';
 box.append(summary);
 const hint=el('p','hint',Array.isArray(item.project_ids)?'Manual assignment · preserved during sync':projects.length?'Inherited from linked meetings':'No project inherited. Select projects below, or assign a project to a linked meeting.');box.append(hint);
 const choices=[];
 for(const project of projectList().filter(p=>projectTakes(p,'work')||(item.effective_project_ids||[]).includes(p.id))){
  const label=el('label','project-choice'),check=el('input');check.type='checkbox';check.checked=(item.effective_project_ids||[]).includes(project.id);label.append(check);if(project.color)label.append(projectDot(project));label.append(document.createTextNode(projectTakes(project,'work')?project.name:projectLabel(project)));box.append(label);choices.push([project.id,check]);
 }
 const save=el('button','primary small-action','Save projects'),inherit=el('button','secondary small-action','Use meeting projects');save.type=inherit.type='button';
 save.onclick=()=>perform(()=>graphAction('project',{id:item.id,revision:item.revision,project_ids:choices.filter(([,check])=>check.checked).map(([id])=>id)}));
 inherit.onclick=()=>perform(()=>graphAction('project',{id:item.id,revision:item.revision,project_ids:null}));const actions=el('div','action-group project-assignment-actions');actions.append(save,inherit);box.append(actions);return box;
}
// Saved links between work items build the project trace. A person makes each link; none is inferred.
const RELATION_LABELS={implements:['implements','is implemented by'],derives_from:['comes from','leads to'],supports:['supports','is supported by'],same_as:['is the same as','is the same as'],supersedes:['supersedes','is superseded by']};
function relationLinks(item){
 const box=el('div','relation-links'),data=workspaceData,names=id=>data?.items.find(i=>i.id===id)?.text;
 for(const edge of data?.timeline?.relationships||[]){
  if(edge.from_id!==item.id&&edge.to_id!==item.id)continue;
  const outgoing=edge.from_id===item.id,other=names(outgoing?edge.to_id:edge.from_id);
  if(other)box.append(el('p','relation-line',(RELATION_LABELS[edge.kind]?.[outgoing?0:1]||edge.kind)+' · '+other));
 }
 const others=(data?.items||[]).filter(i=>i.id!==item.id&&['task','decision','question'].includes(i.kind));
 if(!others.length)return box;
 const add=el('details','relation-add'),kind=el('select'),target=el('select'),save=el('button','secondary small-action','Save link');
 add.append(el('summary','','Link to another item'));
 kind.setAttribute('aria-label','Link type');target.setAttribute('aria-label','Linked item');save.type='button';
 kind.append(option('This item implements…','implements'),option('This item comes from…','derives_from'),option('This item supports…','supports'),option('This item is the same as…','same_as'));
 if(item.kind==='decision')kind.append(option('This decision supersedes…','supersedes'));
 if(item.kind!=='task')kind.value='derives_from';
 target.append(...others.map(o=>option((o.kind==='task'?'Task':o.kind==='decision'?'Decision':'Question')+' · '+o.text.slice(0,90),o.id)));
 const preferred=others.find(o=>item.kind==='task'?o.kind==='decision':o.kind==='question');if(preferred)target.value=preferred.id;
 save.onclick=()=>perform(async()=>{const to=others.find(o=>o.id===target.value);await graphAction('relate',{from_id:item.id,to_id:to.id,kind:kind.value,from_revision:item.revision,to_revision:to.revision});toast('Link saved · it appears in the project trace');});
 add.append(kind,target,save);box.append(add);return box;
}
const TRACE_STAGES=[['conversation','Conversation'],['decision','Decision'],['task','Task'],['github','Issue / PR'],['code','Code change']];
const TRACE_SOURCE={meeting:'src-meeting',excerpt:'src-meeting',gmail:'src-gmail',google_chat:'src-chat',issue:'src-github',pull_request:'src-github',code:'src-github'};
function traceNode(node){
 const kinds={meeting:'Meeting',excerpt:'Excerpt',gmail:'Gmail',google_chat:'Chat',issue:'Issue',pull_request:'PR',code:'Code',decision:'Decision',task:'Task',question:'Question'};
 const url=node.ref.url,button=el(url?'a':'button','trace-node '+(TRACE_SOURCE[node.kind]||''));
 if(url){button.href=url;button.target='_blank';button.rel='noopener noreferrer';}else button.type='button';
 button.append(el('i'),el('b','',kinds[node.kind]||node.kind),el('span','trace-label',node.label));button.title=node.label;
 // A task step also shows its planned start and due date (2026-12-15): the plan next to the record.
 const meta=[node.status&&(STATUS_LABELS[node.status]||node.status),node.ref.timestamp,node.ref.state,node.date&&date(node.date),node.start_date&&'Start '+date(node.start_date),node.due_date&&'Due '+date(node.due_date)].filter(Boolean);
 if(meta.length)button.append(el('small','',meta.join(' · ')));
 if(!url)button.onclick=()=>perform(async()=>{
  const ref=node.ref;
  if(ref.attachment_id)return openAttachment(ref.attachment_id);
  if(ref.meeting_id){await openMeeting(ref.meeting_id);if(ref.timestamp)showSeconds(ref.timestamp.split(':').reduce((n,v)=>n*60+Number(v),0));return;}
  if(ref.source_id){const source=(workspaceData.graph.sources||[]).find(s=>s.id===ref.source_id);if(source)return openSource(source);}
  if(ref.item_id){const item=workspaceData.items.find(i=>i.id===ref.item_id);if(item?.kind==='task'||node.kind==='task')return openTaskPanel(ref.item_id);show('tasks');lastTasks='';await loadTasks();showWorkTab(item?.kind==='question'?'questions':item?.kind||'task');}
 });
 return button;
}
function traceListen(node){
 const ref=node.ref;if(!ref.meeting_id)return '';
 const start=ref.start??(ref.timestamp?stampSeconds(ref.timestamp):0);
 return listenButton(ref.meeting_id,start,{label:'',until:ref.end??null,className:'chip-listen',title:ref.end!=null?'Play the excerpt':'Play from '+time(start)});
}
function traceStep(node){const step=el('div','trace-step');step.append(traceNode(node),traceListen(node));return step;}
function traceCard(chain){
 const card=el('article','trace-card'),grid=el('div','trace-grid'),missing=[];
 for(const [stage,title] of TRACE_STAGES){
  const nodes=chain.stages[stage]||[];
  if(!nodes.length){missing.push(title);continue;}
  const column=el('div','trace-stage'),content=el('div','trace-nodes');column.append(el('h4','',title),content);
  let expanded=false;
  const more=btn('quiet small-action trace-expand');more.setAttribute('aria-expanded','false');
  const draw=()=>{content.replaceChildren(...nodes.slice(0,expanded?nodes.length:6).map(traceStep));more.textContent=expanded?'Show fewer '+title.toLowerCase()+' links':'Show '+(nodes.length-6)+' more '+title.toLowerCase()+' links';more.setAttribute('aria-expanded',String(expanded));};
  if(nodes.length>6){more.onclick=()=>{expanded=!expanded;draw();};column.append(more);}
  draw();grid.append(column);
 }
 card.append(grid);
 if(missing.length)card.append(el('p','trace-missing','Not linked: '+missing.join(' · ')));
 return card;
}
let timelineView='chains';
function renderTimeline(box,data){
 const timeline=data.timeline||{events:[],chains:[]},switcher=el('div','segmented');
 segmentedChoice(switcher,[['chains','Linked work'],['events','Activity']],timelineView,value=>{timelineView=value;renderWorkspace();});
 box.append(el('h2','','Project timeline'),switcher);
 // The planned dates of the project and its open milestones (2026-12-15), in both views; the person sets them in Overview.
 const current=(data.projects||[]).find(p=>p.id===data.project_id),span=(name,row)=>row.start_date||row.target_date?[name,row.start_date&&'Start '+date(row.start_date),row.target_date&&'Target '+date(row.target_date)].filter(Boolean).join(' · '):'';
 const plan=current?[span('Project',current),...(current.milestones||[]).filter(m=>!m.reached).sort((x,y)=>(x.start_date||x.target_date||'9999').localeCompare(y.start_date||y.target_date||'9999')).map(m=>span(m.name,m))].filter(Boolean):[];
 if(plan.length){const dates=el('ul','timeline-plan');dates.append(...plan.map(line=>el('li','',line)));box.append(dates);}
 if(timelineView==='chains'){
  box.append(el('p','hint','Follow the saved links from a conversation to its work and GitHub changes. Open a title to inspect it; use the play button to hear the evidence.'));
  for(const chain of timeline.chains||[])box.append(traceCard(chain));
  if(!(timeline.chains||[]).length)box.append(emptyNote('No decisions or tasks in this project yet.'));
  return;
 }
 box.append(el('p','hint','Dates belong to the recorded events. Work item text and status describe their current state.'));
 let day='';
 for(const event of timeline.events||[]){
  const when=new Date(event.at),label=date(event.at);
  if(label!==day){day=label;box.append(el('h3','timeline-day',label));}
  const row=el('article','timeline-event'),kind=event.kind==='code'?'code':event.kind;
  if(event.kind==='notes'){row.append(el('span','timeline-time',when.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})),dailyMoments(event));box.append(row);continue;}
  if(event.kind==='daily'){row.append(el('span','timeline-time',when.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})),dailyMoments(event));box.append(row);continue;}
  row.append(el('span','timeline-time',when.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})),traceStep(eventNode(event,kind)));
  if(event.event)row.append(el('span','hint',TIMELINE_EVENTS[event.event]||event.event.replace(/_/g,' ')));
  box.append(row);
 }
 if(!(timeline.events||[]).length)box.append(emptyNote('No events yet.'));
}
// What a daily said about this project (2026-12-17): only the topics that the person put in it, each line with its moment.
function dailyMoments(event){
 const box=el('div','timeline-daily'),list=el('ul','daily-rows');box.append(el('strong','',event.text),el('p','hint',event.kind==='notes'?'Notes lines that you put into this project':'Daily stand-up · '+event.meeting_title));
 for(const line of event.lines){const row=el('li','daily-row'),actions=el('div','action-group');row.append(el('span','',(line.person?line.person+' · ':'')+line.text));
  if(line.timestamp)actions.append(dailyMomentLink(event.meeting_id,line.timestamp));
  if(line.task_id)actions.append(actionBtn('quiet small-action','Open task',()=>openTaskPanel(line.task_id)));
  row.append(actions);list.append(row);}
 box.append(list);return box;
}
const TIMELINE_EVENTS={confirmed:'Owner confirmed',created:'Created',discussed:'Discussed',duplicate:'Mentioned again',changed:'Changed',removed:'Removed from a meeting',merged:'Merged',superseded:'Replaced',detached:'Waits for new notes',projects_changed:'Projects changed',source_linked:'Source linked',answered:'Answered',reopened:'Reopened'};
function eventNode(event,kind){
 const ref=event.url?{url:event.url,report_id:event.report_id}:event.attachment_id?{attachment_id:event.attachment_id,...(event.meeting_id?{meeting_id:event.meeting_id,start:event.start,end:event.end}:{})}:event.source_id?{source_id:event.source_id}:event.item_id?{item_id:event.item_id}:{meeting_id:event.meeting_id};
 return {kind,label:event.text,status:event.status,ref};
}
// Project health and risks (2026-12-15): code sets the health from the dates, milestones, open risks and open tasks,
// and names every reason. The person records the risks; no AI judges the project.
const PROJECT_HEALTH={off_track:['danger','Off track'],attention:['warn','Needs attention'],on_track:['ok','On track'],no_dates:['muted','Not enough dates'],no_plan:['muted','No plan yet']};
const RISK_IMPACT={high:'High impact',medium:'Medium impact',low:'Low impact'};
// What the project needs now (2026-12-15), above Health: the next milestone, what requires attention and the last 7
// days. Counted by code on the server (app/project_overview.py); the person opens the work to decide.
// A numbered jump row (2026-12-18, Stitch): 01 Now · 02 Health · 03 Milestones · 04 Risks, so each part of a long overview
// is one click away. It names the sections that the overview shows.
function addProjectJump(box){
 const sections=[...box.children].filter(node=>node.matches?.('.project-now,.project-health,.project-milestones,.project-risks'));if(sections.length<2)return;
 const nav=el('nav','project-jump');nav.setAttribute('aria-label','Project sections');
 sections.forEach((section,i)=>{const title=(section.querySelector('h3')?.textContent||'').split(' · ')[0];nav.append(btn('quiet project-jump-item',String(i+1).padStart(2,'0')+' '+title,()=>section.scrollIntoView({block:'start'})));});
 sections[0].before(nav);
}
function projectNowBlock(project){
 const now=project.overview;if(!now)return null;
 const box=el('section','project-now');box.append(el('h3','','Now'));
 const next=now.next_milestone,line=el('p','project-now-next');
 // Metric tiles (2026-12-18, Stitch): the next milestone, what needs attention and the recent changes, counted by code.
 const tiles=el('div','project-now-tiles'),tile=(label,value,note,tone='')=>{const t=el('div','today-tile '+tone);t.append(el('span','today-tile-label',label),el('strong','today-tile-value',value),el('span','today-tile-note',note));return t;};
 tiles.append(tile('Next milestone',next?next.done+'/'+next.total:'–',next?next.name:'No open milestone'),tile('Needs attention',String(now.attention.length),now.attention.length?'See the list below':'Nothing now',now.attention.length?'late':''),tile('Last '+now.recent_days+' days',String(now.recent.length),now.recent.length?'Recorded changes':'No changes'));
 box.append(tiles);
 if(next){const state=MILESTONE_STATES[next.state];line.append(el('span','project-now-label','Next milestone: '),el('strong','',next.name),
  el('span','hint',' · '+(next.target_date?'Due '+date(next.target_date):next.start_date?'Starts '+date(next.start_date):'No date')+' · '+next.done+' of '+next.total+' tasks done'));if(state)line.append(' ',statusBadge({tone:state[0],label:state[1]}));}
 // Without a milestone the tile says so; the line repeats nothing (2026-12-18).
 if(next)box.append(line);
 const part=(title,rows,empty)=>{const wrap=el('div','project-now-part');wrap.append(el('h4','',title));
  if(rows.length){const list=el('ul','project-now-list');list.append(...rows.map(row=>el('li','project-now-'+row.key,row.text)));wrap.append(list);}else wrap.append(el('p','hint',empty));return wrap;};
 const grid=el('div','project-now-grid');grid.append(part('Requires attention',now.attention,'Nothing needs attention.'),part('Last '+now.recent_days+' days',now.recent,'No recorded changes.'));
 box.append(grid);return box;
}
function healthBlock(project){
 // A finished project shows its final stage first (2026-12-20); the open work that stays is the only thing to act on.
 if(['completed','cancelled'].includes(project.lifecycle)){const box=el('section','project-health'),head=el('div','milestone-top'),[tone,label]=PROJECT_STAGE[project.lifecycle];head.append(el('h3','','Health'),statusBadge({tone,label}));box.append(head);
  const list=el('ul','project-health-reasons');list.append(el('li','',label+(project.lifecycle_at?' since '+date(project.lifecycle_at+'T12:00:00'):'')+'. Atlanta no longer checks dates, milestones and risks.'));if(project.open_tasks)list.append(el('li','',AtlantaUX.count(project.open_tasks,'open task')+' remain. Finish them or move them out.'));box.append(list);return box;}
 const box=el('section','project-health'),head=el('div','milestone-top'),[tone,label]=PROJECT_HEALTH[project.health?.state]||['muted','No plan yet'];
 head.append(el('h3','','Health'),statusBadge({tone,label}));box.append(head);
 const list=el('ul','project-health-reasons');list.append(...(project.health?.reasons||[]).map(reason=>el('li','',reason)));box.append(list);
 return box;
}
async function changeRisk(body){state.projects=(await api('/api/projects/risk',body)).projects;lastProjects='';syncProjects();await loadWorkspace();}
function riskForm(project,row){
 const form=el('form','risk-form'),text=el('input'),impact=el('select'),mitigation=el('textarea'),save=el('button','primary small-action',row?'Save risk':'Add risk');
 text.maxLength=300;text.required=true;text.placeholder='What may go wrong';text.value=row?.text||'';text.setAttribute('aria-label','Risk');
 impact.setAttribute('aria-label','Impact');impact.append(...Object.entries(RISK_IMPACT).map(([key,title])=>option(title,key)));impact.value=row?.impact||'medium';
 mitigation.maxLength=1000;mitigation.rows=2;mitigation.placeholder='How you plan to handle it (optional)';mitigation.value=row?.mitigation||'';mitigation.setAttribute('aria-label','Mitigation');save.type='submit';
 form.append(text,impact,mitigation,save);
 form.onsubmit=event=>{event.preventDefault();perform(async()=>{await changeRisk({project_id:project.id,action:row?'edit':'add',id:row?.id,text:text.value,impact:impact.value,mitigation:mitigation.value});toast(row?'Risk saved':'Risk added');});};
 return form;
}
function riskBlock(project){
 const order={high:0,medium:1,low:2},rows=[...(project.risks||[])].sort((a,b)=>Number(b.open)-Number(a.open)||order[a.impact]-order[b.impact]||a.created.localeCompare(b.created));
 const open=rows.filter(r=>r.open).length,box=el('section','project-risks'),add=el('details','milestone-add');
 box.append(el('h3','','Risks'+(rows.length?' · '+open+' open':'')));
 if(!rows.length)box.append(emptyNote(typeof projectTakes==='function'&&!projectTakes(project,'work')?'No risks recorded.':'No risks recorded. Add what may go wrong, its impact and how you plan to handle it.'));
 for(const row of rows){
  const line=el('div','milestone-row risk-row'+(row.open?'':' closed')),main=el('div'),top=el('div','milestone-top');
  top.append(el('strong','',row.text),statusBadge({tone:row.open?({high:'danger',medium:'warn',low:'muted'})[row.impact]:'muted',label:row.open?RISK_IMPACT[row.impact]:'Closed'}));
  main.append(top);if(row.mitigation)main.append(el('p','hint','Plan: '+row.mitigation));
  const actions=el('div','action-group'),edit=el('details','milestone-edit');edit.append(el('summary','','Edit'),riskForm(project,row));
  actions.append(actionBtn('secondary small-action',row.open?'Close':'Reopen',()=>changeRisk({project_id:project.id,action:row.open?'close':'reopen',id:row.id})),edit,
   actionBtn('quiet danger-text small-action','Delete…',async()=>{if(!(await ask('Delete the risk "'+row.text+'"?',{ok:'Delete',danger:true})))return;await changeRisk({project_id:project.id,action:'delete',id:row.id});toast('Risk deleted');}));
  // An archived project keeps its risks as they were (2026-12-20): no change until it is restored.
  line.append(main,...(project.archived?[]:[actions]));box.append(line);
 }
 if(projectTakes(project,'work'))add.append(el('summary','','＋ Risk'),riskForm(project,null)),box.append(add);
 return box;
}
// Project owner and dates (2026-12-15): the person chooses them; code compares the dates with the open work.
const PROJECT_SCHEDULE={late:['danger','Late'],at_risk:['warn','At risk'],set:['ok','Planned']};
// The project at a glance (2026-12-20, supersedes the Project details list): type, owner and dates, then the GitHub and
// named links, the goal and the folded description. The work follows; the editor and the ⋯ menu change the project.
function projectHeader(project){
 const owner=(state.people||[]).find(p=>p.id===project.owner_person_id)?.name,parts=[];
 const facts=[project.short_code,project.kind==='ongoing'?'Ongoing':'Delivery',owner?'Owner '+owner:'No owner',project.start_date&&'Started '+date(project.start_date),project.target_date&&'Target '+date(project.target_date)].filter(Boolean);
 const line=el('p','project-facts',facts.join(' · '));const [tone,label]=PROJECT_SCHEDULE[project.schedule?.state]||[];if(label)line.append(' ',statusBadge({tone,label}));parts.push(line);
 if(project.schedule?.notes?.length)parts.push(el('p','project-facts project-schedule',project.schedule.notes.join(' · ')));
 const links=el('div','project-shortcuts'),link=(text,href,title)=>{const a=el('a','project-shortcut',text+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.title=title;links.append(a);};
 for(const name of project.repositories||[])link('GitHub · '+name,'https://github.com/'+name,'Open '+name+' on GitHub');
 for(const item of project.links||[])link(item.title,item.url,LINK_CATEGORIES[item.category]+(item.description?' · '+item.description:'')+' · '+item.url);
 if(links.children.length)parts.push(links);
 parts.push(el('p','project-goal-line',project.goal||'No goal yet. Edit project to write what this project exists to deliver.'));
 if(project.description){const more=el('details','project-description');more.append(el('summary','','Project description'),el('p','',project.description));parts.push(more);}
 if((project.other_names||[]).length)parts.push(el('p','project-facts','Also called: '+project.other_names.join(', ')));
 return parts;
}
// Project lifecycle (2026-12-16): the stage is the person's choice, separate from the health (code) and the archive (lists).
// Completing or cancelling shows the remaining work first; nothing closes by itself.
const PROJECT_STAGE={planning:['muted','Planning'],active:['ok','Active'],on_hold:['warn','On hold'],completed:['ok','Completed'],cancelled:['muted','Cancelled']};
function stageBadge(project){const stage=project.lifecycle||'active';if(stage==='active')return null;const [tone,label]=PROJECT_STAGE[stage];return statusBadge({tone,label});}
function closingSummary(project,items){
 const tasks=items.filter(i=>i.kind==='task'&&i.acceptance_state!=='proposed'&&!i.dismissed),open=tasks.filter(t=>AtlantaTasks.isOpen(t)),review=open.filter(t=>AtlantaTasks.workflow(t)==='review').length;
 const reached=(project.milestones||[]).filter(m=>m.state==='reached').length,unreached=(project.milestones||[]).length-reached;
 const done=[[tasks.filter(t=>AtlantaTasks.workflow(t)==='done').length,'completed task'],[items.filter(i=>i.kind==='decision'&&i.status==='accepted').length,'accepted decision'],[items.filter(i=>i.kind==='question'&&i.status==='answered').length,'answered question'],[reached,'reached milestone']].filter(([n])=>n).map(([n,label])=>'✓ '+AtlantaUX.count(n,label));
 const left=[[open.length,'open task'],[review,'result awaiting acceptance','results awaiting acceptance'],[items.filter(i=>i.kind==='question'&&questionOpen(i)).length,'open question'],
  [(project.risks||[]).filter(r=>r.open).length,'open risk'],[unreached,'milestone not reached','milestones not reached']].filter(([n])=>n).map(([n,one,many])=>'⚠ '+(n===1?'1 '+one:many?n+' '+many:AtlantaUX.count(n,one)));
 return {done,left};
}
// Stage changes are the actions of the project ⋯ menu (2026-12-20, supersedes the Stage list and the Reopen button): one
// way, the same changes as app/projects.STAGE_ACTIONS. Reopen and Resume make the project Active.
const STAGE_MENU={planning:[['active','Start project'],['on_hold','Put on hold'],['cancelled','Cancel project…']],active:[['on_hold','Put on hold'],['completed','Complete project…'],['cancelled','Cancel project…']],
 on_hold:[['active','Resume project'],['completed','Complete project…'],['cancelled','Cancel project…']],completed:[['active','Reopen project…']],cancelled:[['active','Reopen project…']]};
async function changeProjectStage(project,value,items){
 const [,label]=PROJECT_STAGE[value],from=project.lifecycle||'active';
 if(['completed','cancelled'].includes(value)){const {done,left}=closingSummary(project,items),verb=value==='completed'?'Complete':'Cancel';
  // Open work warns, it does not block (2026-12-20): the stage stays the person's choice, and nothing closes by itself.
  const text=verb+' project · '+project.name+'\n\n'+[...done,...left].join('\n')+(left.length?'\n\nOpen work stays open. Close or move it yourself.':'\n\nNo open work remains.')+'\n\nAfter this, the project takes no new work until you reopen it.';
  if(!(await ask(text,{ok:left.length?verb+' anyway':verb+' project',cancel:'Not now'})))return;}
 else if(value==='active'&&['completed','cancelled'].includes(from)&&!(await ask('Reopen '+project.name+'?\n\nThe project becomes Active and takes new work again.',{ok:'Reopen project',cancel:'Not now'})))return;
 state.projects=(await api('/api/projects/change',{kind:'projects',id:project.id,action:'lifecycle',value})).projects;lastProjects='';syncProjects();await loadWorkspace();toast('Project stage: '+label);
}
// The project ⋯ menu is where a project is managed (2026-12-20, supersedes Project settings): Edit project, the stage
// actions, then Archive or Restore, and Delete apart at the end. Sources stays a section above them.
async function archiveProject(project){
 if(!(await leaveEdits()))return;
 if(!project.archived&&!(await ask('Archive '+project.name+'?\n'+AtlantaUX.count(project.open_tasks||0,'open task')+' · '+AtlantaUX.count(project.open_questions||0,'open question')+'. Meetings, tasks and links stay in the project, and the stage stays.',{ok:'Archive'})))return;
 state.projects=(await api('/api/projects/change',{kind:'projects',id:project.id,action:project.archived?'restore':'archive'})).projects;lastProjects='';syncProjects();await loadWorkspace();toast(project.archived?'Project restored':'Project archived');
}
async function deleteProject(project){
 if(!(await leaveEdits()))return;
 if(!(await ask('Delete "'+project.name+'" and its series?\n\nMeetings and tasks stay, but they leave this project. Its milestones and risks are deleted. You cannot undo this.',{ok:'Delete project',danger:true})))return;
 state.projects=(await api('/api/projects/change',{kind:'projects',id:project.id,action:'delete'})).projects;lastProjects='';syncProjects();$('workspace-project').value='';workspaceSection='overview';await loadWorkspace();syncRoute(true);toast('Project deleted');
}
function renderProjectMenu(project,items){
 const menu=$('workspace-more')?.querySelector?.('.menu-items');if(!menu)return;for(const node of [...menu.querySelectorAll('.project-menu-stage')])node.remove();
 if(!project||project.id==='__none__')return;const add=node=>{node.classList.add('project-menu-stage');menu.append(node);return node;};
 const action=(label,run,cls='')=>{const button=btn(cls,label,()=>perform(async()=>{$('workspace-more').open=false;await run();}));button.type='button';return add(button);};
 add(el('hr','menu-separator'));
 if(!project.archived)action('Edit project',()=>editProject(projectList().find(p=>p.id===project.id)||project,loadWorkspace)).dataset.action='edit';
 if(project.archived)add(el('p','hint','Restore the project to change it or its stage.'));
 else{for(const [value,label] of STAGE_MENU[project.lifecycle||'active']||[])action(label,()=>changeProjectStage(project,value,items)).dataset.stage=value;}
 add(el('hr','menu-separator'));
 action(project.archived?'Restore project':'Archive project…',()=>archiveProject(project)).dataset.action='archive';
 action('Delete project…',()=>deleteProject(project),'danger-text').dataset.action='delete';
}
function projectStage(project,items){
 const box=el('div','project-stage'),stage=project.lifecycle||'active';
 if(project.lifecycle||project.archived)box.append(el('span','hint project-stage-line',(project.archived?'Archived. ':'')+PROJECT_STAGE[stage][1]+(project.lifecycle_at&&project.lifecycle?' since '+date(project.lifecycle_at+'T12:00:00'):'')+(project.archived?'. Restore the project to change its stage.':'. Change the stage in the ⋯ menu.')));
 // A completed project with later work (2026-12-17): Atlanta offers Active; the stage stays the person's choice.
 if(project.new_work?.length){
  const note=el('div','notice project-new-work'),list=el('ul','daily-rows'),actions=el('div','action-group'),change=async(body,text)=>{state.projects=(await api('/api/projects/change',{kind:'projects',id:project.id,...body})).projects;lastProjects='';syncProjects();await loadWorkspace();toast(text);};
  for(const task of project.new_work.slice(0,5)){const line=el('li','daily-row');line.append(el('span','',task.reason+' · '+task.text),actionBtn('quiet small-action','Open task',()=>openTaskPanel(task.id)));list.append(line);}
  actions.append(actionBtn('primary small-action','Make project active',()=>change({action:'lifecycle',value:'active'},'Project stage: Active')),actionBtn('secondary small-action','Keep Completed',()=>change({action:'lifecycle_keep'},'The project stays Completed')));
  note.append(el('strong','',AtlantaUX.count(project.new_work.length,'open task')+' since you completed this project'),list,actions);box.append(note);
 }
 return box;
}
// Project setup (2026-12-16): a project grows its plan step by step, beside the work it already has. Code finds the
// candidates (a task without a project whose repository is one of the project's); the person adds each one. No AI.
// An Ongoing project (2026-12-20) needs no target date and no milestone, so its setup has two steps.
function setupSteps(project){return [['goal','A goal',!!project.goal],['owner','An owner',!!project.owner_person_id],['target','A target date',!!project.target_date],['milestone','A first milestone',!!(project.milestones||[]).length]].filter(([key])=>project.kind!=='ongoing'||key==='goal'||key==='owner');}
function setupCandidates(project,items){
 const repos=new Set((project.repositories||[]).map(r=>r.toLowerCase()));if(!repos.size||typeof projectTakes==='function'&&!projectTakes(project,'work'))return [];
 return items.filter(i=>i.kind==='task'&&AtlantaTasks.isOpen(i)&&i.acceptance_state!=='proposed'&&!i.dismissed&&!(i.effective_project_ids||[]).length&&repos.has((i.destination_repository||'').toLowerCase()));
}
// The milestone form lives in the Overview (2026-12-20): Add milestone goes there first, then opens the form.
function openMilestoneForm(){if(workspaceSection!=='overview'){workspaceSection='overview';renderWorkspace();syncRoute(true);}const add=document.querySelector('.project-milestones .milestone-add');if(add){add.open=true;add.scrollIntoView({block:'center'});add.querySelector('input')?.focus();}}
function projectSetup(project,data){
 // Setup advice is for a project that takes work (2026-12-20): On hold, Completed, Cancelled and archived get none.
 if(typeof projectTakes==='function'&&!projectTakes(project,'work'))return null;
 const steps=setupSteps(project),done=steps.filter(([, ,ok])=>ok).length;if(done===steps.length)return null;
 const box=el('section','project-setup'),head=el('div','milestone-top');head.append(el('h3','','Set up this project'),el('span','hint',done+' of '+steps.length+' done'));box.append(head);
 // The goal, the owner and the target date are set in the one project editor (2026-12-20).
 const list=el('ul','project-setup-steps');
 for(const [key,label,ok] of steps){const row=el('li',ok?'done':'');row.append(icon(ok?'check':'circle'),document.createTextNode(' '+label));
  if(!ok){const go=btn('quiet small-action',key==='milestone'?'Add milestone':'Edit project',()=>{if(key==='milestone')openMilestoneForm();else perform(()=>editProject(projectList().find(p=>p.id===project.id)||project,loadWorkspace));});row.append(go);}
  list.append(row);}
 box.append(list);
 const tasks=(data.items||[]).filter(i=>i.kind==='task'),counts=[[project.meetings,'meeting'],[tasks.filter(t=>AtlantaTasks.isOpen(t)&&t.acceptance_state!=='proposed'&&!t.dismissed).length,'open task'],[tasks.filter(t=>AtlantaTasks.workflow(t)==='done').length,'completed task'],[(data.items||[]).filter(i=>i.kind==='decision'&&i.status==='accepted').length,'decision'],[project.open_questions,'open question']].filter(([n])=>n).map(([n,label])=>AtlantaUX.count(n,label));
 box.append(el('p','hint','Existing work: '+(counts.join(' · ')||'none yet')));
 const all=itemsData?.items||[],candidates=setupCandidates(project,all),loose=all.filter(i=>i.kind==='task'&&AtlantaTasks.isOpen(i)&&i.acceptance_state!=='proposed'&&!i.dismissed&&!(i.effective_project_ids||[]).length);
 if(candidates.length){box.append(el('p','project-setup-label','Tasks without a project, in a repository of '+project.name));
  for(const task of candidates.slice(0,5)){const row=el('div','project-setup-task');row.append(el('span','',task.text),btn('secondary small-action','Add to '+project.name,()=>perform(async()=>{await api('/api/items/'+task.id,{text:task.text,revision:task.revision,changes:{project_ids:[project.id]}});lastTasks='';itemsData=await api('/api/items?light=1');await loadWorkspace();toast('Added to '+project.name);})));box.append(row);}}
 if(loose.length)box.append(btn('quiet small-action','Review '+AtlantaUX.count(loose.length,'task')+' without a project',()=>perform(async()=>{if(!(await leaveEdits()))return;$('workspace-project').value='__none__';await loadWorkspace();})));
 return box;
}
function fieldLabel(text,control){const node=el('label','',text);node.append(control);return node;}
// Milestones (2026-12-14): the person names them and links tasks; the state and its reasons come from code.
const MILESTONE_STATES={reached:['ok','Reached'],late:['danger','Late'],at_risk:['warn','At risk'],on_track:['ok','On track'],no_tasks:['muted','No tasks']};
async function changeMilestone(body){state.projects=(await api('/api/projects/milestone',body)).projects;lastProjects='';syncProjects();await loadWorkspace();}
function milestoneForm(project,row){
 const form=el('form','milestone-form'),name=el('input'),start=el('input'),target=el('input'),save=el('button','primary small-action',row?'Save milestone':'Add milestone');
 name.maxLength=80;name.required=true;name.placeholder='Milestone name';name.value=row?.name||'';name.setAttribute('aria-label','Milestone name');
 // The start date (2026-12-15) is optional and not after the target; a passed start with no task begun is at risk.
 start.type='date';start.value=row?.start_date||'';start.setAttribute('aria-label','Start date');
 target.type='date';target.value=row?.target_date||'';target.setAttribute('aria-label','Target date');save.type='submit';
 form.append(name,start,target,save);form.onsubmit=event=>{event.preventDefault();perform(async()=>{await changeMilestone({project_id:project.id,action:row?'edit':'add',id:row?.id,name:name.value,start_date:start.value||null,target_date:target.value||null});toast(row?'Milestone saved':'Milestone added');});};
 return form;
}
function milestoneBlock(project){
 const rows=[...(project.milestones||[])].sort((a,b)=>Number(a.reached)-Number(b.reached)||(a.target_date||'9999').localeCompare(b.target_date||'9999')||a.name.localeCompare(b.name));
 const box=el('section','project-milestones'),add=el('details','milestone-add');box.append(el('h3','','Milestones'+(rows.length?' · '+rows.length:'')));
 if(!rows.length)box.append(emptyNote(typeof projectTakes==='function'&&!projectTakes(project,'work')?'No milestones.':'No milestones yet. Add one, then link tasks to it in the task editor.'));
 for(const row of rows){
  const line=el('div','milestone-row'),main=el('div'),top=el('div','milestone-top'),[tone,label]=MILESTONE_STATES[row.state]||['muted',row.state];
  top.append(el('strong','',row.name),statusBadge({tone,label}));
  main.append(top,el('p','hint',[row.start_date?'Start '+date(row.start_date):'',row.target_date?'Target '+date(row.target_date):'No target date',...row.reasons].filter(Boolean).join(' · ')));
  if(row.ready)main.append(el('p','milestone-ready','✓ '+(row.done===1?'The linked task is done.':'All '+row.done+' linked tasks are done.')+' Check the result, then choose Mark reached.'));
  const actions=el('div','action-group');
  actions.append(actionBtn((row.ready?'primary':'secondary')+' small-action',row.reached?'Reopen':'Mark reached',()=>changeMilestone({project_id:project.id,action:row.reached?'reopen':'reach',id:row.id})));
  const edit=el('details','milestone-edit');edit.append(el('summary','','Edit'),milestoneForm(project,row));
  actions.append(edit,actionBtn('quiet danger-text small-action','Delete…',async()=>{if(!(await ask('Delete the milestone '+row.name+'? '+AtlantaUX.count(row.total,'linked task')+' stay in the project without it.',{ok:'Delete',danger:true})))return;await changeMilestone({project_id:project.id,action:'delete',id:row.id});toast('Milestone deleted');}));
  line.append(main,...(project.archived?[]:[actions]));box.append(line);
 }
 if(projectTakes(project,'work'))add.append(el('summary','','＋ Milestone'),milestoneForm(project,null)),box.append(add);
 return box;
}
async function loadWorkspace(){
 const sequence=++workspaceSequence,key=$('workspace-project').value;
 if(key!==workspaceData?.project_id){workspaceTaskStatus='open';workspaceHistoryQuery='';workspaceHistoryLimit=20;}
 const fresh=await api('/api/projects/workspace?id='+encodeURIComponent(key));if(sequence!==workspaceSequence||view!=='projects')return;
 workspaceData=fresh;// Keep the project colour and the other saved fields: the cards in Projects show the colour too.
 const known=new Map((state.projects?.projects||[]).map(p=>[p.id,p]));state.projects={...state.projects,projects:fresh.projects.filter(p=>p.id!=='__none__').map(({id,name,color,archived})=>({...known.get(id),id,name,archived:!!archived,...(color?{color}:{})}))};
 fillProjects($('workspace-project'),fresh.project_id,'All projects',[option('Unassigned','__none__')]);renderWorkspace();syncRoute(true);
}
// The projects themselves are the first screen (2026-12-17): the ones that need attention first, each with its reason.
let projectStageShown='active';
const HEALTH_ORDER={off_track:0,attention:1,on_track:2,no_dates:3,no_plan:4};
function projectStageKey(project){return project.archived?'archived':project.lifecycle||'active';}
function shownProjects(projects,stage,search){
 const words=search.trim().toLocaleLowerCase(),found=projects.filter(p=>p.id!=='__none__'&&(words?p.name.toLocaleLowerCase().includes(words)||(p.short_code||'').toLocaleLowerCase().includes(words)||(p.other_names||[]).some(name=>name.toLocaleLowerCase().includes(words)):projectStageKey(p)===stage));
 const rank=p=>p.new_work?.length?1:HEALTH_ORDER[p.health?.state]??4;
 return found.sort((a,b)=>rank(a)-rank(b)||(b.open_tasks||0)-(a.open_tasks||0)||a.name.localeCompare(b.name));
}
function projectCard(project,{everyStage=false}={}){
 const card=el('button','project-card'),head=el('div','project-card-head'),health=PROJECT_HEALTH[project.health?.state];head.append(projectDot(project),el('strong','',project.name));if(project.short_code)head.append(el('span','project-code',project.short_code));
 if(project.color){card.classList.add('has-project-line');card.style.setProperty('--project-color',project.color);}
 if(stageBadge(project))head.append(stageBadge(project));else if(everyStage&&!project.archived)head.append(statusBadge({tone:'ok',label:'Active'}));if(project.archived&&everyStage)head.append(statusBadge({tone:'muted',label:'Archived'}));if(project.new_work?.length)head.append(statusBadge({tone:'warn',label:'New work'}));
 const ended=['completed','cancelled'].includes(project.lifecycle);if(ended&&project.open_tasks)head.append(statusBadge({tone:'warn',label:AtlantaUX.count(project.open_tasks,'open task')}));
 if(!ended&&health&&project.health.state!=='no_plan')head.append(statusBadge({tone:health[0],label:health[1]}));card.append(head);
 // The badge alone says nothing: the reasons do.
 if(!ended&&['off_track','attention'].includes(project.health?.state)&&project.health.reasons?.length)card.append(el('span','project-card-why',project.health.reasons.slice(0,2).join(' · ')));
 const next=(project.milestones||[]).filter(m=>!m.reached).sort((a,b)=>(a.target_date||a.start_date||'9999').localeCompare(b.target_date||b.start_date||'9999'))[0];
 if(next)card.append(el('span','project-card-next','Next: '+next.name+(next.target_date?' · '+date(next.target_date):'')));
 const counts=[[project.open_tasks,'open task'],[project.open_questions,'open question'],[project.meetings,'meeting'],[project.linked_conversations,'conversation']].filter(([n])=>n).map(([n,label])=>AtlantaUX.count(n,label));
 card.append(el('span','hint',counts.join(' · ')||'No meetings or work yet'));
 const owner=(state.people||[]).find(p=>p.id===project.owner_person_id)?.name,plan=[project.kind==='ongoing'&&'Ongoing',owner&&'Owner '+owner,project.start_date&&'Start '+date(project.start_date),project.target_date&&'Target '+date(project.target_date)].filter(Boolean);if(plan.length)card.append(el('span','hint project-card-plan',plan.join(' · ')));
 card.onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;$('workspace-project').value=project.id;await loadWorkspace();});return card;
}
function renderProjectBrowser(data){
 const cards=$('workspace-cards'),browser=$('workspace-browser'),search=$('workspace-search');browser.hidden=!!data.project_id||workspaceSection!=='overview';if(browser.hidden)return;
 const counts={};for(const project of data.projects)if(project.id!=='__none__')counts[projectStageKey(project)]=(counts[projectStageKey(project)]||0)+1;
 if(!counts[projectStageShown]&&projectStageShown!=='active')projectStageShown='active';
 const stages=[...Object.entries(PROJECT_STAGE).map(([key,[,label]])=>[key,label]),['archived','Archived']].filter(([key])=>key==='active'||counts[key]);
 $('workspace-stages').hidden=stages.length<2;segmentedChoice($('workspace-stages'),stages.map(([key,label])=>[key,label+' · '+(counts[key]||0)]),search.value.trim()?'':projectStageShown,value=>{projectStageShown=value;search.value='';renderProjectBrowser(data);});
 search.hidden=Object.values(counts).reduce((a,b)=>a+b,0)<7;search.oninput=()=>renderProjectBrowser(data);
 // Search covers every stage (2026-12-17); since 2026-12-20 it says so, no stage stays selected, and each card shows its stage.
 const searching=!!search.value.trim(),rows=shownProjects(data.projects,projectStageShown,search.value),loose=data.projects.find(p=>p.id==='__none__');
 cards.replaceChildren(...(searching?[el('p','project-search-scope','Search covers every stage.')]:[]),...rows.map(project=>projectCard(project,{everyStage:searching})));
 if(!rows.length)cards.append(emptyNote(search.value?'No project has this name.':'No projects in this stage. Choose ＋ New project.'));
 if(loose&&!search.value&&projectStageShown==='active'&&(loose.open_tasks||loose.meetings))cards.append(projectCard({...loose,name:'Without a project'}));
}
function renderWorkspace(){
 const data=workspaceData;if(!data)return;
 renderProjectBrowser(data);
 const activeSection=['task','decision','question'].includes(workspaceSection)?'work':workspaceSection;
 for(const b of $('workspace-tabs').querySelectorAll('button')){const on=b.dataset.section===activeSection;b.classList.toggle('selected',on);b.setAttribute('aria-selected',String(on));const count=b.dataset.section==='meetings'?data.meetings.length:b.dataset.section==='work'?data.items.length:b.dataset.section==='conversations'?(data.conversations||[]).length:0;const title={overview:'Overview',work:'Work',meetings:'Meetings',timeline:'Timeline',conversations:'Conversations'}[b.dataset.section];b.textContent=title+(count?' · '+count:'');}
 const extraSection={sources:'Sources'}[activeSection];$('workspace-more-label').textContent='...';$('workspace-more-label').setAttribute('aria-label','Project menu'+(extraSection?' · '+extraSection+' selected':''));$('workspace-more-label').title='Project menu: Sources and project actions'+(extraSection?' · '+extraSection+' selected':'');$('workspace-more-label').classList.toggle('selected',!!extraSection);renderProjectMenu(data.projects.find(p=>p.id===data.project_id),data.items||[]);
 const box=$('workspace-content');box.replaceChildren();box.hidden=!data.project_id&&workspaceSection==='overview';if(box.hidden)return;
 const today=state.task_summary?.today||new Date().toLocaleDateString('en-CA');
 const archived=new Set(data.projects.filter(p=>p.archived).map(p=>p.id));
 const visible=data.items.filter(i=>!i.dismissed&&(!i.snoozed_until||i.snoozed_until<=today)&&(data.project_id||AtlantaTasks.inActiveProjects(i,archived)));
 const kinds={task:'Tasks',decision:'Decisions',question:'Questions'};
 // A task or a decision looks and works the same as in My Work.
 const byId=Object.fromEntries((itemsData?.items||[]).map(i=>[i.id,i]));
 function workCard(item){const full=byId[item.id]||item;if(full.kind==='task')return globalTaskRow(full,today,{select:false});if(full.kind==='decision')return decisionRow(full,byId);if(full.kind==='question'&&byId[item.id])return trackedQuestionCard(full);return itemCard(item);}
 function itemCard(item){
  const card=el('article','workspace-item'),cardText=el('strong','',item.text);card.append(cardText,el('p','hint',item.kind+' · '+item.status+(item.owner?' · '+item.owner:'')),projectAssignment(item));
  if(item.answer)card.append(el('p','',item.answer));card.append(sourceChips(item,itemsData.meetings),githubActions({kind:'item',id:item.id}),relationLinks(item),evidenceBlock(item,itemsData.meetings));
  const actions=el('div','action-group workspace-actions');actions.append(...editDeleteButtons(item,cardText));const open=el('button','quiet',item.kind==='task'?'Open task':'Open in My Work');open.onclick=()=>item.kind==='task'?perform(()=>openTaskPanel(item.id)):perform(async()=>{show('tasks');lastTasks='';await loadTasks();$('work-project').value=data.project_id;renderTasks();showWorkTab(item.kind==='question'?'questions':item.kind);});actions.append(open);card.append(actions);return card;
 }
 if(workspaceSection==='overview'){
  const current=data.projects.find(p=>p.id===data.project_id),title=el('h2'),real=current&&current.id!=='__none__',top=el('div','project-top');if(current?.color)title.append(projectDot(current));title.append(document.createTextNode(current?.id==='__none__'?'Without a project':current?.name||'All projects'));
  if(current?.short_code)title.append(' ',el('span','project-code',current.short_code));
  if(current&&stageBadge(current))title.append(' ',stageBadge(current));top.append(title);box.append(top);
  if(current?.archived)box.append(el('p','notice','Archived project'));
  // Delivery first (2026-12-17): what needs attention, the milestones, the risks and the open work. The project details and
  // the setup stand here (2026-12-20, supersedes the Project settings section); the ⋯ menu edits and manages the project.
  if(real){if(!current.archived)top.append(actionBtn('secondary small-action project-edit','Edit project',()=>editProject(projectList().find(p=>p.id===current.id)||current,loadWorkspace)));
   box.append(...projectHeader(current),projectStage(current,data.items||[]),...[projectSetup(current,data),projectNowBlock(current),healthBlock(current)].filter(Boolean),milestoneBlock(current),riskBlock(current));addProjectJump(box);}
  for(const [kind,title] of Object.entries(kinds)){
   const rows=visible.filter(i=>i.kind===kind&&(kind==='task'?AtlantaTasks.isOpen(i)&&i.acceptance_state!=='proposed':kind==='question'?questionOpen(i):i.status==='accepted'));
   if(rows.length){box.append(el('h3','',title+' · '+rows.length));for(const item of rows.slice(0,5))box.append(workCard(item));
    // The heading counts the open items; Work lists every item of the kind, also closed ones.
    if(rows.length>5)box.append(actionBtn('secondary small-action workspace-show-all','All '+title.toLowerCase()+' in Work →',async()=>{workspaceSection='work';workspaceWorkKind=kind;workspaceTaskStatus='open';renderWorkspace();syncRoute(true);}));}
  }
 }else if(workspaceSection==='meetings'){
  box.append(el('h2','',AtlantaUX.count(data.meetings.length,'meeting')));
  const meetingList=el('div','entity-list');for(const meeting of data.meetings)meetingList.append(meetingCard(meeting,{onChange:loadWorkspace}));box.append(meetingList);
  if(!data.meetings.length)box.append(emptyNote('No meetings in this project yet. Add one from Library with + Add project.'));
  // Lines of other meetings that the person put into this project (2026-12-20); those meetings keep their projects.
  if((data.discussed||[]).length){box.append(el('h3','','Discussed in other meetings · '+data.discussed.length));for(const row of data.discussed){const card=el('article','entity-card discussed-card'),head=btn('entity-title',withDate(row.meeting_title,row.at),()=>perform(async()=>{await openMeeting(row.meeting_id);switchTab('summary');}));card.append(head);
   for(const line of row.lines){const p=el('p','discussed-line',line.text);if(line.timestamp)p.prepend(listenButton(row.meeting_id,stampSeconds(line.timestamp),{label:'',className:'chip-listen'}));card.append(p);}box.append(card);}}
 }else if(workspaceSection==='conversations'){
  box.append(el('h2','','Project conversations'),el('p','hint','External conversations cached locally and attached to this project. The meetings themselves are in the Meetings tab. Source snapshots do not imply a task or commitment.'));
  if(!(data.conversations||[]).length)box.append(emptyNote('No external conversations attached yet. Attach one from Library.'));
  for(const conversation of data.conversations||[])box.append(attachmentCard(conversation));
 }else if(workspaceSection==='timeline'){
  renderTimeline(box,data);
 }else if(workspaceSection==='sources'){
  const evs=new Set(data.items.flatMap(i=>i.source_evidence||[])),ids=new Set((data.graph.source_evidence||[]).filter(e=>evs.has(e.id)).map(e=>e.source_id));
  box.append(el('h2','','Sources linked through project work'),el('p','hint','Accept or link a proposal in My Work, then assign its item to a project. This view keeps the original source and its evidence.'));
  const sourceList=el('div','entity-list');for(const source of data.graph.sources||[])if(ids.has(source.id))sourceList.append(sourceCard(source));box.append(sourceList);if(!sourceList.children.length)box.append(emptyNote('No sources are linked through project work yet.'));
 }else if(['work','task','decision','question'].includes(workspaceSection)){
  // The tools of the Work tab stand in one row (2026-12-19, Stitch): New task, the kind and the task state.
  const tools=el('div','workspace-work-tools');box.append(tools);
  if(data.project_id&&data.project_id!=='__none__'&&projectTakes(data.projects.find(p=>p.id===data.project_id),'work'))tools.append(actionBtn('primary','New task in this project',()=>openManualTask()),actionBtn('secondary add-existing-open','Add existing work',()=>openAddExisting(projectList().find(p=>p.id===data.project_id))));
  const filter=el('select');filter.setAttribute('aria-label','Work kind');filter.append(option('All work',''),...Object.entries(kinds).map(([key,title])=>option(title,key)));
  filter.value=workspaceSection==='work'?workspaceWorkKind:workspaceSection;filter.hidden=!visible.length;
  filter.onchange=()=>{workspaceSection='work';workspaceWorkKind=filter.value;workspaceTaskStatus='open';workspaceHistoryQuery='';workspaceHistoryLimit=20;renderWorkspace();syncRoute(true);};tools.append(filter);
  const rows=visible.filter(i=>!filter.value||i.kind===filter.value);
  if(!filter.value||filter.value==='task'){
   const tasks=rows.filter(i=>i.kind==='task'&&i.acceptance_state!=='proposed');
   const open=tasks.filter(AtlantaTasks.isOpen).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'));
   const completed=tasks.filter(i=>AtlantaTasks.workflow(i)==='done').sort((a,b)=>AtlantaTasks.completedAt(b).localeCompare(AtlantaTasks.completedAt(a))||a.id.localeCompare(b.id));
   const cancelled=tasks.filter(i=>AtlantaTasks.workflow(i)==='cancelled').sort((a,b)=>(b.created||'').localeCompare(a.created||''));
   const choices=el('div','segmented'),results=el('div','task-list');
   const options=[['open','Open · '+open.length],['completed','Completed · '+completed.length]];
   if(cancelled.length)options.push(['cancelled','Cancelled · '+cancelled.length]);
   if(!options.some(([status])=>status===workspaceTaskStatus))workspaceTaskStatus='open';
   segmentedChoice(choices,options,workspaceTaskStatus,value=>{workspaceTaskStatus=value;workspaceHistoryLimit=20;workspaceHistoryQuery='';renderWorkspace();});
   tools.append(choices);
   const history=workspaceTaskStatus==='completed'?completed:cancelled;
   function draw(){
    const query=workspaceHistoryQuery.trim().toLocaleLowerCase();
    const matched=workspaceTaskStatus==='open'?open:history.filter(i=>[i.text,i.details,i.owner].join(' ').toLocaleLowerCase().includes(query));
    const page=workspaceTaskStatus==='open'?matched:AtlantaTasks.historyPage(matched,workspaceHistoryLimit);
    results.replaceChildren(...renderTaskTree(page,today,{select:false}));
    if(!page.length)results.append(emptyNote('No tasks match this view.'));
    if(page.length<matched.length){const end=el('p','hint scroll-sentinel',page.length+' of '+matched.length+' · loading more…');results.append(end);loadOnScroll(end,()=>{workspaceHistoryLimit+=20;draw();});}
   }
   if(workspaceTaskStatus!=='open'){
    const search=el('input');search.type='search';search.placeholder='Search task history';search.setAttribute('aria-label','Search task history');search.value=workspaceHistoryQuery;
    search.oninput=()=>{workspaceHistoryQuery=search.value;workspaceHistoryLimit=20;draw();};box.append(search);
   }
   box.append(results);draw();
  }
  for(const item of rows.filter(i=>i.kind!=='task'))box.append(workCard(item));
 }
 if(!visible.length&&['overview','work','task','decision','question'].includes(workspaceSection)){const empty=el('div','empty-work');empty.append(el('h3','','A place for your next conversation'),el('p','','Record a meeting or attach a conversation to bring this project to life.'));const next=el('button','primary','New meeting');next.onclick=()=>$('new-meeting').click();empty.append(next);box.append(empty);}
 if(box.children.length<2)box.append(el('p','hint','Nothing assigned here yet.'));
}
// A source behind project work: what it is and whether it is still there. The title opens it.
function sourceCard(source){
 const card=el('article','entity-card source-card'),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta'),label=sourceLabel(source)||SOURCES[source.provider]?.[0]||source.provider;
 top.append(btn('entity-title',label,()=>perform(()=>openSource(source))));meta.append(originChip(source.provider));
 if(!source.available)meta.append(statusBadge({tone:'warn',label:'Source unavailable'}),el('span','','Saved evidence remains'));
 main.append(top,meta);card.append(main);return card;
}
// The settings stay open while the person changes one project.
let workspaceWorkKind='',workspaceTaskStatus='open',workspaceHistoryQuery='',workspaceHistoryLimit=20;
// Team: the people in my team and their 1:1 reviews. Membership records periods only; it starts no analysis.
let teamTab='attention',teamStatus='active',teamData=null,teamSequence=0,teamDialogAction=null,teamReviewId='',teamReview=null,teamReviewRows=null,teamReviewPerson=null;
// The unsaved edits of the open 1:1 review. A save of one part re-renders the panel; the other parts keep their edits.
let teamDrafts={};
let teamHistoryPersonId='',teamHistoryRows=[],teamHistorySequence=0,teamHistoryLoading=false,teamHistoryError='';
async function openTeam(tab){
 if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;if(tab)teamTab=tab;if(teamTab!=='reviews')teamHistoryPersonId='';teamReviewId='';teamReview=null;show('team');renderLibrary();await loadTeam();
}
async function loadTeam(){
 const sequence=++teamSequence;
 $('team-workload-panel').hidden=true;
 if(teamTab==='workload'){await loadWorkload(sequence);return;}
 if(teamTab==='increments'){await loadIncrements(sequence);return;}
 $('team-increments-panel').hidden=true;
 if(teamTab==='attention'){
  const panel=$('team-attention-panel');panel.replaceChildren(el('p','hint','Loading what needs your attention…'));
  $('team-members-panel').hidden=$('team-reviews-panel').hidden=$('team-review-panel').hidden=true;panel.hidden=false;
  for(const button of $('team-tabs').querySelectorAll('button')){const on=button.dataset.teamTab==='attention';button.classList.toggle('selected',on);button.setAttribute('aria-selected',String(on));}
  syncRoute(true);
  const data=await api('/api/team/attention?'+new URLSearchParams({person:stored('manager-self')}));
  if(sequence===teamSequence&&view==='team'&&teamTab==='attention')renderManagerAttention(data);
  return;
 }
 const [fresh,reviews]=await Promise.all([api('/api/team'),api('/api/team/reviews')]);
 if(sequence!==teamSequence||view!=='team')return;teamData=fresh;teamReviewRows=reviews.reviews;renderTeam();if(teamHistoryPersonId)await loadTeamHistory(teamHistoryPersonId);
}
// Workload (2026-12-15): the open tasks of each active member, counted by code. Facts, not a score; no AI.
// The table shows who waits and who is late (2026-12-17); the other counts stand in the opened row, so it fits a small window.
const WORKLOAD_COLUMNS=[['open','Open'],['in_progress','In progress'],['waiting','Waiting or blocked'],['review','Ready for review'],['overdue','Past due'],['overdue_blocked','Past due while blocked'],['on_hold','In On hold projects'],['finished','In finished projects']];
const WORKLOAD_MORE=[['shared','shared with others'],['later','start later'],['due_soon','due in 7 days'],['no_due','without a due date'],['high','high priority']];
async function loadWorkload(sequence){
 const panel=$('team-workload-panel');
 $('team-members-panel').hidden=$('team-reviews-panel').hidden=$('team-review-panel').hidden=$('team-attention-panel').hidden=$('team-increments-panel').hidden=true;panel.hidden=false;
 for(const b of $('team-tabs').querySelectorAll('button')){const on=b.dataset.teamTab==='workload';b.classList.toggle('selected',on);b.setAttribute('aria-selected',String(on));}
 syncRoute(true);panel.replaceChildren(el('p','hint','Loading workload…'));
 const data=await api('/api/team/workload');if(sequence!==teamSequence||view!=='team'||teamTab!=='workload')return;
 renderWorkload(data);
}
async function emailWorkload(personId,name){
 const {members}=await api('/api/team/workload');
 const tasks=members.find(row=>row.person_id===personId)?.tasks||[];
 const ids=[...new Set(tasks.filter(t=>!t.on_hold&&!t.finished).map(t=>t.id))];
 if(!ids.length)throw new Error('No open tasks. Refresh Workload.');
 for(let start=0;start<ids.length;start+=100){
  const batch=ids.slice(start,start+100);
  if(ids.length>100&&!(await ask('Prepare tasks '+(start+1)+'–'+(start+batch.length)+' of '+ids.length+' for '+name+'? Each email holds up to 100 tasks.',{ok:'Prepare email',cancel:'Stop'})))return;
  await openTaskEmail(batch,null,{personId,name});
  if(start+100<ids.length){
   const dialog=$('task-email-dialog');
   if(!dialog.open)return;
   await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
  }
 }
}
function scopeWorkloadEmail(data,scope){
 const available=scope.available||data.tasks;
 return {...data,workloadScope:{...scope,available},available_tasks:available,
  recipients:data.recipients.map(r=>({...r,suggested:r.person_id===scope.personId&&r.suggested})),
  subject:'Отворени задачи – '+scope.name+' ('+data.tasks.length+')'};
}
function renderWorkload(data){
 const panel=$('team-workload-panel'),people=new Map((state.people||[]).map(p=>[p.id,p]));panel.replaceChildren();
 panel.append(el('p','hint','Open tasks of the people in your team today. Atlanta counts them from the tasks; a count does not judge a person. Tasks in On hold projects have their own column and do not count in the others. Open a person to see the work.'));
 if(!data.members.length){panel.append(emptyNote('Nobody is in your team today. Add people in My team.'));return;}
 // The legend of the state bars (2026-12-18, Stitch): the colours stand for states, never for a judgement of a person.
 const legend=el('div','workload-legend');legend.setAttribute('aria-hidden','true');for(const [key,label] of [['in_progress','In progress'],['waiting','Waiting or blocked'],['review','Ready for review'],['todo','To do']]){const item=el('span','');item.append(el('i','mix-'+key),document.createTextNode(label));legend.append(item);}panel.append(legend);
 const table=el('table','workload-table'),head=el('tr');head.append(el('th','','Person'),...WORKLOAD_COLUMNS.map(([,title])=>el('th','',title)));table.append(el('thead'),el('tbody'));table.tHead.append(head);
 for(const person of data.members){
  // Open counts what the person owns and what they share, as the states beside it do.
  const row={...person,open:person.owned+person.shared};
  const name=people.get(row.person_id)?.name||'Unknown person',line=el('tr'),cell=el('td'),toggle=el('button','quiet workload-person');toggle.append(avatar(name),el('span','',name));toggle.setAttribute('aria-expanded','false');cell.append(toggle);line.append(cell);
  // A state bar (2026-12-18, Stitch): the open tasks of the person by state, counted by code. The numbers stay in their
  // cells for assistive technology, so the bar is hidden from it.
  if(row.open){const bar=el('span','workload-mix'),known=[['in_progress',row.in_progress],['waiting',row.waiting],['review',row.review]],rest=Math.max(0,row.open-known.reduce((sum,[,n])=>sum+(n||0),0));bar.setAttribute('aria-hidden','true');
   for(const [key,n] of [...known,['todo',rest]])if(n){const part=el('i','mix-'+key);part.style.setProperty('--share',String(n/row.open));bar.append(part);}cell.append(bar);}
  if(row.overdue)line.classList.add('late');
  for(const [key] of WORKLOAD_COLUMNS){const td=el('td','workload-count'+(row[key]?['overdue','waiting'].includes(key)?' warn':'':' none'),row[key]?String(row[key]):'–');line.append(td);}
  const detail=el('tr','workload-detail'),detailCell=el('td');detailCell.colSpan=WORKLOAD_COLUMNS.length+1;detail.append(detailCell);detail.hidden=true;
  toggle.onclick=()=>{detail.hidden=!detail.hidden;toggle.setAttribute('aria-expanded',String(!detail.hidden));if(!detail.hidden&&!detailCell.childNodes.length){
   if(!row.tasks.length)detailCell.append(el('p','hint','No open tasks.'));
   if(row.open)detailCell.append(btn('secondary small-action','Email open tasks ('+row.open+')…',()=>perform(()=>emailWorkload(row.person_id,name))));
   const more=WORKLOAD_MORE.filter(([key])=>row[key]).map(([key,label])=>row[key]+' '+label).join(' · ');if(more)detailCell.append(el('p','hint workload-more',more));
   for(const task of row.tasks){const t=el('div','workload-task'),facts=[task.on_hold?'Project on hold':task.finished?'Project finished':'',task.role==='shared'?'Shared':'',AtlantaTasks.STATES[task.state]||task.state,waitingOnName({...task,workflow_state:task.state})&&'Waiting on '+waitingOnName({...task,workflow_state:task.state}),task.start_date&&task.start_date>data.today&&task.state==='todo'?'Starts '+date(task.start_date):'',task.due_date?(task.due_date<data.today?(['waiting','blocked'].includes(task.state)?'Past due while blocked ':'Past due '):'Due ')+date(task.due_date):'No due date',['critical','high'].includes(task.priority)?task.priority[0].toUpperCase()+task.priority.slice(1)+' priority':''].filter(Boolean);
    t.append(btn('quiet workload-task-title',task.text,()=>perform(()=>openTaskPanel(task.id))),el('span','hint',facts.join(' · ')));detailCell.append(t);}}};
  table.tBodies[0].append(line,detail);
 }
 panel.append(table);
 if(data.unowned)panel.append(el('p','hint workload-unowned',AtlantaUX.count(data.unowned,'open task')+' with no owner. Choose owners in My Work.'));
}
function teamPeriodText(periods){
 const last=periods.at(-1);if(!last)return '';
 return last.end===null?'In the team since '+date(last.start):'In the team '+date(last.start)+' · left '+date(last.end);
}
function teamCard(member,person){
 const card=el('article','entity-card team-card'),main=el('div','entity-main'),top=el('div','entity-top'),chips=el('div','entity-chips'),meta=el('div','entity-meta');
 const projects=member.project_ids.map(id=>projectList().find(p=>p.id===id)).filter(Boolean);
 if(projects.length===1&&projects[0].color){card.classList.add('has-project-line');card.style.setProperty('--project-color',projects[0].color);}
 top.append(btn('entity-title',person.name,()=>perform(()=>openTeamPerson(person.id))));
 // At most three project chips (2026-12-18, Stitch): the others stand behind "+N", named in its tooltip.
 for(const project of projects.slice(0,3))chips.append(projectChip(project));
 if(projects.length>3){const rest=projects.slice(3).map(projectTitle).join(', '),more=el('span','entity-more','+'+(projects.length-3));more.title=rest;more.setAttribute('aria-label',AtlantaUX.count(projects.length-3,'more project')+': '+rest);chips.append(more);}
 const change=member.active?btn('quiet','Leave the team…',()=>openTeamDialog('leave',person)):btn('quiet','Rejoin the team…',()=>openTeamDialog('join',person));
 top.append(chips,rowMenu('More actions for '+person.name,btn('quiet','Open profile',()=>perform(()=>openPerson(person.id))),change));
 const identity=personIdentity(person);if(identity)meta.append(el('span','',identity));
 meta.append(el('span','',teamPeriodText(member.periods)));
 // Earlier periods stay visible: leaving and rejoining keep the history.
 if(member.periods.length>1){const history=el('details','entity-people');history.append(el('summary','',AtlantaUX.count(member.periods.length,'team period')),el('p','hint',member.periods.map(p=>date(p.start)+' – '+(p.end?'left '+date(p.end):'now')).join(' · ')));meta.append(history);}
 if(member.draft)meta.append(statusBadge({tone:'warn',label:'Draft review'}));
 if(member.last_finalized)meta.append(el('span','','Last 1:1 review · '+date(member.last_finalized.end)));else if(!member.draft)meta.append(statusBadge({tone:'muted',label:'No 1:1 review yet'}));
 main.append(top,meta);
 // One visible action: continue the draft, or prepare the next 1:1. A former member keeps it in the … menu.
 const prepare=member.draft?actionBtn('secondary small-action','Open draft',()=>openTeamReview(member.draft.id)):actionBtn('secondary small-action','Prepare 1:1',()=>openPrepareReview(person));
 // The one action stands at the right of the row (2026-12-18, Stitch), where the eye ends.
 let actions=null;if(member.active){actions=el('div','action-group team-card-action');actions.append(prepare);}else{prepare.classList.remove('secondary','small-action');top.querySelector('.menu-items')?.prepend(prepare);}
 card.append(avatar(person.name),main);if(actions)card.append(actions);return card;
}
function renderTeam(){
 if(!teamData)return;
 $('team-attention-panel').hidden=true;
 for(const b of $('team-tabs').querySelectorAll('button')){const on=b.dataset.teamTab===teamTab;b.classList.toggle('selected',on);b.setAttribute('aria-selected',String(on));}
 $('team-members-panel').hidden=teamTab!=='members';$('team-reviews-panel').hidden=teamTab!=='reviews';$('team-increments-panel').hidden=true;syncRoute(true);
 const people=new Map((state.people||[]).map(p=>[p.id,p])),members=teamData.members.filter(m=>people.has(m.id)),active=members.filter(m=>m.active).length;
 fillProjects($('team-project'),$('team-project').value,'All projects');
 segmentedChoice($('team-status'),[['active','Active · '+active],['former','Former · '+(members.length-active)]],teamStatus,value=>{teamStatus=value;renderTeam();});
 const project=$('team-project').value,list=$('team-list');list.replaceChildren();
 $('team-project').hidden=$('team-status').hidden=!members.length;
 if(!members.length){
  const empty=el('div','empty-work');empty.append(el('h3','','Your team is empty'),el('p','','Add the people who work with you. Their meetings, tasks and sources then stay in one place. Adding a person starts no analysis.'));
  empty.append(actionBtn('primary','＋ Add to my team',()=>openTeamDialog('join')));list.append(empty);
 }else{
  const rows=members.filter(m=>m.active===(teamStatus==='active')&&(!project||m.project_ids.includes(project))).sort((a,b)=>people.get(a.id).name.localeCompare(people.get(b.id).name));
  for(const member of rows)list.append(teamCard(member,people.get(member.id)));
  if(!rows.length)list.append(emptyNote(teamStatus==='active'?(project?'No active member works in this project.':'No active members. Rejoin a former member or add a person.'):(project?'No former member worked in this project.':'No former members. A person who leaves the team stays here with the history.')));
 }
 $('team-review-panel').hidden=true;renderTeamReviews();renderTeamHistory();
}
// One dialog adds a person, ends a period or starts a new one. The date is the first day in the team, or the first day outside it.
function openTeamDialog(action,person=null){
 teamDialogAction={action,person};const today=new Date().toLocaleDateString('en-CA');
 const candidates=(state.people||[]).filter(p=>!(teamData?.members||[]).some(m=>m.id===p.id&&m.active)).sort((a,b)=>a.name.localeCompare(b.name));
 $('team-person-field').hidden=!!person;$('team-error').hidden=true;$('team-date').value=today;
 $('team-person').replaceChildren(...candidates.map(p=>option(p.name,p.id)));
 const leave=action==='leave';
 $('team-dialog-title').textContent=leave?'Leave the team · '+person.name:person?'Rejoin the team · '+person.name:'Add to my team';
 $('team-date-label').textContent=leave?'Left the team on':'In the team from';
 $('team-save').textContent=leave?'Leave the team':person?'Rejoin the team':'Add to my team';
 $('team-dialog-hint').textContent=leave?'The history and the 1:1 reviews stay. The person moves to Former.':'Adding a person starts no analysis. Atlanta prepares a 1:1 only when you ask.';
 if(!person&&!candidates.length){$('team-error').textContent='Everybody in People is already in your team. Add a new person in Settings → People first.';$('team-error').hidden=false;}
 $('team-save').disabled=!person&&!candidates.length;$('team-dialog').showModal();
}
// A person is the entry point. Old versions stay under the review they correct, not separate conversations.
async function openTeamPerson(id){
 if(!(await leaveEdits())){$('team-history-person').value=teamHistoryPersonId;return;}teamHistoryPersonId=id;teamHistoryRows=[];teamHistoryLoading=!!id;teamHistoryError='';teamTab='reviews';teamReviewId='';teamReview=null;dirtyTranscript=dirtyNotes=false;selected=null;show('team');renderLibrary();renderTeamHistory();await loadTeam();
}
async function loadTeamHistory(id){
 const sequence=++teamHistorySequence;let data;try{data=await api('/api/team/reviews?person='+encodeURIComponent(id));}catch(e){if(id===teamHistoryPersonId){teamHistoryLoading=false;teamHistoryError=e.message;renderTeamHistory();}throw e;}
 if(sequence!==teamHistorySequence||id!==teamHistoryPersonId||view!=='team'||teamReviewId)return;
 teamHistoryRows=data.reviews;teamHistoryLoading=false;teamHistoryError='';renderTeamHistory();
}
function currentReviewRows(rows){return rows.filter(r=>r.status!=='superseded'&&!(r.status==='draft'&&r.supersedes));}
function openReviewAgreements(rows){
 const seen=new Set(),out=[];
 for(const r of currentReviewRows(rows))for(const a of r.agreements||[]){if(seen.has(a.id))continue;seen.add(a.id);if(a.status==='open')out.push({...a,review_id:r.id});}
 return out;
}
// Increments (2026-12-13): the period between two team discussions. Atlanta reads the work of each daily from its
// transcript once, on request, and groups the same work across the dailies. Each row keeps its quote and moment.
let incrementId='',incrementList=null,incrementData=null,incrementJob=null,incrementTimer=null,incrementShowAll=false,incrementView='work',incrementReport=null,incrementReportJob=null,incrementReportTimer=null;
const INCREMENT_STATES={planned:'Planned',started:'Started',continues:'Continues',done:'Done',blocked:'Blocked',waiting:'Waiting'};
async function loadIncrements(sequence){
 const panel=$('team-increments-panel');
 $('team-members-panel').hidden=$('team-reviews-panel').hidden=$('team-review-panel').hidden=$('team-attention-panel').hidden=true;panel.hidden=false;
 for(const b of $('team-tabs').querySelectorAll('button')){const on=b.dataset.teamTab==='increments';b.classList.toggle('selected',on);b.setAttribute('aria-selected',String(on));}
 syncRoute(true);
 if(!incrementData)panel.replaceChildren(el('p','hint','Loading increments…'));
 const list=await api('/api/increments');
 if(!list.increments.some(row=>row.id===incrementId))incrementId=list.increments.at(-1)?.id||'';
 const detail=incrementId?await api('/api/increments/detail?id='+incrementId):null;
 const report=incrementId&&incrementView==='report'?await api('/api/increments/report?id='+incrementId):null;
 if(sequence!==teamSequence||view!=='team'||teamTab!=='increments')return;
 incrementList=list;incrementData=detail;incrementReport=report;
 if(report?.job?.running&&report.job.increment_id===incrementId&&!incrementReportJob?.running){incrementReportJob=report.job;pollIncrementReport();}
 if(detail?.job?.running&&detail.job.increment_id===incrementId){incrementJob=detail.job;pollIncrementJob();}
 renderIncrements();
}
function incrementPeriod(row){return date(row.start)+' – '+(row.end?date(row.end):'now');}
async function startIncrement(){
 const rows=incrementList.increments,initial=rows.length?incrementList.today:(incrementList.first_daily||incrementList.today);
 const day=await askDate(rows.length?'Start the next increment on this date. The current increment ends there; dailies from this date belong to the new one.':'Start the first increment on this date. Dailies from this date belong to it.',initial);
 if(!day)return;
 const saved=await api('/api/increments/create',{start:day});incrementId=saved.increments.at(-1).id;incrementData=null;toast('Increment '+saved.increments.length+' started');await loadTeam();
}
async function removeIncrement(row){
 if(!(await ask('Remove increment '+row.number+' ('+incrementPeriod(row)+')? Its dailies and the work read from them stay; they belong to the increment before it.',{ok:'Remove increment',danger:true})))return;
 await api('/api/increments/remove',{id:row.id});incrementId='';incrementData=null;toast('Increment removed');await loadTeam();
}
async function readIncrementDailies(){
 const preview=await api('/api/increments/preview',{increment_id:incrementId});
 if(!preview.dailies){toast('Every daily of this increment is already read');return;}
 const where=preview.base_url?apiHost(preview.base_url):'OpenAI',cloud=!preview.base_url||remoteAPI(preview.base_url);
 const text='Read '+AtlantaUX.count(preview.dailies,'daily','dailies')+' with '+preview.model+' at '+where+'? One request for each daily sends its transcript ('+preview.characters.toLocaleString()+' characters in all)'+(cloud?' to this cloud service':'')+'. The work found stays on this Mac, with the quote and moment of each line.'+(preview.fits?'':' The largest daily may not fit the model context; that request can fail.');
 if(!(await ask(text,{ok:'Read dailies',cancel:'Cancel'})))return;
 incrementJob=await api('/api/increments/start',{increment_id:incrementId});renderIncrements();pollIncrementJob();
}
function pollIncrementJob(){
 clearTimeout(incrementTimer);
 incrementTimer=setTimeout(async()=>{
  if(!incrementJob)return;const before=incrementJob.done;
  try{incrementJob=await api('/api/increments/status?job='+incrementJob.id);}catch{incrementJob=null;}
  if(view!=='team'||teamTab!=='increments')return;
  if(incrementJob?.running){if(incrementJob.done!==before)await loadTeam();else renderIncrements();pollIncrementJob();return;}
  // A failed daily is skipped and named (2026-12-14); three failures in a row stop the reading.
  const skipped=(incrementJob?.failed||[]).map(f=>f.date+' '+f.title+': '+f.error).join(' · ');
  if(incrementJob?.error)error('Reading the dailies stopped after '+(incrementJob.failed||[]).length+' failures in a row: '+incrementJob.error+' The dailies read before it are kept.');
  else if(skipped)error((incrementJob.failed.length===1?'1 daily was':incrementJob.failed.length+' dailies were')+' not read: '+skipped+' Read dailies with AI… tries them again.');
  else if(incrementJob?.status==='Ready')toast('The dailies are read');
  await loadTeam();
 },1500);
}
function incrementMention(row){
 const line=el('div','increment-mention');
 line.append(el('span','increment-date',date(row.date)),el('span','increment-person',row.person||'Unknown speaker'),el('span','increment-state state-'+row.state,INCREMENT_STATES[row.state]||row.state));
 const quote=el('q','',row.quote);line.append(quote);
 if(row.waiting_on)line.append(el('span','hint','Waiting on '+row.waiting_on));
 const at=stampSeconds(row.evidence_timestamp);
 line.append(listenButton(row.meeting_id,at),btn('quiet small-action','Open',()=>perform(async()=>{await openMeeting(row.meeting_id);showSeconds(at);})));
 return line;
}
function incrementThread(thread){
 const card=el('article','entity-card increment-thread'),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta');
 top.append(el('strong','entity-title',thread.name));
 meta.append(el('span','',AtlantaUX.count(thread.dailies,'daily','dailies')+' · '+date(thread.first)+(thread.last!==thread.first?' – '+date(thread.last):'')));
 if(thread.people.length)meta.append(el('span','',thread.people.join(', ')));
 for(const name of thread.systems)meta.append(el('span','increment-chip',name));
 const strip=el('div','increment-strip');strip.setAttribute('aria-label','States in date order');
 for(const row of thread.mentions){const mark=el('span','increment-state state-'+row.state,INCREMENT_STATES[row.state]||row.state);mark.title=date(row.date)+' · '+(row.person||'Unknown speaker');strip.append(mark);}
 // The latest state marks the card edge (2026-12-19, Stitch), so done, waiting and blocked work stand apart at a glance.
 card.dataset.state=thread.mentions.at(-1)?.state||'';
 main.append(top,meta,strip);
 if(thread.waiting.length)main.append(el('p','increment-waiting','Waiting on: '+thread.waiting.join(', ')));
 if(thread.mentions.some(row=>row.stale))main.append(el('p','hint','A daily changed after it was read. Read the dailies again to update this work.'));
 const evidence=el('details','increment-evidence');evidence.append(el('summary','',AtlantaUX.count(thread.mentions.length,'mention')+' with quotes'));
 for(const row of thread.mentions)evidence.append(incrementMention(row));
 main.append(evidence);card.append(main);return card;
}
// The report back to the team (2026-12-13): the facts come from code; one confirmed AI request drafts the text from them,
// and the person edits it before it goes to a meeting or an email. Names are allowed; the text judges work, not people.
const INCREMENT_SIGNALS={stuck:'Open in many dailies',no_task:'No task',came_back:'Came back after done',waits_for_person:'The team waits for a person',waits_outside:'Waits outside the team'};
async function draftIncrementReport(){
 const preview=await api('/api/increments/report/preview',{increment_id:incrementId});
 const where=preview.base_url?apiHost(preview.base_url):'OpenAI',cloud=!preview.base_url||remoteAPI(preview.base_url);
 const again=incrementReport?.report?' It replaces the saved draft and your edits to it.':'';
 const text='Draft the team report with '+preview.model+' at '+where+'? One request sends the facts below: the numbers, '+AtlantaUX.count(preview.signals,'problem signal')+', the work of '+AtlantaUX.count(preview.people,'person','people')+' and their quotes with names ('+preview.characters.toLocaleString()+' characters)'+(cloud?' to this cloud service':'')+'. No transcript is sent. The draft stays on this Mac until you copy it.'+again;
 if(!(await ask(text,{ok:'Draft report',cancel:'Cancel',danger:!!again})))return;
 incrementReportJob=await api('/api/increments/report/start',{increment_id:incrementId});renderIncrements();pollIncrementReport();
}
function pollIncrementReport(){
 clearTimeout(incrementReportTimer);
 incrementReportTimer=setTimeout(async()=>{
  if(!incrementReportJob)return;
  try{incrementReportJob=await api('/api/increments/report/status?job='+incrementReportJob.id);}catch{incrementReportJob=null;}
  if(incrementReportJob?.running){if(view==='team'&&teamTab==='increments')renderIncrements();pollIncrementReport();return;}
  if(incrementReportJob?.error)error('The report draft failed: '+incrementReportJob.error);
  else if(incrementReportJob?.status==='Ready'){editorDirty.clear('increment-report');toast('The report draft is ready · read and edit it before you share it');}
  if(view==='team'&&teamTab==='increments')await loadTeam();
 },1500);
}
function incrementSignal(row){
 const card=el('article','entity-card increment-signal'),main=el('div','entity-main'),meta=el('div','entity-meta');
 main.append(el('strong','entity-title',(row.kind[0]==='waits_for_person'||row.kind[0]==='waits_outside'?'Waiting on ':'')+row.title));
 for(const kind of row.kind)meta.append(el('span','increment-chip',INCREMENT_SIGNALS[kind]||kind));
 meta.append(el('span','',AtlantaUX.count(row.dailies,'daily','dailies')+' · '+date(row.first)+(row.last!==row.first?' – '+date(row.last):'')));
 if(row.people.length)meta.append(el('span','',row.people.join(', ')));
 main.append(meta);
 if(row.kind.includes('no_task'))main.append(btn('secondary small-action','Create task…',()=>perform(()=>openManualTask(null,{text:row.title,details:'Open in '+AtlantaUX.count(row.dailies,'daily','dailies')+' of the increment, '+date(row.first)+' – '+date(row.last)+'.'}))));
 const evidence=el('details','increment-evidence');evidence.append(el('summary','',AtlantaUX.count(row.mentions.length,'quote')));
 for(const mention of row.mentions)evidence.append(incrementMention(mention));
 main.append(evidence);card.append(main);return card;
}
function downloadIncrementReport(text,version){
 const row=incrementList.increments.find(r=>r.id===incrementId),link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown'}));link.download='increment-'+row.number+'-'+row.start+(version?'-v'+version:'')+'.md';
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function renderIncrementReport(panel){
 const data=incrementReport;if(!data){panel.append(el('p','hint','Loading the report…'));return;}
 const f=data.facts,report=data.report,running=!!incrementReportJob?.running;
 if(!f.numbers.read){panel.append(el('p','hint','Read the dailies of this increment first. The report is built from the work found in them.'));return;}
 const n=f.numbers,p=f.previous?.numbers,metric=(value,label,key)=>{const box=el('div','metric');box.append(el('strong','',value==null?'—':String(value)),el('span','',label+(p&&p[key]!=null?' · before: '+p[key]:'')));return box;};
 const grid=el('div','metric-grid');grid.append(metric(n.dailies,'Dailies','dailies'),metric(n.done,'Done in the dailies','done'),metric(n.waiting,'Waiting or blocked','waiting'),metric(n.unplanned==null?null:n.unplanned+'%','Unplanned work','unplanned'),
  // Task start dates (2026-12-15): how many tasks planned to start in the increment are still To do.
  metric(n.planned_starts==null?null:n.not_started+' of '+n.planned_starts,'Planned starts not begun','not_started'));
 panel.append(el('h3','','The numbers'),grid);
 if(f.last_time?.problems.length){
  const last=el('div','increment-last');last.append(el('h3','','Last time'),el('p','hint','The problems of the final report of increment '+f.last_time.number+' (version '+f.last_time.version+', '+date(f.last_time.finalized_at)+'), checked against the signals of this increment.'));
  for(const row of f.last_time.problems){const line=el('div','increment-last-row');line.append(el('span','increment-state '+(row.still?'state-waiting':'state-done'),row.still?'Still seen':'Not seen now'),el('span','',row.title));last.append(line);}
  panel.append(last);
 }
 panel.append(el('h3','','Where the work stops'),el('p','hint','Found by Atlanta from the read dailies and the tasks, without AI. Most dailies, days and people first. Check the quotes: speaker names of automatic transcripts are often mixed.'));
 const list=el('div','entity-list increment-signals');for(const row of f.problems)list.append(incrementSignal(row));
 if(!f.problems.length)list.append(el('p','hint','No work stops in this increment: nothing waits in several dailies.'));
 panel.append(list);
 const head=el('div','increment-report-head');head.append(el('h3','','Report for the team'));
 const final=report?.status==='final';
 if(running)head.append(el('p','notice',incrementReportJob.status+'…'));
 else if(!final)head.append(actionBtn(report?'secondary':'primary',report?'Draft again with AI…':'Draft the report with AI…',draftIncrementReport));
 panel.append(head);
 if(!report){panel.append(el('p','hint','The AI writes the text in Bulgarian from the facts above: what happened, what went well, up to three problems with a question for the team each, a few lines for each person, and the numbers. You edit it before you share it.'));return;}
 const version=report.versions.at(-1);
 if(final)panel.append(el('p','notice','Final · version '+version.version+' · '+dateTime(version.finalized_at)+'. This is the text the team got. Make a new version to change it.'));
 if(report.stale&&!final)panel.append(el('p','notice','The dailies changed after this draft. Draft again to use the new work, or keep your text.'));
 panel.append(el('p','hint','Drafted '+dateTime(report.created_at)+' with '+report.model+(report.edited_at?' · edited '+dateTime(report.edited_at):'')+'. Read it before you share it: it names people.'));
 const area=el('textarea','increment-report-text');area.value=report.text;area.setAttribute('aria-label','Report for the team');area.rows=24;area.readOnly=final;
 area.oninput=()=>editorDirty.set('increment-report',area.value!==report.text);
 const change=async(path,body)=>{Object.assign(report,await api('/api/increments/report/'+path,{increment_id:incrementId,revision:report.revision,...body}));editorDirty.clear('increment-report');renderIncrements();};
 const actions=el('div','work-actions');
 if(!final)actions.append(actionBtn('primary','Save',async()=>{await change('save',{text:area.value});toast('Report saved');}));
 actions.append(btn('secondary','Copy',()=>perform(async()=>{await copyText(area.value);toast('Copied · paste it into the email or the meeting notes');})),
  btn('quiet','Download .md',()=>downloadIncrementReport(area.value,final&&version.version)));
 if(final)actions.append(actionBtn('secondary','New version',async()=>{await change('version',{});toast('A new version is a draft · edit it, then finalize it again');}));
 else actions.append(actionBtn('secondary','Finalize…',async()=>{
  if(editorDirty.keys().includes('increment-report'))throw new Error('Save your edits first.');
  if(!(await ask('Finalize version '+(report.versions.length+1)+' of this report? It becomes the text the team got. The next increment checks whether its problems are still seen. You can make a new version later.',{ok:'Finalize',cancel:'Cancel'})))return;
  await change('finalize',{});toast('Report finalized · version '+report.versions.length);}));
 panel.append(area,actions,incrementPeople(report,final,change));
}
// Lines for each person (2026-12-14): "to improve" is for the 1:1 by default; only the manager's choice puts it in the team text.
function incrementPeople(report,final,change){
 const box=el('section','increment-people'),rows=report.draft.people||[];
 box.append(el('h3','','For each person'),el('p','hint','Good lines are in the team text. To improve lines stay for the 1:1 until you share them. Choose any line for a person’s 1:1 in Team → Reviews → Private preparation context.'));
 if(!rows.length){box.append(el('p','hint','The draft has no lines for a person.'));return box;}
 const quotes=keys=>{const details=el('details','increment-evidence');details.append(el('summary','',AtlantaUX.count(keys.length,'quote')));for(const key of keys)if(report.evidence[key])details.append(incrementMention(report.evidence[key]));return details;};
 for(const row of rows){
  const card=el('article','entity-card increment-person-card'),main=el('div','entity-main');main.append(el('strong','entity-title',row.person));
  for(const line of row.good){const item=el('div','increment-line');item.append(el('span','increment-state state-done','Good · team'),el('p','',line.text),quotes(line.evidence));main.append(item);}
  for(const line of row.improve){
   const item=el('div','increment-line'),team=line.share==='team';
   item.append(el('span','increment-state '+(team?'state-started':'state-waiting'),team?'To improve · team':'To improve · 1:1 only'),el('p','',line.text),quotes(line.evidence));
   if(!final)item.append(actionBtn('quiet small-action',team?'Keep for the 1:1':'Share with team',async()=>{
    if(editorDirty.keys().includes('increment-report'))throw new Error('Save your edits first.');
    if(!team&&!(await ask('Add this line for '+row.person+' to the team text? The whole team reads it. Talk with '+row.person+' first if it is new to them.',{ok:'Share with team',cancel:'Cancel'})))return;
    await change('share',{line_id:line.id,share:team?'1:1':'team'});
    if(team&&!report.removed)toast('The line was edited in the text. Remove it there yourself.');else toast(team?'The line is for the 1:1 only':'The line is in the team text');}));
   main.append(item);
  }
  card.append(main);box.append(card);
 }
 return box;
}
function renderIncrements(){
 const panel=$('team-increments-panel'),rows=incrementList?.increments||[];panel.replaceChildren();
 const intro=el('p','hint','An increment is the period between two team discussions. Atlanta reads the work of each daily from its transcript, groups the same work across the dailies and shows where it waits. Each line keeps its quote and moment, so you can check it before you share anything.');
 if(!rows.length){panel.append(intro,actionBtn('primary','Start the first increment…',startIncrement));return;}
 const bar=el('div','work-actions team-filters'),select=el('select');select.setAttribute('aria-label','Increment');
 for(const row of [...rows].reverse()){const option=el('option','','Increment '+row.number+' · '+incrementPeriod(row));option.value=row.id;select.append(option);}
 select.value=incrementId;select.onchange=()=>perform(async()=>{if(editorDirty.keys().includes('increment-report')&&!(await ask('Leave the report without saving your edits?',{ok:'Leave',danger:true}))){select.value=incrementId;return;}editorDirty.clear('increment-report');incrementId=select.value;incrementData=incrementReport=null;incrementShowAll=false;await loadTeam();});
 bar.append(select,actionBtn('secondary','Start next increment…',startIncrement));
 const current=rows.find(row=>row.id===incrementId);
 if(current&&current.id===rows.at(-1).id)bar.append(btn('quiet','Remove',()=>perform(()=>removeIncrement(current))));
 panel.append(bar);
 const data=incrementData;if(!data)return;
 const c=data.coverage,toRead=c.missing+c.stale,running=!!incrementJob?.running;
 const status=el('div','increment-coverage');
 // Coverage tiles (2026-12-18, Stitch): the dailies of the increment, how many are read and how many wait to be read.
 const tiles=el('div','increment-tiles'),tile=(label,value,tone='')=>{const t=el('div','today-tile '+tone);t.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(value)));return t;};
 tiles.append(tile('Dailies',c.total),tile('Read',c.ready,c.ready&&!toRead?'decision':''),tile('To read',toRead,toRead?'late':''));if(c.no_transcript)tiles.append(tile('Without a transcript',c.no_transcript));
 status.append(tiles);
 if(running){status.append(el('p','notice',incrementJob.status+' · '+incrementJob.done+' of '+incrementJob.total),btn('quiet','Stop',()=>perform(async()=>{incrementJob=await api('/api/increments/stop',{job:incrementJob.id});renderIncrements();})));}
 else if(toRead)status.append(actionBtn('secondary','Read dailies with AI…',readIncrementDailies));
 panel.append(status);
 // Planned to start (2026-12-15): the tasks whose start date falls in the increment, by code; a To do task has not started.
 const planned=data.planned||[];
 if(planned.length){const box=el('details','card increment-planned'),late=planned.filter(row=>row.not_started).length;box.open=true;
  box.append(el('summary','','Planned to start · '+planned.length+(late?' · '+late+' not started':'')));
  for(const row of planned){const line=el('div','increment-planned-row');line.append(btn('quiet weekly-title',row.text,()=>perform(()=>openTaskPanel(row.id))),el('span','hint',[row.owner,'Start '+date(row.start_date),row.due_date&&'Due '+date(row.due_date),row.not_started?'Not started':AtlantaTasks.STATES[row.state]||row.state].filter(Boolean).join(' · ')));box.append(line);}
  panel.append(box);}
 if(!c.total){panel.append(el('p','hint','No daily stand-up in this period yet. Record a meeting of the type Daily stand-up.'));return;}
 const choice=el('div','segmented');choice.setAttribute('role','group');choice.setAttribute('aria-label','Show');
 segmentedChoice(choice,[['work','Work across dailies'],['report','Report']],incrementView,value=>perform(async()=>{if(value===incrementView)return;if(editorDirty.keys().includes('increment-report')&&!(await ask('Leave the report without saving your edits?',{ok:'Leave',danger:true})))return;editorDirty.clear('increment-report');incrementView=value;await loadTeam();}));
 panel.append(choice);
 if(incrementView==='report'){renderIncrementReport(panel);return;}
 const repeated=data.threads.filter(thread=>thread.dailies>1),shown=incrementShowAll?data.threads:repeated;
 if(!data.threads.length){panel.append(el('p','hint',c.ready||c.stale?'No work was found in the read dailies.':'Read the dailies to see the work.'));return;}
 const list=el('div','entity-list increment-threads');for(const thread of shown)list.append(incrementThread(thread));
 if(!shown.length)list.append(el('p','hint','No work appears in more than one daily yet.'));
 panel.append(list);
 if(data.threads.length>repeated.length)panel.append(btn('quiet',incrementShowAll?'Show only work in several dailies':'Show all '+AtlantaUX.count(data.threads.length,'piece of work','pieces of work'),()=>{incrementShowAll=!incrementShowAll;renderIncrements();}));
}
function renderTeamHistory(){
 const select=$('team-history-person'),box=$('team-person-history');
 const ids=new Set([...(teamData?.members||[]).map(m=>m.id),...(teamReviewRows||[]).map(r=>r.person_id),teamHistoryPersonId]);
 const self=(state.people||[]).find(p=>p.name===state.settings?.self_name);if(self)ids.add(self.id);
 select.replaceChildren(option('Choose a person',''),...(state.people||[]).filter(p=>ids.has(p.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>option(p.name,p.id)));
 select.value=teamHistoryPersonId;box.replaceChildren();
 if(!teamHistoryPersonId){box.append(emptyNote('Choose a person to see their review history and what needs a conversation.'));return;}
 const person=(state.people||[]).find(p=>p.id===teamHistoryPersonId);if(!person){box.append(emptyNote('This person is no longer in People. The reviews remain in the archive.'));return;}
 if(teamHistoryLoading){box.append(el('p','hint','Loading '+person.name+'’s history…'));return;}if(teamHistoryError){box.append(el('p','error',teamHistoryError),actionBtn('secondary','Retry history',()=>loadTeamHistory(person.id)));return;}
 const rows=teamHistoryRows.filter(r=>r.person_id===person.id),head=el('section','card team-history-head');
 const top=el('div','card-heading'),name=el('h2','',person.name);name.prepend(avatar(person.name));top.append(name,actionBtn('quiet small-action','Open profile',()=>openPerson(person.id)));head.append(top);
 const draft=rows.find(r=>r.status==='draft'),actions=el('div','action-group');actions.append(draft?actionBtn('primary','Continue preparation',()=>openTeamReview(draft.id)):actionBtn('primary','Prepare next conversation',()=>openPrepareReview(person)));head.append(actions);box.append(head);
 const open=openReviewAgreements(rows),next=el('section','card team-next-conversation');
 // The person in numbers (2026-12-18, Stitch): finalized reviews, open agreements and the end of the last review, by code.
 const finals=rows.filter(r=>r.status==='finalized').sort((a,b)=>(b.period?.end||'').localeCompare(a.period?.end||'')),tiles=el('div','team-history-tiles'),tile=(label,value,tone='')=>{const t=el('div','today-tile '+tone);t.append(el('span','today-tile-label',label),el('strong','today-tile-value',String(value)));return t;};
 tiles.append(tile('Finalized reviews',finals.length),tile('Open agreements',open.length,open.length?'decision':''),tile('Last review',finals[0]?.period?.end?date(finals[0].period.end):'—'));head.insertBefore(tiles,head.lastChild);next.append(el('h3','','For the next conversation'));
 if(!open.length)next.append(el('p','hint','No open agreements recorded. Add what you agree after the conversation.'));
 for(const a of open){const line=el('div','team-history-agreement');line.append(el('p','',a.text),el('p','hint',(a.owner==='manager'?'My support':a.owner==='both'?'Both':'The person')+(a.due_date?' · check by '+date(a.due_date):'')),actionBtn('quiet small-action','Check agreement',()=>openTeamReview(a.review_id)));if(a.expected_result)line.append(el('p','hint','Expected: '+a.expected_result));next.append(line);}box.append(next);
 const order=el('select');order.setAttribute('aria-label','History order');order.append(option('Newest first','newest'),option('Oldest first','oldest'));
 const list=el('div','team-review-timeline');const draw=()=>{
  list.replaceChildren();const visible=currentReviewRows(rows).slice();if(order.value==='oldest')visible.reverse();
  for(const r of visible){const card=teamReviewCard(r),main=card.querySelector('.entity-main');
   main.append(el('p','hint',r.conversation_at?'Conversation held · '+dateTime(r.conversation_at):'Conversation not recorded as held'));
   if(r.overlaps?.length)main.append(el('p','notice','Overlapping period · check before comparing'));
   for(const h of r.highlights||[])main.append(el('p','team-timeline-agreement',h.label+' · '+h.text));
   for(const a of r.agreements||[])main.append(el('p','team-timeline-agreement',a.text+' · '+(a.owner==='manager'?'Me':a.owner==='both'?'Both':'The person')+' · '+a.status+(a.verified_at?' · result checked':'')));
   const related=new Set([r.id]);let changed=true;while(changed){changed=false;for(const v of rows)if((related.has(v.supersedes)||related.has(v.superseded_by))&&!related.has(v.id)){related.add(v.id);changed=true;}}
   const versions=rows.filter(v=>v.id!==r.id&&related.has(v.id));
   if(versions.length){const details=el('details','team-review-versions');details.append(el('summary','','Versions · '+versions.length),...versions.map(teamReviewCard));main.append(details);}list.append(card);
  }
  if(!visible.length)list.append(emptyNote('No reviews yet. Prepare the first conversation.'));
 };order.onchange=draw;box.append(el('h3','','Review history'),order,list);draw();syncRoute(true);
}
$('team-history-person').onchange=()=>perform(()=>openTeamPerson($('team-history-person').value));
// Reviews: every 1:1 review with its person, period, status and coverage. Search by person, filter by status.
const REVIEW_STATUS={draft:{tone:'warn',label:'Draft'},finalized:{tone:'ok',label:'Finalized'},superseded:{tone:'muted',label:'Superseded'}};
function reviewPeriod(period){const at=value=>dateTime(value);return at(period.start)+' – '+at(period.end)+' · '+period.timezone;}
function reviewCoverage(review){const sources=review.coverage?.sources||[];return sources.length?AtlantaUX.count(sources.length,'source'):'No facts collected yet';}
// A review keeps the name from its time; a later rename shows both. The person ID keeps the attribution.
function reviewPersonName(review){const now=(state.people||[]).find(p=>p.id===review.person_id)?.name||review.person_current_name;return now&&now!==review.person_name?now+' (then '+review.person_name+')':review.person_name;}
function teamReviewCard(review){
 const card=el('article','entity-card team-review-card'),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta');
 top.append(btn('entity-title',reviewPersonName(review)+' · 1:1 review',()=>perform(()=>openTeamReview(review.id))));
 meta.append(statusBadge(REVIEW_STATUS[review.status]||{tone:'muted',label:review.status}),el('span','',reviewPeriod(review.period)));
 if(review.version>1)meta.append(el('span','','Version '+review.version));
 meta.append(el('span','',reviewCoverage(review)),el('span','',(review.finalized_at?'Finalized ':'Created ')+date(review.finalized_at||review.created)));
 main.append(top,meta);card.append(main);return card;
}
function renderTeamReviews(){
 const box=$('team-reviews'),rows=teamReviewRows||[],query=$('team-review-search').value.trim().toLocaleLowerCase(),status=$('team-review-status').value;
 const shown=rows.filter(r=>(!status||r.status===status)&&(!query||reviewPersonName(r).toLocaleLowerCase().includes(query)));
 box.replaceChildren(...shown.map(teamReviewCard));
 $('team-review-search').hidden=$('team-review-status').hidden=!rows.length;
 if(!rows.length)box.append(emptyNote('No 1:1 reviews yet. Choose Prepare 1:1 on a member of your team.'));
 else if(!shown.length)box.append(emptyNote('No review matches this search or status.'));
}
$('team-review-search').oninput=$('team-review-status').onchange=renderTeamReviews;
// Prepare 1:1: the period comes from the last finalized review, or the last 7 days. Creating the draft collects nothing yet.
const localInput=value=>{const d=new Date(value),pad=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());};
async function openPrepareReview(person){
 const next=await api('/api/team/review/prepare?person='+encodeURIComponent(person.id));teamReviewPerson=person;
 $('team-review-dialog-title').textContent='Prepare 1:1 · '+person.name;$('team-review-error').hidden=true;
 $('team-review-period-hint').textContent=next.first?'First review: the last 7 days. Change the period if you need a different one.':'From the end of the last finalized review until now.';
 $('team-review-start').value=localInput(next.start);$('team-review-end').value=localInput(next.end);$('team-review-dialog').showModal();
}
$('team-review-form').onsubmit=event=>{event?.preventDefault();return perform(async()=>{
 try{const review=await api('/api/team/review/create',{person_id:teamReviewPerson.id,start:$('team-review-start').value,end:$('team-review-end').value});$('team-review-dialog').close();toast('Draft review created');await openTeamReview(review.id,{saved:true});}
 catch(exc){$('team-review-error').textContent=exc.message;$('team-review-error').hidden=false;}
});};
$('team-review-close').onclick=()=>$('team-review-dialog').close();
// One review: the period, status and coverage on top; the review text; then the conversation notes, which stay editable.
async function openTeamReview(id,{saved=false}={}){
 // After a save in a dialog nothing is unsaved; the dialog save is still settling.
 if(!saved&&!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;
 const sequence=++teamSequence,request=readers.start('team-review'),review=await api('/api/team/review?id='+encodeURIComponent(id));if(sequence!==teamSequence||!readers.current(request))return;teamReviewId=id;teamHistoryPersonId=review.person_id;teamReview=review;show('team');renderLibrary();renderTeamReview();
}
function renderTeamReview(){
 $('team-attention-panel').hidden=true;
 const r=teamReview,box=$('team-review-panel');$('team-members-panel').hidden=$('team-reviews-panel').hidden=$('team-increments-panel').hidden=$('team-workload-panel').hidden=true;box.hidden=false;
 for(const b of $('team-tabs').querySelectorAll('button')){const on=b.dataset.teamTab==='reviews';b.classList.toggle('selected',on);b.setAttribute('aria-selected',String(on));}
 editorDirty.clear('team-review');editorDirty.clear('team-notes');editorDirty.clear('team-agreements');editorDirty.clear('team-previous');editorDirty.clear('team-context');editorDirty.clear('team-conversation');syncRoute(true);
 if(teamDrafts.id!==r.id)teamDrafts={id:r.id};
 const drafts=teamDrafts;
 const back=actionBtn('quiet team-back','← Person’s history',()=>openTeamPerson(r.person_id));
 const head=el('div','card team-review-head'),title=el('h2','',reviewPersonName(r)+' · 1:1 review'),meta=el('div','entity-meta');
 meta.append(statusBadge(REVIEW_STATUS[r.status]||{tone:'muted',label:r.status}),el('span','',reviewPeriod(r.period)),el('span','','Version '+r.version),el('span','',reviewCoverage(r)));
 head.append(el('p','eyebrow','1:1 REVIEW'),title,meta);
 if(r.overlaps?.length)head.append(el('p','notice','This period overlaps '+AtlantaUX.count(r.overlaps.length,'finalized review')+'. Counts cannot be added together. Check the periods before finalizing.'));
 // The limitations are in the Coverage section of the review; the head names only what waits for a person.
 if(r.coverage?.excluded)head.append(el('p','hint',AtlantaUX.count(r.coverage.excluded,'item')+' excluded from the analysis · '+(r.coverage.excluded===1?'it needs':'they need')+' confirmation. See Coverage.'));
 if(r.status==='superseded'&&r.superseded_by)head.append(el('p','notice','A newer version replaces this review.'));
 // A source that changed after the review: a finalized review stays fixed and suggests a new version.
 if(r.facts_need_refresh)head.append(el('p','notice',r.status==='draft'?'This preparation uses earlier counting rules. Refresh facts to separate old work from new activity.':'This fixed review uses earlier counting rules. Create a new version to refresh its facts.'));
 const changes=r.source_changes||[];
 if(changes.length&&r.status!=='superseded'){const box=el('details','notice team-source-changes');box.append(el('summary','',AtlantaUX.count(changes.length,'source')+' changed after this review was collected.'+(r.status==='finalized'?' Make a new version to correct it.':' Collect the facts again to update it.')),...changes.map(c=>el('p','hint',(c.removed?'Removed · ':'Changed · ')+c.text)));head.append(box);}
 // The AI run of this review: what wrote it, or that it is incomplete and blocks Finalize.
 const gen=r.generator;if(gen)head.append(el('p',gen.complete?'hint':'notice',gen.complete?'AI preparation · '+gen.model+' · '+(gen.at?dateTime(gen.at):'')+(gen.rejected?' · '+AtlantaUX.count(gen.rejected,'statement')+' rejected by the check':''):'The AI preparation is incomplete. Run it again before you finalize; the finished parts are kept.'));
 const aiJob=teamAIJob&&teamAIJob.review_id===r.id?teamAIJob:null;
 if(aiJob?.running){const line=el('p','notice team-ai-progress',aiJob.status+(aiJob.total>1?' · '+aiJob.done+' of '+aiJob.total+' parts':''));line.append(' ',actionBtn('quiet small-action','Stop',async()=>{teamAIJob=await api('/api/team/review/ai/stop',{job:aiJob.id});refreshJobs();renderTeamReview();}));head.append(line);}
 else if(aiJob?.error)head.append(el('p','error',aiJob.error));
 const ghJob=teamGitHubJob&&teamGitHubJob.review_id===r.id?teamGitHubJob:null;
 if(ghJob?.running){const line=el('p','notice team-ai-progress','GitHub · '+ghJob.status);line.append(' ',actionBtn('quiet small-action','Stop',async()=>{teamGitHubJob=await api('/api/team/review/github/stop',{job:ghJob.id});refreshJobs();renderTeamReview();}));head.append(line);}
 else if(ghJob?.error)head.append(el('p','error',ghJob.error));
 for(const text of r.coverage?.github?.limitations||[])head.append(el('p','hint','GitHub · '+text));
 const actions=el('div','action-group team-review-actions'),draft=r.status==='draft';
 const text=el('textarea','team-review-text');text.rows=22;text.setAttribute('aria-label','Review text');
 text.oninput=()=>{const edited=text.value!==teamReview.review_md;if(edited)drafts.review_md=text.value;else delete drafts.review_md;editorDirty.set('team-review',edited);};
 if(drafts.review_md!==undefined&&draft&&drafts.review_md!==r.review_md){text.value=drafts.review_md;editorDirty.set('team-review',true);}else{delete drafts.review_md;text.value=r.review_md;}
 const saveText=async()=>{if(text.value!==teamReview.review_md){teamReview=await api('/api/team/review/save',{id:r.id,revision:teamReview.revision,review_md:text.value});}delete drafts.review_md;editorDirty.clear('team-review');};
 if(draft){
  actions.append(actionBtn('primary','Finalize',async()=>{if(!(await ask('Finalize this review? The review text is then fixed. A correction becomes a new version. The conversation notes stay editable.',{ok:'Finalize'})))return;if(r.overlaps?.length&&!(await ask('This period overlaps another finalized review. Keep this overlapping period?',{ok:'Keep overlapping period'})))return;await saveText();teamReview=await api('/api/team/review/finalize',{id:r.id,revision:teamReview.revision,acknowledge_overlap:!!r.overlaps?.length});toast('Review finalized');renderTeamReview();}),
   actionBtn('secondary','Save draft',async()=>{await saveText();toast('Draft saved');renderTeamReview();}),
   actionBtn('secondary','Collect GitHub contribution…',()=>openTeamGitHub(r)),
   actionBtn('secondary','Prepare with AI…',()=>openTeamAI(r)),
   actionBtn('secondary','Refresh facts…',()=>previewTeamFacts(r)),
   actionBtn('quiet danger-text','Discard draft',async()=>{if(!(await ask('Discard this draft? The next period does not change.',{ok:'Discard draft',danger:true})))return;await api('/api/team/review/discard',{id:r.id,revision:teamReview.revision});editorDirty.clear('team-review');editorDirty.clear('team-notes');editorDirty.clear('team-agreements');editorDirty.clear('team-previous');teamDrafts={};toast('Draft discarded');await openTeam('reviews');}));
 }else{
  if(r.status==='finalized')actions.append(actionBtn('secondary','New version…',async()=>{if(!(await ask('Make a new version to correct this review? This review stays as it is until you finalize the new version.',{ok:'Make new version'})))return;const fresh=await api('/api/team/review/version',{id:r.id});await openTeamReview(fresh.id);}));
 }
 actions.append(actionBtn('secondary','Export Markdown',()=>exportTeamReview(teamReview)));
 // Delete is explicit and removes the review, its notes, actions, goals and evidence from this Mac.
 if(r.status!=='draft')actions.append(actionBtn('quiet danger-text','Delete review…',async()=>{if(!(await ask('Delete this 1:1 review of '+reviewPersonName(r)+' with its notes, actions, goals and evidence from this Mac? This cannot be undone. Earlier backup archives keep their copies until you delete them.',{ok:'Delete review',danger:true})))return;await api('/api/team/review/delete',{id:r.id,revision:teamReview.revision});editorDirty.clear('team-notes');editorDirty.clear('team-agreements');editorDirty.clear('team-previous');teamDrafts={};toast('Review deleted');await openTeam('reviews');}));
 // The version links: to the newer review, and to the one that this version replaces.
 if(r.status==='superseded'&&r.superseded_by)actions.prepend(actionBtn('primary','Open the newer version',()=>openTeamReview(r.superseded_by)));
 if(r.supersedes)actions.append(actionBtn('quiet','Open the version it replaces',()=>openTeamReview(r.supersedes)));
 const secondary=[...actions.children].filter(b=>['Collect GitHub contribution…','Refresh facts…','Discard draft','Export Markdown','Delete review…'].includes(b.textContent));if(secondary.length)actions.append(rowMenu('More review actions',...secondary));
 head.append(actions);
 const body=el('section','card team-review-body');body.append(el('h3','','Review'));
 // A draft reads like the final review; Edit text opens the Markdown.
 if(draft){const view=markdownBlock(r.review_md),edit=btn('secondary small-action team-edit-text','Edit text');text.hidden=true;
  // Unsaved edits of the text stay open in the editor, so they are in view.
  if(drafts.review_md!==undefined)queueMicrotask(()=>edit.click());edit.onclick=()=>{const open=text.hidden;text.hidden=!open;view.hidden=open;edit.textContent=open?'Show the review':'Edit text';if(open)text.focus();};body.querySelector('h3').after(edit);body.append(view,text);}
 else body.append(markdownBlock(r.review_md));
 for(const section of body.querySelectorAll('.markdown'))quietReviewSections(section);
 body.append(evidenceList(r));
 const notesCard=el('section','card team-review-notes'),notes=el('textarea','team-notes-text');notes.rows=8;notes.placeholder='Notes, agreed actions and goals of the conversation';notes.setAttribute('aria-label','Conversation notes');
 if(drafts.notes_md!==undefined&&drafts.notes_md!==r.notes_md){notes.value=drafts.notes_md;editorDirty.set('team-notes',true);}else{delete drafts.notes_md;notes.value=r.notes_md;}
 notes.oninput=()=>{const edited=notes.value!==teamReview.notes_md;if(edited)drafts.notes_md=notes.value;else delete drafts.notes_md;editorDirty.set('team-notes',edited);};
 const saveNotes=actionBtn('secondary small-action','Save notes',async()=>{const value=notes.value;teamReview=await api('/api/team/review/notes',{id:r.id,revision:teamReview.revision,notes_md:value});if(notes.value===value){delete drafts.notes_md;editorDirty.clear('team-notes');}toast('Notes saved');});
 notesCard.append(el('h3','','Conversation notes'),el('p','hint','Separate from the review. Edit them before and after the conversation; they never change the review.'),notes,saveNotes);
 box.replaceChildren(back,head,...(r.previous_agreements?.agreements?.length?[previousAgreementsCard(r.previous_agreements,drafts)]:[]),reviewConversationCard(r,drafts),...(r.outstanding_agreements?.length?[outstandingAgreementsCard(r.outstanding_agreements)]:[]),body,privateContextCard(r,drafts),...(r.private_preparation?[privatePreparationCard(r)]:[]),notesCard,agreementsCard(r,drafts));
}
function quietReviewSections(root){
 const headings=[...root.querySelectorAll('h2')];
 for(const heading of headings){
  const children=[];let next=heading.nextElementSibling;while(next&&next.tagName!=='H2'){children.push(next);next=next.nextElementSibling;}
  if(children.length===1&&children[0].tagName==='P'&&/^_?(No confirmed|No accepted|No recorded|Not collected yet|The AI step suggests questions|This is the first review)/.test(children[0].textContent.trim())){children[0].remove();heading.remove();continue;}
  if(!['Coverage','Tasks','GitHub contribution','Change since the last review'].includes(heading.textContent.trim()))continue;
  const details=el('details','team-review-section');details.append(el('summary','',heading.textContent));heading.before(details);for(const child of children)details.append(child);heading.remove();
 }
}

function outstandingAgreementsCard(rows){
 const card=el('section','card');card.append(el('h3','','Still open from earlier conversations'));
 for(const a of rows){const line=el('div','team-history-agreement');line.append(el('p','',a.text),el('p','hint',(a.owner==='manager'?'My support':a.owner==='both'?'Both':'The person')+(a.due_date?' · check by '+date(a.due_date):'')),actionBtn('quiet small-action','Open agreement',()=>openTeamReview(a.review_id)));card.append(line);}return card;
}
function reviewConversationCard(r,drafts){
 const card=el('section','card'),date=el('input');date.type='datetime-local';date.setAttribute('aria-label','Conversation held at');date.value=drafts.conversation_at??(r.conversation_at?localInput(r.conversation_at):'');
 const original=r.conversation_at?localInput(r.conversation_at):'';
 date.oninput=()=>{drafts.conversation_at=date.value;editorDirty.set('team-conversation',date.value!==original);};
 if(drafts.conversation_at!==undefined)editorDirty.set('team-conversation',date.value!==original);
 // The date and its button stand in one row (2026-12-19, Stitch).
 const row=el('div','team-conversation-row');row.append(date,actionBtn('secondary small-action','Save conversation date',async()=>{teamReview=await api('/api/team/review/conversation',{id:r.id,revision:teamReview.revision,conversation_at:date.value||null});delete drafts.conversation_at;editorDirty.clear('team-conversation');renderTeamReview();}));
 card.append(el('h3','','Conversation'),el('p','hint','Finalizing fixes the preparation. Record the conversation date separately, after it happens. Times are in Europe/Sofia.'),row);return card;
}
$('team-context-close').onclick=$('team-context-cancel').onclick=()=>$('team-context-dialog').close();
function privatePreparationCard(r){
 const card=el('section','card');card.append(el('h3','','Private AI preparation'),el('p','hint','Uses the context you selected. Interpretations and reported views need checking. This part is excluded from Markdown exports.'),markdownBlock(r.private_preparation),evidenceList({...r,evidence:[...(r.evidence||[]),...(r.private_evidence||[])]}));return card;
}
function privateContextCard(r,drafts){
 const card=el('details','card team-private-context');card.append(el('summary','','Private preparation context'));
 const original=r.context||{},context=structuredClone(drafts.context||original),draft=r.status==='draft',fields=[['role','Role, expected results and authority'],['employee_view','The person’s view — as recorded by me'],['manager_support','My support, blockers and changed priorities'],['focus','Development focus and examples']];
 const dirty=()=>{drafts.context=structuredClone(context);editorDirty.set('team-context',JSON.stringify(context)!==JSON.stringify(original));};
 for(const [key,title] of fields){const label=el('label','',title),input=el('textarea');input.rows=2;input.maxLength=5000;input.value=context[key]||'';input.disabled=!draft;input.oninput=()=>{context[key]=input.value;dirty();};label.append(input);card.append(label);}
 const chosen=new Map((context.observations||[]).map(o=>[o.id,o])),list=el('div');
 if(r.context_changes?.length)card.append(el('p','notice','A selected observation’s transcript changed or was removed. The saved snapshot stays; check it before using it in AI preparation.'));
 const draw=()=>{list.replaceChildren();for(const o of chosen.values()){const row=el('div','team-context-observation');row.append(el('p','',o.text),el('p','hint','AI interpretation · '+o.meeting_title+' · '+date(o.occurred_at)),listenButton(o.meeting_id,stampSeconds(o.timestamp),{className:'quiet small-action',label:'Source'}));if(draft)row.append(actionBtn('quiet small-action','Remove from context',()=>{chosen.delete(o.id);context.observations=[...chosen.values()];dirty();draw();}));list.append(row);}};draw();
 card.append(el('p','hint','Selected team observations stay interpretations with a link to the recording. Context is private and excluded from exports.'),list);
 if(draft)card.append(actionBtn('secondary small-action','Choose observations from meetings…',async()=>{
  const data=await api('/api/team/review/context?id='+encodeURIComponent(r.id)),dialog=$('team-context-dialog'),box=$('team-context-body');box.replaceChildren(el('h3','','Choose private observations'));
  const selected=new Map(chosen);for(const o of data.observations){const label=el('label','team-observation-choice'),check=el('input');check.type='checkbox';check.checked=selected.has(o.id);check.onchange=()=>{if(check.checked)selected.set(o.id,o);else selected.delete(o.id);};label.append(check,el('span','',o.text+' · '+o.meeting_title+' · '+o.timestamp));box.append(label);}
  if(!data.observations.length)box.append(emptyNote('No current team observations with a recording reference in this period. Existing saved selections remain.'));
  box.append(actionBtn('primary','Use selected observations',()=>{if(selected.size>20)throw new Error('Choose at most 20 observations');chosen.clear();for(const [id,o] of selected)chosen.set(id,o);context.observations=[...chosen.values()];dirty();draw();dialog.close();}));dialog.showModal();
 }));
 const label=el('label','check'),include=el('input');include.type='checkbox';include.checked=!!context.include_in_ai;include.disabled=!draft;include.onchange=()=>{context.include_in_ai=include.checked;dirty();};label.append(include,document.createTextNode('Include this private context in the next AI preview'));card.append(label);
 if(draft)card.append(actionBtn('secondary small-action','Save private context',async()=>{teamReview=await api('/api/team/review/context',{id:r.id,revision:teamReview.revision,context:{...context,observation_ids:[...chosen.keys()]}});delete drafts.context;editorDirty.clear('team-context');renderTeamReview();}));
 if(drafts.context){card.open=true;editorDirty.set('team-context',true);}return card;
}
async function previewTeamFacts(r){
 if(editorDirty.keys().some(k=>k.startsWith('team-'))){toast('Save your edits before refreshing facts');return;}
 const proposal=await api('/api/team/review/preview-collect',{id:r.id,revision:r.revision}),dialog=$('team-context-dialog'),box=$('team-context-body');
 const current=el('details');current.append(el('summary','','Current review text'),markdownBlock(r.review_md));
 box.replaceChildren(el('h3','','Preview refreshed facts'),el('p','notice','Applying replaces the review text, including manual edits and the GitHub/AI sections. Conversation notes, context and agreements stay. Cancel keeps everything.'),current,markdownBlock(proposal.review_md),actionBtn('primary','Replace review text with these facts',async()=>{teamReview=await api('/api/team/review/apply-collect',{id:r.id,revision:r.revision,token:proposal.token});dialog.close();renderTeamReview();}));dialog.showModal();
}
// The evidence records that the review cites: what, when, why it counts, and the quote. Each opens its source.
const EVIDENCE_LABELS={task_assigned:'Assigned',task_taken_on:'Taken on',task_completed:'Completed',result_confirmed:'Result checked',task_existing:'Taken on before this period',task_update:'Reported update',task_state_changed:'State changed',review_context:'Private context',team_observation:'AI interpretation',task_overdue:'Overdue',task_not_started:'Not started on time',task_cancelled:'Cancelled',task_transferred:'Transferred',task_left:'Took part until',due_changed:'Due date changed',task_open:'Open',task_carried:'Carried over',decision:'Decision',waits_for:'Waits for',github_pr_opened:'PR opened',github_pr_merged:'PR merged',github_pr_closed_without_merge:'PR closed',github_pr_changed:'PR changed',github_review:'Review given',github_commit:'Commit'};
function evidenceList(r){
 const box=el('details','team-evidence'),rows=r.evidence||[];box.append(el('summary','','Evidence · '+rows.length));
 if(!rows.length){box.append(el('p','hint','No evidence records in this review.'));return box;}
 for(const e of rows){
  const row=el('div','team-evidence-row'),head=el('div','entity-meta');
  head.append(el('strong','',e.id),el('span','',EVIDENCE_LABELS[e.kind]||e.kind),el('span','',e.occurred_at?date(e.occurred_at):''),el('span','',e.confirmation_basis));
  row.append(head,el('p','',e.facts?.text||''));if(e.quote)row.append(el('blockquote','',e.quote));
  const ref=e.source_ref||{},links=el('div','action-group');row.append(links);
  if(ref.meeting_id&&ref.timestamp)links.append(listenButton(ref.meeting_id,stampSeconds(ref.timestamp),{label:'',className:'chip-listen',title:'Play from '+ref.timestamp}));
  if(ref.url&&/^https:\/\/github\.com\//.test(ref.url)){const open=el('a','quiet small-action button-link','Open on GitHub ');open.append(icon('external'));open.href=ref.url;open.target='_blank';open.rel='noopener noreferrer';links.append(open);}
  if(ref.item_id)links.append(actionBtn('quiet small-action','Open the work item',async()=>{let item=null;try{item=(await api('/api/items/'+ref.item_id)).item;}catch{toast('This work item no longer exists');return;}if(!item){toast('This work item no longer exists');return;}if(item.kind==='task')return openTaskPanel(item.id);show('tasks');lastTasks='';await loadTasks();showWorkTab(item.kind==='question'?'questions':item.kind);}));
  box.append(row);
 }
 return box;
}
// AI preparation: a preview of the destination and the exact records, an explicit approval, then one job.
let teamAIPreview=null,teamAIJob=null,teamAITimer=null;
async function openTeamAI(r){
 if(editorDirty.keys().some(k=>['team-review','team-context'].includes(k))){toast('Save the draft and private context first');return;}
 const p=await api('/api/team/review/ai/preview?id='+encodeURIComponent(r.id));teamAIPreview=p;
 const box=$('team-ai-summary');box.replaceChildren();$('team-ai-error').hidden=true;$('team-ai-approve').checked=false;$('team-ai-start').disabled=true;
 if(!p.ai_available){$('team-ai-error').textContent=p.ai_unavailable_reason;$('team-ai-error').hidden=false;}
 const t=p.target,facts=[['Destination',(t.provider==='openai'?'OpenAI':'Configured API')+' · '+t.local_ai_model],['Address',t.local_ai_base_url||'—'],['Records',p.records+' · '+AtlantaUX.count(p.batches,'part')+' · '+p.characters.toLocaleString('en-GB')+' characters']];
 for(const [name,value] of facts){const row=el('p','team-ai-fact');row.append(el('strong','',name+': '),document.createTextNode(value));box.append(row);}
 if(p.remote)box.append(el('p','notice','This destination is outside this Mac. The records, with their quotes and the name '+r.person_name+', leave the Mac.'));
 if(p.input.records.some(row=>['review_context','team_observation'].includes(row.kind)))box.append(el('p','notice','Includes selected private context. The generated preparation stays private and is excluded from exports.'));
 box.append(el('p','hint','Each part keeps connected work together in chronological order. Shared context repeats across parts; the preview shows the exact requests.'));
 if(!p.records)box.append(el('p','hint','This review has no records. The AI can only say that there is not enough data.'));
 $('team-ai-input').textContent=JSON.stringify(p.batch_inputs,null,2);$('team-ai-dialog').showModal();
}
$('team-ai-approve').onchange=()=>{$('team-ai-start').disabled=!$('team-ai-approve').checked||!teamAIPreview?.ai_available;};
$('team-ai-form').onsubmit=event=>{event?.preventDefault();return perform(async()=>{
 try{teamAIJob=await api('/api/team/review/ai/start',{id:teamReview.id,preview_token:teamAIPreview.preview_token,approved:$('team-ai-approve').checked});refreshJobs();$('team-ai-dialog').close();renderTeamReview();pollTeamAI();}
 catch(exc){$('team-ai-error').textContent=exc.message;$('team-ai-error').hidden=false;}
});};
$('team-ai-close').onclick=()=>$('team-ai-dialog').close();
// The job runs in the background; the page follows it and reloads the draft when it ends.
function pollTeamAI(){
 clearTimeout(teamAITimer);if(!teamAIJob)return;
 teamAITimer=setTimeout(()=>perform(async()=>{
  try{teamAIJob=await api('/api/team/review/ai/status?job='+teamAIJob.id);}catch(exc){refreshJobs();throw exc;}
  refreshJobs();
  const here=view==='team'&&teamReview?.id===teamAIJob.review_id;
  if(teamAIJob.running){if(here&&!editorDirty.has())renderTeamReview();pollTeamAI();return;}
  if(teamAIJob.status==='Ready to review')toast('AI preparation ready · check it against the evidence');
  else if(teamAIJob.error)toast('AI preparation stopped: '+teamAIJob.error);
  if(here){teamReview=await api('/api/team/review?id='+encodeURIComponent(teamReview.id));renderTeamReview();}
 }),1500);
}
// GitHub: find the repositories with activity, let the person exclude some, then collect in the background.
let teamGitHubFound=null,teamGitHubJob=null,teamGitHubTimer=null;
async function openTeamGitHub(r){
 if(editorDirty.keys().some(k=>['team-review','team-context'].includes(k))){toast('Save the draft and private context first');return;}
 if(r.generator&&!(await ask('Collecting GitHub removes the AI part, because it may cite old records. Run the AI again after it. Continue?',{ok:'Continue'})))return;
 const box=$('team-github-repos');box.replaceChildren();$('team-github-error').hidden=true;$('team-github-start').disabled=true;$('team-github-hint').textContent='Finding the repositories with activity in the period…';$('team-github-dialog').showModal();
 try{teamGitHubFound=await api('/api/team/review/github/discover?id='+encodeURIComponent(r.id));}
 catch(exc){$('team-github-error').textContent=exc.message;$('team-github-error').hidden=false;$('team-github-hint').textContent='';return;}
 const f=teamGitHubFound;$('team-github-hint').textContent=f.repositories.length?'@'+f.login+' · '+AtlantaUX.count(f.repositories.length,'repository','repositories')+' with pull requests or reviews in the period. Clear a repository to leave it out.':'@'+f.login+' has no pull requests or reviews in the period that this token can see.';
 for(const repo of f.repositories){const label=el('label','project-choice'),check=el('input');check.type='checkbox';check.value=repo.name;check.checked=true;check.onchange=syncGitHubStart;label.append(check,document.createTextNode(repo.name+' · '+[repo.authored&&AtlantaUX.count(repo.authored,'pull request'),repo.reviewed&&AtlantaUX.count(repo.reviewed,'review')].filter(Boolean).join(' · ')));box.append(label);}
 for(const text of f.limitations)box.append(el('p','notice',text));
 syncGitHubStart();
}
function syncGitHubStart(){const n=$('team-github-repos').querySelectorAll('input:checked').length;$('team-github-start').disabled=!n;$('team-github-start').textContent=n?'Collect from '+AtlantaUX.count(n,'repository','repositories'):'Collect';}
$('team-github-form').onsubmit=event=>{event?.preventDefault();return perform(async()=>{
 try{teamGitHubJob=await api('/api/team/review/github/start',{id:teamReview.id,revision:teamGitHubFound.revision,repositories:[...$('team-github-repos').querySelectorAll('input:checked')].map(c=>c.value)});refreshJobs();$('team-github-dialog').close();renderTeamReview();pollTeamGitHub();}
 catch(exc){$('team-github-error').textContent=exc.message;$('team-github-error').hidden=false;}
});};
$('team-github-close').onclick=()=>$('team-github-dialog').close();
function pollTeamGitHub(){
 clearTimeout(teamGitHubTimer);if(!teamGitHubJob)return;
 teamGitHubTimer=setTimeout(()=>perform(async()=>{
  try{teamGitHubJob=await api('/api/team/review/github/status?job='+teamGitHubJob.id);}catch(exc){refreshJobs();throw exc;}
  refreshJobs();
  const here=view==='team'&&teamReview?.id===teamGitHubJob.review_id;
  if(teamGitHubJob.running){if(here&&!editorDirty.has())renderTeamReview();pollTeamGitHub();return;}
  if(teamGitHubJob.status==='Ready to review')toast('GitHub contribution collected');else if(teamGitHubJob.error)toast(teamGitHubJob.error);
  if(here){teamReview=await api('/api/team/review?id='+encodeURIComponent(teamReview.id));renderTeamReview();}
 }),1200);
}
// Actions and goals after the conversation: only what the manager saves counts. They stay editable, also after Finalize.
const AGREEMENT_OWNERS=[['person','The person'],['manager','Me'],['both','Both']],AGREEMENT_STATES=[['open','Open'],['done','Done'],['dropped','Dropped']];
function agreementRow(row,onchange,{full=true,person='',review=null}={}){
 const line=el('div','team-agreement'),kind=el('select'),text=el('input'),owner=el('select'),due=el('input'),status=el('select');
 kind.append(option('Action','action'),option('Goal','goal'));kind.value=row.kind;text.value=row.text;text.maxLength=1000;text.placeholder=row.kind==='goal'?'What should change?':'What will happen?';
 owner.append(...AGREEMENT_OWNERS.map(([v,l])=>option(l,v)));owner.value=row.owner;due.type='date';due.value=row.due_date||'';status.append(...AGREEMENT_STATES.map(([v,l])=>option(l,v)));status.value=row.status;
 for(const [c,n] of [[kind,'Kind'],[text,'Action or goal'],[owner,'Owner'],[due,'Due date'],[status,'State']])c.setAttribute('aria-label',n);
 const read=()=>Object.assign(row,{kind:kind.value,text:text.value,owner:owner.value,due_date:due.value||null,status:status.value});
 for(const c of [kind,text,owner,due,status])c.oninput=c.onchange=()=>{read();onchange();};
 if(!full){line.classList.add('compact');line.append(el('span','team-agreement-text',(row.kind==='goal'?'Goal · ':'Action · ')+row.text+(row.due_date?' · due '+date(row.due_date):'')),status);return line;}
 line.append(kind,text,owner,due,status);
 const result=el('details','team-agreement-result'),expected=el('textarea'),evidence=el('textarea'),checked=el('input');
 expected.value=row.expected_result||'';expected.maxLength=2000;expected.rows=2;expected.setAttribute('aria-label','Expected result of agreement');
 evidence.value=row.result_evidence||'';evidence.maxLength=2000;evidence.rows=2;evidence.setAttribute('aria-label','Evidence of result check');
 checked.type='checkbox';checked.checked=!!row.verified_at||row.verified===true;
 const label=(name,input)=>{const l=el('label','',name);l.append(input);return l;};
 result.append(el('summary','',checked.checked?'Result checked':'Expected result and check'),label('Expected result',expected),label('Evidence, test or result link',evidence),label('I checked this result',checked));
 const update=()=>{row.expected_result=expected.value;row.result_evidence=evidence.value;row.verified=checked.checked;if(checked.checked){row.status='done';status.value='done';}onchange();};
 expected.oninput=evidence.oninput=checked.onchange=update;
 status.onchange=()=>{read();if(status.value!=='done'){checked.checked=false;row.verified=false;}onchange();};
 const task=row.task_id?actionBtn('quiet small-action','Open linked task',()=>openTaskPanel(row.task_id)):row.kind==='action'?actionBtn('quiet small-action','Make a task…',async()=>{
  if(row.task_id)return openTaskPanel(row.task_id);if(!row.id||!review){toast('Save this agreement before making its task');return;}
  await openManualTask(null,{text:row.text,owner:row.owner==='person'?person:row.owner==='manager'?state.settings?.self_name||'':'',due:row.due_date||'',expected:row.expected_result||'',onCreated:async item=>{
   row.task_id=item.id;task.textContent='Open linked task';onchange();
   teamReview=await api('/api/team/review/link-task',{id:review.id,revision:teamReview.revision,agreement_id:row.id,task_id:item.id});delete teamDrafts.agreements;editorDirty.clear('team-agreements');renderTeamReview();
  }});
 }):el('span');line.append(task);
 line.append(actionBtn('quiet small-action','Remove',()=>{line.dispatchEvent(new CustomEvent('remove-agreement',{bubbles:true}));}));
 line.append(result);return line;
}
function agreementsCard(r,drafts={}){
 const saved=JSON.stringify(r.agreements||[]);if(drafts.agreements&&JSON.stringify(drafts.agreements)===saved)delete drafts.agreements;
 const card=el('section','card team-agreements'),list=el('div','team-agreement-list'),rows=structuredClone(drafts.agreements||r.agreements||[]);
 const dirty=()=>{const edited=JSON.stringify(rows)!==saved;if(edited)drafts.agreements=structuredClone(rows);else delete drafts.agreements;editorDirty.set('team-agreements',edited);};
 if(drafts.agreements)editorDirty.set('team-agreements',true);
 const draw=()=>{list.replaceChildren(...rows.map(row=>agreementRow(row,dirty,{person:reviewPersonName(r).replace(/ \(then .*\)$/,''),review:r})));if(!rows.length)list.append(emptyNote('No actions or goals yet. Add what you agreed in the conversation.'));};
 list.addEventListener('remove-agreement',event=>{const index=[...list.children].indexOf(event.target);if(index>=0){rows.splice(index,1);draw();dirty();}});
 const add=kind=>()=>{rows.push({kind,text:'',owner:'person',due_date:null,status:'open'});draw();dirty();list.lastElementChild?.querySelector('input')?.focus();};
 const save=actionBtn('secondary small-action','Save actions and goals',async()=>{teamReview=await api('/api/team/review/agreements',{id:r.id,revision:teamReview.revision,agreements:rows.filter(x=>x.text.trim())});delete drafts.agreements;editorDirty.clear('team-agreements');toast('Actions and goals saved');renderTeamReview();});
 const buttons=el('div','action-group');buttons.append(actionBtn('quiet small-action','＋ Action',add('action')),actionBtn('quiet small-action','＋ Goal',add('goal')),save);
 card.append(el('h3','','Agreed actions and goals'),el('p','hint','Only what you save here counts. The next review shows each one with its state. A task starts only when you create it.'),list,buttons);draw();return card;
}
// The actions and goals of the last 1:1, with their state. A change saves to that review; its text stays fixed.
function previousAgreementsCard(previous,drafts={}){
 const saved=JSON.stringify(previous.agreements),kept=drafts.previous?.revision===previous.revision&&JSON.stringify(drafts.previous.rows)!==saved;if(!kept)delete drafts.previous;
 const card=el('section','card team-agreements previous'),rows=structuredClone(kept?drafts.previous.rows:previous.agreements),list=el('div','team-agreement-list');
 if(kept)editorDirty.set('team-previous',true);
 const dirty=()=>{const edited=JSON.stringify(rows)!==saved;if(edited)drafts.previous={revision:previous.revision,rows:structuredClone(rows)};else delete drafts.previous;editorDirty.set('team-previous',edited);};
 list.append(...rows.map(row=>agreementRow(row,dirty,{full:false})));
 const save=actionBtn('secondary small-action','Save states',async()=>{await api('/api/team/review/agreements',{id:previous.review_id,revision:previous.revision,agreements:rows});delete drafts.previous;editorDirty.clear('team-previous');toast('States saved · collect the facts again to update this draft');teamReview=await api('/api/team/review?id='+encodeURIComponent(teamReview.id));renderTeamReview();});
 card.append(el('h3','','From the last 1:1 · '+date(previous.period.start)+' – '+date(previous.period.end)),el('p','hint','Mark each one done or dropped. Collect the facts again to show the new states in this draft.'),list,save);return card;
}
// Export: the review and the notes as one Markdown file. Nothing is sent anywhere.
function exportTeamReview(r){
 const agreements=(r.agreements||[]).map(a=>'- '+(a.kind==='goal'?'Goal':'Action')+' · '+a.text+' · '+(a.owner==='manager'?'Me':a.owner==='both'?'Both':'The person')+' · '+a.status+(a.due_date?' · check by '+date(a.due_date):'')+(a.expected_result?'\n  Expected result: '+a.expected_result:'')+(a.result_evidence?'\n  Result evidence: '+a.result_evidence:'')+(a.verified_at?'\n  Checked by '+a.verified_by+' · '+dateTime(a.verified_at):'')).join('\n');
 const text=r.review_md.trimEnd()+(r.conversation_at?'\n\nConversation held: '+dateTime(r.conversation_at):'')+'\n\n---\n\n## Conversation notes\n\n'+(r.notes_md.trim()||'_No notes._')+'\n\n## Agreed actions and goals\n\n'+(agreements||'_None._')+'\n',link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown'}));link.download='1-1-review-'+r.person_name.replace(/[^\p{L}\p{N}]+/gu,'-').toLowerCase()+'-'+r.period.end.slice(0,10)+'-v'+r.version+'.md';
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
$('team-form').onsubmit=event=>{event?.preventDefault();return perform(async()=>{
 const {action,person}=teamDialogAction,chosen=person||(state.people||[]).find(p=>p.id===$('team-person').value);if(!chosen)return;
 if(!validDates($('team-form')))return;
 try{const result=await api('/api/team/membership',{id:chosen.id,revision:(state.people||[]).find(p=>p.id===chosen.id)?.revision,action,date:$('team-date').value});
  state.people=result.people;teamData=result.team;$('team-dialog').close();if(action==='join')teamStatus='active';renderTeam();toast(action==='leave'?chosen.name+' left the team':chosen.name+' is in your team');}
 catch(exc){$('team-error').textContent=exc.message;$('team-error').hidden=false;}
});};
$('team-close').onclick=()=>$('team-dialog').close();
$('team-add').onclick=()=>openTeamDialog('join');
$('team-project').onchange=renderTeam;
for(const b of $('team-tabs').querySelectorAll('button'))b.onclick=()=>perform(()=>openTeam(b.dataset.teamTab));
$('open-team').onclick=()=>perform(()=>openTeam('attention'));
$('open-today').onclick=()=>perform(openToday);
$('open-projects').onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;show('projects');itemsData=await api('/api/items?light=1');await loadWorkspace();});
$('workspace-project').onchange=()=>perform(async()=>{if(!(await leaveEdits())){$('workspace-project').value=workspaceData?.project_id||'';return;}await loadWorkspace();});
$('workspace-refresh').onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;itemsData=await api('/api/items?light=1');await loadWorkspace();});
// One project editor (2026-12-20): New project and Edit project share it. Only the name is required; the stage is chosen
// here only for a new project, because a later stage has its own review. The dialog stays open until the save works.
function projectProfile(p){return {name:p.name,color:p.color||null,goal:p.goal||null,owner_person_id:p.owner_person_id||null,start_date:p.start_date||null,target_date:p.target_date||null,other_names:p.other_names||[],description:p.description||null,short_code:p.short_code||null,links:p.links||[],repositories:p.repositories||[],kind:p.kind||'delivery'};}
// Named links (2026-12-20): https only, never a user name or password in the address, as app/projects.py checks.
const LINK_CATEGORIES={documentation:'Documentation',production:'Production',development:'Development',testing:'Testing',monitoring:'Monitoring',infrastructure:'Infrastructure',api:'API',design:'Design',vendor:'Vendor',other:'Other'};
function linkProblem(value){let url;try{url=new URL(String(value||'').trim());}catch{return 'Enter a link as an https address';}if(url.protocol!=='https:'||!url.hostname)return 'Enter a link as an https address';if(url.username||url.password||/@/.test(String(value).split('/')[2]||''))return 'A link cannot contain a user name or password';return '';}
function projectLinkRow(link={}){
 const row=el('div','project-link-row'),category=el('select'),title=el('input'),url=el('input'),note=el('input'),remove=btn('quiet small-action','Remove',()=>row.remove());
 category.setAttribute('aria-label','Link category');category.append(...Object.entries(LINK_CATEGORIES).map(([value,label])=>option(label,value)));category.value=link.category||'documentation';
 title.maxLength=80;title.placeholder='Title';title.setAttribute('aria-label','Link title');title.value=link.title||'';url.type='url';url.maxLength=2000;url.placeholder='https://';url.setAttribute('aria-label','Link address');url.value=link.url||'';
 note.maxLength=200;note.placeholder='Description (optional)';note.setAttribute('aria-label','Link description');note.value=link.description||'';
 row.append(category,title,url,remove,note);row.value=()=>({title:title.value.trim(),url:url.value.trim(),category:category.value,...(note.value.trim()?{description:note.value.trim()}:{})});return row;}
// A pasted repository (2026-12-20), as app/github_source.normalize_repo reads it: owner/name, its https address with or
// without .git, or the SSH address. Anything else gives ''.
function repoFromInput(value){const match=String(value||'').trim().match(/^(?:https:\/\/(?:www\.)?github\.com\/|git@github\.com:)?([A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}?)(?:\.git)?\/?$/);const name=match?.[1]||'';return name&&!['.','..'].includes(name.split('/')[1])?name:'';}
// One repository field (2026-12-20) for New and Edit project: chips that open on GitHub, a field for a cached choice or a
// pasted address, and an explicit Refresh list. Opening it never asks GitHub; the repositories save with the project.
let editorRepos=[],repoCatalogTurn=0;
function drawEditorRepos(){const box=$('project-repo-chips');box.replaceChildren(...editorRepos.map(name=>{const chip=el('span','source-chip src-github'),link=el('a','repo-link',name),remove=btn('quiet small-action','Remove',()=>{editorRepos=editorRepos.filter(n=>n!==name);drawEditorRepos();});
 link.href='https://github.com/'+name;link.target='_blank';link.rel='noopener noreferrer';link.title='Open '+name+' on GitHub';remove.setAttribute('aria-label','Remove '+name);chip.append(link,remove);return chip;}));
 if(!editorRepos.length)box.append(el('span','hint','No repository linked.'));$('project-repos-count').textContent=editorRepos.length?' · '+editorRepos.length:'';}
function addEditorRepos(){const bad=[];for(const part of $('project-repos').value.split(/[\s,]+/).filter(Boolean)){const name=repoFromInput(part);if(!name)bad.push(part);else if(!editorRepos.some(n=>n.toLowerCase()===name.toLowerCase()))editorRepos.push(name);}$('project-repos').value=bad.join(', ');drawEditorRepos();return bad;}
function fillRepoChoices(data){const rows=data.repositories||[],count=AtlantaUX.count(rows.length,'repository','repositories'),job=data.job||{};$('project-repos-known').replaceChildren(...rows.map(r=>option(r.full_name+(r.archived?' · archived':''),r.full_name)));
 $('project-repos-status').textContent=job.running&&job.kind==='repositories'?job.status:job.kind==='repositories'&&job.error?'Refresh failed: '+job.error+' The cached list stays.':data.checked_at?count+' · last checked '+dateTime(data.checked_at):count+' cached';}
async function refreshRepoChoices(){const turn=++repoCatalogTurn;$('project-repos-refresh').disabled=true;
 try{let data=await api('/api/github/repos/sync',{});while(turn===repoCatalogTurn&&$('project-dialog').open&&data.job?.running&&data.job.kind==='repositories'){fillRepoChoices(data);await new Promise(done=>setTimeout(done,1000));data=await api('/api/github/repos/status');}if(turn===repoCatalogTurn)fillRepoChoices(data);}
 catch(error){$('project-repos-status').textContent='Repository list unavailable: '+error.message+' You can still paste an address.';}finally{$('project-repos-refresh').disabled=false;}}
// Unlinking a repository that tasks use as their destination asks first, as the old repository editor did.
async function confirmUnlinks(project,repos){const card=(workspaceData?.projects||[]).find(p=>p.id===project.id)||project,removed=(project.repositories||[]).filter(r=>!repos.some(n=>n.toLowerCase()===r.toLowerCase())),used=removed.filter(r=>card.repository_usage?.[r]);
 if(!used.length)return true;return ask('Unlink '+used.join(', ')+' from '+project.name+'?\n\n'+used.map(r=>AtlantaUX.count(card.repository_usage[r],'task')+' use '+r+' as their destination and may need a new repository.').join('\n')+'\n\nExisting GitHub issues and links stay.',{ok:'Unlink and save',cancel:'Keep editing'});}
function projectEditorValues(){return {kind:$('project-kind').value,description:$('project-description').value.trim(),short_code:$('project-code').value.trim(),links:[...$('project-links').children].map(row=>row.value()).filter(l=>l.title||l.url),name:$('project-name').value.trim(),color:$('project-color').value,goal:$('project-goal').value.trim(),owner_person_id:$('project-owner').value||null,start_date:$('project-start').value||null,target_date:$('project-target').value||null,other_names:$('project-names').value.split(',').map(n=>n.trim()).filter(Boolean)};}
function askProject(project=null,save=null,{section=null}={}){return new Promise(resolve=>{
 const dialog=$('project-dialog'),form=$('project-form'),edit=!!project;let result=null;
 $('project-dialog-title').textContent=edit?'Edit project':'New project';$('project-ok').textContent=edit?'Save project':'Create project';$('project-error').hidden=true;
 $('project-name').value=project?.name||'';$('project-goal').value=project?.goal||'';$('project-color').value=project?.color||PROJECT_PALETTE[projectList().length%PROJECT_PALETTE.length];
 $('project-stage').value='active';$('project-stage-field').hidden=edit;
 editorRepos=[...(project?.repositories||[])];repoCatalogTurn++;$('project-repos').value='';$('project-repos-status').textContent='';drawEditorRepos();$('project-repos-field').open=section==='repos'||!!editorRepos.length;
 $('project-repo-add').onclick=()=>{const bad=addEditorRepos();$('project-error').hidden=!bad.length;if(bad.length)$('project-error').textContent='Not a GitHub repository: '+bad.join(', ')+'. Enter owner/name or a github.com address.';};
 $('project-repos').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();$('project-repo-add').onclick();}};$('project-repos-refresh').onclick=()=>refreshRepoChoices();
 // The choices come from the cache of GitHub sync; opening the editor never asks GitHub (2026-12-20).
 if(typeof api==='function')api('/api/github/repos/status').then(fillRepoChoices).catch(()=>{$('project-repos-status').textContent='No cached repository list. Paste an address, or connect GitHub.';});
 $('project-owner').replaceChildren(option('No owner',''),...personOptions(state.people||[]));$('project-owner').value=project?.owner_person_id||'';
 $('project-description').value=project?.description||'';$('project-code').value=project?.short_code||'';$('project-kind').value=project?.kind||'delivery';
 $('project-links').replaceChildren(...(project?.links||[]).map(projectLinkRow));$('project-links-field').open=!!project?.links?.length;$('project-link-add').onclick=()=>{const row=projectLinkRow();$('project-links').append(row);row.querySelector?.('input')?.focus();};
 $('project-start').value=project?.start_date||'';$('project-target').value=project?.target_date||'';$('project-names').value=(project?.other_names||[]).join(', ');$('project-matching').open=!!project?.other_names?.length;
 form.onsubmit=event=>{event.preventDefault();if(!$('project-name').value.trim()){$('project-name').reportValidity();return;}if(!validDates(form))return;
  const values=projectEditorValues();if(!edit&&$('project-stage').value==='planning')values.lifecycle='planning';
  const linkError=values.links.map(l=>!l.title?'Each link needs a title.':linkProblem(l.url)).find(Boolean);if(linkError){$('project-links-field').open=true;$('project-error').textContent=linkError;$('project-error').hidden=false;return;}
  const bad=addEditorRepos();if(bad.length){$('project-repos-field').open=true;$('project-error').textContent='Not a GitHub repository: '+bad.join(', ')+'. Enter owner/name or a github.com address.';$('project-error').hidden=false;return;}
  if(editorRepos.length>30){$('project-repos-field').open=true;$('project-error').textContent='A project can have at most 30 repositories.';$('project-error').hidden=false;return;}values.repositories=[...editorRepos];
  if(!save){result=values;dialog.close('ok');return;}
  // A save that returns false keeps the draft open (2026-12-20): for example a name in use, or Keep editing.
  perform(async()=>{if(edit&&!(await confirmUnlinks(project,values.repositories)))return;const saved=await save(values);if(saved===false)return;result=saved;dialog.close('ok');});};
 dialog.returnValue='';dialog.onclose=()=>{repoCatalogTurn++;resolve(dialog.returnValue==='ok'?result:null);};dialog.showModal();(section==='repos'?$('project-repos'):$('project-name')).focus();});}
async function editProject(project,after=null,options={}){const expected=projectProfile(project);return askProject(project,async values=>{const result=await api('/api/projects/profile',{id:project.id,expected,values});state.projects=result.projects;lastProjects='';syncProjects();toast('Project saved');if(after)await after();return result;},options);}
// One way to create a project, from Projects and from Settings → Projects.
// A name in use never makes or changes a project (2026-12-20): the draft stays until the person leaves it. 'none' means no
// project has the name, 'keep' goes back to the draft, and 'left' means the person opened the existing project.
async function sameNameProject(spec){
 const found=projectList().find(p=>p.name.toLocaleLowerCase()===String(spec.name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase());if(!found)return 'none';
 const stage=projectStageOf(found),live=projectTakes(found,'work'),since=found.lifecycle_at&&!found.archived?'\n'+STAGE_LABEL[stage]+' since '+date(found.lifecycle_at+'T12:00:00'):'';
 const again=found.archived?'Restore project':stage==='on_hold'?'Resume project':'Reopen project';
 const choice=await ask('A project with this name already exists.\n\n'+projectLabel(found)+since+'\n\nYour entries are not saved. Choose another name, or open the existing project.',live?{ok:'Open existing project',cancel:'Continue editing'}:{ok:again,extra:'Open existing project',cancel:'Continue editing'});
 if(!choice)return 'keep';
 $('project-dialog').close();
 if(choice===true&&!live)state.projects=(await api('/api/projects/change',found.archived?{kind:'projects',id:found.id,action:'restore'}:{kind:'projects',id:found.id,action:'lifecycle',value:'active'})).projects,lastProjects='',syncProjects();
 const select=$('workspace-project');if(![...select.options].some(o=>o.value===found.id))select.append(option(found.name,found.id));select.value=found.id;workspaceSection='overview';await $('open-projects').onclick();
 return 'left';
}
async function createProject(){return askProject(null,async values=>{if(await sameNameProject(values)!=='none')return false;const {name,color,goal,...profile}=values;const created=await api('/api/projects/create',{name,color,goal,profile});state.projects=created.projects;lastProjects='';syncProjects();return created;});}
$('workspace-new').onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;const created=await createProject();if(!created)return;fillProjects($('workspace-project'),created.id,'All projects',[option('Unassigned','__none__')]);await loadWorkspace();});
$('settings-new-project').onclick=()=>perform(async()=>{if(await createProject())renderProjectSettings();});
for(const b of $('workspace-tabs').querySelectorAll('button'))b.onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;workspaceSection=b.dataset.section;renderWorkspace();syncRoute(true);});
// Every tab strip gets the same keyboard behaviour and the same single tab stop (2026-12-07).
wireTablist($('work-tabs'),tab=>$(WORK_PANELS[tab.dataset.workTab]));
wireTablist($('team-tabs'),tab=>$('team-'+tab.dataset.teamTab+'-panel'));
wireTablist($('workspace-tabs'));
wireTablist($('library-tabs'),tab=>$(tab.dataset.library));
wireTablist($('detail-tabs'),tab=>$({review:'review-panel',daily:'daily-panel',transcript:'transcript-panel',outcomes:'outcomes-panel',notes:'notes-panel',team:'team-analysis-panel',analytics:'meeting-analytics-panel'}[tab.id.replace('tab-','')]));
wireTablist(document.querySelector('.settings-tree'),tab=>document.querySelector('.settings-panel[data-tab="'+tab.dataset.tab+'"]'));

const CONVERSATION_LABELS={meeting:'Meeting',excerpt:'Transcript excerpt',notes:'Meeting notes',gmail:'Gmail',google_chat:'Google Chat',attached:'Saved snapshot'};
// Automatic loading (2026-12-19): a record list loads its next batch when its end comes into view. There are no page
// numbers and no Show more buttons; the batches stay internal. One watch per end mark, so a new render replaces the old one.
function loadOnScroll(mark,more){mark.__scrollWatch?.disconnect();if(typeof IntersectionObserver!=='function'){queueMicrotask(more);return;}
 const watch=new IntersectionObserver(entries=>{if(mark.hidden){watch.disconnect();return;}if(!mark.isConnected)return;if(entries.some(entry=>entry.isIntersecting)){watch.disconnect();more();}},{rootMargin:'0px 0px 400px 0px'});mark.__scrollWatch=watch;watch.observe(mark);}
// conversationOffset is the number of rows that were shown: a refresh or a return loads that many again, in batches of 50.
let conversationPage=null,conversationOffset=0,conversationSequence=0,conversationLoadingMore=false,conversationScroll=0;
const selectedConversations=new Map();
function syncConversationFilters(){
 fillProjects($('conversation-project'),$('conversation-project').value,'All projects',[option('Unassigned','__none__')]);
 fillSeries($('conversation-series'),$('conversation-project').value,$('conversation-series').value,'All series');
 fillProjects($('conversation-bulk-project'),$('conversation-bulk-project').value,'No project',[],{purpose:'meeting',keep:null});
 fillSeries($('conversation-bulk-series'),$('conversation-bulk-project').value,$('conversation-bulk-series').value,'Keep series when project stays the same');
}
async function openConversations(){
 if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;show('conversations');syncConversationFilters();if(!conversationPage){try{const saved=JSON.parse(sessionStorage.getItem('atlanta-library-filters')||'null');if(saved){for(const id of ['query','source','project','from','to','done'])$('conversation-'+id).value=saved[id]|| (id==='source'?'meeting':'');syncConversationFilters();$('conversation-participant').replaceChildren(option(saved.participant||'All participants',saved.participant||''));$('conversation-series').value=saved.series||'';conversationOffset=saved.offset||0;}}catch{}}await loadConversations();renderLibrary();
 // A return to Library keeps the place in the list: the rows load again in batches, then the scroll position follows.
 if(conversationScroll&&view==='conversations'){const y=conversationScroll;requestAnimationFrame(()=>window.scrollTo(0,y));}
}
function rememberConversationFilters(){const values={offset:conversationOffset};for(const id of ['query','source','project','series','participant','from','to','done'])values[id]=$('conversation-'+id).value;try{sessionStorage.setItem('atlanta-library-filters',JSON.stringify(values));}catch{};renderConversationFilterChips();}
function renderConversationFilterChips(){const box=$('conversation-filter-chips');box.replaceChildren();let extra=0;for(const [id,label,empty] of [['query','Search',''],['project','Project',''],['from','From',''],['to','Through',''],['source','Source','meeting'],['series','Series',''],['participant','Participant',''],['done','Status','']]){const control=$('conversation-'+id);if(control.value===empty)continue;const value=id==='from'||id==='to'?date(control.value):control.selectedOptions?.[0]?.textContent||control.value;const remove=btn('quiet',label+': '+value+' ×');remove.onclick=()=>{control.value=empty;if(id==='project')fillSeries($('conversation-series'),'','','All series');conversationOffset=0;selectedConversations.clear();perform(loadConversations);};box.append(remove);if(id!=='query')extra++;}$('conversation-filter-count').textContent=extra?'('+extra+')':'';}
function conversationQuery(offset){return new URLSearchParams({q:$('conversation-query').value,source:$('conversation-source').value,project:$('conversation-project').value,series:$('conversation-series').value,participant:$('conversation-participant').value,from:$('conversation-from').value,to:$('conversation-to').value,done:$('conversation-done').value,offset:String(offset)});}
function mergeConversationRows(rows,more){const seen=new Set(rows.map(row=>row.provider+':'+row.external_id));return [...rows,...more.filter(row=>!seen.has(row.provider+':'+row.external_id))];}
async function loadConversations(){
 rememberConversationFilters();
 const sequence=++conversationSequence;let result=null,rows=[];
 do{const batch=await api('/api/conversations?'+conversationQuery(rows.length));if(sequence!==conversationSequence||view!=='conversations')return;result=batch;rows=mergeConversationRows(rows,batch.rows);if(!batch.rows.length)break;}while(rows.length<conversationOffset&&rows.length<result.total);
 conversationPage={...result,rows,offset:0};const select=$('conversation-participant'),old=select.value,names=result.participants;
 select.replaceChildren(option('All participants',''),...names.map(name=>option(name,name)),...(old&&!names.includes(old)?[option(old,old)]:[]));select.value=old;
 $('conversation-notices').textContent=result.notices.join(' ')+(result.rows.some(row=>['gmail','google_chat'].includes(row.provider))?' External conversations show the locally cached messages only. Attachments and full remote history are not fetched.':'');
 renderConversations();
}
async function loadMoreConversations(){
 const page=conversationPage;if(!page||conversationLoadingMore||page.rows.length>=page.total)return;
 conversationLoadingMore=true;const sequence=conversationSequence;
 try{const batch=await api('/api/conversations?'+conversationQuery(page.rows.length));if(sequence!==conversationSequence||view!=='conversations'||conversationPage!==page)return;
  const rows=mergeConversationRows(page.rows,batch.rows);conversationPage={...page,rows,total:rows.length===page.rows.length?rows.length:batch.total};conversationOffset=rows.length;rememberConversationFilters();renderConversations();}
 finally{conversationLoadingMore=false;}
}
// Add to project (2026-12-20): one checklist of the projects that take work, with a search by name or short code when the
// list is long. The current projects of existing work stay, marked with their stage.
let excerptChoices=null;
function conversationProjectChoices(ids=[]){
 const box=el('div','conversation-project-choices'),choices=[],rows=projectList().filter(p=>projectTakes(p,'work')||ids.includes(p.id));
 if(rows.length>6){const search=el('input');search.type='search';search.placeholder='Search by name or code';search.setAttribute('aria-label','Search projects');
  search.oninput=()=>{const words=search.value.trim().toLocaleLowerCase();for(const [, ,label,p] of choices)label.hidden=!!words&&!p.name.toLocaleLowerCase().includes(words)&&!(p.short_code||'').toLocaleLowerCase().includes(words);};box.append(search);}
 for(const p of rows){const label=el('label','project-choice'),check=el('input');check.type='checkbox';check.checked=ids.includes(p.id);label.append(check,document.createTextNode(projectTakes(p,'work')?projectOptionText(p):projectLabel(p)));box.append(label);choices.push([p.id,check,label,p]);}
 return {box,value:()=>choices.filter(([,check])=>check.checked).map(([id])=>id)};
}
function attachmentCard(row){return conversationCard(row,{onChange:loadWorkspace});}
// A Gmail thread, a Chat conversation or a saved snapshot on the shared card: what it is, its projects, its last activity and a short preview.
// The title opens it. The project picker attaches a thread or changes the projects of a snapshot.
function conversationCard(row,{onChange=null}={}){
 const attached=!row.provider||row.provider==='attached',kind=attached?row.kind:row.provider,excerpt=kind==='excerpt',attachmentId=attached?(row.external_id||row.id):row.attachment_id;
 const ids=row.project_ids||[],projects=ids.map(id=>projectList().find(p=>p.id===id)).filter(Boolean),title=excerpt?row.title.replace(/ · excerpt$/,''):row.title;
 const card=el('article','entity-card conversation-card'+(excerpt?' excerpt-card':''));
 if(projects.length===1&&projects[0].color){card.classList.add('has-project-line');card.style.setProperty('--project-color',projects[0].color);}
 const main=el('div','entity-main'),top=el('div','entity-top'),chips=el('div','entity-chips'),meta=el('div','entity-meta');
 const open=async()=>{if(attached)return openAttachment(attachmentId);show('tasks');lastTasks='';await loadTasks();if(kind==='gmail'){showWorkTab('gmail');await openMail(row.external_id);}else{chatSpace=row.external_id;showWorkTab('chat');}};
 const heading=btn('entity-title',title);heading.onclick=()=>perform(open);top.append(heading);
 for(const project of projects)chips.append(projectChip(project));
 // The same project picker as a meeting card. A thread or a snapshot can belong to several projects.
 const picker=el('details','project-pick'),summary=el('summary','add-project','＋ Add project'),body=el('div','project-pick-body multi'),choices=conversationProjectChoices(ids),buttons=el('div','action-group'),save=btn('primary small-action','Save'),cancel=btn('secondary small-action','Cancel',()=>{picker.open=false;});
 compactAction(summary,'plus');summary.hidden=!!projects.length;buttons.append(save,cancel);body.append(choices.box,buttons);picker.append(summary,body);chips.append(picker);
 save.onclick=()=>perform(async()=>{
  const chosen=choices.value();if(!chosen.length){toast('Choose at least one project');return;}
  if(attached)await api('/api/conversations/projects',{id:attachmentId,revision:row.revision,project_ids:chosen});
  else await api('/api/conversations/attach',{provider:kind,external_id:row.external_id,account:row.account,revision:row.revision,attachment_revision:row.attachment_revision,project_ids:chosen});
  picker.open=false;toast((attached?'Projects saved · ':'Attached · ')+AtlantaUX.count(chosen.length,'project'));if(onChange)await onChange();
 });
 const actions=[btn('quiet',excerpt?'Open excerpt':attached?'Open snapshot':'Open conversation',()=>perform(open)),btn('quiet',projects.length?'Change projects…':'Add to a project…',()=>{picker.open=true;})];
 if(!attached&&row.attachment_id)actions.push(btn('quiet','Open saved snapshot',()=>perform(()=>openAttachment(row.attachment_id))));
 if(excerpt&&row.locator?.meeting_id)actions.push(btn('quiet','Open original meeting',()=>perform(async()=>{await openMeeting(row.locator.meeting_id);showSeconds(row.locator.start);})));
 top.append(rowMenu('More actions for '+title,...actions));meta.append(chips);
 // One row of facts: the source, when, and who. A snapshot says that it does not update.
 meta.append(originChip(kind));
 const facts=[];
 if(excerpt&&row.locator)facts.push(time(row.locator.start)+'–'+time(row.locator.end));
 facts.push(excerpt?date(row.date):dateTime(row.date));
 if(attached&&!excerpt)facts.push('saved snapshot');
 meta.append(el('span','',facts.join(' · ')));
 const people=(row.participants||[]).filter(Boolean);
 if(people.length===1)meta.append(el('span','',people[0]));
 else if(people.length){const box=el('details','entity-people');box.append(el('summary','',AtlantaUX.count(people.length,excerpt?'speaker':'participant')),el('p','hint',people.join(', ')));meta.append(box);}
 if(excerpt&&row.locator?.meeting_id)meta.append(listenButton(row.locator.meeting_id,row.locator.start,{label:'',until:row.locator.end,className:'chip-listen',title:'Play the excerpt'}));
 main.append(top,meta);
 if(row.preview)meta.append(cardContext(excerpt?'Excerpt':'Preview','notes',[el('p','entity-preview'+(excerpt?' quote':''),row.preview)]));
 card.append(main);return card;
}
function renderConversations(){
 if(!conversationPage)return;const result=conversationPage,list=$('conversation-list');list.replaceChildren();
 $('conversation-select-page').disabled=!result.rows.some(row=>row.provider==='meeting');
 const hasFilters=['query','project','series','participant','from','to','done'].some(id=>$('conversation-'+id).value)||$('conversation-source').value!=='meeting';
 const emptyLibrary=!result.total&&!state.meetings.length&&!hasFilters;
 $('conversation-empty').hidden=!emptyLibrary;$('conversation-filters').hidden=emptyLibrary;$('conversation-notices').hidden=emptyLibrary;
 $('conversation-count').textContent=AtlantaUX.count(result.total,'conversation')+(result.total>result.rows.length?' · '+result.rows.length+' shown':'');
 $('conversation-count').parentElement.hidden=!result.total;
 $('conversation-selection').textContent=AtlantaUX.count(selectedConversations.size,'meeting')+' selected';$('conversation-move').disabled=!selectedConversations.size;$('conversation-move').closest('.conversation-bulk').hidden=!selectedConversations.size;
 for(const row of result.rows){
  if(row.provider==='meeting'){list.append(meetingCard({...row,id:row.external_id},{participants:row.participants,onChange:loadConversations,select:{checked:selectedConversations.has(row.external_id),onchange:check=>{if(check.checked){if(selectedConversations.size>=200){check.checked=false;toast('Select up to 200 meetings');return;}selectedConversations.set(row.external_id,{id:row.external_id,revision:row.scope_revision});}else selectedConversations.delete(row.external_id);$('conversation-selection').textContent=AtlantaUX.count(selectedConversations.size,'meeting')+' selected';$('conversation-move').disabled=!selectedConversations.size;$('conversation-move').closest('.conversation-bulk').hidden=!selectedConversations.size;}}}));continue;}
  list.append(conversationCard(row,{onChange:loadConversations}));
 }
 if(!result.rows.length&&!emptyLibrary){
  // The chips above name the active conditions; here is an action for each scope.
  const query=$('conversation-query').value,filtered=['project','series','participant','from','to','done'].some(id=>$('conversation-'+id).value)||$('conversation-source').value!=='meeting';
  const box=el('div','empty-content no-match'),actions=el('div','action-group');box.append(el('p','','No conversations match.'),el('p','hint','The active conditions are above.'));
  if(filtered)actions.append(actionBtn('secondary small-action','Reset filters',()=>resetConversationFilters()));
  if(query)actions.append(actionBtn('secondary small-action','Clear search',()=>{$('conversation-query').value='';conversationOffset=0;perform(loadConversations);}));
  if(filtered&&query)actions.append(actionBtn('secondary small-action','Clear all',()=>resetConversationFilters({all:true})));
  if(actions.childNodes.length)box.append(actions);list.append(box);
 }
 const more=$('conversation-more');more.hidden=result.rows.length>=result.total;if(!more.hidden)loadOnScroll(more,()=>perform(loadMoreConversations));
}
// One meeting card for Library, Projects and Calendar: what it is, its project, its state and what to do.
// A status shows only when a meeting needs something; a plain ready meeting has none.
function meetingStatus(m){
 if(m.error||m.status==='error')return {tone:'danger',label:'Processing stopped'};
 if(['starting','recording','paused','stopping','processing'].includes(m.status))return {tone:'warn',label:statusNames[m.status]||'Processing'};
 if(m.status==='interrupted')return {tone:'danger',label:'Interrupted'};
 if(m.notes_need_refresh)return {tone:'warn',label:'Notes need update'};
 return null;
}
// A project colour comes from a free colour picker. Chips keep only its hue, at the palette's saturation and lightness, so every project reads well in both themes (2026-11-21).
function projectTone(hex){const m=/^#?([0-9a-f]{6})$/i.exec(hex||'');if(!m)return null;const n=parseInt(m[1],16),[r,g,b]=[n>>16&255,n>>8&255,n&255].map(v=>v/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2,s=d?d/(1-Math.abs(2*l-1)):0;let h=0;if(d){h=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;h=Math.round(h*60)%360;}return s<.15?{dark:'hsl('+h+' 8% 70%)',light:'hsl('+h+' 8% 38%)'}:{dark:'hsl('+h+' 70% 70%)',light:'hsl('+h+' 60% 34%)'};}
// One project field for a task (2026-12-20, supersedes the single project list of Edit task and New task): a chip with ×
// for each project and ＋ Project with a search by name or short code. Add keeps the other projects, × removes one, and
// Use meeting projects or No project are explicit. Only projects that take work are offered; a finished one stays a chip.
function projectPicker(ids,{canInherit=false,purpose='work',day=null,tools:withTools=true,label='＋ Project'}={}){
 const box=el('div','project-picker'),chips=el('div','project-picker-chips'),menu=el('details','project-picker-menu'),search=el('input'),list=el('div','project-picker-list'),tools=el('div','project-picker-actions');
 let selected=[...ids],inherit=false,changed=false;
 const summary=el('summary','secondary small-action',label);summary.setAttribute?.('aria-label','Add a project');menu.append(summary);search.type='search';search.placeholder='Search by name or code';search.setAttribute('aria-label','Search projects');
 const changedNow=()=>{changed=true;menu.open=false;search.value='';draw();box.onchange?.();};
 const draw=()=>{
  chips.replaceChildren(...selected.map(id=>{const project=projectList().find(p=>p.id===id),chip=project?projectChip(project):el('span','project-chip','Removed project'),remove=btn('quiet chip-remove','×',()=>{selected=selected.filter(key=>key!==id);inherit=false;changedNow();});
   remove.setAttribute('aria-label','Remove '+(project?projectTitle(project):'the removed project'));chip.append(remove);return chip;}));
  if(!selected.length)chips.append(el('span','hint',inherit?'The projects of its meetings, after Save':'No project'));
  const words=search.value.trim().toLocaleLowerCase(),rows=projectList().filter(p=>!selected.includes(p.id)&&projectTakes(p,purpose,day)&&(!words||p.name.toLocaleLowerCase().includes(words)||(p.short_code||'').toLocaleLowerCase().includes(words)));
  list.replaceChildren(...rows.map(p=>{const choice=btn('quiet project-picker-option',projectOptionText(p),()=>{selected=[...selected,p.id];inherit=false;changedNow();});choice.type='button';return choice;}));
  if(!rows.length)list.append(el('p','hint',words?'No project has this name or code.':'Every project that takes work is chosen.'));
 };
 search.oninput=draw;
 if(canInherit)tools.append(btn('quiet small-action','Use meeting projects',()=>{selected=[];inherit=true;changedNow();}));
 if(withTools)tools.append(btn('quiet small-action','No project',()=>{selected=[];inherit=false;changedNow();}));
 const pop=el('div','project-picker-pop');pop.append(search,list,tools);menu.append(pop);box.append(chips,menu);draw();
 menu.addEventListener?.('toggle',()=>{if(menu.open)search.focus();});
 box.ids=()=>[...selected];box.state=()=>({changed,inherit,ids:[...selected]});box.set=next=>{selected=[...next];inherit=false;draw();};
 Object.defineProperty(box,'value',{get:()=>selected[0]||'',configurable:true});
 return box;
}
// The field around the project picker: a group, not a label, because it holds several buttons.
function projectField(picker,...extra){const field=el('div','project-field');field.setAttribute?.('role','group');field.setAttribute?.('aria-label','Projects');field.append(el('span','project-field-label','Projects'),picker,...extra);return field;}
function projectChip(project,{full=false}={}){const chip=el('span','project-chip');chip.append(projectDot(project),document.createTextNode(full?project.name+(project.short_code?' · '+project.short_code:''):projectShort(project)));chip.title=projectTitle(project);chip.setAttribute?.('aria-label','Project '+projectTitle(project));const tone=projectTone(project?.color);if(tone){chip.style.setProperty('--project-dark',tone.dark);chip.style.setProperty('--project-light',tone.light);}return chip;}
function clockTime(value){const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';}
function meetingReadiness(m){
 if(!m.readiness)return null;
 const r=m.readiness,parts=[r.recording?'Recording saved':null,r.transcript?'Transcript ready':null,r.notes?'Notes ready':null].filter(Boolean),box=el('span','meeting-readiness');
 if(r.recording)box.append(statusMark('mic','Recording saved'));if(r.transcript)box.append(statusMark('transcript','Transcript ready'));if(r.notes)box.append(statusMark('notes','Notes ready'));
 if(!r.transcript&&!r.notes)box.append(el('span','',r.recording?'Transcription pending':'No transcript yet'));else if(r.transcript&&!r.notes)box.append(el('span','','No notes yet'));
 box.title=parts.join(' · ');return box;
}
function meetingCard(m,{variant='list',participants=null,select=null,onChange=null}={}){
 const ids=m.project_ids||(m.project_id?[m.project_id]:[]),projects=ids.map(id=>projectList().find(p=>p.id===id)).filter(Boolean),compact=variant==='calendar';
 const card=el('article','entity-card meeting-card'+(compact?' compact':''));card.dataset.meetingId=m.id;
 if(projects.length===1&&projects[0].color){card.classList.add('has-project-line');card.style.setProperty('--project-color',projects[0].color);}
 if(select){const check=el('input','entity-check');check.type='checkbox';check.checked=select.checked;check.setAttribute('aria-label','Select '+m.title+' for a bulk change');check.onchange=()=>select.onchange(check);card.append(check);}
 const main=el('div','entity-main'),top=el('div','entity-top'),chips=el('div','entity-chips');
 if(compact)top.append(el('span','entity-time',clockTime(m.started_at||m.created||m.date)));
 // A list row (2026-12-18, Stitch): the day and the start in a mono column of their own, so the rows scan like a timeline.
 else{const at=m.started_at||m.created||m.date,when=el('div','entity-when');when.append(el('span','entity-clock',clockTime(at)),el('span','entity-day',date(at)));card.append(when);}
 top.append(openMeetingBtn(m.title,m.id,'entity-title'));
 for(const project of projects)chips.append(projectChip(project));
 // The project picker: "+ Add project" for a meeting without one, "Change project…" in the menu otherwise.
 const picker=el('details','project-pick'),summary=el('summary','add-project','＋ Add project'),pick=el('select'),save=el('button','primary small-action','Save'),cancel=el('button','secondary small-action','Cancel');
 compactAction(summary,'plus');summary.hidden=!!projects.length;pick.setAttribute('aria-label','Project for '+m.title);fillProjects(pick,ids[0]||'','No project',[],{purpose:'meeting',day:m.started_at||m.created});save.type=cancel.type='button';
 cancel.onclick=()=>{picker.open=false;};
 save.onclick=()=>perform(async()=>{await api('/api/meetings/'+m.id+'/scope',{project:pick.value?{id:pick.value}:null,series:m.series_id&&(pick.value&&pick.value===m.project_id||isTeamSeries(m.series_id))?{id:m.series_id}:null});picker.open=false;state=await api('/api/state');renderState();lastTasks='';toast(pick.value?'Meeting moved to '+(projectList().find(p=>p.id===pick.value)?.name||'the project'):'Meeting removed from its project');if(onChange)await onChange();});
 const pickBody=el('div','project-pick-body');pickBody.append(pick,save,cancel);picker.append(summary,pickBody);chips.append(picker);
 const change=btn('quiet',projects.length?'Change project…':'Add to a project…',()=>{picker.open=true;pick.focus();});
 // Done is the person's own mark that they finished with a meeting; processing never sets or clears it (2026-11-14).
 const done=btn('quiet',m.done?'Mark as not done':'Mark as done',()=>perform(async()=>{await api('/api/meetings/'+m.id+'/done',{done:!m.done});state=await api('/api/state');renderState();toast(m.done?'Meeting marked as not done':'Meeting marked as done');if(onChange)await onChange();}));
 const menu=el('div','card-tools');menu.append(compactAction(done,m.done?'restore':'check'));if(projects.length)menu.append(compactAction(change,'gear'));done.setAttribute('aria-pressed',String(!!m.done));
 const meta=el('div','entity-meta'),facts=[];
 if(!compact)facts.push('Meeting');
 if(m.duration)facts.push(shortDuration(m.duration));
 meta.append(el('span','',facts.join(' · ')));
 // The participant count is the control that shows their names.
 if(participants?.length){const people=el('details','entity-people');people.append(el('summary','',AtlantaUX.count(participants.length,'participant')),el('p','hint',participants.join(', ')));meta.append(people);}
 const readiness=meetingReadiness(m);if(readiness)meta.append(readiness);
 const status=meetingStatus(m);if(status)meta.append(statusBadge(status));if(m.done)meta.append(statusMark('check','Meeting marked done','status-ok'));
 // A compact card (Calendar) gives the title the width; the project joins the metadata row.
 top.append(menu);meta.append(chips);
 main.append(top,meta);
 card.append(main);return card;
}
// The open Gmail or Chat reader says which projects hold its thread, so a saved link is visible where it was made.
let readerProjects=null;
async function showReaderProjects(provider,id,button,request){
 readerProjects={provider,id,button,request};
 let row;try{row=await api('/api/conversations/external?provider='+provider+'&id='+encodeURIComponent(id));}catch{return;}
 if(readerProjects?.button!==button||(request&&!readers.current(request)))return;
 const projects=(row.project_ids||[]).map(key=>projectList().find(p=>p.id===key)).filter(Boolean);
 button.textContent=projects.length?'Projects: '+projects.map(projectShort).join(', ')+' · Change…':'Add to project';
 button.nextElementSibling?.classList.contains('reader-projects')&&button.nextElementSibling.remove();
 if(projects.length){const chips=el('span','reader-projects');for(const project of projects){const chip=btn('quiet small-action','Open '+project.name,()=>perform(()=>openProjectConversations(project.id)));chip.prepend(projectDot(project));chips.append(chip);}button.after(chips);}
}
function refreshReaderProjects(){const r=readerProjects;if(r&&r.button.isConnected)showReaderProjects(r.provider,r.id,r.button,r.request);}
// A project's saved conversations, from anywhere.
async function openProjectConversations(projectId){
 if($('conversation-reader').open)$('conversation-reader').close();
 const select=$('workspace-project');if(![...select.options].some(o=>o.value===projectId))select.append(option(projectId,projectId));
 select.value=projectId;workspaceSection='conversations';await $('open-projects').onclick();
}
// A whole email thread or Chat conversation can join a project before any task exists.
async function attachExternal(provider,id){
 const row=await api('/api/conversations/external?provider='+provider+'&id='+encodeURIComponent(id)),box=$('conversation-reader-body');
 const choices=conversationProjectChoices(row.project_ids),save=el('button','primary','Save project links');
 box.replaceChildren(el('h2','',row.title),el('p','hint',(CONVERSATION_LABELS[provider]||provider)+' · '+row.participants.join(', ')),
  el('p','hint','Atlanta saves a snapshot of the cached '+(provider==='gmail'?'messages of this thread':'messages of this conversation')+' with the project. No task is created and no AI request is sent. A later sync does not change the snapshot; attach again to save the new version.'),choices.box,save);
 if(!projectList().length)box.append(el('p','notice','Create a project in Projects first.'));
 save.onclick=()=>perform(async()=>{const ids=choices.value();if(!ids.length){toast('Choose at least one project');return;}const saved=await api('/api/conversations/attach',{provider,external_id:row.external_id,account:row.account,revision:row.revision,attachment_revision:row.attachment_revision,project_ids:ids});toast('Attached to '+projectNames(ids));refreshReaderProjects();await openAttachment(saved.id);});
 if(!$('conversation-reader').open)$('conversation-reader').showModal();
}
function projectNames(ids){const names=ids.map(key=>projectList().find(p=>p.id===key)?.name).filter(Boolean);return names.length?names.join(', '):AtlantaUX.count(ids.length,'project');}
async function openAttachment(id){
 const request=readers.start('attachment');const row=await api('/api/conversations/attachment?id='+encodeURIComponent(id));if(!readers.current(request))return;const box=$('conversation-reader-body');box.replaceChildren(el('h2','',row.title),el('p','hint',(CONVERSATION_LABELS[row.kind]||row.kind)+' · saved '+dateTime(row.created)));
 if(!['excerpt','notes'].includes(row.kind))box.append(el('p','hint','Saved local snapshot. It does not update automatically and current remote state is not checked.'));
 if(row.partial)box.append(el('p','notice','This is a snapshot of cached text, not the full remote conversation.'));
 if(row.stale)box.append(el('p','notice',row.kind==='notes'?'The notes of this meeting changed after this quote. The quote keeps what they said then.':'The original transcript or source revision has changed or is unavailable. This saved quotation is preserved.'));
 box.append(el('pre','conversation-snapshot',row.text));const choices=conversationProjectChoices(row.project_ids),save=el('button','secondary','Save project links');box.append(choices.box,save);
 save.onclick=()=>perform(async()=>{const ids=choices.value();await api('/api/conversations/projects',{id:row.id,revision:row.revision,project_ids:ids});toast(ids.length?'Project links saved · '+projectNames(ids):'Project links removed');refreshReaderProjects();if(view==='conversations')await loadConversations();if(view==='projects')await loadWorkspace();await openAttachment(row.id);});
 // Where the snapshot is: each project opens on its Conversations section.
 const places=(row.project_ids||[]).map(key=>projectList().find(p=>p.id===key)).filter(Boolean);
 if(places.length){const go=el('div','action-group');for(const project of places)go.append(btn('quiet small-action','Open in '+project.name,()=>perform(()=>openProjectConversations(project.id))));box.append(go);}
 // A passage of the notes opens its meeting at the moment of its first line (2026-12-20).
 if(row.kind==='notes'){const jump=el('button','quiet','Open the meeting notes');jump.onclick=()=>perform(async()=>{$('conversation-reader').close();await openMeeting(row.locator.meeting_id);switchTab('summary');if(row.locator.evidence_timestamp)showSeconds(stampSeconds(row.locator.evidence_timestamp));});box.append(jump);}
 if(row.kind==='excerpt'){const jump=el('button','quiet','Open original meeting at '+time(row.locator.start));jump.onclick=()=>perform(async()=>{$('conversation-reader').close();await openMeeting(row.locator.meeting_id);showSeconds(row.locator.start);if(row.stale)toast('Saved excerpt differs from the current transcript');});box.append(jump,listenButton(row.locator.meeting_id,row.locator.start,{label:'Listen to the excerpt',until:row.locator.end,className:'secondary'}));
  box.append(githubActions({kind:'attachment',id:row.id},await api('/api/github/links?kind=attachment&id='+encodeURIComponent(row.id))));}
 if(!$('conversation-reader').open)$('conversation-reader').showModal();
}
$('conversation-reader-close').onclick=()=>$('conversation-reader').close();
// A moment that plays from the reader stops with it.
$('conversation-reader').addEventListener('close',()=>{if(moment.player===moment.audio)stopMoment();});
$('open-conversations').onclick=()=>perform(openConversations);
$('open-calendar').onclick=()=>perform(()=>openCalendar());
for(const b of $('library-tabs').querySelectorAll('button'))b.onclick=()=>b.dataset.library==='conversations'?perform(openConversations):$('open-'+b.dataset.library).click();
// Prepare me belongs to a project: it opens for the project on screen.
$('workspace-prepare').onclick=()=>perform(()=>openPrepare(['','__none__'].includes($('workspace-project').value)?'':$('workspace-project').value,''));
$('conversation-source').onchange=()=>{conversationOffset=0;selectedConversations.clear();perform(loadConversations);};
$('conversation-filters').onsubmit=event=>{event.preventDefault();conversationOffset=0;selectedConversations.clear();perform(async()=>{await loadConversations();$('conversation-advanced').open=false;});};
$('conversation-project').onchange=()=>fillSeries($('conversation-series'),$('conversation-project').value,'','All series');
$('conversation-bulk-project').onchange=()=>fillSeries($('conversation-bulk-series'),$('conversation-bulk-project').value,'','Keep series when project stays the same');
// Reset filters keeps the search; Clear all also clears it.
function resetConversationFilters({all=false}={}){
 for(const id of ['conversation-project','conversation-series','conversation-participant','conversation-from','conversation-to','conversation-done',...(all?['conversation-query']:[])])$(id).value='';
 $('conversation-source').value='meeting';syncConversationFilters();conversationOffset=0;selectedConversations.clear();perform(loadConversations);
}
$('conversation-reset').onclick=()=>resetConversationFilters();$('conversation-clear-all').onclick=()=>resetConversationFilters({all:true});
$('conversation-select-page').onclick=()=>{for(const row of conversationPage?.rows||[])if(row.provider==='meeting'&&selectedConversations.size<200)selectedConversations.set(row.external_id,{id:row.external_id,revision:row.scope_revision});renderConversations();};
$('conversation-clear').onclick=()=>{selectedConversations.clear();renderConversations();};
$('conversation-move').onclick=()=>perform(async()=>{if(!selectedConversations.size)return;const project=$('conversation-bulk-project').value;if(!(await ask('Move '+AtlantaUX.count(selectedConversations.size,'meeting')+' to '+(projectList().find(p=>p.id===project)?.name||'No project')+'? Manual work item assignments stay unchanged.',{ok:'Move meetings'})))return;await api('/api/conversations/bulk',{meetings:[...selectedConversations.values()],project_id:project||null,series_id:$('conversation-bulk-series').value||null});selectedConversations.clear();state=await api('/api/state');lastLibrary='';renderState();syncConversationFilters();await loadConversations();});
function openExcerpt(){
 if(hasEdits()){error('Save transcript corrections before selecting an excerpt.');return;}
 if(!detail?.transcript?.length){error('Finish transcription before selecting an excerpt.');return;}
 const turns=transcriptTurns(detail.transcript),first=$('excerpt-first'),last=$('excerpt-last');first.replaceChildren();last.replaceChildren();
 for(const turn of turns){const start=turn.segments[0],end=turn.segments.at(-1),label=time(start.segment.start)+' · '+(turn.speaker||'Speaker')+' · '+turn.segments.map(s=>s.segment.text).join(' ').slice(0,90);first.append(option(label,String(start.index)));last.append(option(label,String(end.index)));}
 last.value=String(turns[0].segments.at(-1).index);if(excerptSelection){for(const [control,index] of [[first,excerptSelection.first],[last,excerptSelection.last]]){if(![...control.options].some(o=>o.value===String(index)))control.append(option(time(detail.transcript[index].start)+' · Selected segment',String(index)));control.value=String(index);}}$('excerpt-from').value=time(detail.transcript[0].start);$('excerpt-to').value=time(Math.ceil(detail.transcript.at(-1).end));excerptChoices=conversationProjectChoices(projectTakes(projectList().find(p=>p.id===detail.project_id),'work')?[detail.project_id]:[]);$('excerpt-projects').replaceChildren(excerptChoices.box);$('excerpt-error').hidden=true;$('excerpt-dialog').showModal();
}
$('save-excerpt').onclick=openExcerpt;
$('excerpt-first').onchange=()=>{if(Number($('excerpt-last').value)<Number($('excerpt-first').value)){const first=Number($('excerpt-first').value),turn=transcriptTurns(detail.transcript).find(t=>t.segments[0].index===first);$('excerpt-last').value=String(turn.segments.at(-1).index);}};
$('excerpt-mode').onchange=()=>{$('excerpt-times').hidden=$('excerpt-mode').value!=='range';$('excerpt-turns').hidden=$('excerpt-mode').value==='range';};
$('excerpt-cancel').onclick=()=>$('excerpt-dialog').close();
$('excerpt-form').onsubmit=async event=>{event.preventDefault();$('excerpt-error').hidden=true;const button=event.submitter||$('excerpt-form').querySelector('[type=submit]');button.disabled=true;try{const body={provider:'excerpt',meeting_id:detail.id,transcript_revision:detail.transcript_revision,first:Number($('excerpt-first').value),last:Number($('excerpt-last').value),project_ids:excerptChoices.value()};if(!body.project_ids.length)throw new Error('Choose at least one project');if($('excerpt-mode').value==='range'){const seconds=value=>{if(!/^\d{2,}:\d{2}:\d{2}$/.test(value)||value.split(':').slice(1).some(n=>Number(n)>59))throw new Error('Use HH:MM:SS for the time range');return value.split(':').reduce((n,v)=>n*60+Number(v),0);};body.range=[seconds($('excerpt-from').value),seconds($('excerpt-to').value)];}const saved=await api('/api/conversations/attach',body);$('excerpt-dialog').close();await openAttachment(saved.id);}catch(exc){$('excerpt-error').textContent=exc.message;$('excerpt-error').hidden=false;}finally{button.disabled=false;}};

$('prepare-type').onchange=()=>{prepareScope.type=$('prepare-type').value;perform(loadPrepare);};
function githubVerificationLabel(link){
 const status=AtlantaStatus.verification(link),checked=link.checked_at?' · last live check '+dateTime(link.checked_at):'';
 const cached=status.state==='cached'&&link.cached_at?' · '+dateTime(typeof link.cached_at==='number'?link.cached_at*1000:link.cached_at):'';
 return status.label+(status.state==='verified'?' in GitHub':'')+cached+checked;
}
$('github-draft-review').onclick=()=>{
 captureDraft();const buffer=draftBuffers.get(draftActiveKey);if(!buffer)return;
 $('draft-review-current').innerHTML=renderMarkdown((buffer.values.title?'# '+buffer.values.title+'\n\n':'')+(buffer.values.body||''));
 $('draft-review-generated').innerHTML=renderMarkdown((buffer.generated.title?'# '+buffer.generated.title+'\n\n':'')+(buffer.generated.body||''));
 $('draft-review-dialog').showModal();
};
$('draft-review-cancel').onclick=()=>$('draft-review-dialog').close();
$('draft-review-apply').onclick=()=>{const buffer=draftBuffers.get(draftActiveKey);if(!buffer)return;const next=buffer.reset();$('github-draft-issue-title').value=next.title;$('github-draft-body').value=next.body;draftEditNotice();updateDraftLink();$('draft-review-dialog').close();};
let channelContext=null;
function senderIdentityButton(identity,label){
 const b=btn('quiet sender-person',identity.person_name?'✓ '+identity.person_name:'Link sender to person…');b.disabled=!identity.available;
 b.onclick=event=>{event.stopPropagation();perform(async()=>{if(identity.person_id)return openPerson(identity.person_id);channelContext=identity;$('channel-person-context').textContent=(identity.provider==='gmail'?'Gmail':'Google Chat')+' · '+label+' · '+identity.account;
 $('channel-person-select').replaceChildren(option('Choose a person',''),...(state.people||[]).map(p=>option(p.name,p.id)));$('channel-person-error').hidden=true;$('channel-person-dialog').showModal();});};return b;
}
$('channel-person-cancel').onclick=()=>$('channel-person-dialog').close();
$('channel-person-new').onclick=()=>perform(async()=>{$('channel-person-dialog').close();await openPerson(null);});
$('channel-person-confirm').onclick=async()=>{
 const person=(state.people||[]).find(p=>p.id===$('channel-person-select').value);if(!person){$('channel-person-error').textContent='Choose a person first.';$('channel-person-error').hidden=false;return;}
 const context=channelContext;$('channel-person-confirm').disabled=true;
 try{const result=await api('/api/people/channel',{...context,person_id:person.id,revision:person.revision});state.people=result.people;renderPeople();if(context!==channelContext)return;$('channel-person-dialog').close();if(context.provider==='gmail')await openMail(context.thread_id);else await loadChat();toast('Sender identity confirmed');}
 catch(e){showError($('channel-person-error'),e.message);}
 finally{$('channel-person-confirm').disabled=false;}
};
function renderPersonIdentities(person){
 const box=$('person-identities');box.replaceChildren();if(!person)return;
 for(const identity of person.identities||[]){const row=el('div','identity-row'),remove=btn('quiet','Remove identity');row.append(el('span','hint',(identity.provider==='gmail'?'Gmail':'Google Chat')+' · '+identity.external_id+' · '+identity.account));
  remove.onclick=()=>perform(async()=>{const text=identity.provider==='gmail'?'Remove this confirmed email and its channel links from '+person.name+'?':'Remove this confirmed Chat identity from '+person.name+'?';if(!(await ask(text,{ok:'Remove identity'})))return;const result=await api('/api/people/channel/remove',{person_id:person.id,revision:person.revision,identity});state.people=result.people;renderPeople();await openPerson(person.id);});row.append(remove);box.append(row);
 }
}
function renderChannelProfile(profile){
 const channels=profile.channels;if(!channels)return;const box=$('person-profile');box.append(el('p','hint',channels.coverage));
 for(const [key,label] of [['email','Email messages'],['chat','Chat messages']]){const section=el('section','profile-section');section.append(el('h4','',label+' · '+channels[key].length));for(const message of channels[key]){const row=el('div','profile-message'),open=el('button','quiet','Open cached source');row.append(el('p','',message.text),el('small','hint',message.title+' · '+message.account+' · '+dateTime(message.date*1000)));open.type='button';open.onclick=()=>perform(async()=>{const status=await api(message.provider==='gmail'?'/api/gmail':'/api/chat');if((message.provider==='gmail'?status.account:status.account_id)!==message.account)throw new Error('Connect '+message.account+' to open its source. The cached quotation is shown here.');$('person-dialog').close();show('tasks');lastTasks='';await loadTasks();if(message.provider==='gmail'){showWorkTab('gmail');await openMail(message.thread_id);}else{chatSpace=message.space;chatMessage=message.name;showWorkTab('chat');}});row.append(open);section.append(row);}box.append(section);}
}

// One task dialog, wherever the task starts — My Work, a meeting, a notes line, an unanswered question,
// Gmail, Chat, GitHub or a report (2026-11-14): same fields, same AI actions, same Create task.
// With a source the dialog also shows the evidence and can link it to an existing task instead of creating one.
async function openManualTask(meetingId=null,{text:startText='',details:startDetails='',owner:startOwner='',due:startDue='',mention=null,expected:startExpected='',onCreated=null,question=null,evidence=null,questionSource=null,decisionSource=null,minutesRevision=null,source=null,sourcePreview=null,projectId=null}={}){
 if(taskEvidenceTarget){taskEvidenceTarget=null;renderTaskEvidenceContext();}
 if(!(await leaveEdits()))return null;
 meetingId=meetingId||((state.meetings||[]).some(m=>m.id===question?.origin?.meeting_id)?question.origin.meeting_id:null);
 if(!evidence&&meetingId===question?.origin?.meeting_id)evidence=question.origin.evidence_timestamp||null;
 const dialog=$('manual-task-dialog'),box=$('manual-task-body');const manualTitle=el('h3','','New task');manualTitle.id='manual-task-title';const manualHead=el('div','task-panel-head');manualHead.append(manualTitle,taskFormClose(()=>cancel.click()));box.replaceChildren(manualHead);
 // The same fields, names and order as the task editor: Title, Description, then owner, due date and context.
 const text=el('textarea');text.maxLength=1000;text.rows=1;text.required=true;text.setAttribute('aria-label','Title');text.placeholder='What needs to be done?';
 const details=el('textarea');details.maxLength=5000;details.rows=4;details.setAttribute('aria-label','Description');details.placeholder='Context, scope and links (optional)';
 const criterion=el('textarea');criterion.maxLength=5000;criterion.rows=2;criterion.setAttribute('aria-label','Expected result');criterion.placeholder='How we know it is done (optional)';
 // The owner is chosen from People, as in the task editor. A name from the notes that is not in People stays as said.
 const named=String(startOwner||source?.capture_owner||'').trim(),known=(state.people||[]).find(p=>p.name.toLocaleLowerCase()===named.toLocaleLowerCase());
 const owner=el('select');owner.setAttribute('aria-label','Owner');owner.append(option('No owner',''),...personOptions());
 if(named&&!known)owner.append(option(named+' · not in People','__named__'));owner.value=known?known.id:named?'__named__':'';
 const ownerName=()=>owner.value==='__named__'?named:(state.people||[]).find(p=>p.id===owner.value)?.name||'';
 const priority=el('select');priority.setAttribute('aria-label','Priority');priority.append(...[['critical','Critical'],['high','High'],['normal','Normal'],['low','Low']].map(([key,name])=>option(name,key)));priority.value='normal';
 const due=el('input');due.type='date';due.setAttribute('aria-label','Due date');
 // The start date (2026-12-15) as in Edit task: when the work begins, not after the due date.
 const start=el('input');start.type='date';start.setAttribute('aria-label','Start date');
 const meeting=el('select');meeting.setAttribute('aria-label','Meeting');meeting.append(option('No meeting · standalone task',''),...(state.meetings||[]).map(m=>option(m.title,m.id)));meeting.value=meetingId||'';
 // A task from a line of the notes stays with that meeting: the line links to the new task.
 if(mention!==null&&minutesRevision===null)minutesRevision=detail.minutes_revision;
 if(mention!==null||questionSource!==null||decisionSource!==null||question?.origin)meeting.disabled=true;
 const initialId=projectId?projectId:source?(Object.hasOwn(source,'capture_project_id')?source.capture_project_id:contextProject()):((state.meetings||[]).find(m=>m.id===meetingId)?.project_id||(view==='projects'?contextProject():($('work-project').value!=='__none__'?$('work-project').value:'')));
 const takesWork=id=>!!id&&projectTakes(projectList().find(p=>p.id===id),'work'),project=projectPicker(takesWork(initialId)?[initialId]:[]);project.setAttribute?.('aria-label','Projects');
 // A new task never takes a finished project from its meeting (2026-12-20); the meeting stays as its evidence.
 const projectNote=el('p','hint');projectNote.hidden=true;
 const finishedNote=()=>{const own=typeof projectTakes==='function'&&projectList().find(p=>p.id===(state.meetings||[]).find(m=>m.id===meeting.value)?.project_id);projectNote.hidden=!own||projectTakes(own,'work')||!!project.value;if(!projectNote.hidden)projectNote.textContent='The meeting belongs to '+projectLabel(own)+'. Choose another project, or reopen that one.';};finishedNote();
 // A task links to one milestone of its project (2026-12-14), here as in Edit task: the list follows the project.
 const milestone=el('select');milestone.setAttribute('aria-label','Milestone');
 const milestoneOptions=()=>{const chosen=milestone.value,rows=(state.projects?.projects||[]).filter(p=>project.ids().includes(p.id)).flatMap(p=>p.milestones||[]).filter(m=>!m.reached).map(m=>option(m.name+(m.target_date?' · '+date(m.target_date):''),m.id));
  milestone.replaceChildren(option('No milestone',''),...rows);milestone.value=rows.some(o=>o.value===chosen)?chosen:'';milestone.closest?.('label')?.toggleAttribute('hidden',!rows.length);};
 milestone.onchange=()=>editorDirty.set(dirtyKey,true);
 let projectEdited=false;project.onchange=()=>{projectEdited=true;editorDirty.set(dirtyKey,true);milestoneOptions();finishedNote();};meeting.onchange=()=>{if(!projectEdited){const own=(state.meetings||[]).find(m=>m.id===meeting.value)?.project_id;project.set(takesWork(own)?[own]:[]);milestoneOptions();}finishedNote();};
 const actions=el('div','action-group editor-actions'),save=el('button','primary','Create task'),cancel=el('button','secondary','Cancel'),draft=btn('secondary','Draft with AI…'),improve=btn('secondary','Improve with AI');save.type=cancel.type=draft.type=improve.type='button';actions.append(cancel,draft,improve,save);
 // An action from a 1:1 starts the draft with its text, owner and due date; the person still edits and creates it.
 text.value=startText;details.value=startDetails||'';
 // A source fills the title and the description from its own text (2026-11-23), so the dialog never opens empty.
 if(source&&sourcePreview&&!startText&&!startDetails){text.value=sourcePreview.suggested_title||'';details.value=sourcePreview.suggested_details||'';}
 due.value=startDue||source?.capture_due_date||'';criterion.value=startExpected;
 const label=(name,input)=>{const l=el('label','',name);l.append(input);return l;};const grid=el('div','task-card-grid');grid.append(label('Owner',taskFieldMark(owner,TASK_MARKS.owner)),label('Priority',taskFieldMark(priority,TASK_MARKS.priority)),label('Start date',start),label('Due date',due),projectField(project,projectNote),label('Milestone',milestone));milestoneOptions();
 // New task waits for (2026-12-14) as in Edit task: the open tasks that must finish first. The server checks them.
 // The form also opens where the task list is not loaded yet; then it offers no tasks.
 const waits=[],waitsList=el('div','task-waits-list'),waitsPick=el('select');waitsPick.setAttribute('aria-label','Add a task to wait for');
 const open=()=>(typeof itemsData!=='undefined'&&itemsData?.items||[]).filter(t=>t.kind==='task'&&t.acceptance_state!=='proposed'&&!t.dismissed&&t.status!=='done'&&!['done','cancelled'].includes(t.workflow_state));
 const drawWaits=()=>{const byId=new Map(open().map(t=>[t.id,t]));
  waitsList.replaceChildren(...waits.map(id=>{const row=el('div','task-waits-row');row.append(el('span','',byId.get(id)?.text||'A task that is not in the list'),btn('quiet small-action','Remove',()=>{waits.splice(waits.indexOf(id),1);drawWaits();editorDirty.set(dirtyKey,true);}));return row;}));
  const choices=open().filter(t=>!waits.includes(t.id)).sort((x,y)=>x.text.localeCompare(y.text));
  waitsPick.replaceChildren(option(waits.length?'Add another task…':'Nothing. Add a task that must finish first…',''),...choices.map(t=>option(t.text.slice(0,90),t.id)));waitsPick.closest?.('label')?.toggleAttribute('hidden',!choices.length&&!waits.length);};
 waitsPick.onchange=()=>{if(waitsPick.value){waits.push(waitsPick.value);drawWaits();editorDirty.set(dirtyKey,true);}};
 grid.append(label('Waits for',waitsPick),waitsList);drawWaits();
 // A meeting source already names its meeting; a typed draft can still choose one.
 const withMeeting=!source||source.provider==='manual';if(withMeeting)grid.append(label('Meeting',meeting));
 const note=el('p','notice');note.setAttribute('role','alert');note.hidden=true;
 const status=el('p','hint');status.setAttribute('role','status');
 let preview=sourcePreview||null,link=null,updateText=null,updateField=null,similarSeen=false;
 const agentMailSource=source?.provider==='agentmail';
 if(agentMailSource){draft.hidden=true;improve.hidden=true;}
 const parts=[];
 if(source){
  parts.push(el('p','hint',preview.ai_available===false?preview.ai_unavailable_reason:'AI: '+preview.target.local_ai_model+' · '+preview.target.local_ai_base_url+' · '+preview.characters+' source characters'));
  const srcBox=el('details','task-source');srcBox.append(el('summary','','Source evidence'),el('blockquote','',preview.source_excerpt||''));parts.push(srcBox);
 }
 parts.push(label('Title',text),label('Description',details),label('Expected result',criterion));
 if(source){
  link=el('select');link.setAttribute('aria-label','Create or link');
  link.append(option(source.link_only?'Choose an existing task…':'Create a new task',source.link_only?'__choose__':''),...itemsData.items.filter(i=>i.kind==='task'&&i.acceptance_state!=='proposed'&&(!agentMailSource||!i.dismissed)&&i.id!==source.proposal_item_id).map(i=>option(i.text,i.id)));
  link.value=source.capture_target&&itemsData.items.some(i=>i.id===source.capture_target&&i.acceptance_state!=='proposed')?source.capture_target:source.link_only?'__choose__':'';
  link.onchange=()=>{editorDirty.set('task-draft',true);controls();};
  // Create or link (2026-12-20): two choices, and the searchable Link to existing task dialog instead of one long list.
  // The hidden list keeps the value that the rest of the dialog reads.
  link.hidden=true;const linkChoice=el('div','segmented task-link-choice'),chosenLine=el('p','hint task-link-chosen'),chooseTask=btn('secondary small-action','Choose task…',()=>perform(async()=>{
   const target=await chooseWorkItem({kind:'task',exclude:source.proposal_item_id?[source.proposal_item_id]:[]});if(!target)return;if(![...link.options].some(o=>o.value===target.id))link.append(option(target.text,target.id));link.value=target.id;link.onchange();drawLink();}));
  const drawLink=()=>{const linking=link.value!=='';if(typeof segmentedChoice==='function')segmentedChoice(linkChoice,[...(source.link_only?[]:[['create','Create a new task']]),['link','Link to existing task']],linking?'link':'create',value=>{link.value=value==='create'?'':link.value||'__choose__';link.onchange();drawLink();});
   const target=(itemsData.items||[]).find(i=>i.id===link.value);chosenLine.textContent=target?'Links to: '+target.text:'Choose the task to link.';chosenLine.hidden=chooseTask.hidden=!linking;};drawLink();
  const linkField=el('div','project-field task-link-field');linkField.append(el('span','project-field-label','Create or link'),linkChoice,chosenLine,chooseTask,link);
  parts.push(linkField,el('p','hint',agentMailSource?'Save the reply as a progress update with its source.':'Link adds this evidence to an existing task; its wording, owner and state stay unchanged.'));
  if(agentMailSource){
   updateText=el('textarea');updateText.maxLength=5000;updateText.rows=3;
   updateText.placeholder='Summarize the reply or keep its wording';
   updateText.value=(preview.suggested_details||'').slice(0,5000);
   updateText.oninput=()=>{editorDirty.set('task-draft',true);controls();};
   updateField=label('Progress update',updateText);parts.push(updateField);
  }
  status.textContent=agentMailSource?'Review the email before saving.':'Review the source, generate a draft or write it yourself.';
  if(preview.ai_available===false){note.textContent=preview.ai_unavailable_reason;note.hidden=false;}
 }
 parts.push(status,note);box.append(taskFormLayout(parts,[grid]),actions);
 let createdTaskId=null,resolveClose=null,submitted=null,jobId='',poll=null,generating=false,polling=false,saving=false,closed=false;
 const dirtyKey=source?'task-draft':'dialog:manual-task-dialog',requestId=crypto.randomUUID().replaceAll('-','');
 const linking=()=>!!(link&&link.value);
 function controls(){
  save.textContent=linking()?(agentMailSource?'Save update':'Link evidence'):'Create task';
  if(updateField){updateField.hidden=!linking()||link.value==='__choose__';updateText.disabled=saving;}
  save.disabled=saving||generating||link?.value==='__choose__'||(!linking()&&!text.value.trim())||(agentMailSource&&linking()&&!updateText.value.trim());
  text.disabled=details.disabled=criterion.disabled=owner.disabled=priority.disabled=due.disabled=linking()||saving||generating;
  meeting.disabled=mention!==null||questionSource!==null||decisionSource!==null||!!question?.origin||linking()||saving||generating;project.disabled=saving||linking()||generating;
  if(link)link.disabled=saving||generating;
  draft.disabled=linking()||saving||generating||!!(source&&preview?.ai_available===false);
  improve.disabled=linking()||saving||generating||agentMailSource;cancel.disabled=saving;
 }
 text.oninput=()=>{text.setCustomValidity('');editorDirty.set(dirtyKey,true);similarSeen=false;box.querySelector?.('.similar-tasks')?.remove();controls();};
 details.oninput=criterion.oninput=()=>editorDirty.set(dirtyKey,true);owner.oninput=priority.onchange=due.onchange=start.onchange=()=>editorDirty.set(dirtyKey,true);
 async function stop(){closed=true;if(poll)clearTimeout(poll);if(jobId&&generating){try{await api('/api/task-draft/cancel',{id:jobId});}catch{}}}
 // Draft with AI works the same with or without a source: without one, the current title is the source.
 draft.onclick=()=>perform(async()=>{
  if(generating||saving||closed)return;
  const src=source||(()=>{if(!text.value.trim())throw new Error('Enter the source text first');if(!validDates(box))throw new Error('Check the dates');return {provider:'manual',id:crypto.randomUUID().replaceAll('-',''),source_text:text.value,capture_owner:ownerName(),capture_due_date:due.value,capture_project_id:project.value,capture_meeting_id:withMeeting?meeting.value||null:null};})();
  generating=true;note.hidden=true;controls();
  try{
   // The text from the source is a start, not the person's draft: only edits ask before an AI draft replaces them.
   if(source&&editorDirty.keys().includes(dirtyKey)&&text.value.trim()&&!(await ask('Replace the current draft with a new AI draft?',{ok:'Replace draft'})))return;
   // An error here shows in this dialog: the page behind the dialog is not in view.
   let current;try{current=await api('/api/task-draft/preview',src);}catch(e){if(!closed){showError(note,e.message);status.textContent='The draft could not start.';}return;}
   if(closed)return;
   if(current.ai_available===false){if(source)preview=current;note.textContent=current.ai_unavailable_reason;note.hidden=false;return;}
   if(!(await ask('Send the selected source to '+current.target.local_ai_model+' at '+current.target.local_ai_base_url+'? '+current.characters+' characters. The result stays an editable draft.',{ok:'Generate draft'})))return;
   if(closed)return;if(source)preview=current;
   note.hidden=true;status.textContent='Generating draft… You can cancel this operation.';controls();
   const job=await api('/api/task-draft/start',{...src,preview_token:current.preview_token,approved:true});jobId=job.id;
   if(closed){await api('/api/task-draft/cancel',{id:jobId});return;}
   const check=async()=>{if(closed)return;try{const state=await api('/api/task-draft/status?id='+encodeURIComponent(jobId));if(closed)return;status.textContent=state.status+' · '+Math.max(0,Math.floor(Date.now()/1000-state.started_at))+' s';if(state.running){poll=setTimeout(check,700);return;}polling=generating=false;if(state.error){showError(note,state.error+' You can still write the task manually.');}else if(state.text){text.value=state.text;details.value=state.details||'';criterion.value=state.completion_criteria||'';editorDirty.set(dirtyKey,true);}controls();text.focus();}catch(e){polling=generating=false;showError(note,e.message);controls();}};
   polling=true;await check();
  }catch(e){showError(note,e.message);status.textContent='Generation failed. Write the task manually or try again.';}
  // The status poll outlives this handler: while it runs, the job still owns the dialog and Close cancels it.
  finally{if(!polling)generating=false;controls();}
 });
 improve.onclick=()=>perform(async()=>{if(!text.value.trim()&&!details.value.trim())throw new Error('Enter a title or a description first');const goal=project.value&&(state.projects?.projects||[]).find(p=>p.id===project.value)?.goal;
  await improveWithAI(()=>({text:text.value,details:details.value,completion_criteria:criterion.value}),goal?'Project goal: '+goal:'',result=>{text.value=result.text||text.value;details.value=result.details||details.value;criterion.value=result.completion_criteria||criterion.value;editorDirty.set(dirtyKey,true);text.focus();},improve,()=>dialog.open);});
 async function discard(){if(saving)return;if(source&&editorDirty.keys().includes('task-draft')&&!(await ask('Discard this task draft?',{ok:'Discard',cancel:'Keep editing'})))return;await stop();dialog.close();}
 dialog.oncancel=event=>{event.preventDefault();perform(()=>source?discard():requestDialogClose(dialog,()=>stop().then(()=>dialog.close())));};
 dialog.onclose=()=>{stop();editorDirty.clear(dirtyKey);if(resolveClose)resolveClose(createdTaskId);};
 cancel.onclick=()=>perform(()=>source?discard():requestDialogClose(dialog,()=>stop().then(()=>dialog.close())));
 function showSimilar(found){
  box.querySelector('.similar-tasks')?.remove();
  const panel=el('div','similar-tasks');panel.setAttribute('role','status');
  panel.append(el('p','',found.length===1?'A similar task already exists. Use it instead of a new one?':'Similar tasks already exist. Use one of them instead of a new one?'));
  for(const t of found){
   const row=el('div','similar-task'),item=itemsData?.items.find(i=>i.id===t.id);
   row.append(el('span','similar-task-text',t.text),el('span','hint',t.reasons.join(' · ')));
   const open=btn('secondary small-action','Open task');open.type='button';open.onclick=()=>perform(async()=>{dialog.close();await openTaskPanel(t.id);});row.append(open);
   // Reopen keeps the same task and ID; its history gets the change.
   if(t.state!=='open'&&item){const again=btn('secondary small-action','Reopen');again.type='button';again.onclick=()=>perform(async()=>{await changeItem(item,{workflow_state:'todo'});dialog.close();toast('Reopened: '+t.text);await openTaskPanel(t.id);});row.append(again);}
   panel.append(row);
  }
  panel.append(el('p','hint','Choose Create task again to make a new task anyway.'));
  actions.before(panel);
 }
 save.onclick=()=>perform(()=>withDialogAction(dialog,async()=>{
  if(!linking()&&!text.value.trim()){text.setCustomValidity('Enter task text');text.reportValidity();text.focus();return;}
  if(!validDates(box))return;
  if(source){
   saving=true;note.hidden=true;controls();
   try{
    const payload={...source,preview_token:preview.preview_token,operation_id:requestId,title:text.value.trim()||'Link source evidence',details:details.value,completion_criteria:criterion.value,priority:priority.value,owner:ownerName()||null,due_date:due.value||null,...(start.value?{start_date:start.value}:{}),...(milestone.value?{milestone_id:milestone.value}:{}),...(waits.length?{depends_on:[...waits]}:{}),target_id:link.value||null,target_revision:itemsData.items.find(i=>i.id===link.value)?.revision,project_ids:project.value?[project.value]:[]};
    if(source.provider==='manual')payload.capture_meeting_id=meeting.value||null;
    if(agentMailSource&&linking()){
     payload.title=('AgentMail update: '+(preview.source_label||'Email')).slice(0,1000);
     payload.link_update=updateText.value.trim();
    }
    if(submitted&&JSON.stringify(submitted)!==JSON.stringify(payload))throw new Error('Previous result uncertain. Retry unchanged or check My Work.');submitted=payload;
    const created=await api('/api/task-draft/create',payload);
    createdTaskId=created.item_id;editorDirty.clear(dirtyKey);await stop();dialog.close();
    if(taskEvidenceTarget){taskEvidenceTarget=null;renderTaskEvidenceContext();}
    if(agentMailSource&&linking())toast('Task update saved');else showCreatedTask(created.item_id,linking());
    try{await refreshAfterItemChange();revealTask(created.item_id);}catch(e){error('Task created. The list could not refresh. Use Open task or Refresh; do not create it again.');}
   }catch(e){if(e.status>=400&&e.status<500)submitted=null;showError(note,e.message);}
   finally{saving=false;controls();}
   return;
  }
  // Similar tasks first: an open task, or one closed in the last 30 days (2026-12-02). The person chooses;
  // a second Create task makes the new task anyway.
  if(!similarSeen&&!submitted){
   const found=((await api('/api/items/similar',{text:text.value.trim(),owner:ownerName()||null,project_id:project.value||null}))?.tasks||[]).filter(t=>t.strong);
   similarSeen=true;
   if(found.length){showSimilar(found);return;}
  }
  const body={priority:priority.value,text:text.value.trim(),details:details.value.trim()||null,owner:ownerName()||null,due_date:due.value||null,...(start.value?{start_date:start.value}:{}),...(milestone.value?{milestone_id:milestone.value}:{}),...(waits.length?{depends_on:[...waits]}:{}),meeting_id:meeting.value||null,project_ids:project.ids(),request_id:requestId};
  if(criterion.value.trim())body.completion_criteria=criterion.value.trim();
  if(mention!==null){body.mention_index=mention;body.minutes_revision=minutesRevision;}
  if(questionSource){body.question_source=questionSource;body.minutes_revision=minutesRevision;}
  if(decisionSource){body.decision_source=decisionSource;body.minutes_revision=minutesRevision;}
  // A task from a question keeps the question link server-side; from a notes question, its moment (2026-11-14).
  if(question)body.question_id=question.id;
  if(evidence)body.evidence_timestamp=evidence;
  // A response lost after a successful save can be retried with the exact same request.
  if(submitted&&JSON.stringify(body)!==JSON.stringify(submitted))throw new Error('The previous result is uncertain. Retry with the same fields or check My Work before creating another task.');
  submitted=body;
  let item;await withEditorSave(box,async()=>{try{item=await api('/api/items/create',body);}catch(e){if(e.status>=400&&e.status<500&&e.status!==409)submitted=null;throw e;}});
  editorDirty.clear(dirtyKey);dialog.close();if(onCreated){try{await onCreated(item);}catch(e){error('Task created, but its agreement link could not be saved: '+e.message);}}showCreatedTask(item.id);
  try{await refreshAfterItemChange();revealTask(item.id);}catch{error('Task saved. Refresh My Work to see it.');}
 }));
 controls();dialog.showModal();text.focus();
 if(source)return new Promise(resolve=>resolveClose=resolve);
 return null;
}
$('new-task').onclick=()=>perform(()=>openManualTask());
$('meeting-add-task').onclick=()=>perform(()=>openManualTask(selected));

function progressChangeText(changes){return Object.entries(changes||{}).filter(([key])=>!['legacy_unreviewed'].includes(key)).map(([key,[before,after]])=>{const name={owner:'Owner',owner_person_id:'Owner',assignee_person_ids:'Assignees',requester_person_id:'Received from',assigned_by_person_id:'Assigned by',follower_person_id:'Followed by',workflow_state:'State',priority:'Priority',follow_up_date:'Next check',due_date:'Due',text:'Title',acceptance_state:'Acceptance',reviewed_by_person_id:'Accepted by',start_date:'Start',waiting_on:'Waiting on',waiting_on_person_id:'Waiting on'}[key]||key.replaceAll('_',' ');const format=value=>key==='assignee_person_ids'?(value||[]).map(id=>(state.people||[]).find(p=>p.id===id)?.name||'Removed person').join(', ')||'—':key.endsWith('_person_id')?(state.people||[]).find(p=>p.id===value)?.name||(value?'Removed person':'—'):['due_date','follow_up_date','start_date'].includes(key)&&value?date(value):key==='workflow_state'?AtlantaTasks.STATES[value]||value:typeof value==='string'?value.slice(0,300):value==null?'—':Array.isArray(value)?value.join(', '):String(value);return name+': '+format(before)+' → '+format(after);}).join(' · ');}
function renderTaskProgress(box,progress,item,{alive,dirty,editing,setWorkflow,onLinks=()=>{}}){
 box.replaceChildren(el('h3','','Task timeline'),el('span','badge','Local: '+(AtlantaTasks.STATES[progress.local_state]||progress.local_state)),el('p','hint','Your task state is kept separate from GitHub. Check GitHub activity to refresh its status.'));onLinks(progress.links||[]);
 const links=el('div','task-progress-links');
 for(const link of progress.links||[]){const status=el('div','task-progress-link'),remote=el('a','',link.repository+' #'+link.number);remote.href=link.url;remote.target='_blank';remote.rel='noopener noreferrer';status.append(remote,el('span','hint',githubVerificationLabel(link)+' · '+(link.state||'Unknown state')));
  const snapshot=link.progress||{};if(snapshot.checked_at)status.append(el('p','hint','Activity snapshot: '+dateTime(snapshot.checked_at)));if(snapshot.partial)status.append(el('p','notice','Partial activity · more events may be available; older cached excerpts may be omitted.'));if(snapshot.error)status.append(el('p','notice',snapshot.error));
  const check=btn('secondary small-action','Check GitHub activity');const load=async more=>{check.disabled=true;try{const current=await api('/api/items/'+item.id+'/github-progress',{link_id:link.id,more});if(alive())renderTaskProgress(box,current,item,{alive,dirty,editing,setWorkflow,onLinks});}finally{check.disabled=false;}};check.onclick=()=>perform(()=>load(false));status.append(check);
  if(snapshot.events?.length){const clear=btn('quiet small-action','Clear activity cache');clear.onclick=()=>perform(async()=>{if(!(await ask('Remove cached GitHub activity for this link? The local task, its updates, source evidence and GitHub itself stay unchanged.',{ok:'Clear cache'})))return;const current=await api('/api/items/'+item.id+'/github-progress',{link_id:link.id,clear:true});if(alive())renderTaskProgress(box,current,item,{alive,dirty,editing,setWorkflow,onLinks});});status.append(clear);}
  if(snapshot.next_page){const more=actionBtn('quiet small-action','Load next activity pages',()=>load(true));status.append(more);}
  const mismatch=AtlantaProgress.mismatch(progress.local_state,link.state);if(mismatch){status.append(el('p','notice',mismatch));if(link.verification==='github'&&!snapshot.error){const action=btn('secondary small-action',link.state==='open'?'Review reopening locally':'Review completion locally');action.onclick=()=>{setWorkflow(link.state==='open'?'todo':'done');dirty();};status.append(action);}}
  links.append(status);
 }box.append(links);
 for(const operation of progress.publications||[]){if(!['unknown','created','failed'].includes(operation.state))continue;
  const status=el('section','notice'),destination=operation.repository||'',repo=el('input');repo.value=destination;repo.placeholder='owner/repository used for this publication';repo.setAttribute('aria-label','Publication repository');status.append(el('strong','',operation.state==='unknown'?'Publication outcome unknown':operation.state==='created'?'Created · verification pending':'Publication refused'),el('p','hint',(operation.account_login?'Account: '+operation.account_login+' · ':'')+destination+(operation.error?' · '+operation.error:'')));
  if(!destination)status.append(repo);
  if(['unknown','created'].includes(operation.state)){const check=btn('secondary','Check GitHub outcome');check.disabled=String(operation.account_id)!==String(progress.account_id);if(check.disabled)status.append(el('p','hint','Connect the original GitHub account to verify this operation.'));check.onclick=()=>perform(async()=>{check.disabled=true;try{await api(operation.state==='unknown'?'/api/github/reconcile':'/api/github/verify',{id:operation.id,repository:repo.value});const current=await api('/api/items/'+item.id+'/progress');if(alive())renderTaskProgress(box,current,item,{alive,dirty,editing,setWorkflow,onLinks});}finally{check.disabled=false;}});status.append(check);}
  if(operation.state==='unknown'&&operation.last_check){status.append(el('p','hint','Last complete check: '+dateTime(operation.last_check.at)+' · '+operation.last_check.matches+' matches'));if(operation.last_check.matches===0){const release=btn('quiet','Allow a new preview');release.onclick=()=>perform(async()=>{if(!(await ask('The complete check found no result. A late GitHub result could still appear. Allow a new preview? This does not publish anything.',{ok:'Allow preview'})))return;await api('/api/github/abandon',{id:operation.id});const current=await api('/api/items/'+item.id+'/progress');if(alive())renderTaskProgress(box,current,item,{alive,dirty,editing,setWorkflow,onLinks});});status.append(release);}}
  box.append(status);
 }
 const list=el('ol','task-timeline'),events=progress.events||[];let limit=60;
 const draw=()=>{list.replaceChildren();for(const event of events.slice(0,limit)){const row=el('li','task-timeline-event');row.append(el('small','hint',event.at?dateTime(event.at):'Date not recorded'),el('strong','',AtlantaProgress.label(event)));if(event.text)row.append(markdownBlock(event.text));const changes=progressChangeText(event.changes);if(changes)row.append(el('p','hint',changes));if(event.actor)row.append(el('small','hint','@'+event.actor));if(event.quote)row.append(el('blockquote','',event.quote));
   // An update that a meeting added by itself can be removed; the history keeps a record of the removal.
   if(event.kind==='progress_update'&&event.by==='ai'){const remove=btn('quiet small-action','Remove this update');remove.type='button';remove.title='Atlanta added this from the meeting without review. Remove it if it is wrong.';
    remove.onclick=()=>perform(async()=>{if(editing())throw new Error('Save or cancel task edits first.');if(!(await ask('Remove this update from the task?',{ok:'Remove',cancel:'Keep',danger:true})))return;
     await api('/api/items/'+item.id+'/meeting-update/remove',{meeting_id:event.meeting_id,evidence_timestamp:event.timestamp||null,text:event.text});toast('Update removed');
     const fresh=await api('/api/items/'+item.id+'/progress');if(alive())renderTaskProgress(box,fresh,item,{alive,dirty,editing,setWorkflow,onLinks});await refreshAfterItemChange();});row.append(remove);}
   if(event.notes_changed)row.append(el('p','hint task-notes-changed','The notes of this meeting changed after this quote. The quote keeps what they said then.'));
   const mid=event.meeting_id||event.locator?.meeting_id;if(mid){const open=btn('quiet small-action','Open meeting evidence');open.onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;$('task-panel').close();await openMeeting(mid);if(event.timestamp)showSeconds(stampSeconds(event.timestamp));else if(event.locator?.start!=null)showSeconds(event.locator.start);else if(event.locator?.evidence_timestamp)showSeconds(stampSeconds(event.locator.evidence_timestamp));});row.append(open);if(event.timestamp||event.locator?.start!=null)row.append(listenButton(mid,event.locator?.start??stampSeconds(event.timestamp),{label:'Play evidence',until:event.locator?.end??null}));}
   if(event.source_id){const source=itemsData.graph?.sources?.find(s=>s.id===event.source_id);if(source){const open=actionBtn('quiet small-action','Open saved source',()=>openSource(source));row.append(open);}}
   if(event.url){const open=el('a','','Open in GitHub ');open.append(icon('external'));open.href=event.url;open.target='_blank';open.rel='noopener noreferrer';row.append(open);}list.append(row);}
  more.hidden=limit>=events.length;if(!more.hidden)loadOnScroll(more,()=>{limit+=60;draw();});};
 const more=el('p','hint scroll-sentinel','Loading more timeline events…');box.append(list,more);draw();
 if(progress.revision!==item.revision)box.prepend(el('p','notice','The task changed since this editor opened. Reopen it before saving; your current text has been kept.'));
}
// The changes that bring a saved task back to how it was before an Edit task save. A progress update is history
// and stays; acceptance is a separate decision and is not undone (2026-11-16).
function taskEditUndo(item,changes){
 const undo={};
 for(const key of ['text','details','completion_criteria'])if(key in changes&&changes[key]!==(item[key]||(key==='text'?item.text:'')))undo[key]=item[key]||'';
 for(const key of ['start_date','due_date','follow_up_date'])if(key in changes)undo[key]=item[key]||null;
 if('depends_on' in changes)undo.depends_on=item.depends_on||[];
 // Another project can take the milestone away, so both come back together.
 if('milestone_id' in changes||'project_ids' in changes&&item.milestone_id)undo.milestone_id=item.milestone_id||null;
 if('waiting_on' in changes||'waiting_on_person_id' in changes)Object.assign(undo,{waiting_on:item.waiting_on||null,waiting_on_person_id:item.waiting_on_person_id||null});
 if('priority' in changes)undo.priority=item.priority||'normal';
 if('workflow_state' in changes)Object.assign(undo,{workflow_state:AtlantaTasks.workflow(item)},waitingUndo(item));
 const owner=item.owner_person_id?{owner_person_id:item.owner_person_id}:item.owner?{owner_person_id:null,owner:item.owner}:{owner_person_id:null,owner:null};
 if('assignee_person_ids' in changes){undo.assignee_person_ids=item.assignee_person_ids||[];if(!undo.assignee_person_ids.length)Object.assign(undo,owner);}
 else if('owner_person_id' in changes)Object.assign(undo,owner);
 if('project_ids' in changes)undo.project_ids=Object.hasOwn(item,'project_ids')?item.project_ids:null;
 return undo;
}
function hierarchyTasks(data=itemsData){return (data.items||[]).filter(t=>t.kind==='task'&&t.acceptance_state!=='proposed'&&!t.dismissed);}
// One pass per payload: the badge used to filter the whole task list three times for every row.
let hierarchyIndex=null;
function hierarchyIndexFor(data=itemsData){
 if(hierarchyIndex?.data===data)return hierarchyIndex;
 const tasks=hierarchyTasks(data),children=new Map();
 for(const task of tasks)if(task.parent_task_id){if(!children.has(task.parent_task_id))children.set(task.parent_task_id,[]);children.get(task.parent_task_id).push(task);}
 return hierarchyIndex={data,byId:new Map(tasks.map(t=>[t.id,t])),children};
}
function taskHierarchyBadge(item){
 const index=hierarchyIndexFor(),parent=item.parent_task_id&&index.byId.get(item.parent_task_id),children=index.children.get(item.id)||[];
 if(parent)return btn('quiet small-action task-parent-link','↳ '+parent.text,()=>perform(()=>openTaskPanel(parent.id)));
 if(children.length)return btn('quiet small-action task-parent-link',children.filter(t=>AtlantaTasks.workflow(t)==='done').length+' / '+children.length+' subtasks done',()=>perform(()=>openTaskPanel(item.id)));
 return null;
}
async function openTaskHierarchy({parentId=null,childIds=[]}={}){
 if(!(await leaveEdits()))return;const data=await api('/api/items?light=1'),tasks=hierarchyTasks(data),byId=new Map(tasks.map(t=>[t.id,t]));
 const dialog=$('task-hierarchy-dialog'),body=$('task-hierarchy-body');body.replaceChildren();let pending=null;
 const root=parentId&&byId.get(parentId);if(parentId&&!root)throw new Error('This main task is no longer available');
 $('task-hierarchy-title').textContent=root?'Add existing subtasks':'Choose a main task';
 body.append(el('p','hint',root?root.text:'Tasks keep their own owners, deadlines, sources and history. Only their grouping changes.'));
 const roots=tasks.filter(t=>!t.parent_task_id&&!childIds.includes(t.id)&&!['done','cancelled'].includes(AtlantaTasks.workflow(t))),target=el('select'),title=el('input');
 target.setAttribute('aria-label','Main task');target.append(option('Create a new main task','__new__'),...roots.map(t=>option(t.text,t.id)));title.placeholder='Title of the new main task';title.maxLength=1000;title.setAttribute('aria-label','New main task title');
 if(!root){body.append(target,title);target.onchange=()=>{title.hidden=target.value!=='__new__';pending=null;update();};}
 const search=el('input');search.type='search';search.placeholder=root?'Search existing tasks':'Search main tasks';search.setAttribute('aria-label',search.placeholder);
 const list=el('div','hierarchy-picker-list'),chosen=new Set(childIds),checks=[];
 const candidates=root?tasks.filter(t=>t.id!==root.id&&!t.parent_task_id&&!tasks.some(c=>c.parent_task_id===t.id)):childIds.map(id=>byId.get(id)).filter(Boolean);
 if(!root&&candidates.length!==childIds.length)throw new Error('Reload and choose accepted tasks');
 if(!root&&candidates.some(t=>tasks.some(c=>c.parent_task_id===t.id)))throw new Error('Detach the subtasks of a main task before making it a subtask');
 const save=$('task-hierarchy-save'),status=$('task-hierarchy-status');status.textContent='';
 function update(){save.disabled=!chosen.size||(!root&&target.value==='__new__'&&!title.value.trim());save.textContent='Add '+chosen.size+' '+(chosen.size===1?'subtask':'subtasks');}
 title.oninput=()=>{pending=null;update();};
 for(const task of candidates){const label=el('label','hierarchy-choice'),check=el('input');check.type='checkbox';check.checked=chosen.has(task.id);check.value=task.id;
  check.onchange=()=>{if(check.checked){if(chosen.size>=100){check.checked=false;toast('Select up to 100 tasks');return;}chosen.add(task.id);}else chosen.delete(task.id);pending=null;update();};
  const info=el('span');info.append(el('strong','',task.text),el('span','hint',(task.owner||'No owner')+' · '+(task.due_date?date(task.due_date):'No due date')));label.append(check,info);list.append(label);checks.push({task,label,check});}
 const all=btn('secondary small-action','Select / clear matching');all.onclick=()=>{const visible=checks.filter(r=>!r.label.hidden),clear=visible.every(r=>r.check.checked);for(const r of visible){if(!clear&&chosen.size>=100)break;r.check.checked=!clear;if(clear)chosen.delete(r.task.id);else chosen.add(r.task.id);}pending=null;update();};
 search.oninput=()=>{const term=search.value.toLocaleLowerCase();if(root){for(const r of checks)r.label.hidden=![r.task.text,r.task.owner].join(' ').toLocaleLowerCase().includes(term);}else{const previous=target.value;target.replaceChildren(option('Create a new main task','__new__'),...roots.filter(t=>t.text.toLocaleLowerCase().includes(term)).map(t=>option(t.text,t.id)));target.value=[...target.options].some(o=>o.value===previous)?previous:'__new__';title.hidden=target.value!=='__new__';pending=null;update();}};
 body.append(search,all,list);if(!candidates.length)body.append(el('p','hint','No independent tasks available. Create a task first, or detach it from its current main task.'));
 save.onclick=()=>perform(()=>withDialogAction(dialog,async()=>{
  if(!chosen.size)return;
  if(!pending){const parent=root||byId.get(target.value);pending={items:[...chosen].map(id=>({id,revision:byId.get(id).revision})),request_id:crypto.randomUUID().replaceAll('-',''),...(parent?{parent_id:parent.id,parent_revision:parent.revision}:{new_parent_title:title.value.trim()})};}
  try{const result=await api('/api/items/hierarchy',pending);editorDirty.clear('dialog:task-hierarchy-dialog');dialog.close();taskSelection.clear();await refreshAfterItemChange();await openTaskPanel(result.parent_id);toast('Subtasks added');}
  catch(error){status.textContent=error.message+' You can retry the unchanged selection. Close and reopen this window if tasks changed.';if(!error.status||error.status>=500)for(const field of body.querySelectorAll('input,select,button'))field.disabled=true;throw error;}
 }));update();dialog.showModal();if(root)search.focus();else if(target.value==='__new__')title.focus();
}
function taskHierarchySection(item,data,editing,dialog){
 const box=el('section','note-section task-hierarchy-section');if(item.acceptance_state==='proposed')return box;
 const tasks=hierarchyTasks(data),parent=tasks.find(t=>t.id===item.parent_task_id),children=tasks.filter(t=>t.parent_task_id===item.id);
 const ready=async()=>{if(editing())throw new Error('Save task edits before changing subtasks.');if(!(await leaveEdits()))return false;dialog.close();return true;};
 const detach=task=>perform(async()=>{if(editing())throw new Error('Save task edits before detaching a subtask.');
  await api('/api/items/hierarchy',{items:[{id:task.id,revision:task.revision}],parent_id:null,request_id:crypto.randomUUID().replaceAll('-','')});dialog.close();await refreshAfterItemChange();await openTaskPanel(item.id);toast('Detached · the task and its history are kept');});
 box.append(el('h3','',parent?'Main task':'Subtasks'));
 if(parent){box.append(btn('quiet task-parent-link',parent.text,()=>perform(async()=>{if(await ready())await openTaskPanel(parent.id);})),btn('secondary small-action','Detach from main task',()=>detach(item)),btn('quiet small-action','Move to another main task…',()=>perform(async()=>{if(await ready())await openTaskHierarchy({childIds:[item.id]});})));}
 else{box.append(el('p','hint',children.length?children.filter(t=>AtlantaTasks.workflow(t)==='done').length+' of '+children.length+' subtasks done':'Group existing tasks here. Each keeps its owner, deadline and history.'));
  for(const child of children){const row=el('div','hierarchy-child'),info=el('div');info.append(btn('quiet',child.text,()=>perform(async()=>{if(await ready())await openTaskPanel(child.id);})),el('span','hint',(child.owner||'No owner')+' · '+(child.due_date?date(child.due_date):'No due date')+' · '+AtlantaTasks.STATES[AtlantaTasks.workflow(child)]));row.append(info,btn('quiet small-action','Detach',()=>detach(child)));box.append(row);}
  box.append(btn('secondary small-action','Add existing subtasks…',()=>perform(async()=>{if(await ready())await openTaskHierarchy({parentId:item.id});})));
  if(!children.length)box.append(btn('quiet small-action','Make a subtask of…',()=>perform(async()=>{if(await ready())await openTaskHierarchy({childIds:[item.id]});})));
 }
 return box;
}
const taskTreeCollapsed=new Set();
// A row is rebuilt only when something it shows changed (2026-12-07): the item itself, or what it reads from the library.
// A card is about 150 elements with a handler on every control, and one change used to rebuild all of them.
const rowCache=new Map();
function rowSignature(item,today,options,projects){
 const meetings=itemsData.meetings||{},index=hierarchyIndexFor(),parent=item.parent_task_id&&index.byId.get(item.parent_task_id),children=index.children.get(item.id)||[];
 return JSON.stringify([item,today,options,projects,(item.links||[]).map(link=>meetings[link.meeting_id]||null),itemSources(item),
  (item.effective_project_ids||[]).map(id=>projectList().find(p=>p.id===id)||null),taskCoAssignees(item),taskSelection.has(item.id),
  parent?parent.text:null,children.length,children.filter(task=>AtlantaTasks.workflow(task)==='done').length,
  (item.depends_on||[]).map(id=>{const d=index.byId.get(id);return d?[d.text,AtlantaTasks.workflow(d)]:null;}),['waiting','blocked'].includes(item.workflow_state)?waitingOnName(item):'']);
}
function cachedTaskRow(item,today,options,projects){
 const signature=rowSignature(item,today,options,projects),hit=rowCache.get(item.id);
 if(hit&&hit.signature===signature)return hit.node;
 const node=globalTaskRow(item,today,options);rowCache.set(item.id,{signature,node});return node;
}
function renderTaskTree(rows,today,options){
 const result=[],ids=new Set(rows.map(t=>t.id)),childrenByParent=new Map(),allByParent=new Map(),projects=JSON.stringify(projectList().map(p=>[p.id,p.name,p.color,p.archived]));
 for(const item of rows){if(item.parent_task_id){const children=childrenByParent.get(item.parent_task_id)||[];children.push(item);childrenByParent.set(item.parent_task_id,children);}}
 for(const item of hierarchyTasks()){if(item.parent_task_id){const children=allByParent.get(item.parent_task_id)||[];children.push(item);allByParent.set(item.parent_task_id,children);}}
 for(const item of rows){if(item.parent_task_id&&ids.has(item.parent_task_id))continue;
  const children=childrenByParent.get(item.id)||[],card=cachedTaskRow(item,today,options,projects);if(!children.length){result.push(card);continue;}
  // The subtasks open inside the card of their main task; the chip shows the progress and folds them.
  const all=allByParent.get(item.id)||children,done=all.filter(t=>AtlantaTasks.workflow(t)==='done').length;
  const nested=el('div','task-subtasks'),toggle=btn('quiet task-subtask-toggle','');toggle.append(icon('next'),el('span','',done+'/'+Math.max(all.length,children.length)+' subtasks'));
  const show=open=>{nested.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.classList.toggle('open',open);};
  toggle.onclick=()=>{const open=nested.hidden;if(open)taskTreeCollapsed.delete(item.id);else taskTreeCollapsed.add(item.id);show(open);};show(!taskTreeCollapsed.has(item.id));
  // A reused card still holds the fold and the subtask rows of the last render; both are replaced.
  card.querySelector('.task-subtasks')?.remove();
  card.querySelector('.task-parent-link,.task-subtask-toggle')?.replaceWith(toggle);if(!toggle.isConnected)card.querySelector('.task-tile-tags').append(toggle);
  for(const child of children)nested.append(cachedTaskRow(child,today,{...options,nested:true},projects));card.querySelector('.tracked-main').append(nested);result.push(card);
 }
 for(const id of rowCache.keys())if(!ids.has(id))rowCache.delete(id);
 return result;
}

// The task form layout (approved 2026-11-20): a head with the project, the task ID and a close mark; the content on
// the left; the task parameters on the right. A select keeps its own value; the mark beside it only shows that value.
function taskFieldMark(select,mark){const wrap=el('span','task-field-mark'),slot=el('span','task-field-icon');const draw=()=>slot.replaceChildren(...[mark(select)].filter(Boolean));select.addEventListener('change',draw);draw();wrap.append(slot,select);return wrap;}
const TASK_MARKS={owner:s=>{const o=s.selectedOptions[0];return s.value&&o?avatar(o.textContent.replace(/ · .*$/,'')):null;},state:s=>{const d=el('span','task-state-dot');d.dataset.state=s.value;return d;},priority:s=>{const f=el('span','task-priority-mark '+s.value);f.append(icon('flag'));return f;}};
function taskFormLayout(main,side,sideTitle='Task parameters'){const layout=el('div','task-panel-layout'),left=el('div','task-panel-main'),right=el('aside','task-panel-side');left.append(...main);right.append(el('h3','task-side-title',sideTitle),...side);layout.append(left,right);return layout;}
// Tabs group what the editor already has: Details (wording and progress), Subtasks, History & activity.
function taskTabs(defs){
 const bar=el('div','task-tabs'),tabs={},panels=[];bar.setAttribute('role','tablist');
 const show=key=>{for(const [k,{tab,panel}] of Object.entries(tabs)){const on=k===key;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;panel.hidden=!on;}};
 for(const [key,name,nodes] of defs){const tab=btn('quiet task-tab',name,()=>show(key)),panel=el('div','task-tab-panel'),count=el('span','task-tab-count');count.hidden=true;tab.append(count);
  tab.id='task-tab-'+key;panel.id='task-tab-panel-'+key;panel.dataset.tab=key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);
  panel.append(...nodes);bar.append(tab);panels.push(panel);tabs[key]={tab,panel,count};}
 bar.onkeydown=event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;const keys=Object.keys(tabs),at=keys.findIndex(k=>tabs[k].tab===document.activeElement);if(at<0)return;const next=keys[(at+(event.key==='ArrowRight'?1:keys.length-1))%keys.length];event.preventDefault();show(next);tabs[next].tab.focus();};
 show(defs[0][0]);return {bar,panels,show,count:(key,text)=>{const c=tabs[key]?.count;if(c){c.textContent=text;c.hidden=!text;}}};
}
function taskFormClose(onclick){const mark=btn('quiet icon-action task-panel-close','',onclick,'Close');mark.setAttribute('aria-label','Close');mark.append(icon('close'));return mark;}
// What holds a task, and the last thing that somebody said about it.
function taskNow(item){
 const state=AtlantaTasks.workflow(item),last=[...(item.history||[])].reverse().find(event=>event.event==='progress_update'&&event.text);if(!['waiting','blocked','review'].includes(state)&&!last)return null;
 const box=el('div','task-now '+state),who=['waiting','blocked'].includes(state)?waitingOnName(item):'';
 if(['waiting','blocked','review'].includes(state))box.append(el('strong','',AtlantaTasks.STATES[state]+(who?' · waiting on '+who:'')));
 if(last)box.append(el('p','',(last.at?date(last.at)+' · ':'')+last.text));return box;
}
async function openTaskPanel(id,{focusUpdate=false,focusTimeline=false}={}){
 // A docked editor stays open beside the list: another card replaces its task only after the unsaved-changes check.
 if($('task-panel').open&&taskPanelId!==id&&!(await leaveEdits()))return;
 // The editor reads one item in full; the list keeps its light rows and this copy is merged into them.
 const sequence=++taskPanelSequence;const fresh=await api('/api/items/'+id);if(sequence!==taskPanelSequence)return;
 const item=fresh.item;if(!item)throw new Error('This task is no longer available.');
 itemsData??={items:[],meetings:{},graph:{}};const at=(itemsData.items||[]).findIndex(row=>row.id===id);if(at<0)itemsData.items.push(item);else itemsData.items[at]=item;
 const dialog=$('task-panel'),box=$('task-panel-body');
 // The Project field names the current projects, so the editor shows them in one place.
 const panelHead=el('div','task-panel-head');// The title is in the Title field; the heading names the action, so the title does not show two times.
 const panelTitle=el('h2','task-card-title',item.acceptance_state==='proposed'?'Proposed task':'Edit task');panelTitle.id='task-panel-title';
 const panelTags=el('div','task-panel-tags');for(const key of item.effective_project_ids||[]){const p=projectList().find(x=>x.id===key);if(p)panelTags.append(projectChip(p));}panelTags.append(el('span','task-panel-id','#TASK-'+String(item.id).slice(0,6)));
 panelHead.append(panelTags,panelTitle,taskFormClose(()=>close.click()));
 box.replaceChildren(panelHead);
 const label=(name,input)=>{const l=el('label','',name);l.append(input);return l;};
 const area=el('textarea');area.value=item.text;area.maxLength=1000;area.rows=1;area.required=true;area.setAttribute('aria-label','Title');area.placeholder='What needs to be done?';area.autofocus=item.acceptance_state==='proposed'||!AtlantaTasks.isOpen(item);// The close mark is first in the head; a proposal starts at its title, open work at its update.
 const details=el('textarea');details.value=item.details||'';details.maxLength=5000;details.rows=4;details.setAttribute('aria-label','Description');details.placeholder='Context, scope and links (optional)';
 const criterion=el('textarea');criterion.value=item.completion_criteria||'';criterion.maxLength=5000;criterion.rows=2;criterion.setAttribute('aria-label','Expected result');criterion.placeholder='How do we know it is done? (optional)';
 const project=projectPicker(item.effective_project_ids||[],{canInherit:Array.isArray(item.project_ids)&&(item.links||[]).length>0});project.setAttribute?.('aria-label','Projects');
 // A task links to one milestone of its project (2026-12-14); the list follows the project chosen here.
 const milestone=el('select');milestone.setAttribute('aria-label','Milestone');
 const milestoneOptions=()=>{const ids=project.ids(),chosen=milestone.value||item.milestone_id||'';
  const rows=(state.projects?.projects||[]).filter(p=>ids.includes(p.id)).flatMap(p=>(p.milestones||[]).filter(m=>!m.reached||m.id===chosen).map(m=>option(m.name+(m.target_date?' · '+date(m.target_date):''),m.id)));
  milestone.replaceChildren(option('No milestone',''),...rows);milestone.value=rows.some(o=>o.value===chosen)?chosen:'';milestone.closest?.('label')?.toggleAttribute('hidden',!rows.length&&!item.milestone_id);};
 project.onchange=()=>{milestoneOptions();project.dispatchEvent?.(new Event('input',{bubbles:true}));};
 const owner=el('select');owner.setAttribute('aria-label','Owner');owner.append(option('No owner',''),...personOptions());let ownerStart=item.owner_person_id||'';
 if(!ownerStart&&item.owner){owner.append(option(item.owner+' · current name','__current__'));ownerStart='__current__';}owner.value=ownerStart;
 // The others who work on the task. The owner stays accountable; adding people is a manual choice.
 const coStart=(item.assignee_person_ids||[]).slice(1),coBox=el('div','assignee-choices');coBox.setAttribute('role','group');coBox.setAttribute('aria-label','Also working on it');
 const coChecks=(({team,others})=>[...team,...others])(peopleByTeam()).map(p=>{const l=el('label','project-choice'),c=el('input');c.type='checkbox';c.value=p.id;c.checked=coStart.includes(p.id);l.append(c,document.createTextNode(p.name));coBox.append(l);return c;});
 const priority=el('select');priority.setAttribute('aria-label','Priority');priority.append(...[['critical','Critical'],['high','High'],['normal','Normal'],['low','Low']].map(([key,name])=>option(name,key)));priority.value=item.priority||'normal';
 const due=el('input');due.type='date';due.value=item.due_date||'';due.setAttribute('aria-label','Due date');
 // The start date (2026-12-15): when the work begins. The server refuses a start after the due date.
 const start=el('input');start.type='date';start.value=item.start_date||'';start.setAttribute('aria-label','Start date');
 const follow=el('input');follow.type='date';follow.value=item.follow_up_date||'';follow.setAttribute('aria-label','Next follow-up');
 const workflow=el('select');workflow.setAttribute('aria-label','State');workflow.append(...Object.entries(AtlantaTasks.STATES).map(([key,title])=>option(title,key)));workflow.value=AtlantaTasks.workflow(item);
 const update=el('textarea');update.maxLength=5000;update.rows=2;// In one column the fields come before the update, so nothing pulls the page past them.
 update.autofocus=!area.autofocus&&innerWidth>900;update.setAttribute('aria-label','Add an update');update.placeholder='What changed? Who or what are we waiting for?';
 // One order in the new task and the task editor: what the task is (title, description, expected result), then
 // who and when, then progress. Every field has one place that does not move; only rare fields are in sections.
 // Received from, Assigned by, Followed by and the evidence of an update are not in the editor (2026-11-12): the
 // person does not use them. Saving keeps their saved values, because the editor sends only the fields it shows.
 const core=el('div','task-card-grid task-core');
 core.append(label('Owner',taskFieldMark(owner,TASK_MARKS.owner)),label('State',taskFieldMark(workflow,TASK_MARKS.state)),label('Priority',taskFieldMark(priority,TASK_MARKS.priority)),projectField(project),label('Milestone',milestone),label('Start date',start),label('Due date',due),label('Next follow-up',follow));milestoneOptions();
 const firstDue=AtlantaTasks.originalDue(item);if(firstDue&&item.due_date&&firstDue!==item.due_date)due.closest('label').append(el('small','hint task-first-due','First due '+date(firstDue)));
 // A subtask that starts before its main task, or subtasks that start before this one (2026-12-15): a note, not a block.
 const startNote=el('small','hint task-start-conflict');start.closest('label').append(startNote);
 const drawStartNote=()=>{const all=typeof itemsData!=='undefined'&&itemsData?.items||[],found=AtlantaTasks.startConflicts(item,all,start.value);
  startNote.textContent=[found.parent&&'Starts before its main task ('+date(found.parent)+')',found.children&&AtlantaUX.count(found.children,'subtask')+' start'+(found.children===1?'s':'')+' earlier'].filter(Boolean).join(' · ');startNote.hidden=!startNote.textContent;};
 start.addEventListener('change',drawStartNote);drawStartNote();
 // Waiting on (2026-12-15): shown only in Waiting and Blocked. A team member, or a short text for someone outside the team.
 const waitWho=el('select');waitWho.setAttribute('aria-label','Waiting on');waitWho.append(option('Not set',''),...personOptions(),option('Someone outside the team…','__outside__'));
 const waitText=el('input');waitText.type='text';waitText.maxLength=160;waitText.placeholder='For example: the customer, SAP consultants';waitText.setAttribute('aria-label','Waiting on outside the team');
 waitWho.value=(item.waiting_on_person_id&&[...waitWho.options].some(o=>o.value===item.waiting_on_person_id))?item.waiting_on_person_id:item.waiting_on?'__outside__':'';waitText.value=item.waiting_on||'';
 const waitField=label('Waiting on',waitWho);waitField.classList.add('task-waiting-field');waitField.append(waitText);follow.closest('label').after(waitField);
 const drawWait=()=>{waitField.hidden=!['waiting','blocked'].includes(workflow.value);waitText.hidden=waitWho.value!=='__outside__';};
 workflow.addEventListener('change',drawWait);waitWho.addEventListener('change',drawWait);drawWait();
 const coField=el('div','assignee-field');coField.append(el('p','hint','The owner is accountable. The others share the task and its state.'),coBox);
 const section=(title,...nodes)=>{const box=el('details','task-section'),head=el('summary'),note=el('span','task-section-summary');head.append(el('span','task-section-title',title),note);box.append(head,...nodes);box.note=note;return box;};
 const peopleSection=section('Also working on it',coField),sourcesSection=section('Sources and GitHub'),historySection=el('section','task-history-panel');
 // Waits for (2026-12-14): the person chooses the tasks this one needs first. The server refuses a cycle.
 const waits=[...(item.depends_on||[])],tasksById=hierarchyIndexFor().byId,waitsList=el('div','task-waits-list'),waitsPick=el('select');waitsPick.setAttribute('aria-label','Add a task to wait for');
 const neededBy=hierarchyTasks().filter(t=>(t.depends_on||[]).includes(item.id));
 const waitsSection=section('Waits for',waitsList,waitsPick,...(neededBy.length?[el('p','hint task-needed-by','Needed by: '+neededBy.map(t=>t.text).join(' · '))]:[]));
 const drawWaits=()=>{
  waitsList.replaceChildren(...waits.map(id=>{const d=tasksById.get(id),row=el('div','task-waits-row'),done=d&&!AtlantaTasks.isOpen(d);
   row.append(el('span',done?'done':'',(d?d.text:'A task that is not in the list')+(d?' · '+(AtlantaTasks.STATES[AtlantaTasks.workflow(d)]||''):'')),btn('quiet small-action','Remove',()=>{waits.splice(waits.indexOf(id),1);drawWaits();dirty();}));return row;}));
  if(!waits.length)waitsList.append(el('p','hint','Nothing. Add a task that must finish first.'));
  const choices=hierarchyTasks().filter(t=>t.id!==item.id&&!waits.includes(t.id)&&AtlantaTasks.isOpen(t)).sort((x,y)=>x.text.localeCompare(y.text));
  waitsPick.replaceChildren(option('Add a task to wait for…',''),...choices.map(t=>option(t.text.slice(0,90),t.id)));waitsPick.hidden=!choices.length;
  const open=waits.filter(id=>{const d=tasksById.get(id);return d&&AtlantaTasks.isOpen(d);}).length;waitsSection.note.textContent=waits.length?open+' of '+waits.length+' open':'';
 };
 waitsPick.onchange=()=>{if(waitsPick.value){waits.push(waitsPick.value);drawWaits();dirty();}};
 const sectionNotes=()=>{
  const names=coChecks.filter(c=>c.checked).map(c=>(state.people||[]).find(p=>p.id===c.value)?.name).filter(Boolean);
  peopleSection.note.textContent=names.join(', ');
 };
 let editing=false;const dirty=()=>{editing=true;close.textContent='Cancel';github.inert=true;editorDirty.set('task-panel',true);};for(const control of [...coChecks,area,details,criterion,owner,priority,start,due,follow,waitWho,waitText,project,milestone,workflow,update]){control.oninput=control.onchange=()=>{dirty();sectionNotes();};}
 // The owner is not in the list of the others: choosing an owner takes them out of it.
 const syncCo=()=>{for(const c of coChecks){const own=c.value===owner.value;c.closest('label').hidden=own;if(own)c.checked=false;}};syncCo();owner.addEventListener('change',syncCo);
 const save=el('button',item.acceptance_state==='proposed'?'secondary':'primary',item.acceptance_state==='proposed'?'Save draft':item.review_state==='needs_review'||item.review_state==='edited'?'Save & confirm':'Save changes'),close=el('button','secondary','Close'),footer=el('div','task-card-footer');save.type=close.type='button';
 close.onclick=()=>perform(()=>requestDialogClose(dialog,async()=>{if(editing&&!(await ask('Discard task edits?',{ok:'Discard',cancel:'Keep editing'})))return;dialog.close();}));dialog.oncancel=event=>{event.preventDefault();close.click();};dialog.onclose=()=>{editorDirty.clear('task-panel');};
 const persist=accept=>perform(()=>withDialogAction(dialog,async()=>{
  // A field with an error opens its section, so the error is in view.
  for(const part of box.querySelectorAll('details.task-section'))if(part.querySelector(':invalid,[aria-invalid=true]'))part.open=true;
  const wrong=tabs.panels.find(panel=>panel.querySelector(':invalid,[aria-invalid=true]'));if(wrong)tabs.show(wrong.dataset.tab);
  if(!area.value.trim()){area.focus();throw new Error('Enter a title');}
  if(!validDates(box))return;
  // Blocked says what blocks it (2026-12-14): the update is the reason, and it stays in the history and on the card.
  if(workflow.value==='blocked'&&AtlantaTasks.workflow(item)!=='blocked'&&!update.value.trim()){update.focus();throw new Error('Say what blocks the task in Add an update.');}
  const changes={text:area.value,details:details.value,completion_criteria:criterion.value};
  const co=coChecks.filter(c=>c.checked&&c.value!==owner.value).map(c=>c.value),coChanged=co.join()!==coStart.filter(id=>id!==owner.value).join();
  const ownerChanged=owner.value!==ownerStart&&owner.value!=='__current__';
  if(coChanged||ownerChanged&&coStart.length){
   // The whole list goes at once: the owner first, then the others.
   if(!owner.value||owner.value==='__current__'){if(co.length)throw new Error('Choose the owner from People before you add others to the task.');Object.assign(changes,{assignee_person_ids:[]},owner.value?{}:{owner:null});}
   else changes.assignee_person_ids=[owner.value,...co];
  }else if(ownerChanged)Object.assign(changes,owner.value?{owner_person_id:owner.value}:{owner_person_id:null,owner:null});
  for(const [key,value] of [['start_date',start.value||null],['due_date',due.value||null],['follow_up_date',follow.value||null],['workflow_state',workflow.value]])if(value!==(item[key]??(key==='workflow_state'?AtlantaTasks.workflow(item):null)))changes[key]=value;
  if(priority.value!==(item.priority||'normal'))changes.priority=priority.value;
  if(!waitField.hidden){const person=waitWho.value&&waitWho.value!=='__outside__'?waitWho.value:null,text=waitWho.value==='__outside__'&&waitText.value.trim()||null;
   if(person!==(item.waiting_on_person_id||null))changes.waiting_on_person_id=person;if(text!==(item.waiting_on||null))changes.waiting_on=text;}
  const projectState=project.state();if(projectState.changed)changes.project_ids=projectState.inherit?null:projectState.ids;
  if(milestone.value!==(item.milestone_id||''))changes.milestone_id=milestone.value||null;
  if(JSON.stringify(waits)!==JSON.stringify(item.depends_on||[]))changes.depends_on=waits;
  if(update.value.trim())changes.update_note=update.value.trim();const reviewed=area.value!==item.text||details.value!==(item.details||'')||criterion.value!==(item.completion_criteria||'')||'owner_person_id' in changes||'assignee_person_ids' in changes||'due_date' in changes;
  // Only a pending review or a changed commitment confirms; a progress note or a state change does not.
  if(accept||item.legacy_unreviewed||item.acceptance_state!=='proposed'&&(['needs_review','edited'].includes(item.review_state)||reviewed))changes.acceptance_state='accepted';
  // Risky actions ask first; other saves show the result with Undo (2026-11-16). Cancelling takes the task out of active work.
  if(changes.workflow_state==='cancelled'&&!(await ask('Cancel this task? It leaves active work. You can reopen it later.',{ok:'Cancel task',cancel:'Keep task',danger:true})))return;
  const saved=await api('/api/items/'+item.id,{text:item.text,revision:item.revision,changes});editing=false;editorDirty.clear('task-panel');dialog.close();
  const undo=taskEditUndo(item,changes),note=!!changes.update_note;
  if(accept||!Object.keys(undo).length)toast(accept?'Task accepted':note?'Update added':'Task saved');
  else undoToast(changes.workflow_state==='cancelled'?'Task cancelled':note?'Task saved · update added':'Task saved',()=>perform(async()=>{await api('/api/items/'+saved.id,{text:saved.text,revision:saved.revision,changes:undo});await refreshAfterItemChange();toast(note?'Undone · the update stays in the history':'Undone');}));
  await refreshAfterItemChange();
 }));save.onclick=()=>persist(false);save.prepend(icon('check'));footer.append(close,save);
 if(item.acceptance_state!=='proposed'&&!['done','cancelled'].includes(AtlantaTasks.workflow(item))){const cancelTask=btn('danger-action footer-aside','Cancel task…');cancelTask.onclick=()=>{workflow.value='cancelled';dirty();workflow.focus();cancelTask.textContent='Cancellation selected · Save changes to apply';};footer.prepend(cancelTask);}
 // Return for correction (2026-12-16): a result in review goes back to In progress with the reason in its history.
 if(item.acceptance_state!=='proposed'&&AtlantaTasks.workflow(item)==='review'){const back=btn('secondary footer-aside','Return for correction…');back.type='button';back.onclick=()=>perform(async()=>{
  if(editing)throw new Error('Save task edits before you return the task.');const reason=await ask('What needs to change?',{value:'',ok:'Return to owner'});if(!reason?.trim())return;
  await api('/api/items/'+item.id,{text:item.text,revision:item.revision,changes:{workflow_state:'in_progress',update_note:'Returned for correction: '+reason.trim()}});dialog.close();await refreshAfterItemChange();toast('Returned for correction');});footer.prepend(back);}
 // Cancel task and Send by email stay available on the left, apart from Close and Save changes (2026-11-16).
 if(item.acceptance_state!=='proposed'){const mail=btn('secondary footer-aside','Send by email…');mail.type='button';mail.onclick=()=>perform(async()=>{if(editing)throw new Error('Save task edits before you send the task by email.');dialog.close();await openTaskEmail(item.id);});const aside=footer.querySelector('.footer-aside');if(aside)aside.after(mail);else footer.prepend(mail);}
 if(item.acceptance_state==='proposed'){const accept=btn('primary','Accept task');accept.onclick=()=>persist(true);footer.append(accept);box.append(el('p','notice','Proposed action · accept it to add it to active work.'));}
 // A new update is written in its own frame; the saved history follows right below it, so writing and reading
 // progress are separate but next to each other (2026-11-16).
 const progress=el('section','task-progress'),composer=el('div','task-update-composer');composer.append(label('Add an update',update));progress.append(el('h3','','Progress & activity'),composer);
 const improveRow=el('div','action-group');
 if(item.kind==='task'){// A framed button: the quiet style read as a caption, and people did not find it in Edit task (2026-11-14).
  const improve=btn('secondary small-action','Improve with AI');improve.type='button';
  improve.onclick=()=>perform(async()=>{if(!area.value.trim()&&!details.value.trim())throw new Error('Enter a title or a description first');
   const pid=project.value!=='keep'&&project.value!=='none'?project.value:(item.effective_project_ids||[])[0];
   const goal=pid&&(state.projects?.projects||[]).find(p=>p.id===pid)?.goal;
   await improveWithAI(()=>({text:area.value,details:details.value,completion_criteria:criterion.value}),goal?'Project goal: '+goal:'',result=>{area.value=result.text||area.value;details.value=result.details||details.value;criterion.value=result.completion_criteria||criterion.value;dirty();sectionNotes();area.focus();},improve,()=>dialog.open);});
  improveRow.append(improve,el('span','hint','Suggests sharper wording; you review it before saving.'));}
 const describe=el('div','task-describe');describe.append(label('Description',details),improveRow);
 const hierarchy=typeof taskHierarchySection==='function'?taskHierarchySection(item,itemsData,()=>editing,dialog):null,children=hierarchyTasks(itemsData).filter(t=>t.parent_task_id===item.id);
 // Open, accepted work is opened to move it on (2026-12-17): the update stands first, with what holds the task above it.
 const active=item.acceptance_state!=='proposed'&&AtlantaTasks.isOpen(item);
 const tabs=taskTabs([['details','Details',[...(active?[progress]:[]),describe,label('Expected result',criterion),...(active?[]:[progress]),sourcesSection]],...(hierarchy?.childNodes.length?[['subtasks','Subtasks',[hierarchy]]]:[]),['history','History & activity',[historySection]]]);
 if(children.length)tabs.count('subtasks',children.filter(t=>AtlantaTasks.workflow(t)==='done').length+'/'+children.length);
 box.append(taskFormLayout([label('Title',area),...[questionBlockers(item)].filter(Boolean),...(active?[taskNow(item)].filter(Boolean):[]),tabs.bar,...tabs.panels],[core,el('p','hint','Assigning an owner is saved locally. Atlanta does not send a message or assume the person accepted.'),peopleSection]),footer);peopleSection.after(waitsSection);
 sectionNotes();drawWaits();
 const sources=el('section','note-section');sources.append(el('h3','','Sources'),sourceChips(item,itemsData.meetings),evidenceBlock(item,itemsData.meetings));for(const edge of itemsData.graph?.relationships||[]){if(!['derives_from','implements'].includes(edge.kind)||edge.from_id!==item.id)continue;const origin=itemsData.items.find(q=>q.id===edge.to_id)||itemsData.derived_sources?.[edge.to_id];if(!origin||!['question','decision'].includes(origin.kind))continue;sources.append(btn('quiet small-action',(origin.kind==='decision'?'Decision: ':'Question: ')+origin.text,()=>perform(async()=>{if(!(await leaveEdits()))return;dialog.close();const createdFrom=(item.history||[]).find(event=>event.event==='created_from_decision'&&event.decision_id===origin.id);const meetingId=createdFrom?.meeting_id||origin.origin?.meeting_id||origin.links?.at(-1)?.meeting_id;if(meetingId&&itemsData.meetings[meetingId]){if(origin.kind==='decision')await openMeetingDecision(origin,meetingId);else await openMeetingQuestion(origin);}else{show('tasks');lastTasks='';await loadTasks();showWorkTab(origin.kind==='question'?'questions':'task');toast('The saved source is kept; its meeting is no longer available.');}})));}const from=el('select');from.setAttribute('aria-label','Evidence channel');from.append(option('Meeting / transcript','meeting'),option('Gmail','gmail'),option('Chat','chat'),option('GitHub','github'));const attach=btn('secondary','Link another source');attach.onclick=()=>perform(async()=>{if(editing)throw new Error('Save task edits before selecting another source.');taskEvidenceTarget={id:item.id,text:item.text};renderTaskEvidenceContext();dialog.close();if(from.value==='meeting')await openConversations();else{show('tasks');lastTasks='';await loadTasks();showWorkTab(from.value);}});sources.append(from,attach);sourcesSection.append(sources);
 const github=el('section','note-section'),createIssue=el('button','secondary','Create GitHub issue'),linkIssue=el('button','secondary','Link existing issue / PR');createIssue.type=linkIssue.type='button';createIssue.onclick=()=>perform(async()=>{if(editing)throw new Error('Save task edits before preparing an issue.');await openDraft({kind:'item',id:item.id},'issue');});linkIssue.onclick=()=>perform(async()=>{if(editing)throw new Error('Save task edits before linking an issue.');await openLink({kind:'item',id:item.id});});const linkedActions=githubActions({kind:'item',id:item.id});github.append(el('h3','','GitHub'));if(item.acceptance_state==='proposed')github.append(el('p','hint','Accept this task before creating or linking a GitHub issue.'));else github.append(createIssue,linkIssue,linkedActions);
 const destinations=[...new Set((item.effective_project_ids||[]).flatMap(key=>projectList().find(p=>p.id===key)?.repositories||[]))];if(destinations.length){const repository=el('select');repository.setAttribute('aria-label','Repository readiness');repository.append(...destinations.map(name=>option(name,name)));const readiness=btn('quiet','Check repository access'),result=el('p','hint','Read access and issue publication permissions are separate.');readiness.onclick=()=>perform(async()=>{if(editing)throw new Error('Save task edits first.');readiness.disabled=true;try{const value=await api('/api/items/'+item.id+'/readiness',{repository:repository.value});if(dialog.open&&sequence===taskPanelSequence)result.textContent=value.repository+' · '+value.account+' · '+(value.archived?'Archived or disabled':!value.issues_enabled?'Issues disabled':value.message);}finally{readiness.disabled=false;}});github.append(repository,readiness,result);}sourcesSection.append(github);
 const links=(itemsData.github_links||[]).filter(link=>link.resource.kind==='item'&&link.resource.id===item.id).length,records=(item.source_evidence||[]).length;
 sourcesSection.note.textContent=[records&&AtlantaUX.count(records,'evidence record'),links&&AtlantaUX.count(links,'GitHub link')].filter(Boolean).join(' · ');
 const timeline=el('section','task-progress');timeline.append(el('h3','','Task timeline'),el('p','hint','Loading saved history…'));historySection.append(timeline);box.append(footer);if(questionPanelId){questionPanelId='';syncRoute(true);}taskPanelId=item.id;showTaskPanel(dialog);
 const options={alive:()=>dialog.open&&sequence===taskPanelSequence,dirty,editing:()=>editing,setWorkflow:value=>{workflow.value=value;workflow.focus();},onLinks:links=>{
  itemsData.github_links=[...(itemsData.github_links||[]).filter(link=>link.resource.kind!=='item'||link.resource.id!==id),...links];const fresh=githubActions({kind:'item',id},links);linkedActions.replaceChildren(...fresh.childNodes);
  [...linkedActions.querySelectorAll('button')].filter(button=>button.textContent==='Check in GitHub').forEach((button,index)=>{button.onclick=()=>perform(async()=>{button.disabled=true;try{const progress=await api('/api/items/'+id+'/github-progress',{link_id:links[index].id});if(options.alive())renderTaskProgress(timeline,progress,item,options);}finally{button.disabled=false;}});});
 }};
 api('/api/items/'+id+'/progress').then(progress=>{if(options.alive()){renderTaskProgress(timeline,progress,item,options);tabs.count('history',String(timeline.querySelectorAll('.task-timeline-event').length||''));if(focusTimeline&&!editing)tabs.show('history');}}).catch(error=>{if(options.alive()){timeline.replaceChildren(el('p','notice','Timeline unavailable. '+error.message),historyBlock(item,itemsData.meetings));}});if(focusUpdate){update.focus();update.scrollIntoView({block:'center'});}
}
// Split pane (2026-12-18): in My Work, a window at least 1360px wide docks Edit task beside the task list. The pane is
// narrow, so the content comes first and the parameters follow. The list stays usable, and the open card is marked.
// Everywhere else, and in a narrower window, the editor stays a modal dialog. A docked editor is not modal, so
// shortcuts and the Inbox keys work while it is open.
const TASK_DOCK=matchMedia('(min-width:1360px)');
let taskPanelId='',taskPanelSwitching=false;
function taskDocks(){return view==='tasks'&&['task','questions'].includes(workTab)&&TASK_DOCK.matches;}
function showTaskPanel(dialog){
 const dock=taskDocks();
 if(dialog.open&&dialog.classList.contains('docked')===dock){markOpenTask();return;}
 // A switch between the two forms keeps the open edits: the dialog closes without its close handlers. The close
 // event comes later than close(), so both guards end when that event arrives.
 if(dialog.open){const handler=dialog.onclose;taskPanelSwitching=true;dialog.onclose=()=>{dialog.onclose=handler;};dialog.close();}
 dialog.classList.toggle('docked',dock);document.body.classList.toggle('task-docked',dock);
 if(dock)dialog.show();else dialog.showModal();
 markOpenTask();
}
function markOpenTask(){const open=$('task-panel').open?taskPanelId:'';for(const row of document.querySelectorAll('.tracked-task[data-item-id]'))row.classList.toggle('task-in-editor',!!open&&row.dataset.itemId===open);}
$('task-panel').addEventListener('close',()=>{if(taskPanelSwitching){taskPanelSwitching=false;return;}taskPanelId='';editorDirty.clear('question-panel');if(questionPanelId){questionPanelId='';syncRoute(true);}$('task-panel').classList.remove('docked');document.body.classList.remove('task-docked');markOpenTask();});
// Escape reaches a modal dialog as cancel; the docked editor asks for it the same way.
$('task-panel').addEventListener('keydown',event=>{if(event.key!=='Escape'||event.defaultPrevented||!$('task-panel').classList.contains('docked'))return;event.preventDefault();$('task-panel').dispatchEvent(new Event('cancel',{cancelable:true}));});
TASK_DOCK.addEventListener('change',()=>{if($('task-panel').open&&view==='tasks')showTaskPanel($('task-panel'));});

// Native close and recovery get only a dirty bit and heartbeat, never editor contents.
let editorStateSent=null,editorHeartbeatAt=0;
function editorHeartbeat(){if(!state?.desktop_mode)return;const dirty=hasEdits(),now=Date.now();if(dirty===editorStateSent&&now-editorHeartbeatAt<5000)return;editorStateSent=dirty;editorHeartbeatAt=now;api('/api/editor-state',{dirty}).catch(()=>{editorStateSent=null;});}
document.addEventListener('input',()=>queueMicrotask(editorHeartbeat));document.addEventListener('change',()=>queueMicrotask(editorHeartbeat));setInterval(editorHeartbeat,500);

$('review-primary').onclick=()=>perform(async()=>{if(detail.minutes_proposal)openReview();else{switchTab('review');$('review-panel').scrollIntoView({block:'start'});}});

// Dialog lifecycle: close buttons and Escape use the same policy. Saved requests
// own their dialog until they settle; failures keep the editor and its text open.
const dialogJobs=new WeakSet(),dialogClosings=new WeakMap();
// Follow-up email: reviewed notes become a draft that the person edits, then saves to Gmail and sends from there.
let followupEmailMeeting=null,followupEmailMode='followup';
function followupEmailStatus(text,warning=false){const box=$('followup-status');box.textContent=text||'';box.hidden=!text;box.classList.toggle('warning',warning);}
function followupEmailRecipients(){const chosen=[...$('followup-people').querySelectorAll('input:checked')].map(input=>input.value);
 const extra=$('followup-extra').value.split(/[,;\s]+/).map(v=>v.trim()).filter(Boolean);return [...new Set([...chosen,...extra].map(v=>v.toLowerCase()))];}
function renderFollowupPreview(){
 renderLetterPreview($('followup-preview'),$('followup-body').value);
}
function renderLetterPreview(preview,text){
 preview.replaceChildren();
 preview.setAttribute('data-date',new Date().toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}));
 const body=text.trim().replace(/—\n(?:Генерирано от (?:Atlanta|АТЛАНТА)|Изпратено от Atlanta)$/,'').trim();
 for(const block of body.split('\n\n')){
  const lines=block.split('\n'),first=lines[0];
  if(/^\d+(?:\.\d+)?\. /.test(first)){
   const card=el('div','email-preview-task'+(/^\d+\.\d+\. /.test(first)?' email-preview-subtask':''));
   card.append(el('strong','',first));
   const fact=line=>/^(Начало|Срок|Статус):/.test(line),facts=lines.slice(1).filter(fact);
   if(facts.length)card.append(el('div','email-preview-facts',facts.join(' · ')));
   for(const line of lines.slice(1))if(!fact(line))card.append(el('div','',line));
   preview.append(card);
  }else if(/^Отворени: \d+ · Просрочени: \d+ · Блокирани: \d+$/.test(block)){
   const counts=el('div','email-preview-counts');
   for(const part of block.split(' · ')){
    const [label,value]=part.split(': '),cell=el('div','email-preview-label',label);
    cell.append(el('strong','',value));counts.append(cell);
   }
   preview.append(counts);
  }else if(first.startsWith('Проект: ')||(first.length<=80&&first.endsWith(':')&&!/^(Изпращам |Във връзка )/.test(first))){
   preview.append(el('h3','email-preview-heading',first));
   if(lines.length>1)preview.append(el('p','',lines.slice(1).join('\n')));
  }else preview.append(el('p','',block));
 }
 preview.append(el('p','email-preview-footer','Изпратено от Atlanta'));
}
function letterFirstName(row,people){
 const profile=people.find(p=>p.id===row.person_id);
 const first=(row.name||'').trim().split(/\s+/)[0];
 const cyrillic=/^[А-Я][а-я]+$/u;
 const name=cyrillic.test(first)?first:(profile?.aliases||[]).find(alias=>cyrillic.test(alias))||first;
 if(!/^[\p{L}]+(?:[-’'][\p{L}]+)*$/u.test(name))return '';
 // Use the common Bulgarian vocative for unambiguous endings. Keep other spellings as recorded.
 return /[аеиоуя](н|р|л|в|м|д|т|с)$/u.test(name)?name+'е':name;
}
function bindLetterGreeting(prefix,rows,recipients,render){
 const input=$(prefix+'-body'),picker=$(prefix+'-people'),extra=$(prefix+'-extra');
 let previous='Здравейте,';
 const forms=[
  ['Моля, прегледайте задачите и потвърдете предвидените срокове. При необходимост от уточнение или промяна, моля, отговорете на това писмо.',
   'Моля, прегледай задачите и потвърди предвидените срокове. При необходимост от уточнение или промяна, моля, отговори на това писмо.'],
  ['Моля, прегледайте обобщението и отговорете на това писмо, ако са необходими уточнения или корекции.',
   'Моля, прегледай обобщението и отговори на това писмо, ако са необходими уточнения или корекции.']
 ];
 const update=()=>{
  const to=recipients(),matches=to.length===1?rows.filter(r=>r.email.toLowerCase()===to[0]):[];
  const name=matches.length===1?letterFirstName(matches[0],state.people||[]):'';
  const next=name?'Здравей, '+name+',':'Здравейте,';
  if(input.value.split('\n')[0]===previous){
   const lines=input.value.split('\n');lines[0]=next;
   for(const pair of forms){
    const i=lines.lastIndexOf(pair[previous==='Здравейте,'?0:1]);
    if(i>0)lines[i]=pair[name?1:0];
   }
   input.value=lines.join('\n');previous=next;
  }
  render();
 };
 picker.onchange=extra.oninput=update;
 update();
}
function renderFollowupEmail(data){
 const share=followupEmailMode==='meeting';$('followup-title').textContent=share?'Email meeting notes':'Follow-up email';
 $('followup-intro').textContent=share?'Public notes, decisions and tasks from this meeting. Task suggestions stay separate. Your addresses and private observations are excluded. Review the text and recipients, save a Gmail draft, then send it from Gmail.':'Only accepted decisions and tasks and checked notes go in. Private observations stay out. Review the draft and send it from Gmail.';
 $('followup-ai').hidden=share;

 const people=$('followup-people');people.replaceChildren();$('followup-extra').value='';
 if(!data.recipients.length)people.append(emptyNote('No people with an email address yet.'));
 for(const row of data.recipients){const label=el('label','checkbox followup-person'),check=el('input');check.type='checkbox';check.value=row.email;check.checked=row.involved;
  label.append(check,el('span','',row.name),el('span','hint',row.email+(row.involved?' · in this meeting':'')));people.append(label);}
 $('followup-subject').value=data.subject;$('followup-body').value=data.body;bindLetterGreeting('followup',data.recipients,followupEmailRecipients,renderFollowupPreview);
 $('followup-ai').disabled=!data.ai.available;$('followup-ai').title=data.ai.available?'Rewrite the text with '+data.ai.model+' from the reviewed notes':data.ai.reason;
 const drafts=data.gmail.drafts;$('followup-connect').hidden=drafts;$('followup-save').hidden=!drafts;
 $('followup-save').textContent=data.draft?'Update Gmail draft':'Save Gmail draft';
 followupEmailStatus(drafts?(data.draft?'This meeting already has a Gmail draft. Saving updates it.':''):'Gmail drafts need one more Google permission: compose drafts. Atlanta never sends email.');
 if(share){const notices=[(data.excluded_emails||[]).length?'Your addresses are excluded from recipients.':'Choose your profile with “This is me” in My Work to exclude all your addresses.',(data.missing_participants||[]).length?'Participants without a known email: '+data.missing_participants.join(', '):''];const before=$('followup-status').textContent;followupEmailStatus([before,...notices].filter(Boolean).join(' '),!!data.missing_participants?.length);}
 $('followup-result').hidden=true;$('followup-auth-link').hidden=true;
}
// Processing details live at the end of Analytics (2026-12-19); the menu item is a way there, not a second copy.
$('open-processing-details').onclick=()=>{$('more-menu').open=false;switchTab('analytics');$('processing-details').scrollIntoView({block:'start'});};
$('followup-email').onclick=()=>perform(async()=>{
 if(!(await leaveEdits()))return;const data=await api('/api/followup-email/prepare',{meeting_id:selected});followupEmailMeeting=selected;
 followupEmailMode='followup';renderFollowupEmail(data);editorDirty.clear('dialog:followup-dialog');$('followup-dialog').showModal();$('followup-subject').focus();
});
$('meeting-email').onclick=()=>perform(async()=>{
 if(!(await leaveEdits()))return;const data=await api('/api/meeting-email/prepare',{meeting_id:selected,self_person_id:managerSelf||null});followupEmailMeeting=selected;followupEmailMode='meeting';
 renderFollowupEmail(data);editorDirty.clear('dialog:followup-dialog');$('followup-dialog').showModal();$('followup-subject').focus();
});
$('followup-body').oninput=renderFollowupPreview;
$('followup-close').onclick=()=>$('followup-dialog').close();
$('followup-ai').onclick=()=>perform(async()=>{
 if($('followup-body').value.trim()&&!(await ask('Replace the current text with a new AI draft?',{ok:'Write with AI',cancel:'Keep my text'})))return;
 const button=$('followup-ai');button.disabled=true;button.textContent='Writing…';
 try{const data=await api('/api/followup-email/generate',{meeting_id:followupEmailMeeting});$('followup-subject').value=data.subject;$('followup-body').value=data.body;bindLetterGreeting('followup',data.recipients,followupEmailRecipients,renderFollowupPreview);followupEmailStatus(data.note,!data.ai);}
 finally{button.disabled=false;button.textContent='Write with AI';}
});
$('followup-copy').onclick=()=>perform(async()=>{await copyText($('followup-subject').value+'\n\n'+$('followup-body').value);toast('Copied the subject and text');});
$('followup-connect').onclick=()=>perform(async()=>{const result=await api('/api/calendar/connect',{capability:'gmail_compose'});$('followup-auth-link').href=result.authorization_url;$('followup-auth-link').hidden=false;
 followupEmailStatus('Approve Gmail drafts in your browser. Then close this window and open '+(followupEmailMode==='meeting'?'Email meeting':'Follow-up email')+' again; your text here is not kept.');});
$('followup-save').onclick=()=>perform(async()=>{
 const to=followupEmailRecipients();if(!to.length)throw new Error('Choose at least one recipient');
 const button=$('followup-save');button.disabled=true;
 try{const result=followupEmailMode==='meeting'?await api('/api/meeting-email/draft',{meeting_id:followupEmailMeeting,self_person_id:managerSelf||null,to,subject:$('followup-subject').value,body:$('followup-body').value}):await api('/api/followup-email/draft',{meeting_id:followupEmailMeeting,to,subject:$('followup-subject').value,body:$('followup-body').value});
  editorDirty.clear('dialog:followup-dialog');button.textContent='Update Gmail draft';
  const box=$('followup-result'),link=el('a','','Open the draft in Gmail');link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';
  box.replaceChildren(document.createTextNode('Draft saved in Gmail for '+AtlantaUX.count(to.length,'recipient')+'. Check it and send it from Gmail. '),link);box.hidden=false;box.scrollIntoView({block:'nearest'});}
 finally{button.disabled=false;}
});
// A confirmed AgentMail send or a saved Gmail draft marks the task.
function emailMark(item){
 // A light list row carries the last sent email; the editor's full item still has the history to scan.
 const sent=item.email_sent!==undefined?item.email_sent:(item.history||[]).findLast(event=>event.event==='email_sent'&&event.email);
 const draft=item.email_draft;if(!sent&&!draft)return null;
 const mark=el('span','email-mark task-link-icon');
 const recipients=(sent?.email||draft||{}).to||[];
 mark.title=(sent?'Email sent from Atlanta · '+dateTime(sent.at):'Email draft saved in Gmail · '+dateTime(draft.saved_at))+(recipients.length?' · to '+recipients.join(', '):'');
 mark.setAttribute('aria-label',mark.title);mark.append(icon('mail'));return mark;
}
let taskEmailItems=[],taskEmailMeeting=null,taskEmailAgentInbox='';
function taskEmailStatus(text,warning=false){const box=$('task-email-status');box.textContent=text||'';box.hidden=!text;box.classList.toggle('warning',warning);}
function taskEmailRecipients(){const chosen=[...$('task-email-people').querySelectorAll('input:checked')].map(input=>input.value);
 const extra=$('task-email-extra').value.split(/[,;\s]+/).map(v=>v.trim()).filter(Boolean);return [...new Set([...chosen,...extra].map(v=>v.toLowerCase()))];}
function renderTaskEmailChoices(data){
 const list=$('task-email-selected'),apply=$('task-email-apply-selection'),save=$('task-email-save'),selected=new Set(data.tasks.map(t=>t.id)),initial=new Set(selected);
 const send=$('task-email-agentmail-send');
 list.replaceChildren();apply.hidden=true;save.disabled=false;send.disabled=false;
 const originalSubject=data.subject,originalBody=$('task-email-body').value,checks=[];
 const available=data.available_tasks||data.tasks,roots=available.filter(t=>!t.parent_task_id||!available.some(p=>p.id===t.parent_task_id)),ordered=roots.flatMap(t=>[t,...available.filter(c=>c.parent_task_id===t.id)]);
 const changed=()=>selected.size!==initial.size||[...selected].some(id=>!initial.has(id));
 for(const task of ordered){const label=el('label','checkbox email-task-choice'+(task.parent_task_id?' email-task-child':'')),check=el('input');check.type='checkbox';check.checked=selected.has(task.id);check.value=task.id;
  check.onchange=()=>{if(check.checked){if(selected.size>=100){check.checked=false;toast('Select up to 100 tasks');return;}selected.add(task.id);}else selected.delete(task.id);apply.hidden=!changed();apply.disabled=!selected.size;save.disabled=send.disabled=changed();$('task-email-copy').disabled=changed();};
  label.append(check,el('span','',(task.parent_task_id?'↳ ':'')+task.text));list.append(label);checks.push(check);}
 if(ordered.length>1){const all=btn('quiet small-action','Select / clear all tasks');all.onclick=()=>{const clear=checks.every(check=>check.checked);selected.clear();checks.forEach((check,index)=>{check.checked=!clear&&index<100;if(check.checked)selected.add(check.value);});apply.hidden=!changed();apply.disabled=!selected.size;save.disabled=send.disabled=changed();$('task-email-copy').disabled=changed();};list.prepend(all);}
 apply.onclick=()=>perform(()=>withDialogAction($('task-email-dialog'),async()=>{
  if(!selected.size)return;
  if(($('task-email-body').value!==originalBody||$('task-email-subject').value!==originalSubject)&&!(await ask('Rebuild the letter for this selection? Your edits to the subject and text will be replaced.',{ok:'Rebuild letter',cancel:'Keep editing'})))return;
  const to=taskEmailRecipients(),fresh=await api('/api/task-email/prepare',{item_ids:[...selected],meeting_id:taskEmailMeeting,group_by_project:!!data.workloadScope});
  taskEmailItems=[...selected];renderTaskEmail(data.workloadScope?scopeWorkloadEmail(fresh,data.workloadScope):fresh);
  for(const check of $('task-email-people').querySelectorAll('input'))check.checked=to.includes(check.value.toLowerCase());
  const known=new Set(fresh.recipients.map(p=>p.email.toLowerCase()));$('task-email-extra').value=to.filter(email=>!known.has(email)).join(', ');$('task-email-people').onchange?.();
  $('task-email-copy').disabled=false;editorDirty.set('dialog:task-email-dialog',true);
 }));
 $('task-email-selection-label').textContent=data.tasks.length+(data.tasks.length===1?' task included':' tasks included')+' · choose main tasks and subtasks';
}

function renderTaskEmail(data){
 const people=$('task-email-people');people.replaceChildren();
 if(!data.recipients.length)people.append(emptyNote('No people with an email address yet.'));
 // The current people on the tasks are preselected, one address each. An older Gmail draft can have other
 // recipients (a new owner, a removed person); the person chooses them on purpose, for every channel (2026-11-25).
 const drafted=(data.draft?.to||[]).map(v=>v.toLowerCase()),suggested=data.recipients.filter(row=>row.suggested).map(row=>row.email.toLowerCase());
 for(const row of data.recipients){const label=el('label','checkbox followup-person'),check=el('input');check.type='checkbox';check.value=row.email;check.checked=!!row.suggested;
  label.append(check,el('span','',row.name),el('span','hint',row.email+(row.involved?' · on this task':'')));people.append(label);}
 $('task-email-extra').value='';
 if(drafted.length&&(drafted.length!==suggested.length||drafted.some(email=>!suggested.includes(email)))){
  const note=el('p','hint task-email-draft-recipients','The Gmail draft goes to '+drafted.join(', ')+(data.workloadScope?'. Check the selected recipient before updating it.':'. The current people on the task are selected.')),use=btn('quiet small-action','Use the draft recipients');
  use.onclick=()=>{for(const check of people.querySelectorAll('input'))check.checked=drafted.includes(check.value.toLowerCase());$('task-email-extra').value=drafted.filter(email=>!data.recipients.some(row=>row.email.toLowerCase()===email)).join(', ');people.onchange?.();editorDirty.set('dialog:task-email-dialog',true);};
  note.append(' ',use);people.prepend(note);
 }
 $('task-email-subject').value=data.subject;$('task-email-body').value=data.body;bindLetterGreeting('task-email',data.recipients,taskEmailRecipients,renderTaskEmailPreview);
 renderTaskEmailChoices(data);$('task-email-copy').disabled=false;
 $('task-email-title').textContent=data.tasks.length>1?'Send '+data.tasks.length+' tasks in one email':'Send the task by email';
 const drafts=data.gmail.drafts;$('task-email-connect').hidden=drafts;$('task-email-save').hidden=!drafts;
 $('task-email-save').textContent=data.draft?'Update Gmail draft':'Save Gmail draft';
 const sender=$('task-email-agentmail-from');
 sender.textContent='Atlanta sender: '+taskEmailAgentInbox;sender.hidden=!taskEmailAgentInbox;
 $('task-email-agentmail-send').hidden=!taskEmailAgentInbox;
 taskEmailStatus(drafts?(data.draft?(data.tasks.length>1?'These tasks already share':'This task already has')+' a Gmail draft from '+dateTime(data.draft.saved_at)+'. Saving updates it. If you sent it, saving makes a new draft.':''):'Gmail drafts require the Google permission to compose drafts.');
 $('task-email-result').hidden=true;$('task-email-auth-link').hidden=true;
}
async function openTaskEmail(ids,meetingId=null,scope=null){
 ids=Array.isArray(ids)?ids:[ids];if(!(await leaveEdits()))return;
 const [data,agentmail]=await Promise.all([api('/api/task-email/prepare',{item_ids:ids,meeting_id:meetingId,group_by_project:!!scope}),api('/api/agentmail').catch(()=>null)]);
 taskEmailItems=ids;taskEmailMeeting=meetingId;taskEmailAgentInbox=agentmail?.inbox||'';
 renderTaskEmail(scope?scopeWorkloadEmail(data,scope):data);editorDirty.clear('dialog:task-email-dialog');$('task-email-dialog').showModal();$('task-email-subject').focus();
}
function renderTaskEmailPreview(){
 renderLetterPreview($('task-email-preview'),$('task-email-body').value);
}
$('task-email-body').oninput=renderTaskEmailPreview;
$('meeting-email-close').onclick=()=>$('meeting-email-dialog').close();
$('meeting-email-cancel').onclick=()=>$('meeting-email-dialog').close();
$('task-hierarchy-close').onclick=()=>$('task-hierarchy-dialog').close();
$('task-hierarchy-cancel').onclick=()=>$('task-hierarchy-dialog').close();
$('task-email-close').onclick=()=>$('task-email-dialog').close();
$('task-email-copy').onclick=()=>perform(async()=>{await copyText($('task-email-subject').value+'\n\n'+$('task-email-body').value);toast('Copied the subject and text');});
$('task-email-connect').onclick=()=>perform(async()=>{const result=await api('/api/calendar/connect',{capability:'gmail_compose'});$('task-email-auth-link').href=result.authorization_url;$('task-email-auth-link').hidden=false;
 taskEmailStatus('Approve Gmail drafts in your browser. Then close this window and choose Send by email again; your text here is not kept.');});
$('task-email-agentmail-send').onclick=()=>perform(()=>withDialogAction($('task-email-dialog'),async()=>{
 const to=taskEmailRecipients();if(!to.length)throw new Error('Choose at least one recipient');
 const letter={item_ids:taskEmailItems,inbox:taskEmailAgentInbox,to,subject:$('task-email-subject').value,body:$('task-email-body').value};
 if(!(await ask('Send from '+letter.inbox+' to '+to.join(', ')+'?\n\n'+letter.subject,{ok:'Send email',cancel:'Keep editing'})))return;
 const result=await api('/api/task-email/send-agentmail',letter);
 editorDirty.clear('dialog:task-email-dialog');$('task-email-dialog').close();
 toast(result.mark_warning||'AgentMail accepted the email for '+result.to.join(', '));
 await refreshAfterItemChange();
}));
$('task-email-save').onclick=()=>perform(async()=>{
 const to=taskEmailRecipients();if(!to.length)throw new Error('Choose at least one recipient');
 const button=$('task-email-save');button.disabled=true;
 try{const result=await api('/api/task-email/draft',{item_ids:taskEmailItems,to,subject:$('task-email-subject').value,body:$('task-email-body').value});
  editorDirty.clear('dialog:task-email-dialog');button.textContent='Update Gmail draft';
  const box=$('task-email-result'),link=el('a','','Open the draft in Gmail');link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';
  box.replaceChildren(document.createTextNode('Draft '+(result.updated?'updated':'saved')+' in Gmail for '+AtlantaUX.count(to.length,'recipient')+'. '+(taskEmailItems.length>1?'Each of the '+taskEmailItems.length+' tasks shows':'The task shows')+' an envelope and has a new history entry. Check the draft and send it from Gmail. '),link);box.hidden=false;box.scrollIntoView({block:'nearest'});
  await refreshAfterItemChange();}
 finally{button.disabled=false;}
});
const dialogPolicies={
 'manual-task-dialog':{dismiss:()=>$('manual-task-dialog').close()},
 'excerpt-dialog':{close:'excerpt-cancel',form:'excerpt-form'},
 'person-dialog':{close:'person-close',cancel:'person-cancel',form:'person-form',actions:['person-delete']},
 'team-dialog':{close:'team-close',cancel:'team-cancel',form:'team-form'},
 'team-context-dialog':{close:'team-context-close',cancel:'team-context-cancel'},
 'team-review-dialog':{close:'team-review-close',cancel:'team-review-cancel',form:'team-review-form'},
 // The approval box is not an edit: closing the AI preview never asks to discard it.
 'team-ai-dialog':{close:'team-ai-close',cancel:'team-ai-cancel',form:'team-ai-form',transient:true},
 'team-github-dialog':{close:'team-github-close',cancel:'team-github-cancel',form:'team-github-form',transient:true},
 'template-dialog':{close:'template-close',cancel:'template-cancel',form:'template-form',actions:['template-delete']},
 'github-link-dialog':{close:'github-link-close',cancel:'github-link-cancel',form:'github-link-form'},
 'scope-dialog':{close:'scope-close',cancel:'scope-cancel',form:'scope-form'},
 'channel-person-dialog':{close:'channel-person-cancel',actions:['channel-person-confirm'],otherClose:['channel-person-new']},
 'review-dialog':{close:'review-close',cancel:'review-cancel',actions:['review-apply','review-discard']},
 'settings-dialog':{close:'settings-close',cancel:'settings-cancel',form:'settings-form',actions:['type-prompt-save','type-prompt-reset'],custom:true},
 'github-draft-dialog':{close:'github-draft-close',cancel:'github-draft-cancel',actions:['github-publish-preview'],custom:true},
 'task-panel':{custom:true},
 'reprocess-dialog':{close:'reprocess-close',actions:['reprocess-run'],transient:true},
 'viewer-dialog':{close:'viewer-close',transient:true},
 'shortcuts-dialog':{close:'shortcuts-close',transient:true},
 'jump-dialog':{close:'jump-close',transient:true},
 'conversation-reader':{close:'conversation-reader-close',transient:true},
 'draft-review-dialog':{close:'draft-review-cancel',transient:true},
 'followup-dialog':{close:'followup-close',cancel:'followup-cancel'},
 'task-titles-dialog':{close:'task-titles-close',cancel:'task-titles-cancel'},
 'task-email-dialog':{close:'task-email-close',cancel:'task-email-cancel'},
 'meeting-email-dialog':{close:'meeting-email-close',cancel:'meeting-email-cancel',transient:true},
 'task-hierarchy-dialog':{close:'task-hierarchy-close',cancel:'task-hierarchy-cancel'},
 'ask-dialog':{transient:true},// A typed project name is an edit: Cancel and Escape ask before they discard it.
 'project-dialog':{cancel:'project-cancel',dismiss:()=>$('project-dialog').close()},
 'add-existing-dialog':{close:'add-existing-close',cancel:'add-existing-cancel'},
 'pick-item-dialog':{close:'pick-item-close',cancel:'pick-item-cancel',transient:true},
 'notes-project-dialog':{cancel:'notes-project-cancel',transient:true}
};
// The values before the first edit. pointerdown and keydown come before the change they cause.
const dialogBaselines=new WeakMap();
function dialogValues(dialog){return JSON.stringify([...dialog.querySelectorAll('input:not([type=file]):not([type=button]):not([type=submit]),select,textarea')].map(f=>f.type==='checkbox'||f.type==='radio'?f.checked:f.value));}
function rememberDialog(event){const dialog=event.target.closest?.('dialog');if(dialog?.open&&!dialogBaselines.has(dialog))dialogBaselines.set(dialog,dialogValues(dialog));}
for(const type of ['pointerdown','keydown','focusin'])document.addEventListener(type,rememberDialog,true);
// A change that is typed and then undone again is no change.
function dialogChanged(dialog){return editorDirty.keys().includes('dialog:'+dialog.id)&&(!dialogBaselines.has(dialog)||dialogValues(dialog)!==dialogBaselines.get(dialog));}
function markDialogDirty(event){
 const dialog=event.target.closest?.('dialog');if(!dialog)return;
 const policy=dialogPolicies[dialog.id];
 if(policy?.transient||dialog.id==='task-panel')return;
 // Parent editors do not own changes made in a nested dialog.
 editorDirty.set('dialog:'+dialog.id,true);
}
async function requestDialogClose(dialog,close){
 if(!dialog.open)return true;
 if(dialogJobs.has(dialog)){toast('Wait for the current operation to finish');return false;}
 if(dialogClosings.has(dialog))return dialogClosings.get(dialog);
 const pending=(async()=>{
  const policy=dialogPolicies[dialog.id]||{};
  if(!policy.custom&&!policy.transient&&dialogChanged(dialog)&&
     !(await ask('Discard unsaved changes in this editor?',{ok:'Discard',cancel:'Keep editing'})))return false;
  await close();return !dialog.open;
 })();
 dialogClosings.set(dialog,pending);
 try{return await pending;}finally{dialogClosings.delete(dialog);}
}
function protectDialogAction(dialog,button){
 const action=button.onclick;if(!action||action.dialogGuard)return;
 const guarded=event=>perform(()=>withDialogAction(dialog,()=>action(event)));guarded.dialogGuard=true;button.onclick=guarded;
}
async function withDialogAction(dialog,action){
 if(dialogJobs.has(dialog))return;
 dialogJobs.add(dialog);editorDirty.set('dialog-save:'+dialog.id,true);
 const inert=dialog.inert,focus=document.activeElement;
 dialog.inert=true;dialog.setAttribute('aria-busy','true');
 // The activity status names the action above the dialog; a text here only pushed the dialog's buttons down.
 editorHeartbeat();
 try{return await action();}
 finally{dialog.inert=inert;dialog.removeAttribute('aria-busy');dialogJobs.delete(dialog);editorDirty.clear('dialog-save:'+dialog.id);editorHeartbeat();if(dialog.open&&focus?.isConnected)focus.focus();}
}
// Every dialog keeps its title and its button bar in view; only the content between them scrolls.
// Settings has its own fixed layout. A status or an error that changes out of view scrolls into view.
const DIALOG_HEAD='.card-heading,h2,h3,.dialog-dismiss-row,.task-panel-head',DIALOG_FOOT='.review-footer,.editor-actions,.task-card-footer';
function dialogParts(dialog){
 // The date calendar opens inside a dialog; it is neither its content nor its title or buttons.
 const visible=e=>e.getClientRects().length>0&&!e.classList.contains('date-popup');
 const top=[...dialog.children].filter(visible);
 const root=top.length===1&&top[0].children.length?top[0]:dialog;
 const kids=[...root.children].filter(visible);
 const head=kids[0]?.matches(DIALOG_HEAD)?kids[0]:null,last=kids[kids.length-1];
 return {head,foot:last&&last!==head&&last.matches(DIALOG_FOOT)?last:null};
}
function frameDialog(dialog){
 if(dialog.id==='settings-dialog'||!dialog.open)return;
 const {head,foot}=dialogParts(dialog);
 for(const node of dialog.querySelectorAll('.dialog-head,.dialog-foot'))if(node!==head&&node!==foot)node.classList.remove('dialog-head','dialog-foot');
 head?.classList.add('dialog-head');foot?.classList.add('dialog-foot');
 dialog.classList.toggle('dialog-scrolls',dialog.scrollHeight>dialog.clientHeight+1);
}
function revealInDialog(dialog,node){
 if(!node.isConnected||!node.getClientRects().length||!node.textContent.trim())return;
 if(dialog.id==='settings-dialog'&&node.getAttribute('role')!=='alert')return;
 const view=dialog.getBoundingClientRect(),head=dialog.querySelector('.dialog-head'),foot=dialog.querySelector('.dialog-foot'),box=node.getBoundingClientRect();
 const top=head?head.getBoundingClientRect().bottom:view.top,bottom=foot?foot.getBoundingClientRect().top:view.bottom;
 if(box.top<top)dialog.scrollTop-=top-box.top+8;else if(box.bottom>bottom)dialog.scrollTop+=Math.min(box.bottom-bottom,box.top-top)+8;
}
// Test contexts load this code without a DOM.
if(typeof MutationObserver==='function'&&typeof document.querySelectorAll==='function')for(const dialog of document.querySelectorAll('dialog')){
 let queued=false;const changed=new Set();
 new MutationObserver(records=>{
  if(dialog.open&&records.some(r=>r.target===dialog&&r.attributeName==='open'))raiseActivity();
  for(const record of records){const node=record.target.nodeType===1?record.target:record.target.parentElement;const message=node?.closest('[role=status],[role=alert]');if(message&&dialog.contains(message))changed.add(message);}
  if(queued)return;queued=true;
  requestAnimationFrame(()=>{queued=false;frameDialog(dialog);if(dialog.open)for(const message of changed)revealInDialog(dialog,message);changed.clear();});
 }).observe(dialog,{attributes:true,attributeFilter:['open','hidden'],childList:true,subtree:true,characterData:true});
}
if(typeof window!=='undefined'&&typeof document.querySelectorAll==='function')window.addEventListener('resize',()=>{for(const dialog of document.querySelectorAll('dialog[open]'))frameDialog(dialog);renderRecordingBar();});
document.addEventListener('input',markDialogDirty);document.addEventListener('change',markDialogDirty);
document.addEventListener('close',event=>{if(event.target.tagName==='DIALOG'){editorDirty.clear('dialog:'+event.target.id);dialogBaselines.delete(event.target);}},true);
document.addEventListener('cancel',event=>{
 const dialog=event.target,policy=dialogPolicies[dialog.id];if(!policy)return;
 if(dialogJobs.has(dialog)){event.preventDefault();event.stopImmediatePropagation();toast('Wait for the current operation to finish');return;}
 if(['manual-task-dialog','task-panel','ask-dialog'].includes(dialog.id))return;
 event.preventDefault();event.stopImmediatePropagation();
 perform(()=>requestDialogClose(dialog,policy.dismiss));
},true);
// Expose only safe runtime metadata for support, never tokens or conversation text.
$('copy-diagnostics').onclick=()=>perform(async()=>{const info={desktop:!!state?.desktop_mode,view,active_recording:!!state?.active,connection:$('connection').textContent,transcription:state?.settings?.transcription,notes_provider:state?.settings?.summarizer,version:versionText(await api('/api/version')),ui_version:'ux-flow-2'};await navigator.clipboard.writeText(JSON.stringify(info,null,2));toast('Safe diagnostics copied');});

$('metadata-recover').onclick=()=>openSettings(Object.keys(state.storage_errors||{}).length?'backup':undefined);


// From New meeting the import keeps the choices of that form; from Before the daily it gets the daily; else it starts empty.
async function openImport(scope=null){
 const chosen=scope||(view==='setup'?{project:$('record-project').value,series:$('record-series').value,type:$('record-type').value}:{project:'',series:'',type:'general'});
 if(!(await leaveEdits()))return;selected=null;fillImportScope(chosen);show('importing');renderLibrary();
}
$('open-import').onclick=()=>perform(()=>openImport());
$('library-new').onclick=()=>$('new-meeting').click();
$('library-import').onclick=()=>perform(()=>openImport());
$('library-sources').onclick=()=>{$('conversation-source').value='all';perform(loadConversations);};

for(const button of document.querySelectorAll('[data-project-section]'))button.onclick=()=>perform(async()=>{if(!(await leaveEdits()))return;workspaceSection=button.dataset.projectSection;$('workspace-more').open=false;renderWorkspace();syncRoute(true);});
$('edit-transcript').onclick=()=>perform(async()=>{if(transcriptEditing&&dirtyTranscript){if(!(await ask('Discard the unsaved transcript corrections?',{ok:'Discard corrections',cancel:'Keep editing'})))return;detail.transcript=structuredClone(transcriptBaseline);dirtyTranscript=false;}transcriptEditing=!transcriptEditing;renderTranscript(detail,['starting','recording','paused','stopping','processing'].includes(detail.status));$('timestamp-note').hidden=!transcriptEditing;});
let excerptSelection=null,excerptSelectionTimer=null;
function selectedTranscriptRange(){
 const selection=window.getSelection();if(view!=='detail'||transcriptEditing||!selection?.rangeCount||selection.isCollapsed||!selection.toString().trim())return null;
 const range=selection.getRangeAt(0),root=$('transcript');if(!root.contains(range.commonAncestorContainer))return null;
 const indices=[...root.querySelectorAll('[data-segment-index]')].filter(node=>range.intersectsNode(node)).map(node=>Number(node.dataset.segmentIndex));
 return indices.length?{first:Math.min(...indices),last:Math.max(...indices)}:null;
}
// Projects of single notes lines (2026-12-20): chips with ×, and ＋ with the projects that take this meeting. A change saves
// at once and offers Undo; it changes no task and not the project of the meeting.
function noteProjectPicker(field,index){
 const key=field+':'+index,own=detail.note_projects?.[key]||[],picker=projectPicker(own,{purpose:'meeting',day:detail.started_at||detail.created,tools:false,label:'＋'});picker.classList?.add('note-projects');
 picker.onchange=()=>perform(async()=>{const next=picker.ids();await saveNoteProjects(field,index,next);undoToast(next.length?'Projects of the line: '+next.map(id=>projectShort(projectList().find(p=>p.id===id))).join(', '):'The line has no project',()=>perform(()=>saveNoteProjects(field,index,own)));});
 return picker;
}
async function saveNoteProjects(field,index,ids){
 const result=await api('/api/meetings/'+detail.id+'/note-projects',{revision:detail.minutes_revision,projects_revision:detail.note_projects_revision,choices:[{field,index,project_ids:ids}]});
 detail.note_projects=result.note_projects;detail.note_projects_revision=result.note_projects_revision;lastFingerprint='';renderDetail();
}
// A passage of the saved notes (2026-12-20): the lines that the selection covers and its words.
let notesSelection=null;
function selectedNotesPassage(){
 const selection=window.getSelection();if(view!=='detail'||notesEditing||!selection?.rangeCount||selection.isCollapsed)return null;
 const words=selection.toString().trim();if(!words)return null;
 const range=selection.getRangeAt(0),root=['summary','notes','outcomes'].map(id=>$(id)).find(node=>node&&!node.closest('[hidden]')&&node.contains(range.commonAncestorContainer));if(!root)return null;
 const lines=[...root.querySelectorAll('.note-item[data-note-field]')].filter(node=>range.intersectsNode(node)).map(node=>({field:node.dataset.noteField,index:Number(node.dataset.noteIndex)}));
 return lines.length?{lines:lines.slice(0,50),quote:words.slice(0,2000)}:null;
}
// The selection toolbar (2026-12-20): Create task, Link to existing task and Add to project beside the selected text. The same
// three buttons stand in the panel header for the keyboard.
function placeSelectionToolbar(){
 const bar=$('selection-toolbar'),selection=window.getSelection(),show=!!(excerptSelection||notesSelection)&&selection?.rangeCount;
 for(const group of document.querySelectorAll('.selection-actions'))group.hidden=!notesSelection||!group.closest('.card')?.contains(selection.getRangeAt(0).commonAncestorContainer);
 bar.hidden=!show;if(!show)return;
 const rect=selection.getRangeAt(0).getBoundingClientRect();bar.style.top=Math.min(innerHeight-48,Math.max(8,rect.bottom+8))+'px';bar.style.left=Math.max(8,Math.min(innerWidth-bar.offsetWidth-8,rect.left))+'px';
}
document.addEventListener('selectionchange',()=>{clearTimeout(excerptSelectionTimer);excerptSelectionTimer=setTimeout(()=>{if($('excerpt-dialog').open||$('notes-project-dialog').open)return;excerptSelection=selectedTranscriptRange();notesSelection=excerptSelection?null:selectedNotesPassage();$('save-excerpt').hidden=$('task-from-selection').hidden=$('link-from-selection').hidden=!excerptSelection;placeSelectionToolbar();},100);});
async function runSelectionAction(act,button){
 if(act==='ask')return askAboutSelection();
 if(excerptSelection){({create:$('task-from-selection'),link:$('link-from-selection'),project:$('save-excerpt')})[act].click();return;}
 const passage=notesSelection;if(!passage||!detail?.minutes_revision)return;$('selection-toolbar').hidden=true;
 const source={provider:'notes',id:detail.id,revision:detail.minutes_revision,lines:passage.lines,quote:passage.quote};
 if(act==='project')return openNotesProject(passage);
 await suggestTask(button,act==='link'?{...source,link_only:true}:source);
}
for(const button of document.querySelectorAll('[data-selection-act]')){button.addEventListener('mousedown',event=>event.preventDefault());button.onclick=()=>perform(()=>runSelectionAction(button.dataset.selectionAct,button));}
// Add to project from the notes: the passage becomes project evidence in Conversations, with its notes version.
function openNotesProject(passage){
 const dialog=$('notes-project-dialog'),choices=conversationProjectChoices(projectTakes(projectList().find(p=>p.id===detail.project_id),'work')?[detail.project_id]:[]);
 $('notes-project-quote').textContent=passage.quote;$('notes-project-choices').replaceChildren(choices.box);$('notes-project-error').hidden=true;
 $('notes-project-cancel').onclick=()=>dialog.close();
 $('notes-project-ok').onclick=()=>perform(async()=>{const ids=choices.value();if(!ids.length){$('notes-project-error').textContent='Choose at least one project';$('notes-project-error').hidden=false;return;}
  await api('/api/conversations/attach',{provider:'notes',meeting_id:detail.id,revision:detail.minutes_revision,lines:passage.lines,quote:passage.quote,project_ids:ids});dialog.close();toast('Added to '+ids.map(id=>projectShort(projectList().find(p=>p.id===id))).join(', '));});
 dialog.showModal();
}
// The three actions on a selection (2026-12-20): Create task, Link to existing task and Add to project, the same words everywhere.
$('task-from-selection').onclick=()=>perform(async()=>{const range=excerptSelection;if(!range)return;await suggestTask($('task-from-selection'),{provider:'meeting',id:detail.id,revision:detail.transcript_revision,...range});});
$('link-from-selection').onclick=()=>perform(async()=>{const range=excerptSelection;if(!range)return;await suggestTask($('link-from-selection'),{provider:'meeting',id:detail.id,revision:detail.transcript_revision,...range,link_only:true});});
for(const button of document.querySelectorAll('.sidebar>button,.primary-navigation a,.sidebar footer button')){
 button.setAttribute('aria-label',button.id==='open-tasks'?'My Work':button.textContent.replace(/↗/g,'').trim());button.title=button.getAttribute('aria-label');
 for(const node of [...button.childNodes])if(node.nodeType===3&&node.textContent.trim()){const label=el('span','nav-label',node.textContent);node.replaceWith(label);}
}
for(const link of document.querySelectorAll('.primary-navigation a')){const navigate=link.onclick;link.onclick=event=>{if(event&&(event.button>0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey))return;event?.preventDefault();if(event&&link.id==='open-tasks'&&SOURCE_TABS.includes(workTab))workTab=stored('last-work-tab')||'task';return navigate();};}
$('header-import').onclick=()=>perform(openImport);
// Slim rail (2026-12-18): the person folds the sidebar to its icons at any width, and the choice stays on this Mac.
// Below 1000px the sidebar is a rail anyway, so the button hides there.
function applyRail(collapsed){
 document.body.classList.toggle('rail-collapsed',collapsed);
 const button=$('rail-toggle'),label=collapsed?'Expand sidebar':'Collapse sidebar';
 button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',label);button.title=label+' (⌘\\)';
 const text=button.querySelector('.nav-label');if(text)text.textContent=label;
}
function toggleRail(){const collapsed=!document.body.classList.contains('rail-collapsed');store('rail-collapsed',collapsed?'1':'');applyRail(collapsed);}
$('rail-toggle').onclick=toggleRail;applyRail(stored('rail-collapsed')==='1');
// Jump to (2026-12-18): ⌘K opens one list of the views, actions, projects, people, meetings and tasks that are already on
// this Mac. It sends no AI request; the last row hands the words to Search & ask, which searches the transcripts.
let jumpEntries=[],jumpRows=[],jumpActive=0;
function jumpSources(){
 const go=(title,id)=>({group:'Go to',title,always:true,run:()=>$(id).onclick()});
 const act=(title,run)=>({group:'Actions',title,always:true,run});
 const projects=new Map(projectList().map(p=>[p.id,p.name]));
 const openProject=id=>{const select=$('workspace-project');if(![...select.options].some(o=>o.value===id))select.append(option(id,id));select.value=id;workspaceSection='overview';workspaceWorkKind='';return $('open-projects').onclick();};
 return [
  go('Today','open-today'),{...go('My Work','open-tasks'),run:()=>{if(SOURCE_TABS.includes(workTab))workTab=stored('last-work-tab')||'task';return $('open-tasks').onclick();}},go('Projects','open-projects'),go('Team','open-team'),go('Library','open-conversations'),go('Calendar','open-calendar'),go('Prepare me','open-prepare'),go('Search & ask','open-find'),go('Gmail','open-gmail'),go('Google Chat','open-chat'),go('GitHub','open-github'),go('AgentMail','open-agentmail'),
  act('New meeting',()=>$('new-meeting').onclick()),act('New task',()=>openManualTask()),act('Weekly review',()=>openWeekly('')),act('Settings',()=>openSettings()),act('Keyboard shortcuts',()=>openShortcuts()),
  ...projectList().map(p=>({group:'Projects',title:p.name,detail:(p.short_code?p.short_code+' · ':'')+(projectStageOf(p)==='active'?'Project':STAGE_LABEL[projectStageOf(p)]),run:()=>openProject(p.id)})),
  ...(state?.people||[]).map(p=>({group:'People',title:p.name,detail:'Person',run:()=>openTeamPerson(p.id)})),
  ...(state?.meetings||[]).map(m=>({group:'Meetings',title:m.title,detail:[date(m.created),projects.get(m.project_id)].filter(Boolean).join(' · '),run:()=>openMeeting(m.id)})),
  ...(itemsData?.items||[]).filter(i=>i.kind==='task'&&!i.dismissed&&i.acceptance_state!=='proposed'&&AtlantaTasks.isOpen(i)).map(i=>({group:'Tasks',title:i.text,detail:[AtlantaTasks.STATES[AtlantaTasks.workflow(i)],...(i.effective_project_ids||[]).map(id=>projects.get(id))].filter(Boolean).join(' · '),run:()=>openTaskPanel(i.id)})),
  ...(itemsData?.items||[]).filter(i=>i.kind==='question'&&questionOpen(i)&&!i.dismissed).map(i=>({group:'Questions',title:i.text,detail:[QUESTION_STATES[i.status]+' question',...(i.effective_project_ids||[]).map(id=>projects.get(id))].filter(Boolean).join(' · '),run:()=>openQuestionPanel(i.id)})),
 ];
}
function renderJump(){
 const query=$('jump-query').value.trim(),box=$('jump-results');
 jumpRows=AtlantaUX.jumpMatches(jumpEntries,query);
 if(query)jumpRows.push({group:'Search',title:'Search everything for “'+query+'”',detail:'Search & ask',run:()=>openFind(query)});
 jumpActive=Math.min(jumpActive,Math.max(0,jumpRows.length-1));box.replaceChildren();let group='';
 jumpRows.forEach((row,index)=>{
  if(row.group!==group){group=row.group;box.append(el('div','jump-group',group));}
  // A group of buttons, as in the source lists (#300): the field keeps the focus, the arrow keys mark a row, and the
  // marked row says so with aria-current.
  const item=btn('jump-option'+(index===jumpActive?' active':''),'',()=>runJump(index));item.tabIndex=-1;if(index===jumpActive)item.setAttribute('aria-current','true');
  item.append(el('span','jump-title',row.title));if(row.detail)item.append(el('span','jump-detail',row.detail));
  item.onpointerdown=event=>event.preventDefault();box.append(item);
 });
 if(!jumpRows.length)box.append(emptyNote('Type to find a view, project, person, meeting or task.'));
 $('jump-count').textContent=query?AtlantaUX.count(jumpRows.length,'result'):'';
 box.querySelector('.jump-option.active')?.scrollIntoView?.({block:'nearest'});
}
function runJump(index){const row=jumpRows[index];if(!row)return;$('jump-dialog').close();perform(row.run);}
async function openJump(){
 const dialog=$('jump-dialog');if(dialog.open)return;
 // Tasks come from the light list that the views share; a view that has not read it yet reads it once here.
 if(!itemsData?.items)itemsData=await api('/api/items?light=1');
 jumpEntries=jumpSources();jumpActive=0;$('jump-query').value='';renderJump();dialog.showModal();$('jump-query').focus();
}
$('jump-open').onclick=()=>perform(openJump);$('jump-close').onclick=()=>$('jump-dialog').close();
$('jump-query').oninput=()=>{jumpActive=0;renderJump();};
$('jump-query').onkeydown=event=>{
 if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(!jumpRows.length)return;jumpActive=(jumpActive+(event.key==='ArrowDown'?1:-1)+jumpRows.length)%jumpRows.length;renderJump();}
 else if(event.key==='Enter'&&!event.isComposing){event.preventDefault();runJump(jumpActive);}
};
const settingsGlyph=icon('gear');settingsGlyph.classList.add('settings-glyph');$('settings-open').prepend(settingsGlyph);


let captureInitialized=false,captureContext={},captureWantedMic=null,captureWantedFallback=null,captureMissing={},captureEdited=new Set();
function recordingSetupDraft(context={}){
 const saved=state?.capture_setup?.data||{},draft={mode:'in_person',meeting_type:'general',project_id:null,series_id:null,microphone_name:$('microphone').selectedOptions[0]?.textContent||'',fallback_microphone:'',transcription_timing:'after',...saved};
 if(Object.hasOwn(context,'project_id')&&context.project_id!==draft.project_id){draft.series_id=null;draft.meeting_type='general';}
 return {...draft,...context};
}
function applyCaptureSetup(draft,automatic){
 const assign=(id,value)=>{if(automatic&&captureEdited.has(id))return;const control=$(id);if(value&&![...control.options].some(o=>o.value===value))control.append(option('Unavailable · choose another',value));control.value=value||'';};
 captureMissing={};assign('record-project',draft.project_id);fillSeries($('record-series'),$('record-project').value,'','No series');assign('record-series',draft.series_id);assign('record-type',draft.meeting_type);
 for(const [id,value] of [['record-project',draft.project_id],['record-series',draft.series_id],['record-type',draft.meeting_type]])if(value)captureMissing[id]=value;
 if(!automatic||!captureEdited.has('microphone'))captureWantedMic=draft.microphone_name;
 if(!automatic||!captureEdited.has('mode')){const mode=document.querySelector('input[name=mode][value="'+(draft.mode==='online'?'online':'in_person')+'"]');mode.checked=true;}
 assign('transcription-timing',draft.transcription_timing);captureWantedFallback=draft.fallback_microphone;assign('fallback-microphone',draft.fallback_microphone);syncRecordPrepare();
 renderRecordMore();renderReadiness();renderCaptureSetup();
}
function renderCaptureSetup(){
 if(!state)return;const saved=state.capture_setup;$('repeat-capture').disabled=!saved?.data||!!saved.error;
 if(!captureInitialized){captureInitialized=true;if(saved?.data){applyCaptureSetup(recordingSetupDraft(),true);return;}}
 const errors=[];
 for(const [id,value] of Object.entries(captureMissing)){
  const available=id==='record-project'?projectList().some(p=>p.id===value&&projectTakes(p,'meeting')):id==='record-series'?isTeamSeries(value)||seriesOf($('record-project').value).some(p=>p.id===value):typeList().some(p=>p.id===value);
  if(!available){if(![...$(id).options].some(o=>o.value===value))$(id).append(option('Unavailable · choose another',value));$(id).value=value;errors.push(id==='record-project'?'Choose a project; the previous one is unavailable.':id==='record-series'?'Choose a series; the previous one is unavailable in this project.':'Choose a meeting type; the previous one is unavailable.');}
 }
 if(captureWantedMic){const matches=state.devices.filter(d=>d.name===captureWantedMic);if(matches.length===1)$('microphone').value=String(matches[0].id);else{if(![...$('microphone').options].some(o=>o.value==='__missing__'))$('microphone').append(option('Choose microphone · '+captureWantedMic,'__missing__'));$('microphone').value='__missing__';errors.push('Choose the microphone; the previous device is unavailable or ambiguous.');}}
 if(captureWantedFallback!==null){if(captureWantedFallback&&![...$('fallback-microphone').options].some(o=>o.value===captureWantedFallback))$('fallback-microphone').append(option('Unavailable backup · choose another',captureWantedFallback));$('fallback-microphone').value=captureWantedFallback;}
 if($('fallback-microphone').value&&!state.devices.some(d=>d.name===$('fallback-microphone').value))errors.push('Choose a valid backup microphone, or remove the backup.');
 renderReadiness();renderRecordMore();renderTranscriptionTiming();
 const note=$('capture-setup-status');note.textContent=errors.join(' ')||(saved?.error||'');note.hidden=!note.textContent;
 $('start').disabled=!!state.active||!state.devices.length||pending||!!errors.length||$('microphone').value==='__missing__';
}
$('repeat-capture').onclick=()=>{captureEdited.clear();applyCaptureSetup(recordingSetupDraft(captureContext),false);toast('Previous setup restored · review it, then Start recording');};
$('record-form').addEventListener('change',event=>{const id=event.target.id||event.target.name;captureEdited.add(id);if(id==='fallback-microphone')captureWantedFallback=null;delete captureMissing[id];if(id==='record-project'){delete captureMissing['record-series'];delete captureMissing['record-type'];}renderCaptureSetup();});
function validateImportFile(file){if(!file||(!AUDIO_FILE.test(file.name)&&!/\.(md|markdown|txt|srt)$/i.test(file.name)))throw new Error('Choose an audio file or a .md, .txt or .srt transcript');if(!file.size||file.size>(AUDIO_FILE.test(file.name)?4_000_000_000:5_000_000))throw new Error('Choose a non-empty audio file up to 4 GB or transcript up to 5 MB');}
async function approveImport(name){const settings=state.settings,cloud=settings.auto_process&&(settings.summarizer==='openai'||['openai','elevenlabs','mai'].includes(settings.transcription)||settings.transcript_correction==='openai'&&settings.transcription!=='elevenlabs');return !cloud||await ask('Import '+name+' and use the configured cloud processing? '+privacy(settings)+' The file is saved locally first. Use Recording settings to disable automatic cloud processing.',{ok:'Import & process',cancel:'Cancel'});}
const dropZone=$('import-drop-zone');
for(const event of ['dragenter','dragover'])dropZone.addEventListener(event,e=>{e.preventDefault();dropZone.classList.add('drop-active');});
dropZone.addEventListener('dragleave',()=>dropZone.classList.remove('drop-active'));
dropZone.addEventListener('drop',event=>{event.preventDefault();dropZone.classList.remove('drop-active');perform(async()=>{if(event.dataTransfer.files.length!==1)throw new Error('Drop one file at a time');const file=event.dataTransfer.files[0];validateImportFile(file);const files=new DataTransfer();files.items.add(file);$('import-file').files=files.files;$('import-button').disabled=false;$('import-drop-status').textContent='Checked '+file.name+' · saving locally…';await $('import-button').onclick();});});

// Review lives in the meeting as a tab: the transcript, notes and player stay one click away.
let reviewShownFor=null;
function syncReviewPanel(){
 if(reviewShownFor===detail.id)return;
 // Another meeting: an unsaved inline edit belonged to the previous one, which openMeeting already left.
 editorDirty.clear('meeting-review');reviewShownFor=null;$('meeting-review-body').replaceChildren();
 if(meetingTab==='review')perform(openMeetingReview);
}
// Where an item belongs and goes. Each item has its own project; nothing joins a guessed common one.
function reviewRouting(item){
 const box=el('div','review-routing'),names=ids=>ids.map(id=>projectList().find(p=>p.id===id)?.name).filter(Boolean).join(' · ');
 const project=el('select');project.setAttribute('aria-label','Project');
 project.append(option(item.project_ids===null?'Meeting project'+(item.effective_project_ids.length?' · '+names(item.effective_project_ids):' · none'):'Use the meeting project','inherit'),...projectOptions({purpose:'work',keep:item.project_ids?.length===1?item.project_ids[0]:null}));
 if(item.project_ids&&item.project_ids.length>1){const several=option('Several · '+names(item.project_ids),'several');several.disabled=true;project.append(several);}
 project.value=item.project_ids===null?'inherit':item.project_ids.length===1?item.project_ids[0]:'several';
 project.onchange=()=>perform(async()=>{
  const previous=item.project_ids,label=project.selectedOptions[0].textContent;let saved;project.disabled=true;
  try{saved=await api('/api/work/project',{id:item.id,revision:item.revision,project_ids:project.value==='inherit'?null:[project.value]});}finally{await openMeetingReview();}
  undoToast('Project: '+label,()=>perform(async()=>{try{await api('/api/work/project',{id:saved.id,revision:saved.revision,project_ids:previous,milestone_id:saved.history?.at(-1)?.changes?.milestone_id?.[0]||null});toast('Undone');}finally{await openMeetingReview();}}));});
 const projectLabel=el('label','review-route','Project');projectLabel.append(project);box.append(projectLabel);
 if(item.kind!=='task')return box;
 const destination=el('select');destination.setAttribute('aria-label','Destination');
 destination.append(option('This Mac only',''),...item.repositories.map(r=>option('GitHub · '+r,r)));
 const current=item.destination_repository;
 if(current&&!item.repositories.includes(current))destination.append(option(current+' · not in the project',current));
 destination.value=current||'';
 destination.onchange=()=>perform(async()=>{
  const label=destination.selectedOptions[0].textContent;let saved;destination.disabled=true;
  try{saved=await api('/api/items/'+item.id,{text:item.text,revision:item.revision,changes:{destination_repository:destination.value||null}});}finally{await openMeetingReview();}
  undoToast('Destination: '+label,()=>perform(async()=>{try{await api('/api/items/'+saved.id,{text:saved.text,revision:saved.revision,changes:{destination_repository:current||null}});toast('Undone');}finally{await openMeetingReview();}}));});
 const destinationLabel=el('label','review-route','Destination');destinationLabel.append(destination);box.append(destinationLabel);
 if(!item.repositories.length)box.append(el('span','hint','No repository in the project. Draft in GitHub lets you link one.'));
 {const draft=actionBtn('secondary small-action','Draft in GitHub…',()=>openDraft({kind:'item',id:item.id},'issue'));box.append(draft);}
 return box;
}
async function openMeetingReview(){
 const meetingId=detail.id,box=$('meeting-review-body');
 // An open inline edit stays; the panel refreshes after it is saved or cancelled.
 if(editorDirty.keys().includes('meeting-review'))return;
 const data=await api('/api/meeting-review',{meeting_id:meetingId});
 if(detail.id!==meetingId)return;
 reviewShownFor=meetingId;box.replaceChildren();
 if(detail.notes_consolidation)box.append(consolidationProof(detail.notes_consolidation));
 // A closed task is not asked again: it shows its state, but does not count as waiting for a review.
 const waiting=item=>['needs_review','edited'].includes(item.state)&&!item.closed,open=data.items.filter(waiting).length;
 if(data.items.length)box.append(el('h3','',open?open+' of '+data.items.length+' need your review':'All '+data.items.length+' reviewed'));
 if(data.source_changed){const notice=el('div','notice warning'),update=btn('secondary small-action','Update notes');notice.append(el('span','',AtlantaStatus.label('verification','changed')+' · update the notes before confirming.'),update);update.onclick=()=>perform(async()=>{switchTab('transcript');$('primary-action').scrollIntoView({block:'center'});});box.append(notice);}
 for(const item of data.items){
  const row=el('section','entity-card review-card'+(waiting(item)?' review-pending':'')),state=statusBadge(item.closed?{tone:'muted',label:'Closed'}:AtlantaStatus.status('review',item.state));
  const head=el('div','entity-top'),meta=el('div','entity-meta');head.append(el('p','review-text',item.text));meta.append(state,el('span','',(item.kind==='decision'?'Decision':'Task')+(item.owner?' · Owner: '+item.owner:'')));row.append(head,meta);if(item.details)meta.append(cardContext('Description','notes',[taskDescription(item.details)]));
  const routing=cardContext('Routing','gear',[reviewRouting(item)]);
  // A short quote with its moment; the full quote shows on request and plays in place.
  for(const evidence of item.evidence||[]){const proof=el('div','review-evidence'),quote=el('blockquote','',evidence.quote);quote.title='Show the whole quote';quote.onclick=()=>quote.classList?.toggle('expanded');proof.append(listenButton(meetingId,evidence.start,{label:evidence.timestamp,until:evidence.end,className:'quiet'}),quote);row.append(proof);}
  const actions=el('div','action-group review-item-actions');
  const edit=btn('secondary','Edit');
  edit.onclick=()=>{
   if(item.kind==='task')return perform(()=>openTaskPanel(item.id));
   edit.disabled=true;const form=el('div','review-inline-editor'),text=el('textarea'),owner=el('input'),save=el('button','primary','Save edit'),cancel=el('button','secondary','Cancel');
   text.value=item.text;text.setAttribute('aria-label','Task or decision text');owner.value=item.owner||'';owner.setAttribute('aria-label','Owner');
   const dirty=()=>editorDirty.set('meeting-review',true);text.oninput=owner.oninput=dirty;
   save.type=cancel.type='button';form.append(text);if(item.kind==='task')form.append(owner);const editActions=el('div','action-group editor-actions');editActions.append(cancel,save);form.append(editActions);row.append(form);
   cancel.onclick=()=>perform(async()=>{if((text.value!==item.text||owner.value!==(item.owner||''))&&!(await ask('Discard these unsaved edits?',{ok:'Discard',cancel:'Keep editing',danger:true})))return;editorDirty.clear('meeting-review');form.remove();edit.disabled=false;});form.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel.click();}};
   save.onclick=()=>perform(async()=>{save.disabled=cancel.disabled=true;try{const changes={text:text.value};if(item.kind==='task')changes.owner=owner.value;await api('/api/meeting-review',{meeting_id:meetingId,item_id:item.id,source:data.source,content:item.content,action:'edit',changes});editorDirty.clear('meeting-review');await openMeetingReview();}finally{save.disabled=cancel.disabled=false;}});
  };const showEdit=!(item.kind==='task'&&item.dismiss_blocked_reason&&item.state!=='dismissed');

  if(item.dismiss_blocked_reason&&item.state!=='dismissed'){
   const notice=el('div','notice review-confirmation-context');
   notice.append(el('p','',item.dismiss_blocked_reason==='confirmed_elsewhere'?(item.kind==='task'?'Already confirmed in another meeting. Open the task to review it. If it no longer applies, choose Cancel task.':'Already confirmed in another meeting. Review the existing item instead of skipping it as a new proposal.'):item.kind==='task'?'This task is already accepted. If it no longer applies, open the task and choose Cancel task.':'This item is already confirmed.'));
   for(const confirmation of item.confirmed_in||[])notice.append(openMeetingBtn(confirmation.title,confirmation.meeting_id));
   const open=btn('secondary',item.kind==='task'?'Open task':'Open in My Work');open.onclick=()=>perform(async()=>{if(item.kind==='task')return openTaskPanel(item.id);if(!(await leaveEdits()))return;show('tasks');lastTasks='';await loadTasks();showWorkTab(item.kind);});notice.append(compactAction(open,'external'));row.append(notice);
  }
  // One group in the same order on every card: Confirm, Edit, Skip (or Restore).
  const ordered={};
  for(const [action,label] of item.state==='dismissed'?[['restore','Restore proposal']]:[['confirm','Confirm'],['dismiss','Skip proposal']]){
   if(item.closed||item.state==='confirmed'||action==='dismiss'&&item.can_dismiss===false)continue;
   const button=btn(action==='confirm'?'primary':'secondary',label);button.disabled=data.source_changed;
   if(action==='dismiss')button.title='Hides this '+item.kind+' in My Work and in every meeting. You can undo it.';if(action==='confirm')button.title='Saves your review on this Mac. Nothing is sent.';
   button.onclick=()=>perform(async()=>{button.disabled=true;try{const result=await api('/api/meeting-review',{meeting_id:meetingId,item_id:item.id,source:data.source,content:item.content,action});await openMeetingReview();
    if(action==='dismiss'){const row=result.items.find(r=>r.id===item.id);if(row)undoToast('Proposal skipped: '+item.text,()=>perform(async()=>{await api('/api/meeting-review',{meeting_id:meetingId,item_id:item.id,source:result.source,content:row.content,action:'restore'});await openMeetingReview();toast('Undone');}));}}finally{button.disabled=false;}});ordered[action]=button;
  }
  for(const button of [ordered.confirm,showEdit?edit:null,ordered.dismiss,ordered.restore])if(button)actions.append(button);
  actions.classList.add('card-tools');if(ordered.confirm)compactAction(ordered.confirm,'verified');if(showEdit)compactAction(edit,'edit');if(ordered.dismiss)compactAction(ordered.dismiss,'close');if(ordered.restore)compactAction(ordered.restore,'restore');head.append(actions);meta.append(routing);cardLifecycle(row,item.closed?'closed':item.state==='confirmed'?'active':'proposed');box.append(row);
 }
 if(!data.items.length)box.append(el('p','hint','No linked tasks or decisions. Review the saved notes and unresolved mentions in Tasks & decisions.'));
 box.querySelector('.review-pending')?.scrollIntoView({block:'nearest'});
}

// The publication state and the next safe step. Atlanta never sends again by itself.
function renderPublication(op,repository){
 const status=$('github-publish-status'),result=op.result||{},check=result.last_check;
 const shown=AtlantaStatus.publication(op);
 const detail={verified:'in GitHub'+(result.checked_at?' · '+dateTime(result.checked_at):''),created:'GitHub check pending.',
  failed:(result.error||'GitHub refused the request.')+' Nothing was created. Your text is kept: preview again to retry.',offline:'Your text is kept: copy it, or preview again later.',
  unknown:check&&!check.matches?'A complete check at '+dateTime(check.at)+' found nothing in GitHub.':check?'GitHub has '+check.matches+' results with this operation. Open GitHub and resolve them there.':'Atlanta will not retry. Check GitHub before you try again.',
  abandoned:'You can preview again for a new attempt.',cancelled:'A newer preview replaced it.',approved:'Approve the preview to send it.'}[shown.state]||'';
 status.replaceChildren(statusBadge(shown),document.createTextNode(' '+detail+' '));
 if(result.url){const link=el('a','','Open in GitHub ');link.append(icon('external'));link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';status.append(link);}
 if(['unknown','created'].includes(op.state)){const button=btn('secondary','Check GitHub outcome');button.onclick=()=>perform(async()=>{button.disabled=true;try{renderPublication(await api('/api/github/reconcile',{id:op.id,repository}),repository);}finally{button.disabled=false;}});status.append(button);}
 if(op.state==='unknown'&&check&&!check.matches){const button=btn('secondary','Not in GitHub — allow a new attempt');button.onclick=()=>perform(async()=>{
  if(!(await ask('GitHub has no result for this publication. Allow a new attempt? A late result can still appear in GitHub; check it before you send again.',{ok:'Allow a new attempt'})))return;
  renderPublication(await api('/api/github/abandon',{id:op.id}),repository);});status.append(button);}
}
$('github-publish-preview').onclick=()=>perform(async()=>{
 const button=$('github-publish-preview');button.disabled=true;
 try{
  const repository=$('github-draft-repo').value;
  const preview=await api('/api/github/preview',{resource:draftResource,format:draftFormat,repository,title:$('github-draft-issue-title').value,body:$('github-draft-body').value,target:Number($('github-publish-target').value)||null,assignee:draftFormat==='issue'?$('github-draft-assignee').value||null:null});
  const op=preview.operation,payload=op.payload;
  if(op.state!=='approved'){renderPublication(op,repository);return;}
  const description=(payload.action==='issue'?'Create issue':'Add comment to #'+payload.target)+' in '+preview.repository+' as '+preview.account+'?'+(payload.assignees?.length?'\nAssignee: @'+payload.assignees.join(', @'):'')+(payload.labels?.length?'\nLabels: '+payload.labels.join(', '):'')+'\n\n'+payload.title+'\n\n'+payload.body;
  if(!(await ask(description,{ok:payload.action==='issue'?'Create in GitHub':'Add comment'})))return;
  renderPublication(await api('/api/github/publish',{id:op.id,repository}),repository);
 }finally{button.disabled=false;}
});

// Who took on a commitment. Only a person's choice links it; a name match or a shared name asks for one.
function followupOwner(row){
 const box=el('div','followup-owner'),link=person=>perform(async()=>{await api('/api/items/'+row.item_id,{text:row.text,revision:row.revision,changes:{owner_person_id:person}});await loadPrepare();});
 const name=row.person_name||row.owner;
 if(row.person_link==='linked'){const open=btn('quiet','✓ '+name);open.title='Open this person';open.onclick=()=>perform(()=>openPerson(row.person_id));box.append(el('span','hint','Owner:'),open);return box;}
 box.append(el('span','hint',row.owner?'Owner: '+row.owner+({name:' · matched by name, not confirmed',ambiguous:' · several people have this name'}[row.person_link]||' · not linked to a person'):'No owner'));
 if(row.person_link==='name'){const confirm=btn('quiet small-action','Confirm '+row.person_name);confirm.onclick=()=>link(row.person_id);box.append(confirm);}
 const choose=el('select');choose.setAttribute('aria-label','Link a person');choose.append(option(row.person_link==='name'?'Someone else…':'Link a person…',''),...(state.people||[]).filter(p=>p.id!==row.person_id).map(p=>option(p.name,p.id)));
 choose.onchange=()=>{if(choose.value)link(choose.value);};box.append(choose);
 return box;
}
let followupOwnerFilter='';
function renderFollowup(data){
 const follow=data.followup||{},box=$('followup-content');box.replaceChildren();
 const owners=[...new Set((follow.commitments||[]).map(row=>row.person_name||row.owner).filter(Boolean))].sort((a,b)=>a.localeCompare(b));if(followupOwnerFilter&&!owners.includes(followupOwnerFilter))followupOwnerFilter='';
 if(owners.length){const filter=el('select');filter.setAttribute('aria-label','Follow-up owner');filter.append(option('All owners',''),...owners.map(name=>option(name,name)));filter.value=followupOwnerFilter;filter.onchange=()=>{followupOwnerFilter=filter.value;renderFollowup(data);};box.append(filter);}

 $('followup-boundary').textContent=follow.anchor?'Since '+withDate(follow.anchor.title,follow.anchor.started_at||follow.anchor.created):'No previous meeting of this type — no comparison period yet.';
 for(const [key,label] of [['externally_updated','GitHub changes since last meeting'],['updated','Updated since last meeting'],['waiting','Waiting on someone or something'],['follow_up_due','Follow-up due'],['completed','Completed since last meeting'],['completed_unknown','Completed, date unknown'],['unchanged','No local edits since last meeting'],['blocked','Confirmed blockers'],['blockers_to_review','Blockers to review'],['commitments','Open commitments'],['questions','Open questions'],['decisions','Current and proposed decisions']]){
  const rows=(follow[key]||[]).filter(row=>!followupOwnerFilter||row.kind!=='task'||(row.person_name||row.owner)===followupOwnerFilter);if(!rows.length)continue;
  const section=el('section','note-section');section.append(el('h3','',label+' · '+rows.length));
  for(const row of rows){
   // The shared card: the commitment and its state, the owner and next check, what changed, the evidence, then the actions.
   const card=el('article','entity-card followup-card'),main=el('div','entity-main'),top=el('div','entity-top'),meta=el('div','entity-meta');
   top.append(el('p','entity-text',row.text));if(row.status)top.append(statusBadge({tone:row.workflow_state==='blocked'?'danger':['done','completed'].includes(row.status)?'ok':'muted',label:AtlantaTasks.STATES[row.workflow_state]||STATUS_LABELS[row.status]||row.status}));
   if(row.kind==='task')meta.append(followupOwner(row));else if(row.owner)meta.append(el('span','','Owner: '+row.owner));
   meta.append(workReviewBadge(row.review));if(row.follow_up_date)meta.append(el('span','','Next check: '+date(row.follow_up_date)));
   main.append(top,meta);
   if(row.last_update){const last=el('p','task-last-line');last.title=row.last_update.text;last.append(el('span','task-last-when','Last update · '+dateTime(row.last_update.at)+' · '),document.createTextNode(String(row.last_update.text||'').replace(/[*_`#>\[\]]/g,'').replace(/\s+/g,' ').trim()));main.append(last);}
   for(const event of row.updates_since||[])if(!(event.event==='progress_update'&&event.at===row.last_update?.at&&event.text===row.last_update?.text))main.append(el('p','hint',dateTime(event.at)+' · '+(event.text||progressChangeText(event.changes)||EVENT_LABELS[event.event]||event.event)));
   for(const event of row.github_updates||[]){const excerpt=el('p','hint',dateTime(event.at)+' · '+AtlantaProgress.label({kind:'github_'+event.kind})+(event.text?' · '+event.text:''));if(event.url){const open=el('a','',' Open in GitHub ');open.append(icon('external'));open.href=event.url;open.target='_blank';open.rel='noopener noreferrer';excerpt.append(open);}main.append(excerpt);}if(row.github_updates_omitted)main.append(el('p','hint',row.github_updates_omitted+' more cached changes · open the task timeline'));
   if(row.quote)main.append(el('blockquote','',row.quote));
   if(row.source){const source=el('div','item-meetings');source.append(sourceChip(row.source),sourceListen(row.source));main.append(source);}
   // The GitHub state and the time of the last check are two facts, not one.
   for(const link of row.external||[]){const remote=el('div','entity-meta followup-github'),open=el('a','',link.repository+' #'+link.number+' ');open.append(icon('external'));open.href=link.url;open.target='_blank';open.rel='noopener noreferrer';remote.append(originChip('github'),open,statusBadge({tone:link.state==='closed'?'ok':'muted',label:link.state?link.state[0].toUpperCase()+link.state.slice(1):'State unknown'}),el('span','',githubVerificationLabel(link)));main.append(remote);if(link.completion_suggested)main.append(el('p','notice','The last known external state is closed. Check GitHub and review whether the local commitment is fulfilled; it remains open.'));}
   if(row.item_id){const actions=el('div','action-group');if(row.kind==='task')actions.append(actionBtn('secondary small-action','Add update',()=>openTaskPanel(row.item_id,{focusUpdate:true})));actions.append(actionBtn(row.kind==='task'?'quiet small-action':'secondary small-action',row.kind==='task'?'Open task':'Open in My Work',async()=>{if(row.kind==='task')await openTaskPanel(row.item_id);else{show('tasks');lastTasks='';await loadTasks();showWorkTab(row.kind==='question'?'questions':'decision');}}));main.append(actions);}
   card.append(main);
   section.append(card);
  }box.append(section);
 }
 if(!box.children.length)box.append(emptyNote('No commitments or confirmed blockers yet. Review a meeting or link work to this project.'));
 for(const error of follow.check_errors||[])box.append(el('p','notice warning',error));
}
$('followup-check').onclick=()=>perform(async()=>{const button=$('followup-check');button.disabled=true;try{const data=await api('/api/followup/check',{project_id:prepareScope.project,series_id:prepareScope.series||null,meeting_type:prepareData.meeting_type});if(view==='prepare'&&prepareScope.project===(data.project_id||'')&&prepareScope.series===(data.series_id||'')){prepareData=data;renderPrepare(data);}}finally{button.disabled=false;}});

let typePromptCatalog=null,typePromptSelected=null,typePromptOriginal='',typePromptSequence=0;
function typePromptDirty(){return typePromptSelected!==null&&$('type-prompt-text').value!==typePromptOriginal;}
async function leaveTypePrompt(confirmed=false){
 if(!confirmed&&typePromptDirty()&&!(await ask('Discard unsaved meeting-type instructions?',{ok:'Discard changes',cancel:'Keep editing'})))return false;
 $('type-prompt-text').value=typePromptOriginal;editorDirty.clear('type-prompt');return true;
}
async function loadTypePrompt(){
 const seq=++typePromptSequence,id=$('type-prompt-select').value;
 $('type-prompt-save').disabled=$('type-prompt-reset').disabled=true;
 $('type-prompt-text').disabled=true;
 const catalog=await api('/api/prompts');if(seq!==typePromptSequence)return;
 typePromptCatalog=catalog;typePromptSelected=id;const type=typeOf(id),entry=catalog.entries['meeting_minutes|type:'+id];
 const standard=catalog.meeting_type_prompts[id];$('type-prompt-text').value=entry?.text?(entry.mode==='replace'?entry.text:standard+'\n\n'+entry.text):standard;typePromptOriginal=$('type-prompt-text').value;editorDirty.clear('type-prompt');
 $('type-prompt-description').textContent=type.description;$('type-prompt-sections').textContent=type.sections.map(s=>s.title).join(' · ')||'Summary, decisions, tasks and questions';
 $('type-prompt-structure').textContent=type.custom?'Edit template structure':'Customize a copy';
 $('type-prompt-status').textContent=catalog.error||'Changes affect future AI notes for '+type.label+'.';
 $('type-prompt-text').disabled=!!catalog.error;$('type-prompt-save').disabled=$('type-prompt-reset').disabled=!!catalog.error;
}
$('type-prompt-select').onchange=()=>perform(async()=>{const wanted=$('type-prompt-select').value;if(!(await leaveTypePrompt())){$('type-prompt-select').value=typePromptSelected;return;}$('type-prompt-select').value=wanted;await loadTypePrompt();});
$('type-prompt-text').oninput=()=>{editorDirty.set('type-prompt',typePromptDirty());editorHeartbeat();$('type-prompt-status').textContent=typePromptDirty()?'Unsaved changes':'Saved instructions';};
async function saveTypePrompt(reset=false){
 const selected=typePromptSelected,body={stage:'meeting_minutes',scope:'type:'+selected,text:reset?null:$('type-prompt-text').value.trim(),revision:typePromptCatalog.revision,mode:'replace'};
 $('type-prompt-save').disabled=$('type-prompt-reset').disabled=true;$('type-prompt-select').disabled=$('type-prompt-text').disabled=true;
 try{await api('/api/prompts/save',body);typePromptOriginal=reset?'':$('type-prompt-text').value;editorDirty.clear('type-prompt');await loadTypePrompt();$('type-prompt-status').textContent='Saved · applies to future notes.';await offerReprocess({scope:'type:'+selected,action:'notes',reason:'Meeting-type prompt saved. Select existing meetings to update.'});}
 catch(error){$('type-prompt-status').textContent=error.message+' Your text is kept. Copy it before reloading settings.';throw error;}
 finally{$('type-prompt-save').disabled=$('type-prompt-reset').disabled=!!typePromptCatalog.error;$('type-prompt-select').disabled=false;$('type-prompt-text').disabled=!!typePromptCatalog.error;}
}
$('type-prompt-save').onclick=()=>perform(()=>saveTypePrompt());
$('type-prompt-reset').onclick=()=>perform(async()=>{if(await ask('Restore the default prompt for this meeting type? Your previous version stays in history.',{ok:'Reset to default'}))await saveTypePrompt(true);});
$('type-prompt-structure').onclick=()=>perform(async()=>{const type=typeOf($('type-prompt-select').value);if(type.custom)openTemplate(type.template);else{const catalog=await api('/api/prompts');openTemplate(catalog.builtin_templates[type.id]);templateEditing=null;$('template-delete').hidden=true;}});
$('type-prompt-advanced').onclick=()=>perform(async()=>{if(!(await leaveTypePrompt()))return;promptRequestedScope='type:'+$('type-prompt-select').value;showSettingsTab('prompts');});

function openTurnSpeakerEditor(d,turn,row,button,busy){
 if(hasEdits()){toast('Save or cancel other edits before changing this speaker');return;}
 button.disabled=true;editorDirty.set('turn-speaker',true);editorHeartbeat();
 const box=el('div','turn-speaker-editor'),label=el('label','','Speaker for this turn only'),choice=el('select'),name=el('input'),save=el('button','primary','Save speaker'),cancel=el('button','secondary','Cancel'),status=el('p','hint');
 choice.setAttribute('aria-label','Speaker for this turn');choice.append(option('Unidentified speaker',''),...[...new Set([...(state.speakers||[]),...d.transcript.map(s=>s.speaker).filter(Boolean)])].map(value=>option(participantLabel(value),value)),option('New person…','__new__'));choice.value=turn.speaker||'';
 name.placeholder='Participant name';name.maxLength=120;name.setAttribute('aria-label','New participant name');name.hidden=true;
 choice.onchange=()=>{name.hidden=choice.value!=='__new__';if(!name.hidden)name.focus();};
 save.type=cancel.type='button';label.append(choice);const actions=el('div','editor-actions');actions.append(cancel,save);box.append(label,name,el('p','hint','Only this turn changes. Other turns keep their current speaker.'),status,actions);row.append(box);
 const close=()=>{editorDirty.clear('turn-speaker');editorHeartbeat();box.remove();button.disabled=busy;};cancel.onclick=()=>perform(async()=>{if((choice.value!==(turn.speaker||'')||name.value.trim())&&!(await ask('Discard the unsaved speaker change?',{ok:'Discard',cancel:'Keep editing',danger:true})))return;close();});box.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel.click();}};
 save.onclick=async()=>{const speaker=choice.value==='__new__'?name.value.trim():choice.value;if(choice.value==='__new__'&&!speaker){status.textContent='Enter a participant name';name.focus();return;}save.disabled=cancel.disabled=choice.disabled=name.disabled=true;
  try{const updated=await api('/api/meetings/'+d.id+'/edit',{speaker_assignment:{revision:d.transcript_revision,indices:turn.segments.map(s=>s.index),name:speaker||null,defer_analysis:false}});close();if(detail?.id===d.id){detail=updated;lastFingerprint=JSON.stringify(updated);renderDetail();}toast('Speaker saved for this turn. Talk time is updated.');}
  catch(error){status.textContent=error.message;save.disabled=cancel.disabled=choice.disabled=name.disabled=false;}
 };
}



let reprocessToken=null,reprocessSequence=0;
function invalidateReprocess(){++reprocessSequence;reprocessToken=null;$('reprocess-run').disabled=true;$('reprocess-status').hidden=true;}
async function offerReprocess({scope='global',action='notes',reason='Saved changes. Choose whether to update existing meetings.'}={}){
 invalidateReprocess();const seq=++reprocessSequence;$('reprocess-preview').disabled=true;$('reprocess-reason').textContent=reason;
 try{const data=await api('/api/reprocess/candidates',{scope});if(seq!==reprocessSequence)return;
  const list=$('reprocess-meetings');list.replaceChildren(...data.meetings.map(meeting=>{const node=option(withDate(meeting.title,meeting.created)+(meeting.eligible?'':' · unavailable while busy or without transcript'),meeting.id);node.disabled=!meeting.eligible;node.selected=meeting.eligible&&scope.startsWith('meeting:');return node;}));
  $('reprocess-action').value=action;$('reprocess-preview').disabled=!data.meetings.some(m=>m.eligible);if(!$('reprocess-dialog').open)$('reprocess-dialog').showModal();
 }catch(e){toast('Changes saved. Reprocessing choices could not load: '+e.message);}
}
$('reprocess-meetings').onchange=$('reprocess-action').onchange=invalidateReprocess;
$('reprocess-close').onclick=()=>{++reprocessSequence;invalidateReprocess();$('reprocess-dialog').close();};

$('reprocess-preview').onclick=()=>perform(async()=>{const status=$('reprocess-status');invalidateReprocess();const seq=++reprocessSequence;
 try{const result=await api('/api/reprocess/preview',{meetings:[...$('reprocess-meetings').selectedOptions].map(o=>o.value),action:$('reprocess-action').value});if(seq!==reprocessSequence||!$('reprocess-dialog').open)return;reprocessToken=result.token;status.textContent=result.count+' meeting(s). '+(result.uses_audio?'Audio will be recognized again. ':'Uses saved text; no speech recognition. ')+result.providers.map(p=>p.operation+': '+p.provider+' · '+p.destination).join('; ');status.hidden=false;$('reprocess-run').disabled=false;}
 catch(e){if(seq===reprocessSequence){status.textContent=e.message;status.hidden=false;}}
});
$('reprocess-run').onclick=()=>perform(async()=>{if(!reprocessToken)return;const token=reprocessToken;reprocessToken=null;for(const id of ['reprocess-run','reprocess-preview','reprocess-meetings','reprocess-action','reprocess-close'])$(id).disabled=true;
 try{const result=await api('/api/reprocess/start',{token,approved:true});$('reprocess-status').textContent=result.queued.length+' meeting(s) queued. '+result.failed.map(f=>f.error).join('; ');$('reprocess-status').hidden=false;state=await api('/api/state');renderState();toast('Processing queued · review updated notes in each meeting');}
 catch(e){$('reprocess-status').textContent=e.message+' No automatic retry.';$('reprocess-status').hidden=false;}
 finally{for(const id of ['reprocess-preview','reprocess-meetings','reprocess-action','reprocess-close'])$(id).disabled=false;}
});

// Read-only calendar over the state metadata: no transcript reads, model calls or connector writes.
let calendarDay=AtlantaUX.meetingDay({created:new Date().toISOString()});
async function openCalendar(day,project){
 if(!(await leaveEdits()))return;dirtyTranscript=dirtyNotes=false;selected=null;
 if(AtlantaUX.parseISO(day))calendarDay=day;
 syncConversationFilters();fillProjects($('calendar-project'),project===undefined?$('conversation-project').value:project,'All projects',[option('Unassigned','__none__')]);
 $('conversation-project').value=$('calendar-project').value;syncConversationFilters();rememberConversationFilters();
 show('calendar');renderCalendar();renderLibrary();
}
function renderCalendar(){
 const project=$('calendar-project').value;fillProjects($('calendar-project'),project,'All projects',[option('Unassigned','__none__')]);
 const rows=AtlantaUX.calendarMeetings(state.meetings||[],$('calendar-project').value),today=AtlantaUX.meetingDay({created:new Date().toISOString()}),month=calendarDay.slice(0,7),counts=new Map();
 for(const row of rows)counts.set(row.day,(counts.get(row.day)||0)+1);
 $('calendar-month').textContent=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric'}).format(AtlantaUX.parseISO(calendarDay));
 const grid=$('calendar-days');grid.replaceChildren();
 for(const day of AtlantaUX.calendarDays(calendarDay)){
  if(!AtlantaUX.parseISO(day)){grid.append(el('span'));continue;}
  const n=counts.get(day)||0,b=btn('calendar-day'+(day.slice(0,7)!==month?' outside':'')+(day===today?' today':''));b.dataset.day=day;
  b.tabIndex=day===calendarDay?0:-1;b.setAttribute('aria-label',date(day)+' · '+AtlantaUX.count(n,'meeting'));b.setAttribute('aria-pressed',String(day===calendarDay));if(day===today)b.setAttribute('aria-current','date');
  b.append(el('span','',String(Number(day.slice(-2)))));if(n)b.append(el('small','calendar-density',String(n)));
  b.onclick=()=>chooseCalendarDay(day,true);b.onkeydown=event=>{let next=null;const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
   if(event.key in steps)next=AtlantaUX.shiftDay(day,steps[event.key]);else if(event.key==='PageUp'||event.key==='PageDown')next=AtlantaUX.shiftMonth(day,event.key==='PageUp'?-1:1);
   if(next){event.preventDefault();chooseCalendarDay(next,true);}};grid.append(b);
 }
 $('calendar-day-title').textContent=date(calendarDay);const daily=rows.filter(row=>row.day===calendarDay),box=$('calendar-meetings');box.replaceChildren();
 $('calendar-day-count').textContent=AtlantaUX.count(daily.length,'meeting');
 for(const row of daily)box.append(meetingCard(row,{variant:'calendar',onChange:async()=>renderCalendar()}));
 if(!daily.length){box.append(emptyNote('No saved meetings on this day.' ));const actions=el('div','work-actions');for(const [label,id] of [['New meeting','new-meeting'],['Import audio or transcript','open-import']]){if(!$(id))continue;const b=btn('secondary',label);b.onclick=()=>$(id).click();actions.append(b);}box.append(actions);}
 const missing=(state.meetings||[]).filter(m=>!AtlantaUX.meetingDay(m)).length;
 $('calendar-notice').textContent='Saved locally · Europe/Sofia'+(missing?' · '+AtlantaUX.count(missing,'meeting')+' without a valid date; available in Conversations.':'');
}
function chooseCalendarDay(day,focus=false){calendarDay=day;renderCalendar();syncRoute(true);if(focus)$('calendar-days').querySelector('[data-day="'+day+'"]')?.focus();}
$('calendar-project').onchange=()=>{ $('conversation-project').value=$('calendar-project').value;syncConversationFilters();conversationOffset=0;rememberConversationFilters();renderCalendar();syncRoute(true);};
for(const [id,amount] of [['calendar-prev',-1],['calendar-next',1]])$(id).onclick=()=>{calendarDay=AtlantaUX.shiftMonth(calendarDay,amount);renderCalendar();syncRoute(true);};
for(const [id,amount] of [['calendar-day-prev',-1],['calendar-day-next',1]])$(id).onclick=()=>{calendarDay=AtlantaUX.shiftDay(calendarDay,amount);renderCalendar();syncRoute(true);};
$('calendar-today').onclick=()=>{calendarDay=AtlantaUX.meetingDay({created:new Date().toISOString()});renderCalendar();syncRoute(true);};

// All static modal controls are registered once; dynamic task editors use the same helpers.
for(const [id,policy] of Object.entries(dialogPolicies)){
 const dialog=$(id);
 if(policy.close){
  const button=$(policy.close),close=button.onclick;
  policy.dismiss=close;
  button.onclick=()=>perform(()=>requestDialogClose(dialog,close));
 }
 if(policy.cancel)$(policy.cancel).onclick=()=>perform(()=>requestDialogClose(dialog,policy.dismiss));
 for(const name of policy.otherClose||[]){const button=$(name),close=button.onclick;button.onclick=()=>perform(()=>requestDialogClose(dialog,close));}
 if(policy.form){const form=$(policy.form),submit=form.onsubmit;form.onsubmit=event=>{event.preventDefault();return perform(()=>withDialogAction(dialog,()=>submit(event)));};}
 for(const name of policy.actions||[])protectDialogAction(dialog,$(name));
}
