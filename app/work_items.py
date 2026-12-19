"""Transactional WorkItem storage; items.json is a portable compatibility export.

The first schema keeps the existing task/decision documents and IDs. Source
connectors must use this store rather than treating the JSON export as writable.
"""
from contextlib import closing, contextmanager
import copy
import hashlib
import json
import re
import datetime as dt
from pathlib import Path
import shutil
import sqlite3
import fcntl
import threading

from .storage import atomic_json


class WorkItemConflict(ValueError):
    pass


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


COLLECTIONS = ('sources', 'source_revisions', 'source_evidence', 'proposals', 'relationships', 'activity', 'conversation_links')

MAX_ASSIGNEES = 10


TASK_PRIORITIES = ('critical', 'high', 'normal', 'low')

def task_priority(value: str) -> str:
    if not isinstance(value, str) or value not in TASK_PRIORITIES:raise ValueError('Choose a task priority')
    return value

# Blocked and Ready for review (2026-12-14): blocked separates a person who waits on an obstacle from one who is late;
# review is delivered work that waits for the person who checks it. Both stay open (status 'open').
MAX_DEPENDENCIES = 20


def start_date(value, due=None):
    """A task start date (2026-12-15): YYYY-MM-DD or None, not after the due date."""
    if value is None:
        return None
    try:
        if not isinstance(value, str) or dt.date.fromisoformat(value).isoformat() != value:
            raise ValueError()
    except (TypeError, ValueError):
        raise ValueError('Start date must be a date in YYYY-MM-DD format') from None
    if due and value > due:
        raise ValueError('The start date is after the due date')
    return value
WORKFLOW_STATES = ('todo', 'in_progress', 'waiting', 'blocked', 'review', 'done', 'cancelled')


def normalize(item):
    states = {'task': {'open', 'done'}, 'decision': {'proposed', 'accepted', 'superseded'}, 'question': {'open', 'asked', 'answered', 'not_needed'}}
    if (item.get('kind') not in states or item.get('status') not in states[item['kind']]
            or not isinstance(item.get('text'), str) or not item['text'].strip()
            or not isinstance(item.get('id'), str) or not re.fullmatch(r'[a-f0-9]{1,64}', item['id'])
            or not isinstance(item.get('links'), list)):
        raise ValueError('Invalid legacy WorkItem; the original items.json was kept')
    if 'project_ids' in item:
        ids = item['project_ids']
        if (not isinstance(ids, list) or len(ids) > 50
                or any(not isinstance(key, str) or not re.fullmatch(r'[a-f0-9]{12}', key) for key in ids) or len(set(ids)) != len(ids)):
            raise ValueError('Invalid WorkItem projects')
    if item['kind']=='task':
        item['priority']=task_priority(item.get('priority','normal'))
        if item.get('parent_task_id') is not None and (not isinstance(item['parent_task_id'], str) or not re.fullmatch(r'[a-f0-9]{1,64}', item['parent_task_id']) or item['parent_task_id'] == item['id']):
            raise ValueError('Invalid parent task')
        item.setdefault('task_model_version',1)
        if type(item['task_model_version']) is not int or item['task_model_version']!=1:raise ValueError('This task needs a newer app version')
        item.setdefault('workflow_state','done' if item['status']=='done' else 'todo')
        if item['workflow_state'] not in WORKFLOW_STATES:raise ValueError('Invalid task workflow state')
        # Older writers still change open/done. Keep these transitions explicit.
        if item['status']=='done':item['workflow_state']='done'
        elif item['workflow_state']=='done':item['workflow_state']='todo'
        if 'acceptance_state' not in item and item.get('links') and item.get('created_by')!='user' and item.get('managed_by')!='work_graph' and not item.get('meeting_reviews'):item.setdefault('legacy_unreviewed',True)
        item.setdefault('acceptance_state','accepted')  # preserve existing commitments, never invent a review receipt
        if item['acceptance_state'] not in {'proposed','accepted'}:raise ValueError('Invalid task acceptance')
        for name in ('requester_person_id','assigned_by_person_id','follower_person_id','reviewed_by_person_id'):
            if item.get(name) is not None and not (isinstance(item[name],str) and re.fullmatch(r'[a-f0-9]{12}',item[name])):raise ValueError('Invalid task person')
        # Dependencies (2026-12-14): the tasks this task waits for. The save checks that they exist and make no cycle.
        if item.get('depends_on') is not None:
            deps=item['depends_on']
            if not isinstance(deps,list) or len(deps)>MAX_DEPENDENCIES or len(set(deps))!=len(deps) or item['id'] in deps or any(not isinstance(d,str) or not re.fullmatch(r'[a-f0-9]{1,64}',d) for d in deps):raise ValueError('Invalid task dependencies')
        # A task links to at most one milestone of a project (2026-12-14).
        if item.get('milestone_id') is not None and not (isinstance(item['milestone_id'],str) and re.fullmatch(r'[a-f0-9]{12}',item['milestone_id'])):raise ValueError('Invalid task milestone')
        for name in ('details','completion_criteria'):
            if item.get(name) is not None and (not isinstance(item[name],str) or len(item[name])>5000):raise ValueError('Invalid task details')
        # Shared tasks: the first assignee is accountable (the owner link); the others work on it too.
        # Older tasks get the list from their owner link. A second load changes nothing.
        ids=item.get('assignee_person_ids')
        if ids is None:ids=[item['owner_person_id']] if item.get('owner_person_id') else []
        if not isinstance(ids,list) or len(ids)>MAX_ASSIGNEES or len(set(ids))!=len(ids) or any(not isinstance(i,str) or not re.fullmatch(r'[a-f0-9]{12}',i) for i in ids):raise ValueError('Invalid task assignees')
        owner=item.get('owner_person_id')
        if owner and (not ids or ids[0]!=owner):ids=[owner,*[i for i in ids if i!=owner]]
        elif not owner and ids:item['owner_person_id']=ids[0]
        item['assignee_person_ids']=ids
        if item.get('follow_up_date') is not None and dt.date.fromisoformat(item['follow_up_date']).isoformat()!=item['follow_up_date']:raise ValueError('Invalid follow-up date')
        if item.get('waiting_on') is not None and (not isinstance(item['waiting_on'],str) or len(item['waiting_on'])>160):raise ValueError('Invalid waiting on')
        if item.get('waiting_on_person_id') is not None and not (isinstance(item['waiting_on_person_id'],str) and re.fullmatch(r'[a-f0-9]{12}',item['waiting_on_person_id'])):raise ValueError('Invalid waiting on person')
        if item.get('start_date') is not None and not (isinstance(item['start_date'],str) and dt.date.fromisoformat(item['start_date']).isoformat()==item['start_date']):raise ValueError('Invalid start date')
        if item.get('due_date') is not None:
            if not isinstance(item['due_date'], str):
                raise ValueError('Invalid due date')
            try:
                due = dt.date.fromisoformat(item['due_date']).isoformat()
            except ValueError:
                raise ValueError('Invalid due date') from None
            # ISO also has basic (20260101) and week (2026-W01-1) forms. The app compares due dates as
            # YYYY-MM-DD strings and the UI date input only reads that form, so keep one canonical form.
            item['due_date'] = due
    item.setdefault('dismissed', False)
    if item.get('owner_person_id') is not None and not (isinstance(item['owner_person_id'], str) and re.fullmatch(r'[a-f0-9]{12}', item['owner_person_id'])):
        raise ValueError('Invalid WorkItem owner link')
    if item.get('destination_repository') is not None and not (isinstance(item['destination_repository'], str) and re.fullmatch(r'[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}', item['destination_repository'])):
        raise ValueError('Invalid WorkItem destination')
    item.setdefault('snoozed_until', None)
    if type(item['dismissed']) is not bool:
        raise ValueError('Invalid WorkItem disposition')
    for link in item['links']:
        if (not isinstance(link, dict) or not isinstance(link.get('meeting_id'), str)
                or not re.fullmatch(r'[a-f0-9]{32}', link['meeting_id'])
                or not isinstance(link.get('seen', {}), dict)):
            raise ValueError('Invalid WorkItem source link')
    if item['snoozed_until'] is not None:
        if dt.date.fromisoformat(item['snoozed_until']).isoformat() != item['snoozed_until']:
            raise ValueError('Invalid WorkItem snooze date')
    fields = ('text', 'status', 'owner', 'deadline', 'due_date') if item['kind'] == 'task' else ('text', 'status')
    item['field_authority'] = {field: 'user' if field in item.get('manual', []) or field == 'status'
                               else 'meeting_proposal' for field in fields}
    linked = {link['meeting_id'] for link in item.get('links', [])}
    evidence = {entry['id']: entry for entry in item.get('evidence', []) if entry.get('source_id') in linked}
    for link in item.get('links', []):
        source = dict(provider='meeting', account='local', external_id=link['meeting_id'])
        link['source'] = source
        quoted = link.get('seen', {}).get('task' if item['kind'] == 'task' else 'text')
        quote = quoted or item['text']
        snapshot = dict(source_id=link['meeting_id'], quote=quote, timestamp=link.get('evidence_timestamp'))
        revision = hashlib.sha256(canonical(snapshot).encode()).hexdigest()
        evidence[revision] = dict(snapshot, id=revision, provider='meeting', quote_kind='meeting_note' if quoted else 'item_text',
                                  revision=revision, revision_kind='mention_snapshot')
    item['evidence'] = list(evidence.values())
    return item


class WorkItemStore:
    def __init__(self, path: Path, export: Path):
        self.path, self.export = path, export
        path.parent.mkdir(parents=True, exist_ok=True)
        self._thread_lock = threading.RLock()
        self._lock_active = False
        with self.serialized():
            self._initialize()

    @contextmanager
    def serialized(self):
        # Keep database commits and the generated JSON projection in one writer
        # order. The lock is reentrant for snapshot/restore on this store.
        with self._thread_lock:
            if self._lock_active:
                yield
                return
            with self.path.with_suffix('.lock').open('a') as handle:
                fcntl.flock(handle, fcntl.LOCK_EX)
                self._lock_active = True
                try:
                    yield
                finally:
                    self._lock_active = False
                    fcntl.flock(handle, fcntl.LOCK_UN)

    def _initialize(self):
        export = self.export
        with closing(self.connect()) as db:
            version = db.execute('PRAGMA user_version').fetchone()[0]
            if version not in (0, 1, 2, 3):
                raise ValueError('This WorkItem database needs a newer app version')
            db.execute('PRAGMA journal_mode=WAL')
            db.executescript('''
                CREATE TABLE IF NOT EXISTS registry_meta (
                    id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, initialized INTEGER NOT NULL);
                INSERT OR IGNORE INTO registry_meta VALUES (1,0,0);
                CREATE TABLE IF NOT EXISTS work_items (
                    id TEXT PRIMARY KEY, kind TEXT NOT NULL, revision INTEGER NOT NULL, document TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS item_revisions (id TEXT PRIMARY KEY, revision INTEGER NOT NULL);
                INSERT OR IGNORE INTO item_revisions SELECT id, revision FROM work_items;
                CREATE TABLE IF NOT EXISTS graph_records (
                    collection TEXT NOT NULL, id TEXT NOT NULL, document TEXT NOT NULL,
                    PRIMARY KEY(collection,id));
                PRAGMA user_version=3;
            ''')
            initialized = db.execute('SELECT initialized FROM registry_meta WHERE id=1').fetchone()[0]
        if not initialized:
            data = dict(version=2, items={})
            if export.exists():
                try:
                    data = json.loads(export.read_text())
                    if not isinstance(data, dict) or not isinstance(data.get('items'), dict):
                        raise ValueError()
                    for item_id, item in data['items'].items():
                        if not isinstance(item, dict) or item.get('id') != item_id:
                            raise ValueError()
                        normalize(item)
                except (OSError, ValueError, TypeError, KeyError) as exc:
                    raise ValueError('Cannot migrate items.json. Restore a valid copy; the original file was kept.') from exc
                legacy = export.with_name('items.before-sqlite.json')
                if not legacy.exists():
                    shutil.copy2(export, legacy)
            self._save(data, 0)

    def connect(self):
        return sqlite3.connect(self.path, timeout=10)

    def load(self, repair_export=True):
        with self.serialized():
            return self._load(repair_export)

    def _load(self, repair_export):
        with closing(self.connect()) as db:
            db.execute('BEGIN')
            revision = db.execute('SELECT revision FROM registry_meta WHERE id=1').fetchone()[0]
            records = db.execute('SELECT id, document FROM work_items ORDER BY rowid').fetchall()
            graph = {name: {} for name in COLLECTIONS}
            for name, key, document in db.execute('SELECT collection,id,document FROM graph_records'):
                graph[name][key] = json.loads(document)
        data = dict(version=3, registry_revision=revision, items={key: json.loads(value) for key, value in records}, **graph)
        if not repair_export:
            return data, revision
        # A stale export can result from a crash after the database commit.
        # Edits to the current export are rejected instead of silently discarded.
        exported = None
        if self.export.exists():
            try:
                exported = json.loads(self.export.read_text())
            except ValueError:
                exported = None
            if isinstance(exported, dict) and type(exported.get('registry_revision')) is int and exported['registry_revision'] > revision:
                raise ValueError('items.json is newer than this database. Keep both files and restore a matching library.')
            if (isinstance(exported, dict) and exported.get('registry_revision') == revision
                    and any(exported.get(name, {}) != data[name] for name in ('items', *COLLECTIONS))):
                raise ValueError('items.json was edited outside the app. Keep that copy and reload from work-items.sqlite3.')
        if not self.export.exists() or exported != data:
            atomic_json(self.export, data)
        return data, revision

    # Set by the service: an unfinished change must come back before a new write (app/recovery.py). It is here, at the one
    # door to the database, because the registry and the work graph both write through it (2026-12-17).
    before_write = None

    def save(self, data, expected_revision):
        if self.before_write:
            self.before_write()
        with self.serialized():
            return self._save(data, expected_revision)

    def _save(self, data, expected_revision):
        # Mutate callers' documents only after commit; a failed transaction must
        # not publish revisions or partially normalized records in memory.
        prepared = {}
        for key, item in data['items'].items():
            if key != item.get('id'):
                raise ValueError('WorkItem ID does not match its registry key')
            prepared[key] = normalize(copy.deepcopy(item))
        for task in prepared.values():
            parent_id = task.get('parent_task_id')
            if parent_id:
                parent = prepared.get(parent_id)
                if task['kind'] != 'task' or not parent or parent['kind'] != 'task' or parent.get('parent_task_id'):
                    raise ValueError('Tasks support one main task and one level of subtasks')
        graph = {name: copy.deepcopy(data.get(name, {})) for name in COLLECTIONS}
        from .work_graph import validate_graph
        validate_graph(graph, prepared)
        for item in prepared.values():
            if any(key not in graph['source_evidence'] for key in item.get('source_evidence', [])):
                raise ValueError('Missing WorkItem source evidence')
            if item['kind'] == 'question' and item['status'] == 'answered' and not (item.get('answer') or '').strip():
                raise ValueError('An answered question needs its answer')
            if item['kind'] == 'question' and item['status'] == 'not_needed' and not (item.get('not_needed_reason') or '').strip():
                raise ValueError('A question that is not needed needs its reason')
        with closing(self.connect()) as db:
            try:
                db.execute('BEGIN IMMEDIATE')
                current, initialized = db.execute('SELECT revision,initialized FROM registry_meta WHERE id=1').fetchone()
                if current != expected_revision:
                    raise WorkItemConflict('Work items changed. Reload the list and try again.')
                old = {key: (revision, json.loads(document)) for key, revision, document in
                       db.execute('SELECT id, revision, document FROM work_items')}
                exported = None
                if initialized and self.export.exists():
                    try:
                        exported = json.loads(self.export.read_text())
                    except ValueError:
                        exported = None
                    if (isinstance(exported, dict) and exported.get('registry_revision') == current
                            and exported.get('items') != {key: document for key, (_, document) in old.items()}):
                        raise WorkItemConflict('items.json was edited outside the app. Keep that copy and restore the generated export before editing.')
                old_graph = {name: {} for name in COLLECTIONS}
                for name, key, document in db.execute('SELECT collection,id,document FROM graph_records'):
                    old_graph[name][key] = json.loads(document)
                if initialized and isinstance(exported, dict) and exported.get('registry_revision') == current and any(exported.get(name, {}) != old_graph[name] for name in COLLECTIONS):
                    raise WorkItemConflict('Work graph export changed outside the app.')
                counters = dict(db.execute('SELECT id, revision FROM item_revisions'))
                changed = not initialized or set(old) != set(prepared) or graph != old_graph
                for key, item in prepared.items():
                    previous_revision, previous = old.get(key, (0, {}))
                    comparable = dict(item)
                    comparable.pop('revision', None)
                    previous.pop('revision', None)
                    different = comparable != previous
                    item['revision'] = previous_revision + 1 if different else previous_revision
                    if key not in old:
                        imported_revision = data['items'][key].get('revision', 1)
                        if type(imported_revision) is not int or imported_revision < 1:
                            imported_revision = 1
                        item['revision'] = max(counters.get(key, 0) + 1, imported_revision)
                    if different:
                        changed = True
                        db.execute('INSERT OR REPLACE INTO work_items VALUES (?,?,?,?)',
                                   (key, item['kind'], item['revision'], canonical(item)))
                        db.execute('INSERT OR REPLACE INTO item_revisions VALUES (?,?)', (key, item['revision']))
                for key in old.keys() - prepared.keys():
                    db.execute('DELETE FROM work_items WHERE id=?', (key,))
                if graph != old_graph:
                    db.execute('DELETE FROM graph_records')
                    db.executemany('INSERT INTO graph_records VALUES (?,?,?)',
                        [(name, key, canonical(document)) for name in COLLECTIONS for key, document in graph[name].items()])
                revision = current + int(changed)
                db.execute('UPDATE registry_meta SET revision=?, initialized=1 WHERE id=1', (revision,))
                db.commit()
            except BaseException:
                db.rollback()
                raise
        for key, item in prepared.items():
            data['items'][key].clear()
            data['items'][key].update(item)
        data.update(version=3, registry_revision=revision, **graph)
        if changed or not self.export.exists():
            try:
                atomic_json(self.export, data)
            except OSError as problem:
                # The database has the change already, so the save succeeded. The next save or start writes the export again.
                print(f'items.json was not written: {problem}', flush=True)
        return revision
