"""Project stages through archive, restore, backups and older files (2026-12-20)."""
import json
from pathlib import Path
import tempfile
import unittest

from app.projects import Projects
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class LifecycleBackupTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)
        self.s = self.library('library')
        self.garden, self.pond = (self.s.create_project(name)['id'] for name in ('Garden', 'Pond'))
        meeting = self.s.library.create('Pump check', 'in_person', {})['id']
        self.s.library.update(meeting, status='ready', project_id=self.garden)
        self.meeting = meeting
        self.task = self.s.create_task(dict(text='Clean the filter', request_id='a' * 32, project_id=self.garden))['id']
        self.s.change_scope('projects', self.garden, 'lifecycle', value='completed')
        self.stone = self.s.change_milestone(dict(project_id=self.pond, action='add', name='Fish in'))['id']
        self.risk = self.s.change_risk(dict(project_id=self.pond, action='add', text='Frost', impact='low'))['id']
        self.s.change_scope('projects', self.pond, 'lifecycle', value='on_hold')
        self.s.change_scope('projects', self.pond, 'archive')

    def library(self, name):
        service = MeetingService(self.root / name, PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups')
        self.addCleanup(service.close)
        return service

    def restored(self, other):
        other.restore_backup(self.s.create_backup()['created']['name'])
        return {p['name']: p for p in other.projects.data['projects']}

    def test_a_backup_keeps_the_stage_the_archive_and_the_work(self):
        before = dict(self.s.projects.get('projects', self.garden))
        other = self.library('other')
        projects = self.restored(other)
        garden, pond = projects['Garden'], projects['Pond']
        self.assertEqual({k: garden.get(k) for k in ('lifecycle', 'lifecycle_at', 'lifecycle_known')},
                         {k: before.get(k) for k in ('lifecycle', 'lifecycle_at', 'lifecycle_known')})
        self.assertEqual((pond['lifecycle'], pond['archived']), ('on_hold', True))
        self.assertEqual(other.library.get(self.meeting)['project_id'], garden['id'])
        self.assertEqual(other.items.items[self.task]['project_ids'], [garden['id']])
        # Restored work is history, not new work; the stage still refuses new work after the restore.
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            other.create_task(dict(text='Late work', request_id='b' * 32, project_id=garden['id']))
        card = next(p for p in other.project_workspace(garden['id'])['projects'] if p['id'] == garden['id'])
        self.assertEqual(card.get('new_work'), [])

    def test_a_restore_joins_a_local_project_of_the_same_name_and_keeps_its_stage(self):
        other = self.library('other')
        local = other.create_project('garden')['id']
        projects = self.restored(other)
        self.assertEqual(projects['garden']['id'], local)
        self.assertNotIn('lifecycle', projects['garden'], 'the local stage stays; the archive never finishes a live project')
        self.assertEqual(other.items.items[self.task]['project_ids'], [local])

    def test_an_archived_project_is_restored_first_and_keeps_its_stage(self):
        with self.assertRaisesRegex(ValueError, 'Pond is archived. Restore it before you change it'):
            self.s.change_scope('projects', self.pond, 'rename', name='Lake')
        for action, value in (('lifecycle', 'active'), ('goal', 'Fish'), ('color', '#112233')):
            with self.assertRaisesRegex(ValueError, 'Pond is archived'):
                self.s.change_scope('projects', self.pond, action, value=value)
        with self.assertRaisesRegex(ValueError, 'Pond is archived'):
            self.s.set_project_repositories(self.pond, ['garden/pump'])
        # Its milestones and risks stay as they were too (2026-12-20).
        for change in (lambda: self.s.change_milestone(dict(project_id=self.pond, action='reach', id=self.stone)),
                       lambda: self.s.change_risk(dict(project_id=self.pond, action='close', id=self.risk))):
            with self.assertRaisesRegex(ValueError, 'Pond is archived. Restore it before you change it'):
                change()
        self.s.change_scope('projects', self.pond, 'restore')
        self.s.change_milestone(dict(project_id=self.pond, action='reach', id=self.stone))
        pond = self.s.projects.get('projects', self.pond)
        self.assertEqual((pond['lifecycle'], pond.get('archived')), ('on_hold', False))
        self.s.change_scope('projects', self.pond, 'rename', name='Lake')
        with self.assertRaisesRegex(ValueError, 'Lake is On hold'):
            self.s.create_task(dict(text='Feed the fish', request_id='c' * 32, project_id=self.pond))


class OlderFileTests(unittest.TestCase):
    def test_older_files_load_and_follow_the_rules(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'projects.json'
            path.write_text(json.dumps(dict(projects=[dict(id='a' * 12, name='Old'), dict(id='b' * 12, name='Plan', lifecycle='planning'),
                                                      dict(id='c' * 12, name='Done', lifecycle='completed')], series=[])))
            store = Projects(path)
            self.assertEqual([p['name'] for p in store.data['projects']], ['Old', 'Plan', 'Done'])
            store.require_work(['a' * 12, 'b' * 12])
            with self.assertRaisesRegex(ValueError, 'Done is Completed'):
                store.require_work(['c' * 12])
            # A stage without its day allows no historical correction.
            with self.assertRaisesRegex(ValueError, 'Done is Completed'):
                store.require_meeting('c' * 12, '2000-01-01T09:00:00+00:00')


if __name__ == '__main__':
    unittest.main()
