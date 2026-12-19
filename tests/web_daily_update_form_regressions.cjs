const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8'),forms=fs.readFileSync('web/forms.js','utf8');
// Update an existing task after the daily (2026-12-19): the required mark of Task stands beside its label, so Task lines up
// with Find an open task. Before, the mark took a grid row under the select and the bottom-aligned row lifted the label.
assert.match(app,/target\.required=true;/);assert.match(app,/field\('Find an open task',search\),field\('Task',target\)/);
assert.match(forms,/label\.classList\.add\('required-label'\)/,'forms.js marks the label of a required field');
assert.match(css,/label\.required-label::after,\.required-label>\.date-part-label::after\{content:' \*'/);
assert.match(css,/\.daily-update-form label\.required-label\{grid-template-columns:auto 1fr;column-gap:0;align-content:end\}/);
assert.match(css,/\.daily-update-form label\.required-label>:is\(input,select\)\{grid-column:1\/-1;order:2\}/);
assert(css.indexOf('/* Update an existing task after the daily (2026-12-19)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Daily update form regression PASS: required mark beside the label, fields aligned.');
