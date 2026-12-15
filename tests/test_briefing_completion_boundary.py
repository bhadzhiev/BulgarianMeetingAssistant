import datetime as dt
import unittest
from app.briefing import build

class CompletionBoundaryTests(unittest.TestCase):
    def test_missing_completion_date_is_not_recent_completion(self):
        meeting = dict(id='a', title='Review', created='2026-01-01', meeting_type='sprint_review')
        item = dict(id='x', kind='task', status='done', text='Old task', links=[dict(meeting_id='a')], history=[])
        result = build([meeting], {}, [item], {}, dt.date(2026, 2, 1), 'Review', 'sprint_review')
        self.assertEqual(result['done'], [])
        self.assertEqual(result['done_unknown'][0]['text'], 'Old task')
        self.assertTrue(any(row['title'].startswith('Completed, date unknown: Old task') for row in result['agenda']))
        self.assertFalse(any(row['title'].startswith('Show: Old task') for row in result['agenda']))
    def test_no_anchor_cannot_prove_completion_since_last_review(self):
        meeting = dict(id='a', title='Daily', created='2026-01-01', meeting_type='daily')
        item = dict(id='x', kind='task', status='done', text='Done', links=[dict(meeting_id='a')], history=[dict(at='2026-01-02', changes={'status':['open','done']})])
        result = build([meeting], {}, [item], {}, dt.date(2026, 2, 1), 'Review', 'sprint_review')
        self.assertEqual(result['done'], [])


class StartDateTests(unittest.TestCase):
    """Prepare me and the planned start (2026-12-15): a missed start, a start today, and the open task list."""

    def test_the_agenda_names_missed_starts_and_starts_today(self):
        meeting = dict(id='a', title='Daily', created='2026-12-01', meeting_type='daily')
        task = lambda key, **fields: dict(dict(id=key, kind='task', status='open', text='Task ' + key, owner='Maria',
                                               links=[dict(meeting_id='a')], history=[]), **fields)
        registry = [task('missed', start_date='2026-12-10'), task('today', start_date='2026-12-15'),
                    task('begun', start_date='2026-12-10', workflow_state='in_progress'),
                    task('late', start_date='2026-12-10', due_date='2026-12-12'), task('later', start_date='2026-12-20')]
        result = build([meeting], {}, registry, {}, dt.date(2026, 12, 15), 'Daily', 'daily')
        titles = [row['title'] for row in result['agenda']]
        self.assertIn('Not started on time (planned 2026-12-10): Task missed (Maria)', titles)
        self.assertIn('Starts today: Task today (Maria)', titles)
        self.assertFalse(any('Task begun' in t or 'Task later' in t for t in titles if t.startswith(('Not started', 'Starts today'))))
        self.assertFalse(any(t.startswith('Not started on time') and 'Task late' in t for t in titles), 'overdue says more')
        self.assertIn('- [ ] Task later · Maria · starts 2026-12-20', result['markdown'])
        self.assertTrue(next(t for t in result['tasks'] if t['item_id'] == 'missed')['not_started'])
