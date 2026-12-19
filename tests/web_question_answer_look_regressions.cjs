const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Answered questions (2026-12-19, Stitch): a soft row with the status edge; an answer is a status, so --ok, not the accent.
// Since 2026-12-19 the card shows a plain excerpt of the Markdown answer; the panel shows all of it.
assert.match(app,/el\('p','question-answer',plainAnswer\(q\.answer\)\)/);assert.match(app,/el\('span','question-answer',question\.answer\)/);
assert.match(css,/\.question-answer:is\(p,span\)\{border-left-color:var\(--ok\)\}/);
assert.match(css,/\.question-card\.work-card \.question-answer:is\(p,span\)\{padding:8px 12px;border-left:2px solid var\(--ok\);border-radius:0 8px 8px 0;background:var\(--surface\);/);
assert(!/\.question-answer:is\(p,span\)\{[^}]*!important/.test(css),'the weight comes from the selector, not from !important');
assert(css.indexOf('/* Answered questions (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Question answer look regression PASS: soft row, status edge.');
