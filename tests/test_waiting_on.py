"""Waiting on (2026-12-15): who or what a waiting or blocked task waits for, a team member or a short text."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.workload import build
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class WaitingOnTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        self.s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(self.s.close)
        self.maria = self.s.save_person(dict(name='Maria'))['person']
        self.task = self.s.create_task(dict(request_id='a' * 32, text='Confirm the XML structure'))

    def change(self, **changes):
        current = self.s.items.items[self.task['id']]
        return self.s.update_item(current['id'], current['text'], changes, current['revision'])

    def test_a_person_or_a_text_and_one_replaces_the_other(self):
        saved = self.change(workflow_state='blocked', waiting_on='  SAP consultants ')
        self.assertEqual((saved['waiting_on'], saved.get('waiting_on_person_id')), ('SAP consultants', None))
        self.assertEqual(self.s._waiting_name(saved), 'SAP consultants')
        saved = self.change(waiting_on_person_id=self.maria['id'])
        self.assertEqual((saved['waiting_on'], saved['waiting_on_person_id']), (None, self.maria['id']))
        self.assertEqual(self.s._waiting_name(saved), 'Maria')
        self.assertEqual(self.s.items.items[self.task['id']]['history'][-1]['changes']['waiting_on'], ['SAP consultants', None])
        row = next(r for r in self.s.item_list(light=True)['items'] if r['id'] == self.task['id'])
        self.assertEqual(row['waiting_on_person_id'], self.maria['id'])

    def test_leaving_waiting_or_blocked_clears_it(self):
        self.change(workflow_state='waiting', waiting_on='The customer')
        for state in ('in_progress', 'done'):
            with self.subTest(state=state):
                self.change(workflow_state='waiting', waiting_on='The customer')
                saved = self.change(workflow_state=state)
                self.assertEqual((saved.get('waiting_on'), saved.get('waiting_on_person_id')), (None, None))
        self.change(workflow_state='todo')
        self.assertIsNone(self.change(waiting_on='Nobody')['waiting_on'], 'only while the task waits')

    def test_bad_values_are_refused(self):
        self.change(workflow_state='blocked')
        with self.assertRaisesRegex(ValueError, 'Choose an existing person'):
            self.change(waiting_on_person_id='f' * 12)
        with self.assertRaisesRegex(ValueError, 'up to 160 characters'):
            self.change(waiting_on='x' * 161)
        with self.assertRaisesRegex(ValueError, 'must be text'):
            self.change(waiting_on=5)

    def test_workload_and_the_weekly_review_show_it(self):
        self.change(workflow_state='blocked', waiting_on='SAP consultants', owner_person_id=self.maria['id'])
        week = self.s.weekly_review()
        self.assertEqual(week['sections']['blocked'][0]['detail'], 'Blocked on SAP consultants')
        tasks = [dict(id='t', kind='task', text='T', status='open', workflow_state='blocked', acceptance_state='accepted', waiting_on='SAP')]
        row = build([dict(id='m')], tasks, lambda t: 'm', '2026-12-15')['members'][0]['tasks'][0]
        self.assertEqual((row['waiting_on'], row['waiting_on_person_id']), ('SAP', None))


if __name__ == '__main__':
    unittest.main()
