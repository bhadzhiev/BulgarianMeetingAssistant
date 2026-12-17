"""What a project needs now (2026-12-15): the next milestone, what requires attention and what changed in the last
7 days. Counted by code from the tasks, milestones and risks of the project; no AI. It answers "what is next, what
stops delivery, who can resolve it and what changed", and the person opens the work to decide.
"""
from __future__ import annotations

import datetime as dt

from .work_changes import day, due_moves, resumed, stopped

RECENT_DAYS = 7
NAMES = 3


def _open(task: dict) -> bool:
    return (task.get('kind') == 'task' and task.get('status') == 'open' and task.get('workflow_state') not in ('done', 'cancelled')
            and task.get('acceptance_state') != 'proposed' and not task.get('dismissed'))


def _plural(count: int, one: str, many: str) -> str:
    return f'{count} {one if count == 1 else many}'


def open_tasks(tasks: list[dict]) -> list[dict]:
    return [t for t in tasks if _open(t)]


def times_reopened(task: dict) -> int:
    """How often a task left Done."""
    count = 0
    for event in task.get('history', []):
        change = (event.get('changes') or {}).get('workflow_state') or (event.get('changes') or {}).get('status')
        count += isinstance(change, list) and len(change) > 1 and change[0] == 'done' and change[1] != 'done'
    return count


def work_after_completion(project: dict, tasks: list[dict], reopened) -> list[dict]:
    """Open tasks that were not open when the person completed the project, or last kept it completed.

    Atlanta only offers Active (2026-12-17); the stage stays the person's choice. reopened(task) is true for a task
    that left Done.
    """
    if project.get('lifecycle') != 'completed' or 'lifecycle_known' not in project:
        return []
    known = set(project['lifecycle_known'])
    # A task that was open then, was finished and came back is later work too (2026-12-17).
    before = project.get('lifecycle_reopened')
    again = lambda t: before is not None and times_reopened(t) > before.get(t['id'], 0)
    return sorted((dict(id=t['id'], text=t['text'], reason='Reopened' if reopened(t) else 'New') for t in open_tasks(tasks) if t['id'] not in known or again(t)),
                  key=lambda row: row['text'].casefold())


def overview(project: dict, tasks: list[dict], milestones: list[dict], today: str, waiting_name) -> dict:
    """tasks are the full items of the project, with their histories. waiting_name(task) gives who a task waits for."""
    accepted = [t for t in tasks if t.get('kind') == 'task' and t.get('acceptance_state') != 'proposed' and not t.get('dismissed')]
    open_ = [t for t in accepted if _open(t)]
    upcoming = sorted((m for m in milestones if not m.get('reached')),
                      key=lambda m: (m.get('target_date') or m.get('start_date') or '9999', m['name'].casefold()))
    following = upcoming[0] if upcoming else None
    next_milestone = dict(id=following['id'], name=following['name'], target_date=following.get('target_date'),
                          start_date=following.get('start_date'), state=following.get('state'), done=following.get('done', 0),
                          total=following.get('total', 0)) if following else None

    attention = []
    def add(key, count, text):
        if count:
            attention.append(dict(key=key, count=count, text=text))
    waiting = [t for t in open_ if t.get('workflow_state') in ('waiting', 'blocked')]
    names = sorted({n for t in waiting if (n := waiting_name(t))}, key=str.casefold)
    # Who can resolve it: the people or parties that the blocked work waits for, when the person recorded them.
    add('blocked', len(waiting), _plural(len(waiting), 'task blocked or waiting', 'tasks blocked or waiting')
        + (' · on ' + ', '.join(names[:NAMES]) + (f' and {len(names) - NAMES} more' if len(names) > NAMES else '') if names else ''))
    late = sum(bool(t.get('due_date')) and t['due_date'] < today and t.get('workflow_state') not in ('waiting', 'blocked') for t in open_)
    add('past_due', late, _plural(late, 'task past due', 'tasks past due'))
    missed = sum(bool(t.get('start_date')) and t['start_date'] < today and (t.get('workflow_state') or 'todo') == 'todo' for t in open_)
    add('not_started', missed, _plural(missed, 'task not started on time', 'tasks not started on time'))
    review = sum(t.get('workflow_state') == 'review' for t in open_)
    add('review', review, _plural(review, 'result waits for acceptance', 'results wait for acceptance'))
    high = sum(r.get('open') and r.get('impact') == 'high' for r in project.get('risks') or [])
    add('risks', high, _plural(high, 'open high-impact risk', 'open high-impact risks'))
    unowned = sum(not t.get('owner') and not t.get('owner_person_id') for t in open_)
    add('no_owner', unowned, _plural(unowned, 'open task without an owner', 'open tasks without an owner'))

    start = (dt.date.fromisoformat(today) - dt.timedelta(days=RECENT_DAYS - 1)).isoformat()
    within = lambda value: bool(value) and start <= value <= today
    from .weekly_review import _created_day, _done_day
    risks = project.get('risks') or []
    counts = [
        ('completed', sum(t.get('workflow_state') == 'done' and within(_done_day(t)) for t in accepted), 'task completed', 'tasks completed'),
        ('created', sum(within(_created_day(t)) for t in accepted), 'new task', 'new tasks'),
        ('due_moved', sum(bool(due_moves(t, start, today)) for t in accepted), 'due date moved later', 'due dates moved later'),
        ('stopped', sum(bool(stopped(t, start, today)) for t in accepted), 'task became blocked or waiting', 'tasks became blocked or waiting'),
        ('resumed', sum(bool(resumed(t, start, today)) for t in accepted), 'task moved on from blocked or waiting', 'tasks moved on from blocked or waiting'),
        ('risks_opened', sum(within(day(r.get('created'))) for r in risks), 'risk opened', 'risks opened'),
        ('risks_closed', sum(not r.get('open') and within(day(r.get('closed_at'))) for r in risks), 'risk closed', 'risks closed'),
        ('reached', sum(bool(m.get('reached')) and within(day(m.get('reached_at'))) for m in milestones), 'milestone reached', 'milestones reached'),
    ]
    recent = [dict(key=key, count=count, text=_plural(count, one, many)) for key, count, one, many in counts if count]
    return dict(next_milestone=next_milestone, attention=attention, recent=recent, recent_days=RECENT_DAYS, since=start)
