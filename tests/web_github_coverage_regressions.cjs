const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
// GitHub PR 5 (2026-12-20): open or closed items, a coverage note, and each state syncs by itself the first time.
assert.match(html,/<div id="github-states" class="segmented" role="group" aria-label="Open or closed"><\/div>/);
assert.match(app,/segmentedChoice\(\$\('github-states'\),\[\['open','Open'\],\['closed','Closed'\]\],ghOpen,/);
assert.match(app,/api\('\/api\/github\/overview\?'\+new URLSearchParams\(\{filter:ghFilter,state:ghOpen\}\)\)/);
assert.match(app,/ghState\.limited\?'first 2000 items':ghState\.complete&&ghState\.last_sync\?'complete':''/,'the coverage of the last sync');
assert.match(app,/' closed in 90 days'/);
assert.match(app,/!ghAutoSynced\.has\(ghOpen\+':'\+ghFilter\)/,'each state and filter syncs by itself once');
assert.match(app,/api\('\/api\/github\/overview\/sync',\{filter:ghFilter,state:ghOpen\}\)/);
assert(!app.includes("'first 300 items'"));
console.log('GitHub coverage regression PASS: open or closed, coverage note, one first sync per state.');
