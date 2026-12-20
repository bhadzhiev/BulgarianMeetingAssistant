"""Projects of single notes lines in every meeting (2026-12-20): the person chooses; the meeting keeps its own project."""
from pathlib import Path
import tempfile
import unittest

from app import daily_projects as dp
from app.service import MeetingService
from app.storage import atomic_json
from app.work_items import WorkItemConflict
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class NoteProjectsTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.team = self.s.create_project('Team')['id']
        self.lift, self.print_ = (self.s.create_project(name)['id'] for name in ('Lift', 'Print'))
        self.mid = self.s.library.create('Weekly', 'audio', self.s.settings)['id']
        self.s.library.update(self.mid, status='ready', project_id=self.team, started_at='2026-12-10T09:00:00+00:00')
        atomic_json(self.s.library.directory(self.mid) / 'transcript.json', [dict(start=0, end=8, speaker='Ana', text='Sync users.'), dict(start=8, end=16, speaker='Ben', text='Fix labels.')])
        self.notes(['Users sync between Lift and Workspace', 'The label printer needs a new driver'])

    def notes(self, lines):
        self.s.edit(self.mid, dict(minutes_revision=self.s._minutes_revision(self.s.library.directory(self.mid)),
                                   minutes=dict(summary=[dict(text=t, evidence_timestamp=None) for t in lines], tasks=[], decisions=[], open_questions=[])))

    def choose(self, index, ids, field='summary'):
        d = self.s.detail(self.mid)
        return dp.save_notes(self.s, self.mid, dict(revision=d['minutes_revision'], projects_revision=d['note_projects_revision'], choices=[dict(field=field, index=index, project_ids=ids)]))

    def test_a_line_takes_several_projects_and_the_meeting_keeps_its_own(self):
        result = self.choose(0, [self.lift, self.print_])
        self.assertEqual(result['note_projects'], {'summary:0': sorted([self.lift, self.print_])})
        self.assertEqual(self.s.library.get(self.mid)['project_id'], self.team)
        self.choose(0, [self.lift])
        self.assertEqual(self.s.detail(self.mid)['note_projects'], {'summary:0': [self.lift]})
        self.choose(0, [])
        self.assertEqual(self.s.detail(self.mid)['note_projects'], {})

    def test_a_line_is_found_again_by_its_words(self):
        self.choose(1, [self.print_])
        self.notes(['A new first line', 'Users sync between Lift and Workspace', 'The label printer needs a new driver'])
        self.assertEqual(self.s.detail(self.mid)['note_projects'], {'summary:2': [self.print_]})
        self.notes(['The label printer needs a newer driver'])
        self.assertEqual(self.s.detail(self.mid)['note_projects'], {}, 'other words are another line')

    def test_the_project_and_its_timeline_show_the_line(self):
        self.choose(0, [self.lift])
        discussed = self.s.project_workspace(self.lift)['discussed']
        self.assertEqual([(row['meeting_id'], [l['text'] for l in row['lines']]) for row in discussed], [(self.mid, ['Users sync between Lift and Workspace'])])
        self.assertTrue(any(e['kind'] == 'notes' and e['meeting_id'] == self.mid for e in self.s.project_workspace(self.lift)['timeline']['events']))
        self.assertEqual(self.s.project_workspace(self.team)['discussed'], [], 'the own meeting of a project is not "another meeting"')

    def test_lifecycle_concurrency_and_deletion(self):
        self.s.change_scope('projects', self.print_, 'lifecycle', value='completed')
        self.s.projects.get('projects', self.print_)['lifecycle_at'] = '2026-12-01'; self.s.projects.save()
        with self.assertRaisesRegex(ValueError, 'Print is Completed'):
            self.choose(0, [self.print_])
        self.s.projects.get('projects', self.print_)['lifecycle_at'] = '2026-12-10'; self.s.projects.save()
        self.choose(0, [self.print_])
        d = self.s.detail(self.mid)
        with self.assertRaises(WorkItemConflict):
            dp.save_notes(self.s, self.mid, dict(revision=d['minutes_revision'], projects_revision='old', choices=[dict(field='summary', index=0, project_ids=[])]))
        self.s.change_scope('projects', self.print_, 'delete')
        self.assertEqual(self.s.detail(self.mid)['note_projects'], {})

    def test_daily_choices_and_note_choices_share_the_file_without_loss(self):
        directory = self.s.library.directory(self.mid)
        atomic_json(directory / dp.FILE, dict(version=1, topics=['topic:x'], choices=[dict(id='topic:x', stamps=[], project_id=self.lift)]))
        self.choose(0, [self.print_])
        self.assertEqual([c['id'] for c in dp.choices(directory)], ['topic:x'], 'the daily choice stays')
        dp.remap(directory, {self.lift: 'f' * 12})
        self.assertEqual(len(dp.note_choices(directory)), 1, 'the notes choice stays after a daily rewrite')


if __name__ == '__main__':
    unittest.main()
