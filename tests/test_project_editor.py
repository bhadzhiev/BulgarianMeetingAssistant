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
        self.assertEqual({k for k in self.get(bare['id'])}, {'id', 'name'})
        made = self.s.create_project('Garden', '#5b8def', 'Grow food', dict(owner_person_id=self.ana, start_date='2026-03-01', target_date='2026-09-30',
                                                                          other_names=['beds', 'Beds', 'Garden'], lifecycle='planning'))
        garden = self.get(made['id'])
        self.assertEqual(self.s.project_profile(garden), dict(name='Garden', color='#5b8def', goal='Grow food', owner_person_id=self.ana,
                                                              start_date='2026-03-01', target_date='2026-09-30', other_names=['Beds'],
                                                              description=None, short_code=None, links=[], repositories=[], kind='delivery'))
        self.assertEqual(garden['lifecycle'], 'planning')
        # A name in use is refused, so the editor keeps the draft; the existing project does not change (2026-12-20).
        with self.assertRaisesRegex(ValueError, 'A project named Garden already exists. Your entries are not saved'):
            self.s.create_project('garden', profile=dict(target_date='2027-01-01'))
        self.assertEqual(self.get(made['id'])['target_date'], '2026-09-30')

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
        # Edit saves the repositories with the rest (2026-12-20); a concurrent change is refused.
        expected = self.s.project_profile(self.get(made['id']))
        self.s.save_project_profile(dict(id=made['id'], expected=expected, values=dict(repositories=['git@github.com:org/print.git', 'org/other'])))
        self.assertEqual(self.get(made['id'])['repositories'], ['org/print', 'org/other'])
        with self.assertRaises(WorkItemConflict):
            self.s.save_project_profile(dict(id=made['id'], expected=expected, values=dict(repositories=[])))
        with self.assertRaisesRegex(ValueError, 'github.com address'):
            self.s.save_project_profile(dict(id=made['id'], values=dict(goal='Kept?', repositories=['https://gitlab.com/x/y'])))
        self.assertNotIn('goal', self.get(made['id']), 'a refused repository saves nothing')
        self.s.save_project_profile(dict(id=made['id'], values=dict(repositories=[])))
        self.assertEqual(self.get(made['id']).get('repositories'), [])
        self.s.set_project_repositories(made['id'], ['https://github.com/org/print', 'https://github.com/org/site'])
        self.assertEqual(self.get(made['id'])['repositories'], ['org/print', 'org/site'])


class ProfileTextTests(Base):
    """Description, short code and named links (2026-12-20): local fields with their own checks."""
    LINK = dict(title='Runbook', url='https://docs.example.com/garden', category='documentation')

    def test_the_fields_are_saved_checked_and_cleared(self):
        key = self.s.create_project('Garden', profile=dict(description='Beds and paths\nin the yard', short_code='GDN-1', links=[dict(self.LINK, description='How to water')]))['id']
        garden = self.get(key)
        self.assertEqual((garden['description'], garden['short_code'], garden['links']), ('Beds and paths\nin the yard', 'GDN-1', [dict(self.LINK, description='How to water')]))
        other = self.s.create_project('Pond')['id']
        with self.assertRaisesRegex(ValueError, 'Garden already has the short code GDN-1'):
            self.s.save_project_profile(dict(id=other, values=dict(short_code='gdn-1')))
        for url, message in (('http://docs.example.com', 'https address'), ('https://ana:secret@docs.example.com', 'user name or password'),
                             ('https://token@docs.example.com/x', 'user name or password'), ('javascript:alert(1)', 'https address'), ('https://', 'https address')):
            with self.assertRaisesRegex(ValueError, message, msg=url):
                self.s.save_project_profile(dict(id=other, values=dict(links=[dict(self.LINK, url=url)])))
        for links, message in (([dict(self.LINK, category='secret')], 'category'), ([dict(self.LINK, title=' ')], 'title'), ([dict(self.LINK, token='x')], 'Invalid project link')):
            with self.assertRaisesRegex(ValueError, message):
                self.s.save_project_profile(dict(id=other, values=dict(links=links)))
        with self.assertRaisesRegex(ValueError, 'short code has 2 to 16'):
            self.s.save_project_profile(dict(id=other, values=dict(short_code='A B')))
        self.s.save_project_profile(dict(id=key, values=dict(description='', short_code='', links=[])))
        self.assertFalse({'description', 'short_code', 'links'} & set(self.get(key)))

    def test_backup_and_restore_keep_the_fields_and_a_used_short_code_stays_out(self):
        self.s.create_project('Garden', profile=dict(description='Beds', short_code='GDN', links=[self.LINK]))
        name = self.s.create_backup()['created']['name']
        other = MeetingService(self.root / 'other', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(other.close)
        other.create_project('Shed', profile=dict(short_code='gdn'))
        other.restore_backup(name)
        garden = next(p for p in other.projects.data['projects'] if p['name'] == 'Garden')
        self.assertEqual((garden['description'], garden.get('short_code'), garden['links']), ('Beds', None, [self.LINK]))
        third = MeetingService(self.root / 'third', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(third.close)
        third.restore_backup(name)
        self.assertEqual(next(p for p in third.projects.data['projects'] if p['name'] == 'Garden')['short_code'], 'GDN')

    def test_a_file_with_a_bad_field_or_a_repeated_code_is_refused(self):
        from app.projects import Projects
        base = dict(projects=[dict(id='a' * 12, name='A', short_code='X1'), dict(id='b' * 12, name='B')], series=[])
        Projects._valid_library(None, base)
        for change in (dict(short_code='x1'), dict(links=[dict(title='T', url='http://x.example', category='other')]), dict(description=''), dict(short_code='')):
            data = dict(base, projects=[base['projects'][0], dict(base['projects'][1], **change)])
            with self.assertRaises(ValueError, msg=change):
                Projects._valid_library(None, data)


class ProjectKindTests(Base):
    """Delivery or Ongoing (2026-12-20): Delivery is the default; Ongoing needs no target date and no milestone."""

    def test_the_kind_is_saved_kept_in_a_backup_and_changes_nothing_else(self):
        key = self.s.create_project('Platform', goal='Run the APIs', profile=dict(kind='ongoing'))['id']
        self.assertEqual(self.get(key)['kind'], 'ongoing')
        self.assertEqual(self.s.project_profile(self.get(self.s.create_project('Shed')['id']))['kind'], 'delivery')
        with self.assertRaisesRegex(ValueError, 'Delivery or Ongoing'):
            self.s.save_project_profile(dict(id=key, values=dict(kind='service')))
        self.s.save_project_profile(dict(id=key, values=dict(kind='delivery')))
        self.assertEqual((self.get(key).get('kind'), self.get(key)['goal']), (None, 'Run the APIs'))
        self.s.save_project_profile(dict(id=key, values=dict(kind='ongoing')))
        name = self.s.create_backup()['created']['name']
        other = MeetingService(self.root / 'other', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(other.close)
        other.restore_backup(name)
        self.assertEqual(next(p for p in other.projects.data['projects'] if p['name'] == 'Platform')['kind'], 'ongoing')

    def test_ongoing_health_needs_no_target_date_or_milestone(self):
        from app.project_health import health
        task = dict(kind='task', status='open', workflow_state='todo', text='Answer requests')
        self.assertEqual(health({}, [task], [], {}, '2026-12-20')['state'], 'no_dates')
        self.assertEqual(health({'kind': 'ongoing'}, [task], [], {}, '2026-12-20')['state'], 'on_track')
        self.assertEqual(health({}, [], [], {}, '2026-12-20')['state'], 'no_plan')
        self.assertEqual(health({'kind': 'ongoing'}, [], [], {}, '2026-12-20')['state'], 'on_track')
        late = dict(task, due_date='2026-12-01')
        self.assertEqual(health({'kind': 'ongoing'}, [late], [], {}, '2026-12-20')['state'], 'attention', 'past due work still needs attention')


if __name__ == '__main__':
    unittest.main()
