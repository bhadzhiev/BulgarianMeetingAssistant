"""Keep the real macOS Keychain out of the tests.

All libraries share one Keychain item. A test that saved a key through save_settings replaced the real API key of the
person who ran the suite, and the app then failed with HTTP 401 after its next start (2026-12-16). Most test modules
import from the tests package, so a full run always installs this guard; the app never loads it.
"""
import copy

from app.google_calendar import LegacyKeychainStore

_memory = {}


def _slot(store):
    return bytes(store.service), bytes(store.account)


def _get(self):
    return copy.deepcopy(_memory.get(_slot(self)))


def _set(self, value):
    _memory[_slot(self)] = copy.deepcopy(value)


def _delete(self):
    _memory.pop(_slot(self), None)


def _api(self):
    raise AssertionError('A test tried to open the real macOS Keychain')


def install():
    """Replace the only class that opens the Keychain. It stays replaced until the test process ends."""
    for name, function in (('get', _get), ('set', _set), ('delete', _delete), ('_api', _api)):
        setattr(LegacyKeychainStore, name, function)


def installed():
    return LegacyKeychainStore._api is _api
