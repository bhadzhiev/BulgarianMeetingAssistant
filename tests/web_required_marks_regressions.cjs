const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8'),forms=fs.readFileSync('web/forms.js','utf8');
// Required marks (2026-12-19): a label that wraps its required field keeps " *" beside its text, never under the field.
assert.match(forms,/label\.classList\.add\('required-label'\)/);
assert.match(html,/<label>From<input id="team-review-start" type="datetime-local" required><\/label>/,'Prepare 1:1 wraps its fields');
assert.match(css,/label\.required-label:has\(>:is\(input:not\(\[type=checkbox\]\):not\(\[type=radio\]\),select,textarea\)\)\{display:grid;grid-template-columns:auto 1fr;column-gap:0;align-content:start\}/);
assert.match(css,/label\.required-label>:is\(input:not\(\[type=checkbox\]\):not\(\[type=radio\]\),select,textarea\)\{grid-column:1\/-1;order:2\}/);
assert(!css.includes('.daily-update-form label.required-label{'),'one general rule, not one rule for each form');
assert(css.indexOf('/* Required marks (2026-12-19)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Required marks regression PASS: the mark stays beside the label text for every wrapped field.');
