const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Calendar (2026-12-19, Stitch): today is a filled circle, the count is a soft mono pill, the day agenda is a timeline.
assert.match(css,/\.calendar-day\.today>span\{color:var\(--on-accent-fill\);background:var\(--accent-fill\)\}/);
assert.match(css,/\.calendar-density\{padding:0 7px;font:500 10px\/1\.6 var\(--mono\);/);
assert.match(css,/#calendar-meetings:has\(>\.meeting-card\)::before\{content:'';position:absolute;left:0;/,'one line down the agenda');
assert.match(css,/#calendar-meetings>\.meeting-card::before\{content:'';/,'a dot for each meeting');
assert(css.indexOf('/* Calendar (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Calendar look regression PASS: today circle, mono count pill, agenda timeline.');
