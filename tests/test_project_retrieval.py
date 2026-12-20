"""Names and project scopes in retrieval (2026-12-20, Ask Atlanta PR 2)."""
from pathlib import Path
import tempfile
import unittest

from app import daily_projects as dp, retrieval
from app.service import MeetingService
from app.storage import atomic_json
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


class NameTests(unittest.TestCase):
    def test_a_name_brings_its_registered_other_names(self):
        groups = retrieval.name_groups([dict(name='LINKIN Infrastructure', short_code='LIFT', other_names=['Лифт'])],
                                       [dict(term='SuccessFactors', aliases=['Съксес Факторс']), dict(term='Alone', aliases=[])])
        self.assertEqual(groups, [['LINKIN Infrastructure', 'LIFT', 'Лифт'], ['SuccessFactors', 'Съксес Факторс']])
        query, added = retrieval.expand('Какво за лифт и SAP?', groups)
        self.assertEqual(added, ['LINKIN Infrastructure', 'LIFT'])
        self.assertIn('"LIFT"', query)
        self.assertEqual(retrieval.expand('Нищо общо', groups), ('Нищо общо', []))
        self.assertEqual(retrieval.expand('LIFTED weights', groups)[1], [], 'only whole names count')


class ScopeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); root = Path(tmp.name)
        self.s = MeetingService(root / 'library', PROJECT, google=FakeGoogle(), backup_dir=root / 'backups'); self.addCleanup(self.s.close)
        self.lift = self.s.create_project('Lift', profile=dict(short_code='LFT', other_names=['Лифт']))['id']
        self.team = self.s.create_project('Team')['id']
        self.own = self.meeting('Lift weekly', self.lift, ['The pump schedule for the garden.'])
        self.daily = self.meeting('Team daily', self.team, ['Garden pump repair is late.', 'Labels print slowly.'])
        self.loose = self.meeting('Corridor', None, ['Лифт needs the garden pump data.'])

    def meeting(self, title, project, lines):
        key = self.s.library.create(title, 'audio', self.s.settings)['id']
        self.s.library.update(key, status='ready', project_id=project)
        atomic_json(self.s.library.directory(key) / 'transcript.json', [dict(start=i * 10, end=i * 10 + 8, speaker='Ana', text=t) for i, t in enumerate(lines)])
        self.s.edit(key, dict(minutes_revision=self.s._minutes_revision(self.s.library.directory(key)),
                              minutes=dict(summary=[dict(text=t, evidence_timestamp=None) for t in lines], tasks=[], decisions=[], open_questions=[])))
        return key

    def found(self, query, related=False):
        return {(r['meeting_id'], r.get('scope')) for r in self.s.find(query, project=self.lift, related=related)}

    def test_assigned_scope_has_the_own_meetings_and_only_confirmed_parts_of_others(self):
        meetings = {m for m, _ in self.found('garden pump')}
        self.assertEqual(meetings, {self.own})
        d = self.s.detail(self.daily)
        dp.save_notes(self.s, self.daily, dict(revision=d['minutes_revision'], projects_revision=d['note_projects_revision'], choices=[dict(field='summary', index=0, project_ids=[self.lift])]))
        found = self.found('garden pump')
        self.assertIn((self.daily, 'confirmed'), found, 'a notes line put into the project')
        self.assertNotIn(self.loose, {m for m, _ in found})
        labels = {r['text'] for r in self.s.find('labels', project=self.lift)}
        self.assertEqual(labels, set(), 'another line of the same meeting stays out')

    def test_related_discussions_come_only_on_request_and_are_marked(self):
        found = self.found('garden pump', related=True)
        self.assertIn((self.loose, 'related'), found, 'a meeting without the project that names it')
        self.assertTrue(all(scope in ('assigned', 'confirmed', 'related') for _, scope in found))

    def test_a_project_task_counts_in_any_meeting(self):
        task = self.s.create_task(dict(text='Order the garden pump', request_id='a' * 32, project_id=self.lift, meeting_id=self.daily))
        found = {(r.get('item_id'), r.get('scope')) for r in self.s.find('order garden pump', project=self.lift)}
        self.assertIn((task['id'], 'assigned'), found)

    def test_ask_reports_the_other_names(self):
        result = self.s.ask('LFT pump', project='', ai=False)
        self.assertEqual(result['also_searched'], ['Lift', 'Лифт'])


if __name__ == '__main__':
    unittest.main()
