# AGENTS.md

Guidance for AI agents (and contributors) working in this repository. Read this first; the
docs in `docs/` carry the details this file points to.

## What this is

Atlanta — a local-first macOS meeting assistant (Bulgarian-first). It records meetings,
transcribes with local Whisper, generates AI notes, and tracks tasks, decisions and questions
across meetings and connected sources (Gmail, Google Chat, GitHub). Everything runs on the
user's Mac: Python backend on `127.0.0.1:8765`, vanilla-JS web UI with **no build step**, and
an optional Tauri desktop wrapper (`desktop/src-tauri/`, Rust) that packages a PyInstaller
backend into `/Applications/Atlanta.app`.

## Verify before claiming done

```sh
.venv/bin/python -m unittest discover -s tests -q   # full suite (~1450 tests; 1 known skip: BMA_RNNOISE_MODEL)
node tests/web_<name>_regressions.cjs               # run one web regression suite
for f in tests/web_*regressions.cjs; do node "$f"; done   # run all 172 directly
node --check web/app.js                             # JS syntax after editing app.js
cargo check --manifest-path desktop/src-tauri/Cargo.toml    # after Rust changes
```

Rules:

- **The venv has no pytest.** Always use unittest.
- **Tests never open the real macOS Keychain.** All libraries share one Keychain item, so a test that saves a key would
  replace the person's real key. `tests/keychain_guard.py` keeps credentials in memory; it is installed when a module
  imports from the `tests` package. A new module that saves keys imports it or patches each `KeyStore`.
- The suite does not cover real microphones, permissions, ScreenCaptureKit, diarization
  quality or paid APIs. State what you verified and what you could not.
- After editing anything under `web/`, run the full cjs suite — see below.

## The web regression suites are source assertions

`tests/web_*regressions.cjs` (executed by `tests/test_web_components.py` via node) match the
**text** of `web/app.js` / `web/index.html` / `web/style.css`: exact strings, class names, DOM
structure, and behavioral slices run in a `vm` context. Renaming a user-facing string, a class
or the shape of a component will fail suites far from the code you touched. When you change UI
text, structure or behavior deliberately, update the matching assertions in the same commit —
this is the project's substitute for a browser test suite. New UI behavior gets a new
`tests/web_<feature>_regressions.cjs` following the existing pattern.
`scripts/check_layout.cjs` needs playwright (usually absent); treat it as optional.

## Architecture map

- `app/` — backend package. Entry: `desktop_app.py` (server + browser UI). Key modules:
  `service.py` (HTTP API surface, item_list, task matching orchestration), `items.py`
  (Registry: tasks/decisions/questions, text-similarity candidate matching), `milestones.py` (project milestones and the project schedule: the state and its reasons by code), `project_health.py` (project risks and the health by code), `daily_people.py` (Before the daily of a team series, person by person; a 1:1 agreement never appears there), `daily_projects.py` (the project of each daily topic: the person chooses, code suggests), `task_merge.py` (which values a merged task keeps: every new task field needs a rule there), `statements.py` (when two lines of the notes are one statement; the daily review and Compare share it), `data_check.py` (Settings → Help: references that lead nowhere; it only reads), `version.py` (the commit and build date of the app), `project_overview.py` (what a project needs now: the next milestone, attention and the last 7 days), `work_changes.py` (task changes read from histories, shared by the weekly review and the project overview), `workload.py` (the open tasks of each team member, counted by code), `weekly_review.py` (the facts of a week by code and the person's priorities), `notes_evaluation.py` (code-only signals on saved notes against their transcript, run by `scripts/evaluate_notes.py`; see `docs/notes-evaluation.md`), `increments.py` (team increments:
  the work of each daily read from its transcript, grouped across dailies), `increment_report.py` (the report of an
  increment to the team: problem signals by code, one AI draft that cites them, the person's edit), `work_graph.py`
  (source-backed proposals: accept/link/dismiss/snooze, meeting matches, supersede),
  `meeting_proposals.py` (meeting-mention proposals), `meeting_email.py` (public meeting-sharing draft, participant recipients and sender exclusion), `storage.py` + `WorkItemStore`
  (work-items.sqlite3 with optimistic concurrency — writes carry `revision`, conflicts raise
  `WorkItemConflict`), per-source modules `gmail.py`, `google_chat.py`, `github_source.py`.
- `web/` — the whole frontend. `app.js` (~5600 lines, plain JS, compact one-line style),
  `task-model.js` (`AtlantaTasks`: pure view/filter logic, unit-tested from JS),
  `ux.js`/`forms.js`/`status.js` helpers. Components are helper functions (`btn`, `actionBtn`,
  `el`, `statusBadge`, `originChip`, `segmentedChoice`), not classes. Today (`?view=today`, the start page) joins Focus, Needs me
  and `AtlantaTasks.todayGroups` without new data; it opens with metric tiles counted by code, an Up next card made from the
  calendar rows it already reads, a meeting timeline and the three recent conversations from the meeting list (2026-12-18). A library without meetings and work shows Start here: record, import, add people (2026-12-19). From a 1280px window the meetings stand in a left column and the work in a
  right one; narrower windows and a page without a calendar keep one column. State flows:
  `loadTasks()` → `/api/items?light=1` → `itemsData` → `renderTasks()`. A light list row has no history (only
  `last_update`, `completed_at` and `email_sent`), and a light task row has no evidence snapshots either; the task editor reads one item in
  full from `/api/items/<id>`. `renderTasks()` re-renders the list on every change and reuses a row while
  nothing it shows changed.
- `desktop/` — Tauri shell; `native/SystemAudio.swift` compiled by `build_native.sh`.
- `models/` — ggml Whisper binaries (multi-GB, downloaded on first use, not in git).
- `meetings/` — live data dir of the checkout (items.json, settings.json, *.sqlite3 caches).
  Do not treat its contents as fixtures and do not commit changes to it.

## Product invariants (tests enforce these — never break silently)

- **Privacy boundaries:** email/chat text is sent to an AI endpoint only after explicit
  per-message approval; proposed and hidden (dismissed) tasks are never sent to task matching
  (AI sees accepted, visible, open tasks only); API keys never appear in meeting files or API
  responses. Changes touching AI sending must keep these boundaries (see
  `tests/test_ai_budget_and_errors.py`, `docs/work-assistant-contract.md`).
- **AI meeting tasks are off by default** (setting `meeting_task_ai`, since 2026-11-12): the AI stops at the
  notes; tasks and decisions are text there, and the person makes tasks with **Create task** on a notes line. Test modules that cover AI proposals
  or matching import `setUpModule`/`tearDownModule` from `tests/ai_meeting_tasks.py`.
- **Team analysis is private and on request** (`app/team_analysis.py`, since 2026-11-13): one confirmed Analyze (two
  parallel requests, one background job) per Analyze, the result only in `team-analysis.json`, never in notes,
  exports, search or emails. Selected observations may be used in private 1:1 preparation only: the manager chooses them, opts context into the AI preview, and approves that destination. This output stays in `private-preparation.md`, separate from exported `review.md`. The private observations of the notes
  still never judge a person.
- **Changes since the previous meeting need a confirmation each time** (`app/meeting_changes.py`, since 2026-12-16): Compare sends the saved
  notes of two meetings (no transcript, no private observations) to the model that the preview showed; another source or model is refused.
  A change stays only with both statements; code lists the earlier open points without a match. The result (`meeting-changes.json`) changes no task.
- **AI request numbers hold no text** (`app/ai_usage.py`): stage, model, seconds, tokens and result stay in `ai-usage.json` of the meeting
  and show in Processing details at the end of the meeting's Analytics tab (2026-12-19).
- **Increments read dailies only on request** (`app/increments.py`, since 2026-12-13): Team → Increments shows the
  model, address and size, and sends one request per daily only after the person confirms. The result stays in the
  meeting folder (`daily-work.json`); a mention stays only with its quote at its moment. The team report
  (`app/increment_report.py`) finds its problems by code, sends one request with the facts and quotes (no transcript)
  only after a preview, and keeps the draft in `increment-reports/` until the person edits and copies it. It may name
  people (the manager decided so) but judges work, not people. A "to improve" line for a person stays out of the team
  text until the manager shares it (1:1-only by default, 2026-12-13); person lines reach a 1:1 only when the manager
  chooses them there. Finalize fixes a version; the next increment checks its problems by code.
- **Nothing changes until the person decides:** AI proposals stay proposals until accepted or
  linked; meetings, owners, states the person edited are never overwritten by AI
  (`keep_confirmed` reviews in `meeting_review.py`).
- **Local-only networking:** the server binds localhost, checks origins, uses a random session
  credential. Do not add network listeners or telemetry.
- Items keep stable IDs across edits; histories and evidence quotes are append-only. Accepted tasks and decisions outlive their meeting
  (2026-12-17), and `Registry.save` takes a failed change back from the memory, so a later save never writes it.
- A series belongs to one project or to the team (`project_id` is null, 2026-12-16). A meeting in a team series keeps its own
  project, because tasks without a project take the project of their meeting.
- **Conversation approval exception** (2026-12-20, Ask Atlanta PR 4, `app/ask_approval.py`): an Ask Atlanta conversation
  is approved once for its context, provider, endpoint and model (`/api/ask/preview`, token checked by `ask`). Follow-ups
  inside that approval need no new preview; a wider context, another provider/endpoint/model, new meetings in the answer
  or an app restart need a new one (`ApprovalNeeded`, 409). This exception is only for Ask Atlanta; every other AI
  workflow keeps its own per-request preview and approval rules. The Ask Atlanta panel (`#ask-panel`, AI PR 5) extends
  Search & ask, takes its contexts from the page and sends earlier turns as data (`history`, at most six) inside the approval.
  Answers carry `claims` (AI PR 7, `search.checked_claims`): confirmed / reported / interpretation, checked by code.
  Saved chats (AI PR 8, `app/ask_history.py`, `ask-chats.json`) are read only by the panel history: never by search,
  exports or another chat; each source keeps an evidence digest, so a reopened answer shows when its evidence changed.
  The retrieval baseline (AI PR 9, `app/retrieval_benchmark.py`, `scripts/evaluate_retrieval.py`) is code only: no AI,
  no download, no write; cases stay outside the repository. Embeddings only after this baseline, with approval and a measured gain.
- Answer evidence (2026-12-20, Ask Atlanta PR 1, `app/retrieval.py`): transcript hits become windows with their turns,
  windows merge, notes and windows share one budget, and `coverage` reports what matched and what was used; say when
  coverage is incomplete. AI PR 2: `retrieval.expand` adds registered other names (projects, vocabulary aliases);
  `MeetingService.project_evidence` is the confirmed project scope (own meetings + confirmed parts + project items);
  related discussions only with `related`, marked `scope: related`. AI PR 3: `ask_scope.resolve` is the only way to
  turn a context into readable meetings and kinds (`MeetingService.evidence`); a person context reads only that person's
  turns and owned work, never `observation` rows; no connected sources in any context in Phase 1.
- Projects of single notes lines (2026-12-20): `daily-projects.json` also keeps `notes` choices (`daily_projects.save_notes`,
  `note_projects`, `note_moments`) for every meeting type; write the file only through `_write`, which keeps the other parts.
- The project of a daily topic is the person's choice (`daily-projects.json` of the meeting, 2026-12-17). It keeps the moments of the topic,
  because new notes often rename a topic. A suggestion is never saved by itself, and a choice changes no task and no meeting.
- Daily stand-ups group saved notes by participant for the review and use a series agenda (up to three topics). Only
  an explicit review applies a source-backed update to a selected open task across projects. Team's Needs me view
  reads daily reviews, open agreements and due task checks without sending new AI requests.
- Only Planning and Active projects take new work (2026-12-20, `app/projects.py`: `accepts_work`, `accepts_meetings`,
  `accepts_correction`, `Projects.require_work`, `require_meeting`): a new task, conversation, milestone or risk. On hold also
  takes new meetings. Completed and Cancelled take a meeting dated on or before `lifecycle_at` only. Only a new association
  is checked; existing ones stay. Every path that adds a project to work calls these checks. A new or accepted task does
  not inherit a project without new work from its meeting (`MeetingService._no_finished_inheritance`), and Use meeting
  projects counts as a new association. Daily topic suggestions list only projects that take work. Stage changes are the
  actions of the project ⋯ menu only (2026-12-20, `STAGE_ACTIONS`; the Stage list is gone): Planning → Active, On hold,
  Cancelled; Active → On hold, Completed, Cancelled; On hold → Active, Completed, Cancelled; Completed/Cancelled → Active.
  New project with a name in use is refused, and the editor keeps the draft.
- The project profile (2026-12-20, `app/projects.py`): one editor for New and Edit project (`save_project_profile`, all
  fields or none, `expected` against a concurrent change). Description, short code (unique, case-insensitive) and links
  (https only, no credentials) are local: no AI request reads them; only the goal goes to AI. Every new project field
  needs validation in `_valid_library`, a rule in `merge` (restore) and tests in the same PR. The project type (`kind`,
  2026-12-20): Delivery by default (not stored) or Ongoing by explicit choice; Ongoing setup and health need no target date
  or milestone (`project_health.health`, `setupSteps`). One project identity (2026-12-20): `projectShort` (chips),
  `projectTitle` (hover: full name, code, stage), `projectOptionText`/`projectLabel` (lists: "CODE — Name"); do not write
  `project.name` into a chip or a list directly. A task's projects use `projectPicker` in Edit task and New task only (chips with
  ×, ＋ Project with search; Add keeps the others; Use meeting projects / No project explicit); bulk has Add to project
  (`add_project_ids`) beside Move to project; New task sends `project_ids`. Project → Work has Add existing work
  (`openAddExisting`: tasks via bulk Add/Move, decisions and questions via `/api/work/project`; never a copy). Selected text
  (2026-12-20): `#selection-toolbar` and `.selection-actions` (Create task, Link to existing task, Add to project) for the
  transcript and the notes; task source provider `notes` (lines, quote, notes version, `lines_digest`); conversation link kind
  `notes`; `notes_changed` compares the words of the quoted lines, not the file. Each passage is its own source.
- A task is always in the project of its milestone, on every path that moves it (`_foreign_milestone`, 2026-12-17). A deleted project or
  person leaves every task first: names stay as text, links go, and the history keeps the change.
- A change in several stores goes through `_as_a_whole` (`app/recovery.py`, 2026-12-17): name every file that it can write before the first
  write. `tests/test_recovery.py` and `tests/test_guard_every_write.py` fail the writes, also with a crash and a restart.
  Every write to the task database goes through `WorkItemStore.save`, which waits for an unfinished change.
- Task dependencies: `depends_on` lists the tasks a task waits for; the save refuses a cycle and a deleted task leaves
  the lists. Atlanta never changes a state because a dependency finished or reopened; a started task whose dependency
  reopened (`reopened_at`) shows a fact on its card.
- Tracked questions (2026-12-19, 7 planned PRs): one question panel (`openQuestionPanel`) from every place, in the Edit task
  layout, with the address `?view=work&tab=questions&question=<id>` and Copy link. One canonical question per entry point; no
  automatic AI call, answer acceptance or message. An answer is Markdown with `answered_by` (person, name or email),
  `answer_recorded_by` (This is me, never guessed), `answer_sources` and append-only `answers` versions (`WorkGraph.question`).
  States: open, asked, answered, not_needed (`WorkGraph.question_meta`: asked_to, raised_by, due_date, reason). Asked counts as
  open everywhere; Answered comes only with an answer; a partial answer keeps the question open or asked. `answerQuestion`
  opens a notes question from every entry point; an untracked one is a draft until Save. A `blocks` relationship (question →
  task or decision) counts only while the question is open or asked; an answer never changes the task (`WorkGraph.unblock`,
  `make_decision`: an accepted decision with `made_from: question`, listed also without AI meeting items). Possible
  answers (`app/possible_answers.py`, `/api/questions/possible-answers`) are found by code on request, never answer a
  question by themselves, and a skipped one (`possible_answers_dismissed`) never returns; a possible answer keeps a
  question unresolved in Prepare me and the daily review. Find answer (`app/question_draft.py`) sends nothing; an AI draft
  sends only the selected passages after a preview and its approval token, and fills the answer field; the email draft is
  never sent by Atlanta (copy or mail app).
- Task hierarchy: `parent_task_id` links one level of subtasks; `app/task_hierarchy.py` owns revision-checked, idempotent grouping. Detaching preserves tasks, deleting a parent detaches its children, and email drafts include only explicitly selected tasks.

## Code conventions

- Python: standard library first; small focused modules; `threading.RLock` around shared
  state; type hints on new functions. New runtime dependencies go in `requirements.txt` and
  `requirements.lock` (builds install with `-c requirements.lock`) — say so if you add one.
- JS: match the file's compact style and the existing helpers; create elements via `el()`,
  buttons via `btn()`/`actionBtn()`; strings are user-facing English copy.
- Comments in this repo explain **why** (product decisions, invariants), not what. A comment
  citing a dated decision is intentional — keep it current when the code changes.
- CSS: single `style.css`, section comments, themed via `var(--…)` (dark/light). No frameworks. The Spatial Dock palette
  (2026-12-18): indigo actions, emerald status, amber urgency. Typography (2026-12-19, supersedes the Spatial Dock
  typography): Inter for all interface text, JetBrains Mono only for code and technical identifiers; four sizes (11, 12,
  14, 16 px; 12 default), three weights (400, 500, 600) and four text darknesses, all as tokens; no uppercase labels. See
  `docs/typography.md`; `tests/web_typography_regressions.cjs` enforces it. Both fonts ship in `web/fonts` (SIL OFL),
  because the page loads nothing from the network.
- Reuse the shared renderer for each item kind. Persistent tasks use compact bordered cards in My Work
  and project views (approved 2026-11-21): source icons, the created and due dates (coloured text)
  and the tools on top; the title alone; the last update; then state, priority, the owner avatar and
  the project as small read-only badges. Sources and the Gmail draft are icons only (green
  when linked, dimmed when not). Subtasks are flat one-line rows inside the main card.
  The round control is the one direct change (Mark done with Undo, or Reopen). Open the task editor
  to change facts; do not restore inline task fields. Edit task and New task share one form layout (approved
  2026-11-20): the project, task ID and close mark in the head; content on the left (Edit task: Details, Subtasks and History &
  activity tabs); task parameters on the right. In My Work, a window at least 1360px wide docks Edit task beside the list (2026-12-18):
  the same form, not modal, with the content first and the parameters after it; another card asks before it drops edits.
  The meeting workspace (2026-12-18) opens on a read-only Summary once a meeting has notes (`defaultMeetingTab`, also for
  links without a tab). Tab order (2026-12-19): Transcript, Summary, Notes, Tasks & decisions in every meeting type, then the
  meeting-specific tabs (Review, After the daily), then Team analysis and Analytics; a hidden tab keeps the order of the others. Thin lines separate three groups (2026-12-19):
  Content, Follow-up and Analysis; a group without a visible tab has no line. The meeting header (2026-12-19): a title row (state,
  next step, ＋ Task, Email, ⋯), one facts line (date · duration · participants · Project and Type chips · Calendar ✓),
  the notices and errors, the playback, then the tabs. `MENU_ORDER` keeps the ⋯ order; Processing details there only
  opens the end of Analytics. Decisions, questions and uncreated
  meeting-note suggestions keep their own shared patterns. Project Work opens on Open tasks, with
  searchable Completed history. My Work has up to three locally selected Focus tasks.
  Work comes first (2026-12-17): in My Work the filters, Focus and the bulk tools open on request and an active filter is a chip; a
  Normal priority shows no badge. Projects opens on cards, the ones that need attention first with the reason; a project shows Now,
  milestones, risks and open work. Its tabs are Overview, Work, Meetings, Conversations and Timeline. The ⋯ menu manages the project
  (2026-12-20, supersedes the Project settings section): Sources, Edit project, the stage actions, Archive/Restore and Delete
  apart at the end; the Overview shows the project at a glance (`projectHeader`: type, owner, dates, GitHub and named links, goal, description) and the setup; `section=settings` opens the Overview. Settings →
  Projects is a directory with Open in Projects, plus the series. Project search covers every stage and says so; an
  archived project refuses changes to its milestones and risks too. The project selector stays in the page header.
  Settings (2026-12-19) has one vertical tree rail: Recording (Transcription, Vocabulary), AI (Notes, Prompts, Trackers),
  People & sources (Speakers, Calendar), Workspace (Projects, Meeting types) and Advanced (Backup, Help); narrow windows
  show it as one scrolling row. Record lists load while you scroll (2026-12-19, `loadOnScroll`): no page numbers,
  Previous/Next or Show more; the batches stay internal, and search covers the whole data set. Open, accepted work opens the editor at its update.
  Project archive is reversible and preserves IDs, meetings, assignments and sources.
- Navigation (2026-12-18): the sidebar folds to the icon rail at any width (⌘\, stored on this Mac). The sidebar has four
  groups (2026-12-19): Personal (Today, My Work), Workspace (Projects, Team), Meetings (Library, Calendar, Prepare me,
  Search & ask) and Sources (Gmail, Google Chat, GitHub, AgentMail); the rail hides the labels and keeps thin lines.
  A source is a destination: it keeps its address, Jump to entry and badge, and My Work then shows only that source.
  Calendar has its own entry after Library, and Library is current for its other pages only. The recent meetings and
  their project filter are a card at the top of Library (2026-12-19); Library has the Conversations and Analytics tabs
  and Import. My Work has three levels (2026-12-19): the tabs (Tasks, Decisions, Questions, Meetings to review), the
  views (Inbox, My tasks, Delegated, Follow-up, Review, All tasks) and the status filters; it has no Sources tab. Team tab
  order (2026-12-19): My team, Needs me, Workload, Reviews, Increments; Needs me stays the default tab. Jump to (⌘K) lists the
  views, actions, projects, people, meetings and open tasks that the page already has, sends no AI request, and hands the
  words to Search & ask in its last row. Its results are a group of buttons, not a listbox, as in the source lists.
  The live meeting pill in the top bar shows the next calendar meeting from two hours before it until it ends, with
  Record; it reads the 5-minute server cache that Today reads and hides while a recording runs.

## Workflow

- The remote rejects direct pushes to `main`; all changes go through a PR.
- Ruleset 25815098 requires 1 approval + CODEOWNER review, and the author cannot approve their
  own PR. Maintainer merges with `gh pr merge <N> --squash --delete-branch --admin`.
- One logical change per PR; squash merge. Full suite green on the branch before merging.
- There is no CI workflow (the `verify` workflow was removed on 2026-12-14: hosted macOS runners were not
  available). Run the full suite locally (see "Verify before claiming done") and state the result in the PR.
- macOS 13+, Apple Silicon; ffmpeg from Homebrew; Rust via rustup for desktop work.
- Desktop (re)install: `scripts/install_desktop.sh` (builds with diarization + parakeet by
  default; `--without-diarization` for a smaller app). Dev run: `scripts/run_desktop.sh`, or
  `.venv/bin/python desktop_app.py` for the browser UI.
- If you change something an `AGENTS.md` section or a `docs/` page describes, update that
  text in the same commit.
