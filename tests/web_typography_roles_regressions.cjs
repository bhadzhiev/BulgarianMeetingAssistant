const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/style.css','utf8');
// Typography roles (2026-12-19, docs/typography.md): the sweep chose sizes by selector names; these rules follow the role
// table. Titles and names in lists are 12 px, section headings 14 px, titles and names take the strong darkness.
// Every rule with exactly this selector, joined (a selector can have several rules).
const rule=sel=>{const out=[];let i=-1;while((i=css.indexOf(sel+'{',i+1))!==-1){const prev=css[i-1];if(i>0&&!/[}\n\s]/.test(prev))continue;out.push(css.slice(i,css.indexOf('}',i)));}assert(out.length,sel);return out.join(' | ');};
for(const sel of ['.conversation-title','.review-queue-title','.tracked-task.task-tile .task-title','.tracked-task.task-tile-nested .task-title','.increment-thread .entity-title','.entity-card.compact .entity-title','.heading .subheading','.project-now h4','.discussion-topic h4'])
 assert(!/var\(--font-(md|lg)\)/.test(rule(sel)),sel+' is list text or a subsection: 12 px');
for(const sel of ['.empty-work h2,.empty-work h3','.today-start>h2','.calendar-agenda-heading h2','.answer-card h2','.today-up-next-title'])
 assert.match(rule(sel),/var\(--font-md\)/,sel+' is a section heading: 14 px');
for(const sel of ['h1','#page-header .heading h1','.entity-title','.dialogue-heading .dialogue-speaker','.review-queue-title','.card-heading h2,dialog section>h3,dialog .task-section>summary'])
 assert.match(rule(sel),/color:var\(--text-strong\)/,sel+' is a title or a name: strong');
// A transcript time is metadata: 11 px, regular, muted.
assert.match(rule('#transcript .dialogue-heading .dialogue-time'),/font-size:var\(--font-xs\)[^}]*font-weight:var\(--weight-regular\);color:var\(--text-muted\)/);
console.log('Typography roles regression PASS: list titles 12 px, section headings 14 px, titles strong, times muted.');
