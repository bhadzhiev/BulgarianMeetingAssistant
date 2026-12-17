"""Information stays correct when it moves between features (2026-12-17): notes, comparison, restore and old weeks."""
import copy
import tempfile
import unittest
from pathlib import Path

from app import notes
from app.meeting_changes import _line, rows_of
from app.service import MeetingService
from app.weekly_review import facts
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


def minutes(**fields):
    return dict(dict(summary=[], decisions=[], tasks=[], open_questions=[]), **fields)


def paragraph(text, stamp='00:00:01', more=None, review='verified'):
    return dict(dict(text=text, evidence_timestamp=stamp, review=review), **({} if more is None else dict(evidence_timestamps=more)))


class EvidenceTests(unittest.TestCase):
    def accept(self, old, new):
        found = notes.changes(old, new)
        return found, notes.apply(copy.deepcopy(old), new, {c['id'] for c in found})

    def test_new_words_take_their_own_further_moments(self):
        old = minutes(summary=[paragraph('Pilot planned', more=['00:00:03'])])
        for more, expected in ((['00:00:12'], ['00:00:12']), (None, None)):
            _, saved = self.accept(old, minutes(summary=[paragraph('Pilot planned tomorrow', more=more, review='ai')]))
            self.assertEqual((saved['summary'][0]['text'], saved['summary'][0].get('evidence_timestamps'), saved['summary'][0]['review']), ('Pilot planned tomorrow', expected, 'ai'))

    def test_other_further_moments_alone_are_a_change_to_review(self):
        old = minutes(summary=[paragraph('Pilot planned', more=['00:00:03'])])
        found, saved = self.accept(old, minutes(summary=[paragraph('Pilot planned', more=['00:00:12'], review='ai')]))
        self.assertEqual([c['kind'] for c in found], ['source'])
        self.assertEqual((saved['summary'][0]['evidence_timestamps'], saved['summary'][0]['review']), (['00:00:12'], 'ai'))
        for same in (['00:00:03'], None):
            self.assertEqual(notes.changes(old, minutes(summary=[paragraph('Pilot planned', more=same)])), [])

    def test_an_overview_with_the_same_words_changes_only_the_paragraph_with_another_proof(self):
        old = minutes(summary=[paragraph('One', more=['00:00:03']), paragraph('Two', '00:00:05')])
        found, saved = self.accept(old, minutes(summary=[paragraph('One', more=['00:00:09'], review='ai'), paragraph('Two', '00:00:05', review='ai')]))
        self.assertEqual([(c['kind'], c['current_index']) for c in found], [('source', 0)])
        self.assertEqual([p['review'] for p in saved['summary']], ['ai', 'verified'])
        # A rewritten overview: a paragraph that stayed keeps its check only with the same proof.
        _, saved = self.accept(old, minutes(summary=[paragraph('One', more=['00:00:09'], review='ai'), paragraph('Two', '00:00:05', review='ai'), paragraph('Three', review='ai')]))
        self.assertEqual([(p.get('evidence_timestamps'), p['review']) for p in saved['summary']], [(['00:00:09'], 'ai'), (None, 'verified'), (None, 'ai')])

    def test_a_discussion_point_with_another_moment_is_a_change_to_review(self):
        topic = lambda *points: minutes(discussion=[dict(topic='Garden', points=[dict(text=t, evidence_timestamp=s, review=r) for t, s, r in points])])
        old = topic(('Dig', '00:00:01', 'verified'), ('Plant', '00:00:02', 'verified'))
        found, saved = self.accept(old, topic(('Dig', '00:00:09', 'ai'), ('Plant', '00:00:02', 'ai')))
        self.assertEqual([c['kind'] for c in found], ['source'])
        self.assertEqual([(p['evidence_timestamp'], p['review']) for p in saved['discussion'][0]['points']], [('00:00:09', 'ai'), ('00:00:02', 'verified')])
        _, saved = self.accept(old, topic(('Dig', '00:00:01', 'ai'), ('Water', '00:00:02', 'ai')))
        self.assertEqual([(p['text'], p['review']) for p in saved['discussion'][0]['points']], [('Dig', 'verified'), ('Water', 'ai')])


class ComparisonTests(unittest.TestCase):
    def test_the_same_words_of_two_people_stay_two_statements_with_their_context(self):
        said = lambda person, topic, stamp='00:01:02': dict(text='Deployment done', person=person, topic=topic, evidence_timestamp=stamp)
        rows = rows_of(minutes(updates=[said('Alice', 'WEB'), said('Bob', 'SAP'), said('Alice', 'SAP'), said('alice', 'web', '00:05:00'), said(None, None), said(None, None, '00:09:00'), said(None, None)]), 'daily', 'C')
        self.assertEqual([(r['id'], r['person'], r['topic'], r['timestamp']) for r in rows],
                         [('C1', 'Alice', 'WEB', '00:01:02'), ('C2', 'Bob', 'SAP', '00:01:02'), ('C3', 'Alice', 'SAP', '00:01:02'), ('C4', None, None, '00:01:02'), ('C5', None, None, '00:09:00')])
        self.assertEqual(_line(rows[0]), 'C1 | updates | Deployment done | човек: Alice | тема: WEB')


class OldWeekTests(unittest.TestCase):
    def test_work_made_after_the_week_is_not_in_it(self):
        task = lambda key, created, **more: dict(dict(id=key, kind='task', text=key, status='open', workflow_state='blocked', created=created + 'T09:00:00+00:00', due_date='2026-12-01'), **more)
        tasks = [task('old', '2026-12-08'), task('later', '2026-12-16'), dict(task('undated', '2026-12-08'), created=None)]
        stones = [dict(id=k, name=k, state='late', reasons=[], created=day + 'T09:00:00+00:00') for k, day in (('m1', '2026-12-02'), ('m2', '2026-12-15'))]
        week = facts(tasks, [], stones, lambda i: '', '2026-12-07', '2026-12-17')['sections']
        self.assertEqual({r['id'] for r in week['blocked']}, {'old', 'undated'})
        self.assertEqual({r['id'] for r in week['late']}, {'old', 'undated'})
        self.assertEqual([r['id'] for r in week['milestones']], ['m1'])
        now = facts(tasks, [], stones, lambda i: '', '2026-12-14', '2026-12-17')['sections']
        self.assertEqual((len(now['blocked']), len(now['milestones'])), (3, 2))


class RestoreTests(unittest.TestCase):
    def library(self, name):
        s = MeetingService(self.root / name, PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(s.close); return s

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); self.root = Path(temporary.name)
        self.source = s = self.library('one')
        self.project = s.create_project('Platform')['id']
        self.pilot, self.spare = (s.change_milestone(dict(project_id=self.project, action='add', name=n))['id'] for n in ('Pilot', 'Spare'))
        self.task = s.create_task(dict(text='Test the pilot', project_id=self.project, milestone_id=self.pilot, request_id='a' * 32))['id']
        s.library.create('Any', 'in_person', {})
        self.archive = s.create_backup()['created']['name']

    def restore(self, *names):
        target = self.library('two'); self.local = target.create_project('platform')['id']
        for name in names:
            self.added = target.change_milestone(dict(project_id=self.local, action='add', name=name))['id']
        result = target.restore_backup(self.archive)
        project, stone = target.projects.milestone(target.items.items[self.task].get('milestone_id'))
        return target, result, project, stone

    def test_a_restored_task_brings_its_milestone_into_an_existing_project(self):
        target, result, project, stone = self.restore()
        self.assertEqual((project['id'], stone['name'], result['unlinked_milestones']), (self.local, 'Pilot', 0))
        self.assertEqual([m['name'] for m in project['milestones']], ['Pilot'], 'a milestone without a restored task does not come back')
        self.assertEqual(self.library('two').projects.milestone(stone['id'])[1]['name'], 'Pilot')

    def test_a_milestone_with_the_same_name_is_the_same_milestone(self):
        target, _, project, stone = self.restore('PILOT')
        self.assertEqual((stone['id'], len(project['milestones'])), (self.added, 1))


if __name__ == '__main__':
    unittest.main()
