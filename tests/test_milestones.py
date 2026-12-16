"""Project milestones: the saved list, the task link and the state with its reasons (2026-12-14)."""
from pathlib import Path
import tempfile
import unittest

from app import milestones
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TODAY = '2026-12-14'


def task(id, **fields):
    return dict(dict(id=id, kind='task', status='open', workflow_state='todo', milestone_id='m1', acceptance_state='accepted'), **fields)


class MilestoneStatusTests(unittest.TestCase):
    def setUp(self):
        self.m = dict(id='m1', name='Pilot', target_date='2026-12-31', reached=False, created='2026-12-01T00:00:00+00:00')

    def state(self, tasks, **fields):
        result = milestones.status(dict(self.m, **fields), tasks, TODAY)
        return result['state'], result['reasons']

    def test_each_state_names_its_reasons(self):
        self.assertEqual(self.state([]), ('no_tasks', ['No tasks are linked yet']))
        self.assertEqual(self.state([task('a'), task('b', workflow_state='done', status='done')]), ('on_track', ['1 of 2 tasks done']))
        self.assertEqual(self.state([task('a', workflow_state='blocked')]), ('at_risk', ['0 of 1 tasks done', '1 blocked']))
        self.assertEqual(self.state([task('a', due_date='2026-12-10'), task('b', due_date='2026-12-11')]),
                         ('at_risk', ['0 of 2 tasks done', '2 past their due date']))
        self.assertEqual(self.state([task('a')], target_date='2026-12-18'), ('at_risk', ['0 of 1 tasks done', 'the target is within 7 days']))
        self.assertEqual(self.state([task('a')], target_date='2026-12-13'), ('late', ['The target date passed', '0 of 1 tasks done']))
        self.assertEqual(self.state([task('a', workflow_state='done', status='done')]),
                         ('on_track', ['1 of 1 tasks done']))
        self.assertEqual(self.state([task('a')], reached=True, target_date='2026-12-01'), ('reached', ['Marked reached', '1 linked task is still open']))

    def test_the_mark_is_suggested_only_when_every_linked_task_is_done(self):
        done = task('a', workflow_state='done', status='done')
        ready = lambda tasks, **fields: milestones.status(dict(self.m, **fields), tasks, TODAY)['ready']
        self.assertTrue(ready([done]))
        self.assertTrue(ready([done, task('b', workflow_state='cancelled')]))
        self.assertTrue(ready([done], target_date='2026-12-13'), 'also after the target date')
        self.assertFalse(ready([done, task('b')]))
        self.assertFalse(ready([]))
        self.assertFalse(ready([done], reached=True))
        self.assertFalse(milestones.status(self.m, [done], TODAY)['reached'], 'only the person marks it')

    def test_a_start_date_with_no_task_begun_is_at_risk(self):
        self.assertEqual(self.state([task('a'), task('b')], start_date='2026-12-10'),
                         ('at_risk', ['0 of 2 tasks done', 'the planned start passed and no task has begun']))
        for begun in (task('b', workflow_state='in_progress'), task('b', workflow_state='done', status='done')):
            with self.subTest(begun=begun['workflow_state']):
                self.assertEqual(self.state([task('a'), begun], start_date='2026-12-10')[0], 'on_track')
        self.assertEqual(self.state([task('a')], start_date='2026-12-14')[0], 'on_track')
        self.assertEqual(self.state([], start_date='2026-12-10')[0], 'no_tasks')
        self.assertEqual(self.state([task('a')], start_date='2026-12-15'), ('on_track', ['0 of 1 tasks done', 'starts tomorrow']))
        self.assertEqual(self.state([task('a')], start_date='2026-12-20')[1][-1], 'starts in 6 days')

    def test_the_start_date_is_saved_and_not_after_the_target(self):
        project = dict(milestones=[])
        mid = milestones.change(project, 'add', dict(name='Pilot', start_date='2026-12-16', target_date='2026-12-31'))
        self.assertEqual((project['milestones'][0]['start_date'], project['milestones'][0]['target_date']), ('2026-12-16', '2026-12-31'))
        for body, message in ((dict(start_date='2027-01-05', target_date='2026-12-31'), 'The start date is after the target date'),
                              (dict(start_date='16.12.2026'), 'A start date must use YYYY-MM-DD')):
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, message):
                milestones.change(project, 'edit', dict(id=mid, name='Pilot', **body))
        milestones.change(project, 'edit', dict(id=mid, name='Pilot', start_date=None, target_date='2026-12-31'))
        self.assertIsNone(project['milestones'][0]['start_date'])
        bad = [dict(project['milestones'][0], start_date='2027-02-01')]
        with self.assertRaisesRegex(ValueError, 'The start date is after the target date'):
            milestones.validate(bad)

    def test_only_accepted_visible_active_tasks_of_the_milestone_count(self):
        counted = milestones.status(self.m, [task('a'), task('b', milestone_id='m2'), task('c', acceptance_state='proposed'),
                                             task('d', dismissed=True), task('e', workflow_state='cancelled'), dict(task('f'), kind='decision')], TODAY)
        self.assertEqual((counted['total'], counted['open']), (1, 1))


class MilestoneServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.s = MeetingService(Path(self.tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(self.tmp.name) / 'backups'); self.addCleanup(self.s.close)
        self.project = self.s.create_project('Platform')['id']; self.other = self.s.create_project('Infra')['id']
        self.task = self.s.create_task(dict(request_id='a' * 32, text='Install the agent', project_id=self.project))

    def add(self, name='Pilot', project=None, **fields):
        return self.s.change_milestone(dict(project_id=project or self.project, action='add', name=name, **fields))['id']

    def test_add_edit_reach_and_the_workspace_state(self):
        mid = self.add(target_date='2026-12-31')
        with self.assertRaisesRegex(ValueError, 'already has a milestone with this name'):
            self.add(name='pilot')
        with self.assertRaisesRegex(ValueError, 'YYYY-MM-DD'):
            self.add(name='Rollout', target_date='31.12.2026')
        self.s.change_milestone(dict(project_id=self.project, action='edit', id=mid, name='Pilot site', target_date=None))
        self.task = self.s.update_item(self.task['id'], self.task['text'], dict(milestone_id=mid), self.task['revision'])
        card = next(p for p in self.s.project_workspace(self.project)['projects'] if p['id'] == self.project)
        row = card['milestones'][0]
        self.assertEqual((row['name'], row['target_date'], row['state'], row['total']), ('Pilot site', None, 'on_track', 1))
        self.s.change_milestone(dict(project_id=self.project, action='reach', id=mid))
        card = next(p for p in self.s.project_workspace(self.project)['projects'] if p['id'] == self.project)
        self.assertEqual(card['milestones'][0]['state'], 'reached')
        # The saved file reads back.
        self.assertEqual(self.s.projects.get('projects', self.project)['milestones'][0]['reached'], True)

    def test_a_task_links_only_a_milestone_of_its_project_and_a_delete_unlinks_it(self):
        mine, theirs = self.add(), self.add(name='Network', project=self.other)
        with self.assertRaisesRegex(ValueError, 'Choose a milestone of the project of this task'):
            self.s.update_item(self.task['id'], self.task['text'], dict(milestone_id=theirs), self.task['revision'])
        with self.assertRaisesRegex(ValueError, 'Choose a milestone of the project of this task'):
            self.s.update_item(self.task['id'], self.task['text'], dict(milestone_id='0' * 12), self.task['revision'])
        # Moving the task to the other project in the same save allows its milestone.
        moved = self.s.update_item(self.task['id'], self.task['text'], dict(project_ids=[self.other], milestone_id=theirs), self.task['revision'])
        self.assertEqual(moved['milestone_id'], theirs)
        self.s.change_milestone(dict(project_id=self.other, action='delete', id=theirs))
        item = self.s.items.items[self.task['id']]
        self.assertIsNone(item['milestone_id'])
        self.assertEqual(item['history'][-1]['changes']['milestone_id'], [theirs, None])
        self.assertEqual([m['id'] for m in self.s.projects.get('projects', self.project)['milestones']], [mine])

    def test_a_new_task_links_a_milestone_of_its_project_only(self):
        mine, theirs = self.add(), self.add(name='Network', project=self.other)
        made = self.s.create_task(dict(request_id='b' * 32, text='Plan', project_id=self.project, milestone_id=mine))
        self.assertEqual((made['milestone_id'], 'milestone_id' in self.s.items.items[made['id']]['manual']), (mine, True))
        for body in (dict(project_id=self.project, milestone_id=theirs), dict(milestone_id=mine), dict(project_id=self.project, milestone_id='0' * 12)):
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, 'Choose a milestone of the project of this task'):
                self.s.create_task(dict(request_id='c' * 32, text='Plan', **body))

    def test_a_damaged_milestone_list_is_refused(self):
        for bad in ([dict(id='x', name='A', reached=False, created='')], [dict(id='a' * 12, name='A', reached='no', created='')], 'list'):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                milestones.validate(bad)

    def test_an_archive_restore_keeps_the_milestones_and_their_ids(self):
        mid = self.add(target_date='2026-12-31')
        data = dict(projects=[dict(self.s.projects.get('projects', self.project))], series=[])
        with tempfile.TemporaryDirectory() as other:
            target = MeetingService(Path(other) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(other) / 'backups')
            try:
                target.projects.merge(data)
                restored = next(p for p in target.projects.data['projects'] if p['name'] == 'Platform')
                self.assertEqual([m['id'] for m in restored['milestones']], [mid])
            finally:
                target.close()


if __name__ == '__main__':
    unittest.main()
