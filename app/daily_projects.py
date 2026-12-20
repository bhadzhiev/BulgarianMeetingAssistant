"""Projects on the topics of a daily (2026-12-17): a daily belongs to the team, its topics belong to projects.

The person chooses the project of a topic. Code only suggests one, and no AI reads anything. In real notes only a fifth
of the topic names repeat the next day, and new notes of the same recording keep about half of them. So a choice also
keeps its moments: when the notes give a topic another name, the same moments carry the choice over.
A line without a topic (a decision, a question) is a unit of its own. A line of a topic can have its own project, because
one topic can hold several jobs; its other lines keep the project of the topic.
"""
from __future__ import annotations

import datetime as dt
import re

from . import items, meeting_types
from .daily import FIELDS, receipt_states, review_rows
from .live import read_json
from .projects import accepts_work
from .prompts import digest
from .storage import atomic_json
from .task_progress import normalized_time
from .work_items import WorkItemConflict

FILE = 'daily-projects.json'
NEAR_SECONDS = 30
ALL_FIELDS = (*FIELDS, 'today', 'coordination')


def norm(text) -> str:
    return ' '.join(re.findall(r'\w+', (text or '').casefold()))


def choices(directory) -> list[dict]:
    saved = read_json(directory / FILE, {})
    rows = saved.get('choices') if isinstance(saved, dict) else None
    return [r for r in rows if isinstance(r, dict) and isinstance(r.get('id'), str) and isinstance(r.get('stamps'), list)] if isinstance(rows, list) else []


def note_choices(directory) -> list[dict]:
    """The projects that the person chose for single lines of the notes, in any meeting (2026-12-20)."""
    saved = read_json(directory / FILE, {})
    rows = saved.get('notes') if isinstance(saved, dict) else None
    return [r for r in rows if isinstance(r, dict) and isinstance(r.get('id'), str) and isinstance(r.get('project_ids'), list)] if isinstance(rows, list) else []


def _write(directory, **parts) -> None:
    """One write of the file that keeps the parts it does not change: daily topics and their choices, and the notes lines."""
    whole = dict(version=1, topics=sorted(_seen_topics(directory)), choices=choices(directory), notes=note_choices(directory))
    whole.update(parts)
    atomic_json(directory / FILE, whole)


def _seen_topics(directory) -> frozenset:
    saved = read_json(directory / FILE, {})
    return frozenset(saved.get('topics') or []) if isinstance(saved, dict) else frozenset()


def forget(directory, project_id) -> None:
    """A deleted project leaves the choices: its topics wait for a new one."""
    rows = choices(directory)
    if any(c.get('project_id') == project_id for c in rows):
        _write(directory, choices=[c for c in rows if c.get('project_id') != project_id])
    notes = note_choices(directory)
    if any(project_id in n['project_ids'] for n in notes):
        _write(directory, notes=[dict(n, project_ids=[p for p in n['project_ids'] if p != project_id]) for n in notes if [p for p in n['project_ids'] if p != project_id]])


def units(minutes, transcript) -> list[dict]:
    """The topics of the notes with their lines, in the order of the recording; then the lines without a topic."""
    found = {}
    for row in review_rows(minutes, transcript, ALL_FIELDS):
        name = norm(row['topic'])
        unit = found.setdefault('topic:' + name if name else 'line:' + row['key'], dict(topic=row['topic'] if name else None, rows=[]))
        unit['rows'].append(row)
    result = [dict(unit, id=key, stamps=sorted({r['timestamp'] for r in unit['rows'] if r['timestamp']})) for key, unit in found.items()]
    return sorted(result, key=lambda u: (u['topic'] is None, u['stamps'][:1] or ['~']))


def _seconds(stamp) -> int:
    return sum(int(part) * 60 ** n for n, part in enumerate(reversed(stamp.split(':'))))


def _similar(a, b) -> bool:
    return items.similarity(a or '', b or '') >= items.MATCH


def _carried(unit, orphans, existed, rivals):
    """The choice of a topic that new notes gave another name: it shares at least half of the moments of this one.

    A topic that already stood next to it was somebody else's work, so it never takes the choice. Of several new topics
    at one moment, only the ones that repeat its words take it."""
    if unit['id'] in existed or not unit['stamps']:
        return None
    here = set(unit['stamps'])
    shared = [c for c in orphans if set(c['stamps']) & here]
    covered = {s for c in shared for s in c['stamps']} & here
    if len({c['project_id'] for c in shared}) != 1 or 2 * len(covered) < len(here):
        return None
    if any(set(other['stamps']) & covered for other in rivals if other is not unit):
        shared = [c for c in shared if any(_similar(text, row['text']) for text in c.get('texts') or [] for row in unit['rows'] if row['timestamp'] in covered)]
    return shared or None


def _lines_again(rows, orphans, taken) -> dict:
    """{line key: choice} for saved lines that new notes wrote again: the same moment and similar words, or the only line
    of that moment in the whole meeting. One choice goes to one line, and a doubtful one to none (2026-12-17)."""
    found, lines = {}, [(r, u) for u in rows for r in u['rows'] if r['timestamp'] and r['key'] not in taken]
    everywhere = [r for u in rows for r in u['rows'] if r['timestamp']]
    for choice in orphans:
        near = [(r, u) for r, u in lines if r['timestamp'] in choice['stamps'] and r['key'] not in found
                and not (choice.get('person') and r['person'] and norm(choice['person']) != norm(r['person']))]
        alike = sorted(((items.similarity(choice.get('text') or '', r['text']), norm(u['topic']) == norm(choice.get('of')), r['key']) for r, u in near), reverse=True)
        alike = [a for a in alike if a[0] >= items.MATCH]
        if alike and (len(alike) == 1 or alike[0][:2] != alike[1][:2]):
            found[alike[0][2]] = choice
        elif not alike and len(near) == 1 and sum(r['timestamp'] == near[0][0]['timestamp'] for r in everywhere) == 1:
            found[near[0][0]['key']] = choice
    return found


def resolve(rows, saved, known, existed=frozenset()) -> set:
    """Put the saved choice on each unit: by its name, or by its moments when the name left the notes. Then put it on
    each line, where the own choice of a line comes first. existed holds the topics that the person saw at the last
    save. Returns the IDs of the choices that moments carried over."""
    saved = [dict(c, project_id=c.get('project_id')) for c in saved if c.get('project_id') is None or c['project_id'] in known]
    current, by_id = {u['id'] for u in rows} | {'line:' + r['key'] for u in rows for r in u['rows']}, {c['id']: c for c in saved}
    # A choice whose topic is still in the notes speaks only for that topic: two topics can share a moment.
    orphans, used = [c for c in saved if c['id'] not in current], set()
    topics = [c for c in orphans if c['id'].startswith('topic:')]
    again = _lines_again(rows, [c for c in orphans if not c['id'].startswith('topic:')], {r['key'] for u in rows for r in u['rows'] if 'line:' + r['key'] in by_id})
    used.update(c['id'] for c in again.values())
    fresh = [u for u in rows if u['topic'] and u['id'] not in by_id and u['id'] not in existed]
    for unit in rows:
        choice, source = by_id.get(unit['id']), 'name'
        if not choice and unit['topic']:
            carried, source = _carried(unit, topics, existed, fresh), 'moment'
            choice = carried[0] if carried else None
            used.update(c['id'] for c in carried or [])
        elif not choice:
            choice, source = again.get(unit['rows'][0]['key']), 'moment'
        unit.update(chosen=bool(choice), project_id=choice['project_id'] if choice else None, kept=source if choice else None)
        for row in unit['rows']:
            own = by_id.get('line:' + row['key']) or again.get(row['key']) if unit['topic'] else None
            row.update(own=bool(own), chosen=bool(own or choice), project_id=own['project_id'] if own else unit['project_id'])
    return used


def _named(text, projects) -> set:
    """The projects whose name or other name is in the text, as whole words."""
    padded = ' ' + norm(text) + ' '
    return {p['id'] for p in projects for name in [p['name'], *(p.get('other_names') or [])] if norm(name) and f' {norm(name)} ' in padded}


def _dailies(service):
    rows = [m for m in service.library.list() if meeting_types.of(m)['id'] == 'daily']
    return sorted(rows, key=lambda m: m.get('started_at') or m['created'], reverse=True)


def _history(service, meeting) -> dict:
    """The choices for each topic name in the other dailies, the best one first for each.

    The same series comes before other dailies, because another team can mean another thing by the same name. An earlier
    daily comes before a later one. A later one still helps a person who puts old dailies in order, but it says so."""
    when = lambda m: normalized_time(m.get('started_at') or m['created']) or ''
    now, found = when(meeting), {}
    for row in _dailies(service):
        if row['id'] == meeting['id']:
            continue
        outside, later = (row.get('series_id') or None) != (meeting.get('series_id') or None), when(row) > now
        distance = abs(dt.datetime.fromisoformat(when(row)) - dt.datetime.fromisoformat(now)) if when(row) and now else dt.timedelta.max
        for choice in choices(service.library.directory(row['id'])):
            if choice['id'].startswith('topic:'):
                found.setdefault(choice['id'], []).append(dict(project_id=choice.get('project_id'), date=row.get('started_at') or row['created'],
                                                               outside=outside, later=later, rank=(outside, later, distance)))
    return {key: sorted(rows, key=lambda r: r['rank']) for key, rows in found.items()}


def _nearest(unit, rows):
    """The topic line next to a line without a topic, at most NEAR_SECONDS away. Two projects at one distance give none."""
    if unit['topic'] or not unit['stamps']:
        return None
    at = _seconds(unit['stamps'][0])
    points = [(abs(_seconds(r['timestamp']) - at), r, u['topic']) for u in rows if u['topic'] for r in u['rows'] if r['timestamp']]
    closest = min((p[0] for p in points), default=NEAR_SECONDS + 1)
    if closest > NEAR_SECONDS:
        return None
    near = [(r, topic) for distance, r, topic in points if distance == closest]
    if not all(r['chosen'] for r, _ in near) or len({r['project_id'] for r, _ in near}) != 1:
        return None
    return dict(project_id=near[0][0]['project_id'], topic=near[0][1], same=closest == 0)


def suggest(service, meeting, rows, states) -> None:
    """One suggestion with its reason for a unit without a choice. Two possible projects give no suggestion."""
    # Code suggests only a project that takes new work (2026-12-20); the person can still choose another one.
    projects = [p for p in service.projects.data['projects'] if accepts_work(p)]
    active, past = {p['id'] for p in projects}, _history(service, meeting)
    usable = lambda key: key is None or key in active
    refs = service._meeting_refs()
    for unit in rows:
        if unit['chosen']:
            continue
        tasks = {states.get(r['key'], {}).get('task_id') or r['item_id'] for r in unit['rows']} - {None}
        tasks = [service.items.items[key] for key in tasks if key in service.items.items]
        linked = {p for task in tasks if task.get('acceptance_state') == 'accepted' for p in service.effective_project_ids(task, refs)} & active
        near = _nearest(unit, rows)
        near = near if near and usable(near['project_id']) else None
        before = [c for c in past.get(unit['id'], []) if usable(c['project_id'])]
        mine, outside = next((c for c in before if not c['outside']), None), next((c for c in before if c['outside']), None)
        named, inside = _named(unit['topic'], projects), _named(' | '.join(r['text'] for r in unit['rows']), projects)
        said = lambda c: 'Your choice for this topic at ' + ('a later' if c['later'] else 'an earlier') + ' daily' + (' outside this series, so check it' if c['outside'] else '')
        if len(linked) == 1:
            unit['suggestion'] = dict(project_id=linked.pop(), reason='The linked task is in this project')
        elif near and near['same']:
            unit['suggestion'] = dict(project_id=near['project_id'], reason='The same moment as ' + near['topic'])
        elif mine:
            unit['suggestion'] = dict(project_id=mine['project_id'], reason=said(mine), date=mine['date'])
        elif len(named) == 1:
            unit['suggestion'] = dict(project_id=named.pop(), reason='The topic names this project')
        elif outside:
            unit['suggestion'] = dict(project_id=outside['project_id'], reason=said(outside), date=outside['date'], weak=True)
        elif not named and len(inside) == 1:
            # A word inside a line is a weak sign ("network" in a line about a cloud account), so the person decides it alone.
            unit['suggestion'] = dict(project_id=inside.pop(), reason='A line mentions this name, so check it', weak=True)
        elif near:
            unit['suggestion'] = dict(project_id=near['project_id'], reason='Close to ' + near['topic'] + ' in the recording, so check it', weak=True)


def _load(service, meeting_id):
    directory, minutes = service.library.directory(meeting_id), service._minutes(meeting_id)
    rows = units(minutes, read_json(directory / 'transcript.json', [])) if minutes else []
    used = resolve(rows, choices(directory), {p['id'] for p in service.projects.data['projects']}, _seen_topics(directory))
    return directory, rows, used


def view(service, meeting, directory) -> list[dict]:
    """The units for After the daily. The lines themselves stay in the review; a unit names them by key."""
    _, rows, _ = _load(service, meeting['id'])
    suggest(service, meeting, rows, receipt_states(service, directory, meeting['id']))
    return [dict(id=u['id'], topic=u['topic'], chosen=u['chosen'], project_id=u['project_id'], kept=u['kept'], suggestion=u.get('suggestion'),
                 lines=[dict(id='line:' + r['key'], own=r['own'], project_id=r['project_id'], key=r['key'], field=r['field'], text=r['text'], person=r['person'], timestamp=r['timestamp']) for r in u['rows']]) for u in rows]


def assigned(service, meeting_id) -> dict:
    """{line key: project ID} of one daily, for the lines with a chosen project."""
    return {r['key']: r['project_id'] for u in _load(service, meeting_id)[1] for r in u['rows'] if r['project_id']}


def revision(directory) -> str:
    """The saved choices of a daily. A page that read older choices must not write over newer ones."""
    return digest(choices(directory))


def save(service, meeting_id, body) -> dict:
    """Save the person's choices for topics and for single lines. A project ID, None for no project, or clear to take the choice back
    (a line then follows its topic again)."""
    entries = body.get('choices')
    if not isinstance(entries, list) or not 1 <= len(entries) <= 200 or any(not isinstance(e, dict) or not isinstance(e.get('id'), str) for e in entries):
        raise ValueError('Choose a project for 1 to 200 topics')
    with service.lock, service.items.lock, service.projects.lock:
        service._no_unfinished_change()
        meeting = service.library.get(meeting_id)
        if meeting_types.of(meeting)['id'] != 'daily' or meeting_id == service.active or meeting_id in service.busy:
            raise ValueError('Choose projects in a processed daily stand-up')
        directory, rows, used = _load(service, meeting_id)
        if not rows or body.get('revision') != service._notes_revision(directory):
            raise WorkItemConflict('The notes or transcript changed. Reopen the daily review.')
        if body.get('projects_revision') != revision(directory):
            raise WorkItemConflict('The projects of this daily changed in another window. Reopen the daily review.')
        # The words and the person find a line again in new notes; the words of a topic tell two new topics apart.
        targets = {'line:' + r['key']: dict(id='line:' + r['key'], topic=None, of=u['topic'], person=r['person'], text=r['text'][:500],
                                            stamps=[r['timestamp']] if r['timestamp'] else [], own=bool(u['topic'])) for u in rows for r in u['rows']}
        targets.update({u['id']: dict(id=u['id'], topic=u['topic'], stamps=u['stamps'], texts=[r['text'][:300] for r in u['rows'][:30]]) for u in rows if u['topic']})
        now = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
        # What moments carried over gets its present name first, so a change of one topic never takes it from another.
        kept = {c['id']: c for c in choices(directory) if c['id'] not in used}
        for unit in rows:
            if unit['kept'] == 'moment':
                kept[unit['id']] = dict(targets[unit['id']], project_id=unit['project_id'], at=now)
            for row in unit['rows']:
                if row['own'] and 'line:' + row['key'] not in kept:
                    kept['line:' + row['key']] = dict(targets['line:' + row['key']], project_id=row['project_id'], at=now)
        current = {u['id']: u['project_id'] for u in rows} | {'line:' + r['key']: r['project_id'] for u in rows for r in u['rows']}
        for entry in entries:
            target, project_id = targets.get(entry['id']), entry.get('project_id')
            if not target:
                raise WorkItemConflict('This topic changed. Reopen the daily review.')
            if project_id is not None and not service.projects.get('projects', project_id):
                raise ValueError('This project no longer exists. Reload and try again.')
            # A topic is a part of the meeting: the project must take this meeting (2026-12-20). A kept choice stays.
            if not entry.get('clear'):
                service.projects.require_meeting(project_id, meeting.get('started_at') or meeting.get('created') or '', before=current.get(entry['id']))
            kept.pop(entry['id'], None)
            if not entry.get('clear'):
                kept[entry['id']] = dict(target, project_id=project_id, at=now)
        _write(directory, topics=sorted(u['id'] for u in rows if u['topic']), choices=list(kept.values()))
        return dict(saved=len(entries))


def remap(directory, mapping) -> None:
    """A restored meeting follows its projects when the import gave them other IDs."""
    rows = choices(directory)
    if any(mapping.get(c.get('project_id'), c.get('project_id')) != c.get('project_id') for c in rows):
        _write(directory, choices=[dict(c, project_id=mapping.get(c['project_id'], c['project_id'])) for c in rows])
    notes = note_choices(directory)
    if any(mapping.get(p, p) != p for n in notes for p in n['project_ids']):
        _write(directory, notes=[dict(n, project_ids=[mapping.get(p, p) for p in n['project_ids']]) for n in notes])


# Projects of single notes lines (2026-12-20): every meeting type, not only dailies. The person chooses; nothing suggests a
# project here by itself, and the meeting keeps its own project. A line is found again by its section and its words.
def note_key(field, text) -> str:
    return field + ':' + digest(norm(text))


def _note_lines(minutes):
    for field, rows in (minutes or {}).items():
        if isinstance(rows, list):
            for index, row in enumerate(rows):
                words = row.get('text') or row.get('task') if isinstance(row, dict) else None
                if isinstance(words, str) and words.strip():
                    yield field, index, words, row


def note_projects(service, meeting_id) -> dict:
    """{'field:index': [project IDs]} for the current lines of the notes that have a chosen project."""
    directory = service.library.directory(meeting_id)
    saved = {n['id']: n['project_ids'] for n in note_choices(directory)}
    if not saved:
        return {}
    known = {p['id'] for p in service.projects.data['projects']}
    result = {}
    for field, index, words, _ in _note_lines(service._minutes(meeting_id)):
        ids = [p for p in saved.get(note_key(field, words), []) if p in known]
        if ids:
            result[f'{field}:{index}'] = ids
    return result


def note_revision(directory) -> str:
    return digest(note_choices(directory))


def save_notes(service, meeting_id, body) -> dict:
    """Set the projects of single notes lines. A new project must take the meeting; a project already on the line stays."""
    entries = body.get('choices')
    if not isinstance(entries, list) or not 1 <= len(entries) <= 200:
        raise ValueError('Choose projects for 1 to 200 lines')
    with service.lock, service.projects.lock:
        meeting = service.library.get(meeting_id)
        if meeting_id == service.active or meeting_id in service.busy:
            raise ValueError('Wait until recording or processing finishes')
        directory = service.library.directory(meeting_id)
        if body.get('revision') != service._minutes_revision(directory):
            raise WorkItemConflict('The notes changed. Reload the meeting before you choose projects.')
        if body.get('projects_revision') != note_revision(directory):
            raise WorkItemConflict('The projects of these notes changed in another window. Reload the meeting.')
        lines = {(field, index): (words, row) for field, index, words, row in _note_lines(service._minutes(meeting_id))}
        saved = {n['id']: n for n in note_choices(directory)}
        day = meeting.get('started_at') or meeting.get('created') or ''
        now = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
        for entry in entries:
            if not isinstance(entry, dict) or (entry.get('field'), entry.get('index')) not in lines:
                raise WorkItemConflict('This line of the notes changed. Reload the meeting.')
            ids = entry.get('project_ids')
            if not isinstance(ids, list) or len(ids) > 20 or any(not isinstance(p, str) or not service.projects.get('projects', p) for p in ids):
                raise ValueError('Choose existing projects')
            words, row = lines[(entry['field'], entry['index'])]
            key = note_key(entry['field'], words)
            before = saved.get(key, {}).get('project_ids', [])
            for project_id in ids:
                if project_id not in before:
                    service.projects.require_meeting(project_id, day)
            if ids:
                saved[key] = dict(id=key, field=entry['field'], text=words[:500], timestamp=row.get('evidence_timestamp'), project_ids=sorted(set(ids)), at=now)
            else:
                saved.pop(key, None)
        _write(directory, notes=list(saved.values()))
        return dict(note_projects=note_projects(service, meeting_id), note_projects_revision=note_revision(directory))


def note_moments(service, project_id) -> list[dict]:
    """The notes lines that the person put into this project, in any meeting, for its timeline and its Meetings tab."""
    events = []
    for meeting in service.library.list():
        directory = service.library.directory(meeting['id'])
        if not any(project_id in n['project_ids'] for n in note_choices(directory)):
            continue
        chosen = note_projects(service, meeting['id'])
        lines = [dict(text=words, field=field, timestamp=row.get('evidence_timestamp'))
                 for field, index, words, row in _note_lines(service._minutes(meeting['id'])) if project_id in chosen.get(f'{field}:{index}', [])]
        if lines:
            events.append(dict(id='notes:' + meeting['id'], kind='notes', at=meeting.get('started_at') or meeting['created'], text=meeting['title'],
                               meeting_id=meeting['id'], meeting_title=meeting['title'], lines=lines))
    return events


def moments(service, project_id) -> list[dict]:
    """The topics of this project in all dailies, for its timeline. Only the person's choices: a suggestion is not a fact."""
    events = []
    for meeting in _dailies(service):
        directory = service.library.directory(meeting['id'])
        if not any(c.get('project_id') == project_id for c in choices(directory)):
            continue
        _, rows, _ = _load(service, meeting['id'])
        states = receipt_states(service, directory, meeting['id'])
        for unit in rows:
            lines = [dict(text=r['text'], person=r['person'], timestamp=r['timestamp'], field=r['field'], task_id=states.get(r['key'], {}).get('task_id'))
                     for r in unit['rows'] if r['project_id'] == project_id and states.get(r['key'], {}).get('state') != 'skipped']
            if lines:
                events.append(dict(id='daily:' + meeting['id'] + ':' + unit['id'], kind='daily', at=meeting.get('started_at') or meeting['created'],
                                   text=unit['topic'] or 'Without a topic', meeting_id=meeting['id'], meeting_title=meeting['title'], lines=lines))
    return events
