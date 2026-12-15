"""Review acceptance: who accepted a result is saved with the done task and leaves when it reopens (2026-12-15)."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class ReviewAcceptanceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        self.s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(self.s.close)
        self.maria = self.s.save_person(dict(name='Maria'))['person']
        self.task = self.s.create_task(dict(request_id='a' * 32, text='Ship'))

    def change(self, **changes):
        current = self.s.items.items[self.task['id']]
        return self.s.update_item(current['id'], current['text'], changes, current['revision'])

    def test_accepted_by_is_saved_then_cleared_on_reopen_and_kept_in_history(self):
        self.change(workflow_state='review')
        done = self.change(workflow_state='done', reviewed_by_person_id=self.maria['id'])
        self.assertEqual(done['reviewed_by_person_id'], self.maria['id'])
        self.assertIn('reviewed_by_person_id', self.s.items.items[self.task['id']]['history'][-1]['changes'])
        row = next(r for r in self.s.item_list(light=True)['items'] if r['id'] == self.task['id'])
        self.assertEqual(row['reviewed_by_person_id'], self.maria['id'])
        reopened = self.change(workflow_state='todo')
        self.assertIsNone(reopened['reviewed_by_person_id'])
        self.assertEqual(self.s.items.items[self.task['id']]['history'][-1]['changes']['reviewed_by_person_id'], [self.maria['id'], None])

    def test_an_unknown_person_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'Choose an existing person'):
            self.change(workflow_state='done', reviewed_by_person_id='0' * 12)

    def test_the_acceptor_is_kept_only_when_a_review_becomes_done(self):
        # Review acceptance on every path (2026-12-16): a task that skips review has no acceptor.
        done = self.change(workflow_state='done', reviewed_by_person_id=self.maria['id'])
        self.assertIsNone(done.get('reviewed_by_person_id'))

    def test_the_bulk_bar_records_the_acceptor_of_review_tasks_only(self):
        other = self.s.create_task(dict(request_id='b' * 32, text='Write the notes'))
        self.change(workflow_state='review')
        rows = [dict(id=t['id'], revision=self.s.items.items[t['id']]['revision']) for t in (self.task, other)]
        self.s.bulk_update_tasks(dict(items=rows, request_id='c' * 32, changes=dict(workflow_state='done', reviewed_by_person_id=self.maria['id'])))
        self.assertEqual(self.s.items.items[self.task['id']]['reviewed_by_person_id'], self.maria['id'])
        self.assertEqual(self.s.items.items[self.task['id']]['history'][-1]['changes']['reviewed_by_person_id'], [None, self.maria['id']])
        self.assertIsNone(self.s.items.items[other['id']].get('reviewed_by_person_id'))
        self.assertEqual(self.s.items.items[other['id']]['workflow_state'], 'done')

    def test_the_bulk_bar_accepts_only_with_done(self):
        rows = [dict(id=self.task['id'], revision=self.task['revision'])]
        with self.assertRaisesRegex(ValueError, 'only when you mark them done'):
            self.s.bulk_update_tasks(dict(items=rows, request_id='d' * 32, changes=dict(workflow_state='todo', reviewed_by_person_id=self.maria['id'])))

    def test_a_daily_review_may_carry_the_acceptor(self):
        from app import daily
        self.assertIn('reviewed_by_person_id', daily.CHANGES)


if __name__ == '__main__':
    unittest.main()
