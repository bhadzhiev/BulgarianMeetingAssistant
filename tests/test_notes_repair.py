import argparse
import unittest
from unittest.mock import patch

import meeting_assistant as ma


def segments():
    return [ma.TranscriptSegment(0, 4, 'We check the backups.', 'A'), ma.TranscriptSegment(5, 9, 'I will order cables.', 'B')]


def answer(**fields):
    base = dict(summary=[], decisions=[], tasks=[], open_questions=[], discussion=[], observations=[])
    base.update(fields)
    return base


class NotesRepairTests(unittest.TestCase):
    """One long text or one task without a moment does not stop all the notes (2026-12-02)."""

    def test_long_texts_are_cut_at_a_word_boundary_and_pass_the_check(self):
        notes = answer(discussion=[dict(topic='word ' * 80, points=[dict(text='p%d' % i, evidence_timestamp='00:00:00') for i in range(12)])],
                       decisions=[dict(text='Keep staging', evidence_timestamp='00:00:00', rationale='why ' * 700)])
        ma.repair_minutes(notes, segments())
        topic = notes['discussion'][0]
        self.assertLessEqual(len(topic['topic']), ma.TOPIC_LIMIT)
        self.assertFalse(topic['topic'].endswith(' '))
        self.assertEqual(len(topic['points']), ma.POINT_LIMIT)
        self.assertLessEqual(len(notes['decisions'][0]['rationale']), ma.EXPLANATION_LIMIT)
        ma.validate_minutes(notes, segments())

    def test_a_task_without_a_moment_in_the_recording_is_left_out(self):
        good = dict(task='Order cables', details=None, owner='B', deadline=None, due_date=None, evidence_timestamp='00:00:05', quote=None)
        notes = answer(tasks=[good, dict(good, task='Invented', evidence_timestamp='00:09:59'), dict(good, task='No moment', evidence_timestamp=None)])
        ma.repair_minutes(notes, segments())
        self.assertEqual([task['task'] for task in notes['tasks']], ['Order cables'])
        ma.validate_minutes(notes, segments())

    def test_counts_follow_the_prompt(self):
        item = lambda n: dict(text='s%d' % n, evidence_timestamp='00:00:00')
        notes = answer(summary=[item(n) for n in range(5)], observations=[item(n) for n in range(5)])
        ma.repair_minutes(notes, segments())
        self.assertEqual((len(notes['summary']), len(notes['observations'])), (3, 3))

    def test_generate_minutes_repairs_the_answer_of_the_model(self):
        args = argparse.Namespace(summarizer='local', speakers=None, meeting_date='2026-12-02', markers=[], meeting_type='general',
                                  whisper_vocabulary='', meeting_duration=None, api_key='')
        raw = answer(discussion=[dict(topic='x' * 300, points=[])])
        with patch('app.local_ai.complete_json', return_value=raw):
            notes = ma.generate_minutes(args, segments())
        self.assertLessEqual(len(notes['discussion'][0]['topic']), ma.TOPIC_LIMIT)

    def test_left_out_tasks_are_reported_to_the_processing_status(self):
        seen = []
        token = ma.NOTES_REPORT.set(seen.append)
        try:
            ma.repair_minutes(answer(tasks=[dict(task='Invented', details=None, owner=None, deadline=None, due_date=None,
                                                 evidence_timestamp='00:09:59', quote=None)]), segments())
        finally:
            ma.NOTES_REPORT.reset(token)
        self.assertEqual(seen, ['1 task(s) without a moment in the recording were left out of the notes'])

    def test_prompt_lab_repairs_the_answer_like_production(self):
        # The Lab validated the raw answer, so a test failed where a real run repaired it (2026-12-02).
        from app import prompt_lab
        raw = answer(tasks=[dict(task='Invented', details=None, owner=None, deadline=None, due_date=None, evidence_timestamp='00:09:59', quote=None)],
                     discussion=[dict(topic='x' * 300, points=[dict(text='p', evidence_timestamp='00:05:00')])])
        settings = dict(prompt_test=dict(stage='meeting_minutes', snippet='Проверяваме бекъпа.', requests=[([], {})]))
        with patch('app.prompt_lab.complete_json', return_value=raw):
            result = prompt_lab.generate(settings)['result']
        self.assertEqual(result['tasks'], [])
        self.assertIsNone(result['discussion'][0]['points'][0]['evidence_timestamp'])
        self.assertEqual(result['_repairs'], ['1 task(s) without a moment in the recording were left out of the notes'])

    def test_the_prompt_says_a_task_always_has_a_moment(self):
        self.assertIn('Задача винаги има evidence_timestamp', ma.llm_prompt('[00:00:00] A: x'))


if __name__ == '__main__':
    unittest.main()
