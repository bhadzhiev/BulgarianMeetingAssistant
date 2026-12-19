const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// The 1:1 review document (2026-12-19, Stitch): a calmer scale, only inside the review card.
assert.match(app,/const body=el\('section','card team-review-body'\);/);
assert.match(css,/\.team-review-body \.markdown h1\{margin:14px 0 6px;font:[^;}]*;letter-spacing:[^;}]*;/);
assert.match(css,/\.team-review-body \.markdown h2\{[^}]*border-top:1px solid var\(--line-soft\);font:[^;}]*;/);
// Other rendered Markdown keeps its scale.
assert.match(css,/\.markdown h1\{font-size:[^;}]*;margin:18px 0 10px\}/);
assert(css.indexOf('/* The 1:1 review document (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Review document look regression PASS: calmer scale inside the review card only.');
