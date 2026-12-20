"""Projects on the topics of a daily (2026-12-17)."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import daily, daily_projects as dp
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
        atomic_json(s.library.directory(key) / 'transcript.json', [dict(start=n * 20, end=n * 20 + 18, speaker='Vera', text=f'Words {n}') for n in range(27)])
        self.notes(key, **fields)
        return key

    def notes(self, key, **fields):
        self.service.edit(key, dict(minutes_revision=self.service._minutes_revision(self.service.library.directory(key)), minutes=dict(dict(summary=[], decisions=[], tasks=[], updates=[], blockers=[], open_questions=[], needs_decision=[]), **fields)))

    def units(self, key):
        review = self.service.detail(key)['daily_review']
        return {u['topic'] or u['lines'][0]['text']: u for u in review['projects']}, review['revision']

    def save(self, key, body):
        return dp.save(self.service, key, dict(dict(projects_revision=dp.revision(self.service.library.directory(key))), **body))

    def choose(self, key, **choices):
        units, revision = self.units(key)
        return self.save(key, dict(revision=revision, choices=[dict(id=units[name]['id'], project_id=value) for name, value in choices.items()]))

    def test_a_finished_project_is_not_suggested_and_takes_only_its_own_dailies(self):
        # Which projects take new work (2026-12-20): a topic is a part of the meeting.
        s = self.service
        key = self.meeting('2026-12-10', updates=[line('Pruned the roses', '00:01:00', 'Rose Garden')])
        self.assertEqual(self.units(key)[0]['Rose Garden']['suggestion']['project_id'], self.garden)
        s.change_scope('projects', self.garden, 'lifecycle', value='completed')
        s.projects.get('projects', self.garden)['lifecycle_at'] = '2026-12-01'; s.projects.save()
        self.assertIsNone(self.units(key)[0]['Rose Garden'].get('suggestion'))
        with self.assertRaisesRegex(ValueError, 'Rose Garden is Completed'):
            self.choose(key, **{'Rose Garden': self.garden})
        s.projects.get('projects', self.garden)['lifecycle_at'] = '2026-12-10'; s.projects.save()
        self.choose(key, **{'Rose Garden': self.garden})
        self.assertEqual(self.units(key)[0]['Rose Garden']['project_id'], self.garden)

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
        self.save(key, dict(revision=revision, choices=[dict(id=units['Soil']['id'], clear=True)]))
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

    def test_an_earlier_choice_of_the_same_series_comes_first_and_the_others_say_what_they_are(self):
        s = self.service
        series = daily.create_series(s, dict(name='Round'))['series_id']
        days = {day: self.meeting('2026-12-' + day, updates=[line('x', '00:01:00', 'Pump')]) for day in ('01', '05', '10', '15', '20')}
        for day in ('05', '10', '15'):
            s.library.update(days[day], series_id=series)
        now = lambda: self.units(days['10'])[0]['Pump']['suggestion']
        self.choose(days['20'], Pump=self.garden)
        self.assertEqual((now()['reason'], now()['weak'], now()['date'][:10]), ('Your choice for this topic at a later daily outside this series, so check it', True, '2026-12-20'))
        self.choose(days['01'], Pump=self.garden)
        self.assertEqual((now()['reason'], now()['date'][:10]), ('Your choice for this topic at an earlier daily outside this series, so check it', '2026-12-01'))
        self.choose(days['15'], Pump=self.pond)
        self.assertEqual((now()['project_id'], now()['reason'], now().get('weak')), (self.pond, 'Your choice for this topic at a later daily', None))
        self.choose(days['05'], Pump=None)
        self.assertEqual((now()['project_id'], now()['reason'], now()['date'][:10]), (None, 'Your choice for this topic at an earlier daily', '2026-12-05'))

    def test_one_line_can_have_another_project_than_its_topic(self):
        s = self.service
        rows = [line('Dug the bed', '00:01:00', 'Yard'), line('Cleaned the filter of the basin', '00:02:00', 'Yard')]
        key = self.meeting('2026-12-10', updates=rows)
        self.choose(key, Yard=self.garden)
        units, revision = self.units(key)
        other = units['Yard']['lines'][1]
        save = lambda **entry: self.save(key, dict(revision=self.units(key)[1], choices=[dict(id=other['id'], **entry)]))
        save(project_id=self.pond)
        got = lambda name='Yard': [(r['project_id'], r['own']) for r in self.units(key)[0][name]['lines']]
        self.assertEqual(got(), [(self.garden, False), (self.pond, True)])
        self.assertEqual(sorted(dp.assigned(s, key).values()), sorted([self.garden, self.pond]))
        self.assertEqual([[r['text'] for e in dp.moments(s, p) for r in e['lines']] for p in (self.garden, self.pond)], [['Dug the bed'], ['Cleaned the filter of the basin']])
        # New notes rename the topic and write the line again: both choices stay, also after another change is saved.
        self.notes(key, updates=[line('The bed is dug', '00:01:00', 'Outside'), line('The filter of the basin is clean', '00:02:00', 'Outside'), line('Tea', '00:08:00', 'Break')])
        self.assertEqual(got('Outside'), [(self.garden, False), (self.pond, True)])
        self.choose(key, Break=None)
        self.assertEqual(got('Outside'), [(self.garden, False), (self.pond, True)])
        other = self.units(key)[0]['Outside']['lines'][1]
        save(clear=True)
        self.assertEqual(got('Outside'), [(self.garden, False), (self.garden, False)])
        # A line can also say that it is no project work.
        save(project_id=None)
        self.assertEqual(got('Outside'), [(self.garden, False), (None, True)])

    def test_a_line_without_a_topic_gets_the_project_of_the_nearest_chosen_topic(self):
        decision = lambda text, stamp: dict(text=text, evidence_timestamp=stamp)
        key = self.meeting('2026-12-10', updates=[line('x', '00:01:00', 'Soil'), line('y', '00:03:00', 'Water'), line('z', '00:03:40', 'Tools')],
                           decisions=[decision('Near soil', '00:01:20'), decision('Too far', '00:02:00'), decision('Middle', '00:03:20'), decision('Same', '00:01:00')])
        got = lambda: {n: (u['suggestion'] or {}) for n, u in self.units(key)[0].items() if not u['topic']}
        self.assertEqual(set(map(str, got().values())), {'{}'}, 'no chosen topic, no suggestion')
        self.choose(key, Soil=self.garden, Water=self.pond)
        rows = got()
        self.assertEqual(rows['Near soil'], dict(project_id=self.garden, reason='Close to Soil in the recording, so check it', weak=True))
        self.assertEqual((rows['Same'].get('weak'), rows['Too far'], rows['Middle']), (None, {}, {}))
        self.choose(key, Tools=self.garden)
        self.assertEqual(got()['Middle'], {}, 'two projects at the same distance')
        self.choose(key, Tools=self.pond)
        self.assertEqual(got()['Middle']['project_id'], self.pond)

    def test_the_linked_task_gives_the_suggestion(self):
        s = self.service
        key = self.meeting('2026-12-10', updates=[line('Fixed the pump', '00:01:00', 'Pump')])
        task = s.create_task(dict(text='Pump', project_id=self.garden, request_id='a' * 32))
        _, row, _ = dp._load(s, key)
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

    def test_a_page_with_older_choices_never_writes_over_newer_ones(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil')])
        page = self.service.detail(key)['daily_review']
        send = lambda project: dp.save(self.service, key, dict(revision=page['revision'], projects_revision=page['projects_revision'], choices=[dict(id='topic:soil', project_id=project)]))
        send(self.garden)
        with self.assertRaisesRegex(WorkItemConflict, 'another window'):
            send(self.pond)
        self.assertEqual(self.units(key)[0]['Soil']['project_id'], self.garden)

    def test_a_stale_page_and_a_wrong_project_are_refused(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil')])
        units, revision = self.units(key)
        for error, body in [(WorkItemConflict, dict(revision='old', choices=[dict(id='topic:soil', project_id=None)])), (WorkItemConflict, dict(revision=revision, choices=[dict(id='topic:gone')])),
                            (ValueError, dict(revision=revision, choices=[dict(id='topic:soil', project_id='f' * 12)])), (ValueError, dict(revision=revision, choices=[]))]:
            with self.assertRaises(error):
                self.save(key, body)
        self.assertEqual(dp.choices(self.service.library.directory(key)), [])

    def test_a_restored_meeting_follows_its_projects(self):
        key = self.meeting('2026-12-10', updates=[line('Dug the bed', '00:01:00', 'Soil')])
        self.choose(key, Soil=self.garden)
        directory = self.service.library.directory(key)
        dp.remap(directory, {self.garden: self.pond})
        self.assertEqual(dp.choices(directory)[0]['project_id'], self.pond)


if __name__ == '__main__':
    unittest.main()
