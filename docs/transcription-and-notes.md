# Transcription, AI notes and analytics

## Transcription and notes

**Audio preparation before final transcription** in Settings → Recording has three options:
**Off** (default, including older meetings), **Light** and **Strong**. Light removes low-frequency rumble,
reduces steady noise gently, balances levels with gain capped at 2×, and limits output peaks.
Strong replaces the gentle denoiser with RNNoise (FFmpeg `arnndn`, the "leavened-quisling" model for
voice in a noisy room, about 300 KB, downloaded into `models/` on first use at a pinned revision).
It removes more fan, traffic and room noise, but it can also change voices. In a synthetic check
with one Bulgarian sentence, Strong lowered word errors with fan-like noise and raised them with
white noise. Whisper is trained on noisy speech, so compare Original and Prepared audio and the
transcript on your own recordings before you keep Strong. Without its model, Strong stops with a
clear reason; it never changes to another profile silently.
It does not remove pauses, change speed or promise to repair clipped or reverberant speech.
Both local and cloud final transcription can use it; live captions are unchanged.

The original `recording.wav` and raw tracks stay unchanged. After successful transcription,
`transcription.wav` holds the prepared 16 kHz mono audio with exactly the same number of samples.
The playback selector switches between **Original recording** and **Prepared for transcription**;
both are downloadable from Files. Metadata records the profile and source. Switching Off and
successfully transcribing again uses the original and removes the prepared audio. The prepared audio
takes about 115 MB per hour and can be made again from `recording.wav`, so `versions/` keeps only the
metadata of an earlier preparation, and library archives leave `transcription.wav` out. A temporary
prepared file that a crash leaves behind is removed when the app starts.
If preparation or transcription fails, prior published output stays available and the temporary
prepared file is removed. Fix the cause or choose Off before retrying; there is no silent fallback.

For online recordings with both raw tracks, only the microphone gets rumble removal, denoising
and level balancing; system audio is resampled and mixed with it before the final limiter.
Imported or older recordings without both raw tracks use the saved mixed recording instead.
Processing is streamed through ffmpeg, so it does not hold the full recording in memory.

Synthetic tests check sample count, alignment, rumble reduction, silence, separate-track handling
and failure isolation. Recognition improvements on real Bulgarian meetings remain unmeasured;
compare both modes using `benchmarks/README.md` before choosing Light as your usual setting.

**Settings** controls the next recording and manual processing/retries. A recording keeps
the settings it started with for automatic processing.

- **Local transcription:** Whisper through pywhispercpp, Bulgarian language, no translation.
  Default `large-v3-turbo`; `large-v3`, `medium`, and `small` are also available. Models download
  into `models/` on first use. Expect about 1.6 GB for turbo and 3.1 GB for full large-v3.
- **Voice detection (VAD):** on by default. The final local pass uses the Silero model of
  whisper.cpp (under 1 MB, downloads into `models/` on first use) to skip silence. On silence,
  Whisper can invent text such as "Абонирайте се!"; VAD stops this and makes timestamps more exact.
  Live captions and Parakeet use the ONNX release of the same Silero version (v5.1.2, about
  2.3 MB, through `onnxruntime`). Live captions send only the detected speech to Whisper instead of
  everything above a loudness threshold, so steady noise no longer starts a caption. With Silero, a
  short answer that only repeats vocabulary terms (for example "Kubernetes.") is kept. Parakeet skips
  chunks without speech and trims each chunk to its speech. In a synthetic check with 20 s of fan noise
  between two sentences, live captions decoded half as much audio and kept both sentences whole;
  Parakeet finished 2.3× faster. If a model or `onnxruntime` is unavailable (for example on macOS 13,
  which the current `onnxruntime` wheel does not support), transcription continues as before and the
  reason is saved in `transcript.metadata.json` or `live-caption.log`. Turn it off in
  **Settings → Recording**.
- **Hallucination filter:** the app removes known Whisper inventions (subtitle credits,
  "subscribe" and "thanks for watching" phrases) and loops where one phrase repeats four or more times.
- **Vocabulary:** enter names and terms in **Settings → Recording → Vocabulary for transcription**.
  Whisper gets them with the known speakers as a prompt. This helps with words such as Terraform
  or OIDC. A prompt makes Whisper timestamps unreliable, so the final pass then runs two times:
  the first pass gives the segments and timestamps, the second gives the words. The app aligns
  the words to the segments. If the two passes differ too much, the first text stays.
  Live captions use the same prompt and drop captions that only repeat it.
- **Names that Atlanta knows:** each transcription, correction and set of notes also gets the names
  and aliases of People, the project names and the repository names. They are added after your
  vocabulary when the vocabulary does not have them yet. A name over 50 characters or 5 words is
  left out (the Scribe limit). The saved vocabulary does not change.
- **Learn from corrections:** when you correct a term in the text of a task or a decision (for
  example "Ex Am Pull" to "example.org"), Atlanta offers to add it: "Add “example.org” (heard as
  “Ex Am Pull”) to the vocabulary?". **Add to vocabulary** saves `example.org | Ex Am Pull`.
  Only short replacements count (up to 3 words); a rewrite or a speaker name offers nothing.
- **Named speakers in the notes:** when you name a speaker (for example SPEAKER_00 as Мария), the
  saved notes get the name too, without AI: "SPEAKER_00 да провери" becomes "Мария да провери",
  also as the task owner. The tasks and decisions of the meeting follow, unless you changed their
  text yourself. Quotes keep the words that were said. Reviews that you confirmed still hold.
- **Cloud transcription:** sends recorded audio chunks to OpenAI; requires an API key and
  incurs API charges. Default model is `gpt-transcribe`, configurable in Settings. Cloud
  timestamps indicate approximate audio chunk boundaries, not word alignment. See the
  [official file-transcription guide](https://developers.openai.com/api/docs/guides/speech-to-text).
- **Configured API notes:** use the OpenAI-compatible API configured in **Settings → Notes →
  Configured API**. Defaults: `http://localhost:1235/v1`, model `qwen3.5-9b`. Click **Load available
  models** and enter a text/chat model ID exposed by your server. This one endpoint/model powers
  summaries, decisions, task extraction, open questions, and meeting titles.
- **A cloud configured API**, for example Kimi Platform (`https://api.moonshot.ai/v1`): enter its
  **API key**. The app saves it in macOS Keychain and sends it only to that endpoint; the OpenAI key
  never goes there. An address outside this Mac and its local network shows a warning, and the
  privacy text names the host that receives meeting text. Without a key, processing stops before it
  starts. When the server refuses the key (HTTP 401), the error says so: enter the key again, save, and click
  **Load available models** to test it. `LOCAL_AI_API_KEY`, if set before the app starts, is used instead and is not saved.
- **Model context** (advanced; always shown for a cloud API) is the context of the served model. Up to 16,384 tokens, a long
  meeting goes in parts of 10,000 characters. A larger context takes the meeting in larger parts, up
  to 400,000 characters, so a cloud model usually reads the whole meeting at once. A part is never
  larger than what the context leaves after the output limit and the notes instructions (their size is
  measured for each run, with your saved instructions). Settings refuse an output limit that leaves less
  than 6,000 tokens of the context. Other AI requests use the same context: team analysis lowers its
  output limit to the room that is left (and **Analyze** stops before sending when the meeting does not fit), task titles and 1:1 review preparation send smaller batches,
  and a request that leaves less than 1,024 tokens for the answer stops before it is sent. For a cloud
  API the JSON schema counts too; a local server uses it as a grammar, so there it does not count.
- **Load models** sends the saved API key only when the address is the saved address. A new address
  gets no key: save the key first, or type the model name. A refused request says that the endpoint
  asks for authentication.
- **Temperature** (advanced; always shown for a cloud API): **0** gives the same answer for the same input. Kimi K3 models accept
  only their own value; choose **Server default** for them. Keep reasoning on **Automatic** for Kimi.
  With thinking on, Kimi K3 models used the full 16,384-token output limit and returned no notes.
  Keep your model server running. It must accept unauthenticated requests on this endpoint.
  JSON schema is the default; choose JSON object or Prompt only if your server needs it.
  All modes still validate generated notes and task evidence timestamps before saving.
  A text over its limit (a topic name, a reason) is cut at a word boundary, and extra summary
  paragraphs, observations or topic points are left out. A task without a moment in the recording
  is left out, and the processing status says how many. One such answer does not stop all the notes.
  The Prompt Lab test applies the same repair and checks.
  Reasoning effort defaults to **Automatic**: Qwen3.5 notes, transcript correction and titles
  send `reasoning_effort=none` before the first request. The same applies to models on a
  cloud (non-local) API, except Kimi K3 models, which always think and reject `none` — there
  Atlanta sends their lightest valid effort, `low`. Selected-email analysis resolves Automatic
  to Off for Qwen3.5 and shows the effective reasoning/output limit before approval. Other models
  keep the server default. Explicit Off/Low/Medium/High choices are kept. Choose
  **Server default** if your endpoint does not accept `reasoning_effort`. The shared maximum output defaults to
  4096 tokens (including reasoning on many servers). Truncated responses are rejected.
  Local requests allow up to 10 minutes for slower inference.
  Requests never fall back to a cloud provider. A remote base URL sends transcript text
  to that server; use localhost to keep text inference on this Mac.
  Live captions and local final transcription continue using Whisper.
- **Cloud notes:** sends transcript text to OpenAI. Default `gpt-4.1-mini`, configurable.
- **No notes:** saves the transcript only. Generate notes separately later.

The recording screen includes a **Live transcript**, enabled by default. Local Whisper
updates provisional text approximately every 2.5 seconds of new audio plus inference time,
then commits phrases after a pause or a 12-second window. The interface refreshes once per
second and follows new text unless you scroll up. Online captions include the Mac audio
track as well as the microphone. Pausing flushes the current phrase; resuming continues
on the same timeline.

Live captions always run locally, including when cloud final transcription is selected.
Choose their Whisper model in Settings and use **Show live transcript while recording**
to enable/disable them for the next meeting. On first use, model downloading/loading delays
the first captions. `large-v3-turbo` is the default; slower hardware may need `medium` or
`small`. Actual delay has not been benchmarked on real meeting audio. The UI shows a
catch-up indicator if processing falls behind.

Caption inference runs in a separate process and reads bounded snapshots of already-saved
audio. A caption failure does not stop recording. Live drafts are saved separately as
`live-transcript.json` and `live-transcript.md`; `live.json` holds current display state.
Final transcription still uses the full saved recording and does not overwrite the draft.
If recording stops while captions are far behind, final processing covers the remaining audio.
The worker has up to 15 seconds to finish before the app ends it to release model memory. Live and final processing share one model slot so model jobs do not compete for memory.
Capture uses a separate disk-writing thread and does not wait for transcription.
Long audio is processed in bounded chunks, preferring a quiet boundary near each split.
Long transcripts are extracted in parts of about 10,000 characters, then consolidated with the same
selected AI provider. A part fits a 16k-token local model context with its answer.
The global summary has at most six points; tasks and decisions have no fixed count limit. If the
model keeps skipping one source, that source stays as its own point instead of failing the merge.
Discussion topics of the parts merge by name without AI: one topic for one name, with the points of
every part.
Each statement goes into one section only, in this order: decisions, tasks, updates, the sections
of the meeting type, needs decision, open questions, next steps, discussion, observations, summary. The model
writes the sections in this order too, so the summary comes last. The summary does not repeat
tasks, decisions, updates or questions. A task title has 6–12 words (at most 15): owner, action
and object. Each task also has a description (`details`): 1–4 short sentences with the scope,
conditions, contacts or expected result that the transcript says, or null when it says nothing more.
A person edits the title and the description in the task panel. "Update notes" offers a new
description of an existing task as a change; an empty one never clears it.
Older tasks that are only one line get titles in My Work → **Add titles**: the dialog names the
AI endpoint and the number of tasks first (accepted, visible tasks only), the AI writes a short title
for each, the old text becomes the description, and only the titles a person keeps are saved. A guess ("може би ще го дам на Иван") is an open question,
not a task. A first-person commitment ("ще изпратя Иван при Мария") is a task of the speaker, not a
decision. The sections of the meeting type and the updates do not repeat a decision or a task.
Since 13.11.2026 the summary is an overview for a person who was not at the meeting: up to four
paragraphs, one for each main line of the meeting, of 1–3 sentences each. A paragraph can name a main
decision or task, but it does not list them. A wish without an agreed
action ("искам някой ден да говоря с Иван") is not a task. The summary and discussion limits (one
paragraph or topic for each 5 minutes) use the length of the part, not its last timestamp. Observations say what was said, not
why; a guess about disagreement is only a neutral question. Observations are at most three work risks; they never judge a person. Known participant
names keep their exact spelling in every statement. Another name of a person in People (for
example a short name) becomes the People name in the statements, task text and owner.
Vocabulary variants (`PacketFence | PacketFancy`) become the preferred
spelling in the generated notes; the transcript keeps the recognized text.
Consolidation selects an existing task or decision instead of rewriting its owner or deadline.
Different owners, dates, negations, numbers and environments veto a proposed merge. Similarity
is only a candidate search, never an automatic deletion rule. Expand **Consolidation evidence**
in Review or Notes to see the original statements and transcript moments; AI grouping still
requires human review and is not a guarantee of semantic equivalence.

A small model can skip, repeat or invent one ID in its answer. Consolidation repairs that before
its strict check: a skipped ID stays its own group, a repeated ID counts once and an unknown ID is
dropped. Nothing new is merged by the repair, and the audit counts the repairs.
Inputs and requests are bounded. If consolidation fails, the notes keep every part as extracted,
so some statements may appear twice, and a warning names the reason. Saved notes remain unchanged:
the unmerged notes wait for review like any new run. **Generate notes** retries and reuses the
completed parts. Cancelling still saves nothing. Editing only the consolidation prompt reuses
completed extraction. The new **Meeting notes consolidation** prompt is editable in Settings
and participates in prompt snapshots and reprocessing previews. Rerunning existing notes
creates a review proposal and preserves manual edits until accepted. Original recordings and
transcripts are unchanged by consolidation.

The meeting header has a title row: the title, the state, one button for the next step (for example **Transcribe** or
**Generate notes**), **＋ Task**, **Email** and **⋯**. Under it, one facts line shows the date, the duration, the
participants, the editable **Project** and **Type** chips and **Calendar ✓** once the event is saved. A pending or failed
calendar sync and every error stay visible as notices. Then come the playback and the tabs.

The **⋯** menu has Edit title, Generate title, Update calendar event, Follow-up email, Processing details (it opens the
end of the Analytics tab), Reprocess, Correct transcript, Generate notes, Files & exports, then AI instructions and
Prepare the next meeting, and Delete meeting last.
The tabs stay at the top of the window when you scroll.

From a saved meeting you can:

- Play the recording or click a transcript timestamp to seek.
- Read the notes as lists. Click a timestamp in the notes to see that moment in the transcript.
- A summary paragraph joins facts said at different moments. Next to its main moment, **Also at** lists up to
  four more moments, one for each fact, in the order of the meeting. In **Edit notes**, remove a moment with its
  **×** button. Notes saved before this change have one moment for each paragraph.
- Click **Create task** on a task line of the notes to add it to My Work (see `docs/my-work-and-sources.md`).
- Tick a task as done directly in **My Work**.
- Correct transcript text and manually label speakers, then **Save corrections**.
- Choose speakers from the shared list of known speakers. Known speakers show a coloured badge.
- Delete the meeting with **More ▾ → Delete meeting**. You can also delete its Google Calendar event.
- Click **Edit** to change summaries, decisions, tasks, owners, deadlines, and source timestamps, then **Save notes**.
- Search meeting names and saved transcripts, rename a meeting, and export audio/Markdown/JSON/SRT.
- Reprocess (transcribe again) with the current settings or generate notes independently.

### Listen to a moment

Every time next to a meeting moment is a start/stop control: **▶** plays from that
moment, **■** stops it. Only one moment plays at a time; starting another stops the
first. The control is in the transcript, speaker review, notes and analytics of a
meeting, and also outside the meeting: task and decision sources in My Work and
Projects, the project trace and events, Prepare me and Search & ask. You listen in
place; the page does not change. A note's source plays only its cited segment, and
a saved excerpt plays only its time range. In the open meeting the control uses
the meeting's player, so its position stays in sync. Opening a meeting from a link
shows the moment in the transcript without starting playback. Meetings without a
recording (for example, imported transcripts) show the control as unavailable.

### Conversation analytics

Saved meetings have an **Analytics** tab for speaking time. The Library's **Analytics**
view aggregates speaking time across recordings, with date and speaker filters. These are
descriptive statistics, not employee scores. Speech intervals are not conversational turns.
The question checkbox queue and topic-hit counters are not shown (2026-11-14); saved data stays.

- **Offline speaker diarization and talk time.** After transcription, optional
  `pyannote/speaker-diarization-community-1` processing creates `speaker-timeline.json`.
  Local Whisper can retain experimental word-sized boundaries and split the final text at
  speaker changes. The exclusive speaker turns align the text; the regular, overlapping timeline
  remains the source for talk-time statistics. Old, cloud or edited transcripts without matching
  word boundaries keep segment-overlap assignment; no word times are fabricated. Talk time is calculated from merged speaker intervals, not transcript lengths;
  silence is excluded. The view includes turns, talk percentage, longest monologue,
  average turn length, and question count. Overlapping intervals for the same speaker are
  merged first. Simultaneous speech by different speakers counts toward each speaker.
- **Speaker review after the meeting.** Open the Transcript tab, find **Speakers · after recording**,
  listen from an example and use **Apply name**. The name applies to that voice throughout this
  meeting, with a transcript revision check to reject stale reviews. A voice suggestion can
  propose a name from earlier meetings (see **Voice suggestions**). Names already confirmed are
  not overwritten by a speaker retry.
  **Identify speakers after recording** retries this stage without rerunning Whisper or correction.
  Re-running Analytics uses saved text and timelines only; it never starts speaker separation.
  Runtime/model errors appear next to the transcript; model dependencies are checked without
  importing torch during recording. An installed runtime does not prove model access.
- **Speaker renaming.** Changing a generic label such as `SPEAKER_00` to a person's name
  updates every matching segment and timeline interval in that meeting, then rebuilds its
  analytics. Generic IDs are not assumed to represent the same person in other meetings.
- **Voice suggestions.** Speaker separation also saves a voice print for each speaker in
  `voiceprints.json`: the mean speaker embedding of up to 60 s of the speaker's longest turns.
  When a speaker has a name, the print learns that name. A new meeting then shows
  "Sounds like …" for an unnamed speaker, with **Use** to apply the name. A suggestion needs a
  similarity of at least 0.75, at least 10 s of audio, and a gap of 0.10 to another voice.
  Only confirmed People aliases join names into one candidate. Similar voices belonging to
  different people remain rivals. A changed speaker timeline invalidates the old print until
  it is learned again. Nothing changes until you apply a suggestion. The observed scores
  (0.82–0.90 for the same person, at most 0.68 for different people) are not identity guarantees.
  **Settings → Voices → Learn voices from saved meetings** makes prints for meetings that were
  separated before this feature. The prints stay on this Mac and are deleted with the meeting.
- **Retained analytics data.** Topic matching and punctuation-based question detection remain
  in cached analytics and APIs for compatibility. They are not an unanswered-work queue and do
  not appear in the reading interface. Earlier answer markings are preserved by reanalysis.
- **Cross-meeting analytics.** Shows speaking time, speech intervals and meeting coverage.
  Meetings without generated analytics are omitted until reanalyzed. Descriptive intervals
  should not be compared with the transcript turn counts used by private team analysis.

Diarization is optional and is not required for recording, transcription, or notes. To enable
its model, install the extra dependencies in the app's virtual environment and provide a
Hugging Face token through the environment (never in meeting settings or files):

```sh
.venv/bin/python -m pip install -r requirements-diarization.txt
export HF_TOKEN=your_hugging_face_token
```

Accept the model's access conditions on Hugging Face if requested. The first model load may
download model files. Processing uses Apple MPS when available and otherwise CPU. Diarization
or analytics failures do not mark an otherwise successful transcript/notes job as failed.
Imported transcripts receive topic and question analytics but no invented talk-time data.
For a desktop bundle, install the extras in the **packaging environment** and build with
`python scripts/build_desktop.py --with-diarization`. Installing them in a separate venv does not
add them to an already frozen application. The build includes pyannote/torch dependencies, not a
Hugging Face credential or gated model weights. A local Hugging Face login (`hf auth login`) can
provide model access; alternatively supply `HF_TOKEN` to the app process. The login needs access
to the gated model and its required submodels. Credentials are never included in library archives.

`transcript.before-speakers.json` keeps the pre-separation text, and `transcript.alignment.json`
keeps native estimated word units. Both are included in library archives and downloadable Files.
Retranscribing archives the old artifacts. Original segment starts remain available so existing
notes keep their timestamp references. The worker reuses a private, rebuildable matplotlib cache
outside meeting archives instead of rescanning macOS fonts on every speaker job. AI correction keeps a separate `transcript.raw.json`
with the same turn layout for per-row restoration. Numbers, negations and known participant names
are protected from AI rewrites; this is a guard, not proof of semantic equivalence.

Real meeting diarization accuracy and MPS inference have not been measured by the automated
suite; verify a short recording before relying on speaker statistics.

### AI correction of the transcript

After you stop a recording, processing runs in this order: Whisper transcription,
optional diarization, AI correction, notes, analytics, then any calendar automation. Set the provider in **Settings → Recording → AI correction after
transcription**: **Configured API** (default), **Cloud · OpenAI**, or **Off**.

- The model fixes spelling, punctuation, capital letters, and words that were heard wrong.
  It uses the known speakers for the spelling of names. A misspelled name may become the name
  ("Мариа Петрова" → "Мария Петрова"). A name may not go away, may not appear from other words,
  and may not become another person. A short name (under 6 letters) keeps its form.
- Timestamps and speaker labels never change. The model gets numbered segments and must return
  the same segments. If it does not, the correction stops and the Whisper text stays.
- A segment that changes too much keeps the Whisper text. The limit is a similarity below 60 %
  or a length change of more than −40 % / +50 %. The transcript tab shows how many changes
  the app refused.
- The app keeps the Whisper text in `transcript.raw.json`. Corrected segments have a green mark
  and an **AI ↺** button. Hover over the button to see the original. Click it to restore the
  segment, then click **Save corrections**.
- If the correction fails, processing continues with the Whisper text, and the meeting shows
  the reason. Click **⋯ → Correct transcript** to try again. A manual run corrects the current
  text, including your own corrections.
- Cloud correction sends the transcript text to OpenAI and uses the cloud notes model.

A test with `qwen3.5-9b` on a short Bulgarian sample took 8 seconds. It fixed spelling,
punctuation, and names, but it missed one misheard word. Long meetings take longer.
Correction quality on real meeting audio has not been measured.

### Meeting notes and task tracking

A saved meeting has these tabs, in this order: **Summary**, **Notes** (summary, questions for
your decision, private observations), **Team analysis**, **Transcript**, **Tasks & decisions** (decisions,
tasks, unresolved questions, agreed next steps) and **Analytics**. A daily adds **After the daily** first.
**Summary** (2026-12-18) reads the saved notes in two columns: the summary, decisions and unresolved questions
on the left; the tasks of the meeting and the agreed next steps on the right. It has no Edit or Delete; a point
keeps its moment, a task its round control and a note line its **Create task**. A meeting with notes opens on
**Summary**, a meeting without notes on **Transcript**, and an address without a tab opens the same first tab.
The transcript shows the time of each turn in a column of its own. Generated notes contain these sections:

The **Notes** tab starts with an overview: the named speakers (**Present**) and the number of
tasks, decisions and open questions (**Holds**). Click the numbers to open **Tasks & decisions**.
Speaker labels that nobody named (`SPEAKER_00`) are not listed. When the tasks have more than one
owner, **Tasks & decisions** groups them by owner. A linked task uses its current owner; tasks without
an owner come last. A note at the end of the **Notes** tab says that the AI wrote the notes from the
recording, and that each point links to its source moment.

- **Summary** and **Decisions**.
- **Discussion:** the details of the meeting by topic, in the **Notes** tab after the summary: facts,
  numbers, limits, options and who said what, which are no decision, task or question. Each topic has
  2–8 points; each point has its source moment. Edit, add or remove topics and points in the notes
  editor. A new AI run offers each changed topic as one change. Search finds a point by its words or its
  topic. Notes from before 13.11.2026 have no discussion. **Earlier on this topic** under a topic shows
  up to three earlier meetings with the same topic and their first points. Topics match by a shared
  product, system or place name, or by an almost identical name. A meeting with a project looks only in
  that project. No AI request is sent.
- **Next steps:** agreed process steps, for example a follow-up meeting.
- **Questions for your decision:** items that wait for a decision and were not decided.
- **Tasks:** task, owner, deadline as said, due date, status (open or done), and source timestamp.
  The model receives the meeting date. It converts a deadline such as "до петък" into a due
  date when the date is clear. Otherwise the due date stays empty. A task without a deadline in the
  words of the meeting gets no due date from AI. You can set it yourself.
- **Open questions.** Each question has a **context**: who asked it, what is known and what is
  still unclear. It is empty when the meeting said nothing more than the question. An unanswered
  question also has **Create task**: it opens the task editor with the question as the source and
  turns it into a task for someone. The task keeps a lasting link back to the question, and the
  question shows the tasks made from it.
- Each decision has a **reason**: why it was taken and how the people reacted, with their names.
  When nobody said a reason, the notes say "No reason was given in the meeting." Notes from before
  13.11.2026 have no reason and show nothing. Edit the reason and the context in the notes editor.
  A new AI run offers a new reason as a change; an empty one never clears a saved one.
- When an important place in the recording cannot be understood, the notes say so and do not guess.
- **Private observations:** risks, an explicit objection, a promise or due date that contradicts a fact said in the meeting, and a contradiction between two statements.
  This is an AI interpretation. Check it against the recording. It is not in `minutes.md`,
  but it is in `minutes.json`.

Every statement in the notes (summary, decisions, next steps, questions, observations) and every
task has a **source moment** and a **review state**:

- The source shows the exact transcript segment and its speaker. Click **▶ 00:12:03** to play only
  that segment, or click the quote to see it in the transcript. Without audio, the click opens the transcript.
- **AI suggestion** means nobody has checked the statement. Click it after you check the source; it
  becomes **✓ Checked**. Statements that you add yourself start as checked.
- The AI must cite the moment where a decision was taken, not where it was proposed.

### Team analysis

The **Team analysis** tab of a meeting analyzes the people and the team, for the person who runs Atlanta.
It has four parts:

1. **Work behavior by person:** ownership, proactivity and reporting of each participant except you,
   with a short summary for each person. It describes behavior in this meeting only. It is not a
   general assessment of the person.
2. **Communication and team dynamics:** the interactions that help or block the work.
3. **Discourse:** the wording that affects understanding, responsibility, scope or disagreement, with a
   question that makes it clear.
4. **Coaching: your management practice:** what to keep, change and develop. Each point has the
   episode, the possible result and an alternative.

Name the speakers first, and choose your own name in **You in this meeting** (setting `self_name`).
**Analyze** shows the model, its address and the size of the transcript, and sends the transcript to the
notes provider only after you confirm. The analysis runs in the background as two parallel requests
— the people, and the team with the words and the coaching — and the tab shows the progress and a Stop.
Each request has an output limit of 16,384 tokens and up to 20 minutes. A cloud API is asked for **low**
thinking on this analysis: the default level of a thinking model (for example Kimi K3.1 Pro) spent a
whole output limit on thinking and returned nothing after 9.5 minutes. A local server keeps its own
default.
The talk shares and turns are counted by Atlanta, not by AI.
Every observation has its moment in the recording. The AI describes what was said and done; it does not
write diagnoses or guess feelings, and it names a line that looks attributed to the wrong speaker.
An interpretation starts with "Хипотеза:" and gives an alternative explanation. The AI looks at the
conditions too: the clarity of the task, authority, resources, dependencies and your own actions.
It analyzes you with the same rigor as the others. The sections have no minimum number of
observations. A section without enough evidence stays empty.
The result is in `team-analysis.json` in the meeting folder. It is not in the notes, the exports, the
search or the follow-up email. When the transcript changes, the tab says so; **Analyze again** replaces it.
Edit its instructions in Settings → Prompts → **Team analysis of a meeting**.

### Follow-up email

After you review a meeting, open **More → Follow-up email…**. The draft uses only reviewed content:
accepted decisions, accepted tasks with their owners and due dates, and checked summary, open-question
and next-step statements. Open questions get their own section only when there are checked ones. Private observations and AI proposals stay out.
When the notes wait for an update (the transcript or the AI notes changed after your review), the
follow-up email is not available. Update or review the notes first. An open draft keeps your text
and shows a warning.

- The editor opens with a plain draft. **Write with AI** rewrites it with the notes provider.
  Edit the instructions in **Settings → Prompts → Follow-up email**.
- Recipients come from **People**. Participants and task owners with an email address are preselected.
  You can add other addresses.
- **Save Gmail draft** saves the email as a draft in Gmail. It needs the separate `gmail.compose`
  permission: choose **Connect Gmail drafts** once. Atlanta never sends email. You check the draft and
  send it from Gmail. Saving again updates the same draft until you send or delete it. If Google
  refuses to update the old draft, Atlanta saves a new draft. Delete the old one in Gmail if it is still there.
- If Google refuses a draft (HTTP 403), the message names the cause and shows Google's reason code:
  - `insufficientPermissions`: choose **Connect Gmail drafts** again and approve every permission.
  - `accessNotConfigured`: turn on the Gmail API in the Google Cloud project of the sign-in client.
  - `domainPolicy`: a Google Workspace administrator blocks the access.

**Generate notes** never replaces saved notes, also when the meeting has notes. The new result waits as a proposal, and
**Review changes** lists each new, changed, or missing statement or task. New and changed items are
preselected; removals and changes to checked statements are not. **Apply selected** keeps task status
and saves the previous notes in `versions/`. A changed statement needs a new check. A changed
statement takes its new quote, or none: the old quote proved the old words. **Source changed** shows a
statement with the same words and a new moment or quote; it needs a new check when you apply it.

A quote counts only when its words are at the moment of its statement: the cited segment, the segment
just before it, and the next segments of the same turn (or up to 3 segments within 20 seconds). A
quote of another moment is removed; the statement stays.

Notes made before this version still open. A source written in the text, such as "(00:12:03)",
becomes the source moment. Other old statements show "No source moment" until you generate new notes.
Notes made before the task tracker still open. Their new sections are empty, and their tasks are open.
Generate notes again to fill the new sections.

Click **✓ My Work** in the sidebar. Each task and decision appears **once**, however many
meetings discussed it. Filter by project, owner and status. Snooze or hide an item without changing
its task or decision status; use **Snoozed** or **Hidden** to bring it back. **In force** shows only
accepted decisions. **Sources** keeps earlier meeting-note wording, separate from the current item text.
These are note snapshots, not independently verified transcript quotations.

The app keeps the registry in `meetings/work-items.sqlite3`, with:

- a permanent ID and the current state (text, owner, deadline, due date, status);
- links to every meeting that discussed it, with the source moment;
- a history: created, discussed again, changed (old → new), merged, replaced — by you or by the AI.

On first launch, the app migrates `items.json` and keeps `items.before-sqlite.json`. IDs, history and
manual edits survive. `items.json` remains a generated portable export; do not edit it by hand.
A stale edit from another window is rejected; cancel the editor to load the newer version.
Migration copies and archives retain earlier data until you remove those copies.

The [work assistant contract and implementation tasks](work-assistant-contract.md) describe
the next stages. This foundation supports meeting tasks, decisions and questions.
The Gmail, Google Chat and GitHub source integrations are described below.

**Suggested** stores source-backed proposals separately. **Accept** creates an item; **Link** attaches
the quote to an existing item of the same kind without changing its text, owner or status. Skip,
Snooze and Restore keep proposals reachable. A changed or unavailable source blocks acceptance of
its older proposal. **All** includes reviewed and stale proposals. Reprocessing an identical revision
does not create another proposal or restore a skipped one. Automatic extraction from Gmail or Chat is
not enabled yet.

**Questions** first shows open questions the person chose to track. Answered questions are
under **Answered**; candidates from the notes are under **From meeting notes**, collapsed by
default. With no open tracked question, the list opens, the empty state counts the waiting questions,
and the section subtitle adds "N from notes". **Answer** or **Track** keeps the meeting and moment. New notes do not remove a
tracked question, and reopening keeps the earlier answer in history. Questions span all sources.

A tracked question opens in the **question panel** (2026-12-19): click its text or **Answer…**, choose it in
**Jump to** (⌘K), or open its address `?view=work&tab=questions&question=<id>`. **Copy link** copies that address. The
panel has the layout of Edit task and docks beside the list in a wide window. It shows the question, the answer, the
meeting it comes from, the saved quotes and the history; the project, the status and the tasks made from it stand
right. **Save** writes only what changed. An answer marks the question answered, and an empty answer opens it again.
**Create task** and **Reopen** stay in the panel footer.

The answer is Markdown (2026-12-19): **Write** and **Preview** switch over the field. **Answered by** takes a person of
People, a name or an email address; no profile is needed. **Recorded by** is the person of **This is me**, and Atlanta
leaves it empty when nobody is chosen. **Sources** are meeting moments and links, up to ten; an answer may have none.
Every saved answer stays under **Answer versions** with its time, people and sources. A reopen keeps the versions, and an
answer from before the versions is the first version, without a time. The card shows a plain excerpt of the answer.

A tracked question has four states (2026-12-19): **Open**, **Asked**, **Answered** and **Not needed**. **Asked to** and
**Raised by** take a person, a name or an email address. A question with an **Asked to** is Asked; without one it is
Open. **Answered** comes only with an answer. **Not needed** closes a question without an answer and needs a reason;
**Open again** brings it back. A **Partial answer** keeps the question Open or Asked, so it stays in view. A **Due date**
that has passed shows **Overdue** on an open question.

My Work → Questions has four views: **All questions**, **Raised by me**, **For me** and **Waiting for others** (the last
three use This is me). A filter shows one state with its count, and **Search questions** looks through the text, the
answer, the people and the reason. Overdue questions come first. There are no pages.

**Answer…** opens the question panel from every place a question shows (2026-12-19): a question line of the meeting
notes, **From meeting notes** in My Work, Prepare me, Search & ask results and Today. Today has **Questions for me**:
the questions asked to you, then the overdue questions asked to others. A notes question that nobody tracks opens as a
draft ("Not tracked yet"). **Save** tracks it with its meeting and moment; **Close** leaves nothing behind. A question
that is tracked already opens instead, so one meeting line is one question.

**Blocks** in the question panel (2026-12-19) links the tasks and decisions that wait for the question. They show
**Waits for a question** on their card and at the top of the task editor while the question is Open or Asked. An answer
or Not needed ends the wait and never changes the task; a reopen starts it again. Each step stays in the task timeline.
**Make decision…** writes an accepted decision from a saved answer. The decision keeps a link to its question and
shows also while AI meeting items are off, because the person made it.

**Possible answers** (2026-12-19) show in the question panel when code finds a later meeting line (decisions, summary,
updates, next steps), an accepted decision or a saved source quote that shares enough words with the question. There
is no AI request. Each one shows its original evidence. **Use as answer** puts it into the answer field with its meeting
moment; only **Save** answers the question. **Skip** is kept on Save, and a skipped one never returns. A question with a
possible answer stays unresolved in Prepare me and in the daily review until the person confirms an answer.

**Find answer** (2026-12-19) lists the passages of your meetings that search finds for the question; it sends nothing.
**Use as answer** puts one passage into the answer field with its meeting moment. **Draft with AI…** works only with the
passages you select: a preview first names the model, its address and the exact text, and only **Send to AI** sends
them. The draft goes into the answer field with its sources, and only **Save** answers the question. **Draft email…**
prepares an email to the person the question is asked to (or, once answered, to the person who raised it). Atlanta never
sends it: **Copy text** or **Open in mail app**.
**Edit** and **Delete** work on every question, task and
decision, also on items with saved sources. Delete removes the links to other items; the saved source
quotes stay. Proposal Link adds sources without merging away IDs or history.

Example: "Test the SAP permissions" is created on 19 Oct; on 23 Oct a meeting says "до петък", the due
date changes, and the task stays open. The history shows both meetings.

**New AI notes and existing items.** When new notes mention something that looks like an open task or a
decision in force, nothing is linked automatically. **To review** cards (in this view and in the meeting)
ask you to choose:

- Tasks: **Same task · update** (new owner, deadline and due date fill the fields that you did not edit),
  **Duplicate** (link only), or **new task**.
- Decisions: **Same decision**, **Replaces it** (the older decision becomes *Replaced*), or **new decision**.

**Processing a meeting again** (a new transcript or new notes) replaces its notes, tasks and decisions.
A task or decision with the same text keeps its identity, status and history. The new notes replace the
other items of the earlier notes, so you review each task once. A task that you added to the meeting stays.
An item that another meeting also discusses stays, without the link to this meeting.

The state of a task or decision is one value: a change in any meeting's notes, in this view or in Prepare me
reaches the notes of every meeting that mentions it. A decision whose text the AI changes is proposed again
until you check it.

The match is a text comparison of word stems and wording, not AI; a missed match can be fixed with
**Merge…**, which keeps both histories. The AI never changes a status or a field that you edited.

Decisions are **Proposed** until you accept them (checking a decision against its source also accepts it),
**Accepted**, or **Replaced** by a newer decision. **Restore** brings a replaced decision back.

- Filter tasks by **Open**, **Overdue**, **Done**, or **All**, and by owner; filter decisions by state.
- Mark a task as done or change its due date. The status also changes in the notes of every linked meeting.
- **Delete** removes the item from the notes of every meeting that mentions it.
- In the meeting notes, each statement has **Edit** and **Delete**. Examples: the summary, decisions,
  unresolved questions and next steps. You do not need the full notes editor. An edited statement
  counts as checked.

The app shows reminders only to you, in the app. It sends nothing to task owners.

### Mark a meeting as done

In the Library, open the **...** menu of a meeting and click **Mark as done**. The card then shows a
**Done** badge, and the Recent meetings card shows "· Done". Click **Mark as not done** to remove the mark.
Only you set this status. Processing, new notes and team analysis never change it.

To find meetings by this mark, open **Filters** in the Library and choose **Status**: **Not done** or
**Done**. This filter shows meetings only. **Reset filters** clears it.

### Projects, series and Prepare me

Group meetings into **projects** (for example "DevOps" or "Client X") and recurring meetings into a
**series** inside a project (for example "Weekly sync"), or into a **team series** without a project when its
people work in several projects. On a saved meeting, click **＋ Add to a project**
under the title; choose an existing project and series or type a new name. A new recording can start in
a project and series from the **A new meeting** form. The **Project** filter of Recent meetings in Library shows the meetings of one project.
Manage names in **Settings → Projects**; deleting a project or series never deletes meetings. The tasks, saved conversations
and daily topics of a deleted project stay without it, its milestones are deleted, and the task history keeps the change.

**☰ Prepare me** (or **Prepare the next meeting ›** on a meeting) shows, for a series or a whole project:

- **Proposed agenda:** overdue tasks, questions that need a decision, open questions, tasks due in the
  next 7 days, tasks without an owner or date, proposed decisions to confirm, and moments marked
  "check later" in the last meeting. **Copy as text** copies it for an invitation or a chat.
- **Open tasks** with owner, due date and the meeting where they were last discussed.
- **Questions without a decision** from the last three meetings. A question asked again shows once,
  with its newest source. A question that a later accepted decision may answer is marked, not hidden.
- **Decisions in force:** accepted decisions, newest first, plus proposed decisions not confirmed yet.

Every line links to its meeting and moment. Prepare me uses saved notes, tasks, decisions and markers;
it does not run the AI again. Projects and series are stored in `meetings/projects.json`.

### Search and ask

**⌕ Search & ask** (or press **Enter** in the sidebar search box) finds the **passage**, not only the meeting:
transcript segments with speaker and time, statements in the notes, markers, meeting names, and tasks and
decisions with their current status. Matches are highlighted, and each result opens its meeting at that moment.

- Words also find their other forms: words of six letters or more match by their first five letters, so
  "резервния" finds "резервен". Put "exact words" in quotes to find a phrase.
- Filter by **Decisions**, **Tasks**, **Notes** or **Transcript**, and by project.
- The index is `meetings/search.db` (SQLite FTS5). It updates itself on the next search after a meeting
  changes. It is derived data: archives leave it out, and the app builds it again when it is missing.

**Answer from sources** answers a question such as "Какво решихме за резервния интернет?":

1. At once, without AI, it shows whether a **confirmed** (accepted) decision matches, and lists proposed
   decisions that are not confirmed. If there is none, it says **No confirmed decision found**.
2. Then the notes provider (**Settings → Notes**) writes a short answer from the found evidence only.
   It must cite it; an answer without valid citations is not shown.

**The evidence** (2026-12-20, `app/retrieval.py`): a transcript hit comes with the turns around it, so a "Yes" keeps its
question and a "but only if …" after it. Windows of one meeting that touch become one passage. Notes, work items and
transcript windows share one size budget (about 14,000 characters; notes take at most a share of it while transcript
windows wait). **Evidence for the answer** lists each passage as it goes to the model, and a line says how much of what
matched it uses, for example "Uses 66 passages from 28 meetings · 120 matches in 36 meetings; the rest did not fit". The
evidence is chosen by code; no AI reads anything to choose it.

**Names and projects** (2026-12-20): a question that uses the name, short code or another name of a project, or a term or
variant of the vocabulary, also finds the other registered names; **Also searched** lists them. A project filter covers the
meetings of the project and, in other meetings, only what is confirmed for it: notes lines and daily topics that you put
into the project, saved excerpts and notes passages, and the project's tasks and decisions. **Include related discussions**
(off by default) also searches every other meeting for the project's names; those results say **Related discussion**, and
nothing changes a project link.

**What the answer may read** (2026-12-20, `app/ask_scope.py`): **Answer from** chooses one context — all meetings, the
chosen project (with or without related discussions), a series, a person, a period or chosen meetings; the Ask Atlanta
panel adds selected text, the transcript, the notes and the current meeting. The backend checks the context again and
reads nothing outside it; the answer shows **Reads: …**. Selected text, one transcript and one meeting's notes are read
whole, a transcript in consecutive windows, until the budget ends. A person context keeps work facts only: the person's
own turns with their moments and the work the person owns; never what others said around them and never the private
observations of the notes. Connected sources (Gmail, Chat, GitHub) are not part of any context yet. The private
observations of the notes are read only in the context "the notes of this meeting".

**Approval of a conversation** (2026-12-20, `app/ask_approval.py`): before the first written answer, Atlanta shows the
provider, model and endpoint, what the answer reads, the kinds of passages that are included and never included, the
number of eligible meetings and passages, and the size of the first request. **Send to …** approves the conversation;
**Not now** sends nothing. Later questions in the same context, to the same model, may send other passages from it
without asking again. Atlanta asks again when the context reads more, when the provider, endpoint or model changes, when
new meetings become part of the answer, and after the app restarts. Every other AI workflow keeps its own preview.

**Ask Atlanta** (2026-12-20): **Ask** in the top bar opens a panel on the right of every page; it is not a new page. Its
context comes from the page — on a meeting: this meeting, its transcript, its notes, its series and its project; on a
project: the project with or without related discussions — and **All meetings** is always there. Another context starts a
new chat; **New chat** also does. Suggestions such as "What was decided?" start a question. A follow-up question carries
the earlier questions and answers of the chat to the model as data, so "who had to do it?" is clear, and it also searches
with the words of the question before it. Each answer shows its sources, the coverage line and the evidence. The first
question of a chat asks for the conversation approval; without an AI provider the panel shows the passages only.

**Saved chats** (2026-12-20, `app/ask_history.py`): each answered question saves the chat on this Mac
(`ask-chats.json`), with a title from its first question; **History** lists the chats to open, rename or delete. **Temporary
chat** keeps a chat unsaved. Saved chats never reach search, exports or the context of another chat. A reopened answer
whose evidence changed since then (another transcript, other notes, another task state) says so. After a restart, the next
question of a reopened chat asks for approval again.

**Ask AI on a selection** (2026-12-20): the selection toolbar and the panel headers have **Ask AI** first. It opens the
panel with **The selected text** as the context — the selected words are the only source — and offers "Explain this",
"Summarize this", "What is being requested?", "Is this a commitment or a decision?", "What are the risks?" and "What
information is missing?". An answer never makes a task, a decision or a question by itself; use Create task or Link to
existing task for that.

**Claims** (2026-12-20): an answer comes as short statements. Each one cites its passages with their moments and
playback, and says what it is: **Confirmed** (an accepted decision or a finished task in the sources), **Said in a
meeting** (said or written, not confirmed) or **AI interpretation** (the model's conclusion). Code checks the labels: a
statement without a valid source is dropped, and "confirmed" without a confirmed source becomes "said in a meeting". A
model that gives no statements shows its answer with the sources, as before. For a decision without a confirmed
   source, the model starts with „Не намирам потвърдено решение.“

**Measure the evidence** (2026-12-20, `app/retrieval_benchmark.py`): `scripts/evaluate_retrieval.py` runs your own
questions through the evidence step of Ask Atlanta. It sends no AI request, downloads nothing and changes no meeting file.
A case names a question, an optional context (`scope`) and the words that a good answer needs (`contains`, optionally
with a `meeting_id`). Mark a case `exhaustive` when its expected evidence is all that should come back; the script then
also measures the noise. The script prints recall, misses, noise, the number of passages, coverage, the time and the
peak memory. It does not measure citations, because they need an AI answer. Your cases name real meeting content, so
keep the file outside the repository:

```sh
.venv/bin/python scripts/evaluate_retrieval.py --library meetings --cases ~/atlanta-cases.json
```

Keyword retrieval is the baseline. A local embedding experiment comes only after this baseline, with your approval and a
model already on this Mac. Embeddings go into the app only when the measured gain justifies the extra dependency and
resources.

A local model can take several minutes; the answer shows the time and a **Stop waiting** button. A local
model server may still finish a request after you stop waiting, before it starts the next one.
With "Configured API" notes, the question and passages go to that API; they stay on this Mac only
when the API runs here.

### People and meeting participants

Manage everyone in **Settings → Speakers**. The same profile supplies
participant names, task owners, aliases and confirmed channel identities. New names you save
in a transcript are added to People; anonymous diarization labels remain meeting-local.
Choosing another person in a meeting changes that meeting, without adding a global alias.
Edit aliases explicitly in People. Notes receive preferred names as spelling context, never
as evidence that someone attended or accepted a task.

### Delete a meeting

Click **More ▾ → Delete meeting** on a saved meeting and confirm. The app removes the meeting folder
with the recording, transcripts, notes, and versions. You cannot undo this. Make a copy
of the folder first if you are not sure.

If the meeting has a Google Calendar event, the same question has three answers: **Delete meeting
and event**, **Delete meeting, keep event**, or **Cancel**. The app deletes only the event that it created
for this meeting. If Google cannot delete the event, the meeting stays on this Mac.
After the delete, the Library opens. A saved link to a deleted meeting also opens the Library and says
that the meeting is no longer on this Mac.
You cannot delete a meeting while it records or processes.
The app validates notes' structure and source timestamps, but factual correctness still requires
review against the recording. See [benchmarks/README.md](../benchmarks/README.md) for a repeatable
local-versus-cloud quality evaluation; no provider quality ranking has been established yet.

## Local Parakeet v3 transcription (Apple Silicon)

In **Settings → Recording → Transcription**, select **Local · Parakeet TDT 0.6B v3**
for the final transcription. Whisper remains available; live captions always use the selected
Whisper model. Existing settings do not change automatically.

Parakeet v3 supports Bulgarian and English, with automatic language detection. The Whisper
vocabulary does not apply; voice detection does (see Voice detection above). Compare the results on representative recordings before
assuming better accuracy for Bulgarian with English technical terms. AI correction, notes and
post-recording speaker separation remain separate steps.

The Apple Silicon installer includes the runtime by default; `--without-parakeet` omits it.
For a manual build, install `requirements-parakeet.txt` and add `--with-parakeet` to
`build_desktop.py`. Intel Macs can continue using Whisper. The first transcription downloads
model files from `mlx-community/parakeet-tdt-0.6b-v3` at a pinned revision into the app's models
folder. Audio stays local. Long recordings use bounded, restartable chunks; original audio and
previous transcript versions are retained. Parakeet's token boundaries provide word anchors for
speaker alignment, rather than estimating word times from text length.
The original [NVIDIA model](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) uses CC BY 4.0;
the [Parakeet MLX runtime](https://github.com/senstella/parakeet-mlx) uses Apache 2.0.

### Experimental Parakeet + vocabulary

Select **Settings → Recording → Transcription → Local · Parakeet + vocabulary · experimental**.
This separate Sherpa-ONNX CPU backend uses **Vocabulary** and saved participant names
while decoding speech, with automatic language detection. Terms are comma/newline/semicolon-separated;
spaces inside phrases are retained. `/` and `:` are reserved by the decoder and rejected.
Unsupported characters fail visibly; terms are never silently dropped. Boosting is a preference,
not a guarantee: an excessive or unrelated dictionary can introduce false words.

The installer includes the runtime by default; `--without-parakeet-sherpa` omits it.
Manual builds require `requirements-parakeet-sherpa.txt` and `--with-parakeet-sherpa`.
The pinned runtime includes the [NeMo TDT speech-dropping fix](https://github.com/k2-fsa/sherpa-onnx/pull/4084).
First use downloads a separate approximately 670 MB ONNX model from
[csukuangfj](https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8)
at a pinned revision into `models/parakeet-sherpa`. MLX weights cannot be reused for ONNX.
Audio stays on this Mac; no new server or LM Studio instance is needed.

Existing provider choices stay unchanged. Live captions still use Whisper. AI correction and
speaker separation remain independent. Real token boundaries support playback and speaker alignment;
metadata records the runtime/model revision, vocabulary and decoding settings. Interrupted jobs
resume only with matching audio, vocabulary and decoder settings. Original audio is preserved.
Compare the same representative Bulgarian recording with MLX and Sherpa, with/without a short
dictionary, before changing your default: Bulgarian accuracy, speed and memory have not been
benchmarked on your meetings.

### ElevenLabs Scribe v3

In **Settings → Recording → Transcription**, choose **Cloud · ElevenLabs Scribe v3**.
Create a key at https://elevenlabs.io/app/api/api-keys with Speech to Text access,
paste it into **ElevenLabs API key**, then save settings. The app saves the key in the shared
Atlanta Keychain item, so it is available after a restart. **Forget ElevenLabs key** removes it.
If Keychain refuses the key, Settings shows this, and the key stays only until the app closes.
Alternatively, set `ELEVENLABS_API_KEY` before launching; the app uses it and does not save it.
The app shows whether a key is present; this does not validate credits or API access.

The app uploads the whole recording to ElevenLabs in one request for final transcription.
The model is `scribe_v3` (since 2026-11-12; it replaced `scribe_v2` at the same price). Bulgarian is the main
language; English is declared as a secondary language, so mixed Bulgarian-English speech keeps its accuracy.
The original recording is kept. A failed request is retried with the whole recording.
Words retain the API timestamps for playback.

Scribe does not separate the speakers. In online meetings, the voices of other participants
arrive in one system audio stream, and Scribe merges them into one speaker. The local
speaker model separates the speakers, and the Scribe word timestamps assign each word to
a speaker. Live captions continue using local Whisper. Scribe Realtime and importing a transcript from an
ElevenLabs editor URL are not part of this integration.

### MAI Transcribe 2.5 through OpenRouter

In **Settings → Recording → Transcription**, choose **Cloud · MAI Transcribe 2.5 · OpenRouter**.
Create a key at https://openrouter.ai/settings/keys, paste it into **OpenRouter API key**, then
save settings. The app saves the key in the shared Atlanta Keychain item (`openrouter:default`).
**Forget OpenRouter key** removes it. Alternatively, set `OPENROUTER_API_KEY` before launching; the
app uses it and does not save it. This key is only for transcription. The configured API keeps its
own key, even when it also points to OpenRouter, so one provider never receives another's key.

The model is `microsoft/mai-transcribe-2.5` (added 2026-12-12). OpenRouter accepts at most 25 MB in
one upload, so the app sends the recording in ten-minute WAV parts. Each part ends at a quiet moment.
An interrupted job resumes from the last finished part. The app asks for word timestamps
(`verbose_json`); when a response has none, it uses segment times, then the part's start and end.
The vocabulary is sent as `keyterms` (up to 1000 terms, the same limits as Scribe).

The app sends no language code. The model detects the language and handles code switching.
OpenRouter does not list the MAI languages, so a fixed `bg` could make every request fail.
Compare a representative Bulgarian recording with Whisper or Scribe before you change your default.

Speaker separation stays local, as with Scribe. The configured AI correction runs after MAI
Transcribe, because MAI has no built-in transcript edit. Live captions continue using local Whisper.

**Vocabulary** is the single dictionary shared by speech recognition, transcript
correction and meeting notes. Existing comma-, semicolon- or newline-separated lists still work.
Optionally enter a preferred spelling with phonetic variants, one entry per line:

```text
Kubernetes | кубернетис, кубернетес
GitHub | гитхъб
Terraform, Keycloak, Иван Петров
```

ASR receives only the preferred spellings, never the alias syntax. AI correction and notes
also receive the explicit variants as spelling context, not proof that a word was said.
Only literal whole-phrase aliases relax the correction similarity check; numbers, negations,
confirmations and known participant names stay protected. "Да" counts as a confirmation only
as an answer (at the start of a sentence or before punctuation); the particle in "трябва да" can be fixed. Ambiguous aliases are rejected
when saving settings. No extra AI pass or separate dictionary is added; original ASR text
and source timestamps remain available. Changing the vocabulary uses the existing explicit
reprocessing flow for old meetings.

For Scribe, preferred spellings are sent as keyterms. Each term must
have at most 50 characters and 5 words; brackets, braces, angle brackets and backslash
are unsupported. ElevenLabs charges extra for keyterms. Review current prices and
account limits at https://elevenlabs.io/pricing/api before processing long recordings.
When transcript correction is on, the Scribe request also carries a `transcript_edit`
instruction built from the correction rules, the preferred spellings and the participant
names. The app reads the text from the successful Scribe edit response, aligns it to the
original word timestamps and applies only changes that pass the AI correction checks.
If the edit fails or Scribe returns no edited text, the transcript opens with the original
speech recognition text and a correction warning. ElevenLabs
charges extra for transcript editing. The per-part AI correction does not run automatically
after Scribe; to run it anyway, choose **AI text correction** explicitly. Notes and title
generation keep their separately chosen providers.

### Quiet meeting reading (2026-11-14)

Empty note sections are hidden while reading and remain available in the editor. **Review**
and its action appear only for pending, open meeting items; an old Review route opens
**Tasks & decisions** when nothing is pending. Updated-note proposals keep their separate
review action. The Review page no longer repeats the Summary from Notes.

## Read the notes faster

- **At a glance** opens the notes: the outcome, the decisions, the blockers, the questions for you and the next steps. Atlanta
  takes these from the saved statements, so it needs no AI request and also works for older notes.
- **By person** shows a daily as a table: progress, today and blockers. A line without a known name stays in the last row.
  The same plans and blockers wait below, line by line, with their review controls.
- **Changes since the previous meeting** compares the notes with the latest earlier meeting in the same series. Without a
  series, it uses the same project and meeting type. A daily without a project follows the previous daily without a project.
  Each statement goes with its person and topic, so the same words of two people stay two statements (2026-12-17).
  Choose **Compare…**: Atlanta first shows the two meetings, the model, the
  address and the size. It sends only the saved notes, never the transcripts or the private observations. Each change shows
  both statements and their moments. Earlier open points without a match are in a separate list; this does not mean that they are done.
- **Analytics → Questions** separates the open questions of the notes from the possible questions of the transcript.
- **Processing details**, at the end of the meeting's Analytics tab, shows the stage times and the AI requests of the meeting: number, cut or failed requests, tokens and the longest request.
  A server that does not report tokens shows "not reported". Older runs have no numbers.
