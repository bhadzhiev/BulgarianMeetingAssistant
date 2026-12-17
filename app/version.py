"""Which version of Atlanta runs (2026-12-17): the commit and the build date, so an old installation is easy to see.

The build writes version.json into the app. A run from the checkout asks git. Nothing is sent anywhere.
"""
from __future__ import annotations

import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

FILE = 'version.json'


def from_git(project: Path) -> dict:
    """The commit of a checkout; modified is true when a tracked file differs from it."""
    def git(*args):
        return subprocess.run(['git', *args], cwd=project, capture_output=True, text=True, timeout=10, check=True).stdout.strip()
    try:
        return dict(commit=git('rev-parse', '--short=7', 'HEAD'), modified=bool(git('status', '--porcelain', '--untracked-files=no')))
    except (OSError, subprocess.SubprocessError):
        return dict(commit=None, modified=False)


def write(project: Path, target: Path) -> Path:
    """Called by the build (scripts/build_desktop.py)."""
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(dict(from_git(project), built_at=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'))))
    return target


def read(project: Path) -> dict:
    if getattr(sys, 'frozen', False):
        try:
            saved = json.loads((project / FILE).read_text())
            return dict(commit=saved.get('commit'), modified=bool(saved.get('modified')), built_at=saved.get('built_at'), installed=True)
        except (OSError, ValueError, AttributeError):
            return dict(commit=None, modified=False, built_at=None, installed=True)
    return dict(from_git(project), built_at=None, installed=False)
