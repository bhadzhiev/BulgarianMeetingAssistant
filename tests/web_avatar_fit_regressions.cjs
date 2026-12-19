const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Avatars and play marks (2026-12-19): the typography sweep gave "icon" selectors the 16 px size, so the owner avatar and the
// play marks outgrew their circles, and fixed-size avatars kept side padding. The marks take the smallest size; the
// initials of a fixed-size avatar use the whole circle.
assert.match(css,/\.task-field-icon \.speaker-badge\{width:22px;height:22px;min-width:22px;font-size:var\(--font-xs\);/);
assert.match(css,/\.listen-icon\{[^}]*font-size:var\(--font-xs\);/);
assert.match(css,/\.chip-listen \.listen-icon\{width:22px;height:22px;font-size:var\(--font-xs\)\}/);
assert.match(css,/\.stamp-group \.stamp \.listen-icon\{width:16px;height:16px;font-size:var\(--font-xs\)\}/);
assert.match(css,/\.task-meeting-listen \.listen-icon\{[^}]*font-size:var\(--font-xs\)\}/);
assert.match(css,/\.tracked-task\.task-card \.tracked-owner \.speaker-badge,\.task-tile \.tracked-owner \.speaker-badge,\.task-field-icon \.speaker-badge\{padding:0\}/);
// No avatar or play mark takes the page-title size.
for(const m of css.matchAll(/([^{}]*(?:speaker-badge|listen-icon)[^{}]*)\{([^{}]*)\}/g))assert(!/font-size:var\(--font-(lg|md)\)/.test(m[2])||/team-history-head|team-card/.test(m[1]),m[1]+' is too large for its circle');
console.log('Avatar fit regression PASS: initials and play marks fit their circles.');
