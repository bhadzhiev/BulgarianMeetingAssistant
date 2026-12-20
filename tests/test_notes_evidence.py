"""Evidence from the saved notes (2026-12-20): a task, a link and project evidence from a passage of the notes."""
from pathlib import Path
import tempfile
import unittest

from app import task_draft
from app.service import MeetingService
from app.storage import atomic_json
from app.work_items import WorkItemConflict
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class NotesEvidenceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.s.settings.update(summarizer='local', local_ai_model='synthetic')
        self.mid = self.s.library.create('Garden round', 'audio', self.s.settings)['id']
        self.s.library.update(self.mid, status='ready')
        atomic_json(self.s.library.directory(self.mid) / 'transcript.json', [dict(start=0, end=8, speaker='Ana', text='Water the beds.'), dict(start=8, end=16, speaker='Ben', text='Fix the pump.')])
        self.notes([dict(text='The beds need water every morning', evidence_timestamp='00:00:08'), dict(text='The pump leaks', evidence_timestamp=None)])
        self.project = self.s.create_project('Garden')['id']

    def notes(self, summary):
        self.s.edit(self.mid, dict(minutes_revision=self.s._minutes_revision(self.s.library.directory(self.mid)), minutes=dict(summary=summary, tasks=[], decisions=[], open_questions=[])))

    def body(self, **more):
        body = dict(provider='notes', id=self.mid, revision=self.s.detail(self.mid)['minutes_revision'], lines=[dict(field='summary', index=0)], **more)
        body['preview_token'] = task_draft.preview(self.s, body)['preview_token']
        return body

    def test_a_task_from_the_notes_keeps_the_quote_the_version_and_the_moment(self):
        key = task_draft.create(self.s, dict(self.body(quote='need water every'), title='Water daily', operation_id='a' * 32))['item_id']
        item = self.s.items.items[key]
        self.assertEqual((item['links'][0]['meeting_id'], item['links'][0]['evidence_timestamp']), (self.mid, '00:00:08'))
        evidence = self.s.items.data['source_evidence'][item['source_evidence'][0]]
        self.assertEqual(evidence['quote'], 'need water every')
        self.assertEqual(evidence['locator']['notes'], [dict(field='summary', index=0)])
        # A quote that is not in the lines falls back to the lines themselves.
        other = task_draft.create(self.s, dict(self.body(quote='words that were never said'), title='Other', operation_id='b' * 32))['item_id']
        self.assertEqual(self.s.items.data['source_evidence'][self.s.items.items[other]['source_evidence'][0]]['quote'], 'The beds need water every morning')
        from app.task_progress import build
        self.assertFalse(any(e.get('notes_changed') for e in build(self.s, key)['events']))
        self.notes([dict(text='Water twice a week', evidence_timestamp='00:00:08')])
        self.assertTrue(any(e.get('notes_changed') for e in build(self.s, key)['events']), 'the task says that the notes changed')
        self.assertEqual(self.s.items.data['source_evidence'][item['source_evidence'][0]]['quote'], 'need water every', 'the quote stays')

    def test_link_to_an_existing_task_keeps_its_facts(self):
        task = self.s.create_task(dict(text='Garden care', request_id='c' * 32, owner='Ana', due_date='2026-12-30'))
        task_draft.create(self.s, dict(self.body(link_only=True), title='Link source evidence', target_id=task['id'], target_revision=task['revision'], operation_id='d' * 32))
        item = self.s.items.items[task['id']]
        self.assertEqual((item['text'], item['owner'], item['due_date'], len(item['source_evidence'])), ('Garden care', 'Ana', '2026-12-30', 1))

    def test_stale_notes_and_bad_lines_are_refused(self):
        old = self.body()
        self.notes([dict(text='Changed', evidence_timestamp=None)])
        with self.assertRaisesRegex(WorkItemConflict, 'notes changed'):
            task_draft.preview(self.s, {k: v for k, v in old.items() if k != 'preview_token'})
        for lines in ([], [dict(field='summary', index=9)], [dict(field='nothing', index=0)]):
            with self.assertRaises((ValueError, WorkItemConflict)):
                task_draft.preview(self.s, dict(provider='notes', id=self.mid, revision=self.s.detail(self.mid)['minutes_revision'], lines=lines))

    def test_add_to_project_saves_the_passage_as_project_evidence(self):
        row = self.s.conversations.attach(dict(provider='notes', meeting_id=self.mid, revision=self.s.detail(self.mid)['minutes_revision'], lines=[dict(field='summary', index=1)], quote='pump', project_ids=[self.project]))
        self.assertEqual((row['kind'], row['text'], row['stale']), ('notes', 'pump', False))
        self.assertEqual([c['id'] for c in self.s.project_workspace(self.project)['conversations']], [row['id']])
        self.notes([dict(text='New wording', evidence_timestamp=None), dict(text='The pump leaks', evidence_timestamp=None)])
        self.assertFalse(self.s.conversations.attachment(row['id'])['stale'], 'another line changed; the quoted one did not')
        self.notes([dict(text='New wording', evidence_timestamp=None), dict(text='The pump was replaced', evidence_timestamp=None)])
        self.assertTrue(self.s.conversations.attachment(row['id'])['stale'])
        self.s.change_scope('projects', self.project, 'lifecycle', value='completed')
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.conversations.attach(dict(provider='notes', meeting_id=self.mid, revision=self.s.detail(self.mid)['minutes_revision'], lines=[dict(field='summary', index=0)], project_ids=[self.project]))

    def test_two_passages_of_one_transcript_make_two_tasks(self):
        # Before 2026-12-20 the second selection of the same transcript version was refused as "different content".
        revision = self.s.detail(self.mid)['transcript_revision']
        made = []
        for n, (first, last) in enumerate([(0, 0), (1, 1)]):
            body = dict(provider='meeting', id=self.mid, revision=revision, first=first, last=last)
            body['preview_token'] = task_draft.preview(self.s, body)['preview_token']
            made.append(task_draft.create(self.s, dict(body, title=f'Task {n}', operation_id=f'{n + 10:x}' * 32))['item_id'])
        self.assertEqual(len(set(made)), 2)


if __name__ == '__main__':
    unittest.main()
