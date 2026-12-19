const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Repository report head (2026-12-19, Stitch): a mono meta line with the state as a chip; the coverage counts as tiles.
assert.match(app,/const meta=el\('p','report-meta'\);meta\.append\(el\('span','',date\(r\.period\.start\)\+' → '\+date\(r\.period\.end\)\),el\('span','','Europe\/Sofia'\),el\('span','report-status report-status-'\+String\(r\.status\|\|''\)\.replace\(\/\[\^a-z_\]\/g,''\),r\.status\)\);/,'the state becomes a class only from its letters');
assert.match(app,/\['Logical changes',count,''\],\['Files',r\.coverage\?\.files\|\|0,''\],\['Evidence parts',r\.evidence\.length,r\.evidence\.length>80\?'AI reads the first 80':''\],\['Coverage',partial\?'Partial':'Collected',''\]/);
// The coverage line keeps its details below the tiles.
assert.match(app,/coverage\.append\(el\('summary','',\(partial\?'Partial coverage':'Collected coverage'\)/);
for(const [state,tone] of [['interrupted','warn-ink'],['error','danger-ink'],['collecting','info']])assert(new RegExp('\\.report-status-'+state+'[^{]*\\{color:var\\(--'+tone+'\\)').test(css),state);
assert.match(css,/\.report-tiles\{display:grid;/);
assert(css.indexOf('/* Repository report head (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Report head regression PASS: mono meta line, state chip, coverage tiles.');
