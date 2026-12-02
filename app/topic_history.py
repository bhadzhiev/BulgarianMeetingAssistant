"""Earlier on this topic: what earlier meetings said about a discussion topic, from saved notes only.

A light first step of topic memory (2026-12-02): no topic registry, no new store and no AI request.
Two topic names match when they share a rare name (a product, system or place: a word in Latin script,
or a capitalized word after the first) or when the whole names are almost the same. Whole-name
similarity alone was too loose on short Bulgarian names: on a real library, common words such as
"ограничения" or "интеграция" matched unrelated topics, and names such as "PaperCut" or "Icinga" are
what a person means by "this topic". A name in more than 5 topics and more than 5% of all topic names
(for example "SAP", in 10 of 81) is too broad to count. A meeting with a project sees only the earlier meetings of the same project;
a meeting without a project sees all earlier meetings.
"""
from __future__ import annotations

from collections import Counter
import json
import re

from . import items

LIMIT = 3
POINTS = 3
CLOSE = 0.75
STOP = {'the', 'and', 'for', 'with', 'from', 'into', 'about'}


def names(topic: str) -> set[str]:
    """The stems of the names in a topic: words in Latin script, and capitalized words after the first."""
    out = set()
    for index, word in enumerate(re.findall(r'\w[\w-]*', topic)):
        if len(word) < 3 or word.isdigit() or word.casefold() in STOP:
            continue
        if re.search(r'[A-Za-z]', word) or (index > 0 and word[0].isupper()):
            out.add(word.casefold()[:5])
    return out


def score(topic: str, other: str, frequency: Counter, rare: int) -> float:
    shared = [stem for stem in names(topic) & names(other) if frequency[stem] <= rare]
    if shared:
        return sum(1 / frequency[stem] for stem in shared)
    close = items.similarity(topic, other)
    return close if close >= CLOSE else 0.0


def earlier(service, meeting_id, topic, limit=LIMIT) -> dict:
    if not isinstance(meeting_id, str) or not re.fullmatch(r'[a-f0-9]{32}', meeting_id):
        raise ValueError('Choose a meeting')
    if not isinstance(topic, str) or not topic.strip() or len(topic) > 200:
        raise ValueError('Choose a discussion topic')
    current = service.library.get(meeting_id)
    start = current.get('started_at') or current['created']
    project = current.get('project_id')
    library = []
    for meeting in service.library.list():
        try:
            minutes = json.loads((service.library.directory(meeting['id']) / 'minutes.json').read_text(encoding='utf-8'))
        except (OSError, ValueError):
            continue
        topics = [row for row in (minutes.get('discussion') or [] if isinstance(minutes, dict) else [])
                  if isinstance(row, dict) and isinstance(row.get('topic'), str)]
        library.append((meeting, topics))
    frequency = Counter(stem for _, topics in library for row in topics for stem in names(row['topic']))
    rare = max(5, round(sum(len(topics) for _, topics in library) * 0.05))
    rows = []
    for meeting, topics in library:
        when = meeting.get('started_at') or meeting['created']
        if meeting['id'] == meeting_id or when >= start or (project and meeting.get('project_id') != project):
            continue
        best = max(((score(topic, row['topic'], frequency, rare), row) for row in topics), key=lambda pair: pair[0], default=(0, None))
        if best[0] <= 0:
            continue
        points = [dict(text=p.get('text'), evidence_timestamp=p.get('evidence_timestamp'))
                  for p in best[1].get('points') or [] if isinstance(p, dict) and isinstance(p.get('text'), str)]
        rows.append(dict(meeting_id=meeting['id'], title=meeting.get('title'), date=when, topic=best[1]['topic'],
                         points=points[:POINTS], more=max(0, len(points) - POINTS)))
    rows.sort(key=lambda row: row['date'], reverse=True)
    return dict(scope='project' if project else 'all', meetings=rows[:limit], more=max(0, len(rows) - limit))
