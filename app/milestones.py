"""Project milestones (2026-12-14): a named target in a project, and the tasks that the person links to it.

The person adds a milestone, links tasks and marks it reached. The state comes from code with its reasons, so every
assessment explains itself: no AI and no score. A milestone without linked tasks says so instead of a guess.
"""
from __future__ import annotations

import datetime as dt
import re
import secrets

MAX_MILESTONES = 50
SOON_DAYS = 7
ID = re.compile(r'[a-f0-9]{12}')
STATES = ('reached', 'late', 'at_risk', 'on_track', 'no_tasks')


def _date(value, label='A target date') -> str | None:
    if value in (None, ''):
        return None
    try:
        if isinstance(value, str) and dt.date.fromisoformat(value).isoformat() == value:
            return value
    except ValueError:
        pass
    raise ValueError(f'{label} must use YYYY-MM-DD')


def _dates(body) -> dict:
    """The start and target dates of a milestone (start since 2026-12-15): both optional, the start not after the target."""
    start, target = _date(body.get('start_date'), 'A start date'), _date(body.get('target_date'))
    if start and target and start > target:
        raise ValueError('The start date is after the target date')
    return dict(start_date=start, target_date=target)


def validate(milestones) -> list[dict]:
    """The saved milestones of one project. Raises ValueError for a damaged list."""
    from .projects import _name
    if not isinstance(milestones, list) or len(milestones) > MAX_MILESTONES:
        raise ValueError('Invalid project milestones')
    seen = set()
    for row in milestones:
        if (not isinstance(row, dict) or not isinstance(row.get('id'), str) or not ID.fullmatch(row['id']) or row['id'] in seen
                or type(row.get('reached')) is not bool or not isinstance(row.get('created'), str)):
            raise ValueError('Invalid project milestone')
        seen.add(row['id'])
        _name(row.get('name'))
        _dates(row)
    return milestones


def change(project: dict, action: str, body: dict) -> str:
    """Add, edit, reach, reopen or delete one milestone of a project. Returns the milestone ID."""
    from .projects import _name
    rows = project.setdefault('milestones', [])
    if action == 'add':
        if len(rows) >= MAX_MILESTONES:
            raise ValueError(f'A project has at most {MAX_MILESTONES} milestones')
        name = _name(body.get('name'))
        if any(r['name'].casefold() == name.casefold() for r in rows):
            raise ValueError('This project already has a milestone with this name')
        row = dict(id=secrets.token_hex(6), name=name, **_dates(body), reached=False,
                   created=dt.datetime.now(dt.timezone.utc).isoformat())
        rows.append(row)
        return row['id']
    row = next((r for r in rows if r['id'] == body.get('id')), None)
    if row is None:
        raise ValueError('This milestone no longer exists. Reload and try again.')
    if action == 'edit':
        name = _name(body.get('name'))
        if any(r['id'] != row['id'] and r['name'].casefold() == name.casefold() for r in rows):
            raise ValueError('This project already has a milestone with this name')
        row.update(name=name, **_dates(body))
    elif action in ('reach', 'reopen'):
        row['reached'] = action == 'reach'
        # When it was reached (2026-12-15), for the weekly changes; a reopened milestone has no reach time.
        if row['reached']:
            row['reached_at'] = dt.datetime.now(dt.timezone.utc).isoformat()
        else:
            row.pop('reached_at', None)
    elif action == 'delete':
        project['milestones'] = [r for r in rows if r['id'] != row['id']]
    else:
        raise ValueError('Invalid milestone change')
    return row['id']


def status(milestone: dict, tasks: list[dict], today: str) -> dict:
    """The state of one milestone from its linked tasks, with the reasons that make it."""
    linked = [t for t in tasks if t.get('kind') == 'task' and t.get('milestone_id') == milestone['id']
              and t.get('acceptance_state') != 'proposed' and not t.get('dismissed') and t.get('workflow_state') != 'cancelled']
    done = [t for t in linked if t.get('status') == 'done' or t.get('workflow_state') == 'done']
    open_ = [t for t in linked if t not in done]
    blocked = sum(t.get('workflow_state') == 'blocked' for t in open_)
    late = sum(bool(t.get('due_date')) and t['due_date'] < today for t in open_)
    target, start = milestone.get('target_date'), milestone.get('start_date')
    # The planned start passed while every open linked task is still To do and none is done: the work did not begin.
    unstarted = bool(start and start < today and open_ and not done and all((t.get('workflow_state') or 'todo') == 'todo' for t in open_))
    soon = (dt.date.fromisoformat(today) + dt.timedelta(days=SOON_DAYS)).isoformat()
    reasons = [f'{len(done)} of {len(linked)} tasks done'] if linked else ['No tasks are linked yet']
    if blocked:
        reasons.append(f'{blocked} blocked')
    if late:
        reasons.append(f'{late} past {"its" if late == 1 else "their"} due date')
    if unstarted:
        reasons.append('the planned start passed and no task has begun')
    elif start and start > today and not milestone['reached']:
        wait = (dt.date.fromisoformat(start) - dt.date.fromisoformat(today)).days
        reasons.append('starts tomorrow' if wait == 1 else f'starts in {wait} days')
    if milestone['reached']:
        state, reasons = 'reached', ['Marked reached'] + ([f'{len(open_)} linked task is still open' if len(open_) == 1 else f'{len(open_)} linked tasks are still open'] if open_ else [])
    elif target and target < today:
        state = 'late'
        reasons.insert(0, 'The target date passed')
    elif blocked or late or unstarted:
        state = 'at_risk'
    elif target and open_ and target <= soon:
        state = 'at_risk'
        reasons.append(f'the target is within {SOON_DAYS} days')
    elif not linked:
        state = 'no_tasks'
    else:
        state = 'on_track'
    # Every linked task is done (2026-12-16): Atlanta suggests the mark, also after the target date, and never sets it.
    ready = bool(done and not open_ and not milestone['reached'])
    return dict(milestone, state=state, ready=ready, reasons=reasons, total=len(linked), done=len(done), open=len(open_), blocked=blocked, late=late)


def schedule(project: dict, tasks: list[dict], milestones: list[dict], today: str) -> dict:
    """The dates of a project against its open work, by code (2026-12-15): what does not fit the target date."""
    target, start = project.get('target_date'), project.get('start_date')
    open_ = [t for t in tasks if t.get('kind') == 'task' and t.get('status') == 'open' and t.get('workflow_state') not in ('done', 'cancelled')
             and t.get('acceptance_state') != 'proposed' and not t.get('dismissed')]
    notes = []
    if start and start > today:
        wait = (dt.date.fromisoformat(start) - dt.date.fromisoformat(today)).days
        notes.append('Starts tomorrow' if wait == 1 else f'Starts in {wait} days')
    # Task start dates (2026-12-15): facts only, the state stays from the target date. Only To do tasks count.
    soon = (dt.date.fromisoformat(today) + dt.timedelta(days=7)).isoformat()
    todo = [t for t in open_ if (t.get('workflow_state') or 'todo') == 'todo' and t.get('start_date')]
    missed = sum(t['start_date'] < today for t in todo)
    coming = sum(today < t['start_date'] <= soon for t in todo)
    if missed:
        notes.append(f'{missed} {"task" if missed == 1 else "tasks"} not started on time')
    if coming:
        notes.append(f'{coming} {"task starts" if coming == 1 else "tasks start"} in the next 7 days')
    if target:
        days = (dt.date.fromisoformat(target) - dt.date.fromisoformat(today)).days
        if days < 0:
            notes.append((f'The target date passed {-days} day ago' if days == -1 else f'The target date passed {-days} days ago') + (f' with {len(open_)} open task' + ('s' if len(open_) > 1 else '') if open_ else ''))
        else:
            notes.append('Target today' if days == 0 else '1 day to the target date' if days == 1 else f'{days} days to the target date')
        after = [t for t in open_ if t.get('due_date') and t['due_date'] > target]
        beyond = [m for m in milestones if not m.get('reached') and m.get('target_date') and m['target_date'] > target]
        if after:
            notes.append(f'{len(after)} open {"task is" if len(after) == 1 else "tasks are"} due after the target date')
        notes += [f'The milestone {m["name"]} targets after the project end' for m in beyond]
        if days < 0 and open_:
            return dict(state='late', notes=notes)
        if after or beyond:
            return dict(state='at_risk', notes=notes)
    return dict(state='set' if target or start else 'none', notes=notes)
