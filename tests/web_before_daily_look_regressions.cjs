const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Before the daily (2026-12-19, Stitch): compact cards, a slim disclosure, mono Tasks label, inset task rows.
assert.match(css,/#daily-before>\.daily-panel\{margin:0 0 12px;padding:14px 16px;border-radius:12px\}/);
assert.match(css,/#daily-before>\.earlier-dailies:not\(\[open\]\)\{padding:10px 16px\}/,'only the closed disclosure is slim');
assert.match(css,/#daily-before>\.daily-person>h3\{margin:10px 0 0;font:500 10px var\(--mono\);/);
assert.match(css,/#daily-before>\.daily-person \.daily-row\{margin:6px 0 0;padding:10px 12px;border-top:0;border-radius:10px;background:var\(--surface\)\}/);
assert.match(css,/#daily-before>\.daily-person \.daily-row>\.action-group\{margin:0\}/);
assert(css.indexOf('/* Before the daily (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Before the daily look regression PASS: compact cards, slim disclosure, mono label, inset task rows.');
