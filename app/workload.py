"""Team workload (2026-12-15): the open tasks of each team member, counted by code.

The view shows facts, not a score: how many open tasks a person owns or shares, how many are blocked or past due,
and what is due soon. A count does not judge a person. Blocked is not late (2026-12-15), as in the 1:1 facts: a
past-due task that is Blocked or Waiting now counts as "past due while blocked", not as "past due". No AI reads it, and nothing leaves the Mac.
"""
from __future__ import annotations

import datetime as dt

SOON_DAYS = 7
HIGH = ('critical', 'high')
WAITING = ('waiting', 'blocked')


def _open(task: dict) -> bool:
    return (task.get('kind') == 'task' and task.get('status') == 'open' and task.get('workflow_state') not in ('done', 'cancelled')
            and task.get('acceptance_state') != 'proposed' and not task.get('dismissed'))


def build(members: list[dict], tasks: list[dict], owner_of, today: str, archived: set[str] = frozenset(), on_hold: set[str] = frozenset(),
          finished: set[str] = frozenset()) -> dict:
    """Rows for the active members, most open owned tasks first, and the count of open tasks with no owner.

    owner_of(task) returns the person ID of the owner or None. A task only in archived projects does not count.
    A task whose live projects are all On hold (2026-12-16) has its own count: paused work does not load a person now.
    """
    soon = (dt.date.fromisoformat(today) + dt.timedelta(days=SOON_DAYS)).isoformat()
    rows = {m['id']: dict(person_id=m['id'], owned=0, shared=0, later=0, in_progress=0, waiting=0, review=0, overdue=0, overdue_blocked=0, due_soon=0,
                          no_due=0, high=0, on_hold=0, finished=0, tasks=[]) for m in members}
    unowned = 0
    for task in tasks:
        if not _open(task):
            continue
        projects = task.get('effective_project_ids') or []
        if projects and all(p in archived for p in projects):
            continue
        live = [p for p in projects if p not in archived]
        held = bool(live) and all(p in on_hold for p in live)
        # Open work in Completed or Cancelled projects (2026-12-20) is an exception: it has its own column, never hidden.
        stopped = bool(live) and not held and all(p in on_hold or p in finished for p in live)
        owner = owner_of(task)
        if owner is None and not held:
            unowned += 1
        shared = [p for p in task.get('assignee_person_ids') or [] if p != owner]
        for person_id, role in ([(owner, 'owner')] if owner in rows else []) + [(p, 'shared') for p in shared if p in rows]:
            row, state, due = rows[person_id], task.get('workflow_state') or 'todo', task.get('due_date')
            row['tasks'].append(dict(id=task['id'], text=task['text'], role=role, state=state, due_date=due, start_date=task.get('start_date'), priority=task.get('priority') or 'normal',
                                     on_hold=held, finished=stopped, waiting_on=task.get('waiting_on'), waiting_on_person_id=task.get('waiting_on_person_id')))
            if held or stopped:
                row['on_hold' if held else 'finished'] += 1
                continue
            row['owned' if role == 'owner' else 'shared'] += 1
            # A task that starts later (2026-12-15) is planned work: counted on its own, still in the person's open work.
            row['later'] += bool(task.get('start_date')) and task['start_date'] > today and state == 'todo'
            row['in_progress'] += state == 'in_progress'
            row['waiting'] += state in WAITING
            row['review'] += state == 'review'
            past = bool(due) and due < today
            row['overdue'] += past and state not in WAITING
            row['overdue_blocked'] += past and state in WAITING
            row['due_soon'] += bool(due) and today <= due <= soon
            row['no_due'] += not due
            row['high'] += task.get('priority') in HIGH
    for row in rows.values():
        # Past due first, then by due date; a task without a date last. The owner's tasks before the shared ones,
        # and the paused tasks at the end.
        row['tasks'].sort(key=lambda t: (t['on_hold'] or t['finished'], t['role'] != 'owner', t['due_date'] is None, t['due_date'] or '', t['text'].casefold()))
    ordered = sorted(rows.values(), key=lambda r: (-r['owned'], -r['shared'], r['person_id']))
    return dict(today=today, soon_days=SOON_DAYS, members=ordered, unowned=unowned)
