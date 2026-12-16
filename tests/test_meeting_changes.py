"""Changes since the previous meeting: confirmed, notes only, and every change with both statements (2026-12-16)."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app import ai_usage, meeting_changes, worker
from app.local_ai import complete_json
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


def notes(**fields):
    return dict(dict(summary=[], decisions=[], tasks=[], open_questions=[]), **fields)


def line(text, stamp='00:00:05', **extra):
    return dict(text=text, evidence_timestamp=stamp, **extra)


class MeetingChangesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.service = MeetingService(Path(self.tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(self.tmp.name) / 'backups')
        self.addCleanup(self.service.close)
        self.service.save_settings(dict(summarizer='local'))
        self.old = self.meeting('2026-03-02T09:00:00+00:00', notes(
            decisions=[line('Оградата ще е дървена.')], open_questions=[line('Кой полива розите?')],
            tasks=[dict(task='Купи семена', owner='Ана', deadline=None, due_date=None, evidence_timestamp='00:00:09')],
            observations=[line('Тайно наблюдение.')]))
        self.new = self.meeting('2026-03-09T09:00:00+00:00', notes(decisions=[line('Оградата ще е метална.'), line('Розите полива Борис.')]))

    def meeting(self, when, minutes, series='s1', **extra):
        row = self.service.library.create('Градина ' + when[:10], 'in_person', {})
        self.service.library.update(row['id'], started_at=when, status='ready', series_id=series, project_id='p1', **extra)
        if minutes is not None:
            atomic_json(self.service.library.directory(row['id']) / 'minutes.json', minutes)
        return row['id']

    def compare(self, changes, **body):
        calls = []
        def complete(target, messages, shape, name, timeout, api_key):
            calls.append(dict(messages=messages, name=name, target=target)); return dict(changes=changes)
        approval = meeting_changes.preview(self.service, dict(meeting_id=self.new))['approval']
        return meeting_changes.generate(self.service, dict(dict(meeting_id=self.new, approval=approval), **body), complete=complete), calls

    def test_the_previous_meeting_is_the_latest_earlier_one_with_notes_in_the_series(self):
        self.meeting('2026-03-05T09:00:00+00:00', None)                         # no notes
        self.meeting('2026-03-06T09:00:00+00:00', notes(), series='other')
        self.meeting('2026-03-12T09:00:00+00:00', notes())                      # later
        find = lambda key: meeting_changes.previous_meeting(self.service, self.service.library.get(key))
        self.assertEqual(find(self.new)['id'], self.old)
        self.assertIsNone(find(self.old))
        loose = self.meeting('2026-03-20T09:00:00+00:00', notes(), series=None)
        self.assertIsNone(find(loose), 'a meeting of a series is not the previous one of a single meeting')
        later = self.meeting('2026-03-21T09:00:00+00:00', notes(), series=None)
        self.assertEqual(find(later)['id'], loose)

    def test_a_daily_without_a_series_or_a_project_follows_the_daily_before_it(self):
        find = lambda key: (meeting_changes.previous_meeting(self.service, self.service.library.get(key)) or {}).get('id')
        loose = lambda when, **extra: self.service.library.update(self.meeting(when, notes(), series=None), project_id=None, **extra)['id']
        first, other = loose('2026-04-01T09:00:00+00:00', meeting_type='daily'), loose('2026-04-02T09:00:00+00:00')
        self.assertEqual(find(loose('2026-04-03T09:00:00+00:00', meeting_type='daily')), first)
        self.assertIsNone(find(loose('2026-04-04T09:00:00+00:00')), 'loose general meetings can be unrelated')

    def test_the_request_holds_the_notes_only_and_needs_the_approved_source(self):
        atomic_json(self.service.library.directory(self.new) / 'transcript.json', [dict(start=0, end=3, text='Дума от записа', speaker='Ана')])
        saved, calls = self.compare([])
        sent = json.dumps(calls[0]['messages'], ensure_ascii=False)
        self.assertIn('P2 | tasks | Купи семена | отговорник: Ана', sent)
        self.assertNotIn('Тайно наблюдение', sent); self.assertNotIn('Дума от записа', sent)
        approval = meeting_changes.preview(self.service, dict(meeting_id=self.new))['approval']
        atomic_json(self.service.library.directory(self.old) / 'minutes.json', notes(decisions=[line('Няма ограда.')]))
        with self.assertRaisesRegex(ValueError, 'changed'):
            meeting_changes.generate(self.service, dict(meeting_id=self.new, approval=approval), complete=lambda *a, **k: self.fail('sent'))
        with self.assertRaisesRegex(ValueError, 'changed'):
            meeting_changes.generate(self.service, dict(meeting_id=self.new), complete=lambda *a, **k: self.fail('sent'))

    def test_a_change_needs_both_statements_and_code_lists_the_open_points_without_a_match(self):
        saved, _ = self.compare([
            dict(kind='new', text='Ново', previous='P1', current='C2'),
            dict(kind='changed', text='Дърво → метал', previous='P1', current='C1'),
            dict(kind='changed', text='Повторено', previous='P1', current='C1'),
            dict(kind='resolved', text='Без доказателство', previous='P9', current='C2'),
            dict(kind='resolved', text='Без нов ред', previous='P1', current=None),
            dict(kind='guess', text='Друг вид', previous='P1', current='C2')])
        self.assertEqual([(row['kind'], (row['previous'] or {}).get('text'), row['current']['text']) for row in saved['changes']],
                         [('changed', 'Оградата ще е дървена.', 'Оградата ще е метална.'), ('new', None, 'Розите полива Борис.')])
        # A decision is not an open point; the task and the question are.
        self.assertEqual({row['text'] for row in saved['unmatched']}, {'Купи семена', 'Кой полива розите?'})

    def test_the_page_marks_an_old_comparison_and_drops_one_of_a_deleted_meeting(self):
        self.compare([dict(kind='changed', text='Дърво → метал', previous='P1', current='C1')])
        view = self.service.detail(self.new)['meeting_changes']
        self.assertEqual(view['previous']['id'], self.old); self.assertFalse(view['saved']['stale'])
        atomic_json(self.service.library.directory(self.new) / 'minutes.json', notes(decisions=[line('Без ограда.')]))
        self.assertTrue(self.service.detail(self.new)['meeting_changes']['saved']['stale'])
        self.service.delete(self.old)
        self.assertEqual(self.service.detail(self.new)['meeting_changes'], dict(previous=None, saved=None))


class AIUsageTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup); self.directory = Path(self.tmp.name)

    def ask(self, finish='stop', usage=None, error=None):
        answer = dict(choices=[dict(message=dict(content='{"secret": "дума"}'), finish_reason=finish)], usage=usage)
        with patch('meeting_assistant.post_json', side_effect=error, return_value=answer):
            return complete_json(dict(local_ai_base_url='http://localhost:1235/v1', local_ai_model='synthetic'), [dict(role='user', content='дума')], {}, 'meeting_minutes')

    def test_the_numbers_of_each_request_stay_without_any_text(self):
        with ai_usage.collect(self.directory, 'summarize'):
            self.ask(usage=dict(prompt_tokens=120, completion_tokens=30))
            with self.assertRaises(ValueError): self.ask(finish='length')
            with self.assertRaises(ValueError): self.ask(error=OSError('down'))
        run, = ai_usage.read(self.directory)
        self.assertEqual([(r['result'], r['input_tokens'], r['output_tokens']) for r in run['requests']], [('ok', 120, 30), ('cut', None, None), ('failed', None, None)])
        self.assertEqual((run['action'], run['requests'][0]['stage'], run['requests'][0]['model']), ('summarize', 'meeting_minutes', 'synthetic'))
        self.assertNotIn('дума', (self.directory / ai_usage.FILE).read_text())

    def test_nothing_is_saved_outside_a_meeting_step_and_old_runs_leave(self):
        self.ask(usage=dict(prompt_tokens=1, completion_tokens=1))
        self.assertEqual(ai_usage.read(self.directory), [])
        for _ in range(ai_usage.MAX_RUNS + 3):
            with ai_usage.collect(self.directory, 'title'): self.ask()
        self.assertEqual(len(ai_usage.read(self.directory)), ai_usage.MAX_RUNS)

    def test_a_worker_step_is_measured_even_when_it_fails(self):
        def fail(*args): self.ask(); raise ValueError('stop')
        with patch('app.processing.summarize', side_effect=fail), self.assertRaises(ValueError):
            worker.execute('summarize', self.directory, {}, lambda text: None)
        self.assertEqual(ai_usage.read(self.directory)[0]['action'], 'summarize')


if __name__ == '__main__':
    unittest.main()
