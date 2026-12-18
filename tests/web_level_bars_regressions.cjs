// New meeting and recording (2026-12-18, Stitch): level bars from the last 18 level values, the microphone test beside
// the readiness tiles, and the meters kept for assistive technology.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
const at=app.indexOf('// Level bars (2026-12-18');assert.notEqual(at,-1);
const code=app.slice(at,app.indexOf('\n}\n',at)+3);
const make=()=>({children:[],style:{props:{},setProperty(k,v){this.props[k]=v;}},replaceChildren(...n){this.children=n;}});
const meters={'setup-meter':{value:0}},boxes=[{children:[],replaceChildren(...n){this.children=n;}},{children:[],replaceChildren(...n){this.children=n;}}];
const c=vm.createContext({$:id=>meters[id],el:make,document:{querySelectorAll:sel=>sel==='.level-bars[data-meter="setup-meter"]'?boxes:[]}});
vm.runInContext(code,c);
c.showLevel('setup-meter',0.5);
assert.equal(meters['setup-meter'].value,0.5,'the meter keeps the value');
for(const box of boxes){assert.equal(box.children.length,18);assert.equal(box.children[17].style.props['--level'],'0.500');assert.equal(box.children[0].style.props['--level'],'0.000');}
c.showLevel('setup-meter',7);assert.equal(boxes[0].children[17].style.props['--level'],'1.000','a level stays between 0 and 1');
assert.equal(boxes[0].children[16].style.props['--level'],'0.500','the history moves left');
c.showLevel('setup-meter','x');assert.equal(boxes[0].children[17].style.props['--level'],'0.000');
meters['bar-meter']={value:0};c.showLevel('bar-meter',0.3);assert.equal(meters['bar-meter'].value,0.3,'no bars, only the meter');
assert.equal((app.match(/showLevel\('(setup|bar)-meter',/g)||[]).length,4,'every level update draws the bars');
assert.doesNotMatch(app,/\$\('(setup|bar)-meter'\)\.value=/);
assert.match(html,/<div id="readiness" class="readiness" aria-live="polite"><\/div><div class="mic-test"><button id="readiness-test-mic" type="button" class="secondary small-action">Test mic<\/button><span class="level-bars" data-meter="setup-meter" aria-hidden="true"><\/span>/);
assert.match(html,/<meter id="bar-meter"[^>]*><\/meter><span class="level-bars" data-meter="bar-meter" aria-hidden="true"><\/span>/);
assert.match(app,/\$\('readiness-test-mic'\)\.onclick=\(\)=>\$\('check-mic'\)\.click\(\);/,'the same local 10-second test');
assert.match(css,/#setup-meter,#bar-meter\{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset\(50%\)\}/);
assert.match(css,/\.readiness\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(200px,1fr\)\);gap:8px\}/);
console.log('Level bars PASS: 18 values, clamped, meters kept, the local mic test beside the readiness tiles.');
// Live recording (2026-12-18, Stitch): the recording meter draws bars too, the timer is mono, each marker shows its key.
{
 const fs=require('node:fs'),assert=require('node:assert/strict'),app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8');
 assert.equal((app.match(/showLevel\('recording-meter',/g)||[]).length,2,'both level updates of the recording screen draw the bars');
 assert.doesNotMatch(app,/\$\('recording-meter'\)\.value=/);
 assert.match(html,/<meter id="recording-meter"[^>]*><\/meter><span class="level-bars recording-bars" data-meter="recording-meter" aria-hidden="true"><\/span>/);
 for(const [kind,key] of [['important',1],['decision',2],['check',3]])assert.match(html,new RegExp('data-marker="'+kind+'" data-key="'+key+'" title="Key '+key+'"'));
 assert.match(css,/#recording #timer\{font:500 56px\/1\.3 var\(--mono\)/);
 assert.match(css,/\.marker-bar \[data-marker\]::after\{content:attr\(data-key\);/);
 console.log('Recording screen PASS: bars from the recording meter, a mono timer, the marker keys.');
}
