"""A task that left Done carries reopened_at (2026-12-16); a started task that needs it shows a fact, its state stays."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class ReopenedDependencyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        self.s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(self.s.close)

    def change(self, task, **changes):
        current = self.s.items.items[task['id']]
        return self.s.update_item(current['id'], current['text'], changes, current['revision'])

    def row(self, task):
        return next(r for r in self.s.item_list(light=True)['items'] if r['id'] == task['id'])

    def test_reopened_at_marks_only_an_open_task_that_was_done(self):
        a = self.s.create_task(dict(request_id='a' * 32, text='Order the servers'))
        b = self.s.create_task(dict(request_id='b' * 32, text='Install the servers'))
        self.change(b, depends_on=[a['id']], workflow_state='in_progress')
        self.assertIsNone(self.row(a)['reopened_at'])
        self.change(a, workflow_state='done')
        self.assertIsNone(self.row(a)['reopened_at'])
        self.change(a, workflow_state='todo')
        self.assertTrue(self.row(a)['reopened_at'])
        self.assertEqual(self.s.items.items[b['id']]['workflow_state'], 'in_progress')
        self.change(a, workflow_state='done')
        self.assertIsNone(self.row(a)['reopened_at'])

    def test_return_for_correction_keeps_the_reason_and_clears_the_acceptor(self):
        maria = self.s.save_person(dict(name='Maria'))['person']
        task = self.s.create_task(dict(request_id='c' * 32, text='Ship'))
        self.change(task, workflow_state='review')
        self.change(task, workflow_state='done', reviewed_by_person_id=maria['id'])
        self.change(task, workflow_state='review')
        back = self.change(task, workflow_state='in_progress', update_note='Returned for correction: add the logs')
        self.assertEqual(back['workflow_state'], 'in_progress')
        self.assertIsNone(back.get('reviewed_by_person_id'))
        self.assertEqual(self.s.items.items[task['id']]['history'][-1]['text'], 'Returned for correction: add the logs')


if __name__ == '__main__':
    unittest.main()
