const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Focus (2026-12-19, Stitch): one card with the accent edge, a mono head with a star, inset rows; Remove on hover and focus.
assert.match(app,/if\(pinned\.length\)box\.append\(el\('h2','','Focus · '\+pinned\.length\+' \/ 3'\)\);/);
assert.match(app,/row\.append\(actionBtn\('quiet task-focus-title',item\.text,\(\)=>openTaskPanel\(id\)\),remove\);/);
assert.match(css,/#task-focus:not\(\[hidden\]\)\{max-width:none;padding:12px 14px;border:1px solid var\(--line\);border-radius:12px;background:var\(--card\);box-shadow:inset 3px 0 0 var\(--accent-fill\)\}/,'a hidden Focus stays hidden');
assert.match(css,/#task-focus>h2::before\{content:'★';/);
assert.match(css,/#task-focus>\.task-focus-row>\.task-focus-title\+button\{flex:none;opacity:0;/);
assert.match(css,/#task-focus>\.task-focus-row:is\(:hover,:focus-within\)>\.task-focus-title\+button\{opacity:1\}/);
assert.match(css,/@media\(pointer:coarse\)\{#task-focus>\.task-focus-row>\.task-focus-title\+button\{opacity:1\}\}/);
assert(css.indexOf('/* Focus (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Focus look regression PASS: accent card, mono head, Remove on hover, focus and touch.');
