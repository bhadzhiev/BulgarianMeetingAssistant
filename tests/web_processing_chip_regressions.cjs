const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8'),html=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Processing details (2026-12-19): reference data, so they stand at the end of the Analytics tab, not in the meeting head.
assert.match(html,/<div class="detail-strip"><button id="cancel-processing"/,'the head strip keeps Cancel processing and the playback');
assert.doesNotMatch(html.slice(html.indexOf('<div class="detail-strip">'),html.indexOf('<div id="playback"')),/processing-details/,'no Processing details in the head');
assert.match(html,/<div id="meeting-analytics-panel"[^>]*>[\s\S]*?<section id="processing-details" class="processing-details" hidden><h3>Processing details<\/h3><p id="processing-time" class="hint" role="status" hidden><\/p><\/section><\/div>/);
// The same ids, so the code that fills them stays as it was; the live progress of a run keeps its own notice.
assert.match(app,/\$\('processing-details'\)\.hidden=!d\.processing_stage;\$\('processing-time'\)\.hidden=false;/);
assert.match(html,/<div id="job-progress" class="notice" aria-live="polite"><\/div>/);
assert.match(css,/#meeting-analytics-panel>\.processing-details\{margin:20px 0 0;padding-top:14px;border-top:1px solid var\(--line-soft\);/);
assert(!css.includes('.detail-strip .processing-details'),'the chip rules are gone');
console.log('Processing location regression PASS: Processing details at the end of Analytics, the head strip without it.');
