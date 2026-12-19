const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// 1:1 review, the conversation date (2026-12-19, Stitch): the field and Save stand in one row.
assert.match(app,/const row=el\('div','team-conversation-row'\);row\.append\(date,actionBtn\('secondary small-action','Save conversation date',/);
assert.match(app,/Times are in Europe\/Sofia\.'\),row\);return card;/);
// Saving still sends the same request.
assert.match(app,/api\('\/api\/team\/review\/conversation',\{id:r\.id,revision:teamReview\.revision,conversation_at:date\.value\|\|null\}\)/);
assert.match(css,/\.team-conversation-row\{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px\}/);
assert.match(css,/\.team-conversation-row>input\{width:auto;min-width:220px;margin:0\}/);
assert(css.indexOf('/* 1:1 review, the conversation date (2026-12-19, Stitch)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Review conversation row regression PASS: one row, same request.');
