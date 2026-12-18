const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Questions (2026-12-19, Stitch): an inset row with a question mark; a decision takes the amber tone.
assert.match(app,/row=el\('div','entity-card question-card meeting-question'\)/);
assert.match(css,/#questions-panel \.meeting-question::before\{content:'\?';/);
assert.match(css,/#questions-panel \.meeting-question:has\(\.status-warn\)::before\{color:var\(--warn-ink\);background:var\(--warn-soft\)\}/);
// The tools hide with opacity only, so they stay in the Tab order, and they show for the keyboard and on a touch screen.
assert.match(css,/#questions-panel \.meeting-question \.entity-top>\.card-action,#questions-panel \.meeting-question \.card-tools\{opacity:0;/);
assert.match(css,/#questions-panel \.meeting-question:is\(:hover,:focus-within\) :is\(\.entity-top>\.card-action,\.card-tools\)\{opacity:1\}/);
assert.match(css,/@media\(pointer:coarse\)\{#questions-panel \.meeting-question :is\(\.entity-top>\.card-action,\.card-tools\)\{opacity:1\}\}/);
assert(!/#questions-panel[^{]*\{[^}]*(display:none|visibility:hidden)/.test(css),'no question tool leaves the Tab order');
assert(css.indexOf('/* Questions (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Question rows regression PASS: question mark, decision tone, tools on hover and focus.');
