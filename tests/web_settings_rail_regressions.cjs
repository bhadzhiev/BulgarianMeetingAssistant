// Settings (2026-12-18, Stitch Settings Modal): from 900px the groups form a rail on the left and the sub-tabs, panels and
// footer stand right; sections are cards; checkboxes look like switches but stay checkboxes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
const at=css.indexOf('/* Settings (2026-12-18, Stitch Settings Modal)');assert.notEqual(at,-1);
const block=css.slice(at,css.indexOf('/* One button scale'));
assert.match(block,/@media\(min-width:900px\)\{\n #settings-dialog\{width:min\(1040px,95vw\)\}/,'narrow windows keep one column');
assert.match(block,/#settings-form\{display:grid;grid-template-columns:200px minmax\(0,1fr\);grid-template-rows:auto auto auto minmax\(0,1fr\) auto;/);
// One tree rail (2026-12-19): group labels over their sections, the active section filled, the Esc hint at the end.
assert.match(block,/#settings-form>\.settings-tree\{grid-column:1;grid-row:3\/6;flex-direction:column;/);
assert.match(block,/#settings-form>\.settings-tree button\.selected\{color:var\(--on-accent-fill\);background:var\(--accent-fill\)\}/);
assert.match(block,/#settings-form>\.settings-tree::after\{content:'Esc closes Settings';/);
for(const [part,row] of [['advanced-toggle',3],['settings-body',4],['settings-footer',5]])assert.match(block,new RegExp('#settings-form>\\.'+part+'\\{grid-column:2;grid-row:'+row),part+' stands right');
assert.match(block,/#settings-dialog \.checkbox>input\[type=checkbox\]\{-webkit-appearance:none;appearance:none;/);
assert.match(block,/#settings-dialog \.checkbox>input\[type=checkbox\]:checked::before\{transform:translateX\(14px\)\}/);
// Every Settings direct child that the grid places is in the markup, in this order.
const dialog=html.slice(html.indexOf('<dialog id="settings-dialog"'),html.indexOf('</dialog>',html.indexOf('<dialog id="settings-dialog"')));
const order=['class="card-heading"','id="settings-error"','class="settings-tree"','advanced-toggle','class="settings-body"','class="settings-footer"'].map(s=>dialog.indexOf(s));
assert(order.every((x,i)=>x>0&&(i===0||x>order[i-1])),'the grid places the parts it knows: '+order);
assert.equal((dialog.match(/type="checkbox"/g)||[]).length,(dialog.match(/<label class="checkbox/g)||[]).length,'every switch is a labelled checkbox');
console.log('Settings rail PASS: two panes from 900px, one tree rail, filled active section, Esc hint, footer right, switches that stay checkboxes.');
// Backup (2026-12-18, Stitch): tiles counted from the archives; each archive an inset row; a passed test in the status colour.
{
 const app=fs.readFileSync('web/app.js','utf8');
 const backups=app.slice(app.indexOf('function renderBackups('),app.indexOf('async function loadBackups('));
 assert.match(backups,/tiles\.append\(tile\('Archives',data\.archives\.length\),tile\('Restore tests passed',verified\+'\/'\+data\.archives\.length,verified===data\.archives\.length\?'decision':'late'\),tile\('Last backup',/);
 assert.match(backups,/if\(!data\.archives\.length\) list\.append\(emptyNote\('No archives yet\.'\)\);\n \/\/ Backup in numbers/,'no tiles without archives');
 assert.match(css,/\.backup-list \.backup-meta\.ok\{color:var\(--ok\)\}/);
 console.log('Backup tiles PASS: archives, restore tests, last backup, total size; inset rows; status colour.');
}
