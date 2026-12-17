"""Information stays correct when it moves between features (2026-12-17): notes, comparison, restore and old weeks."""
import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import daily, daily_projects as dp, notes
from app.data_check import check
from app.meeting_changes import _line, rows_of
from app.service import MeetingService
from app.storage import atomic_json
from app.conversations import transcript_revision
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



class LineProjectTests(unittest.TestCase):
    """A saved project follows its own line or topic into new notes, and never another one of the same moment."""
    def said(self, text, topic, person='Ana', stamp='00:01:00'):
        return dict(text=text, topic=topic, person=person, evidence_timestamp=stamp)

    def again(self, old, new, choose):
        """choose: {text or topic: project} in the old notes; returns {text: project} in the new ones."""
        saved, before = [], dp.units(minutes(updates=old), [])
        for unit in before:
            if unit['topic'] in choose:
                saved.append(dict(id=unit['id'], topic=unit['topic'], stamps=unit['stamps'], texts=[r['text'] for r in unit['rows']], project_id=choose[unit['topic']]))
            for row in unit['rows']:
                if row['text'] in choose:
                    saved.append(dict(id='line:' + row['key'], of=unit['topic'], person=row['person'], text=row['text'], stamps=[row['timestamp']], own=bool(unit['topic']), project_id=choose[row['text']]))
        rows = dp.units(minutes(updates=new), [])
        dp.resolve(rows, saved, {'A', 'B'}, {u['id'] for u in before if u['topic']})
        return {r['text']: r['project_id'] for u in rows for r in u['rows']}

    def test_a_changed_line_takes_its_project_and_leaves_the_other_topic_alone(self):
        pods, other, backup = self.said('Check pods', 'AWS'), self.said('Read the bill', 'AWS', stamp='00:03:00'), self.said('Backup ERP', 'SAP', 'Ben')
        for changed in ('Check all pods', 'Nodes look fine'):
            got = self.again([pods, other, backup], [self.said(changed, 'AWS'), other, backup], {'Check pods': 'B', 'SAP': 'A'})
            self.assertEqual((got['Backup ERP'], got['Read the bill']), ('A', None))
        self.assertEqual(self.again([pods, other, backup], [self.said('Check all pods', 'AWS'), other, backup], {'Check pods': 'B', 'SAP': 'A'})['Check all pods'], 'B')

    def test_one_choice_goes_to_one_line_and_a_doubtful_one_to_none(self):
        old = [self.said('Check the pods', 'AWS'), self.said('Read the bill', 'AWS', stamp='00:03:00')]
        rewritten = [self.said('Check the pods now', 'AWS'), self.said('now check the pods', 'AWS')]
        got = self.again(old, rewritten, {'Check the pods': 'B'})
        self.assertLessEqual(list(got.values()).count('B'), 1)
        loose = [self.said('Buy the seeds', None), self.said('Sell the old pump', None)]
        self.assertEqual(self.again(loose, [self.said('Buy the new seeds', None), self.said('Sell the old pump today', None)], {'Buy the seeds': 'A', 'Sell the old pump': 'B'}),
                         {'Buy the new seeds': 'A', 'Sell the old pump today': 'B'})
        self.assertEqual(self.again(loose, [self.said('Buy the new seeds', None), self.said('Sell the old pump today', None)], {'Buy the seeds': 'A'})['Sell the old pump today'], None)

    def test_a_renamed_topic_takes_the_choice_and_its_old_neighbour_does_not(self):
        pump, bill = self.said('The pump is fixed', 'Pump'), self.said('The bill is paid', 'Bill')
        got = self.again([pump, bill], [self.said('The pump is fixed', 'Water'), bill], {'Pump': 'A'})
        self.assertEqual(got, {'The pump is fixed': 'A', 'The bill is paid': None})
        self.assertIsNone(self.again([pump, bill], [bill], {'Pump': 'A'})['The bill is paid'])
        got = self.again([pump], [self.said('The pump is fixed', 'Water'), self.said('Lunch is at noon', 'Break')], {'Pump': 'A'})
        self.assertEqual(got, {'The pump is fixed': 'A', 'Lunch is at noon': None})


class DuplicateTests(unittest.TestCase):
    def test_the_daily_review_keeps_the_same_words_of_two_people_and_the_old_key(self):
        said = lambda person, topic: dict(text='Deployment done', person=person, topic=topic, evidence_timestamp='00:01:00')
        before = daily.review_rows(minutes(updates=[said('Alice', 'AWS')]), [])
        rows = daily.review_rows(minutes(updates=[said('Alice', 'AWS'), said('Bob', 'SAP'), said('alice', 'aws'), said('Bob', 'SAP')]), [])
        self.assertEqual([(r['person'], r['topic'], r['index']) for r in rows], [('Alice', 'AWS', 0), ('Bob', 'SAP', 1)])
        self.assertEqual(rows[0]['key'], before[0]['key'], 'a saved review of the first line stays')
        self.assertEqual({u['topic'] for u in dp.units(minutes(updates=[said('Alice', 'AWS'), said('Bob', 'SAP')]), [])}, {'AWS', 'SAP'})

    def test_compare_keeps_a_second_deadline(self):
        task = lambda due, stamp: dict(task='Test', owner='Jane', deadline=None, due_date=due, evidence_timestamp=stamp)
        rows = rows_of(minutes(tasks=[task('2026-12-19', '00:01:00'), task('2026-12-21', '00:05:00'), task('2026-12-21', '00:06:00')]), 'daily', 'C')
        self.assertEqual([(r['due'], r['timestamp']) for r in rows], [('2026-12-19', '00:01:00'), ('2026-12-21', '00:05:00')])


class DeletedProjectTests(unittest.TestCase):
    def test_nothing_points_to_a_deleted_project(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); root = Path(temporary.name)
        def library():
            s = MeetingService(root / 'l', PROJECT, google=FakeGoogle(), backup_dir=root / 'b'); self.addCleanup(s.close); return s
        s = library()
        gone, kept = (s.create_project(n)['id'] for n in ('Gone', 'Kept'))
        stone = s.change_milestone(dict(project_id=gone, action='add', name='Pilot'))['id']
        one, both, safe = (s.create_task(dict(text=t, project_id=p, request_id=c * 32, **({'milestone_id': stone} if p == gone else {})))['id'] for t, p, c in (('One', gone, 'a'), ('Both', gone, 'b'), ('Safe', kept, 'c')))
        s.items.update(both, dict(project_ids=[gone, kept])); s.items.save()
        meeting = s.library.create('Round', 'in_person', {})['id']; directory = s.library.directory(meeting)
        s.library.update(meeting, status='ready', project_id=gone, meeting_type='daily')
        words = [dict(start=0, end=5, speaker='Ana', text='The pump is fixed.')]
        atomic_json(directory / 'transcript.json', words)
        saved = [s.conversations.attach(dict(provider='excerpt', meeting_id=meeting, transcript_revision=transcript_revision(words), first=0, last=0, project_ids=ids))['id'] for ids in ([gone, kept],)]
        atomic_json(directory / 'daily-projects.json', dict(version=1, topics=['topic:a', 'topic:b'], choices=[dict(id='topic:a', topic='a', stamps=[], project_id=gone), dict(id='topic:b', topic='b', stamps=[], project_id=kept)]))
        self.assertEqual(check(s)['problems'], 0)
        s.change_scope('projects', gone, 'delete')
        for service in (s, library()):
            items = service.items.items
            self.assertEqual([(items[k]['project_ids'], items[k].get('milestone_id')) for k in (one, both, safe)], [([], None), ([kept], None), ([kept], None)])
            self.assertEqual(check(service)['groups'], [])
        self.assertEqual(s.items.items[one]['history'][-1]['changes'], dict(project_ids=[[gone], []], milestone_id=[stone, None]))
        self.assertEqual([s.items.data['conversation_links'][k]['project_ids'] for k in saved], [[kept]])
        self.assertEqual([c['id'] for c in dp.choices(directory)], ['topic:b'])


class DamagedFileTests(unittest.TestCase):
    def test_a_damaged_meeting_is_reported_and_the_others_are_checked(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); root = Path(temporary.name)
        s = MeetingService(root / 'l', PROJECT, google=FakeGoogle(), backup_dir=root / 'b'); self.addCleanup(s.close)
        good, late = dict(start=0, end=10, text='x'), minutes(summary=[paragraph('x', '00:09:00')])
        cases = {'A': ([dict(good, end='10')], late), 'B': ([good, 'text', dict(good, end=None)], late), 'C': ('text', late), 'D': ([good], ['x']), 'E': ([good], late)}
        for title, (transcript, saved) in cases.items():
            key = s.library.create(title, 'in_person', {})['id']; s.library.update(key, status='ready')
            atomic_json(s.library.directory(key) / 'transcript.json', transcript); atomic_json(s.library.directory(key) / 'minutes.json', saved)
        groups = {g['kind']: sorted(r['subject'] for r in g['rows']) for g in check(s)['groups']}
        self.assertEqual(groups, dict(evidence=['B', 'E'], file=['A', 'B', 'C', 'D']))
        with patch('app.data_check.daily_projects.choices', side_effect=TypeError):
            self.assertEqual(sum('cannot be checked' in r['text'] for g in check(s)['groups'] for r in g['rows']), 5)

    def test_a_circle_of_tasks_is_found(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup); root = Path(temporary.name)
        s = MeetingService(root / 'l', PROJECT, google=FakeGoogle(), backup_dir=root / 'b'); self.addCleanup(s.close)
        a, b, c = (s.create_task(dict(text=t, request_id=t * 32))['id'] for t in 'abc')
        s.items.items[a]['depends_on'], s.items.items[b]['depends_on'], s.items.items[c]['depends_on'] = [b], [a], [a]
        self.assertEqual([r['subject'] for g in check(s)['groups'] for r in g['rows']], ['a', 'b'])


if __name__ == '__main__':
    unittest.main()
