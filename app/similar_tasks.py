"""Similar tasks before a person creates a task: open tasks and tasks closed in the last 30 days.

Without this check a meeting created a second task for work that already had one, or a new task for
work that was just closed (2026-12-02). Nothing changes here: the person chooses to open the task,
reopen it with the same ID, or create a new one. No AI request is sent.
"""
from __future__ import annotations

import datetime as dt

from . import items
from .task_matching import _closed_at

RECENT_DAYS = 30
SHOW = 0.45
LIMIT = 3


def find(service, text, owner=None, project_id=None, now=None) -> list[dict]:
    if not isinstance(text, str) or not text.strip() or len(text) > 1000:
        raise ValueError('Enter task text up to 1000 characters')
    if owner is not None and not isinstance(owner, str):
        raise ValueError('Owner must be text')
    now = now or dt.datetime.now(dt.timezone.utc)
    owner = (owner or '').strip().casefold()
    rows = []
    with service.items.lock:
        for item in service.items.items.values():
            if item.get('kind') != 'task' or item.get('acceptance_state') == 'proposed' or item.get('dismissed'):
                continue
            closed = _closed_at(item)
            if closed is not None:
                if closed.tzinfo is None:
                    closed = closed.replace(tzinfo=dt.timezone.utc)
                days = (now - closed).days
                if days > RECENT_DAYS:
                    continue
            score = items.similarity(text, item.get('text') or '')
            reasons = []
            if owner and (item.get('owner') or '').strip().casefold() == owner:
                score += 0.1
                reasons.append('same owner')
            if project_id and project_id in service.effective_project_ids(item):
                score += 0.05
                reasons.append('same project')
            if score < SHOW:
                continue
            state = 'cancelled' if item.get('workflow_state') == 'cancelled' else 'closed' if closed is not None else 'open'
            if state != 'open':
                reasons.append(f'{state} {days} day{"" if days == 1 else "s"} ago')
            rows.append(dict(id=item['id'], revision=item.get('revision'), text=item.get('text'), owner=item.get('owner'),
                             state=state, score=round(score, 2), strong=score >= items.MATCH,
                             reasons=['close wording'] + reasons))
    return sorted(rows, key=lambda row: -row['score'])[:LIMIT]
