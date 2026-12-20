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

class Quiet(SimpleHTTPRequestHandler):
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
    page.route('**/e7-unified-bridge-v51.js',lambda route:route.abort())
    page.reload()
    for tab in FILES:
        page.locator('#tab-'+tab).click()
        frame=page.frame_locator('#view-'+tab)
        expect(frame.get_by_text('画面を読み込めません。再読み込みしてください。')).to_be_visible()
        expect(frame.locator(OLD)).to_have_count(0)
        expect(frame.locator('#review-adopt:visible,#prep-save:visible,#box-commit:visible')).to_have_count(0)
        assert list(map(json.loads,prefs()))==[old,new]
        shot('bridge-'+tab)
    page.unroute('**/e7-unified-bridge-v51.js')
    page.reload()
    view('box')
    print('bridge, recovery PASS')

with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT))) as server:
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
        finally:
            browser.close()
            server.shutdown()
