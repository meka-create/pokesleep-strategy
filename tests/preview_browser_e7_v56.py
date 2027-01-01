"""E7 v56: settings entry in every header, player move, safe full backup/restore."""
import functools
from contextlib import ExitStack
from restore_probe import Restore, CATALOG, exact
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as pw, ExitStack() as diagnostics:
        browser=pw.chromium.launch(headless=True,args=['--disable-background-networking',
          '--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1','--no-proxy-server',
          '--no-sandbox','--disable-dev-shm-usage'])
        context=browser.new_context(viewport={'width':393,'height':852},
          timezone_id='Asia/Tokyo',accept_downloads=True)
        page=context.new_page()
        errors=[]
        probe=Restore(page,errors)
        diagnostics.enter_context(probe.diagnostics())
        page.on('dialog',lambda dialog:dialog.accept())
        page.goto(BASE+'?tab=box',wait_until='domcontentloaded')
        def open_tab(tab):
            page.locator('#tab-'+tab).click()
            page.wait_for_function("""(tab)=>document.documentElement.dataset.activeTab===tab
              && document.getElementById('status').hidden
              && document.getElementById('view-'+tab).contentDocument?.readyState!=='loading'""",
              arg=tab,timeout=20000)
            return page.frame_locator('#view-'+tab)
        def open_settings(child,section='player'):
            child.locator('#e7-more-open').click()
            child.locator('#e7-more-'+section).click()
            # Menu selection posts asynchronously from the iframe.
            page.wait_for_function("""(section)=>{
              const dialog=document.getElementById('e7-settings-dialog');
              const title=document.getElementById('e7-settings-title')?.textContent;
              const player=document.getElementById('e7-player-settings');
              const backup=document.getElementById('e7-backup-settings');
              return dialog?.open&&title===(section==='player'?'プレイヤー情報':'バックアップ・復元')&&
               player.hidden===(section!=='player')&&backup.hidden===(section!=='backup');
            }""",arg=section,timeout=10000)
        box=open_tab('box')
        assert box.locator('#player-title').count()==0,'Player editor must be outside unified Box'
        assert box.locator('#e7-more-open').is_visible()
        assert page.locator('#e7-settings-dialog').is_hidden()
        assert box.locator('#e7-more-menu').is_hidden()
        # The three-dot control opens only a compact menu, never a dialog.
        box.locator('#e7-more-open').click()
        assert box.locator('#e7-more-menu').is_visible()
        assert box.locator('#e7-more-open').get_attribute('aria-expanded')=='true'
        assert box.locator('#e7-more-menu [role=menuitem]').count()==2
        assert page.locator('#e7-settings-dialog').is_hidden()
        box.locator('.brand').click()
        assert box.locator('#e7-more-menu').is_hidden(), 'Outside tap must dismiss menu'
        box.locator('#e7-more-open').click()
        box.locator('#e7-more-open').press('Escape')
        assert box.locator('#e7-more-menu').is_hidden(), 'Escape must dismiss menu'
        box.locator('#e7-more-open').click()
        page.locator('#tab-plan').click()
        page.wait_for_function("""()=>{
          const f=document.getElementById('view-box');
          return f?.contentDocument?.getElementById('e7-more-menu')?.hidden;
        }""",timeout=10000)
        box=open_tab('box')
        assert box.locator('#e7-more-menu').is_hidden(), 'Menu reopened on tab return'
        open_settings(box)
        assert page.locator('#e7-settings-dialog').is_visible()
        assert page.locator('#e7-player-settings').is_visible()
        assert page.locator('#e7-backup-settings').is_hidden()
        assert page.locator('#e7-settings-title').inner_text()=='プレイヤー情報'
        page.locator('#e7-settings-pot').fill('57')
        page.locator('#e7-settings-bag').fill('700')
        page.locator('#e7-settings-bonus-0').fill('15')
        page.locator('#e7-settings-player-save').click()
        player=page.evaluate("""()=>JSON.parse(
          localStorage.getItem('pokesleep-strategy-e7-player-v1'))""")
        assert player['pot']==57 and player['bag']==700
        assert player['bonuses']['ワカクサ本島']==15
        page.locator('#e7-settings-close').click()
        assert page.locator('#e7-settings-dialog').is_hidden()
        for tab in ('prep','plan','box'):
            child=open_tab(tab)
            assert child.locator('#e7-more-open').is_visible(), tab
            assert child.locator('#e7-more-open').get_attribute('aria-label')=='メニュー'
        assert page.locator('#tabbar button').count()==3,'Settings must not become a fourth tab'
        # The small menu button must not overlap the title or the week pill,
        # especially on the smallest supported phone viewport.
        for width in (320,393,430):
            page.set_viewport_size({'width':width,'height':852})
            for tab in ('plan','prep','box'):
                child=open_tab(tab)
                shape=child.locator('#e7-more-open').evaluate("""(gear)=>{
                  const header=gear.closest('header');
                  const brand=header.querySelector('.brand');
                  const week=header.querySelector('#u2-week-label');
                  const r=gear.getBoundingClientRect(),b=brand.getBoundingClientRect();
                  const w=week?.getBoundingClientRect();
                  const css=getComputedStyle(gear);
                  return {left:r.left,right:r.right,width:r.width,height:r.height,
                    brandRight:b.right,weekRight:w?.right ?? 0,
                    border:css.borderTopWidth,radius:css.borderTopLeftRadius,
                    background:css.backgroundColor,shadow:css.boxShadow,
                    viewport:document.documentElement.clientWidth};
                }""")
                assert shape['width']==42 and shape['height']==42,(tab,width,shape)
                assert shape['border']=='0px' and shape['radius']=='0px',(tab,width,shape)
                assert shape['background']=='rgba(0, 0, 0, 0)' and shape['shadow']=='none',(tab,width,shape)
                assert shape['left']>shape['brandRight']-2,(tab,width,shape)
                assert shape['right']<=shape['viewport']+2,(tab,width,shape)
                if tab=='prep':
                    assert shape['left']>=shape['weekRight']-2,(tab,width,shape)
                if width==320:
                    child.locator('#e7-more-open').click()
                    menu_shape=child.locator('#e7-more-menu').evaluate("""(el)=>{
                      const r=el.getBoundingClientRect();
                      return {left:r.left,right:r.right,width:document.documentElement.clientWidth};
                    }""")
                    assert menu_shape['left']>=0 and menu_shape['right']<=menu_shape['width']+1,menu_shape
                    child.locator('#e7-more-open').click()
        page.set_viewport_size({'width':393,'height':852})

        # A backup must include only this app's keys; never another PWA's data.
        page.evaluate("""()=>{
          localStorage.setItem('pokesleep-strategy-e7-v56-sentinel','{"ok":true}');
          localStorage.setItem('pokesleep-strategy-u2-e2-v1:2026-11-09:sentinel','{"amount":27}');
          localStorage.setItem('unrelated-pwa-token','must-not-export-or-delete');
        }""")
        box=open_tab('box')
        open_settings(box,'backup')
        with page.expect_download() as download_event:
            page.locator('#e7-settings-export').click()
        download=download_event.value
        assert download.suggested_filename.startswith('pokesleep-strategy-backup-')
        original=json.loads(Path(download.path()).read_text(encoding='utf-8'))
        assert original['format']=='pokesleep-strategy-backup' and original['version']==1
        records={r['key']:r['value'] for r in original['records']}
        assert records['pokesleep-strategy-e7-v56-sentinel']=='{"ok":true}'
        assert 'pokesleep-strategy-e7-player-v1' in records
        assert 'unrelated-pwa-token' not in records
        expected={**records,'unrelated-pwa-token':'must-not-export-or-delete'}
        exact(probe.storage(),expected)

        # Invalid file must not enable restore or mutate existing records.
        corrupt=dict(original)
        corrupt['records']=[{'key':'unrelated-pwa-token','value':'stolen'}]
        page.locator('#e7-settings-import-file').set_input_files({
          'name':'invalid.json','mimeType':'application/json',
          'buffer':json.dumps(corrupt,ensure_ascii=False).encode('utf-8')})
        assert page.locator('#e7-settings-restore').is_disabled()
        assert page.evaluate("""()=>JSON.parse(localStorage.getItem(
          'pokesleep-strategy-e7-player-v1')).pot""")==57

        # A09-I02/I03. Candidate-only identities, two same-name individuals.
        prefix='pokesleep-strategy-f4c-v112:'
        box_key='pokesleep-strategy-e7-box-v1'
        ledger_key=prefix+'box-ledger'
        row=dict(nickname='同名',pokemon='ライチュウ',level=50,skillLevel=3,nature='まじめ',
                 **dict.fromkeys('ing1 ing2 ing3 mainSkill mint lv10 lv25 lv50 lv70 lv80 ribbon shiny favorite'.split()))
        rows=[row,dict(row,level=51)]
        ledger=page.evaluate("""async ([key,items])=>{
          const map=new Map([[key,JSON.stringify({version:1,items})]]);
          const mem={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
          const store=PokeF4CRealStoreV112;
          await store.identities(mem,items,{identity:PokeF4CStableBoxIDs,crypto});
          return JSON.parse(map.get(store.LEDGER));
        }""",[box_key,rows])
        selected=ledger['ledger']['entries'][1]['id']
        snapshot=lambda:page.evaluate('()=>({...localStorage})')
        baseline=snapshot()
        def check_file(extra,valid=False):
            data={**records,**extra}
            candidate=dict(original,records=[dict(key=k,value=v) for k,v in data.items()])
            page.locator('#e7-settings-import-file').set_input_files({
                'name':'check.json','mimeType':'application/json','buffer':json.dumps(candidate).encode()})
            page.wait_for_function("""()=>!document.querySelector('#e7-settings-restore').disabled||
                document.querySelector('#e7-backup-status').textContent""")
            assert page.locator('#e7-settings-restore').is_enabled()==valid
            assert snapshot()==baseline
        for keys in [('box-sync-pending',),('undo-pending',),('box-sync-pending','undo-pending')]:
            for value in ('null','','{','{}','{"version":1,"writes":[]}'):
                check_file({prefix+k:value for k in keys})
        def box_data(ids):
            return {box_key:json.dumps(dict(version=1,items=rows,excludedIds=ids))}
        for ids in (None,False,1,'bad',{},[selected,selected],['f4c_00000000-0000-4000-8000-000000000000']):
            check_file({**box_data(ids),ledger_key:json.dumps(ledger)})
        check_file(box_data([selected]))
        check_file({**box_data([selected]),ledger_key:'{'})
        check_file(box_data([]),True)
        check_file({box_key:'{"version":1,"items":[]}'},True)
        valid={**box_data([selected]),ledger_key:json.dumps(ledger)}
        check_file(valid,True)
        ledger['ledger']['entries'][1]['digest']='e'*64
        check_file({**box_data([selected]),ledger_key:json.dumps(ledger)})

        # An old digest completion must not enable a replacement file.
        page.evaluate("""()=>{
          const digest=crypto.subtle.digest.bind(crypto.subtle);
          crypto.subtle.digest=async(...args)=>{
            crypto.subtle.digest=digest;
            await new Promise(resolve=>window.releaseDigest=resolve);
            return digest(...args);
          };
        }""")
        delayed=dict(original,records=[dict(key=k,value=v) for k,v in valid.items()])
        page.locator('#e7-settings-import-file').set_input_files({
            'name':'delayed.json','mimeType':'application/json','buffer':json.dumps(delayed).encode()})
        page.wait_for_function('()=>!!window.releaseDigest')
        assert page.locator('#e7-settings-restore').is_disabled()
        check_file(box_data(False))
        page.evaluate('()=>window.releaseDigest()')
        page.wait_for_timeout(100)
        assert page.locator('#e7-settings-restore').is_disabled()
        assert snapshot()==baseline

        # Remove two obsolete keys before growth. Inject one failed operation
        # after the first change, then verify every raw string and retry.
        page.evaluate("""()=>{
          localStorage.setItem('pokesleep-strategy-remove-a','a');
          localStorage.setItem('pokesleep-strategy-remove-b','b');
        }""")
        baseline=snapshot()
        for fault in ('delete','quota','drop'):
            check_file({'pokesleep-strategy-new':'new'},True)
            probe.begin(fault)
            page.evaluate("""mode=>{
              const proto=Storage.prototype,put=proto.setItem,del=proto.removeItem;
              window.releaseFault=()=>{proto.setItem=put;proto.removeItem=del};
              let count=0;
              proto.removeItem=function(k){
                if(mode==='delete'&&++count===2){releaseFault();throw Error('delete')}
                return del.call(this,k);
              };
              proto.setItem=function(k,v){
                if(k==='pokesleep-strategy-new'){
                  releaseFault();
                  if(mode==='drop')return;
                  throw new DOMException('quota','QuotaExceededError');
                }
                return put.call(this,k,v);
              };
            }""",fault)
            probe.confirm(abort='元のデータは保持されています')
            page.evaluate('()=>releaseFault()')
            assert snapshot()==baseline
        page.evaluate("""()=>{
          localStorage.removeItem('pokesleep-strategy-remove-a');
          localStorage.removeItem('pokesleep-strategy-remove-b');
        }""")

        # Player and backup are separate modals; switch through ⋮ explicitly.
        page.locator('#e7-settings-close').click()
        open_settings(box,'player')
        page.locator('#e7-settings-pot').fill('92')
        page.locator('#e7-settings-player-save').click()
        assert page.evaluate("""()=>JSON.parse(localStorage.getItem(
          'pokesleep-strategy-e7-player-v1')).pot""")==92
        page.locator('#e7-settings-close').click()
        open_settings(box,'backup')
        page.evaluate("""()=>localStorage.setItem(
          'pokesleep-strategy-e7-v56-after-export','{"new":true}')""")
        page.locator('#e7-settings-import-file').set_input_files({
          'name':'original.json','mimeType':'application/json',
          'buffer':json.dumps(original,ensure_ascii=False).encode('utf-8')})
        page.wait_for_function("""()=>!document.getElementById('e7-settings-restore').disabled""",timeout=15000)
        assert '件の保存データ' in page.locator('#e7-settings-import-summary').inner_text()
        probe.begin('other tab')
        current=probe.storage()
        # A writer in another tab commits during confirmation. Reject this
        # attempt without rolling an untouched store back to its old snapshot.
        writer=context.new_page()
        writer.goto(BASE+'app/e7-settings-v56.js')
        writer.evaluate("localStorage.setItem('pokesleep-strategy-e7-v56-after-export','updated')")
        writer.close()
        exact(probe.storage(),{**current,'pokesleep-strategy-e7-v56-after-export':'updated'})
        probe.confirm(abort='現在のデータが変更されました')
        assert page.evaluate("localStorage.getItem('pokesleep-strategy-e7-v56-after-export')")=='updated'
        assert page.evaluate("JSON.parse(localStorage.getItem('pokesleep-strategy-e7-player-v1')).pot")==92
        probe.begin('normal after conflict')
        probe.confirm(expected)
        assert page.evaluate("""()=>localStorage.getItem(
          'pokesleep-strategy-e7-v56-after-export')""") is None
        assert page.evaluate("""()=>localStorage.getItem(
          'pokesleep-strategy-e7-v56-sentinel')""")=='{"ok":true}'
        assert page.evaluate("""()=>localStorage.getItem(
          'unrelated-pwa-token')""")=='must-not-export-or-delete'
        box=page.frame_locator('#view-box')
        assert box.locator('#player-title').count()==0
        open_settings(box)
        assert page.locator('#e7-settings-pot').input_value()=='57'
        assert page.locator('#e7-settings-bag').input_value()=='700'
        page.locator('#e7-settings-close').click()
        # A malformed current player record must not block recovery from a
        # previously exported valid backup; it must disable ordinary editing.
        page.evaluate("""()=>localStorage.setItem(
          'pokesleep-strategy-e7-player-v1','{damaged')""")
        box=page.frame_locator('#view-box')
        open_settings(box)
        page.wait_for_function("""()=>{
          const dialog=document.getElementById('e7-settings-dialog');
          return dialog?.open&&document.getElementById('e7-settings-player-save')?.disabled;
        }""",timeout=10000)
        assert page.locator('#e7-settings-player-save').is_disabled()
        page.locator('#e7-settings-close').click()
        open_settings(box,'backup')
        with page.expect_download() as damaged_download:
            page.locator('#e7-settings-export').click()
        damaged=json.loads(Path(damaged_download.value.path()).read_text(encoding='utf-8'))
        assert any(r['key']=='pokesleep-strategy-e7-player-v1'
          and r['value']=='{damaged' for r in damaged['records'])
        page.locator('#e7-settings-import-file').set_input_files({
          'name':'recover.json','mimeType':'application/json',
          'buffer':json.dumps(original,ensure_ascii=False).encode('utf-8')})
        page.wait_for_function("""()=>!document.getElementById('e7-settings-restore').disabled""",timeout=15000)
        probe.begin('recover damaged')
        probe.confirm(expected)
        assert not errors,errors

        # The real U3 prewarm writes a synthetic catalog during confirmation.
        diagnostics.close()
        page.close()
        page=context.new_page()
        probe=Restore(page,errors,controlled=True)
        with probe.diagnostics():
            page.goto(BASE+'?tab=box',wait_until='domcontentloaded')
            page.wait_for_function('!!window.releaseCatalog',timeout=6500)
            old=dict(version=1,revision='a'*40,checkedAt='2000-01-01T00:00:00.000Z',
              bonus=[dict(name='sample',start='2026-11-16T04:00:00',end='2026-11-23T04:00:00',
                target={},effects={})],drowsy=[],translations={'sample':'合成'},invalidCount=0)
            page.evaluate('([k,v])=>localStorage.setItem(k,JSON.stringify(v))',[CATALOG,old])
            open_settings(page.frame_locator('#view-box'),'backup')
            page.locator('#e7-settings-import-file').set_input_files({
              'name':'catalog.json','mimeType':'application/json',
              'buffer':json.dumps(original,ensure_ascii=False).encode('utf-8')})
            probe.begin('catalog race')
            before=probe.storage()
            page.evaluate('releaseCatalog()')
            page.wait_for_function('([k,v])=>JSON.parse(localStorage[k]).checkedAt!==v',
              arg=[CATALOG,old['checkedAt']],timeout=6500)
            updated=probe.storage()
            assert json.loads(updated[CATALOG])==dict(old,checkedAt=json.loads(updated[CATALOG])['checkedAt'])
            exact(updated,{**before,CATALOG:updated[CATALOG]})
            probe.confirm(abort='現在のデータが変更されました')
            # No further upstream writes. Cancellation and real lock contention are distinct.
            page.evaluate("sessionStorage.catalogDone='1'")
            probe.begin('cancel')
            probe.cancel()
            page.evaluate('''()=>{navigator.locks.request(PokeF4CRealStoreV112.LEDGER,
              ()=>new Promise(resolve=>window.releaseLock=resolve))}''')
            page.wait_for_function('!!window.releaseLock',timeout=15000)
            probe.begin('after catalog, held lock')
            probe.confirm(expected,locked=True)
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print('E7 v56 settings + player + validated backup / restore + 3 tabs: PASS')
