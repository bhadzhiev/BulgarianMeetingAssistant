"""Questions PR 3 (2026-12-19): Open, Asked, Answered and Not needed; asked to, raised by, due date, partial answers."""
from pathlib import Path
import tempfile
import unittest

from app.items import Registry
from app.work_graph import WorkGraph


class QuestionLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.registry = Registry(Path(self.tmp.name) / 'items.json')
        self.graph = WorkGraph(self.registry)

    def meta(self, q, **changes):
        return self.graph.question_meta(q['id'], q['revision'], changes)

    def answer(self, q, text, **values):
        return self.graph.question(None, item_id=q['id'], revision=q['revision'], answer=text, **values)

    def test_asking_a_person_makes_the_question_asked_and_clearing_opens_it(self):
        q = self.graph.question('Who approves the schema?')
        asked = self.meta(q, asked_to=dict(name='Ivan'), raised_by=dict(email='maria@example.com'), due_date='2026-12-22')
        self.assertEqual((asked['status'], asked['asked_to'], asked['raised_by'], asked['due_date']),
                         ('asked', dict(name='Ivan'), dict(email='maria@example.com'), '2026-12-22'))
        self.assertEqual(asked['history'][-1]['changes']['status'], ['open', 'asked'])
        opened = self.meta(asked, asked_to=None)
        self.assertEqual(opened['status'], 'open')

    def test_asked_needs_a_person_and_not_needed_needs_a_reason(self):
        q = self.graph.question('Which hosting?')
        with self.assertRaises(ValueError):
            self.meta(q, state='asked')
        with self.assertRaises(ValueError):
            self.meta(q, state='not_needed')
        closed = self.meta(q, state='not_needed', reason='The project moved to another team.')
        self.assertEqual((closed['status'], closed['not_needed_reason']), ('not_needed', 'The project moved to another team.'))
        with self.assertRaises(ValueError):
            self.answer(closed, 'Cloud A.')
        reopened = self.meta(closed, state='open')
        self.assertEqual((reopened['status'], reopened['not_needed_reason']), ('open', None))

    def test_a_partial_answer_keeps_the_question_open_or_asked(self):
        q = self.meta(self.graph.question('What is the budget?'), asked_to=dict(name='Finance'))
        partial = self.answer(q, 'About half is known.', partial=True)
        self.assertEqual((partial['status'], partial['answer_partial']), ('asked', True))
        self.assertTrue(partial['answers'][-1]['partial'])
        full = self.answer(partial, 'The full budget is approved.')
        self.assertEqual((full['status'], full['answer_partial']), ('answered', False))
        self.assertEqual(len(full['answers']), 2)
        reopened = self.graph.question(None, item_id=full['id'], revision=full['revision'])
        self.assertEqual(reopened['status'], 'asked', 'a reopen goes back to the person it was asked to')
        self.assertEqual(len(reopened['answers']), 2)

    def test_an_answered_question_changes_state_only_through_a_reopen(self):
        done = self.answer(self.graph.question('Which port?'), '443.')
        with self.assertRaises(ValueError):
            self.meta(done, state='not_needed', reason='Obsolete.')
        dated = self.meta(done, due_date='2026-12-31')
        self.assertEqual((dated['status'], dated['due_date']), ('answered', '2026-12-31'))

    def test_invalid_changes_are_refused(self):
        q = self.graph.question('Which region?')
        for changes in (dict(), dict(state='answered'), dict(due_date='22.12.2026'), dict(due_date='2026-02-30'),
                        dict(asked_to=dict(email='x')), dict(owner='Ivan')):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.graph.question_meta(q['id'], q['revision'], changes)


if __name__ == '__main__':
    unittest.main()
