"""The report of an increment back to the team: facts by code, one AI draft that cites them, the person's edit (2026-12-13)."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app import backup, increment_report, increments
from app.service import MeetingService
from tests.test_app import wait_for
from tests.test_calendar import FakeGoogle
from tests import test_increments as base
from tests.test_increments import answer, mention

PROJECT = Path(__file__).resolve().parents[1]
DAYS = ('2026-11-03', '2026-11-04', '2026-11-05')


def day_answer(state_paper):
    """Борис waits on dev AWX and on Вера each day; Вера's PaperCut work goes from planned to done."""
    return dict(answer(), mentions=[
        mention('Борис', 'PacketFence deployment през AWX', 'Чакам dev AWX средата', '00:00:09', 'waiting',
                ['PacketFence', 'AWX'], waiting_on='Вера', waiting_on_person='Вера'),
        mention('Вера', 'PaperCut сертификати', 'Сертификатите в PaperCut са готови', '00:00:21', state_paper, ['PaperCut'])])


class IncrementReportTests(unittest.TestCase):
    daily, complete = base.IncrementTests.daily, base.IncrementTests.complete

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.service = MeetingService(Path(self.tmp.name), PROJECT, google=FakeGoogle())
        self.service.save_settings(dict(summarizer='local'))
        self.increment = increments.create(self.service, dict(start=DAYS[0]))['increments'][0]
        for day, state in zip(DAYS, ('planned', 'continues', 'done')):
            increments.extract(self.service, self.daily(day), self.complete(day_answer(state)))

    def tearDown(self):
        self.service.close()
        self.tmp.cleanup()

    def draft_answer(self, data):
        stuck = next(r for r in data['problems'] if 'stuck' in r['kind'])
        return dict(summary='Екипът работи по PacketFence и PaperCut.',
                    went_well=[dict(text='PaperCut сертификатите са готови.', evidence=['e1', 'e99']), dict(text='Без доказателство', evidence=[])],
                    problems=[dict(signal=stuck['id'], title='PacketFence чака', what_we_see='Три дейли подред.', question='Какво липсва?', evidence=['e99']),
                              dict(signal=stuck['id'], title='Повторен сигнал', what_we_see='', question='', evidence=[]),
                              dict(signal='измислен', title='Измислен', what_we_see='', question='', evidence=['e1'])],
                    questions=['Кой вдига dev AWX?'])

    def test_the_facts_find_stuck_work_without_a_task_the_person_the_team_waits_for_and_what_went_well(self):
        data = increment_report.facts(self.service, self.increment['id'])
        kinds = {kind: row for row in data['problems'] for kind in row['kind']}
        self.assertEqual(set(kinds), {'stuck', 'no_task', 'waits_for_person'})
        self.assertEqual(kinds['stuck']['title'], 'PacketFence deployment през AWX')
        self.assertIs(kinds['stuck'], kinds['no_task'], 'one signal with two kinds; finished PaperCut needs no task')
        self.assertEqual((kinds['waits_for_person']['title'], kinds['waits_for_person']['dailies']), ('Вера', 3))
        self.assertEqual([row['title'] for row in data['went_well']], ['PaperCut сертификати'])
        numbers = data['numbers']
        self.assertEqual((numbers['dailies'], numbers['mentions'], numbers['done'], numbers['waiting'], numbers['repeated']), (3, 6, 1, 3, 2))
        self.assertIsNone(data['previous'])
        self.service.create_task(dict(text='PacketFence deployment през AWX', request_id='a' * 32))
        again = increment_report.facts(self.service, self.increment['id'])
        self.assertNotIn('no_task', {kind for row in again['problems'] for kind in row['kind']})

    def test_the_draft_keeps_only_known_signals_and_evidence_and_is_saved_as_markdown(self):
        calls = []
        def complete(target, messages, schema, name, timeout, api_key):
            calls.append(dict(messages=messages, schema=schema, name=name))
            return self.draft_answer(increment_report.facts(self.service, self.increment['id']))
        report = increment_report.generate(self.service, self.increment['id'], complete)
        self.assertEqual(calls[0]['name'], 'increment_report')
        request = calls[0]['messages'][1]['content']
        self.assertIn('СИГНАЛИ ЗА ПРОБЛЕМИ:', request)
        self.assertIn('e1: 2026-11-03', request)
        signals = calls[0]['schema']['properties']['problems']['items']['properties']['signal']['enum']
        self.assertEqual(len(signals), 2)
        draft = report['draft']
        self.assertEqual([w['evidence'] for w in draft['went_well']], [['e1']])
        self.assertEqual([p['title'] for p in draft['problems']], ['PacketFence чака'])
        self.assertTrue(draft['problems'][0]['evidence'], 'falls back to the evidence of the signal')
        text = report['text']
        for heading in ('# Инкремент 1 · 03.11.2026 – днес', '## Какво се получи добре', '### Проблем 1 · PacketFence чака',
                        '**Въпрос към екипа:** Какво липсва?', '| Дейли срещи | 3 |', '1. Кой вдига dev AWX?'):
            self.assertIn(heading, text)
        self.assertIn('> „Чакам dev AWX средата“ — Борис', text)
        saved = increment_report.read(self.service, self.increment['id'])
        self.assertEqual((saved['revision'], saved['stale']), (1, False))
        increments.extract(self.service, self.daily('2026-11-06'), self.complete(day_answer('done')))
        self.assertTrue(increment_report.read(self.service, self.increment['id'])['stale'])

    def test_the_numbers_count_planned_starts_and_send_no_task_titles(self):
        made = [self.service.create_task(dict(request_id=c * 32, text='Задача ' + c, start_date=start))
                for c, start in (('a', '2026-11-05'), ('b', '2026-11-10'), ('c', '2099-01-01'))]
        self.service.update_item(made[1]['id'], made[1]['text'], dict(workflow_state='in_progress'),
                                 self.service.items.items[made[1]['id']].get('revision'))
        data = increment_report.facts(self.service, self.increment['id'])
        self.assertEqual((data['numbers']['planned_starts'], data['numbers']['not_started']), (2, 1))
        calls = []
        def complete(target, messages, schema, name, timeout, api_key):
            calls.append(messages)
            return self.draft_answer(increment_report.facts(self.service, self.increment['id']))
        report = increment_report.generate(self.service, self.increment['id'], complete)
        request = calls[0][1]['content']
        self.assertIn('"planned_starts": 2, "not_started": 1', request)
        self.assertNotIn('Задача a', request)
        self.assertIn('| Задачи с начало в периода | 2 |', report['text'])
        self.assertIn('| От тях незапочнати | 1 |', report['text'])

    def test_the_person_edits_the_text_and_a_stale_revision_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'Draft the report first'):
            increment_report.save(self.service, dict(increment_id=self.increment['id'], text='x', revision=0))
        increment_report.generate(self.service, self.increment['id'],
                                  lambda *a, **k: self.draft_answer(increment_report.facts(self.service, self.increment['id'])))
        saved = increment_report.save(self.service, dict(increment_id=self.increment['id'], text='# Моят текст\n', revision=1))
        self.assertEqual(saved['revision'], 2)
        self.assertEqual(increment_report.read(self.service, self.increment['id'])['text'], '# Моят текст\n')
        with self.assertRaisesRegex(ValueError, 'changed in the meantime'):
            increment_report.save(self.service, dict(increment_id=self.increment['id'], text='стар', revision=1))
        for bad in (None, 'x' * (increment_report.TEXT_LIMIT + 1)):
            with self.subTest(bad=bad is None), self.assertRaises(ValueError):
                increment_report.save(self.service, dict(increment_id=self.increment['id'], text=bad, revision=2))
        with self.assertRaisesRegex(ValueError, 'Choose an increment'):
            increment_report.read(self.service, '../x')

    def test_an_empty_answer_saves_nothing(self):
        with self.assertRaisesRegex(ValueError, 'empty report'):
            increment_report.generate(self.service, self.increment['id'], lambda *a, **k: dict(summary='', went_well=[], problems=[], questions=[]))
        self.assertIsNone(increment_report.read(self.service, self.increment['id']))

    def test_preview_sends_nothing_and_needs_read_dailies(self):
        with patch('app.local_ai.complete_json', side_effect=AssertionError('nothing is sent')):
            preview = increment_report.preview(self.service, dict(increment_id=self.increment['id']))
        self.assertEqual((preview['model'], preview['signals']), (self.service.settings['local_ai_model'], 2))
        self.assertGreater(preview['characters'], 0)
        later = increments.create(self.service, dict(start='2026-11-10'))['increments'][1]
        with self.assertRaisesRegex(ValueError, 'Read the dailies'):
            increment_report.preview(self.service, dict(increment_id=later['id']))

    def test_a_later_increment_is_compared_with_the_previous_one(self):
        later = increments.create(self.service, dict(start='2026-11-05'))['increments'][1]
        data = increment_report.facts(self.service, later['id'])
        self.assertEqual((data['numbers']['dailies'], data['previous']['numbers']['dailies']), (1, 2))
        self.assertIn('| Показател | Този инкремент | Предишният |', increment_report.markdown(
            dict(summary='x', went_well=[], problems=[], questions=[]), data, {}))

    def test_the_job_writes_the_report_in_the_background(self):
        with patch('app.local_ai.complete_json', side_effect=lambda *a, **k: self.draft_answer(increment_report.facts(self.service, self.increment['id']))):
            job = self.service.increment_report_job.start(dict(increment_id=self.increment['id']))
            wait_for(lambda: not self.service.increment_report_job.status(job['id'])['running'])
        self.assertEqual(self.service.increment_report_job.status(job['id'])['status'], 'Ready')
        self.assertIsNotNone(increment_report.overview(self.service, self.increment['id'])['report'])
        with patch('app.local_ai.complete_json', side_effect=ValueError('Configured API request failed')):
            job = self.service.increment_report_job.start(dict(increment_id=self.increment['id']))
            wait_for(lambda: not self.service.increment_report_job.status(job['id'])['running'])
        status = self.service.increment_report_job.status(job['id'])
        self.assertEqual(status['status'], 'Failed')
        self.assertEqual(increment_report.read(self.service, self.increment['id'])['revision'], 1, 'a failure keeps the saved report')

    def test_backup_keeps_the_report_with_its_increments(self):
        increment_report.generate(self.service, self.increment['id'],
                                  lambda *a, **k: self.draft_answer(increment_report.facts(self.service, self.increment['id'])))
        folder = Path(self.tmp.name) / 'backups'
        folder.mkdir()
        archive = folder / backup.create(self.service.library.root, folder)['name']
        with tempfile.TemporaryDirectory() as other:
            target = MeetingService(Path(other), PROJECT, google=FakeGoogle())
            try:
                backup.restore(archive, target.library)
                self.assertTrue((target.library.root / 'increment-reports' / (self.increment['id'] + '.json')).is_file())
            finally:
                target.close()


class IncrementPeopleTests(IncrementReportTests):
    """Lines for each person: "to improve" is 1:1-only until the manager shares it; finalize fixes a version (2026-12-14)."""
    test_the_facts_find_stuck_work_without_a_task_the_person_the_team_waits_for_and_what_went_well = None
    test_the_draft_keeps_only_known_signals_and_evidence_and_is_saved_as_markdown = None
    test_the_person_edits_the_text_and_a_stale_revision_is_refused = None
    test_an_empty_answer_saves_nothing = test_preview_sends_nothing_and_needs_read_dailies = None
    test_a_later_increment_is_compared_with_the_previous_one = test_the_job_writes_the_report_in_the_background = None
    test_backup_keeps_the_report_with_its_increments = None

    def people_answer(self, increment_id=None):
        data = increment_report.facts(self.service, increment_id or self.increment['id'])
        increment_report.evidence_table(data)
        rows = {row['name']: row for row in data['people']}
        own = lambda name: [k for k, m in zip(rows[name]['evidence'], rows[name]['mentions']) if m['person'] == name]
        answer = self.draft_answer(data)
        answer['people'] = [
            dict(person='Вера', good=[dict(text='Довърши сертификатите в PaperCut.', evidence=own('Вера')[:1])],
                 improve=[dict(text='Кажи по-рано, когато Борис те чака.', evidence=rows['Вера']['evidence'][-1:])]),
            dict(person='Борис', good=[dict(text='Чужд цитат', evidence=own('Вера')[:1])],
                 improve=[dict(text='Поискай dev AWX средата по-рано.', evidence=own('Борис')[:1])]),
            dict(person='Гошо', good=[dict(text='Непознат', evidence=own('Вера')[:1])], improve=[])]
        return answer

    def draft(self, increment_id=None):
        return increment_report.generate(self.service, increment_id or self.increment['id'], lambda *a, **k: self.people_answer(increment_id))

    def test_each_person_gets_lines_from_own_quotes_and_to_improve_stays_out_of_the_team_text(self):
        data = increment_report.facts(self.service, self.increment['id'])
        self.assertEqual([(r['name'], r['dailies'], r['waited_for']) for r in data['people']], [('Борис', 3, 0), ('Вера', 3, 3)])
        calls = []
        def complete(target, messages, schema, name, timeout, api_key):
            calls.append(schema)
            return self.people_answer()
        report = increment_report.generate(self.service, self.increment['id'], complete)
        self.assertEqual(calls[0]['properties']['people']['items']['properties']['person']['enum'], ['Борис', 'Вера'])
        people = report['draft']['people']
        self.assertEqual([(r['person'], len(r['good']), len(r['improve'])) for r in people], [('Борис', 0, 1), ('Вера', 1, 1)])
        self.assertTrue(all(line['share'] == '1:1' and len(line['id']) == 12 for r in people for line in r['improve']))
        text = report['text']
        self.assertIn('## По хора\n\n### Вера\n- ✅ Довърши сертификатите в PaperCut.\n', text)
        self.assertNotIn('🔧', text)
        self.assertNotIn('### Борис', text)

    def test_the_manager_shares_a_line_with_the_team_and_takes_it_back(self):
        report = self.draft()
        boris = report['draft']['people'][0]['improve'][0]
        shared = increment_report.share(self.service, dict(increment_id=self.increment['id'], revision=1, line_id=boris['id'], share='team'))
        self.assertIn('## По хора\n\n### Вера\n- ✅ Довърши сертификатите в PaperCut.\n\n### Борис\n- 🔧 Поискай dev AWX средата по-рано.\n', shared['text'])
        vera = report['draft']['people'][1]['improve'][0]
        shared = increment_report.share(self.service, dict(increment_id=self.increment['id'], revision=2, line_id=vera['id'], share='team'))
        self.assertIn('### Вера\n- ✅ Довърши сертификатите в PaperCut.\n- 🔧 Кажи по-рано, когато Борис те чака.\n', shared['text'])
        back = increment_report.share(self.service, dict(increment_id=self.increment['id'], revision=3, line_id=vera['id'], share='1:1'))
        self.assertTrue(back['removed'])
        self.assertNotIn('Кажи по-рано', back['text'])
        edited = back['text'].replace('Поискай dev AWX', 'Поискай навреме dev AWX')
        increment_report.save(self.service, dict(increment_id=self.increment['id'], revision=4, text=edited))
        kept = increment_report.share(self.service, dict(increment_id=self.increment['id'], revision=5, line_id=boris['id'], share='1:1'))
        self.assertFalse(kept['removed'], 'an edited line is left for the manager to remove')
        self.assertEqual(kept['draft']['people'][0]['improve'][0]['share'], '1:1')
        with self.assertRaisesRegex(ValueError, 'no longer in the report'):
            increment_report.share(self.service, dict(increment_id=self.increment['id'], revision=6, line_id='x', share='team'))

    def test_a_final_report_changes_only_in_a_new_version(self):
        self.draft()
        final = increment_report.finalize(self.service, dict(increment_id=self.increment['id'], revision=1))
        self.assertEqual((final['status'], final['versions'][0]['version'], final['versions'][0]['problems'][0]['title']), ('final', 1, 'PacketFence чака'))
        for change in (lambda: increment_report.save(self.service, dict(increment_id=self.increment['id'], revision=2, text='x')),
                       lambda: increment_report.finalize(self.service, dict(increment_id=self.increment['id'], revision=2)),
                       lambda: self.draft(), lambda: self.service.increment_report_job.start(dict(increment_id=self.increment['id']))):
            with self.assertRaisesRegex(ValueError, 'final'):
                change()
        draft = increment_report.new_version(self.service, dict(increment_id=self.increment['id'], revision=2))
        self.assertEqual(draft['status'], 'draft')
        increment_report.save(self.service, dict(increment_id=self.increment['id'], revision=3, text='# Втора\n'))
        again = increment_report.finalize(self.service, dict(increment_id=self.increment['id'], revision=4))
        self.assertEqual([v['text'][:8] for v in again['versions']], [final['versions'][0]['text'][:8], '# Втора\n'])

    def test_the_next_increment_shows_whether_the_last_problems_are_still_seen(self):
        self.draft()
        increment_report.finalize(self.service, dict(increment_id=self.increment['id'], revision=1))
        later = increments.create(self.service, dict(start='2026-11-06'))['increments'][1]
        for day in ('2026-11-06', '2026-11-07', '2026-11-08'):
            increments.extract(self.service, self.daily(day), self.complete(day_answer('continues')))
        last = increment_report.facts(self.service, later['id'])['last_time']
        self.assertEqual((last['number'], last['version']), (1, 1))
        self.assertEqual([(p['title'], p['still']) for p in last['problems']], [('PacketFence чака', True)])
        report = self.draft(later['id'])
        self.assertIn('## Миналия път\n\nПроблемите от отчета за инкремент 1:\n\n- PacketFence чака — още се вижда\n', report['text'])

    def test_person_lines_can_be_chosen_for_the_1_1_inside_its_period(self):
        import datetime as dt
        from app.team_facts import TZ
        self.draft()
        rows = increment_report.person_candidates(self.service, {'вера'}, dt.datetime(2026, 11, 1, tzinfo=TZ), dt.datetime(2026, 12, 1, tzinfo=TZ))
        self.assertEqual(sorted(r['category'] for r in rows), ['increment_good', 'increment_improve'])
        good = next(r for r in rows if r['category'] == 'increment_good')
        self.assertEqual(good['text'], 'Инкремент 1 · добро: Довърши сертификатите в PaperCut.')
        self.assertEqual(good['quote'], 'Сертификатите в PaperCut са готови')
        self.assertEqual(len(good['id']), 24)
        self.assertEqual(increment_report.person_candidates(self.service, {'вера'}, dt.datetime(2026, 12, 1, tzinfo=TZ),
                                                            dt.datetime(2027, 1, 1, tzinfo=TZ)), [])


class IncrementReportHTTPTests(unittest.TestCase):
    from tests.test_http import HTTPTests as _HTTP
    setUp, tearDown, request = _HTTP.setUp, _HTTP.tearDown, _HTTP.request

    def test_routes_read_preview_and_refuse_a_save_without_a_draft(self):
        created = json.loads(self.request('/api/increments/create', dict(start='2026-11-03'))[1])['increments'][0]
        status, body, _ = self.request('/api/increments/report?id=' + created['id'])
        self.assertEqual(status, 200, body)
        self.assertEqual((json.loads(body)['report'], json.loads(body)['facts']['problems']), (None, []))
        status, body, _ = self.request('/api/increments/report/preview', dict(increment_id=created['id']))
        self.assertEqual(status, 400)
        self.assertIn(b'Read the dailies', body)
        status, body, _ = self.request('/api/increments/report/save', dict(increment_id=created['id'], text='x', revision=0))
        self.assertEqual(status, 400)
        for action in ('share', 'finalize', 'version'):
            status, body, _ = self.request('/api/increments/report/' + action, dict(increment_id=created['id'], revision=0, share='team'))
            self.assertEqual((action, status), (action, 400))
            self.assertIn(b'Draft the report first', body)
        status, body, _ = self.request('/api/increments/report/status?job=x')
        self.assertEqual(status, 400)


if __name__ == '__main__':
    unittest.main()
