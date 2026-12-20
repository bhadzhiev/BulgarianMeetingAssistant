"""The context of a question (2026-12-20, Ask Atlanta PR 3): what an answer may read, decided by code before any AI.

A context names its kind and its target. resolve() turns it into the meetings and the kinds of passages that the answer
may use, with a label for the person. Selected text and one meeting's transcript or notes are read whole (within the
budget); the other contexts search inside their meetings. A person context keeps work facts only: what the person said,
with its moment, and the work that the person owns; never the private observations of the notes. Connected sources
(Gmail, Chat, GitHub) are not part of any context in Phase 1.
"""
from __future__ import annotations

import datetime as dt
import re

KINDS = ('selection', 'transcript', 'notes', 'meeting', 'meetings', 'series', 'project', 'person', 'range', 'all')
WHOLE = ('selection', 'transcript', 'notes')
NOTE_KINDS = {'decision', 'task', 'summary', 'next_step', 'question', 'marker'}
# Every context except an explicit "notes of this meeting" leaves out the private observations of the notes (2026-12-20).
PUBLIC_KINDS = NOTE_KINDS | {'transcript', 'draft', 'meeting'}
DAY = re.compile(r'\d{4}-\d{2}-\d{2}')


def _day(value):
    if not isinstance(value, str) or not DAY.fullmatch(value):
        raise ValueError('Choose the dates as YYYY-MM-DD')
    dt.date.fromisoformat(value)
    return value


def resolve(service, scope) -> dict:
    """{kind, label, meeting_ids (set, or None for all), kinds (set or None), person (names or None), project_id, related, text}."""
    if scope is None:
        scope = dict(kind='all')
    if not isinstance(scope, dict) or scope.get('kind') not in KINDS:
        raise ValueError('Choose what the answer may read')
    kind = scope['kind']
    meetings = {m['id']: m for m in service.library.list()}
    result = dict(kind=kind, meeting_ids=None, kinds=None, person=None, project_id=None, related=False, text=None)
    def one_meeting():
        key = scope.get('meeting_id')
        if key not in meetings:
            raise ValueError('This meeting no longer exists')
        return key
    if kind == 'selection':
        key = one_meeting()
        text = scope.get('text')
        if not isinstance(text, str) or not text.strip() or len(text) > 6000:
            raise ValueError('Select up to 6000 characters')
        result.update(meeting_ids={key}, text=text.strip(), label='The selected text · ' + meetings[key]['title'])
    elif kind in ('transcript', 'notes', 'meeting'):
        key = one_meeting()
        names = dict(transcript='The transcript', notes='The notes', meeting='This meeting')
        result.update(meeting_ids={key}, kinds={'transcript', 'draft'} if kind == 'transcript' else NOTE_KINDS | {'observation'} if kind == 'notes' else None,
                      label=names[kind] + ' · ' + meetings[key]['title'])
    elif kind == 'meetings':
        keys = scope.get('meeting_ids')
        if not isinstance(keys, list) or not 1 <= len(keys) <= 50 or any(k not in meetings for k in keys):
            raise ValueError('Choose 1 to 50 existing meetings')
        result.update(meeting_ids=set(keys), label=f'{len(set(keys))} selected meetings')
    elif kind == 'series':
        series = service.projects.get('series', scope.get('series_id'))
        if not series:
            raise ValueError('This series no longer exists')
        result.update(meeting_ids={k for k, m in meetings.items() if m.get('series_id') == series['id']}, label='Series · ' + series['name'])
    elif kind == 'project':
        project = service.projects.get('projects', scope.get('project_id'))
        if not project:
            raise ValueError('This project no longer exists')
        related = scope.get('related') is True
        result.update(project_id=project['id'], related=related,
                      label='Project · ' + project['name'] + (' · with related discussions' if related else ' · assigned and confirmed'))
    elif kind == 'person':
        person = service.people.get(scope.get('person_id'))
        if not person:
            raise ValueError('This person no longer exists')
        # Work facts only: statements and owned work; the private observations of the notes stay out.
        result.update(person=[person['name'], *person.get('aliases', [])], person_id=person['id'], kinds={'transcript', 'draft', 'task', 'decision', 'next_step', 'question'},
                      label='Person · ' + person['name'] + ' · work facts only')
    elif kind == 'range':
        start, end = _day(scope.get('from')), _day(scope.get('to'))
        if start > end:
            raise ValueError('The start date is after the end date')
        result.update(meeting_ids={k for k, m in meetings.items() if start <= (m.get('started_at') or m['created'])[:10] <= end},
                      label=f'Meetings from {start} to {end}')
    else:
        result.update(label='All meetings')
    if result['kinds'] is None and kind != 'notes':
        result['kinds'] = set(PUBLIC_KINDS)
    return result


def matches_person(result, names) -> bool:
    """A passage belongs to a person when the person said it or owns the work."""
    if not names:
        return True
    who = (result.get('speaker') or '').casefold()
    return any(who == n.casefold() or (n.casefold() in who and len(n) > 3) for n in names)


def whole_meeting(service, key, kinds) -> list[dict]:
    """Every passage of one meeting of the asked kinds, in the order of the meeting, for transcript and notes contexts."""
    from .search import meeting_docs
    meeting = service.library.get(key)
    rows = []
    for doc in meeting_docs(meeting, service.library.directory(key)):
        if doc['kind'] == 'meeting' or (kinds and doc['kind'] not in kinds):
            continue
        rows.append(dict(doc, meeting_id=key, item_id=None, status=doc.get('status'), snippet=doc['text'], score=0))
    return rows
