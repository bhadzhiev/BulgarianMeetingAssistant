"""Questions PR 5 (2026-12-19): a question blocks tasks and decisions; Make decision from a question."""
from pathlib import Path
import tempfile
import unittest

from app.items import Registry
from app.work_graph import WorkGraph
from app.work_items import WorkItemConflict


class QuestionBlockingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.registry = Registry(Path(self.tmp.name) / 'items.json')
        self.graph = WorkGraph(self.registry)

    def task(self, text):
        task_id = self.graph._write(lambda data: self._add_task(data, text))
        return self.registry.items[task_id]

    def _add_task(self, data, text):
        item = dict(id=('%016x' % (len(data['items']) + 1)), kind='task', text=text, status='open', owner=None, due_date=None, deadline=None,
                    links=[], source_evidence=[], created='2026-12-19T10:00:00+00:00', history=[], manual=['text'], priority='normal')
        data['items'][item['id']] = item
        return item['id']

    def item(self, key):
        return self.registry.items[key]

    def block(self, question, target):
        return self.graph.relate(question['id'], target['id'], 'blocks', question['revision'], target['revision'])

    def test_a_question_blocks_several_tasks_and_an_answer_never_finishes_them(self):
        q = self.graph.question('Which schema version?')
        first, second = self.task('Validate the schema'), self.task('Deploy the integration')
        self.block(q, first)
        q = self.item(q['id'])
        self.block(q, self.item(second['id']))
        edges = [e for e in self.registry.data['relationships'].values() if e['kind'] == 'blocks']
        self.assertEqual(len(edges), 2)
        self.assertEqual(self.item(first['id'])['history'][-1]['event'], 'question_blocks')
        q = self.item(q['id'])
        answered = self.graph.question(None, item_id=q['id'], revision=q['revision'], answer='Version 3.')
        for key in (first['id'], second['id']):
            task = self.item(key)
            self.assertEqual(task['status'], 'open', 'an answer never completes the task')
            self.assertEqual(task['history'][-1]['event'], 'question_answered')
        self.assertEqual(len([e for e in self.registry.data['relationships'].values() if e['kind'] == 'blocks']), 2, 'the link stays for a reopen')
        self.graph.question(None, item_id=answered['id'], revision=answered['revision'])
        self.assertEqual(self.item(first['id'])['history'][-1]['event'], 'question_reopened')

    def test_only_a_question_blocks_and_only_tasks_or_decisions(self):
        q = self.graph.question('Which host?')
        other = self.graph.question('Which port?')
        with self.assertRaises(ValueError):
            self.block(q, other)
        task = self.task('Install the host')
        with self.assertRaises(ValueError):
            self.graph.relate(task['id'], q['id'], 'blocks', task['revision'], q['revision'])

    def test_unblock_removes_one_link_and_keeps_the_history(self):
        q = self.graph.question('Who signs?')
        task = self.task('Sign the contract')
        edge = self.block(q, task)
        q = self.item(q['id'])
        with self.assertRaises(WorkItemConflict):
            self.graph.unblock(edge['id'], q['revision'] + 5)
        self.graph.unblock(edge['id'], q['revision'])
        self.assertNotIn(edge['id'], self.registry.data['relationships'])
        self.assertEqual([e['event'] for e in self.item(task['id'])['history']][-2:], ['question_blocks', 'question_block_removed'])

    def test_not_needed_ends_the_block_and_open_again_starts_it(self):
        q = self.graph.question('Which vendor?')
        task = self.task('Order the hardware')
        self.block(q, task)
        q = self.item(q['id'])
        closed = self.graph.question_meta(q['id'], q['revision'], dict(state='not_needed', reason='The order is cancelled.'))
        self.assertEqual(self.item(task['id'])['history'][-1]['event'], 'question_not_needed')
        self.graph.question_meta(closed['id'], closed['revision'], dict(state='open'))
        self.assertEqual(self.item(task['id'])['history'][-1]['event'], 'question_reopened')

    def test_make_decision_is_accepted_and_comes_from_the_question(self):
        q = self.graph.question('Which cloud region?')
        q = self.graph.question(None, item_id=q['id'], revision=q['revision'], answer='Frankfurt, for latency.')
        decision = self.graph.make_decision(q['id'], q['revision'], 'We use the Frankfurt region.')
        self.assertEqual((decision['kind'], decision['status'], decision['text'], decision['made_from']), ('decision', 'accepted', 'We use the Frankfurt region.', 'question'))
        edge = next(e for e in self.registry.data['relationships'].values() if e['from_id'] == decision['id'])
        self.assertEqual((edge['kind'], edge['to_id']), ('derives_from', q['id']))
        self.assertEqual(self.item(q['id'])['history'][-1]['event'], 'decision_made')
        with self.assertRaises(WorkItemConflict):
            self.graph.make_decision(q['id'], q['revision'], 'Stale.')
        with self.assertRaises(ValueError):
            self.graph.make_decision(q['id'], self.item(q['id'])['revision'], '   ')



from tests import test_manual_tasks


class DecisionFromQuestionListTests(unittest.TestCase):
    setUp = test_manual_tasks.ManualTaskTests.setUp

    def test_a_decision_from_a_question_shows_while_ai_meeting_items_are_off(self):
        self.assertFalse(self.service.meeting_task_ai())
        graph = WorkGraph(self.service.items)
        q = graph.question('Which backup window?')
        q = graph.question(None, item_id=q['id'], revision=q['revision'], answer='Night, after 22:00.')
        decision = graph.make_decision(q['id'], q['revision'], 'Backups run after 22:00.')
        listed = {row['id'] for row in self.service.item_list(light=True)['items']}
        self.assertIn(decision['id'], listed, 'the person made it, so it is no hidden AI decision')


if __name__ == '__main__':
    unittest.main()
