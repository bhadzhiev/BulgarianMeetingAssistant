"""The local notes check (2026-12-16): code-only signals on saved notes, and the change between two versions."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from app.notes_evaluation import compare, evaluate

ROOT = Path(__file__).resolve().parents[1]
SEGMENTS = [
    dict(start=1.0, end=6.0, speaker='A', text='Добро утро, да започваме.'),
    dict(start=20.0, end=26.0, speaker='B', text='Всички принтери ползват един и същ драйвер.'),
    dict(start=27.0, end=31.0, speaker='A', text='Да, само че цветният има отделна опашка.'),
    dict(start=60.0, end=66.0, speaker='B', text='Кой ще обнови настройките на опашката?'),
    dict(start=90.0, end=96.0, speaker='A', text='Новият календар е публикуван успешно.'),
    dict(start=120.0, end=126.0, speaker='B', text='Настройките на опашката ще обнови Мария утре.'),
]
MINUTES = dict(
    summary=[dict(text='Календарът е публикуван, а залите са резервирани.', evidence_timestamp='00:00:01')],
    decisions=[dict(text='Всички принтери ползват един и същ драйвер', evidence_timestamp='00:00:20')],
    updates=[dict(text='Всички принтери ползват един и същ драйвер', evidence_timestamp='00:00:20'),
             dict(text='Новият календар е публикуван успешно', evidence_timestamp='00:01:30'),
             dict(text='Бюджетът за обучение е одобрен', evidence_timestamp='00:01:30'),
             dict(text='Принтерът е рестартиран', evidence_timestamp=None),
             dict(text='Каталогът е обновен', evidence_timestamp='00:09:59')],
    open_questions=[dict(text='Кой ще обнови настройките на опашката?', evidence_timestamp='00:01:00')],
)


class NotesEvaluationTests(unittest.TestCase):
    def test_each_signal_names_its_statement(self):
        result = evaluate(MINUTES, SEGMENTS)
        self.assertEqual(result['statements'], 8)
        self.assertEqual(result['signals'], dict(duplicates=1, no_moment=1, unknown_moment=1, weak_support=2,
                                                 first_moment=1, limited_decisions=1, answered_later=1))
        details = result['details']
        self.assertEqual((details['duplicates'][0]['a'], details['duplicates'][0]['b'], details['duplicates'][0]['cross_section']),
                         ('decisions[0]', 'updates[0]', True))
        self.assertIn('само че', details['limited_decisions'][0]['after'])
        self.assertEqual(details['first_moment'][0]['ref'], 'summary[0]')
        self.assertEqual({row['ref'] for row in details['weak_support']}, {'summary[0]', 'updates[2]'})
        self.assertEqual(details['answered_later'][0]['ref'], 'open_questions[0]')
        self.assertEqual(details['no_moment'][0]['ref'], 'updates[3]')
        self.assertEqual(details['unknown_moment'][0]['stamp'], '00:09:59')

    def test_compare_counts_the_change_between_versions(self):
        better = dict(MINUTES, updates=MINUTES['updates'][1:2], decisions=[])
        change = compare(evaluate(MINUTES, SEGMENTS), evaluate(better, SEGMENTS))
        self.assertEqual((change['duplicates'], change['limited_decisions'], change['no_moment'], change['statements']), (-1, -1, -1, -5))

    def test_the_script_reads_a_library_and_compares_without_writing_to_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            library, other = Path(tmp) / 'meetings', Path(tmp) / 'other'
            for root, minutes in ((library, MINUTES), (other, dict(MINUTES, decisions=[]))):
                (root / 'm1').mkdir(parents=True)
                (root / 'm1' / 'minutes.json').write_text(json.dumps(minutes, ensure_ascii=False))
            (library / 'm1' / 'transcript.json').write_text(json.dumps(SEGMENTS, ensure_ascii=False))
            (library / 'm1' / 'meeting.json').write_text(json.dumps(dict(created='2026-12-01T09:00:00+02:00')))
            before = sorted(p.stat().st_mtime_ns for p in library.rglob('*'))
            run = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'evaluate_notes.py'), '--library', str(library), '--against', str(other)],
                                 capture_output=True, text=True, check=True)
            self.assertIn('| m1 | 8 → 7 |', run.stdout)
            self.assertIn('| **Total** | 8 (-1) |', run.stdout)
            self.assertEqual(before, sorted(p.stat().st_mtime_ns for p in library.rglob('*')))
            (library / 'm1' / 'minutes.proposed.json').write_text(json.dumps(dict(MINUTES, decisions=[]), ensure_ascii=False))
            proposed = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'evaluate_notes.py'), '--library', str(library), '--proposed'],
                                      capture_output=True, text=True, check=True)
            self.assertIn('| m1 | 8 → 7 |', proposed.stdout)
            bad = Path(tmp) / 'set.json'; bad.write_text(json.dumps(['../etc']))
            refused = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'evaluate_notes.py'), '--library', str(library), '--set', str(bad)],
                                     capture_output=True, text=True)
            self.assertNotEqual(refused.returncode, 0)

    def test_a_plan_for_today_may_repeat_its_task_but_not_another_section(self):
        text='Мария да обнови настройките на опашката'
        row=dict(text=text, evidence_timestamp='00:02:00')
        task=dict(task=text, evidence_timestamp='00:02:00')
        self.assertEqual(evaluate(dict(tasks=[task], today=[row]), SEGMENTS)['signals']['duplicates'], 0)
        self.assertEqual(evaluate(dict(tasks=[task], updates=[row]), SEGMENTS)['signals']['duplicates'], 1)
        self.assertEqual(evaluate(dict(today=[row, dict(row)]), SEGMENTS)['signals']['duplicates'], 1)


if __name__ == '__main__':
    unittest.main()
