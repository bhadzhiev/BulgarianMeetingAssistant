import unittest

from app import local_ai, task_titles


class BudgetTests(unittest.TestCase):
    """One context budget for every AI request (2026-12-02)."""

    def messages(self, chars):
        return [dict(role='system', content='s'), dict(role='user', content='x' * chars)]

    def test_the_output_limit_shrinks_to_the_room_that_is_left(self):
        settings = dict(local_ai_context=16384)
        self.assertEqual(local_ai.fit_output(settings, self.messages(2000), 16384, 'team_analysis'), 16384 - 1000)
        self.assertEqual(local_ai.fit_output(settings, self.messages(2000), 4096, 'team_analysis'), 4096)

    def test_a_request_without_room_for_an_answer_stops_with_a_clear_message(self):
        with self.assertRaisesRegex(ValueError, 'team analysis request needs about 16000 tokens.*Increase the context'):
            local_ai.fit_output(dict(local_ai_context=16384), self.messages(32000), 4096, 'team_analysis')

    def test_an_unknown_context_is_not_checked(self):
        self.assertEqual(local_ai.fit_output({}, self.messages(10 ** 6), 4096, 'x'), 4096)
        self.assertEqual(local_ai.fit_output(dict(local_ai_context=16384, provider='openai'), self.messages(10 ** 6), 4096, 'x'), 4096)

    def test_task_titles_batch_by_size_as_well_as_by_count(self):
        tasks = [dict(id=str(n), text='w' * 1000) for n in range(40)]
        self.assertEqual([len(b) for b in task_titles.batches(tasks, dict(local_ai_context=1_000_000))], [40])
        small = task_titles.batches(tasks, dict(local_ai_context=16384, local_ai_max_tokens=4096))
        self.assertGreater(len(small), 1)
        self.assertEqual(sum(len(b) for b in small), 40)
        self.assertEqual([len(b) for b in task_titles.batches(tasks, {})], [40])


if __name__ == '__main__':
    unittest.main()
