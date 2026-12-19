const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Recording profiles (2026-12-19, Stitch): Maximum privacy in effect is a status, so it takes the --ok edge; its tag has its own line.
assert.match(app,/b\.classList\.toggle\('selected',!privacy&&on\);b\.classList\.toggle\('in-effect',privacy&&on\);/);
assert.match(css,/\.profile\.in-effect strong::after\{content:'✓ In effect';/);
assert.match(css,/\.profile\.in-effect\{border-color:var\(--ok-line\);box-shadow:inset 3px 0 0 var\(--ok\)\}/);
assert.match(css,/\.profile\.profile\.in-effect strong::after\{display:block;width:fit-content;[^}]*color:var\(--ok\);background:var\(--ok-soft\);/);
// A chosen profile keeps the accent of a choice.
assert.match(css,/\.profile\.selected\{border-color:var\(--green\);/);
assert(css.indexOf('/* Recording profiles (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Profile cards look regression PASS: status edge for privacy in effect, tag on its own line, choice keeps the accent.');
