# Projects, conversations and the workspace

### Project workspace

Open **Projects** to create a project independently of a meeting and see its
meetings, tasks, decisions, questions and linked source evidence together.
**Unassigned** collects meetings and work without an effective project.

**Projects** opens on the project cards (2026-12-17). The projects that need attention come first, with the reason,
the next milestone and the owner. Choose a stage above the cards, or search by name, short code or other name in every stage: the search says **Search covers every stage**, no stage stays
selected, and each card shows its stage (2026-12-20). A
project opens with **Now**, its milestones, risks and open work.

**The project at a glance** (2026-12-20, supersedes the Project details list): the Overview starts with the short code,
the type, the owner and the dates, the GitHub repositories and named links (they open in the browser), the goal and the
folded **Project description**, with **Edit project** beside the name.

**Projects of single notes lines** (2026-12-20, extends the daily topic projects to every meeting type): each line of
the notes has a small **＋** that adds a project that takes this meeting, and each chosen project shows as a chip with
**×**. A change saves at once and offers Undo. The meeting keeps its own project, no task changes, and nothing suggests a
project here by itself. A line is found again by its section and its words, so it keeps its projects when the notes get
new lines; other words are another line. The project shows these lines under **Discussed in other meetings** in its
Meetings tab and in its Timeline.

**Add existing work** (2026-12-20): Project → Work has **Add existing work** beside **New task in this project**, for
projects that take work. It lists the open tasks, accepted decisions or open questions that are not in the project, with
**All**, **No project** and **Other projects**, and a search by title, ID (`#TASK-…`), owner or project name and short
code. **Keep their other projects** is on by default: one item then belongs to several projects, and Atlanta never makes
a copy. Without it, the work moves to this project after a question.

**One place to manage a project** (2026-12-20, supersedes **⋯ → Project settings**): the Overview shows the setup advice
and the project at a glance, and the project **⋯** menu has **Edit project**, the stage actions, **Archive project…** (or
**Restore project**) and, apart at the end, **Delete project…**, which asks first. An old `section=settings` address
opens the Overview. **Settings → Projects** is a directory: each project shows its stage and **Open in Projects**, and
the series of recurring meetings stay managed there.

**One project editor** (2026-12-20): **New project** and **Edit project** use the same dialog. Only the name is
required. It has the stage (only for a new project: Active or Planning), the color, the goal, the owner, the start and
target dates, and the other names under **Identification and matching**. The dialog stays open until the save works,
and one save writes every field or none. When the project changed in another window, the save is refused. The Overview
shows the details read-only with **Edit project**. A series keeps its quick **Rename**. New and Edit project have the same fields, also **GitHub
repositories** (2026-12-20, supersedes the separate repository editor): owner/name, the `https://github.com/…` address
with or without `.git`, or the `git@github.com:…` address. The list offers the repositories that GitHub sync already
read; the editor asks GitHub only when you choose **Refresh list**. Each repository opens on GitHub. The repositories
save with the rest of the project, in one change. When you remove a repository that tasks use as their destination,
the editor asks first. A GitHub draft without a repository offers **Link a repository**, which opens the same editor.
Only a new project chooses its stage here.

The editor also has a **short code** (for example SAP-PRINT: 2 to 16 letters, digits or hyphens, unique without regard
to case), a **description** and **Links and documentation** (2026-12-20). The short code shows next to the name on the
project page and card, and project search and Jump to find it; task IDs do not change. **One project identity**
(2026-12-20): a compact chip (on tasks, meetings, conversations and team cards) shows the short code, or the name when
there is none; hover or focus shows the full name and the stage. Project lists show "CODE — Name", and search results
show the full name with the code. Each link has a category, a
title, an https address and an optional description. An address with a user name or password is refused, and you must
not paste passwords or tokens. The description and the links stay on this Mac: no AI request reads them. A backup keeps
them; a restore leaves out a short code that the library already uses. **New project…** in the meeting project dialog still needs only
a name.

Each project has a **Stage**: Planning, Active, On hold, Completed or Cancelled. The stage is your
choice. It is separate from the health, which Atlanta calculates, and from the archive, which only hides
the project in lists. Before a project becomes Completed or Cancelled, Atlanta shows the work that is
done and the work that remains: open tasks, results that wait for acceptance, open questions, open risks
and milestones that are not reached. Nothing closes by itself; open work stays open until you close or
move it.

**New work** (2026-12-20): only a Planning or Active project takes a new task, a new conversation, a new milestone or a
new risk. An On hold project also takes a new meeting, because a meeting can be about resuming the project. A Completed,
Cancelled or archived project takes nothing new: reopen or restore it first. Atlanta checks only a new association.
Existing tasks, meetings and conversations keep their project, and you can still finish, correct or move them out. A
Completed or Cancelled project still takes a meeting dated on or before the day of its stage, as a correction of the
history. Without that day, it does not.

The project lists follow the same rule. A list that assigns work shows only the projects that take it, in Active and
Planning groups. The current project of existing work stays in the list, marked with its stage and "current". A filter
for history (Library, Search & ask, Team, Prepare me) shows every project, grouped by its stage. Projects without new
work have no **New task in this project**, **＋ Milestone** or **＋ Risk**.

A new task never takes a project without new work from its meeting. This is true for a task from the notes, a
question, a decision or an accepted proposal. The task then has no project, or only the projects that take work, and
the meeting stays linked as its evidence. New task says that the meeting belongs to a finished project. **Use meeting
projects** cannot bring such a project back. Older tasks keep the projects they inherit. In a daily, code suggests only
projects that take new work, and a topic takes a project only when that project takes the meeting. Project setup
offers repository tasks only to projects that take new work.

**Complete** and **Cancel** list the work that is done and the work that remains. With open work, the button says
**Complete anyway** or **Cancel anyway**: nothing closes, and the project takes no new work after that. A Completed or
Cancelled project offers **Reopen project…**, and an On hold project **Resume project**; both make the project Active.

**Stage changes** (2026-12-20, supersedes the Stage list and the Reopen button): the project **⋯** menu has the actions
for the current stage, and nothing else changes the stage. Planning: **Start project**, **Put on hold**, **Cancel
project…**. Active: **Put on hold**, **Complete project…**, **Cancel project…**. On hold: **Resume project**, **Complete
project…**, **Cancel project…**. Completed and Cancelled: **Reopen project…**, which asks first. Archived: restore first.
The backend refuses every other change, for example Completed → Planning. A new project starts as Active or Planning. An archived project is restored first; a restore keeps its stage. Until then, its name, settings,
repositories, stage, milestones and risks do not change (2026-12-20: the milestones and risks also show without controls). A backup keeps the stage, its day and the archive. A restore into a library
that has a project with the same name joins that project and keeps its local stage. Restored meetings and tasks keep
their projects, because a restore is history, not new work. A new project with the name of an
existing project is never made (2026-12-20). Atlanta says that your entries are not saved and offers **Open existing
project** or **Continue editing**; for a project that takes no new work, also **Reopen project** (or **Resume** or
**Restore**). Continue editing keeps everything that you entered. The meeting project list says when it shows a finished project for a meeting of
its last day or earlier.

A **Completed** project with later work offers **Make project active** (2026-12-17): an open task that was not open when you
completed it, or one that was finished and reopened after that. **Keep Completed** hides the offer until there is later work. Atlanta never
changes the stage by itself.

**Finished projects in daily views** (2026-12-20): an open task whose projects are all Completed or Cancelled (or a
mix with On hold) is an exception. Today shows it behind one line, **N open tasks in finished projects**, with the same
exceptions as paused work: a task in Focus or a task whose next check came stays in its place. **Team → Workload** counts
it in **In finished projects**, and an unowned one still counts as unowned. Focus suggests no task of a finished project.
The health of a Completed or Cancelled project is its final stage and the open tasks that remain; its card shows no
health badge. The weekly review lists **Projects completed or cancelled** in the week. Prepare me and Search & ask keep
every project, with its stage.

**On hold** pauses the work (2026-12-16). **Team → Workload** counts its tasks only in their own column, and Today keeps
them behind one line, **N tasks in On hold projects**. These stay in Today: a task in Focus, a task whose next check came,
and a promise or an agreement to help. A task that also has another live project that is not On hold is not paused. My Work and the project page
show all tasks, and no task changes. When the project is Active again, its tasks return to both views.

**Project type** (2026-12-20): **Delivery** (the default) or **Ongoing**, chosen in the project editor. Atlanta never
chooses it, and a change keeps every other field. An Ongoing project, such as a service or a team, needs no target date
and no milestone: its setup asks only for a goal and an owner, and its health is not "No plan yet" or "Not enough
dates" because of them. Past-due, blocked and late work still need attention. It can still have dates, milestones and
risks.

A Planning or Active project without a goal, an owner, a target date or a milestone shows **Set up this project**
(2026-12-20: On hold, Completed, Cancelled and archived projects get no setup advice). **Edit project** sets the goal,
the owner and the target date; **Add milestone** opens the Overview with the milestone form ready. The
section shows the existing work of the project. It lists open tasks without a project whose repository is
one of the project's repositories; **Add to project** adds one task at a time. **Review tasks without a
project** opens the unassigned work. Atlanta never assigns a task by itself, and the section uses no AI. It
leaves when all four steps are done.

Use **Archive project…** from the project overview to take a finished or paused
project out of active project browsing. The confirmation shows open tasks and
questions. Archived projects keep their ID, source links, meetings and tasks.
Choose **Show archived projects** in the browser to open one and **Restore project**
to return it to the active list. My Work includes tasks shared with an active
project and lets you explicitly filter to an archived project.

A project can carry an optional **goal** — free text of up to 500 characters,
set on creation and edited later in Settings → Projects. The goal says what the
project exists to deliver; it travels with the project name to the AI endpoint
during task matching, so work outside the goal is less likely to be matched to
that project. Keep it free of secrets you would not send to the AI provider.

Each accepted WorkItem has an **Assign to project** control in My Work and the
project workspace. Choose one or more projects and save. A saved empty selection
means explicitly unassigned. **Use meeting projects** restores automatic grouping
from linked meetings. Manual choices survive source sync and notes refresh;
assigning a project does not accept a proposal or change a task/source status.
External sources appear through their accepted/linked WorkItems and saved quotes.
Moving a meeting updates inherited assignments, while preserving manual choices.
Archive/Restore retains assignments and maps project IDs to restored projects.

Projects now also link transcript excerpts and cached Gmail/Chat conversations directly, without requiring a WorkItem.


### Project Now

The project overview starts with **Now** (2026-12-15), above Health. Atlanta counts it by code
for the chosen project:

- **Next milestone**: the open milestone with the nearest date, its state and its done tasks.
- **Requires attention**: blocked or waiting tasks with who or what they wait for, past-due tasks
  (not blocked), missed starts, results that wait for acceptance, open high-impact risks and open
  tasks without an owner. A line shows only when its count is not zero.
- **Last 7 days**: tasks completed and created, due dates moved later, tasks that became blocked
  or moved on, risks opened and closed, and milestones reached. The weekly review reads the same
  changes in the same way (`app/work_changes.py`).

### Project health and risks

The project overview shows **Health** (2026-12-15). Atlanta sets it by code and lists
every reason; no AI judges the project.

- **Off track**: the target date passed with open tasks, or a milestone is late.
- **Needs attention**: work is due after the target date, a milestone is at risk, a high-impact
  risk is open, an open task is past due or blocked, or a To do task passed its start date
  (2026-12-15).
- **On track**: a plan with dates exists and nothing above applies.
- **Not enough dates** (2026-12-15): open tasks, but no target date, no milestone date and no
  due date. Atlanta cannot measure progress, so it does not say On track.
- **No plan yet**: no open tasks, dates, milestones or risks.

The project card shows the health badge, except for No plan yet.

Record risks under **Risks** with **＋ Risk**: what may go wrong, its impact (low, medium or
high) and an optional plan to handle it. **Close** a risk when it no longer applies; **Reopen**
brings it back. Only open high-impact risks change the health. A restored project keeps its risks.

### Project owner and dates

The Overview shows the owner and dates (2026-12-15); **Edit project** changes them. Choose the
owner from People, and set an optional start date and target date; the start cannot be after the target. They are stored
in `projects.json`. The project card shows the owner, the start date and the target date.

Atlanta compares the dates with the open work by code and shows the result next to the title:

- **Late**: the target date passed and open tasks remain.
- **At risk**: an open task is due after the target date, or an open milestone targets after it.
- **Planned**: a date is set and nothing above applies.

The notes under the fields say how many days are left, or how long ago the target passed, and
name each task count or milestone that does not fit. They also count the To do tasks by their
start date (2026-12-15): "N not started on time" and "N start in the next 7 days". These counts
do not change the state. Deleting a person removes them as the
owner and keeps the dates. A restored project keeps its owner and dates.

### Project milestones

A milestone is a named target in a project, with an optional start date (2026-12-15) and
target date (2026-12-14). The start cannot be after the target. Add it
in the project overview with **＋ Milestone**. Link a task to it with the **Milestone** field
of New task or the task editor. The field lists the milestones of the task's project and hides when the
project has none.

Atlanta sets the state of each milestone by code and shows the reasons next to it:

- **Reached**: you marked it reached. Open linked tasks are named.
- **Late**: the target date passed and you did not mark it reached.
- **At risk**: a linked task is blocked or past its due date, or the target is within 7 days
  and tasks are still open, or the start date passed and every open linked task is still To do.
  A start date in the future shows as "starts in N days".
- **On track**: the other cases with linked tasks.
- **No tasks**: no task is linked yet.

When every linked task is done, Atlanta suggests **Mark reached**, also after the target date. Check the result first.

Only accepted, visible, active tasks count. Atlanta does not mark a milestone reached by
itself, and no AI is used. Deleting a milestone keeps its tasks; they lose the link, and the
task history records it. A restored backup keeps the milestones and their IDs.

### Conversations library

**Conversations** is the full browser. Its **Recent meetings** card shows the five newest
meetings; its **Project** list limits them to one project. Search saved transcript text or titles and
filter by project, series, participant and inclusive Europe/Sofia dates. Results
load while you scroll, 50 at a time; search and filters cover every conversation. A return to Library keeps the
loaded rows, the scroll position, the selection and the filters. Meeting speaker names come from the current saved
transcript (draft captions are used only when no final transcript exists).

Select up to 200 meetings and move them to a project together. Scope revisions
prevent overwriting a newer project assignment; active meetings cannot be moved.
The app journals the scope update so an interrupted batch completes on restart.
Explicit WorkItem project assignments are preserved. A series is retained only
when its parent project stays the same, unless a new series is selected. A meeting
always keeps its team series.

From a saved transcript choose **Add to project** (2026-12-20, was Attach excerpt to project), choose one or more
projects that take work (with a search when the list is long), and select speaker turns or a time range. Ranges include complete overlapping transcript segments,
up to 500 segments per excerpt. The app checks the transcript revision and saves
a pinned quote with its timestamps, speaker labels and original meeting link.
It does not copy audio. Editing or removing the transcript preserves the quote
and marks its original as changed/unavailable. Saved excerpts support multiple
projects through **Save project links**.

Choose **Gmail threads** or **Chat conversations** to attach cached conversations
without accepting or creating a task. This is a bounded snapshot of the existing
cache, not a request for complete remote history; attachments are not fetched.
Snapshots do not update automatically and no AI request or connector write is
made. Refresh normal source sync, then explicitly attach the new cached revision
if needed. Saved snapshots remain readable after disconnecting or clearing the
source cache. Unassigning them retains the local evidence and existing archives.

In **My Work → Gmail** or **Chat**, **Attach to project** on an open thread or
conversation saves the same snapshot directly. It shows the projects that already
have it; choosing again saves the current cached version.

**Timeline → Trace** shows one row for each group of linked work: the conversation
where it started, the decision, the tasks, their GitHub issue or PR, and the merged
code change. Items join a row only through links that a person saves with **Link to
another item** on a task, decision or question (implements, comes from, supports,
same as). The other steps join by identity, never by similar text or dates: the
item's meetings and source quotes, the attached excerpt that contains the quoted
moment, the attached thread or Chat space of a Gmail or Chat source, and the merged
PR with the same repository and number in a repository report of the connected
GitHub account. Each step opens its evidence. **Timeline → Events** lists the same
records by day, including those merged code changes.

The planned dates (2026-12-15) appear in both views. A task step shows its **Start** and
**Due** date. Under the title, a short list shows the **Start** and **Target** dates of the
project and of its open milestones, ordered by date. Set those dates in Overview.

Projects have **Conversations** and **Timeline** tabs. The timeline combines
meeting/source dates, recorded WorkItem history and dated GitHub source captures,
with evidence navigation and explicitly stored relationships. It does not infer
causality, completed work, successful CI or deployments. It shows current item
wording/status alongside event dates, up to 300 newest events. Links and pinned
quotes are included in Archive/Restore; project IDs are remapped on restore.
The additive conversation-link collection upgrades the WorkItem SQLite schema
to version 3; older app builds refuse this database rather than discarding links.


### Consistent periods, preparation and confirmed identities

The Library, repository reports, analytics and task dates share the Atlanta date
picker, with keyboard navigation, typed ISO dates and Today/Yesterday/Last 7 days
period shortcuts. A calendar day uses local dates, preserving DST boundaries.
Library batch actions appear only after selecting meetings.

Meeting type is visible before recording. Prepare me asks which upcoming meeting
to prepare when a project contains mixed types; an explicit choice can override a
series default. Preparation retains the whole project's work but takes typed
context from the last matching meeting. Backlog refinement adds readiness,
acceptance criteria and estimation blockers. Sprint review distinguishes shown,
finished and explicitly accepted changes. Saved templates and prior notes remain
unchanged until the user reprocesses or edits them.

GitHub draft options regenerate untouched fields while keeping manual edits.
Issue and comment edits are retained separately in memory during the page session.
Review regenerated text compares both versions before explicit replacement.
Drafts are not published, stored in browser storage or sent to AI by this feature.

Confirm a message sender with Link sender to person. Gmail matches a manually
confirmed exact email; Chat requires a confirmed stable users/ ID scoped to its
Google account. Display names and voice are never used to guess channel links.
Renaming a person retains the previous name as an alias. Numbered speakers stay
scoped to their meeting. Profiles join saved statements/commitments, existing
GitHub assignments and matching local email/Chat cache messages. Profile channel
coverage is bounded to 1000 cached threads/messages and 50 matching messages per
channel. Clearing a source cache removes its profile message preview, while
confirmed identities remain in people.json and library archives.

GitHub resource links distinguish Found in local cache, Checked in GitHub and
Not checked/offline. They show the cache timestamp and/or last live check when
known. Check in GitHub performs an explicit read-only refresh; a failed refresh
preserves the previous title/state and labels it unavailable. Legacy links whose
verification origin is unknown ask for a new check. These labels never mark a
local task completed or claim CI/deployment success.


**Suggest a task** now drafts one task with the selected notes model from the selected
Gmail message, Chat message, GitHub issue/PR or saved repository finding and its evidence.
Review the model/provider before generating, then edit the multiline draft and choose
**Create task**. Only that confirmation creates an open local task in My Work, with pinned
source evidence. Cancel discards the draft. Generation does not create a proposal or task,
assign an owner/deadline, or publish anything to GitHub. A changed source requires a new draft.

### Before and after the daily

Open **Team → Needs me → Before the daily**. Select a daily stand-up series, or create
one there. A **team series** belongs to no project (2026-12-16): use it when the people of the
daily work in several projects. **Make team series…** changes a series of one project into a
team series; its meetings, agenda and tasks stay. A team series lists the **earlier dailies without a
series**: choose the dailies of this team and add them in one step. They keep their project, so no
task changes its project. A team series goes **person by person** (2026-12-16), in the same order each day. A person shows the tasks
that need a word (blocked, waiting, next check due, due today, past due, ready for review, planned start
passed) and what they said at the last daily: blockers, agreed work and the plan of that day, each with its
moment. A line that you skipped does not return, and a line that became a task shows as that task. Tasks come
from all projects that are not archived; tasks of On hold projects stay out until their next check comes.
**No person named** keeps the lines and tasks without a known person. **I promised to help** shows your
promises from these dailies. Agreements from a 1:1 do not show here, because this page is often on a shared
screen. Code selects everything; no AI reads it. On **New meeting**, the Daily stand-up type selects the team series when there is one clear
choice. The view shows changes since the last
daily, decisions, blockers and checks. Add up to three topics to its agenda.
For a daily that you recorded elsewhere, choose **Import this daily…** (2026-12-17).
**Start next daily** opens recording setup with that project (if any), series and
meeting type. Topics stay on the series until you remove them or mark them
discussed in a meeting. A topic added after a meeting started belongs to a
later agenda.

**After the daily → By project** (2026-12-17) shows the same lines by topic. Choose the project of a topic,
or **No project** for work outside projects. Atlanta suggests a project from the linked task, your choice at an
earlier daily of the same series, or a project name in the notes; **Use** saves it. A name inside a
line is a weak sign: **Use all** leaves it out. A choice from a later daily or from outside the series says so, with
its date. **Other project…** on a line gives that line its own project; the other lines follow the topic. A line
without a topic gets a suggestion from the topic that you chose within 30 seconds of it. Read these lines under
**Lines without a topic**, then take them one by one or together. Nothing is saved before you click, no AI reads
the lines, and no task changes. When new notes rename a topic, your choice stays with its moments in the
recording. A project can have **other names** in **Settings → Workspace → Projects**: what people say in a
daily. A name that fits two projects gives no suggestion. **Project → Timeline → Activity** shows the topics
that you chose for the project, with each line and its moment. **Create task…** starts with that project.

**After the daily** groups pending commitments, progress, blockers and plans
by person and shows shared or unassigned entries together. Topic labels come
from the notes. Check the transcript moment for each suggestion. Confirm a
decision, create a task from a new commitment, or search open tasks by title,
project or owner and apply an update. A daily can update tasks across projects,
including when the meeting has no project. A shared daily without a project
also sends its decisions and promises to help to Needs me. You
can choose a state, start date (2026-12-15), due date and next check while applying the update.
The start date cannot be after the due date. Atlanta
saves the passage with the task history and checks that the notes, transcript
and task still match your review. Pending regenerated notes must be reviewed
first. **I promised to help** does not review the line: you can still apply
its update to a task. Commitments, blockers, decisions and updates that name an
open task come first; the form preselects that task. Other status lines and
questions wait under **Status and context**, with **Mark all reviewed**.

**Needs me** brings together decisions raised at dailies, explicit promises to
help from dailies and 1:1s, and due checks on tasks you own, share or follow after
you choose your profile. A check on a shared task names the owner, who stays
accountable for it. A task you follow for someone else also shows under **Results to check**
when its start date passed and it is still To do (2026-12-15), unless a check date is set. Your
own tasks show under Time to start in Today instead. Record **I promised to help** and **Mark help provided**
in the daily review. The dashboard and agenda use saved local records without
requesting another AI analysis.

### Workload: the open tasks of the team

**Team → Workload** shows one row for each person in your team today (2026-12-15). Atlanta
counts the open tasks from the task list; no AI reads them, and nothing leaves the Mac.

- **Open**: the open tasks the person owns or shares.
- **In progress**, **Waiting or blocked** and **Ready for review**: the states of those tasks.
- **Past due**: the due date has passed.
- **Past due while blocked**: past-due tasks that are Blocked or Waiting now (2026-12-15). They
  do not count in **Past due**: blocked is not late, as in the 1:1 facts. The count uses the
  state today; the 1:1 facts use the state on the due date.
- **In On hold projects**: open tasks of paused projects (2026-12-16). The other columns do not count them.

Open a person to see how many of the tasks are shared, start later, are due in 7 days, have no due date or have
a high priority (2026-12-17). These counts are not columns, so the table fits a small window.

The person with the most owned tasks comes first. Click a name to see the tasks, and click a
task to open it. A task with an owner name that several people share counts for nobody, and the
line under the table counts the open tasks with no owner. Tasks only in archived projects, and
proposed, hidden, done or cancelled tasks, do not count. A count does not judge a person: open
the tasks to see the work.

### Increments: the work of the team between two discussions

Open **Team → Increments**. An increment is the period between two team discussions.
It runs from its start date to the start of the next increment; the newest one runs until
today. Choose **Start the first increment…** or **Start next increment…** and a date. Dailies
from that date belong to the new increment. Only the newest increment can be removed; its
dailies then belong to the increment before it.

**Planned to start** (2026-12-15) lists the tasks whose start date falls in the increment, with
the owner, the start and due dates and the state now. The open increment counts starts up to
today. A task still To do shows **Not started**, and the heading counts them. The list comes from
the task dates by code. It needs no read dailies. The report gets only its two counts (below).

**Read dailies with AI…** shows the model, the address and the size of the requests first.
Nothing is sent before you confirm. Atlanta then reads each daily of the increment, oldest
first, with one request to the configured notes provider. Each daily is read once. It is
read again only when its transcript changes or the built-in instructions change. The result
stays in the meeting folder (`daily-work.json`). A stop keeps the dailies that were already
read. A daily that fails is skipped, and the end of the reading names it with its error. Read
dailies with AI… tries it again. Three failures in a row stop the reading, because they point
to the provider settings, not to one daily. The answer of one daily may use up to 32,768
tokens, or less when the model context has less room.

Each line of work has the person, the state (planned, started, continues, done, blocked,
waiting), what it waits for, its systems, and a short quote. A line stays only when its quote
is in the transcript at its moment. Speaker labels of automatic transcripts are often mixed,
so the name is the speaker in the transcript, not a verified fact: listen to the moment.

**Work across dailies** groups the same work. Each later daily gets the work names of the
earlier ones, so the model can reuse a name when work continues. Otherwise two lines join only
through a shared system, and a system that many dailies name (for example SAP) also needs a
similar rest of the name. Work in more than one daily comes first; **Show all** lists the rest.
**Report** builds the report of the increment back to the team. Atlanta finds the facts
itself, without AI: the numbers (compared with the previous increment) and where the work
stops. A signal is work that stays open in three or more dailies, open work in three or more
dailies with no task, work that is open a week or more after it was called done, and a person
or an outside party that the team waits for in two or more dailies. The signals with the most
dailies, days and people come first, each with its quotes. The numbers also count the tasks
with a start date in the increment and how many of them are still To do (2026-12-15). Only the
two counts go into the request, not the task titles.

**Draft the report with AI…** shows the model, the address and the size first. One request
sends the numbers, the signals and their quotes with names; no transcript is sent. The AI writes
the text in Bulgarian: what happened, what went well, up to three problems with a question for
the team each, and questions for the discussion. It may only choose among the signals, and every
statement must cite its quotes; Atlanta drops the rest and builds the Markdown with the numbers.
The draft stays in `increment-reports/` on this Mac. Edit it, **Save**, then **Copy** it into
the email or **Download .md** for the meeting. A new draft replaces the saved text. The report
names people, as the team decided, but it describes work and its conditions, not people.

**For each person** lists up to two good lines and one line to improve for each person, you
included. Each line must cite quotes of that person's own work, or of others who wait for them.
Good lines go into the team text. A line to improve stays for the 1:1: it is not in the team
text until you choose **Share with team**, and **Keep for the 1:1** takes it out again. Any line
can be chosen for that person's 1:1 in **Team → Reviews → Private preparation context**, like the
team observations of a meeting. A signal with no task has **Create task…**.

**Finalize…** fixes the text as a version: the text the team got. A final report cannot change;
**New version** makes it a draft again, and the versions stay. The report of the next increment
starts with **Last time**: each problem of the last final version, and whether this increment
still shows it. Atlanta checks this by code, against the signals of the new increment.

### Reliable editing and a consistent workspace

Dates are shown/entered as **dd.mm.yyyy** (date/time: **dd.mm.yyyy · HH:MM**, Europe/Sofia), while API and archive date-only fields retain ISO values. The compact Library keeps Search, Project and Period visible, with additional filters under More filters. Filters stay in session state when returning to the Library.

**Sources** in the sidebar opens Gmail, Google Chat, GitHub and AgentMail. Each source has its own address (`?view=work&tab=gmail`). **Suggest a task** opens a source-aware editor; generate with the shown AI provider or write manually, choose a project, then **Create task**. Generation can be cancelled. Draft retention is optional and limited to 24 hours on this Mac. A successful task creation remains successful even if refreshing its list fails; **Open task** returns directly to it.

Project and meeting type are visible before recording. Project-level **Prepare me** includes externally sourced tasks explicitly assigned to that project. Transcript/note edits are protected from late refreshes and navigation races, and calendar Clear updates the saved due date.

The desktop app warns before quitting with unsaved editor changes. **App menu → Recover interface** reloads the interface while recording and the local backend continue; unsaved edits require confirmation. Copy diagnostics omits credentials and source text.

Repository reports analyze bounded groups of changes and then synthesize the supported source passages. Per-change findings and exact evidence remain available. See [UX validation and benchmark limits](ux-flow-validation.md) for the implemented contracts and reproducible measurements.


### Editable AI instructions

**Settings → Prompts** configures the AI operations: meeting notes/tasks/decisions,
notes consolidation, transcript correction, meeting titles, Gmail commitments, task drafts, task card
improvement, follow-up emails, GitHub change analysis, GitHub report synthesis, search answers, team
analysis, 1:1 review preparation, task matching, semantic topic matching and task titles.
Edit the task layer
(language, style, focus and extraction priorities); source adapters, JSON schemas and
runtime evidence checks remain in code. Transcription vocabulary remains under Recording.

Each operation has one built-in prompt in the app. The Prompt Lab uses the production message builders for meeting notes, task drafting and improvement, semantic topic matching, and both parts of team analysis. Lab inputs are synthetic apart from the supplied test excerpt. The original global Atlanta task-card template is treated as a Bulgarian language preference when its original text matches exactly; edit the layer to customize other instructions. Your layers add to it in order: global →
meeting type → individual meeting. Without a layer, only the built-in prompt goes to the model.
**Preview test request** shows the exact messages.
Meeting-specific scopes apply to notes, correction, titles, topic matching, team analysis and
task matching. Operations
spanning sources use global instructions. **AI instructions** next to a meeting's type
opens its override. Save blank / Reset to inherited removes only that layer. The last
20 versions per layer can be loaded into the editor and saved as a new version.
Concurrent edits require reloading instead of overwriting another save.

Recording start freezes the instructions. Processing retries keep the saved snapshot;
explicit reprocessing uses the current configuration. Saving instructions never reruns
old meetings or changes tasks automatically. Select a meeting in the notes editor and
choose **Generate new notes for this meeting** to explicitly request a new proposal;
saved notes remain until the existing review flow accepts changes. `prompt-history/`
inside the meeting retains used snapshots, with the latest step snapshot in
`prompt-<step>.json`. Archives include `ai-prompts.json`; restore adds missing prompt
layers without replacing existing overrides.

**Test with an excerpt** previews an explicitly pasted snippet (up to 4000 characters),
assembled test messages, schema, destination and model before approval. Tests always
use the saved **Notes** destination, even for stages whose production provider is
configured separately. The source is synthetic; normal whole-meeting chunking and
source collection are not simulated. An isolated cancellable worker runs the request,
validates the result and holds it in memory without writing meeting outputs or creating
tasks. Recording/processing takes priority. The test never loads a meeting transcript
automatically. No cloud/model quality claims follow from a successful test.

**Meeting types → Customize a copy** copies a built-in's section definitions and
preparation style into the editable template form. Save gives it a separate identity;
existing meetings retain their saved template. Prepare me is deterministic from saved
data and uses that preparation style, without an LLM request or a separate AI prompt.

### Compact everyday navigation

**New meeting** keeps name, type and project together. Audio and recording controls
live in a separate disclosure; Start recording remains visible at the bottom. **Import**
opens its own view. **Library** starts with Search and closed Filters, with chips for
active filters and an explicit Apply action. Empty Library and My Work views show the
next useful action instead of unused controls.

Projects use **Overview, Work, Meetings, Conversations, Timeline**. Sources and the project actions are in
**⋯**; Work includes its kind filter. The project selector stays in the page header, after the title, on every tab. The **Recent meetings** project filter in Library is
separate from the project workspace, and full search is **Search & ask** in the sidebar. Below 1000 px navigation becomes an icon rail; phones use a compact top bar.

Meeting detail has one next primary action. Transcript editing is in its header; Save
appears during editing, and cancel protects unsaved corrections. Select transcript text
to attach an excerpt; the confirmation uses complete source segments to retain exact
quotes and timestamps. Files, AI instructions and next-meeting preparation are in More.
Settings groups the original panels under **Recording, AI, People & sources, Workspace,
Advanced**. Diagnostics are in **Advanced → Help**. Existing project-section links remain
valid. See `docs/ux-flow-validation.md` for measured layout and test boundaries.

### Manual tasks

Use **New task** in My Work for a standalone action, or **Add task** in a meeting for a meeting-linked action. Set the title, description, owner, due date and project before saving. The new task dialog and the task editor use the same fields in the same order: Title, Description (always visible), then owner, state, project and dates. The owner comes from People in both; a name from the notes that is not in People stays as said. Meeting task rows have **Edit task**; My Work uses the existing task editor. These are normal local WorkItems with history, status, project routing and GitHub preview/approval. Creating one does not call AI or publish externally.

User-added meeting tasks survive regenerated notes and remain available before notes exist. No transcript timestamp is invented. Deleting the meeting keeps the user task in My Work without a dangling meeting link. A repeated creation request uses the same request ID to avoid duplicates after a lost response.

### Project repository links

In **Projects → select a project → Overview → Repositories**, click **Link repository**, search the accessible repository list and use **Link selected repository**, or enter `owner/name` manually. **Save links** applies the staged changes; the editor shows unsaved changes and warns when unlinking a repository used as a task destination. A repository can belong to several projects. Unlinking keeps existing issues and historical GitHub links. Manual entries do not prove access.

A task can publish only to a repository linked to one of its effective projects. Removing its chosen destination requires explicit reselection; Atlanta does not silently substitute another repository. Multiple linked repositories require a choice unless the task already has a valid destination. Changing the project repository links invalidates earlier publication previews, including removing and subsequently restoring the same link. Failed project saves restore the previous in-memory configuration.

### One People directory for meeting participants

People is the shared directory for meeting participants, task owners and confirmed channel
identities. Naming a new participant creates a People profile; choosing an existing person
changes the participant in this meeting, without adding a global alias. Edit global aliases
explicitly in the person's profile. Person renames retain the old name as an alias, preserving
older meetings, task ownership and voice matching.

Legacy `speakers.json` names import once into `people.json`. Exact unique names/aliases reuse
existing profiles and IDs. Original legacy bytes remain in `speakers.migrated-*.json`; the old
list is no longer a live registry. Ambiguous matches require review in People. Corrupt source
files are retained and reported. Unidentified `SPEAKER_00` labels stay meeting-local.

Optional voice matching uses profiles already present in People and only proposes a name.
The person's detail shows current local voice samples. Deleting a person stops future voice
suggestions for that profile; original meetings, audio and saved task text remain available.

## What stays when something is deleted

- **A meeting:** accepted tasks and decisions stay in My Work (2026-12-17), with their history and project.
  Their quotes from that meeting are removed with it. The task says when its meeting was deleted. Suggestions that nobody accepted are removed.
- **A task:** the task leaves the notes of its meetings. A topic of a daily agenda that points to it stays as text. When one of these files or the database cannot be written,
  nothing changes, and a later change never writes the failed one.
- **A person:** the question before the deletion counts the open tasks and projects of the person (2026-12-17). Tasks
  keep the name as text and lose the link. In a shared task the next person becomes the owner. The task history says
  that the person was deleted.
- **A merged task:** one task stays with what both of them know (2026-12-17). You choose between two different values,
  also for the start date, the next check and the milestone. A value that only one task has is kept. The projects,
  the people who share the tasks and the dependencies are combined, and tasks that waited for the other one now wait
  for this one. The status, who it waits for and who accepted the result follow the state that you choose.
  When both tasks wait for somebody else, you choose who stays. An owner who is only a name cannot share a task, so
  Atlanta names the people who then leave it and asks you to confirm. Atlanta
  refuses a merge with a start date after the due date, or with tasks that then wait for each other.
- **Undo** after an edit or Mark done brings back each changed field, with the dates, the milestone, the
  dependencies and who the task waits for.

A task that moves to another project leaves the milestone of the old project, also when only its meeting moves.
In the bulk bar, **No owner** takes everyone off the selected tasks. For shared tasks, **Remove the owner** lets the
next person take over.

**When a change stops in the middle** (2026-12-17): deleting a project, series, milestone, person, meeting, task or
decision, moving a meeting to another project, and merging change several files. Atlanta first copies these files into the hidden folder `.recovery` of the library.
When a write fails, it puts everything back at once. When the Mac stops, it does so at the next start and says it.
Until the copy is back, Atlanta saves no other change, so nothing new is lost.

## Data check and version

**Settings → Advanced → Help** shows the version (2026-12-17): the commit and the build date of the installed app.
**Copy diagnostics** includes it. **Check my data** looks for references that lead nowhere: a missing project,
milestone, person, meeting or task, a missing source quote, a moment after the end of a transcript, a task whose
status and state do not agree, tasks that wait for each other in a circle, and a damaged transcript or notes file. One damaged
meeting does not stop the check. It only reads. It repairs
nothing and sends nothing. Open a row to correct it yourself.
