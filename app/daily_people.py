"""Before the daily, person by person (2026-12-16): what each person said last time and which of their tasks need a word.

It is for a team series, where people work in several projects. Code selects the rows from the saved notes of the last
daily and from the accepted tasks; no AI reads them. The page is often on a shared screen during the daily, so the
private agreements of a 1:1 never appear here: only promises made at a daily.
"""
from __future__ import annotations

from . import items, meeting_types
from .daily import eligible, receipt_states, review_rows
from .daily_projects import assigned
from .live import read_json

# The order of one person: what stops them, what they agreed to do, what they planned for that day.
SAID = (('blockers', 'Blocked'), ('tasks', 'Agreed'), ('today', 'Planned'))


def _when(meeting):
    return meeting.get('started_at') or meeting['created']


def last_with_notes(service, meetings):
    """The latest daily with saved notes. A daily that still waits for its notes cannot say who does what."""
    rows = sorted((m for m in meetings if meeting_types.of(m)['id'] == 'daily'), key=_when, reverse=True)
    return next((m for m in rows if service._minutes(m['id'])), None)


def task_reasons(task, today):
    """Why a task needs a word at the daily; empty when it does not."""
    state, check, due, start = task.get('workflow_state') or 'todo', task.get('follow_up_date'), task.get('due_date'), task.get('start_date')
    reasons = []
    if state in ('waiting', 'blocked') and (not check or check <= today):
        reasons.append('Blocked' if state == 'blocked' else 'Waiting')
    if check and check <= today:
        reasons.append('Next check is due')
    if due and due <= today:
        # Blocked is not late (2026-12-15), as in Workload.
        reasons.append('Due today' if due == today else 'Past due while blocked' if state in ('waiting', 'blocked') else 'Past due')
    if state == 'review':
        reasons.append('Ready for review')
    if state == 'todo' and start and start < today and not (due and due <= today):
        reasons.append('The planned start passed')
    return reasons


def _paused(task, projects, today):
    """Every live project of the task is On hold and no check came, as in Today."""
    live = [projects[p] for p in task['effective_project_ids'] if p in projects and not projects[p].get('archived')]
    return bool(live) and all(p.get('lifecycle') == 'on_hold' for p in live) and not (task.get('follow_up_date') and task['follow_up_date'] <= today)


def build(service, meetings, registry):
    from .people import in_team
    today = service.task_summary()['today']
    projects = {p['id']: p for p in service.projects.data['projects']}
    people = {p['id']: dict(person_id=p['id'], name=p['name'], said=[], tasks=[]) for p in service.people.list() if p.get('team') and in_team(p)}
    nobody = dict(person_id=None, name=None, said=[], tasks=[])

    def group(entry):
        person, _ = service.people.owner_of(entry)
        if not person:
            return nobody
        return people.setdefault(person['id'], dict(person_id=person['id'], name=person['name'], said=[], tasks=[]))

    last, discussed = last_with_notes(service, meetings), set()
    if last:
        directory = service.library.directory(last['id'])
        with service.items.lock:
            rows = review_rows(service._minutes(last['id']), read_json(directory / 'transcript.json', []), tuple(field for field, _ in SAID))
            states, chosen = receipt_states(service, directory, last['id']), assigned(service, last['id'])
            for row in rows:
                state = states.get(row['key'], {})
                task_id = state.get('task_id') if state.get('state') == 'applied' else None
                linked = service.items.items.get(row['item_id']) if row['item_id'] else None
                if not task_id and row['field'] == 'tasks' and linked and linked.get('acceptance_state') == 'accepted':
                    task_id = linked['id']
                if task_id:
                    # The line lives on as a task, so the task speaks for it.
                    discussed.add(task_id)
                    continue
                if state.get('state') == 'skipped':
                    continue
                said = group(dict(owner=row['person']))['said']
                # The notes may repeat an agreed task as the plan of the day: one line is enough.
                if row['field'] == 'today' and any(other['kind'] == 'Agreed' and items.similarity(row['text'], other['text']) >= items.MATCH for other in said):
                    continue
                said.append(dict(kind=dict(SAID)[row['field']], text=row['text'], topic=row['topic'], project=(projects.get(chosen.get(row['key'])) or {}).get('name'), due_date=row['due_date'], name=row['person'],
                                 source=dict(meeting_id=last['id'], meeting_title=last['title'], meeting_date=_when(last), timestamp=row['timestamp'])))
    for task in registry:
        if not eligible(task) or (task.get('snoozed_until') or '') > today or _paused(task, projects, today):
            continue
        reasons = task_reasons(task, today) + (['Discussed at the last daily'] if task['id'] in discussed else [])
        if reasons:
            group(task)['tasks'].append(dict(item_id=task['id'], kind='task', text=task['text'], reasons=reasons, due_date=task.get('due_date'), name=task.get('owner'),
                                             projects=[projects[p]['name'] for p in task['effective_project_ids'] if p in projects]))
    for row in [*people.values(), nobody]:
        row['tasks'].sort(key=lambda t: (t['reasons'] == ['Discussed at the last daily'], t['due_date'] or '9999', t['text'].casefold()))
    # One order each day, so the round goes the same way.
    return dict(people=sorted(people.values(), key=lambda p: p['name'].casefold()), nobody=nobody,
                said_at=dict(id=last['id'], title=last['title'], date=_when(last)) if last else None)


def promises(service, meetings):
    """My open promises to help from the dailies of this series. A 1:1 agreement stays private."""
    from .manager_attention import build as attention
    ids = {m['id'] for m in meetings}
    return [row for row in attention(service, None)['groups']['help'] if row.get('meeting_id') in ids]
