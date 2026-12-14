"""Local synthetic U3 + real Worker. No private inputs."""
from preview_browser_f4c_v112 import BASE, seed, items, event, inventory, server, sync_playwright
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
    for legacy in [False,True]:
        state=stock(base,'14:00')
        if legacy:
            original=dict(root)
            del original['abilitySnapshot']
            state[pk]=json.dumps(original)
        load(state,'14:00')
        rows=copy.deepcopy(items)
        for level in [51,53]:
            rows[active]['level']=level
            sync(rows,list(range(len(rows))))
            assert 'スキルLv.' not in loc('#slots').inner_text()
            assert ev('k=>localStorage[k]',pk)==state[pk]
            propose()
            state=adopt()
            partial=json.loads(next(v for k,v in state.items() if 'f5-v119:partial:' in k))
            snap=partial['abilitySnapshot']
            assert partial['slots'][1]['energyForecast']==root['slots'][1]['energyForecast']
            assert snap['entries'][snap['refs'][2][0]][2]==50
            assert all(snap['entries'][n][2]==level for t in snap['refs'][3:] for n in t if snap['entries'][n][0]==ids[active])
            print('legacy / level / snapshot chars',legacy,level,len(json.dumps(snap,ensure_ascii=False,separators=(',',':'))))
        keep=[i for i in range(len(rows)) if i!=active]
        sync([rows[i] for i in keep],keep)
        propose()
        state=adopt()
        partial=json.loads(next(v for k,v in state.items() if 'f5-v119:partial:' in k))
        assert partial['slots'][2]['teamIds']==root['slots'][2]['teamIds']
        assert all(ids[active] not in w['teamIds'] for w in partial['slots'][3:])
    # The evening party spans midnight without a collection. Upgrade each
    # member so every continuing night member has a distinct calculation row.
    load(stock(base,'20:00'),'20:00')
    rows=[dict(row,level=55,skillLevel=min(row['skillLevel']+1,6)) for row in items]
    sync(rows,list(range(len(rows))))
    propose()
    state=adopt()
    partial=json.loads(next(v for k,v in state.items() if 'f5-v119:partial:' in k))
    snap=partial['abilitySnapshot']
    assert set(partial['slots'][3]['teamIds']) & set(partial['slots'][4]['teamIds'])
    assert all(snap['entries'][r][2]==50 for r in snap['refs'][3])
    assert all(snap['entries'][r][2]==55 for r in snap['refs'][4])
    assert partial['slots'][3]['energyForecast']['spread']['skill']==0
    next_day=stock(state,'01:00')
    next_day[STOCK]=next_day[STOCK].replace('2026-11-16T01','2026-11-17T01')
    ev('d=>{localStorage.clear();Object.assign(localStorage,d)}',next_day)
    page.goto(BASE.replace('2026-11-16T00:10','2026-11-17T01:00'))
    propose()
    later=adopt()
    after=json.loads(next(v for k,v in later.items() if 'f5-v119:partial:' in k))
    assert after['slots'][3]['energyForecast']==partial['slots'][3]['energyForecast']
    browser.close()
server.shutdown()
print('18 mobile PASS')
