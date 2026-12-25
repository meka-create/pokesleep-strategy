"""Exercise unmodified HTTP documents (including direct navigations) on loopback."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote, urlsplit
import functools, json, os
from playwright.sync_api import sync_playwright, expect
from preview_browser_f4c_v112 import seed, server as fixture_server

fixture_server.shutdown()
fixture_server.server_close()

ROOT = Path(__file__).resolve().parents[1]
FILES = {t: next((ROOT/'app').glob(u+'*.html')).name
         for t,u in [('plan','U3'),('prep','U2'),('box','U4')]}
SEL = 'pokesleep-strategy-u3-e3-v1:selected'
WEEK = '2026-11-16'
ID = 'manual:'+WEEK
SUFFIX = WEEK+':'+quote(ID,safe='')
KEYS = ['pokesleep-strategy-u2-e6-prep-v1:'+SUFFIX,'pokesleep-strategy-f3-v120:prep:'+SUFFIX]
OWNER = dict(weekStart=WEEK,eventId=ID,version=1)
DATA = {**seed,
        KEYS[0]:json.dumps(dict(OWNER,prep=dict(count=1,categories=['curry']))),
        KEYS[1]:json.dumps(dict(OWNER,kind='F3_STOCKPILE_PREF_V120',categories=['curry'],
             selectedRecipes=dict(curry='apple_curry'),targetMeals=dict(curry=21),
             allocatedMeals=dict(curry=21),savedAt='2026-11-12T01:30:00Z'))}
OLD = '#e6-footer,#player-title,#player-save,#generate,#repropose,#resume-draft,#e6-prep-save,.mock-tag,.subbrand,.ver,#ui-toast'
TIME = 'previewNow=2026-11-16T00:10'

class LocalServer(ThreadingHTTPServer):
    request_queue_size = 128

class Quiet(SimpleHTTPRequestHandler):
    # Reuse loopback connections for the repeated asset requests.
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True

    def log_message(self,*args): pass

def view(tab):
    expect(page.locator('#tab-'+tab)).to_have_attribute('aria-current','page')
    expect(page.locator('#tabbar')).to_have_count(1)
    fr = page.frame_locator('#view-'+tab)
    expect(fr.locator('.e7-more-btn')).to_have_count(1)
    expect(fr.locator(OLD)).to_have_count(0)
    return fr

def enter(tab,query='',target=None):
    page.goto(base+'app/'+FILES[tab]+'?'+TIME+'&'+query,wait_until='commit')
    page.wait_for_url(lambda url: urlsplit(url).path=='/')
    fr = view(target or tab)
    assert set(k.split('=')[0] for k in urlsplit(page.url).query.split('&'))=={'previewNow','tab'},page.url
    return fr

def prefs():
    return page.evaluate('ks=>ks.map(k=>localStorage.getItem(k))',KEYS)

def shot(name):
    folder = os.getenv('M27_SHOTS')
    if folder:
        Path(folder).mkdir(exist_ok=True)
        page.screenshot(path=str(Path(folder)/(name+'.png')))

def exercise():
    page.goto(base+'?'+TIME)
    plan=view('plan')
    expect(plan.locator('#slots>*')).to_have_count(0)
    page.locator('#tab-prep').click()
    expect(view('prep').locator('#f3-prep-status')).to_have_text('作戦タブでイベントを選択してください。')
    for tab in FILES:
        enter(tab,'pokesleepStock=private&pokesleepPrep=private&pokesleepPlanWatch=private&e7Doc=5')
        shot('direct-'+tab)
    page.evaluate('d=>Object.assign(localStorage,d)',DATA)
    full='eventStart='+WEEK+'&eventId='+quote(ID,safe='')
    for bad in ['eventStart='+WEEK,'eventId='+ID,full+'-other',full.replace(WEEK,'2026-11-23',1),
                full+'&eventId=X','eventStart=1&eventId=x','e6Reset=u2']:
        enter('prep',bad+'&tab=inventory','plan')
        expect(page.locator('#e7-feedback-dialog')).to_be_visible()
        assert page.evaluate('k=>localStorage[k]',SEL)==DATA[SEL]
        assert prefs()==[DATA[k] for k in KEYS]
        page.locator('#e7-feedback-ok').click()
    prep=enter('prep',full+'&tab=inventory&return=plan')
    expect(prep.locator('#inventory-panel')).to_be_visible()
    page.locator('#tab-plan').click()
    page.go_back()
    view('prep')
    page.go_forward()
    view('plan')
    page.reload()
    view('plan')
    print('direct navigation, owner mismatch, history PASS')
    script='**/e7-prep-settings-v120.js'
    for failure in ['abort','initialize']:
        def fail(route):
            if failure=='abort':
                route.abort()
            else:
                body=route.fetch().text()
                assert 'root.PokeF3PrepPrefsV120=Object.freeze' in body
                route.fulfill(content_type='application/javascript',body=body.replace(
                    'root.PokeF3PrepPrefsV120=Object.freeze',"throw Error('fixture-init');root.PokeF3PrepPrefsV120=Object.freeze"))
        page.route(script,fail)
        prep=enter('prep',full)
        warning=prep.get_by_text('料理・食数設定を読み込めません。再読み込みしてください。')
        expect(warning).to_be_visible()
        expect(prep.locator('#prep-save')).to_be_hidden()
        before=prefs()
        assert before==[DATA[k] for k in KEYS]
        prep.locator('#prep-save').evaluate('el=>el.click()')
        page.locator('#tab-box').click()
        view('box')
        page.locator('#tab-prep').click()
        expect(warning).to_be_visible()
        assert prefs()==before
        print(failure,before,prefs())
        warning.scroll_into_view_if_needed()
        shot('settings-'+failure)
        if failure=='abort':
            prep.locator('#btn-inventory').click()
            expect(prep.locator('#inventory-panel')).to_be_visible()
            prep.locator('input[data-key=apple]').fill('73')
            prep.locator('#save-inventory').click()
            stock='pokesleep-strategy-u2-e2-v1:'+SUFFIX+':timeline'
            record=json.loads(page.evaluate('k=>localStorage.getItem(k)',stock))
            assert record['currentInventory']['values']['とくせんリンゴ']==73
            assert prefs()==before
            print('inventory still writable without recipe settings PASS')
        page.unroute(script)
    prep=enter('prep',full)
    prep.locator('#prep-save').click()
    prep.locator('[data-stock-count="3"]').click()
    row=prep.locator('.prep-v121-row').first
    row.get_by_role('combobox').first.click()
    row.get_by_role('option').nth(1).click()
    prep.locator('body').evaluate("""(e,key)=>{
      const save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
       if(k===key){Storage.prototype.setItem=save;throw Error('second write');}
       return save.call(this,k,v);
      };
    }""",KEYS[1])
    prep.locator('#prep-save').click()
    expect(prep.locator('#f3-v120-warning')).to_contain_text('保存できません')
    assert prefs()==before
    page.evaluate('k=>localStorage.removeItem(k)',SEL)
    prep.locator('#prep-save').click()
    assert prefs()==before
    page.evaluate('d=>Object.assign(localStorage,d)',DATA)
    prep.locator('#prep-save').click()
    old,new=map(json.loads,prefs())
    assert old['prep']['categories']==new['categories'] and len(new['categories'])==3
    assert old['savedAt']==new['savedAt']
    print('rollback, owner removed, dual write PASS',prefs())
    bridge_checks([old,new])

def select_tab(tab):
    page.locator('#tab-'+tab).click()
    expect(page.locator('#tab-'+tab)).to_have_attribute('aria-current','page')
    # The child alert can be laid out behind the parent's loading surface.
    expect(page.locator('#status')).to_be_hidden()
    expect(page.locator('#view-'+tab)).to_be_visible()

def failed_tab(tab,initializing=False):
    select_tab(tab)
    frame=page.frame_locator('#view-'+tab)
    warning=frame.get_by_text('画面を読み込めません。再読み込みしてください。',exact=True)
    expect(warning).to_be_visible()
    expect(warning).to_be_in_viewport()
    expect(frame.locator(OLD)).to_have_count(0)
    expect(frame.locator('#review-adopt:visible,#prep-save:visible,#box-commit:visible')).to_have_count(0)
    roots=frame.locator('body>header.mast,body>main' if tab=='box' else 'body>.shell')
    expect(roots).to_have_count(2 if tab=='box' else 1)
    assert roots.evaluate_all("""nodes=>nodes.every(e=>e.hidden && e.inert &&
        getComputedStyle(e).display==='none' && !e.getClientRects().length)"""),tab
    assert warning.evaluate("e=>e.ownerDocument.body.innerText.trim()===e.textContent")
    if tab=='box':
        frame.locator('#box-clear').dispatch_event('click')
        expect(frame.locator('#e7-feedback-dialog[open]')).to_have_count(0)
    controls={'box':'#box-registration,#box-import-title,#upload,#box-query,#box-list,.box-entry,#box-clear',
              'plan':'#week-content,#slots,#e3-next,#review-adopt',
              'prep':'#btn-inventory,#save-inventory,#stock-files,input[data-key=apple],#prep-save'}
    if initializing and tab=='box':
        # A failed mount can stop before creating the first item.
        controls['box']=controls['box'].replace(',.box-entry','')
    assert frame.locator('body').evaluate("""(body,selectors)=>selectors.split(',').every(q=>{
        const el=body.querySelector(q);
        if(!el || !el.closest('[inert]') || el.getClientRects().length)return false;
        el.focus();
        return body.ownerDocument.activeElement!==el;
    })""",controls[tab]),tab

def healthy_tab(tab):
    select_tab(tab)
    frame=view(tab)
    expect(frame.locator('body>p[role=alert]')).to_have_count(0)
    expect(frame.locator('.e7-more-btn')).to_be_visible()
    control={'box':'#box-query','plan':'#e3-next','prep':'#btn-inventory'}[tab]
    el=frame.locator(control)
    expect(el).to_be_visible()
    expect(el).to_be_enabled()
    assert el.evaluate("e=>!e.closest('[inert],[hidden]')")
    if tab=='box':
        count=len(json.loads(DATA['pokesleep-strategy-e7-box-v1'])['items'])
        expect(frame.locator('#box-list .box-entry')).to_have_count(count)
        el.fill('missing-example')
        expect(frame.locator('#box-list .box-entry:visible')).to_have_count(0)
        el.fill('')
        frame.locator('.box-avatar').first.click()
        frame.locator('#box-detail-close').click()
    return frame

def bridge_checks(settings):
    script='**/e7-unified-bridge-v51.js'
    page.reload()
    for tab in FILES:
        healthy_tab(tab)
    def snapshot():
        assert list(map(json.loads,prefs()))==settings
        return page.evaluate('({...localStorage})')
    saved=snapshot()
    for mode in ('box','plan','prep','all'):
        def block(route):
            if mode=='all' or FILES[mode] in route.request.frame.url:
                route.abort()
            else:
                route.continue_()
        page.route(script,block)
        page.reload()
        for tab in FILES if mode=='all' else [mode]:
            failed_tab(tab)
            assert snapshot()==saved
            shot('bridge-'+mode+'-'+tab)
        if mode!='all':
            for tab in FILES:
                if tab!=mode:
                    healthy_tab(tab)
            failed_tab(mode)
            assert snapshot()==saved
        page.unroute(script)
        page.reload()
        for tab in FILES:
            healthy_tab(tab)
        assert snapshot()==saved
        print('bridge, recovery PASS',mode)

def initialization_checks():
    saved=page.evaluate('({...localStorage})')
    integrated='e7-f4c-integrated-v112.js'
    for tab,file,marker in [
        ('prep','f4-c-real-storage-v112.js',None),
        ('prep','e7-inventory-scope-v78.js',None),
        ('prep',FILES['prep'],"restore();show(query.get('tab')"),
        ('box','e7-select.js',None),
        ('box','f4-c-stable-box-ids-v1.js',None),
        ('box','f4-c-real-storage-v112.js',None),
        ('box',FILES['box'],"$('box-more').addEventListener"),
        ('plan',integrated,None),
        ('plan',integrated,'root.PokeF4CIntegratedUI=Object.freeze'),
        ('plan',integrated,'async function synchronize(force=false){')]:
        def fail(route):
            if marker:
                response=route.fetch()
                body=response.text()
                assert body.count(marker)==1
                error="throw Error('fixture initialization');"
                replacement=marker+error if marker.endswith('{') else error+marker
                route.fulfill(response=response,body=body.replace(marker,replacement))
            elif FILES[tab] in route.request.frame.url:
                if file=='e7-inventory-scope-v78.js':
                    response=route.fetch()
                    route.fulfill(response=response,body=response.text()+
                        '\nwindow.PokeE7InventoryScope={...PokeE7InventoryScope,read:undefined};')
                else:
                    route.abort()
            else:
                route.continue_()
        pattern='**/'+file+'*'
        page.route(pattern,fail)
        page.goto(base+'?'+TIME+'&tab='+tab)
        failed_tab(tab,initializing=True)
        frame=page.frame_locator('#view-'+tab)
        assert not frame.locator('body').evaluate('e=>!!e.ownerDocument.defaultView.__e7BridgeReady')
        if tab=='prep':
            # Hidden controls can still receive programmatic events after a late failure.
            frame.locator('body').evaluate("""body=>{
                const q=s=>body.querySelector(s);
                q('#btn-inventory').click();
                q('input[data-key=apple]').value='93';
                q('#save-inventory').click();
                q('#btn-goal').click();
                q('#prep-save').click();
                q('[data-stock-count="3"]').click();
                q('#prep-save').click();
            }""")
            assert page.evaluate('({...localStorage})')==saved
            healthy_tab('plan')
            healthy_tab('box')
        else:
            healthy_tab('prep')
        failed_tab(tab,initializing=True)
        assert page.evaluate('({...localStorage})')==saved
        page.unroute(pattern)
        if tab=='prep' and marker is None:
            page.reload()
            prep=healthy_tab('prep')
            prep.locator('#btn-inventory').click()
            expect(prep.locator('#inventory-panel')).to_be_visible()
            assert page.evaluate('({...localStorage})')==saved
        print('initialization isolated',tab,file,marker)
    page.reload()
    for tab in FILES:
        healthy_tab(tab)
    assert page.evaluate('({...localStorage})')==saved

def settings_checks():
    select_tab('prep')
    f=view('prep')
    save=f.locator('#prep-save')
    save.click()
    original=prefs()
    def inject(key,raw):
        f.locator('body').evaluate('(el,[k,v])=>localStorage.setItem(k,v)',[key,raw])
    def snapshot():
        return page.evaluate('({...localStorage})')
    def revoke():
        save.evaluate('()=>{window.savedScope=PokeE7InventoryScope;window.PokeE7InventoryScope=undefined}')
    def restore():
        save.evaluate('()=>{window.PokeE7InventoryScope=window.savedScope}')
    before=snapshot()
    revoke()
    save.click()
    expect(f.locator('#f3-v120-warning')).not_to_be_empty()
    assert snapshot()==before
    restore()
    old,new=map(json.loads,original)
    broken=json.dumps({**old,'prep':dict(count=1,categories=['curry','salad'])})
    dialog=f.locator('#e7-feedback-dialog')
    # Replace data after entering the editor. An earlier read cannot authorize a write.
    for val in ['null','','{','false','[]','0',json.dumps({**new,'kind':'OTHER'}),
                json.dumps({**new,'eventId':'foreign'}),json.dumps({**new,'version':99})]:
        inject(KEYS[1],val)
        before=snapshot()
        save.click()
        expect(dialog).to_be_hidden()
        expect(f.locator('#f3-v120-warning')).not_to_be_empty()
        assert snapshot()==before
    inject(KEYS[1],original[1])
    inject(KEYS[0],broken)
    before=snapshot()
    save.click()
    f.locator('#e7-feedback-cancel').click()
    assert snapshot()==before
    save.click()
    expect(dialog).to_be_visible()
    revoke()
    f.locator('#e7-feedback-ok').click()
    expect(dialog).to_be_hidden()
    assert snapshot()==before
    restore()
    save.click()
    expect(dialog).to_be_visible()
    inject(KEYS[1],original[1]+' ')
    concurrent=snapshot()
    f.locator('#e7-feedback-ok').click()
    assert snapshot()==concurrent
    save.click()
    f.get_by_role('button',name='再設定する',exact=True).click()
    expect(save).to_have_text('料理・食数を変更')
    a,b=map(json.loads,prefs())
    assert a['savedAt']==b['savedAt'] and a['prep']['categories']==b['categories']
    assert a['prep']['count']==len(b['categories'])==3
    assert {k:v for k,v in snapshot().items() if k not in KEYS}=={
        k:v for k,v in before.items() if k not in KEYS}
    print('settings protection, cancellation, concurrent edit and explicit replacement PASS')

with LocalServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport=dict(width=412,height=840),timezone_id='Asia/Tokyo',
                              service_workers='block',has_touch=True,is_mobile=True)
        page.set_default_timeout(6000)
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
        try:
            exercise()
            initialization_checks()
            settings_checks()
        finally:
            browser.close()
            server.shutdown()
