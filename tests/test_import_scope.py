"""Import with a meeting type, a project and a series (2026-12-17)."""
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import daily
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TEXT = '2026-12-14\n[00:00:00] Vera: I water the beds.\n'


class ImportScopeTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.service = s = MeetingService(Path(temporary.name) / 'meetings', PROJECT, google=FakeGoogle(), backup_dir=Path(temporary.name) / 'b')
        self.addCleanup(s.close)
        s.save_settings(dict(auto_process=False, auto_title=False))
        self.series = daily.create_series(s, dict(name='Morning round'))['series_id']
        self.garden = s.create_project('Garden')['id']

    def audio(self, scope, **patches):
        def convert(source, target):
            target.write_bytes(b'wav'); return 60.0
        with patch('app.service.convert_audio', side_effect=convert), patch('app.service.audio_created', return_value=None):
            return self.service.import_audio(io.BytesIO(b'sound'), 5, 'round.m4a', 1_797_000_000_000, scope)

    def test_an_imported_daily_joins_the_team_series_with_the_daily_type(self):
        scope = dict(project_id=None, series_id=self.series, meeting_type='daily')
        for detail in (self.service.import_transcript(TEXT, 'a.txt', None, scope), self.audio(scope)):
            saved = self.service.library.get(detail['id'])
            self.assertEqual((saved['meeting_type'], saved['series_id'], saved['project_id'], saved['meeting_type_source']), ('daily', self.series, None, 'series'))
        self.assertEqual(len(self.service.prepare(series_id=self.series)['meetings']), 2)

    def test_the_type_is_set_before_the_automatic_processing_starts(self):
        self.service.save_settings(dict(auto_process=True))
        seen = []
        with patch.object(self.service, 'process', side_effect=lambda key, action: seen.append(self.service.library.get(key)['meeting_type'])):
            self.audio(dict(series_id=self.series))
        self.assertEqual(seen, ['daily'])

    def test_an_own_type_and_a_project_are_kept_and_no_choice_changes_nothing(self):
        saved = self.service.library.get(self.service.import_transcript(TEXT, 'a.txt', None, dict(project_id=self.garden, meeting_type='daily'))['id'])
        self.assertEqual((saved['project_id'], saved['meeting_type_source']), (self.garden, 'manual'))
        plain = self.service.library.get(self.service.import_transcript(TEXT, 'a.txt')['id'])
        self.assertIsNone(plain.get('series_id')); self.assertIsNone(plain.get('meeting_type_source'))

    def test_a_wrong_choice_is_refused_before_the_upload_is_read(self):
        for scope in (dict(project_id='f' * 12), dict(series_id='f' * 12), dict(meeting_type='unknown'), dict(series_id=5), ['x']):
            stream = io.BytesIO(b'sound')
            with self.assertRaises(ValueError):
                self.service.import_audio(stream, 5, 'round.m4a', None, scope)
            self.assertEqual(stream.tell(), 0)
            with self.assertRaises(ValueError):
                self.service.import_transcript(TEXT, 'a.txt', None, scope)
        self.assertEqual(self.service.library.list(), [])


if __name__ == '__main__':
    unittest.main()
