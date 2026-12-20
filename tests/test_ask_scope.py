"""The context of a question (2026-12-20, Ask Atlanta PR 3): an answer reads only its context."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class ScopeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.ana = self.s.save_person(dict(name='Ana Petrova'))['person']['id']
        self.series = None
        self.a = self.meeting('Pump review', '2026-12-01', [('Ana Petrova', 'The pump must be replaced.'), ('Ben', 'The pump costs too much.')], observation='Ana seemed tired.')
        self.b = self.meeting('Labels', '2026-12-10', [('Ben', 'The pump is fine now.'), ('Ana Petrova', 'Labels print slowly.')])

    def meeting(self, title, day, lines, observation=None):
        key = self.s.library.create(title, 'audio', self.s.settings)['id']
        self.s.library.update(key, status='ready', started_at=day + 'T09:00:00+00:00')
        atomic_json(self.s.library.directory(key) / 'transcript.json', [dict(start=i * 10, end=i * 10 + 8, speaker=who, text=t) for i, (who, t) in enumerate(lines)])
        minutes = dict(summary=[dict(text=lines[0][1], evidence_timestamp=None)], tasks=[], decisions=[], open_questions=[])
        if observation:
            minutes['observations'] = [dict(text=observation, evidence_timestamp=None)]
        self.s.edit(key, dict(minutes_revision=self.s._minutes_revision(self.s.library.directory(key)), minutes=minutes))
        return key

    def meetings(self, scope, question='pump'):
        result = self.s.ask(question, ai=False, scope=scope)
        return result, {x['meeting_id'] for x in result['sources']}

    def test_each_context_reads_only_its_meetings(self):
        self.assertEqual(self.meetings(dict(kind='all'))[1], {self.a, self.b})
        self.assertEqual(self.meetings(dict(kind='meetings', meeting_ids=[self.b]))[1], {self.b})
        self.assertEqual(self.meetings(dict(kind='range', **{'from': '2026-12-05', 'to': '2026-12-31'}))[1], {self.b})
        self.assertEqual(self.meetings(dict(kind='meeting', meeting_id=self.a))[1], {self.a})
        result, _ = self.meetings(dict(kind='range', **{'from': '2026-12-05', 'to': '2026-12-31'}))
        self.assertEqual(result['scope']['label'], 'Meetings from 2026-12-05 to 2026-12-31')

    def test_transcript_and_notes_are_read_whole(self):
        result, _ = self.meetings(dict(kind='transcript', meeting_id=self.a), question='nothing matches this')
        self.assertTrue(result['coverage']['complete'])
        self.assertIn('[00:00:10] Ben: The pump costs too much.', result['sources'][0]['text'])
        notes, _ = self.meetings(dict(kind='notes', meeting_id=self.a), question='anything')
        self.assertEqual({x['kind'] for x in notes['sources']}, {'summary', 'observation'})

    def test_a_person_context_keeps_work_facts_only(self):
        result, found = self.meetings(dict(kind='person', person_id=self.ana))
        texts = ' '.join(x['text'] for x in result['sources'])
        self.assertIn('must be replaced', texts)
        self.assertNotIn('costs too much', texts, 'what others said stays out')
        self.assertNotIn('seemed tired', ' '.join(x['text'] for x in self.s.ask('tired', ai=False, scope=dict(kind='person', person_id=self.ana))['sources']), 'no private observations')
        self.assertEqual(result['scope']['label'], 'Person · Ana Petrova · work facts only')

    def test_private_observations_stay_out_except_in_the_notes_context(self):
        for scope in (dict(kind='all'), dict(kind='meeting', meeting_id=self.a), dict(kind='meetings', meeting_ids=[self.a])):
            texts = ' '.join(x['text'] for x in self.s.ask('tired', ai=False, scope=scope)['sources'])
            self.assertNotIn('seemed tired', texts, scope)
        self.assertIn('seemed tired', ' '.join(x['text'] for x in self.s.ask('tired', ai=False, scope=dict(kind='notes', meeting_id=self.a))['sources']))

    def test_selected_text_is_the_only_source(self):
        result, found = self.meetings(dict(kind='selection', meeting_id=self.b, text='Labels print slowly.', start=10), question='What is this?')
        self.assertEqual([(x['kind'], x['text']) for x in result['sources']], [('selection', 'Labels print slowly.')])
        self.assertTrue(result['coverage']['complete'])

    def test_bad_contexts_are_refused(self):
        for scope in (dict(kind='everything'), dict(kind='meeting', meeting_id='x'), dict(kind='meetings', meeting_ids=[]), dict(kind='range', **{'from': '2026-12-31', 'to': '2026-12-01'}),
                      dict(kind='person', person_id='nobody'), dict(kind='selection', meeting_id=self.a, text='')):
            with self.assertRaises(ValueError, msg=scope):
                self.s.ask('pump', ai=False, scope=scope)


if __name__ == '__main__':
    unittest.main()
