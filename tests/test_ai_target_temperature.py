import io
import json
from pathlib import Path
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

from app.local_ai import complete_json, list_models, server_reason
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class AITargetTemperatureTests(unittest.TestCase):
    def test_a_cloud_target_keeps_the_server_temperature(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(s.close)
        s.settings.update(summarizer='local', local_ai_base_url='https://api.moonshot.ai/v1', local_ai_model='kimi-k3.1-pro', local_ai_temperature='server')
        target = s.repo_reports.target()
        self.assertEqual(target['local_ai_temperature'], 'server')
        with patch('meeting_assistant.post_json', return_value=dict(choices=[dict(message=dict(content='{}'), finish_reason='stop')])) as post:
            complete_json(target, [dict(role='user', content='x')], {}, 'team_review')
        payload = post.call_args.args[1]
        self.assertNotIn('temperature', payload)
        # Kimi K3 always thinks and rejects 'none': the policy asks for its lightest valid effort.
        self.assertEqual(payload['reasoning_effort'], 'low')

    def test_the_error_names_the_server_reason_without_a_key(self):
        body = json.dumps(dict(error=dict(message='invalid temperature: only 1 is allowed for this model, key sk-abcdefghijklmnop'))).encode()
        error = urllib.error.HTTPError('https://api.moonshot.ai/v1/chat/completions', 400, 'Bad Request', {}, io.BytesIO(body))
        reason = server_reason(error)
        self.assertEqual(reason, ' The server answered HTTP 400: invalid temperature: only 1 is allowed for this model, key sk-…')
        self.assertEqual(server_reason(ValueError('x')), '')

    def failure(self, code, api_key='synthetic-key', models=False):
        body = json.dumps(dict(error=dict(message='Invalid Authentication'))).encode()
        error = urllib.error.HTTPError('https://api.example.invalid/v1', code, 'x', {}, io.BytesIO(body))
        target = dict(local_ai_base_url='https://api.example.invalid/v1', local_ai_model='synthetic')
        with patch('app.local_ai.urlopen' if models else 'meeting_assistant.post_json', side_effect=error), self.assertRaises(ValueError) as caught:
            if models: list_models(target['local_ai_base_url'], api_key)
            else: complete_json(target, [dict(role='user', content='x')], {}, 'meeting_minutes', api_key=api_key)
        self.assertNotIn('synthetic-key', str(caught.exception))
        return str(caught.exception)

    def test_a_refused_key_says_so_and_does_not_blame_the_url_or_the_model(self):
        message = self.failure(401)
        self.assertEqual(message, 'Configured API request failed. The server refused the API key. Enter it again in Settings → Notes & AI, save, '
                                  'and click Load available models to test it. No cloud fallback was used. The server answered HTTP 401: Invalid Authentication')
        self.assertIn('The server asks for an API key. Enter it in Settings', self.failure(401, api_key=''))
        self.assertIn('The server refused access. Check that your API key can use this address and this model.', self.failure(403))
        # Every other error keeps the general advice.
        for code in (400, 404, 429, 500):
            self.assertIn('Check the API URL, model and response format in Settings.', self.failure(code))

    def test_the_model_list_gives_the_same_explanation(self):
        self.assertIn('Cannot list the models. The server refused the API key.', self.failure(401, models=True))
        self.assertIn('The server refused access.', self.failure(403, models=True))
        self.assertIn('Save the API key for this address in Settings first', self.failure(401, api_key='', models=True))


if __name__ == '__main__':
    unittest.main()
