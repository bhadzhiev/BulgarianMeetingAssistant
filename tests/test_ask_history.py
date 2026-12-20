"""Saved Ask Atlanta chats (2026-12-20, Ask Atlanta PR 8): local, renamable, deletable, marked when their evidence changes."""
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class HistoryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.mid = self.s.library.create('Pump review', 'audio', self.s.settings)['id']
        self.s.library.update(self.mid, status='ready')
        self.transcript([('Ana', 'The pump must be replaced.'), ('Ben', 'It costs too much.')])

    def transcript(self, lines):
        atomic_json(self.s.library.directory(self.mid) / 'transcript.json', [dict(start=i * 10, end=i * 10 + 8, speaker=w, text=t) for i, (w, t) in enumerate(lines)])

    def chat(self, **more):
        result = self.s.ask('pump', ai=False, scope=dict(kind='all'))
        turn = dict(question='What about the pump?', at='2026-12-20T10:00:00Z', result=dict(result, ai=dict(found=True, answer='Replace it with Zanzibar parts.', cited=[1], claims=[dict(text='Replace it.', kind='reported', sources=[1])])))
        return self.s.ask_history.save(dict(scope=dict(kind='all'), scope_label='All meetings', turns=[turn], **more))

    def test_save_list_rename_delete(self):
        saved = self.chat()
        self.assertEqual(saved['title'], 'What about the pump?')
        self.assertEqual([(r['id'], r['turns'], r['scope_label']) for r in self.s.ask_history.list()], [(saved['id'], 1, 'All meetings')])
        self.s.ask_history.rename(saved['id'], 'Pump decision')
        chat = self.s.ask_history.get(saved['id'])
        self.assertEqual((chat['title'], chat['turns'][0]['result']['ai']['claims'][0]['kind']), ('Pump decision', 'reported'))
        self.assertTrue(all('evidence' in s for s in chat['turns'][0]['result']['sources']))
        self.s.ask_history.delete(saved['id'])
        self.assertEqual(self.s.ask_history.list(), [])
        with self.assertRaises(ValueError):
            self.s.ask_history.get(saved['id'])

    def test_a_changed_meeting_marks_the_answer(self):
        saved = self.chat()
        self.assertFalse(self.s.ask_history.get(saved['id'])['turns'][0]['evidence_changed'])
        self.transcript([('Ana', 'The pump was repaired instead.'), ('Ben', 'It costs too much.')])
        self.assertTrue(self.s.ask_history.get(saved['id'])['turns'][0]['evidence_changed'])

    def test_the_chats_stay_out_of_search(self):
        self.chat()
        self.assertTrue((self.s.library.root / 'ask-chats.json').exists())
        self.assertEqual(self.s.find('Zanzibar'), [], 'a saved answer is never a search result')

    def test_bad_chats_are_refused(self):
        for body in (dict(scope=dict(kind='all'), turns=[]), dict(scope='all', turns=[dict(question='x')]), dict(scope=dict(kind='all'), turns=[dict(question=' ')])):
            with self.assertRaises(ValueError):
                self.s.ask_history.save(body)


if __name__ == '__main__':
    unittest.main()
