"""Possible answers to a tracked question (2026-12-19, questions PR 6).

Code only, no AI: a later meeting line, an accepted decision or a saved source quote that shares enough words with the
question. A candidate is a proposal with its original evidence. It never answers the question by itself; the person
accepts it into the answer field and saves, or dismisses it. A dismissed candidate is never suggested again.
"""
from __future__ import annotations

import hashlib
import json

from .items import MATCH, similarity

# The notes fields that state what happened; a question in a later meeting is no answer.
ANSWER_FIELDS = ('decisions', 'summary', 'updates', 'next_steps')
LIMIT = 5


def candidate_id(kind: str, where: str, text: str) -> str:
    """Stable across reloads of the notes: the same words in the same place keep the same id."""
    body = json.dumps([kind, where, ' '.join(text.casefold().split())], ensure_ascii=False)
    return hashlib.sha256(body.encode()).hexdigest()[:24]


def _date(meeting: dict) -> str:
    return meeting.get('started_at') or meeting.get('created') or ''


def _seconds(stamp):
    try:
        hours, minutes, seconds = (int(part) for part in str(stamp).split(':'))
        return hours * 3600 + minutes * 60 + seconds
    except ValueError:
        return None


def find(question: dict, meetings: list[dict], minutes: dict, items: list[dict], evidence: list[dict], sources: dict,
         dismissed=()) -> list[dict]:
    """The best candidates first, at most LIMIT, without the dismissed ones."""
    text = question.get('text') or ''
    origin = question.get('origin') or {}
    by_id = {meeting['id']: meeting for meeting in meetings}
    asked_meeting = by_id.get(origin.get('meeting_id'))
    asked_at = _date(asked_meeting) if asked_meeting else (question.get('created') or '')
    asked_second = _seconds(origin.get('evidence_timestamp')) if asked_meeting else None
    skip = set(dismissed or ())
    found = {}

    def add(kind, where, wording, score, **evidence_fields):
        key = candidate_id(kind, where, wording)
        if key in skip or score < MATCH:
            return
        if key not in found or found[key]['score'] < score:
            found[key] = dict(id=key, kind=kind, text=wording, score=round(score, 3), **evidence_fields)

    for meeting in meetings:
        later = _date(meeting) > asked_at or meeting['id'] == (asked_meeting or {}).get('id')
        if not later:
            continue
        for field in ANSWER_FIELDS:
            for index, entry in enumerate((minutes.get(meeting['id']) or {}).get(field) or []):
                wording = entry.get('text') if isinstance(entry, dict) else str(entry)
                stamp = entry.get('evidence_timestamp') if isinstance(entry, dict) else None
                if not wording or wording.strip() == text.strip():
                    continue
                # In the meeting of the question, only what came after it.
                if meeting['id'] == (asked_meeting or {}).get('id'):
                    said = _seconds(stamp)
                    if asked_second is None or said is None or said <= asked_second:
                        continue
                add('meeting', f"{meeting['id']}:{field}", wording, similarity(text, wording), meeting_id=meeting['id'],
                    meeting_title=meeting.get('title', ''), meeting_date=_date(meeting), field=field, timestamp=stamp)
    for item in items:
        if item.get('kind') != 'decision' or item.get('status') != 'accepted' or item.get('dismissed'):
            continue
        dates = [_date(by_id[link['meeting_id']]) for link in item.get('links', []) if link.get('meeting_id') in by_id]
        when = max(dates) if dates else (item.get('created') or '')
        if when and asked_at and when < asked_at:
            continue
        add('decision', item['id'], item['text'], similarity(text, item['text']), item_id=item['id'], date=when)
    for record in evidence:
        source = sources.get(record.get('source_id')) or {}
        quote = record.get('quote') or ''
        if not quote or not source.get('available', True):
            continue
        add('source', record['id'], quote[:1000], similarity(text, quote[:1000]), source_id=record.get('source_id'),
            provider=source.get('provider', ''), evidence_id=record['id'])
    return sorted(found.values(), key=lambda row: -row['score'])[:LIMIT]
