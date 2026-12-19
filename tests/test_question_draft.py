"""Questions PR 7 (2026-12-19): Find answer sends nothing; an AI draft needs selected passages and an approved preview."""
from unittest.mock import patch
import unittest

from app import question_draft
from app.service import DEFAULTS
from tests import test_search
from tests.ai_meeting_tasks import setUpModule, tearDownModule  # noqa: F401  the scenario of the search tests

QUESTION = 'Какво решихме за резервния интернет?'


class QuestionDraftTests(unittest.TestCase):
    setUp, tearDown = test_search.SearchTests.setUp, test_search.SearchTests.tearDown
    meeting, scenario = test_search.SearchTests.meeting, test_search.SearchTests.scenario

    def test_find_answer_sends_nothing_and_keys_are_stable(self):
        self.scenario()
        with patch('app.local_ai.complete_json') as model, patch.object(self.service, 'settings', dict(DEFAULTS, summarizer='local')):
            first = question_draft.passages(self.service, dict(text=QUESTION))
            again = question_draft.passages(self.service, dict(text=QUESTION))
        model.assert_not_called()
        self.assertTrue(first)
        self.assertEqual([row['key'] for row in first], [row['key'] for row in again])

    def test_the_preview_shows_the_model_and_the_exact_text_of_the_selected_passages_only(self):
        self.scenario()
        settings = dict(DEFAULTS, summarizer='local', local_ai_model='synthetic-model', local_ai_base_url='http://127.0.0.1:1234/v1')
        with patch.object(self.service, 'settings', settings):
            found = question_draft.passages(self.service, dict(text=QUESTION))
            chosen, left = found[0], found[1:]
            seen = question_draft.preview(self.service, dict(text=QUESTION, keys=[chosen['key']]))
        self.assertEqual((seen['provider'], seen['model'], seen['base_url'], seen['passages']), ('local', 'synthetic-model', 'http://127.0.0.1:1234/v1', 1))
        self.assertIn(chosen['text'], seen['text'])
        for other in left:
            if other['text'] not in chosen['text']:
                self.assertNotIn(other['text'], seen['text'], 'a passage that is not selected is not sent')

    def test_a_draft_needs_the_approval_and_sends_the_selected_passages(self):
        self.scenario()
        with patch.object(self.service, 'settings', dict(DEFAULTS, summarizer='local')):
            found = question_draft.passages(self.service, dict(text=QUESTION))
            body = dict(text=QUESTION, keys=[found[0]['key']])
            with patch('app.local_ai.complete_json') as model, self.assertRaises(ValueError):
                question_draft.draft(self.service, dict(body, approval='forged'))
            model.assert_not_called()
            approval = question_draft.preview(self.service, body)['approval']
            reply = {'found': True, 'answer': 'Резервният интернет ще е LTE рутер.', 'sources': [1]}
            with patch('app.local_ai.complete_json', return_value=reply) as model:
                result = question_draft.draft(self.service, dict(body, approval=approval))
        self.assertEqual(model.call_count, 1)
        self.assertEqual((result['found'], result['answer']), (True, 'Резервният интернет ще е LTE рутер.'))
        self.assertEqual(result['cited'][0]['key'], found[0]['key'])

    def test_no_provider_and_bad_choices_are_refused(self):
        self.scenario()
        with patch.object(self.service, 'settings', dict(DEFAULTS, summarizer='none')):
            found = question_draft.passages(self.service, dict(text=QUESTION))
            with self.assertRaisesRegex(ValueError, 'notes provider'):
                question_draft.preview(self.service, dict(text=QUESTION, keys=[found[0]['key']]))
        with patch.object(self.service, 'settings', dict(DEFAULTS, summarizer='local')):
            for keys in ([], ['x'], ['a' * 24] * 13, ['b' * 24]):
                with self.subTest(keys=keys), self.assertRaises(ValueError):
                    question_draft.preview(self.service, dict(text=QUESTION, keys=keys))


if __name__ == '__main__':
    unittest.main()
