// The Atlanta typography standard (2026-12-19; supersedes the Spatial Dock typography of 2026-12-18): Inter for all interface
// text, JetBrains Mono only for code and technical identifiers, four sizes, three weights, four text darknesses. docs/typography.md.
const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// The documented exceptions: the brand wordmark (a logo) and the email preview (the mail as the recipient sees it).
const EXCEPT=/(#task-email-preview|#followup-preview|email-preview|@font-face|\.brand\b|brand-icon)/;
const TECH=/(\bcode\b|\bpre\b|\bkbd\b|diff|report-source|task-panel-id|\.sha\b|commit-id|api-url)/;
const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m=>({sel:m[1].replace(/\/\*[\s\S]*?\*\//g,'').trim(),body:m[2]})).filter(r=>!EXCEPT.test(r.sel));
const decls=r=>r.body.split(/;(?![^(]*\))/).map(d=>{const i=d.indexOf(':');return i<0?null:[d.slice(0,i).trim(),d.slice(i+1).trim().replace(/\s*!important$/,'')];}).filter(Boolean);
const bad=[];
for(const r of rules)for(const [k,v] of decls(r)){
 if(k==='font-size'&&!/^(var\(--font-(xs|sm|md|lg)\)|0|inherit)$/.test(v))bad.push(r.sel+' font-size:'+v);
 if(k==='font-weight'&&!/^(var\(--weight-(regular|medium|semibold)\)|inherit|normal)$/.test(v))bad.push(r.sel+' font-weight:'+v);
 if(k==='font'&&!/^(inherit|initial)$/.test(v)){
  if(!/var\(--font-(xs|sm|md|lg)\)/.test(v))bad.push(r.sel+' font size:'+v);
  const w=v.match(/^(?:italic\s+)?([0-9]{3})\s/);if(w)bad.push(r.sel+' font weight:'+v);
 }
 if((k==='font'||k==='font-family')&&/var\(--mono\)|ui-monospace|Menlo/.test(v)&&!TECH.test(r.sel))bad.push(r.sel+' mono outside technical content');
 if(k==='text-transform'&&/uppercase/.test(v))bad.push(r.sel+' uppercase');
 if(k==='letter-spacing'&&!/^(normal|0)$/.test(v))bad.push(r.sel+' letter-spacing:'+v);
}
assert.deepEqual(bad,[],'every rule follows the typography tokens:\n'+bad.join('\n'));
// Inter only: no Plus Jakarta Sans and no display face.
assert(!/Plus Jakarta|--display/.test(css),'Plus Jakarta Sans is gone');
assert(!fs.readdirSync('web/fonts').some(f=>/jakarta/i.test(f)),'its files are gone');
assert.match(css,/@font-face\{font-family:'Inter'/);assert.match(css,/@font-face\{font-family:'JetBrains Mono'/);
// The tokens and their values in both themes.
assert.match(css,/--font-xs:11px;--font-sm:12px;--font-md:14px;--font-lg:16px;/);
assert.match(css,/--weight-regular:400;--weight-medium:500;--weight-semibold:600;/);
assert.match(css,/--line-title:1\.3;--line-compact:1\.4;--line-default:1\.5;--line-reading:1\.6;/);
assert.match(css,/--text-strong:#0F172A;--text-normal:#334155;--text-secondary:#52627A;--text-muted:#64748B;/);
assert.match(css,/@media\(prefers-color-scheme:dark\)\{:root\{--text-strong:#F1F5F9;--text-normal:#D5DCE7;--text-secondary:#A5B3C7;--text-muted:#94A3B8\}\}/);
// The older colour names follow the new darknesses, so one hierarchy holds everywhere.
assert.match(css,/--ink:var\(--text-normal\);[^}]*--muted:var\(--text-secondary\);[^}]*--placeholder:var\(--text-muted\)/);
// Text contrast of at least 4.5:1, measured in both themes: the darker emerald in light, a deeper indigo fill in dark.
assert.match(css,/@media\(prefers-color-scheme:light\)\{:root\{--ok:#047857\}\}/);
assert.match(css,/@media\(prefers-color-scheme:dark\)\{:root\{--accent-fill:#5b5ef0\}\}/);
// 12 px default text; titles strong; spoken content lighter than the notes, at the reading line height.
assert.match(css,/body\{margin:0;font:var\(--font-sm\)\/var\(--line-default\) var\(--sans\)\}/);
assert.match(css,/body\{color:var\(--text-normal\)\}/);
assert.match(css,/h1,h2,h3,h4,[^{]*\.entity-title[^{]*\{color:var\(--text-strong\)\}/);
assert.match(css,/#transcript \.dialogue-text,\.dialogue-text,[^{]*\.finding-card blockquote[^{]*\{color:var\(--text-secondary\);font-weight:var\(--weight-regular\);line-height:var\(--line-reading\)\}/);
console.log('Typography regression PASS: four sizes, three weights, Inter with technical mono only, no uppercase, the darkness hierarchy.');
