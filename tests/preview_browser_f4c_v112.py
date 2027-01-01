"""F4-B v93: mobile browser 29-window real box integration, no storage writes."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from urllib.parse import quote
import functools, json, threading
from datetime import datetime
from csv import writer
from io import StringIO

ROOT=Path(__file__).resolve().parents[1]
from isolated_views import IsolatedViews
def wait_difference(page, needed):
    page.wait_for_function("""needed=>{
      const state=window.PokeF4CIntegratedUI?.difference();
      return state?.needed===needed;
    }""",arg=needed)

class Quiet(IsolatedViews):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/app/U3_Strategy_UI_20261109_v50_E7.html?previewNow=2026-11-16T00:10&eventStart=2026-11-16'
snapshot=json.loads((ROOT/'f1/f1-b-target-source-v1.json').read_text())
targets={t['name']:t for t in snapshot['targets']}
ingredient_map=snapshot['dictionaries']['ingredients']
mons=['エーフィ','リザードン','ゲンガー','ライチュウ','サーナイト','カメックス','ニンフィア']
week='2026-11-16'; event='manual:'+week
def chosen_food(t,slot):
    sp=t['sourceProfile']
    for key in ['ing1','ing2','ing3'][:slot]:
        ref=sp.get(key)
        if ref and ref['name']!='unknown' and ref.get('c'+str(slot),0)>0:
            return ingredient_map[ref['name']]
    raise ValueError((t['name'],slot))
def individual(name):
    t=targets[name]
    return dict(pokemon=name,nickname='非公開'+name,level=50,
        skillLevel=6 if name in ('サーナイト','ニンフィア') else 3,
        ing1=chosen_food(t,1),ing2=chosen_food(t,2),ing3=chosen_food(t,3),
        mainSkill=t['sourceProfile']['mainSkillJa'],nature='てれや',
        mint=False,ribbon=0,shiny=False,favorite='',
        lv10='きのみの数S',lv25='おてつだいボーナス',
        lv50='おてつだいスピードS',lv70='リサーチEXPボーナス',
        lv80='げんき回復ボーナス')
items=[individual(m) for m in mons]
box={'version':1,'source':'pokesleep-tool-header-mapped','items':items}
def key(kind,id=event):
    return 'pokesleep-strategy-u3-e3-v1:'+week+':'+quote(id,safe="~!*'()-._")+':'+kind
def record(id,source):
    return {'version':1,'weekStart':week,'eventId':id,'confirmed':{
       'weekStart':week,'eventId':id,'status':'CONFIRMED',
       'revision':'f4b-conditions','savedAt':'2026-11-12T01:00:00+09:00','missingFields':[],
       'fields':{'field':'シアンの砂浜','food':'curry','camp':True,'source':source}}}
stocks={label:0 for code,label in ingredient_map.items() if code!='nuts'}
assert len(stocks)==19
stocks['とくせんリンゴ']=60
def inventory(id):
    return {'version':2,'weekStart':week,'eventId':id,
      'preparationLatest':None,'startInventory':None,'currentInventory':{
      'weekStart':week,'savedAt':'2026-11-12T02:00:00+09:00',
      'revision':'f4b-stock','values':stocks}}
fields=['ワカクサ本島','シアンの砂浜','トープ洞窟','ウノハナ雪原',
 'ラピスラズリ湖畔','ゴールド旧発電所','アンバー渓谷',
 'ワカクサ本島EX','シアンの砂浜EX']
player={'version':1,'pot':57,'bag':600,'bonuses':{
 f:(50 if f=='シアンの砂浜' else None) for f in fields}}
def plan(id,source):
    mock=['dragonite','dedenne','blastoise','sylveon','gardevoir']
    return {'version':1,'weekStart':week,'eventInfo':{
        'start':week,'field':'シアンの砂浜','food':'curry','camp':True,
        'source':source},
        'hasApplied':False,'manualSleep':[mock for _ in range(7)],'autoSleep':True}
def export_csv(rows):
    fields=['nickname','pokemon','level','skillLevel','ing1','ing2','ing3','mainSkill','nature','mint',
            'lv10','lv25','lv50','lv70','lv80','ribbon','shiny','favorite']
    out=StringIO()
    csv=writer(out)
    csv.writerow(['nickname','pokemon','level','skill level','ing 1','ing 2','ing 3','main skill','nature',
                  'mint','lv10','lv25','lv50','lv70','lv80','ribbon','shiny','favorite'])
    csv.writerows([str(row[k]).lower() if isinstance(row[k],bool) else row[k] for k in fields] for row in rows)
    return {'name':'synthetic.csv','mimeType':'text/csv','buffer':out.getvalue().encode()}
seed={
 'pokesleep-strategy-u3-e3-v1:selected':json.dumps({'weekStart':week,'id':event}),
 key('conditions'):json.dumps(record(event,None)),
 key('plan'):json.dumps(plan(event,None)),
 'pokesleep-strategy-u2-e2-v1:'+week+':'+quote(event,safe="~!*'()-._")+':timeline':
 json.dumps(inventory(event)),
 'pokesleep-strategy-e7-box-v1':json.dumps(box),
 'pokesleep-strategy-e7-player-v1':json.dumps(player),
}
def stage7_prep(browser):
    origin=BASE.split('/app/')[0]
    u4=origin+'/app/U4_Box_Preview_20261109_v50_E7.html'
    u2=origin+'/app/U2_Prep_Local_Ingredients_20261109_v50_E7.html?previewNow=2026-11-16T00:10'
    suffix=week+':manual%3A'+week
    box='pokesleep-strategy-e7-box-v1'
    ledger='pokesleep-strategy-f4c-v112:box-ledger'
    plan='pokesleep-strategy-f4c-v112:plan:'+suffix
    stock='pokesleep-strategy-u2-e2-v1:'+suffix+':timeline'
    player='pokesleep-strategy-e7-player-v1'
    apples=[dict(individual('ライチュウ'),nickname='林'+str(i),level=60-i) for i in range(5)]
    rows=[individual('サーナイト'),individual('ニンフィア'),*apples]
    settings={k:json.loads(v) for k,v in seed.items()}
    settings[player]['pot']=7
    settings[stock]['currentInventory']['values']['とくせんリンゴ']=147
    settings['pokesleep-strategy-u2-e6-prep-v1:'+suffix]=dict(version=1,weekStart=week,eventId=event,
        prep=dict(count=1,categories=['curry']))
    settings['pokesleep-strategy-f3-v120:prep:'+suffix]=dict(version=1,kind='F3_STOCKPILE_PREF_V120',
        weekStart=week,eventId=event,categories=['curry'],selectedRecipes=dict(curry='apple_curry'),
        targetMeals=dict(curry=21),allocatedMeals=dict(curry=21),savedAt='2026-11-12T01:30:00Z')
    ctx=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
    ctx.set_default_timeout(15000)
    p=ctx.new_page()
    p.goto(u4)
    def setup(items,**extra):
        p.evaluate("""data=>{localStorage.clear();for(const [k,v] of Object.entries(data))
          localStorage.setItem(k,JSON.stringify(v))}""",{**settings,box:dict(version=1,items=items,**extra)})
    def raw(k):
        return p.evaluate('k=>localStorage.getItem(k)',k)
    setup([],excludedIds=[])
    p.goto(u4)
    p.locator('#box-import-title').click()
    p.locator('#upload').set_input_files(export_csv(rows+[individual('ゲンガー'),individual('エーフィ')]))
    p.locator('#box-commit').click()
    p.locator('#e7-feedback-ok').click()
    expect(p.locator('#e7-feedback-toast')).to_have_text('9匹を追加登録しました。')
    assert len(json.loads(raw(box))['items'])==9
    assert 'excludedIds' not in json.loads(raw(box))
    top='林0 Lv.60 ／ 林1 Lv.59 ／ 林2 Lv.58'
    next_three='林1 Lv.59 ／ 林2 Lv.58 ／ 林3 Lv.57'
    for extra in ({},{'excludedIds':[]}):
        setup(apples,**extra)
        p.goto(u2)
        p.locator('#f3-b-production>summary').click()
        picks=p.locator('#f3-b-production-content')
        expect(picks).to_have_text(top)
        assert raw(ledger) is None
    setup(rows)
    protected=[stock,'pokesleep-strategy-f4c-v112:sleep-template-global-v126',
               'pokesleep-strategy-f4c-v112:actual-skills:'+suffix,
               'pokesleep-strategy-f4c-v112:prep-skills:'+suffix]
    before=[raw(k) for k in protected]
    p.goto(BASE)
    def adopt(view):
        view.locator('#e3-next[data-action^="F4C_"]').click()
        view.locator('#review-adopt').click()
        expect(view.locator('#review-dialog')).to_be_hidden()
        expect(view.locator('#week-plan-body')).to_be_visible()
    adopt(p)
    p.goto(origin+'/?previewNow=2026-11-16T00:10&tab=prep')
    p.locator('#tab-prep').click()
    prep=p.frame_locator('#view-prep')
    other=ctx.new_page()
    other.goto(origin+'/?previewNow=2026-11-16T00:10&tab=prep')
    second=other.frame_locator('#view-prep')
    for w in (prep,second):
        w.locator('#f3-b-production>summary').click()
    def check(total,choices):
        for w in (prep,second):
            expect(w.locator('#goal-panel .row.total strong')).to_have_text(str(total)+'個')
            expect(w.locator('#prep-v121-summary .prep-v121-capacity strong')).to_have_text(str(600-total)+' / 600個')
            expect(w.locator('#f3-b-production-content')).to_have_text(choices)
            expect(w.locator('#f3-prep-status')).not_to_contain_text('控除')
            expect(w.locator('#f3-prep-status')).not_to_contain_text('採用済み作戦の料理・食数')
        assert [raw(k) for k in protected]==before
    check(147,top)
    old=raw(plan)
    p.locator('#tab-box').click()
    b=p.frame_locator('#view-box')
    b.locator('.box-entry[data-index="2"] .box-avatar').click()
    b.locator('#box-exclude').click()
    expect(b.locator('#box-exclude')).to_have_attribute('aria-checked','true')
    b.locator('#box-detail-close').click()
    p.locator('#tab-prep').click()
    check(147,next_three)
    assert raw(plan)==old
    p.locator('#tab-plan').click()
    adopt(p.frame_locator('#view-plan'))
    assert raw(plan)!=old
    p.locator('#tab-prep').click()
    check(147,next_three)
    saved=raw(plan)
    # M15-G: matching adoption, deletion, another event and stale/corrupt
    # adopted snapshots must leave the recipe target and recommendation intact.
    def write(key,value):
        p.evaluate('([k,v])=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v)',[key,value])
    for candidate in (None,json.dumps(dict(json.loads(saved),conditionRevision='stale')),
                      '{broken adopted plan',saved):
        write(plan,candidate)
        check(147,next_three)
        assert raw(plan)==candidate
    write(plan+'-other',saved)
    check(147,next_three)
    current=raw(box)
    off=json.loads(current)
    del off['excludedIds']
    write(box,json.dumps(off))
    check(147,top)
    write(box,current)
    check(147,next_three)
    second.locator("body").evaluate("""(el,k)=>{localStorage.removeItem(k);
      dispatchEvent(new Event('e7-calculation-input-saved'))}""",plan)
    check(147,next_three)
    write(plan,saved)
    check(147,next_three)
    other.reload()
    second.locator('#f3-b-production>summary').click()
    check(147,next_three)
    assert raw(plan)==saved and raw(box)==current
    ctx.close()
    print('M15-G / Stage7: recipe goals independent of adoption, empty Box and ledger-free top three PASS')

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        stage7_prep(browser)
        context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        def assert_mobile_geometry(check_page, sprite_selector, sheet_selector=None):
            """Catch the original PokeSprite 96px-in-42px overflow on real CSS."""
            for width in (320,393,430):
                check_page.set_viewport_size({'width':width,'height':852})
                info=check_page.evaluate("""({spriteSelector,dialogSelector})=>{
                  const box=document.querySelector(spriteSelector);
                  const art=box?.querySelector(':scope > .poke-art');
                  const img=art?.querySelector(':scope > img[data-sprite-url]');
                  const dialog=dialogSelector?document.querySelector(dialogSelector):null;
                  const rect=el=>{
                    const r=el.getBoundingClientRect();
                    return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
                      width:r.width,height:r.height};
                  };
                  return {
                    viewport:innerWidth,
                    box:box?rect(box):null,art:art?rect(art):null,img:img?rect(img):null,
                    fit:img?getComputedStyle(img).objectFit:null,
                    imgPosition:img?getComputedStyle(img).position:null,
                    dialog:dialog?.open?rect(dialog):null,
                    dialogOpen:dialog?dialog.open:null
                  };
                }""",{'spriteSelector':sprite_selector,'dialogSelector':sheet_selector})
                assert info['box'] and info['art'] and info['img'],(
                    f'missing canonical sprite in {sprite_selector} at {width}: {info}')
                outer,art,img=info['box'],info['art'],info['img']
                for child in (art,img):
                    assert child['width']>0 and child['height']>0
                    assert child['left']>=outer['left']-1.5 and child['right']<=outer['right']+1.5,info
                    assert child['top']>=outer['top']-1.5 and child['bottom']<=outer['bottom']+1.5,info
                assert info['fit']=='contain' and info['imgPosition']=='absolute',info
                if sheet_selector:
                    assert info['dialogOpen'] and info['dialog'],info
                    d=info['dialog']
                    assert abs((d['left']+d['right'])/2-width/2)<1.6,info
                    # v117: recover compact 12px minimum gutters instead of
                    # v116 full-viewport-width sheets, for all dialog families.
                    target_width=min(540,width-24)
                    assert abs(d['width']-target_width)<1.6,info
                    assert d['left']>=11.5 and d['right']<=width-11.5,info
            check_page.set_viewport_size({'width':393,'height':852})
        page.goto(BASE,wait_until='domcontentloaded')
        page.evaluate('(data)=>{for(const [key,val] of Object.entries(data))localStorage.setItem(key,val)}',seed)
        page.reload(wait_until='domcontentloaded')
        # M4 v136: legacy prior-Sunday records may exist (or even be
        # malformed) but the lightweight planner must NEVER read, edit,
        # delete, or apply them. The seven-night editor remains intact.
        legacy='pokesleep-strategy-f4c-v112:carry:2026-11-16:manual%3A2026-11-16'
        page.evaluate("(k)=>localStorage.setItem(k,'{legacy-invalid-json')",legacy)
        page.reload(wait_until='domcontentloaded')
        page.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])').wait_for(
          state='visible',timeout=20000)
        # v172: weekly card opens only when the real proposal is ready.
        week_card=page.locator('#week-content')
        graph=page.locator('#e161-energy-toggle')
        assert week_card.is_visible() and graph.is_visible() and graph.is_disabled()
        assert not page.locator('#week-plan-body').is_visible()
        assert page.locator('main > #e3-primary, #e3-primary.card').count()==0
        assert page.locator('#week-content .section-head #m5-pot-control + #e161-energy-toggle').count()==1
        assert page.locator('#week-content .section-head + #e3-primary #e3-next').is_visible()
        assert week_card.evaluate("el=>el.nextElementSibling.matches('.sleep-settings')")
        # Pre-event defaults can be edited and survive a reload.
        pot=page.locator('#m5-pot-control')
        assert pot.is_visible()
        pot_key='pokesleep-strategy-f4c-v112:pot:'+week+':'+quote(event,safe="~!*'()-._")
        legacy_pot=json.dumps({'version':1,'weekStart':week,'eventId':event,
          'conditionRevision':'f4b-conditions','inventoryRevision':'f4b-stock','extra':7})
        page.evaluate('([k,v])=>localStorage.setItem(k,v)',[pot_key,legacy_pot])
        page.reload(wait_until='domcontentloaded')
        page.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])').wait_for()
        assert pot.is_visible()
        prep_open=pot.locator('#m5-prep-skills-open')
        prep_pot=pot.locator('#m5-current-pot-extra')
        prep_tasty=pot.locator('#m5-current-tasty-extra')
        assert prep_open.get_attribute('aria-label')=='準備スキル'
        assert prep_open.locator('svg').count()==1 and prep_open.inner_text()==''
        # Shared styling, including the open state; disabled graph differs only in opacity.
        def icon_style(button):
            return button.evaluate("""el=>{const s=getComputedStyle(el),svg=el.querySelector('svg');
              return [s.width,s.height,s.border,s.borderRadius,s.backgroundColor,s.color,
                getComputedStyle(svg).width,getComputedStyle(svg).height,svg.getAttribute('stroke-width')];}""")
        assert icon_style(prep_open)==icon_style(graph)
        assert icon_style(prep_open)[:2]==['36px','36px']
        prep_open.click()
        assert [prep_pot.input_value(),prep_tasty.input_value()]==['200','70']
        prep_pot.fill('0')
        prep_tasty.fill('27')
        prep_tasty.press('Enter')
        page.reload(wait_until='domcontentloaded')
        prep_open.click()
        assert [prep_pot.input_value(),prep_tasty.input_value()]==['0','27']
        prep_open.click()
        assert page.locator('#f4c-carry-trigger').count()==0
        assert page.locator('#f4c-carry-entry').count()==0
        assert page.locator('#f4c-carry-edit').count()==0
        assert page.locator('#sleep-day-nav').count()==1
        assert page.locator('#sleep-copy').count()==1
        assert page.evaluate('k=>localStorage.getItem(k)',legacy)=='{legacy-invalid-json'
        assert page.locator('#f4c-real-card').count()==0
        assert page.locator('#f4c-real-consent').count()==0
        before=page.evaluate('(keys)=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]))',list(seed))
        page.locator('#e3-next').click()
        try:
            page.locator('#review-dialog').wait_for(state='visible',timeout=90000)
            page.get_by_role('button',name='この作戦を採用').wait_for(timeout=10000)
        except Exception as exc:
            detail={
                'warning':page.locator('#e3-warning').inner_text(),
                'errors':errors[-6:],
                'action':page.locator('#e3-next').get_attribute('data-action')
            }
            raise AssertionError('F4-C v112 real propose unavailable: '+repr(detail)) from exc
        # M15-F: keep the numeric forecast and meaningful omission warnings,
        # but omit routine explanatory text in both energy views.
        def concise_energy(view,selector):
            panel=view.locator(selector)
            assert panel.is_visible()
            assert panel.locator('.forecast-total').inner_text()!='—'
            assert panel.locator('.forecast-row').count()==3
            labels=panel.locator('.forecast-row .forecast-label').all_inner_texts()
            assert labels==['きのみ期待エナジー','料理期待エナジー','スキル期待エナジー']
            assert '食材ゲットS参考価値：' not in panel.inner_text()
            assert '料理予測には余剰食材の追加投入分を含む場合があります。' not in panel.inner_text()
            return [panel.locator('.forecast-total').inner_text(),*panel.locator('.forecast-row b').all_inner_texts()]
        proposed_energy=concise_energy(page,'#review-dialog .review-note')
        assert int(proposed_energy[2].replace(',',''))>0
        assert_mobile_geometry(page,'#review-slots .avatar','#review-dialog')
        shown=page.locator('#review-slots').inner_text()
        assert 'サーナイト' in shown or 'ニンフィア' in shown,shown[:500]
        # The actual individual detail uses the identical pinned F1-B engine as Box.
        page.locator('#review-slots .avatar-tap').first.click()
        assert_mobile_geometry(page,'#pokemon-dialog .status-portrait','#pokemon-dialog')
        page.wait_for_function("""() => [...document.querySelectorAll('#pokemon-base-rows .iv-key')]
            .filter(e => ['おてつだい時間：','最大所持数：'].includes(e.textContent))
            .length === 2 && [...document.querySelectorAll('#pokemon-base-rows .iv-key')]
            .filter(e => ['おてつだい時間：','最大所持数：'].includes(e.textContent))
            .every(e => !['—','算出中…','原典未確認'].includes(e.nextElementSibling?.textContent))""",timeout=15000)
        page.locator('#pokemon-dialog').evaluate('(el)=>el.close()')
        mid=page.evaluate('(keys)=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]))',list(seed))
        assert mid==before,'Proposal should never write legacy E7 event/box/inventory'
        page.locator('#review-adopt').click()
        page.locator('#week-plan-body').wait_for(state='visible',timeout=30000)
        assert graph.is_enabled() and not page.locator('#e3-next').is_visible()
        assert prep_open.is_visible()
        prep_open.click()
        assert page.locator('#m5-pot-popover').is_visible()
        expanded_skill_style=icon_style(prep_open)
        graph.click()
        assert not page.locator('#m5-pot-popover').is_visible()
        assert page.locator('#e159-adopted-energy').is_visible()
        assert concise_energy(page,'#e159-adopted-energy')==proposed_energy
        assert expanded_skill_style==icon_style(graph)
        graph.click()
        assert not page.locator('#e159-adopted-energy').is_visible()
        assert not page.locator('#e3-primary').is_visible()
        assert_mobile_geometry(page,'#slots .avatar')
        assert page.locator('#week-content #m3-week-alignment').count()==0
        details=page.locator('#slots details.meal-details').filter(has=page.locator('.m2-reserve')).first
        details.wait_for(state='visible')
        summary=details.locator('summary')
        assert summary.inner_text().strip()
        assert not details.locator('.m2-reserve').is_visible()
        summary.click()
        assert details.locator('.m2-reserve-count').first.is_visible()
        summary.click()
        assert not details.locator('.m2-reserve').is_visible()
        adopted=page.locator('#slots').inner_text()
        assert 'サーナイト' in adopted or 'ニンフィア' in adopted,adopted[:500]
        # M15-F: remove repeated per-slot forecast disclaimers only.
        def no_slot_forecast_notes(view,selector):
            text=view.locator(selector).inner_text()
            for note in ('初回提案前のため未評価','以前に採用した予測（実績は未確認・再計算対象外）',
                         '現在の時間枠：在庫確定後の残り時間だけ試算'):
                assert note not in text,(selector,note)
        no_slot_forecast_notes(page,'#slots')
        saved=page.evaluate('''() => {
          const k='pokesleep-strategy-f4c-v112:plan:2026-11-16:manual%3A2026-11-16';
          const v=JSON.parse(localStorage.getItem(k)||'null');
          return {exists:!!v,kind:v?.kind,slots:v?.slots?.length,
            keys:Object.keys(localStorage).filter(x=>x.startsWith('pokesleep-strategy-f4c-v112:'))};
        }''')
        assert saved['kind']=='REAL_BOX_PLAN_V112' and saved['slots']==29,saved
        actual=page.evaluate('''() => JSON.parse(localStorage.getItem(
         'pokesleep-strategy-f4c-v112:plan:2026-11-16:manual%3A2026-11-16'))''')
        assert len(actual['slots'][0]['teamIds'])==0,'prior Sunday must stay unobserved'
        assert actual['previousWeekCarryUnknown'] is True
        assert json.loads(actual['planningBasis'])[-1]==['PREP_SKILLS',0,27]
        assert page.evaluate('k=>localStorage.getItem(k)',pot_key)==legacy_pot
        assert page.evaluate('k=>localStorage.getItem(k)',legacy)=='{legacy-invalid-json'
        after=page.evaluate('(keys)=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]))',list(seed))
        assert before==after,'Adoption must not mutate legacy mock plan or Box'
        # Maintenance 12-H: reuse the accepted synthetic F4 plan in an
        # isolated browser context; no live user data or extra proposals.
        assert page.locator('#day-nav [aria-selected="true"]').get_attribute('aria-label')=='月曜日'
        day_context=browser.new_context(viewport={'width':393,'height':852},
          timezone_id='Asia/Tokyo',storage_state=context.storage_state(),service_workers='block')
        day_page=day_context.new_page()
        day_errors=[]
        day_page.on('pageerror',lambda exc:day_errors.append(str(exc)))
        day_page.clock.install(time=datetime.fromisoformat('2026-11-16T23:59:00+09:00'))
        shell=BASE.split('/app/')[0]+'/?tab=plan'
        day_page.goto(shell,wait_until='domcontentloaded')
        frame=day_page.frame_locator('#view-plan')
        frame.locator('#week-plan-body').wait_for(state='visible',timeout=30000)
        def expect_day(label,date):
            expect(frame.locator('#day-nav [aria-selected="true"]')).to_have_attribute('aria-label',label)
            expect(frame.locator('#day-label')).to_have_text(label)
            expect(frame.locator('#day-date')).to_have_text(date)
            expect(frame.locator('#slots .slot')).to_have_count(4)
        def snapshot_day():
            # Compare actual ordered teams and recipes, not innerText of
            # asynchronous sprite fallback glyphs (hidden when images load).
            return frame.locator('#slots .slot').evaluate_all("""rows=>rows.map(row=>({
              slot:row.dataset.slot,
              team:[...row.querySelectorAll('.mon-name')].map(n=>n.textContent),
              meal:row.querySelector('.meal')?.textContent??null
            }))""")
        def expect_slot(slot=None):
            assert frame.locator('#slots .current-slot').evaluate_all(
                'cards=>cards.map(c=>c.dataset.slot)')==([slot] if slot else [])
            # Normalize the approved gradient with the same browser CSS engine.
            styles=frame.locator('#slots .slot').evaluate_all("""cards=>{
              const probe=document.createElement('div');
              probe.style.backgroundImage='linear-gradient(180deg, rgba(104,178,229,.18), rgba(104,178,229,0) min(72%,112px))';
              document.body.append(probe);
              const gradient=getComputedStyle(probe).backgroundImage;
              probe.remove();
              return cards.map(card=>{
                const s=getComputedStyle(card);
                return [card.dataset.slot,s.borderTopColor,s.boxShadow,
                  s.backgroundImage==='none'?'none':s.backgroundImage===gradient?'approved':s.backgroundImage,
                  getComputedStyle(card.querySelector('.slot-title')).color];
              });
            }""")
            for name,border,shadow,background,title in styles:
                normal='rgb(96, 121, 140)' if name=='sleep' else 'rgb(54, 80, 105)'
                expected=('rgb(120, 170, 206)','approved','rgb(222, 242, 255)') if name==slot else (
                    normal,'none','rgb(195, 211, 227)')
                assert shadow=='none' and (border,background,title)==expected,(slot,styles)
        expect_day('月曜日','11/16')
        expect_slot('evening')
        frame.locator('#day-nav [aria-label="火曜日"]').click()
        expect_day('火曜日','11/17')
        expect_slot()
        tuesday=snapshot_day()
        frame.locator('#day-nav [aria-label="金曜日"]').click()
        expect_day('金曜日','11/20')
        friday=snapshot_day()
        protected=list(seed)+[legacy,pot_key,
          'pokesleep-strategy-f4c-v112:plan:2026-11-16:manual%3A2026-11-16',
          'pokesleep-strategy-f4c-v112:sleep-template-global-v126',
          'pokesleep-strategy-f5-v119:partial:2026-11-16:manual%3A2026-11-16']
        read_protected=lambda:day_page.evaluate('keys=>keys.map(k=>localStorage.getItem(k))',protected)
        day_saved=read_protected()
        # The 00:00 boundary is a slot boundary, not a game-day boundary.
        day_page.clock.fast_forward(60000)
        expect_day('金曜日','11/20')
        assert snapshot_day()==friday,(snapshot_day(),friday)
        expect_slot()
        frame.locator('#day-nav [aria-label="月曜日"]').click()
        expect_slot('sleep')
        frame.locator('#day-nav [aria-label="金曜日"]').click()
        # Actual shell activation (persistent iframe) must retain a manual day.
        day_page.locator('#tab-box').click()
        day_page.locator('#tab-plan').click()
        expect_day('金曜日','11/20')
        assert snapshot_day()==friday
        # At 03:59 a normal view refresh still preserves Friday.
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-17T03:59:00+09:00'))
        frame.locator('body').evaluate("()=>window.dispatchEvent(new Event('pageshow'))")
        expect_day('金曜日','11/20')
        frame.locator('#slots .avatar-tap').first.click()
        assert frame.locator('#pokemon-dialog').is_visible()
        before_tick=read_protected()
        dot=day_page.locator('#tab-plan').get_attribute('data-reproposal')
        # Let the actual periodic handler fire across 04:00, not a forced reload.
        day_page.clock.fast_forward(60000)
        expect_day('火曜日','11/17')
        expect_slot()
        assert snapshot_day()==tuesday,(snapshot_day(),tuesday)
        assert frame.locator('#pokemon-dialog').is_visible()
        assert read_protected()==before_tick==day_saved
        assert day_page.locator('#tab-plan').get_attribute('data-reproposal')==dot
        frame.locator('#pokemon-dialog').evaluate('(el)=>el.close()')
        frame.locator('#day-nav [aria-label="月曜日"]').click()
        expect_day('月曜日','11/16')
        expect_slot('sleep')
        frame.locator('#day-nav [aria-label="火曜日"]').click()
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-17T07:29:30+09:00'))
        frame.locator('body').evaluate("()=>window.dispatchEvent(new Event('pageshow'))")
        expect_slot()
        day_page.clock.fast_forward(30000)
        expect_slot('morning')
        # Simulate a suspended tab resuming at the next game day, independently
        # of timers. visibilitychange must refresh the day without a reload.
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-18T04:01:00+09:00'))
        frame.locator('body').evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
        expect_day('水曜日','11/18')
        frame.locator('#day-nav [aria-label="木曜日"]').click()
        day_page.locator('#tab-box').click()
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-19T04:01:00+09:00'))
        day_page.locator('#tab-plan').click()
        expect_day('木曜日','11/19')
        # Advance to another day with the frame inactive and verify activation.
        day_page.locator('#tab-box').click()
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-20T04:01:00+09:00'))
        day_page.locator('#tab-plan').click()
        expect_day('金曜日','11/20')
        # Week end is not a wrap to Monday of the old plan.
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-22T04:01:00+09:00'))
        frame.locator('body').evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
        expect_day('日曜日','11/22')
        day_page.clock.set_system_time(datetime.fromisoformat('2026-11-23T04:01:00+09:00'))
        frame.locator('body').evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
        expect_day('日曜日','11/22')
        expect_slot()
        frame.locator('#day-nav [aria-label="水曜日"]').click()
        expect_day('水曜日','11/18')
        assert read_protected()==day_saved
        # Cold opening a running event must also pick the correct weekday.
        day_page.goto(shell+'&previewNow=2026-11-17T07:23',wait_until='domcontentloaded')
        frame.locator('#week-plan-body').wait_for(state='visible',timeout=30000)
        expect_day('火曜日','11/17')
        expect_slot()
        assert snapshot_day()==tuesday,(snapshot_day(),tuesday)
        assert not day_errors,day_errors
        day_context.close()
        print('Maintenance 12-H: F4 launch, midnight/04:00, periodic/visibility/tab, manual/history/modal and no writes PASS')
        page.reload(wait_until='domcontentloaded')
        page.locator('#week-content').wait_for(state='visible',timeout=30000)
        assert 'Lv.' in page.locator('#slots').inner_text()
        # F4-C: a newer saved inventory must not erase the LAST adopted
        # lineup. It becomes visibly stale, with a re-propose action.
        page.evaluate('''() => {
          const k='pokesleep-strategy-u2-e2-v1:2026-11-16:manual%3A2026-11-16:timeline';
          const p=JSON.parse(localStorage.getItem(k));
          p.currentInventory.revision='f4b-stock-updated';
          p.currentInventory.values['とくせんリンゴ']=55;
          localStorage.setItem(k,JSON.stringify(p));
        }''')
        page.reload(wait_until='domcontentloaded')
        page.locator('#week-content').wait_for(state='visible',timeout=30000)
        page.locator('#e3-next[data-action="F4C_REPROPOSE"]').wait_for(state='visible',timeout=15000)
        assert 'Lv.' in page.locator('#slots').inner_text()
        assert page.locator('#e3-next').inner_text()=='作戦を再提案'
        assert page.locator('#week-content > #e3-primary:last-child #e3-next').is_visible()
        assert page.locator('#week-content > #week-plan-body + #e3-primary').count()==1
        assert page.locator('#week-plan-body #slots').is_visible()
        assert pot.is_visible()
        assert not page.locator('#e3-warning').is_visible()
        assert page.locator('#e3-warning').text_content()==''
        page.locator('#e3-next').click()
        page.locator('#review-dialog').wait_for(state='visible',timeout=90000)
        # A review contains temporary Box indices. Reordering the Box while
        # it is open must never translate them with a new identity mapping.
        original_box=page.evaluate("()=>localStorage.getItem('pokesleep-strategy-e7-box-v1')")
        plan_key='pokesleep-strategy-f4c-v112:plan:2026-11-16:manual%3A2026-11-16'
        before_plan=page.evaluate('key=>localStorage.getItem(key)',plan_key)
        # Run the storage lifecycle in its own synthetic browser context.
        lifecycle=browser.new_context(viewport={'width':320,'height':820},timezone_id='Asia/Tokyo')
        desk=lifecycle.new_page()
        desk.on('pageerror',lambda exc:errors.append(str(exc)))
        desk.goto(BASE,wait_until='domcontentloaded')
        snapshot_state=dict(page.evaluate("()=>Object.entries(localStorage).filter(([k])=>k.startsWith('pokesleep-strategy-'))"))
        changed_stock=next(k for k in seed if k.endswith(':timeline'))
        snapshot_state[changed_stock]=seed[changed_stock]
        desk.evaluate("entries=>Object.entries(entries).forEach(([key,value])=>localStorage.setItem(key,value))",snapshot_state)
        shell=BASE.split('/app/')[0]+'/?previewNow=2026-11-16T00:10&tab=box'
        desk.goto(shell,wait_until='domcontentloaded')
        box_frame=desk.frame_locator('#view-box')
        toggle=box_frame.locator('#box-exclude')
        badge=desk.locator('#tab-plan')
        card=box_frame.locator('.box-entry[data-index="2"]')
        expect(badge).to_have_attribute('data-reproposal','false')
        for width in (320,350,393):
            desk.set_viewport_size({'width':width,'height':820})
            card.locator('.box-avatar').click()
            a,b=toggle.bounding_box(),box_frame.locator('#box-delete').bounding_box()
            assert a['x']+a['width']<b['x'] and abs(a['y']-b['y'])<1
            toggle.click()
            expect(toggle).to_have_attribute('aria-checked','true')
            expect(card.locator('.box-ban')).to_have_count(1)
            assert card.evaluate('''el=>{
              const rect=s=>el.querySelector(s).getBoundingClientRect(),ban=rect('.box-ban');
              return ban.left>=rect('.box-level').right || ban.top>=rect('.box-level').bottom;
            }''')
            expect(badge).to_have_attribute('data-reproposal','true')
            assert desk.evaluate('key=>localStorage.getItem(key)',plan_key)==before_plan
            if width!=393:
                toggle.click()
                expect(badge).to_have_attribute('data-reproposal','false')
                expect(card.locator('.box-ban')).to_have_count(0)
            box_frame.locator('#box-detail-close').click()
        desk.locator('#tab-plan').click()
        strategy=desk.frame_locator('#view-plan')
        strategy.locator('#e3-undo').click()
        strategy.locator('#e7-feedback-ok').click()
        expect(badge).to_have_attribute('data-reproposal','false')
        assert desk.evaluate("()=>localStorage.getItem('pokesleep-strategy-e7-box-v1')")==original_box
        desk.locator('#tab-box').click()
        box_frame.locator('#box-import-title').click()
        csv_file=box_frame.locator('#upload')
        csv_file.set_input_files(export_csv([dict(row,level=51) for row in items]))
        old_ledger=desk.evaluate("()=>JSON.parse(localStorage.getItem('pokesleep-strategy-f4c-v112:box-ledger'))")
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','false')
        box_frame.locator('#box-sync').click()
        expect(box_frame.locator('#e7-feedback-message')).to_contain_text('削除対象 0')
        box_frame.locator('#e7-feedback-cancel').click()
        expect(desk.locator('#tab-plan')).not_to_have_attribute('data-reproposal','true')
        box_frame.locator('#box-sync').click()
        box_frame.locator('#e7-feedback-ok').click()
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        assert desk.locator('#tab-box').get_attribute('aria-current')=='page'
        assert desk.evaluate("""()=>JSON.parse(localStorage.getItem('pokesleep-strategy-f4c-v112:box-ledger'))
            .ledger.entries.map(x=>x.id)""")==[x['id'] for x in old_ledger['ledger']['entries']]
        desk.locator('#tab-prep').click()
        prep_frame=desk.frame_locator('#view-prep')
        prep_frame.locator('#btn-inventory').click()
        prep_frame.locator('#inventory-panel input[data-key]').first.fill('61')
        prep_frame.locator('#save-inventory').click()
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        desk.locator('#tab-plan').click()
        strategy=desk.frame_locator('#view-plan')
        undo=strategy.locator('#e3-undo')
        for width in (320,350,393):
            desk.set_viewport_size({'width':width,'height':820})
            square=undo.bounding_box()
            assert square and square['width']==square['height']==44
        undo.click()
        expect(strategy.locator('#e7-feedback-title')).to_have_text('変更を元に戻しますか？')
        expect(strategy.locator('#e7-feedback-message')).to_contain_text('食材在庫')
        expect(strategy.locator('#e7-feedback-message')).to_contain_text('ボックス')
        strategy.locator('#e7-feedback-cancel').click()
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        undo.click()
        expect(strategy.locator('#e7-feedback-dialog')).to_be_visible()
        desk.evaluate("""k=>{
          const timeline=JSON.parse(localStorage.getItem(k));
          timeline.currentInventory.values['とくせんリンゴ']++;
          localStorage.setItem(k,JSON.stringify(timeline));
        }""",changed_stock)
        strategy.locator('#e7-feedback-ok').click()
        expect(strategy.locator('#e7-feedback-toast')).to_contain_text('復元できません')
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        undo.click()
        expect(strategy.locator('#e7-feedback-dialog')).to_be_visible()
        strategy.locator('#e7-feedback-dialog').evaluate("""()=>{
          const set=Storage.prototype.setItem;
          window.parent.__undoCrashStates={};
          Storage.prototype.setItem=function(key,value){
            set.call(this,key,value);
            if(this===localStorage&&this.getItem('pokesleep-strategy-f4c-v112:undo-pending')&&
              ['pokesleep-strategy-e7-box-v1','pokesleep-strategy-f4c-v112:box-ledger'].includes(key))
              window.parent.__undoCrashStates[key]=Object.fromEntries(Object.entries(this));
          };
        }""")
        strategy.locator('#e7-feedback-ok').click()
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','false')
        assert desk.evaluate('k=>localStorage.getItem(k)',plan_key)==before_plan
        assert desk.evaluate("()=>JSON.parse(localStorage.getItem('pokesleep-strategy-e7-box-v1')).items[0].level")==50
        boundaries=desk.evaluate('()=>window.__undoCrashStates')
        prep_path='U2_Prep_Local_Ingredients_20261109_v50_E7.html'
        box_path='U4_Box_Preview_20261109_v50_E7.html'
        origin=BASE.split('/app/')[0]
        for route,state in [(BASE,boundaries['pokesleep-strategy-e7-box-v1']),
                            (origin+'/app/'+prep_path+'?previewNow=2026-11-16T13:00&eventStart='+week+
                             '&eventId='+quote(event,safe='')+'&tab=inventory',boundaries['pokesleep-strategy-f4c-v112:box-ledger']),
                            (origin+'/app/'+box_path,boundaries['pokesleep-strategy-e7-box-v1'])]:
            restarted=browser.new_context()
            restarted.add_init_script("""(()=>{
              if(location.origin!==ORIGIN||sessionStorage.getItem('restart-seeded'))return;
              sessionStorage.setItem('restart-seeded','1');
              for(const [key,value] of Object.entries(SNAPSHOT))localStorage.setItem(key,value);
            })()""".replace('ORIGIN',json.dumps(origin)).replace('SNAPSHOT',json.dumps(state)))
            reopened=restarted.new_page()
            reopened.goto(route,wait_until='domcontentloaded')
            reopened.wait_for_function("()=>localStorage.getItem('pokesleep-strategy-f4c-v112:undo-pending')===null")
            assert reopened.evaluate("""()=>JSON.parse(localStorage.getItem('pokesleep-strategy-f4c-v112:box-ledger'))
              .ledger.entries.map(x=>x.id)""")==[x['id'] for x in old_ledger['ledger']['entries']]
            assert reopened.evaluate('k=>localStorage.getItem(k)',plan_key)==before_plan
            assert reopened.evaluate('k=>JSON.parse(localStorage.getItem(k))',changed_stock)==json.loads(seed[changed_stock])
            if route==BASE:
                expect(reopened.locator('#week-plan-body')).to_be_visible()
                wait_difference(reopened,False)
            elif prep_path in route:
                expect(reopened.locator('#inventory-panel input[data-key="apple"]')).to_have_value('60')
            else:
                expect(reopened.locator('#box-count')).to_contain_text('7')
            restarted.close()
        print('G-I01 Chromium: restart on Plan / Prep / Box at Box and ledger boundaries PASS')
        desk.locator('#tab-prep').click()
        prep_frame.locator('#btn-inventory').click()
        prep_frame.locator('#inventory-panel input[data-key]').first.fill('62')
        prep_frame.locator('#save-inventory').click()
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        assert desk.locator('#tab-prep').get_attribute('aria-current')=='page'
        capacity=desk.evaluate("""key=>{
          const saved=JSON.parse(localStorage.getItem(key));
          const {displayIndividuals,displayTeams,inputBasis,...before}=saved;
          const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
          return [bytes(before),bytes(saved),bytes({...before,displayIndividuals,displayTeams})-bytes(before)];
        }""",plan_key)
        print('Maintenance 12-D bytes per F4 record (before, after, display increment):',capacity)
        desk.goto(shell,wait_until='domcontentloaded')
        box_frame.locator('#box-import-title').click()
        box_frame.locator('#box-clear').click()
        box_frame.locator('#e7-feedback-ok').click()
        expect(desk.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        desk.goto(origin+'/?tab=plan&previewNow=2026-11-24T12:00',wait_until='domcontentloaded')
        expect(strategy.locator('#week-plan-body')).to_be_visible()
        assert not strategy.locator('#e3-next').is_visible()
        assert '非公開' in strategy.locator('#slots').inner_text()
        strategy.locator('#e161-energy-toggle').click()
        expect(strategy.locator('#e159-adopted-energy')).to_contain_text('週間予測総エナジー')
        desk.wait_for_function("()=>!!navigator.serviceWorker.controller")
        lifecycle.set_offline(True)
        desk.reload(wait_until='domcontentloaded')
        expect(strategy.locator('#week-plan-body')).to_be_visible()
        assert '非公開' in strategy.locator('#slots').inner_text()
        lifecycle.close()
        print('Maintenance 12 stage 2: CSV stable IDs, all-tab notification, compound undo, ended history PASS')
        page.evaluate('''() => {
         const key='pokesleep-strategy-e7-box-v1',box=JSON.parse(localStorage.getItem(key));
         box.items.reverse();localStorage.setItem(key,JSON.stringify(box));
        }''')
        page.locator('#review-adopt').click()
        page.wait_for_function("()=>document.getElementById('e3-warning').textContent.includes('再提案')")
        assert page.locator('#review-dialog').is_visible()
        assert page.evaluate('key=>localStorage.getItem(key)',plan_key)==before_plan
        page.evaluate("raw=>localStorage.setItem('pokesleep-strategy-e7-box-v1',raw)",original_box)
        page.locator('#review-cancel').click()
        assert not errors,'Browser errors: '+repr(errors[-8:])
        # The Box is the accepted reference: it must retain its original geometry.
        box_page=context.new_page()
        box_page.goto(BASE.split('/U3_Strategy_UI_')[0]+'/U4_Box_Preview_20261109_v50_E7.html',
                      wait_until='domcontentloaded')
        box_page.locator('#box-list .box-avatar').first.wait_for(state='visible',timeout=20000)
        assert_mobile_geometry(box_page,'#box-list .box-avatar')
        box_page.locator('#box-list .box-avatar').first.click()
        box_page.locator('#box-detail-dialog').wait_for(state='visible',timeout=10000)
        assert_mobile_geometry(box_page,'#box-detail-dialog .status-portrait','#box-detail-dialog')
        box_page.close()
        print('F4-C v116 Chromium: real 29-window plan + sprite containment/sheet center at 320/393/430px PASS')
        # Maintenance 12-A: adopted normal field, manual/auto, F5, exact midnight.
        sleep_key='pokesleep-strategy-f4c-v112:sleep-template-global-v126'
        stock_key='pokesleep-strategy-u2-e2-v1:'+week+':'+quote(event,safe="~!*'()-._")+':timeline'
        page.evaluate("""k=>{
          const record=JSON.parse(localStorage.getItem(k));
          Object.assign(record.currentInventory,{savedAt:'2026-11-16T11:06:00+09:00',revision:'maintenance12-a'});
          localStorage.setItem(k,JSON.stringify(record));
        }""",stock_key)
        page.goto(BASE.replace('2026-11-16T00:10','2026-11-16T11:11'),wait_until='domcontentloaded')
        page.locator('#week-plan-body').wait_for(state='visible',timeout=30000)
        assert page.locator('#sleep-open').is_disabled()
        page.locator('#manual-sleep').click()
        page.locator('#sleep-change').click()
        for index in range(5):
            page.locator('#pick-grid .pick-select').nth(index).click()
        page.locator('#edit-save').click()
        sleep_copy=page.locator('#sleep-copy')
        # Maintenance 15-A B: the 32/26px visuals are separate from the 44px hit areas.
        sleep_segment_check="""el=>{
          const a=el.querySelector('#auto-sleep'),m=el.querySelector('#manual-sleep');
          const ar=a.getBoundingClientRect(),mr=m.getBoundingClientRect(),r=el.getBoundingClientRect();
          const title=document.querySelector('#sleep-title').getBoundingClientRect();
          const arrow=document.querySelector('#sleep-open').getBoundingClientRect();
          const active=el.querySelector('.btn[aria-pressed="true"]');
          const inactive=el.querySelector('.btn[aria-pressed="false"]');
          if(!active||!inactive)return false;
          const track=getComputedStyle(el,'::before'),chip=getComputedStyle(active,'::before');
          return getComputedStyle(el).display==='grid' && Math.abs(ar.width-mr.width)<1
            && ar.width>=44 && ar.height>=44 && mr.height>=44 && ar.right<=mr.left
            && title.right<=r.left && r.right<=arrow.left && r.height===44
            && track.height==='32px' && track.borderRadius==='9px'
            && chip.height==='26px' && chip.borderRadius==='6px'
            && chip.backgroundColor==='rgb(85, 74, 57)' && chip.borderTopColor==='rgb(216, 173, 105)'
            && getComputedStyle(active).color==='rgb(255, 229, 180)'
            && getComputedStyle(a).backgroundColor==='rgba(0, 0, 0, 0)'
            && getComputedStyle(m).backgroundColor==='rgba(0, 0, 0, 0)'
            && getComputedStyle(inactive,'::before').content==='none'
            && getComputedStyle(m).fontFamily===getComputedStyle(a).fontFamily
            && getComputedStyle(m).fontWeight==='700' && getComputedStyle(a).fontWeight==='700'
            && getComputedStyle(m).fontSize==='13px' && getComputedStyle(a).fontSize==='13px';
        }"""
        for width in (320,350,393):
            page.set_viewport_size({'width':width,'height':852})
            rect=sleep_copy.bounding_box()
            assert rect and rect['width']==rect['height']==44
            assert page.locator('#sleep-title').evaluate('(el)=>getComputedStyle(el).fontSize')=='16px'
            assert page.locator('#manual-sleep').get_attribute('aria-pressed')=='true'
            assert page.locator('.sleep-modes').evaluate(sleep_segment_check)
        saved_night=page.evaluate('k=>localStorage.getItem(k)',sleep_key)
        page.locator('#sleep-copy').click()
        expect(page.locator('#e7-feedback-message')).to_contain_text('火曜・水曜・木曜・金曜・土曜・日曜')
        page.evaluate("""()=>{const u=new URL(location.href);u.searchParams.set('previewNow','2026-11-16T12:00');history.replaceState(null,'',u)}""")
        page.locator('#e7-feedback-ok').click()
        assert page.evaluate('k=>localStorage.getItem(k)',sleep_key)==saved_night
        page.evaluate("""()=>{const u=new URL(location.href);u.searchParams.set('previewNow','2026-11-16T11:11');history.replaceState(null,'',u)}""")
        page.locator('#sleep-copy').click()
        page.locator('#e7-feedback-ok').click()
        page.locator('#sleep-open').click()
        copied=page.evaluate('k=>JSON.parse(localStorage.getItem(k)).teams',sleep_key)
        assert copied==[copied[0]]*7
        assert page.evaluate('k=>localStorage.getItem(k)',plan_key)==before_plan
        page.reload(wait_until='domcontentloaded')
        page.locator('#e3-next[data-action="F5_REPROPOSE"]:not([disabled])').click()
        page.locator('#review-dialog').wait_for(state='visible',timeout=90000)
        expect(page.locator('#review-slots .current-slot')).to_have_count(0)
        page.locator('#review-adopt').click()
        partial_key='pokesleep-strategy-f5-v119:partial:'+week+':'+quote(event,safe="~!*'()-._")
        page.wait_for_function('k=>Boolean(localStorage.getItem(k))',arg=partial_key)
        expect(page.locator('#e3-next')).to_be_hidden()
        expect(page.locator('#slots .current-slot')).to_have_attribute('data-slot','morning')
        partial=page.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)
        old=json.loads(before_plan)
        assert all(a['teamIds']==b['teamIds'] and a['recipeId']==b['recipeId']
                   for a,b in zip(partial['slots'][:partial['anchorIndex']+1],old['slots']))
        assert [w['teamIds'] for w in partial['slots'] if w['slot']=='sleep' and w['day']>=0]==copied
        # A restored F5 partial plan uses the same display-only selection.
        page.goto(BASE.replace('2026-11-16T00:10','2026-11-17T04:00'),wait_until='domcontentloaded')
        page.locator('#week-plan-body').wait_for(state='visible',timeout=30000)
        assert page.locator('#day-nav [aria-selected="true"]').get_attribute('aria-label')=='火曜日'
        assert page.locator('#day-label').inner_text()=='火曜日'
        assert page.locator('#day-date').inner_text()=='11/17'
        page.locator('#day-nav [aria-label="日曜日"]').click()
        assert page.locator('#day-label').inner_text()=='日曜日'
        page.evaluate("()=>PokeF4CIntegratedUI.refresh()")
        assert page.locator('#day-label').inner_text()=='日曜日'
        assert page.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)==partial
        page.goto(BASE.replace('2026-11-16T00:10','2026-11-17T00:00'),wait_until='domcontentloaded')
        page.locator('#sleep-open').click()
        expect(page.locator('#slots .current-slot')).to_have_attribute('data-slot','sleep')
        page.locator('#sleep-day-nav [aria-label="月曜日"]').click()
        assert page.locator('#sleep-change').is_disabled()
        page.locator('#sleep-day-nav [aria-label="火曜日"]').click()
        page.locator('#sleep-change').click()
        page.locator('#pick-grid .pick-select[aria-pressed="true"]').first.click()
        page.locator('#pick-grid .pick-select[aria-pressed="false"]').last.click()
        page.locator('#edit-save').click()
        page.locator('#sleep-copy').click()
        page.locator('#e7-feedback-ok').click()
        page.locator('#sleep-open').click()
        updated=page.evaluate('k=>JSON.parse(localStorage.getItem(k)).teams',sleep_key)
        assert updated[0]==copied[0] and updated[1]!=copied[1] and updated[1:]==[updated[1]]*6
        assert page.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)==partial
        page.locator('#auto-sleep').click()
        # Mode changes commit asynchronously under the shared storage lock.
        expect(page.locator('#sleep-open')).to_be_disabled()
        assert page.locator('#auto-sleep').get_attribute('aria-pressed')=='true'
        assert page.locator('.sleep-modes').evaluate(sleep_segment_check)
        page.locator('#manual-sleep').click()
        expect(page.locator('#manual-sleep')).to_have_attribute('aria-pressed','true')
        expect(page.locator('#sleep-change')).to_be_enabled()
        assert page.locator('.sleep-modes').evaluate(sleep_segment_check)
        page.locator('#sleep-open').click()
        assert not errors,errors
        print('Maintenance 12-A: Monday manual edit, F5 adoption, exact midnight, scoped copy PASS')
        # Maintenance 12-B/C: keep the existing plan untouched during failed re-proposals
        # and during an expired adoption review. The synthetic fixture simulates an
        # explicitly confirmed re-save; no clock or save timestamp is changed by the planner.
        page.locator('#auto-sleep').click()
        def confirm_stock_at(stamp,revision):
            page.evaluate("""args=>{
              const [key,at,rev]=args,record=JSON.parse(localStorage.getItem(key));
              Object.assign(record.currentInventory,{savedAt:at,revision:rev});
              localStorage.setItem(key,JSON.stringify(record));
            }""",[stock_key,stamp,revision])
        def replan_at(stamp):
            page.goto(BASE.replace('2026-11-16T00:10',stamp),wait_until='domcontentloaded')
            return page.locator('#e3-next[data-action="F5_REPROPOSE"]:not([disabled])')
        protected=page.evaluate('(ks)=>ks.map(k=>localStorage.getItem(k))',[plan_key,partial_key])
        confirm_stock_at('2026-11-17T11:09:00+09:00','maintenance12-c-old')
        replan_at('2026-11-17T11:40').click()
        page.wait_for_function("()=>document.getElementById('e3-warning').textContent.includes('30分を超えています')")
        assert '準備タブ' in page.locator('#e3-warning').inner_text()
        assert not page.locator('#review-dialog').is_visible()
        # M15-D: the existing error live region follows the bottom action row.
        def assert_bottom_warning(view):
            assert view.locator('#week-content > #e3-primary + #e3-warning:last-child').is_visible()
            assert view.locator('#e3-warning').get_attribute('data-error')=='true'
            assert view.locator('#e3-warning').get_attribute('role')=='status'
            assert view.locator('#e3-warning').get_attribute('aria-live')=='polite'
            assert view.locator('#e3-warning').evaluate("""el=>{
              const r=el.getBoundingClientRect(),p=document.getElementById('e3-primary').getBoundingClientRect();
              const card=document.getElementById('week-content').getBoundingClientRect();
              const body=document.getElementById('week-plan-body').getBoundingClientRect();
              return body.bottom<=p.top && r.top>=p.bottom && r.top-p.bottom<=10
                && Math.abs(r.left-p.left)<1 && Math.abs(r.width-p.width)<1
                && r.right<=card.right && r.bottom<=card.bottom
                && el.scrollWidth<=el.clientWidth+1
                && getComputedStyle(el).color==='rgb(245, 183, 168)';
            }""")
        for width in (320,393,430):
            page.set_viewport_size({'width':width,'height':852})
            assert_bottom_warning(page)
        page.set_viewport_size({'width':393,'height':852})
        confirm_stock_at('2026-11-17T11:55:00+09:00','maintenance12-c-window')
        replan_at('2026-11-17T12:00').click()
        page.wait_for_function("()=>document.getElementById('e3-warning').textContent.includes('時間帯が切り替わりました')")
        assert '30分' not in page.locator('#e3-warning').inner_text()
        assert_bottom_warning(page)
        confirm_stock_at('2026-11-17T12:00:00+09:00','maintenance12-c-confirmed')
        replan_at('2026-11-17T12:01').click()
        page.locator('#review-dialog').wait_for(state='visible',timeout=90000)
        assert page.locator('#e3-warning').is_hidden()
        assert page.locator('#e3-warning').text_content()==''
        assert page.locator('#week-content > #e3-primary:last-child').count()==1
        page.evaluate("""()=>{const u=new URL(location.href);u.searchParams.set('previewNow','2026-11-17T12:31');history.replaceState(null,'',u)}""")
        page.locator('#review-adopt').click()
        page.locator('#review-refusal').wait_for(state='visible')
        assert '30分を超えています' in page.locator('#review-refusal').inner_text()
        assert '準備タブ' in page.locator('#review-refusal').inner_text()
        page.locator('#review-cancel').click()
        confirm_stock_at('2026-11-17T12:31:00+09:00','maintenance12-c-reconfirmed')
        replan_at('2026-11-17T12:32').click()
        page.locator('#review-dialog').wait_for(state='visible',timeout=90000)
        assert not page.locator('#review-refusal').count()
        page.locator('#review-cancel').click()
        assert page.evaluate('(ks)=>ks.map(k=>localStorage.getItem(k))',[plan_key,partial_key])==protected
        assert not errors,errors
        print('Maintenance 12-B/C: auto sleep, age/window notices, review refusal and re-confirmation PASS')
        # Use a separate Box to exercise display order independently of F1 eligibility.
        picker_context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        picker=picker_context.new_page()
        picker.goto(BASE,wait_until='domcontentloaded')
        picker_items=[dict(row) for row in items]
        picker_items[1]['level']=65
        mew=dict(items[0],pokemon='ミュウ',ing1=chosen_food(targets['ミュウ'],1),nickname='テストミュウ',level=60,skillLevel=8,
                 mainSkill=snapshot['dictionaries']['mainSkills']['Charge Strength S (Random)'],
                 ing2=ingredient_map['oil'],ing3=ingredient_map['tail'])
        picker_items.extend([dict(mew,mainSkill='エナジーチャージM'),dict(mew,nickname='未対応',mainSkill='エナジーチャージS',level=48)])
        picker_seed={**seed,key('plan'):json.dumps({**plan(event,None),'autoSleep':False}),
                     'pokesleep-strategy-e7-box-v1':json.dumps({**box,'items':picker_items})}
        picker.evaluate('(entries)=>Object.entries(entries).forEach(([k,v])=>localStorage.setItem(k,v))',picker_seed)
        picker.reload(wait_until='domcontentloaded')
        box_url=BASE.split('/app/')[0]+'/app/U4_Box_Preview_20261109_v50_E7.html'
        picker.goto(box_url)
        unsupported=picker.locator('.box-entry[data-index="8"]')
        expect(unsupported.locator('.box-ban')).to_have_count(1)
        expect(picker.locator('.box-ban')).to_have_count(1)
        for i in (8,7):
            picker.locator(f'.box-entry[data-index="{i}"] .box-avatar').click()
            assert picker.locator('#box-unsupported').is_visible()==(i==8)
            picker.locator('#box-exclude').click()
            expect(picker.locator('#box-exclude')).to_have_attribute('aria-checked','true')
            picker.locator('#box-detail-close').click()
        picker.reload()
        expect(picker.locator('.box-ban')).to_have_count(2)
        expect(unsupported.locator('.box-ban')).to_have_count(1)
        picker_seed['pokesleep-strategy-e7-box-v1']=picker.evaluate("()=>localStorage.getItem('pokesleep-strategy-e7-box-v1')")
        picker.goto(BASE)
        def open_picker():
            picker.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])').wait_for()
            picker.locator('#sleep-open').click()
            picker.locator('#sleep-change').click()
        open_picker()
        buttons=picker.locator('#pick-grid .pick-select')
        expected=sorted(range(len(picker_items)),key=lambda i:-picker_items[i]['level'])
        assert buttons.evaluate_all('(els)=>els.map(e=>Number(e.dataset.id))')==expected
        expect(buttons.last).to_contain_text('作戦計算対象外')
        expect(buttons.last).to_be_disabled()
        for index in range(5):
            buttons.nth(index).click()
        picker.locator('#edit-save').click()
        assert 'テストミュウ' in picker.locator('#sleep-team-preview').inner_text()
        picker.reload(wait_until='domcontentloaded')
        open_picker()
        assert buttons.evaluate_all('(els)=>els.filter(e=>e.getAttribute("aria-pressed")==="true").map(e=>Number(e.dataset.id))')==expected[:5]
        assert picker.evaluate("()=>localStorage.getItem('pokesleep-strategy-e7-box-v1')")==picker_seed['pokesleep-strategy-e7-box-v1']
        picker_context.close()
        # Both EX fields go through the real UI, saved owner, F4 proposal and F5.
        ex_context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        ex_page=ex_context.new_page()
        ex_errors=[]
        ex_page.on('pageerror',lambda exc:ex_errors.append(str(exc)))
        for field in ('ワカクサ本島EX','シアンの砂浜EX'):
            ex_page.goto(BASE,wait_until='domcontentloaded')
            source=None
            if field=='シアンの砂浜EX':
                source=ex_page.evaluate("""week=>{
                  const catalog=PokeE7F2Catalog.embedded([{
                    name:'synthetic skill week',start:week+'T04:00:00',end:'2026-11-23T04:00:00',
                    effects:{skillTrigger:1.5,skillLevel:3},target:{specialty:'Skills'}
                  }],{'synthetic skill week':'検証用スキルウィーク'});
                  return PokeE7F2Catalog.candidate(catalog.bonus[0],catalog);
                }""",week)
            event_id=source['id'] if source else event
            entry=record(event_id,source)
            entry['confirmed']['fields']['field']=field
            plan_entry=plan(event_id,source)
            plan_entry['autoSleep']=bool(source)
            plan_entry['eventInfo']['field']=field
            plan_entry['eventInfo']['berrySetup']={
                'types':['フェアリー','エスパー','みず'],
                'exEffect':'skill' if source else 'ingredient'}
            event_player={**player,'bonuses':{**player['bonuses'],field:50}}
            stock_key='pokesleep-strategy-u2-e2-v1:'+week+':'+quote(event_id,safe="~!*'()-._")+':timeline'
            adopted_key='pokesleep-strategy-f4c-v112:plan:'+week+':'+quote(event_id,safe="~!*'()-._")
            partial_key='pokesleep-strategy-f5-v119:partial:'+week+':'+quote(event_id,safe="~!*'()-._")
            ex_seed={
                'pokesleep-strategy-u3-e3-v1:selected':{'weekStart':week,'id':event_id},
                key('conditions',event_id):entry,key('plan',event_id):plan_entry,
                stock_key:inventory(event_id),'pokesleep-strategy-e7-box-v1':box,
                'pokesleep-strategy-e7-player-v1':event_player,
                'pokesleep-strategy-u2-e6-prep-v1:'+week+':'+quote(event_id,safe="~!*'()-._"):{
                    'version':1,'weekStart':week,'eventId':event_id,
                    'prep':{'count':1,'categories':['curry']}}
            }
            ex_page.evaluate("""values=>{
                localStorage.clear();
                for(const [key,value] of Object.entries(values))localStorage.setItem(key,JSON.stringify(value));
            }""",ex_seed)
            prep_url=BASE.split('/U3_Strategy_UI_')[0]+(
                '/U2_Prep_Local_Ingredients_20261109_v50_E7.html?previewNow=2026-11-16T00:10'
                '&eventStart='+week+'&eventId='+quote(event_id,safe=''))
            ex_page.goto(prep_url,wait_until='domcontentloaded')
            assert ex_page.locator('#prep-skill-open,#prep-skill-popover').count()==0
            ex_page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached')
            ex_page.locator('#f3-b-production>summary').click()
            ex_page.locator('#f3-b-production-content .ingredient-picks').first.wait_for()
            ex_page.goto(BASE,wait_until='domcontentloaded')
            if not source:
                ex_page.locator('#sleep-open').click()
                ex_page.locator('#sleep-change').click()
                for index in range(5):
                    ex_page.locator('#pick-grid .pick-select').nth(index).click()
                ex_page.locator('#edit-save').click()
                ex_page.locator('#sleep-copy').click()
                ex_page.locator('#e7-feedback-ok').click()
                ex_page.locator('#sleep-open').click()
                ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#m5-prep-skills-open').click()
            ex_page.locator('#m5-current-tasty-extra').fill('70')
            ex_page.locator('#m5-current-tasty-extra').press('Enter')
            ex_page.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])').click()
            ex_page.locator('#review-dialog').wait_for(state='visible',timeout=30000)
            ex_page.locator('#review-adopt').click()
            ex_page.locator('#week-plan-body').wait_for(state='visible')
            before_ex=ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k))',adopted_key)
            assert len(before_ex['slots'])==29 and before_ex['slots'][1]['energyForecast']
            assert json.loads(before_ex['planningBasis'])[-1]==['PREP_SKILLS',200,70]
            assert ex_page.locator('#m5-pot-control').is_visible()
            ex_page.goto(BASE.replace('2026-11-16T00:10','2026-11-16T04:00'),wait_until='domcontentloaded')
            ex_page.locator('#week-plan-body').wait_for(state='visible')
            # The opening control is independent of the input-change dot.
            expect(ex_page.locator('#e3-next[data-action="F5_REPROPOSE"]')).to_be_visible()
            wait_difference(ex_page,False)
            breakfast=ex_page.get_by_role('group',name='月曜の朝食')
            breakfast.get_by_role('button',name='調理済').click()
            expect(ex_page.locator('#e3-next')).to_be_disabled()
            expect(ex_page.locator('#e3-warning')).to_contain_text('現在庫を保存')
            breakfast.get_by_role('button',name='調理前').click()
            ex_page.locator('#m5-prep-skills-open').click()
            assert ex_page.locator('#m5-current-pot-extra').input_value()==''
            assert ex_page.locator('#m5-current-tasty-extra').input_value()==''
            assert ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k))',adopted_key)==before_ex
            if not source:
                nights=[w['teamIds'] for w in before_ex['slots'] if w['slot']=='sleep' and w['day']>=0]
                assert len(nights)==7 and nights==[nights[0]]*7
            ex_page.evaluate("""k=>{
              const record=JSON.parse(localStorage.getItem(k));
              Object.assign(record.currentInventory,{savedAt:'2026-11-18T13:35:00+09:00',revision:'fresh-ex'});
              localStorage.setItem(k,JSON.stringify(record));
            }""",stock_key)
            ex_page.goto(BASE.replace('2026-11-16T00:10','2026-11-18T13:40'),wait_until='domcontentloaded')
            ex_next=ex_page.locator('#e3-next[data-action="F5_REPROPOSE"]:not([disabled])')
            ex_next.wait_for()
            ex_pot=ex_page.locator('#m5-pot-control')
            ex_open=ex_pot.locator('#m5-prep-skills-open')
            ex_pop=ex_pot.locator('#m5-pot-popover')
            ex_input=ex_pot.locator('#m5-current-pot-extra')
            ex_tasty=ex_pot.locator('#m5-current-tasty-extra')
            assert ex_open.is_visible() and not ex_input.is_visible()
            assert ex_open.get_attribute('aria-label')=='準備スキル'
            assert ex_open.locator('svg').count()==1
            assert ex_page.locator('#week-content > #e3-primary:last-child #e3-next').is_visible()
            for width in (320,393,430):
                ex_page.set_viewport_size({'width':width,'height':852})
                ex_open.scroll_into_view_if_needed()
                before_rect=ex_next.bounding_box()
                card_rect=ex_page.locator('#week-content').bounding_box()
                button_rect=ex_open.bounding_box()
                ex_open.click()
                assert ex_open.get_attribute('aria-expanded')=='true'
                assert ex_input.is_visible() and '鍋拡張' in ex_pop.inner_text()
                popup_rect=ex_pop.bounding_box()
                num=ex_input.bounding_box()
                assert before_rect==ex_next.bounding_box()
                assert card_rect==ex_page.locator('#week-content').bounding_box()
                assert abs(popup_rect['x']+popup_rect['width']-button_rect['x']-button_rect['width'])<1
                assert abs(popup_rect['y']-button_rect['y']-button_rect['height']-5)<1
                assert popup_rect['x']>=0 and popup_rect['x']+popup_rect['width']<=width
                assert 23<=num['height']<=25 and num['width']==50
                assert popup_rect['width']<220 and popup_rect['height']<116, popup_rect
                assert ex_pop.locator('button:visible').count()==0
                assert ex_input.input_value()==ex_tasty.input_value()==''
                assert abs(num['x']-ex_tasty.bounding_box()['x'])<1
                ex_open.click()
                assert not ex_pop.is_visible()
                assert before_rect==ex_next.bounding_box()
            ex_page.set_viewport_size({'width':393,'height':852})
            ex_open.click()
            ex_input.fill('7')
            # Pointerdown outside commits before the popup is hidden (even without blur).
            ex_page.locator('#current-state-title').click()
            assert not ex_pop.is_visible()
            ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#e3-next[data-action="F5_REPROPOSE"]:not([disabled])').wait_for()
            assert not ex_pop.is_visible()
            ex_open.click()
            assert ex_input.input_value()=='7'
            for invalid in ('201','-1','1.5','1e2'):
                ex_input.fill(invalid)
                ex_input.press('Escape')
                ex_open.click()
                assert ex_input.input_value()=='7'
            assert ex_tasty.input_value()=='' and ex_tasty.get_attribute('placeholder')=='自動'
            ex_input.fill('0')
            ex_input.press('Enter')
            ex_page.reload(wait_until='domcontentloaded')
            ex_next.wait_for()
            ex_open.click()
            assert ex_input.input_value()=='0' and ex_tasty.input_value()==''
            ex_input.fill('')
            ex_input.press('Enter')
            ex_open.click()
            assert ex_input.input_value()=='0' and ex_tasty.input_value()==''
            origins_key='pokesleep-strategy-f4c-v112:actual-skills:'+week+':'+quote(event_id,safe="~!*'()-._")
            observed=ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k)).origins.potExtra',origins_key)
            assert observed['value']==0 and observed['auto'] is False
            assert observed['at']=='2026-11-18T13:35:00+09:00'
            # M15-E: no reset/discard control; clearing an editor retains its origin.
            assert ex_pop.locator('button').count()==0
            assert ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k)).origins.potExtra',origins_key)==observed
            # A temporary blank must allow replacement, and committed blanks
            # restore the latest value without creating a new observation.
            ex_tasty.fill('20')
            ex_tasty.press('Tab')
            ex_tasty.fill('')
            assert ex_tasty.input_value()==''
            ex_tasty.fill('10')
            ex_input.click()
            kept=ex_page.evaluate('k=>localStorage.getItem(k)',origins_key)
            ex_tasty.fill('')
            ex_input.click()
            assert ex_tasty.input_value()=='10'
            assert ex_page.evaluate('k=>localStorage.getItem(k)',origins_key)==kept
            ex_tasty.fill('35')
            ex_tasty.press('Enter')
            ex_open.click()
            assert ex_tasty.input_value()=='35'
            # Reproposal can start directly from an open popup; commit first.
            ex_input.fill('7')
            ex_next.click(position={'x':10,'y':22})
            assert not ex_pop.is_visible()
            ex_page.locator('#review-dialog').wait_for(state='visible',timeout=30000)
            ex_page.locator('#review-adopt').click()
            ex_page.wait_for_function('k=>Boolean(localStorage.getItem(k))',arg=partial_key)
            after_ex=ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)
            assert after_ex['slots'][1]['energyForecast']==before_ex['slots'][1]['energyForecast']
            ex_page.locator('#day-nav [aria-label="月曜日"]').click()
            no_slot_forecast_notes(ex_page,'#slots')
            assert ex_page.locator('#slots .mini-roster .avatar').count()>0
            ex_page.locator('#day-nav [aria-label="水曜日"]').click()
            no_slot_forecast_notes(ex_page,'#slots')
            ex_next.wait_for(state='hidden')
            assert json.loads(after_ex['planningBasis'])[-1]==['ACTUAL_PREP_SKILLS',7,35]
            if not source:
                # A skill edit alone makes the same inventory eligible for reproposal.
                ex_open.click()
                ex_tasty.fill('0')
                ex_tasty.press('Enter')
                ex_next.wait_for()
                ex_next.click()
                ex_page.locator('#review-dialog').wait_for(state='visible',timeout=30000)
                ex_page.locator('#review-adopt').click()
                ex_page.wait_for_function("arg=>JSON.parse(localStorage.getItem(arg[0])).revision!==arg[1]",
                                          arg=[partial_key,after_ex['revision']])
                zero_ex=ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)
                assert json.loads(zero_ex['planningBasis'])[-1]==['ACTUAL_PREP_SKILLS',7,0]
                assert zero_ex['expectedRemainingEnergy']<after_ex['expectedRemainingEnergy']
                assert zero_ex['slots'][1]['energyForecast']==after_ex['slots'][1]['energyForecast']
                assert zero_ex['slots'][zero_ex['anchorIndex']]['teamIds']==after_ex['slots'][after_ex['anchorIndex']]['teamIds']
                ex_next.wait_for(state='hidden')
            # Maintenance 12-I: round trip through a different saved owner,
            # preserving actual F4/F5 adoptions, inventory, prep skills and EX.
            # Use a validated synthetic catalog independent of the live network.
            if source:
                ex_context.route('https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main',
                                 lambda route:route.abort())
                ex_page.evaluate("""week=>{
                  const f=PokeE7F2Catalog;
                  const c=f.prepare({bonus:[{name:'synthetic skill week',
                    start:week+'T04:00:00',end:'2026-11-23T04:00:00',
                    effects:{skillTrigger:1.5,skillLevel:3},target:{specialty:'Skills'}}],drowsy:[]},
                    {events:{'synthetic skill week':'検証用スキルウィーク更新版'}},
                    {revision:'b'.repeat(40),checkedAt:'2026-11-18'});
                  localStorage.setItem(f.KEY,JSON.stringify(c));
                }""",week)
                ex_page.reload(wait_until='domcontentloaded')
                ex_page.locator('#week-plan-body').wait_for(state='visible')
            other_week=week if source else '2026-11-23'
            other_id='manual:'+other_week
            other_cond=record(other_id,None)
            other_cond['weekStart']=other_cond['confirmed']['weekStart']=other_week
            other_plan=plan(other_id,None)
            other_plan['weekStart']=other_plan['eventInfo']['start']=other_week
            other_base='pokesleep-strategy-u3-e3-v1:'+other_week+':'+quote(other_id,safe="~!*'()-._")
            ex_page.evaluate("""records=>{
              for(const [k,v] of Object.entries(records))localStorage.setItem(k,JSON.stringify(v));
            }""",{other_base+':conditions':other_cond,other_base+':plan':other_plan})
            def owned_bytes():
                owner=week+':'+quote(event_id,safe="~!*'()-._")
                # The historical UI plan may update its display-only day cursor.
                # Every real adoption and all other owner-scoped bytes must match.
                return ex_page.evaluate("""args=>Object.fromEntries(Object.entries(localStorage)
                  .filter(([k])=>k.includes(args[0])&&k!==args[1]))""",
                  [owner,key('plan',event_id)])
            def pick(selector,value):
                ex_page.locator(selector).evaluate("""(el,value)=>{
                  el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
                }""",value)
            def wait_saved(owner,expected_field):
                ex_page.wait_for_function("""args=>
                  new URL(location.href).searchParams.get('eventId')===args[0]&&
                  document.querySelector('#event-field')?.value===args[1]&&
                  document.readyState!=='loading'""",arg=[owner,expected_field],timeout=20000)
                ex_page.locator('#event-details').evaluate('(e)=>e.open=true')
                assert ex_page.locator('#event-save').is_hidden()
            bytes_before=owned_bytes()
            info_before=ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k)).eventInfo',key('plan',event_id))
            assert adopted_key in bytes_before and partial_key in bytes_before and stock_key in bytes_before
            ex_page.locator('#event-details').evaluate('(e)=>e.open=true')
            if source:
                pick('#event-source-select','')
            else:
                pick('#event-start',other_week)
            wait_saved(other_id,'シアンの砂浜')
            if source:
                ex_page.wait_for_function("""id=>[...document.querySelector('#event-source-select').options]
                  .some(o=>o.value===id)""",arg=event_id)
                pick('#event-source-select',event_id)
            else:
                pick('#event-start',week)
            wait_saved(event_id,field)
            ex_page.locator('#week-plan-body').wait_for(state='visible')
            ex_next.wait_for(state='hidden')
            assert owned_bytes()==bytes_before
            assert ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k)).eventInfo',key('plan',event_id))==info_before
            assert [ex_page.locator('#e6-berry-main').input_value(),
                    ex_page.locator('#e6-berry-sub1').input_value(),
                    ex_page.locator('#e6-berry-sub2').input_value()]==['フェアリー','エスパー','みず']
            assert ex_page.locator('#e6-ex-effect').input_value()==('skill' if source else 'ingredient')
            ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#week-plan-body').wait_for(state='visible')
            assert owned_bytes()==bytes_before
            print('Maintenance 12-I F4/F5 actual owner round trip + reload PASS: '+event_id)
            # The editor keeps its strict revision binding; the model still
            # has the unchanged same-anchor observation for replay.
            ex_page.evaluate("""k=>{
              const record=JSON.parse(localStorage.getItem(k));
              record.currentInventory.revision='fresh-ex-after-pot';
              localStorage.setItem(k,JSON.stringify(record));
            }""",stock_key)
            ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#week-plan-body').wait_for(state='visible')
            ex_next.wait_for(state='hidden')
            assert not ex_pop.is_visible()
            ex_open.click()
            assert ex_input.is_visible() and ex_input.input_value()==''
            # An edit opened on an older inventory revision must not save to the new one.
            ex_input.fill('9')
            ex_page.evaluate("""k=>{
              const record=JSON.parse(localStorage.getItem(k));
              record.currentInventory.revision='fresh-ex-while-editing';
              localStorage.setItem(k,JSON.stringify(record));
            }""",stock_key)
            ex_open.click()
            ex_pop.wait_for(state='hidden')
            ex_next.wait_for(state='hidden')
            ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#week-plan-body').wait_for(state='visible')
            ex_next.wait_for(state='hidden')
            ex_open.click()
            assert ex_input.input_value()==''
            ex_open.click()
            # A first midweek plan must use only the fresh stock and publish no past history.
            ex_page.evaluate("keys=>keys.forEach(k=>localStorage.removeItem(k))",[adopted_key,partial_key])
            ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#m5-prep-skills-open').click()
            ex_page.locator('#m5-current-tasty-extra').fill('70')
            ex_page.locator('#m5-current-tasty-extra').press('Enter')
            ex_page.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])').click()
            try:
                ex_page.locator('#review-dialog .forecast-heading').get_by_text('作戦期間予測総エナジー').wait_for(timeout=4000)
            except Exception as exc:
                raise AssertionError((ex_page.locator('#e3-warning').text_content(), ex_page.locator('#review-dialog').get_attribute('open'), ex_page.locator('#review-dialog .forecast-heading').all_text_contents())) from exc
            ex_page.locator('#review-day-nav [aria-label="月曜日"]').click()
            no_slot_forecast_notes(ex_page,'#review-slots')
            assert ex_page.locator('#review-slots [data-slot="morning"] .meal').inner_text()=='未評価'
            ex_page.locator('#review-day-nav [aria-label="水曜日"]').click()
            no_slot_forecast_notes(ex_page,'#review-slots')
            ex_page.locator('#review-adopt').click()
            ex_page.wait_for_function('k=>Boolean(localStorage.getItem(k))',arg=partial_key)
            first=ex_page.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)
            assert json.loads(first['planningBasis'])[-1]==['ACTUAL_PREP_SKILLS',None,70]
            assert first['rootPlanRevision'] is None and first['firstAnchorIndex']==first['anchorIndex']
            assert all(not w['teamIds'] and not w['recipeId'] and 'energyForecast' not in w
                       for w in first['slots'][:first['anchorIndex']])
            ex_page.reload(wait_until='domcontentloaded')
            ex_page.locator('#week-content').wait_for(state='visible')
            ex_page.locator('#day-nav [aria-label="月曜日"]').click()
            no_slot_forecast_notes(ex_page,'#slots')
            assert ex_page.locator('#slots [data-slot="morning"] .meal').inner_text()=='未評価'
            ex_page.locator('#day-nav [aria-label="水曜日"]').click()
            no_slot_forecast_notes(ex_page,'#slots')
            # Switching to the other EX clears volatile weekly selections.
            next_field='シアンの砂浜EX' if field=='ワカクサ本島EX' else 'ワカクサ本島EX'
            ex_page.evaluate("""field=>{
              const control=document.getElementById('event-field');
              control.value=field;control.dispatchEvent(new Event('change',{bubbles:true}));
            }""",next_field)
            assert ex_page.locator('#e6-berry-main').input_value()==''
            assert ex_page.locator('#e6-ex-effect').input_value()==''
        assert not ex_errors,ex_errors
        ex_context.close()
        breakfast_context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        morning=breakfast_context.new_page()
        morning.goto(BASE.replace('2026-11-16T00:10','2026-11-16T07:40'),wait_until='domcontentloaded')
        start_inventory=inventory(event)
        start_inventory['currentInventory']['savedAt']='2026-11-16T07:40:00+09:00'
        start_inventory['currentInventory']['values']={**stocks,'とくせんリンゴ':200}
        breakfast_seed={**seed}
        timeline_key=next(k for k in breakfast_seed if k.endswith(':timeline'))
        breakfast_seed[timeline_key]=json.dumps(start_inventory)
        morning.evaluate('entries=>Object.entries(entries).forEach(([k,v])=>localStorage.setItem(k,v))',breakfast_seed)
        morning.reload(wait_until='domcontentloaded')
        option=morning.get_by_role('group',name='月曜の朝食')
        option.wait_for(state='visible')
        propose=morning.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])')
        uncooked=option.get_by_role('button',name='調理前')
        cooked=option.get_by_role('button',name='調理済')
        expect(uncooked).to_have_attribute('aria-pressed','true')
        expect(propose).to_be_enabled()
        for width in (320,393):
            morning.set_viewport_size({'width':width,'height':852})
            outer=option.bounding_box()
            first,last=uncooked.bounding_box(),cooked.bounding_box()
            assert first['width']==last['width'] and first['height']==last['height']>=44
            assert first['y']==last['y'] and outer['x']>=0 and outer['x']+outer['width']<=width
            action=morning.locator('#f5-breakfast-control ~ #e3-next')
            assert action.is_visible()
            rect=action.bounding_box()
            assert first['y']+first['height']<=rect['y'] and rect['height']>=44
            assert rect['x']>=0 and rect['x']+rect['width']<=width
        cooked.click()
        morning.locator('#m5-prep-skills-open').click()
        morning.locator('#m5-current-pot-extra').fill('0')
        morning.locator('#m5-current-pot-extra').press('Enter')
        morning.locator('#m5-prep-skills-open').click()
        morning.locator('#m5-current-tasty-extra').fill('15')
        morning.locator('#m5-current-tasty-extra').press('Enter')
        expect(cooked).to_have_attribute('aria-pressed','true')
        propose.click()
        morning.locator('#review-dialog').wait_for(state='visible',timeout=30000)
        slot=morning.locator('#review-slots [data-slot="morning"]')
        expect(slot.locator('.meal')).to_have_text('料理なし')
        assert slot.locator('.mini-roster img').count()>=5
        morning.locator('#review-cancel').click()
        expect(cooked).to_have_attribute('aria-pressed','true')
        morning.reload(wait_until='domcontentloaded')
        expect(uncooked).to_have_attribute('aria-pressed','true')
        propose.click()
        morning.locator('#review-dialog').wait_for(state='visible',timeout=30000)
        morning.locator('#review-adopt').click()
        breakfast_key='pokesleep-strategy-f5-v119:partial:'+week+':'+quote(event,safe="~!*'()-._")
        morning.wait_for_function('k=>Boolean(localStorage.getItem(k))',arg=breakfast_key)
        first_breakfast=morning.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)
        assert first_breakfast['slots'][1]['mealAt']=='2026-11-15T22:40:00.000Z'
        assert first_breakfast['slots'][1]['energyForecast']['instant']['meal']>0
        assert first_breakfast['breakfastUse']['used']['とくせんリンゴ']>=7
        assert not first_breakfast['slots'][0]['teamIds']
        assert ['ACTUAL_PREP_SKILLS',0,15] in json.loads(first_breakfast['planningBasis'])
        morning.reload(wait_until='domcontentloaded')
        morning.locator('#week-plan-body').wait_for(state='visible')
        assert not option.is_visible()
        assert morning.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)==first_breakfast
        actual_key='pokesleep-strategy-f4c-v112:actual-skills:'+week+':'+quote(event,safe="~!*'()-._")
        actual_before=morning.evaluate('k=>localStorage.getItem(k)',actual_key)
        stock_before=morning.evaluate('k=>localStorage.getItem(k)',timeline_key)
        # M15-E: a live meal-boundary refresh hides stale manual input but
        # does not rewrite the source, adopted plan, inventory or change dot.
        morning.locator('#m5-prep-skills-open').click()
        assert morning.locator('#m5-current-pot-extra').input_value()=='0'
        assert morning.locator('#m5-current-tasty-extra').input_value()=='15'
        assert morning.locator('#m5-pot-popover button').count()==0
        morning.evaluate("""()=>{
          const u=new URL(location.href);u.searchParams.set('previewNow','2026-11-16T12:00');
          history.replaceState(null,'',u);document.dispatchEvent(new Event('visibilitychange'));
        }""")
        expect(morning.locator('#m5-pot-popover')).to_be_hidden(timeout=15000)
        morning.locator('#m5-prep-skills-open').click()
        assert morning.locator('#m5-current-pot-extra').input_value()==''
        assert morning.locator('#m5-current-tasty-extra').input_value()==''
        assert morning.locator('#m5-pot-popover button').count()==0
        wait_difference(morning,False)
        assert morning.evaluate('k=>localStorage.getItem(k)',actual_key)==actual_before
        assert morning.evaluate('k=>localStorage.getItem(k)',timeline_key)==stock_before
        assert morning.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)==first_breakfast
        morning.goto(BASE.replace('2026-11-16T00:10','2026-11-16T07:40'),wait_until='domcontentloaded')
        morning.evaluate("""k=>{
          const record=JSON.parse(localStorage.getItem(k));
          record.currentInventory.revision='revision-only-with-manual-actuals';
          localStorage.setItem(k,JSON.stringify(record));
        }""",timeline_key)
        morning.goto(origin+'/?previewNow=2026-11-16T07:40&tab=plan',wait_until='domcontentloaded')
        same_anchor=morning.frame_locator('#view-plan')
        for reload in (False,True):
            if reload:
                morning.reload(wait_until='domcontentloaded')
            expect(same_anchor.locator('#week-plan-body')).to_be_visible()
            expect(morning.locator('#tab-plan')).to_have_attribute('data-reproposal','false')
            expect(same_anchor.locator('#e3-next')).to_be_hidden()
            expect(same_anchor.locator('#e3-undo')).to_be_hidden()
        assert morning.evaluate('k=>localStorage.getItem(k)',actual_key)==actual_before
        assert morning.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)==first_breakfast
        morning.evaluate('([k,v])=>localStorage.setItem(k,v)',[timeline_key,stock_before])
        morning.goto(origin+'/?tab=plan&previewNow='+('2026-11-16T07:40'),wait_until='domcontentloaded')
        repropose=same_anchor.locator('#e3-next[data-action="F5_REPROPOSE"]')
        expect(same_anchor.locator('#week-plan-body')).to_be_visible()
        for control,value,needed in [('tasty','16',True),('tasty','15',False),('pot','',False),('pot','1',True),('pot','0',False)]:
            same_anchor.locator('#m5-prep-skills-open').click()
            field=same_anchor.locator('#m5-current-'+control+'-extra')
            field.fill(value)
            field.press('Enter')
            expect(morning.locator('#tab-plan')).to_have_attribute('data-reproposal',str(needed).lower())
            if needed:
                expect(repropose).to_be_visible()
            else:
                expect(repropose).to_be_hidden()
        print('F-I02 Chromium: revision-only with manual 0/15, reload, real value/blank edits PASS')
        same_anchor.locator('#m5-prep-skills-open').click()
        same_anchor.locator('#m5-current-pot-extra').fill('')
        same_anchor.locator('#m5-current-pot-extra').press('Enter')
        same_anchor.locator('#m5-prep-skills-open').click()
        same_anchor.locator('#m5-current-tasty-extra').fill('')
        same_anchor.locator('#m5-current-tasty-extra').press('Enter')
        assert morning.evaluate('k=>localStorage.getItem(k)',actual_key)==actual_before
        expect(repropose).to_be_hidden()
        # Existing v3 auto records remain readable even though clearing the
        # current editor no longer creates them.
        morning.evaluate('''k=>{
          const record=JSON.parse(localStorage.getItem(k));
          for(const v of Object.values(record.origins))v.auto=true;
          localStorage.setItem(k,JSON.stringify(record));
        }''',actual_key)
        morning.reload(wait_until='domcontentloaded')
        same_anchor.locator('#e3-next[data-action="F5_REPROPOSE"]:not([disabled])').click()
        same_anchor.locator('#review-dialog').wait_for(state='visible',timeout=30000)
        same_anchor.locator('#review-adopt').click()
        morning.wait_for_function('args=>JSON.parse(localStorage.getItem(args[0])).revision!==args[1]',
                                  arg=[breakfast_key,first_breakfast['revision']])
        updated=morning.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)
        assert updated['breakfastUse']==first_breakfast['breakfastUse']
        assert updated['slots'][1]['energyForecast']['instant']['meal']==0
        assert updated['slots'][1]['energyForecast']['knownBefore']['meal']==first_breakfast['slots'][1]['energyForecast']['instant']['meal']
        assert morning.evaluate('k=>JSON.parse(localStorage.getItem(k))',timeline_key)['currentInventory']==start_inventory['currentInventory']
        morning.evaluate('k=>localStorage.removeItem(k)',breakfast_key)
        option=same_anchor.get_by_role('group',name='月曜の朝食')
        uncooked=option.get_by_role('button',name='調理前')
        propose=same_anchor.locator('#e3-next[data-action="F4C_PROPOSE"]:not([disabled])')
        for stamp,should_show in [('2026-11-16T07:29',True),('2026-11-16T07:30',True),
                                  ('2026-11-16T12:00',False),('2026-11-17T07:40',False)]:
            morning.evaluate('''([key,stamp])=>{
              const record=JSON.parse(localStorage.getItem(key));
              record.currentInventory.savedAt=stamp+':00+09:00';
              record.currentInventory.revision=stamp;
              localStorage.setItem(key,JSON.stringify(record));
            }''',[timeline_key,stamp])
            morning.goto(origin+'/?tab=plan&previewNow='+(stamp),wait_until='domcontentloaded')
            propose.wait_for(state='visible')
            if should_show:
                expect(uncooked).to_have_attribute('aria-pressed','true')
                if stamp.endswith('07:29'):
                    option.get_by_role('button',name='調理済').click()
                    propose.click()
                    review=same_anchor.locator('#review-dialog')
                    expect(review.locator('[data-slot=morning] .meal')).to_have_text('調理済',timeout=30000)
                    expect(review.locator('.forecast-heading')).to_contain_text('週間予測')
                    review.locator('#review-cancel').click()
                    assert morning.evaluate('k=>localStorage.getItem(k)',breakfast_key) is None
            else:
                expect(option).to_be_hidden()
        breakfast_context.close()
        print('Maintenance 12-J Monday segment, preview choices, same-stock replan, reload and boundaries PASS')

        reconfirm_context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        reconfirm=reconfirm_context.new_page()
        reconfirm.goto(BASE.replace('2026-11-16T00:10','2026-11-16T07:41'),wait_until='domcontentloaded')
        apple_stock=inventory(event)
        apple_stock['currentInventory']['savedAt']='2026-11-16T07:40:00+09:00'
        apple_stock['currentInventory']['values']={label:178 if label=='とくせんリンゴ' else 0 for label in ingredient_map.values()}
        reconfirm_seed={**seed,timeline_key:json.dumps(apple_stock)}
        reconfirm.evaluate('entries=>Object.entries(entries).forEach(([k,v])=>localStorage.setItem(k,v))',reconfirm_seed)
        reconfirm.reload(wait_until='domcontentloaded')
        reconfirm.locator('#e3-next').click()
        reconfirm.locator('#review-adopt').click()
        reconfirm.wait_for_function('k=>Boolean(localStorage.getItem(k))',arg=breakfast_key)
        original_f5=reconfirm.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)
        # +200 covers all 178 apples. Do not fill from the later recipe reserve.
        needs=reconfirm.evaluate('''slots=>slots.map(w=>
          PokeRecipes.find(r=>r.id===w.recipeId)?.requirements.apple??0)''',original_f5['slots'])
        used=original_f5['breakfastUse']['used']['とくせんリンゴ']
        assert needs[1]>0 and used in (needs[1],max(needs[1],178-sum(needs[2:]))), (needs,used)
        assert 'ACTUAL_PREP_SKILLS' not in original_f5['planningBasis']
        shell_f5=origin+'/?previewNow=2026-11-16T07:49&tab=prep'
        reconfirm.goto(shell_f5,wait_until='domcontentloaded')
        expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','false')
        prep=reconfirm.frame_locator('#view-prep')
        prep.locator('#btn-inventory').click()
        expect(prep.locator('#inventory-panel input[data-key="apple"]')).to_have_value('178')
        prep.locator('body').evaluate("""(el,k)=>{
          const storage=el.ownerDocument.defaultView.localStorage,data=JSON.parse(storage.getItem(k));
          data.currentInventory.revision='revision-only';
          data.currentInventory.values=Object.fromEntries(Object.entries(data.currentInventory.values).reverse());
          storage.setItem(k,JSON.stringify(data));
        }""",timeline_key)
        reconfirm.reload(wait_until='domcontentloaded')
        expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','false')
        prep.locator('#btn-inventory').click()
        prep.locator('#save-inventory').click()
        expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        assert reconfirm.locator('#tab-prep').get_attribute('aria-current')=='page'
        new_origin=reconfirm.evaluate('k=>JSON.parse(localStorage.getItem(k)).currentInventory',timeline_key)
        assert new_origin['savedAt']=='2026-11-15T22:49:00.000Z'
        assert new_origin['values']==apple_stock['currentInventory']['values']
        saved_stock=reconfirm.evaluate('k=>localStorage.getItem(k)',timeline_key)
        # Saving the same values again at the same clock instant is idempotent.
        prep.locator('#save-inventory').click()
        assert reconfirm.evaluate('k=>localStorage.getItem(k)',timeline_key)==saved_stock
        reconfirm.reload(wait_until='domcontentloaded')
        expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        reconfirm.locator('#tab-plan').click()
        f5view=reconfirm.frame_locator('#view-plan')
        replan=f5view.locator('#e3-next[data-action="F5_REPROPOSE"]')
        expect(replan).to_be_visible()
        f5view.locator('#e3-undo').click()
        expect(f5view.locator('#e7-feedback-toast')).to_contain_text('在庫の保存時刻が変わった')
        f5view.locator('#manual-sleep').click()
        f5view.locator('#e3-undo').click()
        expect(f5view.locator('#e7-feedback-message')).to_contain_text('睡眠編成モード')
        assert f5view.locator('#e7-feedback-message').text_content().split('\n\n')[0]=='復元対象\n睡眠編成モード'
        f5view.locator('#e7-feedback-ok').click()
        expect(f5view.locator('#auto-sleep')).to_have_attribute('aria-pressed','true')
        assert reconfirm.evaluate('k=>localStorage.getItem(k)',timeline_key)==saved_stock
        expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
        replan.click()
        f5view.locator('#review-adopt').click()
        reconfirm.wait_for_function('([k,r])=>JSON.parse(localStorage.getItem(k)).revision!==r',
                                     arg=[breakfast_key,original_f5['revision']])
        refreshed_f5=reconfirm.evaluate('k=>JSON.parse(localStorage.getItem(k))',breakfast_key)
        assert refreshed_f5['inventorySavedAt']==new_origin['savedAt']
        assert refreshed_f5['breakfastUse']==original_f5['breakfastUse']
        assert refreshed_f5['slots'][1]['energyForecast']['instant']['meal']==0
        assert refreshed_f5['slots'][1]['energyForecast']['knownBefore']['meal']==original_f5['slots'][1]['energyForecast']['instant']['meal']
        assert reconfirm.evaluate('k=>localStorage.getItem(k)',timeline_key)==saved_stock
        expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','false')
        expect(replan).to_be_hidden()
        # X01-R2: compare the same snapshot with and without excessive elapsed skill.
        def protected_records():
            return reconfirm.evaluate('ks=>ks.map(k=>localStorage.getItem(k))',[breakfast_key,timeline_key])
        def confirmed_replan(at):
            reconfirm.goto(shell_f5.replace('07:49',at),wait_until='domcontentloaded')
            prep.locator('#btn-inventory').click()
            prep.locator('#save-inventory').click()
            expect(reconfirm.locator('#tab-plan')).to_have_attribute('data-reproposal','true')
            reconfirm.locator('#tab-plan').click()
            saved=protected_records()
            replan.click()
            return saved
        confirmed_replan('11:59')
        f5view.locator('#review-cancel').click()
        good=protected_records()
        for mutation in ('elapsed','time','missing'):
            reconfirm.evaluate("""([k,raw,mutation])=>{
              const p=JSON.parse(raw);
              if(mutation==='elapsed')p.slots[1].energyForecast.knownBefore.skill=1000000;
              if(mutation==='time')p.slots[2].energyForecast.from='invalid-origin';
              if(mutation==='missing')for(const w of p.slots)delete w.energyForecast;
              localStorage.setItem(k,JSON.stringify(p));
            }""",[breakfast_key,good[0],mutation])
            protected_raw=protected_records()
            for stamp in ('11:59','12:00'):
                reconfirm.goto(shell_f5.replace('07:49',stamp),wait_until='domcontentloaded')
                reconfirm.locator('#tab-plan').click()
                expect(f5view.locator('#e3-warning')).to_contain_text('保存済みの経過予測を照合できない',timeout=10000)
                expect(f5view.locator('#review-dialog')).to_be_hidden()
                expect(f5view.locator('#e3-next')).to_be_hidden()
                assert protected_records()==protected_raw
        reconfirm.evaluate('([k,raw])=>localStorage.setItem(k,raw)',[breakfast_key,good[0]])
        confirmed_replan('12:00')
        f5view.locator('#review-adopt').click()
        reconfirm.wait_for_function('k=>JSON.parse(localStorage.getItem(k)).anchorIndex===2',arg=breakfast_key)
        reconfirm.reload(wait_until='domcontentloaded')
        recovered=json.loads(protected_records()[0])
        assert recovered['slots'][1]['energyForecast']==json.loads(good[0])['slots'][1]['energyForecast']
        assert recovered['actualObservedCount']==0
        print('19B2-I03 Chromium: damaged history stays blocked across lunch, verified data reloaded PASS')
        reconfirm_context.close()
        print('F-I01 Chromium: 178 apples / protected recipe reserve, same-count reconfirmation, partial undo and new F5 PASS')

        # Maintenance 14: same real F4/F5 entry points, with a verified
        # independent omitted multiplier and a scoped source update.
        ref_context=browser.new_context(viewport={'width':350,'height':852},timezone_id='Asia/Tokyo')
        ref=ref_context.new_page()
        ref_id='pokesleep-tool:synthetic separation:'+week
        ref_source={
            'id':ref_id,'start':week,'end':'2026-11-23','name':'補正分類テスト',
            'upstreamRevision':'a'*40,'verifiedTarget':{},
            'verifiedEffects':{'dish':1.25,'berryBurst':1.4},'eligibleFields':None
        }
        ref_seed={
            **seed,'pokesleep-strategy-u3-e3-v1:selected':json.dumps({'weekStart':week,'id':ref_id}),
            key('conditions',ref_id):json.dumps(record(ref_id,ref_source)),
            key('plan',ref_id):json.dumps(plan(ref_id,ref_source))
        }
        ref_timeline=timeline_key.replace(quote(event,safe=''),quote(ref_id,safe=''))
        ref_seed[ref_timeline]=json.dumps(inventory(ref_id))
        ref_context.route('https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main',
                          lambda route:route.fulfill(status=503))
        ref.goto(BASE,wait_until='domcontentloaded')
        ref.evaluate('entries=>Object.entries(entries).forEach(([k,v])=>localStorage.setItem(k,v))',ref_seed)
        ref.reload(wait_until='domcontentloaded')
        expect(ref.locator('#e3-next')).to_be_visible()
        expect(ref.get_by_text('参考計算。きのみバースト倍率は未反映です。',exact=False)).to_have_count(0)
        ref.locator('#e3-next').click()
        expect(ref.locator('#review-dialog')).to_contain_text('きのみバースト倍率は未反映')
        take=ref.locator('#review-adopt')
        expect(take).to_have_text('未反映の補正を了承して採用')
        real_key=ref.evaluate('([w,id])=>PokeF4CRealStoreV112.key("plan",w,id)',[week,ref_id])
        assert ref.evaluate('k=>localStorage.getItem(k)',real_key) is None
        def change_reference_source(patch):
            return ref.evaluate("""([pk,ck,patch])=>{
                const plan=JSON.parse(localStorage.getItem(pk));
                const ledger=JSON.parse(localStorage.getItem(ck));
                const prior=plan.eventInfo.source;
                plan.eventInfo.source={...prior,...patch};
                ledger.confirmed.fields.source=plan.eventInfo.source;
                localStorage.setItem(pk,JSON.stringify(plan));
                localStorage.setItem(ck,JSON.stringify(ledger));
                return prior;
            }""",[key('plan',ref_id),key('conditions',ref_id),patch])
        # Change provenance after review without changing the recorded revision
        # of the ledger. A previously valid review cannot write an adoption.
        change_reference_source({'upstreamRevision':' '})
        take.click()
        expect(ref.locator('#review-refusal')).to_contain_text('再提案してください')
        assert ref.evaluate('k=>localStorage.getItem(k)',real_key) is None
        ref.locator('#review-cancel').click()
        change_reference_source({'upstreamRevision':ref_source['upstreamRevision']})
        ref.reload(wait_until='domcontentloaded')
        ref.locator('#e3-next').click()
        take.click()
        expect(ref.locator('#review-dialog')).to_be_hidden()
        ref_saved=ref.evaluate('k=>localStorage.getItem(k)',real_key)
        assert json.loads(ref_saved)['eventOmissions']==['berryBurst']
        ref.reload(wait_until='domcontentloaded')
        expect(ref.locator('#week-plan-body')).to_be_visible()
        ref.locator('#e161-energy-toggle').click()
        expect(ref.locator('#e159-adopted-energy')).to_be_visible()
        expect(ref.locator('#week-content')).not_to_contain_text('きのみバースト倍率は未反映')
        ref.evaluate("""k=>{
            const data=JSON.parse(localStorage.getItem(k));
            data.currentInventory.savedAt='2026-11-18T13:35:00+09:00';
            data.currentInventory.revision='fresh-reference-stock';
            localStorage.setItem(k,JSON.stringify(data));
        }""",ref_timeline)
        ref.goto(BASE.replace('2026-11-16T00:10','2026-11-18T13:40'),wait_until='domcontentloaded')
        ref.locator('#e3-next[data-action="F5_REPROPOSE"]').click()
        expect(take).to_have_text('未反映の補正を了承して採用')
        take.click()
        expect(ref.locator('#review-dialog')).to_be_hidden()
        partial_key=ref.evaluate('([w,id])=>PokeF5MidweekV119.key({weekStart:w,eventId:id})',[week,ref_id])
        partial=ref.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)
        assert partial['eventOmissions']==['berryBurst']
        assert partial['priorEventOmissions']==['berryBurst']
        assert ref.evaluate('k=>localStorage.getItem(k)',real_key)==ref_saved
        baseline=json.loads(ref_saved)
        for i in range(partial['anchorIndex']+1):
            assert partial['slots'][i]['teamIds']==baseline['slots'][i]['teamIds']
            assert partial['slots'][i]['recipeId']==baseline['slots'][i]['recipeId']
            if i<partial['anchorIndex']:
                assert partial['slots'][i].get('energyForecast')==baseline['slots'][i].get('energyForecast')

        damaged_stock=ref.evaluate('k=>localStorage.getItem(k)',ref_timeline)
        originals=[key('plan',ref_id),key('conditions',ref_id)]
        stable_input=ref.evaluate('ks=>ks.map(k=>localStorage.getItem(k))',originals)
        for patch in [{'upstreamRevision':' '},{'sourceKey':'other event'}]:
            change_reference_source(patch)
            ref.reload(wait_until='domcontentloaded')
            ref.locator('#e3-next[data-action="F5_REPROPOSE"]').click()
            expect(ref.locator('#e3-warning')).to_contain_text('イベント補正を原典と照合できません')
            assert ref.locator('#review-dialog').is_hidden()
            assert ref.evaluate('k=>localStorage.getItem(k)',real_key)==ref_saved
            assert ref.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)==partial
            assert ref.evaluate('k=>localStorage.getItem(k)',ref_timeline)==damaged_stock
            ref.evaluate('([ks,values])=>ks.forEach((k,i)=>localStorage.setItem(k,values[i]))',[originals,stable_input])

        # A catalog refresh can change the offered calculation without changing
        # any conditions, notifications, predictions, or stock already saved.
        update={'sha':'b'*40,'effects':{'dish':1.5,'unknownTradeoff':True}}
        def reference_update(route):
            url=route.request.url
            if url.endswith('/commits/main'):
                payload={'sha':update['sha']}
            elif url.endswith('/src/data/event.json'):
                payload={'bonus':[{'name':'synthetic separation','start':week+'T04:00:00',
                    'end':'2026-11-23T04:00:00','target':{},'effects':update['effects']}],'drowsy':[]}
            else:
                payload={'events':{'synthetic separation':'補正分類テスト'}}
            route.fulfill(json=payload,headers={'access-control-allow-origin':'*'})
        commits='https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main'
        ref_context.unroute(commits)
        ref_context.route(commits,reference_update)
        ref_context.route('https://raw.githubusercontent.com/nitoyon/pokesleep-tool/**',reference_update)
        offer=ref.locator('#f2-update-source')
        stock_before=ref.evaluate('k=>localStorage.getItem(k)',ref_timeline)
        saved_conditions=ref.evaluate('k=>localStorage.getItem(k)',key('conditions',ref_id))
        def reload_with_offer():
            ref.reload(wait_until='domcontentloaded')
            ref.locator('#week-plan-body').wait_for(state='visible')
            ref.locator('#event-details').evaluate('(el)=>el.open=true')
            offer.wait_for(state='visible')

        update.update(sha=ref_source['upstreamRevision'],effects=ref_source['verifiedEffects'])
        change_reference_source({'sourceKey':'other event'})
        reload_with_offer()
        offer.click()
        ref.locator('#event-save').click()
        ref.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).confirmed.fields.source.sourceKey==='synthetic separation'",
                              arg=key('conditions',ref_id))
        ref.locator('#e3-next[data-action="F5_REPROPOSE"]').click()
        expect(take).to_have_text('未反映の補正を了承して採用')
        ref.locator('#review-cancel').click()
        assert ref.evaluate('k=>localStorage.getItem(k)',real_key)==ref_saved
        assert ref.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)==partial
        assert ref.evaluate('k=>localStorage.getItem(k)',ref_timeline)==stock_before
        ref.evaluate('([ks,values])=>ks.forEach((k,i)=>localStorage.setItem(k,values[i]))',[originals,stable_input])
        update.update(sha='b'*40,effects={'dish':1.5,'unknownTradeoff':True})
        reload_with_offer()
        wait_difference(ref,False)
        assert ref.evaluate('k=>localStorage.getItem(k)',key('conditions',ref_id))==saved_conditions
        assert ref.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)==partial
        offer.click()
        wait_difference(ref,False)
        ref.locator('#event-save').click()
        wait_difference(ref,True)
        ref.locator('#e3-next[data-action="F5_REPROPOSE"]').click()
        expect(ref.locator('#e3-warning')).to_contain_text('安全に分離できない補正')
        assert ref.locator('#review-dialog').is_hidden()
        assert ref.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)==partial
        assert ref.evaluate('k=>localStorage.getItem(k)',ref_timeline)==stock_before
        ref.locator('#e3-undo').click()
        ref.locator('#e7-feedback-ok').click()
        wait_difference(ref,False)
        assert ref.evaluate('k=>localStorage.getItem(k)',key('conditions',ref_id))==saved_conditions

        update.update(sha='c'*40,effects={'dish':1.5})
        reload_with_offer()
        wait_difference(ref,False)
        offer.click()
        ref.locator('#event-save').click()
        wait_difference(ref,True)
        ref.locator('#e3-next[data-action="F5_REPROPOSE"]').click()
        expect(take).to_have_text('この作戦を採用')
        expect(ref.locator('#review-dialog')).to_contain_text('過去・活動中の予測に参考計算を含みます')
        take.click()
        expect(ref.locator('#review-dialog')).to_be_hidden()
        next_f5=ref.evaluate('k=>JSON.parse(localStorage.getItem(k))',partial_key)
        assert 'eventOmissions' not in next_f5 and next_f5['priorEventOmissions']==['berryBurst']
        assert ref.evaluate('k=>localStorage.getItem(k)',real_key)==ref_saved
        assert ref.evaluate('k=>localStorage.getItem(k)',ref_timeline)==stock_before
        wait_difference(ref,False)
        ref_context.close()
        print('Maintenance 14 Chromium: reference adoption, reload, protected history, catalog update and undo PASS')
        browser.close()
if __name__=='__main__':
    try:
        main()
    finally:
        server.shutdown()
