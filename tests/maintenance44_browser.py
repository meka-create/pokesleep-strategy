"""M44 local Chromium. Reuse the isolated server, synthetic seed and Worker observer."""
import strategy_browser as h
from playwright.sync_api import sync_playwright,expect
import json,sys
from datetime import datetime
assert __debug__
h.mode='m44'
h.audit=None
h.log=dict(errors=[],steps=[],workers=[],dialogs=[],failed=[])
def emit(**kw):print(h.J(kw),flush=True)
def stamp(d,t='06:00'):return '2026-11-%02dT%s'%(16+d,t)
def goto(s,p,d,t='06:00',save=False):
 if save:
  p.goto(s[1]+'/?tab=prep&previewNow='+stamp(d,t))
  prior=json.loads(h.storage(p)[h.timeline])['currentInventory']['revision']
  prep=p.frame_locator('#view-prep')
  prep.locator('#btn-inventory').click()
  prep.locator('#save-inventory').click()
  p.wait_for_function("([k,old])=>{let r=JSON.parse(localStorage[k]).currentInventory.revision;return r.startsWith('e2:')&&r!==old}",arg=[h.timeline,prior])
  p.click('#tab-plan')
 else:p.goto(s[1]+'/?tab=plan&previewNow='+stamp(d,t))
 f=p.wait_for_selector('#view-plan').content_frame()
 try:f.wait_for_function("()=>window.PokeF4CIntegratedUI?.status().identityReady")
 except Exception:
  emit(context=f.evaluate("window.PokeF4CIntegratedUI?.status()"),text=f.locator('body').inner_text()[:300],errors=h.log['errors'])
  raise
 return f
def group(f,d):
 g=f.get_by_role('group',name='月火水木金土日'[d]+'曜の朝食')
 expect(g).to_be_visible()
 assert f.locator('#f5-breakfast-control').inner_text().startswith('月火水木金土日'[d]+'曜の朝食')
 return g.locator('button')
def check(f,d,on=0):
 a=group(f,d)
 assert a.all_text_contents()==['調理前','調理済']
 assert [x.get_attribute('aria-pressed') for x in a.all()]==(['true','false'] if not on else ['false','true'])
 return a
def hidden(f):expect(f.locator('#f5-breakfast-control')).to_be_hidden()
def quiet(f):
 hidden(f)
 for sel in ['#e3-next','#e3-primary']:
  expect(f.locator(sel)).to_be_hidden()
  assert f.locator(sel).bounding_box() is None
 expect(f.locator('#m5-prep-skills-open')).to_be_visible()
 assert '現在庫' not in f.locator('#e3-warning').inner_text()
def seed_e2(p,t,n=12):
 # Match the E2 revision contract in the boundary matrix.
 row=json.loads(h.stock(t,n))
 row['currentInventory']['revision']='e2:'+row['currentInventory']['savedAt']
 p.evaluate('a=>localStorage.setItem(...a)',[h.timeline,h.J(row)])
def settime(f,d,t):
 f.evaluate("""t=>{history.replaceState(null,'','?previewNow='+t);dispatchEvent(new Event('pageshow'))}""",stamp(d,t))
 f.wait_for_timeout(150)
def submit(f,choice):
 f.click('#e3-next')
 try:f.wait_for_selector('#review-dialog[open]',timeout=60000)
 except Exception:
  emit(text=f.locator('body').inner_text()[:400],result=f.evaluate('window.reply?.result?.reason'),errors=h.log['errors'])
  raise
 assert f.evaluate('req.context.breakfastStatus')==choice
 r=f.evaluate('reply.result')
 x=r.get('individualForecast')
 assert x,r.get('individualWeek',{}).get('reason')
 i=r.get('anchorIndex',0)
 w=r['slots'][i]
 emit(at=f.evaluate('req.context.clock.asOf'),stock=f.evaluate('req.context.inventorySavedAt'),input=choice,
  status=r.get('breakfastStatus'),days=r.get('earlyDays'),index=i,hours=w.get('remainingHours'),tap=x.get('tap'),
  next=[[z['recipeId'],z['energyForecast']['instant']['meal'],z['energyForecast']['before']] for z in r['slots'][i+1:i+3]],
  period=x['period'],origin=x.get('origin'),before=x['before'],energy=x['energy'],series=len(x.get('states',[])),
  first=x.get('states',[{}])[0].get('actors'),display=h.panel(f,True)['nums'])
 return r
def adopt(f,p,r):
 prior=h.dig(p);stock=h.storage(p)[h.timeline]
 f.click('#review-adopt')
 try:f.wait_for_selector('#review-dialog',state='hidden',timeout=7500)
 except Exception:
  emit(text=f.locator('#review-dialog').inner_text()[:400],errors=h.log['errors'])
  raise
 assert h.storage(p)[h.timeline]==stock
 cur=[json.loads(v) for k,v in h.plans(p).items() if h.sha(v)!=prior.get(k)]
 assert len(cur)==1 and cur[0].get('earlyDays')==r.get('earlyDays')
 assert cur[0]['individualForecast']['energy']==r['individualForecast']['energy']
 return cur[0]
def new(s):
 p=s[0].new_page()
 p.set_default_timeout(7500)
 p.on('pageerror',lambda err:h.log['errors'].append(str(err)))
 return p
def initial():
 with h.session(h.seed(stamp(1,'05:58'))) as s:
  p=new(s);p.set_viewport_size(dict(width=320,height=850))
  f=goto(s,p,1,save=True)
  a=check(f,1)
  rects=[x.bounding_box() for x in a.all()]
  assert all(b['height']>=44 and b['x']>=0 and b['x']+b['width']<=320 for b in rects)
  assert rects[0]['width']==rects[1]['width'] and rects[0]['y']==rects[1]['y']
  emit(width=320,rects=rects)
  a.nth(1).click();settime(f,1,'06:01');check(f,1,1)
  r=submit(f,'COOKED')
  assert r['anchorIndex']==4 and r['earlyDays']==2 and r['slots'][4]['remainingHours']==1.5
  assert r['slots'][5]['recipeId']==None and len(r['slots'][5]['team'])==5 and r['slots'][6]['recipeId']
  assert r['individualForecast']['tap']==8
  assert f.locator('#review-slots [data-slot=morning] .meal').inner_text()=='調理済'
  f.click('#review-cancel');check(f,1,1);assert not h.plans(p)
  r=submit(f,'COOKED');v=adopt(f,p,r);hidden(f)
  saved=h.dig(p);p.reload();f=p.wait_for_selector('#view-plan').content_frame()
  f.wait_for_selector('#week-plan-body');hidden(f)
  assert h.dig(p)==saved
  assert f.locator('#slots [data-slot=morning] .meal').inner_text()=='調理済'
  emit(cancel=True,reload=True,adopted=v['earlyDays'])
  f=goto(s,p,2,save=True);check(f,2).nth(1).click()
  # An inventory race during review cannot confirm Wednesday.
  r=submit(f,'COOKED')
  assert r['earlyDays']==6
  q=new(s);q.goto(s[1]+'/e7-manifest-v50.webmanifest')
  h.changed(q,stamp(2,'06:01'),13);p.wait_for_timeout(250)
  if f.is_visible('#review-adopt') and f.is_enabled('#review-adopt'):f.click('#review-adopt')
  p.wait_for_timeout(250);assert h.dig(p)==saved
  emit(conflict='preserved')
def repeat():
 with h.session(h.seed(stamp(1,'05:55'))) as s:
  p=new(s);f=goto(s,p,1,'05:55');check(f,1)
  r=submit(f,'UNCOOKED');v=adopt(f,p,r)
  old=v['slots'][5];assert old['recipeId']
  quiet(f)
  prior=h.dig(p)
  # A later E2 observation with broken undo cannot prove cooking.
  k=next(k for k in h.storage(p) if ':undo:' in k)
  undo=h.storage(p)[k]
  p.evaluate("k=>localStorage.setItem(k,'null')",k)
  seed_e2(p,stamp(1,'05:56'));settime(f,1,'05:56')
  check(f,1).nth(1).click();expect(f.locator('#e3-next')).to_be_disabled()
  expect(f.locator('#e3-warning')).to_contain_text('現在庫を保存')
  p.evaluate('a=>localStorage.setItem(...a)',[k,undo])
  f=goto(s,p,1,save=True);check(f,1).nth(1).click()
  r=submit(f,'COOKED');x=r['individualForecast']
  assert x['tap']==8 and len(x['states'])==12 and any(a[3]>0 for a in x['states'][0]['actors'])
  assert x['before']['meal']==old['energyForecast']['instant']['meal']>0
  assert r['slots'][5]['recipeId']==old['recipeId'] and r['slots'][5]['energyForecast']['instant']['meal']==0
  assert h.dig(p)==prior
  v=adopt(f,p,r);hidden(f)
  saved=h.dig(p)
  f.click('#manual-sleep');f.click('#e3-undo')
  expect(f.locator('#e7-feedback-message')).to_contain_text('睡眠編成モード')
  f.click('#e7-feedback-ok')
  expect(f.locator('#auto-sleep')).to_have_attribute('aria-pressed','true')
  hidden(f);assert h.dig(p)==saved
  emit(undo='mark and record unchanged')
  f=goto(s,p,1,'07:40',True);hidden(f)
  m=f.locator('#slots [data-slot=morning]')
  assert m.locator('button.avatar-tap').count()==m.locator('button').count()==5
  assert not m.locator('[aria-label="代替料理を確認"],.hint').count()
  assert 'alt-available' not in m.get_attribute('class')
  later=submit(f,None);y=later['individualForecast']
  assert y['tap']==9 and y['before']['meal']==x['before']['meal'] and y['origin']==x['origin']
  adopt(f,p,later)
  emit(sameSave=True,after=True)
def table():
 with h.session(h.seed()) as s:
  p=new(s);f=goto(s,p,-1,'21:00')
  for kind in ['initial','F4']:
   for d in range(7):
    seed_e2(p,stamp(d,'04:00'))
    settime(f,d,'03:59');hidden(f)
    settime(f,d,'04:00');a=check(f,d)
    f.evaluate('window.req=null')
    f.click('#e3-next');f.wait_for_function('()=>!!window.req')
    assert f.evaluate("req.context.breakfastStatus==='UNCOOKED'&&!!req.previous==="+str(kind=='F4').lower())
    f.evaluate("dispatchEvent(new Event('e7-plan-history-leave'))")
    a.nth(1).click();settime(f,d,'07:29');check(f,d,1)
    h.changed(p,stamp(d,'07:29'),12)
    settime(f,d,'07:30');hidden(f)
    h.changed(p,stamp(d,'07:31'),12)
    settime(f,d,'07:31')
    if d==0 and kind=='initial':check(f,0)
    else:hidden(f)
    for t in ['12:00','18:00']:
     settime(f,d,t);hidden(f)
    emit(kind=kind,day=d,default='UNCOOKED',redraw='COOKED')
   edges(s,p,kind)
   if kind=='initial':
    h.changed(p,h.pre,12);f=goto(s,p,-1,'21:00')
    v=adopt(f,p,submit(f,None))
    assert v['kind']=='REAL_BOX_PLAN_V112'
  # Restore the pre-week inventory used to adopt F4 before the Tue save.
  h.changed(p,h.pre,12)
  f=goto(s,p,1,save=True);check(f,1).nth(1).click()
  r=submit(f,'COOKED')
  assert r['earlyDays']==2 and len(r['individualForecast']['states'])==12
  v=adopt(f,p,r);hidden(f)
  assert v['slots'][5]['recipeId'] and v['slots'][5]['energyForecast']['before']['meal']>0
  emit(F4=True)
def edges(s,p,kind):
 # Keep inventory time separate from the seconds on the screen clock.
 def wall(d,t):p.clock.set_fixed_time(datetime.fromisoformat(stamp(d,t)+'+09:00'))
 wall(0,'03:59:59');h.changed(p,h.pre,12)
 p.goto(s[1]+'/?tab=plan')
 f=p.wait_for_selector('#view-plan').content_frame()
 f.wait_for_function("()=>window.PokeF4CIntegratedUI?.status().identityReady")
 for d in range(7):
  states=[]
  for t in ['03:59:59','04:00:00','07:29:59','07:30:00','07:30:01']:
   wall(d,t)
   if t=='04:00:00':seed_e2(p,stamp(d,'04:00'))
   if t=='07:29:59':seed_e2(p,stamp(d,'07:29'))
   if t=='07:30:01' and d==0:h.changed(p,stamp(d,'07:30'),12)
   f.evaluate("dispatchEvent(new Event('pageshow'))")
   f.wait_for_timeout(150)
   selected=t in ['04:00:00','07:29:59'] or (d==0 and t=='07:30:01' and kind=='initial')
   if selected:check(f,d)
   else:hidden(f)
   states.append(int(f.is_visible('#f5-breakfast-control')))
  emit(edges=kind,day=d,states=states)
def offline():
 with h.session(h.seed(stamp(1))) as s:
  p=new(s);f=goto(s,p,1)
  p.wait_for_function('!!navigator.serviceWorker.controller')
  pairs=p.evaluate("""async()=>{
   const cache=await caches.open('pokesleep-strategy-root-v220')
   const proof=await (await cache.match('.installed-sha256')).json()
   return Promise.all(Object.entries(proof.hashes).map(async ([url,key])=>{
    const bytes=await (await cache.match(url)).arrayBuffer()
    const raw=await crypto.subtle.digest('SHA-256',bytes)
    return [new URL(url).pathname.slice(1),key,Array.from(new Uint8Array(raw),n=>n.toString(16).padStart(2,'0')).join('')]
   }))
  }""")
  assert len(pairs)==93 and all(a==b==h.sha(h.product(name)) for name,a,b in pairs)
  emit(cached=len(pairs),sha256={k:b for k,a,b in pairs if k in h.assets})
  s[0].set_offline(True)
  assert p.reload().from_service_worker
  f=p.wait_for_selector('#view-plan').content_frame()
  check(f,1).nth(1).click()
  r=submit(f,'COOKED')
  assert r['earlyDays']==2 and not r['slots'][5]['recipeId']
  adopt(f,p,r)
  saved=h.dig(p)
  assert p.reload().from_service_worker
  f=p.wait_for_selector('#view-plan').content_frame()
  f.wait_for_selector('#week-plan-body');hidden(f)
  assert h.dig(p)==saved and f.locator('#slots [data-slot=morning] .meal').inner_text()=='調理済'
  emit(offline='Worker, adoption and reload')
def scope():
 from urllib.parse import quote
 eid='pokesleep-tool:synthetic separation:'+h.week
 src=dict(id=eid,start=h.week,end='2026-11-23',name='M44',upstreamRevision='a'*40,verifiedTarget={},
  verifiedEffects=dict(dish=1.25),eligibleFields=None)
 base=h.seed(stamp(1))
 event={k.replace('manual%3A'+h.week,quote(eid,safe='')):v.replace(h.event,eid).replace('"source":null','"source":'+h.J(src)) for k,v in base.items()}
 nextweek={k.replace(h.week,'2026-11-23'):v.replace(h.week,'2026-11-23').replace('2026-11-17','2026-11-24') for k,v in base.items()}
 with h.session(base) as s:
  p=new(s);f=goto(s,p,1)
  check(f,1).nth(1).click()
  for rows,d in [(event,1),(base,1),(nextweek,8)]:
   f.evaluate("rows=>Object.assign(localStorage,rows)",rows)
   settime(f,d,'06:00')
   check(f,1).nth(1).click()
  assert not h.plans(p)
  emit(scope='event, original and next week reset')
def boundaries():
 # No preview query. Exercise the idle timer with JST wall time and the
 # real Worker, then hold its response across the 04:00 boundary.
 def at(t):return datetime.fromisoformat(stamp(1,t)+'+09:00')
 with h.session(h.seed(stamp(1,'03:59'))) as s:
  p=new(s);p.clock.install(time=at('03:59:40'))
  p.goto(s[1]+'/?tab=plan')
  f=p.wait_for_selector('#view-plan').content_frame()
  f.wait_for_selector('#e3-next');hidden(f)
  f.evaluate("window.delay=true");f.click('#e3-next')
  f.wait_for_function('()=>!!window.buffered',timeout=60000)
  assert f.evaluate("req.context.breakfastStatus===null && buffered[1]==='PROVISIONAL'")
  p.clock.fast_forward(20000)
  f.evaluate("release()")
  f.wait_for_function('()=>!PokeF4CIntegratedUI.isProposing()')
  check(f,1)
  assert not f.is_visible('#review-dialog') and not h.plans(p)
  emit(at='04:00',heldWorker='rejected')
  h.changed(p,stamp(1,'07:29'),12)
  p.clock.set_system_time(at('07:29:20'))
  f.evaluate("dispatchEvent(new Event('pageshow'))")
  f.wait_for_timeout(400)
  check(f,1).nth(1).click()
  submit(f,'COOKED')
  p.clock.fast_forward(40000)
  if f.is_visible('#review-adopt') and f.is_enabled('#review-adopt'):f.click('#review-adopt')
  f.wait_for_timeout(500);hidden(f)
  assert not h.plans(p)
  emit(at='07:30',review='rejected')
if __name__=='__main__':
 with sync_playwright() as pw:
  h.b=pw.chromium.launch(args=['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1','--no-proxy-server'])
  try:
   for key in sys.argv[1:] or ['initial','repeat','table','boundaries','offline','scope']:
    dict(initial=initial,repeat=repeat,table=table,boundaries=boundaries,offline=offline,scope=scope)[key]()
    assert not h.log['errors'],h.log['errors']
    emit(passed=key,version=h.b.version)
  finally:h.b.close()
