// Shared parts (2026-12-18, Stitch): one motion scale, entry motion for dialogs and the docked editor, none with reduced
// motion, and a mono eyebrow above every page title.
const fs=require('node:fs'),assert=require('node:assert/strict');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
assert.match(css,/:root\{--motion-state:120ms;--motion-enter:220ms;--motion-exit:150ms;/);
assert.match(css,/transition:background var\(--motion-state\) ease-out,border-color var\(--motion-state\) ease-out,color var\(--motion-state\) ease-out,transform var\(--motion-state\) ease-out/,'buttons use the state duration');
assert.match(css,/dialog\[open\]\{animation:dialog-enter var\(--motion-enter\) var\(--ease-enter\)\}/);
assert.match(css,/#task-panel\.docked\[open\]\{animation:dock-enter var\(--motion-enter\) var\(--ease-enter\)\}/);
assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{dialog\[open\],dialog\[open\]::backdrop,#task-panel\.docked\[open\]\{animation:none\}\*\{transition-duration:0s!important\}\}/,'no motion when the person asks for none');
assert.match(css,/\.page-eyebrow\{margin:0 0 2px;font:[^;}]*;letter-spacing:[^;}]*;text-transform:[^;}]*;color:var\(--green\)(;font-variant-numeric:tabular-nums)?\}/);
assert(css.indexOf('/* Page eyebrow and entry motion')<css.indexOf('/* One button scale'),'the button scale stays the last word');
assert.match(app,/slot\.append\(pageEyebrow\(\),heading\);/);
assert.doesNotMatch(app.slice(app.indexOf('function todayGlance('),app.indexOf('function renderToday(')),/today-date/,'Today shows the date once');
console.log('Motion and eyebrow PASS: one motion scale, entry motion, reduced motion respected, one eyebrow per page head.');
// Dialogs (2026-12-18, Stitch): a dangerous question has its own tone; keyboard keys are tiles.
{
 const fs=require('node:fs'),assert=require('node:assert/strict'),app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
 assert.match(app,/dialog\.classList\?\.toggle\('ask-danger',danger\);dialog\.classList\?\.toggle\('ask-multiline',multiline\);/,'every question sets the tone again');
 assert.match(app,/if\(value===null\) \$\(danger\?'ask-cancel':'ask-ok'\)\.focus\(\);/,'a dangerous question still starts on Cancel');
 assert.match(css,/#ask-dialog\.ask-danger\{box-shadow:inset 0 3px 0 var\(--red\)/);
 assert.match(css,/\.shortcuts kbd\{display:inline-block;min-width:26px;/);
 console.log('Dialogs PASS: a danger tone that resets, Cancel first, keys as tiles.');
}
// Sidebar and empty states (2026-12-18, Stitch): a state dot on each recent meeting, one line kept whole; empty lists as a soft box.
{
 const fs=require('node:fs'),assert=require('node:assert/strict'),app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
 assert.match(app,/button\.dataset\.state=m\.error\?'error':m\.status;/);
 assert.match(css,/\.sidebar \.meeting-item\[data-state="ready"\] small::before\{background:var\(--ok\)\}/);
 assert.match(css,/\.sidebar \.meeting-item:is\(\[data-state="error"\],\[data-state="recording"\]\) small::before\{background:var\(--red\)\}/);
 assert.match(css,/\.sidebar \.meeting-item small\{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis\}/,'the sans face keeps the line whole');
 assert.match(css,/main \.empty-note\{padding:10px 14px;border:1px dashed var\(--line\);border-radius:10px;/,'only the pages, not the dialogs');
 console.log('Sidebar and empty states PASS: state dots, a whole line, soft empty boxes in the pages.');
}
// Import (2026-12-18, Stitch): the drop line as a large dashed tile with an inline SVG mark; the accent while a file is dragged.
{
 const fs=require('node:fs'),assert=require('node:assert/strict'),css=fs.readFileSync('web/style.css','utf8');
 assert.match(css,/#import-drop-status\{display:grid;justify-items:center;/);
 assert.match(css,/#import-drop-status::before\{content:'';[^}]*-webkit-mask:url\("data:image\/svg\+xml,/,'the mark is inline: nothing loads from the network');
 assert.match(css,/\.drop-active #import-drop-status\{color:var\(--text-strong\);background:var\(--accent-soft\);border-color:var\(--accent-fill\)\}/);
 console.log('Import drop tile PASS: a large dashed tile, an inline mark, the accent while dragging.');
}
