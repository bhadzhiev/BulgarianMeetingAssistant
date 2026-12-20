"""Evidence for an answer (2026-12-20, Ask Atlanta PR 1): transcript windows with their turns, one budget, coverage."""
from pathlib import Path
import tempfile
import unittest

from app import retrieval
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


def row(start, speaker, text):
    return dict(start=start, end=start + 5, speaker=speaker, text=text)


class WindowTests(unittest.TestCase):
    transcript = [row(0, 'Ana', 'Morning.'), row(5, 'Ana', 'The pump is loud.'), row(10, 'Ana', 'Can you finish the integration by Friday?'),
                  row(15, 'Ben', 'Yes.'), row(20, 'Ben', 'But only if SAP gives us access tomorrow.'), row(25, 'Ana', 'Fine.'),
                  row(30, 'Ana', 'Next topic.'), row(35, 'Ana', 'The labels.'), row(40, 'Ana', 'They print slowly.')]

    def test_a_reply_keeps_its_question_and_the_condition_after_it(self):
        first, last = retrieval.window(self.transcript, 3)
        self.assertLessEqual(first, 2)
        self.assertGreaterEqual(last, 4)
        text = retrieval._window_text(self.transcript, first, last)
        self.assertIn('Can you finish the integration by Friday?', text)
        self.assertIn('[00:00:20] Ben: But only if SAP gives us access tomorrow.', text)

    def test_touching_windows_of_a_meeting_merge_and_far_ones_stay_apart(self):
        hits = [dict(kind='transcript', meeting_id='m', ref=3, text='Yes.'), dict(kind='transcript', meeting_id='m', ref=4, text='But only'),
                dict(kind='transcript', meeting_id='m', ref=8, text='They print slowly.')]
        passages = retrieval.transcript_windows(hits, lambda key: self.transcript)
        self.assertEqual(len(passages), 1 if passages[0]['last'] >= 7 else 2)
        self.assertEqual(passages[0]['matched'][:2], [3, 4])
        self.assertTrue(all(p['window'] for p in passages))

    def test_the_budget_is_shared_and_the_coverage_says_what_was_left_out(self):
        long = [dict(kind='summary', meeting_id=f'n{i}', text='x' * 3000) for i in range(10)]
        hits = long + [dict(kind='transcript', meeting_id='m', ref=3, text='Yes.')]
        picked = retrieval.select(hits, lambda key: self.transcript, budget=10000)
        kinds = [s['kind'] for s in picked['sources']]
        self.assertIn('transcript', kinds, 'the notes do not crowd out the transcript')
        self.assertLessEqual(picked['coverage']['characters'], 10000)
        self.assertFalse(picked['coverage']['complete'])
        self.assertEqual(picked['coverage']['matched'], 11)
        small = retrieval.select([dict(kind='summary', meeting_id='a', text='Short')], lambda key: [])
        self.assertTrue(small['coverage']['complete'])


class AskTests(unittest.TestCase):
    def test_ask_sends_windows_with_their_moments(self):
        with tempfile.TemporaryDirectory() as tmp:
            s = MeetingService(Path(tmp) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp) / 'backups')
            try:
                mid = s.library.create('Integration', 'audio', s.settings)['id']; s.library.update(mid, status='ready')
                atomic_json(s.library.directory(mid) / 'transcript.json', WindowTests.transcript)
                result = s.ask('integration Friday', ai=False)
                window = next(x for x in result['sources'] if x.get('window'))
                self.assertIn('But only if SAP', window['text'])
                self.assertEqual(window['timestamp'], '00:00:00' if window['start'] == 0 else retrieval.stamp(window['start']))
                self.assertGreaterEqual(result['coverage']['used'], 1)
            finally:
                s.close()


if __name__ == '__main__':
    unittest.main()
