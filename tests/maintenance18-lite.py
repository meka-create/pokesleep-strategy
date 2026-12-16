"""Local synthetic U3 + real Worker. No private inputs."""
from preview_browser_f4c_v112 import BASE, seed, box, individual, items, event, inventory, server, sync_playwright
import copy, json, time

BOX='pokesleep-strategy-e7-box-v1'
STOCK=next(k for k in seed if k.endswith(':timeline'))
PREFIX='pokesleep-strategy-f4c-v112:'
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(viewport={'width':393,'height':852},has_touch=True,is_mobile=True,timezone_id='Asia/Tokyo')
    page.set_default_timeout(30000)
    ev=page.evaluate
    loc=page.locator
    page.goto(BASE)
    page.add_init_script("""const Original=Worker;window.Worker=class extends Original{
      postMessage(data){window.inputSize=JSON.stringify(data,(_,v)=>v instanceof Map||v instanceof Set?[...v]:v).length;super.postMessage(data)}
    }""")
    def load(data,now):
        ev("d=>{localStorage.clear();Object.assign(localStorage,d)}",data)
        page.goto(BASE.replace('00:10',now))
        page.wait_for_function('window.PokeF4CIntegratedUI?.status().identityReady')
    def propose():
        start=time.monotonic()
        loc('#e3-next').click()
        page.wait_for_function('!PokeF4CIntegratedUI.isProposing()',timeout=90000)
        assert loc('#review-dialog').is_visible(),ev('PokeF4CIntegratedUI.status()')
        print('worker+review ms / input chars',round((time.monotonic()-start)*1000),ev('inputSize'))
    def adopt():
        loc('#review-adopt').click()
        loc('#review-dialog').wait_for(state='hidden',timeout=5000)
        page.wait_for_timeout(200)
        return ev('({...localStorage})')
    def sync(rows,indices):
        ev("""async ([box,rows,indices])=>PokeF4CRealStoreV112.replaceBox(localStorage,localStorage[box],
          {version:1,items:rows},indices,{crypto,identity:PokeF4CStableBoxIDs,rates:PokeF1BaseRates},()=>true)""",[BOX,rows,indices])
        page.reload()
        page.wait_for_function('window.PokeF4CIntegratedUI?.status().identityReady')
    def stock(d,t):
        x=inventory(event)
        x['currentInventory'].update(savedAt='2026-11-16T'+t+':00+09:00',revision='lab'+t)
        return {**d,STOCK:json.dumps(x)}
    load(seed,'00:10')
    propose()
    base=adopt()
    pk=next(k for k in base if k.startswith(PREFIX+'plan:'))
    root=json.loads(base[pk])
    ids=[x['id'] for x in json.loads(base[PREFIX+'box-ledger'])['ledger']['entries']]
    active=ids.index(root['slots'][2]['teamIds'][0])
    old=stock(base,'13:29')
    for width in [320,393,430]:
        page.set_viewport_size({'width':width,'height':852})
        load(old,'14:00')
        loc('#m5-prep-skills-open').tap()
        pot=loc('#m5-current-pot-extra')
        pot.fill('15')
        pot.press('Enter')
        issue=loc('#m5-pot-popover [role=alert]')
        assert pot.input_value()=='15' and '30分' in issue.inner_text()
        assert issue.bounding_box()['x']>=0
    load(stock(base,'14:00'),'14:00')
    ev("""()=>{const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
      if(k.includes('actual-skills'))throw Error('quota');return put.call(this,k,v)}}""")
    loc('#m5-prep-skills-open').tap()
    pot.fill('0')
    loc('#e3-next').click()
    page.wait_for_timeout(300)
    assert pot.input_value()=='0' and issue.is_visible() and not loc('#review-dialog').is_visible()
    assert not ev('PokeF4CIntegratedUI.isProposing()')
    # Expired observations remain replay origins, including an untouched auto flag.
    load(stock(base,'11:59'),'11:59')
    loc('#m5-prep-skills-open').tap()
    tasty=loc('#m5-current-tasty-extra')
    tasty.fill('17')
    tasty.press('Enter')
    saved=ev('({...localStorage})')
    key=next(k for k in saved if ':actual-skills:' in k)
    observation=json.loads(saved[key])['origins']['tastyExtra']
    assert observation['auto'] is False
    load(stock(saved,'12:00'),'12:30')
    loc('#m5-prep-skills-open').tap()
    assert tasty.input_value()==''
    pot.fill('0')
    pot.press('Enter')
    origins=ev('k=>JSON.parse(localStorage[k]).origins',key)
    assert origins['tastyExtra']==observation and origins['potExtra']['value']==0
    # Only the remaining forecast follows the updated roster.
    state=base
    for minute,level in [('14:00',55),('14:10',48),('14:20',50)]:
        state=stock(state,minute)
        state.pop(PREFIX+'shared-undo',None)
        load(state,minute)
        changed=copy.deepcopy(items)
        changed[active].update(level=level,skillLevel=4 if level==55 else 3)
        sync(changed,list(range(7)))
        ev('key=>localStorage.removeItem(key)',PREFIX+'shared-undo')
        page.reload()
        page.wait_for_function('window.PokeF4CIntegratedUI?.status().identityReady')
        assert ev('k=>localStorage[k]',pk)==base[pk]
        propose()
        review=loc('#review-dialog [data-slot=noon] .mini-roster').inner_text()
        assert 'スキルLv.' not in review and 'Lv.50' in review
        state=adopt()
        fk=next(k for k in state if 'f5-v119:partial:' in k)
        part=json.loads(state[fk])
        assert part['slots'][1]['energyForecast']==root['slots'][1]['energyForecast']
        for i in [1,2]:
            for field in ['teamIds','recipeId']:
                assert part['slots'][i][field]==root['slots'][i][field]
            assert part['displayTeams'][i]==[-n-1 for n in root['displayTeams'][i]]
        assert part['expectedRemainingEnergy']>=0
        assert loc('#slots [data-slot=noon] .mini-roster').inner_text()==review
    mixed=state
    # Ambiguous digests must not publish even an initial partial or undo.
    duplicate=dict(items[3],level=65,nickname='合成重複')
    for start,rows in [(seed,items),(base,items),(mixed,changed)]:
        load(stock(start,'14:25'),'14:25')
        sync(rows+[duplicate,duplicate],list(range(7))+[None,None])
        propose()
        before=ev('({...localStorage})')
        loc('#review-adopt').click()
        page.wait_for_function('PokeF4CIntegratedUI.status().problem')
        assert loc('#review-dialog').is_visible() and ev('({...localStorage})')==before
    roster=[individual(n) for n in ['ジバコイル','ライチュウ','デデンネ','ゲンガー','サーナイト','ニンフィア']]
    roster[0]['skillLevel']=2
    load({**seed,BOX:json.dumps(dict(box,items=roster))},'00:10')
    propose()
    state=stock(adopt(),'14:00')
    inv=json.loads(state[STOCK])
    inv['currentInventory']['values']={k:(180 if 'リンゴ' in k else 20) for k in inv['currentInventory']['values']}
    state[STOCK]=json.dumps(inv)
    load(state,'14:00')
    roster[0].update(skillLevel=6,level=55)
    sync(roster,list(range(6)))
    propose()
    def advice(prefix):
        assert loc(prefix+' [data-slot=evening]').count()
        assert '鍋拡張の参考' not in loc(prefix).inner_text()
        return loc(prefix+' [data-slot=evening] .meal').inner_text()
    reviewed=advice('#review-dialog')
    state=adopt()
    assert advice('#slots')==reviewed
    load(state,'14:00')
    assert advice('#slots')==reviewed
    print('latest Box, removed pot advice and atomic refusal PASS')
    browser.close()
server.shutdown()
print('18 mobile PASS')
