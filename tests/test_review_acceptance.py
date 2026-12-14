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


if __name__ == '__main__':
    unittest.main()
