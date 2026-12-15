"""Increments: periods between team discussions, the work of each daily read once from its transcript (2026-12-13)."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app import backup, increments
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_app import wait_for
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
SEGMENTS = [dict(start=0, end=8, text='Какво остава за днес?', speaker='Ана'),
            dict(start=9, end=20, text='Чакам dev AWX средата, за да продължа с PacketFence.', speaker='Борис'),
            dict(start=21, end=30, text='Сертификатите в PaperCut са готови.', speaker='Вера')]


def mention(person, work, quote, stamp, state='continues', systems=(), **extra):
    return dict(dict(person=person, reported_by=None, work=work, systems=list(systems), state=state, waiting_on=None,
                     waiting_on_person=None, unplanned=False, evidence_timestamp=stamp, quote=quote), **extra)


def answer(**extra):
    return dict(mentions=[mention('Борис', 'PacketFence deployment през AWX', 'Чакам dev AWX средата', '00:00:09', 'waiting',
                                  ['PacketFence', 'AWX'], waiting_on='dev AWX среда'),
                          mention('Вера', 'PaperCut сертификати', 'Сертификатите в PaperCut са готови', '00:00:21', 'done', ['PaperCut'])],
                decisions=[dict(text='Вера помага на Борис', evidence_timestamp='00:00:21')],
                open_questions=[dict(text='Кой вдига dev AWX?', evidence_timestamp='99:99:99')], notes='', **extra)


class IncrementTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.service = MeetingService(Path(self.tmp.name), PROJECT, google=FakeGoogle())
        self.service.save_settings(dict(summarizer='local'))

    def tearDown(self):
        self.service.close()
        self.tmp.cleanup()

    def daily(self, day, segments=SEGMENTS, kind='daily'):
        meeting = self.service.library.create('Daily ' + day, 'in_person', {})
        self.service.library.update(meeting['id'], meeting_type=kind, started_at=day + 'T10:00:00+02:00')
        atomic_json(self.service.library.directory(meeting['id']) / 'transcript.json', segments)
        return meeting['id']

    def complete(self, result=None, calls=None):
        def run(target, messages, schema, name, timeout, api_key):
            if calls is not None:
                calls.append(dict(target=target, messages=messages, schema=schema, name=name))
            return result or answer()
        return run

    def test_an_increment_runs_to_the_start_of_the_next_and_only_the_newest_can_go(self):
        first = increments.create(self.service, dict(start='2026-11-03'))['increments'][0]
        self.assertEqual((first['number'], first['end']), (1, None))
        rows = increments.create(self.service, dict(start='2026-11-17'))['increments']
        self.assertEqual([(r['start'], r['end']) for r in rows], [('2026-11-03', '2026-11-17'), ('2026-11-17', None)])
        for start in ('2026-11-17', '2026-11-10', '2999-01-01', '17.11.2026', None):
            with self.subTest(start=start), self.assertRaises(ValueError):
                increments.create(self.service, dict(start=start))
        with self.assertRaisesRegex(ValueError, 'newest'):
            increments.remove(self.service, dict(id=rows[0]['id']))
        self.assertEqual(len(increments.remove(self.service, dict(id=rows[1]['id']))['increments']), 1)

    def test_the_detail_lists_the_tasks_planned_to_start_in_the_increment(self):
        first = increments.create(self.service, dict(start='2026-11-03'))['increments'][0]
        second = increments.create(self.service, dict(start='2026-11-17'))['increments'][1]
        person = self.service.save_person(dict(name='Maria'))['person']
        made = {}
        for n, (key, start) in enumerate((('a', '2026-11-05'), ('b', '2026-11-10'), ('c', '2026-11-18'), ('d', '2026-11-25'),
                                          ('e', '2026-11-02'), ('f', '2026-11-06'))):
            made[key] = self.service.create_task(dict(request_id=format(n, 'x') * 32, text='Task ' + key, start_date=start))
        item = lambda key: self.service.items.items[made[key]['id']]
        self.service.update_item(made['a']['id'], 'Task a', dict(owner_person_id=person['id']), item('a').get('revision'))
        self.service.update_item(made['b']['id'], 'Task b', dict(workflow_state='in_progress'), item('b').get('revision'))
        self.service.update_item(made['f']['id'], 'Task f', dict(workflow_state='cancelled'), item('f').get('revision'))
        with patch.object(increments, '_today', return_value='2026-11-20'):
            rows = increments.detail(self.service, first['id'])['planned']
            self.assertEqual([(r['text'], r['owner'], r['state'], r['not_started']) for r in rows],
                             [('Task a', 'Maria', 'todo', True), ('Task b', '', 'in_progress', False)])
            # The open increment counts starts up to today.
            self.assertEqual([r['text'] for r in increments.detail(self.service, second['id'])['planned']], ['Task c'])
            # The list stays out of the report facts that may go to AI.
            from app import increment_report
            self.assertNotIn('Task a', json.dumps(increment_report.facts(self.service, first['id']), ensure_ascii=False))

    def test_a_damaged_file_is_kept_and_reported(self):
        (self.service.library.root / increments.FILE).write_text('{"version": 1, "increments": [{"id": "x"}]}')
        with self.assertRaisesRegex(ValueError, 'kept unchanged'):
            increments.create(self.service, dict(start='2026-11-03'))
        self.assertIn('"x"', (self.service.library.root / increments.FILE).read_text())

    def test_only_dailies_inside_the_period_count(self):
        inside, _, _ = self.daily('2026-11-03'), self.daily('2026-11-17'), self.daily('2026-11-04', kind='general')
        self.assertEqual([m['id'] for m in increments.dailies(self.service, '2026-11-03', '2026-11-17')], [inside])

    def test_a_mention_stays_only_with_its_quote_at_its_moment(self):
        rows = answer()['mentions'] + [
            mention('Борис', 'Измислена работа', 'Това никой не го каза', '00:00:09'),
            mention('Вера', 'PaperCut на друг момент', 'Сертификатите в PaperCut са готови', '00:00:00'),
            mention('Вера', 'Без състояние', 'Сертификатите в PaperCut са готови', '00:00:21', 'maybe'),
            mention('Вера', 'PaperCut сертификати', 'Сертификатите в PaperCut са готови', '00:00:21')]
        cleaned = increments.clean(dict(answer(), mentions=rows), SEGMENTS, ['00:00:00', '00:00:09', '00:00:21'], ['Ана', 'Борис', 'Вера'])
        self.assertEqual([m['work'] for m in cleaned['mentions']], ['PacketFence deployment през AWX', 'PaperCut сертификати'])
        self.assertEqual(cleaned['rejected'], 3)
        self.assertEqual(cleaned['open_questions'][0]['evidence_timestamp'], None)
        self.assertTrue(all(m['known_person'] for m in cleaned['mentions']))
        waits = increments.clean(dict(answer(), mentions=[
            mention('Борис', 'AWX', 'Чакам dev AWX средата', '00:00:09', 'waiting', waiting_on_person='Вера'),
            mention('Вера', 'PaperCut', 'Сертификатите в PaperCut са готови', '00:00:21', waiting_on_person='Веско')]),
            SEGMENTS, ['00:00:09', '00:00:21'], ['Ана', 'Борис', 'Вера'])['mentions']
        self.assertEqual([m['waiting_on_person'] for m in waits], ['Вера', None])
        absent = increments.clean(dict(answer(), mentions=[mention('Гергана', 'Отпуск', 'Чакам dev AWX средата', '00:00:09', reported_by='Борис')]),
                                  SEGMENTS, ['00:00:09'], ['Ана', 'Борис', 'Вера'])['mentions'][0]
        self.assertEqual((absent['person'], absent['known_person'], absent['reported_by']), ('Гергана', False, 'Борис'))

    def test_a_daily_is_read_once_and_again_after_its_transcript_changes(self):
        meeting_id = self.daily('2026-11-03')
        calls = []
        saved = increments.extract(self.service, meeting_id, self.complete(calls=calls))
        self.assertEqual(calls[0]['name'], 'daily_work')
        self.assertEqual(calls[0]['target']['local_ai_max_tokens'], increments.OUTPUT_LIMIT)
        self.assertIn('ТРАНСКРИПТ:', calls[0]['messages'][1]['content'])
        self.assertNotIn('enum', calls[0]['schema']['properties']['mentions']['items']['properties']['person'])
        self.assertIn('Участници: Ана, Борис, Вера', calls[0]['messages'][1]['content'])
        self.assertEqual(len(saved['mentions']), 2)
        self.assertFalse(increments.read_work(self.service, meeting_id)['stale'])
        atomic_json(self.service.library.directory(meeting_id) / 'transcript.json', SEGMENTS[:2])
        self.assertTrue(increments.read_work(self.service, meeting_id)['stale'])

    def test_a_later_daily_gets_the_work_names_of_the_earlier_ones(self):
        first, second = self.daily('2026-11-03'), self.daily('2026-11-04')
        increments.extract(self.service, first, self.complete())
        calls = []
        increments.extract(self.service, second, self.complete(calls=calls))
        text = calls[0]['messages'][1]['content']
        self.assertIn('- PacketFence deployment през AWX', text)
        self.assertLess(text.index('Известна работа'), text.index('ТРАНСКРИПТ:'))

    def test_the_detail_groups_the_same_work_across_dailies_with_its_coverage(self):
        start = increments.create(self.service, dict(start='2026-11-03'))['increments'][0]
        first, second, _ = self.daily('2026-11-03'), self.daily('2026-11-04'), self.daily('2026-11-05')
        increments.extract(self.service, first, self.complete())
        increments.extract(self.service, second, self.complete())
        detail = increments.detail(self.service, start['id'])
        self.assertEqual(detail['coverage'], dict(total=3, ready=2, stale=0, missing=1, no_transcript=0))
        top = detail['threads'][0]
        self.assertEqual((top['dailies'], top['first'], top['last']), (2, '2026-11-03', '2026-11-04'))
        self.assertIn('dev AWX среда', next(t for t in detail['threads'] if 'PacketFence' in t['systems'])['waiting'])
        self.assertEqual(len(detail['decisions']), 2)

    def test_grouping_needs_a_shared_system_and_a_broad_system_is_not_enough(self):
        def row(day, work, systems, person='Веселин'):
            return dict(person=person, work=work, systems=systems, state='continues', waiting_on=None, unplanned=False,
                        meeting_id=day, date=day, quote='')
        days = [f'2026-11-{n:02d}' for n in range(3, 11)]
        rows = [row(day, 'SAP отчет за ' + str(index), ['SAP']) for index, day in enumerate(days)]
        rows += [row(days[0], 'SAP уеб портал user', ['SAP']), row(days[1], 'SAP mTLS сертификати', ['SAP']),
                 row(days[2], 'Syslog сървър за AP', ['Syslog']), row(days[3], 'Syslog сървър за AP-тата', ['Syslog']),
                 row(days[4], 'изтриване на акаунти', ['Google Workspace']), row(days[5], 'изтриване на акаунти', ['Fleet DM'])]
        threads = increments.threads(rows)
        names = [sorted(t['names']) for t in threads]
        self.assertIn(['Syslog сървър за AP', 'Syslog сървър за AP-тата'], names)
        self.assertNotIn(['SAP mTLS сертификати', 'SAP уеб портал user'], names)
        # The same exact name groups first, even across systems: the model reuses a name when work continues.
        self.assertIn(['изтриване на акаунти'], names)

    def test_the_job_reads_the_missing_dailies_oldest_first_and_keeps_the_finished(self):
        start = increments.create(self.service, dict(start='2026-11-03'))['increments'][0]
        second, first = self.daily('2026-11-04'), self.daily('2026-11-03')
        order, real = [], increments.extract
        def fake(service, meeting_id):
            order.append(meeting_id)
            if meeting_id == second:
                raise ValueError('Configured API request failed')
            return real(service, meeting_id, self.complete())
        with patch('app.increments.extract', side_effect=fake):
            job = self.service.increment_job.start(dict(increment_id=start['id']))
            wait_for(lambda: not self.service.increment_job.status(job['id'])['running'])
        status = self.service.increment_job.status(job['id'])
        self.assertEqual(order, [first, second])
        # A failed daily is skipped and named; the job ends without stopping on it.
        self.assertEqual((status['status'], status['done'], status['total'], status['error']), ('Ready · 1 not read', 2, 2, None))
        self.assertEqual([(f['meeting_id'], f['date'], f['error']) for f in status['failed']],
                         [(second, '2026-11-04', 'Configured API request failed')])
        self.assertEqual([m['id'] for m in increments.pending(self.service, start)], [second])
        increments.extract(self.service, second, self.complete())
        with self.assertRaisesRegex(ValueError, 'already read'):
            self.service.increment_job.start(dict(increment_id=start['id']))

    def test_a_failed_daily_is_skipped_and_three_in_a_row_stop_the_job(self):
        start = increments.create(self.service, dict(start='2026-11-03'))['increments'][0]
        days = [self.daily(f'2026-11-{n:02d}') for n in (3, 4, 5, 6, 7)]
        order, real = [], increments.extract
        def fake(service, meeting_id):
            order.append(meeting_id)
            if meeting_id == days[0]:
                return real(service, meeting_id, self.complete())
            raise ValueError('The server answered HTTP 401')
        with patch('app.increments.extract', side_effect=fake):
            job = self.service.increment_job.start(dict(increment_id=start['id']))
            wait_for(lambda: not self.service.increment_job.status(job['id'])['running'])
        status = self.service.increment_job.status(job['id'])
        ordered = sorted(days, key=lambda d: self.service.library.get(d)['started_at'])
        self.assertEqual(order, ordered[:4])
        self.assertEqual((status['status'], status['done'], len(status['failed'])), ('Failed', 3, increments.FAILURES_IN_A_ROW))
        self.assertIn('HTTP 401', status['error'])

    def test_the_output_limit_leaves_room_for_a_long_daily(self):
        self.assertEqual(increments.OUTPUT_LIMIT, 32768)

    def test_preview_names_the_model_and_the_size_before_anything_is_sent(self):
        start = increments.create(self.service, dict(start='2026-11-03'))['increments'][0]
        self.daily('2026-11-03')
        with patch('app.local_ai.complete_json', side_effect=AssertionError('nothing is sent')):
            preview = increments.preview(self.service, dict(increment_id=start['id']))
        self.assertEqual(preview['dailies'], 1)
        self.assertEqual(preview['model'], self.service.settings['local_ai_model'])
        self.assertGreater(preview['characters'], 0)
        self.assertTrue(preview['fits'])

    def test_backup_keeps_the_increments_and_restores_them_into_an_empty_library(self):
        increments.create(self.service, dict(start='2026-11-03'))
        folder = Path(self.tmp.name) / 'backups'
        folder.mkdir()
        archive = folder / backup.create(self.service.library.root, folder)['name']
        with tempfile.TemporaryDirectory() as other:
            target = MeetingService(Path(other), PROJECT, google=FakeGoogle())
            try:
                backup.restore(archive, target.library)
                self.assertEqual([r['start'] for r in increments.increments(target)], ['2026-11-03'])
            finally:
                target.close()


class IncrementHTTPTests(unittest.TestCase):
    from tests.test_http import HTTPTests as _HTTP
    setUp, tearDown, request = _HTTP.setUp, _HTTP.tearDown, _HTTP.request

    def test_routes_create_list_detail_and_remove(self):
        status, body, _ = self.request('/api/increments/create', dict(start='2026-11-03'))
        self.assertEqual(status, 200, body)
        created = json.loads(body)['increments'][0]
        listed = json.loads(self.request('/api/increments')[1])
        self.assertEqual(([r['id'] for r in listed['increments']], listed['first_daily']), ([created['id']], None))
        status, body, _ = self.request('/api/increments/detail?id=' + created['id'])
        self.assertEqual((status, json.loads(body)['coverage']['total']), (200, 0))
        status, body, _ = self.request('/api/increments/start', dict(increment_id=created['id']))
        self.assertEqual(status, 400)
        self.assertIn(b'already read', body)
        status, body, _ = self.request('/api/increments/remove', dict(id=created['id']))
        self.assertEqual((status, json.loads(body)['increments']), (200, []))


if __name__ == '__main__':
    unittest.main()
