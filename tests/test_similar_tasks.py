import datetime as dt
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.similar_tasks import find

PROJECT = Path(__file__).resolve().parents[1]


class SimilarTaskTests(unittest.TestCase):
    """Before Create task: open tasks and tasks closed in the last 30 days, with the reason (2026-12-02)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.s = MeetingService(Path(self.tmp.name) / 'library', PROJECT)
        self.addCleanup(self.s.close)
        self.n = 0

    def task(self, text, **fields):
        self.n += 1
        item = self.s.create_task(dict(text=text, request_id=f'{self.n:032x}', **fields))
        return self.s.items.items[item['id']]

    def close(self, item, days_ago):
        self.s.update_item(item['id'], item['text'], dict(workflow_state='done'), item['revision'])
        moment = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days_ago)).isoformat()
        for event in self.s.items.items[item['id']]['history']:
            if (event.get('changes') or {}).get('workflow_state'):
                event['at'] = moment

    def test_an_open_task_with_close_wording_is_found_with_the_reason(self):
        open_task = self.task('Renew the TLS certificate of the mail server', owner='Ana')
        self.task('Order new cables for the office')
        found = find(self.s, 'Renew the TLS certificate for the mail server', owner='Ana')
        self.assertEqual([row['id'] for row in found], [open_task['id']])
        self.assertEqual(found[0]['state'], 'open')
        self.assertTrue(found[0]['strong'])
        self.assertEqual(found[0]['reasons'], ['close wording', 'same owner'])

    def test_a_task_closed_in_the_last_30_days_is_found_and_an_older_one_is_not(self):
        recent = self.task('Renew the TLS certificate of the mail server')
        old = self.task('Renew the TLS certificate of the web server')
        self.close(recent, 5)
        self.close(old, 45)
        found = find(self.s, 'Renew the TLS certificate of the mail server')
        self.assertEqual([row['id'] for row in found], [recent['id']])
        self.assertEqual(found[0]['state'], 'closed')
        self.assertIn('closed 5 days ago', found[0]['reasons'])

    def test_unrelated_text_finds_nothing_and_empty_text_is_refused(self):
        self.task('Renew the TLS certificate of the mail server')
        self.assertEqual(find(self.s, 'Plan the team offsite in spring'), [])
        with self.assertRaisesRegex(ValueError, 'Enter task text'):
            find(self.s, '  ')


if __name__ == '__main__':
    unittest.main()
