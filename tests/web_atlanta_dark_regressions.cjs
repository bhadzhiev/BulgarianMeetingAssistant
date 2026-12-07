const fs=require('node:fs'),assert=require('node:assert/strict');
// Atlanta Dark (2026-11-16): neutral surfaces, restrained green, one colour per task state.
const css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// One dark palette is in effect (2026-12-07): the earlier generations were removed, and the tokens they alone had moved into it.
for(const token of ['--paper:#0d1117','--side-bg:#0d1117','--modal:#161b22','--card:#161b22','--field:#0f141b','--line:#262d38','--ink:#e5e7eb','--muted:#9ca3af','--green:#10b981','--accent-strong:#34d399','--ok-soft:#0f2a23','--warn-soft:#3a2d19','--danger-soft:#2a1518','--info:#93c5fd','--backdrop:#000000a6','--red:#f08080','--divider:#303a33'])assert(css.includes(token),token);
assert(!css.includes('--paper:#0b0f0d')&&!css.includes('--paper:#0a1316'),'the retired dark palettes are gone');
assert.doesNotMatch(css,/#54dc88/,'the Matrix green is gone');
assert.doesNotMatch(css,/repeating-linear-gradient\(0deg/,'no decorative sidebar texture');
// Passive labels are neutral; links use the info colour with low specificity so classed links keep theirs.
assert.match(css,/a:where\(:not\(\.button,\.primary,\.secondary\)\),\.exports a/);
assert.match(css,/\.manager-view-button\.manager-view-button\[aria-pressed=true\],\.segmented\.segmented button\.selected\{background:var\(--selected,var\(--surface-2\)\)/);
assert.match(css,/\.project-chip\.project-chip,\.task-list-row \.entity-chips \.project-chip\{background:transparent\}/);
// Task states carry data-state and one colour each.
for(const s of ['todo','in_progress','done','waiting','cancelled'])assert.match(css,new RegExp('\\[data-state='+s+'\\]\\{color:var\\(--state-'));
assert.match(app,/status\.setAttribute\?\.\('data-state',workflow\)/);assert.match(app,/stateFact\.setAttribute\('data-state',AtlantaTasks\.workflow\(item\)\)/);
assert.match(app,/const PROJECT_PALETTE=\['#79afff','#79c995','#d9c56f','#d97bac','#b69af5','#e6a36b','#64c7ba','#d98282','#929d96'\]/);
console.log('Atlanta Dark PASS: palette tokens, no Matrix green or texture, neutral labels and switches, state colours, project palette.');
