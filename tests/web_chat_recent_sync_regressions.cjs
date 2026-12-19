const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('web/app.js','utf8');
// Chat PR 1 (2026-12-20): an open conversation reads its new messages when Google shows newer activity than its last
// sync; older history is its own read and never holds back new messages.
assert.match(app,/const open=chatSpaces\.find\(s=>s\.name===chatSpace\),autoKey=chatSpace\+'@'\+\(open\?\.active\|\|0\);/,'one automatic sync per new activity');
assert.match(app,/if\(chatSpace&&\(!sync\.last_sync\|\|\(open\?\.active\|\|0\)>sync\.last_sync\)&&!status\.job\.running&&!chatAutoSynced\.has\(autoKey\)\)/);
assert.match(app,/\$\('chat-sync'\)\.textContent=status\.job\.running\?'Syncing…':'Sync conversation';/,'Sync always means new messages');
assert.match(app,/if\(sync\.latest&&sync\.history&&!sync\.history\.complete\)\{const older=actionBtn\('quiet small-action chat-older','Load older messages',\(\)=>chatAction\('older',\{space:key\}\)\);/);
assert(!/sync\.page\?'Load older messages'/.test(app),'the old shared window is gone');
console.log('Chat recent sync regression PASS: new activity syncs the open conversation; older history is separate.');
