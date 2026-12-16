"""A summary paragraph links to each fact it joins (evidence_timestamps, 2026-12-16)."""
import json
import tempfile
import unittest
from pathlib import Path

from meeting_assistant import TranscriptSegment, minutes_schema, repair_minutes, save_minutes, validate_minutes
from app import notes_consolidation, notes_evaluation

SEGMENTS = [TranscriptSegment(0, 4, 'Добро утро, да започваме.'), TranscriptSegment(60, 64, 'Принтерът на третия етаж е повреден.'),
            TranscriptSegment(120, 124, 'Новият тонер идва в четвъртък.'), TranscriptSegment(180, 184, 'Дотогава печатаме на втория етаж.')]


def notes(**fields):
    base = dict(summary=[], decisions=[], tasks=[], next_steps=[], open_questions=[], needs_decision=[], updates=[],
                observations=[], discussion=[])
    base.update(fields)
    return base


class SummaryMomentTests(unittest.TestCase):
    def test_the_schema_lists_the_moments_of_a_paragraph(self):
        shape = minutes_schema()['properties']['summary']['items']
        self.assertEqual(shape['properties']['evidence_timestamps'], {'type': 'array', 'items': {'type': 'string'}})

    def test_repair_keeps_known_moments_in_order_without_the_main_one(self):
        paragraph = dict(text='Принтерът е повреден; тонерът идва в четвъртък.', evidence_timestamp='00:01:00',
                         evidence_timestamps=['00:03:00', '00:01:00', '00:09:99', '00:02:00', '00:02:00'])
        fixed = repair_minutes(notes(summary=[paragraph]), SEGMENTS)['summary'][0]
        self.assertEqual(fixed['evidence_timestamp'], '00:01:00')
        self.assertEqual(fixed['evidence_timestamps'], ['00:02:00', '00:03:00'])

    def test_repair_promotes_the_first_moment_when_the_main_one_is_wrong(self):
        paragraph = dict(text='Тонерът идва в четвъртък.', evidence_timestamp='00:07:00', evidence_timestamps=['00:03:00', '00:02:00'])
        fixed = repair_minutes(notes(summary=[paragraph]), SEGMENTS)['summary'][0]
        self.assertEqual((fixed['evidence_timestamp'], fixed['evidence_timestamps']), ('00:02:00', ['00:03:00']))

    def test_validation_accepts_old_notes_and_refuses_unknown_moments(self):
        validate_minutes(notes(summary=[dict(text='Принтерът е повреден.', evidence_timestamp='00:01:00')]), SEGMENTS)
        validate_minutes(notes(summary=[dict(text='Принтерът е повреден.', evidence_timestamp='00:01:00', evidence_timestamps=['00:02:00'])]), SEGMENTS)
        with self.assertRaisesRegex(ValueError, 'does not reference'):
            validate_minutes(notes(summary=[dict(text='Х', evidence_timestamp='00:01:00', evidence_timestamps=['00:05:00'])]), SEGMENTS)
        with self.assertRaisesRegex(ValueError, 'at most 4'):
            validate_minutes(notes(summary=[dict(text='Х', evidence_timestamp=None, evidence_timestamps=['00:01:00'] * 5)]))
        # Only a summary paragraph has more moments.
        with self.assertRaisesRegex(ValueError, 'source timestamp field'):
            validate_minutes(notes(next_steps=[dict(text='Х', evidence_timestamp='00:01:00', evidence_timestamps=[])]), SEGMENTS)

    def test_markdown_lists_every_moment(self):
        with tempfile.TemporaryDirectory() as tmp:
            save_minutes(Path(tmp), notes(summary=[dict(text='Принтерът е повреден.', evidence_timestamp='00:01:00',
                                                         evidence_timestamps=['00:02:00', '00:03:00'])]))
            self.assertIn('- Принтерът е повреден. (00:01:00, 00:02:00, 00:03:00)', (Path(tmp) / 'minutes.md').read_text())

    def test_the_evaluation_reads_a_paragraph_with_all_its_moments(self):
        rows = [dict(start=s.start, end=s.end, text=s.text) for s in SEGMENTS]
        paragraph = dict(text='Тонерът идва в четвъртък, дотогава печатаме на втория етаж.', evidence_timestamp='00:00:00')
        alone = notes_evaluation.evaluate(notes(summary=[paragraph]), rows)['signals']
        joined = notes_evaluation.evaluate(notes(summary=[dict(paragraph, evidence_timestamps=['00:02:00', '00:03:00'])]), rows)['signals']
        self.assertEqual((alone['weak_support'], alone['first_moment']), (1, 1))
        self.assertEqual((joined['weak_support'], joined['first_moment']), (0, 0))


class ConsolidationMomentTests(unittest.TestCase):
    def test_a_joined_paragraph_keeps_the_moments_of_its_facts(self):
        parts = [dict(summary=[dict(text='Принтерът е повреден.', evidence_timestamp='00:01:00', evidence_timestamps=['00:03:00'])]),
                 dict(summary=[dict(text='Тонерът идва в четвъртък.', evidence_timestamp='00:02:00', evidence_timestamps=[])])]
        facts = notes_consolidation.candidates(parts, SEGMENTS)
        self.assertEqual([f['moments'] for f in facts], [['00:03:00'], []])
        self.assertEqual(len(facts[0]['evidence']), 2)
        answer = dict(groups=[dict(members=[f['id'] for f in facts], text='Принтерът е повреден до четвъртък.')])
        with tempfile.TemporaryDirectory() as tmp:
            import app.local_ai as local_ai
            saved = local_ai.complete_json
            local_ai.complete_json = lambda *args, **kwargs: json.loads(json.dumps(answer))
            try:
                result, _ = notes_consolidation.consolidate(parts, SEGMENTS, dict(summarizer='local'), Path(tmp), lambda *_: None)
            finally:
                local_ai.complete_json = saved
        self.assertEqual(result['summary'], [dict(text='Принтерът е повреден до четвъртък.', evidence_timestamp='00:01:00',
                                                  evidence_timestamps=['00:02:00', '00:03:00'])])


if __name__ == '__main__':
    unittest.main()
