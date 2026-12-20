"""Approval of an Ask Atlanta conversation (2026-12-20, Ask Atlanta PR 4): once per context and model, again when it reads more."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app.ask_approval import ApprovalNeeded, AskApprovals
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
REPLY = {'found': True, 'answer': 'The pump is replaced.', 'sources': [1]}


class ApprovalTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.s.settings.update(summarizer='local', local_ai_model='synthetic-model', local_ai_base_url='http://127.0.0.1:9999/v1')
        self.a, self.b = self.meeting('Pump review', 'The pump must be replaced.'), self.meeting('Labels', 'The pump is fine now.')
        self.ana = self.s.save_person(dict(name='Ana'))['person']['id']

    def meeting(self, title, text):
        key = self.s.library.create(title, 'audio', self.s.settings)['id']
        self.s.library.update(key, status='ready')
        atomic_json(self.s.library.directory(key) / 'transcript.json', [dict(start=0, end=8, speaker='Ana', text=text)])
        return key

    def ask(self, question, scope, token):
        with patch('app.local_ai.complete_json', return_value=REPLY):
            return self.s.ask(question, ai=True, scope=scope, approval=token)

    def test_the_preview_says_what_goes_where(self):
        preview = self.s.ask_approvals.preview('pump', dict(kind='meetings', meeting_ids=[self.a]))
        self.assertEqual(preview['target'], dict(provider='local', model='synthetic-model', endpoint='http://127.0.0.1:9999/v1'))
        self.assertEqual((preview['scope']['label'], preview['meetings'], preview['passages']), ('1 selected meetings', 1, 2))
        self.assertIn('Gmail, Google Chat and GitHub', preview['excluded'])
        self.assertIn('transcript passages', preview['included'])
        self.assertGreater(preview['characters'], 0)
        self.assertIn('Follow-up questions', preview['note'])

    def test_one_approval_covers_follow_ups_inside_the_context(self):
        scope = dict(kind='meetings', meeting_ids=[self.a, self.b])
        with self.assertRaises(ApprovalNeeded):
            self.ask('pump', scope, None)
        token = self.s.ask_approvals.preview('pump', scope)['approval']
        self.assertTrue(self.ask('pump', scope, token)['ai']['found'])
        self.assertTrue(self.ask('Is the pump fine?', scope, token)['ai']['found'], 'a follow-up question')
        self.assertTrue(self.ask('pump', dict(kind='meetings', meeting_ids=[self.a]), token)['ai']['found'], 'a narrower context')
        with self.assertRaisesRegex(ApprovalNeeded, 'outside the approved collection|reads more'):
            self.ask('pump', dict(kind='all'), self.s.ask_approvals.preview('pump', dict(kind='meetings', meeting_ids=[self.a]))['approval'])

    def test_a_new_model_a_new_meeting_or_a_restart_needs_a_new_approval(self):
        token = self.s.ask_approvals.preview('pump', dict(kind='all'))['approval']
        self.assertTrue(self.ask('pump', dict(kind='all'), token)['ai']['found'])
        self.meeting('Later', 'The pump was replaced yesterday.')
        with self.assertRaisesRegex(ApprovalNeeded, 'New meetings'):
            self.ask('pump replaced', dict(kind='all'), token)
        token = self.s.ask_approvals.preview('pump', dict(kind='all'))['approval']
        self.s.settings['local_ai_model'] = 'another-model'
        with self.assertRaisesRegex(ApprovalNeeded, 'provider, endpoint or model'):
            self.ask('pump', dict(kind='all'), token)
        self.s.settings['local_ai_model'] = 'synthetic-model'
        self.s.ask_approvals = AskApprovals(self.s)
        with self.assertRaises(ApprovalNeeded):
            self.ask('pump', dict(kind='all'), token)

    def test_a_person_approval_does_not_open_everything(self):
        token = self.s.ask_approvals.preview('pump', dict(kind='person', person_id=self.ana))['approval']
        preview = self.s.ask_approvals.preview('pump', dict(kind='person', person_id=self.ana))
        self.assertIn('private observations of the notes', preview['excluded'])
        with self.assertRaises(ApprovalNeeded):
            self.ask('pump', dict(kind='all'), token)

    def test_a_follow_up_carries_the_earlier_turns_as_data(self):
        scope = dict(kind='all')
        token = self.s.ask_approvals.preview('pump', scope)['approval']
        with patch('app.local_ai.complete_json', return_value=REPLY) as model:
            self.s.ask('Who replaced it?', ai=True, scope=scope, approval=token, history=[dict(question='What about the pump?', answer='It must be replaced.')])
        prompt = model.call_args[0][1][0]['content']
        self.assertIn('ПРЕДИШНИ ВЪПРОСИ', prompt)
        self.assertIn('What about the pump?', prompt)
        self.assertIn('не са източник', prompt)
        with self.assertRaises(ValueError):
            self.s.ask('x', ai=False, scope=scope, history='bad')

    def test_claims_keep_valid_sources_and_a_confirmed_label_needs_a_confirmed_source(self):
        from app.search import checked_claims
        sources = [dict(kind='decision', status='accepted', text='Replace the pump'), dict(kind='transcript', status=None, text='It is fine')]
        claims = checked_claims([dict(text='Decided: replace', kind='confirmed', sources=[1]), dict(text='Fine, they said', kind='confirmed', sources=[2]),
                                 dict(text='No source', kind='reported', sources=[]), dict(text='Odd', kind='guess', sources=[2, 9])], sources)
        self.assertEqual([(c['text'], c['kind'], c['sources']) for c in claims],
                         [('Decided: replace', 'confirmed', [1]), ('Fine, they said', 'reported', [2]), ('Odd', 'interpretation', [2])])
        scope = dict(kind='all')
        token = self.s.ask_approvals.preview('pump', scope)['approval']
        reply = dict(REPLY, claims=[dict(text='The pump must be replaced.', kind='reported', sources=[1])])
        with patch('app.local_ai.complete_json', return_value=reply):
            result = self.s.ask('pump', ai=True, scope=scope, approval=token)
        self.assertEqual(result['ai']['claims'][0]['kind'], 'reported')

    def test_no_provider_needs_no_approval(self):
        self.s.settings['summarizer'] = 'none'
        self.assertIsNone(self.s.ask('pump', ai=True, scope=dict(kind='all'))['ai'])


if __name__ == '__main__':
    unittest.main()
