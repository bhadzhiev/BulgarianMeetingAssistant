"""Milestones, people, completed projects and counts stay correct when work moves (2026-12-17)."""
import tempfile
import unittest
from pathlib import Path

from app.conversations import scope_revision
from app.data_check import check
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class CorrectLinksTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.s = MeetingService(Path(temporary.name) / 'l', PROJECT, google=FakeGoogle(), backup_dir=Path(temporary.name) / 'b'); self.addCleanup(self.s.close)
        self.n = 0
        self.garden, self.pond = (self.s.create_project(x)['id'] for x in ('Garden', 'Pond'))
        self.stone = self.s.change_milestone(dict(project_id=self.garden, action='add', name='Pilot'))['id']

    def task(self, text='Dig', **fields):
        self.n += 1
        return self.s.create_task(dict(text=text, request_id=f'{self.n:032x}', **fields))['id']

    def item(self, key):
        return self.s.items.items[key]

    def change(self, key, **changes):
        self.s.update_item(key, self.item(key)['text'], changes, self.item(key)['revision'])

    def bulk(self, keys, **changes):
        self.n += 1
        self.s.bulk_update_tasks(dict(items=[dict(id=k, revision=self.item(k)['revision']) for k in keys], changes=changes, request_id=f'{self.n:032x}'))

    def clean(self):
        self.assertEqual(check(self.s)['groups'], [])

    def test_every_way_to_move_a_task_takes_the_old_milestone_away(self):
        task = lambda: self.task(project_id=self.garden, milestone_id=self.stone)
        graph = lambda key, ids, **more: self.s.work_graph_action('project', dict(id=key, revision=self.item(key)['revision'], project_ids=ids, **more))
        for move in (lambda k: self.change(k, project_ids=[self.pond]), lambda k: self.bulk([k], project_ids=[self.pond]), lambda k: graph(k, [self.pond]), lambda k: self.change(k, project_ids=None)):
            key = task(); move(key)
            self.assertIsNone(self.item(key)['milestone_id'])
            self.assertEqual(self.item(key)['history'][-1]['changes']['milestone_id'], [self.stone, None]); self.clean()
        for stay in (lambda k: self.change(k, project_ids=[self.garden, self.pond]), lambda k: graph(k, [self.garden, self.pond])):
            key = task(); stay(key); self.assertEqual(self.item(key)['milestone_id'], self.stone)
        # Undo in the meeting review gives both back; a milestone of another project is not taken.
        key = task(); graph(key, [self.pond]); graph(key, [self.garden], milestone_id=self.stone); self.assertEqual(self.item(key)['milestone_id'], self.stone)
        graph(key, [self.pond], milestone_id=self.stone); self.assertIsNone(self.item(key)['milestone_id']); self.clean()

    def meeting(self):
        key = self.s.library.create('Round', 'in_person', {})['id']; self.s.library.update(key, status='ready', project_id=self.garden, series_id=None)
        atomic_json(self.s.library.directory(key) / 'minutes.json', dict(summary=[], decisions=[], open_questions=[], tasks=[]))
        return key

    def test_a_task_that_follows_its_meeting_leaves_the_milestone_too(self):
        moves = (lambda m: self.s.set_scope(m, dict(id=self.pond)), lambda m: self.s.conversations.bulk(dict(meetings=[dict(id=m, revision=scope_revision(self.s.library.get(m)))], project_id=self.pond)))
        for move in moves:
            meeting = self.meeting(); follows, own = self.task(meeting_id=meeting), self.task('Own', meeting_id=meeting, project_id=self.garden, milestone_id=self.stone)
            self.item(follows).pop('project_ids', None); self.s.items.save(); self.change(follows, milestone_id=self.stone)
            move(meeting)
            self.assertEqual((self.item(follows)['milestone_id'], self.item(own)['milestone_id']), (None, self.stone)); self.clean()

    def test_known_work_that_was_finished_and_came_back_offers_active(self):
        key = self.task(project_id=self.garden)
        self.change(key, workflow_state='done'); self.change(key, workflow_state='todo')
        new = lambda: [(t['id'], t['reason']) for t in next(p for p in self.s.project_workspace(self.garden)['projects'] if p['id'] == self.garden)['new_work']]
        self.s.change_scope('projects', self.garden, 'lifecycle', value='completed'); self.assertEqual(new(), [])
        self.change(key, workflow_state='in_progress'); self.assertEqual(new(), [])
        self.change(key, workflow_state='done'); self.assertEqual(new(), [])
        self.change(key, workflow_state='todo'); self.assertEqual(new(), [(key, 'Reopened')])
        self.s.change_scope('projects', self.garden, 'lifecycle_keep'); self.assertEqual(new(), [])
        # A merge keeps what the person knows about the work.
        other = self.task('Other', project_id=self.garden); self.s.change_scope('projects', self.garden, 'lifecycle_keep'); self.s.merge_items(key, other); self.assertEqual(new(), [])

    def test_a_deleted_person_leaves_every_task_and_the_name_stays(self):
        ana, ben = (self.s.save_person(dict(name=n))['person'] for n in ('Ana', 'Ben'))
        own, shared, waits, second = (self.task(t) for t in ('Own', 'Shared', 'Waits', 'Second'))
        self.change(own, owner_person_id=ana['id'], follower_person_id=ana['id']); self.change(shared, assignee_person_ids=[ana['id'], ben['id']])
        self.change(waits, workflow_state='waiting', waiting_on_person_id=ana['id']); self.change(second, assignee_person_ids=[ben['id'], ana['id']])
        self.s.change_scope('projects', self.garden, 'details', value=dict(owner_person_id=ana['id']))
        self.assertEqual(self.s.person_impact(ana['id']), dict(owned=2, passed_on=1, shared=1, waiting=1, projects=1))
        from app.people import Conflict
        with self.assertRaises(Conflict):
            self.s.delete_person(ana['id'], 'old')
        self.assertEqual(self.item(own)['owner_person_id'], ana['id'])
        self.s.delete_person(ana['id'], self.s.people.get(ana['id'])['revision'])
        got = lambda k: (self.item(k)['owner'], self.item(k).get('owner_person_id'), self.item(k)['assignee_person_ids'])
        self.assertEqual((got(own), got(shared), got(second)), (('Ana', None, []), ('Ben', ben['id'], [ben['id']]), ('Ben', ben['id'], [ben['id']])))
        self.assertEqual((self.item(waits)['waiting_on'], self.item(waits)['waiting_on_person_id'], self.item(own)['follower_person_id']), ('Ana', None, None))
        self.assertEqual(self.item(own)['history'][-1]['text'], 'Ana was deleted from People'); self.clean()
        self.change(own, owner_person_id=ben['id'])

    def test_no_owner_in_bulk_means_nobody_and_the_next_person_is_its_own_choice(self):
        ana, ben = (self.s.save_person(dict(name=n))['person']['id'] for n in ('Ana', 'Ben'))
        def pair():
            a, b = self.task('A'), self.task('B'); self.change(a, assignee_person_ids=[ana, ben]); self.change(b, owner_person_id=ana); return a, b
        owners = lambda keys: [(self.item(k)['owner'], self.item(k)['assignee_person_ids']) for k in keys]
        keys = pair(); self.bulk(keys, assignee_person_ids=[], owner=None); self.assertEqual(owners(keys), [(None, []), (None, [])])
        keys = pair(); self.bulk(keys, owner_person_id=None, owner=None); self.assertEqual(owners(keys), [('Ben', [ben]), (None, [])])
        with self.assertRaises(ValueError):
            self.bulk(keys, assignee_person_ids=[ana])

    def test_the_count_is_of_unfinished_subtasks(self):
        from app.task_hierarchy import assign
        parent, one, two, done = (self.task(t) for t in ('Main', 'One', 'Two', 'Done')); self.change(done, workflow_state='done')
        for key in (one, two, done):
            self.n += 1; assign(self.s, dict(items=[dict(id=key, revision=self.item(key)['revision'])], parent_id=parent, parent_revision=self.item(parent)['revision'], request_id=f'{self.n:032x}'))
        count = lambda *ids: (lambda r: (len(r['parents']), r['unfinished']))(self.s.open_subtask_parents(list(ids)))
        self.assertEqual((count(parent), count(parent, one), count(parent, one, two)), ((1, 2), (1, 1), (1, 0)))


if __name__ == '__main__':
    unittest.main()
