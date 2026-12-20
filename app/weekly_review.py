"""The weekly review (2026-12-15): what happened in one week, found by code, and the person's priorities for the next.

Code reads the task histories, the meetings and the milestones: what was done, what was new, which due dates moved,
what is past due or blocked, which milestones are at risk, and what is due next week. No AI reads it. The person
writes up to three priorities and a note; they stay in weekly-reviews.json and leave the Mac only when the person
copies the text.
"""
from __future__ import annotations

import datetime as dt
import threading
from pathlib import Path

from .safe_json import SafeJSON

MAX_PRIORITIES = 3
PRIORITY_LIMIT = 200
NOTE_LIMIT = 4000
MAX_WEEKS = 520
ROWS = 50


def monday(day: str) -> str:
    """The Monday of the week of a YYYY-MM-DD date."""
    value = dt.date.fromisoformat(day)
    return (value - dt.timedelta(days=value.weekday())).isoformat()


def _week(value) -> str:
    if not isinstance(value, str):
        raise ValueError('Choose a week')
    try:
        if monday(value) == value:
            return value
    except ValueError:
        pass
    raise ValueError('A week starts on a Monday (YYYY-MM-DD)')


def _day(stamp) -> str:
    return stamp[:10] if isinstance(stamp, str) and len(stamp) >= 10 else ''


class WeeklyReviews(SafeJSON):
    _data_attribute = 'weeks'

    def __init__(self, path: Path):
        self.lock = threading.RLock()
        self.weeks = self._load_file(path, 'Weekly reviews', {}, self._valid_library)

    def _valid_library(self, data):
        if not isinstance(data, dict) or len(data) > MAX_WEEKS:
            raise ValueError('Invalid weekly reviews')
        for key, row in data.items():
            _week(key)
            if (not isinstance(row, dict) or type(row.get('revision')) is not int or row['revision'] < 1
                    or not isinstance(row.get('updated'), str) or not isinstance(row.get('note'), str) or len(row['note']) > NOTE_LIMIT
                    or not isinstance(row.get('priorities'), list) or len(row['priorities']) > MAX_PRIORITIES
                    or any(not isinstance(p, str) or not p.strip() or len(p) > PRIORITY_LIMIT for p in row['priorities'])):
                raise ValueError('Invalid weekly review')
        return data

    def get(self, week: str) -> dict:
        return dict(self.weeks.get(_week(week)) or dict(priorities=[], note='', revision=0, updated=None))

    def save(self, week: str, priorities, note, revision) -> dict:
        """Save the priorities and the note of one week. A stale revision is refused, so a second window cannot overwrite."""
        from .work_items import WorkItemConflict
        week = _week(week)
        if not isinstance(priorities, list) or any(not isinstance(p, str) for p in priorities) or not isinstance(note, str):
            raise ValueError('Invalid weekly review')
        clean = [' '.join(p.split()) for p in priorities if p.strip()]
        if len(clean) > MAX_PRIORITIES:
            raise ValueError(f'Choose at most {MAX_PRIORITIES} priorities')
        if any(len(p) > PRIORITY_LIMIT for p in clean):
            raise ValueError(f'A priority has at most {PRIORITY_LIMIT} characters')
        if len(note) > NOTE_LIMIT:
            raise ValueError(f'The note has at most {NOTE_LIMIT} characters')
        with self.lock:
            current = self.weeks.get(week)
            if (current['revision'] if current else 0) != revision:
                raise WorkItemConflict('This weekly review changed in another window. Reload and try again.')
            candidate = dict(self.weeks)
            candidate[week] = dict(priorities=clean, note=note.strip(), revision=revision + 1,
                                   updated=dt.datetime.now(dt.timezone.utc).isoformat())
            self._write_file(candidate)
            self.weeks = candidate
            return dict(candidate[week])


def _shown(day: str) -> str:
    """The date as the app shows it (dd.mm.yyyy), for the text of a moved due date."""
    return f'{day[8:10]}.{day[5:7]}.{day[:4]}' if len(day) == 10 else day


def _done_day(item: dict) -> str:
    for event in reversed(item.get('history', [])):
        changes = event.get('changes') or {}
        for name in ('workflow_state', 'status'):
            value = changes.get(name)
            if isinstance(value, list) and len(value) > 1 and value[1] == 'done':
                return _day(event.get('at'))
    return ''


def _created_day(item: dict) -> str:
    return _day(item.get('created')) or next((_day(e.get('at')) for e in item.get('history', []) if e.get('event') == 'created'), '')


def facts(items: list[dict], meetings: list[dict], milestones: list[dict], owner_name, start: str, today: str,
          waiting_name=lambda item: item.get('waiting_on') or '', risks: list[dict] = (), projects: list[dict] = ()) -> dict:
    """The facts of the week that starts on start (a Monday). owner_name(item) gives the owner's name or ''.

    State facts (past due, blocked, review, next week) read the tasks open now: the histories do not keep every state,
    so a past week compares today's open tasks with its last day. A task or a milestone made after that day stays out.
    Milestones are as of today.
    """
    end = (dt.date.fromisoformat(start) + dt.timedelta(days=6)).isoformat()
    as_of = min(end, today)
    after = (dt.date.fromisoformat(as_of) + dt.timedelta(days=1)).isoformat()
    next_end = (dt.date.fromisoformat(as_of) + dt.timedelta(days=7)).isoformat()
    within = lambda day: bool(day) and start <= day <= end
    tasks = [i for i in items if i.get('kind') == 'task' and i.get('acceptance_state') != 'proposed' and not i.get('dismissed')]
    # Work that did not exist yet cannot be open in a past week (2026-12-17).
    existed = lambda day: not day or day <= as_of
    open_tasks = [t for t in tasks if existed(_created_day(t)) and t.get('status') == 'open' and t.get('workflow_state') not in ('done', 'cancelled')]

    def row(item, detail='', day=None):
        return dict(id=item['id'], text=item['text'], owner=owner_name(item) or '', date=day, detail=detail)

    def ordered(rows):
        return sorted(rows, key=lambda r: (r['date'] or '9999', r['text'].casefold()))

    done = ordered([row(t, day=d) for t in tasks if within(d := _done_day(t)) and t.get('workflow_state') == 'done'])
    new = ordered([row(t, day=d) for t in tasks if within(d := _created_day(t))])
    decisions = ordered([row(i, day=d) for i in items if i.get('kind') == 'decision' and i.get('status') == 'accepted'
                         and not i.get('dismissed') and within(d := _created_day(i))])
    from .work_changes import due_moves, resumed, stopped as stopped_on
    moved = [row(t, f'{_shown(before)} → {_shown(after)}', when) for t in tasks for when, before, after in due_moves(t, start, end)]
    # Changes of the week (2026-12-15): what became blocked or waiting, what moved on, and risks and milestones.
    states = {'waiting': 'Waiting', 'blocked': 'Blocked', 'todo': 'To do', 'in_progress': 'In progress', 'review': 'Ready for review', 'done': 'Done'}
    newly_blocked = [row(t, states[state], when) for t in tasks for when, state in stopped_on(t, start, end)[-1:]]
    unblocked = [row(t, '→ ' + states.get(state, state), when) for t in tasks for when, state in resumed(t, start, end)[-1:]]
    risk_rows = [dict(id=r['id'], text=r['text'], owner=r.get('project_name', ''), date=d, detail=f'Opened · {r["impact"]} impact')
                 for r in risks if within(d := _day(r.get('created')))]
    risk_rows += [dict(id=r['id'], text=r['text'], owner=r.get('project_name', ''), date=d, detail='Closed')
                  for r in risks if not r.get('open') and within(d := _day(r.get('closed_at')))]
    reached = [dict(id=m['id'], text=m['name'], owner=m.get('project_name', ''), date=d, detail='Reached')
               for m in milestones if m.get('reached') and within(d := _day(m.get('reached_at')))]
    late = ordered([row(t, 'Past due', t['due_date']) for t in open_tasks if t.get('due_date') and t['due_date'] < as_of])
    def stopped(t):
        # Waiting on (2026-12-15): who or what the task waits for, when the person set it.
        who = waiting_name(t)
        return ('Blocked' if t.get('workflow_state') == 'blocked' else 'Waiting') + (f' on {who}' if who else '')
    blocked = ordered([row(t, stopped(t), t.get('due_date'))
                       for t in open_tasks if t.get('workflow_state') in ('blocked', 'waiting')])
    review = ordered([row(t, 'Ready for review', t.get('due_date')) for t in open_tasks if t.get('workflow_state') == 'review'])
    upcoming = ordered([row(t, 'Due', t['due_date']) for t in open_tasks if t.get('due_date') and after <= t['due_date'] <= next_end])
    # Start dates (2026-12-15): planned work that did not begin, and work planned to begin next week. Only To do counts.
    todo = [t for t in open_tasks if (t.get('workflow_state') or 'todo') == 'todo' and t.get('start_date')]
    unstarted = ordered([row(t, 'Planned start', t['start_date']) for t in todo if t['start_date'] < as_of])
    starting = ordered([row(t, 'Starts', t['start_date']) for t in todo if after <= t['start_date'] <= next_end])
    risky = [dict(id=m['id'], text=m['name'], owner=m.get('project_name', ''), date=m.get('target_date'), detail=' · '.join(m['reasons']))
             for m in milestones if m.get('state') in ('late', 'at_risk') and existed(_day(m.get('created')))]
    held = [dict(id=m['id'], text=m.get('title') or 'Meeting', owner='', date=_day(m.get('started_at') or m.get('created')), detail='')
            for m in meetings if within(_day(m.get('started_at') or m.get('created')))]
    # Projects that ended in the week (2026-12-20): the stage day says when; a later stage change moves that day.
    ended = [dict(id=p['id'], text=p['name'], owner='', date=p['lifecycle_at'], detail='Completed' if p['lifecycle'] == 'completed' else 'Cancelled')
             for p in projects if p.get('lifecycle') in ('completed', 'cancelled') and within(p.get('lifecycle_at'))]
    sections = dict(done=done, new=new, decisions=decisions, ended=ordered(ended), moved=ordered(moved), newly_blocked=ordered(newly_blocked),
                    unblocked=ordered(unblocked), risks=ordered(risk_rows), reached=ordered(reached), late=late, blocked=blocked, review=review,
                    unstarted=unstarted, milestones=ordered(risky), upcoming=upcoming, starting=starting, meetings=ordered(held))
    return dict(start=start, end=end, as_of=as_of, next_end=next_end,
                counts={k: len(v) for k, v in sections.items()}, sections={k: v[:ROWS] for k, v in sections.items()})
