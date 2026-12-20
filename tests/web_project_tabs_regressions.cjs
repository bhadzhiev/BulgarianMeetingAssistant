const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/style.css','utf8'),app=fs.readFileSync('web/app.js','utf8');
// Navigation PR 7 (2026-12-19): project tabs, settings in the ⋯ menu, the selector in the page header.
const tabs=html.match(/<div class="tabs" id="workspace-tabs"[^]*?<\/div>/)[0];
assert.deepEqual([...tabs.matchAll(/data-section="([a-z]+)">([^<]+)</g)].map(m=>m[2]),['Overview','Work','Meetings','Conversations','Timeline']);
assert.match(html,/<div class="menu-items"><button type="button" data-project-section="sources">Sources<\/button><\/div>/,'Project settings is no section (2026-12-20)');
assert.match(html,/<div class="heading"><h1>Projects<\/h1><p class="subheading">[^<]+<\/p><select id="workspace-project" aria-label="Project workspace"><\/select><\/div>/,'the selector is part of the page header');
assert.equal((html.match(/id="workspace-project"/g)||[]).length,1);
const page=app.slice(app.indexOf('function renderWorkspace('),app.indexOf("}else if(workspaceSection==='meetings')"));
assert(!page.includes("el('details','project-settings')"),'the Overview has no settings section');
assert(!page.includes("workspaceSection==='settings'"));
assert(!page.includes("el('section','project-settings')"));
assert.match(app,/const extraSection=\{sources:'Sources'\}\[activeSection\];/);assert.match(app,/workspaceSection=!q\.get\('section'\)\|\|q\.get\('section'\)==='settings'\?'overview':q\.get\('section'\);/,'an old settings address opens the Overview');
assert.match(app,/if\(workspaceSection!=='overview'\)q\.set\('section',workspaceSection\);/,'the settings have an address');
assert.match(css,/\.page-header>\.heading>#workspace-project\{flex:0 1 280px;min-width:160px;width:auto;margin:0 auto 0 0\}/);
console.log('Project tabs regression PASS: five tabs, project actions in the menu, the selector in the header.');
