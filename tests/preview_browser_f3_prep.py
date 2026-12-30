"""F3 v88: real Chromium check of U2 computed targets and event-owned persistence."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,threading,json
from urllib.parse import quote

ROOT=Path(__file__).resolve().parents[1]
from isolated_views import IsolatedViews
class Quiet(IsolatedViews):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/'
WEEK='2026-11-16'
ID1='manual:'+WEEK
ID2='manual:'+WEEK+'-2'
ID3='manual:'+WEEK+'-3'
INV='pokesleep-strategy-u2-e2-v1:'
PREF='pokesleep-strategy-u3-e3-v1:'
PREP='pokesleep-strategy-u2-e6-prep-v1:'
PLAYER='pokesleep-strategy-e7-player-v1'
BOX='pokesleep-strategy-e7-box-v1'
PINNED=json.loads((ROOT/'f1/f1-b-target-source-v1.json').read_text())
FOODS=['ふといながねぎ','あじわいキノコ','とくせんエッグ','ほっこりポテト','とくせんリンゴ',
 'げきからハーブ','マメミート','モーモーミルク','あまいミツ','ピュアなオイル',
 'あったかジンジャー','あんみんトマト','リラックスカカオ','おいしいシッポ',
 'ワカクサ大豆','ワカクサコーン','めざましコーヒー','ずっしりカボチャ','つやつやアボカド']
def synthetic_roster():
    # Public pinned species profiles only, never the user's 69-row CSV.
    lookup={t['name']:t for t in PINNED['targets']}
    output=[]
    for name in ['リザードン','ゲンガー','エーフィ','サーナイト','カメックス','フシギバナ']:
        t=lookup[name]
        def food(slot):
            for candidate in [t['sourceProfile']['ing1'],t['sourceProfile']['ing2'],
                              t['sourceProfile']['ing3']][:slot]:
                if candidate['name']!='unknown' and candidate['c'+str(slot)]>0:
                    return PINNED['dictionaries']['ingredients'][candidate['name']]
            raise AssertionError('no food slot '+name+' '+str(slot))
        output.append({'pokemon':name,'nickname':'SENTINEL_PRIVATE_NICKNAME',
          'level':60,'skillLevel':3,'ing1':food(1),'ing2':food(2),'ing3':food(3),
          'nature':'てれや','mainSkill':t['sourceProfile']['mainSkillJa'],
          'mint':None,'ribbon':None,'shiny':False,
          'lv10':'きのみの数S','lv25':'おてつだいボーナス',
          'lv50':'おてつだいスピードS','lv70':'リサーチEXPボーナス',
          'lv80':'げんき回復ボーナス'})
    return {'version':1,'source':'pokesleep-tool-header-mapped','items':output}

def records(event_id,categories,unknown_food=False):
    fields={'field':'シアンの砂浜','food':'' if unknown_food else 'all','camp':True,'source':None}
    chosen={'version':1,'weekStart':WEEK,'eventId':event_id,'candidate':None,'editing':None,
      'confirmed':{'weekStart':WEEK,'eventId':event_id,
       'status':'MISSING' if unknown_food else 'CONFIRMED','fields':fields,
       'revision':'f3-v88-'+event_id,'savedAt':'2026-11-13T10:00:00Z',
       'missingFields':['料理カテゴリ'] if unknown_food else []}}
    prep={'version':1,'weekStart':WEEK,'eventId':event_id,
      'prep':{'count':len(categories),'categories':categories},
      'savedAt':'2026-11-13T10:00:00Z'}
    suf=WEEK+':'+quote(event_id,safe="~!*'()-._")
    return {PREF+suf+':conditions':chosen,PREP+suf:prep}
def url(event_id):
    return BASE+'app/U2_Prep_Local_Ingredients_20261109_v50_E7.html?eventStart='+WEEK+\
       '&eventId='+quote(event_id,safe='')+'&previewNow=2026-11-15T10:00'
def check_goals(page):
    chips=page.locator('#inventory-panel .target-chip').count()
    targets=page.locator('#goal-panel .food.needed').count()
    assert targets==chips and targets>0,(chips,targets)
    values=page.locator('#goal-panel .food.needed .goal-value b').all_text_contents()
    n=sum(map(int,values))
    assert n>0
    assert page.locator('#goal-panel .row.total strong').inner_text()==f'{n:,}個',(n,values)
    assert page.locator('#f3-prep-status').get_attribute('data-state')=='ready'
    assert page.locator('#f3-prep-breakdown').count()==0
    return n
def initialization_cases(browser):
    # Run only the real initialization gate for artificial catalogue sizes.
    # The full page below covers all rendering and persistence behavior.
    script=(ROOT/'app/e7-f3-prep-goals-v88.js').read_text(encoding='utf8')
    gate,sep,_=script.partition("const status=document.createElement('p')")
    assert sep
    page=browser.new_page()
    page.goto(BASE+'app/e7-select.css')
    for n,g,s,ready in [(None,20,20,False),(0,20,20,False),(20,19,20,False),
                        (20,20,19,False),(20,19,19,False),(20,21,20,False),
                        (20,20,21,False),(20,20,20,True),(21,21,21,True)]:
        page.evaluate("""([n,g,s])=>{
          window.PokeF3StockpileV120=n===null?null:{FOODS:Array(n)};
          window.PokeF3PrepPrefsV120=window.PokeE7InventoryScope=window.PokeE7E1={};
          window.PokeRecipes=[];window.ready=false;
          const grid=count=>'<div class="food"></div>'.repeat(count);
          document.body.innerHTML='<div id="goal-panel"><div class="card"><div class="goal-grid">'+
           grid(g)+'</div><div class="row total"><strong></strong></div></div></div>'+
           '<div id="inventory-panel"><div class="actual-grid">'+grid(s)+'</div></div>';
        }""",[n,g,s])
        page.add_script_tag(content=gate+'window.ready=true;})();')
        assert page.evaluate('window.ready') is ready,(n,g,s)
        assert page.evaluate('localStorage.length')==0
    page.close()

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        initialization_cases(browser)
        ctx=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        page=ctx.new_page()
        failures=[]
        model_requests=[]
        page.on('pageerror',lambda e:failures.append(str(e)))
        page.on('request',lambda req:model_requests.append(req.url)
           if '/f1/f1-b-target-source-v1.json' in req.url else None)
        page.goto(url(ID1),wait_until='domcontentloaded')
        assert '備蓄する料理カテゴリ' in page.locator('#f3-prep-status').inner_text()
        data={**records(ID1,['curry','salad','dessert']),
              **records(ID2,['dessert']),
              **records(ID3,['curry','salad','dessert'],True),
              PLAYER:{'version':1,'pot':57,'bag':600,'bonuses':{}},
              BOX:synthetic_roster()}
        page.evaluate("""entries=>{
          for(const [key,value] of Object.entries(entries))localStorage.setItem(key,JSON.stringify(value));
        }""",data)
        before_model_requests=len(model_requests)
        before=page.evaluate("""()=>Object.fromEntries(
          Object.keys(localStorage).filter(k=>k.startsWith('pokesleep-strategy-'))
            .map(k=>[k,localStorage.getItem(k)]))""")
        page.reload(wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        # v121: keep the first food card at its approved position.
        assert page.locator('#goal-panel>.card:first-child .goal-grid').count()==1
        assert not page.locator('#f3-v120-controls').is_visible()
        assert page.locator('#prep-save').inner_text()=='料理・食数を変更'
        assert '備蓄後の空き' in page.locator('#prep-v121-summary').inner_text()
        assert 'カレー' in page.locator('#prep-v121-summary').inner_text()
        food_anchor=page.locator('#goal-panel .goal-grid .food').first.evaluate(
            '(e)=>e.getBoundingClientRect().top+window.scrollY')
        a=check_goals(page)
        page.locator('#prep-save').click()
        assert page.locator('#f3-v120-controls').is_visible()
        assert page.locator('#f3-v120-controls .prep-v121-row').count()==3
        for row in page.locator('#f3-v120-controls .prep-v121-row').all():
            assert row.locator('select').count()==2
            assert row.locator('select').nth(0).locator('option').count()<=5
            assert row.locator('select').nth(1).locator('option').count()<=22
        assert '未保存プレビュー' in page.locator('#prep-v121-summary').inner_text()
        row=page.locator('#f3-v120-controls .prep-v121-row').first
        recipe,meals=row.get_by_role('combobox').all()
        assert '自動（' in meals.inner_text()
        # v162: the shared listbox must remain fully reachable, including
        # the final item at a short viewport and across a row rebuild.
        page.set_viewport_size({'width':320,'height':480})
        for control in [recipe,meals]:
            control.click()
            check=control.evaluate("""button=>{
              const m=button.parentElement.querySelector('.custom-menu'),r=m.getBoundingClientRect(),bad=[];
              for(const e of m.children){
                const a=e.getBoundingClientRect();
                m.scrollTop+=a.top+a.height/2-(r.top+m.clientHeight/2);
                const b=e.getBoundingClientRect(),y=Math.max(r.top+2,Math.min(r.bottom-2,b.top+b.height/2));
                if(!e.contains(document.elementFromPoint(b.left+b.width/2,y)))bad.push(e.textContent);
              }
              return {bad,top:r.top,bottom:r.bottom,view:innerHeight};
            }""")
            assert not check['bad'] and check['top']>=0 and check['bottom']<=check['view']+1,check
            control.press('Escape')
        page.set_viewport_size({'width':393,'height':852})
        recipe.click()
        option=row.get_by_role('option').nth(1)
        choice=option.inner_text()
        option.click()
        assert recipe.inner_text()==choice
        meals.press('Enter')
        meals.press('ArrowDown')
        meals.press('Enter')
        assert meals.inner_text()=='1食'
        after_anchor=page.locator('#goal-panel .goal-grid .food').first.evaluate(
            '(e)=>e.getBoundingClientRect().top+window.scrollY')
        assert abs(food_anchor-after_anchor)<1,(food_anchor,after_anchor)
        page.locator('#prep-v121-cancel').click()
        assert not page.locator('#f3-v120-controls').is_visible()
        assert page.locator('#prep-save').inner_text()=='料理・食数を変更'
        check_goals(page)
        assert a<=600,(a,600)
        # No expensive real-box scan / F1 JSON request just by opening U2.
        assert len(model_requests)==before_model_requests,'Collapsed reference fetched source unnecessarily'
        assert page.locator('#f3-b-production-content').text_content()==''
        page.locator('#f3-b-production>summary').click()
        picks=page.locator('#f3-b-production-content .ingredient-picks')
        picks.first.wait_for()
        assert picks.count()==page.locator('#goal-panel .food.needed').count()
        assert len(model_requests)>before_model_requests
        assert 'Lv.60' in page.locator('#f3-b-production-content').inner_text()
        page.locator('#f3-b-production>summary').click()
        assert not picks.first.is_visible()
        after=page.evaluate("""()=>Object.fromEntries(
          Object.keys(localStorage).filter(k=>k.startsWith('pokesleep-strategy-'))
            .map(k=>[k,localStorage.getItem(k)]))""")
        assert before==after,'F3 read-only load changed saved event data'

        # M4 v133: the real bug. A 3-category F3 hedge must survive the
        # single-category cooking confirmation WITHOUT rewriting saved prep.
        cond=PREF+WEEK+':'+quote(ID1,safe="~!*'()-._")+':conditions'
        prep_key=PREP+WEEK+':'+quote(ID1,safe="~!*'()-._")
        saved_prep=page.evaluate('key=>localStorage.getItem(key)',prep_key)
        page.evaluate("""key=>{
          const x=JSON.parse(localStorage.getItem(key));
          x.confirmed.fields.food='curry';
          localStorage.setItem(key,JSON.stringify(x));
        }""",cond)
        page.reload(wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        check_goals(page)
        dishes=page.locator('#prep-v121-summary').inner_text()
        assert all(x in dishes for x in ['カレー','サラダ','デザート']),dishes
        assert page.evaluate('key=>localStorage.getItem(key)',prep_key)==saved_prep
        page.evaluate("""key=>{
          const x=JSON.parse(localStorage.getItem(key));
          x.confirmed.fields.food='all';
          localStorage.setItem(key,JSON.stringify(x));
        }""",cond)
        page.reload(wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        assert before==page.evaluate("""()=>Object.fromEntries(
          Object.keys(localStorage).filter(k=>k.startsWith('pokesleep-strategy-'))
            .map(k=>[k,localStorage.getItem(k)]))"""),'F3 projection changed saved records'

        # Draft changes update food targets without saving any storage key.
        page.locator('#prep-save').click()
        page.locator('[data-stock-count="1"]').click()
        page.locator('[data-stock-type="curry"]').click()
        page.wait_for_function("""()=>document.querySelector('#f3-prep-status')?.
          textContent.startsWith('未保存の目標プレビュー')""")
        assert 'サラダ' not in page.locator('#prep-v121-summary').inner_text()
        assert before==page.evaluate("""()=>Object.fromEntries(
          Object.keys(localStorage).filter(k=>k.startsWith('pokesleep-strategy-'))
            .map(k=>[k,localStorage.getItem(k)]))""")
        page.locator('#prep-v121-cancel').click()
        page.wait_for_function("""()=>document.querySelector('#f3-prep-status')?.
          textContent===''""")
        assert 'サラダ' in page.locator('#prep-v121-summary').inner_text()
        assert before==page.evaluate("""()=>Object.fromEntries(
          Object.keys(localStorage).filter(k=>k.startsWith('pokesleep-strategy-'))
            .map(k=>[k,localStorage.getItem(k)]))""")
        page.locator('#prep-save').click()
        page.locator('[data-stock-count="1"]').click()
        page.locator('[data-stock-type="curry"]').click()
        page.locator('#prep-save').click()
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        assert page.locator('#prep-save').inner_text()=='料理・食数を変更'
        text=page.locator('#prep-v121-summary').inner_text()
        assert 'カレー' in text and 'サラダ' not in text and 'デザート' not in text,text
        check_goals(page)
        assert json.loads(page.evaluate("""key=>localStorage.getItem(key)""",
                   PREP+WEEK+':'+quote(ID1,safe="~!*'()-._")))['prep']['categories']==['curry']

        # Actual inventory is saved only by U2; cannot be read as another event.
        page.locator('#btn-inventory').click()
        apple=page.locator('input[data-key="apple"]')
        apple.fill('25')
        page.locator('#save-inventory').click()
        page.reload(wait_until='domcontentloaded')
        page.locator('#btn-inventory').click()
        assert page.locator('input[data-key="apple"]').input_value()=='25'
        page.locator('#btn-goal').click()
        check_goals(page)
        assert page.evaluate("""key=>localStorage.getItem(key)""",
          INV+WEEK+':'+quote(ID2,safe="~!*'()-._")+':timeline') is None

        # The strategy tab must recognize a saved twentieth food after reload.
        page.locator('#btn-inventory').click()
        page.locator('input[data-key="nuts"]').fill('7')
        page.locator('#save-inventory').click()
        page.evaluate("([k,id,w])=>localStorage.setItem(k,JSON.stringify({id,weekStart:w}))",
                      [PREF+'selected',ID1,WEEK])
        page.goto(BASE+'app/U3_Strategy_UI_20261109_v50_E7.html?eventStart='+WEEK,
                  wait_until='domcontentloaded')
        assert page.locator('#stock-gate').count()==0
        assert page.evaluate("""([w,id])=>PokeE7InventoryScope.read(localStorage,w,id)
          .currentInventory.values['ひとくちナッツ']""",[WEEK,ID1])==7

        # A legacy record without this event as its owner cannot initialize its stock.
        legacy='pokesleep-strategy-u2-v3:'+WEEK+':inventory'
        old_current='pokesleep-strategy-u2-v2:'+WEEK+':current'
        values=dict.fromkeys(FOODS,0)
        values['とくせんリンゴ']=91
        old_stock={'weekStart':WEEK,'savedAt':'2026-11-15T00:00:00Z','values':values}
        page.evaluate("rows=>rows.forEach(([k,v])=>localStorage.setItem(k,JSON.stringify(v)))",
                      [[legacy,{**old_stock,'version':3,'source':'inventory','eventId':ID1}],
                       [old_current,{**old_stock,'version':2,'source':'current'}]])

        # Same-week separate event: its own prep and zero stock, not A's inventory.
        page.goto(url(ID2),wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        result=page.locator('#prep-v121-summary').inner_text()
        assert 'デザート' in result and 'カレー' not in result,result
        check_goals(page)
        page.locator('#btn-inventory').click()
        assert page.locator('input[data-key="apple"]').input_value()=='0'

        # Preparation may proceed on a saved MISSING recipe week; only
        # adoption/reproposal (not F3 preparation) requires full confirmation.
        page.goto(url(ID3),wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        assert '料理未確定' in page.locator('#f3-prep-status').inner_text()
        check_goals(page)
        assert page.evaluate("""key=>JSON.parse(localStorage.getItem(key)).confirmed.status""",
          PREF+WEEK+':'+quote(ID3,safe="~!*'()-._")+':conditions')=='MISSING'

        # Missing bag size is a block, not made-up 600 capacity.
        page.evaluate("""key=>{
          const v=JSON.parse(localStorage.getItem(key));v.bag=null;
          localStorage.setItem(key,JSON.stringify(v));
        }""",PLAYER)
        page.reload(wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="blocked"]').wait_for(timeout=15000)
        assert 'バッグ容量' in page.locator('#f3-prep-status').inner_text()
        assert page.locator('#goal-panel .food.needed').count()==0
        assert not page.locator('#f3-prep-breakdown').is_visible()

        # M4 v135: actual 3 chosen dishes shown in the Android screenshots.
        # A single-category week needs max(ingredient demand), not 3 dishes
        # consumed together: mushroom=31 (not 58), corn=28 (not 46).
        special='manual:'+WEEK+'-4'
        suffix=WEEK+':'+quote(special,safe="~!*'()-._")
        fixture=records(special,['curry','salad','dessert'])
        fixture[PREF+suffix+':conditions']['confirmed']['fields']['food']='curry'
        fixture[PREF+suffix+':conditions']['confirmed']['fields']['camp']=False
        fixture[PLAYER]={'version':1,'pot':81,'bag':800,'bonuses':{}}
        fixture['pokesleep-strategy-f3-v120:prep:'+suffix]={
          'kind':'F3_STOCKPILE_PREF_V120','version':1,
          'weekStart':WEEK,'eventId':special,
          'categories':['curry','salad','dessert'],
          'selectedRecipes':{'curry':'curry_25','salad':'salad_51','dessert':'dessert_78'},
          'targetMeals':{'curry':1,'salad':1,'dessert':1},
          'allocatedMeals':{'curry':1,'salad':1,'dessert':1},
          'savedAt':'2026-11-20T00:00:00Z'
        }
        page.evaluate("""entries=>{
          for(const [key,value] of Object.entries(entries))
            localStorage.setItem(key,JSON.stringify(value));
        }""",fixture)
        prep_key='pokesleep-strategy-f3-v120:prep:'+suffix
        before_prep=page.evaluate('key=>localStorage.getItem(key)',prep_key)
        page.goto(url(special),wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        assert page.locator('#goal-panel .row.total strong').inner_text()=='277個'
        check_goals(page)
        names=page.locator('#prep-v121-summary').inner_text()
        assert all(s in names for s in
          ['とびはねるカレーうどん','ごろごろねっとうサラダ','みつあつめチョコワッフル']),names
        assert page.evaluate('key=>localStorage.getItem(key)',prep_key)==before_prep
        assert page.locator('#prep-v121-summary .prep-v121-capacity strong').inner_text()=='523 / 800個'
        # v156: actual full bag, including an unrelated ingredient, must not
        # block editing/saving or reduce the goal. Use the REAL inventory UI.
        page.locator('#btn-inventory').click()
        page.locator('input[data-key="apple"]').fill('800')
        page.locator('#save-inventory').click()
        stock_key=INV+suffix+':timeline'
        saved_stock=page.evaluate('k=>localStorage.getItem(k)',stock_key)
        assert saved_stock and json.loads(saved_stock)['currentInventory']['values']['とくせんリンゴ']==800
        page.locator('#btn-goal').click()
        page.reload(wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached')
        assert check_goals(page)==277
        assert page.locator('#prep-v121-summary .prep-v121-capacity strong').inner_text()=='523 / 800個'
        page.locator('#prep-save').click()
        assert page.locator('#prep-meal-curry option[value="2"]').count()==1
        page.locator('#prep-save').click()
        assert page.locator('#prep-save').inner_text()=='料理・食数を変更'
        assert check_goals(page)==277
        assert page.evaluate('k=>localStorage.getItem(k)',stock_key)==saved_stock
        # Saved auto allocations remain authoritative until the user edits them.
        page.evaluate("""k=>{
          const v=JSON.parse(localStorage.getItem(k));
          v.targetMeals={curry:'auto',salad:'auto',dessert:'auto'};
          localStorage.setItem(k,JSON.stringify(v));
        }""",prep_key)
        page.reload(wait_until='domcontentloaded')
        assert check_goals(page)==277
        assert page.locator('#prep-v121-summary .prep-v121-capacity strong').inner_text()=='523 / 800個'
        page.locator('#prep-save').click()
        assert check_goals(page)==554
        assert page.locator('#prep-v121-summary .prep-v121-capacity strong').inner_text()=='246 / 800個'
        page.locator('#prep-v121-cancel').click()
        assert check_goals(page)==277
        assert page.evaluate('k=>localStorage.getItem(k)',stock_key)==saved_stock
        # First-time proposal with the same full saved bag and no preferences.
        legacy_pref=PREP+suffix
        saved_legacy=page.evaluate('k=>localStorage.getItem(k)',legacy_pref)
        page.evaluate('keys=>keys.forEach(k=>localStorage.removeItem(k))',[prep_key,legacy_pref])
        page.reload(wait_until='domcontentloaded')
        page.locator('[data-stock-count="1"]').click()
        page.locator('[data-stock-type="curry"]').click()
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached')
        n=check_goals(page)
        assert page.locator('#prep-v121-summary .prep-v121-capacity strong').inner_text()==f'{800-n:,} / 800個'
        page.locator('#prep-save').click()
        assert page.locator('#prep-save').inner_text()=='料理・食数を変更'
        assert page.evaluate('k=>localStorage.getItem(k)',stock_key)==saved_stock
        # Restore the exact original preference before the existing all-meals test.
        page.evaluate('rows=>rows.forEach(([k,v])=>localStorage.setItem(k,v))',[[prep_key,before_prep],[legacy_pref,saved_legacy]])
        page.reload(wait_until='domcontentloaded')
        assert check_goals(page)==277
        # When all cuisine types can actually be cooked, we must not
        # silently treat three simultaneously planned dishes as exclusive.
        page.evaluate("""key=>{
          const v=JSON.parse(localStorage.getItem(key));
          v.confirmed.fields.food='all';
          localStorage.setItem(key,JSON.stringify(v));
        }""",PREF+suffix+':conditions')
        page.reload(wait_until='domcontentloaded')
        page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=15000)
        assert page.locator('#goal-panel .row.total strong').inner_text()=='322個'
        assert page.evaluate('key=>localStorage.getItem(key)',prep_key)==before_prep
        page.locator('#btn-inventory').click()
        stock=page.locator('#inventory-panel [data-key]')
        stock.nth(1).fill('75')
        panel=page.locator('#stock-images')
        assert not panel.evaluate('(p)=>p.open')
        assert panel.locator('summary').inner_text()=='スクリーンショットから一括入力'
        panel.locator('summary').click()
        assert panel.locator('input[type=file][multiple]').count()==1
        before=stock.evaluate_all('items=>items.map(i=>i.value)')
        page.locator('#stock-files').set_input_files(dict(name='bad.png',mimeType='image/png',buffer=b'invalid'))
        page.locator('#stock-status').filter(has_text='手入力').wait_for(timeout=15000)
        assert before==stock.evaluate_all('items=>items.map(i=>i.value)')
        # Delay synthetic worker responses to check cancellation, retries and stale edits.
        page.evaluate("""()=>{
          window.jobs=[];
          window.Worker=class {
            postMessage(){jobs.push(this)}
            terminate(){this.stopped=true}
          };
          window.reply=i=>jobs[i].onmessage({data:{protocol:2,results:[
            {cards:[{id:'egg',state:'normal',count:7}],bag:{total:7,capacity:50}}
          ]}});
        }""")
        def select():
            page.locator('#stock-files').set_input_files(dict(name='test.png',mimeType='image/png',buffer=b'test'))
        select()
        page.locator('#stock-cancel').click()
        page.evaluate('reply(0)')
        assert before==stock.evaluate_all('items=>items.map(i=>i.value)')
        select()
        stock.nth(1).fill('83')
        page.evaluate('reply(1)')
        assert stock.nth(1).input_value()=='83'
        select()
        select()
        page.evaluate('reply(2)')
        assert stock.nth(1).input_value()=='83'
        page.evaluate('reply(3)')
        assert stock.evaluate_all('items=>items.map(i=>+i.value)')==[0,0,7]+[0]*17
        assert not panel.evaluate('p=>p.open')
        assert page.evaluate('k=>localStorage.getItem(k)',stock_key)==saved_stock
        assert not failures,failures
        # N08: use the same apple collectors on a normal field and both EX fields.
        # Capture the actual F1 scores used by the open recommendation panel.
        box=synthetic_roster()
        lookup={t['name']:t['sourceProfile'] for t in PINNED['targets']}
        box['items']=[]
        for i,level in enumerate([50,50,40,42,30]):
            name=['ライチュウ','サーナイト'][i%2]
            box['items'].append(dict(synthetic_roster()['items'][0],pokemon=name,nickname=f'P{i}',
                level=level,mainSkill=lookup[name]['mainSkillJa'],mint=False,ribbon=0,
                ing1='とくせんリンゴ',ing2='とくせんリンゴ',ing3='とくせんリンゴ',
                lv10='最大所持数アップS',lv25='最大所持数アップM',lv50='最大所持数アップL',
                lv70='睡眠EXPボーナス',lv80='リサーチEXPボーナス'))
        for field,types,fx in [('シアンの砂浜',None,None),('シアンの砂浜',None,{'ingredient':1}),
                               ('シアンの砂浜',None,{'skillTrigger':1.5}),
                               ('ワカクサ本島EX',['electric','psychic','fairy'],None),
                               ('シアンの砂浜EX',['water','psychic','grass'],None)]:
            owner='pokesleep-tool:synthetic:'+WEEK if fx else ID1
            sample=records(owner,['curry'])
            key=next(k for k in sample if k.endswith(':conditions'))
            fields=sample[key]['confirmed']['fields']
            fields.update(field=field,food='curry')
            if fx:
                fields['source']=dict(id=owner,start=WEEK,upstreamRevision='synthetic',
                                      verifiedTarget={'type':['psychic']},verifiedEffects=fx)
            if types:
                sample[key.removesuffix('conditions')+'plan']=dict(version=1,weekStart=WEEK,eventId=ID1,
                    eventInfo=dict(fields,start=WEEK,berrySetup=dict(types=types,exEffect='ingredient')))
            sample.update({BOX:box,PLAYER:dict(data[PLAYER],pot=7)})
            if fx:
                # A separate preparation-week bonus must not affect the collectors either.
                prior='2026-11-09'
                prior_id='pokesleep-tool:synthetic:'+prior
                prior_fields=dict(fields,source=dict(fields['source'],start=prior,id=prior_id))
                sample[PREF+prior+':'+quote(prior_id,safe='')+':conditions']=dict(
                    version=1,weekStart=prior,eventId=prior_id,candidate=None,editing=None,
                    confirmed=dict(sample[key]['confirmed'],weekStart=prior,eventId=prior_id,fields=prior_fields))
            sample['pokesleep-strategy-f3-v120:prep:'+WEEK+':'+quote(owner,safe='')]=dict(
                kind='F3_STOCKPILE_PREF_V120',version=1,weekStart=WEEK,eventId=owner,
                categories=['curry'],selectedRecipes={'curry':'apple_curry'},
                targetMeals={'curry':1},allocatedMeals={'curry':1},savedAt='2026-11-13T10:00:00Z')
            page.evaluate('''entries=>{
              localStorage.clear();
              for(const [k,v] of Object.entries(entries))localStorage.setItem(k,JSON.stringify(v));
            }''',sample)
            page.goto(url(owner))
            page.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached',timeout=5000)
            page.evaluate('''()=>{
              const rates=window.PokeF1BaseRates;
              window.scores=[];
              window.PokeF1BaseRates={...rates,evaluate(...args){
                const r=rates.evaluate(...args);
                scores.push(r.ingredientCountsPerHelp.apple/r.referenceHelpSeconds);
                return r;
              }};
            }''')
            page.locator('#f3-b-production>summary').click()
            apple=page.locator('.ingredient-picks[data-ingredient=apple] span')
            apple.wait_for(timeout=5000)
            assert apple.inner_text()=='P0 Lv.50 ／ P2 Lv.40 ／ P4 Lv.30',apple.inner_text()
            scores=page.evaluate('scores')
            assert len(scores)==5 and all(x>0 for x in scores),scores
            if not types and not fx:
                baseline=scores
            assert scores==baseline
            assert check_goals(page)==7
        assert not failures,failures
        ctx.close()
        browser.close()
finally:
    server.shutdown()
