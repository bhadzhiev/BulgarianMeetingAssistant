const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 8 (2026-12-19): one vertical tree rail replaces the groups and the sub-tabs of Settings.
const tree=html.match(/<div class="settings-tree" role="tablist" aria-label="Settings sections" aria-orientation="vertical">[^]*?<\/div>/)[0];
const parts=[...tree.matchAll(/<p class="settings-tree-group" role="presentation">([^<]+)<\/p>|data-tab="([a-z]+)">([^<]+)</g)].map(m=>m[1]?'# '+m[1].replace('&amp;','&'):m[2]+':'+m[3]);
assert.deepEqual(parts,['# Recording','recording:Transcription','vocabulary:Vocabulary','# AI','notes:Notes','prompts:Prompts','trackers:Trackers','# People & sources','speakers:Speakers','calendar:Calendar','# Workspace','projects:Projects','types:Meeting types','# Advanced','backup:Backup','help:Help']);
assert(!html.includes('settings-groups')&&!html.includes('settings-tabs'),'no rows of horizontal tabs');
assert(!app.includes('SETTINGS_GROUPS')&&!app.includes('data-settings-group'));
for(const panel of ['recording','vocabulary','notes','prompts','trackers','speakers','calendar','projects','types','backup','help'])assert.match(html,new RegExp('<div class="settings-panel[^"]*" data-tab="'+panel+'"'),panel+' has its panel');
assert.match(app,/wireTablist\(document\.querySelector\('\.settings-tree'\),/);
assert.match(app,/for\(const tab of document\.querySelectorAll\('\.settings-tree \[role=tab\]'\)\) tab\.onclick=\(\)=>showSettingsTab\(tab\.dataset\.tab\);/);
// The tree is vertical: the up and down arrows move in it, as left and right do.
assert.match(app,/const vertical=bar\.getAttribute\?\.\('aria-orientation'\)==='vertical';/);
assert.match(app,/\(at\+\(\['ArrowRight','ArrowDown'\]\.includes\(event\.key\)\?1:tabs\.length-1\)\)%tabs\.length;/);
console.log('Settings tree regression PASS: five groups, eleven sections, one vertical rail.');
