"""Project lifecycle (2026-12-16): the stage is the person's choice, separate from health and archive; it closes nothing."""
from pathlib import Path
import datetime as dt
import json
import tempfile
import unittest

from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class ProjectLifecycleTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)
        self.s = MeetingService(self.root / 'library', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(self.s.close)
        self.project = self.s.create_project('Platform')['id']

    def stage(self, value):
        return next(p for p in self.s.change_scope('projects', self.project, 'lifecycle', value=value)['projects']['projects'] if p['id'] == self.project)

    def test_the_stage_is_saved_with_its_day_and_active_is_the_default(self):
        self.assertNotIn('lifecycle', self.s.projects.get('projects', self.project))
        held = self.stage('on_hold')
        self.assertEqual((held['lifecycle'], held['lifecycle_at']), ('on_hold', dt.date.today().isoformat()))
        self.assertNotIn('lifecycle', self.stage('active'))
        with self.assertRaisesRegex(ValueError, 'Choose a project stage'):
            self.stage('paused')

    def test_only_the_menu_transitions_are_allowed(self):
        # The stage changes of the project ⋯ menu (2026-12-20); Reopen and Resume make the project Active.
        refused = lambda value, text: self.assertRaisesRegex(ValueError, text, self.stage, value)
        refused('planning', 'cannot go from Active to Planning')
        self.stage('completed'); refused('planning', 'from Completed to Planning'); refused('on_hold', 'from Completed to On hold'); refused('cancelled', 'from Completed to Cancelled')
        self.assertNotIn('lifecycle', self.stage('active'))
        self.stage('on_hold'); self.stage('cancelled'); refused('completed', 'from Cancelled to Completed')
        self.stage('active')
        plan = self.s.create_project('Pilot', profile=dict(lifecycle='planning'))['id']
        refused_plan = lambda value: self.assertRaises(ValueError, self.s.change_scope, 'projects', plan, 'lifecycle', value=value)
        refused_plan('completed')
        for value in ('on_hold', 'cancelled', 'active'):
            self.s.change_scope('projects', plan, 'lifecycle', value=value) if value != 'cancelled' else None
        self.assertNotIn('lifecycle', self.s.projects.get('projects', plan))

    def test_completing_closes_no_task_and_keeps_the_archive_separate(self):
        task = self.s.create_task(dict(request_id='a' * 32, text='Order the servers'))
        self.s.update_item(task['id'], task['text'], dict(project_ids=[self.project]), task['revision'])
        project = self.stage('completed')
        self.assertEqual(project['lifecycle'], 'completed')
        self.assertFalse(project.get('archived'))
        self.assertEqual(self.s.items.items[task['id']]['status'], 'open')
        card = next(p for p in self.s.project_workspace(self.project)['projects'] if p['id'] == self.project)
        self.assertEqual((card['lifecycle'], card['open_tasks']), ('completed', 1))
        self.s.change_scope('projects', self.project, 'archive')
        self.assertEqual(self.s.projects.get('projects', self.project)['lifecycle'], 'completed')

    def test_a_restore_keeps_the_stage_and_a_bad_file_is_refused(self):
        self.stage('cancelled')
        data = dict(projects=[dict(self.s.projects.get('projects', self.project))], series=[])
        other = MeetingService(self.root / 'other', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(other.close)
        other.projects.merge(data)
        restored = next(p for p in other.projects.data['projects'] if p['name'] == 'Platform')
        self.assertEqual(restored['lifecycle'], 'cancelled')
        path = self.root / 'library' / 'projects.json'
        saved = json.loads(path.read_text()); saved['projects'][0]['lifecycle'] = 'active'
        with self.assertRaisesRegex(ValueError, 'Invalid project lifecycle'):
            self.s.projects._valid_library(saved)

    def test_a_completed_project_offers_active_only_for_later_work(self):
        s = self.s
        def task(text, n):
            # A completed project takes no new task (2026-12-20): later work comes from older data or a restored backup.
            made = s.create_task(dict(text=text, request_id=str(n) * 32))
            s.items.items[made['id']]['project_ids'] = [self.project]; s.items.save()
            return made
        def new():
            return [(t['text'], t['reason']) for t in next(p for p in s.project_workspace(self.project)['projects'] if p['id'] == self.project).get('new_work', [])]
        task('Known open work', 1)
        self.stage('completed')
        self.assertEqual(new(), [])
        task('Later work', 2)
        self.assertEqual(new(), [('Later work', 'New')])
        self.assertEqual(s.projects.get('projects', self.project)['lifecycle'], 'completed')
        s.change_scope('projects', self.project, 'lifecycle_keep')
        self.assertEqual(new(), [])
        task('Even later', 3)
        self.assertEqual(new(), [('Even later', 'New')])
        self.assertNotIn('lifecycle_known', self.stage('active'))
        self.assertEqual(new(), [])
        with self.assertRaisesRegex(ValueError, 'not completed'):
            s.change_scope('projects', self.project, 'lifecycle_keep')

    def test_reopened_work_counts_and_a_cancelled_project_offers_nothing(self):
        from app.project_overview import work_after_completion
        row = lambda key, **more: dict(dict(id=key, kind='task', text=key, status='open', workflow_state='todo', created='2020-01-01T08:00:00+00:00'), **more)
        tasks = [row('known'), row('back'), row('old meeting'), row('done', workflow_state='done'), row('idea', acceptance_state='proposed')]
        closed = dict(lifecycle='completed', lifecycle_known=['known'])
        self.assertEqual([(t['id'], t['reason']) for t in work_after_completion(closed, tasks, lambda t: t['id'] == 'back')], [('back', 'Reopened'), ('old meeting', 'New')])
        for other in (dict(closed, lifecycle='cancelled'), dict(lifecycle='completed')):
            self.assertEqual(work_after_completion(other, tasks, lambda t: False), [])


if __name__ == '__main__':
    unittest.main()
