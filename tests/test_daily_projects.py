"""Projects on the topics of a daily (2026-12-17)."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import daily_projects as dp
from app.service import MeetingService
from app.storage import atomic_json
from app.work_items import WorkItemConflict
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


def line(text, stamp, topic=None, person='Vera'):
    return dict(text=text, person=person, topic=topic, evidence_timestamp=stamp)


class DailyProjectsTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.service = s = MeetingService(Path(temporary.name) / 'meetings', PROJECT, google=FakeGoogle(), backup_dir=Path(temporary.name) / 'b')
        self.addCleanup(s.close)
        self.garden, self.pond = (s.create_project(name)['id'] for name in ('Rose Garden', 'Pond'))

    def meeting(self, day, **fields):
        s = self.service
        key = s.library.create('Round ' + day, 'in_person', {})['id']
        s.library.update(key, status='ready', started_at=day + 'T09:00:00+00:00', meeting_type='daily')
        atomic_json(s.library.directory(key) / 'transcript.json', [dict(start=n * 60, end=n * 60 + 50, speaker='Vera', text=f'Words {n}') for n in range(9)])
        self.notes(key, **fields)
        return key

    def notes(self, key, **fields):
        self.service.edit(key, dict(minutes_revision=self.service._minutes_revision(self.service.library.directory(key)), minutes=dict(dict(summary=[], decisions=[], tasks=[], updates=[], blockers=[], open_questions=[], needs_decision=[]), **fields)))

    def units(self, key):
        review = self.service.detail(key)['daily_review']
        return {u['topic'] or u['lines'][0]['text']: u for u in review['projects']}, review['revision']

    def choose(self, key, **choices):
        units, revision = self.units(key)
        return dp.save(self.service, key, dict(revision=revision, choices=[dict(id=units[name]['id'], project_id=value) for name, value in choices.items()]))

    def test_a_choice_covers_every_line_of_the_topic_and_can_be_taken_back(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil'), line('Cut grass', '00:03:00', 'Lawn')],
                           today=[line('Plant seeds', '00:02:00', 'soil')], blockers=[line('No key', '00:04:00')])
        units, revision = self.units(key)
        self.assertEqual({name: len(u['lines']) for name, u in units.items()}, {'Soil': 2, 'Lawn': 1, 'No key': 1})
        self.assertFalse(any(u['chosen'] for u in units.values()))
        self.choose(key, Soil=self.garden, Lawn=None)
        units, _ = self.units(key)
        self.assertEqual((units['Soil']['project_id'], units['Lawn']['chosen'], units['Lawn']['project_id'], units['No key']['chosen']), (self.garden, True, None, False))
        self.assertEqual(set(dp.assigned(self.service, key)), {r['key'] for r in units['Soil']['lines']})
        dp.save(self.service, key, dict(revision=revision, choices=[dict(id=units['Soil']['id'], clear=True)]))
        self.assertFalse(self.units(key)[0]['Soil']['chosen'])

    def test_a_renamed_topic_keeps_its_choice_by_its_moments(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil'), line('Filter', '00:05:00', 'Water')])
        self.choose(key, Soil=self.garden)
        # Water shares the moment of Soil, and Soil is still in the notes: its choice speaks only for Soil.
        self.notes(key, updates=[line('Dug the bed', '00:01:00', 'Soil'), line('Pipe', '00:01:00', 'Water')])
        self.assertFalse(self.units(key)[0]['Water']['chosen'])
        self.notes(key, updates=[line('The bed is dug', '00:01:00', 'Flower beds'), line('Filter', '00:05:00', 'Water')])
        units, _ = self.units(key)
        self.assertEqual((units['Flower beds']['project_id'], units['Flower beds']['kept'], units['Water']['chosen']), (self.garden, 'moment', False))
        self.choose(key, **{'Flower beds': self.pond})
        self.assertEqual([c['id'] for c in dp.choices(self.service.library.directory(key))], ['topic:flower beds'])
        self.notes(key, updates=[line('A', '00:01:00', 'Mixed'), line('B', '00:06:00', 'Mixed'), line('C', '00:07:00', 'Mixed')])
        self.assertFalse(self.units(key)[0]['Mixed']['chosen'], 'one shared moment of three is not the same topic')

    def test_suggestions_have_a_reason_and_two_projects_give_none(self):
        s = self.service
        first = self.meeting('2026-12-09', updates=[line('x', '00:01:00', 'Pump'), line('y', '00:02:00', 'Lunch')])
        self.choose(first, Pump=self.pond, Lunch=None)
        s.change_scope('projects', self.garden, 'names', value=['розите', 'Roses', 'roses'])
        self.assertEqual(s.projects.get('projects', self.garden)['other_names'], ['розите', 'roses'])
        key = self.meeting('2026-12-10', updates=[line('x', '00:01:00', 'pump'), line('y', '00:02:00', 'Lunch'), line('Полях розите', '00:03:00', 'Work'),
                                                  line('Rose-garden and pond', '00:04:00', 'Both'), line('Rosesque', '00:05:00', 'None')],
                           decisions=[dict(text='Buy a pump', evidence_timestamp='00:06:00')])
        units, _ = self.units(key)
        got = {name: (u['suggestion'] or {}).get('project_id', 'no') for name, u in units.items()}
        self.assertEqual(got, {'pump': self.pond, 'Lunch': None, 'Work': self.garden, 'Both': 'no', 'None': 'no', 'Buy a pump': 'no'})
        self.assertEqual((units['Work']['suggestion'].get('weak'), units['pump']['suggestion'].get('weak')), (True, None))
        self.assertFalse(any(u['chosen'] for u in units.values()), 'a suggestion is never saved by itself')
        self.assertEqual(dp.moments(s, self.garden), [])
        s.change_scope('projects', self.pond, 'archive')
        self.assertIsNone(self.units(key)[0]['pump']['suggestion'])
        with self.assertRaises(ValueError):
            s.change_scope('projects', self.garden, 'names', value=[f'n{i}' for i in range(21)])

    def test_the_linked_task_gives_the_suggestion(self):
        s = self.service
        key = self.meeting('2026-12-10', updates=[line('Fixed the pump', '00:01:00', 'Pump')])
        task = s.create_task(dict(text='Pump', project_id=self.garden, request_id='a' * 32))
        _, row = dp._load(s, key)
        dp.suggest(s, s.library.get(key), row, {row[0]['rows'][0]['key']: dict(state='applied', task_id=task['id'])})
        self.assertEqual(row[0]['suggestion'], dict(project_id=self.garden, reason='The linked task is in this project'))

    def test_the_timeline_has_only_chosen_topics_and_no_skipped_line(self):
        s = self.service
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil'), line('Filter', '00:05:00', 'Water')], today=[line('Old idea', '00:02:00', 'Soil')])
        self.choose(key, Soil=self.garden)
        skipped = next(r['key'] for r in self.units(key)[0]['Soil']['lines'] if r['text'] == 'Old idea')
        with patch('app.daily_projects.receipt_states', return_value={skipped: dict(state='skipped')}):
            event, = [e for e in s.project_workspace(self.garden)['timeline']['events'] if e['kind'] == 'daily']
        self.assertEqual((event['text'], event['meeting_id'], [(r['person'], r['text'], r['timestamp']) for r in event['lines']]), ('Soil', key, [('Vera', 'Dug the bed', '00:01:00')]))
        self.assertIsNone(s.library.get(key).get('project_id'))
        for other in (self.pond, '', '__none__'):
            self.assertFalse([e for e in s.project_workspace(other)['timeline']['events'] if e['kind'] == 'daily'])
        s.change_scope('projects', self.garden, 'delete')
        self.assertFalse(self.units(key)[0]['Soil']['chosen'])

    def test_a_stale_page_and_a_wrong_project_are_refused(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil')])
        units, revision = self.units(key)
        for error, body in [(WorkItemConflict, dict(revision='old', choices=[dict(id='topic:soil', project_id=None)])), (WorkItemConflict, dict(revision=revision, choices=[dict(id='topic:gone')])),
                            (ValueError, dict(revision=revision, choices=[dict(id='topic:soil', project_id='f' * 12)])), (ValueError, dict(revision=revision, choices=[]))]:
            with self.assertRaises(error):
                dp.save(self.service, key, body)
        self.assertEqual(dp.choices(self.service.library.directory(key)), [])

    def test_a_restored_meeting_follows_its_projects(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil')])
        self.choose(key, Soil=self.garden)
        directory = self.service.library.directory(key)
        dp.remap(directory, {self.garden: self.pond})
        self.assertEqual(dp.choices(directory)[0]['project_id'], self.pond)


if __name__ == '__main__':
    unittest.main()
