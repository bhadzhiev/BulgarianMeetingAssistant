const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Large empty states (2026-12-19, Stitch): a soft circle with a tray mark above a display heading.
assert.match(html,/<div id="conversation-empty" class="card empty-work" hidden><h2>No conversations yet<\/h2>/);
assert.match(css,/\.empty-work::before\{content:'';display:block;width:52px;height:52px;margin:0 auto 14px;border-radius:50%;background:var\(--accent-soft\)\}/);
const mark=css.match(/\.empty-work::after\{[^}]*\}/)[0];
assert.match(mark,/pointer-events:none/,'the mark never takes a click');
for(const url of mark.match(/url\("[^"]*"\)/g))assert(url.startsWith('url("data:'),'the mark loads nothing from the network');
assert.match(css,/\.empty-work>:is\(h2,h3\)\{font-family:var\(--display\);/);
assert(css.indexOf('/* Large empty states (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Empty state look regression PASS: tray mark, display heading, no network.');
