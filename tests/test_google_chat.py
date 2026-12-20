import copy
import datetime as dt
import json
import re
from pathlib import Path
import tempfile
import unittest
from urllib.parse import parse_qs,urlsplit
from unittest.mock import patch

from app.google_calendar import GoogleCalendar,CalendarError,SCOPES,GMAIL_SCOPE,CHAT_SCOPES,USERINFO_URL,TOKEN_URL,GMAIL_URL
from app.google_chat import ChatSync,message_record
from app.service import MeetingService
from app.work_graph import WorkGraph
from app.work_items import WorkItemConflict
from tests import test_calendar,test_http

SPACE='spaces/synthetic'
NAME=SPACE+'/messages/m1'


def message(name=NAME,text='Review synthetic backups.',**values):
    stamp=dt.datetime.now(dt.timezone.utc).isoformat()
    return dict(name=name,text=text,createTime=stamp,sender=dict(name='users/synthetic-sender',displayName='Synthetic sender'),
                thread=dict(name=name.rsplit('/messages/',1)[0]+'/threads/thread1'),**values)


class FakeChatGoogle:
    def __init__(self):
        self.account='synthetic@example.invalid';self.uid='synthetic-user-1';self.connected=True;self.calls=[];self.handler=None
        self.value=message()
    def status(self):return dict(connected=self.connected,account=self.account,chat_account_id=self.uid,
                                capabilities=dict(chat=self.connected))
    def chat_get(self,resource,query=None,expected_account=None):
        self.calls.append((resource,copy.deepcopy(query),expected_account))
        if expected_account!=self.uid:raise CalendarError('Account changed')
        if self.handler:return self.handler(resource,query)
        if resource=='spaces':return dict(spaces=[dict(name=SPACE,displayName='Synthetic space',spaceType='SPACE')])
        if resource==SPACE+'/messages':return dict(messages=[copy.deepcopy(self.value)])
        return copy.deepcopy(self.value)


class ChatOAuthTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.store=test_calendar.MemoryStore();self.calls=[];self.granted=set(CHAT_SCOPES);self.address='synthetic@example.invalid'
        self.google=GoogleCalendar(Path(self.tmp.name),self.store,self.request)
        self.google.configure(test_calendar.CLIENT)
    def request(self,url,method='GET',payload=None,token=None,form=False):
        self.calls.append((url,method,payload))
        if url==TOKEN_URL:return dict(access_token='synthetic-access',refresh_token='synthetic-refresh',scope=' '.join(self.granted),expires_in=3600)
        if url==USERINFO_URL:return dict(email=self.address,email_verified=True,sub='synthetic-user-1')
        if url==GMAIL_URL+'/profile':return dict(emailAddress='synthetic@example.invalid')
        return dict(items=[dict(id='synthetic@example.invalid',primary=True,accessRole='owner')])
    def connect(self):
        url=self.google.begin('http://127.0.0.1:8799','chat')
        return url,self.google.complete(dict(state=parse_qs(urlsplit(url).query)['state'][0],code='synthetic-code'))
    def test_chat_only_scopes_verified_identity_and_no_calendar_or_gmail_call(self):
        url,status=self.connect()
        self.assertEqual(set(parse_qs(urlsplit(url).query)['scope'][0].split()),set(CHAT_SCOPES))
        self.assertEqual(status['capabilities'],dict(chat=True,calendar=False,gmail=False,gmail_compose=False))
        self.assertEqual(status['chat_account_id'],'synthetic-user-1')
        self.assertFalse(any('/calendar/' in call[0] or '/gmail/' in call[0] for call in self.calls))
        self.assertNotIn('synthetic-refresh',str(status));self.assertNotIn('synthetic-access',str(status))
    def test_existing_google_capabilities_are_preserved_in_explicit_consent(self):
        self.google.bundle.update(account_id='synthetic@example.invalid',scopes=list(SCOPES)+[GMAIL_SCOPE],refresh_token='old-token')
        self.granted|=set(SCOPES)|{GMAIL_SCOPE}
        _,status=self.connect()
        self.assertEqual(status['capabilities'],dict(chat=True,calendar=True,gmail=True,gmail_compose=False))
    def test_denied_chat_or_mismatched_identity_preserves_credentials(self):
        for mismatch in (False,True):
            self.google.bundle.update(account_id='synthetic@example.invalid',scopes=list(SCOPES),refresh_token='old-token')
            self.granted=set(CHAT_SCOPES)|set(SCOPES)
            if mismatch:self.address='other@example.invalid'
            else:self.granted.discard(CHAT_SCOPES[-1])
            before=copy.deepcopy(self.google.bundle)
            with self.assertRaises(CalendarError):self.connect()
            self.assertEqual(self.google.bundle,before)
    def test_chat_adapter_only_allows_read_endpoints_and_bound_user_id(self):
        self.connect()
        for resource in ('spaces/synthetic/messages/..','spaces/../messages/m1','spaces/synthetic/members','https://example.invalid'):
            with self.assertRaises(ValueError):self.google.chat_get(resource)
        with self.assertRaises(CalendarError):self.google.chat_get('spaces',expected_account='different-user')
        self.google.chat_get(NAME,expected_account='synthetic-user-1')
        self.assertEqual(self.calls[-1][1],'GET')
    def test_keychain_failure_status_is_safe_and_disconnected(self):
        self.google.loaded=False
        with patch.object(self.store,'get',side_effect=CalendarError('Keychain unavailable')):
            status=self.google.status()
        self.assertFalse(status['connected']);self.assertFalse(status['capabilities']['chat'])


class ChatSyncTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.google=FakeChatGoogle();self.changed=[];self.unavailable=[];self.active=False
        self.chat=ChatSync(Path(self.tmp.name),self.google,lambda:self.active,lambda *v:self.changed.append(v),lambda *v:self.unavailable.append(v))
        self.addCleanup(self.chat.close)
    def run_sync(self,kind='messages',resource=SPACE,restart=False):
        self.chat.start(kind,resource,restart);self.chat.thread.join(5)
        self.assertFalse(self.chat.thread.is_alive())
        return self.chat.status()
    def test_discovery_fetches_metadata_only_and_explicit_space_sync_fetches_text(self):
        self.run_sync('spaces','')
        self.assertEqual([c[0] for c in self.google.calls],['spaces'])
        self.assertEqual(self.chat.spaces()[0]['name'],SPACE)
        self.run_sync()
        self.assertEqual(self.chat.detail(NAME)['body'],'Review synthetic backups.')
        query=next(c[1] for c in self.google.calls if c[0]==SPACE+'/messages')
        self.assertEqual((query['pageSize'],query['orderBy'],query['showDeleted']),(100,'createTime desc','true'))
        self.assertIn('AND',query['filter'])
        self.assertNotIn('body',self.chat.messages(SPACE)[0])
    def test_conversation_reads_in_order_with_full_text_and_spaces_show_participants(self):
        old=(dt.datetime.now(dt.timezone.utc)-dt.timedelta(hours=1)).isoformat()
        first=message(SPACE+'/messages/m0','First synthetic line.')
        first['createTime']=old
        self.google.handler=lambda resource,query:dict(spaces=[dict(name=SPACE,spaceType='DIRECT_MESSAGE')]) if resource=='spaces' else dict(messages=[message(),first])
        self.run_sync('spaces','');self.run_sync()
        conversation=self.chat.conversation(SPACE)
        self.assertEqual([m['body'] for m in conversation],['First synthetic line.','Review synthetic backups.'])
        space=self.chat.spaces()[0]
        self.assertEqual((space['count'],space['participants']),(2,['Synthetic sender']))
        self.assertGreater(space['last'],0)
        with self.assertRaises(ValueError):self.chat.conversation('spaces/../x')
    def test_refresh_reads_all_pages_and_fetches_recent_unsynced_conversations(self):
        # A new group chat on a later page appears, with its messages, and the list follows Google activity (2026-11-23).
        now=dt.datetime.now(dt.timezone.utc)
        stamp=lambda days:(now-dt.timedelta(days=days)).isoformat().replace('+00:00','Z')
        pages={'0':dict(spaces=[dict(name='spaces/old',spaceType='DIRECT_MESSAGE',lastActiveTime=stamp(90))],nextPageToken='1'),
               '1':dict(spaces=[dict(name='spaces/group',spaceType='GROUP_CHAT',lastActiveTime=stamp(2)),
                                dict(name='spaces/quiet',spaceType='DIRECT_MESSAGE')])}
        def handler(resource,query):
            if resource=='spaces':return pages[query.get('pageToken','0')]
            return dict(messages=[message(resource+'/m1')])
        self.google.handler=handler
        self.run_sync('spaces','')
        listed=self.chat.spaces()
        self.assertEqual([s['name'] for s in listed][:2],['spaces/group','spaces/old'])
        self.assertEqual(listed[0]['count'],1);self.assertEqual(listed[0]['participants'],['Synthetic sender'])
        self.assertGreater(listed[1]['last'],0)
        # Only the recently active conversation was read; old and never-active ones wait until opened.
        self.assertEqual([c[0] for c in self.google.calls if c[0].endswith('/messages')],['spaces/group/messages'])
        self.assertEqual(self.chat.status()['job']['status'],'synced')

    def test_bad_cross_space_record_rejects_page_before_callbacks(self):
        self.google.handler=lambda *_:dict(messages=[message(),message('spaces/other/messages/m2')])
        self.assertEqual(self.run_sync()['job']['status'],'error')
        self.assertEqual(self.changed,[]);self.assertEqual(self.chat.messages(SPACE),[])
    def test_failed_source_update_keeps_pending_records_for_retry(self):
        def fail(*args):raise OSError('Synthetic source store failure')
        self.chat.on_message=fail
        self.assertEqual(self.run_sync()['job']['status'],'error')
        self.assertEqual(self.chat.messages(SPACE),[])
        self.assertNotIn('pending',self.chat.status()['states'][SPACE])
        before=len(self.google.calls);self.chat.on_message=lambda *args:None
        self.run_sync()
        self.assertEqual(len(self.google.calls),before)
        self.assertEqual(len(self.chat.messages(SPACE)),1)
    def test_cancel_or_recording_after_request_does_not_commit_messages(self):
        for active in (False,True):
            self.chat.clear(self.google.uid)
            def handler(*args):
                if active:self.active=True
                else:self.chat.cancel.set()
                return dict(messages=[message()])
            self.google.handler=handler
            self.run_sync()
            self.assertEqual(self.chat.messages(SPACE),[])
            self.active=False
    def test_deleted_message_is_a_tombstone_and_keeps_identity(self):
        self.run_sync()
        self.google.value=dict(name=NAME,deleteTime=dt.datetime.now(dt.timezone.utc).isoformat(),deletionMetadata=dict(deletionType='CREATOR'))
        self.run_sync('refresh',NAME)
        record=self.chat.detail(NAME)
        self.assertFalse(record['available']);self.assertEqual(record['body'],'')
        self.assertEqual(record['name'],NAME)
    def test_permission_loss_marks_all_space_cache_entries_unavailable(self):
        self.run_sync()
        def denied(*args):
            error=CalendarError('Chat access denied');error.status=403;raise error
        self.google.handler=denied
        self.run_sync()
        self.assertFalse(self.chat.detail(NAME)['available']);self.assertEqual(self.chat.detail(NAME)['body'],'')
        self.assertEqual(self.unavailable[-1],(self.google.uid,SPACE+'/'))
    def test_direct_space_sync_is_clearable_without_prior_discovery(self):
        self.run_sync()
        self.assertEqual(self.chat.status()['cached_accounts'],[dict(id=self.google.uid,label=self.google.account)])

    def test_email_rename_keeps_the_same_verified_user_cache_partition(self):
        self.run_sync()
        self.google.account='renamed@example.invalid'
        self.assertEqual(self.chat.detail(NAME)['body'],'Review synthetic backups.')
        self.run_sync()
        self.assertEqual(self.chat.status()['cached_accounts'][0]['label'],'renamed@example.invalid')

    def test_stable_user_id_partitions_cache_and_clear_works_offline(self):
        self.run_sync();old=self.google.uid
        self.google.uid='another-user'
        self.assertEqual(self.chat.messages(SPACE),[])
        self.google.connected=False;self.chat.clear(old)
        self.assertEqual(self.chat.status()['cached_accounts'],[])


class Remote:
    """A fake Chat server with real time filters and pages, newest first, as Google answers (2026-12-20)."""
    def __init__(self,space=SPACE):
        self.space=space;self.rows=[];self.queries=[]
    def add(self,minutes_ago,text=None,key=None):
        when=dt.datetime.now(dt.timezone.utc)-dt.timedelta(minutes=minutes_ago)
        key=key or 'm'+str(len(self.rows))
        row=message(self.space+'/messages/'+key,text or 'Synthetic message '+key);row['createTime']=when.isoformat().replace('+00:00','Z')
        self.rows.append(row);return row
    def __call__(self,resource,query):
        if resource=='spaces':return dict(spaces=[dict(name=self.space,spaceType='SPACE',displayName='Synthetic space',lastActiveTime=max(r['createTime'] for r in self.rows))])
        self.queries.append(query)
        low,high=re.findall(r'"([^"]+)"',query['filter'])
        parse=lambda v:dt.datetime.fromisoformat(v.replace('Z','+00:00'))
        rows=sorted((r for r in self.rows if parse(low)<parse(r['createTime'])<parse(high)),key=lambda r:r['createTime'],reverse=True)
        start=int(query.get('pageToken') or 0);size=query['pageSize']
        page=dict(messages=copy.deepcopy(rows[start:start+size]))
        if start+size<len(rows):page['nextPageToken']=str(start+size)
        return page


class ChatRecentSyncTests(unittest.TestCase):
    """The regression scenarios of the stale Chat sync (2026-12-20)."""
    setUp=ChatSyncTests.setUp
    run_sync=ChatSyncTests.run_sync
    def remote(self):
        remote=Remote();self.google.handler=remote;return remote
    def bodies(self):return [m['body'] for m in self.chat.conversation(SPACE)]
    def test_a_new_message_in_a_synced_conversation_arrives_on_the_next_sync(self):
        remote=self.remote();remote.add(60,'Before')
        self.run_sync();self.assertEqual(self.bodies(),['Before'])
        remote.add(1,'After')
        self.assertEqual(self.run_sync()['job']['status'],'synced')
        self.assertEqual(self.bodies(),['Before','After'])
        low=re.findall(r'"([^"]+)"',remote.queries[-1]['filter'])[0]
        state=self.chat.status()['states'][SPACE]
        self.assertLess(dt.datetime.fromisoformat(low),dt.datetime.fromisoformat(state['latest']),'the overlap re-reads recent days for edits')
    def test_a_new_message_arrives_while_an_old_window_is_unfinished(self):
        remote=self.remote();remote.add(60*24*10,'Old')
        # A state from before 2026-12-20: an unfinished window that ended long ago.
        old=dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=20)
        self.chat._save(self.google.uid,SPACE,dict(cutoff=(old-dt.timedelta(days=30)).isoformat(),upper=old.isoformat(),page='stale-token',count=40,pending=[],complete=False))
        remote.add(1,'New')
        self.run_sync()
        self.assertIn('New',self.bodies());self.assertIn('Old',self.bodies())
        self.assertNotIn('pageToken',remote.queries[0],'the old window and its token are dropped')
    def test_more_than_the_limit_keeps_the_newest_and_history_continues_below(self):
        remote=self.remote()
        for i in range(620):remote.add(620-i,key='n'+str(i))
        self.run_sync()
        state=self.chat.status()['states'][SPACE]
        self.assertEqual(len(self.chat.conversation(SPACE)),500);self.assertTrue(state['limited']);self.assertFalse(state['history']['complete'])
        self.assertIn('Synthetic message n619',self.bodies(),'the newest message is there')
        latest=state['latest']
        self.run_sync('older')
        state=self.chat.status()['states'][SPACE]
        self.assertEqual(len(self.chat.conversation(SPACE)),620);self.assertTrue(state['history']['complete'])
        self.assertEqual(state['latest'],latest,'older history never moves the newest time covered')
    def test_older_history_never_blocks_new_messages(self):
        remote=self.remote()
        for i in range(520):remote.add(1000-i,key='h'+str(i))
        self.run_sync()
        remote.add(0,'Fresh')
        self.run_sync('older');self.run_sync()
        self.assertEqual(self.bodies()[-1],'Fresh')
    def test_a_conversation_quiet_for_30_days_gets_its_new_messages(self):
        remote=self.remote();remote.add(60*24*45,'Long ago')
        self.run_sync();self.assertEqual(self.bodies(),[])
        remote.add(2,'Back again')
        self.run_sync();self.assertEqual(self.bodies(),['Back again'])
    def test_an_edit_inside_the_overlap_replaces_the_message(self):
        remote=self.remote();row=remote.add(60*24,'First wording')
        self.run_sync()
        row['text']='Second wording';row['lastUpdateTime']=dt.datetime.now(dt.timezone.utc).isoformat()
        self.run_sync();self.assertEqual(self.bodies(),['Second wording'])
    def test_an_interrupted_run_resumes_without_reading_the_page_again(self):
        remote=self.remote();remote.add(5,'One');remote.add(4,'Two')
        calls=[]
        def fail_once(*args):
            calls.append(args)
            if len(calls)==1:raise OSError('Synthetic store failure')
        self.chat.on_message=fail_once
        self.assertEqual(self.run_sync()['job']['status'],'error')
        reads=len(remote.queries);self.chat.on_message=lambda *args:None
        self.run_sync()
        self.assertEqual(len(remote.queries),reads,'the pending page is committed, not read again')
        self.assertEqual(self.bodies(),['One','Two'])
    def test_discovery_refreshes_stale_conversations_and_stays_running_until_the_end(self):
        remote=self.remote();remote.add(90,'Seen')
        self.run_sync()
        # An hour passes: the last sync is older than the new message.
        state=self.chat._state(self.google.uid,SPACE);state['last_sync']-=3600;self.chat._save(self.google.uid,SPACE,state)
        remote.add(1,'Newer than the last sync')
        seen=[]
        def watch(resource,query):
            if resource!='spaces':seen.append(self.chat.job['running'])
            return remote(resource,query)
        self.google.handler=watch
        self.run_sync('spaces','')
        self.assertIn('Newer than the last sync',self.bodies())
        self.assertTrue(seen and all(seen),'the job runs until discovery ends')
        reads=len(remote.queries)
        self.run_sync('spaces','')
        self.assertEqual(len(remote.queries),reads,'a conversation synced after its last activity is not read again')
    def test_a_recording_pauses_a_run_and_the_next_sync_finishes_it(self):
        remote=self.remote()
        for i in range(150):remote.add(150-i,key='r'+str(i))
        def pause(*args):
            if len(self.chat.conversation(SPACE))>=50:self.active=True
        self.chat.on_message=pause
        self.run_sync()
        self.assertLess(len(self.chat.conversation(SPACE)),150)
        self.active=False;self.chat.on_message=lambda *args:None
        self.run_sync()
        self.assertEqual(len(self.chat.conversation(SPACE)),150)


class ChatRefreshStateTests(unittest.TestCase):
    """Chat PR 2 (2026-12-20): the job names its conversation, a failure waits before the next try, Google's list is
    reconciled, and an old run starts again."""
    setUp=ChatSyncTests.setUp
    run_sync=ChatSyncTests.run_sync
    def test_a_failure_is_kept_with_a_growing_wait_and_cleared_by_a_success(self):
        def fail(*args):raise CalendarError('Synthetic Chat outage')
        self.google.handler=fail
        status=self.run_sync()
        self.assertEqual((status['job']['status'],status['job']['kind'],status['job']['space']),('error','messages',SPACE))
        first=status['states'][SPACE]['sync_error']
        self.assertEqual((first['message'],first['tries']),('Synthetic Chat outage',1))
        self.assertAlmostEqual(first['retry_after']-first['at'],60,delta=1)
        second=self.run_sync()['states'][SPACE]['sync_error']
        self.assertEqual(second['tries'],2);self.assertAlmostEqual(second['retry_after']-second['at'],120,delta=1)
        self.google.handler=None
        status=self.run_sync()
        self.assertEqual(status['job']['status'],'synced');self.assertNotIn('sync_error',status['states'][SPACE])
    def test_a_list_failure_is_kept_on_the_list_state(self):
        def fail(resource,query):raise CalendarError('Synthetic list outage')
        self.google.handler=fail
        status=self.run_sync('spaces','')
        self.assertEqual(status['states']['']['sync_error']['message'],'Synthetic list outage')
    def test_a_conversation_that_google_no_longer_lists_is_hidden_and_kept(self):
        listed=[dict(name=SPACE,spaceType='SPACE',displayName='Synthetic space'),dict(name='spaces/left',spaceType='GROUP_CHAT',displayName='Left group')]
        self.google.handler=lambda resource,query:dict(spaces=list(listed)) if resource=='spaces' else dict(messages=[message(resource+'/m1')])
        self.run_sync('spaces','');self.run_sync('messages','spaces/left')
        listed.pop()
        self.run_sync('spaces','')
        self.assertEqual([s['name'] for s in self.chat.spaces()],[SPACE])
        self.assertEqual(len(self.chat.conversation('spaces/left')),1,'the cache and its links stay')
        listed.append(dict(name='spaces/left',spaceType='GROUP_CHAT',displayName='Left group'))
        self.run_sync('spaces','')
        self.assertIn('spaces/left',[s['name'] for s in self.chat.spaces()],'it returns when Google lists it again')
    def test_a_limited_list_marks_nothing_missing(self):
        pages={'0':dict(spaces=[dict(name='spaces/a')],nextPageToken='1'),'1':dict(spaces=[dict(name='spaces/b')])}
        self.google.handler=lambda resource,query:pages[query.get('pageToken','0')]
        self.run_sync('spaces','')
        with patch('app.google_chat.MAX_SPACES',1):
            self.run_sync('spaces','')
        self.assertEqual(sorted(s['name'] for s in self.chat.spaces()),['spaces/a','spaces/b'])
    def test_a_run_older_than_a_day_starts_again(self):
        remote=Remote();self.google.handler=remote;remote.add(5,'Now')
        old=dict(latest=None,run=dict(mode='recent',since='2026-01-01T00:00:00+00:00',upper='2026-01-02T00:00:00+00:00',page='expired-token',
                 pending=[],count=0,started=0),history={})
        self.chat._save(self.google.uid,SPACE,old)
        self.run_sync()
        self.assertNotIn('pageToken',remote.queries[0]);self.assertEqual([m['body'] for m in self.chat.conversation(SPACE)],['Now'])


class ChatIdentityTests(unittest.TestCase):
    """Chat PR 3 (2026-12-20): the signed-in person by user id, and people grouped by id with their newest name."""
    setUp=ChatSyncTests.setUp
    run_sync=ChatSyncTests.run_sync
    def test_the_signed_in_person_is_the_user_id_of_the_account(self):
        self.assertEqual(self.chat.status()['self_id'],'users/'+self.google.uid)
    def test_people_are_grouped_by_id_with_the_newest_name_and_you_are_marked(self):
        def sent(key,sender_id,name,minutes):
            row=message(SPACE+'/messages/'+key,'Synthetic '+key);row['sender']=dict(name=sender_id,displayName=name)
            row['createTime']=(dt.datetime.now(dt.timezone.utc)-dt.timedelta(minutes=minutes)).isoformat();return row
        rows=[sent('a','users/1','Maria',50),sent('b','users/1','Maria Ivanova',10),sent('c','users/2','Maria',30),
              sent('d','users/'+self.google.uid,'Synthetic owner',20)]
        self.google.handler=lambda resource,query:dict(spaces=[dict(name=SPACE,spaceType='GROUP_CHAT')]) if resource=='spaces' else dict(messages=rows)
        self.run_sync('spaces','');self.run_sync()
        people={p['id']:p for p in self.chat.spaces()[0]['people']}
        self.assertEqual(people['users/1']['name'],'Maria Ivanova','the newest name of one id')
        self.assertEqual(people['users/2']['name'],'Maria','another person with the same first name stays apart')
        self.assertTrue(people['users/'+self.google.uid]['me']);self.assertFalse(people['users/1']['me'])
        self.assertEqual(people['users/1']['messages'],2)


class ChatServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.google=FakeChatGoogle();self.service=MeetingService(Path(self.tmp.name),Path(__file__).resolve().parents[1],google=self.google)
        self.addCleanup(self.service.close)
        self.sync()
    def sync(self):self.service.chat.start('messages',SPACE);self.service.chat.thread.join(5)
    def propose(self):
        record=self.service.chat.detail(NAME)
        return self.service.chat_proposal(NAME,record['revision'],'Review synthetic backups')
    def test_proposal_has_stable_message_thread_evidence_and_no_ai_permission(self):
        result=self.propose();again=self.propose()
        self.assertEqual(result,again);self.assertEqual(self.service.items.items,{})
        source=next(iter(self.service.items.data['sources'].values()))
        self.assertEqual((source['provider'],source['account'],source['external_id']),('google_chat',self.google.uid,NAME))
        self.assertFalse(source['ai_export_allowed'])
        ev=next(iter(self.service.items.data['source_evidence'].values()))
        self.assertEqual(ev['locator']['thread'],SPACE+'/threads/thread1')
    def test_edit_stales_pending_proposals_and_does_not_change_accepted_task_status(self):
        result=self.propose();p=self.service.items.data['proposals'][result['proposals'][0]]
        graph=WorkGraph(self.service.items)
        accepted=graph.review(p['id'],p['revision'],'accept')
        item=accepted['result_id']
        self.google.value=dict(self.google.value,text='Changed synthetic backup request.',lastUpdateTime=dt.datetime.now(dt.timezone.utc).isoformat())
        self.sync()
        self.assertEqual(self.service.items.items[item]['status'],'open')
        record=self.service.chat.detail(NAME)
        newer=self.service.chat_proposal(NAME,record['revision'],'Updated backup review')
        self.google.value=dict(self.google.value,text='Changed once more.',lastUpdateTime=dt.datetime.now(dt.timezone.utc).isoformat())
        self.sync()
        self.assertEqual(self.service.items.data['proposals'][newer['proposals'][0]]['state'],'stale')
    def test_consecutive_messages_are_one_source_in_reading_order(self):
        # People write one request as several short messages; a selection is one source (2026-11-23).
        from app import task_draft
        now=dt.datetime.now(dt.timezone.utc)
        def row(n,text,who,minutes):
            return dict(name=SPACE+'/messages/b'+str(n),text=text,createTime=(now-dt.timedelta(minutes=minutes)).isoformat(),
                        sender=dict(name='users/'+who,displayName=who.title()),thread=dict(name=SPACE+'/threads/thread1'))
        rows=[row(3,'before Friday please',"ana",1),row(1,'Hi team',"ana",3),row(2,'update the print queue config',"ana",2),row(4,'ok, I will check',"ben",0)]
        self.google.handler=lambda resource,query:dict(messages=rows) if resource.endswith('/messages') else rows[0]
        self.service.chat.start('messages',SPACE,True);self.service.chat.thread.join(5)
        names=[SPACE+'/messages/b'+str(n) for n in (1,2,3)]
        revisions=[self.service.chat.detail(n)['revision'] for n in names]
        body=dict(provider='chat',name=names[0],names=names,revisions=revisions)
        preview=task_draft.preview(self.service,body)
        self.assertEqual(preview['source_excerpt'],'Hi team\nupdate the print queue config\nbefore Friday please')
        self.assertEqual(preview['suggested_title'],'update the print queue config')
        # Several senders get name prefixes; the title is still the request.
        both=dict(body,names=names+[SPACE+'/messages/b4'],revisions=revisions+[self.service.chat.detail(SPACE+'/messages/b4')['revision']])
        mixed=task_draft.preview(self.service,both)
        self.assertTrue(mixed['source_excerpt'].startswith('Ana: Hi team\n'));self.assertTrue(mixed['source_excerpt'].endswith('Ben: ok, I will check'))
        self.assertEqual(mixed['suggested_title'],'update the print queue config')
        result=self.service.chat_proposal(names[0],None,'Update the print queue config',names=names,revisions=revisions)
        source=next(s for s in self.service.items.data['sources'].values() if s['external_id']==names[0])
        self.assertEqual(source['provider'],'google_chat')
        ev=self.service.items.data['source_evidence']
        quote=next(e for e in ev.values() if e['locator'].get('messages')==names)
        self.assertIn('update the print queue config',quote['quote'])
        self.assertTrue(result['proposals'])
        # A changed message, another conversation or a wrong first name is refused.
        with self.assertRaises(WorkItemConflict):self.service.chat_proposal(names[0],None,'x',names=names,revisions=revisions[::-1])
        with self.assertRaises(WorkItemConflict):task_draft.preview(self.service,dict(body,revisions=revisions[::-1]))
        with self.assertRaises(ValueError):self.service.chat_proposal(names[1],None,'x',names=names,revisions=revisions)
        with self.assertRaises(ValueError):self.service.chat.selection(names*11)

    def test_deleted_source_blocks_accept_and_retains_history(self):
        result=self.propose();p=self.service.items.data['proposals'][result['proposals'][0]]
        self.google.value=dict(name=NAME,deleteTime=dt.datetime.now(dt.timezone.utc).isoformat())
        self.service.chat.start('refresh',NAME);self.service.chat.thread.join(5)
        with self.assertRaises(WorkItemConflict):WorkGraph(self.service.items).review(p['id'],p['revision'],'accept')
        with self.assertRaises(ValueError):self.propose()
        self.assertEqual(len(self.service.items.data['source_revisions']),1)
    def test_cache_clear_keeps_portable_graph_source(self):
        self.propose();self.service.chat.clear(self.google.uid)
        self.assertEqual(self.service.chat.messages(SPACE),[])
        self.assertEqual(len(self.service.items.data['proposals']),1)
        from app import backup
        with backup.snapshot(self.service.library.root,guard=self.service._snapshot_guard) as (frozen,_):
            self.assertFalse((frozen/'chat-cache.sqlite3').exists())
            portable=json.loads((frozen/'items.json').read_text())
            self.assertTrue(portable['sources'])


class ChatHTTPTests(unittest.TestCase):
    setUp=test_http.HTTPTests.setUp;tearDown=test_http.HTTPTests.tearDown;request=test_http.HTTPTests.request
    def test_routes_require_session_origin_and_make_manual_proposals(self):
        self.assertEqual(self.request('/api/chat',headers={})[0],403)
        self.assertEqual(self.request('/api/chat/sync',dict(space=SPACE),headers=dict(self.headers,Origin='https://example.invalid'))[0],403)
        self.assertEqual(self.request('/api/chat')[0],200)
        fake=FakeChatGoogle();self.service.google=fake;self.service.chat.google=fake
        self.assertEqual(self.request('/api/chat/discover',{})[0],200);self.service.chat.thread.join(5)
        self.assertEqual(self.request('/api/chat/sync',dict(space=SPACE))[0],200);self.service.chat.thread.join(5)
        _,raw,_=self.request('/api/chat/message?name='+NAME);record=json.loads(raw)
        body=dict(name=NAME,revision=record['revision'],title='Synthetic task')
        self.assertEqual(self.request('/api/chat/propose',body)[0],200)
        self.assertEqual(self.request('/api/chat/propose',dict(body,revision='stale'))[0],409)
