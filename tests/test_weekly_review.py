"""The weekly review: the facts of a week by code and the saved priorities (2026-12-15)."""
import datetime as dt
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.weekly_review import facts, monday, WeeklyReviews
from app.work_items import WorkItemConflict
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
START, TODAY = '2026-12-07', '2026-12-15'


def task(id, history=(), **fields):
    return dict(dict(id=id, kind='task', text='Task ' + id, status='open', workflow_state='todo', acceptance_state='accepted',
                     created='2026-11-01T09:00:00+02:00', history=list(history)), **fields)


def done_on(day):
    return dict(event='changed', at=day + 'T10:00:00+02:00', changes=dict(workflow_state=['in_progress', 'done']))


class WeeklyFactsTests(unittest.TestCase):
    def test_each_section_reads_the_week(self):
        items = [task('done', [done_on('2026-12-09')], workflow_state='done', status='done'),
                 task('done-before', [done_on('2026-12-01')], workflow_state='done', status='done'),
                 task('reopened', [done_on('2026-12-09')]),
                 task('new', created='2026-12-08T08:00:00+02:00'),
                 task('moved', [dict(event='changed', at='2026-12-10T10:00:00+02:00', changes=dict(due_date=['2026-12-11', '2026-12-18']))], due_date='2026-12-18'),
                 task('earlier', [dict(event='changed', at='2026-12-10T10:00:00+02:00', changes=dict(due_date=['2026-12-18', '2026-12-11']))], due_date='2026-12-11'),
                 task('late', due_date='2026-12-12'), task('due-on-sunday', due_date='2026-12-13'),
                 task('blocked', workflow_state='blocked'), task('review', workflow_state='review'),
                 task('next', due_date='2026-12-17'), task('far', due_date='2026-12-30'),
                 task('proposed', created='2026-12-08T08:00:00+02:00', acceptance_state='proposed'),
                 dict(task('decision', created='2026-12-11T08:00:00+02:00'), kind='decision', status='accepted')]
        meetings = [dict(id='m1', title='Planning', started_at='2026-12-08T10:00:00+02:00'), dict(id='m2', title='Old', started_at='2026-12-01T10:00:00+02:00')]
        milestones = [dict(id='x', name='Pilot', state='at_risk', reasons=['1 blocked'], target_date='2026-12-20', project_name='Atlas'),
                      dict(id='y', name='Done', state='on_track', reasons=[], target_date=None)]
        result = facts(items, meetings, milestones, lambda i: 'Maria' if i['id'] == 'late' else '', START, TODAY)
        ids = {k: [r['id'] for r in v] for k, v in result['sections'].items()}
        self.assertEqual((result['end'], result['as_of'], result['next_end']), ('2026-12-13', '2026-12-13', '2026-12-20'))
        self.assertEqual(ids['done'], ['done'])
        self.assertEqual(ids['new'], ['new'])
        self.assertEqual(ids['decisions'], ['decision'])
        self.assertEqual(ids['moved'], ['moved'])
        self.assertEqual(result['sections']['moved'][0]['detail'], '11.12.2026 → 18.12.2026')
        self.assertEqual(ids['late'], ['earlier', 'late'])
        self.assertEqual(result['sections']['late'][1]['owner'], 'Maria')
        self.assertEqual(ids['blocked'], ['blocked'])
        self.assertEqual(ids['review'], ['review'])
        self.assertEqual(ids['upcoming'], ['next', 'moved'])
        self.assertEqual(ids['milestones'], ['x'])
        self.assertEqual(ids['meetings'], ['m1'])
        self.assertEqual(result['counts']['done'], 1)

    def test_start_dates_show_work_not_started_and_work_starting_next_week(self):
        items = [task('missed', start_date='2026-12-10'), task('begun', start_date='2026-12-10', workflow_state='in_progress'),
                 task('sunday', start_date='2026-12-13'), task('soon', start_date='2026-12-16'), task('far', start_date='2026-12-28')]
        result = facts(items, [], [], lambda i: '', START, TODAY)
        ids = {k: [r['id'] for r in v] for k, v in result['sections'].items()}
        self.assertEqual((ids['unstarted'], ids['starting']), (['missed'], ['soon']))
        self.assertEqual((result['sections']['unstarted'][0]['detail'], result['sections']['starting'][0]['date']), ('Planned start', '2026-12-16'))

    def test_projects_that_ended_in_the_week_are_listed(self):
        projects = [dict(id='p1', name='Pond', lifecycle='completed', lifecycle_at='2026-12-09'), dict(id='p2', name='Shed', lifecycle='cancelled', lifecycle_at='2026-12-07'),
                    dict(id='p3', name='Roof', lifecycle='completed', lifecycle_at='2026-12-01'), dict(id='p4', name='Gate', lifecycle='on_hold', lifecycle_at='2026-12-08'),
                    dict(id='p5', name='Path')]
        rows = facts([], [], [], lambda i: '', START, TODAY, projects=projects)['sections']['ended']
        self.assertEqual([(r['text'], r['detail'], r['date']) for r in rows], [('Shed', 'Cancelled', '2026-12-07'), ('Pond', 'Completed', '2026-12-09')])

    def test_the_current_week_reads_the_state_as_of_today(self):
        result = facts([task('late', due_date='2026-12-15'), task('yesterday', due_date='2026-12-14')], [], [], lambda i: '', '2026-12-14', TODAY)
        self.assertEqual((result['as_of'], [r['id'] for r in result['sections']['late']]), (TODAY, ['yesterday']))

    def test_monday(self):
        self.assertEqual((monday('2026-12-13'), monday('2026-12-14'), monday('2026-12-20')), ('2026-12-07', '2026-12-14', '2026-12-14'))


class WeeklyStoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'weekly-reviews.json'

    def test_save_reload_and_a_stale_revision(self):
        store = WeeklyReviews(self.path)
        saved = store.save('2026-12-14', ['  Close   the pilot ', '', 'Hire'], ' Note ', 0)
        self.assertEqual((saved['priorities'], saved['note'], saved['revision']), (['Close the pilot', 'Hire'], 'Note', 1))
        self.assertEqual(WeeklyReviews(self.path).get('2026-12-14')['priorities'], ['Close the pilot', 'Hire'])
        with self.assertRaises(WorkItemConflict):
            store.save('2026-12-14', [], '', 0)
        for week, priorities, message in (('2026-12-15', [], 'Monday'), ('2026-12-14', ['a', 'b', 'c', 'd'], 'at most 3'), ('2026-12-14', ['x' * 201], '200')):
            with self.subTest(message=message), self.assertRaisesRegex(ValueError, message):
                store.save(week, priorities, '', 1)

    def test_a_damaged_file_is_read_only(self):
        self.path.write_text('{"2026-12-15": {}}')
        store = WeeklyReviews(self.path)
        self.assertTrue(store.error)
        with self.assertRaises(ValueError):
            store.save('2026-12-14', [], '', 0)


class WeeklyServiceTests(unittest.TestCase):
    def test_the_service_reads_this_week_and_refuses_a_future_week(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        s = MeetingService(Path(tmp.name) / 'library', PROJECT, google=FakeGoogle(), backup_dir=Path(tmp.name) / 'backups'); self.addCleanup(s.close)
        t = s.create_task(dict(request_id='a' * 32, text='Ship'))
        s.update_item(t['id'], t['text'], dict(workflow_state='done'), t['revision'])
        result = s.weekly_review()
        this = monday(dt.date.today().isoformat())
        self.assertEqual((result['week'], result['this_week'], result['review']['revision']), (this, this, 0))
        self.assertEqual([r['text'] for r in result['sections']['done']], ['Ship'])
        self.assertEqual([r['text'] for r in result['sections']['new']], ['Ship'])
        future = (dt.date.fromisoformat(this) + dt.timedelta(days=7)).isoformat()
        with self.assertRaisesRegex(ValueError, 'this week or an earlier one'):
            s.weekly_review(future)
        saved = s.save_weekly_review(dict(week=this, priorities=['Pilot'], note='', revision=0))['review']
        self.assertEqual(s.weekly_review(this)['review']['priorities'], ['Pilot'])
        self.assertEqual(saved['revision'], 1)
        self.assertTrue((Path(tmp.name) / 'library' / 'weekly-reviews.json').is_file())


    def test_a_backup_brings_the_weekly_reviews_to_an_empty_library_only(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        s = MeetingService(root / 'library', PROJECT, backup_dir=root / 'backups'); self.addCleanup(s.close)
        meeting = s.library.create('Weekly', 'in_person', {}); s.library.update(meeting['id'], status='ready')
        s.save_weekly_review(dict(week='2026-12-07', priorities=['Pilot'], note='', revision=0))
        name = s.create_backup()['created']['name']
        empty = MeetingService(root / 'empty', PROJECT, backup_dir=root / 'backups'); self.addCleanup(empty.close)
        empty.restore_backup(name)
        self.assertEqual(empty.weekly_reviews.get('2026-12-07')['priorities'], ['Pilot'])
        # The restored file can be saved again.
        empty.save_weekly_review(dict(week='2026-12-07', priorities=['Pilot', 'Hire'], note='', revision=1))
        own = MeetingService(root / 'own', PROJECT, backup_dir=root / 'backups'); self.addCleanup(own.close)
        own.save_weekly_review(dict(week='2026-12-07', priorities=['Mine'], note='', revision=0))
        own.restore_backup(name)
        self.assertEqual(own.weekly_reviews.get('2026-12-07')['priorities'], ['Mine'])


if __name__ == '__main__':
    unittest.main()
