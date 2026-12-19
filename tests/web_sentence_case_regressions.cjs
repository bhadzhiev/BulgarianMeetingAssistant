const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Typography standard (2026-12-19): no uppercase labels. Eyebrows and mode lines use sentence case.
const upper=[...html.matchAll(/class="eyebrow"[^>]*>([^<]+)</g)].map(m=>m[1]).filter(t=>/[A-Z]{3,} [A-Z]{2,}|^[A-Z]{4,}$/.test(t)&&t===t.toUpperCase());
assert.deepEqual(upper,[],'eyebrows in sentence case');
assert(!/el\('p','eyebrow','[A-Z ]{6,}'\)/.test(app));
assert.match(app,/'Online · Mac audio \+ microphone':'In person · microphone'/);
// Meeting analytics: the title alone; the tiles carry the total, so the sentence shows only without tiles.
assert.match(html,/<div id="meeting-analytics-panel" class="card" role="tabpanel" hidden><div class="card-heading"><div><h2>Conversation analytics<\/h2><\/div>/);
assert.match(app,/if\(data\.total_speech_seconds&&!\(data\.speakers\|\|\[\]\)\.some\(row=>row\.talk_seconds>0\)\)speakers\.append/);
console.log('Sentence case regression PASS: no uppercase eyebrows; one talk-time statement.');
