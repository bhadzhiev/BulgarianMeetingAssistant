const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8');
// Sources (2026-12-19, Stitch): the invitation of a source that is not connected is a soft dashed tile.
assert.match(html,/<div class="source-connect"><h3>Connect Gmail to see the threads that need you<\/h3>/);
assert.match(css,/\.disconnected \.source-connect\{margin:20px;padding:32px 24px;border:2px dashed var\(--line\);border-radius:14px;background:var\(--surface\)\}/);
// The tile shows only while the source is not connected.
assert.match(css,/\.source-connect\{display:none;/);assert.match(css,/\.disconnected \.source-connect\{display:block\}/);
assert.match(css,/\.source-connect h3\{font:700 18px\/1\.3 var\(--display\);/);
assert(css.indexOf('/* Sources (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Source connect look regression PASS: dashed tile while not connected, display title.');
