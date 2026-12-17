"""Accepted work outlives its meeting, and a failed change never comes back (2026-12-17)."""
import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import meeting_assistant
from app.data_check import check
from app.service import MeetingService
from app.storage import atomic_json
from app.work_items import WorkItemConflict
from tests.ai_meeting_tasks import setUpModule, tearDownModule  # noqa: F401  the AI proposes tasks in these tests
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class NoLostWorkTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); self.root = Path(temporary.name)
        self.service = self.library(); self.n = 0

    def library(self, name='one'):
        s = MeetingService(self.root / name, PROJECT, google=FakeGoogle(), backup_dir=self.root / 'b'); self.addCleanup(s.close); return s

    def meeting(self, *tasks, decisions=(), project=None):
        s = self.service
        key = s.library.create('Round', 'in_person', {})['id']
        s.library.update(key, status='ready', started_at='2026-12-10T09:00:00+00:00', project_id=project)
        directory = s.library.directory(key)
        atomic_json(directory / 'transcript.json', [dict(start=0, end=5, speaker='Ana', text='I water the beds.')])
        meeting_assistant.save_minutes(directory, dict(summary=[], open_questions=[], decisions=[dict(text=t, evidence_timestamp='00:00:00', review=r) for t, r in decisions],
                                       tasks=[dict(task=t, owner=None, deadline=None, evidence_timestamp='00:00:00') for t in tasks]))
        return key

    def item(self, text, service=None):
        return next((i for i in (service or self.service).item_list()['items'] if i['text'] == text), None)

    def change(self, text, **changes):
        item = self.item(text)
        return self.service.update_item(item['id'], text, changes, item['revision'])

    def task(self, text, **fields):
        self.n += 1
        return self.service.create_task(dict(text=text, request_id=f'{self.n:032x}', **fields))['id']

    def test_accepted_work_stays_after_its_meeting_and_suggestions_leave(self):
        s = self.service
        garden = s.create_project('Garden')['id']
        key = self.meeting('Water the beds', 'Paint the fence', decisions=[('Use clay pots', 'verified'), ('Move the shed', 'ai')], project=garden)
        self.change('Water the beds', acceptance_state='accepted')
        self.change('Water the beds', workflow_state='in_progress', update_note='Half is done')
        waits = self.task('Pick the roses', depends_on=[self.item('Water the beds')['id']])
        s.delete(key)
        for service in (s, self.library()):
            kept = self.item('Water the beds', service)
            full = service.items.items[kept['id']]
            self.assertEqual((full['workflow_state'], full['acceptance_state'], full['links'], kept['effective_project_ids']), ('in_progress', 'accepted', [], [garden]))
            self.assertTrue(full['source_deleted'])
            self.assertEqual(full['evidence'], [], 'the words of a deleted meeting go with it')
            self.assertIn('Half is done', json.dumps(full['history'], ensure_ascii=False))
            self.assertEqual(service.items.items[waits]['depends_on'], [kept['id']])
            self.assertEqual(self.item('Use clay pots', service)['status'], 'accepted')
            self.assertIsNone(self.item('Paint the fence', service)); self.assertIsNone(self.item('Move the shed', service))
            self.assertEqual(check(service)['problems'], 0)
        # A backup keeps the work that has no meeting any more.
        self.change('Water the beds', workflow_state='done')
        other = self.library('two'); other.restore_backup(s.create_backup()['created']['name'])
        self.assertEqual(self.item('Water the beds', other)['workflow_state'], 'done')
        self.assertEqual(check(other)['problems'], 0)

    def test_a_task_of_two_meetings_stays_with_the_other_one(self):
        first = self.meeting('Water the beds'); self.change('Water the beds', acceptance_state='accepted')
        second = self.meeting()
        item = self.service.items.items[self.item('Water the beds')['id']]
        item['links'].append(dict(copy.deepcopy(item['links'][0]), meeting_id=second, manual_task=True)); self.service.items.save()
        self.service.delete(first)
        kept = self.service.items.items[item['id']]
        self.assertEqual([link['meeting_id'] for link in kept['links']], [second]); self.assertNotIn('source_deleted', kept)

    def test_a_failed_delete_is_gone_from_the_memory_and_the_notes(self):
        s = self.service
        key = self.meeting('Water the beds'); self.change('Water the beds', acceptance_state='accepted'); other = self.task('Pick the roses')
        item, notes = self.item('Water the beds'), s.library.directory(key) / 'minutes.json'
        saved = notes.read_bytes()
        for target in ('app.work_items.WorkItemStore._save', 'meeting_assistant.save_minutes'):
            with self.subTest(target=target), patch(target, side_effect=OSError('disk full')):
                with self.assertRaises(OSError):
                    s.delete_item(item['id'], 'Water the beds')
            self.assertEqual(notes.read_bytes(), saved)
            self.assertIn(item['id'], s.items.items)
        current = self.item('Pick the roses')
        s.update_item(other, 'Pick the roses', dict(priority='high'), current['revision'])
        self.assertIn(item['id'], self.library().items.items, 'a later change does not write the failed delete')

    def test_when_the_disk_cannot_answer_the_next_save_waits_for_it(self):
        s = self.service
        first, second = self.task('One'), self.task('Two')
        with patch.object(s.items.store, 'save', side_effect=OSError), patch.object(s.items.store, 'load', side_effect=OSError):
            s.items.update(first, dict(priority='high'))
            with self.assertRaises(OSError):
                s.items.save()
        s.items.update(second, dict(priority='low'))
        with self.assertRaises(WorkItemConflict):
            s.items.save()
        self.assertEqual([s.items.items[k]['priority'] for k in (first, second)], ['normal', 'normal'])
        s.items.update(second, dict(priority='low')); s.items.save()
        self.assertEqual([self.library().items.items[k]['priority'] for k in (first, second)], ['normal', 'low'])

    def test_undo_of_an_inherited_project_brings_the_milestone_back(self):
        s = self.service
        garden, pond = s.create_project('Garden')['id'], s.create_project('Pond')['id']
        stone = s.change_milestone(dict(project_id=garden, action='add', name='Spring'))['id']
        self.meeting('Water the beds', project=garden)
        self.change('Water the beds', acceptance_state='accepted'); self.change('Water the beds', milestone_id=stone)
        self.change('Water the beds', project_ids=[pond], milestone_id=None)
        self.change('Water the beds', project_ids=None, milestone_id=stone)
        item = self.item('Water the beds')
        self.assertEqual((item['effective_project_ids'], item['milestone_id'], check(s)['problems']), ([garden], stone, 0))


if __name__ == '__main__':
    unittest.main()
