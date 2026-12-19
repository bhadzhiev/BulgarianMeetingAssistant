const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Project colour in New project (2026-12-19, Stitch): a swatch of its own size, not a bar across the dialog.
assert.match(html,/<dialog id="project-dialog"/);assert.match(html,/id="project-form"/);
assert.match(css,/#project-form input\[type=color\]\{display:block;width:56px;height:36px;padding:3px;border-radius:10px\}/);
assert.match(css,/#project-form input\[type=color\]::-webkit-color-swatch\{border:0;border-radius:7px\}/);
// The one field scale leaves colour fields alone, so the swatch keeps its own height.
assert.match(css,/input:where\(:not\(\[type=checkbox\]\):not\(\[type=radio\]\):not\(\[type=range\]\):not\(\[type=file\]\):not\(\[type=color\]\)/);
assert(css.indexOf('/* Project colour in New project (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Project colour swatch regression PASS: a swatch, not a bar.');
