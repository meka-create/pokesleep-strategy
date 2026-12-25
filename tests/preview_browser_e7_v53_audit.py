"""E7 audit: explicit event edits must not be silently overridden by previously saved week."""
import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        page=context.new_page()
        page.on('dialog',lambda dialog: dialog.accept())
        problems=[]
        page.on('pageerror',lambda error: problems.append(error.stack))
        page.goto(URL+'?previewNow=2026-11-08T16:00&tab=plan',wait_until='domcontentloaded')
        def select(frame,id,value):
            frame.locator('#'+id).evaluate("""(el,value)=>{
                el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
            }""",value)
        def ready():
            page.wait_for_function("""()=> {
                const f=document.getElementById('view-plan');
                return !f.hidden && f.contentDocument?.readyState==='complete'
                    && document.getElementById('status').hidden;
            }""",timeout=20000)
            return page.frame_locator('#view-plan')
        def recalled(week,field,food):
            # A saved week replaces U3. The previous document can still be complete.
            page.wait_for_function("""([week,field,food])=>{
                const w=document.getElementById('view-plan').contentWindow;
                const owner=JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected'));
                const params=new URL(w.location.href).searchParams;
                return owner?.weekStart===week && owner.id==='manual:'+week
                    && params.get('eventStart')===week && params.get('eventId')===owner.id
                    && !w.__pokesleepE7ResetRevoked && w.__e7BridgeReady
                    && w.document.readyState==='complete' && !w.document.documentElement.inert
                    && ['start','field','food'].every((key,i)=>
                        w.document.getElementById('event-'+key)?.value===[week,field,food][i]);
            }""",arg=[week,field,food],timeout=20000)
        def save(week,field,food,previous=None):
            frame=ready()
            select(frame,'event-start',week)
            if previous:
                recalled(week,previous['field'],previous['food'])
            select(frame,'event-field',field)
            select(frame,'event-food',food)
            frame.locator('#event-save').click()
            key='pokesleep-strategy-u3-e3-v1:'+week+':manual%3A'+week+':plan'
            page.wait_for_function('''([key,food])=>JSON.parse(localStorage.getItem(key))?.eventInfo?.food===food''',arg=[key,food])
            record=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)||"null")',key)
            assert record,('plan not saved',week)
            return record
        a=save('2026-11-09','シアンの砂浜','curry')
        assert a['eventInfo']['field']=='シアンの砂浜'
        b=save('2026-11-16','トープ洞窟','salad')
        assert b['eventInfo']['field']=='トープ洞窟'
        c=save('2026-11-09','ラピスラズリ湖畔','dessert',a['eventInfo'])
        assert c['eventInfo']['field']=='ラピスラズリ湖畔',('old field silently restored',c['eventInfo'])
        assert c['eventInfo']['food']=='dessert',('old food silently restored',c['eventInfo'])
        page.reload(wait_until='domcontentloaded')
        ready()
        recalled('2026-11-09','ラピスラズリ湖畔','dessert')
        stored=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)||"null")',
            'pokesleep-strategy-u3-e3-v1:2026-11-09:manual%3A2026-11-09:plan')
        assert stored['eventInfo']['field']=='ラピスラズリ湖畔'
        assert stored['eventInfo']['food']=='dessert'
        # Load Preparation first; normal event deletion must invalidate
        # the already-loaded sibling, preserve other weeks, and not resurrect.
        page.locator('#tab-prep').click()
        page.wait_for_function("""()=>{
            const f=document.getElementById('view-prep');
            return !f.hidden && f.contentDocument?.readyState==='complete'
                && document.getElementById('status').hidden;
        }""",timeout=20000)
        prep=page.frame_locator('#view-prep')
        assert prep.locator('#e6-dev').count()==0
        page.locator('#tab-plan').click()
        frame=ready()
        frame.locator('#event-details').evaluate('(el)=>el.open=true')
        frame.locator('#e7-event-delete').click()
        frame.locator('#e7-feedback-dialog').wait_for(state='visible',timeout=15000)
        assert frame.locator('#e7-feedback-title').inner_text()=='イベントを削除'
        frame.locator('#e7-feedback-ok').click()
        page.wait_for_function("""()=>{
            const f=document.getElementById('view-plan');
            return !f.hidden && f.contentDocument?.readyState==='complete'
                && document.getElementById('status').hidden
                && localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected')===null;
        }""",timeout=20000)
        akey='pokesleep-strategy-u3-e3-v1:2026-11-09:manual%3A2026-11-09:plan'
        bkey='pokesleep-strategy-u3-e3-v1:2026-11-16:manual%3A2026-11-16:plan'
        assert page.evaluate('(k)=>localStorage.getItem(k)',akey) is None,'old event resurrected from prep reset'
        preserved=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)||"null")',bkey)
        assert preserved and preserved['eventInfo']['field']=='トープ洞窟','unrelated event was erased'
        assert preserved['eventInfo']['food']=='salad'
        assert not problems,problems
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print('E7 midterm explicit event edits: PASS')
