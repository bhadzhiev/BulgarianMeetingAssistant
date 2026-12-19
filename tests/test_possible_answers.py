"""Questions PR 6 (2026-12-19): possible answers by code, with evidence; dismissed ones never return."""
import unittest

from app import possible_answers
from app.storage import atomic_json
from app.work_graph import WorkGraph
from tests import test_manual_tasks

QUESTION = 'Дали ще сменим доставчика на интернет?'
ANSWER = 'Сменяме доставчика на интернет с оптика'


def meeting(key, day):
    return dict(id=key * 32, title='Weekly ' + key, created=f'2026-10-{day}T10:00:00+03:00')


class FindTests(unittest.TestCase):
    def setUp(self):
        self.asked, self.later, self.earlier = meeting('a', 19), meeting('b', 23), meeting('c', 12)
        self.question = dict(text=QUESTION, origin=dict(meeting_id=self.asked['id'], evidence_timestamp='00:01:00'))

    def find(self, minutes, items=(), evidence=(), sources=None, dismissed=()):
        return possible_answers.find(self.question, [self.earlier, self.asked, self.later], minutes, list(items), list(evidence), sources or {}, dismissed)

    def test_a_later_meeting_line_is_a_candidate_with_its_evidence(self):
        [row] = self.find({self.later['id']: dict(decisions=[dict(text=ANSWER, evidence_timestamp='00:05:00')])})
        self.assertEqual((row['kind'], row['text'], row['meeting_id'], row['timestamp'], row['field']), ('meeting', ANSWER, self.later['id'], '00:05:00', 'decisions'))

    def test_earlier_meetings_and_earlier_moments_are_no_answer(self):
        rows = self.find({self.earlier['id']: dict(decisions=[dict(text=ANSWER)]),
                          self.asked['id']: dict(summary=[dict(text=ANSWER, evidence_timestamp='00:00:30')])})
        self.assertEqual(rows, [])
        [row] = self.find({self.asked['id']: dict(summary=[dict(text=ANSWER, evidence_timestamp='00:20:00')])})
        self.assertEqual(row['timestamp'], '00:20:00', 'later in the same meeting counts')

    def test_a_question_line_and_unrelated_words_are_no_answer(self):
        rows = self.find({self.later['id']: dict(open_questions=[dict(text=ANSWER)], decisions=[dict(text='Купуваме нов принтер за офиса')])})
        self.assertEqual(rows, [])

    def test_decisions_and_source_quotes_are_candidates(self):
        decision = dict(id='d1', kind='decision', status='accepted', text=ANSWER, links=[dict(meeting_id=self.later['id'])])
        quote = dict(id='e1', source_id='s1', quote=ANSWER + ' от понеделник')
        rows = self.find({}, items=[decision], evidence=[quote], sources={'s1': dict(provider='gmail', available=True)})
        self.assertEqual(sorted(row['kind'] for row in rows), ['decision', 'source'])
        self.assertEqual(next(row for row in rows if row['kind'] == 'source')['provider'], 'gmail')

    def test_a_dismissed_candidate_never_returns_and_the_id_is_stable(self):
        minutes = {self.later['id']: dict(decisions=[dict(text=ANSWER)])}
        [row] = self.find(minutes)
        self.assertEqual(self.find(minutes)[0]['id'], row['id'])
        self.assertEqual(self.find(minutes, dismissed=[row['id']]), [])


class ServiceTests(unittest.TestCase):
    setUp = test_manual_tasks.ManualTaskTests.setUp

    def test_the_service_finds_candidates_and_a_dismissal_is_kept_on_the_question(self):
        asked = self.service.library.create('Weekly', 'in_person', {})['id']
        later = self.service.library.create('Weekly', 'in_person', {})['id']
        self.service.library.update(asked, status='ready', created='2026-10-19T10:00:00+03:00')
        self.service.library.update(later, status='ready', created='2026-10-23T10:00:00+03:00')
        atomic_json(self.service.library.directory(later) / 'minutes.json', dict(summary=[], tasks=[], open_questions=[], decisions=[dict(text=ANSWER, evidence_timestamp='00:05:00')]))
        graph = WorkGraph(self.service.items)
        q = graph.question(QUESTION, source=dict(meeting_id=asked, evidence_timestamp='00:01:00'))
        [row] = self.service.possible_answers(dict(id=q['id']))['candidates']
        self.assertEqual(row['meeting_id'], later)
        draft = self.service.possible_answers(dict(text=QUESTION, source=dict(meeting_id=asked, evidence_timestamp='00:01:00')))['candidates']
        self.assertEqual([r['id'] for r in draft], [row['id']], 'a draft of the notes finds the same candidate')
        kept = graph.question_meta(q['id'], q['revision'], dict(dismiss_answers=[row['id']]))
        self.assertEqual(kept['possible_answers_dismissed'], [row['id']])
        self.assertEqual(kept['status'], 'open', 'a dismissal changes nothing else')
        self.assertEqual(self.service.possible_answers(dict(id=q['id']))['candidates'], [])
        with self.assertRaises(ValueError):
            graph.question_meta(q['id'], kept['revision'], dict(dismiss_answers=['not-an-id']))
        with self.assertRaises(ValueError):
            self.service.possible_answers(dict(text=QUESTION, source=dict(meeting_id='short')))


if __name__ == '__main__':
    unittest.main()
