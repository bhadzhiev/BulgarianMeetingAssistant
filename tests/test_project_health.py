"""Project risks and health: the saved risks and the health with its reasons by code (2026-12-15)."""
from pathlib import Path
import tempfile
import unittest

from app.project_health import health, validate
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]
TODAY = '2026-12-15'


def task(id, **fields):
    return dict(dict(id=id, kind='task', status='open', workflow_state='todo', acceptance_state='accepted'), **fields)


def risk(impact='high', open=True):
    return dict(id='a' * 12, text='Vendor delay', impact=impact, mitigation='', open=open, created='2026-12-01')


class HealthTests(unittest.TestCase):
    def state(self, project=None, tasks=(), milestones=(), schedule=None):
        result = health(project or {}, list(tasks), list(milestones), schedule or dict(state='none'), TODAY)
        return result['state'], result['reasons']

    def test_each_state_names_its_reasons(self):
        self.assertEqual(self.state(), ('no_plan', ['No open tasks, dates, milestones or risks yet']))
        self.assertEqual(self.state(tasks=[task('a', due_date='2026-12-20')]), ('on_track', ['1 open task, none past due or blocked']))
        self.assertEqual(self.state(dict(risks=[risk('low')]), [task('a', due_date='2026-12-20')]),
                         ('on_track', ['1 open task, none past due or blocked', '1 open risk with low or medium impact']))
        self.assertEqual(self.state(dict(risks=[risk('high', open=False)]), [task('a', due_date='2026-12-20')])[0], 'on_track')
        self.assertEqual(self.state(dict(risks=[risk()]), [task('a', due_date='2026-12-10'), task('b', workflow_state='blocked')],
                                    [dict(name='Pilot', state='at_risk')], dict(state='at_risk')),
                         ('attention', ['Work is due after the target date', 'The milestone Pilot is at risk', '1 open high-impact risk',
                                        '1 open task is past due', '1 task is blocked']))
        self.assertEqual(self.state(tasks=[task('a', due_date='2026-12-10')], milestones=[dict(name='Pilot', state='late')], schedule=dict(state='late')),
                         ('off_track', ['The target date passed with open tasks', 'The milestone Pilot is late', '1 open task is past due']))
        self.assertEqual(self.state(dict(target_date='2027-01-01'))[0], 'on_track')

    def test_a_missed_planned_start_needs_attention(self):
        # 2026-12-15: the schedule notes and the health agree. A started task or a later start does not count.
        self.assertEqual(self.state(tasks=[task('a', start_date='2026-12-10', due_date='2026-12-30')]),
                         ('attention', ['1 task not started on time']))
        self.assertEqual(self.state(tasks=[task('a', start_date='2026-12-10'), task('b', start_date='2026-12-01')])[1], ['2 tasks not started on time'])
        for fields in (dict(start_date='2026-12-10', workflow_state='in_progress'), dict(start_date='2026-12-15'), dict(start_date='2026-12-20')):
            with self.subTest(fields=fields):
                self.assertEqual(self.state(tasks=[task('a', due_date='2026-12-30', **fields)])[0], 'on_track')

    def test_open_work_without_any_date_is_not_enough_dates(self):
        self.assertEqual(self.state(tasks=[task('a'), task('b')]),
                         ('no_dates', ['2 open tasks without a due date', 'Set a target date, a milestone date or due dates to measure progress']))
        self.assertEqual(self.state(dict(target_date='2027-01-31'), [task('a')])[0], 'on_track')
        self.assertEqual(self.state(tasks=[task('a')], milestones=[dict(name='Pilot', state='on_track', target_date='2027-01-10')])[0], 'on_track')
        self.assertEqual(self.state(tasks=[task('a')], milestones=[dict(name='Old', state='reached', target_date='2026-12-01')])[0], 'no_dates')
        self.assertEqual(self.state(tasks=[task('a', due_date='2026-12-30'), task('b')])[0], 'on_track')
        self.assertEqual(self.state(dict(risks=[risk('high')]), [task('a')])[0], 'attention')

    def test_a_damaged_risk_list_is_refused(self):
        for bad in ('x', [dict(risk(), impact='huge')], [dict(risk(), open='yes')], [risk(), risk()], [dict(risk(), text='')]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                validate(bad)


class RiskServiceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)
        self.s = MeetingService(self.root / 'library', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(self.s.close)
        self.project = self.s.create_project('Platform')['id']

    def risk(self, action, **body):
        return self.s.change_risk(dict(project_id=self.project, action=action, **body))['id']

    def card(self):
        return next(p for p in self.s.project_workspace(self.project)['projects'] if p['id'] == self.project)

    def test_add_edit_close_reopen_delete_and_the_card_health(self):
        rid = self.risk('add', text=' Vendor delay ', impact='high', mitigation='Second vendor')
        for body, message in ((dict(text='', impact='low'), 'Enter the risk'), (dict(text='X', impact='huge'), 'Choose the impact')):
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, message):
                self.risk('add', **body)
        self.assertEqual((self.card()['health']['state'], self.card()['risks'][0]['text']), ('attention', 'Vendor delay'))
        self.risk('edit', id=rid, text='Vendor delay', impact='low', mitigation='')
        self.assertEqual(self.card()['health']['state'], 'on_track')
        self.risk('close', id=rid)
        self.assertFalse(self.card()['risks'][0]['open'])
        self.risk('reopen', id=rid)
        self.risk('delete', id=rid)
        self.assertEqual(self.card()['risks'], [])
        with self.assertRaisesRegex(ValueError, 'no longer exists'):
            self.risk('close', id=rid)

    def test_a_restore_keeps_the_risks(self):
        rid = self.risk('add', text='Vendor delay', impact='medium')
        data = dict(projects=[dict(self.s.projects.get('projects', self.project))], series=[])
        other = MeetingService(self.root / 'other', PROJECT, google=FakeGoogle(), backup_dir=self.root / 'backups'); self.addCleanup(other.close)
        other.projects.merge(data)
        restored = next(p for p in other.projects.data['projects'] if p['name'] == 'Platform')
        self.assertEqual([r['id'] for r in restored['risks']], [rid])


if __name__ == '__main__':
    unittest.main()
