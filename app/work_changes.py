"""Changes of tasks in a period, read from their histories (2026-12-15). One reading for the weekly review and the
project overview, so the two do not count the same change differently. No AI.

A change counts on the saved day of its history event. Only recorded changes count: a task saved before the history
kept a field has no change for it.
"""
from __future__ import annotations

STOPPED = ('waiting', 'blocked')


def day(stamp) -> str:
    """The day of an ISO time as saved, or '' for a missing one. The weekly review counted days this way before."""
    return stamp[:10] if isinstance(stamp, str) and len(stamp) >= 10 else ''


def _changes(item: dict, field: str, start: str, end: str):
    for event in item.get('history') or []:
        change = (event.get('changes') or {}).get(field)
        when = day(event.get('at'))
        if isinstance(change, list) and len(change) == 2 and start <= when <= end:
            yield when, change[0], change[1]


def due_moves(item: dict, start: str, end: str) -> list[tuple[str, str, str]]:
    """(day, before, after) for each later due date: a renegotiation, not a miss. Setting the first date does not count."""
    return [(when, before, after) for when, before, after in _changes(item, 'due_date', start, end) if before and after and after > before]


def stopped(item: dict, start: str, end: str) -> list[tuple[str, str]]:
    """(day, state) for each change into Waiting or Blocked from another state."""
    return [(when, after) for when, before, after in _changes(item, 'workflow_state', start, end) if after in STOPPED and before not in STOPPED]


def resumed(item: dict, start: str, end: str) -> list[tuple[str, str]]:
    """(day, state) for each change out of Waiting or Blocked, except into Cancelled."""
    return [(when, after) for when, before, after in _changes(item, 'workflow_state', start, end) if before in STOPPED and after not in STOPPED and after != 'cancelled']
