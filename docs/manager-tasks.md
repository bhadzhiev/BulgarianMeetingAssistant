# Manager task workflow

Meetings remain the source of notes. A proposed action is not yet an accepted commitment.

- Open **My Work → Tasks → Inbox** to review proposed meeting actions and source suggestions together: two queues, *From meetings* and *From connected sources*. Edit and accept, accept, link to an existing task, or skip. A meeting match that already has a proposed task shows one decision card, not a duplicate task and proposal. **New task** accepts the task; **Skip proposal** moves it to Skipped instead of leaving another proposal.
- Use **New task** for work received outside an imported source. Manual tasks are accepted locally; no AI or external message is sent.
- Open a task title anywhere to edit the same task card: title, description, expected result, owner, state, project, dates and progress updates. Since 2026-11-12 the card does not show Received from, Assigned by, Followed by or the evidence of an update; their saved values stay unchanged.
- Set **This is me** to an existing People profile. When a People profile has the email of the connected Google account, My Work and Team's Needs me ask "Are you …?" once. **Yes, this is me** sets it; **Not me** hides the question for that person on this Mac. **My tasks** uses a confirmed owner identity, a manually assigned matching name/alias, or a place in the task's assignees (shared tasks). The **Assigned by me** view and the **Received from** / **Followed by** filters were removed on 2026-11-12, because nobody sets these roles. These roles do not mean the recipient has accepted externally.
- **Delegated** shows the tasks that you assigned to someone else (Assigned by is you, and you do not work on them).
- **Follow-up** shows active tasks with a due follow-up, an overdue deadline, or the Waiting or Blocked state without a follow-up date. Add a dated progress update to retain what changed.
- **Review** shows the tasks in Ready for review: the work is delivered and waits for its check. Mark it done when you accept the result, or move it back to In progress.
- The owner of the task's project accepts the result (2026-12-15). Review and Today list the results that you accept, and the results of projects with no owner. The card shows **Accepts: name**. When another person marks such a task done, Atlanta asks first. Done records you as **Accepted by** in the history; reopening the task removes it from the task and keeps it in the history. A task without a project owner can be accepted by anyone.
- Local states: To do, In progress, Waiting, Blocked, Ready for review, Done, Cancelled. Waiting means that the task waits for a person or an answer. Blocked means that an obstacle stops the work, so the task is not simply late. In Waiting and Blocked, the editor shows **Waiting on** (2026-12-15): a team member, or **Someone outside the team…** with a short text such as "the customer". The card, Today, Workload, the weekly review and the project overview name it. A team member replaces the text, and the text replaces the team member. Leaving Waiting or Blocked clears both, and the history keeps each change. It is not sent to AI. The task editor asks for an update that says what blocks the task. Blocked and Ready for review stay open. The AI task matching may propose Blocked, but never Ready for review.
- The first due date stays. When the due date moves, the card shows the first one crossed out ("was …"), and the editor shows "First due …" under the due date. Atlanta reads the first due date from the append-only history, so older tasks show it too.
- Only accepted, non-cancelled tasks count as active commitments. Existing tasks retain their IDs, links and history and default to accepted locally without fabricated review receipts.
- **Create GitHub issue** opens the existing editable preview and explicit publication flow. Linking or publishing preserves the Atlanta task. GitHub state remains separate; closing an issue does not silently finish the local task.

All task edits use one revision-checked save. Conflicts retain the winning stored version; failed writes restore the in-memory snapshot. Project links are preserved unless explicitly changed. Local updates appear in history at their actual event time. Meeting confirmation becomes stale when either the task content or the source changes.

The task card shows saved sources and local history. It does not claim to import every remote GitHub comment or automatically notify owners.

## Stages 1 and 2

Task model version 1 adds an optional **Followed by** person independently of owner and assigner. Legacy open/done tasks migrate without moving into Inbox. Existing AI tasks without review receipts get an explicit legacy badge and can be reviewed gradually. Archive/Restore includes standalone user tasks and preserves manager fields, IDs and history.

**Three actions, one word each** (2026-12-20): **Create task**, **Link to existing task** and **Add to project** have the same names on every selection. **Link to existing task** always opens one searchable dialog: search by title, ID, owner or project name and short code, filter by project, and **Also finished**. Linking adds evidence only: the title, owner, state, dates and projects of the task stay as they are. In the task dialog, **Create or link** is two choices with **Choose task…**, and a proposal in For review has **Link to existing task…** with the same dialog.

**The same words everywhere** (2026-12-20, was Make task and Suggest a task): a tracked question or decision, a Gmail message, a Chat selection, a GitHub item and a repository finding offer **Create task** and **Link to existing task**. On a question the linked task derives from the question; on a decision it implements the decision. Linking changes no facts of the task, the question or the decision; a task that is linked already is not offered again.

**Selected text** (2026-12-20): select words in the transcript, the Summary, the Notes or Tasks & decisions. A small toolbar beside the selection, and the same buttons in the panel header for the keyboard, offer **Create task**, **Link to existing task** and **Add to project**. A passage of the notes keeps its words, its lines, the notes version and the moment of its first line. When those lines say something else later, the task and the project evidence show "The notes of this meeting changed after this quote"; the quote keeps what they said then. **Add to project** from the notes saves the passage in the project's Conversations, with a link back to the meeting. Two selections of the same transcript version now make two tasks; before, the second one was refused.

Every new task uses one and the same task editor, whatever the source: transcript selection (**Create task** or **Link to existing task**), Gmail, Chat, GitHub, repository findings, an unanswered meeting question (**Create task**), or free text (**New task**). The dialog always offers the same fields and the same actions — **Draft with AI**, **Improve with AI**, **Create or link**. When a source is attached, its evidence and the AI provider preview are shown inside the dialog, generation is optional, and the source, evidence, task fields, routing and retry receipt commit together. A task made from a question keeps a lasting link back to that question. No task is created until confirmation. Before **Create task** makes a new task, the dialog shows a similar open task or one closed in the last 30 days, with the reason (close wording, same owner, same project). Choose **Open task**, **Reopen** (the same task and ID, with the change in its history), or **Create task** again for a new task. No AI request is sent.

**Improve with AI** (new-task dialog and task editor) sends the current card — title,
description, expected result, plus the chosen project's goal when there is one — to the
configured AI provider after an explicit confirmation, and returns a sharper suggestion in
the same fields. An empty suggested field never wipes a filled one, the suggestion only
becomes real when the person saves, and it can never create or change a task by itself.
The fields stay editable while the AI works. If the person changes the card meanwhile, Atlanta
asks before it replaces the changes with the suggestion. Closing the form, or a failed status
check, cancels the job. The new-task dialog has the same **Expected result** field as the
task editor, so a suggested expected result is not lost.
With reasoning on **Automatic**, a cloud API or a thinking local model (qwen3.5) is asked for
**no** thinking on this improvement, so the editor does not wait for a reasoning pass at all.
Kimi K3 always thinks and rejects a no-thinking request, so there Atlanta asks for its lightest
valid effort (**low**). Another local server keeps its own default.
**Draft with AI** in a **Create task** dialog uses the same policy, because the person also
waits in an open dialog. The page shows no busy state while the dialog is open. The dialog
shows its own progress.

**Create or link** can add the saved evidence to an existing accepted task while preserving its wording, owner, projects and state. Meeting proposals can use **Link to existing task**; the old proposal remains as skipped history and only the target counts as active work. Source, evidence, task fields, routing and the retry receipt commit together. Every create request carries an operation ID: repeating the same capture returns the same ID; changing an uncertain request is refused.

The first notes produced for the meeting being viewed open **Summary** (or **After the daily** when its review is ready), provided the user has no unsaved edits and is still on Transcript. Explicitly selected other tabs are preserved.

## Stage 3: managing the list

Accepted task rows show requester, assigner, latest explicit progress update, and direct owner/state/due/follow-up controls. A field change confirms the human's choice and uses the existing revision check. **Add update** opens the same card focused on the update field.

Project, owner, requester, follower, source, workflow and status filters are retained on this Mac. Choosing **New task in this project** prefills the actual project workspace, independently of the My Work filter.

Select up to 100 accepted visible tasks. Bulk actions allow owner, state, project and dates, with the count, selected titles and action shown before confirmation. Filtering removes hidden rows from the selection. The server validates the whole selection and saves once: a stale or invalid member rejects all changes. An uncertain response can retry exactly the same approved operation. No external message or GitHub write occurs.

**Projects of a task** (2026-12-20, supersedes the single project list): Edit task and New task show each project as a chip with **×**. **＋ Project** opens a search by name or short code with the projects that take work; choosing one adds it and keeps the others. **Use meeting projects** (when the task has meetings) and **No project** are explicit. A finished project stays a chip on existing work but is not offered. Cards in My Work and Today keep the project as a read-only badge.

**Add to project** (2026-12-20) adds one project to the selected tasks and keeps the projects that each one has. **Move to project** (2026-12-15) moves the selected tasks to one active project, or to **No project**. A milestone of another project leaves the task. IDs, history, meetings and sources stay. Use it to move open work from an old project before you archive it. The confirmation counts the tasks that get the project, the tasks already there, the tasks that lose their milestone and the tasks that belong to more than one project (only the new project stays).

## Stages 4 and 5: development and GitHub

The task card merges local history, evidence, GitHub link observations and publication states into **Task timeline**. Action timestamps stay separate from the source meeting date; older evidence without an attachment timestamp is undated. Progress notes can refer to a quote already linked to the task. **Link another source** starts a visible evidence-linking context and reuses the existing source editor without creating another active task.

Prepare me adds local updates, waiting tasks, due follow-ups and cached GitHub activity since the previous meeting, with an owner filter. A written progress update counts as activity even if no field changed. External snapshots never mark local work done or reopen it automatically.

**Check GitHub activity** explicitly reads the linked issue/PR and up to two pages of its [GitHub timeline](https://docs.github.com/en/rest/issues/timeline). **Load next activity pages** continues a partial read. Up to 300 event excerpts per link are retained (1500 characters per excerpt); incomplete coverage and omitted older events are marked. These are snapshots, not a complete audit log. Account switches, offline failures and link removal cannot replace unrelated snapshots or resurrect a deleted link. Cache clearing affects only remote activity excerpts.

Repository readiness verifies read access, repository identity and whether Issues are enabled. It does not claim to prove token Issues write permission from repository push access; that is checked by GitHub only after explicit publication approval. Existing preview, editable drafts, Copy Markdown and durable operation markers remain in use. Unknown publication outcomes can be found and checked from the task card after restart; there is no automatic POST retry. An issue closing or reopening offers a local review action, never an automatic status rewrite.

Manual task capture and evidence linking work with AI disabled or unconfigured. Only **Draft with AI** requires a valid AI provider; no worker starts without it.


## Meeting question sources and concurrent edits

**Create task** on a meeting question creates or reuses its canonical tracked question and commits the task and `derives_from` relationship together. The meeting question shows buttons for its tasks; the task Sources section links back to the question and focuses its row in the meeting. A question stays open until the person records an answer. The same answer is shown in the meeting and prevents the question from returning as unresolved in **Prepare me**; reopening makes it eligible again.

Tracked meeting questions inherit their meeting's project unless the person assigns their projects explicitly. A task made from a tracked question starts with its original meeting, project and source moment. Restoring a manual task into regenerated notes preserves its moment. Choosing **No project** for a new task is an explicit empty assignment; API callers that omit `project_id` retain meeting inheritance.

Creating a task from a notes line or question sends the notes revision captured when its editor opened. If the notes changed, the server refuses to attach the old row index and the editor keeps the draft. Retry after an uncertain response uses the exact same request and revision, so it returns the existing task without creating a duplicate. Older tracked questions can still resolve to their original note by meeting, exact wording and moment; no fuzzy cross-project answer matching is used.


## Tasks that implement meeting decisions

**Create task** on a decision opens the same task editor as a question. Its wording and reason prefill the title and description; the person still reviews and creates the task. The task keeps the meeting and recording moment and an `implements` relationship to the canonical decision. The decision shows its tasks; the task's Sources section links back to the exact decision row. Creating a task does not accept a proposed decision or change the original wording. This works with AI meeting tasks off; the source remains a meeting note and does not appear as a new AI proposal in My Work. The captured notes revision guards against changed or removed rows, and retrying the same request cannot create a second task.

A saved Gmail draft has one envelope indicator beside the task title in both compact and expanded My Work cards. It remains there whether the task has a last update or not; it is not part of the update or the state flags. Its accessible label and tooltip explain that a draft was saved, not sent.


UI audit corrections: compact task cards show summary facts and offer Quick fields in the menu; Inbox keeps meeting proposals before connected-source proposals and excludes fresh proposals from Stale. Closed tasks no longer request review confirmation. Task-title draft markers use content-sized titles; header actions occupy separate flex slots.


Work cards use active, proposed and closed lifecycle presentation. Questions and decisions keep History/GitHub and project administration under More details. Meeting review places routing after content, evidence and actions, inside the same secondary disclosure. Cancelled tasks offer Restore task rather than Mark done.


Library exposes Source above advanced filters and applies it immediately. Meeting cards show recording/transcript/notes readiness from local file availability, separately from the manual Done mark. Narrow layouts wrap Library/My Work tabs, keep menus beside titles and place project chips below. My Work identity setup is a disclosure instead of a permanent form row.

## Compact cards (2026-11-15)

- Tasks share a title/tools row and an editable facts row in My Work and Projects. Mark done/Reopen, Add update and Edit are direct icon buttons with accessible names and tooltips. Timeline and secondary actions stay in the overflow menu.
- Click Owner, State or Due date to open that field alone; close it with the visible close button. Quick fields in the menu opens the full four-field editor. The chosen field stays open across revision-checked saves.
- Description and Sources share the facts row as labelled icon disclosures and expand in place. The last update takes one line; the full update remains in Timeline. Follow-up dates show when assigned and gain an attention colour when due.
- In meeting notes, checked-against-source is a passive shield indicator, separate from Check/Undo check. Edit and Delete are direct buttons; no menu hides a single Delete action. Card actions, including Create task and Confirm, use icons; names and explanations stay in accessible labels and tooltips. Source timestamps stay direct; meeting-task quotations expand below the unchanged facts row. Existing confirmation and undo behavior is preserved.
- Meeting readiness uses accessible indicators for completed stages; missing stages and processing problems retain visible text. The personal Done action is separate from notes readiness.
- Compact layouts wrap at narrow widths. Status uses shape plus meaning, warnings keep text, and controls stay visible without hovering. Light and dark themes use the same theme variables.

Meeting task rows keep state, due date, description disclosure, source moment and GitHub on a shared wrapping facts line. Within an owner group the repeated owner is hidden; standalone rows retain it. Description opens on demand; completed state appears once.

The two-row hierarchy also applies to decisions, tracked questions, meeting-question candidates, Library conversations and meeting review. Projects, source access and secondary context share the facts row. Related question tasks and conversation previews expand in place. Meeting-review evidence and blocking notices remain readable below the two primary rows; Confirm/Edit/Skip retain their handlers and disabled states beside the title.

All direct card actions are icon-only, including Add another task, Create task, Confirm, acceptance/skip controls and the GitHub trigger. Expanded menus retain named choices. Status values, dates, people and context counts remain readable.

Dark appearance (Atlanta Dark, 2026-11-16): neutral near-black surfaces with restrained green. Green marks only the primary action, focus, the selected tab and success. Inputs are darker than their container. Page and dialog titles use the primary text colour. Links and source moments use the info blue. View and filter switches show the chosen view by a selected surface, not by a green frame. Task states have one colour on every screen: To do grey, In progress blue, Waiting amber, Done green, Cancelled muted; Overdue stays red on the due date. Project colours mark only the project: the card's vertical line and the dot in its chip. New projects pick from a muted nine-colour set; a saved project colour never changes. Metadata keeps the monospace stack.

Card action buttons and context triggers use one 32px-high box; icon-only controls are 32px wide, and symbols are 16px. Their frame stays muted green, including destructive hover. The symbols carry action meaning: green complete/accept, blue edit/copy, cyan create/update, red delete, amber check/restore, purple source/link/GitHub, and muted neutral tools. Shapes, names and tooltips remain available alongside colour.

Meeting task context now expands in a separate row while its source timestamp and icon controls stay on the facts line. Source quotation and description have distinct symbols, and opening one closes the other to avoid duplicated context. The expansion uses an explicitly hidden panel rather than relocating native details. Action frames and symbol colours are subdued; card controls have no hover/focus glow, and retain a thin visible keyboard focus outline.

Type and form scale (2026-11-16): page titles are 24px, dialog titles 21px, section titles 16px, field labels 13px and helper text 12–13px. Titles use weight 600, labels 500 and text 400, always in the primary text colour. In dialogs and the New meeting form, fields and buttons are 40px high with 8px corners and 12px side padding; inline helpers such as Improve with AI are 32px; text areas start at 96px, except the task Title. Lists and toolbars keep 32px controls and task rows keep the 28px compact scale, so lists stay dense.

Edit task layout (2026-11-16): the Title is one line and grows only when the text needs more; Description, Expected result and Add an update grow with their content up to a limit (Title, Description and Expected result also in New task). A new update is written in its own frame under **Progress & activity**, and **Activity history** follows right below it, before the people, sources and GitHub sections. The footer stays visible while the dialog scrolls: Cancel task and Send by email are on the left, Close and Save changes on the right. Every field and action stays available.

Confirmations and Undo (2026-11-16): risky actions ask first, and the confirm button is red for actions that remove or end something. Cancelling a task (in Edit task, in the State field of a card or for selected tasks), merging two items, deleting and discarding ask before anything changes; a merge cannot be undone. A merge with different field values asks which value to keep for each field, fills empty target fields from the source, and keeps the source values in the merged history event. Other changes are saved at once and show the result with **Undo** for a few seconds: Save changes in Edit task, editing a title in place, Mark done and Reopen, and the Owner, State, Due date and Next follow-up fields of a card. Undo after Save changes restores only the fields that changed; a progress update stays in the task history.

### Email several meeting tasks

In a meeting's Tasks section, **Email tasks…** opens a checklist of accepted, visible tasks linked to that meeting. Select individual tasks or up to 100 together, then choose **Compose email**. My Work also supports multiple tasks through **Select tasks → Send by email…**. The composer lists the included tasks and lets you edit recipients, subject and text with a live formatting preview.

The default Bulgarian letter presents numbered tasks, details, expected results, owners, start dates (only when set, 2026-12-15), deadlines and states. With the context on, the history also lists each start date change. A shared meeting appears once in the introduction and subject. Quotes and change history are omitted from the default letter. Saving creates one multipart Gmail draft with a plain-text fallback and escaped HTML formatting derived from the edited text; every selected task receives the draft marker. Atlanta never sends the email.

### Main tasks and subtasks

Tasks support one main task and one level of subtasks. In My Work select existing tasks and choose **Add to main task…** to select an existing main task or create one atomically. The task menu provides the same action. In Edit task, **Subtasks → Add existing subtasks…** offers search and select/clear matching tasks. A subtask can move to another main task or detach; its owner, dates, state, history and source evidence stay intact. Main tasks cannot themselves become subtasks while they have children. Grouping uses revision checks and an idempotent request ID; a failed or uncertain request can be retried unchanged.

My Work nests matching subtasks beneath their main task with a collapsible list. Filters still apply to each task: a matching subtask remains visible on its own if its parent does not match. Main cards show completed/total subtasks. Completing a main task with unfinished subtasks requires explicit confirmation and never completes the children. Deleting a main task detaches and keeps its children; merging duplicates requires detaching hierarchy links first.

The email composer explicitly lists the selected main tasks and available subtasks. Only checked tasks are included. **Apply selection and rebuild letter** updates the letter and preserves recipients; replacing edited text asks first, and saving is disabled while an unapplied selection is pending. Selected children follow their selected parent as 1.1, 1.2, etc., retaining individual owners and deadlines. A child sent alone names its main task for context. Suggested related tasks are never automatically added to the email.

Task lists use one compact layout. The Compact/Cards switch and its stored density preference have been removed; task selection and hierarchy controls remain available.

### Task start date

A task can have a **Start date** (2026-12-15): when the work begins. Set it in New task or in
the task editor, before the due date; the start cannot be after the due date.

- The card shows **Starts dd.mm.yyyy** while the start is in the future and the work has not
  begun. Planned work is not late work.
- Today lists your To do tasks under **Time to start** when their start is today or came in the
  last 7 days.
- Today lists your To do tasks under **Starts soon** when their start comes in the next 7 days.
- My Work → Filters → **Sort** orders the tasks by **Due date** (the default) or by **Start date**:
  the nearest start first, then tasks without a start date. Reset filters keeps the choice.
- The history records each change of the start date.
- **Set start date** in the bulk bar gives the selected tasks one start date. A task whose due
  date is earlier refuses it, and then no selected task changes.
- A subtask that starts before its main task shows "Starts before its main task" under its start
  date. A main task shows how many open subtasks start earlier. Atlanta only says so; it saves.
- Prepare me lists To do tasks whose start passed as **Not started on time** in the agenda, and
  a daily adds **Starts today**. An overdue task is not listed twice. The Markdown task list
  shows "starts YYYY-MM-DD".
- The private 1:1 facts count **Not started on time**: the start day ended while the person owned
  the task and it was still To do. See [person-review-history.md](person-review-history.md).

### Task dependencies

A task can wait for other tasks (2026-12-14). Use **Waits for** in New task, or open the task and
use **Waits for** on the right.
Choose an open task from the list to add it, or use **Remove**. The section also shows
**Needed by**: the tasks that wait for this one. A dependency is a link between tasks; it is
not a subtask, and a task can wait for tasks of other projects.

- The card shows **Waits for N** while a dependency is open. Point at it to see the names.
- When you set a task to Waiting or Blocked and every dependency finishes, the card shows
  **Ready to continue**, and Today lists it under **Ready to continue**. A cancelled dependency
  no longer holds the task.
- Atlanta does not change the state of a task by itself. You move it on.
- The save refuses the task itself, a task that does not exist, more than 20 dependencies and a
  cycle (the other task already waits, directly or not, for this one).
- Deleting a task removes it from the tasks that waited for it. Their history records the
  change with the name of the deleted task.

### Tasks versus suggestions in meeting notes

Meeting notes label accepted linked tasks **Task in My Work**, pending registry proposals **Task proposal · Waiting for acceptance in Inbox**, and uncreated note lines **Suggestion from notes · Not in My Work**. Only created tasks show a workflow state. Suggested owners and deadlines are labelled as suggestions. **Create task in My Work…** remains a visible text action and opens the existing review editor; **Accept task** accepts a pending proposal. Section and owner counts distinguish tasks from suggestions. These labels do not create or accept tasks automatically.

### Share a meeting with participants

**Email** beside **＋ Task** in the meeting header opens a deterministic Bulgarian letter containing the saved public summary, discussion and meeting-type sections, decisions, tasks, task suggestions, questions and next steps. It works without an accepted task. Pending decisions and task suggestions are labelled separately; private observations and team analysis are never included. Stale notes must be updated first. This sharing template is separate from the reviewed-only AI Follow-up email in the meeting menu.

Participants identified from the transcript and People are preselected, with one address per person. The connected Gmail account and all addresses in its People profile, plus the profile selected with **This is me**, are excluded from the recipient picker and rechecked on save. Participants without a known email are listed for manual completion. Other contacts and manually entered addresses remain available. The user can edit the text and preview its formatting before saving one HTML/plain-text Gmail draft; Atlanta never sends it. Each saved letter ends with **Изпратено от Atlanta**. Meeting-sharing drafts have their own saved draft reference, separate from the reviewed-only follow-up.

### Task priority

The shared New task dialog and task editor offer Critical, High, Normal (default), and Low.
The shared task card always shows the priority as text: red for Critical, amber for High,
and neutral for Normal/Low, without a colored card background or glow. Priority is a manual
choice independent of due date and state; AI drafting does not set it. Existing tasks default
to Normal. Source linking keeps the existing task's priority. Editing priority supports Undo.

### Task list layout

The controls above the cards (approved 2026-11-19):

- Search and Choose my profile are at the right of the section tabs. They show on the Tasks
  section only.
- The views (Inbox, My tasks, Delegated, Follow-up, Review, All tasks) and the status buttons share one row.
  Open and Overdue show their counts.
- The filter fields have visible labels: Source, State, Project and Owner. Each field shows
  "All" when it does not filter.
- Select tasks, the number of shown tasks and the sort order share one line above the cards.

Tasks share one bordered card in My Work and project views (approved 2026-11-19):

- The head has the tags on the left: the creation date, the source icon, the Gmail draft icon,
  the subtask progress and review notices. The project chip and the tools (Description,
  Open task, the … menu) are on the right.
- The source and draft icons have no text. A linked source or a saved draft shows a green icon.
  A missing link shows a dimmed icon (40% opacity). Each icon has a tooltip and an accessible
  name. The source icon opens the linked meetings and sources.
- The title follows. The last update is one line in a box with a green left edge.
- A divider separates the content from the facts: Owner (+N for shared work), State and
  Priority on the left, the due date with its distance (for example "6d overdue") on the right.
- Subtasks are flat one-line rows on a thin guide line inside the card of their main task.
  The "0/6 subtasks" chip folds and unfolds them.
- Text has four levels: white titles, light subtask names, grey notes and owners, and dim
  dates, separators and inactive icons.

Facts are read-only; the title or Open task opens the task editor. There are no inline owner,
state or date editors. The round control on the left marks the task done; the toast offers
Undo, which restores the earlier state. A done task shows a check that reopens it. In selection
mode, the selection box takes the place of the round control. The origin chip and Description
open mutually exclusive panels inside the card, above the facts. The list header shows the
number of tasks and the fixed order (overdue first, then by due date).

### Email open tasks

In Team → Workload, expand a person and choose **Email open tasks**. Atlanta refreshes the Open column, including shared tasks and excluding paused and finished projects. Only that person's suggested address is checked. Review the selection and text before sending via AgentMail or saving a Gmail draft. More than 100 tasks are offered in separate batches.
The Workload email groups tasks by effective project and includes the description and goal when present. Shared project combinations have one section so each task appears once. Unassigned tasks come last.

### Outgoing correspondence

Task, meeting and follow-up Gmail drafts and direct AgentMail task messages use LINKIN styling with an inline logo, preparation date and the footer “Изпратено от Atlanta”. The plain text alternative preserves the edited content. Workload totals reflect the current selection. Past due excludes waiting and blocked tasks, as in Workload. The blocked count includes only blocked tasks.

For a single known recipient the editor uses the first name, preferring a Bulgarian alias when available. Multiple or unknown recipients get a neutral greeting. Changing recipients preserves custom greetings. The introduction uses body text. Numbered tasks show the dates and state together before long descriptions.
