"""A check of the saved data (2026-12-17): does each reference still lead somewhere? It only reads and reports.

Features pass work to each other by IDs: a task names its project, milestone, people and meetings. A broken reference
hides work without an error, so the person can look for them here. Nothing is repaired: that stays a separate decision.
"""
from __future__ import annotations

import json
import re

from . import daily_projects

SHOWN = 50
STAMP = re.compile(r'\d{2,}:\d{2}:\d{2}')
PERSON_FIELDS = dict(owner_person_id='owner', requester_person_id='requester', assigned_by_person_id='assigner', follower_person_id='follower',
                     waiting_on_person_id='person it waits for', reviewed_by_person_id='reviewer')
TITLES = dict(project='Missing project', milestone='Missing milestone', task='Missing task', person='Missing person', meeting='Missing meeting',
              evidence='Missing source or moment', state='State does not agree', file='File that cannot be read')


def _seconds(stamp) -> int:
    return sum(int(part) * 60 ** n for n, part in enumerate(reversed(stamp.split(':'))))


def _stamps(value):
    """Each evidence moment in the notes, at any depth."""
    if isinstance(value, dict):
        for key, inner in value.items():
            if key == 'evidence_timestamp' and isinstance(inner, str):
                yield inner
            elif key == 'evidence_timestamps' and isinstance(inner, list):
                yield from (s for s in inner if isinstance(s, str))
            else:
                yield from _stamps(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from _stamps(inner)


def _segment(row) -> bool:
    number = lambda value: isinstance(value, (int, float)) and not isinstance(value, bool)
    return isinstance(row, dict) and number(row.get('start')) and number(row.get('end')) and isinstance(row.get('text'), str)


def _circle(items) -> list[dict]:
    """The tasks that wait for themselves through other tasks."""
    waits = {i['id']: [k for k in i.get('depends_on') or []] for i in items}
    def reaches(start):
        stack, seen = list(waits[start]), set()
        while stack:
            key = stack.pop()
            if key == start:
                return True
            if key not in seen:
                seen.add(key)
                stack.extend(waits.get(key, []))
        return False
    return [i for i in items if waits[i['id']] and reaches(i['id'])]


def _items(items, data, known, projects, people, meetings, add):
    milestones = {m['id']: p['id'] for p in projects.values() for m in p.get('milestones') or []}
    for item in items:
        here = lambda kind, text: add(kind, item['text'], text, item_id=item['id'] if item['kind'] == 'task' else None)
        for key in item.get('project_ids') or []:
            if key not in projects:
                here('project', 'Its project no longer exists')
        stone = item.get('milestone_id')
        if stone and stone not in milestones:
            here('milestone', 'Its milestone no longer exists')
        elif stone and milestones[stone] not in (item.get('effective_project_ids') or []):
            here('milestone', 'Its milestone belongs to another project')
        for field, label in (('depends_on', 'A task that it waits for'), ('parent_task_id', 'Its main task'), ('superseded_by', 'The item that replaced it'), ('supersedes', 'An item that it replaced')):
            value = item.get(field) or []
            for key in [value] if isinstance(value, str) else value:
                if key not in known:
                    here('task', label + ' no longer exists')
        for field, label in PERSON_FIELDS.items():
            if item.get(field) and item[field] not in people:
                here('person', 'Its ' + label + ' is no longer in People')
        for key in item.get('assignee_person_ids') or []:
            # The first one is the owner, who has a row of their own above.
            if key not in people and key != item.get('owner_person_id'):
                here('person', 'A person who shares it is no longer in People')
        for link in item.get('links') or []:
            if link.get('meeting_id') not in meetings:
                here('meeting', 'A meeting that it came from no longer exists')
        for key in item.get('source_evidence') or []:
            if key not in data.get('source_evidence', {}):
                here('evidence', 'A saved source quote is missing')
        if item['kind'] == 'task' and item.get('start_date') and item.get('due_date') and item['start_date'] > item['due_date']:
            here('state', 'Its start date is after its due date')
        if item['kind'] == 'task' and (item.get('status') == 'done') != (item.get('workflow_state') == 'done'):
            here('state', 'Its status is ' + str(item.get('status')) + ', but its state is ' + str(item.get('workflow_state')))
    for item in _circle(items):
        add('task', item['text'], 'It waits for itself through other tasks', item_id=item['id'])
    for edge in data.get('relationships', {}).values():
        if edge.get('from_id') not in known or edge.get('to_id') not in known:
            add('task', 'A link between two items', 'One of the two items no longer exists')
    for row in data.get('conversation_links', {}).values():
        if any(key not in projects for key in row.get('project_ids') or []):
            add('project', row.get('title') or 'A saved conversation', 'Its project no longer exists')


def _meeting(service, meeting, projects, series, add):
    here = lambda kind, text: add(kind, meeting.get('title') or 'Meeting', text, meeting_id=meeting['id'])
    if meeting.get('project_id') and meeting['project_id'] not in projects:
        here('project', 'Its project no longer exists')
    if meeting.get('series_id') and meeting['series_id'] not in series:
        here('project', 'Its series no longer exists')
    directory, saved = service.library.directory(meeting['id']), {}
    for name, label in (('transcript.json', 'transcript'), ('minutes.json', 'notes')):
        try:
            saved[name] = json.loads((directory / name).read_text())
        except FileNotFoundError:
            saved[name] = None
        except (OSError, ValueError):
            saved[name] = None
            here('file', 'The ' + label + ' cannot be read')
    rows, notes = saved['transcript.json'], saved['minutes.json']
    good = [r for r in rows if _segment(r)] if isinstance(rows, list) else []
    if rows is not None and (not isinstance(rows, list) or len(good) < len(rows)):
        here('file', 'The transcript has damaged parts' + (': ' + str(len(rows) - len(good)) if isinstance(rows, list) else ''))
    if notes is not None and not isinstance(notes, dict):
        here('file', 'The notes are damaged')
        notes = None
    if good and notes:
        # A correction can move a moment a little; one after the end of the recording leads nowhere.
        end = max(r['end'] for r in good)
        lost = sum(not STAMP.fullmatch(s) or _seconds(s) > end + 1 for s in _stamps(notes))
        if lost:
            here('evidence', str(lost) + (' moment in the notes is' if lost == 1 else ' moments in the notes are') + ' after the end of the transcript')
    if any(c.get('project_id') and c['project_id'] not in projects for c in daily_projects.choices(directory)):
        here('project', 'A project of a daily topic no longer exists')


def check(service) -> dict:
    """The broken references by kind, at most SHOWN rows each with the full count. No change to any file."""
    found = {}

    def add(kind, subject, text, item_id=None, meeting_id=None):
        rows = found.setdefault(kind, dict(kind=kind, title=TITLES[kind], count=0, rows=[]))
        rows['count'] += 1
        if len(rows['rows']) < SHOWN:
            rows['rows'].append(dict(subject=subject[:200], text=text, item_id=item_id, meeting_id=meeting_id))

    with service.lock, service.items.lock, service.projects.lock:
        projects = {p['id']: p for p in service.projects.data['projects']}
        series = {s['id'] for s in service.projects.data['series']}
        people = {p['id'] for p in service.people.list()}
        items, meetings = service.item_list()['items'], service.library.list()
        running = {service.active, *service.busy}
        _items(items, service.items.data, set(service.items.items), projects, people, {m['id'] for m in meetings}, add)
        for row in service.projects.data['series']:
            for topic in row.get('daily_agenda') or []:
                if topic.get('task_id') and topic['task_id'] not in service.items.items:
                    add('task', topic['text'], 'This topic of the daily agenda points to a task that no longer exists')
        if service.recovery.pending:
            add('file', 'An unfinished change', 'The last change was not finished. Restart Atlanta to take it back')
        for project in projects.values():
            if project.get('owner_person_id') and project['owner_person_id'] not in people:
                add('person', project['name'], 'The project owner is no longer in People')
    # The files are read without the locks, so a long check never holds a recording.
    for meeting in meetings:
        # A meeting that records or processes now has files that are not complete yet.
        if meeting['id'] not in running:
            try:
                _meeting(service, meeting, projects, series, add)
            except FileNotFoundError:
                continue  # deleted during the check
            except Exception as problem:
                # One damaged meeting never hides the result of the others.
                add('file', meeting.get('title') or 'Meeting', 'This meeting cannot be checked: ' + type(problem).__name__, meeting_id=meeting['id'])
    groups = [found[kind] for kind in TITLES if kind in found]
    return dict(groups=groups, problems=sum(g['count'] for g in groups), checked=dict(items=len(items), meetings=len(meetings), projects=len(projects)))
