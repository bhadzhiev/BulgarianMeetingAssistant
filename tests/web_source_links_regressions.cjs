const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const at=app.indexOf('function linkHost(');assert.notEqual(at,-1);
const ctx={URL};vm.runInNewContext(app.slice(at,app.indexOf('function sourceText(',at))+';this.t=tidySourceLinks;',ctx);const t=ctx.t;
// Raw tracking links in mail and source text read as their site; the full address stays the target (2026-12-19).
const long='https://emails.example.com/dc/'+'A'.repeat(80)+'=';
assert.equal(t('View as a web page <[[https://emails.example.com/v/abc=]]>'),'View as a web page [emails.example.com](https://emails.example.com/v/abc=)');
assert.equal(t('<[[https://www.example.com/security/business]]>'),'[example.com](https://www.example.com/security/business)','www. is left out of the name');
assert.equal(t('Obtain guidance\n<'+long+'>'),'Obtain guidance\n[emails.example.com]('+long+')');
assert.equal(t('See '+long+'.'),'See [emails.example.com…]('+long+').','a long bare address is shortened, its full stop stays text');
assert.equal(t('A [named link](https://example.com/a) stays'),'A [named link](https://example.com/a) stays','a Markdown link keeps its label');
assert.equal(t('short https://example.com/x stays'),'short https://example.com/x stays','a short address stays as it is');
const code='in code `https://example.com/'+'b'.repeat(70)+'` end';assert.equal(t(code),code,'an address in code stays code');
assert.equal(t('http://plain.example/'+'c'.repeat(70)),'http://plain.example/'+'c'.repeat(70),'plain http stays text, as the renderer does');
// The mail reader and the other source texts use it before the Markdown renderer, which escapes all HTML first.
assert.match(app,/function sourceText\(text\)\{const raw=\[\],box=el\('div','markdown compact source-text'\);box\.innerHTML=renderMarkdown\(htmlToMarkdown\(tidySourceLinks\(/);
console.log('Source links regression PASS: tracking links read as their site, Markdown links and code kept.');
