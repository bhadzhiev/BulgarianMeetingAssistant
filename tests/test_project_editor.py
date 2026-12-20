"""One project editor for New project and Edit project (2026-12-20). Only the name is required."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.work_items import WorkItemConflict
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)
        self.s = MeetingService(self.root / 'library', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(self.s.close)
        self.ana = self.s.save_person(dict(name='Ana'))['person']['id']

    def get(self, key):
        return self.s.projects.get('projects', key)


class ProjectEditorTests(Base):

    def test_a_new_project_takes_every_field_and_only_the_name_is_required(self):
        bare = self.s.create_project('Shed')
        self.assertEqual((bare['existing'], {k for k in self.get(bare['id'])}), (False, {'id', 'name'}))
        made = self.s.create_project('Garden', '#5b8def', 'Grow food', dict(owner_person_id=self.ana, start_date='2026-03-01', target_date='2026-09-30',
                                                                          other_names=['beds', 'Beds', 'Garden'], lifecycle='planning'))
        garden = self.get(made['id'])
        self.assertEqual(self.s.project_profile(garden), dict(name='Garden', color='#5b8def', goal='Grow food', owner_person_id=self.ana,
                                                              start_date='2026-03-01', target_date='2026-09-30', other_names=['Beds']))
        self.assertEqual(garden['lifecycle'], 'planning')
        again = self.s.create_project('garden', profile=dict(target_date='2027-01-01'))
        self.assertEqual((again['id'], again['existing'], self.get(made['id'])['target_date']), (made['id'], True, '2026-09-30'))

    def test_a_bad_field_saves_nothing(self):
        count = len(self.s.projects.data['projects'])
        for profile, message in ((dict(start_date='2026-10-01', target_date='2026-01-01'), 'start date is after'), (dict(lifecycle='completed'), 'Planning or Active'),
                                 (dict(owner_person_id='f' * 12), 'no longer exists'), (dict(members=[]), 'Invalid project details')):
            with self.assertRaisesRegex(ValueError, message):
                self.s.create_project('Pond', profile=profile)
        self.assertEqual(len(self.s.projects.data['projects']), count)

    def test_edit_saves_all_fields_at_once_and_checks_a_concurrent_change(self):
        key = self.s.create_project('Garden', goal='Grow food')['id']
        other = self.s.create_project('Pond')['id']
        expected = self.s.project_profile(self.get(key))
        self.s.save_project_profile(dict(id=key, expected=expected, values=dict(name='Kitchen garden', goal='', owner_person_id=self.ana, other_names=['Beds'])))
        garden = self.get(key)
        self.assertEqual((garden['name'], garden.get('goal'), garden['owner_person_id'], garden['other_names']), ('Kitchen garden', None, self.ana, ['Beds']))
        with self.assertRaises(WorkItemConflict):
            self.s.save_project_profile(dict(id=key, expected=expected, values=dict(goal='Late')))
        before = self.s.project_profile(self.get(key))
        with self.assertRaisesRegex(ValueError, 'already has this name'):
            self.s.save_project_profile(dict(id=key, values=dict(goal='Changed', name='Pond')))
        self.assertEqual(self.s.project_profile(self.get(key)), before, 'a refused name keeps the goal as it was')
        with self.assertRaisesRegex(ValueError, 'Invalid project details'):
            self.s.save_project_profile(dict(id=key, values=dict(lifecycle='planning')))
        self.s.change_scope('projects', other, 'archive')
        with self.assertRaisesRegex(ValueError, 'Pond is archived'):
            self.s.save_project_profile(dict(id=other, values=dict(goal='Fish')))


class RepositoryAddressTests(Base):
    """GitHub addresses (2026-12-20): what people paste becomes owner/name; other hosts and paths are refused."""

    def test_pasted_addresses_become_owner_and_name(self):
        from app.github_source import normalize_repo
        for value in ('org/print', ' https://github.com/org/print ', 'https://github.com/org/print.git', 'git@github.com:org/print.git', 'https://www.github.com/org/print/'):
            self.assertEqual(normalize_repo(value), 'org/print', value)
        for value in ('https://gitlab.com/org/print', 'https://github.com/org/print/issues', 'http://github.com/org/print', 'org', 'https://github.com/org', None):
            with self.assertRaises(ValueError, msg=value):
                normalize_repo(value)

    def test_a_new_project_links_its_repositories_and_settings_take_addresses(self):
        made = self.s.create_project('Print', profile=dict(repositories=['https://github.com/org/print.git', 'git@github.com:ORG/print.git', 'org/labels']))
        self.assertEqual(self.get(made['id'])['repositories'], ['org/print', 'org/labels'])
        with self.assertRaisesRegex(ValueError, 'github.com address'):
            self.s.create_project('Docs', profile=dict(repositories=['https://gitlab.com/org/docs']))
        self.assertFalse(any(p['name'] == 'Docs' for p in self.s.projects.data['projects']), 'a refused repository makes no project')
        with self.assertRaisesRegex(ValueError, 'Invalid project details'):
            self.s.save_project_profile(dict(id=made['id'], values=dict(repositories=['org/other'])))
        self.s.set_project_repositories(made['id'], ['https://github.com/org/print', 'https://github.com/org/site'])
        self.assertEqual(self.get(made['id'])['repositories'], ['org/print', 'org/site'])


if __name__ == '__main__':
    unittest.main()
