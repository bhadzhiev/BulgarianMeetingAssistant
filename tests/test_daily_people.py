"""Before the daily of a team series, person by person (2026-12-16)."""
import datetime as dt
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import daily
from app.daily_people import promises, task_reasons
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TODAY = dt.date.today().isoformat()
PAST = (dt.date.today() - dt.timedelta(days=3)).isoformat()


class ReasonTests(unittest.TestCase):
    def test_a_task_shows_only_with_a_reason(self):
        for fields, expected in [(dict(), []), (dict(workflow_state='in_progress', due_date='2999-01-01'), []),
                                 (dict(workflow_state='blocked', due_date=PAST), ['Blocked', 'Past due while blocked']),
                                 (dict(workflow_state='waiting', follow_up_date='2999-01-01'), []),
                                 (dict(follow_up_date=TODAY, due_date=TODAY), ['Next check is due', 'Due today']),
                                 (dict(workflow_state='review'), ['Ready for review']), (dict(start_date=PAST), ['The planned start passed'])]:
            self.assertEqual(task_reasons(fields, TODAY), expected)


class RoundTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.service = s = MeetingService(Path(temporary.name) / 'meetings', PROJECT, google=FakeGoogle(), backup_dir=Path(temporary.name) / 'b')
        self.addCleanup(s.close)
        self.fields = {}
        for name in ('Vera', 'Boris', 'Guest'):
            person = s.save_person(dict(name=name))['person']
            if name != 'Guest':
                s.people.team_change(person['id'], person['revision'], 'join', '2026-01-01')
        self.series = daily.create_series(s, dict(name='Morning round'))['series_id']

    def task(self, text, owner, project=None, **fields):
        task = self.service.create_task(dict(text=text, project_id=project, request_id=f'{len(self.service.items.items):032x}'))
        # A new task reloads the saved items, so the fields of every task go in again.
        self.fields[task['id']] = dict(owner=owner, **fields)
        for key, values in self.fields.items():
            self.service.items.items[key].update(values)
        return task['id']

    def meeting(self, day, notes=None):
        s = self.service
        key = s.library.create('Round', 'in_person', {})['id']
        s.library.update(key, status='ready', started_at=day + 'T09:00:00+00:00', meeting_type='daily', series_id=self.series)
        atomic_json(s.library.directory(key) / 'transcript.json', [dict(start=0, end=5, speaker='Vera', text='I fix the pump.')])
        if notes is not None:
            s.edit(key, dict(minutes=dict(dict(summary=[], decisions=[], tasks=[], updates=[], blockers=[], open_questions=[], needs_decision=[]), **notes)))
        return key

    def round(self):
        result = self.service.prepare(series_id=self.series)['daily']['round']
        return {p['name']: p for p in result['people']}, result

    def test_each_person_has_their_tasks_and_their_words(self):
        s = self.service
        garden, pond = s.create_project('Garden')['id'], s.create_project('Pond')['id']
        last = self.meeting('2026-12-10', dict(
            tasks=[dict(task='Replace the water pump', owner='Vera', deadline=None, evidence_timestamp='00:00:00')],
            today=[dict(text='Replace the water pump', person='Vera', evidence_timestamp='00:00:00'), dict(text='Draw the map', person='Vera', topic='Maps', evidence_timestamp='00:00:00')],
            blockers=[dict(text='The gate does not open', person=None, evidence_timestamp='00:00:00')],
            updates=[dict(text='The beds are ready', person='Vera', evidence_timestamp='00:00:00')]))
        self.meeting('2026-12-11')
        self.task('Paint the fence', 'Vera', garden, due_date=PAST); self.task('Clean the filter', 'Vera', pond, workflow_state='blocked')
        self.task('Quiet work', 'Vera', garden); self.task('Sort the tools', None, due_date=TODAY); self.task('Call the shop', 'Guest', due_date=TODAY)
        people, result = self.round()
        self.assertEqual(result['said_at']['id'], last, 'a daily without notes does not hide the last one with notes')
        self.assertEqual(list(people), ['Boris', 'Guest', 'Vera'])
        self.assertEqual((people['Boris']['said'], people['Boris']['tasks']), ([], []))
        self.assertEqual([(t['text'], t['projects']) for t in people['Vera']['tasks']], [('Paint the fence', ['Garden']), ('Clean the filter', ['Pond'])])
        self.assertEqual([(r['kind'], r['text'], r['topic']) for r in people['Vera']['said']], [('Agreed', 'Replace the water pump', None), ('Planned', 'Draw the map', 'Maps')])
        self.assertEqual(people['Vera']['said'][0]['source']['timestamp'], '00:00:00')
        self.assertEqual(([r['text'] for r in result['nobody']['said']], [t['text'] for t in result['nobody']['tasks']]), (['The gate does not open'], ['Sort the tools']))
        s.change_scope('projects', garden, 'lifecycle', value='on_hold')
        self.assertEqual([t['text'] for t in self.round()[0]['Vera']['tasks']], ['Clean the filter'])

    def test_a_skipped_line_leaves_and_an_applied_line_speaks_as_its_task(self):
        s = self.service
        task = self.task('Replace the water pump', 'Vera')
        key = self.meeting('2026-12-10', dict(tasks=[dict(task='Pump work', owner='Vera', deadline=None, evidence_timestamp='00:00:00'),
                                                     dict(task='Old idea', owner='Vera', deadline=None, evidence_timestamp='00:00:00')]))
        self.assertEqual(len(self.round()[0]['Vera']['said']), 2)
        rows = {r['text']: r['key'] for r in s.detail(key)['daily_review']['rows']}
        states = {rows['Pump work']: dict(state='applied', task_id=task), rows['Old idea']: dict(state='skipped')}
        with patch('app.daily_people.receipt_states', return_value=states):
            vera = self.round()[0]['Vera']
        self.assertEqual(vera['said'], [])
        self.assertEqual([(t['item_id'], t['reasons']) for t in vera['tasks']], [(task, ['Discussed at the last daily'])])

    def test_a_private_agreement_never_reaches_the_shared_page(self):
        groups = dict(help=[dict(text='At the daily', meeting_id='a'), dict(text='Another series', meeting_id='b'), dict(text='Private', review_id='r', person='Vera')])
        with patch('app.manager_attention.build', return_value=dict(groups=groups)):
            self.assertEqual([r['text'] for r in promises(self.service, [dict(id='a')])], ['At the daily'])

    def test_a_project_series_keeps_its_groups(self):
        project = self.service.create_project('Garden')['id']
        own = daily.create_series(self.service, dict(name='Garden round', project_id=project))['series_id']
        self.assertNotIn('round', self.service.prepare(series_id=own)['daily'])


if __name__ == '__main__':
    unittest.main()
