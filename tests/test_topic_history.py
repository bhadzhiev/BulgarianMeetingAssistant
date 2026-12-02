from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.storage import atomic_json
from app.topic_history import earlier

PROJECT = Path(__file__).resolve().parents[1]


def point(text, stamp='00:00:01'):
    return dict(text=text, evidence_timestamp=stamp)


class EarlierTopicTests(unittest.TestCase):
    """Earlier on this topic: saved notes of earlier meetings, by topic name, within the project (2026-12-02)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.s = MeetingService(Path(self.tmp.name) / 'library', PROJECT)
        self.addCleanup(self.s.close)
        self.ops = self.s.create_project('Operations')['id']
        self.web = self.s.create_project('Website')['id']

    def meeting(self, title, day, project, topics):
        meeting = self.s.library.create(title, 'in_person', {})['id']
        when = f'2026-11-{day:02d}T10:00:00+02:00'
        self.s.library.update(meeting, status='ready', started_at=when, created=when, project_id=project)
        atomic_json(self.s.library.directory(meeting) / 'minutes.json',
                    dict(summary=[], decisions=[], tasks=[], open_questions=[], discussion=[dict(topic=t, points=p) for t, p in topics]))
        return meeting

    def test_earlier_meetings_of_the_project_share_a_name_newest_first(self):
        first = self.meeting('Ops 1', 3, self.ops, [('Мониторинг в Icinga', [point('The backup takes 6 hours.')])])
        second = self.meeting('Ops 2', 10, self.ops, [('Контейнери и Icinga', [point(f'Point {n}') for n in range(5)])])
        self.meeting('Web 1', 11, self.web, [('Мониторинг в Icinga', [point('Other project.')])])
        self.meeting('Ops 3', 12, self.ops, [('Тонер за принтерите', [point('Unrelated.')])])
        current = self.meeting('Ops 4', 20, self.ops, [('Ъпгрейди на Icinga', [])])
        self.meeting('Ops 5', 25, self.ops, [('Icinga след ъпгрейда', [point('Later meeting.')])])
        result = earlier(self.s, current, 'Ъпгрейди на Icinga')
        self.assertEqual(result['scope'], 'project')
        self.assertEqual([row['meeting_id'] for row in result['meetings']], [second, first])
        self.assertEqual(len(result['meetings'][0]['points']), 3)
        self.assertEqual(result['meetings'][0]['more'], 2)
        self.assertEqual(result['meetings'][1]['points'], [point('The backup takes 6 hours.')])

    def test_common_words_do_not_match_and_almost_the_same_name_does(self):
        # Common words matched unrelated topics on a real library; a near-identical name is the same topic.
        self.meeting('Ops 1', 3, self.ops, [('Ограничения на интеграцията', [point('A')])])
        same = self.meeting('Ops 2', 4, self.ops, [('Мрежа в алуминиевия завод', [point('B')])])
        current = self.meeting('Ops 3', 20, self.ops, [])
        self.assertEqual(earlier(self.s, current, 'Ограничения на синхронизацията')['meetings'], [])
        self.assertEqual([row['meeting_id'] for row in earlier(self.s, current, 'Мрежа и одит на алуминиевия завод')['meetings']], [same])

    def test_a_meeting_without_a_project_sees_all_earlier_meetings(self):
        ops = self.meeting('Ops 1', 3, self.ops, [('PaperCut интеграция', [point('A')])])
        web = self.meeting('Web 1', 4, self.web, [('PaperCut и печат', [point('B')])])
        current = self.meeting('Shared', 20, None, [('PaperCut лицензи', [])])
        result = earlier(self.s, current, 'PaperCut лицензи')
        self.assertEqual((result['scope'], [row['meeting_id'] for row in result['meetings']]), ('all', [web, ops]))

    def test_bad_input_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'Choose a meeting'):
            earlier(self.s, '../x', 'Topic')
        current = self.meeting('Ops', 3, self.ops, [])
        with self.assertRaisesRegex(ValueError, 'Choose a discussion topic'):
            earlier(self.s, current, ' ')


if __name__ == '__main__':
    unittest.main()
