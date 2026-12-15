"""Project Now and the weekly changes (2026-12-15): what a project needs now and what changed, from the histories."""
from pathlib import Path
import tempfile
import unittest

from app.project_overview import overview
from app.service import MeetingService
from app.weekly_review import facts
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TODAY = '2026-12-15'


def task(id, history=(), **fields):
    return dict(dict(id=id, kind='task', text='Task ' + id, status='open', workflow_state='todo', acceptance_state='accepted',
                     owner='Maria', created='2026-11-01T09:00:00+02:00', history=list(history)), **fields)


def state(day, before, after):
    return dict(event='changed', at=day + 'T10:00:00+02:00', changes=dict(workflow_state=[before, after]))


class OverviewTests(unittest.TestCase):
    def test_next_milestone_attention_and_the_last_seven_days(self):
        tasks = [task('blocked', [state('2026-12-14', 'in_progress', 'blocked')], workflow_state='blocked', waiting_on='SAP consultants'),
                 task('waits', workflow_state='waiting'),
                 task('late', due_date='2026-12-10', workflow_state='in_progress'),
                 task('blocked-late', due_date='2026-12-10', workflow_state='blocked', waiting_on='The customer'),
                 task('missed', start_date='2026-12-12'),
                 task('review', workflow_state='review'),
                 task('nobody', owner=None),
                 task('resumed', [state('2026-12-12', 'waiting', 'in_progress')], workflow_state='in_progress'),
                 task('moved', [dict(at='2026-12-13T09:00:00+02:00', changes=dict(due_date=['2026-12-14', '2026-12-20']))], due_date='2026-12-20'),
                 task('done', [state('2026-12-11', 'in_progress', 'done')], workflow_state='done', status='done'),
                 task('old-done', [state('2026-12-01', 'in_progress', 'done')], workflow_state='done', status='done'),
                 task('new', created='2026-12-14T08:00:00+02:00'),
                 task('proposal', acceptance_state='proposed', workflow_state='blocked')]
        project = dict(risks=[dict(id='r1', text='Vendor', impact='high', open=True, created='2026-12-10T09:00:00+00:00'),
                              dict(id='r2', text='Old', impact='low', open=False, created='2026-11-01T09:00:00+00:00', closed_at='2026-12-14T09:00:00+00:00')])
        milestones = [dict(id='m2', name='Go-live', target_date='2027-01-31', reached=False, state='on_track', done=0, total=2),
                      dict(id='m1', name='XML contract', target_date='2026-12-18', reached=False, state='at_risk', done=1, total=3),
                      dict(id='m0', name='Pilot', target_date='2026-12-01', reached=True, reached_at='2026-12-13T09:00:00+00:00')]
        result = overview(project, tasks, milestones, TODAY, lambda t: t.get('waiting_on') or '')
        self.assertEqual((result['next_milestone']['name'], result['next_milestone']['done'], result['next_milestone']['total']), ('XML contract', 1, 3))
        self.assertEqual([(a['key'], a['text']) for a in result['attention']], [
            ('blocked', '3 tasks blocked or waiting · on SAP consultants, The customer'), ('past_due', '1 task past due'),
            ('not_started', '1 task not started on time'), ('review', '1 result waits for acceptance'),
            ('risks', '1 open high-impact risk'), ('no_owner', '1 open task without an owner')])
        self.assertEqual({r['key']: r['count'] for r in result['recent']},
                         dict(completed=1, created=1, due_moved=1, stopped=1, resumed=1, risks_opened=1, risks_closed=1, reached=1))
        self.assertEqual(result['since'], '2026-12-09')

    def test_a_quiet_project_has_no_rows(self):
        result = overview({}, [task('a', due_date='2026-12-30')], [], TODAY, lambda t: '')
        self.assertEqual((result['next_milestone'], result['attention'], result['recent']), (None, [], []))


class WeeklyChangesTests(unittest.TestCase):
    def test_blocked_moved_on_risks_and_milestones_of_the_week(self):
        items = [task('stopped', [state('2026-12-08', 'in_progress', 'blocked')], workflow_state='blocked'),
                 task('again', [state('2026-12-08', 'todo', 'waiting'), state('2026-12-09', 'waiting', 'blocked')], workflow_state='blocked'),
                 task('freed', [state('2026-12-10', 'blocked', 'in_progress')], workflow_state='in_progress'),
                 task('dropped', [state('2026-12-10', 'blocked', 'cancelled')], workflow_state='cancelled'),
                 task('earlier', [state('2026-12-01', 'todo', 'blocked')], workflow_state='blocked')]
        risks = [dict(id='r1', text='Vendor', impact='high', open=True, created='2026-12-08T09:00:00+00:00', project_name='SAP'),
                 dict(id='r2', text='Old', impact='low', open=False, created='2026-11-01T09:00:00+00:00', closed_at='2026-12-11T09:00:00+00:00', project_name='SAP')]
        milestones = [dict(id='m1', name='Pilot', reached=True, reached_at='2026-12-09T09:00:00+00:00', project_name='SAP', state='reached', reasons=[])]
        week = facts(items, [], milestones, lambda i: '', '2026-12-07', TODAY, risks=risks)['sections']
        self.assertEqual([(r['id'], r['detail']) for r in week['newly_blocked']], [('again', 'Waiting'), ('stopped', 'Blocked')])
        self.assertEqual([(r['id'], r['detail']) for r in week['unblocked']], [('freed', '→ In progress')])
        self.assertEqual([(r['id'], r['detail']) for r in week['risks']], [('r1', 'Opened · high impact'), ('r2', 'Closed')])
        self.assertEqual([(r['id'], r['detail']) for r in week['reached']], [('m1', 'Reached')])


class StampsAndServiceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        self.s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(self.s.close)
        self.project = self.s.create_project('SAP')['id']

    def test_close_and_reach_keep_their_time_and_reopen_removes_it(self):
        risk = self.s.change_risk(dict(project_id=self.project, action='add', text='Vendor', impact='high'))['id']
        self.s.change_risk(dict(project_id=self.project, action='close', id=risk))
        row = self.s.projects.get('projects', self.project)['risks'][0]
        self.assertTrue(row['closed_at'])
        self.s.change_risk(dict(project_id=self.project, action='reopen', id=risk))
        self.assertNotIn('closed_at', self.s.projects.get('projects', self.project)['risks'][0])
        mark = self.s.change_milestone(dict(project_id=self.project, action='add', name='Pilot'))['id']
        self.s.change_milestone(dict(project_id=self.project, action='reach', id=mark))
        self.assertTrue(self.s.projects.get('projects', self.project)['milestones'][0]['reached_at'])
        self.s.change_milestone(dict(project_id=self.project, action='reopen', id=mark))
        self.assertNotIn('reached_at', self.s.projects.get('projects', self.project)['milestones'][0])

    def test_only_the_chosen_project_gets_now(self):
        other = self.s.create_project('Other')['id']
        task = self.s.create_task(dict(request_id='b' * 32, text='Order servers'))
        self.s.update_item(task['id'], task['text'], dict(project_ids=[self.project], workflow_state='blocked', waiting_on='Supplier'), task['revision'])
        cards = {c['id']: c for c in self.s.project_workspace(self.project)['projects']}
        self.assertEqual(cards[self.project]['overview']['attention'][0]['text'], '1 task blocked or waiting · on Supplier')
        self.assertNotIn('overview', cards[other])
        self.assertNotIn('overview', cards['__none__'])
        self.assertTrue(all('overview' not in c for c in self.s.project_workspace('')['projects']))


if __name__ == '__main__':
    unittest.main()
