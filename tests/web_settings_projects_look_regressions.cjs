const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Settings → Projects (2026-12-19, Stitch): cards with inset goal rows; Rename and Delete on hover, focus and touch.
assert.match(app,/line\.append\(el\(kind==='projects'\?'strong':'span','',entry\.name\),rename,remove\);/,'Rename and Delete are the last two buttons');
assert.match(css,/#project-list \.project-entry>\.project-goal\{display:flex;/);
assert.match(css,/#project-list \.project-entry>\.project-goal:has\(>textarea,>input\)\{display:block\}/,'the edit form keeps its own layout');
assert.match(css,/#project-list \.scope-entry>button:is\(:last-child,:nth-last-child\(2\)\)\{opacity:0;/);
assert.match(css,/#project-list \.project-entry:is\(:hover,:focus-within\) \.scope-entry>button:is\(:last-child,:nth-last-child\(2\)\)\{opacity:1\}/);
assert.match(css,/@media\(pointer:coarse\)\{#project-list \.scope-entry>button:is\(:last-child,:nth-last-child\(2\)\)\{opacity:1\}\}/);
assert(css.indexOf('/* Settings → Projects (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Settings projects look regression PASS: inset goal rows, Rename and Delete on hover, focus and touch.');
