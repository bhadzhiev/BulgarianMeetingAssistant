import copy
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

from app import mai_transcribe as mai, processing
from app.service import MeetingService, DEFAULTS
from tests.test_app import wait_for
from tests.test_scribe import recording

PROJECT = Path(__file__).resolve().parents[1]


class MemoryKeyStore:
    """Stands in for the Keychain in every test of this module."""
    saved, fail = None, False

    def get(self):
        if MemoryKeyStore.fail: raise RuntimeError('Keychain denied')
        return copy.deepcopy(MemoryKeyStore.saved)

    def set(self, value):
        if MemoryKeyStore.fail: raise RuntimeError('Keychain denied')
        MemoryKeyStore.saved = copy.deepcopy(value)

    def delete(self):
        if MemoryKeyStore.fail: raise RuntimeError('Keychain denied')
        MemoryKeyStore.saved = None


class OtherKeyStore(MemoryKeyStore):
    """The keys of the other providers: kept apart, and never in the real Keychain."""
    def __init__(self): self.value = None
    def get(self): return copy.deepcopy(self.value)
    def set(self, value): self.value = copy.deepcopy(value)
    def delete(self): self.value = None


_patches = [patch('app.mai_transcribe.KeyStore', MemoryKeyStore), patch('app.local_ai.KeyStore', OtherKeyStore),
            patch('app.scribe.KeyStore', OtherKeyStore), patch.dict('os.environ', {'OPENROUTER_API_KEY': ''})]


def setUpModule():
    for item in _patches: item.start()


def tearDownModule():
    for item in reversed(_patches): item.stop()


def verbose(text='Проверихме Kubernetes.', words=None, segments=None):
    return dict(text=text, words=words if words is not None else [dict(word='Проверихме', start=0, end=.5), dict(word='Kubernetes.', start=.6, end=1.1)],
                **({'segments': segments} if segments is not None else {}))


class MaiTranscribeTests(unittest.TestCase):
    def setUp(self):
        MemoryKeyStore.saved, MemoryKeyStore.fail = None, False

    def test_request_asks_for_word_timestamps_and_sends_keyterms_without_a_language(self):
        with patch('app.mai_transcribe.urllib.request.urlopen') as upload:
            upload.return_value.__enter__.return_value = io.StringIO(json.dumps(verbose()))
            units = mai.transcribe(b'audio', 'synthetic-key', ['SAP', 'Transit Gateway'], 600, 602)
        request = upload.call_args.args[0]
        self.assertEqual(request.full_url, 'https://openrouter.ai/api/v1/audio/transcriptions')
        self.assertEqual(request.get_header('Authorization'), 'Bearer synthetic-key')
        self.assertIn(b'name="model"\r\n\r\nmicrosoft/mai-transcribe-2.5', request.data)
        self.assertIn(b'name="response_format"\r\n\r\nverbose_json', request.data)
        self.assertIn(b'name="timestamp_granularities[]"\r\n\r\nword', request.data)
        self.assertEqual(request.data.count(b'name="keyterms[]"'), 2)
        # The model detects the language; a refused language code would fail every meeting.
        self.assertNotIn(b'name="language"', request.data)
        self.assertNotIn(b'diarize', request.data)
        self.assertEqual([(u['start'], u['end'], u['text']) for u in units], [(600, 600.5, 'Проверихме'), (600.6, 601.1, 'Kubernetes.')])

    def test_errors_do_not_expose_provider_body_or_key(self):
        error = urllib.error.HTTPError(mai.ENDPOINT, 401, 'synthetic-key', {}, io.BytesIO(b'synthetic-key'))
        with patch('app.mai_transcribe.urllib.request.urlopen', side_effect=error), self.assertRaisesRegex(ValueError, 'Check the OpenRouter API key') as caught:
            mai.transcribe(b'audio', 'synthetic-key', [], 0, 2)
        self.assertNotIn('synthetic-key', str(caught.exception))
        with patch('app.mai_transcribe.urllib.request.urlopen', side_effect=urllib.error.URLError('down')), self.assertRaisesRegex(ValueError, 'Could not reach OpenRouter'):
            mai.transcribe(b'audio', 'key', [], 0, 2)

    def test_units_fall_back_from_words_to_segments_to_the_chunk(self):
        segments = [dict(id=0, start=.2, end=1.5, text=' Добре. ')]
        self.assertEqual(mai.units(verbose(text='Добре.', words=[], segments=segments), 10, 12), [dict(start=10.2, end=11.5, text='Добре.', speaker=None)])
        self.assertEqual(mai.units(dict(text=' Добре. '), 10, 12), [dict(start=10, end=12, text='Добре.', speaker=None)])
        self.assertEqual(mai.units(dict(text='', words=[]), 0, 2), [])

    def test_units_skip_invalid_words_and_stay_inside_the_chunk(self):
        words = [dict(word='late', start=1.8, end=9), dict(word='bad', start=float('nan'), end=1), dict(word=' ', start=0, end=1),
                 dict(word='early', start=-1, end=.2), 'junk']
        self.assertEqual([(u['start'], u['end'], u['text']) for u in mai.units(verbose(words=words), 0, 2)],
                         [(0, .2, 'early'), (1.8, 2, 'late')])
        for data in [None, {}, dict(text=5)]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                mai.units(data, 0, 2)

    def test_keyterms_validation_names_mai(self):
        self.assertEqual(mai.keyterms('SAP, OData\nSAP'), ['SAP', 'OData'])
        with self.assertRaisesRegex(ValueError, 'MAI Transcribe vocabulary'):
            mai.keyterms('x' * 51)

    def test_pipeline_sends_ten_minute_chunks_and_keeps_word_alignment(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp); recording(path, 605)
            calls = []
            def upload(audio, key, terms, offset, end, timeout=180):
                calls.append((key, terms, offset, round(end)))
                self.assertLessEqual(len(audio), 25 * 1024 * 1024)
                return mai.units(verbose(text='Добре.', words=[dict(word='Добре.', start=1, end=1.5)]), offset, end)
            with patch('app.mai_transcribe.transcribe', side_effect=upload):
                processing.transcribe(path, dict(DEFAULTS, transcription='mai', whisper_vocabulary='Kubernetes',
                                                 transcript_correction='none'), lambda _:None, 'openrouter-key')
            self.assertEqual(len(calls), 2)
            self.assertEqual(calls[0][:3], ('openrouter-key', ['Kubernetes'], 0))
            self.assertEqual(calls[1][3], 605)
            self.assertGreater(calls[1][2], 590)
            alignment = json.loads((path/'transcript.alignment.json').read_text())
            self.assertEqual(alignment['method'], mai.ALIGNMENT_METHOD)
            self.assertEqual(len(alignment['units']), 2)
            metadata = json.loads((path/'transcript.metadata.json').read_text())
            self.assertEqual((metadata['provider'], metadata['model'], metadata['timestamps'], metadata['speaker_recognition']),
                             ('mai', mai.MODEL, 'word', 'local'))
            self.assertNotIn('openrouter-key', ''.join(p.read_text() for p in path.glob('*.json')))

    def test_pipeline_requires_a_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp); recording(path, 2)
            with self.assertRaisesRegex(ValueError, 'OpenRouter API key'):
                processing.transcribe(path, dict(DEFAULTS, transcription='mai'), lambda _:None, '')

    def test_key_is_saved_in_keychain_and_survives_a_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            service = MeetingService(root, PROJECT)
            try:
                result = service.save_settings(dict(openrouter_api_key=' openrouter-key '))
                self.assertIsNone(result['openrouter_key_error'])
                self.assertTrue(result['openrouter_api_key_configured'])
                self.assertEqual(MemoryKeyStore.saved, dict(api_key='openrouter-key'))
                self.assertNotIn('openrouter-key', ''.join(p.read_text() for p in root.glob('*.json')))
            finally: service.close()
            service = MeetingService(root, PROJECT)
            try:
                self.assertEqual(service.openrouter_api_key, 'openrouter-key')
                self.assertEqual(service.redact('failed openrouter-key'), 'failed [redacted]')
                service.save_settings(dict(openrouter_api_key=''))
                self.assertIsNone(MemoryKeyStore.saved)
                self.assertFalse((root/'openrouter.json').exists())
            finally: service.close()

    def test_refused_keychain_keeps_the_key_for_this_session_and_says_so(self):
        with tempfile.TemporaryDirectory() as tmp:
            service = MeetingService(Path(tmp), PROJECT)
            try:
                MemoryKeyStore.fail = True
                result = service.save_settings(dict(openrouter_api_key='openrouter-key'))
                self.assertIn('Keychain refused', result['openrouter_key_error'])
                self.assertEqual(service.openrouter_api_key, 'openrouter-key')
            finally: service.close()

    def test_service_checks_readiness_and_refuses_to_start_without_the_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            service = MeetingService(Path(tmp), PROJECT)
            try:
                service.save_settings(dict(transcription='mai', openrouter_api_key='openrouter-key', auto_title=False, transcript_correction='none'))
                self.assertTrue(service.readiness()['model']['ready'])
                service.save_settings(dict(openrouter_api_key=''))
                self.assertFalse(service.readiness()['model']['ready'])
                meeting = service.library.create('Synthetic', 'in_person', dict(service.settings))
                with self.assertRaisesRegex(ValueError, 'OpenRouter API key'):
                    service.process(meeting['id'], 'transcribe')
            finally: service.close()

    def test_each_step_gets_only_its_own_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            service = MeetingService(Path(tmp), PROJECT)
            try:
                service.save_settings(dict(transcription='mai', api_key='openai-key', openrouter_api_key='openrouter-key', elevenlabs_api_key='',
                                           local_ai_api_key='local-key', auto_title=False, transcript_correction='local', summarizer='openai', diarization_enabled=False))
                meeting = service.library.create('Synthetic', 'in_person', dict(service.settings))
                path = service.library.directory(meeting['id']); recording(path)
                calls = []
                def execute(action, directory, settings, progress, key='', *args):
                    calls.append((action, key))
                    if action == 'transcribe': (path/'transcript.json').write_text('[]')
                with patch.object(service, '_execute', side_effect=execute), patch.object(service, '_run_analytics'), \
                        patch.object(service, '_queue_metadata'), patch.object(service, '_sync_items'):
                    service.process(meeting['id'], 'all')
                    wait_for(lambda: meeting['id'] not in service.busy)
                # Unlike Scribe, MAI has no built-in edit, so the configured AI correction still runs.
                self.assertEqual(calls, [('transcribe', 'openrouter-key'), ('correct', 'local-key'), ('summarize', 'openai-key')])
            finally: service.close()


if __name__ == '__main__':
    unittest.main()
