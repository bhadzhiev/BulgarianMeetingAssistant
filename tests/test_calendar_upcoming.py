"""Upcoming meetings for Today: the filter of calendar events and the read on request (2026-12-14)."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app.google_calendar import CalendarError, GoogleCalendar, upcoming_rows
from app.service import MeetingService
from tests.test_calendar import FakeGoogle

PROJECT = Path(__file__).resolve().parents[1]


def event(**fields):
    base = dict(id='e1', status='confirmed', summary='Planning', start=dict(dateTime='2026-12-15T10:00:00+02:00'),
                end=dict(dateTime='2026-12-15T10:30:00+02:00'),
                attendees=[dict(self=True, responseStatus='accepted', email='me@example.test'), dict(responseStatus='needsAction', email='ana@example.test')])
    return dict(base, **fields)


class UpcomingRowsTests(unittest.TestCase):
    def test_a_meeting_needs_another_person_and_keeps_no_email_or_description(self):
        rows = upcoming_rows([event(description='secret agenda', hangoutLink='https://meet.example.test/x')])
        self.assertEqual(rows, [dict(id='e1', title='Planning', start='2026-12-15T10:00:00+02:00', end='2026-12-15T10:30:00+02:00',
                                     people=2, online=True, response='accepted')])
        self.assertNotIn('example.test', repr(rows))
        self.assertNotIn('secret', repr(rows))

    def test_declined_cancelled_all_day_alone_and_own_events_are_not_meetings(self):
        me = dict(self=True, responseStatus='declined')
        rows = upcoming_rows([
            event(id='declined', attendees=[me, dict(email='ana@example.test')]),
            event(id='cancelled', status='cancelled'),
            event(id='all-day', start=dict(date='2026-12-15'), end=dict(date='2026-12-16')),
            event(id='alone', attendees=[dict(self=True, responseStatus='accepted')]),
            event(id='no-attendees', attendees=None),
            event(id='room', attendees=[dict(self=True, responseStatus='accepted'), dict(resource=True, email='room@example.test')]),
            event(id='atlanta', extendedProperties=dict(private=dict(meetingAssistantId='abc'))),
            event(id='kept', summary='  ', conferenceData=dict(entryPoints=[dict(entryPointType='video')])),
            'not an event'])
        self.assertEqual([(r['id'], r['title'], r['online']) for r in rows], [('kept', '(No title)', True)])

    def test_the_read_needs_the_calendar_permission_and_asks_for_the_primary_calendar(self):
        with tempfile.TemporaryDirectory() as root:
            google = GoogleCalendar(Path(root))
            with patch.object(google, '_scopes', return_value=set()):
                with self.assertRaisesRegex(CalendarError, 'Connect Calendar permission'):
                    google.upcoming('2026-12-15T00:00:00+02:00', '2026-12-17T00:00:00+02:00')
            calls = []
            with patch.object(google, '_scopes', return_value={'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/calendar.events'}), \
                 patch.object(google, '_access', return_value='token'), \
                 patch.object(google, 'request', side_effect=lambda url, **kw: calls.append(url) or dict(items=[event()])):
                self.assertEqual(len(google.upcoming('2026-12-15T00:00:00+02:00', '2026-12-17T00:00:00+02:00')), 1)
            self.assertIn('/calendars/primary/events?', calls[0])
            self.assertIn('singleEvents=true', calls[0])
            self.assertNotIn('description', calls[0])


class UpcomingServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.google = FakeGoogle(); self.reads = []
        self.google.upcoming = lambda start, end: self.reads.append((start, end)) or [dict(id='e1', title='Planning')]
        self.s = MeetingService(Path(self.tmp.name) / 'library', PROJECT, google=self.google); self.addCleanup(self.s.close)

    def test_the_read_is_kept_five_minutes_and_refresh_reads_again(self):
        first = self.s.upcoming_meetings()
        self.assertEqual((first['enabled'], first['connected'], first['events'], first['error']), (True, True, [dict(id='e1', title='Planning')], None))
        self.s.upcoming_meetings()
        self.assertEqual(len(self.reads), 1)
        start, end = self.reads[0]
        self.assertLess(start, end); self.assertIn('T00:00:00', end)
        self.s.upcoming_meetings(refresh=True)
        self.assertEqual(len(self.reads), 2)
        # Another Google account does not get the cached rows of the first one.
        self.google.account = 'other@example.test'
        self.s.upcoming_meetings()
        self.assertEqual(len(self.reads), 3)

    def test_the_setting_off_or_no_calendar_reads_nothing_and_an_error_is_returned_not_raised(self):
        self.s.settings['calendar_upcoming'] = False
        self.assertEqual(self.s.upcoming_meetings(), dict(enabled=False, connected=False, events=[], error=None))
        self.s.settings['calendar_upcoming'] = True
        self.google.connected = False
        self.assertEqual(self.s.upcoming_meetings()['connected'], False)
        self.assertEqual(self.reads, [])
        self.google.connected = True
        def fail(start, end):
            raise CalendarError('Google Calendar is not reachable.')
        self.google.upcoming = fail
        self.assertEqual(self.s.upcoming_meetings(refresh=True)['error'], 'Google Calendar is not reachable.')

    def test_the_setting_is_a_boolean(self):
        with self.assertRaisesRegex(ValueError, 'calendar_upcoming must be true or false'):
            self.s.save_settings(dict(calendar_upcoming='yes'))
        self.assertIs(self.s.settings['calendar_upcoming'], True)


if __name__ == '__main__':
    unittest.main()
