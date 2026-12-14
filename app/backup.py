"""Archive the meeting library, prove that the archive restores, and restore meetings that are missing.

An archive is a tar.gz with a manifest of every file's size and SHA-256. "Verified" means more than a
readable archive: it was extracted into a temporary folder, every file matched the manifest, and the
extracted folder opened as a library with every meeting.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import tarfile
import tempfile
import uuid
from contextlib import contextmanager, nullcontext

FORMAT = 'meeting-assistant-backup'
SHARED = ('commit-journal.json', 'capture-setup.json', 'ai-prompts.json', 'settings.json', 'speakers.json', 'trackers.json', 'projects.json', 'items.json', 'repo-reports.json', 'people.json', 'github-links.json', 'meeting-templates.json', 'increments.json', 'weekly-reviews.json')
ARCHIVE_NAME = re.compile(r'meetings-\d{8}-\d{6}(?:-[a-f0-9]{8})?\.tar\.gz')
MEMBER = re.compile(r'(?:commit-journal|capture-setup|ai-prompts|settings|speakers|trackers|projects|items|repo-reports|people|github-links|meeting-templates|increments|weekly-reviews|manifest)\.json|[a-f0-9]{32}(?:/[^/]+)*|increment-reports/[a-f0-9]{12}\.json|team-reviews/[a-f0-9]{12}/[a-f0-9]{12}/(?:review\.md|conversation-notes\.md|metadata\.json|evidence\.json|agreements\.json|review-context\.json|private-preparation\.md)')
MEETING_ID = re.compile(r'[a-f0-9]{32}')
# Derived from recording.wav and the saved settings; large, and not needed to restore a meeting.
DERIVED = {'transcription.wav'}
# 1:1 reviews: these files only. Checkpoints and folders of a write in progress start with a dot and stay out.
REVIEW_FILES = ('review.md', 'conversation-notes.md', 'metadata.json', 'evidence.json', 'agreements.json', 'review-context.json', 'private-preparation.md')
REVIEW_ID = re.compile(r'[a-f0-9]{12}')


class _Hashing:
    """Hash exactly the bytes that go into the archive, so the manifest describes the archive."""
    def __init__(self, handle):
        self.handle, self.digest = handle, hashlib.sha256()

    def read(self, size=-1):
        data = self.handle.read(size)
        self.digest.update(data)
        return data


def _library_files(root: Path, skip):
    for name in SHARED:
        if (root / name).is_file() and not (root / name).is_symlink():
            yield name, root / name
    for directory in sorted(root.iterdir()):
        if not MEETING_ID.fullmatch(directory.name) or directory.is_symlink() or not directory.is_dir() or directory.name in skip:
            continue
        for path in sorted(directory.rglob('*')):
            relative = path.relative_to(root)
            # Dot files are temporary files of a write in progress, not meeting data.
            if (path.is_file() and not path.is_symlink() and path.name not in DERIVED
                    and not any(part.startswith('.') for part in relative.parts)):
                yield relative.as_posix(), path
    reports = root / 'increment-reports'
    if reports.is_dir() and not reports.is_symlink():
        for path in sorted(reports.glob('*.json')):
            if re.fullmatch(r'[a-f0-9]{12}\.json', path.name) and path.is_file() and not path.is_symlink():
                yield f'increment-reports/{path.name}', path
    reviews = root / 'team-reviews'
    if reviews.is_dir() and not reviews.is_symlink():
        for person in sorted(reviews.iterdir()):
            if not REVIEW_ID.fullmatch(person.name) or person.is_symlink() or not person.is_dir():
                continue
            for review in sorted(person.iterdir()):
                if not REVIEW_ID.fullmatch(review.name) or review.is_symlink() or not review.is_dir():
                    continue
                for name in REVIEW_FILES:
                    path = review / name
                    if path.is_file() and not path.is_symlink():
                        yield f'team-reviews/{person.name}/{review.name}/{name}', path


@contextmanager
def snapshot(root, skip=(), guard=None):
    """Pin atomic file versions under the application's short mutation lock.

    Compression runs after releasing it. Active writers must be excluded;
    completed PCM/WAV files are immutable and metadata uses atomic replacement.
    """
    with tempfile.TemporaryDirectory(prefix='.snapshot-', dir=root) as temp:
        frozen = Path(temp)
        with (guard or nullcontext)():
            excluded = set(skip() if callable(skip) else skip)
            for member, path in _library_files(root, excluded):
                target = frozen / member
                target.parent.mkdir(parents=True, exist_ok=True)
                try:
                    os.link(path, target)
                except OSError as exc:
                    raise ValueError('Cannot freeze the backup snapshot. The library needs a filesystem with hard-link support.') from exc
        yield frozen, excluded


def create(root: Path, destination: Path, skip=(), guard=None) -> dict:
    with snapshot(root, skip, guard) as (frozen, excluded):
        return _create_snapshot(frozen, destination, excluded)


def _create_snapshot(root: Path, destination: Path, excluded=()) -> dict:
    destination.mkdir(parents=True, exist_ok=True)
    name = 'meetings-' + dt.datetime.now().strftime('%Y%m%d-%H%M%S') + '-' + uuid.uuid4().hex[:8] + '.tar.gz'
    partial = destination / ('.' + name + '.partial')
    files, meetings = {}, set()
    try:
        with tarfile.open(partial, 'w:gz', compresslevel=1) as archive:
            for member, path in _library_files(root, set()):
                info = archive.gettarinfo(str(path), arcname=member)
                with path.open('rb') as handle:
                    reader = _Hashing(handle)
                    archive.addfile(info, reader)
                files[member] = dict(size=info.size, sha256=reader.digest.hexdigest())
                if '/' in member and MEETING_ID.fullmatch(member.split('/')[0]):
                    meetings.add(member.split('/')[0])
            manifest = json.dumps(dict(format=FORMAT, version=1, created=dt.datetime.now().astimezone().isoformat(),
                                       meetings=sorted(meetings), skipped_meetings=sorted(excluded), files=files), ensure_ascii=False, indent=2).encode()
            info = tarfile.TarInfo('manifest.json')
            info.size, info.mtime = len(manifest), int(dt.datetime.now().timestamp())
            archive.addfile(info, io.BytesIO(manifest))
        result = verify(partial)
        if not result['verified']:
            raise ValueError('The new archive failed its restore test: ' + result['error'])
        os.replace(partial, destination / name)
    finally:
        partial.unlink(missing_ok=True)
    _save_report(destination / name, result)
    return dict(result, name=name, skipped_meetings=sorted(excluded))


def _extract(archive_path: Path, target: Path) -> dict:
    """Extract into target after checking every member name; return the manifest after checking every file."""
    with tarfile.open(archive_path, 'r:gz') as archive:
        members = archive.getmembers()
        for member in members:
            if not MEMBER.fullmatch(member.name) or not (member.isfile() or member.isdir()) or '..' in member.name.split('/'):
                raise ValueError(f'Unexpected entry in the archive: {member.name[:120]}')
        archive.extractall(target, members=members, filter='data')
    manifest = json.loads((target / 'manifest.json').read_text())
    if manifest.get('format') != FORMAT or not isinstance(manifest.get('files'), dict):
        raise ValueError('This is not a Meeting Assistant archive')
    extracted = {path.relative_to(target).as_posix() for path in target.rglob('*') if path.is_file()} - {'manifest.json'}
    if extracted != set(manifest['files']):
        raise ValueError('The archive files do not match its manifest')
    for member, expected in manifest['files'].items():
        digest = hashlib.sha256()
        with (target / member).open('rb') as handle:
            for block in iter(lambda: handle.read(1 << 20), b''):
                digest.update(block)
        if digest.hexdigest() != expected.get('sha256'):
            raise ValueError(f'{member} does not match its checksum')
    return manifest


def verify(archive_path: Path) -> dict:
    """The restore test: extract to a temporary folder, compare checksums, open it as a library."""
    from .storage import Library
    report = dict(verified=False, error=None, meetings=0, files=0, bytes=archive_path.stat().st_size,
                  checked=dt.datetime.now().astimezone().isoformat())
    with tempfile.TemporaryDirectory(prefix='.restore-test-', dir=archive_path.parent) as temp:
        try:
            manifest = _extract(archive_path, Path(temp))
            (Path(temp) / 'manifest.json').unlink()
            opened = {meeting['id'] for meeting in Library(Path(temp)).list()}
            if opened != set(manifest['meetings']):
                raise ValueError('Some meetings in the archive do not open')
            report.update(verified=True, meetings=len(opened), files=len(manifest['files']), created=manifest.get('created'))
        except (OSError, ValueError, KeyError, tarfile.TarError) as exc:
            report['error'] = str(exc)
    return report


def _report_path(archive_path: Path) -> Path:
    return archive_path.with_name(archive_path.name + '.json')


def _save_report(archive_path: Path, report: dict) -> None:
    from .storage import atomic_json
    atomic_json(_report_path(archive_path), report)


def archives(destination: Path) -> list[dict]:
    result = []
    for path in sorted(destination.glob('meetings-*.tar.gz'), reverse=True):
        if not ARCHIVE_NAME.fullmatch(path.name):
            continue
        try:
            report = json.loads(_report_path(path).read_text())
        except (OSError, ValueError):
            report = dict(verified=False, error='Not checked yet')
        result.append(dict(report, name=path.name, bytes=path.stat().st_size))
    return result


def archive_path(destination: Path, name) -> Path:
    if not isinstance(name, str) or not ARCHIVE_NAME.fullmatch(name) or not (destination / name).is_file():
        raise ValueError('Choose an archive from the list')
    return destination / name


def restore_reviews(staging, root):
    """Add the 1:1 reviews that the library does not have. An existing review is never changed."""
    restored, source = 0, staging / 'team-reviews'
    if not source.is_dir():
        return 0
    for person in sorted(source.iterdir()):
        for review in sorted(person.iterdir()) if person.is_dir() else []:
            target = root / 'team-reviews' / person.name / review.name
            if REVIEW_ID.fullmatch(person.name) and REVIEW_ID.fullmatch(review.name) and (review / 'metadata.json').is_file() and not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                os.replace(review, target)
                restored += 1
    return restored


def restore(archive_file: Path, library, merge=None, guard=None, validate=None) -> dict:
    """Add the meetings that the library does not have. Existing meetings are never changed."""
    staging = Path(tempfile.mkdtemp(prefix='.restore-', dir=library.root))
    try:
        manifest = _extract(archive_file, staging)
        if validate:
            validate(staging)
        with (guard or nullcontext)():
            restored, skipped = [], []
            for meeting_id in manifest['meetings']:
                if (library.root / meeting_id).exists():
                    skipped.append(meeting_id)
                else:
                    os.replace(staging / meeting_id, library.root / meeting_id)
                    restored.append(meeting_id)
            try:
                known = {tracker['id'] for tracker in library.trackers()}
                extra = [tracker for tracker in json.loads((staging / 'trackers.json').read_text()) if tracker.get('id') not in known]
                if extra:
                    library.save_trackers(library.trackers() + extra)
            except (OSError, ValueError, TypeError, AttributeError):
                pass
            reviews = restore_reviews(staging, library.root)
            # Increments are one sequence of periods: a library that has its own keeps it; an empty one gets the saved.
            if (staging / 'increments.json').is_file() and not (library.root / 'increments.json').exists():
                shutil.copy2(staging / 'increments.json', library.root / 'increments.json')
                # Its reports belong to those increments, so they come with it; an edited report is never replaced.
                for path in sorted((staging / 'increment-reports').glob('*.json')) if (staging / 'increment-reports').is_dir() else []:
                    target = library.root / 'increment-reports' / path.name
                    if not target.exists():
                        target.parent.mkdir(exist_ok=True)
                        shutil.copy2(path, target)
            if merge:
                merge(staging, set(restored))  # data that the service owns: projects and the task registry
            try:
                library.add_speakers(json.loads((staging / 'speakers.json').read_text()))
            except (OSError, ValueError):
                pass
        return dict(restored=restored, skipped=skipped, reviews_restored=reviews)
    finally:
        shutil.rmtree(staging, ignore_errors=True)
