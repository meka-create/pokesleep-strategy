// Wire contract at Audit.finish, including failure after the 160-row tail moves on.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
test('Offline routing diagnostic retains first error and anonymous cancellation within 8 KiB',()=>{
 const result=spawnSync('python3',['-B','-c',`
from offline_audit import Audit
class Stub:
 def __init__(self):
  self.context=self.browser=self
 def new_cdp_session(self,p):return self
 def new_browser_cdp_session(self):return self
 def on(self,k,f):setattr(self,k,f)
 def add_init_script(self,x):pass
 def send(self,k,*args):
  if k=='Target.getTargetInfo':return {'targetInfo':{'targetId':'SECRET'}}
  if k=='Fetch.failRequest':raise RuntimeError('Invalid InterceptionId SECRET')
a=Audit();p=Stub();a.attach(p,'http://127.0.0.1:9')
a.mark('cut')
try:
 for i in range(120):
  key='SECRET'+str(i)
  req={'url':'https://mock.invalid/?SECRET='+str(i)}
  getattr(p,'Network.requestWillBeSent')(dict(requestId=key,request=req,type='Fetch',initiator={'type':'other'},timestamp=1))
  try:getattr(p,'Fetch.requestPaused')(dict(request=req,requestId='F'+key,networkId=key,resourceType='Fetch'))
  except RuntimeError as e:assert str(e)=='Invalid InterceptionId SECRET'
  getattr(p,'Network.loadingFailed')(dict(requestId=key,errorText='net::ERR_FAILED',timestamp=2,canceled=i==0,blockedReason='SECRET'))
 raise AssertionError('routing mismatch')
finally:a.finish()
`],{cwd:__dirname,encoding:'utf8',maxBuffer:2400000});
 assert.equal(result.status,1);
 assert.equal(result.stdout,'');
 assert.match(result.stderr,/AssertionError: routing mismatch/);
 const lines=result.stderr.match(/^R4_ROUTE .*$/gm);
 assert.equal(lines?.length,1);
 const line=lines[0];
 assert.ok(Buffer.byteLength(line)+2<=8192);
 assert.doesNotMatch(line,/SECRET|mock|https|InterceptionId/);
 const d=JSON.parse(line.slice(9));
 assert.equal(d.first[0],5);
 assert.equal(d.errors,120);
 assert.equal(d.exception,'invalidId');
 assert.equal(d.omitURLs+d.urls.length,120);
 assert.equal(d.omitEvents+d.events.length,480);
 assert.deepEqual(d.events.find(x=>x[2]==='complete').at(-1),[true,'other']);
 // Exercise lifecycle's real first empty-id exit with another HTTPS request present.
 const missing=spawnSync('python3',['-B','-c',`
import io,contextlib,json
from offline_audit import Audit
for kind in ('req','complete'):
 for external in (True,False):
  a=Audit();a.target='SECRET';a.url='http://127.0.0.1:9'
  ids=[a.scope,a.target];url='https://mock.invalid/?SECRET'
  out=io.StringIO()
  with contextlib.redirect_stderr(out):
   a.mark('session',*ids,0);a.mark('cut')
   a.mark('req','other',url,'Fetch','','other',None,1,*ids)
   u=url if external else a.url+'/local'
   if kind=='req':a.mark(kind,'',u,'Fetch','','other',None,2,*ids)
   else:a.mark(kind,'',u,'net::ERR_FAILED',2,*ids)
   a.mark('restore');a.mark('traceEnd')
   for tag in ('exitPage','closeStart','contextClosed','receiveEnd'):a.mark(tag,{})
   try:
    try:a.lifecycle()
    finally:a.finish()
   except AssertionError as e:assert str(e)=='empty id'
   else:raise AssertionError('missing ID accepted')
  lines=[x for x in out.getvalue().splitlines() if x.startswith('R4_ROUTE ')]
  assert len(lines)==int(external)
  if external:
   assert len(lines[0].encode())+2<=8192 and 'SECRET' not in lines[0]
   seq,ms,event,network=json.loads(lines[0][9:])['missing']
   assert seq==3 and ms>=0 and event==kind and network is None
`],{cwd:__dirname,encoding:'utf8'});
 assert.equal(missing.status,0,missing.stderr);
 assert.equal(missing.stdout+missing.stderr,'');
});
