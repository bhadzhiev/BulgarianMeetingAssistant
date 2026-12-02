import unittest
from unittest.mock import patch

from app import prompts
from app.local_ai import OutputTruncatedError
from meeting_assistant import extract_json


class JsonAnswerTests(unittest.TestCase):
    """The answer of a model is read the same way for every operation (2026-12-02)."""

    def test_the_first_complete_object_is_used(self):
        self.assertEqual(extract_json('Here: {"a": 1} and then {"b": 2}'), {'a': 1})
        self.assertEqual(extract_json('```json\n{"a": "x}"}\n```\nNote: use {curly} braces.'), {'a': 'x}'})
        self.assertEqual(extract_json('<think>{"draft": true}</think>{"a": 1}'), {'a': 1})
        self.assertEqual(extract_json('[1] {"a": [1, 2]}'), {'a': [1, 2]})

    def test_text_without_an_object_is_refused(self):
        for text in ('no json', '{"a": ', 'list: [1, 2]'):
            with self.assertRaisesRegex(ValueError, 'did not return JSON'):
                extract_json(text)

    def test_a_cut_openai_answer_is_reported_without_a_limit_too(self):
        cut = dict(choices=[dict(finish_reason='length', message=dict(content='{"titl'))])
        with patch('meeting_assistant.post_json', return_value=cut):
            with self.assertRaisesRegex(OutputTruncatedError, 'meeting title answer ended'):
                prompts.openai_json([dict(role='user', content='x')], {}, 'meeting_title', 'model', 'key')


if __name__ == '__main__':
    unittest.main()
