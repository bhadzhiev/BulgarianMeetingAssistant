"""A local check of saved meeting notes against their transcript (2026-12-16). Code only: no AI, no network.

It measures what a prompt change should improve, so that two versions of the notes of the same meetings can be
compared: statements repeated across sections, evidence that does not support its statement, the first moment of
the meeting used as the source of everything, a limit said right after a decision, and an open question that the
meeting may have answered later. Each check is a signal for a person to read, never a verdict on the notes.
"""
from __future__ import annotations

import re
from typing import Any

from meeting_assistant import ITEM_FIELDS, _segment_text, quote_span, timestamp
from .items import _stems, similarity

FIELDS = ('tasks', *ITEM_FIELDS)
DUPLICATE = 0.8  # items.similarity of two statements that say the same thing
WEAK_SUPPORT = 0.25  # share of the statement's word stems found at its moment
FIRST_SECONDS = 15  # a moment this early is the start of the meeting
# Words that limit or reverse what was just said ("only that", "but", "except", "however", "not all", "apart from").
LIMITS = re.compile(r'\b(само че|само дето|но|обаче|освен|с изключение|изключение|не всички|без|ама|въпреки)\b', re.I)
FOLLOWING = 3  # segments after a decision's own words that may limit it
ANSWERED = 0.5  # share of a question's stems said again after its moment


def _text(field: str, mention: Any) -> str:
    if not isinstance(mention, dict):
        return mention if isinstance(mention, str) else ''
    return (mention.get('task') if field == 'tasks' else mention.get('text')) or ''


def statements(minutes: dict) -> list[dict]:
    """Every statement of the notes with its section, its text and its moment."""
    rows = []
    for field in FIELDS:
        for index, mention in enumerate(minutes.get(field) or []):
            text = _text(field, mention).strip()
            if text:
                rows.append(dict(field=field, index=index, text=text,
                                 stamp=mention.get('evidence_timestamp') if isinstance(mention, dict) else None,
                                 moments=list(mention.get('evidence_timestamps') or []) if isinstance(mention, dict) else []))
    return rows


def support(text: str, segments: list, stamp: str | None, moments: list | tuple = ()) -> float | None:
    """The share of the statement's word stems said at its moments. None when the main moment is not a segment.

    A summary paragraph is supported by all its moments together (evidence_timestamps, 2026-12-16)."""
    span = quote_span(segments, stamp) if stamp else None
    if not span:
        return None
    stems = _stems(text)
    if not stems:
        return 1.0
    spans = [span, *(other for other in (quote_span(segments, m) for m in moments) if other)]
    said = _stems(' '.join(_segment_text(s) for start, end in spans for s in segments[start:end]))
    return len(stems & said) / len(stems)


def evaluate(minutes: dict, segments: list) -> dict:
    """The signals of one meeting's notes. The details name the statements; the counts compare versions."""
    rows = statements(minutes)
    first = segments[0].get('start', 0) if segments else 0
    details: dict[str, list] = {key: [] for key in ('duplicates', 'no_moment', 'unknown_moment', 'weak_support',
                                                     'first_moment', 'limited_decisions', 'answered_later')}
    for i, a in enumerate(rows):
        for b in rows[i + 1:]:
            # Today repeats a task on purpose: it is the plan of each person (2026-12-16).
            if {a['field'], b['field']} != {'tasks', 'today'} and similarity(a['text'], b['text']) >= DUPLICATE:
                details['duplicates'].append(dict(a=f"{a['field']}[{a['index']}]", b=f"{b['field']}[{b['index']}]",
                                                  cross_section=a['field'] != b['field'], text=a['text']))
    for row in rows:
        ref = f"{row['field']}[{row['index']}]"
        if not row['stamp']:
            details['no_moment'].append(dict(ref=ref, text=row['text']))
            continue
        span = quote_span(segments, row['stamp'])
        if not span:
            details['unknown_moment'].append(dict(ref=ref, stamp=row['stamp'], text=row['text']))
            continue
        share = support(row['text'], segments, row['stamp'], row['moments'])
        if share is not None and share < WEAK_SUPPORT:
            details['weak_support'].append(dict(ref=ref, stamp=row['stamp'], support=round(share, 2), text=row['text']))
        # A paragraph with later moments does not use the start as its only source.
        if (segments[span[0]].get('start') or 0) - first <= FIRST_SECONDS and row['field'] != 'tasks' and not row['moments']:
            details['first_moment'].append(dict(ref=ref, stamp=row['stamp'], text=row['text']))
        if row['field'] == 'decisions':
            # The limit often comes in the same exchange ("yes, only that one of them differs").
            at = next(i for i in range(span[0], span[1]) if timestamp(segments[i].get('start') or 0) == row['stamp'])
            after = ' '.join(_segment_text(s) for s in segments[at + 1:max(span[1], at + 1) + FOLLOWING])
            limit = LIMITS.search(after)
            if limit:
                details['limited_decisions'].append(dict(ref=ref, stamp=row['stamp'], text=row['text'], after=after[:300]))
        if row['field'] == 'open_questions':
            stems = _stems(row['text'])
            for later in segments[span[1]:]:
                if stems and len(stems & _stems(_segment_text(later))) / len(stems) >= ANSWERED:
                    details['answered_later'].append(dict(ref=ref, stamp=row['stamp'], text=row['text'], later=_segment_text(later)[:300]))
                    break
    counts = {field: len(minutes.get(field) or []) for field in FIELDS if minutes.get(field)}
    summary_chars = sum(len(_text('summary', m)) for m in minutes.get('summary') or [])
    return dict(statements=len(rows), sections=counts, summary_chars=summary_chars,
                signals={key: len(value) for key, value in details.items()}, details=details)


def compare(before: dict, after: dict) -> dict:
    """The change of each count from one version of the notes to another (after minus before)."""
    keys = ['statements', 'summary_chars', *before['signals']]
    value = lambda result, key: result['signals'][key] if key in result['signals'] else result[key]
    return {key: value(after, key) - value(before, key) for key in keys}
