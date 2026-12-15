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


if __name__ == '__main__':
    unittest.main()
