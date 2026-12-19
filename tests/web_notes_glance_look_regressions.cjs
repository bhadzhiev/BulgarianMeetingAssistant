const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Notes at a glance (2026-12-19, Stitch): one soft card, mono labels, a hairline between rows, a stronger outcome.
assert.match(app,/const section=el\('section','note-section notes-glance'\),list=el\('dl'\);/);
assert.match(css,/\.notes-glance>dl\{gap:0 18px;margin:10px 0 0;padding:4px 16px;border:1px solid var\(--line\);border-radius:12px;background:var\(--surface\)\}/);
assert.match(css,/\.notes-glance>dl>dt\{padding-top:13px;font:500 10px var\(--mono\);/);
assert.match(css,/\.notes-glance>dl>dt:not\(:first-of-type\),\.notes-glance>dl>dt:not\(:first-of-type\)\+dd\{border-top:1px solid var\(--line-soft\)\}/);
assert.match(css,/\.notes-glance>dl>dd:first-of-type \.cited-line\{font-weight:600;/);
assert(css.indexOf('/* Notes at a glance (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Notes glance look regression PASS: soft card, mono labels, row hairlines, strong outcome.');
