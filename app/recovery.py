"""One change in several files happens as a whole, or not at all (2026-12-17).

Deleting a project, a person or a meeting and merging tasks change the task database and some JSON files. Before the first
write, this module copies what can change into .recovery and then writes a marker. The marker is the whole protocol:
- with a marker, the operation is not finished: the copies come back, at once after an error or at the next start;
- without a marker, the operation is finished (or never began), and the folder is only waste.
"""
from __future__ import annotations

import json
import os
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path

from .storage import atomic_json

FOLDER, MARKER, DATABASE, MEETING = '.recovery', 'operation.json', 'items.sqlite3', 'meeting'


def _copy_database(source: Path, target: Path) -> None:
    # The backup of SQLite itself, so an open connection or a journal file never gives half a copy.
    with closing(sqlite3.connect(source, timeout=10)) as old, closing(sqlite3.connect(target, timeout=10)) as new:
        old.backup(new)


class Recovery:
    def __init__(self, root: Path):
        # One spelling of the folder: a library can be behind a link, as temporary folders on macOS are.
        self.root = Path(root).resolve()
        self.folder = self.root / FOLDER
        self.broken = False  # a copy that could not come back yet; every later save waits for it

    @property
    def pending(self) -> bool:
        return (self.folder / MARKER).exists()

    @property
    def meeting(self) -> Path:
        """Where the folder of a meeting waits until its deletion is finished."""
        return self.folder / MEETING

    def start(self) -> str | None:
        """Called before any store opens. Returns the name of an operation that was taken back."""
        if not self.pending:
            shutil.rmtree(self.folder, ignore_errors=True)
            return None
        try:
            return self.restore()
        except Exception as problem:
            self.broken = True
            print(f'An unfinished change could not be taken back: {problem}', flush=True)
            return None

    def begin(self, name: str, files, database: Path, meeting: str | None = None) -> None:
        if self.pending:
            self.restore()
        shutil.rmtree(self.folder, ignore_errors=True)
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            saved = []
            for number, path in enumerate(dict.fromkeys(files)):
                exists = path.exists()
                if exists:
                    shutil.copyfile(path, self.folder / str(number))
                saved.append(dict(path=path.resolve().relative_to(self.root).as_posix(), exists=exists))
            _copy_database(database, self.folder / DATABASE)
            atomic_json(self.folder / MARKER, dict(version=1, name=name, files=saved, database=database.name, meeting=meeting))
        except Exception:
            # Nothing changed yet, so there is nothing to take back.
            shutil.rmtree(self.folder, ignore_errors=True)
            raise

    def finish(self) -> None:
        (self.folder / MARKER).unlink()
        shutil.rmtree(self.folder, ignore_errors=True)

    def restore(self) -> str:
        """Put every copy back. It can stop and run again: the marker goes last."""
        marker = json.loads((self.folder / MARKER).read_text())
        if marker['meeting'] and self.meeting.exists() and not (self.root / marker['meeting']).exists():
            os.replace(self.meeting, self.root / marker['meeting'])
        _copy_database(self.folder / DATABASE, self.root / marker['database'])
        for number, row in enumerate(marker['files']):
            path = self.root / row['path']
            if not row['exists']:
                path.unlink(missing_ok=True)
                continue
            content = (self.folder / str(number)).read_bytes()
            if not path.exists() or path.read_bytes() != content:
                fresh = path.with_name('.' + path.name + '.recovered')
                fresh.write_bytes(content)
                os.replace(fresh, path)
        self.broken = False
        self.finish()
        return marker['name']
