const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('web/app.js','utf8');
// Questions PR 7 (2026-12-19): Find answer sends nothing; an AI draft only for selected passages after a preview; an email
// draft that Atlanta never sends.
const panel=app.slice(app.indexOf('async function openQuestionPanel('),app.indexOf('\n// The questions in meeting notes'));
assert.match(panel,/found=\(await api\('\/api\/questions\/find-answer',askBody\(\)\)\)\.passages/);
assert.match(panel,/const keys=chosen\(\);if\(!keys\.length\)throw new Error\('Select the passages the draft may use\.'\);/,'no passage, no request');
const flow=panel.slice(panel.indexOf("const aiButton="),panel.indexOf("const findButton="));
assert(flow.indexOf("'/api/questions/ai-preview'")<flow.indexOf("'Send to AI'")&&flow.indexOf("'Send to AI'")<flow.indexOf("'/api/questions/ai-draft'"),'the preview comes first, the request only after Send to AI');
assert.match(flow,/'Atlanta sends '\+AtlantaUX\.count\(seen\.passages,'selected passage'\)\+' and the question to '\+seen\.model\+\(seen\.base_url\?' at '\+seen\.base_url:''\)\+'\. Nothing else is sent\.'/,'the model and its address');
assert.match(flow,/el\('summary','','The text that is sent · '\+seen\.characters\+' characters'\)/,'the exact text');
assert.match(flow,/api\('\/api\/questions\/ai-draft',\{\.\.\.askBody\(\),keys,approval:seen\.approval\}\)/,'the approval of the preview');
assert.match(flow,/putAnswer\(result\.answer,result\.cited\);/,'the draft fills the field; Save answers');
assert(!/question_meta|\/api\/work\/question'/.test(flow),'the draft saves nothing');
const mail=app.slice(app.indexOf('function questionEmail('),app.indexOf('\n}\n',app.indexOf('function questionEmail('))+2);
assert.match(mail,/'Atlanta does not send this email\. Review it, then copy it or open it in your mail app\.'/);
assert(!/api\(/.test(mail),'the email draft sends nothing and calls no server');
assert.match(mail,/open\.href='mailto:'\+encodeURIComponent\(toField\.value\.trim\(\)\)/);
console.log('Question find answer regression PASS: passages, preview before the AI request, draft into the field, email never sent.');
