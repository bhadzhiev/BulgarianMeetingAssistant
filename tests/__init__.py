"""The test package. Importing it keeps every test away from the real macOS Keychain (see keychain_guard)."""
from tests import keychain_guard

keychain_guard.install()
