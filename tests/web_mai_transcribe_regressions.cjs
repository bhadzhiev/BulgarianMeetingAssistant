const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const slice=(a,b)=>{const at=app.indexOf(a);assert.notEqual(at,-1,a);return app.slice(at,app.indexOf(b,at));};
const c=vm.createContext({URL});
vm.runInContext(slice('// Outside this Mac and its local network','function switchTab('),c);
const privacy=vm.runInContext('privacy',c);
// MAI Transcribe is a cloud speech provider; the privacy text names OpenRouter and the audio.
assert.match(html,/<option value="mai">Cloud · MAI Transcribe 2\.5 · OpenRouter<\/option>/);
const base={transcription:'mai',summarizer:'local',transcript_correction:'local',auto_title:false,title_provider:'local',local_ai_base_url:'http://localhost:1235/v1'};
assert.match(privacy(base),/^Audio and vocabulary terms are sent to OpenRouter for MAI Transcribe 2\.5 transcription\./);
assert.match(privacy({...base,summarizer:'openai'}),/Transcript text is sent to OpenAI for notes\./);
console.log('MAI privacy PASS: audio to OpenRouter is named.');
// Its own key: field, state, Forget button and request field. The configured API keeps its own key.
for(const id of ['openrouter-api-key','openrouter-key-state','forget-openrouter-key'])assert.match(html,new RegExp('id="'+id+'"'));
assert.match(app,/if\(\$\('openrouter-api-key'\)\.value\.trim\(\)\)body\.openrouter_api_key=\$\('openrouter-api-key'\)\.value\.trim\(\)/);
assert.match(app,/\$\('forget-openrouter-key'\)\.onclick=\(\)=>perform\(async\(\)=>\{const saved=await api\('\/api\/settings',\{openrouter_api_key:''\}\)/);
assert.match(app,/\$\('forget-openrouter-key'\)\.disabled=!state\.openrouter_api_key_configured/);
console.log('MAI key PASS: separate OpenRouter key field and Forget button.');
// Maximum privacy and the import approval treat MAI as cloud, like OpenAI and ElevenLabs.
assert.match(app,/if\(name==='private'\)\{for\(const id of CLOUD_FIELDS\)if\(\['openai','elevenlabs','mai'\]\.includes/);
assert.match(app,/CLOUD_FIELDS\.every\(id=>!\['openai','elevenlabs','mai'\]\.includes/);
assert.match(app,/\['openai','elevenlabs','mai'\]\.includes\(settings\.transcription\)/);
assert.match(app,/s\.transcription==='mai'\?'MAI Transcribe 2\.5 · OpenRouter'/);
console.log('MAI cloud PASS: privacy profile, import approval and processing name.');
