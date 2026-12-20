"""Saved Ask Atlanta chats (2026-12-20, Ask Atlanta PR 8).

Chats stay on this Mac in ask-chats.json of the library. They never reach search, exports or the context of another chat:
nothing reads this file except the chat history of the panel. A temporary chat is never saved. Each answer keeps a digest
of its evidence; when a meeting changes later, the reopened chat marks the answers whose evidence is no longer the same.
"""
from __future__ import annotations

import datetime as dt
import secrets
import threading

from .live import read_json
from .storage import atomic_json
from .work_graph import digest

FILE = 'ask-chats.json'
MAX_CHATS = 300
MAX_TURNS = 60
SOURCE_FIELDS = ('kind', 'meeting_id', 'meeting_title', 'meeting_date', 'timestamp', 'start', 'end', 'first', 'last', 'field', 'ref', 'item_id', 'status', 'speaker', 'window')


def _now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')


def _text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) else ''


class AskHistory:
    def __init__(self, service):
        self.service = service
        self.lock = threading.Lock()

    @property
    def path(self):
        return self.service.library.root / FILE

    def _read(self) -> list[dict]:
        rows = read_json(self.path, [])
        return [r for r in rows if isinstance(r, dict) and isinstance(r.get('id'), str)] if isinstance(rows, list) else []

    def list(self) -> list[dict]:
        with self.lock:
            rows = self._read()
        return sorted((dict(id=r['id'], title=r.get('title', ''), scope_label=r.get('scope_label', ''), updated=r.get('updated'), turns=len(r.get('turns', [])))
                       for r in rows), key=lambda r: r['updated'] or '', reverse=True)

    def _evidence(self, source) -> str | None:
        """The current words behind one source, or None when they are gone."""
        try:
            if source.get('item_id'):
                item = self.service.items.items.get(source['item_id'])
                return None if not item else item['text'] + '|' + str(item.get('status'))
            key = source.get('meeting_id')
            if not key:
                return source.get('text', '')
            if source.get('window') and source.get('first') is not None:
                rows = self.service.transcript_rows(key)[source['first']:source['last'] + 1]
                return '\n'.join(r.get('text') or '' for r in rows)
            if source.get('field') is not None and source.get('ref') is not None:
                minutes = self.service._minutes(key) or {}
                rows = minutes.get(source['field']) or []
                entry = rows[source['ref']] if isinstance(rows, list) and 0 <= source['ref'] < len(rows) else None
                return None if not isinstance(entry, dict) else str(entry.get('text') or entry.get('task') or '')
        except (OSError, ValueError, KeyError, TypeError, IndexError):
            return None
        return source.get('text', '')

    def _compact(self, source) -> dict:
        row = {k: source.get(k) for k in SOURCE_FIELDS if source.get(k) is not None}
        row['text'] = _text(source.get('text'), 1500)
        row['evidence'] = digest(self._evidence(source))
        return row

    def save(self, body) -> dict:
        """Create or update one chat. The page sends the turns it shows; the server keeps their evidence digests."""
        if not isinstance(body, dict) or not isinstance(body.get('turns'), list) or not 1 <= len(body['turns']) <= MAX_TURNS:
            raise ValueError('Invalid chat')
        if not isinstance(body.get('scope'), dict):
            raise ValueError('Invalid chat context')
        with self.lock:
            rows = self._read()
            key = body.get('id')
            old = next((r for r in rows if r['id'] == key), None) if isinstance(key, str) else None
            turns = []
            for turn in body['turns']:
                if not isinstance(turn, dict) or not _text(turn.get('question'), 500):
                    raise ValueError('Invalid chat turn')
                result = turn.get('result') if isinstance(turn.get('result'), dict) else {}
                ai = result.get('ai') if isinstance(result.get('ai'), dict) else None
                sources = result.get('sources') if isinstance(result.get('sources'), list) else []
                kept = old and next((t for t in old.get('turns', []) if t.get('question') == turn['question'] and t.get('at') == turn.get('at')), None)
                turns.append(dict(question=_text(turn['question'], 500), at=turn.get('at') if isinstance(turn.get('at'), str) else _now(), note=_text(turn.get('note'), 500),
                                  result=dict(ai=dict(found=bool(ai.get('found')), answer=_text(ai.get('answer'), 6000), cited=[n for n in ai.get('cited', []) if type(n) is int][:40],
                                                      claims=[dict(text=_text(c.get('text'), 600), kind=c.get('kind'), sources=[n for n in c.get('sources', []) if type(n) is int][:20])
                                                              for c in (ai.get('claims') or []) if isinstance(c, dict)][:20]) if ai else None,
                                              sources=kept['result']['sources'] if kept else [self._compact(s) for s in sources[:80] if isinstance(s, dict)],
                                              coverage=result.get('coverage') if isinstance(result.get('coverage'), dict) else None)))
            title = _text(body.get('title'), 120) or (old or {}).get('title') or turns[0]['question'][:80]
            chat = dict(id=old['id'] if old else secrets.token_hex(8), title=title, scope=body['scope'], scope_label=_text(body.get('scope_label'), 200),
                        created=(old or {}).get('created') or _now(), updated=_now(), turns=turns)
            rows = [r for r in rows if r['id'] != chat['id']] + [chat]
            rows = sorted(rows, key=lambda r: r.get('updated') or '')[-MAX_CHATS:]
            atomic_json(self.path, rows)
            return dict(id=chat['id'], title=chat['title'])

    def get(self, key) -> dict:
        with self.lock:
            chat = next((r for r in self._read() if r['id'] == key), None)
        if not chat:
            raise ValueError('This chat no longer exists')
        for turn in chat.get('turns', []):
            turn['evidence_changed'] = any(digest(self._evidence(s)) != s.get('evidence') for s in (turn.get('result') or {}).get('sources', []))
        return chat

    def rename(self, key, title) -> dict:
        title = _text(title, 120)
        if not title:
            raise ValueError('Write a title')
        with self.lock:
            rows = self._read()
            chat = next((r for r in rows if r['id'] == key), None)
            if not chat:
                raise ValueError('This chat no longer exists')
            chat['title'] = title
            atomic_json(self.path, rows)
        return dict(id=key, title=title)

    def delete(self, key) -> dict:
        with self.lock:
            rows = self._read()
            atomic_json(self.path, [r for r in rows if r['id'] != key])
        return dict(deleted=key)
