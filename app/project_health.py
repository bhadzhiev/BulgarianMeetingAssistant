"""Project risks and health (2026-12-15).

A risk is what the person fears may happen, with its impact and how they plan to handle it. The health of a project
comes from code: its dates, milestones, open risks and open tasks, and every state names its reasons. No AI and no
score; the person reads the reasons and decides.
"""
from __future__ import annotations

import datetime as dt
import re
import secrets

MAX_RISKS = 50
TEXT_LIMIT = 300
MITIGATION_LIMIT = 1000
IMPACTS = ('low', 'medium', 'high')
ID = re.compile(r'[a-f0-9]{12}')


def _text(value, limit, label, required=True) -> str:
    if not isinstance(value, str) or any(ord(c) < 32 and c not in '\n\t' for c in value) or len(value.strip()) > limit:
        raise ValueError(f'The {label} must be text of at most {limit} characters')
    value = value.strip()
    if required and not value:
        raise ValueError(f'Enter the {label}')
    return value


def validate(risks) -> list[dict]:
    """The saved risks of one project. Raises ValueError for a damaged list."""
    if not isinstance(risks, list) or len(risks) > MAX_RISKS:
        raise ValueError('Invalid project risks')
    seen = set()
    for row in risks:
        if (not isinstance(row, dict) or not isinstance(row.get('id'), str) or not ID.fullmatch(row['id']) or row['id'] in seen
                or row.get('impact') not in IMPACTS or type(row.get('open')) is not bool or not isinstance(row.get('created'), str)):
            raise ValueError('Invalid project risk')
        seen.add(row['id'])
        _text(row.get('text'), TEXT_LIMIT, 'risk')
        _text(row.get('mitigation', ''), MITIGATION_LIMIT, 'mitigation', required=False)
    return risks


def change(project: dict, action: str, body: dict) -> str:
    """Add, edit, close, reopen or delete one risk of a project. Returns the risk ID."""
    rows = project.setdefault('risks', [])
    if action == 'add':
        if len(rows) >= MAX_RISKS:
            raise ValueError(f'A project has at most {MAX_RISKS} risks')
        impact = body.get('impact') if body.get('impact') in IMPACTS else None
        if not impact:
            raise ValueError('Choose the impact: low, medium or high')
        row = dict(id=secrets.token_hex(6), text=_text(body.get('text'), TEXT_LIMIT, 'risk'), impact=impact,
                   mitigation=_text(body.get('mitigation', ''), MITIGATION_LIMIT, 'mitigation', required=False), open=True,
                   created=dt.datetime.now(dt.timezone.utc).isoformat())
        rows.append(row)
        return row['id']
    row = next((r for r in rows if r['id'] == body.get('id')), None)
    if row is None:
        raise ValueError('This risk no longer exists. Reload and try again.')
    if action == 'edit':
        if body.get('impact') not in IMPACTS:
            raise ValueError('Choose the impact: low, medium or high')
        row.update(text=_text(body.get('text'), TEXT_LIMIT, 'risk'), impact=body['impact'],
                   mitigation=_text(body.get('mitigation', ''), MITIGATION_LIMIT, 'mitigation', required=False))
    elif action in ('close', 'reopen'):
        row['open'] = action == 'reopen'
        # When it closed (2026-12-15), for the weekly changes; a reopened risk has no close time.
        if row['open']:
            row.pop('closed_at', None)
        else:
            row['closed_at'] = dt.datetime.now(dt.timezone.utc).isoformat()
    elif action == 'delete':
        project['risks'] = [r for r in rows if r['id'] != row['id']]
    else:
        raise ValueError('Invalid risk change')
    return row['id']


def health(project: dict, tasks: list[dict], milestones: list[dict], schedule: dict, today: str) -> dict:
    """Off track, needs attention, on track, not enough dates or no plan, with the reasons by code.

    A missed planned start needs attention (2026-12-15), as in the schedule notes. On track needs a date to measure
    against: the target date, a milestone date or the due date of an open task. Open work without any of them is
    "not enough dates", not "on track".
    """
    open_ = [t for t in tasks if t.get('kind') == 'task' and t.get('status') == 'open' and t.get('workflow_state') not in ('done', 'cancelled')
             and t.get('acceptance_state') != 'proposed' and not t.get('dismissed')]
    risks = [r for r in project.get('risks') or [] if r['open']]
    red, amber = [], []
    if schedule.get('state') == 'late':
        red.append('The target date passed with open tasks')
    elif schedule.get('state') == 'at_risk':
        amber.append('Work is due after the target date')
    for m in milestones:
        if m.get('state') == 'late':
            red.append(f'The milestone {m["name"]} is late')
        elif m.get('state') == 'at_risk':
            amber.append(f'The milestone {m["name"]} is at risk')
    high = sum(r['impact'] == 'high' for r in risks)
    if high:
        amber.append(f'{high} open high-impact {"risk" if high == 1 else "risks"}')
    late = sum(bool(t.get('due_date')) and t['due_date'] < today for t in open_)
    if late:
        amber.append(f'{late} open {"task is" if late == 1 else "tasks are"} past due')
    blocked = sum(t.get('workflow_state') == 'blocked' for t in open_)
    if blocked:
        amber.append(f'{blocked} {"task is" if blocked == 1 else "tasks are"} blocked')
    missed = sum(bool(t.get('start_date')) and t['start_date'] < today and (t.get('workflow_state') or 'todo') == 'todo' for t in open_)
    if missed:
        amber.append(f'{missed} {"task" if missed == 1 else "tasks"} not started on time')
    if red:
        return dict(state='off_track', reasons=red + amber)
    if amber:
        return dict(state='attention', reasons=amber)
    # An Ongoing project (2026-12-20) needs no target date and no milestone: their absence is no gap in its plan.
    ongoing = project.get('kind') == 'ongoing'
    if not ongoing and not (open_ or milestones or risks or project.get('target_date')):
        return dict(state='no_plan', reasons=['No open tasks, dates, milestones or risks yet'])
    dated = project.get('target_date') or any(m.get('target_date') or m.get('start_date') for m in milestones if m.get('state') != 'reached') \
        or any(t.get('due_date') for t in open_)
    if open_ and not dated and not ongoing:
        return dict(state='no_dates', reasons=[f'{len(open_)} open {"task" if len(open_) == 1 else "tasks"} without a due date',
                                               'Set a target date, a milestone date or due dates to measure progress'])
    reasons = [f'{len(open_)} open {"task" if len(open_) == 1 else "tasks"}, none past due or blocked'] if open_ else ['No open tasks']
    if risks:
        reasons.append(f'{len(risks)} open {"risk" if len(risks) == 1 else "risks"} with low or medium impact')
    return dict(state='on_track', reasons=reasons)
