const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('web/app.js','utf8');
// Chat PR 1 (2026-12-20): an open conversation reads its new messages when Google shows newer activity than its last
// sync; older history is its own read and never holds back new messages.
// Since Chat PR 2 the open conversation also syncs when its last sync is older than two minutes, at most once a minute,
// never during a recording or processing, and after a failure only when its wait has passed.
assert.match(app,/const due=chatSpace&&\(!sync\.last_sync\|\|\(open\?\.active\|\|0\)>sync\.last_sync\|\|now-sync\.last_sync\*1000>CHAT_OPEN_AGE\)&&chatRetryDue\(sync\)&&now-\(chatLastAuto\[chatSpace\]\|\|0\)>CHAT_AUTO_GAP;/);
assert.match(app,/if\(due&&status\.connected&&!status\.job\.running&&!chatMacBusy\(\)\)\{chatLastAuto\[chatSpace\]=now;return chatAction\('sync',\{space:chatSpace\}\);\}/);
assert.match(app,/\$\('chat-sync'\)\.textContent=status\.job\.running\?'Syncing…':'Sync conversation';/,'Sync always means new messages');
assert.match(app,/if\(sync\.latest&&sync\.history&&!sync\.history\.complete\)\{const older=actionBtn\('quiet small-action chat-older','Load older messages',\(\)=>chatAction\('older',\{space:key\}\)\);/);
assert(!/sync\.page\?'Load older messages'/.test(app),'the old shared window is gone');
console.log('Chat recent sync regression PASS: new activity syncs the open conversation; older history is separate.');
