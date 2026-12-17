from preview_browser_f4c_v112 import BASE,seed,server,sync_playwright
import time
with sync_playwright() as pw:
 b=pw.chromium.launch()
 ctx=b.new_context(viewport={'width':412,'height':915},timezone_id='Asia/Tokyo')
 p=ctx.new_page()
 errors=[]
 p.on('pageerror',lambda error:errors.append(error))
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
 p.goto(url)
 p.locator('.alt-trigger').wait_for()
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
  assert p.locator('.alt-trigger').evaluate('e=>e.offsetWidth===44&&e.offsetHeight===44&&e.firstChild.getBoundingClientRect().width===28')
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
 assert pot.evaluate("e=>e.offsetWidth===74&&e.offsetHeight===32&&getComputedStyle(e.parentElement).gap==='9px'")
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
 p.wait_for_function("document.querySelector('#alt-status').textContent.includes('撮り直す')")
 assert apple.input_value()=='7' and '読み取れません' in name.inner_text()
 # Controlled responses exercise browser binding and late messages.
 p.evaluate('''()=>{window.Worker=class{postMessage(){window.job=this} terminate(){}};
 document.querySelector('#alt-images').open=true}''')
 def scan():
  p.locator('#alt-files').set_input_files(dict(name='a.png',mimeType='image/png',buffer=b'x'))
  assert '読み取り中' in name.inner_text()
 def finish(total,count=9):
  p.evaluate("([total,count])=>job.onmessage({data:{frames:[{cards:[{id:'apple',count}],bag:{total,capacity:600}}]}})",[total,count])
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
 p.evaluate("job.onmessage({data:{frames:[{bag:null,cards:[{id:'apple',count:7}]}]}})")
 failed_scan()
 scan()
 p.evaluate("window.oldJob=job")
 scan()
 p.evaluate("oldJob.onmessage({data:{error:true}})")
 finish(7,7)
 assert 'リンゴ' in name.inner_text()
 p.locator('#alt-images').evaluate('e=>e.open=true')
 scan()
 p.locator('#alt-cancel').click()
 assert 'リンゴ' in name.inner_text()
 scan()
 finish(8)
 assert apple.input_value()=='7' and p.locator('#alt-status').inner_text()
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
 p.evaluate('''job.onmessage({data:{frames:[
  {cards:[{id:'apple',count:8}],bag:{total:11,capacity:600}},
  {cards:[{id:'milk',count:3}],bag:null}]}})''')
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
