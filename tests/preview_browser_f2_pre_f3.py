"""F2 pre-F3 independent Chromium: pinned fetch, explicit saved condition update, LKG offline."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools, io, json, mimetypes, threading, subprocess, zipfile
from urllib.parse import quote, urlsplit

ROOT=Path(__file__).resolve().parents[1]
from isolated_views import IsolatedViews
class Quiet(IsolatedViews):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/'
STATE={'sha':'a'*40,'rename':False,'offline':False}
KEY='pokesleep-strategy-f2-upstream-catalog-v1'
WEEK='2026-11-16'
EVENT_ID='pokesleep-tool:bountiful banquet week vol1:'+WEEK
CONDITION='pokesleep-strategy-u3-e3-v1:'+WEEK+':'+EVENT_ID.replace(' ','%20').replace(':','%3A')+':conditions'
POINTER='pokesleep-strategy-u3-e3-v1:selected'

def remote(route):
    if STATE['offline']:
        route.fulfill(status=503,body='offline',
                      headers={'access-control-allow-origin':'*'})
        return
    url=route.request.url
    if url.endswith('/commits/main'):
        payload={'sha':STATE['sha']}
    elif url.endswith('/src/data/event.json'):
        payload={'bonus':[
          {'name':'bountiful banquet week vol1','start':'2026-11-16T04:00:00',
           'end':'2026-11-23T04:00:00','target':{'specialty':'Ingredients'},
           'effects':{'extraIng':'nuts','ingredient':1,'carryLimitAdd':10}},
          {'name':'dream shard week 3','start':'2026-11-23T04:00:00',
           'end':'2026-11-30T04:00:00','target':{},
           'effects':{'skillTrigger':1.25,'dreamShard':1.5}}
        ],'drowsy':[{'name':'GSD','day':'2026-11-23','bonus':1.5}]}
    elif url.endswith('/src/i18n/ja/events.json'):
        payload={'events':{
          'bountiful banquet week vol1':'ごちそうウィーク・更新版' if STATE['rename']
            else 'なんでもペロリ！ごちそうウィーク vol.1',
          'dream shard week 3':'ゆめのかけらGETウィーク vol.3'}}
    else:
        raise AssertionError('Unexpected upstream URL '+url)
    route.fulfill(status=200,content_type='application/json',
                  body=json.dumps(payload,ensure_ascii=False),
                  headers={'access-control-allow-origin':'*'})

def selection(page,event_id):
    page.locator('#event-source-select').evaluate(
      """(el,value)=>{
        el.value=value;
        el.dispatchEvent(new Event('change',{bubbles:true}));
      }""",event_id)

def record(page):
    return page.evaluate("""key=>{
        const raw=localStorage.getItem(key);
        return raw?JSON.parse(raw):null;
    }""",CONDITION)

def stored_catalog(page):
    return page.evaluate("""key=>JSON.parse(localStorage.getItem(key)||'null')""",KEY)

def wait_conditions(page,key,*,food=None,revision=None):
    page.wait_for_function('''([key,food,revision])=>{
      const c=JSON.parse(localStorage.getItem(key))?.confirmed;
      return c&&(!food||c.fields.food===food)&&(!revision||c.fields.source?.upstreamRevision===revision);
    }''',arg=[key,food,revision])

def set_value(page,sel,value):
    page.locator(sel).evaluate(
      """(el,value)=>{
        el.value=value;
        el.dispatchEvent(new Event('change',{bubbles:true}));
      }""",value)

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        context=browser.new_context(viewport={'width':393,'height':852},
                                    timezone_id='Asia/Tokyo')
        context.route('https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main',remote)
        context.route('https://raw.githubusercontent.com/nitoyon/pokesleep-tool/**',remote)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(BASE+'app/U3_Strategy_UI_20261109_v50_E7.html?previewNow=2026-11-14T12:00',
                  wait_until='domcontentloaded')
        page.wait_for_function("""key=>{
          try{return JSON.parse(localStorage.getItem(key)||'null')?.revision==='a'.repeat(40)}
          catch(e){return false}
        }""",arg=KEY,timeout=20000)
        assert page.locator('#event-source-select option').count()>=3
        assert record(page) is None and page.evaluate(
          """key=>localStorage.getItem(key)""",POINTER) is None
        selection(page,EVENT_ID)
        set_value(page,'#event-field','シアンの砂浜')
        assert page.locator('#event-food').input_value()=='all'
        assert page.locator('#event-save').is_visible(),'Explicit Save must be offered'
        assert record(page) is None,'Picking a candidate must not write conditions'
        page.locator('#event-save').click()
        wait_conditions(page,CONDITION,revision='a'*40)
        chosen=record(page)
        assert chosen and chosen['confirmed']['status']=='CONFIRMED'
        saved_source=chosen['confirmed']['fields']['source']
        assert saved_source['upstreamRevision']=='a'*40
        assert saved_source['verifiedEffects']['ingredient']==1
        assert page.evaluate("""key=>JSON.parse(localStorage.getItem(key)).id""",
                            POINTER)==EVENT_ID
        initial_json=page.evaluate("""key=>localStorage.getItem(key)""",CONDITION)

        STATE['sha']='b'*40
        STATE['rename']=True
        page.reload(wait_until='domcontentloaded')
        page.wait_for_function("""key=>{
          try{return JSON.parse(localStorage.getItem(key)||'null')?.revision==='b'.repeat(40)}
          catch(e){return false}
        }""",arg=KEY,timeout=20000)
        assert page.evaluate("""key=>localStorage.getItem(key)""",CONDITION)==initial_json,\
          'Upstream refresh silently replaced confirmed event fields'
        page.locator('#event-details').evaluate('(el)=>el.open=true')
        page.locator('#f2-update-source').wait_for(state='visible',timeout=15000)
        assert page.locator('#e7-event-delete').is_visible() is True
        page.locator('#f2-update-source').click()
        assert page.locator('#event-save').is_visible()
        assert page.evaluate("""key=>localStorage.getItem(key)""",CONDITION)==initial_json,\
          'Clicking updated metadata must still require explicit Save'
        page.locator('#event-save').click()
        wait_conditions(page,CONDITION,revision='b'*40)
        updated=record(page)
        assert updated['confirmed']['fields']['source']['name']=='ごちそうウィーク・更新版'
        assert updated['confirmed']['fields']['source']['upstreamRevision']=='b'*40
        assert updated['confirmed']['fields']['source']['verifiedEffects']['ingredient']==1

        # Maintenance 12-I: save a separate manual event on the same week.
        page.locator('#event-details').evaluate('(el)=>el.open=true')
        selection(page,'')
        set_value(page,'#event-field','トープ洞窟')
        set_value(page,'#event-food','dessert')
        page.locator('#event-camp').click()
        page.locator('#event-save').click()
        manual='manual:'+WEEK
        manual_key='pokesleep-strategy-u3-e3-v1:'+WEEK+':'+quote(manual,safe='')+':conditions'
        wait_conditions(page,manual_key,food='dessert')
        saved_auto=page.evaluate('k=>localStorage.getItem(k)',CONDITION)
        saved_manual=page.evaluate('k=>localStorage.getItem(k)',manual_key)
        assert json.loads(saved_manual)['confirmed']['fields']['field']=='トープ洞窟'
        assert json.loads(saved_manual)['confirmed']['fields']['camp'] is False

        # Use v187 for all local dependencies. Never fall through to current JS.
        revision='bca979532c4ac172f9768039412bfea0639a4a90'
        archive=zipfile.ZipFile(io.BytesIO(subprocess.check_output([
            'git','archive','--format=zip',revision,'app','src','f1','f3','f4','f5'],cwd=ROOT)))
        def historical(route):
            path=urlsplit(route.request.url).path.lstrip('/')
            if path not in archive.NameToInfo:
                return route.fulfill(status=404)
            mime=mimetypes.guess_type(path)[0] or 'application/octet-stream'
            if path.endswith('.js'):
                mime='application/javascript'
            route.fulfill(content_type=mime,body=archive.read(path))
        old_context=browser.new_context(timezone_id='Asia/Tokyo',viewport={'width':393,'height':852})
        old_context.route('https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main',remote)
        old_context.route('https://raw.githubusercontent.com/nitoyon/pokesleep-tool/**',remote)
        old_context.route(BASE+'**',historical)
        old_page=old_context.new_page()
        old_page.add_init_script('Object.entries('+json.dumps(page.evaluate(
            '()=>Object.fromEntries(Object.entries(localStorage))'),ensure_ascii=False)+
            ').forEach(([k,v])=>localStorage.setItem(k,v))')
        old_page.goto(BASE+'app/U3_Strategy_UI_20261109_v50_E7.html?previewNow=2026-11-14T12:00')
        old_page.locator('#event-details').evaluate('(el)=>el.open=true')
        old_page.wait_for_function('id=>[...document.querySelector("#event-source-select").options].some(o=>o.value===id)',arg=EVENT_ID)
        selection(old_page,EVENT_ID)
        assert old_page.locator('#event-save').is_visible()
        old_page.locator('#event-save').click()
        assert record(old_page)['confirmed']['fields']['field']=='トープ洞窟'
        assert record(old_page)['confirmed']['revision']!=json.loads(saved_auto)['confirmed']['revision']
        old_context.close()
        archive.close()

        def wait_owner(owner,field):
            page.wait_for_function("""args=>{
              const p=JSON.parse(localStorage.getItem(args[0])||'null');
              return p?.id===args[1]&&new URL(location.href).searchParams.get('eventId')===args[1]&&
               document.querySelector('#event-field')?.value===args[2]&&document.readyState!=='loading';
            }""",arg=[POINTER,owner,field],timeout=20000)
            page.locator('#event-details').evaluate('(el)=>el.open=true')
            assert page.locator('#event-save').is_hidden()

        # Dirty selector cancellation preserves the old manual form and both ledgers.
        set_value(page,'#event-food','salad')
        selection(page,EVENT_ID)
        page.locator('#e7-feedback-dialog').wait_for(state='visible')
        page.locator('#e7-feedback-cancel').click()
        assert page.locator('#event-source-select').input_value()==''
        assert page.locator('#event-food').input_value()=='salad'
        assert page.locator('#event-save').is_visible()
        assert page.evaluate('k=>localStorage.getItem(k)',manual_key)==saved_manual
        selection(page,EVENT_ID)
        page.locator('#e7-feedback-ok').click()
        wait_owner(EVENT_ID,'シアンの砂浜')
        assert page.locator('#event-food').input_value()=='all'
        assert page.locator('#event-camp').get_attribute('aria-checked')=='true'
        assert page.evaluate('k=>localStorage.getItem(k)',CONDITION)==saved_auto

        # Manual selection at the same date recalls a different owner.
        selection(page,'')
        wait_owner(manual,'トープ洞窟')
        assert page.locator('#event-food').input_value()=='dessert'
        assert page.evaluate('k=>localStorage.getItem(k)',manual_key)==saved_manual

        # New manual week remains a draft, and a date change back recalls
        # the saved manual event before any save (cancel preserves old input).
        other_week='2026-11-23'
        set_value(page,'#event-start',other_week)
        set_value(page,'#event-field','ラピスラズリ湖畔')
        set_value(page,'#event-food','curry')
        page.locator('#event-save').click()
        other='manual:'+other_week
        wait_owner(other,'ラピスラズリ湖畔')
        set_value(page,'#event-food','salad')
        set_value(page,'#event-start',WEEK)
        page.locator('#e7-feedback-dialog').wait_for(state='visible')
        page.locator('#e7-feedback-cancel').click()
        assert page.locator('#event-start').input_value()==other_week
        assert page.locator('#event-food').input_value()=='salad'
        set_value(page,'#event-start',WEEK)
        page.locator('#e7-feedback-ok').click()
        wait_owner(manual,'トープ洞窟')
        assert page.evaluate('k=>localStorage.getItem(k)',manual_key)==saved_manual
        selection(page,EVENT_ID)
        wait_owner(EVENT_ID,'シアンの砂浜')
        assert page.evaluate('k=>localStorage.getItem(k)',CONDITION)==saved_auto
        print('Maintenance 12-I: reproduced v187 overwrite; auto/manual recall, same-week owners, dirty cancel, exact condition bytes PASS')

        STATE['offline']=True
        page.reload(wait_until='domcontentloaded')
        page.wait_for_function("""()=>document.querySelector('#event-source-select option')
          &&document.querySelector('#event-source-select').options.length>=3""",timeout=15000)
        assert stored_catalog(page)['revision']=='b'*40,'LKG lost after offline load'
        assert record(page)['confirmed']['fields']['source']['name']=='ごちそうウィーク・更新版'
        assert page.locator('#event-source-select').input_value()==EVENT_ID
        assert page.locator('#f2-update-source').is_hidden()
        assert not errors,errors

        # A cold public-catalog failure must still offer the bundled confirmed Holiday.
        holiday_context=browser.new_context(viewport={'width':320,'height':800},timezone_id='Asia/Tokyo')
        holiday_context.route('https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main',remote)
        holiday_context.route('https://raw.githubusercontent.com/nitoyon/pokesleep-tool/**',remote)
        holiday=holiday_context.new_page()
        holiday.on('pageerror',lambda error: errors.append(str(error)))
        url=BASE+'app/U3_Strategy_UI_20261109_v50_E7.html?previewNow=2026-12-12T12:00'
        holiday.goto(url,wait_until='domcontentloaded')
        owner='pokesleep-tool:holiday 2026:2026-12-21'
        base='pokesleep-strategy-u3-e3-v1:2026-12-21:'+quote(owner,safe='')+':'
        holiday.locator('#event-details').evaluate('(el)=>el.open=true')
        selection(holiday,owner)
        assert holiday.locator('#e6-berry-settings').is_hidden()
        for field in ['シアンの砂浜','トープ洞窟','ウノハナ雪原','ラピスラズリ湖畔','ゴールド旧発電所','アンバー渓谷']:
            set_value(holiday,'#event-field',field)
            assert holiday.locator('#e6-berry-settings').is_hidden(),field
            assert 'このフィールドは対象外' in holiday.locator('#e6-bonus-list').inner_text()
        set_value(holiday,'#event-field','シアンの砂浜EX')
        assert holiday.locator('#e6-berry-settings').is_visible()
        assert holiday.locator('#e6-berry-main').is_enabled()
        set_value(holiday,'#e6-berry-main','みず')
        set_value(holiday,'#e6-berry-sub1','くさ')
        set_value(holiday,'#e6-ex-effect','ingredient')
        set_value(holiday,'#event-field','ワカクサ本島')
        fixed=holiday.locator('#e6-berry-main')
        trigger=holiday.get_by_role('combobox',name='好みのきのみ 1',exact=True)
        assert fixed.input_value()=='こおり' and fixed.is_disabled()
        assert trigger.inner_text()=='こおり' and trigger.is_disabled()
        assert not trigger.evaluate('(el)=>{el.focus();return el===document.activeElement}')
        assert holiday.locator('#e6-berry-sub1').input_value()=='くさ'
        assert holiday.locator('#e6-ex-effect-field').is_hidden()
        set_value(holiday,'#event-food','curry')
        for width in (320,350,393):
            holiday.set_viewport_size({'width':width,'height':852})
            assert trigger.is_visible()
            assert holiday.evaluate('document.documentElement.scrollWidth===innerWidth')
        # Saving remains explicit. Duplicate and tampered fixed slots are rejected.
        assert holiday.evaluate('k=>localStorage.getItem(k)',base+'conditions') is None
        set_value(holiday,'#e6-berry-sub2','こおり')
        holiday.locator('#event-save').click()
        holiday.get_by_text('同じきのみは選択できません。',exact=False).wait_for()
        assert holiday.evaluate('k=>localStorage.getItem(k)',base+'conditions') is None
        set_value(holiday,'#e6-berry-sub2','みず')
        set_value(holiday,'#e6-berry-main','ほのお')
        holiday.locator('#event-save').click()
        holiday.get_by_text('イベントの確定きのみと選択値が一致しません。',exact=False).wait_for()
        assert holiday.evaluate('k=>localStorage.getItem(k)',base+'conditions') is None
        set_value(holiday,'#event-field','ワカクサ本島EX')
        assert fixed.input_value()=='こおり' and trigger.is_disabled()
        assert holiday.locator('#e6-berry-sub1').input_value()=='くさ'
        set_value(holiday,'#e6-ex-effect','skill')
        holiday.locator('#event-save').click()
        wait_conditions(holiday,base+'conditions',food='curry')
        saved=holiday.evaluate('k=>JSON.parse(localStorage.getItem(k))',base+'plan')
        assert saved['eventInfo']['berrySetup']=={'types':['こおり','くさ','みず'],'exEffect':'skill'}
        assert holiday.evaluate('k=>JSON.parse(localStorage.getItem(k)).confirmed.status',base+'conditions')=='CONFIRMED'
        holiday.reload(wait_until='domcontentloaded')
        holiday.locator('#event-details').evaluate('(el)=>el.open=true')
        assert fixed.input_value()=='こおり' and trigger.is_disabled()
        assert '作戦計算の対象外' in holiday.locator('#e6-bonus-list').inner_text()
        holiday.locator('#e7-cal-weeks .e7-cal-event').get_by_text('ホリデー2026',exact=False).click()
        holiday.wait_for_function('id=>new URL(location.href).searchParams.get("eventId")===id',arg=owner)
        assert holiday.evaluate('k=>JSON.parse(localStorage.getItem(k))',base+'plan')==saved
        assert '確定きのみ' in trigger.get_attribute('aria-description')
        prep_owner='pokesleep-strategy-u2-e6-prep-v1:2026-12-21:'+quote(owner,safe='')
        holiday.evaluate("""key=>{
            localStorage.setItem(key,JSON.stringify({version:1,weekStart:'2026-12-21',
              eventId:'pokesleep-tool:holiday 2026:2026-12-21',prep:{count:1,categories:['curry']}}));
            localStorage.setItem('pokesleep-strategy-e7-player-v1',JSON.stringify({version:1,pot:57,bag:600}));
        }""",prep_owner)
        prep=holiday_context.new_page()
        prep.on('pageerror',lambda error: errors.append(str(error)))
        prep_url=BASE+'app/U2_Prep_Local_Ingredients_20261109_v50_E7.html?eventStart=2026-12-21&eventId='+quote(owner,safe='')
        prep.goto(prep_url,wait_until='domcontentloaded')
        prep.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached')
        assert '備蓄後の空き' in prep.locator('#prep-v121-summary').inner_text()
        prep.locator('#prep-save').click()
        assert prep.locator('#f3-v120-controls .prep-v121-row select').first.locator('option').count()>0

        for patch in [{'upstreamRevision':' '},{'sourceKey':'halloween 2026'}]:
            invalid=holiday.evaluate("""([prefix,patch])=>{
                const plan=JSON.parse(localStorage.getItem(prefix+'plan'));
                const ledger=JSON.parse(localStorage.getItem(prefix+'conditions'));
                Object.assign(plan.eventInfo.source,patch);
                ledger.confirmed.fields.source=plan.eventInfo.source;
                localStorage.setItem(prefix+'plan',JSON.stringify(plan));
                localStorage.setItem(prefix+'conditions',JSON.stringify(ledger));
                return plan.eventInfo.source;
            }""",[base,patch])
            prep.reload(wait_until='domcontentloaded')
            assert '原典と照合できません' in prep.locator('#f3-prep-status[data-state="blocked"]').inner_text()
            holiday.reload(wait_until='domcontentloaded')
            holiday.locator('#event-details').evaluate('(el)=>el.open=true')
            assert '原典と照合できません' in holiday.locator('#e6-bonus-list').inner_text()
            offer=holiday.locator('#f2-update-source')
            offer.click()
            assert holiday.evaluate('k=>JSON.parse(localStorage.getItem(k)).confirmed.fields.source',base+'conditions')==invalid
            holiday.locator('#event-save').click()
            holiday.wait_for_function('''([k,s])=>{
              const source=JSON.parse(localStorage.getItem(k))?.confirmed?.fields.source;
              return source?.sourceKey===s.sourceKey&&source.upstreamRevision===s.upstreamRevision;
            }''',arg=[base+'conditions',saved['eventInfo']['source']])
            restored_source=holiday.evaluate('k=>JSON.parse(localStorage.getItem(k)).confirmed.fields.source',base+'conditions')
            assert restored_source==saved['eventInfo']['source'],holiday.evaluate('''()=>({
                toast:document.querySelector('#e7-feedback-toast')?.textContent,
                panel:document.querySelector('#e6-bonus-list')?.textContent,
                error:document.querySelector('#event-details')?.dataset.validate,
                start:document.querySelector('#event-start')?.value})''')
            prep.reload(wait_until='domcontentloaded')
            prep.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached')

        # Legacy fixed-value disagreement needs an explicit repair. Displaying
        # the corrected form must never silently rewrite the stored conditions.
        legacy=json.loads(json.dumps(saved))
        legacy['eventInfo']['berrySetup']['types'][0]='ほのお'
        holiday.evaluate('([k,obj])=>localStorage.setItem(k,JSON.stringify(obj))',[base+'plan',legacy])
        holiday.reload(wait_until='domcontentloaded')
        holiday.locator('#event-details').evaluate('(el)=>el.open=true')
        assert fixed.input_value()=='こおり' and trigger.is_disabled()
        assert holiday.locator('#event-save').is_visible()
        assert holiday.evaluate('k=>JSON.parse(localStorage.getItem(k)).eventInfo.berrySetup',base+'plan')==legacy['eventInfo']['berrySetup']
        prep.reload(wait_until='domcontentloaded')
        prep.locator('#f3-prep-status[data-state="blocked"]').wait_for(state='attached')
        assert '好物きのみ' in prep.locator('#f3-prep-status').inner_text()
        holiday_context.close()

        # The audit pair deliberately collides under the actual condition hash.
        race=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
        a,b=race.new_page(),race.new_page()
        rev_a='a'*32+'15fbaf78'
        rev_b='a'*32+'6fd84633'
        audit_id='pokesleep-tool:audit week:'+WEEK
        prefix='pokesleep-strategy-u3-e3-v1:'+WEEK+':'+quote(audit_id,safe='')+':'
        watch_keys=[prefix+'conditions',prefix+'plan',POINTER]
        audit_url=BASE+'app/U3_Strategy_UI_20261109_v50_E7.html?previewNow=2026-11-14T12:00'
        def audit_remote(sha):
            def reply(route):
                url=route.request.url
                if url.endswith('/commits/main'):
                    payload={'sha':sha}
                elif url.endswith('/src/data/event.json'):
                    payload={'bonus':[{'name':'audit week','start':WEEK+'T04:00:00','end':'2026-11-23T04:00:00',
                      'target':{},'effects':{'dish':1.25,'skillIngredient':1.5,'energyFromDish':5}}],'drowsy':[]}
                else:
                    payload={'events':{'audit week':'検証週'}}
                route.fulfill(json=payload,headers={'access-control-allow-origin':'*'})
            return reply
        for tab,sha in [(a,rev_a),(b,rev_b)]:
            tab.on('pageerror',lambda error: errors.append(str(error)))
            tab.route('https://api.github.com/repos/nitoyon/pokesleep-tool/commits/main',audit_remote(sha))
            tab.route('https://raw.githubusercontent.com/nitoyon/pokesleep-tool/**',audit_remote(sha))
        def load_audit(tab,sha,reload=False):
            if reload: tab.reload(wait_until='domcontentloaded')
            else: tab.goto(audit_url,wait_until='domcontentloaded')
            tab.wait_for_function('([key,sha])=>JSON.parse(localStorage.getItem(key))?.revision===sha',arg=[KEY,sha])
            tab.locator('#event-details').evaluate('(el)=>el.open=true')
        def corrupt_audit(revision,condition_revision=None):
            b.evaluate('''([lk,pk,value,revision])=>{
              const ledger=JSON.parse(localStorage.getItem(lk)),plan=JSON.parse(localStorage.getItem(pk));
              if(revision)ledger.confirmed.revision=revision;
              ledger.confirmed.fields.source.upstreamRevision=value;
              plan.eventInfo.source=ledger.confirmed.fields.source;
              localStorage.setItem(lk,JSON.stringify(ledger));
              localStorage.setItem(pk,JSON.stringify(plan));
            }''',[*watch_keys[:2],revision,condition_revision])
        def stored(tab):
            return tab.evaluate('keys=>keys.map(key=>localStorage.getItem(key))',watch_keys)
        load_audit(a,rev_a)
        selection(a,audit_id)
        set_value(a,'#event-field','シアンの砂浜')
        set_value(a,'#event-food','curry')
        a.locator('#event-save').click()
        wait_conditions(a,watch_keys[0],food='curry',revision=rev_a)
        condition_a=json.loads(stored(a)[0])['confirmed']
        assert condition_a['revision']=='cond-6180a190'
        load_audit(b,rev_b)
        corrupt_audit(' ','audit-broken')
        load_audit(a,rev_a,True)
        load_audit(b,rev_b,True)
        a.locator('#f2-update-source').click()
        b.locator('#f2-update-source').click()
        set_value(b,'#event-food','salad')
        b.locator('#event-save').click()
        wait_conditions(b,watch_keys[0],food='salad',revision=rev_b)
        current=stored(b)
        entry=json.loads(current[0])['confirmed']
        assert entry['revision']=='cond-6180a190' and entry['fields']['food']=='salad'
        assert entry['fields']['source']['upstreamRevision']==rev_b
        assert 'Revision collision' in b.evaluate('''([raw,edit])=>{
          const staged=PokeE7E1.stageConditionEdits(JSON.parse(raw),edit);
          try{PokeE7E1.confirmEventConditions(staged,{userConfirmed:true});}
          catch(error){return error.message;}
          return '';
        }''',[current[0],condition_a])
        for _ in range(2):
            a.locator('#event-save').click()
            a.get_by_text('この画面を再読み込みしてから保存してください。',exact=False).wait_for()
            a.evaluate('()=>PokeF4CRealStoreV112.boxLock(()=>{})')
            assert stored(b)==current,json.loads(stored(b)[0])['confirmed']
            assert '再読み込み' in a.locator('#e7-feedback-toast').inner_text()

        corrupt_audit(' ')
        load_audit(a,rev_a,True)
        a.locator('#f2-update-source').click()
        corrupt_audit('  ')
        current=stored(b)
        a.locator('#event-save').click()
        a.get_by_text('この画面を再読み込みしてから保存してください。',exact=False).wait_for()
        assert stored(b)==current
        assert '再読み込み' in a.locator('#e7-feedback-toast').inner_text()
        load_audit(a,rev_a,True)
        a.locator('#f2-update-source').click()
        set_value(a,'#event-food','curry')
        a.locator('#event-save').click()
        wait_conditions(a,watch_keys[0],food='curry',revision=rev_a)
        repaired=json.loads(stored(a)[0])['confirmed']
        assert repaired['revision']=='cond-6180a190-source-repair'
        assert repaired['fields']['source']['upstreamRevision']==rev_a
        print('M14-I02 Chromium: actual revision collision, stale repair refusal and explicit recovery PASS')
        race.close()
        assert not errors,errors
        context.close()
        browser.close()
finally:
    server.shutdown()
