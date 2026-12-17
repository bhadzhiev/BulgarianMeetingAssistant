"""The data check and the version (2026-12-17)."""
import hashlib
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import version
from app.data_check import check
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class DataCheckTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name) / 'library'
        self.service = s = MeetingService(self.root, PROJECT, google=FakeGoogle(), backup_dir=Path(temporary.name) / 'b'); self.addCleanup(s.close)
        self.project, self.other = (s.create_project(n)['id'] for n in ('Garden', 'Pond'))
        self.stone = s.change_milestone(dict(project_id=self.project, action='add', name='Pilot'))['id']
        self.task = s.create_task(dict(text='Dig', project_id=self.project, milestone_id=self.stone, request_id='a' * 32))['id']
        self.meeting = s.library.create('Round', 'in_person', {})['id']
        s.library.update(self.meeting, status='ready')
        self.directory = s.library.directory(self.meeting)
        atomic_json(self.directory / 'transcript.json', [dict(start=0, end=60, speaker='Vera', text='Dig')])
        atomic_json(self.directory / 'minutes.json', dict(summary=[dict(text='Dig', evidence_timestamp='00:00:10', evidence_timestamps=['00:01:00'])], decisions=[], tasks=[], open_questions=[]))

    def kinds(self):
        return {g['kind']: [r['text'] for r in g['rows']] for g in check(self.service)['groups']}

    def files(self):
        return {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in self.root.rglob('*') if p.is_file() and p.suffix == '.json'}

    def test_healthy_data_has_no_problem_and_the_check_changes_nothing(self):
        before = self.files()
        result = check(self.service)
        self.assertEqual((result['problems'], result['groups'], result['checked']), (0, [], dict(items=1, meetings=1, projects=2)))
        self.assertEqual(self.files(), before)

    def test_each_broken_reference_of_a_task_is_named(self):
        item = self.service.items.items[self.task]
        item.update(milestone_id='f' * 12, depends_on=['gone'], parent_task_id='gone', follower_person_id='f' * 12, project_ids=[self.project, 'f' * 12],
                    links=[dict(meeting_id='f' * 32)], source_evidence=['gone'])
        # Such data cannot be saved now; it can only come from an older version.
        keep = patch.object(self.service.items, 'save'); keep.start(); self.addCleanup(keep.stop)
        found = self.kinds()
        self.assertEqual({k: len(v) for k, v in found.items()}, dict(project=1, milestone=1, task=2, person=1, meeting=1, evidence=1))
        row = check(self.service)['groups'][0]['rows'][0]
        self.assertEqual((row['subject'], row['item_id']), ('Dig', self.task))
        item.update(milestone_id=self.stone, project_ids=[self.other], depends_on=[], parent_task_id=None, follower_person_id=None, links=[], source_evidence=[])
        self.assertEqual(self.kinds(), dict(milestone=['Its milestone belongs to another project']))
        item.update(milestone_id=None, status='done', workflow_state='todo')
        self.assertEqual(list(self.kinds()), ['state'])

    def test_the_files_of_a_meeting_are_checked(self):
        self.service.library.update(self.meeting, project_id='f' * 12, series_id='f' * 12)
        atomic_json(self.directory / 'minutes.json', dict(summary=[dict(text='Dig', evidence_timestamp='00:09:00', evidence_timestamps=['00:00:10'])], decisions=[], tasks=[], open_questions=[]))
        atomic_json(self.directory / 'daily-projects.json', dict(version=1, choices=[dict(id='topic:a', topic='a', stamps=[], project_id='f' * 12)]))
        self.assertEqual(self.kinds(), dict(project=['Its project no longer exists', 'Its series no longer exists', 'A project of a daily topic no longer exists'],
                                            evidence=['1 moment in the notes is after the end of the transcript']))
        (self.directory / 'transcript.json').write_text('{broken')
        self.assertEqual(self.kinds()['file'], ['The transcript cannot be read'])


class VersionTests(unittest.TestCase):
    def test_the_build_writes_the_commit_and_the_installed_app_reads_it(self):
        with tempfile.TemporaryDirectory() as folder:
            git = lambda *a: subprocess.run(['git', '-c', 'user.name=T', '-c', 'user.email=t@example.com', *a], cwd=folder, check=True, capture_output=True)
            git('init', '-q'); (Path(folder) / 'a').write_text('1'); git('add', 'a'); git('commit', '-qm', 'a', '--no-gpg-sign')
            (Path(folder) / 'untracked').write_text('x')
            clean = json.loads(version.write(Path(folder), Path(folder) / 'build' / version.FILE).read_text())
            self.assertRegex(clean['commit'], r'^[0-9a-f]{7,}$'); self.assertFalse(clean['modified']); self.assertTrue(clean['built_at'])
            (Path(folder) / 'a').write_text('2')
            self.assertTrue(version.read(Path(folder))['modified'])
            with patch.object(version.sys, 'frozen', True, create=True):
                self.assertEqual(version.read(Path(folder) / 'build'), dict(clean, installed=True))
                self.assertEqual(version.read(Path(folder) / 'nowhere'), dict(commit=None, modified=False, built_at=None, installed=True))

    def test_the_build_packs_the_version_file(self):
        script = (PROJECT / 'scripts' / 'build_desktop.py').read_text()
        self.assertIn("version = write(ROOT, ROOT / 'build' / FILE)", script)
        self.assertIn("'--add-data', f'{version}:.'", script)


if __name__ == '__main__':
    unittest.main()
