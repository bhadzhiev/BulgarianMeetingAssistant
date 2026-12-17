"""When are two lines of the notes one statement? (2026-12-17)

People often say the same words about different work. A line may disappear as a duplicate only when nothing that matters
differs: the person, the topic and the deadline. Without a person, the moment tells two lines apart.
"""
from __future__ import annotations


def _plain(value) -> str:
    return ' '.join(value.split()).casefold() if isinstance(value, str) else ''


def identity(text, person=None, topic=None, due=None, stamp=None) -> tuple:
    who = _plain(person)
    return _plain(text), who, _plain(topic), _plain(due), None if who else stamp
