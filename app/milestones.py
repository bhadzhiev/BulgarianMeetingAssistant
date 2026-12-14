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


def _date(value) -> str | None:
    if value in (None, ''):
        return None
    try:
        if isinstance(value, str) and dt.date.fromisoformat(value).isoformat() == value:
            return value
    except ValueError:
        pass
    raise ValueError('A target date must use YYYY-MM-DD')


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
        _date(row.get('target_date'))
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
        row = dict(id=secrets.token_hex(6), name=name, target_date=_date(body.get('target_date')), reached=False,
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
        row.update(name=name, target_date=_date(body.get('target_date')))
    elif action in ('reach', 'reopen'):
        row['reached'] = action == 'reach'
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
    target = milestone.get('target_date')
    soon = (dt.date.fromisoformat(today) + dt.timedelta(days=SOON_DAYS)).isoformat()
    reasons = [f'{len(done)} of {len(linked)} tasks done'] if linked else ['No tasks are linked yet']
    if blocked:
        reasons.append(f'{blocked} blocked')
    if late:
        reasons.append(f'{late} past {"its" if late == 1 else "their"} due date')
    if milestone['reached']:
        state, reasons = 'reached', ['Marked reached'] + ([f'{len(open_)} linked task is still open' if len(open_) == 1 else f'{len(open_)} linked tasks are still open'] if open_ else [])
    elif target and target < today:
        state = 'late'
        reasons.insert(0, 'The target date passed')
    elif blocked or late:
        state = 'at_risk'
    elif target and open_ and target <= soon:
        state = 'at_risk'
        reasons.append(f'the target is within {SOON_DAYS} days')
    elif not linked:
        state = 'no_tasks'
    else:
        state = 'on_track'
        if not open_:
            reasons.append('mark it reached when the result is checked')
    return dict(milestone, state=state, reasons=reasons, total=len(linked), done=len(done), open=len(open_), blocked=blocked, late=late)
