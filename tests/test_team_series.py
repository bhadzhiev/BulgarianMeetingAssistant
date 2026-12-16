"""Team series: a recurring meeting of people who work in several projects (2026-12-16)."""
import datetime as dt
import tempfile
import unittest
from pathlib import Path

from app import daily, manager_attention
from app.conversations import scope_revision
from app.meeting_changes import previous_meeting
from app.projects import Projects
from app.service import MeetingService
from app.storage import atomic_json
from app.work_items import WorkItemConflict
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class TeamSeriesTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.service = s = MeetingService(self.root / 'meetings', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups')
        self.addCleanup(s.close)
        self.garden, self.pond = (s.create_project(name)['id'] for name in ('Garden', 'Pond'))
        self.series = daily.create_series(s, dict(name='Morning round'))['series_id']

    def meeting(self, day, project=None, kind='daily', notes=True):
        s = self.service
        meeting = s.library.create('Round ' + day, 'in_person', {})
        s.library.update(meeting['id'], status='ready', duration=30, started_at=day + 'T09:00:00+00:00', project_id=project, meeting_type=kind)
        if notes:
            atomic_json(s.library.directory(meeting['id']) / 'minutes.json', dict(summary=[], decisions=[], tasks=[]))
        return meeting['id']

    def entry(self, key):
        return dict(id=key, revision=scope_revision(self.service.library.get(key)))

    def add(self, *keys):
        return daily.add_earlier(self.service, dict(series_id=self.series, meetings=[self.entry(k) for k in keys]))

    def test_a_team_series_needs_no_project_and_survives_a_reload(self):
        s = self.service
        self.assertIsNone(s.projects.get('series', self.series)['project_id'])
        self.assertEqual(daily.create_series(s, dict(name='morning round'))['series_id'], self.series)
        own = daily.create_series(s, dict(name='Morning round', project_id=self.garden))['series_id']
        self.assertNotEqual(own, self.series)
        self.assertIsNone(Projects(self.root / 'meetings' / 'projects.json').get('series', self.series)['project_id'])
        with self.assertRaises(ValueError):
            daily.create_series(s, dict(name='Other', project_id='f' * 12))
        with self.assertRaises(ValueError):
            s.projects._valid_library(dict(projects=[], series=[dict(id='a', name='No link')]))

    def test_earlier_dailies_join_and_keep_their_project(self):
        s = self.service
        loose, owned, other = self.meeting('2026-12-01'), self.meeting('2026-12-02', self.garden), self.meeting('2026-12-03', kind='general')
        task = s.create_task(dict(text='Count the seeds', project_id=self.garden, request_id='a' * 32))
        self.assertEqual([(r['id'], r['project']) for r in s.prepare(series_id=self.series)['daily']['earlier']], [(owned, 'Garden'), (loose, None)])
        with self.assertRaises(WorkItemConflict):
            self.add(loose, other)
        self.assertIsNone(s.library.get(loose).get('series_id'))
        self.assertEqual(self.add(loose, owned), dict(updated=2))
        self.assertEqual((s.library.get(owned)['project_id'], s.library.get(owned)['series_id']), (self.garden, self.series))
        self.assertIsNone(s.library.get(loose)['project_id'])
        self.assertEqual(s.effective_project_ids(s.items.items[task['id']]), [self.garden])
        self.assertEqual(s.prepare(series_id=self.series)['daily']['earlier'], [])
        self.assertEqual(previous_meeting(s, s.library.get(owned))['id'], loose)
        own = daily.create_series(s, dict(name='Garden round', project_id=self.garden))['series_id']
        with self.assertRaises(ValueError):
            daily.add_earlier(s, dict(series_id=own, meetings=[self.entry(self.meeting('2026-12-04'))]))

    def test_preparation_and_the_agenda_read_all_live_projects(self):
        s = self.service
        today = dt.date.today().isoformat()
        tasks = [s.create_task(dict(text=text, project_id=project, request_id=str(i) * 32))
                 for i, (text, project) in enumerate([('Count the seeds', self.garden), ('Clean the filter', self.pond), ('Order gloves', None)])]
        for task in tasks:
            s.items.items[task['id']]['follow_up_date'] = today
        s.change_scope('projects', self.pond, 'archive')
        result = s.prepare(series_id=self.series)
        self.assertEqual((result['project_id'], result['title']), (None, 'Morning round · team'))
        self.assertEqual({row['text'] for row in result['daily']['groups']['checks']}, {'Count the seeds', 'Order gloves'})
        agenda = daily.change_agenda(s, dict(series_id=self.series, action='add', text='Seeds', task_id=tasks[0]['id'], revision=result['daily']['agenda_revision']))
        self.assertEqual(agenda['topics'][0]['task_id'], tasks[0]['id'])

    def test_a_meeting_can_be_in_a_project_and_in_a_team_series(self):
        s, key = self.service, self.meeting('2026-12-01')
        s.set_scope(key, dict(id=self.garden), dict(id=self.series))
        self.assertEqual(s.library.get(key)['series_id'], self.series)
        s.conversations.bulk(dict(meetings=[self.entry(key)], project_id=self.pond))
        self.assertEqual((s.library.get(key)['project_id'], s.library.get(key)['series_id']), (self.pond, self.series))
        s.change_scope('projects', self.pond, 'delete')
        self.assertEqual((s.library.get(key)['project_id'], s.library.get(key)['series_id']), (None, self.series))
        row, = [r for r in manager_attention.build(s, None)['series'] if r['id'] == self.series]
        self.assertEqual((row['project'], row['latest']['id']), ('Team', key))

    def test_a_project_series_becomes_a_team_series_with_its_agenda(self):
        s = self.service
        own = daily.create_series(s, dict(name='Evening round', project_id=self.garden))['series_id']
        daily.change_agenda(s, dict(series_id=own, action='add', text='Lights', revision=s.prepare(series_id=own)['daily']['agenda_revision']))
        s.change_scope('series', own, 'team')
        self.assertEqual([t['text'] for t in s.prepare(series_id=own)['daily']['topics']], ['Lights'])
        clash = daily.create_series(s, dict(name='Morning round', project_id=self.garden))['series_id']
        with self.assertRaisesRegex(ValueError, 'team series already'):
            s.change_scope('series', clash, 'team')
        with self.assertRaises(ValueError):
            s.change_scope('projects', self.garden, 'team')

    def test_a_restored_library_keeps_its_team_series(self):
        target = Projects(self.root / 'other.json')
        mapping = target.merge(self.service.projects.data)
        self.assertIsNone(target.get('series', mapping['series'][self.series])['project_id'])
        self.assertEqual(target.merge(self.service.projects.data)['series'], mapping['series'])


if __name__ == '__main__':
    unittest.main()
