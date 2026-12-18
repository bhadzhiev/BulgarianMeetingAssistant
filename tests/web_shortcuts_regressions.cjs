const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('web/app.js','utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
(async()=>{
 const calls=[];let dialogOpen=false;
 const elements={
  'new-meeting':{onclick:()=>calls.push('new')},
  'settings-open':{},
  'open-find':{},
  'find-query':{value:'',focus(){calls.push('focus')},select(){calls.push('select')}},
  'shortcuts-dialog':{open:false,showModal(){calls.push('shortcuts');this.open=true;},close(){this.open=false;}},
  'shortcuts-close':{},
  'shortcuts-open':{},
 };
 const c=vm.createContext({
  document:{addEventListener:(type,fn)=>{((c.__keys??={})[type]??=[]).push(fn);},querySelector:()=>dialogOpen?{}:null},
  $:id=>elements[id]||{},
  perform:fn=>Promise.resolve(fn()),
  openSettings:()=>calls.push('settings'),
  openFind:()=>calls.push('find'),
  openJump:()=>calls.push('jump'),
  toggleRail:()=>calls.push('rail'),
  view:'setup',
  navigator:{userAgent:'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko)'},
 });
 vm.runInContext(extract('function appKeys(','// Move the existing heading'),c);
 const key=c.__keys.keydown[0],help=c.__keys.keydown[1];
 assert.equal(typeof key,'function','appKeys must register a keydown listener');
 assert.equal(typeof help,'function','the shortcuts window must register its own keydown listener');
 assert.equal(elements['new-meeting'].title,'New meeting (⌘N)','the desktop app shows the plain shortcut');
 assert.equal(elements['settings-open'].title,'Settings (⌘,)');
 assert.equal(elements['open-find'].title,'Search (⌘F)');
 const CODES={n:'KeyN',',':'Comma',f:'KeyF',x:'KeyX',k:'KeyK','\\':'Backslash'};
 const press=(key,opts={})=>c.__keys.keydown[0]({key,code:CODES[key],metaKey:true,ctrlKey:false,shiftKey:false,altKey:false,preventDefault:()=>calls.push('prevent'),...opts});
 press('n');await new Promise(setImmediate);
 assert.deepEqual(calls,['prevent','new'],'⌘N starts a new meeting');
 calls.length=0;press(',');assert.deepEqual(calls,['prevent','settings'],'⌘, opens settings');
 calls.length=0;press('f');await new Promise(setImmediate);
 assert.deepEqual(calls,['prevent','find'],'⌘F opens find from another view');
 calls.length=0;vm.runInContext('view="find"',c);press('f');
 assert.deepEqual(calls,['prevent','focus','select'],'⌘F on the find view refocuses the query');
 calls.length=0;press('k');await new Promise(setImmediate);assert.deepEqual(calls,['prevent','jump'],'⌘K opens Jump to');
 calls.length=0;press('\\');assert.deepEqual(calls,['prevent','rail'],'⌘\\ folds or unfolds the sidebar');
 calls.length=0;press('x');assert.deepEqual(calls,[],'unrelated keys pass through');
 calls.length=0;press('f',{metaKey:false});assert.deepEqual(calls,[],'plain typing is untouched');
 // Option changes event.key on macOS: Option+N is a dead key, the physical key stays KeyN.
 calls.length=0;key({key:'Dead',code:'KeyN',metaKey:true,altKey:true,ctrlKey:false,shiftKey:false,preventDefault:()=>calls.push('prevent')});await new Promise(setImmediate);
 assert.deepEqual(calls,['prevent','new'],'⌥⌘N starts a new meeting');
 calls.length=0;press('f',{altKey:true});assert.deepEqual(calls,[],'⌥⌘F is not Find');
 calls.length=0;dialogOpen=true;press('n');assert.deepEqual(calls,[],'modal dialogs keep their focus');
 // The shortcuts window has no other home: ? opens it, and typing a question mark in a field does not.
 const ask=(opts={})=>help({key:'?',metaKey:false,ctrlKey:false,altKey:false,preventDefault:()=>calls.push('prevent'),...opts});
 dialogOpen=false;calls.length=0;ask({target:{closest:()=>null}});
 assert.deepEqual(calls,['prevent','shortcuts'],'? opens the shortcuts window');
 assert.equal(elements['shortcuts-dialog'].open,true);
 calls.length=0;ask({target:{closest:()=>({})}});assert.deepEqual(calls,[],'a question mark typed in a field stays text');
 calls.length=0;ask({target:{closest:()=>null},metaKey:true});assert.deepEqual(calls,[],'⌘? is left to the system');
 calls.length=0;dialogOpen=true;ask({target:{closest:()=>null}});assert.deepEqual(calls,[],'a modal dialog keeps its focus');
 calls.length=0;elements['shortcuts-dialog'].open=false;elements['shortcuts-open'].onclick();assert.deepEqual(calls,['shortcuts'],'Settings → Help opens the same window');
 elements['shortcuts-dialog'].open=true;elements['shortcuts-close'].onclick();assert.deepEqual(calls,['shortcuts'],'the close button closes the window');
 console.log('Shortcuts regression PASS: ⌘N new meeting, ⌘, settings, ⌘F find, ⌘K jump, ⌘\\ rail, ? shortcuts window, dialogs and typing untouched.');
})().catch(e=>{console.error(e);process.exitCode=1;});
