"""Approval of an Ask Atlanta conversation (2026-12-20, Ask Atlanta PR 4).

The exception to "each AI request needs its own preview": the person approves a conversation once, for its context and
for one provider, endpoint and model. Follow-up questions may then retrieve more passages inside that approval. A new
approval is needed when the context reads more (other meetings, other kinds of passages, related discussions), when the
provider, endpoint or model changes, when new meetings appear beyond the approved collection, and after a restart of the
app (approvals live in memory only). Every other AI workflow keeps its own preview rules.
"""
from __future__ import annotations

import secrets
import threading
import time

from .work_graph import digest
from .work_items import WorkItemConflict

KIND_LABELS = dict(transcript='transcript passages', draft='live transcript passages', decision='decisions', task='tasks', summary='notes',
                   next_step='next steps', question='questions', observation='private observations of the notes', marker='markers', selection='the selected text')
EXCLUDED = ['Gmail, Google Chat and GitHub', 'private team analysis and private 1:1 preparation']
ALL_KINDS = frozenset(KIND_LABELS) - {'selection'}
LIFETIME = 12 * 3600


class ApprovalNeeded(WorkItemConflict):
    """The request needs a new preview and approval; the page asks again."""


class AskApprovals:
    def __init__(self, service):
        self.service = service
        self.lock = threading.Lock()
        self.session = secrets.token_hex(16)
        self.approved = {}

    def target(self) -> dict:
        target = self.service.repo_reports.target()
        return dict(provider=target['provider'], model=target['local_ai_model'], endpoint=target['local_ai_base_url'])

    def breadth(self, resolved) -> dict:
        """What a context may read: the meetings, the kinds of passages and the person, as plain sets."""
        meetings = resolved['meeting_ids']
        if meetings is None:
            if resolved['kind'] == 'project' and not resolved['related']:
                own, parts, items = self.service.project_evidence(resolved['project_id'])
                with self.service.items.lock:
                    meetings = own | set(parts) | {l['meeting_id'] for k in items if k in self.service.items.items for l in self.service.items.items[k]['links']}
            else:
                meetings = {m['id'] for m in self.service.library.list()}
        kinds = {'selection'} if resolved['kind'] == 'selection' else set(resolved['kinds'] or ALL_KINDS)
        if resolved['person']:
            kinds -= {'observation'}
        return dict(meetings=set(meetings), kinds=kinds, person=resolved.get('person_id'))

    def preview(self, question, scope) -> dict:
        from . import retrieval
        resolved, results, whole = self.service.evidence(question, scope)
        breadth = self.breadth(resolved)
        current = [r for r in results if not (r['kind'] == 'decision' and r.get('status') == 'superseded')]
        loader = lambda key: self.service.transcript_rows(key)
        picked = retrieval.select_whole(current, loader) if whole else retrieval.select(current, loader)
        target = self.target()
        token = digest(dict(session=self.session, nonce=secrets.token_hex(8), target=target, scope=scope))
        with self.lock:
            self.approved = {k: v for k, v in self.approved.items() if time.time() - v['at'] < LIFETIME}
            self.approved[token] = dict(target=target, breadth=breadth, at=time.time(), label=resolved['label'], kind=resolved['kind'], scope=scope)
        excluded = list(EXCLUDED) + (["what others said around the person's turns"] if resolved['person'] else []) + (['private observations of the notes'] if 'observation' not in breadth['kinds'] else [])
        return dict(approval=token, target=target, scope=dict(kind=resolved['kind'], label=resolved['label']),
                    included=sorted({KIND_LABELS[k] for k in breadth['kinds'] if k in KIND_LABELS}), excluded=excluded,
                    meetings=len(breadth['meetings']), passages=len(current), sent_passages=len(picked['sources']),
                    characters=picked['coverage']['characters'] + 1800,
                    note='Follow-up questions in this conversation may send other passages from the same context, to the same model, without asking again.')

    def check(self, token, resolved, used_meetings) -> None:
        """Refuse a request that reads more than its approval allows."""
        with self.lock:
            entry = self.approved.get(token) if isinstance(token, str) else None
        if not entry or time.time() - entry['at'] >= LIFETIME:
            raise ApprovalNeeded('Approve what this conversation sends before Atlanta asks the AI.')
        if entry['target'] != self.target():
            raise ApprovalNeeded('The AI provider, endpoint or model changed. Approve the conversation again.')
        breadth = self.breadth(resolved)
        if not breadth['kinds'] <= entry['breadth']['kinds'] or (entry['breadth']['person'] and breadth['person'] != entry['breadth']['person']):
            raise ApprovalNeeded('This question reads more than the approved context. Approve it again.')
        new = set(used_meetings) - entry['breadth']['meetings']
        same = resolved['kind'] == entry['kind'] and resolved['kind'] in ('all', 'project', 'series', 'range', 'person')
        if new and same:
            raise ApprovalNeeded('New meetings are part of the answer since the approval. Approve it again.')
        if new or not breadth['meetings'] <= entry['breadth']['meetings'] and not same:
            raise ApprovalNeeded('This question reads meetings outside the approved collection. Approve it again.')
