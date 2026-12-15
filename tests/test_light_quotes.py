"""The light list keeps the saved quotes of decisions (#303, 2026-12-15): a decision card shows "Saved quotes · N"."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle
from tests.ai_meeting_tasks import setUpModule, tearDownModule  # noqa: F401  a meeting decision becomes an item

PROJECT = Path(__file__).resolve().parents[1]


class LightQuotesTests(unittest.TestCase):
    def test_decision_rows_keep_their_quotes_and_task_rows_drop_them(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        s = MeetingService(Path(tmp.name), PROJECT, google=FakeGoogle()); self.addCleanup(s.close)
        m = s.library.create('Planning', 'in_person', s.settings)
        s.library.update(m['id'], created='2026-10-20T08:00:00Z', status='ready', duration=40)
        atomic_json(s.library.directory(m['id']) / 'transcript.json', [dict(start=12, end=20, speaker='Ivan', text='We use a staged rollout.')])
        s.edit(m['id'], dict(minutes=dict(summary=[], tasks=[], open_questions=[],
                                          decisions=[dict(text='Staged VPN rollout', evidence_timestamp='00:00:12', review='verified')])))
        s.create_task(dict(text='Order the servers', request_id='a' * 32))
        full = {i['id']: i for i in s.item_list()['items']}
        light = {i['id']: i for i in s.item_list(light=True)['items']}
        decision = next(key for key, item in full.items() if item['kind'] == 'decision')
        task = next(key for key, item in full.items() if item['kind'] == 'task')
        self.assertTrue(full[decision]['evidence'])
        self.assertEqual(light[decision]['evidence'], full[decision]['evidence'])
        self.assertNotIn('history', light[decision])
        self.assertNotIn('evidence', light[task])


if __name__ == '__main__':
    unittest.main()
