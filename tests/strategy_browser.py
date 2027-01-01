# Local end-to-end tests. The server exposes application assets only.
from pathlib import Path
from playwright.sync_api import sync_playwright
from contextlib import contextmanager
from datetime import datetime,timedelta
from math import floor
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from urllib.parse import urlsplit,unquote
from collections import Counter
import hashlib,threading,subprocess,sys,os,json,time,tempfile,contextlib,io,zipfile
assert __debug__
from offline_audit import Audit
root=Path(__file__).resolve().parents[1]
def J(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def sha(b):return hashlib.sha256(b if isinstance(b,bytes) else b.encode()).hexdigest()
def product(p):return (root/p).read_bytes()
data=json.loads(subprocess.check_output(['node','tests/strategy-host.cjs'],cwd=root))
small,big,foods=data['small'],data['big'],data['foods']
assets=['index.html','app/U3_Strategy_UI_20261109_v50_E7.html','app/e7-f4c-integrated-v112.js',
 'app/e7-proposal-worker.js','app/e7-settings-v56.js','f5/f5-midweek-v119.js','f1/f1-c-skill-values-v1.js',
 'f4/f4-c-auto-v112.js','f4/f4-c-real-storage-v112.js','f4/f4-collection-v197.js','f4/f4-m1-lite-energy-v128.js',
 'f4/f4-energy-state.js','f4/f4-week-comparison.js','f4/f4-energy-anchor.js']
@contextmanager
def server(old=False):
 hits=Counter(); memory={}
 if old:
  raw=subprocess.check_output(['git', '-c', 'core.autocrlf=false', 'archive','--format=zip','8607f1f57e2002d7ac601c0df2f734608597510f',
   'index.html','e7-sw-v50.js','e7-manifest-v50.webmanifest','app','f1','f3','f4','f5'],cwd=root)
  z=zipfile.ZipFile(io.BytesIO(raw))
  allowed=set(z.namelist())
 else:
  allowed={p.relative_to(root).as_posix() for d in ('app','f1','f3','f4','f5')
    for p in (root/d).rglob('*') if p.is_file()}|{'index.html','e7-sw-v50.js','e7-manifest-v50.webmanifest'}
 class Serve(BaseHTTPRequestHandler):
  def log_message(self,*a):pass
  def do_GET(self):
   name=unquote(urlsplit(self.path).path)[1:] or 'index.html'
   if name not in allowed or name.startswith(('tests/','development/','.')) or '..' in name or self.headers.get('Host')!=origin[7:]:
    self.send_error(404);return
   if name not in memory:memory[name]=z.read(name) if old else product(name)
   data=memory[name];hits[name]+=1
   if mode=='offline' and name=='e7-sw-v50.js':
    log.setdefault('workerRequests',[]).append([time.monotonic(),self.headers.get('Service-Worker'),self.headers.get('Sec-Fetch-Dest')])
   self.send_response(200)
   self.send_header('Content-Type',{'js':'text/javascript','css':'text/css','html':'text/html','json':'application/json','webmanifest':'application/manifest+json','png':'image/png','svg':'image/svg+xml'}.get(name.split('.')[-1],'application/octet-stream'))
   self.send_header('Content-Length',str(len(data)));self.end_headers()
   try:audit.send(self,data) if audit else self.wfile.write(data)
   except ConnectionError:pass
 with (audit.server(Serve) if audit else ThreadingHTTPServer(('127.0.0.1',0),Serve)) as srv:
  origin='http://127.0.0.1:'+str(srv.server_port)
  thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
  try:yield origin,hits,memory
  finally:srv.shutdown();thread.join()
week='2026-11-16'
event='manual:'+week
suffix=week+':manual%3A'+week
prefix='pokesleep-strategy-'
timeline=prefix+'u2-e2-v1:'+suffix+':timeline'
u3=prefix+'u3-e3-v1:'
field='シアンの砂浜'
pre='2026-11-15T21:00'
mon='2026-11-16T08:00'
wed='2026-11-18T13:35'
late='2026-11-18T14:05'
def stock(t,n):
 return J(dict(version=2,weekStart=week,eventId=event,preparationLatest=None,startInventory=None,currentInventory=dict(weekStart=week,savedAt=t+':00+09:00',revision='rev'+t+str(n),values={k:n for k in foods})))
def seed(t=pre,n=12,rows=None):
 fields=dict(field=field,food='curry',camp=False,source=None)
 return {u3+'selected':J(dict(weekStart=week,id=event)),
 u3+suffix+':conditions':J(dict(version=1,weekStart=week,eventId=event,confirmed=dict(weekStart=week,eventId=event,status='CONFIRMED',revision='base',savedAt='2026-11-12T01:00:00+09:00',missingFields=[],fields=fields))),
 u3+suffix+':plan':J(dict(version=1,weekStart=week,eventInfo=dict(start=week,**fields),hasApplied=False,manualSleep=[['dragonite','dedenne','blastoise','sylveon','gardevoir']]*7,autoSleep=True)),
 timeline:stock(t,n),prefix+'e7-box-v1':J(dict(version=1,source='pokesleep-tool-header-mapped',items=rows or small)),
 prefix+'e7-player-v1':J(dict(version=1,pot=57,bag=600,bonuses={k:50 if k==field else None for k in 'ワカクサ本島 シアンの砂浜 トープ洞窟 ウノハナ雪原 ラピスラズリ湖畔 ゴールド旧発電所 アンバー渓谷 ワカクサ本島EX シアンの砂浜EX'.split()}))}
watch="""()=>{
 window.obs=[];
 const Native=window.Worker;
 window.Worker=class extends Native{
 constructor(...a){super(...a);this.addEventListener('message',e=>{window.reply=e.data;obs.push(['received',performance.now(),e.data.result?.status])})}
 set onmessage(fn){super.onmessage=window.delay&&fn?e=>{window.buffered=[e.data.id,e.data.result?.status];window.release=()=>{window.delay=false;obs.push(['forwarded',performance.now(),e.data.id]);fn.call(this,e)}}:fn}
 get onmessage(){return super.onmessage}
 postMessage(d,...a){window.req=d;obs.push(['sent',performance.now(),d.generation]);super.postMessage(d,...a)}
 };
}"""
@contextmanager
def session(initial,old=False):
 with server(old) as (url,hits,mem):
  ctx=b.new_context(viewport=dict(width=393,height=852),timezone_id='Asia/Tokyo',locale='ja-JP',storage_state=dict(cookies=[],origins=[dict(origin=url,localStorage=[dict(name=k,value=v) for k,v in initial.items()])]))
  if not audit:ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
  ctx.add_init_script('('+watch+')()')
  try:yield ctx,url,hits,mem
  finally:
   if audit:audit.mark('closeStart')
   ctx.close()
   if audit:audit.mark('contextClosed',dict(audit.pending))
 # Context closed, loopback server shut down and request threads joined.
 if audit:audit.mark('receiveEnd')
def startpage(s,t,p=None):
 ctx,url,_,_=s
 if not p:
  p=ctx.new_page();p.set_default_timeout(5500)
  if audit:audit.attach(p,url);audit.mark("goto",url)
  p.on('pageerror',lambda e:log['errors'].append(str(e)[:180]))
  p.on('worker',lambda w:log['workers'].append(w.url))
  p.on('dialog',lambda d:(log['dialogs'].append(d.message[:200]),d.accept()))
  p.on('response',lambda r:log['failed'].append([r.status,r.url]) if r.status>=400 else None)
 stamp=datetime.fromisoformat(t)+timedelta(minutes=1)
 try:p.goto(url+'/index.html?tab=plan&previewNow='+stamp.isoformat(timespec='minutes'),timeout=15000)
 except Exception:
  if audit:audit.failstate()
  raise
 if audit:audit.mark("loaded")
 f=p.wait_for_selector('#view-plan').content_frame()
 f.wait_for_selector('#e3-next',state='attached')
 p.wait_for_timeout(420)
 return p,f
def storage(p):return p.evaluate('()=>({...localStorage})')
def buttons(f):return f.evaluate("()=>[...document.querySelectorAll('button')].filter(x=>x.offsetWidth).map(x=>[x.id,x.textContent.slice(0,20),x.disabled,x.dataset.action])")

def changed(p,t,n):
 p.evaluate('a=>localStorage.setItem(...a)',[timeline,stock(t,n)])
def retrigger(p):
 # Test-only variation of the preparation record. No change to current observations.
 p.evaluate('a=>localStorage.setItem(...a)',[prefix+'f4c-v112:prep-skills:'+suffix,J(dict(version=1,weekStart=week,eventId=event,potExtra=199,tastyExtra=70))])
def actual(f,v):
 f.click('#m5-prep-skills-open')
 fields=[]
 for key,value in zip(('pot','tasty'),v):
  x=f.locator('#m5-current-'+key+'-extra')
  if not x.is_visible():f.click('#m5-prep-skills-open')
  fields.append([x.input_value(),x.get_attribute('placeholder'),value])
  x.fill(str(value));x.press('Enter');f.wait_for_timeout(180)
 if x.is_visible():f.click('#m5-prep-skills-open')
 f.wait_for_timeout(260)
 log.setdefault('fields',[]).append(fields)
def plans(p):
 return {k:v for k,v in storage(p).items() if v.startswith(('{"kind":"REAL_BOX_PLAN','{"kind":"F5_PARTIAL')) or '"kind":"F5_PARTIAL_PLAN' in v[:110]}
def dig(p):return {k:sha(v) for k,v in plans(p).items()}
def panel(f,review=False):
 root='.review-note' if review else '#e159-adopted-energy'
 if not review and not f.locator(root+' .forecast-heading').is_visible():f.click('#e161-energy-toggle')
 f.wait_for_selector(root+' .forecast-heading')
 return f.locator(root).evaluate("""e=>{
 const all=s=>[...e.querySelectorAll(s)], box=x=>x.getBoundingClientRect(), num=x=>Number(x.innerText.replaceAll(',',''));
 let els=all('.forecast-warning,.forecast-heading,.forecast-row'),bad=[];
 for(let [i,x] of els.entries()){
 let r=box(x); if(r.left<0||r.right>innerWidth+1||x.scrollWidth>x.clientWidth+1||i&&r.top<box(els[i-1]).bottom-1||r.height===0)bad.push(i);
 if(x.children.length===2&&box(x.children[0]).right>box(x.children[1]).left+1&&box(x.children[0]).bottom>box(x.children[1]).top+1)bad.push('overlap'+i)}
 return {text:e.innerText,warnings:all('.forecast-warning').map(x=>x.innerText),nums:all('.forecast-total,.forecast-row b').map(num),width:innerWidth,bad}}""")
def days(f,review=False,full=True):
 head='#review-' if review else '#'
 nav=head+'day-nav button';slots=head+'slots .slot'
 f.wait_for_selector(nav)
 result={}
 for i in (range(7) if full else [0,2,6]):
  f.locator(nav).nth(i).click()
  result[str(i)]=f.locator(slots).evaluate_all("""xs=>xs.map(x=>[x.dataset.slot,[...x.querySelector('.mini-roster').innerText.matchAll(/sample([0-9]+)/g)].map(m=>'p'+m[1]),x.querySelector('.meal')?.textContent??null])""")
 return result
def send(p,f,label):
 a=dict(id=label,prior=dig(p));log['steps'].append(a)
 btn=f.locator('#e3-next')
 btn.wait_for()
 a['action']=btn.get_attribute('data-action')
 t=time.perf_counter()
 btn.click()
 p.wait_for_timeout(125)
 a['busy']=[w.locator('dialog[open]').evaluate_all("ds=>ds.map(d=>[d.id,d.innerText.slice(0,95)])") for w in (p,f)]
 a['disabled']=btn.is_disabled()
 f.wait_for_selector('#review-dialog[open]',timeout=39000)
 f.locator('#review-adopt').click(trial=True)
 a['ms']=round(1000*(time.perf_counter()-t),1)
 a['screen']=panel(f,True)
 a['cta']=f.locator('#review-adopt').inner_text()
 a['req']=f.evaluate("""()=>{let {context:c,id,generation,options}=req;return {id,generation,obs,option:options.individualWeek,count:c.privateBoxRows.length,asOf:c.clock.asOf,phase:c.clock.phase,...Object.fromEntries(['fields','player','conditionRevision','inventoryRevision','inventorySavedAt','inventoryValues','breakfastStatus','preparationSkillBasis','openingPotExtra','openingTastyExtra','actualSkillOrigins','boxUpdated','zone'].map(k=>[k,c[k]]))}}""")
 d=f.evaluate('reply.result')
 x=d.get('individualWeek',{});y=d.get('individualForecast',{})
 a['response']={k:d[k] for k in 'status generation stage sourceCommit selectedPrimary selectedSecondary candidatePairsChecked anchorAt anchorIndex firstAnchorIndex openingSeed breakfastUse earlyBreakfast strategyComparison'.split() if k in d}
 a['response']['anchorEffects']={k:v for k,v in d.get('anchorEffects',{}).items() if k in ['inputs','pot','tasty']}
 a['issues']=x.get('issues')
 a['choice']={k:x.get(k) for k in ('method','selected','reason','effectCodes','energy','period','timing')}
 a['choice']['rows']=[{k:r.get(k) for k in ('labels','pair','decision','energy','total','low','downside')} for r in x.get('rows',[])]
 if x.get('rows') and isinstance(x.get('selected'),int):a['meals']=x['rows'][x['selected']].get('meals')
 a['slots']=[[w['slot'],w['team'],w.get('recipeId'),w.get('windowPhase'),w.get('remainingHours')] for w in d['slots']]
 a['forecast']={k:v for k,v in y.items() if k!='states'}
 a['zones']=[[r.get('zone'),r.get('unknown')] for r in y.get('states',[])]
 a['states']=[[r['pot'],[[i,n] for i,n in enumerate(r['cooking']['tastyDistribution']) if n],r['actors']] for r in y.get('states',[])]
 return a
def commit(p,f,a):
 a['review']=days(f,True)
 f.click('#review-adopt')
 f.wait_for_selector('#review-dialog',state='hidden')
 p.wait_for_timeout(210)
 raw=plans(p)
 a['saved']=dig(p)
 cur=[json.loads(v) for k,v in raw.items() if sha(v)!=a['prior'].get(k)]
 assert len(cur)==1
 v=cur[0]
 ledger=json.loads(storage(p)[prefix+'f4c-v112:box-ledger'])['ledger']['entries']
 ids={r['id']:'p'+str(i) for i,r in enumerate(ledger)}
 a['record']={k:v.get(k) for k in ['kind','revision','collectionVersion','sourceCommit','primaryId','secondaryId','openingSeed','breakfastUse','earlyBreakfast','anchorIndex','firstAnchorIndex','anchorAt','reviewCodes','inventoryRevision','anchorEffects'] if k in v}
 if 'individualForecast' not in v:
  a['legacyParts']=[[sum(w['energyForecast'][kind][key] for w in v['slots']) for key in ['berry','meal','skill']] for kind in ['before','instant','spread']]
  a['darkMember']=[item for item in (v['displayIndividuals'].values() if isinstance(v.get('displayIndividuals'),dict) else v.get('displayIndividuals',[])) if 'ダークライ' in J(item)][:1]
 a['recordKeys']=list(v)
 a['legacyTimelineCount']=sum(len(w['energyForecast'].get('timeline',[])) for w in v['slots'] if w.get('energyForecast'))
 a['ledger']=ids
 a['firstSlot']=v['slots'][1].keys().__str__()
 a['stored']=[[r.get('slot'),[ids.get(k,k) for k in r['teamIds']],r.get('recipeId')] for r in v['slots']]
 rawf=f.evaluate('reply.result.individualForecast??{}')
 norm=json.loads(J(v.get('individualForecast',{})))
 for state in norm.get('states',[]):
  for actor in state['actors']:actor[0]=ids[actor[0]]
 for ob in [rawf,norm]:ob.pop('check',None)
 a['attached']=rawf==norm and bool(norm)
 a['f5LegacyEnergy']=v.get('expectedRemainingEnergy')
 a['savedForecast']={k:z for k,z in v.get('individualForecast',{}).items() if k!='states'}
 a['adopt']=panel(f)
 a['adoptDays']=days(f)
def reopen(s,p,t,a,name='reload'):
 p.close()
 p,f=startpage(s,t)
 a[name]=dict(digest=dig(p),screen=panel(f),days=days(f))
 return p,f
def history(s,p,a):
 p,f=reopen(s,p,'2026-11-23T13:00',a,'history')
 a['ended']=f.locator('body').inner_text()[:225]
 f.locator('#day-nav button').first.click()
 p.click('#tab-box');p.click('#tab-plan')
 a['return']=f.locator('#slots').is_visible()
 return p,f

def main():
 if mode=='B':
  with session(seed(mon)) as s:
   p,f=startpage(s,mon)
   actual(f,[100,50])
   a=send(p,f,'B1')
   commit(p,f,a)
   p,f=reopen(s,p,mon,a)
   a['sameHidden']=not f.is_visible('#e3-next')
   if a['sameHidden']:retrigger(p);p,f=startpage(s,mon,p)
   a=send(p,f,'B2')
   commit(p,f,a)
   p,f=reopen(s,p,mon,a)
   history(s,p,a)

 elif mode=='A':
  with session(seed()) as s:
   p,f=startpage(s,pre)
   p.wait_for_function('!!navigator.serviceWorker.controller')
   ctx,url,hits,mem=s
   log['online']={k:[hits[k],sha(mem[k]),sha(product(k))] for k in assets+['e7-sw-v50.js']}
   log['sw']=p.evaluate("""async names=>{
    const r=await navigator.serviceWorker.ready,keys=await caches.keys(),cache=await caches.open(keys[0]),all=await cache.keys();
    const hx=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await x.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
    const proof=await (await cache.match(all.find(x=>x.url.includes('installed-sha256')))).json();
    const data={};for(const k of names)data[k]=[await hx(await cache.match(k)),proof.hashes[location.origin+'/'+k],await hx(await fetch(k))];
    return {scope:r.scope,controller:navigator.serviceWorker.controller.scriptURL,keys,count:all.length,data}
   }""",assets)
   a=send(p,f,'A0')
   commit(p,f,a)
   p,f=reopen(s,p,pre,a)
   for i,(t,n) in enumerate([(wed,8),(late,13),(late,13)],1):
    if i==3:
     log['sameHidden']=not f.is_visible('#e3-next')
     if log['sameHidden']:retrigger(p)
    else:changed(p,t,n)
    p,f=startpage(s,t,p)
    a=send(p,f,'A'+str(i))
    commit(p,f,a)
    p,f=reopen(s,p,t,a)
   history(s,p,a)
 elif mode=='C':
  with session(seed(),True) as s:
   p,f=startpage(s,pre)
   a=send(p,f,'C0')
   commit(p,f,a)
   p,f=reopen(s,p,pre,a)
   initial=storage(p)
   log['old']=s[1]
  with session(initial) as s:
   log['new']=s[1]
   p,f=startpage(s,pre)
   a['imported']=dict(digest=dig(p),screen=panel(f),days=days(f))
   changed(p,wed,8)
   p,f=startpage(s,wed,p)
   actual(f,[0,0])
   p,f=startpage(s,wed,p)
   a=send(p,f,'C1')
   commit(p,f,a)
   p,f=reopen(s,p,wed,a)
   history(s,p,a)

 elif mode in ('offline','saved'):
  with session(seed()) as s:
   p,f=startpage(s,pre)
   p.wait_for_function('!!navigator.serviceWorker.controller')
   ctx,url,hits,mem=s
   if mode=='saved':
    prior=send(p,f,'prior')
    commit(p,f,prior)
    retrigger(p)
   def snapshot(stage):
    result={}
    for k,v in plans(p).items():
     record=json.loads(v)
     result[k]=[sha(v),sha(J(record)),{w:record.get(w) for w in ('kind','weekStart','eventId','revision','primaryId','secondaryId')}]
    audit.mark('snapshot',stage,result)
    return result
   log['before']=snapshot('before')
   log['digest']=dig(p)
   assert bool(log['before'])==(mode=='saved'),'initial plan'
   registration=p.evaluate('''async()=>{const r=await navigator.serviceWorker.getRegistration();return [r.scope,r.active.scriptURL,r.active.state]}''')
   audit.mark('registration',registration)
   assert registration==[url+'/',audit.script,'activated'],'registration'
   audit.start()
   with audit.lock:
    audit.block=True
    audit.mark('cut')
   try:
    ctx.set_offline(True)
    audit.mark('offline')
    previous=hits.copy();audit.mark('previous',dict(previous))
    log['offlineAt']=time.monotonic()
    audit.mark('res');res=p.reload(timeout=13000);audit.mark('resResponse',res.from_service_worker)
    f=p.wait_for_selector('#view-plan').content_frame()
    # The shell can finish loading before generation validation starts U3.
    # Wait for the real plan document, never for a controller to appear.
    f.wait_for_selector('#e3-next',state='attached',timeout=5500)
    log['offline']=[res.from_service_worker,p.evaluate('navigator.serviceWorker.controller?.scriptURL'),f.evaluate('navigator.serviceWorker.controller?.scriptURL')]
    log['offlinePages']=[p.url,f.url]
    log['expectedWorker']=url+'/e7-sw-v50.js'
    audit.mark('startProposal');a=send(p,f,'O');audit.mark('review',len(a['slots']),log['offline'])
    log['extra']=dict(hits-previous)
    audit.mark('cancel');f.click('#review-cancel')
    log['after']=dig(p);log['immediate']=snapshot('immediate')
    f.wait_for_selector('#review-dialog',state='hidden',timeout=5500)
    log['closed']=dig(p);log['hidden']=snapshot('hidden')
    audit.mark('again');again=p.reload(timeout=13000);audit.mark('againResponse',again.from_service_worker)
    child=p.wait_for_selector('#view-plan').content_frame()
    child.wait_for_selector('#e3-next',state='attached',timeout=5500)
    log['control2']=[p.evaluate('navigator.serviceWorker.controller?.scriptURL'),child.evaluate('navigator.serviceWorker.controller?.scriptURL')]
    log['readback']=snapshot('readback')
    audit.mark('reopened',again.from_service_worker,log['control2'])
    log['reopened']=[again.from_service_worker,dig(p)]
    log['throughReload']=dict(hits-previous)
    # Observe the delayed browser update even after a fast cached navigation.
    p.wait_for_timeout(3600)
   finally:
    # Preserve the three observations even when validation prevents JSON output.
    fields=('offlineAt','offlinePages','offline','workerRequests','extra','after','closed','reopened','throughReload')
    print('offline observations',J({k:log.get(k) for k in fields}),file=sys.stderr,flush=True)
    audit.mark('restore')
    ctx.set_offline(False)
    audit.mark('restored')
    try:audit.stop()
    finally:audit.mark('exitPage',dict(audit.pending))
 elif mode=='speed':
  for t,n in [(pre,12),(wed,8)]:
   with session(seed(t,n,big)) as s:
    p,f=startpage(s,t)
    p.wait_for_function('!!navigator.serviceWorker.controller')
    a=send(p,f,'new'+('week' if t==pre else 'mid'))
    f.click('#review-cancel')
    a['after']=dig(p)
    a['ready']=f.is_enabled('#e3-next')

 elif mode=='race':
  with session(seed()) as s:
   p,f=startpage(s,pre)
   q,g=startpage(s,pre)
   def snap():return {'plan':dig(p),'protected':{k:sha(v) for k,v in storage(p).items() if 'undo' in k or 'ledger' in k or k.endswith(':plan')},'review':f.is_visible('#review-dialog'),'ready':f.is_enabled('#e3-next'),'notice':f.locator('body').inner_text()[:170]}
   log['before']=snap()
   log['mismatch']=f.evaluate("""()=>new Promise((ok,no)=>{
    const w=new Worker('e7-proposal-worker.js');w.onmessage=e=>{w.terminate();ok(e.data)};w.onerror=()=>no(Error('worker'));w.postMessage({id:701,context:{},generation:'mismatch-test'})
   })""")
   log['rejected']=snap()
   f.evaluate("window.delay=true")
   f.click('#e3-next')
   f.wait_for_function('!!window.release',timeout=15000)
   log['held']=f.evaluate('buffered')
   changed(q,pre,13);p.wait_for_timeout(230)
   f.evaluate('release()')
   p.wait_for_timeout(430)
   log['stale']=snap()
   log['released']=f.evaluate('obs')
   assert not log['stale']['review'] and not dig(p)
   a=send(p,f,'recovered')
   c=send(q,g,'other')
   g.click('#review-adopt')
   g.wait_for_selector('#review-dialog',state='hidden')
   p.wait_for_timeout(360)
   log['first']=snap()
   assert dig(p)
   if f.is_visible('#review-adopt') and f.is_enabled('#review-adopt'):f.click('#review-adopt')
   p.wait_for_timeout(360)
   log['second']=snap()
   log['message']=f.locator('#review-refusal').all_inner_texts()
   assert log['first']['plan']==dig(p)
   if f.is_visible('#review-cancel'):f.click('#review-cancel')
   changed(q,wed,8)
   p,f=startpage(s,wed,p)
   a=send(p,f,'healthy')
   f.click('#review-cancel')
   log['after']=snap()

 elif mode=='warn':
  rows=json.loads(J(small))
  if mode=='warn':rows[0]['mint']=rows[1]['mint']=None
  with session(seed(rows=rows)) as s:
   p,f=startpage(s,pre)
   a=send(p,f,mode)
   commit(p,f,a)
   initial=storage(p)
  with session(initial) as s:
   p,f=startpage(s,pre)
   a['imported']=dict(digest=dig(p),screen=panel(f),days=days(f))
   history(s,p,a)
 elif mode=='event':
  from urllib.parse import quote
  eid='pokesleep-tool:synthetic separation:'+week
  source=dict(id=eid,start=week,end='2026-11-23',name='補正分類テスト',upstreamRevision='a'*40,verifiedTarget={},verifiedEffects=dict(dish=1.25,berryBurst=1.4),eligibleFields=None)
  initial={k.replace('manual%3A'+week,quote(eid,safe='')):v.replace(event,eid).replace('"source":null','"source":'+J(source)) for k,v in seed().items()}
  with session(initial) as s:
   p,f=startpage(s,pre)
   log['initial']=f.locator('body').inner_text()[:200]
   a=send(p,f,'event')
   assert 'きのみバースト倍率は未反映' not in f.locator('#e3-warning').inner_text()
   f.locator('#review-day-nav button').last.click()
   assert panel(f,True)['warnings']==a['screen']['warnings']
   commit(p,f,a)
   p,f=reopen(s,p,pre,a)
   for day in [0,6]:
    f.locator('#day-nav button').nth(day).click()
    assert 'きのみバースト倍率は未反映' not in f.locator('#week-content').inner_text()
    assert not panel(f)['warnings']

 elif mode in ('alerts','notes','heal','combo','zone','rolling'):
  for key in (['single','mimic','pair'] if mode=='notes' else ['shade','assist','alerts'] if mode=='alerts' else [mode]):
   with session(seed(rows=data['zone' if key=='rolling' else key])) as s:
    p,f=startpage(s,pre)
    a=send(p,f,key)
    commit(p,f,a)
    p,f=reopen(s,p,pre,a)
    if key in ('combo','zone','rolling'):
     for i,(t,n) in enumerate(([(wed,8),('2026-11-18T16:05',13)] if key=='rolling' else [(wed,8),(late,13)])+([(late,13)] if key=='zone' else []),1):
      if i==3:retrigger(p)
      else:changed(p,t,n)
      p,f=startpage(s,t,p)
      if i==1 and key=='zone':
       f.click('#m5-prep-skills-open')
       inp=f.locator('#m5-zone-value');inp.fill('0');inp.press('Enter')
       p.wait_for_timeout(300)
       if inp.is_visible():f.click('#m5-prep-skills-open')
       p,f=startpage(s,t,p)
      a=send(p,f,key+str(i))
      commit(p,f,a)
      p,f=reopen(s,p,t,a)
    history(s,p,a)

recipes={r['id']:r['name'] for r in data['recipes']}
def near(a,b):assert abs(a-b)<=1e-6,(a,b)
def num(x):return [x[k] for k in ('berry','meal','skill')]
notice={
 'H':'ほっぺすりすりによる追加のスキル発動は予測エナジーに含みません。',
 'N':'ほっぺすりすりによるげんき回復と追加のスキル発動は予測に含みません。',
 'C':'おてつだいカバーによる追加のスキル発動は予測エナジーに含みません。',
 'M':'つきのひかりによるげんき回復は予測に含みません。',
 'P':'マイナスによる味方のげんき回復は予測に含みません。',
 'D':'ダークライによる味方のげんき低下は予測に含みません。',
 'T':'たくわえるの効果は予測に含みません。','Y':'ゆびをふるの効果は予測に含みません。',
 **{k:v+'はエナジーチャージのコピーのみを予測しています。' for k,v in [('A','へんしん'),('B','ものまね'),('X','へんしん・ものまね')]}}
def skills(panel):
 assert len(set(panel['warnings']))==len(panel['warnings'])
 assert not any(x in panel['text'] for x in ('推定発動率','きのみジュース'))
 assert '未回収' not in panel['text'] and 'げんきは100' not in panel['text']
 return [x for x in panel['warnings'] if not x.startswith(('参考計算','未確認のイベント'))]

def validate(log):
 assert not log['errors'] and not log['failed'],log['errors']+log['failed']
 steps=log['steps']
 assert len(steps)==counts[mode] and len({a['id'] for a in steps})==counts[mode]
 assert len(log['workers'])==len(steps)+(2 if mode=='race' else 0)
 assert all(w.endswith('/app/e7-proposal-worker.js') for w in log['workers'])
 by={a['id']:a for a in steps}
 totals=log['totals']={}
 for key,a in by.items():
  generation='v215/2' if key=='C0' else 'v220/2'
  assert a['req']['generation']==a['response']['generation']==generation
  assert a['response']['status']=='PROVISIONAL' and not a['screen']['bad'] and len(a['slots'])==29
  assert a['response']['sourceCommit']=='663bf018f69633d2d7d108b5f833d97874b74c41'

  if key=='shade':assert a['choice']['reason']=='KEEP_CURRENT' and {'party','moon','nuzzle'}<=set(a['choice']['effectCodes'])
  expected={'C0':'D','shade':'H','single':'NMA','mimic':'NMB','pair':'NPYD','alerts':'TYX','assist':'CH'}.get(key,'H' if key=='heal' or key.startswith(('combo','zone','rolling')) else '')
  assert skills(a['screen'])==[notice[k] for k in expected],(key,a['screen'])
  y=a['forecast'];x=a['choice'];r=a['response']
  if y:
   row=x['rows'][x['selected']]
   assert row['decision']=='SELECTED' and row['energy']==x['energy']==y['energy']
   assert row['pair']==[r['selectedPrimary'],r['selectedSecondary']]
   parts=[num(y['before']),num(y['energy'])]
   assert a['screen']['text'].startswith(y['period']+'予測総エナジー')
  elif 'stored' in a:parts=a['legacyParts']
  else:raise AssertionError(key)
  sums=[sum(xs) for xs in zip(*parts)];totals[key]=[sums,sum(sums)]
  ints=[floor(x+.5) for x in sums]
  assert a['screen']['nums']==[sum(ints),*ints],key
  if 'stored' not in a:continue
  rec=a['record']
  assert type(rec['collectionVersion']) is int and rec['collectionVersion']==2 and rec['sourceCommit']==r['sourceCommit']
  assert [a['ledger'][rec[k+'Id']] for k in ('primary','secondary')]==[r['selectedPrimary'],r['selectedSecondary']]
  assert a['stored']==[w[:3] for w in a['slots']],key
  if y:assert a['attached'] and a['savedForecast']['check']
  screen=[w for day in range(7) for w in a['review'][str(day)]]
  assert len(screen)==28 and a['review']==a['adoptDays']
  for w,(slot,team,dish) in zip(screen,a['stored'][1:]):
   assert w==[slot,team,recipes[dish] if dish else None if slot=='sleep' else '料理なし'],(key,w)
  for stage in ['adopt','reload','imported','history']:
   if stage not in a:continue
   if stage=='adopt':p=a[stage]
   else:
    view=a[stage];p=view['screen']
    assert view['digest']==a['saved'] and view['days']==a['review'],(key,stage)
   assert p['nums']==a['screen']['nums'] and not p['bad'] and not skills(p)
   assert p['text'].splitlines()[0]==a['screen']['text'].splitlines()[0]
   assert p['warnings']==[]
  if 'history' in a:

   assert '採用時の予測' in a['ended'] and a['return']

 if mode=='event':
  assert by['event']['cta']=='未反映の補正を了承して採用'
  assert by['event']['screen']['text'].count('きのみバースト')==1 and 'きのみバースト' not in by['event']['adopt']['text']
 if mode=='warn':
  assert by['warn']['choice']['method']=='individual-week-v1' and by['warn']['screen']['nums'][0]==2542080
 if mode=='A':
  sw=log['sw']
  assert sw['controller']==sw['scope']+'e7-sw-v50.js' and sw['keys']==['pokesleep-strategy-root-v220']
  for name in assets+['e7-sw-v50.js']:
   hits,h,ref=log['online'][name]
   assert hits>0 and h==ref==sha(product(name)),name
   if name in assets:assert sw['data'][name]==[h]*3
 if mode in ('offline','saved'):
  reload_sw,parent,child=log['offline']
  assert reload_sw,('offline reload',log['offlinePages'])
  assert parent==child==log['expectedWorker'],('controllers',parent,child,log['offlinePages'])
  assert log['control2']==[log['expectedWorker']]*2,'second control'
  assert by['O']['prior']==log['digest'],'initial'
  assert log['immediate']==log['hidden']==log['readback']==log['before'],'plan mutation'
  assert log['after']==log['closed']==log['digest'],'cancel saved'
  assert log['reopened']==[True,log['digest']],'reopen'
  assert not log['extra'] and not log['throughReload'],'unexpected delivery'
  log['traffic']=audit.verify()
 if mode=='race':
  race=log
  assert race['mismatch']['result']=={'status':'BLOCKED','reason':'RELEASE_MISMATCH'}
  for k in ('plan','protected'):
   assert race['before'][k]==race['rejected'][k]==race['stale'][k]
   assert race['first'][k]==race['second'][k]
  assert race['first']['plan']==race['after']['plan'] and race['first']['plan'] and race['message']
  assert not race['stale']['review'] and race['stale']['ready'] and '再提案' in race['stale']['notice']
  assert race['released'][-1][0]=='forwarded'
 if mode=='speed':
  for a in steps:
   assert len(a['req']['obs'])==2 and a['req']['count']==70 and a['ready'] and not a['after']
   assert a['busy'][0][0][0]=='proposal-busy' and a['disabled'] and a['ms']>0

counts={'A':4,'B':2,'C':2,'offline':1,'saved':2,'race':3,'speed':2,'warn':1,'event':1,
 'heal':1,'combo':3,'zone':4,'notes':3,'alerts':3,'rolling':3}
if __name__=='__main__':
 with tempfile.TemporaryDirectory(prefix='strategy-') as scratch,contextlib.chdir(scratch),sync_playwright() as pw:
  b=pw.chromium.launch(args=['--enable-logging=stderr','--disable-background-networking','--disable-component-update',
   '--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1','--no-proxy-server'])
  try:
   for mode in sys.argv[1:] or counts:
    log=dict(mode=mode,errors=[],steps=[],workers=[],dialogs=[],failed=[],version=b.version)
    audit=Audit() if mode in ('offline','saved') else None
    try:
     main()
     validate(log)
    finally:
     if audit:audit.finish()
    print(J(log),flush=True)
  finally:b.close()
