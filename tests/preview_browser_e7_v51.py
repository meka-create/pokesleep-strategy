"""E7 v51 persistent tabs: actual Chromium, same-origin storage, history, retained DOM."""
import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass
server=ThreadingHTTPServer(('127.0.0.1',0),
    functools.partial(Quiet,directory=str(ROOT)))
thread=threading.Thread(target=server.serve_forever,daemon=True)
thread.start()
BASE=f'http://127.0.0.1:{server.server_port}/'
errors=[]
def select(frame,id,value):
    frame.locator('#'+id).evaluate(
        """(e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));}""",value)
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,
            args=['--no-sandbox','--disable-dev-shm-usage'])
        context=browser.new_context(viewport={'width':393,'height':852},
            timezone_id='Asia/Tokyo')
        page=context.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda dialog:dialog.accept())
        def ready(tab):
            page.wait_for_function("""(tab)=>{
               const f=document.querySelector('#view-'+tab);
               try{
                return document.documentElement.dataset.activeTab===tab
                    && !f.hidden && f.contentDocument?.readyState==='complete'
                    && document.getElementById('status').hidden
                    && f.contentWindow.location.href.includes(
                        tab==='plan'?'U3_Strategy_UI':tab==='prep'?'U2_Prep_Local':'U4_Box_Preview');
               }catch(e){return false}
            }""",arg=tab,timeout=20000)
            return page.frame_locator('#view-'+tab)
        def tab(tab):
            page.locator('#tab-'+tab).click()
            return ready(tab)
        def marker(tab,value):
            page.locator('#view-'+tab).evaluate(
                '(f,val)=>{f.contentWindow.__v51_marker=val}',value)
        def get_marker(tab):
            return page.locator('#view-'+tab).evaluate(
                '(f)=>f.contentWindow.__v51_marker||null')
        page.goto(BASE+'?previewNow=2026-11-08T16:00',
            wait_until='domcontentloaded')
        plan=ready('plan')
        assert page.locator('#tab-plan').get_attribute('aria-current')=='page'
        assert page.locator('#view-prep').is_hidden()
        assert page.locator('#view-box').is_hidden()
        assert page.locator('#e7-frame').count()==0,'old single iframe returned'
        assert plan.locator('#e6-footer').is_hidden(),'old footer still visible'
        marker('plan','keep-plan')
        select(plan,'event-start','2026-11-09')
        select(plan,'event-field','シアンの砂浜')
        select(plan,'event-food','all')
        plan.locator('#event-save').click()
        page.wait_for_function("()=>JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected'))?.weekStart==='2026-11-09'")
        selection=page.evaluate(
            "()=>JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected'))")
        assert selection=={'id':'manual:2026-11-09','weekStart':'2026-11-09'},selection

        prep=tab('prep')
        assert 'eventId=manual%3A2026-11-09' in page.locator('#view-prep').evaluate(
            '(f)=>f.contentWindow.location.href')
        assert 'pokesleepStock=' not in page.locator('#view-prep').evaluate(
            '(f)=>f.contentWindow.location.href')
        assert prep.locator('#e6-footer').is_hidden()
        marker('prep','keep-prep')
        prep.locator('#btn-inventory').click()
        cells=prep.locator('#inventory-panel [data-key]')
        assert cells.count()==20
        cells.first.fill('13')
        prep.locator('#save-inventory').click()
        data=page.evaluate("""()=>{
            const id='manual:2026-11-09';
            return JSON.parse(localStorage.getItem('pokesleep-strategy-u2-e2-v1:2026-11-09:'+
              encodeURIComponent(id)+':timeline'));
        }""")
        assert data['eventId']=='manual:2026-11-09'
        assert page.evaluate("""()=>localStorage.getItem('pokesleep-strategy-u2-e2-v1:2026-11-09:timeline')""") is None, 'New event inventory must not use the week-only key'
        assert 13 in data['currentInventory']['values'].values()

        plan=tab('plan')
        assert get_marker('plan')=='keep-plan','plan was unnecessarily reconstructed after stock update'
        assert page.locator('#tab-plan').get_attribute('aria-current')=='page'
        # F4-C integrated: an event without a real Box/player must never
        # offer or silently adopt the former illustrative 5-Pokemon mock.
        assert plan.locator('#week-content').is_hidden()
        assert plan.locator('#e3-next').is_hidden()
        assert plan.locator('#m5-prep-skills-open').is_hidden()
        assert not plan.locator('#review-dialog').evaluate('(e)=>e.open')
        old=page.evaluate("""()=>{
          return JSON.parse(localStorage.getItem(
           'pokesleep-strategy-u3-e3-v1:2026-11-09:manual%3A2026-11-09:plan')||'null')
        }""")
        assert old and old.get('hasApplied') is False
        prep=tab('prep')
        assert get_marker('prep')=='keep-prep','prep was unnecessarily reconstructed after failed proposal'
        prep.locator('#btn-inventory').click()
        prep.locator('#inventory-panel [data-key]').first.fill('14')
        prep.locator('#save-inventory').click()
        plan=tab('plan')
        assert get_marker('plan')=='keep-plan'
        assert not plan.locator('#review-dialog').evaluate('(e)=>e.open')
        assert page.locator('#tab-plan').get_attribute('aria-current')=='page'

        box=tab('box')
        assert box.locator('#e6-footer').is_hidden()
        marker('box','keep-box')
        assert box.locator('#player-title').is_hidden(), 'Player card should live in Settings'
        box.locator('#e7-more-open').click()
        box.locator('#e7-more-player').click()
        page.wait_for_function("""()=>document.getElementById('e7-settings-dialog')?.open &&
          document.getElementById('e7-settings-title').textContent==='プレイヤー情報'""",
          timeout=10000)
        page.locator('#e7-settings-pot').fill('57')
        page.locator('#e7-settings-bag').fill('700')
        page.locator('#e7-settings-player-save').click()
        saved=page.evaluate(
            "()=>JSON.parse(localStorage.getItem('pokesleep-strategy-e7-player-v1'))")
        assert saved['pot']==57 and saved['bag']==700
        page.locator('#e7-settings-close').click()
        box.locator('#box-query').fill('未保存の検索')
        plan=tab('plan')
        box=tab('box')
        assert get_marker('box')=='keep-box','box was reconstructed on ordinary navigation'
        assert box.locator('#box-query').input_value()=='未保存の検索', 'Unsaved box search was lost'

        # Repeated navigation: maintain the 3 documents and scroll position.
        for n in range(6):
            tab('prep')
            tab('plan')
            tab('box')
        assert get_marker('box')=='keep-box'
        assert get_marker('plan')=='keep-plan'
        assert get_marker('prep')=='keep-prep'
        assert page.locator('#view-plan').count()==1
        assert page.locator('#view-prep').count()==1
        assert page.locator('#view-box').count()==1
        page.evaluate('history.back()')
        ready('plan')
        assert get_marker('plan')=='keep-plan','history.back reloaded or misrouted the document'
        page.evaluate('history.back()')
        ready('prep')
        assert get_marker('prep')=='keep-prep'

        # New week invalidates only event-scoped views.
        plan=tab('plan')
        box=tab('box')
        marker('box','keep-box-across-event')
        box.locator('#box-query').fill('週をまたぐ検索') # unsaved global Box filter
        plan=tab('plan')
        select(plan,'event-start','2026-11-16')
        select(plan,'event-field','シアンの砂浜')
        select(plan,'event-food','all')
        plan.locator('#event-save').click()
        page.wait_for_function("()=>JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected'))?.weekStart==='2026-11-16'")
        selected=page.evaluate("()=>JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected'))")
        assert selected['weekStart']=='2026-11-16',selected
        prep=tab('prep')
        # Parent tab activation is synchronous; child location.replace is async.
        # Do not accept the already-loaded previous event's prep document.
        page.wait_for_function("""()=>{
            const f=document.getElementById('view-prep');
            try{return !f.hidden &&
              f.contentWindow.location.search.includes('eventStart=2026-11-16') &&
              f.contentDocument.readyState==='complete' &&
              document.getElementById('status').hidden;}
            catch(e){return false;}
        }""",timeout=15000)
        src=page.locator('#view-prep').evaluate('(f)=>f.contentWindow.location.href')
        assert 'eventStart=2026-11-16' in src,src
        assert 'eventId=manual%3A2026-11-16' in src,src
        box=tab('box')
        assert get_marker('box')=='keep-box-across-event','global box reloaded after event change'
        assert box.locator('#box-query').input_value()=='週をまたぐ検索','unsaved Box filter lost'
        assert not errors,errors

        page.goto(BASE+'?previewNow=2026-11-16T03:59',wait_until='domcontentloaded')
        ready('prep')
        page.goto(BASE+'?previewNow=2026-11-16T04:00',wait_until='domcontentloaded')
        ready('plan')
        # Old installed/bookmarked entry should redirect into the persistent app.
        page.goto(BASE+'?tab=box',
            wait_until='domcontentloaded')
        page.wait_for_url('**/?tab=box',timeout=12000)
        ready('box')
        # Exactly three tabs; no developer panel in any loaded child.
        for name in ('plan','prep','box'):
            frame=tab(name)
            assert frame.locator('#e6-dev,[data-e6-stage],#e6-reset').count()==0
        assert page.locator('#tabbar button').count()==3
        # Diagnostic clock remains available via explicit test URL.
        page.goto(BASE+'?tab=plan&previewNow=2026-11-16T06:00&devOpen=1',wait_until='domcontentloaded')
        plan=ready('plan')
        assert 'previewNow=2026-11-16T06%3A00' in page.locator('#view-plan').evaluate('(f)=>f.contentWindow.location.href')
        assert plan.locator('#e6-dev').count()==0
        page.goto(BASE+'?tab=prep&previewNow=2026-11-15T16:00',wait_until='domcontentloaded')
        prep=ready('prep')
        assert 'previewNow=2026-11-15T16%3A00' in page.locator('#view-prep').evaluate('(f)=>f.contentWindow.location.href')
        plan=tab('plan')
        # Old messages from a trusted child must not mutate clock or data.
        # Compare within each real message dispatch: background frame startup
        # may independently persist normal state between browser round trips.
        result=page.evaluate("""()=>new Promise((resolve,reject)=>{
          const source=document.getElementById('view-plan').contentWindow;
          const wanted=e=>e.source===source&&e.origin===location.origin&&
            e.data?.protocol==='pokesleep-e7-v51'&&['dev-clock','dev-reset'].includes(e.data.action);
          const snapshot=()=>JSON.stringify({url:location.href,
            records:Object.entries(localStorage).sort(),active:document.documentElement.dataset.activeTab,
            confirm:!!document.getElementById('e7-feedback-dialog')?.open});
          const before=new Map(),results=[];
          const capture=e=>{if(wanted(e))before.set(e.data.action,snapshot())};
          const after=e=>{
            if(!wanted(e))return;
            results.push({action:e.data.action,unchanged:before.get(e.data.action)===snapshot()});
            if(results.length===2){cleanup();resolve(results)}
          };
          const timer=setTimeout(()=>{cleanup();reject(Error('old message not received'))},5000);
          function cleanup(){clearTimeout(timer);removeEventListener('message',capture,true);
            removeEventListener('message',after)}
          addEventListener('message',capture,true);addEventListener('message',after);
          source.eval("for(const action of ['dev-clock','dev-reset']) parent.postMessage({protocol:'pokesleep-e7-v51',action,stage:'start'},location.origin)");
        })""")
        assert result==[{'action':'dev-clock','unchanged':True},{'action':'dev-reset','unchanged':True}],result
        assert not page.locator('#e7-feedback-dialog').evaluate('(e)=>e.open') if page.locator('#e7-feedback-dialog').count() else True
        assert 'previewNow=2026-11-15T16:00' in page.url or 'previewNow=2026-11-15T16%3A00' in page.url
        page.evaluate("""()=>{
            localStorage.setItem('pokesleep-strategy-e7-dev-test-keep','keep-me');
            localStorage.setItem('pokesleep-strategy-u2-e2-v1:2026-11-09:sentinel','unrelated-week');
        }""")
        plan.locator('#event-details').evaluate('(el)=>el.open=true')
        plan.locator('#e7-event-delete').click()
        plan.locator('#e7-feedback-dialog').wait_for(state='visible',timeout=15000)
        assert plan.locator('#e7-feedback-title').inner_text()=='イベントを削除'
        plan.locator('#e7-feedback-ok').click()
        page.wait_for_function("""()=>{
            const plan=document.getElementById('view-plan');
            return localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected')===null
              && new URL(location.href).searchParams.get('previewNow')==='2026-11-15T16:00'
              && !plan.hidden && plan.contentDocument?.readyState==='complete'
              && document.getElementById('status').hidden;
        }""",timeout=15000)
        assert page.evaluate("localStorage.getItem('pokesleep-strategy-u2-e2-v1:2026-11-09:sentinel')")=='unrelated-week'
        assert page.evaluate("localStorage.getItem('pokesleep-strategy-e7-dev-test-keep')")=='keep-me'
        assert page.evaluate("JSON.parse(localStorage.getItem('pokesleep-strategy-e7-player-v1')).pot")==57
        assert page.locator('#tab-plan').get_attribute('aria-current')=='page'
        # Regression: the discarded plan must NOT be restored by old iframe's
        # beforeunload autosave. v51 silently resurrected it after reset.
        old_plan_key='pokesleep-strategy-u3-e3-v1:2026-11-16:manual%3A2026-11-16:plan'
        old_ledger_key='pokesleep-strategy-u3-e3-v1:2026-11-16:manual%3A2026-11-16:conditions'
        assert page.evaluate('(key)=>localStorage.getItem(key)',old_plan_key) is None, 'old plan resurrected after reset'
        assert page.evaluate('(key)=>localStorage.getItem(key)',old_ledger_key) is None, 'old conditions survived reset'
        assert page.evaluate("localStorage.getItem('pokesleep-strategy-u2-e2-v1:2026-11-16:timeline')") is None
        # Enter a DIFFERENT event setup for the same week/id, then reload.
        # The just-entered values, never any pre-reset values, must win.
        plan=ready('plan')
        select(plan,'event-start','2026-11-16')
        select(plan,'event-field','トープ洞窟')
        select(plan,'event-food','salad')
        plan.locator('#event-save').click()
        page.wait_for_function("key=>JSON.parse(localStorage.getItem(key))?.eventInfo?.food==='salad'",arg=old_plan_key)
        saved_plan=page.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',old_plan_key)
        assert saved_plan is not None and saved_plan['eventInfo']['field']=='トープ洞窟', saved_plan
        assert saved_plan['eventInfo']['food']=='salad',saved_plan
        selected=page.evaluate("()=>JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected'))")
        assert selected=={'weekStart':'2026-11-16','id':'manual:2026-11-16'},selected
        page.reload(wait_until='domcontentloaded')
        plan=ready('plan')  # reset explicitly keeps tab=plan in the shell URL
        assert plan.locator('#event-field').input_value()=='トープ洞窟','old event field returned after reload'
        assert plan.locator('#event-food').input_value()=='salad','old food category returned after reload'
        assert not errors,errors
        for width in (320,393,430):
            page.set_viewport_size({'width':width,'height':852})
            page.wait_for_timeout(30)
            docwidth=page.evaluate('document.documentElement.scrollWidth')
            assert docwidth<=width+2,(width,docwidth)
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print('E7 v51 persistent three tabs / scroll-ready / state sync / history: PASS')
