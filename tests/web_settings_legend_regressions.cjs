const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Settings groups (2026-12-19, Stitch): the title stands inside the card as a heading, not on the border line.
assert.match(html,/<fieldset class="settings-section"><legend>People/);
assert.match(css,/#settings-dialog \.settings-section>legend\{float:left;width:100%;margin:0 0 10px;padding:0;font:700 15px\/1\.3 var\(--display\);/);
assert.match(css,/#settings-dialog \.settings-section>legend\+\*\{clear:both\}/,'the content starts below the title');
// The legend stays a legend, so the group keeps its name for assistive technology.
assert(!/settings-section>legend\{[^}]*(display:none|position:absolute)/.test(css));
assert(css.indexOf('/* Settings groups (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Settings legend regression PASS: title inside the card, group name kept.');
