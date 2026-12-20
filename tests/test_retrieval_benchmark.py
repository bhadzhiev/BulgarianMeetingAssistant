"""The retrieval baseline (2026-12-20, Ask Atlanta PR 9): code only, no AI, no write."""
import io
import json
from contextlib import redirect_stdout
from pathlib import Path
import tempfile
import unittest
from unittest import mock

from app import retrieval_benchmark as bench
from app.service import MeetingService
from app.storage import atomic_json
from scripts import evaluate_retrieval
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class BenchmarkTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)
        self.s = MeetingService(self.root / 'library', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(self.s.close)
        self.garden = self.meeting('Garden weekly', ['The pump schedule moves to Friday.', 'Seeds arrive next week.'])
        self.kitchen = self.meeting('Kitchen sync', ['The oven repair needs a new part.'])

    def meeting(self, title, lines):
        key = self.s.library.create(title, 'audio', self.s.settings)['id']
        self.s.library.update(key, status='ready')
        atomic_json(self.s.library.directory(key) / 'transcript.json', [dict(start=i * 10, end=i * 10 + 8, speaker='Ana', text=t) for i, t in enumerate(lines)])
        return key

    def snapshot(self):
        # The search index is a cache; the meeting files and stores must stay as they were.
        return {p: p.read_bytes() for p in (self.root / 'library').rglob('*') if p.is_file() and p.name != 'search.db' and p.suffix not in ('.sqlite3', '.sqlite3-wal', '.sqlite3-shm')}

    def test_recall_misses_and_noise(self):
        self.s.settings['summarizer'] = 'local'
        cases = [dict(name='pump', question='When is the pump schedule?', exhaustive=True,
                      expected=[dict(contains='pump schedule', meeting_id=self.garden), dict(contains='solar panels')]),
                 dict(question='oven repair', expected=[dict(contains='new part')])]
        with mock.patch('app.search.ai_answer', side_effect=AssertionError('no AI request')):
            result = bench.run(self.s, cases)
        pump, oven = result['cases']
        self.assertEqual((pump['recall'], pump['misses']), (0.5, ['solar panels']))
        self.assertEqual(pump['noise'], 0.0)
        self.assertEqual((oven['name'], oven['recall'], oven['noise']), ('oven repair', 1.0, None))
        self.assertTrue(pump['complete'])
        total = result['total']
        self.assertEqual((total['cases'], total['recall'], total['noise']), (2, 0.75, 0.0))
        self.assertIn('not measured', total['citations'])

    def test_a_meeting_limit_counts_only_that_meeting(self):
        cases = [dict(question='pump schedule', expected=[dict(contains='pump schedule', meeting_id=self.kitchen)])]
        self.assertEqual(bench.run(self.s, cases)['cases'][0]['recall'], 0.0)

    def test_the_run_writes_nothing(self):
        before = self.snapshot()
        bench.run(self.s, [dict(question='seeds', expected=[dict(contains='seeds')])])
        self.assertEqual(self.snapshot(), before)

    def test_invalid_cases_are_refused(self):
        for cases in ([], {}, [dict(question='')], [dict(question='x', expected=[])], [dict(question='x', expected=[dict(contains=' ')])]):
            with self.assertRaises(ValueError):
                bench.validate(cases)

    def test_the_script_prints_a_table(self):
        self.s.close()
        cases = self.root / 'cases.json'
        cases.write_text(json.dumps([dict(name='seeds', question='seeds', expected=[dict(contains='seeds arrive'), dict(contains='rain')])]))
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(evaluate_retrieval.main(['--library', str(self.root / 'library'), '--cases', str(cases)]), 0)
        self.assertIn('missed: rain', out.getvalue())
        self.assertIn('Recall 0.50', out.getvalue())


if __name__ == '__main__':
    unittest.main()
