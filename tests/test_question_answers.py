"""Questions PR 2 (2026-12-19): Markdown answers, who answered, who recorded, sources and answer versions."""
from pathlib import Path
import tempfile
import unittest

from app.items import Registry
from app.work_graph import WorkGraph


class QuestionAnswerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.registry = Registry(Path(self.tmp.name) / 'items.json')
        self.graph = WorkGraph(self.registry)
        self.meeting = 'a' * 32

    def answer(self, q, text, **values):
        return self.graph.question(None, item_id=q['id'], revision=q['revision'], answer=text, **values)

    def test_an_answer_keeps_who_gave_it_who_recorded_it_and_its_sources(self):
        q = self.graph.question('Which storage plan applies?')
        sources = [dict(kind='meeting', meeting_id=self.meeting, timestamp='00:14:32'), dict(kind='link', url='https://example.com/plan', title='Plan')]
        done = self.answer(q, '**Plan B**\n\n- weekly copies', answered_by=dict(name='Ivan'), recorded_by=dict(person_id='p1'), answer_sources=sources)
        self.assertEqual(done['status'], 'answered')
        self.assertEqual(done['answer'], '**Plan B**\n\n- weekly copies')
        self.assertEqual(done['answered_by'], dict(name='Ivan'))
        self.assertEqual(done['answer_recorded_by'], dict(person_id='p1'))
        self.assertEqual(done['answer_sources'], sources)
        self.assertEqual(len(done['answers']), 1)
        self.assertEqual(done['answers'][0]['recorded_by'], dict(person_id='p1'))
        self.assertTrue(done['answers'][0]['at'])

    def test_a_manual_answer_needs_no_source_and_no_person(self):
        q = self.graph.question('Who owns the schema?')
        done = self.answer(q, 'The data team.')
        self.assertEqual((done['answered_by'], done['answer_sources']), (None, []))

    def test_versions_grow_and_a_reopen_keeps_them(self):
        q = self.graph.question('When is the cut-over?')
        first = self.answer(q, 'Friday.')
        second = self.answer(first, 'Monday, after the review.', answered_by=dict(email='maria@example.com'))
        same = self.answer(second, 'Monday, after the review.', answered_by=dict(email='maria@example.com'))
        self.assertEqual([v['answer'] for v in same['answers']], ['Friday.', 'Monday, after the review.'], 'an unchanged save adds no version')
        reopened = self.graph.question(None, item_id=same['id'], revision=same['revision'])
        self.assertEqual((reopened['status'], reopened['answer'], reopened['answered_by']), ('open', None, None))
        self.assertEqual(len(reopened['answers']), 2, 'a reopen keeps every earlier answer')
        again = self.answer(reopened, 'Tuesday.')
        self.assertEqual([v['answer'] for v in again['answers']], ['Friday.', 'Monday, after the review.', 'Tuesday.'])

    def test_an_answer_from_before_the_versions_becomes_the_first_version(self):
        q = self.graph.question('Which port?')
        def legacy(data):
            data['items'][q['id']].update(status='answered', answer='Port 8443')
            data['items'][q['id']].pop('answers', None)
            return data['items'][q['id']]
        old = self.graph._write(legacy)
        new = self.answer(old, 'Port 443')
        self.assertEqual(new['answers'][0], dict(answer='Port 8443', answered_by=None, sources=[], recorded_by=None, at=None, earlier=True))
        self.assertEqual(new['answers'][1]['answer'], 'Port 443')

    def test_invalid_people_and_sources_are_refused(self):
        q = self.graph.question('Which region?')
        for values in (dict(answered_by=dict()), dict(answered_by=dict(email='not-an-email')), dict(answered_by=dict(role='x')),
                       dict(answer_sources=[dict(kind='meeting', meeting_id='short')]), dict(answer_sources=[dict(kind='link', url='ftp://x')]),
                       dict(answer_sources=[dict(kind='file', path='/etc')]), dict(answer_sources=[dict(kind='link', url='https://e.com')] * 11)):
            with self.subTest(values=values), self.assertRaises(ValueError):
                self.answer(q, 'Europe.', **values)
        self.assertEqual(self.registry.items[q['id']]['status'], 'open', 'a refused answer changes nothing')

    def test_the_history_names_the_changed_answer_fields(self):
        q = self.graph.question('Which vendor?')
        done = self.answer(q, 'Vendor A.', answered_by=dict(name='Ivan'))
        changes = done['history'][-1]['changes']
        self.assertEqual(changes['answer'], [None, 'Vendor A.'])
        self.assertEqual(changes['answered_by'], [None, dict(name='Ivan')])
        self.assertNotIn('answer_sources', changes, 'an empty source list is no change')


if __name__ == '__main__':
    unittest.main()
