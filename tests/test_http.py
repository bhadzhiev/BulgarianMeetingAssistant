import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
import uuid

from app.service import MeetingService
from desktop_app import Server
from tests.test_app import pcm_fixture
from app.capture import render_recording

PROJECT=Path(__file__).resolve().parents[1]


class HTTPTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.service=MeetingService(Path(self.tmp.name),PROJECT)
        self.server=Server(('127.0.0.1',0),self.service)
        self.thread=threading.Thread(target=self.server.serve_forever,kwargs=dict(poll_interval=.01),daemon=True);self.thread.start()
        self.headers={'Cookie':'meeting_session='+self.server.token,'Origin':self.server.origin,'Content-Type':'application/json'}
    def tearDown(self):
        self.server.shutdown();self.server.server_close();self.service.close();self.thread.join();self.tmp.cleanup()
    def request(self,path,body=None,headers=None):
        connection=http.client.HTTPConnection('127.0.0.1',self.server.server_port)
        connection.request('GET' if body is None else 'POST',path,body=None if body is None else json.dumps(body),headers=self.headers if headers is None else headers)
        response=connection.getresponse();status=response.status;result=response.read();response_headers=dict(response.getheaders());connection.close()
        return status,result,response_headers
    def test_api_rejects_unauthenticated_requests(self):
        self.assertEqual(self.request('/api/state',headers={})[0],403)
    def test_launch_token_sets_the_session_in_a_same_origin_step(self):
        # A native window opens the launch URL from another origin; WebKit then drops a Strict cookie.
        status,body,headers=self.request('/?token='+self.server.token,headers={})
        self.assertEqual(status,200);self.assertNotIn('Set-Cookie',headers)
        self.assertIn(b'http-equiv="refresh" content="0;url=/session?token='+self.server.token.encode(),body)
        status,body,headers=self.request('/session?token='+self.server.token,headers={})
        self.assertEqual(status,303);self.assertEqual(headers['Location'],'/')
        self.assertIn('HttpOnly',headers['Set-Cookie']);self.assertIn('SameSite=Strict',headers['Set-Cookie'])
        for path in ['/session?token=wrong','/session','/?token=wrong']:
            status,body,headers=self.request(path,headers={})
            self.assertEqual(status,403);self.assertNotIn('Set-Cookie',headers)
        status,_,headers=self.request('/session?token='+self.server.token,headers={'Host':'evil.example'})
        self.assertEqual(status,403);self.assertNotIn('Set-Cookie',headers)
    def test_foreign_origin_cannot_change_settings(self):
        headers=dict(self.headers,Origin='https://example.com')
        self.assertEqual(self.request('/api/settings',{},headers)[0],403)
    def test_foreign_host_is_rejected(self):
        headers=dict(self.headers,Host='example.com')
        self.assertEqual(self.request('/api/state',headers=headers)[0],403)
    def test_state_never_exposes_key(self):
        self.service.api_key='never-expose-this'
        status,body,headers=self.request('/api/state')
        self.assertEqual(status,200);self.assertNotIn(b'never-expose-this',body)
        self.assertIn('no-store',headers['Cache-Control'])
    def test_audio_ranges_support_seeking(self):
        m=self.service.library.create('Playback','online',{})
        directory=self.service.library.directory(m['id']);pcm_fixture(directory,online=True);render_recording(directory)
        path='/files/'+m['id']+'/recording.wav'
        status,body,headers=self.request(path,headers=dict(self.headers,Range='bytes=44-143'))
        self.assertEqual(status,206);self.assertEqual(len(body),100)
        self.assertTrue(headers['Content-Range'].startswith('bytes 44-143/'))
        self.assertEqual(self.request(path,headers=dict(self.headers,Range='bytes=999999-'))[0],416)
    def test_arbitrary_files_cannot_be_downloaded(self):
        m=self.service.library.create('Meeting','online',{})
        self.assertEqual(self.request('/files/'+m['id']+'/meeting.json')[0],404)
    def test_bundled_fonts_are_served_locally(self):
        import re
        css=(PROJECT/'web'/'style.css').read_text(encoding='utf-8')
        urls=re.findall(r'url\((/fonts/[^)]+)\)',css)
        # Inter (4 subsets) and JetBrains Mono (3); Plus Jakarta Sans left with the typography standard (2026-12-19).
        self.assertGreaterEqual(len(urls),7)
        # The page loads nothing from the network: every font face points to a file of the app.
        self.assertNotRegex(css,r'@font-face[^}]*https?:')
        for url in urls:
            status,body,headers=self.request(url)
            self.assertEqual(status,200,url);self.assertEqual(headers['Content-Type'],'font/woff2');self.assertEqual(body[:4],b'wOF2')
        self.assertEqual(self.request('/fonts/missing.woff2')[0],404)
        self.assertEqual(self.request('/fonts/OFL-Inter.txt')[0],404)
        self.assertEqual(self.request('/fonts/..%2Fapp.js')[0],404)
    def test_static_assets_and_search(self):
        self.assertEqual(self.request('/app.js')[0],200)
        m=self.service.library.create('Българска среща','in_person',{})
        self.assertEqual(len(json.loads(self.request('/api/search?q=%D1%81%D1%80%D0%B5%D1%89%D0%B0')[1])),1)

    def test_google_oauth_callback_uses_state_without_requiring_app_cookie(self):
        from app.google_calendar import GoogleCalendar,SCOPES,TOKEN_URL
        from tests.test_calendar import MemoryStore,CLIENT
        from urllib.parse import urlsplit,parse_qs
        def request(url,method='GET',payload=None,**kwargs):
            if url==TOKEN_URL:return dict(access_token='access',refresh_token='refresh',expires_in=3600,scope=' '.join(SCOPES))
            return {'items':[dict(id='me@example.test',accessRole='owner',primary=True)]}
        self.service.google=GoogleCalendar(self.service.library.root,MemoryStore(),request)
        status,body,headers=self.request('/api/calendar/credentials',{'credentials':CLIENT})
        self.assertEqual(status,200);self.assertNotIn(b'desktop-client-value',body)
        url=self.service.google.begin(self.server.origin);state=parse_qs(urlsplit(url).query)['state'][0]
        self.assertEqual(self.request('/?state=invalid&code=test',headers={})[0],400)
        status,body,_=self.request('/?state='+state+'&code=test',headers={})
        self.assertEqual(status,200);self.assertIn(b'signed in with Google',body)
        self.assertNotIn(b'refresh',body)
        self.assertEqual(self.request('/?state='+state+'&code=test',headers={})[0],400)

    def test_stable_meeting_link_serves_app_without_embedding_session_credential(self):
        m=self.service.library.create('Stable link','in_person',{})
        status,body,_=self.request('/?meeting='+m['id'])
        self.assertEqual(status,200);self.assertIn(b'/app.js',body)
        self.assertNotIn(self.server.token.encode(),body)
        status,body,headers=self.request('/?meeting='+m['id'],headers={})
        # Without a session the browser hands the meeting to the desktop window.
        self.assertEqual(status,200);self.assertNotIn('Set-Cookie',headers)
        self.assertIn(('content="0;url=atlanta://meeting/'+m['id']+'"').encode(),body)
        self.assertNotIn(self.server.token.encode(),body);self.assertNotIn(b'/app.js',body)
        for path in ['/?meeting=../etc','/?meeting='+m['id'].upper(),'/?meeting='+m['id']+'x']:
            self.assertEqual(self.request(path,headers={})[0],403)
        self.assertEqual(self.request('/?meeting='+m['id'],headers={'Host':'evil.example'})[0],403)

    def test_external_link_opens_only_https_in_the_browser(self):
        from unittest import mock
        with mock.patch('desktop_app.webbrowser.open',return_value=True) as opened:
            status,body,_=self.request('/api/open-external',{'url':'https://github.com/o/r/issues/new?title=A'})
            self.assertEqual(status,200);self.assertEqual(json.loads(body),{'opened':True})
            opened.assert_called_once_with('https://github.com/o/r/issues/new?title=A')
            for url in ['file:///etc/passwd','http://example.com','https://user@example.com','https://a b',None,'']:
                self.assertEqual(self.request('/api/open-external',{'url':url})[0],400)
            self.assertEqual(opened.call_count,1)
            self.assertEqual(self.request('/api/open-external',{'url':'https://github.com'},dict(self.headers,Origin='https://example.com'))[0],403)
    def test_an_unfinished_change_stops_every_action_but_never_stop_or_pause(self):
        from unittest import mock
        asked=[]
        with mock.patch.object(type(self.service),'no_unfinished_change',side_effect=lambda:(_ for _ in ()).throw(ValueError('unfinished'))),mock.patch.object(type(self.service),'stop',side_effect=lambda *a:asked.append('stop') or {}),mock.patch.object(type(self.service),'pause',side_effect=lambda *a:asked.append('pause') or {}):
            status,body,_=self.request('/api/projects/create',{'name':'New'})
            self.assertEqual((status,'unfinished' in body.decode()),(400,True))
            self.request('/api/stop',{});self.request('/api/pause',{'paused':True})
        self.assertEqual((asked,self.service.projects.data['projects']),(['stop','pause'],[]))
    def test_open_subtask_parents_answers_the_completion_check_without_the_item_list(self):
        from app.task_hierarchy import assign
        project=self.service.create_project('Platform')['id']
        def task(text):
            return self.service.create_task(dict(text=text,project_id=project,request_id=uuid.uuid4().hex))
        parent,child,other=task('Main task'),task('Subtask'),task('Unrelated')
        assign(self.service,dict(items=[dict(id=child['id'],revision=child['revision'])],parent_id=parent['id'],parent_revision=parent['revision'],request_id=uuid.uuid4().hex))
        status,body,_=self.request('/api/items/open-subtasks?ids=%s,%s,%s,%s'%(parent['id'],other['id'],parent['id'],child['id']))
        self.assertEqual(status,200);self.assertEqual(json.loads(body),dict(parents=[parent['id']],unfinished=0,review=[]))  # the subtask is completed in the same selection
        self.assertEqual(json.loads(self.request('/api/items/open-subtasks?ids='+parent['id'])[1])['unfinished'],1)
        # A finished subtask no longer holds its main task open.
        self.service.update_item(child['id'],child['text'],dict(status='done'))
        self.assertEqual(json.loads(self.request('/api/items/open-subtasks?ids='+parent['id'])[1]),dict(parents=[],unfinished=0,review=[]))
        self.assertEqual(json.loads(self.request('/api/items/open-subtasks')[1]),dict(parents=[],unfinished=0,review=[]))
        # The tasks that wait for acceptance come from the store with their projects (2026-12-16).
        current=self.service.items.items[other['id']]
        self.service.update_item(other['id'],current['text'],dict(workflow_state='review',project_ids=[project]),current['revision'])
        self.assertEqual(json.loads(self.request('/api/items/open-subtasks?ids=%s,%s'%(other['id'],parent['id']))[1])['review'],[dict(id=other['id'],effective_project_ids=[project])])
        for bad in ['/api/items/open-subtasks?ids=../etc','/api/items/open-subtasks?ids='+'a'*65,'/api/items/open-subtasks?ids='+','.join(['a'*32]*201)]:
            self.assertEqual(self.request(bad)[0],400)
    def test_light_item_list_carries_what_a_card_shows_and_the_editor_reads_one_item(self):
        project=self.service.create_project('Platform')['id']
        task=self.service.create_task(dict(text='Провери Kubernetes backup',project_id=project,request_id=uuid.uuid4().hex))
        self.service.update_item(task['id'],task['text'],dict(update_note='Started the restore'))
        full=json.loads(self.request('/api/items')[1])['items'][0]
        light=json.loads(self.request('/api/items?light=1')[1])['items'][0]
        for field in ('creation_payload','creation_request','field_authority','task_model_version'):
            self.assertNotIn(field,full);self.assertNotIn(field,light)
        self.assertTrue(full['history']);self.assertNotIn('history',light);self.assertNotIn('evidence',light)
        self.assertEqual(light['last_update']['text'],'Started the restore')
        self.assertEqual(light['completed_at'],task['created'])
        self.assertEqual(light['effective_project_ids'],full['effective_project_ids'])
        # The editor still sees the history, and a missing item is a 404, not a broken page.
        status,body,_=self.request('/api/items/'+task['id'])
        self.assertEqual(status,200);self.assertTrue(json.loads(body)['item']['history'])
        self.assertEqual(self.request('/api/items/'+'a'*32)[0],404)
    def test_calendar_list_requires_connection(self):
        self.assertEqual(self.request('/api/calendar/calendars')[0],400)
