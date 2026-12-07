const fs=require('node:fs'),assert=require('node:assert/strict');
const css=fs.readFileSync('web/style.css','utf8');
// Two button sizes: standard 32px/13px for actions and "…" menus, small 28px/12px inside rows.
const tail=css.slice(css.indexOf('/* One button scale'));
assert.match(tail,/:is\(button,a\.button\):is\(\.primary,\.secondary,\.danger,\.danger-text\):not\(\.quiet\):not\(\.small-action\):not\(#start\)/);
assert.match(tail,/\.menu>summary\.overflow-trigger\:where\(\:not\(\[hidden\]\)\)\{\n box-sizing:border-box!important;min-height:32px!important;height:32px!important;padding:0 14px!important;font-size:13px!important/);
assert.match(tail,/:is\(button,a\):is\(\.small-action\)\:where\(\:not\(\[hidden\]\)\),\.task-more>summary\.overflow-trigger[^{]*\{\n box-sizing:border-box!important;min-height:28px!important;height:28px!important;padding:0 10px!important;font-size:12px!important/);
// Form scale (2026-11-16): dialogs and the New meeting form use 40px buttons and 32px inline helpers, inside the scale block.
assert.match(tail,/@media\(min-width:481px\)\{\n:is\(dialog,#record-form\) :is\([^{]*\)\{\n min-height:40px!important;height:40px!important;padding:0 16px!important;/);
assert.match(tail,/dialog :is\(button,a\)\.small-action:not\(\.card-action\):not\(\.icon-action\)\{min-height:32px!important;height:32px!important;/);
// The scale is the last word: no later rule sets a height for a button.
const after=tail.slice(tail.indexOf('}}',tail.indexOf('@media(max-width:480px)'))+2);
for(const [,sel,body] of after.matchAll(/([^{}]+)\{([^{}]*)\}/g))if(/\bbutton\b|\.primary|\.secondary|small-action|overflow-trigger/.test(sel))assert.doesNotMatch(body,/height:/,sel.trim());
console.log('Button scale PASS: 32px standard, 28px in rows, 40px in forms, Start recording keeps its size.');

// The scale rules never match a hidden control, so [hidden] needs no specificity trick (2026-12-07).
assert.match(css,/\.card-action\.card-action\:where\(\:not\(\[hidden\]\)\),\.detail-control\.detail-control\:where\(\:not\(\[hidden\]\)\),\.fact-control\.fact-control\:where\(\:not\(\[hidden\]\)\),\.menu\.menu>summary\:where\(\:not\(\[hidden\]\)\),\.task-more\.task-more>summary\:where\(\:not\(\[hidden\]\)\),\.tracked-task \.menu\.menu>summary\:where\(\:not\(\[hidden\]\)\),\.note-source\.note-source \.stamp\:where\(\:not\(\[hidden\]\)\)\{\s*box-sizing:border-box!important;height:32px!important;min-height:32px!important;max-height:32px!important/);
