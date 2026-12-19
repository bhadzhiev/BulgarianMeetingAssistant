const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
// Source text with HTML (2026-12-20): GitHub, Gmail and Chat text may mix Markdown and HTML. The tags become formatting,
// but nothing of the HTML is kept as written: no scripts, no handlers, no styles, no remote images, only https links.
const pick=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const c=vm.createContext({});
vm.runInContext(pick('function inlineMarkdown(','// Rendered markdown for texts')+pick('function linkHost(','function sourceText(')+';this.go=t=>{const raw=[];return renderMarkdown(htmlToMarkdown(tidySourceLinks(t),raw),raw);}',c);
const go=t=>c.go(t);
// Formatting from HTML.
assert.equal(go('<p>Bumps <a href="https://github.com/x/y">y</a> from <code>1.0</code> to <strong>2.0</strong>.</p>'),
 '<p>Bumps <a href="https://github.com/x/y" target="_blank" rel="noopener noreferrer" tabindex="0">y</a> from <code>1.0</code> to <strong>2.0</strong>.</p>');
assert.equal(go('<details>\n<summary>Release notes</summary>\n<ul>\n<li>Fix one</li>\n<li>Fix two</li>\n</ul>\n</details>'),
 '<details class="source-fold"><summary>Release notes</summary><ul><li>Fix one</li><li>Fix two</li></ul></details>');
assert.equal(go('<h2>v2</h2><blockquote><p>Quoted</p></blockquote>'),'<h2>v2</h2><blockquote><p>Quoted</p></blockquote>');
assert.equal(go('One<br>Two &amp; three'),'<p>One<br>Two &amp; three</p>');
assert.equal(go('Text <!-- hidden note --> end'),'<p>Text  end</p>','comments disappear');
// Markdown alone stays as before, and code keeps its tags as text.
assert.equal(go('**Bold** and `<div>` stay'),'<p><strong>Bold</strong> and <code>&lt;div&gt;</code> stay</p>');
assert.equal(go('```\n<script>x</script>\n```'),'<pre><code>&lt;script&gt;x&lt;/script&gt;</code></pre>');
// Nothing harmful survives.
for(const attack of ['<script>alert(1)</script>','<img src=x onerror=alert(1)>','<a href="javascript:alert(1)">x</a>','<details open ontoggle="alert(1)"><summary>s</summary></details>',
 '<a href="https://ok.example" onclick="alert(1)" style="color:red">ok</a>','<iframe src="https://evil.example"></iframe>','<style>body{display:none}</style>','<img src="https://tracker.example/p.gif">','<form action="https://evil.example"><input name=x></form>']){
 const html=go(attack);
 assert(!/<(script|iframe|style|form|input|img)\b/i.test(html),attack+' → '+html);
 assert(!/\son\w+=/i.test(html)&&!/javascript:/i.test(html)&&!/style=/i.test(html),attack+' → '+html);
}
assert.match(go('<img src="https://tracker.example/p.gif" alt="chart">'),/<a href="https:\/\/tracker\.example\/p\.gif"[^>]*>Image: chart<\/a>/,'an image is a link; nothing loads by itself');
assert.match(app,/function sourceText\(text\)\{const raw=\[\],box=el\('div','markdown compact source-text'\);box\.innerHTML=renderMarkdown\(htmlToMarkdown\(tidySourceLinks\(String\(text\|\|''\)\.replace\(/);
// GitHub details: a user name in code inside a link, a Markdown image, comment lines and one list per run of items.
assert.equal(go('by <a href="https://github.com/u"><code>@user</code></a>'),'<p>by <a href="https://github.com/u" target="_blank" rel="noopener noreferrer" tabindex="0"><code>@user</code></a></p>');
assert.equal(go('![Score](https://example.com/badge.svg)'),'<p><a href="https://example.com/badge.svg" target="_blank" rel="noopener noreferrer" tabindex="0">Image: Score</a></p>');
assert.equal(go('[![Compatibility score](https://example.com/b.svg)](https://docs.example.com/x)'),'<p><a href="https://docs.example.com/x" target="_blank" rel="noopener noreferrer" tabindex="0">Compatibility score</a></p>','a badge in a link is one link');
assert.equal(go('<ul>\n<li>One</li>\n\n<li>Two</li>\n\n<li>Three</li>\n</ul>'),'<ul><li>One</li><li>Two</li><li>Three</li></ul>');
const page=pick('function sourceText(','\n}\n')||app.slice(app.indexOf('function sourceText('),app.indexOf('return box;}',app.indexOf('function sourceText('))+12);
assert.match(page,/\.replace\(\/\^\[ \\t\]\*\\\[\\\/\\\/\\\]:\\s\*#\.\*\$\/gm,''\)/,'comment lines go');
console.log('Source HTML regression PASS: HTML becomes formatting, folds open and close, nothing harmful survives.');
