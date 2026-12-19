const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// The status line while a modal dialog waits for the person (2026-12-19): the dialog owns the feedback.
assert.match(css,/:root:has\(dialog:modal\) #activity\{display:none\}/,'the busy overlay already steps back');
assert.match(css,/:root:has\(dialog:modal\) #activity-status:not\(\.background\)\{display:none\}/);
// A background job keeps its line: paintActivity marks it with the class that the rule leaves out.
assert.match(app,/status\.classList\?\.toggle\('background',!foregroundShown&&!!backgroundJob\)/);
// A button inside the dialog keeps its spinner: only buttons of the page step back.
assert.match(css,/:root:has\(dialog:modal\) :is\(main,\.sidebar\) button\.is-busy::after\{display:none\}/);
// The rule stands beside the #activity rule, outside the blocks whose tests forbid display:none.
assert(css.indexOf(':root:has(dialog:modal) #activity-status:not(.background)')-css.indexOf(':root:has(dialog:modal) #activity{display:none}')<600,'beside the #activity rule');
console.log('Modal status line regression PASS: no foreground line behind a waiting dialog, background jobs kept.');
