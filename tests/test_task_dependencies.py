"""Task dependencies: existing tasks, no cycle, and a delete that keeps the history (2026-12-14)."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class TaskDependencyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.s = MeetingService(Path(self.tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(self.tmp.name) / 'backups'); self.addCleanup(self.s.close)
        self.a, self.b, self.c = (self.s.create_task(dict(request_id=ch * 32, text='Task ' + ch)) for ch in 'abc')

    def waits(self, task, deps):
        current = self.s.items.items[task['id']]
        return self.s.update_item(task['id'], current['text'], dict(depends_on=deps), current['revision'])

    def test_a_task_waits_for_existing_tasks_and_the_history_keeps_the_change(self):
        saved = self.waits(self.a, [self.b['id'], self.c['id'], self.b['id']])
        self.assertEqual(saved['depends_on'], [self.b['id'], self.c['id']])
        self.assertEqual(self.s.items.items[self.a['id']]['history'][-1]['changes']['depends_on'], [None, [self.b['id'], self.c['id']]])
        row = next(r for r in self.s.item_list(light=True)['items'] if r['id'] == self.a['id'])
        self.assertEqual(row['depends_on'], [self.b['id'], self.c['id']])

    def test_itself_a_missing_task_a_decision_too_many_and_a_cycle_are_refused(self):
        for deps, message in (([self.a['id']], 'cannot wait for itself'), (['f' * 16], 'Choose existing tasks'),
                              ([format(n, 'x') for n in range(21)], 'at most 20'), ('x', 'at most 20')):
            with self.subTest(deps=deps), self.assertRaisesRegex(ValueError, message):
                self.waits(self.a, deps)
        self.waits(self.a, [self.b['id']])
        self.waits(self.b, [self.c['id']])
        with self.assertRaisesRegex(ValueError, 'makes a cycle'):
            self.waits(self.c, [self.a['id']])
        self.assertIsNone(self.s.items.items[self.c['id']].get('depends_on'))

    def test_deleting_a_task_removes_it_from_the_tasks_that_waited_for_it(self):
        self.waits(self.a, [self.b['id'], self.c['id']])
        b = self.s.items.items[self.b['id']]
        self.s.delete_item(self.b['id'], b['text'], b['revision'])
        item = self.s.items.items[self.a['id']]
        self.assertEqual(item['depends_on'], [self.c['id']])
        self.assertEqual(item['history'][-1]['text'], 'A task it waited for was deleted: Task b')

    def test_a_new_task_waits_for_existing_tasks(self):
        made = self.s.create_task(dict(request_id='d' * 32, text='Task d', depends_on=[self.a['id'], self.b['id'], self.a['id']]))
        item = self.s.items.items[made['id']]
        self.assertEqual((item['depends_on'], 'depends_on' in item['manual']), ([self.a['id'], self.b['id']], True))
        for deps, message in ((['f' * 16], 'Choose existing tasks'), ([format(n, 'x') for n in range(21)], 'at most 20'), ('x', 'at most 20')):
            with self.subTest(deps=deps), self.assertRaisesRegex(ValueError, message):
                self.s.create_task(dict(request_id='e' * 32, text='Task e', depends_on=deps))
        self.assertNotIn('depends_on', self.s.items.items[self.c['id']])

    def test_a_damaged_saved_list_is_refused_on_load(self):
        from app.work_items import normalize
        base = dict(self.s.items.items[self.a['id']])
        for bad in ('x', [self.a['id']], ['g' * 12], [self.b['id'], self.b['id']]):
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, 'Invalid task dependencies'):
                normalize(dict(base, depends_on=bad))


if __name__ == '__main__':
    unittest.main()
