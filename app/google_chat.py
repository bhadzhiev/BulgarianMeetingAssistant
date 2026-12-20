"""Selected-space Google Chat polling. GET-only, bounded and independent of AI."""
from contextlib import closing
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import threading
import time

from .google_calendar import CalendarError
from .work_items import canonical

SPACE = re.compile(r'spaces/[A-Za-z0-9_-]{1,128}')
MESSAGE = re.compile(r'spaces/[A-Za-z0-9_-]{1,128}/messages/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}')
# New messages and older history are two separate reads (2026-12-20). A sync reads from the newest time it covered
# (less two days, so recent edits and deletions arrive) up to now, newest first; history is a continuation below the
# oldest saved message and can never hold back new messages. Before, both shared one 30-day window: an unfinished
# window kept its old end and missed every newer message, while the list showed newer activity.
PAGE_SIZE, MAX_MESSAGES = 100, 200
RECENT_LIMIT, OLDER_BATCH, OVERLAP_DAYS, READER_LIMIT = 500, 200, 2, 1000
# A failed sync waits before the next automatic try: one minute, then twice as long each time, at most 30 minutes.
# A run older than a day starts again, because Google page tokens do not last (2026-12-20).
RETRY_FIRST, RETRY_MAX, RUN_AGE = 60, 1800, 86400
# One refresh reads the whole conversation list (2026-11-23). One page per run missed new group chats on a later
# page, because Google does not list spaces by activity.
MAX_SPACES, RECENT_DAYS, RECENT_FETCH = 500, 30, 40
MAX_SELECTION = 30


def timestamp(value):
    if not isinstance(value,str): raise ValueError('Invalid Chat timestamp')
    parsed=dt.datetime.fromisoformat(value.replace('Z','+00:00'))
    if parsed.tzinfo is None: raise ValueError('Chat timestamps need a timezone')
    return parsed.timestamp()


def message_record(message, space, expected=None):
    name=message.get('name')
    if not isinstance(name,str) or not MESSAGE.fullmatch(name) or name.rsplit('/messages/',1)[0]!=space or expected and name!=expected:
        raise ValueError('Chat message identity did not match the selected conversation')
    deleted=bool(message.get('deleteTime') or message.get('deletionMetadata'))
    body='' if deleted else message.get('text','')
    if not isinstance(body,str) or len(body)>100000:
        raise ValueError('Chat message text exceeds the local limit')
    created=message.get('createTime')
    date=timestamp(created or message.get('deleteTime')) if created or message.get('deleteTime') else 0
    if not deleted and not created:raise ValueError('Chat message has no creation time')
    sender=message.get('sender',{})
    thread=message.get('thread',{}).get('name','')
    if thread and (not isinstance(thread,str) or not thread.startswith(space+'/threads/')):
        raise ValueError('Chat thread belongs to another conversation')
    content=dict(name=name,text=body,createTime=created,lastUpdateTime=message.get('lastUpdateTime'),
                 deleteTime=message.get('deleteTime'),deleted=deleted,sender=sender.get('name',''),thread=thread)
    return dict(name=name,space=space,thread=thread,date=date,sender=sender.get('displayName') or sender.get('name','Unknown sender'),
                sender_id=sender.get('name',''),body=body,available=not deleted,revision=hashlib.sha256(canonical(content).encode()).hexdigest(),
                fetched_at=time.time(),updated=message.get('lastUpdateTime'))


class ChatSync:
    def __init__(self,root,google,priority=lambda:False,on_message=lambda *args:None,on_unavailable=lambda *args:None):
        self.path=Path(root)/'chat-cache.sqlite3'
        self.google,self.priority,self.on_message,self.on_unavailable=google,priority,on_message,on_unavailable
        self.lock=threading.RLock();self.cancel=threading.Event();self.thread=None
        self.job=dict(running=False,status='idle',error=None)
        with closing(self.connect()) as db:
            db.executescript('''CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,label TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS spaces(account TEXT,name TEXT,document TEXT,PRIMARY KEY(account,name));
                CREATE TABLE IF NOT EXISTS state(account TEXT,space TEXT,document TEXT,PRIMARY KEY(account,space));
                CREATE TABLE IF NOT EXISTS messages(account TEXT,name TEXT,space TEXT,date REAL,summary TEXT,document TEXT,PRIMARY KEY(account,name));
                CREATE INDEX IF NOT EXISTS chat_space_date ON messages(account,space,date DESC);''')
        self.path.chmod(0o600)
    def connect(self):return sqlite3.connect(self.path,timeout=5)
    def _account(self):
        status=self.google.status()
        if not status.get('connected') or not status.get('capabilities',{}).get('chat') or not status.get('chat_account_id'):
            raise CalendarError('Connect Google Chat read-only permission first.')
        return status['chat_account_id']
    def _check(self,account):
        if self.cancel.is_set():raise InterruptedError('cancelled')
        if self.priority():raise InterruptedError('paused for recording or processing')
        if self._account()!=account:raise InterruptedError('Google account changed; sync again')
    def _get(self,account,resource,query=None):
        self._check(account)
        result=self.google.chat_get(resource,query,expected_account=account)
        self._check(account)
        if not isinstance(result,dict):raise ValueError('Invalid Chat response')
        return result
    def _state(self,account,space):
        with closing(self.connect()) as db:
            row=db.execute('SELECT document FROM state WHERE account=? AND space=?',(account,space)).fetchone()
        state=json.loads(row[0]) if row else {}
        return self._upgrade(state) if space else state
    @staticmethod
    def _upgrade(state):
        """A state from before 2026-12-20 had one window. A finished window covered everything up to its end; an
        unfinished one is dropped, so the next sync reads the newest messages first."""
        if not state or 'latest' in state:return state
        done=bool(state.get('complete'))
        return dict(latest=state.get('upper') if done else None,last_sync=state.get('last_sync') if done else None,
                    history=dict(cutoff=state.get('cutoff'),before=None,page=None,complete=done and not state.get('limited')),limited=False)
    def _label(self,account):
        status=self.google.status()
        return status.get('account',account) if status.get('chat_account_id')==account else account
    def _save(self,account,space,state,record=None):
        with closing(self.connect()) as db,db:
            db.execute('INSERT OR REPLACE INTO accounts VALUES (?,?)',(account,self._label(account)))
            if record:
                summary={key:record[key] for key in ('name','space','thread','date','sender','available','revision','fetched_at')}
                summary['excerpt']=record['body'][:160]
                db.execute('INSERT OR REPLACE INTO messages VALUES (?,?,?,?,?,?)',(account,record['name'],space,record['date'],canonical(summary),canonical(record)))
            db.execute('INSERT OR REPLACE INTO state VALUES (?,?,?)',(account,space,canonical(state)))
    @staticmethod
    def self_id(account):
        """The signed-in person in Chat: Google Chat names a person users/<id>, with the same id as the Google account
        (OpenID sub) that Atlanta keeps for the Chat connection. No guess from names, no extra permission."""
        return 'users/'+account if account else ''
    def status(self):
        google=self.google.status();account=google.get('chat_account_id','')
        with self.lock:job=dict(self.job)
        with closing(self.connect()) as db:
            accounts=[dict(id=row[0],label=row[1]) for row in db.execute('SELECT id,label FROM accounts ORDER BY label')]
            rows=db.execute('SELECT space,document FROM state WHERE account=?',(account,)).fetchall()
        states={space:{key:value for key,value in (self._upgrade(json.loads(document)) if space else json.loads(document)).items() if key not in ('pending','run')} for space,document in rows}
        return dict(connected=bool(google.get('capabilities',{}).get('chat') and account),account=google.get('account',''),
                    account_id=account,self_id=self.self_id(account),cached_accounts=accounts,states=states,job=job)
    def spaces(self):
        """Known conversations with their cached participants and latest activity, newest first."""
        account=self._account();self_id=self.self_id(account)
        with closing(self.connect()) as db:
            spaces=[space for space in (json.loads(row[0]) for row in db.execute('SELECT document FROM spaces WHERE account=? ORDER BY name',(account,))) if not space.get('missing')]
            stats={row[0]:dict(count=row[1],last=row[2]) for row in db.execute('SELECT space,count(*),max(date) FROM messages WHERE account=? GROUP BY space',(account,))}
            people={}
            for space,sender,count in db.execute("SELECT space,json_extract(summary,'$.sender'),count(*) FROM messages WHERE account=? GROUP BY space,2 ORDER BY 3 DESC",(account,)):
                people.setdefault(space,[]).append(sender)
            # People by their Chat user id (2026-12-20): two people may share a name, and a name may change. Each id
            # keeps its newest display name; the signed-in person is marked by id, not guessed from names.
            ids={}
            for space,sender_id,name,count in db.execute("""SELECT space,json_extract(document,'$.sender_id'),
                    (SELECT json_extract(m2.document,'$.sender') FROM messages m2 WHERE m2.account=m.account AND m2.space=m.space
                     AND json_extract(m2.document,'$.sender_id')=json_extract(m.document,'$.sender_id') ORDER BY m2.date DESC LIMIT 1),count(*)
                    FROM messages m WHERE account=? AND json_extract(document,'$.sender_id')!='' GROUP BY space,2 ORDER BY 4 DESC""",(account,)):
                ids.setdefault(space,[]).append(dict(id=sender_id,name=name or sender_id,messages=count,me=sender_id==self_id))
        for space in spaces:
            # The latest activity is Google's lastActiveTime or the newest cached message, whichever is newer.
            space.update(count=stats.get(space['name'],{}).get('count',0),last=max(stats.get(space['name'],{}).get('last') or 0,space.get('active') or 0),participants=people.get(space['name'],[]),people=ids.get(space['name'],[]))
        return sorted(spaces,key=lambda s:(-s['last'],s['label'].casefold()))
    def conversation(self,space):
        """The cached messages of one conversation in reading order, with their full text."""
        if not isinstance(space,str) or not SPACE.fullmatch(space):raise ValueError('Invalid Chat space')
        account=self._account()
        with closing(self.connect()) as db:
            rows=db.execute('SELECT document FROM messages WHERE account=? AND space=? ORDER BY date DESC LIMIT ?',(account,space,READER_LIMIT)).fetchall()
        return [json.loads(row[0]) for row in reversed(rows)]
    def messages(self,space):
        if not isinstance(space,str) or not SPACE.fullmatch(space):raise ValueError('Invalid Chat space')
        account=self._account()
        with closing(self.connect()) as db:
            return [json.loads(row[0]) for row in db.execute('SELECT summary FROM messages WHERE account=? AND space=? ORDER BY date DESC LIMIT 200',(account,space))]
    def detail(self,name,expected_account=None):
        if not isinstance(name,str) or not MESSAGE.fullmatch(name):raise ValueError('Invalid Chat message')
        account=self._account()
        if expected_account is not None and account!=expected_account:raise CalendarError('The Chat account changed. Reopen the message.')
        with closing(self.connect()) as db:
            row=db.execute('SELECT document FROM messages WHERE account=? AND name=?',(account,name)).fetchone()
        if not row:raise ValueError('This Chat message is not cached. Sync the conversation.')
        return json.loads(row[0])
    def selection(self,names,revisions=None,expected_account=None):
        """Consecutive messages of one conversation as one task source (2026-11-23): people often write one
        request as several short messages. The text keeps the reading order; several senders get name prefixes."""
        if (not isinstance(names,list) or not 1<=len(names)<=MAX_SELECTION or len(set(names))!=len(names)
                or not all(isinstance(name,str) for name in names)):
            raise ValueError(f'Select 1 to {MAX_SELECTION} Chat messages')
        records=[self.detail(name,expected_account=expected_account) for name in names]
        if len({record['space'] for record in records})!=1:raise ValueError('Select messages from one conversation')
        if any(not record['available'] or not record['body'] for record in records):raise ValueError('A selected Chat message is unavailable')
        if revisions is not None and revisions!=[record['revision'] for record in records]:
            raise CalendarError('A selected Chat message changed. Select the messages again.')
        order=sorted(records,key=lambda record:record['date'])
        senders=list(dict.fromkeys(record['sender'] for record in order))
        body='\n'.join((record['sender']+': ' if len(senders)>1 else '')+record['body'] for record in order)
        return dict(records=order,body=body,senders=senders)
    def start(self,kind,resource='',restart=False):
        if kind not in {'spaces','messages','older','refresh'} or type(restart) is not bool:raise ValueError('Invalid Chat sync action')
        if kind in {'messages','older'} and (not isinstance(resource,str) or not SPACE.fullmatch(resource)):raise ValueError('Choose a Chat space')
        if kind=='refresh' and (not isinstance(resource,str) or not MESSAGE.fullmatch(resource)):raise ValueError('Invalid Chat message')
        account=self._account()
        with self.lock:
            if self.thread and self.thread.is_alive():raise ValueError('A Chat sync is already running')
            if self.priority():raise ValueError('Stop recording/processing before syncing Google Chat')
            self.cancel.clear();self.job=dict(running=True,status='syncing '+kind,error=None,kind=kind,space=resource if kind in {'messages','older'} else '')
            self.thread=threading.Thread(target=self._run,args=(account,kind,resource,restart),daemon=True)
            self.thread.start()
        return self.status()
    def _run(self,account,kind,resource,restart):
        # The state of the conversation (or of the list, key '') keeps its last error and when to try again (2026-12-20).
        key=resource if kind in {'messages','older'} else '' if kind=='spaces' else None
        try:
            if kind=='spaces':self._discover(account,restart)
            elif kind=='messages':self._messages(account,resource,restart);self._done({})
            elif kind=='older':self._older(account,resource);self._done({})
            else:self._refresh(account,resource)
            if key is not None:self._mark(account,key,None)
        except InterruptedError as exc:
            with self.lock:self.job=dict(running=False,status=str(exc),error=None,kind=kind,space=key or '',finished_at=time.time())
        except Exception as exc:
            if key is not None:
                try:self._mark(account,key,str(exc) if isinstance(exc,CalendarError) else 'Chat data could not be processed.')
                except Exception:pass
            if isinstance(exc,CalendarError) and getattr(exc,'status',None) in {403,404} and kind!='spaces':
                try:
                    self._check(account)
                    with self.lock:
                        self.on_unavailable(account,resource if kind=='refresh' else resource+'/')
                        self._unavailable(account,resource,kind=='refresh')
                except Exception:pass
            with self.lock:self.job=dict(running=False,status='error',error=str(exc) if isinstance(exc,CalendarError) else 'Chat data could not be processed. Atlanta tries again later.',kind=kind,space=key or '',finished_at=time.time())
    def _done(self,state):
        with self.lock:self.job=dict(self.job,running=False,status='synced',error=None,finished_at=time.time())
    def _mark(self,account,key,error):
        """Clear the error after a success; after a failure keep it with the time of the next automatic try."""
        state=self._state(account,key)
        if error is None:
            if not state.get('sync_error'):return
            state.pop('sync_error',None)
        else:
            tries=(state.get('sync_error') or {}).get('tries',0)+1
            state['sync_error']=dict(message=error[:300],at=time.time(),tries=tries,retry_after=time.time()+min(RETRY_MAX,RETRY_FIRST*2**(tries-1)))
        self._save(account,key,state)
    def _discover(self,account,restart):
        found,page=[],None
        while True:
            query=dict(pageSize=50)
            if page:query['pageToken']=page
            result=self._get(account,'spaces',query)
            records=result.get('spaces',[])
            if not isinstance(records,list) or len(records)>50:raise ValueError('Invalid Chat spaces page')
            for row in records:
                name=row.get('name')
                if not isinstance(name,str) or not SPACE.fullmatch(name):raise ValueError('Invalid Chat space identity')
                try:active=timestamp(row['lastActiveTime']) if row.get('lastActiveTime') else 0
                except ValueError:active=0
                found.append(dict(name=name,label=row.get('displayName') or name,type=row.get('spaceType','UNKNOWN'),active=active,fetched_at=time.time()))
            page=result.get('nextPageToken')
            if not page or len(found)>=MAX_SPACES:break
        limited=bool(page) or len(found)>MAX_SPACES
        found=found[:MAX_SPACES]
        state=dict(count=len(found),page=None,complete=True,limited=limited,last_sync=time.time())
        self._check(account)
        with closing(self.connect()) as db,db:
            db.execute('INSERT OR REPLACE INTO accounts VALUES (?,?)',(account,self._label(account)))
            db.executemany('INSERT OR REPLACE INTO spaces VALUES (?,?,?)',[(account,row['name'],canonical(row)) for row in found])
            # A conversation Google no longer lists (left or removed) is marked, not deleted: its cache and links stay.
            if not limited:
                listed={row['name'] for row in found}
                for name,document in db.execute('SELECT name,document FROM spaces WHERE account=?',(account,)).fetchall():
                    if name not in listed:
                        gone=json.loads(document)
                        if not gone.get('missing'):
                            gone['missing']=True;db.execute('INSERT OR REPLACE INTO spaces VALUES (?,?,?)',(account,name,canonical(gone)))
            db.execute('INSERT OR REPLACE INTO state VALUES (?,?,?)',(account,'',canonical(state)))
            synced={row[0]:self._upgrade(json.loads(row[1])).get('last_sync') or 0 for row in db.execute('SELECT space,document FROM state WHERE account=? AND space!=?',(account,''))}
        # A conversation active in the last 30 days gets its new messages now: one without a local copy, and one whose
        # Google activity is newer than its last sync (2026-12-20). Before, a conversation synced once never refreshed
        # from the list. A group chat without a name then shows its people, not a space ID (2026-11-23).
        since=time.time()-RECENT_DAYS*86400
        recent=sorted((row for row in found if row['active']>=since and row['active']>synced.get(row['name'],0)),key=lambda row:-row['active'])[:RECENT_FETCH]
        for index,row in enumerate(recent,1):
            with self.lock:self.job=dict(running=True,status=f'syncing recent conversations · {index} of {len(recent)}',error=None)
            self._messages(account,row['name'],False)
        self._done(state)
    def _page(self,account,space,run,limit):
        """One page of the current run. The records wait in the state as pending until each one is committed, so an
        interrupted run resumes without reading the page again. It returns the token of the next page, or None."""
        if not run.get('fetched'):
            query=dict(pageSize=PAGE_SIZE,orderBy='createTime desc',showDeleted='true',
                       filter=f'createTime > "{run["since"]}" AND createTime < "{run["upper"]}"')
            if run.get('page'):query['pageToken']=run['page']
            result=self._get(account,space+'/messages',query)
            rows=result.get('messages',[])
            if not isinstance(rows,list) or len(rows)>PAGE_SIZE:raise ValueError('Invalid Chat messages page')
            records=[message_record(row,space) for row in rows]
            remaining=max(0,limit-run['count'])
            run.update(pending=records[:remaining],next=result.get('nextPageToken'),cut=len(records)>remaining,fetched=True)
            self._save_run(account,space,run)
        for record in list(run['pending']):
            with self.lock:
                self._check(account);self.on_message(account,record)
                run['pending'].pop(0);run['count']+=1
                if record['date']:run['oldest']=min(run.get('oldest') or record['date'],record['date'])
                self._save_run(account,space,run,record)
        token=run.get('next')
        if run.get('cut') or token and run['count']>=limit:
            run['limited']=True;return None
        run.update(page=token,fetched=False,next=None)
        if token:self._save_run(account,space,run)
        return token
    def _save_run(self,account,space,run,record=None):
        state=self._state(account,space);state['run']=run;self._save(account,space,state,record)
    def _messages(self,account,space,restart):
        """New messages: from the newest time covered (less the overlap) up to now, newest first, every page."""
        state=self._state(account,space)
        if restart:state=dict(history=state.get('history') or {})
        run=state.get('run') if (state.get('run') or {}).get('mode')=='recent' and not restart and time.time()-(state['run'].get('started') or 0)<RUN_AGE else None
        if not run:
            upper=dt.datetime.now(dt.timezone.utc)
            latest=state.get('latest')
            since=(dt.datetime.fromisoformat(latest)-dt.timedelta(days=OVERLAP_DAYS)) if latest else upper-dt.timedelta(days=RECENT_DAYS)
            run=dict(mode='recent',since=since.isoformat(),upper=upper.isoformat(),page=None,pending=[],count=0,started=time.time())
            state['run']=run;self._save(account,space,state)
        while self._page(account,space,run,RECENT_LIMIT):pass
        state=self._state(account,space);state.pop('run',None)
        history=state.get('history') or {}
        history.setdefault('cutoff',run['since']);history.setdefault('complete',False);history.setdefault('page',None);history.setdefault('before',None)
        if not history['cutoff'] or dt.datetime.fromisoformat(run['since'])<dt.datetime.fromisoformat(history['cutoff']):history['cutoff']=run['since']
        # The run stopped at its limit with older messages left in its window: history goes on below the oldest one read.
        if run.get('limited'):
            oldest=dt.datetime.fromtimestamp(run['oldest'],dt.timezone.utc).isoformat() if run.get('oldest') else run['upper']
            history.update(before=oldest,page=None,complete=False)
        state.update(history=history,limited=bool(run.get('limited')),latest=run['upper'],last_sync=time.time())
        self._save(account,space,state)
    def _older(self,account,space):
        """Older history: below the oldest saved message (or the gap a limited run left), down to the history cutoff,
        one batch per call. It never changes the newest time covered."""
        state=self._state(account,space)
        history=state.get('history') or {}
        if not state.get('latest'):
            raise ValueError('Sync the new messages of this conversation first.')
        if history.get('complete'):return
        run=state.get('run') if (state.get('run') or {}).get('mode')=='older' and time.time()-(state['run'].get('started') or 0)<RUN_AGE else None
        if not run:
            before=history.get('before')
            if not before:
                with closing(self.connect()) as db:
                    oldest=db.execute('SELECT min(date) FROM messages WHERE account=? AND space=? AND date>0',(account,space)).fetchone()[0]
                before=dt.datetime.fromtimestamp(oldest,dt.timezone.utc).isoformat() if oldest else state['latest']
            run=dict(mode='older',since=history.get('cutoff') or (dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=RECENT_DAYS)).isoformat(),
                     upper=before,page=history.get('page'),pending=[],count=0,started=time.time())
            state['run']=run;self._save(account,space,state)
        while self._page(account,space,run,OLDER_BATCH):pass
        state=self._state(account,space);state.pop('run',None);history=state.get('history') or {}
        if run.get('limited'):
            oldest=dt.datetime.fromtimestamp(run['oldest'],dt.timezone.utc).isoformat() if run.get('oldest') else run['upper']
            history.update(before=oldest,page=None,complete=False)
        else:history.update(before=None,page=None,complete=True)
        state['history']=history;self._save(account,space,state)
    def _refresh(self,account,name):
        space=name.rsplit('/messages/',1)[0]
        try:record=message_record(self._get(account,name),space,expected=name)
        except CalendarError as exc:
            if getattr(exc,'status',None) not in {403,404}:raise
            with self.lock:
                self._check(account);self.on_unavailable(account,name)
                self._unavailable(account,name,True)
            self._done({});return
        with self.lock:
            self._check(account);self.on_message(account,record)
            self._save(account,space,self._state(account,space),record)
        self._done({})
    def _unavailable(self,account,resource,is_message):
        with closing(self.connect()) as db:
            rows=db.execute('SELECT document FROM messages WHERE account=? AND '+('name' if is_message else 'space')+'=?',(account,resource)).fetchall()
        for row in rows:
            record=json.loads(row[0]);record.update(available=False,body='',fetched_at=time.time())
            self._save(account,record['space'],self._state(account,record['space']),record)

    def stop(self):self.cancel.set();return self.status()
    def clear(self,account):
        if not isinstance(account,str) or not account:raise ValueError('Choose a cached Chat account')
        with self.lock:
            if self.thread and self.thread.is_alive():raise ValueError('Cancel Chat sync and wait before clearing the cache')
            with closing(self.connect()) as db,db:
                for table in ('messages','spaces','state'):db.execute(f'DELETE FROM {table} WHERE account=?',(account,))
                db.execute('DELETE FROM accounts WHERE id=?',(account,))
        return self.status()
    def close(self):
        self.cancel.set()
        if self.thread:self.thread.join(timeout=1)
