const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/style.css','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
// Collected evidence (2026-12-19): added, removed and edited diff lines each have their kind; a description renders Markdown.
class Node{constructor(tag,cls='',text=''){this.tag=tag;this.className=cls;this.textContent=text;this.children=[];}append(...n){this.children.push(...n);}}
const ctx={el:(t,c,x)=>new Node(t,c,x),markdownBlock:t=>new Node('div','markdown',t)};
vm.runInNewContext(slice('function diffKinds(','// A long saved quote')+';this.diffKinds=diffKinds;this.diffBlock=diffBlock;this.descriptionBlock=descriptionBlock;this.evidenceSource=evidenceSource;',ctx);
const k=t=>ctx.diffKinds(t.split('\n'));
assert.deepEqual(k('@@ -1,3 +1,3 @@\n same\n-old\n+new\n same'),['hunk','ctx','edit-del','edit-add','ctx'],'a removed line that an added line follows is an edit');
assert.deepEqual(k('+only new\n context\n-only old'),['add','ctx','del'],'a lone add or remove keeps its own kind');
assert.deepEqual(k('-a\n-b\n+c'),['edit-del','edit-del','edit-add'],'a run of removed lines and its added lines are one edit');
assert.deepEqual(k('--- a/x\n+++ b/x\n-x'),['ctx','ctx','del'],'file headers are not changes');
assert.deepEqual(k('File: a.md\nStatus: modified\n@@ -1 +1 @@\n ctx'),['meta','meta','hunk','ctx'],'the label lines before the first hunk are labels');
const diff=ctx.diffBlock('@@ x @@\n+a\n-b');
assert.deepEqual(diff.children[0].children.map(n=>n.textContent),['Added','Removed'],'the legend names only the kinds in this diff');
assert.equal(diff.children[1].children.map(n=>n.textContent).join(''),'@@ x @@\n+a\n-b\n','the text stays as it was, line by line');
const desc=ctx.descriptionBlock('PR #48: feat: queue\nPR description (intent, not proof):\n## Change\n\n- **one**');
assert.equal(desc.children[0].textContent,'PR #48: feat: queue · PR description (intent, not proof)','the label lines stay as one note');
assert.equal(desc.children[1].textContent,'## Change\n\n- **one**','the rest goes to the Markdown renderer');
assert.equal(ctx.evidenceSource({kind:'other',text:'x'}).tag,'pre','another kind keeps the plain block');
assert.match(css,/\.diff-edit-del,\.diff-edit-add,\.diff-key\.diff-edit\{color:var\(--warn-ink\);background:var\(--warn-soft\)\}/);
assert.match(css,/\.diff-add,\.diff-key\.diff-add\{color:var\(--ok\);background:var\(--ok-soft\)\}/);
assert.match(css,/\.diff-del,\.diff-key\.diff-del\{color:var\(--danger-ink\);background:var\(--danger-soft\)\}/);
assert(css.indexOf('/* Collected evidence (2026-12-19)')<css.indexOf('/* One button scale'),'the button scale stays the last word');
console.log('Report evidence regression PASS: added, removed and edited lines, legend, Markdown description.');
