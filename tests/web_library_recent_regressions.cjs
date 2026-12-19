const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 2 (2026-12-19): the recent meetings and their project filter leave the sidebar for Library.
const sidebar=html.slice(html.indexOf('<aside'),html.indexOf('</aside>'));
assert(!sidebar.includes('id="library"')&&!sidebar.includes('id="project-filter"')&&!sidebar.includes('Recent meetings'),'the sidebar keeps only places to go');
const library=html.slice(html.indexOf('<section id="conversations"'),html.indexOf('<form id="conversation-filters"'));
assert.match(library,/<section id="recent-meetings" class="card recent-meetings" aria-labelledby="recent-meetings-title"><div class="recent-head"><h2 id="recent-meetings-title">Recent meetings<\/h2><label class="recent-filter-label" for="project-filter">Project<\/label><select id="project-filter" class="project-filter" aria-label="Filter recent meetings by project"><\/select><\/div><nav id="library" aria-label="Recent meetings"><\/nav><\/section>/);
// Library loses its Calendar and Search & ask tabs; both have sidebar entries. Import stays with the Library tabs.
const tabs=html.match(/<div id="library-tabs"[^]*?<\/div>/)[0];
assert.deepEqual([...tabs.matchAll(/data-library="([a-z]+)"/g)].map(m=>m[1]),['conversations','analytics']);
assert.match(app,/const LIBRARY_TABS=\['conversations','analytics'\];/);
assert.match(app,/LIBRARY_TABS\.includes\(which\)\?\$\('header-import'\):null/);
assert.match(app,/if\(LIBRARY_TABS\.includes\(which\)\)\$\(which\)\.prepend\(\$\('library-tabs'\)\);\$\('library-tabs'\)\.hidden=!LIBRARY_TABS\.includes\(which\);/);
assert.match(app,/const LIBRARY_VIEWS=\['conversations','calendar','find','analytics'\];/,'the addresses of Calendar and Search & ask stay');
assert.match(css,/\.recent-meetings #library\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(200px,1fr\)\);gap:8px\}/);
assert.match(css,/\.recent-meetings:has\(#project-filter\[hidden\]\) \.recent-filter-label\{display:none\}/);
console.log('Library recent regression PASS: recent meetings and their filter in Library, two Library tabs.');
