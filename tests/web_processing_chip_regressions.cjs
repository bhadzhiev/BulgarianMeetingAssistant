const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Processing details (2026-12-19, Stitch): a mono chip that takes the accent while open.
assert.match(html,/<div class="detail-strip"><details id="processing-details" class="processing-details"><summary>Processing details<\/summary>/);
assert.match(css,/\.detail-strip \.processing-details>summary\{width:fit-content;padding:5px 12px;border:1px solid var\(--line\);border-radius:999px;/);
assert.match(css,/\.detail-strip \.processing-details\[open\]>summary\{[^}]*background:var\(--accent-soft\)\}/);
// Open, the details take the full row; the chip keeps its place, so the click target never moves.
assert.match(css,/\.detail-strip \.processing-details\[open\]\{flex:1 1 100%\}/);
assert(!/processing-details\[open\]\{[^}]*order:/.test(css),'the chip does not jump below the playback card');
assert(css.indexOf('/* Processing details (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Processing chip regression PASS: mono chip, accent when open, full row, no jump.');
