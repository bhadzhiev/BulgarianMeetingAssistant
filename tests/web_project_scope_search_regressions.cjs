// Project scope in Search & ask (2026-12-20, Ask Atlanta PR 2): related discussions only on request, marked; other names shown.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const nodes={'find-project':{value:''},'find-related-field':{hidden:true},'find-related':{checked:true}};
const c=vm.createContext({$:id=>nodes[id]??={}});vm.runInContext(slice('function findRelated(','async function runFind('),c);
assert.equal(c.findRelated(),false);assert.equal(nodes['find-related-field'].hidden,true,'no project: no choice');
nodes['find-project'].value='__none__';assert.equal(c.findRelated(),false);assert.equal(nodes['find-related-field'].hidden,true);
nodes['find-project'].value='lift';assert.equal(c.findRelated(),true);assert.equal(nodes['find-related-field'].hidden,false);
nodes['find-related'].checked=false;assert.equal(c.findRelated(),false,'off unless the person turns it on');
assert.match(html,/<label class="checkbox" id="find-related-field" hidden><input id="find-related" type="checkbox"> Include related discussions<\/label>/);
assert.match(html,/<input id="find-related" type="checkbox">/,'not checked by default');
for(const use of ["...(findRelated()?{related:'1'}:{})","api('/api/ask',{question,project,ai:false,related,scope})","body:JSON.stringify({question,project,related,scope,approval})",
 "'Also searched: '+result.also_searched.join(', ')","statusBadge({tone:'muted',label:'Related discussion'})","statusBadge({tone:'ok',label:'Put into the project'})"])assert(app.includes(use),use);
console.log('Project scope search PASS: related discussions only on request and marked, other names shown.');
