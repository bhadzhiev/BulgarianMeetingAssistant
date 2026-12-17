import datetime as dt
import json
from pathlib import Path
import tempfile
import unittest

from app.service import MeetingService
from app.transcripts import parse_transcript
from tests.test_calendar import FakeGoogle
from tests.test_http import HTTPTests

PROJECT=Path(__file__).resolve().parents[1]
EMAIL='''Transcript: DevOps sync, 19 Oct 2026
Inbox

DevOps sync, 19 Oct 2026: transcript
Ivan Petrov, Maria Georgieva. Bulgarian, clean verbatim, from the recording (42 min).

[00:00:00] Ivan Petrov: Добро утро. Да започваме.
Продължение на същия ред.

[00:01:07] Maria Georgieva: Добре, това е новият график.

[00:01:17] Ivan Petrov: Исках да питам: това ли е графикът?

[00:01:51] Защото пише: версия 2.


         Ivan Petrov
Project Manager
'''


class ParseTests(unittest.TestCase):
    def test_email_transcript(self):
        result=parse_transcript(EMAIL)
        self.assertEqual((result['title'],result['date']),('DevOps sync, 19 Oct 2026',dt.date(2026,10,19)))
        segments=result['segments']
        self.assertEqual([s['speaker'] for s in segments],['Ivan Petrov','Maria Georgieva','Ivan Petrov',None])
        self.assertEqual(segments[0]['text'],'Добро утро. Да започваме. Продължение на същия ред.')
        self.assertEqual(segments[2]['text'],'Исках да питам: това ли е графикът?')
        self.assertEqual(segments[3]['text'],'Защото пише: версия 2.')  # the signature after a blank line is dropped
        self.assertEqual((segments[0]['end'],segments[1]['start']),(67,67))
    def test_srt(self):
        segments=parse_transcript('1\n00:00:01,000 --> 00:00:03,500\nИван: здравей\n')['segments']
        self.assertEqual(segments,[dict(start=1,end=3.5,text='здравей',speaker='Иван')])
    def test_rejects_reversed_cues_and_impossible_times(self):
        for text in ['1\n00:00:05,000 --> 00:00:02,000\nТекст\n', '1\n00:75:00,000 --> 00:76:00,000\nТекст\n',
                     '1\n00:00:01,000 --> 00:00:61,000\nТекст\n', '[00:00:75] Иван: Здравей\n', '[01:60:00] Иван: Здравей\n']:
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse_transcript(text)
        self.assertEqual(parse_transcript('[75:30] Иван: Здравей\n')['segments'][0]['start'], 4530)

    def test_rejects_text_without_timestamps_or_going_back(self):
        with self.assertRaisesRegex(ValueError,'No timestamps'):parse_transcript('Просто текст')
        with self.assertRaisesRegex(ValueError,'forward'):parse_transcript('[00:01:00] a\n[00:00:10] b\n')


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.service=MeetingService(Path(self.tmp.name),PROJECT,google=FakeGoogle())
        self.service.settings.update(auto_process=False)
    def tearDown(self):self.service.close();self.tmp.cleanup()
    def test_import_creates_ready_meeting_with_same_markdown(self):
        d=self.service.import_transcript(EMAIL,'mail.txt')
        self.assertEqual((d['title'],d['mode'],d['status']),('DevOps sync, 19 Oct 2026','imported','ready'))
        self.assertTrue(d['created'].startswith('2026-10-19'))
        self.assertEqual(len(d['transcript']),4);self.assertNotIn('recording.wav',d['files'])
        text=(self.service.library.directory(d['id'])/'transcript.md').read_text()
        self.assertTrue(text.startswith('# DevOps sync, 19 Oct 2026: transcript\n\nIvan Petrov, Maria Georgieva. 2 min.\n\n[00:00:00] Ivan Petrov: Добро'))
        self.assertIn('\n\n[00:01:07] Maria Georgieva: Добре, това е новият график.\n',text)
        self.assertIn('Maria Georgieva',self.service.library.speakers())
        with self.assertRaisesRegex(ValueError,'no audio'):self.service.process(d['id'],'transcribe')
    def test_a_transcript_file_without_a_date_takes_the_date_of_the_file(self):
        import datetime as dt
        saved=dt.datetime(2026,10,21,15,30).astimezone()
        srt='1\n00:00:00,000 --> 00:01:30,000\nИван: Започваме.\n'
        d=self.service.import_transcript(srt,'standup.srt',int(saved.timestamp()*1000))
        # The file is saved when the meeting ends; the meeting starts its duration earlier.
        self.assertEqual(dt.datetime.fromisoformat(d['started_at']),saved-dt.timedelta(seconds=90))
        self.assertEqual(dt.datetime.fromisoformat(d['ended_at']),saved)
        # A date in the text wins over the file date.
        self.assertTrue(self.service.import_transcript(EMAIL,'mail.txt',int(saved.timestamp()*1000))['created'].startswith('2026-10-19'))
        # Pasted text and an invalid date keep today.
        today=dt.date.today().isoformat()
        for modified in (None,'1700000000000',-5):
            self.assertTrue(self.service.import_transcript('[00:00:00] Иван: здравей\n','',modified)['created'].startswith(today))
    def test_the_file_import_sends_the_file_date(self):
        app=(PROJECT/'web'/'app.js').read_text()
        self.assertIn("await importTranscript(await file.text(),file.name,file.lastModified||null);",app)
        self.assertIn("api('/api/import',{text,filename,modified,scope:importScope()})",app)
        self.assertIn("body.get('modified')",(PROJECT/'desktop_app.py').read_text())
    def test_rename_updates_markdown_heading(self):
        d=self.service.import_transcript('[00:00:00] Иван: здравей\n','среща.md')
        self.assertEqual(d['title'],'среща')
        self.service.edit(d['id'],{'title':'Нова среща'})
        self.assertTrue((self.service.library.directory(d['id'])/'transcript.md').read_text().startswith('# Нова среща: transcript'))



class ImportProcessingTests(unittest.TestCase):
    """An imported transcript gets the same AI correction as a new transcription, then notes."""
    def setUp(self):
        from types import SimpleNamespace
        from tests.test_calendar import wait_for
        self.wait_for=wait_for
        self.tmp=tempfile.TemporaryDirectory();self.service=MeetingService(Path(self.tmp.name),PROJECT,google=FakeGoogle())
        self.service.settings.update(auto_process=True,summarizer='local',transcript_correction='local',auto_title=False)
        self.steps=[];self.fail=set()
        def run(action,directory,settings,*args,**kwargs):
            self.steps.append(action)
            if action in self.fail:raise RuntimeError(action+' failed')
            if action=='analytics':return {}
        self.service.step_runner=SimpleNamespace(run=run)
        self.service._run_analytics=lambda *a,**k:self.steps.append('analytics')
    def tearDown(self):self.service.close();self.tmp.cleanup()
    def imported(self):
        d=self.service.import_transcript('[00:00:00] Иван: Провери VPN.\n','test.txt')
        self.wait_for(lambda:d['id'] not in self.service.busy)
        return self.service.library.get(d['id'])
    def test_correction_runs_before_notes(self):
        self.assertEqual(self.imported()['status'],'ready')
        self.assertEqual([s for s in self.steps if s in {'correct','summarize'}],['correct','summarize'])
    def test_failed_correction_keeps_the_notes(self):
        self.fail={'correct'};meeting=self.imported()
        self.assertEqual(meeting['status'],'ready');self.assertIn('correct failed',meeting['correction_error'])
        self.assertIn('summarize',self.steps)
    def test_correction_only_when_notes_are_off(self):
        self.service.settings.update(summarizer='none')
        meeting=self.imported()
        self.assertEqual([s for s in self.steps if s in {'correct','summarize'}],['correct']);self.assertEqual(meeting['status'],'ready')
    def test_no_correction_when_it_is_off(self):
        self.service.settings.update(transcript_correction='none');self.imported()
        self.assertEqual([s for s in self.steps if s in {'correct','summarize'}],['summarize'])
    def test_explicit_summarize_still_skips_correction(self):
        self.service.settings.update(auto_process=False);meeting=self.imported()
        self.service.process(meeting['id'],'summarize');self.wait_for(lambda:meeting['id'] not in self.service.busy)
        self.assertEqual([s for s in self.steps if s in {'correct','summarize'}],['summarize'])

class ImportHTTPTests(unittest.TestCase):
    setUp,tearDown,request=HTTPTests.setUp,HTTPTests.tearDown,HTTPTests.request
    def test_import_route(self):
        self.service.settings.update(auto_process=False)
        status,body,_=self.request('/api/import',{'text':EMAIL,'filename':'mail.txt'})
        self.assertEqual(status,200);self.assertEqual(json.loads(body)['mode'],'imported')
        status,body,_=self.request('/api/import',{'text':'без време'})
        self.assertEqual(status,400);self.assertIn('No timestamps',json.loads(body)['error'])


if __name__=='__main__':
    unittest.main()
