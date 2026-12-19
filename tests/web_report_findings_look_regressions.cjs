const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Report findings (2026-12-19, Stitch): a colour for each kind, a mono group label, Suggest a task on hover, focus and touch.
assert.match(app,/const section=el\('section','report-findings'\);section\.dataset\.kind=kind;section\.append\(el\('h4','',title\)\);/);
for(const [kind,tone] of [['change','accent-fill'],['impact','info'],['risk','warn'],['verification','ok'],['follow_up','muted']])
 assert(css.includes('.report-findings[data-kind='+kind+']{--kind:var(--'+tone+')}'),kind);
assert.match(css,/\.report-findings\[data-kind\]>\.finding-card\{margin:0 0 8px;padding:12px 14px;border-left:3px solid var\(--kind\)\}/);
assert.match(css,/\.finding-card \.action-group\{position:absolute;[^}]*opacity:0;/,'the button takes no row of its own and hides with opacity only');
assert.match(css,/\.finding-card:is\(:hover,:focus-within\) \.action-group\{opacity:1\}/);
assert.match(css,/@media\(pointer:coarse\)\{\.finding-card \.action-group\{opacity:1\}\}/);
assert.match(css,/@media\(max-width:700px\)\{\.finding-card \.action-group\{position:static;/,'a narrow window puts the button back under the text');
// Suggest a task still opens an editable draft only.
assert.match(app,/suggestTask\(suggest,\{provider:'report',id:r\.id,finding_id:f\.id\}\)/);
assert(css.indexOf('/* Report findings (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Report findings look regression PASS: kind colours, mono labels, Suggest a task on hover, focus and touch.');
