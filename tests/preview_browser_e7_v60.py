"""E7 v60: compact import, type-tone tiles, exact costume fallback, U3-style status."""
import functools, threading, json
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/'
def mon(pokemon,nickname,level):
    return dict(nickname=nickname,pokemon=pokemon,level=level,skillLevel=4,
     ing1='とくせんリンゴ',ing2='モーモーミルク',ing3='リラックスカカオ',
     mainSkill='げんきチャージS',nature='おだやか',mint=False,
     lv10='おてつだいボーナス',lv25='スキル確率アップM',lv50='おてつだいスピードS',
     lv70=None,lv80=None,ribbon=100,shiny=False,favorite=None)
group=[mon('タマザラシ（ホリデー）','たま',57),mon('ピカチュウ','ピカ',45),
       mon('フシギダネ','フシ',60),mon('ロコン（アローラ）','こおり',20),
       mon('タマザラシ（未知）','なぞ',22)]
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    context=browser.new_context(viewport={'width':393,'height':852},timezone_id='Asia/Tokyo')
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.dismiss())
    page.goto(BASE+'?tab=box',wait_until='domcontentloaded')
    page.evaluate("""items=>localStorage.setItem('pokesleep-strategy-e7-box-v1',
      JSON.stringify({version:1,source:'pokesleep-tool-header-mapped',items}))""",group)
    page.reload(wait_until='domcontentloaded')
    page.wait_for_function("""()=>document.documentElement.dataset.activeTab==='box'&&
      document.getElementById('status').hidden&&
      document.getElementById('view-box').contentDocument?.querySelectorAll('.box-entry').length===5""",timeout=15000)
    box=page.frame_locator('#view-box')
    assert box.locator('#e7-import-panel > summary').inner_text()=='CSV・TSVから登録'
    assert not box.locator('#e7-import-panel').evaluate('(x)=>x.open')
    assert box.locator('#box-clear').is_visible()
    assert box.locator('#box-registration').evaluate('(x)=>x.getBoundingClientRect().height')<90
    assert box.locator('.box-entry').count()==5
    assert box.locator('.box-entry').filter(has_text='たま').locator('img[data-sprite-url]').get_attribute('data-sprite-url').endswith('/363.png')
    assert box.locator('.box-entry').filter(has_text='こおり').locator('img[data-sprite-url]').get_attribute('data-sprite-url').endswith('/10103.png')
    assert box.locator('.box-entry').filter(has_text='なぞ').locator('img[data-sprite-url]').count()==0
    assert box.locator('.box-entry').filter(has_text='なぞ').locator('.poke-art-fallback').is_visible()
    tones=[box.locator('.box-entry').nth(i).locator('.box-avatar').evaluate(
      '(el)=>({tone:el.style.getPropertyValue("--tone"),background:getComputedStyle(el).backgroundColor})') for i in range(3)]
    assert len(set(x['tone'] for x in tones))==3,tones
    assert len(set(x['background'] for x in tones))==3,tones
    # Type colors are subtle and preserve the compact visual density.
    for width in (320,393,430):
      page.set_viewport_size({'width':width,'height':852})
      assert box.locator('#box-list').evaluate('(x)=>getComputedStyle(x).gridTemplateColumns.split(" ").length')==4
      spacing=box.locator('.box-entry').first.evaluate("""el=>{
        const lv=el.querySelector('.box-level').getBoundingClientRect();
        const icon=el.querySelector('.box-avatar').getBoundingClientRect();
        const name=el.querySelector('.box-nickname').getBoundingClientRect();
        return {top:icon.top-lv.bottom,bottom:name.top-icon.bottom};
      }""")
      assert abs(spacing['top']-1)<.6,(width,spacing)
      assert abs(spacing['bottom']-2)<.6,(width,spacing)
      assert box.locator('#box-registration').evaluate('(x)=>x.getBoundingClientRect().height')<90
    page.set_viewport_size({'width':393,'height':852})
    box.locator('.box-entry').first.locator('.box-avatar').click()
    assert box.locator('#box-detail-dialog').is_visible()
    assert box.locator('#box-detail-dialog .iv-hero').count()==1
    assert box.locator('#box-detail-dialog .iv-section-title').count()==2
    assert box.locator('#box-detail-main-skill em').inner_text()=='Lv.4'
    assert box.locator('#box-detail-subskills .iv-skill').count()==5
    assert box.locator('#box-detail-subskills .iv-skill.gold').count()==1
    assert box.locator('#box-detail-subskills .iv-skill.blue').count()==1
    assert box.locator('#box-detail-nature .iv-nature-pill').inner_text()=='おだやか'
    assert box.locator('#box-detail-fields img[src*="ingredient-"]').count()==3
    assert box.locator('#box-detail-fields').inner_text().count('—')>=2
    assert box.locator('#box-delete').is_visible()
    # Maintenance 15-A: inspect visual states without clicking or changing saved Box settings.
    assert box.locator('#box-exclude').evaluate("""el=>{
      const old=el.getAttribute('aria-checked');
      try{
        el.setAttribute('aria-checked','false');
        const off=getComputedStyle(el,'::after').backgroundColor;
        el.setAttribute('aria-checked','true');
        const on=getComputedStyle(el,'::after');
        return off==='rgb(65, 85, 106)' && on.backgroundColor==='rgb(186, 142, 75)'
          && on.backgroundImage.includes('rgb(255, 243, 208)')
          && on.width==='34px' && on.height==='20px';
      }finally{el.setAttribute('aria-checked',old);}
    }""")
    assert box.locator('#box-detail-title').get_attribute('class')=='visually-hidden'
    box.locator('#box-detail-close').click()
    assert box.locator('#box-detail-dialog').is_hidden()
    # M15-C: equal registration actions; deletion belongs to the bottom of the Box.
    box.locator('#e7-import-panel > summary').click()
    assert box.locator('#box-sync').inner_text()=='ボックスを同期'
    assert box.locator('#box-commit').inner_text()=='追加登録'
    for width in (320,393,430):
      page.set_viewport_size({'width':width,'height':852})
      assert box.locator('#box-clear').evaluate("""x=>{
        const a=document.getElementById('box-sync'),b=document.getElementById('box-commit');
        const ar=a.getBoundingClientRect(),br=b.getBoundingClientRect(),xr=x.getBoundingClientRect();
        const list=document.getElementById('box-list').getBoundingClientRect();
        const card=x.closest('section');
        const cr=card.getBoundingClientRect();
        const as=getComputedStyle(a),bs=getComputedStyle(b);
        return x.closest('.import-content')===null && card.getAttribute('aria-labelledby')==='box-title'
          && xr.top>list.bottom && xr.right<=cr.right && cr.right-xr.right<20
          && Math.abs(ar.width-br.width)<1 && ar.height===44 && br.height===44
          && Math.abs(ar.top-br.top)<1 && ar.right<br.left
          && as.fontSize===bs.fontSize && as.fontWeight===bs.fontWeight && as.borderRadius===bs.borderRadius
          && as.backgroundColor==='rgb(233, 198, 126)' && bs.backgroundColor==='rgb(35, 57, 80)'
          && a.disabled && b.disabled && !x.disabled;
      }""")
    box.locator('#e7-import-panel > summary').click()
    assert box.locator('#box-sync').is_hidden() and box.locator('#box-commit').is_hidden()
    assert box.locator('#box-clear').is_visible()
    assert box.locator('.box-entry').count()==5
    # Actual CSV/TSV registration, destructive confirmations and cancellation.
    # Clear synthetic initial Box first, then use parsed exporter data only.
    key='pokesleep-strategy-e7-box-v1'
    def raw():
      return page.evaluate('k=>localStorage.getItem(k)',key)
    def confirm(title,ok,danger,cancel=False,contains=()):
      box.locator('#e7-feedback-dialog').wait_for(state='visible')
      assert box.locator('#e7-feedback-title').inner_text()==title
      assert box.locator('#e7-feedback-ok').inner_text()==ok
      assert box.locator('#e7-feedback-ok').get_attribute('data-danger')==str(danger).lower()
      msg=box.locator('#e7-feedback-message').inner_text()
      assert all(t in msg for t in contains),msg
      box.locator('#e7-feedback-cancel' if cancel else '#e7-feedback-ok').click()
    def wait_count(n):
      page.wait_for_function('([k,n])=>JSON.parse(localStorage.getItem(k)).items.length===n',arg=[key,n])
      box.locator('#box-clear').evaluate('(el)=>el.disabled')
    def toast(message):
      from playwright.sync_api import expect
      expect(box.locator('#e7-feedback-toast')).to_have_text(message,timeout=10000)
    before=raw()
    box.locator('#box-clear').click()
    confirm('ボックスの全削除','全削除する',True,True,('5匹','取り消せません','プレイヤー情報・イベント・作戦は保持'))
    assert raw()==before
    box.locator('#box-clear').click()
    confirm('ボックスの全削除','全削除する',True)
    wait_count(0)
    toast('ボックス内の5匹を全削除しました。')
    assert box.locator('#box-clear').is_disabled()
    box.locator('#e7-import-panel > summary').click()
    header=['ニックネーム','ポケモン','レベル','スキルレベル','食材1','食材2','食材3','メインスキル','せいかく','まっしろミント','Lv10','Lv25','Lv50','Lv70','Lv80','一緒に眠った時間','色違い','お気に入り']
    a=['ピカ','ピカチュウ','50','5','とくせんリンゴ','あったかジンジャー','とくせんリンゴ','でんきショック','いじっぱり','0','きのみの数S','おてつだいボーナス','','','','500','0','']
    b=['','イーブイ','30','2','モーモーミルク','リラックスカカオ','マメミート','スキルコピー','てれや','0','スキル確率アップM','最大所持数アップS','','','','0','0','']
    def load(rows,tsv=False):
      import csv,io
      out=io.StringIO()
      csv.writer(out,delimiter='\t' if tsv else ',').writerows([header,*rows])
      box.locator('#upload').set_input_files({'name':'box.tsv' if tsv else 'box.csv','mimeType':'text/tab-separated-values' if tsv else 'text/csv','buffer':out.getvalue().encode('utf-8')})
      from playwright.sync_api import expect
      expect(box.locator('#box-sync')).to_be_enabled(timeout=10000)
      expect(box.locator('#box-commit')).to_be_enabled()
    load([a,b])
    box.locator('#box-commit').click()
    confirm('追加登録','追加する',False,True,('2匹','同じ個体が登録済みの場合も追加'))
    wait_count(0)
    box.locator('#box-commit').click()
    confirm('追加登録','追加する',False)
    wait_count(2)
    toast('2匹を追加登録しました。')
    # M15-C additional: one automatically matched named update and one
    # unnamed manual review (same pattern as the reported 2 updates/1 review).
    a_updated=a.copy()
    a_updated[2]='51'
    b_updated=b.copy()
    b_updated[3]='3'
    load([a_updated,b_updated])
    before=raw()
    review=box.locator('#box-sync-review')
    def review_update(cancel=False):
      box.locator('#box-sync').click()
      review.wait_for(state='visible')
      assert review.locator('#box-sync-title').inner_text()=='同一個体か確認'
      assert 'イーブイ' in review.locator('#box-sync-new').inner_text()
      assert review.locator('#box-sync-candidates').is_hidden()
      assert 'イーブイ' in review.get_by_role('combobox',name='更新する登録済み個体').inner_text()
      assert review.locator('#box-sync-diff').inner_text()=='スキルLv 2 → 3'
      review.locator('button[value="cancel"]' if cancel else '#box-sync-update').click()
    review_update(True)
    assert raw()==before
    for width in (320,393,430):
      page.set_viewport_size({'width':width,'height':852})
      review_update()
      box.locator('#e7-feedback-dialog').wait_for(state='visible')
      assert not review.is_visible()
      assert '上書き更新 2' in box.locator('#e7-feedback-message').inner_text()
      assert '要確認 0' in box.locator('#e7-feedback-message').inner_text()
      assert box.locator('#e7-feedback-details-title').inner_text()=='上書き更新する個体（2匹）'
      rows=box.locator('#e7-feedback-details-list li')
      assert rows.count()==2
      assert 'ピカチュウ Lv.51' in rows.nth(0).inner_text()
      assert 'Lv 50 → 51' in rows.nth(0).inner_text()
      assert 'イーブイ Lv.30' in rows.nth(1).inner_text()
      assert 'スキルLv 2 → 3' in rows.nth(1).inner_text()
      assert box.locator('#e7-feedback-dialog').evaluate("""el=>{
        const r=el.getBoundingClientRect(),list=el.querySelector('#e7-feedback-details-list'),
          ok=el.querySelector('#e7-feedback-ok').getBoundingClientRect();
        return r.left>=0&&r.right<=innerWidth+1&&list.scrollWidth<=list.clientWidth+1&&ok.bottom<=innerHeight;
      }""")
      assert raw()==before
      confirm('ボックスを同期','同期する',False,True)
      assert raw()==before
    page.set_viewport_size({'width':393,'height':852})
    review_update()
    confirm('ボックスを同期','同期する',False)
    toast('ボックスを同期しました。')
    assert [(r['level'],r['skillLevel']) for r in json.loads(raw())['items']]==[(51,5),(30,3)]
    a=a_updated
    load([a],tsv=True)
    before=raw()
    box.locator('#box-sync').click()
    box.locator('#e7-feedback-dialog').wait_for(state='visible')
    assert box.locator('#e7-feedback-details').is_hidden()
    assert box.locator('#e7-feedback-details-list li').count()==0
    confirm('ボックスを同期','同期する',True,True,('変更なし 1','削除対象 1','ファイルに含まれない登録済み個体は削除'))
    assert raw()==before
    box.locator('#box-sync').click()
    confirm('ボックスを同期','同期する',True)
    wait_count(1)
    toast('ボックスを同期しました。')
    assert json.loads(raw())['items'][0]['nickname']=='ピカ'
    load([a])
    box.locator('#box-commit').click()
    confirm('追加登録','追加する',False)
    wait_count(2)
    toast('1匹を追加登録しました。')
    assert [r['nickname'] for r in json.loads(raw())['items']]==['ピカ','ピカ']
    # Multiple candidates for two incoming individuals: resolve one at a
    # time, remove the claimed candidate, and commit only at final confirm.
    box.locator('#box-clear').click()
    confirm('ボックスの全削除','全削除する',True)
    wait_count(0)
    toast('ボックス内の2匹を全削除しました。')
    if not box.locator('#e7-import-panel').evaluate('(el)=>el.open'):
      box.locator('#e7-import-panel > summary').click()
    b2=b.copy()
    b2[2]='31'
    b2[3]='4'
    load([b,b2])
    box.locator('#box-commit').click()
    confirm('追加登録','追加する',False)
    wait_count(2)
    toast('2匹を追加登録しました。')
    incoming1=b2.copy()
    incoming1[3]='5'
    incoming2=b.copy()
    incoming2[3]='3'
    load([incoming1,incoming2])
    before=raw()
    for width in (320,393,430):
      page.set_viewport_size({'width':width,'height':852})
      box.locator('#box-sync').click()
      review.wait_for(state='visible')
      trigger=review.get_by_role('combobox',name='更新する登録済み個体')
      menu=review.locator('#box-sync-candidates-listbox')
      update=review.locator('#box-sync-update')
      assert trigger.inner_text()=='選択'
      assert update.is_disabled()
      assert review.locator('#box-sync-candidates').is_hidden()
      trigger.click()
      assert menu.is_visible()
      assert menu.get_by_role('option').count()==2
      assert menu.locator('[aria-selected="true"]').count()==0
      assert menu.evaluate("""el=>{
        const r=el.getBoundingClientRect(),v=window.visualViewport;
        return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=(v?.height||innerHeight)+1;
      }""")
      menu.get_by_role('option',name='イーブイ Lv.31 / スキルLv.4').click()
      assert not menu.is_visible()
      assert trigger.inner_text()=='イーブイ Lv.31 / スキルLv.4'
      assert review.locator('#box-sync-diff').inner_text()=='スキルLv 4 → 5'
      assert update.is_enabled()
      update.click()
      from playwright.sync_api import expect
      expect(review.locator('#box-sync-new')).to_have_text('新しい個体：イーブイ Lv.30 / スキルLv.3')
      assert trigger.inner_text()=='イーブイ Lv.30 / スキルLv.2'
      trigger.click()
      assert menu.get_by_role('option').count()==1
      assert menu.get_by_role('option').inner_text()=='イーブイ Lv.30 / スキルLv.2'
      trigger.press('Escape')
      assert not menu.is_visible() and review.is_visible()
      assert raw()==before
      update.click()
      box.locator('#e7-feedback-dialog').wait_for(state='visible')
      assert box.locator('#e7-feedback-details-list li').count()==2
      assert raw()==before
      confirm('ボックスを同期','同期する',False,True)
      assert raw()==before
    page.set_viewport_size({'width':393,'height':852})
    box.locator('#box-sync').click()
    review.wait_for(state='visible')
    trigger.click()
    menu.get_by_role('option',name='イーブイ Lv.31 / スキルLv.4').click()
    update.click()
    expect(review.locator('#box-sync-new')).to_have_text('新しい個体：イーブイ Lv.30 / スキルLv.3')
    update.click()
    confirm('ボックスを同期','同期する',False)
    toast('ボックスを同期しました。')
    assert [(r['level'],r['skillLevel']) for r in json.loads(raw())['items']]==[(31,5),(30,3)]
    box.locator('#e7-import-panel > summary').click()
    box.locator('#box-query').fill('見つからない')
    assert box.locator('#box-clear').is_visible() and not box.locator('#box-clear').is_disabled()
    assert not errors,errors
    browser.close()
finally:
  server.shutdown()
print('E7 v60: compact import, separate bottom delete, costume sprite, type tones, equal gaps, strategy status PASS')
