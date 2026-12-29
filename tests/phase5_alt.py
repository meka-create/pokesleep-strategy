from preview_browser_f4c_v112 import BASE,seed,server,sync_playwright
import time

def check_meals(p,days):
 start=time.monotonic()
 def geometry():
  heights=p.locator('#slots .slot:not([data-slot=sleep])').evaluate_all('es=>es.map(e=>e.offsetHeight)')
  assert len(heights)==3 and max(heights)-min(heights)<=1,heights
  metrics=p.locator('.alt-trigger').evaluate("""b=>{
   const rect=e=>e.getBoundingClientRect(),m=b.parentElement.querySelector('.meal');
   const a=rect(b),i=rect(b.firstChild),r=rect(m),t=document.createRange();
   t.selectNodeContents(m);
   const text=rect(t);
   return [a.width,a.height,i.width,i.height,i.top-r.top-1,rect(b.closest('.slot')).bottom-i.bottom,
    Math.abs(text.top+text.height/2-i.top-i.height/2),a.left-text.right,
    rect(b.closest('.slot')).bottom-a.bottom,a.top-rect(b.closest('.slot').querySelector('.mini-roster')).bottom];
  }""")
  assert metrics[:4]==[44,44,24,24] and min(metrics[4:6])>=3 and metrics[6]<=3 and min(metrics[7:])>=-.5,metrics
  # Measure the text, including the space occupied by the original inline marker.
  assert p.locator('#slots .meal').evaluate_all("""es=>es.every(e=>{
   const r=e.getBoundingClientRect(),s=getComputedStyle(e),mark=getComputedStyle(e,'::before');
   const t=document.createRange();t.selectNodeContents(e);
   const text=t.getBoundingClientRect(),line=parseFloat(s.lineHeight);
   const gap=r.top-e.closest('.slot').querySelector('.mini-roster').getBoundingClientRect().bottom;
   return Math.abs(gap-9)<.5&&Math.abs(r.height-9-line)<.5&&r.height<=28.5&&
    Math.abs(text.left-r.left-parseFloat(mark.width)-6)<.5&&
    Math.abs(text.top+text.height/2-r.top-9-line/2)<2&&s.fontSize==='11px';
  })""")

 def toggle(index,window):
  meal=p.locator('#slots .meal').nth(index)
  assert meal.evaluate("""e=>e.matches('summary')&&getComputedStyle(e,'::before').content.includes('▸')""")
  icon=p.locator('.alt-trigger svg')
  def relative_top():
   return icon.bounding_box()['y']-meal.bounding_box()['y']
  if index==2:top=relative_top()
  meal.tap(position={'x':32,'y':16})
  p.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
  opened=p.locator('#slots details[open]')
  assert opened.count()==1 and not p.locator('#alt-dialog').is_visible()
  group=opened.locator('.m2-reserve')
  assert group.is_visible() and '最低残す（この料理の後）' in group.inner_text()
  expected=p.evaluate("""ids=>{
   const totals={};
   for(const id of ids.filter(Boolean)){
    for(const [code,n] of Object.entries(PokeRecipes.find(r=>r.id===id).requirements)){
     const name=PokeMaster.ingredients[code];
     totals[name]=(totals[name]||0)+n;
    }
   }
   return Object.entries(totals).map(([name,n])=>name+'を最低'+n+'個残す');
  }""",days[window+1:])
  actual=group.locator('.m2-reserve-item').evaluate_all("""es=>es.map(e=>{
   const r=e.getBoundingClientRect(),card=e.closest('.slot').getBoundingClientRect();
   const label=e.getAttribute('aria-label');
   return r.height>0&&r.bottom<=card.bottom&&r.right<=card.right&&
    label.endsWith('最低'+e.innerText.slice(1)+'個残す')&&label;
  })""")
  assert expected and sorted(actual)==sorted(expected),(actual,expected)
  if index==2:
   button=p.locator('.alt-trigger')
   assert abs(relative_top()-top)<1
   assert button.evaluate("""b=>b.getBoundingClientRect().bottom<=
    b.parentNode.querySelector('.m2-reserve').getBoundingClientRect().top+.5""")
   button.tap(position={'x':2,'y':3})
   keep=p.locator('#alt-keep span').evaluate_all("""es=>es.map(e=>
    e.querySelector('img').alt+'を最低'+e.textContent.slice(1)+'個残す')""")
   assert sorted(keep)==sorted(expected)
   p.locator('#alt-close').tap()
   assert opened.count()==1
   # The shell refreshes the same plan on activation. Observe a real redraw.
   old=meal.element_handle()
   p.evaluate("dispatchEvent(new Event('pageshow'))")
   old.wait_for_element_state('hidden',timeout=3000)
   assert opened.count()==1 and group.is_visible()
  meal.tap(position={'x':4,'y':16})
  assert not opened.count()

 # Reuse the adopted F4 plan. Thursday has later recipes, unlike Sunday dinner.
 for hour,slot in [(8,'morning'),(13,'noon'),(21,'evening')]:
  p.goto(BASE.replace('2026-11-16T00:10',f'2026-11-19T{hour:02}:06'))
  p.locator(f'#slots [data-slot={slot}] .alt-trigger').wait_for()
  for width in [412,360]:
   p.set_viewport_size({'width':width,'height':915})
   geometry()
 before=p.evaluate('({...localStorage})')
 for width in [412,360]:
  p.set_viewport_size({'width':width,'height':915})
  for i in range(3):toggle(i,13+i)
  # Open state belongs to this particular day, not the same slot on Friday.
  p.locator('#slots summary.meal').first.tap()
  assert p.locator('#slots details[open]').count()==1
  p.locator('#day-nav button').nth(4).tap()
  assert not p.locator('#slots details[open]').count()
  assert not p.locator('.alt-trigger').count()
  toggle(0,17)
  p.locator('#day-nav button').nth(3).tap()
  assert not p.locator('#slots details[open]').count()
  geometry()
  assert p.locator('.alt-available .meal').evaluate("""e=>{
   const old=e.textContent;
   e.textContent='長い料理名'.repeat(8);e.style.fontSize='20px';
   const r=document.createRange();r.selectNodeContents(e);
   const text=r.getBoundingClientRect(),b=document.querySelector('.alt-trigger').getBoundingClientRect();
   const fits=r.getClientRects().length>1&&text.right<=b.left&&text.bottom<=e.getBoundingClientRect().bottom&&
    Math.abs(text.top+text.height/2-b.top-b.height/2-4)<4;
   e.textContent=old;e.style.fontSize='';return fits;
  }""")
 assert p.evaluate('({...localStorage})')==before
 # Reuse the F4 adoption in a separate storage context for a real F5 re-adoption.
 p=p.context.browser.new_page(has_touch=True,timezone_id='Asia/Tokyo')
 p.route('https://**/*',lambda route:route.abort())
 p.goto(BASE.split('/app/')[0]+'/app/e7-select.css')
 p.evaluate("""d=>{
  const k=Object.keys(d).find(k=>k.endsWith(':timeline')),s=JSON.parse(d[k]);
  Object.assign(s.currentInventory,{revision:'thu',savedAt:'2026-11-19T21:06:00+09:00'});
  s.currentInventory.values['とくせんリンゴ']=74;
  d[k]=JSON.stringify(s);Object.assign(localStorage,d);
 }""",before)
 p.goto(BASE.replace('2026-11-16T00:10','2026-11-19T21:06'))
 p.locator('#e3-next[data-action=F5_REPROPOSE]').click(timeout=8000)
 p.locator('#review-adopt').click(timeout=30000)
 p.locator('#review-dialog').wait_for(state='hidden')
 before=p.evaluate('({...localStorage})')
 days=p.evaluate("""JSON.parse(localStorage[Object.keys(localStorage).find(k=>k.includes(':partial:'))]).slots.map(s=>s.recipeId)""")
 assert all(days[13:16])
 assert p.locator('#slots div.meal').count()==2
 assert p.locator('#slots div.meal').evaluate_all("es=>es.every(e=>getComputedStyle(e,'::before').visibility==='hidden')")
 assert p.locator('#slots .m2-reserve').count()==1
 for width in [412,360]:
  p.set_viewport_size({'width':width,'height':915})
  geometry()
  toggle(2,15)
 p.locator('#day-nav button').nth(4).tap()
 toggle(0,17)
 assert p.evaluate('({...localStorage})')==before
 p.close()
 print('Weekly meal touch and geometry PASS',round(time.monotonic()-start,2))

def check_initial_selection(browser):
 # Hold the real initialization lock until the synthetic event has been installed.
 ctx=browser.new_context(timezone_id='Asia/Tokyo')
 ctx.route('https://**/*',lambda route:route.abort())
 gate=ctx.new_page()
 gate.goto(BASE.split('/app/')[0]+'/app/e7-select.css')
 key='pokesleep-strategy-f4c-v112:box-ledger'
 gate.evaluate("""key=>new Promise(held=>{
  navigator.locks.request(key,()=>new Promise(done=>{window.release=done;held()}))
 })""",key)
 p=ctx.new_page()
 errors=[]
 p.on('pageerror',lambda error:errors.append(error.stack))
 p.goto(BASE)
 assert p.evaluate('async key=>(await navigator.locks.query()).pending.some(l=>l.name===key)',key)
 p.evaluate("d=>{localStorage.clear();Object.assign(localStorage,d)}",seed)
 gate.evaluate('release()')
 p.wait_for_function("window.PokeF4CIntegratedUI.status().identityReady")
 assert p.evaluate("s=>Object.entries(s).every(([k,v])=>localStorage.getItem(k)===v)",seed)
 assert not errors,errors
 ctx.close()

with sync_playwright() as pw:
 b=pw.chromium.launch()
 check_initial_selection(b)
 ctx=b.new_context(has_touch=True,viewport={'width':412,'height':915},timezone_id='Asia/Tokyo')
 # A live F2 refresh can change checkedAt during the raw storage comparisons.
 ctx.route('https://**/*',lambda route:route.abort())
 p=ctx.new_page()
 errors=[]
 p.on('pageerror',lambda error:errors.append(error.stack))
 p.goto(BASE)
 p.evaluate("d=>{localStorage.clear();Object.assign(localStorage,d)}",seed)
 p.reload()
 p.wait_for_function("window.PokeF4CIntegratedUI?.status().identityReady")
 t=time.time()
 p.locator('#e3-next').click()
 p.locator('#review-adopt').wait_for(timeout=90000)
 print('F4',time.time()-t)
 assert not p.locator('.alt-trigger').count()
 pref='pokesleep-strategy-f3-v120:prep:2026-11-16:manual%3A2026-11-16'
 p.evaluate("k=>localStorage.setItem(k,'{')",pref)
 p.locator('#review-adopt').click()
 p.locator('#review-dialog').wait_for(state='hidden')

 days=p.evaluate("JSON.parse(localStorage[Object.keys(localStorage).find(k=>k.startsWith('pokesleep-strategy-f4c-v112:plan:'))]).slots.map(x=>x.recipeId)")

 i=max(i for i,x in enumerate(days) if x)
 stamp=f"2026-11-{16+(i-1)//4}T{[4,12,18][(i-1)%4]:02}:00"
 url=BASE.replace('2026-11-16T00:10',stamp)
 check_meals(p,days)
 p.goto(url)
 p.locator('.alt-trigger').wait_for()
 # No later meal or pot note: a plain label must not advertise a disclosure.
 assert p.locator('.alt-available div.meal').evaluate("e=>getComputedStyle(e,'::before').visibility==='hidden'")
 assert i==27
 before=p.evaluate('({...localStorage})')
 p.evaluate("""()=>{
 window.altWrites=[];
 for(const op of ['setItem','removeItem','clear']){
  const old=Storage.prototype[op];
  Storage.prototype[op]=function(...args){
   if(this===localStorage)altWrites.push(args[0]);
   return old.apply(this,args);
  };
 }
 }""")
 for width in [412,360]:
  p.set_viewport_size({'width':width,'height':915})
  assert p.locator('.alt-trigger').count()==1
  assert p.locator('.alt-trigger').evaluate('e=>e.offsetWidth===44&&e.offsetHeight===44&&e.firstChild.getBoundingClientRect().width===24')
  heights=p.locator('#slots .slot:not([data-slot=sleep])').evaluate_all('es=>es.map(e=>e.offsetHeight)')
  assert len(heights)==3 and len(set(heights))==1,heights
  assert p.locator('.alt-available .meal').evaluate("""e=>{
   const old=e.textContent,b=document.querySelector('.alt-trigger').getBoundingClientRect();
   e.textContent='長い料理名'.repeat(10);
   const r=document.createRange();r.selectNodeContents(e);
   const fits=[...r.getClientRects()].every(rect=>rect.right<=b.left+1);
   e.textContent=old;return fits;
  }""")
 p.locator('.alt-trigger').click(timeout=5000)

 cells=p.locator('#alt-grid input')
 assert cells.count()==20 and cells.evaluate_all('a=>a.every(i=>i.value==="0")')
 pot=p.locator('#alt-pot')
 assert pot.input_value()=='171'
 name=p.locator('#alt-name')
 total=p.locator('#alt-total')
 assert total.inner_text()=='0個' and '食材在庫を入力' in name.inner_text()
 assert not p.locator('#alt-images').evaluate('e=>e.open')
 assert pot.evaluate("e=>e.offsetWidth===50&&e.offsetHeight===(innerWidth<=370?23:25)&&getComputedStyle(e).fontSize==='12px'&&getComputedStyle(e.parentElement).gap==='9px'")
 for width in [412,360]:
  p.set_viewport_size({'width':width,'height':915})
  assert cells.evaluate_all("""es=>new Set(es.map(e=>e.offsetLeft)).size===4&&
    new Set(es.map(e=>e.offsetTop)).size===5&&es.every(e=>{
     const c=e.parentElement,img=c.firstChild,s=getComputedStyle(c);
     return s.borderRadius==='13px'&&s.backgroundColor==='rgb(38, 59, 78)'&&
      Math.abs(c.offsetWidth/c.offsetHeight-1.25)<.04&&img.offsetWidth>=29&&
      e.offsetHeight===(innerWidth<=370?23:25)&&getComputedStyle(e).fontWeight==='800';
    })""")
 assert p.locator('#alt-files').evaluate("e=>getComputedStyle(e,'::file-selector-button').backgroundColor==='rgb(32, 57, 78)'")
 apple=p.locator('#alt-grid [data-key=apple]')
 p.locator('#alt-grid label:has([data-key=apple]) img').click()
 assert apple.evaluate('e=>document.activeElement===e&&e.selectionStart===0&&e.selectionEnd===1')
 assert '食材在庫を入力' in name.inner_text()
 p.keyboard.type('70')
 assert apple.input_value()=='70' and total.inner_text()=='70個'
 p.keyboard.press('Backspace')
 assert apple.input_value()=='7' and total.inner_text()=='7個'
 assert 'リンゴ' in name.inner_text(),name.inner_text()
 apple.fill('')
 assert apple.input_value()=='' and total.inner_text()=='—'
 pot.focus()
 assert apple.input_value()=='0' and total.inner_text()=='0個' and 'ありません' in name.inner_text()
 apple.fill('7')
 assert name.evaluate("e=>getComputedStyle(e).fontSize==='18px'&&getComputedStyle(e).color==='rgb(245, 202, 120)'")
 for n in ['6','0','-1','1.5','','7']:
  pot.fill(n)
  assert ('リンゴ' in name.inner_text())==(n=='7')
 for n in ['','1.2','-3','601','7']:
  apple.fill(n)
  assert ('リンゴ' in name.inner_text())==(n=='7')
 for w,h in [(412,915),(412,440),(360,400)]:
  p.set_viewport_size({'width':w,'height':h})
  cells.last.focus()
  p.wait_for_timeout(100)
  assert p.locator('#alt-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
  assert cells.last.bounding_box()['y']+cells.last.bounding_box()['height']<=h
 p.locator('#alt-close').click()
 p.locator('.alt-trigger').click()
 assert apple.input_value()=='7' and pot.input_value()=='7'
 assert 'リンゴ' in name.inner_text()
 # Exercise the actual stock worker before controlling its replies.
 p.locator('#alt-images').evaluate('e=>e.open=true')
 with p.expect_worker() as started:
  p.locator('#alt-files').set_input_files(dict(name='invalid.png',mimeType='image/png',buffer=b'invalid'))
 assert started.value.url.endswith('/e7-stock-worker.js')
 p.wait_for_function("document.querySelector('#alt-status').textContent.includes('選び直すか手入力')")
 assert apple.input_value()=='7' and '読み取れません' in name.inner_text()
 # Controlled responses exercise browser binding and late messages.
 p.evaluate('''()=>{window.Worker=class{postMessage(){window.job=this} terminate(){}};
 document.querySelector('#alt-images').open=true}''')
 def scan():
  p.locator('#alt-files').set_input_files(dict(name='a.png',mimeType='image/png',buffer=b'x'))
  assert '読み取り中' in name.inner_text()
 def finish(total,count=9):
  p.evaluate("([total,count])=>job.onmessage({data:{protocol:2,results:[{cards:[{id:'apple',state:'normal',count}],bag:{total,capacity:600}}]}})",[total,count])
 # A failed scan preserves the entries and hides any previous result.
 def failed_scan():
  assert '読み取れません' in name.inner_text() and not p.locator('#alt-required').inner_text()
  assert total.inner_text()=='7個'
  assert apple.input_value()=='7'
 failed_scan()
 p.locator('#alt-images').evaluate('e=>e.open=false')
 p.wait_for_timeout(60)
 failed_scan()
 p.locator('#alt-close').click()
 p.locator('.alt-trigger').click()
 failed_scan()
 pot.fill('12')
 failed_scan()
 p.evaluate("dispatchEvent(new Event('pageshow'))")
 p.wait_for_timeout(200)
 failed_scan()
 for i in range(20):cells.nth(i).dispatch_event('input')
 failed_scan()
 apple.fill('-1')
 assert '整数' in name.inner_text()
 apple.fill('7')
 failed_scan()
 # One actual stock change reuses the retained apple count.
 milk=p.locator('#alt-grid [data-key=milk]')
 milk.focus()
 failed_scan()
 milk.fill('1')
 assert total.inner_text()=='8個' and 'リンゴ' in name.inner_text()
 milk.fill('0')
 assert 'リンゴ' in name.inner_text()
 p.locator('#alt-images').evaluate('e=>e.open=true')
 # Capture only the 30s worker deadline; other browser timers stay real.
 p.evaluate("""()=>{const schedule=window.setTimeout;
  window.setTimeout=(f,ms,...args)=>{
   if(ms===30000)window.fireDeadline=f;
   return schedule(f,ms,...args);
  }}""")
 scan()
 p.evaluate("job.onerror({preventDefault(){}})")
 failed_scan()
 scan()
 p.evaluate("fireDeadline()")
 failed_scan()
 scan()
 p.evaluate("job.onmessage({data:{protocol:2,results:[{bag:null,cards:[{id:'apple',state:'normal',count:7}]}]}})")
 failed_scan()
 scan()
 p.evaluate("window.oldJob=job")
 scan()
 p.evaluate("oldJob.onmessage({data:{error:true}})")
 finish(7,7)
 assert not p.locator('#alt-status').text_content()
 assert 'リンゴ' in name.inner_text()
 p.locator('#alt-images').evaluate('e=>e.open=true')
 scan()
 p.locator('#alt-cancel').click()
 assert 'リンゴ' in name.inner_text()
 scan()
 finish(8)
 assert apple.input_value()=='7' and '合計が一致しません' in p.locator('#alt-status').inner_text()
 scan()
 p.evaluate("job.onmessage({data:{protocol:2,results:[{cards:[{id:'apple',state:'full',count:7}],bag:{total:7,capacity:800}}]}})")
 assert '容量と設定' in p.locator('#alt-status').inner_text()
 failed_scan()
 scan()
 apple.fill('8')
 finish(9)
 assert apple.input_value()=='8'
 scan()
 finish(9)
 assert apple.input_value()=='9'
 p.locator('#alt-images').evaluate('e=>e.open=true')
 scan()
 p.locator('#alt-close').click()
 finish(8)
 p.locator('.alt-trigger').click()
 assert apple.input_value()=='9' and 'リンゴ' in name.inner_text()
 # A complete two-frame import replaces all values together.
 p.locator('#alt-images').evaluate('e=>e.open=true')
 files=[dict(name=n+'.png',mimeType='image/png',buffer=b'x') for n in ['a','b']]
 p.locator('#alt-files').set_input_files(files)
 p.evaluate('''job.onmessage({data:{protocol:2,results:[
  {cards:[{id:'apple',state:'normal',count:8}],bag:{total:11,capacity:600}},
  {cards:[{id:'milk',state:'normal',count:3}],bag:null}]}})''')
 assert apple.input_value()=='8' and milk.input_value()=='3' and total.inner_text()=='11個'
 assert 'リンゴ' in name.inner_text()
 p.locator('#alt-images').evaluate('e=>e.open=true')
 p.locator('#alt-dialog').evaluate('d=>d.scrollTop=d.scrollHeight')
 assert p.locator('#alt-files').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
 p.locator('#alt-close').click()
 assert p.evaluate('altWrites')==[]
 assert before==p.evaluate('({...localStorage})')
 # A pre-week adopted card must arm Monday's timer before any meal exists.
 from datetime import datetime,timedelta
 monday=datetime.fromisoformat('2026-11-16T04:00:00+09:00')
 timed=b.new_page(timezone_id='Asia/Tokyo')
 timed.clock.install(time=monday-timedelta(minutes=2))
 timed.clock.pause_at(monday-timedelta(seconds=20))
 timed.goto(BASE.split('/app/')[0]+'/app/e7-select.css')
 timed.evaluate('s=>Object.assign(localStorage,s)',before)
 timed.goto(BASE.split('?')[0]+'?eventStart=2026-11-16')
 timed.locator('#week-plan-body').wait_for()
 timed.clock.run_for(19999)
 assert timed.locator('.alt-trigger').count()==0
 timed.clock.run_for(1)
 assert timed.locator('[data-slot=morning] .alt-trigger').count()==1
 timed.clock.run_for(1)
 assert timed.locator('.alt-trigger').count()==1
 timed.close()
 other=ctx.new_page()
 other.goto(BASE.split('/app/')[0]+'/app/e7-select.css')
 other.evaluate("""()=>{const k=Object.keys(localStorage).find(k=>k.endsWith(':timeline'));
 const o=JSON.parse(localStorage[k]);o.currentInventory.revision+='2';localStorage[k]=JSON.stringify(o)}""")
 p.wait_for_timeout(500)
 p.locator('.alt-trigger').click()
 assert apple.input_value()=='0' and '食材在庫を入力' in name.inner_text()
 # U2 permits counts above the image recognizer's per-card limit.
 p.evaluate("""()=>{const k='pokesleep-strategy-e7-player-v1',s=JSON.parse(localStorage[k]);
 s.bag=1200;localStorage[k]=JSON.stringify(s)}""")
 p.reload()
 p.locator('.alt-trigger').click()
 apple.fill('0')
 pot.fill('7')
 assert name.inner_text()=='現在の条件で作れる代替料理はありません。'
 for qty in ['999','1000','1200']:
  apple.fill(qty)
  assert 'リンゴ' in name.inner_text()
 apple.fill('1201')
 assert '超え' in name.inner_text()
 apple.fill('1199')
 milk=p.locator('#alt-grid [data-key=milk]')
 milk.fill('1')
 assert 'リンゴ' in name.inner_text()
 milk.fill('2')
 assert '超え' in name.inner_text()
 for wrong in ['n','-1','1.5','10001']:
  apple.fill(wrong)
  assert '整数' in name.inner_text()
 apple.fill('')
 assert '整数' in name.inner_text() and total.inner_text()=='—'
 p.locator('#alt-close').click()
 p.goto(BASE.replace('2026-11-16T00:10','2026-11-23T00:00'))
 p.wait_for_function('window.PokeF4CIntegratedUI')
 assert not p.locator('.alt-trigger').count()
 assert not errors,errors
 print('ALT browser PASS')
 b.close()
server.shutdown()
