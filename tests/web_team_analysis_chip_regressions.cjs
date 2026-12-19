const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Team analysis (2026-12-19, Stitch): the privacy line is an amber chip with a lock; the lock loads nothing.
assert.match(html,/<div id="team-analysis-panel" class="card" role="tabpanel" hidden><div class="card-heading"><div><p class="eyebrow">PRIVATE · NOT IN NOTES OR EXPORTS<\/p>/);
assert.match(css,/#team-analysis-panel>\.card-heading \.eyebrow\{display:inline-flex;[^}]*background:var\(--warn-soft\);color:var\(--warn-ink\)\}/);
const lock=css.match(/#team-analysis-panel>\.card-heading \.eyebrow::before\{[^}]*\}/)[0];
assert.match(lock,/-webkit-mask:url\("data:image\/svg\+xml,/);
// Every url() is a data: URL; the SVG namespace inside it is a name, not a request.
for(const url of lock.match(/url\("[^"]*"\)/g))assert(url.startsWith('url("data:'),'the lock loads nothing from the network');
assert(css.indexOf('/* Team analysis (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Team analysis chip regression PASS: amber privacy chip with an inline lock.');
