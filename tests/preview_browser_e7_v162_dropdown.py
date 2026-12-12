"""v162: actual mobile Chromium hit-testing of common dropdowns in U3/U2."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
import functools, threading, json

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/'
NORMAL='シアンの砂浜'
EX1='ワカクサ本島EX'
EX2='シアンの砂浜EX'

def trigger(f,id):
    return f.locator('#'+id+' + .custom-select .custom-trigger')
def menu(f,id):
    return f.locator('#'+id+'-listbox')

def all_reachable(f,id):
    m=menu(f,id)
    # The old list could have a valid bounding box yet be clipped by the
    # field-card ancestor. Test actual hit targets for EVERY option after
    # scrolling only the menu, not the page or using force clicks.
    result=m.evaluate("""m=>{
      const v=window.visualViewport,top=v?.offsetTop||0,bottom=top+(v?.height||innerHeight);
      const r=m.getBoundingClientRect(),scroll=window.scrollY;
      const bad=[];
      for(const e of m.children){
       const a=e.getBoundingClientRect();
       m.scrollTop+=a.top+a.height/2-(r.top+m.clientTop+m.clientHeight/2);
       const b=e.getBoundingClientRect();
       const y=Math.max(r.top+m.clientTop+1,Math.min(r.bottom-2,b.top+b.height/2));
       if(y<b.top||y>=b.bottom||!e.contains(document.elementFromPoint(b.left+b.width/2,y)))bad.push(e.textContent);
      }
      return {bad,count:m.children.length,top:r.top,bottom:r.bottom,viewTop:top,viewBottom:bottom,
        scrollUnchanged:scroll===window.scrollY,height:r.height,left:r.left,right:r.right,width:innerWidth};
    }""")
    assert result['count']>0 and not result['bad'],(id,result)
    assert result['top']>=result['viewTop']-1 and result['bottom']<=result['viewBottom']+1,(id,result)
    assert result['left']>=-1 and result['right']<=result['width']+1 and result['height']<=243,(id,result)
    assert result['scrollUnchanged'],(id,result)

def choose(f,id,value,inspect=True):
    t=trigger(f,id)
    t.scroll_into_view_if_needed()
    t.tap()
    m=menu(f,id)
    m.wait_for(state='visible')
    assert t.get_attribute('aria-expanded')=='true'
    if inspect: all_reachable(f,id)
    index=f.locator('#'+id).evaluate('(e,value)=>Array.from(e.options).findIndex(o=>o.value===value)',value)
    assert index>=0,(id,value)
    # Scroll the list only; tap the actual choice (not native select_option).
    opt=m.locator('.custom-opt').nth(index)
    opt.evaluate("""e=>{const m=e.parentElement,r=m.getBoundingClientRect(),a=e.getBoundingClientRect();
      m.scrollTop+=a.top+a.height/2-(r.top+m.clientTop+m.clientHeight/2)}""")
    opt.tap()
    assert f.locator('#'+id).input_value()==value,(id,value)
    assert menu(f,id).is_hidden(),id
    assert trigger(f,id).get_attribute('aria-expanded')=='false',id

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx=browser.new_context(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,
                                device_scale_factor=2.75,timezone_id='Asia/Tokyo')
        # All local assets are real; external images cannot affect test timing.
        ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(BASE) else route.abort())
        page=ctx.new_page()
        page.clock.set_fixed_time(datetime(2026,12,3,7,0,tzinfo=timezone.utc))
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(BASE+'?tab=plan&previewNow=2026-12-03T16:00',wait_until='domcontentloaded')
        f=page.frame_locator('#view-plan')
        trigger(f,'event-field').wait_for()
        f.locator('#event-details').evaluate('(e)=>e.open=true')
        # First-run manual form, future week. Use native date input only.
        f.locator('#event-start').fill('2026-12-07')
        f.locator('#event-start').dispatch_event('change')
        choose(f,'event-food','curry')
        choose(f,'event-field',NORMAL)
        assert f.locator('#event-details').evaluate("e=>getComputedStyle(e).overflow")== 'hidden'
        # Directly demonstrate the old containing-block clipping on the real
        # card: temporarily simulate ONLY legacy absolute menu positioning.
        t=trigger(f,'event-field')
        t.tap()
        m=menu(f,'event-field')
        old=m.evaluate("""m=>{
         const copy=m.cloneNode(true);
         copy.removeAttribute('popover');copy.removeAttribute('id');copy.hidden=false;
         copy.style.cssText='position:absolute;left:0;right:0;width:auto;top:calc(100% + 4px);bottom:auto;max-height:242px';
         m.parentElement.append(copy);
         const visibility=m.style.visibility;m.style.visibility='hidden';
         const r=copy.getBoundingClientRect(),card=copy.closest('#event-details').getBoundingClientRect();
         const y=Math.min(r.bottom-4,innerHeight-4),x=r.left+r.width/2;
         const out=y>card.bottom&&!copy.contains(document.elementFromPoint(x,y));
         copy.remove();m.style.visibility=visibility;return {out,menuBottom:r.bottom,cardBottom:card.bottom};
        }""")
        assert old['out'],old
        all_reachable(f,'event-field')
        t.press('Escape')
        assert m.is_hidden()
        # Save a real manual event; changing menus alone must not rewrite it.
        f.locator('#event-save').tap()
        key='pokesleep-strategy-u3-e3-v1:2026-12-07:manual%3A2026-12-07:conditions'
        page.wait_for_function('''([key,field])=>JSON.parse(localStorage.getItem(key))?.confirmed?.fields.field===field''',arg=[key,NORMAL])
        f.locator('#event-details').evaluate('(e)=>e.open=true')
        saved=page.evaluate('k=>localStorage.getItem(k)',key)
        assert saved and json.loads(saved)['confirmed']['fields']['field']==NORMAL,saved
        # Cover normal -> EX -> other EX -> normal and repeat in smaller
        # viewports with different scroll positions and all berry controls.
        for width,height in [(393,852),(320,568),(430,640),(393,420)]:
            page.set_viewport_size({'width':width,'height':height})
            for field in [EX1,EX2,NORMAL,EX2,EX1,NORMAL]:
                choose(f,'event-field',field)
                assert f.locator('#event-details').get_attribute('data-ex')==str(field.endswith('EX')).lower()
                if field.endswith('EX'):
                    choose(f,'e6-berry-main','フェアリー')
                    choose(f,'e6-berry-sub1','はがね')
                    choose(f,'e6-berry-sub2','ノーマル')
                    choose(f,'e6-ex-effect','skill')
            choose(f,'event-food','dessert')
            choose(f,'event-food','curry')
            # Reposition on viewport resize while menu is open, then exercise
            # keyboard reveal; scroll changes must not create a second menu.
            t=trigger(f,'event-field');t.tap()
            page.set_viewport_size({'width':width,'height':height+50})
            page.wait_for_timeout(120)
            all_reachable(f,'event-field')
            t.press('End')
            t.press('Home')
            t.press('Escape')
            assert menu(f,'event-field').is_hidden()
            # Collapse while open, then reopen; stale top-layer menus must die.
            t.tap()
            f.locator('#event-details').evaluate('(e)=>e.open=false')
            menu(f,'event-field').wait_for(state='hidden')
            page.wait_for_timeout(100)
            assert menu(f,'event-field').get_attribute('hidden') is not None
            assert t.get_attribute('aria-expanded')=='false'
            f.locator('#event-details').evaluate('(e)=>e.open=true')
            choose(f,'event-field',NORMAL)
        assert page.evaluate('k=>localStorage.getItem(k)',key)==saved,'draft edits changed confirmed ledger'
        # Event source dropdown uses same implementation. Select the manual
        # entry without changing the saved event to a different source.
        choose(f,'event-source-select','')
        choose(f,'event-field',EX1)
        choose(f,'e6-berry-main','フェアリー')
        choose(f,'e6-berry-sub1','はがね')
        choose(f,'e6-berry-sub2','ノーマル')
        choose(f,'e6-ex-effect','skill')
        f.locator('#event-save').tap()
        page.wait_for_function('''([key,field])=>JSON.parse(localStorage.getItem(key))?.confirmed?.fields.field===field''',arg=[key,EX1])
        committed=page.evaluate('k=>localStorage.getItem(k)',key)
        assert json.loads(committed)['confirmed']['fields']['field']==EX1
        page.reload(wait_until='domcontentloaded')
        f=page.frame_locator('#view-plan')
        f.locator('#event-field').wait_for(state='attached')
        f.locator('#event-details').evaluate('(e)=>e.open=true')
        assert f.locator('#event-field').input_value()==EX1
        assert page.evaluate('k=>localStorage.getItem(k)',key)==committed
        # Preparation controls are exercised in the existing real F3 test,
        # including redraw/focus and saved-data assertions.
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
    server.server_close()
