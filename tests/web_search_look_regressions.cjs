const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Search & ask (2026-12-19, Stitch): a search mark in the field, mono group labels, an accent edge on hover.
assert.match(html,/<form id="find-form" class="card find-card"><div class="input-row"><input id="find-query" type="search"/);
assert.match(css,/#find-form \.input-row::before\{content:'';position:absolute;[^}]*pointer-events:none;[^}]*-webkit-mask:url\("data:image\/svg\+xml,/,'the mark is an inline mask and never takes a click');
assert.match(css,/#find-query\{padding-left:38px\}/);
// The field keeps the one field scale: no height of its own.
assert(!/#find-query\{[^}]*height/.test(css),'the search field keeps 32px');
assert.match(css,/\.result-group>h2\{margin:0 0 10px;font:500 11px var\(--mono\);/);
assert(css.indexOf('/* Search & ask (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Search look regression PASS: search mark, field scale kept, mono group labels.');
