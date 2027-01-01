"""Adopted F4 and F5, Saturday. Only loopback and synthetic data."""
import maintenance44_browser as m
from maintenance44_browser import h,json,expect
from contextlib import contextmanager
import sys

box=h.prefix+'e7-box-v1'
ledger=h.prefix+'f4c-v112:box-ledger'

def counts(rows):
 return [len(json.loads(rows[box])['items']),len(json.loads(rows[ledger])['ledger']['entries'])]

def context(f):
 return f.evaluate("""()=>{
  const time=new URLSearchParams(location.search).get('previewNow')+':00+09:00';
  const c=PokeF4BE7ReadOnly.readContext(localStorage,
    {scope:PokeE7InventoryScope,e1:PokeE7E1,weekClock:PokeF4BGameWeek},time);
  return [c.status,c.reason||null,time,Date.parse(c.clock?.asOf)===Date.parse(time)];
 }""")

@contextmanager
def diagnose(kind):
 # Capture only counts and known states before the isolated profile closes.
 state=dict(case=kind,step='start')
 try:yield state
 except Exception:
  p=state.pop('page',None)
  try:
   state['counts']=counts(h.storage(p))
   f=p.query_selector('#view-plan').content_frame()
   state['read']=context(f)[:2]
   state.update(f.evaluate("""()=>{
    const s=PokeF4CIntegratedUI.status(),w=document.querySelector('#e3-warning')?.innerText||'';
    return {ready:s.identityReady,eligible:s.eligibleCount,disabled:document.querySelector('#e3-next')?.disabled,
     refusal:['個体を照合','30分','未来','現在庫'].find(x=>(s.problem+w).includes(x))||null};
   }"""))
  except Exception:state['partial']=True
  try:print(h.J(state),file=sys.stderr,flush=True)
  except Exception:pass
  raise

def compare_uncooked(f,r):
 # Replay a clone in a separate Worker. Only the breakfast choice differs.
 assert f.evaluate('req.context.breakfastStatus===null && req.context.breakfastProof===null')
 other=f.evaluate("""async()=>{
  const w=new Worker('e7-proposal-worker.js');
  try{return await new Promise((ok,no)=>{
   w.onmessage=e=>ok(e.data.result);w.onerror=()=>no(Error('control worker'));
   w.postMessage({...req,context:{...req.context,breakfastStatus:'UNCOOKED'}});
  })}finally{w.terminate()}
 }""")
 def main(x):
  forecast=x['individualForecast']
  return (x['status'],x['breakfastStatus'],x.get('earlyDays',0),x['anchorIndex'],
          forecast['period'],forecast['energy'],
          x['selectedPrimary'],x['selectedSecondary'],x['expectedRemainingEnergy'],x['slots'])
 assert len(r['slots'])==29 and main(r)==main(other)
 m.emit(evidence='setting',sent=None,proof=None,response=r['breakfastStatus'],
        equal=True,slots=len(r['slots']),energy=r['individualForecast']['energy'])

def matrix(kind):
 weekly=kind=='F4'
 with h.session(h.seed(h.pre if weekly else m.stamp(5,'05:50'))) as s, diagnose(kind) as state:
  p=state['page']=m.new(s)
  f=m.goto(s,p,-1,'21:00') if weekly else m.goto(s,p,5,'05:50')
  original=m.adopt(f,p,m.submit(f,None if weekly else 'UNCOOKED'))
  assert original['kind']==('REAL_BOX_PLAN_V112' if weekly else 'F5_PARTIAL_PLAN_V119')
  prior=h.dig(p)
  def open_at(t='05:58'):
   f=m.goto(s,p,5,t);f.wait_for_selector('#week-plan-body')
   return f
  def button(f):
   b=f.locator('#e3-next')
   expect(b).to_be_visible();expect(b).to_be_enabled()
   expect(b).to_have_text('作戦を再提案')
  state['step']='unchanged'
  f=open_at();m.quiet(f)
  base=h.storage(p)
  f.locator('#day-nav [aria-label="日曜日"]').click()
  m.settime(f,5,'05:58');m.quiet(f)
  assert not f.evaluate('obs.length') and h.dig(p)==prior
  player=h.prefix+'e7-player-v1'
  def put(k,v):p.evaluate('a=>localStorage.setItem(...a)',[k,v])
  def setting():put(player,h.J(dict(json.loads(base[player]),pot=60)))
  state['step']='setting'
  setting();f=open_at();button(f);m.hidden(f)
  if not weekly:
   r=m.submit(f,None)
   assert r['breakfastStatus']=='UNCOOKED' and f.evaluate('req.context.breakfastProof===null')
   compare_uncooked(f,r)
   f.click('#review-cancel');assert h.dig(p)==prior
  state['step']='mixed'
  m.seed_e2(p,m.stamp(5,'05:57'),13);f=open_at();button(f);m.check(f,5)
  put(h.timeline,base[h.timeline]);f=open_at();button(f);m.hidden(f)
  put(player,base[player])
  state['step']='box-add'
  assert counts(base)==[11,11]
  changed=json.loads(base[box]);changed['items'].append(h.big[-1])
  put(box,h.J(changed));f=open_at();button(f);m.hidden(f)
  added=h.storage(p)
  assert counts(added)==[12,12] and h.dig(p)==prior
  # BOX alone is deliberately inconsistent. Never wait for identityReady here.
  state['step']='box-only'
  put(box,base[box])
  p.goto(s[1]+'/?tab=plan&previewNow='+m.stamp(5,'05:58'))
  f=p.wait_for_selector('#view-plan').content_frame()
  f.wait_for_function("()=>!!window.PokeF4CIntegratedUI?.status().problem")
  ui=f.evaluate('PokeF4CIntegratedUI.status()')
  assert not ui['identityReady'] and '個体を照合' in ui['problem']
  m.hidden(f)
  assert h.dig(p)==prior and h.storage(p)[ledger]==added[ledger]
  state['reason']=f.evaluate("""async k=>(await PokeF4CRealStoreV112.identities(
   localStorage,JSON.parse(localStorage[k]).items,{identity:PokeF4CStableBoxIDs,crypto})).reason""",box)
  assert state['reason']=='BOX_LEDGER_NOT_CURRENT'
  assert counts(h.storage(p))==[11,12] and h.storage(p)[ledger]==added[ledger] and h.dig(p)==prior
  state['step']='pair'
  p.evaluate('d=>Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,v))',
             {box:base[box],ledger:base[ledger]})
  f=open_at();m.quiet(f)
  assert all(h.storage(p)[k]==base[k] for k in (box,ledger)) and h.dig(p)==prior
  m.emit(evidence=kind+'-box',added=counts(added),rejected=state.pop('reason'),
         restored=counts(h.storage(p)),intact=True)
  if weekly:
   state['step']='before-day'
   m.seed_e2(p,m.stamp(5,'03:59'),13);f=open_at();button(f);m.hidden(f)
   put(h.timeline,base[h.timeline]);f=open_at();m.quiet(f)
  state['step']='same-save'
  f=m.goto(s,p,5,'05:58',True)
  stock=json.loads(h.storage(p)[h.timeline])['currentInventory']
  assert stock['values']==json.loads(base[h.timeline])['currentInventory']['values']
  button(f);m.check(f,5)
  f=open_at();button(f);m.check(f,5).nth(1).click()
  m.settime(f,5,'05:59');m.check(f,5,1)
  state['step']='normal-proof'
  r=m.submit(f,'COOKED')
  assert r['earlyDays']==32 and f.evaluate('!!req.context.breakfastProof')
  undo=json.loads(next(v for k,v in base.items() if ':undo:' in k))
  assert f.evaluate('t=>req.context.breakfastProof.after===Date.parse(t)',undo['at'])
  f.click('#review-cancel');assert h.dig(p)==prior
  button(f);m.check(f,5,1)
  state['step']='adopt'
  m.adopt(f,p,m.submit(f,'COOKED'));m.quiet(f)
  setting();f=open_at('06:00');button(f);m.hidden(f)
  m.emit(kind=kind,at='Sat 05:58',noChange='hidden',player='button',box='button',
         sameSave='both',direct=True,cancel=True,cooked='hidden',laterPlayer='button',proof='undo')
def again():
 with h.session(h.seed(m.stamp(5,'05:50'))) as s, diagnose('again') as state:
  p=state['page']=m.new(s);f=m.goto(s,p,5,'05:50')
  def save_at(t):
   state['step']='sync-'+t
   m.settime(f,5,t)
   assert context(f)==['CONTEXT_READY',None,m.stamp(5,t)+':00+09:00',True]
   assert f.evaluate('PokeF4CIntegratedUI.status().identityReady')
   m.seed_e2(p,m.stamp(5,t),13)
  def stock():return json.loads(h.storage(p)[h.timeline])['currentInventory']
  m.adopt(f,p,m.submit(f,'UNCOOKED'));m.quiet(f)
  save_at('05:52');m.settime(f,5,'05:53')
  m.check(f,5);m.adopt(f,p,m.submit(f,'UNCOOKED'));m.quiet(f)
  prior=h.dig(p)
  state['step']='legacy'
  previous=stock()
  p.evaluate("k=>localStorage.removeItem(k)",next(k for k in h.storage(p) if ':undo:' in k))
  f=m.goto(s,p,5,'05:54');f.wait_for_selector('#week-plan-body');m.quiet(f)
  assert not any(':undo:' in k for k in h.storage(p))
  save_at('05:55');m.settime(f,5,'05:56')
  assert stock()['values']==previous['values'] and stock()['revision']!=previous['revision']
  m.check(f,5).nth(1).click()
  expect(f.locator('#e3-next')).to_be_enabled()
  state['step']='30min'
  m.settime(f,5,'06:25');m.check(f,5,1)
  assert '30分' not in f.locator('#e3-warning').inner_text()
  r=m.submit(f,'COOKED')
  assert r['earlyDays']==32 and r['breakfastStatus']=='COOKED'
  assert f.evaluate("""()=>req.context.breakfastProof.after===Date.parse('2026-11-21T05:54:00+09:00')
   && Date.parse(req.context.clock.asOf)-Date.parse(req.context.inventorySavedAt)===1800000""")
  f.click('#review-cancel');assert h.dig(p)==prior
  state['step']='31min'
  m.settime(f,5,'06:26');m.check(f,5,1)
  expect(f.locator('#e3-warning')).to_contain_text('現在庫')
  f.click('#e3-next')
  f.wait_for_function('()=>!PokeF4CIntegratedUI.isProposing()')
  expect(f.locator('#e3-warning')).to_contain_text('30分')
  assert not f.is_visible('#review-dialog') and h.dig(p)==prior
  state['step']='boundary'
  m.settime(f,5,'07:30');m.hidden(f)
  assert h.dig(p)==prior
  m.emit(uncooked='hidden',resave='both',noUndo='observed',expired='visible',boundary='hidden',
         synced=['05:52','05:55'],after='05:54',at30='COOKED/cancel',at31='refused',intact=True)
  # Deliberate negative, isolated from all later positive observations.
  state['step']='future'
  # Reopen at 05:54 with the 05:55 save already present.
  p.goto(s[1]+'/?tab=plan&previewNow='+m.stamp(5,'05:54'))
  f=p.wait_for_selector('#view-plan').content_frame()
  f.wait_for_function("()=>window.PokeF4CIntegratedUI?.status().context==='BLOCKED'")
  state['reason']=context(f)[1]
  assert state['reason']=='INVENTORY_FROM_FUTURE'
  ui=f.evaluate('PokeF4CIntegratedUI.status()')
  assert not ui['identityReady'] and '未来' in ui['problem']
  m.hidden(f)
  assert not f.is_visible('#review-dialog') and h.dig(p)==prior
  m.emit(evidence='future',reason=state['reason'],ready=False,intact=True)
if __name__=='__main__':
 with m.sync_playwright() as pw:
  h.b=pw.chromium.launch(args=['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1','--no-proxy-server'])
  try:
   matrix('F4');matrix('F5');again()
   assert not h.log['errors'],h.log['errors']
  finally:h.b.close()
