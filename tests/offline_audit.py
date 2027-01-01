"""Offline browser test, Chromium 141. Record real traffic separately from cache hits."""
from collections import deque
import time, threading, json, os, gzip, sys
from pathlib import Path
from http.server import ThreadingHTTPServer
now=time.perf_counter

def _block_summary(audit):
 """Only after external block fails. See offline-block.test.cjs for the wire format."""
 from collections import Counter
 import re
 rows=audit.rows
 local=audit.url+'/'
 # Count exact URLs before assigning labels. Context failures include local requests.
 a=Counter(r[4] for r in rows if r[2]=='req' and not r[4].startswith((local,'data:')))
 b=Counter(r[3] for r in rows if r[2]=='route' and not r[3].startswith(local))
 c=Counter(r[3] for r in rows if r[2]=='fail' and r[4]=='net::ERR_FAILED')
 bad=[u for u in (a|b|c) if a[u]!=b[u] or b[u]!=c[u]]
 left=sum(a[u]!=b[u] for u in bad)
 scope=audit.scope
 head=dict(scope=scope if re.fullmatch('[0-9]{1,12}-[0-9]{1,24}',scope) else '?',
           rows=[0,len(rows)-1],ABC=[sum(x.values()) for x in (a,b,c)],
           AB=left,BC=sum(b[u]!=c[u] for u in bad),BC_recomputed_only=bool(left),urls=len(bad))
 pos={'req':4,'route':3,'fail':3,'dispatch':4,'routed':3,'resp':6,'complete':4}
 groups={u:[] for u in bad}
 for i,r in enumerate(rows):
  tag=r[2]
  if tag in ('cut','again','contextClosed'):head[tag]=i
  if tag in pos and r[pos[tag]] in groups:groups[r[pos[tag]]].append((i,r))
 def error(e):
  return {None:'none','net::ERR_FAILED':'failed','net::ERR_ABORTED':'aborted',
          'net::ERR_INTERNET_DISCONNECTED':'offline'}.get(e,'other')
 def detail(u,num):
  # Each event carries its row index. Equal N/F numbers join only within one URL
  # and page session. A route or context fail has no ID. Never guess by order.
  net={};fetch={};events=[];fail=Counter()
  def alias(table,key):
   if key is None or key=='':return '?'
   return table.setdefault(key,len(table)+1)
  for i,r in groups[u]:
   tag=r[2]
   if tag=='fail':
    fail[error(r[4])]+=1;v=['fail',error(r[4])]
   elif tag=='route':v=['route']
   elif r[-2:]!=[audit.scope,audit.target]:v=[tag,'?']
   elif tag=='dispatch':v=['abort' if r[5]=='abort' else 'unknown',alias(net,r[6]),alias(fetch,r[3])]
   elif tag=='routed':v=['ack',alias(fetch,r[4])]
   else:
    v=[tag,alias(net,r[3])]
    if tag=='complete':v.append(error(r[5]))
   events.append([i,*v])
  kind='local' if u.startswith(local) else 'data' if u.startswith('data:') else 'external'
  return dict(url=num,kind=kind,ABC=[a[u],b[u],c[u]],diff=[a[u]-b[u],b[u]-c[u]],
              failures=fail,N=len(net),F=len(fetch),events=events)
 # Keep the header intact even in captured Node stderr. Bound whole records,
 # including the prefix and a possible Windows CRLF. No raw IDs or URL text.
 details=[]
 def render():
  head['omitURLs']=len(bad)-len(details)
  head['omitRows']=total-sum(len(d['events']) for d in details)
  return 'R2_BLOCK '+json.dumps(dict(head,details=details),separators=(',',':'))+'\n'
 total=sum(map(len,groups.values()))
 for num,u in enumerate(bad[:8],1):
  d=detail(u,num)
  keep=[]
  for e in d['events']:
   if any(type(x)==int and x>4 for x in e[2:]):continue
   if len(keep)<32:keep.append(e)
  d['omit']=len(d['events'])-len(keep)
  d['omitN']=d['N']-len({e[2] for e in keep if e[1] in ('req','resp','complete','abort','unknown') and e[2]!='?'})
  d['omitF']=d['F']-len({e[-1] for e in keep if e[1] in ('ack','abort','unknown') and e[-1]!='?'})
  d['events']=keep
  details.append(d)
  if len(render())>8191:
   details.pop();break
 return render()

def _reason(value,allowed):
 return value if value in allowed else ('unknown' if value is None else 'other')

def _route_summary(a,exc):
 """Failure only. weekly-routing-diagnostic.test.cjs covers the ASCII wire limit.
 Each event: seq, ms from cut (or first row), kind, URL/Fetch/Network aliases.
 Counts preserve duplicates. Unscoped route/fail are URL totals only.
 """
 from collections import Counter,defaultdict
 reason=exc.args[0] if isinstance(exc,AssertionError) and exc.args else None
 hint=None
 if isinstance(reason,tuple):
  if len(reason)>1:hint=reason[-1] if reason[0]=='orphan' else reason[1]
  reason=reason[0]
 if reason=='external block':return
 direct=('routing mismatch','interception session','outside interception session','dispatch',
         'route ack','abort ledger','duplicate network id','no pre-send abort',
         'missing external terminal','external result')
 related=('empty id','session mismatch','event schema','duplicate start','orphan','after terminal',
          'duplicate response','terminal URL','response mismatch','terminal timestamp','pending snapshot')
 phases='cut offline res resResponse again againResponse restore restored exitPage closeStart contextClosed receiveEnd finish'.split()
 marks=dict.fromkeys(phases)
 names={'req':4,'resp':6,'complete':4,'dispatch':4,'routed':3,'route':3,'fail':3}
 aliases=defaultdict(dict)
 def key(kind,v):
  if not v:return None
  d=aliases[kind]
  return d.setdefault(v,kind+str(len(d)+1))
 urls=defaultdict(Counter);ids=defaultdict(Counter);events=[];errors=[];foreign=Counter()
 for r in a.rows:
  k=r[2]
  if k in marks:marks[k]=r
  if k=='routeError':
   errors.append(r);events.append((r,None,key('F',r[3]),None));continue
  if k not in names:continue
  u=r[names[k]]
  if k in ('req','resp','complete') and not (u or '').startswith('https:') and u:continue
  if k not in ('route','fail') and r[-2:]!=[a.scope,a.target]:
   foreign[k]+=1;continue
  url=key('U',u)
  if k=='fail' and r[4]!='net::ERR_FAILED':urls[url]['otherFail']+=1;continue
  urls[url][k]+=1
  if k in ('route','fail'):continue
  f=key('F',r[3] if k=='dispatch' else r[4]) if k in ('dispatch','routed') else None
  n=key('N',r[6] if k=='dispatch' else r[3]) if k!='routed' else None
  if k in ('dispatch','routed'):ids[f][k]+=1
  if k!='routed':ids[n][k]+=1
  events.append((r,url,f,n))
 # lifecycle checks empty id before session/URL filtering. Only the first
 # blank can explain this assertion. Never infer an ID from nearby rows.
 missing=None
 if reason=='empty id':
  row=next((r for r in a.rows if r[2] in ('req','resp','complete') and not r[3]),None)
  if (row and row[2] in ('req','complete') and row[-2:]==[a.scope,a.target]
      and isinstance(row[4],str) and row[4].startswith('https:')):
   missing=row
  elif not errors:return
 if not errors and missing is None and reason not in direct:
  if reason not in related or not (foreign or hint in aliases['N'] or
      reason=='pending snapshot' and any(c['req']>c['complete'] for c in ids.values())):return
 base=marks['cut'] or a.rows[0]
 def point(r):return [r[0],round((r[1]-base[1])*1000,4)]
 def bad(i):
  c=ids[i]
  return (not i or c['dispatch']!=1 or
          (c['routed']!=1 if i.startswith('F') else c['req']!=1 or c['complete']!=1 or c['resp']>0))
 focus={i for i in ids if bad(i)}
 # Also prioritize late commands and mismatched URL pairs with equal counts.
 ends={n:r[0] for r,u,f,n in events if r[2]=='complete' and n and ids[n]['complete']==1}
 seen={}
 for r,u,f,n in events:
  if r[2]=='dispatch' and (not f or not n or n in ends and ends[n]<r[0]):focus.update((f,n))
  for i in (f,n):
   if i and u and seen.setdefault(i,u)!=u:focus.add(i)
 if hint in aliases['N']:focus.add(aliases['N'][hint])
 first=errors[0] if errors else None
 primary={key('F',first[3])} if first and first[3] else set()
 def expand(group):
  for r,u,f,n in events:
   if r[2]=='dispatch' and ((f and f in group) or (n and n in group)):group.update(x for x in (f,n) if x)
 expand(primary);expand(focus)
 def priority(e):
  r,u,f,n=e
  if r is first:return 0
  if (f and f in primary) or (n and n in primary):return 1
  if (f and f in focus) or (n and n in focus) or (r[2]=='dispatch' and (not f or not n)):return 2
  return 3
 def diff(c):return not c['route']==c['routed']==c['req']==c['fail']
 ordered=sorted(events,key=priority)
 hot={u for r,u,f,n in ordered if u and (f in primary or n in primary)}
 order=sorted(urls,key=lambda u:(u not in hot,not diff(urls[u])))
 data=dict(reason=reason if reason in direct+related else 'other',errors=len(errors),
           first=point(first) if first else None,
           exception=('invalidId' if 'Invalid InterceptionId' in first[4] else 'other') if first else None,
           origin=base[2] if marks['cut'] else 'first',
           marks={k:point(v) if v else None for k,v in marks.items()},
           foreign=foreign,totals=dict(_route_totals(urls)),badIDs=len([i for i in ids if bad(i)]),
           unacked=sum(max(0,c['dispatch']-c['routed']) for i,c in ids.items() if i and i.startswith('F')),
           unfinished=sum(max(0,c['req']-c['complete']) for i,c in ids.items() if i and i.startswith('N')),
           urls=[[u,urls[u]] for u in order[:8]],events=[])
 # Keep the missing Network ID explicit even if the event list is truncated.
 if missing is not None:
  data['missing']=point(missing)+[missing[2],None]
 if first:
  data['near']=[point(r)+[r[2] if r[2] in names or r[2] in marks else 'other']
                for r in a.rows[max(0,first[0]-4):first[0]+5]]
 for r,u,f,n in ordered[:64]:
  row=point(r)+[r[2],u,f,n]
  if r[2]=='complete':
   row.extend([_reason(r[5],('net::ERR_FAILED','net::ERR_ABORTED','net::ERR_INTERNET_DISCONNECTED')),
               a._cancel.get(r[0],[None,'unknown'])])
  data['events'].append(row)
 while True:
  data.update(omitEvents=len(events)-len(data['events']),omitURLs=len(urls)-len(data['urls']))
  line='R4_ROUTE '+json.dumps(data,separators=(',',':'),allow_nan=False)
  if len(line)+2<=8192:return line+'\n'
  if len(data['events'])>6:data['events'].pop()
  elif data['urls']:data['urls'].pop()
  else:data['events'].pop()

def _route_totals(urls):
 from collections import Counter
 total=Counter()
 for c in urls.values():total.update(c)
 return total

class Audit:
 def __init__(self):
  self._cancel={}
  self._reported=False
  self.live=False
  self.lock=threading.RLock()
  self.rows=[]
  self.recent=deque(maxlen=160)
  self.seq=0
  self.scope=str(os.getpid())+'-'+str(time.perf_counter_ns())
  self.block=False
  self.trace=[]
  self.done=False
  self.out=None
  if os.getenv('R4_OUT'):
   self.out=gzip.open(Path(os.environ['R4_OUT'])/(self.scope+'.events.gz'),'xt',encoding='utf8')
  elif os.getenv('R3_LOG'):
   self.out=gzip.open(os.environ['R3_LOG'],'xt',encoding='utf8')
 def mark(self,name,*args):
  with self.lock:
   row=[len(self.rows),now(),name,*args]
   self.rows.append(row)
   self.recent.append(row)
   if name in ('goto','loaded','cut','restore','finish','pending','controller','serverError','routeError') or (name in ('req','complete','read') and 'bridge-v51' in str(args)[:240]):
    print('R4',self.scope,row[0],row[1],name,str(args)[:200],file=sys.stderr,flush=True)
   if self.out:
    self.out.write(json.dumps(row,ensure_ascii=False)+'\n');self.out.flush()
   if name=='complete':return row[0]
 def finish(self):
  self.mark('finish',os.getpid())
  if sys.exc_info()[0]:
   print('R4 tail',self.scope,len(self.rows)-len(self.recent),json.dumps(list(self.recent))[:52000],file=sys.stderr,flush=True)
   print('offline audit',[(r[2],str(r[3:])[:220]) for r in self.rows if r[2] in ('pending','frame','frameError','reject','invalid','late','traceEnd')][-12:],file=sys.stderr,flush=True)
   # Only the diagnostic is best effort. Keep the original failure and tail.
   try:
    if not self._reported:
     self._reported=True
     line=_route_summary(self,sys.exc_info()[1])
     if line:
      sys.stderr.write(line)
      sys.stderr.flush()
   except BaseException:pass
  if self.out:self.out.close()
 def server(self,handler):
  audit=self
  class Local(ThreadingHTTPServer):
   daemon_threads=False
   def handle_error(self,request,addr):
    audit.mark('serverError',addr[1],str(sys.exc_info()[1])[:130])
    super().handle_error(request,addr)
   def get_request(self):
    s,a=super().get_request();s.settimeout(12);audit.mark('accept',a[1]);return s,a
  class Guard(handler):
   def parse_request(self):
    ok=super().parse_request()
    if ok:
     audit.mark('read',self.client_address[1],self.command,self.path,self.headers.get('Service-Worker'),self.headers.get('Sec-Fetch-Dest'),self.headers.get('Host'))
    return ok
   def handle_one_request(self):
    try:super().handle_one_request()
    finally:audit.mark('end',self.client_address[1])
   def do_GET(self):
    key=self.client_address[1]
    with audit.lock:
     if audit.block:
      audit.mark('reject',key);self.close_connection=True;return
    super().do_GET()
   def send_error(self,*args,**kwargs):
    audit.mark('invalid',self.client_address[1]);self.close_connection=True
  return Local(('127.0.0.1',0),Guard)
 def send(self,h,data):
  with self.lock:
   key=h.client_address[1]
   self.mark('send',key,len(data))
   if self.block:
    self.mark('late',key);return
   size=h.wfile.write(data)
   self.mark('sent',key,size)
 def attach(self,p,origin):
  self.live=True;self.url=origin
  self.script=origin+'/e7-sw-v50.js'
  self.p=p
  self.c=p.context.new_cdp_session(p)
  c=self.c
  c.send('Performance.enable')
  self.pending={}
  self.target=c.send('Target.getTargetInfo')['targetInfo']['targetId']
  self.mark('session',self.scope,self.target,time.time())
  c.on('ServiceWorker.workerVersionUpdated',lambda x:self.mark('version',[[v['versionId'],v['status'],v['runningStatus'],v.get('targetId')] for v in x['versions']]))
  c.on('ServiceWorker.workerRegistrationUpdated',lambda x:self.mark('registrationEvent',x['registrations']))
  c.send('ServiceWorker.enable')
  p.on('console',lambda m:self.mark('controller',m.text) if m.text.startswith('R4SW ') else None)
  p.add_init_script("navigator.serviceWorker?.addEventListener('controllerchange',()=>console.debug('R4SW ',location.pathname,navigator.serviceWorker.controller?.scriptURL))")
  def worker(w):
   self.mark('worker',w.url)
   w.on('close',lambda _:self.mark('workerClose',w.url))
  p.on('worker',worker)
  def request(x):
   i=x['requestId'];u=x['request']['url']
   if i in self.pending or x.get('redirectResponse'):self.mark('invalid','unexpected ID reuse',i)
   self.pending[i]=u
   self.mark('req',i,u,x['type'],x.get('documentURL','')[:160],x['initiator']['type'],x.get('frameId'),x['timestamp'],self.scope,self.target)
  def end(x):
   i=x['requestId']
   seq=self.mark('complete',i,self.pending.pop(i,None),x.get('errorText'),x['timestamp'],self.scope,self.target)
   # Side table only. Cancellation never proves a successful abort.
   try:
    if 'errorText' in x or 'canceled' in x or 'blockedReason' in x:
     flag=x.get('canceled')
     self._cancel[seq]=(flag if type(flag) is bool else None,
                        _reason(x.get('blockedReason'),('csp','mixed-content','inspector','origin','subresource-filter')))
   except BaseException:pass
  c.on('Network.requestWillBeSent',request)
  c.on('Network.responseReceived',lambda x:self.mark('resp',x['requestId'],x['response']['status'],x['response'].get('fromServiceWorker',False),x['response']['url'],x['timestamp'],self.scope,self.target))
  for label in ('loadingFinished','loadingFailed'):c.on('Network.'+label,end)
  c.send('Network.enable')
  c.on('Page.lifecycleEvent',lambda x:self.mark('life',x['frameId'],x['name']))
  c.send('Page.enable');c.send('Page.setLifecycleEventsEnabled',{'enabled':True})
  p.on('framenavigated',lambda f:self.mark('nav',f.url))
  p.context.on('requestfailed',lambda r:self.mark('fail',r.url,r.failure))
  self.browser=p.context.browser.new_browser_cdp_session()
  c.send('Network.setCacheDisabled',{'cacheDisabled':True})
  self.isolate()
 def isolate(self):
  # No interception of loopback scripts during SW claim. Only the UI's
  # external HTTPS requests are paused. DNS is also disabled at launch.
  def deny(e):
   u=e['request']['url']
   key=e['requestId']
   self.mark('route',u,e['resourceType'])
   self.mark('dispatch',key,u,'abort',e.get('networkId'),self.scope,self.target)
   try:self.c.send('Fetch.failRequest',dict(requestId=key,errorReason='Failed'))
   except Exception as ex:
    self.mark('routeError',key,str(ex)[:100]);raise
   self.mark('routed',u,key,self.scope,self.target)
  self.c.on('Fetch.requestPaused',deny)
  self.c.send('Fetch.enable',dict(patterns=[dict(urlPattern='https://*',requestStage='Request')]))
 def calibrate(self):
  t=now();metrics=self.c.send('Performance.getMetrics')['metrics']
  self.mark('clock',t,next(v['value'] for v in metrics if v['name']=='Timestamp'))
 def start(self):
  self.calibrate()
  self.browser.on('Tracing.dataCollected',lambda x:self.trace.extend(x['value']))
  self.browser.on('Tracing.tracingComplete',lambda x:setattr(self,'done',not x.get('dataLossOccurred',False)))
  self.browser.send('Tracing.start',dict(categories='netlog,ServiceWorker',transferMode='ReportEvents'))
  self.mark('tracing')
 def stop(self):
  self.calibrate()
  self.browser.send('Tracing.end')
  until=now()+6
  while not self.done and now()<until:self.p.wait_for_timeout(20)
  self.mark('traceEnd',self.done,len(self.trace))
  for e in sorted(self.trace,key=lambda x:x['ts']):
   name=e['name'];args=e.get('args',{})
   if name in ('REQUEST_ALIVE','URL_REQUEST_START_JOB','HTTP_TRANSACTION_SEND_REQUEST_HEADERS','ServiceWorkerUpdateChecker::Start','ServiceWorkerSingleScriptUpdateChecker::OnComplete','ServiceWorkerSingleScriptUpdateChecker::OnReceiveResponse','ServiceWorkerUpdateChecker::OnOneUpdateCheckFinished') and e['ph'] in ('X','n','b','I'):
    self.mark('net',e['ts']/1e6,e['pid'],e.get('id2',e.get('id')),name,args)
  self.trace.clear()
  self.browser.detach()
 def failstate(self):
  self.mark('pending',dict(self.pending))
  for f in self.p.frames:
   try:self.mark('frame',f.url,f.evaluate('[document.readyState,window.strategyGeneration,!!document.querySelector("#e3-next")]'))
   except Exception as e:self.mark('frameError',str(e)[:120])
 def lifecycle(self):
  # One page CDP session per Audit. Redirects and recycled IDs are not valid
  # for these immutable test assets. Never replace an in-flight entry.
  rows=self.rows
  def select(name):return [x for x in rows if x[2]==name]
  def one(name):
   a=select(name);assert len(a)==1,('stage',name)
   return a[0]
  cut=one('cut')[1];restore=one('restore')[1]
  session=one('session')
  assert len(session)==6 and session[3] and session[4],'page session'
  # exitPage is an observation, not a cutoff. Keep auditing through close.
  snapshot=one('exitPage');closed=one('contextClosed');seal=one('receiveEnd')
  assert session[0]<one('traceEnd')[0]<snapshot[0]<one('closeStart')[0]<closed[0]<seal[0],'close order'
  assert all(r[2] in ('accept','read','reject','end') for r in rows[closed[0]+1:seal[0]]),'after contextClosed'
  assert [r[2] for r in rows[seal[0]+1:]] in ([],['finish']),'after receiveEnd'
  pending={}
  book={};external=[];workers={};cache=0
  last=-1
  for row in rows:
   _,t,n,*args=row
   assert t>=last,'event time reversed'
   last=t
   if n in ('exitPage','contextClosed'):
    assert pending==row[3],('pending snapshot',n)
   if n not in ('req','resp','complete'):continue
   assert session[0]<row[0]<closed[0],'outside page session'
   i=args[0]
   assert i,'empty id'
   assert row[-2:]==session[3:5],('session mismatch',i)
   assert len(row)=={'req':12,'resp':10,'complete':9}[n],('event schema',i)
   if n=='req':
    assert i not in book,('duplicate start',i)
    pending[i]=row[4]
    book[i]=[row,None,None]
    continue
   assert i in book,('orphan',n,i)
   start,resp,end=book[i]
   assert end is None,('after terminal',i,n)
   if n=='resp':
    assert resp is None,('duplicate response',i)
    book[i][1]=row
   else:
    assert row[4]==start[4],('terminal URL',i)
    del pending[i]
    book[i][2]=row
  before=select('snapshot')[0]
  review=one('review')
  assert review[3]==29,'proposal'
  workerURL=self.url+'/app/e7-proposal-worker.js'
  for i,(start,resp,end) in book.items():
   u=start[4]
   if resp:assert resp[6]==u and start[-3]<=resp[-3],('response mismatch',i)
   if end:assert start[-3]<=end[-3],('terminal timestamp',i)
   if u.startswith('https:'):
    assert end,('missing external terminal',i)
    assert resp is None and end[5]=='net::ERR_FAILED',('external result',i)
    external.append([i,u,start[5],start[6],start[7],start[1],end[1],end[5],cut<start[1]<restore])
   elif end is None and resp is None and i in pending:
    assert pending[i]==u==workerURL and start[5:8]==['Script',u,'other'],'worker type'
    assert (one('startProposal')[1]<start[1]<review[1]) or (start[1]<before[1] and before[4]),'worker phase'
    workers[i]=u
   else:
    assert resp,('missing response',i)
    assert end,('missing terminal',i)
    assert resp[4]==200 and end[5] is None,('asset result',i)
    assert u.startswith((self.url+'/','data:')),('unexpected asset',i)
    if u.startswith('data:'):
     assert not resp[5],'data source'
    elif start[1]>=cut:
     assert resp[5] is True,('missing SW source',i)
     cache+=1
  assert len([r for r in select('req')if r[4]==workerURL])==len(workers),'worker record mismatch'
  assert workers==pending and len(workers)==1+bool(before[4]),'worker ledger'
  assert all(snapshot[3].get(i)==workerURL for i in workers),'worker snapshot'
  assert len(select('worker'))==len(workers) and all(x[3]==workerURL for x in select('worker')),'worker launch'
  assert len(select('workerClose'))==len(workers) and all(x[3]==workerURL for x in select('workerClose')),'worker exit'
  assert not select('serverError') and not select('routeError'),'transport exception'
  self.match_blocks(external,session,closed)
  # Only proven blocked HTTPS attempts may straddle the snapshot.
  assert set(snapshot[3])-workers.keys()<={x[0] for x in external},'unresolved snapshot'
  return dict(requests=len(book),cached=cache,workers=list(workers),externalAttempts=len(external),blockedOffline=sum(x[-1]for x in external))
 def match_blocks(self,external,session,closed):
  # The abort is recorded before releasing Fetch. Terminal callbacks may
  # arrive before the command acknowledgement.
  blocked={};acks={}
  for seq,t,n,*x in self.rows:
   if n in ('dispatch','routed','route','fail','worker','workerClose'):
    assert session[0]<seq<closed[0],'outside interception session'
   if n in ('dispatch','routed'):
    assert x[-2:]==session[3:5],'interception session'
    x=x[:-2]
   if n=='dispatch':
    idx,u,action,network=x
    assert idx and network and idx not in blocked and action=='abort','dispatch'
    blocked[idx]=(network,u,seq)
   if n=='routed':
    u,idx=x
    assert idx in blocked and idx not in acks and blocked[idx][1]==u,'route ack'
    acks[idx]=t
  assert blocked.keys()==acks.keys() and len(blocked)==len(external),'abort ledger'
  byid={i:(u,seq) for i,u,seq in blocked.values()}
  assert len(byid)==len(blocked),'duplicate network id'
  # Fetch.requestPaused may precede Network.requestWillBeSent.
  # Link the two by networkId, not callback arrival order.
  ends={r[3]:r[0] for r in self.rows if r[2]=='complete'}
  for i,u,*_ in external:
   assert i in byid and byid[i][0]==u and byid[i][1]<ends[i],('no pre-send abort',i)
 def verify(self):
  from collections import Counter
  import re
  def at(label):return [r for r in self.rows if r[2]==label]
  def single(label):
   v=at(label);assert len(v)==1,('missing stage',label)
   return v[0]
  cut=single('cut')[1]
  stages=[single(n)[1] for n in 'goto loaded registration tracing cut offline previous res resResponse startProposal review cancel again againResponse reopened restore restored traceEnd'.split()]
  assert stages==sorted(stages) and single('traceEnd')[3] and single('traceEnd')[4]>0,'incomplete trace'
  clocks=at('clock')
  assert len(clocks)==2
  error=max(max(abs(x[1]-x[4]),abs(x[3]-x[4])) for x in clocks)+.002
  assert error<.1,'clock alignment'
  after=lambda label:[r for r in at(label) if r[1]>=cut]
  assert not at('invalid') and not at('late') and not after('send') and not after('sent'),'offline body'
  def ids(label):return Counter(r[3] for r in at(label))
  assert ids('accept')==ids('end') and ids('read')==ids('sent')+ids('reject') and ids('send')==ids('sent'),'server ledger'
  assert all(a[3:]==b[3:] for a,b in zip(at('send'),at('sent'))),'partial send'
  assert len(after('read'))==len(at('reject')) and all(r[4:]==['GET','/e7-sw-v50.js','script','serviceworker',self.url[7:]] for r in after('read')),'ordinary request'
  assert not [r for r in after('route') if r[3].startswith(self.url+'/')],'page network'
  # External UI requests are aborted by the test before transmission.
  ext=Counter()
  assert all(r[0]==i for i,r in enumerate(self.rows)),'event loss'
  assert ids('route')==ids('routed'),'routing mismatch'
  assert all(r[1]<cut for r in at('sent')),'delayed delivery'
  for r in at('req'):
   u=r[4]
   if u.startswith(self.url+'/') or u.startswith('data:'):continue
   assert r[6].startswith(self.url+'/app/') and (
    (u=='https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main' and r[5]=='Fetch') or
    (u=='https://meka-create.github.io/pokesleep-priority/assets/field-cyan.png' and r[5]=='Image') or
    (re.fullmatch(r'https://raw\.githubusercontent\.com/PokeAPI/sprites/master/sprites/pokemon/\d+\.png',u) and r[5]=='Fetch')),('unknown external',r)
   ext[u]+=1
  try:
   assert ext==Counter(r[3]for r in at('route')if not r[3].startswith(self.url+'/'))==Counter(r[3]for r in at('fail')if r[4]=='net::ERR_FAILED'),'external block'
  except AssertionError:
   try:
    sys.stderr.write(_block_summary(self))
    sys.stderr.flush()
   except BaseException:
    pass  # Diagnostics must never replace the original assertion.
   raise
  assert len(at('fail'))==sum(ext.values()),'other failure'
  req={r[3]:r[4]for r in at('req')}
  for r in after('resp'):
   assert r[5] or req[r[3]].startswith('data:'),'non-cache response'
  assert not [r for r in after('complete') if r[5] and r[4] not in ext],'app failure'
  events=at('net')
  # Each checker must correspond one-to-one to a real, rejected request.
  sequence=['ServiceWorkerUpdateChecker::Start','REQUEST_ALIVE','URL_REQUEST_START_JOB','HTTP_TRANSACTION_SEND_REQUEST_HEADERS','ServiceWorkerSingleScriptUpdateChecker::OnComplete','ServiceWorkerUpdateChecker::OnOneUpdateCheckFinished']
  assert [r[6] for r in events]==sequence*len(after('read')),('unclassified network',[r[6]for r in events])
  updates=[]
  for i,r in enumerate(after('read')):
   a,b,c,h,f,g=events[6*i:6*i+6]
   assert a[3]>cut+error and g[3]<single('restore')[1]-error,'boundary'
   assert a[4]==f[4]==g[4] and a[7]['main_script_url']==g[7]['script_url']==self.script,'checker'
   assert b[4:6]==c[4:6]==h[4:6] and b[5] and b[7]['params']['url']==c[7]['params']['url']==self.script,'request identity'
   assert b[7]['params']['source_start_time']==c[7]['params']['source_start_time']==h[7]['params']['source_start_time'],'source mismatch'
   assert h[7]['params']['line'].removesuffix(r'\r\n').strip()=='GET /e7-sw-v50.js HTTP/1.1','request line'
   assert c[7]['params']['method']=='GET' and c[7]['params']['initiator']==self.url,'source'
   assert {'Service-Worker: script','Sec-Fetch-Dest: serviceworker','Host: '+self.url[7:]}.issubset(h[7]['params']['headers']),'headers'
   denied=at('reject')[i]
   assert r[3]==denied[3] and h[3]-error<=r[1]<=denied[1]<=f[3]+error,'server match'
   assert f[7]['status']=='net::ERR_EMPTY_RESPONSE' and g[7]['result']=='Failed','update received'
   updates.append([b[4],b[5],b[3],r[3],r[1],denied[1],g[3]])
  return dict(requestLedger=self.lifecycle(),updates=updates,external=dict(ext),bodyBytes=0,clockError=error)
