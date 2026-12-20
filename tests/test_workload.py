"""Team workload: the open tasks of each team member, counted by code (2026-12-15)."""
import datetime as dt
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app.service import MeetingService
from app.workload import build
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TODAY = '2026-12-15'


def task(id, owner, **fields):
    return dict(dict(id=id, kind='task', text='Task ' + id, status='open', workflow_state='todo', acceptance_state='accepted', owner=owner), **fields)


class WorkloadBuildTests(unittest.TestCase):
    def test_counts_owned_and_shared_open_tasks_with_their_facts(self):
        tasks = [task('a', 'm', workflow_state='in_progress', due_date='2026-12-10', priority='high'),
                 task('b', 'm', workflow_state='blocked', due_date='2026-12-20'),
                 task('c', 'm', workflow_state='review'),
                 task('d', 'i', assignee_person_ids=['m', 'i']),
                 task('e', 'm', workflow_state='done', status='done'), task('f', 'm', workflow_state='cancelled'),
                 task('g', 'm', acceptance_state='proposed'), task('h', 'm', dismissed=True),
                 task('j', 'm', effective_project_ids=['old']), task('k', 'm', effective_project_ids=['old', 'live']),
                 task('n', None), dict(task('q', 'm'), kind='decision')]
        result = build([dict(id='m'), dict(id='i')], tasks, lambda t: t['owner'], TODAY, {'old'})
        m, i = result['members']
        self.assertEqual(m['person_id'], 'm')
        self.assertEqual({k: m[k] for k in ('owned', 'shared', 'in_progress', 'waiting', 'review', 'overdue', 'due_soon', 'no_due', 'high')},
                         dict(owned=4, shared=1, in_progress=1, waiting=1, review=1, overdue=1, due_soon=1, no_due=3, high=1))
        self.assertEqual([t['id'] for t in m['tasks']], ['a', 'b', 'c', 'k', 'd'])
        self.assertEqual((i['owned'], i['shared']), (1, 0))
        self.assertEqual(result['unowned'], 1)

    def test_a_past_due_task_that_is_blocked_or_waiting_is_not_counted_as_past_due(self):
        # Blocked is not late (2026-12-15): the state today decides the column.
        tasks = [task('a', 'm', workflow_state='blocked', due_date='2026-12-10'), task('b', 'm', workflow_state='waiting', due_date='2026-12-01'),
                 task('c', 'm', workflow_state='in_progress', due_date='2026-12-10'), task('d', 'm', workflow_state='blocked', due_date='2026-12-20')]
        m = build([dict(id='m')], tasks, lambda t: t['owner'], TODAY)['members'][0]
        self.assertEqual((m['overdue'], m['overdue_blocked'], m['waiting']), (1, 2, 3))

    def test_a_task_that_starts_later_is_counted_on_its_own(self):
        tasks = [task('a', 'm', start_date='2026-12-20'), task('b', 'm', start_date='2026-12-15'), task('c', 'm', start_date='2026-12-20', workflow_state='in_progress')]
        m = build([dict(id='m')], tasks, lambda t: t['owner'], TODAY)['members'][0]
        self.assertEqual((m['owned'], m['later'], m['in_progress']), (3, 1, 1))
        self.assertEqual({t['id']: t['start_date'] for t in m['tasks']}, {'a': '2026-12-20', 'b': '2026-12-15', 'c': '2026-12-20'})

    def test_open_work_in_finished_projects_is_an_exception_of_its_own(self):
        # 2026-12-20: a task whose live projects take no work and are not only paused has its own count.
        tasks = [task('a', 'm', effective_project_ids=['done'], due_date='2026-12-01'), task('b', 'm', effective_project_ids=['done', 'held']),
                 task('c', 'm', effective_project_ids=['done', 'live']), task('d', 'm', effective_project_ids=['held']), task('e', None, effective_project_ids=['done'])]
        result = build([dict(id='m')], tasks, lambda t: t['owner'], TODAY, set(), {'held'}, {'done'})
        m = result['members'][0]
        self.assertEqual({k: m[k] for k in ('owned', 'finished', 'on_hold', 'overdue')}, dict(owned=1, finished=2, on_hold=1, overdue=0))
        self.assertEqual([(t['id'], t['finished']) for t in m['tasks']], [('c', False), ('a', True), ('b', True), ('d', False)])
        self.assertEqual(result['unowned'], 1, 'an unowned task of a finished project still needs an owner')

    def test_paused_work_has_its_own_count_and_stays_out_of_the_others(self):
        tasks = [task('a', 'm', effective_project_ids=['held'], due_date='2026-12-01', priority='high'), task('b', 'm', effective_project_ids=['held', 'old']),
                 task('c', 'm', effective_project_ids=['held', 'live'], due_date='2026-12-20'), task('d', 'm'), task('e', None, effective_project_ids=['held'])]
        result = build([dict(id='m')], tasks, lambda t: t['owner'], TODAY, {'old'}, {'held', 'old'})
        m = result['members'][0]
        self.assertEqual({k: m[k] for k in ('owned', 'on_hold', 'overdue', 'high', 'due_soon')}, dict(owned=2, on_hold=2, overdue=0, high=0, due_soon=1))
        self.assertEqual([(t['id'], t['on_hold']) for t in m['tasks']], [('c', False), ('d', False), ('a', True), ('b', True)])
        self.assertEqual(result['unowned'], 0)

    def test_a_person_outside_the_team_is_not_listed(self):
        result = build([dict(id='m')], [task('a', 'x')], lambda t: t['owner'], TODAY)
        self.assertEqual((result['members'][0]['owned'], len(result['members'])), (0, 1))


class WorkloadServiceTests(unittest.TestCase):
    def test_the_service_counts_active_members_by_linked_owner_or_a_unique_name(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(s.close)
        maria, ivan = (s.save_person(dict(name=n))['person'] for n in ('Maria', 'Ivan'))
        today = dt.date.today().isoformat()
        s.team_change(dict(id=maria['id'], revision=maria['revision'], action='join', date=today))
        for key, text, change in (('a', 'Linked', dict(owner_person_id=maria['id'])), ('b', 'By name', dict(owner='Maria')),
                                  ('c', 'Ivan', dict(owner_person_id=ivan['id']))):
            t = s.create_task(dict(request_id=key * 32, text=text))
            s.update_item(t['id'], t['text'], change, t['revision'])
        result = s.team_workload()
        self.assertEqual([(r['person_id'], r['owned']) for r in result['members']], [(maria['id'], 2)])
        self.assertEqual(result['unowned'], 0)

    def test_the_service_reads_the_stage_of_the_project(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(s.close)
        s.projects.data['projects'].extend([dict(id='p1', name='Greenhouse', lifecycle='on_hold'), dict(id='p2', name='Pond')])
        with patch('app.workload.build', return_value={}) as built:
            s.team_workload()
        self.assertEqual(built.call_args.args[5], {'p1'})


if __name__ == '__main__':
    unittest.main()
