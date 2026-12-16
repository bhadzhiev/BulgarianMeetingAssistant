"""Projects on the topics of a daily (2026-12-17): a daily belongs to the team, its topics belong to projects.

The person chooses the project of a topic. Code only suggests one, and no AI reads anything. In real notes only a fifth
of the topic names repeat the next day, and new notes of the same recording keep about half of them. So a choice also
keeps its moments: when the notes give a topic another name, the same moments carry the choice over.
A line without a topic (a decision, a question) is a unit of its own.
"""
from __future__ import annotations

import datetime as dt
import re

from . import meeting_types
from .daily import FIELDS, receipt_states, review_rows
from .live import read_json
from .storage import atomic_json
from .work_items import WorkItemConflict

FILE = 'daily-projects.json'
ALL_FIELDS = (*FIELDS, 'today', 'coordination')


def norm(text) -> str:
    return ' '.join(re.findall(r'\w+', (text or '').casefold()))


def choices(directory) -> list[dict]:
    saved = read_json(directory / FILE, {})
    rows = saved.get('choices') if isinstance(saved, dict) else None
    return [r for r in rows if isinstance(r, dict) and isinstance(r.get('id'), str) and isinstance(r.get('stamps'), list)] if isinstance(rows, list) else []


def units(minutes, transcript) -> list[dict]:
    """The topics of the notes with their lines, in the order of the recording; then the lines without a topic."""
    found = {}
    for row in review_rows(minutes, transcript, ALL_FIELDS):
        name = norm(row['topic'])
        unit = found.setdefault('topic:' + name if name else 'line:' + row['key'], dict(topic=row['topic'] if name else None, rows=[]))
        unit['rows'].append(row)
    result = [dict(unit, id=key, stamps=sorted({r['timestamp'] for r in unit['rows'] if r['timestamp']})) for key, unit in found.items()]
    return sorted(result, key=lambda u: (u['topic'] is None, u['stamps'][:1] or ['~']))


def resolve(rows, saved, known) -> None:
    """Put the saved choice on each unit: by its name, or by its moments when the name left the notes."""
    saved = [c for c in saved if c.get('project_id') is None or c['project_id'] in known]
    current, by_id = {u['id'] for u in rows}, {c['id']: c for c in saved}
    # A choice whose topic is still in the notes speaks only for that topic: two topics can share a moment.
    orphans = [c for c in saved if c['id'] not in current]
    for unit in rows:
        choice, source = by_id.get(unit['id']), 'name'
        if not choice and unit['stamps']:
            shared = [c for c in orphans if set(c['stamps']) & set(unit['stamps'])]
            covered = {s for c in shared for s in c['stamps']} & set(unit['stamps'])
            if len({c['project_id'] for c in shared}) == 1 and 2 * len(covered) >= len(unit['stamps']):
                choice, source = shared[0], 'moment'
        unit.update(chosen=bool(choice), project_id=choice['project_id'] if choice else None, kept=source if choice else None)


def _named(text, projects) -> set:
    """The projects whose name or other name is in the text, as whole words."""
    padded = ' ' + norm(text) + ' '
    return {p['id'] for p in projects for name in [p['name'], *(p.get('other_names') or [])] if norm(name) and f' {norm(name)} ' in padded}


def _dailies(service):
    rows = [m for m in service.library.list() if meeting_types.of(m)['id'] == 'daily']
    return sorted(rows, key=lambda m: m.get('started_at') or m['created'], reverse=True)


def _history(service, meeting) -> dict:
    """The newest choice for each topic name in the other dailies."""
    found = {}
    for row in _dailies(service):
        if row['id'] == meeting['id']:
            continue
        for choice in choices(service.library.directory(row['id'])):
            if choice['id'].startswith('topic:'):
                found.setdefault(choice['id'], dict(project_id=choice.get('project_id'), date=row.get('started_at') or row['created']))
    return found


def suggest(service, meeting, rows, states) -> None:
    """One suggestion with its reason for a unit without a choice. Two possible projects give no suggestion."""
    projects = [p for p in service.projects.data['projects'] if not p.get('archived')]
    active, past = {p['id'] for p in projects}, _history(service, meeting)
    refs = service._meeting_refs()
    chosen = [u for u in rows if u['chosen'] and u['topic']]
    for unit in rows:
        if unit['chosen']:
            continue
        tasks = {states.get(r['key'], {}).get('task_id') or r['item_id'] for r in unit['rows']} - {None}
        tasks = [service.items.items[key] for key in tasks if key in service.items.items]
        linked = {p for task in tasks if task.get('acceptance_state') == 'accepted' for p in service.effective_project_ids(task, refs)} & active
        near = {u['project_id']: u['topic'] for u in chosen if set(u['stamps']) & set(unit['stamps'])} if not unit['topic'] else {}
        before = past.get(unit['id'])
        named, inside = _named(unit['topic'], projects), _named(' | '.join(r['text'] for r in unit['rows']), projects)
        if len(linked) == 1:
            unit['suggestion'] = dict(project_id=linked.pop(), reason='The linked task is in this project')
        elif len(near) == 1:
            key, topic = next(iter(near.items()))
            unit['suggestion'] = dict(project_id=key, reason='The same moment as ' + topic)
        elif before and (before['project_id'] is None or before['project_id'] in active):
            unit['suggestion'] = dict(project_id=before['project_id'], reason='Your choice for this topic at an earlier daily', date=before['date'])
        elif len(named) == 1:
            unit['suggestion'] = dict(project_id=named.pop(), reason='The topic names this project')
        elif not named and len(inside) == 1:
            # A word inside a line is a weak sign ("network" in a line about a cloud account), so the person decides it alone.
            unit['suggestion'] = dict(project_id=inside.pop(), reason='A line mentions this name, so check it', weak=True)


def _load(service, meeting_id):
    directory, minutes = service.library.directory(meeting_id), service._minutes(meeting_id)
    rows = units(minutes, read_json(directory / 'transcript.json', [])) if minutes else []
    resolve(rows, choices(directory), {p['id'] for p in service.projects.data['projects']})
    return directory, rows


def view(service, meeting, directory) -> list[dict]:
    """The units for After the daily. The lines themselves stay in the review; a unit names them by key."""
    _, rows = _load(service, meeting['id'])
    suggest(service, meeting, rows, receipt_states(service, directory, meeting['id']))
    return [dict(id=u['id'], topic=u['topic'], chosen=u['chosen'], project_id=u['project_id'], kept=u['kept'], suggestion=u.get('suggestion'),
                 lines=[dict(key=r['key'], field=r['field'], text=r['text'], person=r['person'], timestamp=r['timestamp']) for r in u['rows']]) for u in rows]


def assigned(service, meeting_id) -> dict:
    """{line key: project ID} of one daily, for the lines with a chosen project."""
    return {r['key']: u['project_id'] for u in _load(service, meeting_id)[1] if u['project_id'] for r in u['rows']}


def save(service, meeting_id, body) -> dict:
    """Save the person's choices. A project ID, None for no project, or clear to take the choice back."""
    entries = body.get('choices')
    if not isinstance(entries, list) or not 1 <= len(entries) <= 200 or any(not isinstance(e, dict) or not isinstance(e.get('id'), str) for e in entries):
        raise ValueError('Choose a project for 1 to 200 topics')
    with service.lock, service.items.lock, service.projects.lock:
        meeting = service.library.get(meeting_id)
        if meeting_types.of(meeting)['id'] != 'daily' or meeting_id == service.active or meeting_id in service.busy:
            raise ValueError('Choose projects in a processed daily stand-up')
        directory, rows = _load(service, meeting_id)
        if not rows or body.get('revision') != service._notes_revision(directory):
            raise WorkItemConflict('The notes or transcript changed. Reopen the daily review.')
        by_id, kept = {u['id']: u for u in rows}, choices(directory)
        for entry in entries:
            unit, project_id = by_id.get(entry['id']), entry.get('project_id')
            if not unit:
                raise WorkItemConflict('This topic changed. Reopen the daily review.')
            if project_id is not None and not service.projects.get('projects', project_id):
                raise ValueError('This project no longer exists. Reload and try again.')
            # The new choice replaces the one that reached this topic by its moments.
            kept = [c for c in kept if c['id'] != unit['id'] and (c['id'] in by_id or not set(c['stamps']) & set(unit['stamps']))]
            if not entry.get('clear'):
                kept.append(dict(id=unit['id'], topic=unit['topic'], stamps=unit['stamps'], project_id=project_id,
                                 at=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')))
        atomic_json(directory / FILE, dict(version=1, choices=kept))
        return dict(saved=len(entries))


def remap(directory, mapping) -> None:
    """A restored meeting follows its projects when the import gave them other IDs."""
    rows = choices(directory)
    if any(mapping.get(c.get('project_id'), c.get('project_id')) != c.get('project_id') for c in rows):
        atomic_json(directory / FILE, dict(version=1, choices=[dict(c, project_id=mapping.get(c['project_id'], c['project_id'])) for c in rows]))


def moments(service, project_id) -> list[dict]:
    """The topics of this project in all dailies, for its timeline. Only the person's choices: a suggestion is not a fact."""
    events = []
    for meeting in _dailies(service):
        directory = service.library.directory(meeting['id'])
        if not any(c.get('project_id') == project_id for c in choices(directory)):
            continue
        _, rows = _load(service, meeting['id'])
        states = receipt_states(service, directory, meeting['id'])
        for unit in rows:
            lines = [dict(text=r['text'], person=r['person'], timestamp=r['timestamp'], field=r['field'], task_id=states.get(r['key'], {}).get('task_id'))
                     for r in unit['rows'] if states.get(r['key'], {}).get('state') != 'skipped'] if unit['project_id'] == project_id else []
            if lines:
                events.append(dict(id='daily:' + meeting['id'] + ':' + unit['id'], kind='daily', at=meeting.get('started_at') or meeting['created'],
                                   text=unit['topic'] or 'Without a topic', meeting_id=meeting['id'], meeting_title=meeting['title'], lines=lines))
    return events
