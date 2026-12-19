const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Processing details, open (2026-12-19, Stitch): a soft panel in mono, one line per stage or AI request.
assert.match(app,/\$\('processing-time'\)\.textContent=d\.processing_stage\+' · '\+time\(elapsed\)/);
assert.match(css,/\.detail-strip #processing-time:not\(\[hidden\]\)\{[^}]*background:var\(--surface\);font:12px\/1\.75 var\(--mono\);[^}]*white-space:pre-line;/,'the lines of the log stay lines; a hidden time stays hidden');
assert(css.indexOf('/* Processing details, open (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Processing panel regression PASS: mono log panel, one line each.');
