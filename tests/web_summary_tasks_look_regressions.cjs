const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Summary → Planned tasks (2026-12-19, Stitch): inset rows whose parts stack, so the title takes the full width.
const base='.meeting-summary .summary-tasks>.tracked-task .tracked-main';
assert(css.includes(base+'{display:flex;flex-direction:column;align-items:stretch;gap:6px}'));
// It must outweigh `.note-section .tracked-task .tracked-main`, which comes later and keeps a column for the button.
assert(css.indexOf('.note-section .tracked-task .tracked-main')>-1,'the general rule still exists');
for(const [part,order] of [['.meeting-task-stage',1],['.tracked-text',2],['.tracked-meta',3],['.card-expansions',4],['.task-item-actions',5]])
 assert(new RegExp(base.replace(/[.>]/g,m=>'\\'+m)+'>'+part.replace('.','\\.')+'\\{order:'+order+'[;}]').test(css),part+' comes '+order);
assert.match(css,/\.meeting-summary \.summary-tasks>\.tracked-task\{margin:0 0 8px;padding:12px 14px;border:1px solid transparent;border-radius:10px;background:var\(--surface\)\}/);
assert(css.indexOf('/* Summary → Planned tasks (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Summary tasks look regression PASS: inset rows, stacked parts, full-width title.');
