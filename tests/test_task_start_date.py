"""Task start date: saved, checked against the due date, and in the history (2026-12-15)."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.work_items import normalize
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class TaskStartDateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        self.s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(self.s.close)
        self.task = self.s.create_task(dict(request_id='a' * 32, text='Ship', due_date='2026-12-20'))

    def change(self, **changes):
        current = self.s.items.items[self.task['id']]
        return self.s.update_item(current['id'], current['text'], changes, current['revision'])

    def test_save_clear_and_the_history(self):
        saved = self.change(start_date='2026-12-16')
        self.assertEqual(saved['start_date'], '2026-12-16')
        self.assertEqual(self.s.items.items[self.task['id']]['history'][-1]['changes']['start_date'], [None, '2026-12-16'])
        row = next(r for r in self.s.item_list(light=True)['items'] if r['id'] == self.task['id'])
        self.assertEqual(row['start_date'], '2026-12-16')
        self.assertIsNone(self.change(start_date=None)['start_date'])

    def test_the_start_is_not_after_the_due_date(self):
        with self.assertRaisesRegex(ValueError, 'start date is after the due date'):
            self.change(start_date='2026-12-21')
        self.change(start_date='2026-12-18')
        with self.assertRaisesRegex(ValueError, 'start date is after the due date'):
            self.change(due_date='2026-12-17')
        # Both in one save: the new pair is checked.
        self.assertEqual(self.change(start_date='2027-01-05', due_date='2027-01-10')['start_date'], '2027-01-05')
        with self.assertRaisesRegex(ValueError, 'YYYY-MM-DD'):
            self.change(start_date='05.01.2027')

    def test_new_task_keeps_its_start_date(self):
        made = self.s.create_task(dict(request_id='b' * 32, text='Plan', due_date='2026-12-20', start_date='2026-12-16'))
        self.assertEqual((made['start_date'], 'start_date' in self.s.items.items[made['id']]['manual']), ('2026-12-16', True))
        with self.assertRaisesRegex(ValueError, 'start date is after the due date'):
            self.s.create_task(dict(request_id='c' * 32, text='Plan', due_date='2026-12-20', start_date='2026-12-21'))
        with self.assertRaisesRegex(ValueError, 'YYYY-MM-DD'):
            self.s.create_task(dict(request_id='d' * 32, text='Plan', start_date='16.12.2026'))
        self.assertNotIn('start_date', self.s.items.items[self.task['id']])

    def test_a_damaged_saved_start_date_is_refused_on_load(self):
        base = dict(self.s.items.items[self.task['id']])
        for bad in ('2026-1-5', 20261216, '2026-W51-1'):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                normalize(dict(base, start_date=bad))


if __name__ == '__main__':
    unittest.main()
