// The browser repairs a broken page without a word, and a repeated key in an object wins without a word (2026-12-17).
const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
assert.equal(html.split('</html>').length,2);assert.equal(html.split('</html>')[1].trim(),'','nothing stands after the page');
assert.match(html,/<\/body>\s*<\/html>\s*$/);
const icons=app.match(/const ICON_PATHS=\{(.*)\};/)[1],names=[...icons.matchAll(/(?:^|,)(\w+):'/g)].map(m=>m[1]);
assert.ok(names.length>20&&names.includes('star'));assert.deepEqual(names.filter((n,i)=>names.indexOf(n)!==i),[],'each icon has one shape');
// Every close mark in a dialog is the same icon; ux.js gives the style to each button whose label starts with Close.
const marks=[...html.matchAll(/<button id="([\w-]+)"([^>]*)>(×|<svg[^>]*><path d="M6 6l12 12M18 6L6 18"\/><\/svg>)<\/button>/g)];
assert.ok(marks.length>=19);
for(const [,id,attrs,face] of marks){assert.notEqual(face,'×',id+' uses the icon');assert.match(attrs,/aria-label="Close/,id+' gets the close style by its label');}
assert.match(html,/id="github-draft-meeting" type="checkbox" checked> Meeting name<\/label>/,'the terminology list says Meeting name');
assert.match(fs.readFileSync('web/ux.js','utf8'),/querySelectorAll\('dialog button\[aria-label\^="Close"\]'\)\)close\.classList\.add\('dialog-close'\)/);
console.log('Page structure PASS: one closed page, one shape for each icon, one close mark.');
