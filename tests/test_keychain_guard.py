"""No test reads or changes the real macOS Keychain (2026-12-16)."""
from pathlib import Path
import re
import tempfile
import unittest

from tests import keychain_guard
from app.google_calendar import LegacyKeychainStore
from app.local_ai import KeyStore
from app.service import MeetingService

ROOT = Path(__file__).resolve().parents[1]


class KeychainGuardTests(unittest.TestCase):
    def test_the_real_keychain_cannot_be_opened(self):
        self.assertTrue(keychain_guard.installed())
        with self.assertRaisesRegex(AssertionError, 'real macOS Keychain'):
            LegacyKeychainStore('default')._api()

    def test_a_saved_key_stays_in_the_memory_of_the_tests(self):
        with tempfile.TemporaryDirectory() as tmp:
            service = MeetingService(Path(tmp), ROOT)
            try:
                service.save_settings(dict(local_ai_api_key='synthetic-key'))
                self.assertIsNone(service.local_ai_key_error)
                self.assertEqual(KeyStore().get(), dict(api_key='synthetic-key'))
                service.save_settings(dict(local_ai_api_key=''))
                self.assertIsNone(KeyStore().get())
            finally: service.close()

    def test_only_the_guarded_class_opens_the_keychain(self):
        # A second way to the Keychain would pass the guard, so it must be added there first.
        found = {path.relative_to(ROOT).as_posix() for path in (ROOT / 'app').rglob('*.py')
                 if re.search(r'SecKeychain|SecItem|find-generic-password|add-generic-password|import keyring', path.read_text())}
        self.assertEqual(found, {'app/google_calendar.py'})


if __name__ == '__main__':
    unittest.main()
