const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Source list tags (2026-12-19, Stitch): small mono labels; Needs reply takes the soft accent, red stays for errors.
assert.match(app,/el\('span','row-tag '\+t\.view,t\.view==='waiting'\?'Waiting':'Reply'\)/);
assert.match(css,/\.row-tag\{font:[^;}]*;letter-spacing:[^;}]*;text-transform:[^;}]*;border-radius:999px(;font-variant-numeric:tabular-nums)?\}/);
const fix=css.indexOf('.row-tag.needs_reply{background:var(--accent-soft);color:var(--green)}');
assert(fix>css.indexOf('.row-tag.needs_reply{background:var(--danger-soft)'),'the accent comes later, so it wins over the old red');
assert.match(css,/\.row-tag\.waiting\{background:var\(--warn-soft\);color:var\(--warn-ink\)\}/,'Waiting keeps amber');
assert(fix<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Row tag look regression PASS: mono tags, Reply in the accent, Waiting in amber.');
