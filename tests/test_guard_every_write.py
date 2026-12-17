"""No saved change disappears, no failed change comes back, and a deleted task leaves the agenda (2026-12-17)."""
from unittest.mock import patch
import unittest

from app import daily, daily_projects, recovery
from app.conversations import scope_revision
from app.data_check import check
from app.projects import Projects
from app.storage import Library, atomic_json
from app.work_items import WorkItemConflict, WorkItemStore
from tests.test_recovery import Crash, LibraryCase


class GuardTests(LibraryCase):
    def setUp(self):
        super().setUp()
        self.pond = self.s.create_project('Pond')['id']
        self.stone = self.s.change_milestone(dict(project_id=self.garden, action='add', name='Pilot'))['id']
        self.change(self.follows, milestone_id=self.stone)
        self.before = self.state(self.library())

    def stuck(self, service):
        """A deletion fails, and its copy cannot come back yet."""
        with patch.object(WorkItemStore, '_save', side_effect=OSError), patch.object(recovery.Recovery, 'restore', side_effect=OSError), self.assertRaises(OSError):
            service.delete_item(self.other, 'Other')
        self.assertTrue(service.recovery.broken)

    def test_every_write_waits_for_the_copy_and_none_is_lost(self):
        page = lambda s: s.detail(self.meeting)['daily_review']
        row = lambda s, key: dict(id=key, revision=s.items.items[key]['revision'])
        writes = dict(
            question=lambda s: s.work_graph_action('question', dict(text='Who waters?')),
            graph=lambda s: s.work_graph_action('project', dict(row(s, self.shared), project_ids=[self.pond])),
            source=lambda s: s.work_graph_action('ingest', dict(source=dict(provider='gmail', account='a@example.com', external_id='1', revision='1', text='Please water'), suggestions=[])),
            task=lambda s: s.create_task(dict(text='New', request_id='d' * 32)),
            edit=lambda s: s.update_item(self.shared, 'Shared', dict(priority='high'), s.items.items[self.shared]['revision']),
            bulk=lambda s: s.bulk_update_tasks(dict(items=[row(s, self.shared)], changes=dict(workflow_state='done'), request_id='c' * 32)),
            project=lambda s: s.create_project('New'),
            person=lambda s: s.save_person(dict(name='Eva')),
            topics=lambda s: daily_projects.save(s, self.meeting, dict(revision='', projects_revision='', choices=[dict(id='topic:a', project_id=None)])),
        )
        for name, write in writes.items():
            with self.subTest(write=name):
                service = self.library(); self.stuck(service)
                with patch.object(recovery.Recovery, 'restore', side_effect=OSError), self.assertRaisesRegex(ValueError, 'could not be taken back yet'):
                    write(service)
                with self.assertRaises(WorkItemConflict):
                    write(service)
                self.assertEqual(self.state(service), self.before)
                self.assertEqual(self.state(self.library()), self.before)

    def test_an_action_that_writes_only_meeting_files_waits_too(self):
        self.stuck(self.s)
        with self.assertRaises(WorkItemConflict):
            self.s.no_unfinished_change()
        self.s.no_unfinished_change()
        self.assertEqual(self.state(self.s), self.before)

    MOVES = dict(
        milestone=lambda t, s: s.change_milestone(dict(project_id=t.garden, action='delete', id=t.stone)),
        meeting=lambda t, s: s.set_scope(t.meeting, dict(id=t.pond)),
        new_project=lambda t, s: s.set_scope(t.meeting, dict(name='Brand new')),
        meetings=lambda t, s: s.conversations.bulk(dict(meetings=[dict(id=t.meeting, revision=scope_revision(s.library.get(t.meeting)))], project_id=t.pond)),
    )

    def test_a_failed_move_or_milestone_deletion_changes_nothing(self):
        for name, run in self.MOVES.items():
            places = [(WorkItemStore, '_save')] + dict(milestone=[(Projects, '_write_file')], meeting=[(Library, 'update')], new_project=[(Projects, '_write_file')], meetings=[(Library, '_finish_scope_batch')])[name]
            for owner, method in places:
                for problem in (OSError, Crash):
                    with self.subTest(operation=name, write=method, problem=problem.__name__):
                        service = self.library()
                        with patch.object(owner, method, side_effect=problem), self.assertRaises(problem):
                            run(self, service)
                        if problem is OSError:
                            self.assertEqual(self.state(service), self.before)
                            service.create_project('Later')
                            later = self.library(); self.assertIsNotNone(later.projects.milestone(self.stone)[1])
                            later.change_scope('projects', next(p['id'] for p in later.projects.data['projects'] if p['name'] == 'Later'), 'delete')
                        self.assertEqual(self.state(self.library()), self.before)
        for name in ('meeting', 'milestone'):
            self.MOVES[name](self, self.library())
            self.assertEqual(check(self.library())['groups'], [])

    def test_a_failed_change_of_a_project_is_not_saved_later(self):
        change = lambda action, name=None, **more: lambda s: s.change_scope('projects', self.garden, action, name, **more)
        changes = [change('lifecycle', value='completed'), change('rename', 'Other name'), change('archive'), change('goal', value='Grow'), change('names', value=['Yard']), change('color', value='#112233'),
                   change('details', value=dict(target_date='2026-12-31')), lambda s: s.change_risk(dict(project_id=self.garden, action='add', text='Frost', impact='high')),
                   lambda s: s.change_milestone(dict(project_id=self.garden, action='reach', id=self.stone)), lambda s: s.create_project('Never')]
        for number, run in enumerate(changes):
            with self.subTest(change=number):
                service = self.library(); before = [dict(p) for p in self.library().projects.data['projects']]
                with patch('app.safe_json.atomic_json', side_effect=OSError), self.assertRaises(OSError):
                    run(service)
                self.assertEqual(service.projects.data['projects'], before)
                service.change_scope('projects', self.pond, 'rename', f'Pond {number}')
                saved = {p['id']: p for p in self.library().projects.data['projects']}
                self.assertEqual(saved[self.garden], next(p for p in before if p['id'] == self.garden)); self.assertEqual(len(saved), len(before))

    def test_a_refused_series_name_leaves_no_new_project(self):
        with self.assertRaises(ValueError):
            self.s.set_scope(self.meeting, dict(name='Brand new'), dict(name=''))
        self.s.change_scope('projects', self.pond, 'rename', 'Lake')
        self.assertEqual({p['name'] for p in self.library().projects.data['projects']}, {'Garden', 'Lake'})

    def test_the_topic_of_a_deleted_task_stays_as_text(self):
        self.s.delete_item(self.shared, 'Shared')
        topic, = self.library().projects.get('series', self.series)['daily_agenda']
        self.assertEqual((topic['text'], topic['task_id']), ('Shared', None))
        self.assertEqual(check(self.s)['groups'], [])
        self.assertEqual(self.s.prepare(series_id=self.series)['daily']['topics'][0]['text'], 'Shared')

    def test_a_repeated_request_works_after_its_references_are_gone(self):
        body = dict(text='C', request_id='e' * 32, project_id=self.garden, milestone_id=self.stone, depends_on=[self.task('A', project_id=self.garden)])
        made = self.s.create_task(body)['id']
        self.s.merge_items(body['depends_on'][0], self.other); self.s.change_milestone(dict(project_id=self.garden, action='delete', id=self.stone))
        self.assertEqual(self.s.create_task(body)['id'], made)
        kept = self.task('D', project_id=self.garden); self.s.merge_items(made, kept)
        self.assertEqual(self.s.create_task(body)['id'], kept)
        for other in (dict(body, text='X'), dict(body, depends_on=[]), dict(body, milestone_id=None)):
            with self.assertRaises(WorkItemConflict):
                self.s.create_task(other)
        with self.assertRaises(ValueError):
            self.s.create_task(dict(body, request_id='9' * 32))


if __name__ == '__main__':
    unittest.main()
