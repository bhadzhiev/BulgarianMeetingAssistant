"""Compare a new AI draft of meeting notes with the saved notes, and apply only the changes a person accepts.

Saved notes hold manual edits, checked statements and task status. A new AI run never replaces them;
it becomes a proposal that the person reviews change by change.
"""
from __future__ import annotations

import copy
import difflib
import re

from .meeting_types import SECTION_FIELDS

FIELDS = ('summary', 'decisions', 'updates', 'next_steps', 'needs_decision', 'tasks', 'open_questions', 'observations', 'discussion', *SECTION_FIELDS)
# A new description is a change a person can accept; an empty one never clears what the task has.
TASK_DETAILS = ('details', 'owner', 'deadline', 'due_date', 'topic')
SIMILAR = 0.6
# Two statements of the same moment (within NEAR seconds) need less similar words to be one statement.
SAME_MOMENT = 0.4
NEAR = 10


def _seconds(stamp):
    try:
        h, m, s = (int(part) for part in str(stamp).split(':'))
        return h * 3600 + m * 60 + s
    except (TypeError, ValueError):
        return None


def _near(old, new):
    a, b = _seconds(old.get('evidence_timestamp')), _seconds(new.get('evidence_timestamp'))
    return a is not None and b is not None and abs(a - b) <= NEAR


def _text(field: str, item: dict) -> str:
    # A discussion topic is one change: it is found by its name, and new points change it (2026-11-13).
    return item['task'] if field == 'tasks' else item['topic'] if field == 'discussion' else item['text']


def _points_differ(field: str, old: dict, new: dict) -> bool:
    words = lambda topic: [_key(point['text']) for point in topic.get('points') or []]
    return field == 'discussion' and words(old) != words(new)


def _key(text: str) -> str:
    return ' '.join(re.sub(r'[^\w\s]', ' ', text.casefold()).split())


def _source_differs(old: dict, new: dict) -> bool:
    """The same statement with another moment, other further moments or another exact quote. What the AI did not find changes nothing."""
    return (new.get('evidence_timestamps') is not None and set(new['evidence_timestamps']) != set(old.get('evidence_timestamps') or [])
            or new.get('evidence_timestamp') is not None and new.get('evidence_timestamp') != old.get('evidence_timestamp')
            or new.get('quote') is not None and new.get('quote') != old.get('quote'))


def _point_moments_differ(old: dict, new: dict) -> bool:
    """The points of a discussion topic keep their words, and one of them has another moment."""
    return any(b.get('evidence_timestamp') is not None and b['evidence_timestamp'] != a.get('evidence_timestamp')
               for a, b in zip(old.get('points') or [], new.get('points') or []))


def _same_evidence(old: dict, new: dict) -> bool:
    return ((old['text'], old.get('evidence_timestamp'), old.get('quote')) == (new['text'], new.get('evidence_timestamp'), new.get('quote'))
            and (new.get('evidence_timestamps') is None or set(new['evidence_timestamps']) == set(old.get('evidence_timestamps') or [])))


def _task_details_differ(old: dict, new: dict) -> bool:
    # A detail the AI did not find is no reason to replace one that a person entered.
    return any(new.get(name) is not None and new.get(name) != old.get(name) for name in TASK_DETAILS)


def _explanation_differs(field: str, old: dict, new: dict) -> bool:
    """A new reason of a decision or context of a question. One that the AI did not find never clears a saved one."""
    from meeting_assistant import NOTE_EXPLANATIONS
    name = NOTE_EXPLANATIONS.get(field)
    return bool(name) and new.get(name) is not None and new.get(name) != old.get(name)


def _change(field, kind, old_index, new_index, old, new):
    return dict(id=f'{field}:{kind}:{"-" if old_index is None else old_index}:{"-" if new_index is None else new_index}',
                field=field, kind=kind, current_index=old_index, proposed_index=new_index, current=old, proposed=new)


def changes(current: dict | None, proposed: dict) -> list[dict]:
    """Reviewable changes, including an atomic replacement for a revised multi-paragraph overview."""
    from meeting_assistant import NOTE_CONTEXT
    result = []
    for field in FIELDS:
        old, new = (current or {}).get(field, []), proposed.get(field, [])
        # A condensed overview is one edit. Applying a new version must not append its paragraphs
        # to older checked ones that express the same conclusions in a different order.
        if field == 'summary' and old and new and max(len(old), len(new)) > 1:
            if len(old) == len(new) and all(_key(a['text']) == _key(b['text']) for a, b in zip(old, new)):
                # The same overview: each paragraph with another proof is a choice of its own.
                result.extend(_change(field, 'source', i, i, a, b) for i, (a, b) in enumerate(zip(old, new)) if _source_differs(a, b))
                continue
            result.append(_change(field, 'replace', None, None,
                                  dict(text='\n\n'.join(item['text'] for item in old),
                                       review='verified' if any(item.get('review') == 'verified' for item in old) else 'ai'),
                                  dict(text='\n\n'.join(item['text'] for item in new))))
            continue
        old_left, new_left = list(range(len(old))), list(range(len(new)))
        for j in list(new_left):
            match = next((i for i in old_left if _key(_text(field, old[i])) == _key(_text(field, new[j]))), None)
            if match is None:
                continue
            old_left.remove(match)
            new_left.remove(j)
            if (field == 'tasks' and _task_details_differ(old[match], new[j]) or _explanation_differs(field, old[match], new[j])
                    or any(key in new[j] and new[j][key] != old[match].get(key)
                           for key in NOTE_CONTEXT.get(field, ()))
                    or _points_differ(field, old[match], new[j])):
                result.append(_change(field, 'changed', match, j, old[match], new[j]))
            elif _source_differs(old[match], new[j]) or field == 'discussion' and _point_moments_differ(old[match], new[j]):
                # The words stay; the moment or the quote that proves them is new. A person sees it and chooses.
                result.append(_change(field, 'source', match, j, old[match], new[j]))
        pairs = sorted(((difflib.SequenceMatcher(None, _key(_text(field, old[i])), _key(_text(field, new[j]))).ratio(), i, j)
                        for i in old_left for j in new_left), reverse=True)
        for ratio, i, j in pairs:
            if ratio < SIMILAR:
                break
            if i in old_left and j in new_left:
                old_left.remove(i)
                new_left.remove(j)
                result.append(_change(field, 'changed', i, j, old[i], new[j]))
        # A reworded statement of the same moment is the same statement: it is changed, not added next to the old one.
        # Without this, accepting the additions and not the removals kept two versions of one thought.
        pairs = sorted(((difflib.SequenceMatcher(None, _key(_text(field, old[i])), _key(_text(field, new[j]))).ratio(), i, j)
                        for i in old_left for j in new_left if _near(old[i], new[j])), reverse=True)
        for ratio, i, j in pairs:
            if ratio < SAME_MOMENT:
                break
            if i in old_left and j in new_left:
                old_left.remove(i)
                new_left.remove(j)
                result.append(_change(field, 'changed', i, j, old[i], new[j]))
        result.extend(_change(field, 'added', None, j, None, new[j]) for j in new_left)
        result.extend(_change(field, 'removed', i, None, old[i], None) for i in old_left)
    return result


def apply(current: dict | None, proposed: dict, accepted) -> dict:
    """Saved notes plus the accepted changes. Task status stays; changed statements need a new check."""
    from meeting_assistant import NOTE_CONTEXT
    available = {change['id']: change for change in changes(current, proposed)}
    unknown = set(accepted) - set(available)
    if unknown:
        raise ValueError('These notes changed. Reload the meeting and review the new notes again.')
    result = copy.deepcopy(current or {field: [] for field in FIELDS})
    removed = {field: [] for field in FIELDS}
    for change in available.values():
        if change['id'] not in accepted:
            continue
        field, new = change['field'], copy.deepcopy(change['proposed'])
        if change['kind'] == 'replace':
            saved = result[field]
            result[field] = [copy.deepcopy(next((item for item in saved if _same_evidence(item, row)), dict(row, review='ai'))) for row in proposed[field]]
        elif change['kind'] == 'added':
            result.setdefault(field, []).append(new if field == 'discussion' else dict(new, review='ai'))
        elif change['kind'] == 'removed':
            removed[field].append(change['current_index'])
        elif change['kind'] == 'source':
            item = result[field][change['current_index']]
            if field == 'discussion':
                for point, fresh in zip(item['points'], new['points']):
                    if fresh.get('evidence_timestamp') is not None and fresh['evidence_timestamp'] != point.get('evidence_timestamp'):
                        point.update(evidence_timestamp=fresh['evidence_timestamp'], review='ai')
                continue
            if new.get('evidence_timestamps') is not None:
                item['evidence_timestamps'] = new['evidence_timestamps']
            item.update(evidence_timestamp=new.get('evidence_timestamp', item.get('evidence_timestamp')), quote=new.get('quote', item.get('quote')))
            item['review'] = 'ai'
        else:
            item = result[field][change['current_index']]
            if field == 'discussion':
                # A new run replaces the points of a topic as a whole, after the person chose it. A point that is the same
                # in words and moment keeps its check.
                checked = {(p['text'], p.get('evidence_timestamp')): p.get('review', 'ai') for p in item['points']}
                item.update(topic=new['topic'], points=[dict(p, review=checked.get((p['text'], p.get('evidence_timestamp')), 'ai')) for p in new['points']])
                continue
            # The quote proves the statement: a new statement takes its own quote, or none. The old quote proved the old words.
            item['quote'] = new.get('quote')
            # The further moments proved the old words too.
            item.pop('evidence_timestamps', None)
            if new.get('evidence_timestamps') is not None:
                item['evidence_timestamps'] = new['evidence_timestamps']
            if field == 'tasks':
                item.update(task=new['task'], evidence_timestamp=new['evidence_timestamp'],
                            **{name: new[name] for name in TASK_DETAILS if new.get(name) is not None})
            else:
                from meeting_assistant import NOTE_EXPLANATIONS
                item.update(text=new['text'], evidence_timestamp=new['evidence_timestamp'])
                for key in NOTE_CONTEXT.get(field, ()):
                    if key in new:
                        item[key] = new[key]
                name = NOTE_EXPLANATIONS.get(field)
                if name and new.get(name) is not None:
                    item[name] = new[name]
            item['review'] = 'ai'
    # Indices refer to the saved notes, so remove from the end after all replacements.
    for field, indices in removed.items():
        for index in sorted(indices, reverse=True):
            del result[field][index]
    return result


def name_speakers(minutes, renames):
    """The notes with each named speaker label (SPEAKER_00) replaced by the name, without AI.

    Only the written fields change: statement text, task text, owner and the explaining text (details, reason,
    context). Quotes keep the words that were said.
    Returns a new dict, or None when nothing changed.
    """
    import copy
    import re
    labels = {old: new for old, new in (renames or {}).items() if isinstance(old, str) and re.fullmatch(r'SPEAKER[ _-]?\d+', old.strip(), re.I) and new}
    if not isinstance(minutes, dict) or not labels:
        return None
    pattern = re.compile(r'(?<![\w])(' + '|'.join(re.escape(old) for old in sorted(labels, key=len, reverse=True)) + r')(?![\w])')
    result, changed = copy.deepcopy(minutes), False
    topics = [topic for topic in result.get('discussion') or [] if isinstance(topic, dict)]
    points = [point for topic in topics for point in topic.get('points') or [] if isinstance(point, dict)]
    for rows in [result.get(field) for field in FIELDS if field != 'discussion'] + [topics, points]:
        for entry in rows or []:
            if not isinstance(entry, dict):
                continue
            for key in ('text', 'task', 'owner', 'person', 'details', 'rationale', 'context', 'topic'):
                value = entry.get(key)
                if isinstance(value, str) and pattern.search(value):
                    entry[key] = pattern.sub(lambda m: labels[m.group(1)], value)
                    changed = True
    return result if changed else None
