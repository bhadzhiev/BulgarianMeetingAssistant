const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Calendar sync on a meeting (2026-12-19, Stitch): a saved event is a quiet chip; an error keeps the danger tone.
// Since 2026-12-19 a saved event is Calendar ✓ in the facts line; a pending or failed sync stays a notice.
assert.match(app,/const sync=d\.calendar_sync,synced=sync\?\.status==='synced'; \$\('calendar-status'\)\.hidden=!sync\|\|synced;\$\('calendar-ok'\)\.hidden=!synced;/);
assert.match(app,/\$\('calendar-status'\)\.replaceChildren\(\);\$\('calendar-status'\)\.dataset\.state=sync\?\.status\|\|'';/);
assert.match(css,/#calendar-status\[data-state=synced\]:not\(\[hidden\]\)\{display:inline-flex;/,'a hidden status stays hidden');
assert.match(css,/#calendar-status\[data-state=synced\]::before\{content:'';[^}]*background:var\(--ok\)\}/);
assert.match(css,/#calendar-status\[data-state=error\]\{color:var\(--danger-ink\);background:var\(--danger-soft\);border-color:var\(--danger-line\)\}/);
// The link to the event stays an https link to Google Calendar only.
assert.match(app,/url\.protocol==='https:'&&\['www\.google\.com','calendar\.google\.com'\]\.includes\(url\.hostname\)/);
assert(css.indexOf('/* Calendar sync on a meeting (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Calendar sync chip regression PASS: quiet chip when saved, danger row on error, hidden stays hidden.');
