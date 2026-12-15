"""Project owner and dates (2026-12-15): saved details, the schedule by code, and a deleted owner."""
from pathlib import Path
import tempfile
import unittest

from app.milestones import schedule
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TODAY = '2026-12-15'


def task(id, **fields):
    return dict(dict(id=id, kind='task', status='open', workflow_state='todo', acceptance_state='accepted'), **fields)


class ScheduleTests(unittest.TestCase):
    def test_each_state_and_its_notes(self):
        self.assertEqual(schedule({}, [], [], TODAY), dict(state='none', notes=[]))
        self.assertEqual(schedule(dict(start_date='2026-12-20'), [], [], TODAY), dict(state='set', notes=['Starts in 5 days']))
        self.assertEqual(schedule(dict(target_date='2026-12-31'), [task('a', due_date='2026-12-20')], [], TODAY),
                         dict(state='set', notes=['16 days to the target date']))
        self.assertEqual(schedule(dict(target_date=TODAY), [], [], TODAY)['notes'], ['Target today'])
        self.assertEqual(schedule(dict(start_date='2026-12-16', target_date='2026-12-16'), [], [], TODAY)['notes'], ['Starts tomorrow', '1 day to the target date'])
        self.assertEqual(schedule(dict(target_date='2026-12-14'), [task('a')], [], TODAY)['notes'], ['The target date passed 1 day ago with 1 open task'])
        self.assertEqual(schedule(dict(target_date='2026-12-31'), [task('a', due_date='2027-01-05')],
                                  [dict(name='Pilot', target_date='2027-01-10', reached=False), dict(name='Old', target_date='2027-01-10', reached=True)], TODAY),
                         dict(state='at_risk', notes=['16 days to the target date', '1 open task is due after the target date', 'The milestone Pilot targets after the project end']))
        self.assertEqual(schedule(dict(target_date='2026-12-10'), [task('a'), task('b', status='done', workflow_state='done')], [], TODAY),
                         dict(state='late', notes=['The target date passed 5 days ago with 1 open task']))
        self.assertEqual(schedule(dict(target_date='2026-12-10'), [], [], TODAY), dict(state='set', notes=['The target date passed 5 days ago']))


class ProjectDetailsServiceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)
        self.s = MeetingService(self.root / 'library', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(self.s.close)
        self.project = self.s.create_project('Platform')['id']
        self.maria = self.s.save_person(dict(name='Maria'))['person']

    def change(self, **value):
        return self.s.change_scope('projects', self.project, 'details', value=value)

    def test_task_start_dates_are_counted_without_changing_the_state(self):
        tasks = [task('missed', start_date='2026-12-10'), task('today', start_date=TODAY), task('soon', start_date='2026-12-16'),
                 task('week', start_date='2026-12-22'), task('far', start_date='2026-12-23'),
                 task('begun', start_date='2026-12-10', workflow_state='in_progress'), task('closed', start_date='2026-12-10', status='done', workflow_state='done')]
        self.assertEqual(schedule({}, tasks, [], TODAY), dict(state='none', notes=['1 task not started on time', '2 tasks start in the next 7 days']))
        self.assertEqual(schedule({}, tasks[:3] + [task('two', start_date='2026-12-01')], [], TODAY)['notes'],
                         ['2 tasks not started on time', '1 task starts in the next 7 days'])

    def test_save_clear_and_refuse(self):
        self.change(owner_person_id=self.maria['id'], start_date='2026-12-01', target_date='2027-03-31')
        project = self.s.projects.get('projects', self.project)
        self.assertEqual((project['owner_person_id'], project['start_date'], project['target_date']), (self.maria['id'], '2026-12-01', '2027-03-31'))
        for value, message in ((dict(start_date='2027-04-01', target_date='2027-03-31'), 'after the target date'),
                               (dict(target_date='31.03.2027'), 'YYYY-MM-DD'), (dict(owner_person_id='0' * 12), 'no longer exists'),
                               (dict(owner_person_id='Maria'), 'no longer exists')):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, message):
                self.change(**value)
        with self.assertRaisesRegex(ValueError, 'Invalid change'):
            self.s.change_scope('series', 'x', 'details', value={})
        self.change(owner_person_id='', start_date='', target_date=None)
        project = self.s.projects.get('projects', self.project)
        self.assertFalse({'owner_person_id', 'start_date', 'target_date'} & set(project))

    def test_the_workspace_card_has_the_schedule_and_a_deleted_owner_is_cleared(self):
        self.change(owner_person_id=self.maria['id'], target_date='2027-03-31')
        card = next(p for p in self.s.project_workspace(self.project)['projects'] if p['id'] == self.project)
        self.assertEqual(card['schedule']['state'], 'set')
        self.s.delete_person(self.maria['id'], self.maria['revision'])
        project = self.s.projects.get('projects', self.project)
        self.assertNotIn('owner_person_id', project)
        self.assertEqual(project['target_date'], '2027-03-31')

    def test_a_restore_keeps_the_details(self):
        self.change(owner_person_id=self.maria['id'], start_date='2026-12-01', target_date='2027-03-31')
        data = dict(projects=[dict(self.s.projects.get('projects', self.project))], series=[])
        other = MeetingService(self.root / 'other', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(other.close)
        other.projects.merge(data)
        restored = next(p for p in other.projects.data['projects'] if p['name'] == 'Platform')
        self.assertEqual((restored['start_date'], restored['target_date'], restored['owner_person_id']), ('2026-12-01', '2027-03-31', self.maria['id']))


if __name__ == '__main__':
    unittest.main()
