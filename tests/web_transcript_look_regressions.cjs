const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Transcript (2026-12-19, Stitch): no line between turns; a soft surface on hover and keyboard focus.
assert.match(css,/#transcript \.dialogue-turn\{max-width:none;padding:12px 12px 14px;border-bottom:0;border-radius:10px;/);
assert.match(css,/#transcript \.dialogue-turn:is\(:hover,:focus-within\)\{background:var\(--surface\)\}/);
// An uncertain speaker keeps its dashed edge.
assert.match(css,/\.dialogue-turn\.uncertain\{border-left:2px dashed var\(--muted\);padding-left:12px\}/);
assert.match(css,/#transcript \.dialogue-turn\.uncertain\{border-radius:0 10px 10px 0\}/);
assert(css.indexOf('/* Transcript (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Transcript look regression PASS: no dividers, soft hover, dashed edge kept.');
