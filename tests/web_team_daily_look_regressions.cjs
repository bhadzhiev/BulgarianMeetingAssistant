const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Team → Needs me, daily stand-ups (2026-12-19, Stitch): a compact card, a mono head, inset series rows.
assert.match(app,/const schedule=el\('section','card daily-panel'\),header=el\('div','card-heading'\);/);
assert.match(app,/header\.append\(el\('h2','','Daily stand-ups'\),actionBtn\('primary small-action','Before the daily',\(\)=>dailyOpen\(\)\)\);/);
assert.match(css,/#team-attention-panel \.daily-panel\{padding:14px 16px\}/);
assert.match(css,/#team-attention-panel \.daily-panel>\.card-heading>h2\{font:500 11px var\(--mono\);/);
assert.match(css,/#team-attention-panel \.daily-panel>\.daily-row\{margin:6px 0 0;padding:8px 8px 8px 14px;border:0;border-radius:10px;background:var\(--surface\)\}/);
assert(css.indexOf('/* Team → Needs me, daily stand-ups (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Team daily look regression PASS: compact card, mono head, inset rows.');
