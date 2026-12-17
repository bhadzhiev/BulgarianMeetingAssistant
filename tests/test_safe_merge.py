"""A merge loses nothing, breaks nothing and makes no impossible task (2026-12-17)."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import task_merge
from app.data_check import check
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class TaskCase(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); self.root = Path(temporary.name)
        self.s = self.library('one'); self.n = 0
        self.ana, self.ben, self.eva = (self.s.save_person(dict(name=n))['person']['id'] for n in ('Ana', 'Ben', 'Eva'))

    def library(self, name):
        s = MeetingService(self.root / name, PROJECT, google=FakeGoogle(), backup_dir=self.root / 'b'); self.addCleanup(s.close); return s

    def task(self, text, **changes):
        self.n += 1
        key = self.s.create_task(dict(text=text, request_id=f'{self.n:032x}'))['id']
        return self.change(key, **changes) if changes else key

    def change(self, key, **changes):
        item = self.s.items.items[key]
        self.s.update_item(key, item['text'], changes, item['revision'])
        return key

    def merge(self, source, target, **resolution):
        self.s.merge_items(source, target, resolution=resolution or None)
        self.assertEqual(check(self.s)['groups'], [])
        return self.s.items.items[target]


class SafeMergeTests(TaskCase):
    def test_the_tasks_that_waited_now_wait_for_the_one_that_stays(self):
        a, b, c = self.task('A'), self.task('B'), self.task('C')
        self.change(c, depends_on=[a, b]); d = self.task('D', depends_on=[a])
        self.merge(a, b)
        items = self.s.items.items
        self.assertEqual((items[c]['depends_on'], items[d]['depends_on']), ([b], [b]))
        self.assertEqual(items[d]['history'][-1]['changes'], dict(depends_on=[[a], [b]]))
        self.assertIn('B', items[d]['history'][-1]['text'])

    def test_its_own_dependencies_are_combined_and_never_point_to_itself(self):
        c, d = self.task('C'), self.task('D'); b = self.task('B', depends_on=[c]); a = self.task('A', depends_on=[d, c, b])
        self.assertEqual(self.merge(a, b)['depends_on'], [c, d])

    def test_a_merge_that_makes_a_circle_changes_nothing(self):
        a = self.task('A'); c = self.task('C', depends_on=[a]); b = self.task('B', depends_on=[c])
        with self.assertRaisesRegex(ValueError, 'cycle.*Change the dependencies'):
            self.s.merge_items(a, b)
        items = self.s.items.items
        self.assertEqual((items[c]['depends_on'], items[b]['depends_on'], a in items), ([a], [c], True))
        self.assertIn(a, self.library('one').items.items)

    def test_a_blocked_task_brings_everything_that_it_knows(self):
        garden = self.s.create_project('Garden')['id']; stone = self.s.change_milestone(dict(project_id=garden, action='add', name='Pilot'))['id']
        wait = self.task('C')
        a = self.task('A', workflow_state='blocked', waiting_on='Vendor', start_date='2026-12-10', follow_up_date='2026-12-19', depends_on=[wait], project_ids=[garden], milestone_id=stone, follower_person_id=self.eva)
        b = self.task('B', project_ids=[])
        kept = self.merge(a, b, workflow_state='source')
        self.assertEqual([kept.get(k) for k in ('workflow_state', 'status', 'waiting_on', 'start_date', 'follow_up_date', 'depends_on', 'project_ids', 'milestone_id', 'follower_person_id')],
                         ['blocked', 'open', 'Vendor', '2026-12-10', '2026-12-19', [wait], [garden], stone, self.eva])

    def test_the_state_decides_the_status_who_it_waits_for_and_who_accepted(self):
        def pair(**source):
            return self.task('A', **source), self.task('B', workflow_state='in_progress')
        a, b = pair(workflow_state='blocked', waiting_on='Vendor')
        kept = self.merge(a, b)
        self.assertEqual((kept['workflow_state'], kept['waiting_on']), ('in_progress', None))
        a, b = pair(workflow_state='review'); self.change(a, workflow_state='done', reviewed_by_person_id=self.ana)
        kept = self.merge(a, b, workflow_state='source')
        self.assertEqual((kept['workflow_state'], kept['status'], kept['reviewed_by_person_id']), ('done', 'done', self.ana))
        a, b = pair(workflow_state='done')
        self.assertEqual((lambda k: (k['workflow_state'], k['status'], k['reviewed_by_person_id']))(self.merge(a, b)), ('in_progress', 'open', None))
        a, b = pair(workflow_state='done')
        fields = {c['field'] for c in self.s.merge_preview(a, b)['conflicts']}
        self.assertIn('workflow_state', fields); self.assertFalse(fields & {'status', 'assignee_person_ids'})
        with self.assertRaisesRegex(ValueError, 'Invalid merge choice'):
            self.s.merge_items(a, b, resolution=dict(workflow_state='source', status='target'))

    def test_two_dates_that_do_not_fit_are_a_choice_and_never_saved(self):
        a, b = self.task('A', due_date='2026-12-10'), self.task('B', start_date='2026-12-15')
        found = {c['field']: (c['source'], c['target']) for c in self.s.merge_preview(a, b)['conflicts']}
        self.assertEqual((found['start_date'], found['due_date']), ((None, '2026-12-15'), ('2026-12-10', None)))
        for choice in ({}, dict(start_date='target', due_date='source')):
            with self.assertRaisesRegex(ValueError, 'start date is after'):
                self.s.merge_items(a, b, resolution=choice)
            self.assertIn(a, self.s.items.items)
        kept = self.merge(a, b, start_date='source', due_date='source')
        self.assertEqual((kept['start_date'], kept['due_date']), (None, '2026-12-10'))

    def test_the_people_who_share_the_work_stay(self):
        a, b = self.task('A', assignee_person_ids=[self.ana, self.ben]), self.task('B', assignee_person_ids=[self.eva])
        kept = self.merge(a, b)
        self.assertEqual((kept['owner'], kept['assignee_person_ids']), ('Eva', [self.eva, self.ben]))
        a = self.task('A', assignee_person_ids=[self.ana, self.ben]); kept = self.merge(a, b, owner='source')
        self.assertEqual((kept['owner'], kept['owner_person_id'], kept['assignee_person_ids']), ('Ana', self.ana, [self.ana, self.ben]))

    def test_visible_accepted_work_never_becomes_hidden(self):
        a, b = self.task('A'), self.task('B'); self.s.items.items[b].update(dismissed=True, snoozed_until='2999-01-01', acceptance_state='proposed'); self.s.items.save()
        kept = self.merge(a, b)
        self.assertEqual((kept['dismissed'], kept['snoozed_until'], kept['acceptance_state']), (False, None, 'accepted'))

    def test_two_milestones_are_a_choice_with_their_names(self):
        p, q = (self.s.create_project(n)['id'] for n in ('P', 'Q'))
        m, n = (self.s.change_milestone(dict(project_id=x, action='add', name=t))['id'] for x, t in ((p, 'Pilot'), (q, 'Launch')))
        a, b = self.task('A', project_ids=[p], milestone_id=m), self.task('B', project_ids=[q], milestone_id=n)
        row = next(c for c in self.s.merge_preview(a, b)['conflicts'] if c['field'] == 'milestone_id')
        self.assertEqual((row['source_label'], row['target_label']), ('Pilot', 'Launch'))
        kept = self.merge(a, b, milestone_id='source')
        self.assertEqual((kept['project_ids'], kept['milestone_id']), (sorted([p, q]), m))

    def test_a_failed_merge_changes_neither_the_tasks_nor_the_notes(self):
        key = self.s.library.create('Round', 'in_person', {})['id']; directory = self.s.library.directory(key); self.s.library.update(key, status='ready')
        atomic_json(directory / 'minutes.json', dict(summary=[], decisions=[], open_questions=[], tasks=[]))
        a = self.s.create_task(dict(text='A', request_id='f' * 32, meeting_id=key))['id']; b = self.task('B')
        before = (directory / 'minutes.json').read_bytes()
        for target in ('app.work_items.WorkItemStore._save', 'meeting_assistant.save_minutes'):
            with patch(target, side_effect=OSError('disk full')), self.assertRaises(OSError):
                self.s.merge_items(a, b)
            self.assertIn(a, self.s.items.items); self.assertEqual((directory / 'minutes.json').read_bytes(), before)

    def test_the_agenda_and_a_completed_project_follow_the_task_that_stays(self):
        from app import daily
        garden = self.s.create_project('Garden')['id']; a, b = self.task('A', project_ids=[garden]), self.task('B', project_ids=[])
        series = daily.create_series(self.s, dict(name='Round'))['series_id']
        daily.change_agenda(self.s, dict(series_id=series, action='add', text='A', task_id=a, revision=self.s.prepare(series_id=series)['daily']['agenda_revision']))
        self.s.change_scope('projects', garden, 'lifecycle', value='completed')
        self.merge(a, b)
        self.assertEqual(self.s.projects.get('series', series)['daily_agenda'][0]['task_id'], b)
        self.assertEqual(self.s.projects.get('projects', garden)['lifecycle_known'], [b])

    def test_every_field_of_a_task_has_a_merge_rule(self):
        # A new task field needs a decision here: a field without a rule disappears in a merge.
        ruled = {*task_merge.CHOICES, *task_merge.FILLED, 'owner_person_id', 'assignee_person_ids', 'status', 'waiting_on', 'waiting_on_person_id', 'reviewed_by_person_id',
                 'depends_on', 'acceptance_state', 'dismissed', 'snoozed_until', 'project_ids', 'update_note', 'update_evidence_id'}
        source = (PROJECT / 'app' / 'service.py').read_text(); start = source.index("if item['kind']=='task':allowed |= {")
        allowed = set(__import__('re').findall(r"'([a-z_]+)'", source[start:source.index('}', start)])) - {'kind', 'task'}
        self.assertGreater(len(allowed), 15)
        self.assertEqual(allowed - ruled, set())


class LifeCycleTest(TaskCase):
    """One commitment from a meeting to a backup, with the data check after each step."""
    def test_a_commitment_stays_whole_through_every_step(self):
        s = self.s
        def ok(step):
            self.assertEqual(check(s)['groups'], [], step)
        garden = s.create_project('Garden')['id']; stone = s.change_milestone(dict(project_id=garden, action='add', name='Pilot'))['id']
        key = s.library.create('Round', 'in_person', {})['id']; s.library.update(key, status='ready', project_id=garden)
        atomic_json(s.library.directory(key) / 'minutes.json', dict(summary=[], decisions=[], open_questions=[], tasks=[]))
        work = s.create_task(dict(text='Build the bed', request_id='e' * 32, meeting_id=key))['id']; ok('create')
        wood = self.task('Buy the wood'); after = self.task('Plant the seeds', depends_on=[work])
        steps = [dict(owner_person_id=self.ana), dict(project_ids=[garden], milestone_id=stone), dict(start_date='2026-12-10', due_date='2026-12-20'), dict(depends_on=[wood]), dict(workflow_state='blocked', waiting_on='Vendor', update_note='No wood'),
                 dict(workflow_state='in_progress'), dict(workflow_state='review'), dict(workflow_state='done', reviewed_by_person_id=self.ben), dict(workflow_state='todo')]
        for step in steps:
            self.change(work, **step); ok(step)
        twin = self.task('Build the flower bed', assignee_person_ids=[self.eva], project_ids=[]); s.merge_items(work, twin); ok('merge')
        self.change(twin, workflow_state='done'); ok('complete'); s.delete(key); ok('delete the meeting')
        other = self.library('two'); other.restore_backup(s.create_backup()['created']['name'])
        for service in (s, self.library('one'), other):
            item = service.items.items[twin]
            self.assertEqual((item['workflow_state'], item['milestone_id'], item['depends_on'], item['due_date'], item['owner']), ('done', stone, [wood], '2026-12-20', 'Eva'))
            self.assertIn('No wood', str(item['history'])); self.assertEqual(service.items.items[after]['depends_on'], [twin])
            self.assertEqual(check(service)['groups'], [])


if __name__ == '__main__':
    unittest.main()
