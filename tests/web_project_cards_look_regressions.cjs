const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Projects (2026-12-19, Stitch): the name in the display face, the counts in mono at the foot under a hairline.
assert.match(app,/card\.append\(el\('span','hint',counts\.join\(' · '\)\|\|'No meetings or work yet'\)\)/);
assert.match(css,/\.project-card-head>strong\{font:700 16px\/1\.3 var\(--display\);/);
assert.match(css,/\.project-card>\.hint:not\(\.project-card-plan\)\{margin:auto 0 0;padding-top:10px;border-top:1px solid var\(--line-soft\);font:500 11px var\(--mono\);/,'the foot sits at the bottom of the card');
assert.match(css,/\.project-card-next::before\{content:'';/);
assert(css.indexOf('/* Projects (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Project cards look regression PASS: display name, mono foot, next milestone dot.');
