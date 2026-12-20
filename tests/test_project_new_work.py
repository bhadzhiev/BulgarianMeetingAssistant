"""Which projects take new work (2026-12-20): Planning and Active take tasks; On hold also takes meetings; history stays."""
from pathlib import Path
import tempfile
import unittest

from app import projects
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TRANSCRIPT = '[00:00] Speaker: We check the garden pump.'


class PolicyTests(unittest.TestCase):
    def test_the_stages_that_take_new_work_and_new_meetings(self):
        for stage, work, meetings in (('planning', True, True), (None, True, True), ('on_hold', False, True),
                                      ('completed', False, False), ('cancelled', False, False)):
            project = dict(id='p', name='Garden', **({'lifecycle': stage} if stage else {}))
            self.assertEqual((projects.accepts_work(project), projects.accepts_meetings(project)), (work, meetings), stage)
            self.assertEqual((projects.accepts_work(dict(project, archived=True)), projects.accepts_meetings(dict(project, archived=True))), (False, False))

    def test_a_correction_needs_the_recorded_day(self):
        done = dict(id='p', name='Garden', lifecycle='completed', lifecycle_at='2026-03-10')
        self.assertTrue(projects.accepts_correction(done, '2026-03-10T17:00:00+02:00'))
        self.assertFalse(projects.accepts_correction(done, '2026-03-11T08:00:00+02:00'))
        self.assertFalse(projects.accepts_correction({k: v for k, v in done.items() if k != 'lifecycle_at'}, '2026-01-01'))
        self.assertFalse(projects.accepts_correction(dict(done, archived=True), '2026-01-01'))


class Library(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.garden, self.pond = (self.s.create_project(name)['id'] for name in ('Garden', 'Pond'))
        self.n = 0

    def stage(self, value, project=None):
        self.s.change_scope('projects', project or self.garden, 'lifecycle', value=value)

    def task(self, **fields):
        self.n += 1
        return self.s.create_task(dict(text=f'Task {self.n}', request_id=f'{self.n:032x}', **fields))


class ServiceTests(Library):
    def test_a_new_task_needs_a_planning_or_active_project(self):
        plot = self.s.create_project('Plot', profile=dict(lifecycle='planning'))['id']; self.task(project_id=plot)
        for value in ('on_hold', 'completed', 'active', 'cancelled'):
            self.stage(value)
            if value == 'active':
                continue
            with self.assertRaisesRegex(ValueError, 'Garden is .*before you add a new task'):
                self.task(project_id=self.garden)
        self.stage('active'); self.s.change_scope('projects', self.garden, 'archive')
        with self.assertRaisesRegex(ValueError, 'Garden is archived. Restore it'):
            self.task(project_id=self.garden)

    def test_an_existing_association_stays_and_only_a_new_one_is_checked(self):
        kept = self.task(project_id=self.garden); free = self.task()
        self.stage('completed')
        kept = self.s.update_item(kept['id'], kept['text'], dict(priority='high', project_ids=[self.garden, self.pond]), kept['revision'])
        self.assertEqual(kept['project_ids'], sorted([self.garden, self.pond]))
        with self.assertRaisesRegex(ValueError, 'Garden is Completed. Reopen it'):
            self.s.update_item(free['id'], free['text'], dict(project_ids=[self.garden]), free['revision'])
        moved = self.s.update_item(kept['id'], kept['text'], dict(project_ids=[self.pond]), kept['revision'])
        self.assertEqual(moved['project_ids'], [self.pond])
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.work_graph_action('project', dict(id=free['id'], revision=free['revision'], project_ids=[self.garden]))
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.bulk_update_tasks(dict(items=[dict(id=free['id'], revision=free['revision'])], changes=dict(project_ids=[self.garden]), request_id='e' * 32))

    def test_milestones_and_risks_are_added_only_to_projects_that_take_work(self):
        stone = self.s.change_milestone(dict(project_id=self.garden, action='add', name='Pilot'))['id']
        risk = self.s.change_risk(dict(project_id=self.garden, action='add', text='Rain', impact='low'))['id']
        self.stage('on_hold')
        with self.assertRaisesRegex(ValueError, 'Garden is On hold. Make it active before you add a new milestone'):
            self.s.change_milestone(dict(project_id=self.garden, action='add', name='Second'))
        with self.assertRaisesRegex(ValueError, 'before you add a new risk'):
            self.s.change_risk(dict(project_id=self.garden, action='add', text='Wind', impact='low'))
        self.s.change_milestone(dict(project_id=self.garden, action='reach', id=stone))
        self.s.change_risk(dict(project_id=self.garden, action='close', id=risk))

    def test_a_new_meeting_needs_a_project_that_takes_meetings(self):
        self.stage('on_hold')
        self.assertEqual(self.s.import_transcript(TRANSCRIPT, 'held.txt', scope=dict(project_id=self.garden))['project_id'], self.garden)
        self.stage('completed')
        with self.assertRaisesRegex(ValueError, 'Garden is Completed. Reopen it before you add a new meeting'):
            self.s.import_transcript(TRANSCRIPT, 'late.txt', scope=dict(project_id=self.garden))
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.conversations.attach(dict(project_ids=[self.garden], provider='excerpt'))

    def test_a_meeting_moves_into_a_finished_project_only_as_a_historical_correction(self):
        old = self.s.import_transcript(TRANSCRIPT, 'old.txt')
        late = self.s.import_transcript(TRANSCRIPT, 'late.txt')
        self.s.library.update(old['id'], started_at='2026-01-05T10:00:00+02:00')
        self.s.library.update(late['id'], started_at='2026-05-05T10:00:00+02:00')
        self.stage('completed'); self.s.projects.get('projects', self.garden)['lifecycle_at'] = '2026-03-01'; self.s.projects.save()
        self.assertEqual(self.s.set_scope(old['id'], dict(id=self.garden))['project_id'], self.garden)
        with self.assertRaisesRegex(ValueError, 'Reopen it before you add a meeting after its end'):
            self.s.set_scope(late['id'], dict(id=self.garden))
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.set_scope(late['id'], dict(name='garden'))
        # The meeting that is already there keeps its project when the series changes.
        self.assertEqual(self.s.set_scope(old['id'], dict(id=self.garden), dict(name='Weekly'))['project_id'], self.garden)
        self.s.projects.get('projects', self.garden).pop('lifecycle_at'); self.s.projects.save()
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.set_scope(late['id'], dict(id=self.garden))


class ReopenTests(Library):
    def test_a_new_project_never_reuses_a_finished_one_and_reopen_restores_new_work(self):
        with self.assertRaisesRegex(ValueError, 'already exists. Your entries are not saved'):
            self.s.create_project('garden')
        self.stage('completed')
        with self.assertRaisesRegex(ValueError, 'A project named Garden already exists and takes no new work'):
            self.s.create_project(' Garden ')
        self.stage('active')
        self.task(project_id=self.garden)
        with self.assertRaisesRegex(ValueError, 'already exists. Your entries are not saved'):
            self.s.create_project('Garden')


class SeveralProjectsTests(Library):
    """One task, several projects (2026-12-20): New task takes them all; bulk Add keeps the others, Move replaces them."""

    def bulk(self, tasks, **changes):
        self.n += 1
        return self.s.bulk_update_tasks(dict(items=[dict(id=t['id'], revision=self.s.items.items[t['id']]['revision']) for t in tasks], changes=changes, request_id=f'{self.n:032x}'))

    def test_new_task_with_several_projects(self):
        made = self.task(project_ids=[self.pond, self.garden, self.pond])
        self.assertEqual(self.s.items.items[made['id']]['project_ids'], sorted([self.garden, self.pond]))
        self.stage('completed')
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.task(project_ids=[self.pond, self.garden])
        with self.assertRaisesRegex(ValueError, 'Choose existing projects'):
            self.task(project_id=self.pond, project_ids=[self.pond])

    def test_bulk_add_keeps_the_other_projects_and_move_replaces_them(self):
        third = self.s.create_project('Shed')['id']
        one, two = self.task(project_id=self.garden), self.task()
        self.bulk([one, two], add_project_ids=[self.pond])
        self.assertEqual((self.s.items.items[one['id']]['project_ids'], self.s.items.items[two['id']]['project_ids']), (sorted([self.garden, self.pond]), [self.pond]))
        self.bulk([one], project_ids=[third])
        self.assertEqual(self.s.items.items[one['id']]['project_ids'], [third])
        self.stage('on_hold', self.pond)
        with self.assertRaisesRegex(ValueError, 'Pond is On hold'):
            self.bulk([one], add_project_ids=[self.pond])
        for bad in (dict(add_project_ids=[self.garden, third]), dict(add_project_ids=[]), dict(add_project_ids=[third], project_ids=[third])):
            with self.assertRaises(ValueError, msg=bad):
                self.bulk([one], **bad)


class InheritanceTests(Library):
    """A new task never takes a finished project from its meeting (2026-12-20); older tasks keep what they inherit."""

    def meeting(self, project):
        key = self.s.library.create('Pump check', 'in_person', {})['id']
        self.s.library.update(key, status='ready', project_id=project)
        return key

    def test_a_task_of_a_meeting_in_a_finished_project_has_no_project(self):
        held, active = self.meeting(self.garden), self.meeting(self.pond)
        older = self.task(meeting_id=held)
        self.stage('on_hold')
        made = self.task(meeting_id=held); new = self.s.items.items[made['id']]
        self.assertEqual((new['project_ids'], new['links'][0]['meeting_id']), ([], held))
        self.assertEqual(new['history'][-1]['changes'], {'project_ids': [None, []]})
        self.assertEqual(self.s.effective_project_ids(self.s.items.items[older['id']]), [self.garden])
        made = self.task(meeting_id=active)
        self.assertNotIn('project_ids', self.s.items.items[made['id']])

    def test_accepting_a_proposal_drops_the_finished_project(self):
        held = self.meeting(self.garden)
        key = self.s.items.create('task', dict(task='Clean the filter', status='open'), held); self.s.items.save()
        self.stage('cancelled')
        item = self.s.items.items[key]
        accepted = self.s.update_item(key, item['text'], dict(acceptance_state='accepted'), item['revision'])
        self.assertEqual(accepted['project_ids'], [])

    def test_use_meeting_projects_is_a_new_association(self):
        held = self.meeting(self.garden)
        task = self.task(meeting_id=held, project_id=self.pond)
        self.stage('completed')
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.update_item(task['id'], task['text'], dict(project_ids=None), task['revision'])
        with self.assertRaisesRegex(ValueError, 'Garden is Completed'):
            self.s.work_graph_action('project', dict(id=task['id'], revision=task['revision'], project_ids=None))


if __name__ == '__main__':
    unittest.main()
