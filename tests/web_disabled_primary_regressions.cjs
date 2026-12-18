const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// A disabled primary button (2026-12-19) is a soft accent tile with muted text, readable in both themes.
assert.match(css,/\.primary:disabled\{opacity:1;color:var\(--muted\);background:var\(--accent-soft\);border-color:transparent;box-shadow:none\}/);
// Hover and press never change a disabled primary.
assert.match(css,/\.primary:hover:not\(:disabled\)\{/);assert.match(css,/\.primary:active:not\(:disabled\)\{/);
assert(css.indexOf('/* A disabled primary button (2026-12-19)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Disabled primary regression PASS: soft tile, muted text, no hover change.');
