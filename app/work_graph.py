"""Local, evidence-backed proposals. No connector or AI/network calls live here."""
import copy
import datetime as dt
import hashlib
import re
import math
import uuid

from .work_items import COLLECTIONS, WorkItemConflict, canonical

KINDS = {'task': 'open', 'decision': 'proposed', 'question': 'open'}
RELATIONS = {'same_as', 'derives_from', 'implements', 'supersedes', 'supports', 'blocks'}


def digest(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def text(value, name, limit=1000):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValueError(f'Invalid {name}')
    return value.strip()


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def proposal_fields(fields, quote):
    if not isinstance(fields, dict) or set(fields) - {'owner', 'deadline', 'due_date'}:
        raise ValueError('Invalid proposed task fields')
    clean = {}
    for name, value in fields.items():
        if value is None:
            continue
        value = text(value, name, 160)
        if value.casefold() not in quote.casefold():
            raise ValueError('Owner and deadline fields must occur in the evidence quote')
        if name == 'due_date' and dt.date.fromisoformat(value).isoformat() != value:
            raise ValueError('Proposed due dates must be explicit ISO dates in the quote')
        clean[name] = value
    return clean


def validate_graph(graph, items=None):
    """Validate portable graph records before any database mutation."""
    for collection in COLLECTIONS:
        records = graph.get(collection, {})
        if not isinstance(records, dict):
            raise ValueError('Invalid work graph collection')
        for key, record in records.items():
            if not isinstance(record, dict) or record.get('id') != key:
                raise ValueError('Invalid work graph record')
    sources, revisions, evidence = (graph[name] for name in ('sources', 'source_revisions', 'source_evidence'))
    for source in sources.values():
        identity = {key: source.get(key) for key in ('provider', 'account', 'external_id')}
        for key, value in identity.items():
            text(value, key)
        if source['id'] != digest(identity) or type(source.get('available')) is not bool:
            raise ValueError('Invalid source identity')
        revision = revisions.get(source.get('current_revision'))
        if not revision or revision.get('source_id') != source['id']:
            raise ValueError('Missing current source revision')
    for revision in revisions.values():
        body = {key: revision.get(key) for key in ('source_id', 'external_revision', 'text')}
        text(body['external_revision'], 'source revision')
        text(body['text'], 'source content', 1_000_000)
        if revision['id'] != digest(body) or revision['source_id'] not in sources:
            raise ValueError('Invalid immutable source revision')
    for entry in evidence.values():
        body = {key: entry.get(key) for key in ('source_id', 'source_revision', 'quote', 'locator')}
        revision = revisions.get(entry.get('source_revision'))
        if (entry['id'] != digest(body) or not revision or entry.get('source_id') != revision['source_id']
                or not isinstance(entry.get('quote'), str) or not entry['quote'] or entry['quote'] not in revision['text']
                or not isinstance(entry.get('locator'), dict)):
            raise ValueError('Evidence must quote a pinned source revision')
    for link in graph.get('conversation_links', {}).values():
        revision = revisions.get(link.get('source_revision'))
        ids = link.get('project_ids')
        if (not revision or revision['source_id'] != link.get('source_id')
                or type(link.get('revision')) is not int or link['revision'] < 1
                or not isinstance(ids, list) or len(ids)>50
                or any(not isinstance(key,str) or not re.fullmatch(r'[a-f0-9]{12}',key) for key in ids)
                or len(set(ids))!=len(ids)
                or link.get('kind') not in {'excerpt','notes','gmail','google_chat'}):
            raise ValueError('Invalid conversation attachment')
        text(link.get('title'), 'conversation title', 500)
        if not isinstance(link.get('date'),str) or dt.datetime.fromisoformat(link['date'].replace('Z','+00:00')).tzinfo is None:
            raise ValueError('Conversation dates need a timezone')
        if sources[link['source_id']]['provider'] != ('meeting' if link['kind'] in ('excerpt','notes') else link['kind']):
            raise ValueError('Conversation source kind does not match')
        locator = link.get('locator')
        if not isinstance(locator,dict):raise ValueError('Invalid conversation locator')
        if link['kind']=='excerpt':
            if (not re.fullmatch(r'[a-f0-9]{32}',locator.get('meeting_id',''))
                    or type(locator.get('first')) is not int or type(locator.get('last')) is not int
                    or not 0<=locator['first']<=locator['last']
                    or not isinstance(locator.get('transcript_revision'),str) or not re.fullmatch(r'[a-f0-9]{64}',locator['transcript_revision'])
                    or any(type(locator.get(key)) not in (int,float) or not math.isfinite(locator[key]) for key in ('start','end'))
                    or not 0<=locator['start']<=locator['end']):
                raise ValueError('Invalid transcript excerpt locator')
        # A passage of the saved notes (2026-12-20): its lines, the notes version and the moment of its first line.
        if link['kind']=='notes':
            lines=locator.get('notes')
            if (not re.fullmatch(r'[a-f0-9]{32}',locator.get('meeting_id',''))
                    or not isinstance(locator.get('minutes_revision'),str) or not re.fullmatch(r'[a-f0-9]{64}',locator['minutes_revision'])
                    or not isinstance(lines,list) or not 1<=len(lines)<=50
                    or any(not isinstance(l,dict) or not isinstance(l.get('field'),str) or type(l.get('index')) is not int or l['index']<0 for l in lines)
                    or locator.get('evidence_timestamp') is not None and not (isinstance(locator['evidence_timestamp'],str) and re.fullmatch(r'\d{2}:\d{2}:\d{2}',locator['evidence_timestamp']))
                    or not isinstance(locator.get('lines_digest'),str) or not re.fullmatch(r'[a-f0-9]{64}',locator['lines_digest'])):
                raise ValueError('Invalid notes passage locator')
    for proposal in graph['proposals'].values():
        if (proposal.get('kind') not in KINDS or proposal.get('evidence_id') not in evidence
                or proposal.get('state') not in {'pending', 'accepted', 'linked', 'dismissed', 'stale'}
                or type(proposal.get('revision')) is not int or proposal['revision'] < 1):
            raise ValueError('Invalid proposal')
        text(proposal.get('text'), 'proposal text')
        if proposal.get('fields'):
            if proposal['kind'] != 'task':
                raise ValueError('Only task proposals have owner/date fields')
            proposal_fields(proposal['fields'], evidence[proposal['evidence_id']]['quote'])
        if proposal.get('snoozed_until'):
            if dt.date.fromisoformat(proposal['snoozed_until']).isoformat() != proposal['snoozed_until']:
                raise ValueError('Invalid proposal snooze date')
    for edge in graph['relationships'].values():
        if (edge.get('kind') not in RELATIONS or edge.get('from_id') == edge.get('to_id')
                or not isinstance(edge.get('from_id'), str) or not isinstance(edge.get('to_id'), str)):
            raise ValueError('Invalid work relationship')
        if items is not None and any(key not in items for key in (edge['from_id'], edge['to_id'])):
            raise ValueError('Missing relationship endpoint')
    if items is not None:
        for item in items.values():
            if any(key not in evidence for key in item.get('source_evidence', [])):
                raise ValueError('Missing WorkItem source evidence')


class WorkGraph:
    def __init__(self, registry):
        self.registry = registry

    def _write(self, operation):
        registry = self.registry
        with registry.lock, registry.store.serialized():
            data, revision = registry.store.load()
            result = operation(data)
            revision = registry.store.save(data, revision)
            registry.data, registry.revision = data, revision
            return copy.deepcopy(result)

    def snapshot(self):
        registry = self.registry
        with registry.lock:
            return {name: copy.deepcopy(list(registry.data.get(name, {}).values())) for name in COLLECTIONS}

    @staticmethod
    def _activity(data, event, **values):
        key = uuid.uuid4().hex
        data['activity'][key] = dict(id=key, at=now(), actor='user', event=event, **values)

    def ingest(self, source, suggestions, after=None):
        """One immutable content revision + all proposals commit together, or none do.

        source/suggestions are untrusted data. Ingestion grants no AI-export permission.
        """
        identity = {key: text(source.get(key), key) for key in ('provider', 'account', 'external_id')}
        source_id = digest(identity)
        body = dict(source_id=source_id, external_revision=text(source.get('revision'), 'source revision'),
                    text=text(source.get('text'), 'source content', 1_000_000))
        revision_id = digest(body)
        if not isinstance(suggestions, list) or len(suggestions) > 100:
            raise ValueError('At most 100 proposals per revision')
        def apply(data):
            for old in data['source_revisions'].values():
                if old['source_id'] == source_id and old['external_revision'] == body['external_revision'] and old['id'] != revision_id:
                    raise WorkItemConflict('This source revision already has different content.')
            previous = data['sources'].get(source_id)
            if previous and previous['current_revision'] != revision_id and revision_id in data['source_revisions']:
                raise WorkItemConflict('An older source revision cannot replace the current one.')
            data['source_revisions'][revision_id] = dict(body, id=revision_id)
            # Consent stays explicit even if the same account is used for Calendar.
            same = previous and previous['current_revision'] == revision_id
            data['sources'][source_id] = dict(identity, id=source_id, current_revision=revision_id,
                available=True, ai_export_allowed=bool(same and previous.get('ai_export_allowed')))
            if same and previous.get('ai_consent'):
                data['sources'][source_id]['ai_consent'] = previous['ai_consent']
            for proposal in data['proposals'].values():
                ev = data['source_evidence'][proposal['evidence_id']]
                if proposal['state'] == 'pending' and ev['source_id'] == source_id and ev['source_revision'] != revision_id:
                    proposal.update(state='stale', revision=proposal['revision'] + 1)
            ids = []
            for suggestion in suggestions:
                if not isinstance(suggestion, dict) or suggestion.get('kind') not in KINDS:
                    raise ValueError('Invalid suggestion kind')
                quote = text(suggestion.get('quote'), 'evidence quote', 10000)
                locator = suggestion.get('locator', {})
                if quote not in body['text'] or not isinstance(locator, dict):
                    raise ValueError('Evidence must occur in the saved source content')
                ev = dict(source_id=source_id, source_revision=revision_id, quote=quote, locator=locator)
                ev_id = digest(ev)
                data['source_evidence'][ev_id] = dict(ev, id=ev_id)
                content = text(suggestion.get('text'), 'proposal text')
                fields = proposal_fields(suggestion.get('fields', {}), quote)
                if fields and suggestion['kind'] != 'task':
                    raise ValueError('Only task proposals have owner/date fields')
                proposal_identity = dict(evidence_id=ev_id, kind=suggestion['kind'], text=content)
                if fields:
                    proposal_identity['fields'] = fields
                key = digest(proposal_identity)
                if key not in data['proposals']:
                    data['proposals'][key] = dict(id=key, kind=suggestion['kind'], text=content, evidence_id=ev_id,
                        state='pending', revision=1, snoozed_until=None, created=now(), fields=fields)
                    if suggestion.get('origin') in {'gmail_ai','repo_ai'}:
                        data['proposals'][key]['origin'] = suggestion['origin']
                ids.append(key)
            result = dict(source_id=source_id, source_revision=revision_id, proposals=ids)
            if after:
                after(data, result)
            return result
        return self._write(apply)

    def ai_consent(self, source_id, source_revision, consent):
        def apply(data):
            source = data['sources'].get(source_id)
            if not source or source['current_revision'] != source_revision or not source['available']:
                raise WorkItemConflict('The source changed. Reopen the message before approving AI access.')
            source['ai_export_allowed'] = consent is not None
            if consent is None:
                source.pop('ai_consent', None)
            else:
                source['ai_consent'] = consent
            self._activity(data, 'source_ai_consent', source_id=source_id, allowed=consent is not None)
            return source
        return self._write(apply)

    def availability(self, source_id, source_revision, available):
        if type(available) is not bool:
            raise ValueError('Availability must be true or false')
        def apply(data):
            source = data['sources'].get(source_id)
            if not source or source['current_revision'] != source_revision:
                raise WorkItemConflict('The source changed. Reload before changing availability.')
            source['available'] = available
            if not available:
                source['ai_export_allowed'] = False
                source.pop('ai_consent', None)
            self._activity(data, 'source_availability', source_id=source_id, available=available)
            return source
        return self._write(apply)

    def review(self, key, revision, action, *, target_id=None, target_revision=None, snoozed_until=None, edited_text=None):
        def apply(data):
            proposal = data['proposals'].get(key)
            if not proposal or type(revision) is not int or proposal['revision'] != revision:
                raise WorkItemConflict('This proposal changed. Reload the For review list.')
            if proposal['state'] == 'stale':
                if action != 'dismiss':
                    raise WorkItemConflict('The source changed after this proposal. Open the current source, or skip the proposal.')
            elif proposal['state'] not in {'pending', 'dismissed'}:
                raise WorkItemConflict('This proposal is no longer available for review.')
            evidence = data['source_evidence'][proposal['evidence_id']]
            source = data['sources'][evidence['source_id']]
            if action in {'accept', 'link', 'restore'} and (not source['available'] or source['current_revision'] != evidence['source_revision']):
                raise WorkItemConflict('The source changed or is unavailable. Review its current revision first.')
            if action in {'accept', 'link'}:
                if proposal['state'] != 'pending':
                    raise ValueError('Restore the proposal before accepting it')
                if action == 'accept':
                    accepted_text = text(edited_text, proposal['kind'] + ' text') if edited_text is not None else proposal['text']
                    target_id_value = uuid.uuid4().hex[:16]
                    item = dict(id=target_id_value, kind=proposal['kind'], text=accepted_text, status=KINDS[proposal['kind']],
                        managed_by='work_graph', links=[], source_evidence=[], created=now(), manual=[], history=[],
                        owner=None, deadline=None, due_date=None, supersedes=[], superseded_by=None)
                    item.update(proposal.get('fields', {}))
                    data['items'][target_id_value] = item
                else:
                    item = data['items'].get(target_id)
                    if not item or type(target_revision) is not int or item.get('revision') != target_revision:
                        raise WorkItemConflict('The target item changed. Reload before linking.')
                    if item['kind'] != proposal['kind']:
                        raise ValueError('Link to an item of the same kind')
                    target_id_value = target_id
                if edited_text is not None and action=='accept':
                    item['manual'].append('text')
                    item['history'].append(dict(at=now(), event='edited_on_accept', by='user', meeting_id=None,
                                                evidence_id=evidence['id'], changes={'text': [proposal['text'], accepted_text]}))
                item.setdefault('source_evidence', [])
                if evidence['id'] not in item['source_evidence']:
                    item['source_evidence'].append(evidence['id'])
                # Link adds evidence only; it cannot overwrite a human's state or wording.
                item['history'].append(dict(at=now(), event='source_linked', by='user', changes={}, meeting_id=None,
                                            evidence_id=evidence['id']))
                proposal.update(state='accepted' if action == 'accept' else 'linked', result_id=target_id_value)
            elif action in {'dismiss', 'restore'}:
                proposal.update(state='dismissed' if action == 'dismiss' else 'pending', snoozed_until=None)
            elif action == 'snooze':
                if proposal['state'] != 'pending':
                    raise ValueError('Only pending proposals can be snoozed')
                if snoozed_until is not None:
                    if not isinstance(snoozed_until, str) or dt.date.fromisoformat(snoozed_until).isoformat() != snoozed_until:
                        raise ValueError('Snooze date must use YYYY-MM-DD')
                proposal['snoozed_until'] = snoozed_until
            else:
                raise ValueError('Unknown proposal action')
            proposal['revision'] += 1
            self._activity(data, 'proposal_' + action, proposal_id=key, result_id=proposal.get('result_id'))
            return proposal
        return self._write(apply)

    @staticmethod
    def new_question(value: str, source: dict | None = None) -> dict:
        item = dict(id=uuid.uuid4().hex[:16], kind='question', text=text(value, 'question', 10000 if source else 1000), status='open', answer=None,
            managed_by='work_graph', links=[], source_evidence=[], created=now(), manual=['text', 'status'], history=[],
            supersedes=[], superseded_by=None)
        if source:
            item['origin'] = dict(source)
        return item

    @staticmethod
    def answer_person(value, name):
        """Who gave or recorded an answer: a person of People, a name or an email address. Never invented by code."""
        if value is None:
            return None
        if not isinstance(value, dict) or not value or set(value) - {'person_id', 'name', 'email'}:
            raise ValueError(f'Invalid {name}')
        person = {}
        if value.get('person_id') is not None:
            if not isinstance(value['person_id'], str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}', value['person_id']):
                raise ValueError(f'Invalid {name}')
            person['person_id'] = value['person_id']
        if value.get('name') is not None:
            person['name'] = text(value['name'], name, 200)
        if value.get('email') is not None:
            email = text(value['email'], name, 320)
            if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email):
                raise ValueError(f'Invalid {name}')
            person['email'] = email
        if not person:
            raise ValueError(f'Invalid {name}')
        return person

    @staticmethod
    def answer_sources(value):
        """Where an answer comes from: meeting moments and links, up to ten. An answer may have none."""
        if value is None:
            return []
        if not isinstance(value, list) or len(value) > 10:
            raise ValueError('Invalid answer sources')
        sources = []
        for entry in value:
            if not isinstance(entry, dict) or entry.get('kind') not in ('meeting', 'link'):
                raise ValueError('Invalid answer source')
            if entry['kind'] == 'meeting':
                if set(entry) - {'kind', 'meeting_id', 'timestamp'} or not isinstance(entry.get('meeting_id'), str) \
                        or not re.fullmatch(r'[a-f0-9]{32}', entry['meeting_id']) or entry.get('timestamp') is not None \
                        and not (isinstance(entry['timestamp'], str) and re.fullmatch(r'\d{2}:\d{2}:\d{2}', entry['timestamp'])):
                    raise ValueError('Invalid answer source')
                source = dict(kind='meeting', meeting_id=entry['meeting_id'])
                if entry.get('timestamp'):
                    source['timestamp'] = entry['timestamp']
            else:
                if set(entry) - {'kind', 'url', 'title'} or not isinstance(entry.get('url'), str) or len(entry['url']) > 2000 \
                        or not re.fullmatch(r'https?://[^\s]+', entry['url']):
                    raise ValueError('Invalid answer source')
                source = dict(kind='link', url=entry['url'])
                if entry.get('title') is not None:
                    source['title'] = text(entry['title'], 'answer source', 200)
            if source not in sources:
                sources.append(source)
        return sources

    def question(self, value, *, item_id=None, revision=None, answer=None, source=None, answered_by=None, answer_sources=None, recorded_by=None, partial=False):
        # A question from meeting notes keeps its meeting and moment, without a meeting link: new notes never remove it.
        if source is not None and (not isinstance(source, dict) or set(source) - {'meeting_id', 'evidence_timestamp'}
                or not isinstance(source.get('meeting_id'), str) or not re.fullmatch(r'[a-f0-9]{32}', source['meeting_id'])
                or source.get('evidence_timestamp') is not None and not (isinstance(source['evidence_timestamp'], str)
                and re.fullmatch(r'\d{2}:\d{2}:\d{2}', source['evidence_timestamp']))):
            raise ValueError('Invalid question source')
        written = text(answer, 'answer', 10000) if answer is not None else None
        by, sources, recorder = self.answer_person(answered_by, 'answered by'), self.answer_sources(answer_sources), self.answer_person(recorded_by, 'recorded by')
        if not isinstance(partial, bool):
            raise ValueError('Invalid partial answer')
        fields = ('status', 'answer', 'answered_by', 'answer_sources', 'answer_partial')
        def record(item):
            # Answer versions (2026-12-19, questions PR 2): every saved answer stays, with who gave it and who recorded it.
            # An answer from before the versions becomes the first version, without a time it never had. A reopen keeps them.
            # Lifecycle (2026-12-19, questions PR 3): a partial answer keeps the question open or asked, so it stays in view.
            waiting = 'asked' if item.get('asked_to') else 'open'
            if item.get('status') == 'not_needed':
                raise ValueError('This question is not needed. Open it again before you answer it.')
            if written is None:
                if item.get('status') == 'answered':
                    reopened.append(item['id'])
                item.update(status=waiting, answer=None, answered_by=None, answer_sources=[], answer_partial=False)
                return
            versions = item.setdefault('answers', [])
            if not versions and item.get('answer'):
                versions.append(dict(answer=item['answer'], answered_by=item.get('answered_by'), sources=item.get('answer_sources') or [],
                                     recorded_by=None, at=None, earlier=True))
            if not partial and item.get('status') != 'answered':
                answered_now.append(item['id'])
            item.update(status=waiting if partial else 'answered', answer=written, answered_by=by, answer_sources=sources, answered_at=now(),
                        answer_recorded_by=recorder, answer_partial=partial)
            last = versions[-1] if versions else None
            if not last or (last.get('answer'), last.get('answered_by'), last.get('sources'), bool(last.get('partial'))) != (written, by, sources, partial):
                versions.append(dict(answer=written, answered_by=by, sources=sources, recorded_by=recorder, at=item['answered_at'], **({'partial': True} if partial else {})))
        reopened, answered_now = [], []
        def apply(data):
            if item_id:
                item = data['items'].get(item_id)
                if not item or item['kind'] != 'question' or type(revision) is not int or revision != item.get('revision'):
                    raise WorkItemConflict('This question changed. Reload My Work.')
                before = {name: item.get(name) for name in fields}
                record(item)
                # An answer ends the block of each item it held; a reopen starts it again. The task state never changes.
                for key in answered_now:
                    self._block_event(data, key, 'question_answered')
                for key in reopened:
                    self._block_event(data, key, 'question_reopened')
                item.setdefault('manual', []).extend(name for name in ('status', 'answer') if name not in item['manual'])
            else:
                item = self.new_question(value, source)
                key = item['id']
                if written is not None:
                    record(item)
                data['items'][key] = item
            changes = {name: [before[name], item.get(name)] for name in before if before[name] != item.get(name) and (before[name] or item.get(name))} if item_id else {}
            item['history'].append(dict(at=now(), event='question_updated' if item_id else 'created', by='user', changes=changes, meeting_id=None))
            self._activity(data, 'question_changed', item_id=item['id'], status=item['status'])
            return item
        return self._write(apply)

    def question_meta(self, item_id, revision, changes):
        """The lifecycle of a question (2026-12-19, questions PR 3): Open, Asked (to a person, a name or an email),
        Not needed (with a reason), who raised it and when it is due. Answered comes only with an answer."""
        if not isinstance(changes, dict) or not changes or set(changes) - {'state', 'asked_to', 'raised_by', 'due_date', 'reason', 'dismiss_answers'}:
            raise ValueError('Invalid question changes')
        state = changes.get('state')
        if state is not None and state not in ('open', 'asked', 'not_needed'):
            raise ValueError('Invalid question state')
        asked_to = self.answer_person(changes['asked_to'], 'asked to') if 'asked_to' in changes else ...
        raised_by = self.answer_person(changes['raised_by'], 'raised by') if 'raised_by' in changes else ...
        due = changes.get('due_date', ...)
        if due is not ... and due is not None:
            if not isinstance(due, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', due):
                raise ValueError('Invalid due date')
            dt.date.fromisoformat(due)
        reason = text(changes['reason'], 'reason', 500) if changes.get('reason') is not None else None
        dismiss = changes.get('dismiss_answers', [])
        if not isinstance(dismiss, list) or len(dismiss) > 50 or any(not isinstance(key, str) or not re.fullmatch(r'[a-f0-9]{24}', key) for key in dismiss):
            raise ValueError('Invalid possible answers')
        fields = ('status', 'asked_to', 'raised_by', 'due_date', 'not_needed_reason')
        def apply(data):
            item = data['items'].get(item_id)
            if not item or item['kind'] != 'question' or type(revision) is not int or revision != item.get('revision'):
                raise WorkItemConflict('This question changed. Reload My Work.')
            before = {name: item.get(name) for name in fields}
            if asked_to is not ...:
                item['asked_to'] = asked_to
            if raised_by is not ...:
                item['raised_by'] = raised_by
            if due is not ...:
                item['due_date'] = due
            # A dismissed possible answer is never suggested again (2026-12-19, questions PR 6).
            if dismiss:
                known = item.setdefault('possible_answers_dismissed', [])
                known.extend(key for key in dismiss if key not in known)
                del known[:-500]
            target = state
            if target is None and asked_to is not ... and item['status'] in ('open', 'asked'):
                target = 'asked' if asked_to else 'open'
            if target is not None:
                if item['status'] == 'answered':
                    raise ValueError('This question is answered. Reopen it before you change its state.')
                if target == 'asked' and not item.get('asked_to'):
                    raise ValueError('Choose who the question is asked to.')
                if target == 'not_needed':
                    if not reason:
                        raise ValueError('Write why the question is not needed.')
                    item['not_needed_reason'] = reason
                else:
                    item['not_needed_reason'] = None
                if target == 'not_needed' and item['status'] != 'not_needed':
                    self._block_event(data, item['id'], 'question_not_needed')
                elif target != 'not_needed' and item['status'] == 'not_needed':
                    self._block_event(data, item['id'], 'question_reopened')
                item['status'] = target
            item.setdefault('manual', []).extend(name for name in ('status',) if name not in item['manual'])
            changed = {name: [before[name], item.get(name)] for name in fields if before[name] != item.get(name) and (before[name] or item.get(name))}
            if not changed:
                if dismiss:
                    self._activity(data, 'question_changed', item_id=item['id'], status=item['status'])
                return item
            item['history'].append(dict(at=now(), event='question_updated', by='user', changes=changed, meeting_id=None))
            self._activity(data, 'question_changed', item_id=item['id'], status=item['status'])
            return item
        return self._write(apply)

    def relate(self, from_id, to_id, kind, from_revision, to_revision):
        if kind not in RELATIONS or from_id == to_id:
            raise ValueError('Invalid relationship')
        def apply(data):
            for key, revision in ((from_id, from_revision), (to_id, to_revision)):
                if key not in data['items'] or type(revision) is not int or data['items'][key].get('revision') != revision:
                    raise WorkItemConflict('A related item changed. Reload first.')
            left, right = sorted((from_id, to_id)) if kind == 'same_as' else (from_id, to_id)
            # Directed relationships cannot introduce cycles of the same type.
            reachable, queue = set(), [right]
            while queue:
                node = queue.pop()
                if node in reachable:
                    continue
                reachable.add(node)
                queue.extend(edge['to_id'] for edge in data['relationships'].values() if edge['kind'] == kind and edge['from_id'] == node)
            if kind != 'same_as' and left in reachable:
                raise ValueError('This relationship would create a cycle')
            # A question blocks a task or a decision (2026-12-19, questions PR 5); the blocked item keeps the fact in its history.
            if kind == 'blocks' and (data['items'][left]['kind'] != 'question' or data['items'][right]['kind'] not in ('task', 'decision')):
                raise ValueError('A question blocks a task or a decision')
            body = dict(kind=kind, from_id=left, to_id=right)
            key = digest(body)
            if key not in data['relationships']:
                if kind == 'supersedes':
                    self._supersede(data, left, right)
                data['relationships'][key] = dict(body, id=key)
                if kind == 'blocks':
                    self._block_event(data, left, 'question_blocks', right)
                self._activity(data, 'relationship_added', relationship_id=key)
            return data['relationships'][key]
        return self._write(apply)

    @staticmethod
    def _block_event(data, question_id, event, target_id=None):
        targets = [target_id] if target_id else [edge['to_id'] for edge in data['relationships'].values()
                                                 if edge['kind'] == 'blocks' and edge['from_id'] == question_id]
        for key in targets:
            if key in data['items']:
                data['items'][key].setdefault('history', []).append(dict(at=now(), event=event, by='user', text=data['items'][question_id]['text'],
                                                                         changes={}, meeting_id=None, question_id=question_id))

    def unblock(self, edge_id, revision):
        """Remove one question block; the blocked item keeps both facts in its history. Only blocks can be removed here."""
        def apply(data):
            edge = data['relationships'].get(edge_id)
            if not edge or edge['kind'] != 'blocks':
                raise WorkItemConflict('This link changed. Reload first.')
            question = data['items'].get(edge['from_id'])
            if not question or type(revision) is not int or question.get('revision') != revision:
                raise WorkItemConflict('This question changed. Reload first.')
            self._block_event(data, edge['from_id'], 'question_block_removed', edge['to_id'])
            del data['relationships'][edge_id]
            self._activity(data, 'relationship_removed', relationship_id=edge_id)
            return dict(removed=edge_id)
        return self._write(apply)

    def make_decision(self, question_id, revision, value):
        """Make decision from a question (2026-12-19): the person writes it, so it is accepted; it comes from the question."""
        wording = text(value, 'decision', 1000)
        def apply(data):
            question = data['items'].get(question_id)
            if not question or question['kind'] != 'question' or type(revision) is not int or revision != question.get('revision'):
                raise WorkItemConflict('This question changed. Reload first.')
            item = dict(id=uuid.uuid4().hex[:16], kind='decision', text=wording, status='accepted', managed_by='work_graph', made_from='question', links=[],
                        source_evidence=[], created=now(), manual=['text', 'status'], supersedes=[], superseded_by=None,
                        history=[dict(at=now(), event='created', by='user', changes={}, meeting_id=None, text='From a question: ' + question['text'][:300])])
            for name in ('origin', 'project_ids'):
                if question.get(name):
                    item[name] = copy.deepcopy(question[name])
            data['items'][item['id']] = item
            body = dict(kind='derives_from', from_id=item['id'], to_id=question_id)
            key = digest(body)
            data['relationships'][key] = dict(body, id=key)
            question['history'].append(dict(at=now(), event='decision_made', by='user', changes={}, meeting_id=None, text=wording))
            self._activity(data, 'relationship_added', relationship_id=key)
            return item
        return self._write(apply)

    @staticmethod
    def _supersede(data, new_id, old_id):
        # The newer decision (from) replaces the older one (to): it leaves force,
        # and removing the newer one restores the previous status.
        new, old = data['items'][new_id], data['items'][old_id]
        if new['kind'] != 'decision' or old['kind'] != 'decision':
            raise ValueError('Only a decision can supersede a decision')
        if old['status'] == 'superseded':
            raise ValueError('This decision was already replaced. Reload and choose the current decision.')
        old['superseded_previous_status'] = old['status']
        old['superseded_by'] = new_id
        if old_id not in new.setdefault('supersedes', []):
            new['supersedes'].append(old_id)
        old['history'].append(dict(at=now(), event='superseded', by='user', meeting_id=None,
                                   changes={'status': [old['status'], 'superseded']}, by_item=new_id))
        old['status'] = 'superseded'
