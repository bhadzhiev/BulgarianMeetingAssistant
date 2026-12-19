const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Email recipients (2026-12-19, Stitch): one bordered list, the address in mono, a chosen person in the soft accent.
// The meeting email and the task email share the list.
assert.match(html,/<div id="followup-people" class="followup-people"><\/div>/);assert.match(html,/<div id="task-email-people" class="followup-people"><\/div>/);
assert.match(css,/\.followup-people\{gap:0;max-height:220px;border:1px solid var\(--line\);border-radius:10px;background:var\(--card\)\}/);
assert.match(css,/\.followup-people>\.followup-person:has\(input:checked\)\{background:var\(--accent-soft\)\}/);
assert.match(css,/\.followup-people>\.followup-person \.hint\{font:500 11px var\(--mono\);/);
// The list still scrolls when the team is large.
assert.match(css,/\.followup-people\{display:grid;gap:6px;max-height:180px;overflow:auto;/);
assert(css.indexOf('/* Email recipients (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Recipients look regression PASS: bordered list, mono address, chosen people marked, still scrolls.');
