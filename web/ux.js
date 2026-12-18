/* Shared date-only formatting and request/dirty state; no locale or UTC ambiguity. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AtlantaUX=api;})(globalThis,()=>{
 'use strict';
 const pad=n=>String(n).padStart(2,'0');
 function parseISO(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const [y,m,d]=value.split('-').map(Number),date=new Date(2000,m-1,d,12);date.setFullYear(y);return y>=1&&date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d?date:null;}
 const iso=d=>`${String(d.getFullYear()).padStart(4,'0')}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
 const display=value=>parseISO(value)?value.split('-').reverse().join('.'):'';
 function inputISO(value){if(!value.trim())return '';const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());const normalized=match?`${match[3]}-${match[2]}-${match[1]}`:value;return parseISO(normalized)?normalized:null;}
 // One formatter per shape: building an Intl.DateTimeFormat costs about 16 times a format call, and a task list formats four dates per row.
 const DATE_FMT=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Sofia',day:'2-digit',month:'2-digit',year:'numeric'}),TIME_FMT=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Sofia',hour:'2-digit',minute:'2-digit',hour12:false});
 function date(value){if(parseISO(value))return display(value);const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';const p=Object.fromEntries(DATE_FMT.formatToParts(d).map(p=>[p.type,p.value]));return `${p.day}.${p.month}.${p.year}`;}
 function dateTime(value){const d=new Date(value);return Number.isFinite(d.getTime())?date(value)+' · '+TIME_FMT.format(d):'';}
 function count(value,singular,plural=singular+'s'){return value+' '+(value===1?singular:plural);}
 function requests(){let epoch=0;const versions=new Map();return {start(key){const version=(versions.get(key)||0)+1;versions.set(key,version);return {key,version,epoch};},current(t){return t.epoch===epoch&&versions.get(t.key)===t.version;},invalidate(){epoch++;}};}
 // Calendar dates share the display timezone; date-only imports retain their literal day.
 function meetingDay(meeting){const value=meeting.started_at||meeting.created;if(parseISO(value))return value;const shown=date(value);return shown?shown.split('.').reverse().join('-'):null;}
 function calendarDays(day){const selected=parseISO(day);if(!selected)return [];const first=parseISO(day.slice(0,7)+'-01'),offset=(first.getDay()+6)%7;first.setDate(first.getDate()-offset);return Array.from({length:42},(_,i)=>{const d=new Date(first);d.setDate(d.getDate()+i);return iso(d);});}
 function shiftDay(day,amount){const d=parseISO(day);if(!d)return day;d.setDate(d.getDate()+amount);return d.getFullYear()>=1&&d.getFullYear()<=9999?iso(d):day;}
 function shiftMonth(day,amount){const d=parseISO(day);if(!d)return day;const wanted=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+amount);const end=new Date(d);end.setMonth(end.getMonth()+1,0);d.setDate(Math.min(wanted,end.getDate()));return d.getFullYear()>=1&&d.getFullYear()<=9999?iso(d):day;}
 function calendarMeetings(meetings,project){return meetings.filter(m=>!project||(project==='__none__'?!m.project_id:m.project_id===project)).map(m=>({...m,day:meetingDay(m)})).filter(m=>m.day).sort((a,b)=>(Date.parse(a.started_at||a.created)-Date.parse(b.started_at||b.created))||a.id.localeCompare(b.id));}
 function dirtyRegistry(){const entries=new Map();return {set(key,value){if(value)entries.set(key,true);else entries.delete(key);},has(){return entries.size>0;},clear(key){entries.delete(key);},keys(){return [...entries.keys()];}};}
 // The ISO 8601 week of a date: weeks start on Monday, and week 1 holds the first Thursday of the year.
 function isoWeek(d){const t=new Date(d.getFullYear(),d.getMonth(),d.getDate()+3-(d.getDay()+6)%7);const first=new Date(t.getFullYear(),0,4);return 1+Math.round(((t-first)/864e5-3+(first.getDay()+6)%7)/7);}
 // Jump to (2026-12-18): the rows of the ⌘K list. Every word of the query must occur in the title or the detail. Groups keep
 // their order; inside a group a title that starts with the query comes first, then a word that starts with it. An empty
 // query shows every row marked always (the views and actions), with no limit.
 function jumpMatches(entries,query,{perGroup=6}={}){
  const fold=value=>String(value||'').toLocaleLowerCase();
  const words=fold(query).trim().split(/\s+/).filter(Boolean),phrase=words.join(' '),groups=new Map();
  entries.forEach((entry,index)=>{
   if(!words.length&&!entry.always)return;
   const title=fold(entry.title),text=title+' '+fold(entry.detail);
   if(words.some(word=>!text.includes(word)))return;
   const score=!words.length?0:title.startsWith(phrase)?0:title.split(/[\s·:—-]+/).some(part=>part.startsWith(words[0]))?1:title.includes(words[0])?2:3;
   if(!groups.has(entry.group))groups.set(entry.group,[]);groups.get(entry.group).push({entry,score,index});
  });
  return [...groups.values()].flatMap(rows=>rows.sort((a,b)=>a.score-b.score||a.index-b.index).slice(0,words.length?perGroup:rows.length).map(row=>row.entry));
 }
 return {parseISO,iso,display,inputISO,date,dateTime,count,requests,dirtyRegistry,meetingDay,calendarDays,shiftDay,shiftMonth,calendarMeetings,jumpMatches,isoWeek};
});

/* One dismissal style and actual DOM order for desktop and narrow editors. */
(function(root){
 'use strict';
 const GROUPS='.editor-actions,.tracked-edit-bar,.review-footer,.task-card-footer,.note-actions,.transcript-view-actions,.review-footer>span';
 const DISMISS=new Set(['Cancel','Close','Not now','Keep editing','Keep my edits','Cancel editing']);
 function kind(node){
  if(node.id==='ask-ok')return 'primary';
  if(node.matches('button')&&(node.id==='ask-cancel'||node.id==='task-draft-cancel'||DISMISS.has(node.textContent.trim())))return 'dismiss';
  if(node.matches('.danger,.danger-action,.danger-text'))return 'destructive';
  if(node.matches('.primary')||node.querySelector('.primary'))return 'primary';
  return 'auxiliary';
 }
 function arrange(group,narrow){
  const before=[...group.children];
  for(const node of before){if(kind(node)==='dismiss'){node.classList.add('dismiss-action');node.classList.remove('quiet');}else node.classList.remove('dismiss-action');}
  const rank=narrow?{primary:0,auxiliary:1,dismiss:2,destructive:3}:{destructive:0,auxiliary:1,dismiss:2,primary:3};
  const after=before.map((node,index)=>({node,index})).sort((a,b)=>rank[kind(a.node)]-rank[kind(b.node)]||a.index-b.index).map(x=>x.node);
  if(after.some((node,index)=>node!==before[index])){
   const focused=group.ownerDocument?.activeElement,restore=focused&&group.contains(focused);
   group.append(...after);if(restore&&focused.isConnected)focused.focus({preventScroll:true});
  }
 }
 if(typeof module==='object'&&module.exports)module.exports.dialogActions={arrange,kind};
 if(!root.document)return;
 const media=root.matchMedia('(max-width:480px)');
 function decorate(scope){
  if(scope.nodeType!==1)return;
  if(scope.matches('dialog button[aria-label^="Close"]'))scope.classList.add('dialog-close');
  for(const close of scope.querySelectorAll('dialog button[aria-label^="Close"]'))close.classList.add('dialog-close');
 }
 function init(){
  const document=root.document;
  const refresh=()=>{decorate(document.body);for(const group of document.querySelectorAll(GROUPS))arrange(group,media.matches);};
  refresh();media.addEventListener('change',refresh);
  new MutationObserver(records=>{
   const groups=new Set();
   for(const record of records){
    const target=record.target.nodeType===1?record.target:record.target.parentElement;
    const group=target?.closest(GROUPS);if(group)groups.add(group);
    for(const added of record.addedNodes){if(added.nodeType!==1)continue;decorate(added);if(added.matches(GROUPS))groups.add(added);for(const nested of added.querySelectorAll(GROUPS))groups.add(nested);}
   }
   // Only move nodes when their order changes. The next mutation delivery is a no-op.
   for(const group of groups)if(group.isConnected)arrange(group,media.matches);
  }).observe(document.body,{subtree:true,childList:true});
 }
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
