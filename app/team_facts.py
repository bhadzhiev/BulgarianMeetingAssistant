"""The facts of a 1:1 review: what a person was assigned, took on, finished and decided in a period. No AI.

Only confirmed facts count. A person chose the owner, a person set the state, a person accepted the decision,
or the transcript has the person's own words at the moment of the task. Everything else goes to "Excluded from
the analysis": an owner that matches by name only, an owner that the AI suggested, an unidentified speaker.

Attribution:
- The accountable person (the owner, the first assignee) gets "assigned", "taken on" and "overdue".
- The others of a shared task "took part"; a person removed from a task "took part until" that day.
- An overdue task counts for the person who owned it on its due date, not for a later owner.
- Blocked is not late (2026-12-14): a task that was Blocked or Waiting on its due date is "past due while blocked",
  not "late". A moved due date is "due date moved", a renegotiation and not a miss.
- Not started on time (2026-12-15, counting rules version 4): the planned start day ended while the person owned
  the task and it was still To do. It is a plan fact, not a judgement; a moved start date is not a miss.
- A commitment is a task that the person owns at the end of the period. A task moved to another owner is not one.
- A decision is listed when the person said it or when it names them. The other decisions of meetings where the
  person speaks are only a count: speaking in a meeting does not make its decisions theirs.
- Every count comes from this code. The text of a review cites the evidence records e1…eN.
"""
from __future__ import annotations

import copy
import datetime as dt
import json
import re
from zoneinfo import ZoneInfo

from .live import read_json
from .transcripts import stamp_seconds

TZ = ZoneInfo('Europe/Sofia')
QUOTE = 500
FIELDS = ('owner', 'owner_person_id', 'assignee_person_ids', 'start_date', 'due_date', 'workflow_state', 'status', 'acceptance_state')
DONE = {'done'}
BLOCKED = ('blocked', 'waiting')
SPEAKER = re.compile(r'SPEAKER[ _-]?\d+', re.I)


def _time(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        moment = dt.datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError:
        return None
    return moment.replace(tzinfo=TZ) if moment.tzinfo is None else moment


def _day_end(day):
    """The first moment after a due day ends, in Sofia."""
    return dt.datetime.combine(dt.date.fromisoformat(day) + dt.timedelta(days=1), dt.time(), TZ)


def _quote(text):
    text = ' '.join(str(text or '').split())
    return text if len(text) <= QUOTE else text[:QUOTE - 1].rsplit(' ', 1)[0] + '…'


def _fmt_day(value):
    return dt.date.fromisoformat(value[:10]).strftime('%d.%m.%Y')


def _fmt_time(moment):
    return moment.astimezone(TZ).strftime('%d.%m.%Y')


class Timeline:
    """The state of one task at any moment, rebuilt from its history."""

    def __init__(self, item):
        self.item = item
        self.events = sorted((e for e in item.get('history', []) if _time(e.get('at'))), key=lambda e: _time(e['at']))
        self.created = _time(item.get('created')) or (_time(self.events[0]['at']) if self.events else None)
        self.list_history = any('assignee_person_ids' in (e.get('changes') or {}) for e in self.events)

    def state(self, moment):
        if self.created and moment < self.created:
            return None
        state = {name: copy.deepcopy(self.item.get(name)) for name in FIELDS}
        for event in reversed(self.events):
            if _time(event['at']) <= moment:
                break
            for name, change in (event.get('changes') or {}).items():
                if name in state and isinstance(change, list) and len(change) == 2:
                    state[name] = copy.deepcopy(change[0])
        if not self.list_history or state.get('assignee_person_ids') is None:
            state['assignee_person_ids'] = [state['owner_person_id']] if state.get('owner_person_id') else []
        elif state.get('owner_person_id') and (not state['assignee_person_ids'] or state['assignee_person_ids'][0] != state['owner_person_id']):
            state['assignee_person_ids'] = [state['owner_person_id'], *[i for i in state['assignee_person_ids'] if i != state['owner_person_id']]]
        return state

    @staticmethod
    def role(state, person_id):
        if not state:
            return None
        ids = state.get('assignee_person_ids') or []
        if ids and ids[0] == person_id:
            return 'accountable'
        if person_id in ids[1:]:
            return 'co'
        return None

    def done_at(self):
        """When a person last set the task to done, if it is done now."""
        if self.item.get('status') != 'done' and self.item.get('workflow_state') != 'done':
            return None
        for event in reversed(self.events):
            changes = event.get('changes') or {}
            if changes.get('workflow_state', [None, None])[1] == 'done' or changes.get('status', [None, None])[1] == 'done':
                return _time(event['at'])
        return None


class Collector:
    def __init__(self, service, person, start, end, previous=None):
        self.s, self.person, self.start, self.end = service, person, _time(start), _time(end)
        self.previous = previous
        self.names = {n for n in service._person_names(person) if len(service.people.matching(n)) == 1}
        self.people = {p['id']: p for p in service.people.list()}
        self.evidence, self.excluded = [], []
        # Accepted decisions of meetings where the person speaks, but that the person did not say and that do not name them.
        self.other_decisions = 0
        self.transcripts = {}
        self.meetings = {m['id']: m for m in service.library.list()}

    # Evidence -------------------------------------------------------------------------------------
    def add(self, kind, item, occurred_at, basis, facts, quote='', meeting_id=None, timestamp=None):
        record = dict(id='e' + str(len(self.evidence) + 1), kind=kind, person_id=self.person['id'],
                      source_ref=dict(item_id=item['id'] if item else None, meeting_id=meeting_id, timestamp=timestamp,
                                      provider='manual' if kind == 'agreement' else self.provider(item) if item else 'meeting',
                                      record_source='meeting_transcript' if meeting_id and timestamp else 'task_history' if item else 'review_agreement' if kind == 'agreement' else 'local_record',
                                      origins=[{k: e[k] for k in ('provider', 'source_id', 'timestamp', 'id') if k in e}
                                               for e in (item or {}).get('evidence', [])[:20]],
                                      # The item revision at collection time shows a later change of the source.
                                      revision=item.get('revision') if item else None),
                      occurred_at=occurred_at.isoformat() if isinstance(occurred_at, dt.datetime) else occurred_at,
                      confirmation_basis=basis, facts=facts, quote=_quote(quote))
        self.evidence.append(record)
        return record['id']

    @staticmethod
    def provider(item):
        providers = {e.get('provider') for e in item.get('evidence', []) if e.get('provider')}
        return 'meeting' if 'meeting' in providers or any(not link.get('detached') and link.get('meeting_id') for link in item.get('links', [])) else sorted(providers)[0] if providers else 'manual'

    def in_period(self, moment):
        return moment is not None and self.start <= moment < self.end

    def name(self, person_id):
        return self.people.get(person_id, {}).get('name', 'a removed person')

    # Transcripts ----------------------------------------------------------------------------------
    def transcript(self, meeting_id):
        if meeting_id not in self.transcripts:
            path = self.s.library.directory(meeting_id) / 'transcript.json' if meeting_id in self.meetings else None
            rows = read_json(path, []) if path and path.exists() else []
            self.transcripts[meeting_id] = [r for r in rows if isinstance(r, dict)]
        return self.transcripts[meeting_id]

    def speaker_at(self, meeting_id, timestamp):
        """The transcript segment at a moment, and whether this person said it."""
        try:
            second = stamp_seconds(timestamp)
        except (TypeError, ValueError):
            return None
        for row in self.transcript(meeting_id):
            if isinstance(row.get('start'), (int, float)) and row['start'] - 1 <= second <= (row.get('end') or row['start']) + 1:
                speaker = row.get('speaker') if isinstance(row.get('speaker'), str) else ''
                return dict(text=row.get('text', ''), mine=speaker.casefold() in self.names, unknown=not speaker or bool(SPEAKER.fullmatch(speaker)))
        return None

    def speaks_in(self, meeting_id):
        return any(isinstance(r.get('speaker'), str) and r['speaker'].casefold() in self.names for r in self.transcript(meeting_id))

    def named_in(self, text):
        """True when the text names the person with one of their confirmed names (name or alias), as whole words."""
        text = (text or '').casefold()
        return any(re.search(r'(?<!\w)' + re.escape(name) + r'(?!\w)', text) for name in self.names)

    def own_words(self, item):
        """The person's own words at the moment of the task in a meeting: this alone does not confirm personal acceptance."""
        for ev in item.get('evidence', []):
            if ev.get('provider') == 'meeting' and ev.get('timestamp') and ev.get('source_id') in self.meetings:
                said = self.speaker_at(ev['source_id'], ev['timestamp'])
                if said and said['mine']:
                    return ev['source_id'], ev['timestamp'], said['text']
        for link in item.get('links', []):
            if link.get('evidence_timestamp') and link.get('meeting_id') in self.meetings and not link.get('detached'):
                said = self.speaker_at(link['meeting_id'], link['evidence_timestamp'])
                if said and said['mine']:
                    return link['meeting_id'], link['evidence_timestamp'], said['text']
        return None

    # Tasks ----------------------------------------------------------------------------------------
    def tasks(self, items):
        pid, rows = self.person['id'], []
        for item in items:
            if item['kind'] != 'task' or item.get('dismissed'):
                continue
            line = Timeline(item)
            moments = [self.start, *[_time(e['at']) for e in line.events if self.in_period(_time(e['at']))], self.end - dt.timedelta(microseconds=1)]
            roles = [(m, line.role(line.state(m), pid)) for m in moments]
            if not any(role for _, role in roles):
                self.exclude_task(item, line)
                continue
            end_state = line.state(self.end - dt.timedelta(microseconds=1)) or {}
            active = any(self.in_period(_time(e['at'])) for e in line.events) or self.in_period(line.created)
            if end_state.get('workflow_state') in {'done', 'cancelled'} or end_state.get('status') == 'done':
                checked = any(self.in_period(_time(r['verified_at'])) for r in self.s.team_reviews.verified_results(item['id']))
                if not active and not checked:
                    continue
            rows.append(self.task_facts(item, line, roles))
        return rows

    def exclude_task(self, item, line):
        """A task that may belong to this person, but no person confirmed it."""
        state = line.state(self.end - dt.timedelta(microseconds=1))
        if not state:
            return
        owner = (state.get('owner') or '').strip()
        touched = any(self.in_period(_time(e['at'])) for e in line.events) or self.in_period(line.created)
        if not owner or not touched:
            return
        if owner.casefold() in self.names and not state.get('owner_person_id'):
            reason = 'The AI suggested this owner; nobody confirmed it' if item.get('acceptance_state') == 'proposed' or 'owner' not in item.get('manual', []) else 'The owner matches by name only; it is not linked to the person'
            self.excluded.append(dict(item_id=item['id'], text=item['text'], reason=reason))
        elif SPEAKER.fullmatch(owner) and any(self.speaks_in(l['meeting_id']) for l in item.get('links', []) if l.get('meeting_id') in self.meetings):
            self.excluded.append(dict(item_id=item['id'], text=item['text'], reason='The owner is an unidentified speaker in a meeting where the person speaks'))

    def task_facts(self, item, line, roles):
        pid = self.person['id']
        end_state = line.state(self.end - dt.timedelta(microseconds=1)) or {}
        end_role = line.role(end_state, pid)
        last_role = next((role for _, role in reversed(roles) if role), None)
        shared = any(len((line.state(m) or {}).get('assignee_person_ids') or []) > 1 for m, role in roles if role)
        facts = dict(item_id=item['id'], text=item['text'], role=end_role or last_role, end_role=end_role, shared=shared, refs=[], marks=[],
                     open_at_end=end_role is not None and end_state.get('status') != 'done' and end_state.get('workflow_state') not in {'done', 'cancelled'},
                     state=end_state.get('workflow_state'), due_date=end_state.get('due_date'), requester=item.get('requester_person_id'))
        base = dict(text=item['text'], shared=shared)
        # Assigned in the period, or taken away.
        before = roles[0][1]
        for moment, role in roles[1:]:
            event = next((e for e in line.events if _time(e['at']) == moment), None)
            by_person = event and event.get('by') == 'user'
            if role and not before and by_person:
                facts['refs'].append(self.add('task_assigned', item, moment, 'A person chose the owner' if role == 'accountable' else 'A person added them to the task', dict(base, role=role)))
                facts['marks'].append('assigned' if role == 'accountable' else 'joined')
            elif before and not role:
                new_owner = (line.state(moment) or {}).get('owner_person_id')
                kind = 'task_transferred' if before == 'accountable' and new_owner else 'task_left'
                facts['refs'].append(self.add(kind, item, moment, 'A person changed the assignees', dict(base, until=moment.date().isoformat(), to=self.name(new_owner) if new_owner else None)))
                facts['marks'].append('transferred' if kind == 'task_transferred' else 'left')
                facts['until'] = moment.date().isoformat()
            elif before == 'co' and role == 'accountable' or before == 'accountable' and role == 'co':
                facts['marks'].append('role changed')
            before = role
        if line.created and self.in_period(line.created) and roles[0][1] is None and 'assigned' not in facts['marks'] and 'joined' not in facts['marks']:
            first = line.role(line.state(line.created), pid)
            if first and (item.get('owner_person_id') or 'owner' in item.get('manual', [])):
                facts['refs'].append(self.add('task_assigned', item, line.created, 'A person chose the owner' if first == 'accountable' else 'A person added them to the task', dict(base, role=first)))
                facts['marks'].append('assigned' if first == 'accountable' else 'joined')
        # Taken on: the person's own words at the moment of the task.
        if (end_role or last_role) == 'accountable':
            words = self.own_words(item)
            if words:
                meeting_id, stamp, text = words
                when = _time(self.meetings[meeting_id].get('started_at') or self.meetings[meeting_id].get('created'))
                if when and when < self.start:
                    facts['marks'].append('carried over')
                    facts['refs'].append(self.add('task_existing', item, when, 'Taken on before this period; context only', base, text, meeting_id, stamp))
                elif self.in_period(when):
                    facts['refs'].append(self.add('task_taken_on', item, when, 'The person said it in a meeting (confirmed name)', base, text, meeting_id, stamp))
                    facts['marks'].append('taken on')
        # Changes of the agreement: due dates.
        for event in line.events:
            moment = _time(event['at'])
            change = (event.get('changes') or {}).get('due_date')
            if self.in_period(moment) and event.get('by') == 'user' and isinstance(change, list) and line.role(line.state(moment), pid):
                facts['refs'].append(self.add('due_changed', item, moment, 'A person changed the due date', dict(base, before=change[0], after=change[1])))
                # Setting the first due date is not a move; a moved date is a renegotiation, not a miss.
                facts['marks'].append('due moved' if change[0] and change[1] and change[0] != change[1] else 'due set' if change[1] else 'due removed')
        # Progress notes and intermediate states connect the promise to the eventual result. They are reports,
        # not proof of progress or acceptance, and they keep the original history time and source.
        for event in line.events:
            when = _time(event.get('at'))
            if not self.in_period(when) or not line.role(line.state(when), pid):
                continue
            if event.get('event') == 'progress_update' and event.get('text'):
                facts['refs'].append(self.add('task_update', item, when, 'A saved progress report, not independent verification',
                    dict(base, update=_quote(event['text']), recorded_by=event.get('by'), state=(line.state(when) or {}).get('workflow_state')),
                    event.get('quote') or event['text'], event.get('meeting_id'), event.get('evidence_timestamp')))
                self.evidence[-1]['quote_basis'] = 'source_excerpt' if event.get('quote') else 'recorded_update_text'
                if event.get('evidence_id'):
                    self.evidence[-1]['source_ref']['evidence_id'] = event['evidence_id']
            state = (event.get('changes') or {}).get('workflow_state')
            if event.get('by') == 'user' and isinstance(state, list) and len(state) == 2 and state[1] not in {'done', 'cancelled'}:
                facts['refs'].append(self.add('task_state_changed', item, when, 'A person changed the recorded task state',
                    dict(base, before=state[0], after=state[1])))
        # Done, cancelled, overdue.
        done = line.done_at()
        if done and self.in_period(done):
            role = line.role(line.state(done), pid)
            if role:
                facts['refs'].append(self.add('task_completed', item, done, 'A person set the state to done', dict(base, role=role)))
                facts['marks'].append('completed')
        # A progress note with a link is not acceptance. Only an explicit recorded check counts.
        if done:
            checks = self.s.team_reviews.verified_results(item['id'])
            check = next((r for r in checks if self.in_period(_time(r['verified_at']))
                          and _time(r['verified_at']) >= done and line.role(line.state(_time(r['verified_at'])), pid)), None)
            if check:
                facts['refs'].append(self.add('result_confirmed', item, check['verified_at'],
                    'The manager recorded an explicit result check', dict(base, criterion=check['expected_result'],
                    checked_by=check['verified_by'], result_evidence=check['result_evidence'])))
                self.evidence[-1]['source_ref'].update(review_id=check.get('review_id'), agreement_id=check.get('id'), provider='manual', record_source='review_agreement')
                facts['marks'].append('result confirmed')
        for event in line.events:
            moment = _time(event['at'])
            if self.in_period(moment) and (event.get('changes') or {}).get('workflow_state', [None, None])[1] == 'cancelled' and line.role(line.state(moment), pid):
                facts['refs'].append(self.add('task_cancelled', item, moment, 'A person cancelled the task', base))
                facts['marks'].append('cancelled')
        due = end_state.get('due_date')
        if due:
            try:
                limit = _day_end(due)
            except ValueError:
                limit = None
            if limit and limit <= self.end and (not done or done >= limit) and end_state.get('workflow_state') != 'cancelled':
                at_due = line.state(limit - dt.timedelta(microseconds=1))
                # Overdue in this period, or still overdue and open at its end.
                if line.role(at_due, pid) == 'accountable' and (limit >= self.start or facts['open_at_end']):
                    state_at_due = (at_due or {}).get('workflow_state')
                    blocked = state_at_due in BLOCKED
                    facts['refs'].append(self.add('task_overdue', item, limit, 'The due date passed while the task was blocked or waiting' if blocked
                        else 'The due date passed while the person owned the task', dict(base, due_date=due, finished=done.date().isoformat() if done else None,
                        state_at_due=state_at_due)))
                    facts['marks'].append('overdue while blocked' if blocked else 'overdue')
        start = end_state.get('start_date')
        if start:
            try:
                begin = _day_end(start)
            except ValueError:
                begin = None
            if begin and self.start <= begin <= self.end:
                at_start = line.state(begin - dt.timedelta(microseconds=1)) or {}
                if (line.role(at_start, pid) == 'accountable' and at_start.get('status') != 'done'
                        and (at_start.get('workflow_state') or 'todo') == 'todo'):
                    facts['refs'].append(self.add('task_not_started', item, begin, 'The planned start passed while the task was still To do',
                        dict(base, start_date=start, due_date=end_state.get('due_date'))))
                    facts['marks'].append('not started on time')
        if facts['open_at_end'] and not facts['refs']:
            facts['refs'].append(self.add('task_open', item, self.end, 'Current assignees, set by a person' if item.get('owner_person_id') else 'Current owner', dict(base, role=end_role, state=end_state.get('workflow_state'), due_date=end_state.get('due_date'))))
        return facts

    # Decisions ------------------------------------------------------------------------------------
    def decisions(self, items):
        rows = []
        for item in items:
            if item['kind'] != 'decision' or item.get('dismissed') or item.get('status') != 'accepted':
                continue
            line = Timeline(item)
            accepted = next((_time(e['at']) for e in reversed(line.events) if (e.get('changes') or {}).get('status', [None, None])[1] == 'accepted' and e.get('by') == 'user'), None)
            accepted = accepted or next((_time(e['at']) for e in line.events if e.get('event') in {'meeting_review_confirm', 'confirmed'} and e.get('by') == 'user'), None)
            if not self.in_period(accepted):
                continue
            role, quote, meeting_id, stamp = None, '', None, None
            for ev in item.get('evidence', []):
                if ev.get('provider') == 'meeting' and ev.get('timestamp') and ev.get('source_id') in self.meetings:
                    said = self.speaker_at(ev['source_id'], ev['timestamp'])
                    if said and said['mine']:
                        role, quote, meeting_id, stamp = 'said it', said['text'], ev['source_id'], ev['timestamp']
                        break
            if not role:
                # Speaking in a meeting does not make every decision of that meeting the person's. A decision about the
                # work of another person or about the whole company goes in only as a count.
                meeting_id = next((l['meeting_id'] for l in item.get('links', []) if l.get('meeting_id') in self.meetings and self.speaks_in(l['meeting_id'])), None)
                if meeting_id and self.named_in(item['text']):
                    role = 'named in it'
                elif meeting_id:
                    self.other_decisions += 1
            if role:
                ref = self.add('decision', item, accepted, 'A person accepted the decision', dict(text=item['text'], role=role), quote, meeting_id, stamp)
                rows.append(dict(text=item['text'], role=role, ref=ref))
        return rows

    # Coverage -------------------------------------------------------------------------------------
    def coverage(self, items):
        meetings = [m for m in self.meetings.values() if self.in_period(_time(m.get('started_at') or m.get('created')))]
        transcribed = [m for m in meetings if self.transcript(m['id'])]
        speaking = [m for m in transcribed if self.speaks_in(m['id'])]
        identities = self.person.get('identities', [])
        sources = ['meetings', 'tasks', 'decisions']
        if any(i['provider'] == 'gmail' for i in identities): sources.append('gmail')
        if any(i['provider'] == 'google_chat' for i in identities): sources.append('google_chat')
        limitations = ['Only confirmed facts count. Talk time and counts of messages or tasks do not measure productivity.',
                       'Work that nobody recorded in Atlanta is not missing work.',
                       'GitHub contribution needs its own step: Collect GitHub contribution on the draft.']
        if len(transcribed) < len(meetings):
            limitations.append(f'{len(meetings) - len(transcribed)} of {len(meetings)} meetings in the period have no transcript.')
        if not any(i['provider'] in {'gmail', 'google_chat'} for i in identities):
            limitations.append('No confirmed Gmail or Chat identity: email and Chat facts come only from tasks and decisions with those sources.')
        if not self.names:
            limitations.append('The person has no unique confirmed name, so their words in transcripts cannot be found.')
        return dict(fact_version=4, sources=sources, limitations=limitations, meetings=len(meetings), transcribed=len(transcribed), speaking=len(speaking),
                    work_items=sum(1 for i in items if i['kind'] in {'task', 'decision'}), excluded=len(self.excluded))

    # Previous agreements --------------------------------------------------------------------------
    def carried(self, items, tasks):
        if not self.previous:
            return []
        by_id = {i['id']: i for i in items}
        seen = {t['item_id'] for t in tasks}
        rows = []
        for record in self.previous.get('evidence', []):
            item_id = (record.get('source_ref') or {}).get('item_id')
            if not record.get('facts', {}).get('open_at_end') or item_id in {r['item_id'] for r in rows}:
                continue
            item = by_id.get(item_id)
            state = 'removed' if not item else 'done' if item.get('status') == 'done' else AtlantaState.get(item.get('workflow_state'), 'open')
            rows.append(dict(item_id=item_id, text=item['text'] if item else record['facts'].get('text', ''), state=state, again=item_id in seen))
        return rows


AtlantaState = {'todo': 'to do', 'in_progress': 'in progress', 'waiting': 'waiting', 'blocked': 'blocked', 'review': 'ready for review',
                'done': 'done', 'cancelled': 'cancelled'}
COUNTS = (('assigned', 'Assigned'), ('taken on', 'Taken on (own words)'), ('completed', 'Completed'), ('result confirmed', 'Result confirmed'),
          ('overdue', 'Late (the work went on after the due date)'), ('overdue while blocked', 'Past due while blocked or waiting'),
          ('not started on time', 'Not started on time (still To do after the planned start)'),
          ('due moved', 'Due date moved'), ('cancelled', 'Cancelled'), ('transferred', 'Transferred to someone else'), ('joined', 'Added as a co-assignee'), ('left', 'Took part until a date'))


def collect(service, person, start, end, previous=None):
    """The evidence records, the coverage and the Markdown of a draft review."""
    c = Collector(service, person, start, end, previous)
    items = service.item_list()['items']
    tasks = c.tasks(items)
    decisions = c.decisions(items)
    # The open commitments of the last review carry over, also without new activity.
    for record in (previous or {}).get('evidence', []):
        item_id = (record.get('source_ref') or {}).get('item_id')
        if record.get('facts', {}).get('open_at_end') and item_id not in {t['item_id'] for t in tasks}:
            item = next((i for i in items if i['id'] == item_id), None)
            if item:
                line = Timeline(item)
                end_state = line.state(c.end - dt.timedelta(microseconds=1)) or {}
                facts = dict(item_id=item_id, text=item['text'], role=Timeline.role(end_state, person['id']), shared=len(end_state.get('assignee_person_ids') or []) > 1,
                             refs=[c.add('task_carried', item, c.start, 'Open in the last finalized review', dict(text=item['text'], state=end_state.get('workflow_state')))],
                             marks=['carried over'], open_at_end=Timeline.role(end_state, person['id']) is not None and end_state.get('status') != 'done',
                             state=end_state.get('workflow_state'), due_date=end_state.get('due_date'), requester=item.get('requester_person_id'))
                tasks.append(facts)
    for row in tasks:
        for ref in row['refs']:
            record = c.evidence[int(ref[1:]) - 1]
            record['facts'] = dict(record['facts'], open_at_end=row['open_at_end'])
    carried = c.carried(items, tasks)
    # The actions and goals of the last 1:1: each one is a record with its saved state and the state of its task.
    by_id = {i['id']: i for i in items}
    agreements = []
    for row in [*(previous or {}).get('agreements', []), *(previous or {}).get('outstanding', [])]:
        task = by_id.get(row.get('task_id')) if row.get('task_id') else None
        task_state = None if not row.get('task_id') else 'removed' if not task else 'done' if task.get('status') == 'done' else AtlantaState.get(task.get('workflow_state'), 'open')
        ref = c.add('agreement', task, row.get('updated') or row.get('created'), 'Agreed in an earlier 1:1 and saved by the manager',
                    dict(text=row['text'], kind=row['kind'], owner=row['owner'], status=row['status'], due_date=row.get('due_date'), task_state=task_state,
                         agreed_at=row.get('created'), status_recorded_at=row.get('updated'), open_at_end=row['status'] == 'open'))
        c.evidence[-1]['source_ref'].update(review_id=row.get('review_id') or (previous or {}).get('id'), agreement_id=row.get('id'), review_period_end=row.get('review_end') or (previous or {}).get('period', {}).get('end'))
        agreements.append(dict(row, ref=ref, task_state=task_state))
    waits = blockers(c, items, tasks)
    coverage = c.coverage(items)
    counts = {key: sum(1 for t in tasks if key in t['marks']) for key, _ in COUNTS}
    coverage['counts'] = counts
    return dict(evidence=c.evidence, coverage=coverage, excluded=c.excluded,
                review_md=markdown(c, tasks, decisions, waits, carried, coverage, counts, agreements))


def blockers(c, items, tasks):
    """Who the person waits for, and who waits for the person. From task states and requesters only."""
    pid, rows = c.person['id'], dict(waits=[], waited_on=[])
    for t in tasks:
        if not t['open_at_end']:
            continue
        if t.get('end_role', t['role']) == 'accountable' and t['state'] in BLOCKED:
            item = next((i for i in items if i['id'] == t['item_id']), None)
            since, reason = blocked_since(item, t['state'], c.end) if item else (None, '')
            rows['waits'].append(dict(text=t['text'], on=None, ref=t['refs'][-1], state=t['state'], since=since, reason=reason))
        if t['requester'] and t['requester'] != pid:
            rows['waited_on'].append(dict(text=t['text'], by=c.name(t['requester']), ref=t['refs'][-1]))
    for item in items:
        if item['kind'] != 'task' or item.get('dismissed') or item.get('status') == 'done' or item.get('workflow_state') == 'cancelled':
            continue
        owner = item.get('owner_person_id')
        if item.get('requester_person_id') == pid and owner and owner != pid:
            ref = c.add('waits_for', item, c.end, 'A person recorded who asked for the task', dict(text=item['text'], owner=c.name(owner)))
            rows['waits'].append(dict(text=item['text'], on=c.name(owner), ref=ref))
    return rows


def blocked_since(item, state, end):
    """When the task entered its blocked or waiting state before the end, and the first update saved after that change.
    The editor saves the update as its own event right after the state change. The reason is that saved text, never a guess."""
    since, reason = None, ''
    for event in item.get('history', []):
        moment = _time(event.get('at'))
        if not moment or moment >= end:
            continue
        change = (event.get('changes') or {}).get('workflow_state')
        if isinstance(change, list) and len(change) == 2:
            if change[1] == state and change[0] != state:
                since, reason = moment, ''
            elif change[1] != state:
                since, reason = None, ''
        elif since and not reason and event.get('event') == 'progress_update' and event.get('text'):
            reason = _quote(event['text'])
    return since, reason


def _duration(value):
    minutes = round(value.total_seconds() / 60)
    return f'{minutes // 1440} '+('day' if minutes == 1440 else 'days') if minutes % 1440 == 0 else f'{minutes // 60}h {minutes % 60}m'


def comparable(previous, start, end, coverage):
    """Whether two periods compare: a similar length and the same sources. The reason when they do not."""
    before = previous.get('period') or {}
    try:
        old = _time(before['end']) - _time(before['start'])
    except (KeyError, TypeError):
        return False, 'The last review has no readable period.'
    new = end - start
    if not old.total_seconds() or not 0.75 <= new / old <= 1.33:
        return False, f'The periods differ in length ({_duration(old)} and {_duration(new)}).'
    old_sources = set((previous.get('coverage') or {}).get('sources') or []) - {'github'}
    new_sources = set(coverage['sources']) - {'github'}
    if old_sources != new_sources:
        return False, 'The two reviews have different sources.'
    if (previous.get('coverage') or {}).get('fact_version', 1) != coverage.get('fact_version', 1):
        return False, 'The counting rules changed. Refresh a correction version before comparing counts.'
    return True, ''


def change_section(c, coverage, counts):
    """The change since the last finalized review. The code makes every number; non-comparable periods say why."""
    out = ['', '## Change since the last review', '']
    previous = c.previous
    if not previous:
        return out + ['_This is the first review. There is nothing to compare yet._']
    before = previous.get('period') or {}
    if before.get('start') and before.get('end'):
        out.append(f"- Last review: {_fmt_day(before['start'])} – {_fmt_day(before['end'])} · this review: {_fmt_time(c.start)} – {_fmt_time(c.end)}")
    old_counts = (previous.get('coverage') or {}).get('counts')
    if not old_counts:
        return out + ['- The last review has no counts to compare.']
    ok, reason = comparable(previous, c.start, c.end, coverage)
    if not ok:
        out.append(f'- Not comparable: {reason} The numbers are shown, without a change.')
    old_cov = previous.get('coverage') or {}
    out.append(f"- Coverage: meetings {old_cov.get('meetings', '—')} → {coverage['meetings']} · with the person speaking {old_cov.get('speaking', '—')} → {coverage['speaking']}")
    out += ['', '| Fact | Last review | This review |' + (' Change |' if ok else ''), '|---|---|---|' + ('---|' if ok else '')]
    for key, label in COUNTS:
        old, new = old_counts.get(key, 0), counts[key]
        change = new - old
        out.append(f'| {label} | {old} | {new} |' + (f" {'+' if change > 0 else ''}{change} |" if ok else ''))
    out.append('')
    out.append('_A change in a count is not a measure of performance. Read it with the coverage._')
    return out


def markdown(c, tasks, decisions, waits, carried, coverage, counts, agreements=()):
    person = c.person['name']
    period = f"{c.start.astimezone(TZ).strftime('%d.%m.%Y %H:%M')} – {c.end.astimezone(TZ).strftime('%d.%m.%Y %H:%M')} (Europe/Sofia)"
    ref = lambda refs: ' ' + ' '.join(f'[{r}]' for r in refs) if refs else ''
    shared = lambda t: ' · shared' if t['shared'] else ''
    out = [f'# 1:1 review · {person}', '', f'Period: {period}', '']
    out += ['## Coverage', '']
    out.append(f"- Meetings in the period: {coverage['meetings']} · with a transcript: {coverage['transcribed']} · where {person} speaks: {coverage['speaking']}")
    out.append(f"- Sources: {', '.join({'meetings': 'Meetings', 'tasks': 'Tasks', 'decisions': 'Decisions', 'gmail': 'Gmail', 'google_chat': 'Google Chat'}[s] for s in coverage['sources'])}")
    out += [f'- {text}' for text in coverage['limitations']]
    if c.excluded:
        out += ['', '### Excluded from the analysis · needs confirmation', '']
        out += [f"- {row['text']} · {row['reason']}" for row in c.excluded]
    out += change_section(c, coverage, counts)
    out += ['', '## Commitments', '']
    # A commitment is a task that the person still owns at the end of the period. A task that went to another
    # owner is listed with the tasks they took part in, with the day it left them.
    held = lambda t: t.get('end_role', t['role']) == 'accountable'
    mine = [t for t in tasks if held(t)]
    if not mine:
        out.append('_No confirmed commitments in this period._')
    # New events and work brought from before the period are visibly different.
    for t in sorted(mine, key=lambda t: 'carried over' in t['marks']):
        state = 'done' if 'completed' in t['marks'] else AtlantaState.get(t['state'] or '', t['state'] or 'open')
        due = f" · due {_fmt_day(t['due_date'])}" if t['due_date'] else ''
        out.append(f"- {'Carried from before this period · ' if 'carried over' in t['marks'] else ''}{t['text']} · {state}{due}{shared(t)} · {', '.join(t['marks']) or 'open'}{ref(t['refs'])}")
    out += ['', '## Tasks', '', '| Fact | Count |', '|---|---|']
    out += [f'| {label} | {counts[key]} |' for key, label in COUNTS]
    others = [t for t in tasks if not held(t)]
    if others:
        out += ['', 'Took part in, or moved to another person (another person is accountable):', '']
        for t in others:
            until = f" · until {_fmt_day(t['until'])}" if t.get('until') else ''
            out.append(f"- {t['text']}{shared(t)}{until}{ref(t['refs'])}")
    out += ['', '## Decisions', '']
    out += [f"- {d['text']} · {d['role']} [{d['ref']}]" for d in decisions] or ['_No accepted decisions with this person in this period._']
    if c.other_decisions:
        out.append(f"- {c.other_decisions} other accepted decisions of meetings where {person} speaks are not listed: "
                   f"{person} did not say them and they do not name {person}.")
    out += ['', '## Blockers', '']
    def wait_line(w):
        if w.get('state') == 'blocked':
            head = f"- {person} is blocked" + (f" since {_fmt_day(w['since'].astimezone(TZ).isoformat())}" if w.get('since') else '')
        else:
            head = f"- {person} waits{(' for ' + w['on']) if w['on'] else ''}" + (f" since {_fmt_day(w['since'].astimezone(TZ).isoformat())}" if w.get('since') else '')
        return head + f": {w['text']}" + (f" · reason: {w['reason']}" if w.get('reason') else '') + f" [{w['ref']}]"
    lines = [wait_line(w) for w in waits['waits']]
    lines += [f"- {w['by']} waits for {person}: {w['text']} [{w['ref']}]" for w in waits['waited_on']]
    out += lines or ['_No recorded waiting in this period._']
    out += ['', '## GitHub contribution', '', '_Not collected yet. Choose Collect GitHub contribution… on the draft._', '']
    out += ['## Previous agreements and goals', '']
    if c.previous is None:
        out.append('_This is the first review. There are no earlier agreements yet._')
    else:
        owners = dict(person='the person', manager='the manager', both='both')
        for a in agreements:
            due = f" · due {_fmt_day(a['due_date'])}" if a.get('due_date') else ''
            task = f" · task {a['task_state']}" if a.get('task_state') else ''
            out.append(f"- {'Goal' if a['kind'] == 'goal' else 'Action'} ({owners[a['owner']]}): {a['text']} · {a['status']}{due}{task} [{a['ref']}]")
        out += [f"- {r['text']} · now {r['state']}" for r in carried] or ([] if agreements else ['_The last review had no open commitments and no saved actions or goals._'])
        if agreements or carried:
            out.append('- Follow-up states above are current at collection; the Commitments section shows the period-end task snapshot.')
        out.append('- The notes of the last 1:1 are in that review.')
    out += ['', '## Questions for the conversation', '', '_The AI step suggests questions later. Add your own here._', '']
    return '\n'.join(out)
