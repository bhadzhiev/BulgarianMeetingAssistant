const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Status colours after the palette change (2026-12-19): verified, OK and done take --ok, not the indigo accent (--green).
const at=css.indexOf('/* Status colours after the palette change (2026-12-19)');assert.notEqual(at,-1);
const block=css.slice(at,css.indexOf('/* One button scale'));
assert.match(block,/\.note-item\.note-item\.verified\{border-left-color:var\(--ok\)\}/);
assert.match(block,/\.review-badge\.review-badge\.verified\{color:var\(--ok\)\}/);
assert.match(block,/\.decision-check\.decision-check\.ok\{color:var\(--ok\)\}/);
assert.match(block,/\.task-tile\.work-card-closed \.task-done-toggle\.task-done-toggle\{color:var\(--paper\);background:var\(--ok\)\}/);
// The check of a done task shows on its green circle: the green of card-action checks steps back.
assert.match(css,/:is\(\.card-action,\.detail-control\)>\.icon\[data-icon=check\]\{color:var\(--action-positive\)\}/);
assert.match(block,/\.task-tile\.work-card-closed \.task-done-toggle>\.icon\[data-icon\]\{color:inherit\}/);
assert(!/var\(--green\)/.test(block),'no status in this block uses the accent');
console.log('Status colours regression PASS: verified, OK and done in --ok; the done check shows.');
