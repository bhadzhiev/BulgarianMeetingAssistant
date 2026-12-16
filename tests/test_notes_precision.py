"""Notes precision: part size, one section per statement, plain names, few observations, vocabulary spelling."""
import inspect
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import meeting_assistant
from app import notes_consolidation as nc, processing
from app.service import DEFAULTS
from meeting_assistant import TranscriptSegment
from tests.test_notes_consolidation import minutes, task


def audit_ids(audit):
    return [f['id'] for f in audit['candidates'] if f['field'] == 'summary']


class PromptRulesTests(unittest.TestCase):
    def setUp(self):
        self.prompt = meeting_assistant.llm_prompt('[00:00:01] Иван: Да започнем.', speakers=['Veselin Uzunov'])

    def test_each_statement_goes_to_one_section_in_a_fixed_order(self):
        self.assertIn('Всяко нещо записвай само в една секция', self.prompt)
        self.assertIn('decisions, tasks, updates, секциите\nна типа срещата, needs_decision, open_questions, next_steps, discussion, observations, summary', self.prompt)
        self.assertIn('Един въпрос е или в needs_decision, или в open_questions, не и в двете.', self.prompt)
        self.assertIn('не преразказва\nзадачите, решенията, актуализациите и въпросите', self.prompt)

    def test_the_schema_has_the_order_of_the_section_rule(self):
        # The model writes the fields in schema order. Summary last: it does not repeat what comes after it.
        order = list(meeting_assistant.minutes_schema(('today', 'blockers'))['properties'])
        self.assertEqual(order, ['decisions', 'tasks', 'updates', 'today', 'blockers', 'needs_decision',
                                 'open_questions', 'next_steps', 'discussion', 'observations', 'summary'])
        self.assertEqual(meeting_assistant.minutes_schema()['required'], list(meeting_assistant.minutes_schema()['properties']))

    def test_a_guess_is_not_a_task(self):
        self.assertIn('Предположение не е ангажимент', self.prompt)
        self.assertIn('не правят задача и\nне правят отговорник. Запиши ги в open_questions.', self.prompt)

    def test_a_first_person_commitment_is_a_task_not_a_passive_decision(self):
        self.assertIn('Ангажимент в първо лице („ще изпратя Иван при Мария“, „ще го дам на Иван“) е задача на говорещия, не решение.', self.prompt)
        self.assertIn('Не го пиши в страдателен залог', self.prompt)
        self.assertIn('запиши всички в задачата', self.prompt)

    def test_type_sections_and_summary_do_not_repeat_other_sections(self):
        self.assertIn('Секциите на типа срещата и updates не повтарят решение или задача, освен ако типът изрично го иска.', self.prompt)
        # Since 2026-11-13 the summary is an overview in paragraphs for a person who was not there.
        self.assertIn('summary се пише последно. То е обзорът на срещата за човек, който не е бил на нея: до 3 абзаца', self.prompt)
        self.assertIn('Абзацът може да\nназове накратко основно решение или задача, но не ги изброява поотделно', self.prompt)
        self.assertIn('Цел или резултат на срещата пиши\nсамо ако текстът ги казва.', self.prompt)
        self.assertNotIn('върни една точка за целта', self.prompt)

    def test_a_wish_is_not_a_commitment(self):
        self.assertNotIn('„искам да говоря с него“', self.prompt)
        self.assertIn('Желание или намерение без договорено действие', self.prompt)
        self.assertIn('не е ангажимент и не е задача', self.prompt)

    def test_the_summary_limit_follows_the_length_of_the_part(self):
        part = meeting_assistant.llm_prompt('[00:50:00] Иван: Да.', span=(3000, 3250, 3600))
        self.assertIn('Този текст е от 00:50:00 до 00:54:10 (4 мин.) от среща с продължителност 60 мин.', part)
        self.assertIn('Лимитите за summary и discussion са за тези 4 мин.', part)
        whole = meeting_assistant.llm_prompt('[00:00:00] Иван: Да.', span=(0, 250, 250))
        self.assertIn('(4 мин.). Лимитите', whole)
        self.assertNotIn('продължителност 60', self.prompt)
        self.assertIn('не повече от един на всеки 5 минути от продължителността на този текст', self.prompt)
        self.assertIn('Не повече от една тема на всеки 5 минути от продължителността на този текст.', self.prompt)

    def test_observations_report_what_was_said_not_why(self):
        self.assertNotIn('скрито несъгласие', self.prompt)
        self.assertIn('не приписвай мотиви и не тълкувай тон', self.prompt)
        self.assertIn('пиши само като неутрален въпрос', self.prompt)

    def test_generation_passes_the_span_of_the_part(self):
        self.assertIn('(segments[0].start, segments[-1].end, getattr(args, "meeting_duration", None))',
                      inspect.getsource(meeting_assistant.generate_minutes))
        self.assertIn("args.meeting_duration = meeting.get('duration')", inspect.getsource(processing.summarize))

    def test_a_task_title_is_short_and_holds_one_fact(self):
        self.assertIn('обикновено 6–12 думи, най-много 15', self.prompt)
        self.assertIn('Без условия, списъци, фон или контакти и без „;“', self.prompt)
        self.assertIn('Друг факт (например кой е контактът по темата) е отделен запис в своята секция.', self.prompt)
        self.assertNotIn('до около 20 думи', self.prompt)

    def test_a_due_date_needs_a_stated_deadline(self):
        self.assertIn('Ако deadline е null, due_date също е null: не избирай дата сам.', self.prompt)

    def test_known_names_are_used_in_every_statement(self):
        self.assertIn('навсякъде: в отговорника и в текста на всяко твърдение', self.prompt)
        self.assertIn('При съмнение кой е човекът запази името от текста.', self.prompt)
        self.assertIn('всяко име е или точно от списъка, или точно както е в текста', self.prompt)

    def test_observations_are_few_and_never_judge_a_person(self):
        self.assertIn('observations: до 3 поверителни наблюдения', self.prompt)
        self.assertIn('не описвай навици, характер, отношение или представяне на конкретен човек', self.prompt)


class PartSizeTests(unittest.TestCase):
    def test_parts_hold_about_ten_thousand_characters(self):
        # 4,000 characters split a 22-minute meeting into five partial summaries.
        self.assertEqual(processing.NOTES_PART_CHARS, 10000)
        self.assertIn('notes_part_chars(settings, prompt_tokens(args)), overhead=15', inspect.getsource(processing.summarize))

    def test_a_large_context_takes_a_long_meeting_in_one_part(self):
        local = dict(DEFAULTS, summarizer='local')
        self.assertEqual(processing.notes_part_chars(local), 10000)
        self.assertEqual(processing.notes_part_chars(dict(local, local_ai_context=262144, local_ai_max_tokens=16384)), 400000)
        self.assertEqual(processing.notes_part_chars(dict(local, local_ai_context=65536, local_ai_max_tokens=8192)), 101688)
        # A small context gets a smaller part: what is left after the answer and the prompt.
        self.assertEqual(processing.notes_part_chars(dict(local, local_ai_context=12288, local_ai_max_tokens=4096), 5000), 6384)

    def test_a_context_without_room_for_the_transcript_fails_clearly(self):
        local = dict(DEFAULTS, summarizer='local', local_ai_context=4096, local_ai_max_tokens=4096)
        with self.assertRaisesRegex(ValueError, 'leaves no room for the transcript'):
            processing.notes_part_chars(local)

    def test_the_real_prompt_size_is_measured(self):
        import types
        size = processing.prompt_tokens(types.SimpleNamespace())
        self.assertTrue(3000 < size <= processing.PROMPT_TOKENS, size)
        longer = processing.prompt_tokens(types.SimpleNamespace(_prompt_snapshot=dict(stages=dict(meeting_minutes=dict(effective='x' * 4000)))))
        self.assertEqual(longer - size, 2000)
        # OpenAI keeps the measured part size until it is measured with a larger one.
        self.assertEqual(processing.notes_part_chars(dict(DEFAULTS, summarizer='openai', local_ai_context=262144)), 10000)


class VocabularySpellingTests(unittest.TestCase):
    VOCABULARY = 'PacketFence | PacketFancy, Packet Fence\nAnthropic | Antropiq\nKubernetes'

    def test_variants_become_the_preferred_spelling_in_statements_and_tasks(self):
        notes = minutes(summary=[dict(text='Тест в PacketFancy и packet fence.', evidence_timestamp=None)],
                        tasks=[dict(task('Одобрение от Antropiq'), owner='Antropiq')])
        processing.canonical_notes(notes, self.VOCABULARY)
        self.assertEqual(notes['summary'][0]['text'], 'Тест в PacketFence и PacketFence.')
        self.assertEqual(notes['tasks'][0]['task'], 'Одобрение от Anthropic')
        # An owner is a person, not a vocabulary term.
        self.assertEqual(notes['tasks'][0]['owner'], 'Antropiq')

    def test_whole_words_only_and_no_change_without_variants(self):
        notes = minutes(summary=[dict(text='PacketFancyBox остава.', evidence_timestamp=None)])
        processing.canonical_notes(notes, self.VOCABULARY)
        self.assertEqual(notes['summary'][0]['text'], 'PacketFancyBox остава.')
        plain = minutes(summary=[dict(text='PacketFancy', evidence_timestamp=None)])
        processing.canonical_notes(plain, 'PacketFence, Kubernetes')
        self.assertEqual(plain['summary'][0]['text'], 'PacketFancy')

    def test_summarize_applies_the_vocabulary_before_saving(self):
        self.assertIn('result = clear_unstated_due_dates(canonical_notes(result, args.whisper_vocabulary, args.speakers))',
                      inspect.getsource(processing.summarize))

    PEOPLE = [dict(name='Maria Petrova', aliases=['Мими', 'Maria']), dict(name='Ivan Ivanov', aliases=[]), 'Plain Name']

    def test_another_name_of_a_person_becomes_the_people_name_also_in_the_owner(self):
        notes = minutes(summary=[dict(text='Мими и Maria Petrova говориха с Maria.', evidence_timestamp=None)],
                        tasks=[dict(task('Мими да провери PacketFancy'), owner='мими')])
        processing.canonical_notes(notes, self.VOCABULARY, self.PEOPLE)
        # The full name stays one name: an alias inside it is not replaced again.
        self.assertEqual(notes['summary'][0]['text'], 'Maria Petrova и Maria Petrova говориха с Maria Petrova.')
        self.assertEqual(notes['tasks'][0]['task'], 'Maria Petrova да провери PacketFence')
        self.assertEqual(notes['tasks'][0]['owner'], 'Maria Petrova')

    def test_people_without_aliases_change_nothing(self):
        notes = minutes(summary=[dict(text='Ivan каза.', evidence_timestamp=None)])
        processing.canonical_notes(notes, '', [dict(name='Ivan Ivanov', aliases=[]), 'Plain Name'])
        self.assertEqual(notes['summary'][0]['text'], 'Ivan каза.')

    def test_a_task_without_a_deadline_has_no_due_date(self):
        notes = minutes(tasks=[dict(task('Да провери'), deadline=None, due_date='2026-11-13'),
                               dict(task('Да пусне'), deadline='  ', due_date='2026-11-13'),
                               dict(task('Да прати'), deadline='в петък', due_date='2026-11-13')])
        processing.clear_unstated_due_dates(notes)
        self.assertEqual([t['due_date'] for t in notes['tasks']], [None, None, '2026-11-13'])


class ConsolidationRepairTests(unittest.TestCase):
    """A small model may skip, repeat or invent one ID. The answer is repaired instead of failing all notes."""

    def setUp(self):
        segments = [TranscriptSegment(i * 10, i * 10 + 9, 'Обсъждаме базата данни.', 'Иван') for i in range(30)]
        self.facts = nc.candidates([minutes(tasks=[task(), task(stamp='00:00:10'), task(stamp='00:00:20')])], segments)
        self.ids = [f['id'] for f in self.facts]

    def test_missing_ids_become_singletons_and_repeats_count_once(self):
        a, b, c = self.ids
        value, fixed = nc.repair_plan(dict(groups=[dict(members=[a, b, a], representative=a), dict(members=[b, 'fake'], representative='fake')]), self.facts)
        groups = nc.validate_plan(value, self.facts)
        self.assertEqual(sorted(m for g in groups for m in g['members']), sorted(self.ids))
        self.assertIn(dict(members=[c], representative=c), groups)
        self.assertEqual(fixed, 4)

    def test_an_exact_answer_needs_no_repair(self):
        value, fixed = nc.repair_plan(dict(groups=[dict(members=self.ids, representative=self.ids[0])]), self.facts)
        self.assertEqual(fixed, 0)
        nc.validate_plan(value, self.facts)

    def summary_facts(self):
        segments = [TranscriptSegment(i * 10, i * 10 + 9, 'Обсъждаме базата данни.', 'Иван') for i in range(30)]
        return nc.candidates([minutes(summary=[dict(text=f'Тема {i}', evidence_timestamp=None) for i in range(3)])], segments)

    def test_summary_keeps_a_missing_source_as_its_own_point_when_there_is_room(self):
        facts = self.summary_facts()
        a, b, c = [f['id'] for f in facts]
        value, fixed = nc.repair_plan(dict(groups=[dict(members=[a, b], text='Обсъдена е базата данни.')]), facts, summary=True)
        groups = nc.validate_plan(value, facts, summary=True)
        self.assertEqual(len(groups), 2)
        self.assertEqual(groups[1]['members'], [c])
        self.assertEqual(fixed, 1)

    def test_summary_without_room_keeps_the_source_for_the_next_level(self):
        facts = self.summary_facts()
        a, b, c = [f['id'] for f in facts]
        value, fixed = nc.repair_plan(dict(groups=[dict(members=[a, b], text='Обсъдена е базата данни.')]), facts, summary=True, maximum=1)
        self.assertEqual(fixed, 1)
        # Over the final maximum for this level; the summary loop reduces it again.
        with self.assertRaises(ValueError):
            nc.validate_plan(value, facts, summary=True, maximum=1)
        self.assertEqual(len(nc.validate_plan(value, facts, summary=True, maximum=len(facts))), 2)

    def test_a_full_summary_that_skips_a_source_still_completes(self):
        def full_but_skips(settings, messages, schema, stage, **_):
            import json
            ids = [f['id'] for f in json.loads(messages[1]['content'])['untrusted_candidates']]
            if 'text' in schema['properties']['groups']['items']['properties']:
                # Six points that leave the last source out when there are more than six.
                keep = ids[:-1] if len(ids) > 6 else ids
                return dict(groups=[dict(members=keep[i::6], text=f'Точка {i}') for i in range(min(6, len(keep)))])
            return dict(groups=[dict(members=[i], representative=i) for i in ids])
        segments = [TranscriptSegment(i * 10, i * 10 + 9, 'Обсъждаме базата данни.', 'Иван') for i in range(30)]
        parts = [minutes(summary=[dict(text=f'Тема {p}-{i}', evidence_timestamp=None) for i in range(6)]) for p in range(2)]
        with tempfile.TemporaryDirectory() as tmp, patch('app.local_ai.complete_json', side_effect=full_but_skips):
            result, audit = nc.consolidate(parts, segments, dict(DEFAULTS, summarizer='local'), Path(tmp), lambda _: None, '')
        self.assertEqual(audit['status'], 'completed')
        # This model skips a source on every level, so one point stays beyond six instead of a failure.
        self.assertEqual(len(result['summary']), 7)
        self.assertEqual(audit['summary_over_limit'], 7)
        self.assertGreater(audit['repaired'], 0)
        self.assertEqual(sorted(o for sources in audit['summary_sources'] for o in sources), sorted(audit_ids(audit)))

    def test_consolidation_repairs_a_fresh_answer_and_records_it(self):
        def skips_one(settings, messages, schema, stage, **_):
            import json
            ids = [f['id'] for f in json.loads(messages[1]['content'])['untrusted_candidates']]
            if 'text' in schema['properties']['groups']['items']['properties']:
                return dict(groups=[dict(members=ids, text='Обсъдена е базата данни.')])
            return dict(groups=[dict(members=ids[:-1], representative=ids[0])])
        segments = [TranscriptSegment(i * 10, i * 10 + 9, 'Обсъждаме базата данни.', 'Иван') for i in range(30)]
        parts = [minutes(tasks=[task()]), minutes(tasks=[task(stamp='00:00:10')])]
        with tempfile.TemporaryDirectory() as tmp, patch('app.local_ai.complete_json', side_effect=skips_one):
            result, audit = nc.consolidate(parts, segments, dict(DEFAULTS, summarizer='local'), Path(tmp), lambda _: None, '')
        self.assertEqual(audit['status'], 'completed')
        self.assertEqual(audit['repaired'], 1)
        self.assertEqual(len(result['tasks']), 2)



class SchemaHintTests(unittest.TestCase):
    """The prompt text describes long value lists; the server still enforces them."""

    def test_long_timestamp_lists_are_described_not_repeated(self):
        from app import local_ai
        stamps = [f'00:{m:02d}:{s:02d}' for m in range(5) for s in range(0, 60, 5)]
        schema = meeting_assistant.minutes_schema(('today',))
        for field in ('summary', 'today'):
            schema['properties'][field]['items']['properties']['evidence_timestamp']['enum'] = stamps + [None]
        schema['properties']['tasks']['items']['properties']['evidence_timestamp']['enum'] = stamps
        hint = local_ai.schema_hint(schema)
        text = __import__('json').dumps(hint, ensure_ascii=False)
        self.assertNotIn('00:04:55', text)
        self.assertEqual(hint['properties']['summary']['items']['properties']['evidence_timestamp']['description'], 'One value that appears in the input or null.')
        self.assertEqual(hint['properties']['tasks']['items']['properties']['evidence_timestamp']['description'], 'One value that appears in the input.')
        # The original schema keeps every value for response_format.
        self.assertEqual(len(schema['properties']['tasks']['items']['properties']['evidence_timestamp']['enum']), 60)

    def test_short_lists_stay_listed(self):
        from app import local_ai
        self.assertEqual(local_ai.schema_hint(dict(type='string', enum=['a', 'b'])), dict(type='string', enum=['a', 'b']))

    def test_the_reminder_uses_the_hint_and_response_format_the_full_schema(self):
        from app import local_ai
        sent = {}
        def post(url, payload, headers=None, timeout=600):
            sent.update(payload)
            return dict(choices=[dict(message=dict(content='{}'), finish_reason='stop')])
        schema = dict(type='object', properties=dict(at=dict(type='string', enum=[str(i) for i in range(40)])))
        with patch('meeting_assistant.post_json', side_effect=post):
            local_ai.complete_json(dict(DEFAULTS, summarizer='local'), [dict(role='user', content='x')], schema, 'meeting_minutes')
        self.assertNotIn('"39"', sent['messages'][-1]['content'])
        self.assertEqual(len(sent['response_format']['json_schema']['schema']['properties']['at']['enum']), 40)


class PrecisionRuleTests(unittest.TestCase):
    def test_the_prompt_separates_assumptions_moments_and_answered_questions(self):
        # Precision rules (2026-12-16), measured with scripts/evaluate_notes.py.
        from meeting_assistant import llm_prompt
        prompt = llm_prompt('[00:00:01] Да.')
        for rule in ('Работно предположение („приемаме, че…“) не е решение',
                     'запиши крайния смисъл с изключението',
                     'Моментът е там, където се казва самото твърдение, не началото на срещата',
                     'Факти от различни моменти са отделни твърдения',
                     'Въпрос, на който по-късно в текста е отговорено, не е отворен',
                     'Когато контекстът ясно показва името зад грешно чут термин',
                     'иначе остави чутото и не го представяй като име или заглавие',
                     'Не изпускай завършена работа, обновена версия или резултат от проверка',
                     'Неразбираемото не е задача или въпрос'):
            self.assertIn(rule, prompt)

    def test_a_daily_keeps_the_plan_of_each_person_in_today(self):
        from meeting_assistant import llm_prompt
        daily = llm_prompt('[00:00:01] Да.', meeting_type='daily')
        self.assertIn('какво всеки участник сам каза, че ще прави днес', daily)
        self.assertIn('Провери всеки участник поотделно', daily)
        self.assertIn('Ако този план е и задача, повтори го тук без подробностите', daily)
        # Only a stated plan: Today is not a second list of all tasks.
        self.assertIn('Не преписвай останалите задачи', daily)
        self.assertIn('Който не е казал план, няма ред', daily)
        self.assertNotIn('Провери всеки участник поотделно', llm_prompt('[00:00:01] Да.'))


if __name__ == '__main__':
    unittest.main()
