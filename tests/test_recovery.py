"""A change in several files happens as a whole, or not at all (2026-12-17): each failure, a crash and the next start."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import daily, recovery
from app.data_check import check
from app.people import People
from app.projects import Projects
from app.service import MeetingService
from app.storage import Library, atomic_json
from app.work_items import WorkItemConflict, WorkItemStore
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class Crash(BaseException):
    """The Mac stops here: no handler of the app runs."""


class LibraryCase(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); self.root = Path(temporary.name)
        self.s = s = self.library(); self.n = 0
        self.garden = s.create_project('Garden')['id']
        self.ana, self.ben = (s.save_person(dict(name=n))['person']['id'] for n in ('Ana', 'Ben'))
        self.meeting = s.library.create('Round', 'in_person', {})['id']
        s.library.update(self.meeting, status='ready', project_id=self.garden, meeting_type='daily')
        directory = s.library.directory(self.meeting)
        atomic_json(directory / 'minutes.json', dict(summary=[], decisions=[], open_questions=[], tasks=[]))
        atomic_json(directory / 'daily-projects.json', dict(version=1, topics=['topic:a'], choices=[dict(id='topic:a', topic='a', stamps=[], project_id=self.garden)]))
        self.follows = self.task('Follows', meeting_id=self.meeting); s.items.items[self.follows].pop('project_ids', None); s.items.save()
        self.shared = self.task('Shared', project_id=self.garden); self.change(self.shared, assignee_person_ids=[self.ana, self.ben])
        self.other = self.task('Other', project_id=self.garden)
        self.series = daily.create_series(s, dict(name='Round'))['series_id']
        daily.change_agenda(s, dict(series_id=self.series, action='add', text='Shared', task_id=self.shared, revision=s.prepare(series_id=self.series)['daily']['agenda_revision']))
        self.before = self.state(self.library())

    def library(self):
        s = MeetingService(self.root / 'l', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'b'); self.addCleanup(s.close); return s

    def task(self, text, **fields):
        self.n += 1
        return self.s.create_task(dict(text=text, request_id=f'{self.n:032x}', **fields))['id']

    def change(self, key, **changes):
        self.s.update_item(key, self.s.items.items[key]['text'], changes, self.s.items.items[key]['revision'])

    def state(self, s):
        """Everything that the four operations can change, as the app sees it."""
        meetings = {m['id']: (m.get('project_id'), m.get('series_id')) for m in s.library.list()}
        files = {m: [(s.library.directory(m) / name).read_text() for name in ('minutes.json', 'daily-projects.json')] for m in meetings}
        tasks = {k: {f: v for f, v in i.items() if f != 'history'} | {'history': len(i['history'])} for k, i in s.items.items.items()}
        return dict(meetings=meetings, files=files, tasks=tasks, projects=s.projects.data, people=s.people.list(), problems=check(s)['groups'])


class RecoveryTests(LibraryCase):
    OPERATIONS = dict(
        meeting=lambda t, s: s.delete(t.meeting),
        project=lambda t, s: s.change_scope('projects', t.garden, 'delete'),
        person=lambda t, s: s.delete_person(t.ana, s.people.get(t.ana)['revision']),
        merge=lambda t, s: s.merge_items(t.shared, t.other, resolution=dict(workflow_state='source')),
    )

    def failing(self, operation):
        """Each write of an operation, one after the other: the database, the projects, the people and the end."""
        places = [(WorkItemStore, '_save'), (recovery.Recovery, 'finish')]
        places += dict(meeting=[(Library, 'delete')], project=[(Projects, 'save'), (Library, 'update')], person=[(People, 'save_file')], merge=[(Projects, 'save')])[operation]
        return places

    def test_a_failed_write_anywhere_changes_nothing_now_or_after_a_restart(self):
        for name, run in self.OPERATIONS.items():
            for owner, method in self.failing(name):
                # finish runs in the restore too, so only its first call fails.
                real, calls = getattr(owner, method), []
                def once(*args, **kwargs):
                    calls.append(1)
                    if len(calls) == 1:
                        raise OSError('disk full')
                    return real(*args, **kwargs)
                with self.subTest(operation=name, write=method):
                    with patch.object(owner, method, once), self.assertRaises(OSError):
                        run(self, self.s)
                    self.assertTrue(calls)
                    self.assertEqual(self.state(self.s), self.before)
                    self.assertFalse((self.root / 'l' / '.recovery').exists())
                    self.assertEqual(self.state(self.library()), self.before)

    def test_a_crash_is_taken_back_at_the_next_start(self):
        for name, run in self.OPERATIONS.items():
            for owner, method in self.failing(name):
                with self.subTest(operation=name, write=method):
                    service = self.library()
                    with patch.object(owner, method, side_effect=Crash), self.assertRaises(Crash):
                        run(self, service)
                    again = self.library()
                    self.assertTrue(again.recovered_operation)
                    self.assertEqual(self.state(again), self.before)

    def test_after_a_failure_another_change_is_safe_and_the_operation_can_run_again(self):
        for name, run in self.OPERATIONS.items():
            with self.subTest(operation=name):
                service = self.library()
                with patch.object(WorkItemStore, '_save', side_effect=OSError), self.assertRaises(OSError):
                    run(self, service)
                item = service.items.items[self.other]
                service.update_item(self.other, item['text'], dict(priority='high'), item['revision'])
                self.assertEqual(self.state(self.library())['tasks'].keys(), self.before['tasks'].keys())
        for name in ('person', 'merge', 'project', 'meeting'):
            self.OPERATIONS[name](self, self.library())
            self.assertEqual(check(self.library())['groups'], [], name)
        final = self.library()
        self.assertEqual((final.projects.get('series', self.series)['daily_agenda'][0]['task_id'], final.items.items[self.other]['owner']), (self.other, 'Ben'))
        self.assertEqual(final.library.list(), []); self.assertIn(self.follows, final.items.items)

    def test_while_a_copy_waits_no_new_change_is_lost(self):
        with patch.object(WorkItemStore, '_save', side_effect=OSError), patch.object(recovery.Recovery, 'restore', side_effect=OSError), self.assertRaises(OSError):
            self.OPERATIONS['project'](self, self.s)
        with patch.object(recovery.Recovery, 'restore', side_effect=OSError), self.assertRaisesRegex(ValueError, 'could not be taken back yet'):
            self.s.create_project('New')
        self.assertEqual([g['kind'] for g in check(self.s)['groups'] if any(r['subject'] == 'An unfinished change' for r in g['rows'])], ['file'])
        with self.assertRaises(WorkItemConflict):
            self.s.create_project('New')
        self.assertEqual(self.state(self.s), self.before)
        self.s.create_project('New'); self.assertEqual(len(self.library().projects.data['projects']), 2)

    def test_when_the_copy_cannot_be_made_nothing_starts(self):
        with patch('app.recovery._copy_database', side_effect=OSError('disk full')), self.assertRaises(OSError):
            self.OPERATIONS['merge'](self, self.s)
        self.assertEqual(self.state(self.s), self.before)
        self.assertFalse((self.root / 'l' / '.recovery').exists())

    def test_a_finished_operation_leaves_only_waste_for_the_next_start(self):
        with patch('app.recovery.shutil.rmtree'):
            self.OPERATIONS['meeting'](self, self.s)
        self.assertTrue((self.root / 'l' / '.recovery' / 'meeting').exists())
        again = self.library()
        self.assertEqual((again.library.list(), again.recovered_operation), ([], None))
        self.assertFalse((self.root / 'l' / '.recovery').exists())


class MergeChoiceTests(LibraryCase):
    """The merge asks when people or a reason would disappear."""

    def test_the_data_check_finds_a_lost_topic_and_impossible_dates(self):
        self.s.projects.get('series', self.series)['daily_agenda'][0]['task_id'] = 'a' * 16
        self.s.items.items[self.other].update(start_date='2026-12-20', due_date='2026-12-10')
        self.assertEqual({g['kind']: [r['text'] for r in g['rows']] for g in check(self.s)['groups']},
                         dict(task=['This topic of the daily agenda points to a task that no longer exists'], state=['Its start date is after its due date']))

    def test_people_leave_a_task_with_a_named_owner_only_after_a_yes(self):
        self.s.items.items[self.other].update(owner='Vendor'); self.s.items.save()
        self.assertEqual(self.s.merge_preview(self.shared, self.other)['leaves'], dict(source=[], target=['Ben']))
        with self.assertRaisesRegex(ValueError, '^Ben would leave this task'):
            self.s.merge_items(self.shared, self.other, resolution=dict(owner='target'))
        self.assertIn(self.shared, self.s.items.items)
        kept = self.s.merge_items(self.shared, self.other, resolution=dict(owner='target', people='leave'))
        self.assertEqual((kept['owner'], kept['assignee_person_ids']), ('Vendor', []))

    def test_two_tasks_that_wait_for_different_people_are_a_choice(self):
        self.change(self.shared, workflow_state='blocked', waiting_on_person_id=self.ben); self.change(self.other, workflow_state='waiting', waiting_on='Team Y')
        row = next(c for c in self.s.merge_preview(self.shared, self.other)['conflicts'] if c['field'] == 'waiting_on')
        self.assertEqual((row['source_label'], row['target_label']), ('Ben', 'Team Y'))
        kept = self.s.merge_items(self.shared, self.other, resolution=dict(workflow_state='target', waiting_on='source'))
        self.assertEqual((kept['workflow_state'], kept['waiting_on'], kept['waiting_on_person_id']), ('waiting', None, self.ben))

    def test_a_repeated_request_finds_the_task_that_stayed(self):
        body = dict(text='Once', request_id='f' * 32); first = self.s.create_task(body)['id']
        second, third = self.task('Second'), self.task('Third')
        self.s.merge_items(first, second); self.s.merge_items(second, third)
        self.assertEqual(self.s.create_task(body)['id'], third)
        with self.assertRaises(WorkItemConflict):
            self.s.create_task(dict(body, text='Something else'))
        self.assertNotIn('merged_requests', next(i for i in self.s.item_list(light=True)['items'] if i['id'] == third))


if __name__ == '__main__':
    unittest.main()
