"""Run synthetic storage and worker failures against real Chromium proposals."""
import json
from preview_browser_ui01 import (isolated, ORIGIN, STOCK, BEFORE, DURING, BUSY, BOX, REVIEW,
    fixture, open_plan, server, sync_playwright, expect)

def check(browser):
    ctx=isolated(browser,viewport={'width':320,'height':740})
    page=ctx.new_page()
    other=ctx.new_page()
    other.goto(ORIGIN+'/e7-manifest-v50.webmanifest')
    def read():
        return other.evaluate('({...localStorage})')
    def start(data,now=BEFORE):
        v=open_plan(page,data,now,True)
        v.locator('#e3-next').click()
        v.wait_for_function('window.framesSeen?.length>=6')
        assert page.locator(BUSY).is_visible()
        return v
    def refused(saved):
        page.locator(BUSY).wait_for(state='detached')
        assert not page.locator(REVIEW).count()
        assert read()==saved,[k for k in saved.keys()|read().keys() if saved.get(k)!=read().get(k)]
        assert page.evaluate('!document.querySelector("#e3-next").disabled || document.querySelector("#e3-next").hidden')
    # Create an actual adopted baseline before editing the inventory.
    v=start(fixture(9,BEFORE))
    v.locator('#review-adopt').click()
    expect(v.locator(REVIEW)).to_have_count(0)
    seed=read()
    stock=json.loads(seed[STOCK])
    stock['currentInventory'].update(revision='new')
    stock['currentInventory']['values']['とくせんリンゴ']-=1
    seed[STOCK]=json.dumps(stock)
    ledger=next(k for k in seed if k.endswith('box-ledger'))
    plan=next(k for k in seed if 'f4c-v112:plan:' in k)
    selected=next(k for k in seed if k.endswith(':selected'))
    excluded=dict(json.loads(seed[BOX]),excludedIds=[json.loads(seed[ledger])['ledger']['entries'][0]['id']])
    for key,value in [(BOX,seed[BOX]+' '),(BOX,json.dumps(excluded)),(ledger,seed[ledger]+' '),
                      (STOCK,seed[STOCK]+' '),(plan,seed[plan]+' '),
                      ('pokesleep-strategy-f4c-v112:sleep-template-global-v126','{}'),(selected,None)]:
        start(seed)
        saved=read()
        if value is None:
            del saved[key]
        else:
            saved[key]=value
        other.evaluate('([k,v])=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v)',[key,value])
        refused(saved)
        print('conflict',key)
    # An adopted partial plan is also an exact raw input for the next request.
    v=start(fixture(18,DURING),DURING)
    v.locator('#review-adopt').click()
    expect(v.locator(REVIEW)).to_have_count(0)
    partial=read()
    key=next(k for k in partial if 'f5-v119:partial:' in k)
    stock=json.loads(partial[STOCK])
    stock['currentInventory'].update(revision='next')
    stock['currentInventory']['values']['とくせんリンゴ']-=1
    partial[STOCK]=json.dumps(stock)
    start(partial,DURING)
    saved=read()
    saved[key]+=' '
    other.evaluate('([k,v])=>localStorage.setItem(k,v)',[key,saved[key]])
    refused(saved)
    print('partial raw conflict PASS')
    for now,end in [(BEFORE,'2026-11-16T04:00'),(DURING,'2026-11-18T12:41'),
                    ('2026-11-18T11:59','2026-11-18T12:00'),(DURING,'2026-11-23T04:00')]:
        v=start(fixture(18,now),now)
        saved=read()
        v.evaluate("t=>history.replaceState(null,'','?previewNow='+t)",end)
        refused(saved)
        assert v.evaluate('PokeF4CIntegratedUI.status().problem')
        print('boundary',end)
    v=open_plan(page,fixture(9,BEFORE),BEFORE,True)
    saved=read()
    v.evaluate('()=>{window.Real=Worker}')
    v.evaluate('()=>{window.Worker=class {constructor(){throw Error("init")}}}')
    v.locator('#e3-next').click()
    expect(v.locator('#e3-warning')).to_contain_text('作戦を計算できません')
    refused(saved)
    # Release checks precede result and job checks. Exercise both gates.
    for code in ["this.onmessage({data:{id:d.id}})",
                 "this.onmessage({data:{id:d.id-1,result:{status:'BLOCKED',reason:'old'}}})"]:
        v.evaluate('()=>{window.Worker=class {terminate(){} postMessage(d){'+code+'}}}')
        v.locator('#e3-next').click()
        expect(v.locator('#e3-warning')).to_have_text('更新を確認できません。すべての作戦室を閉じてから開き直してください。')
        refused(saved)
        assert v.evaluate('document.activeElement.id')=='e3-next'
    for code in ["throw Error('post')","this.onerror()","this.onmessageerror()",
                 "this.onmessage({data:{generation:d.generation,id:d.id}})","this.onmessage({data:{generation:d.generation,id:d.id-1,result:{status:'BLOCKED',reason:'old'}}})"]:
        v.evaluate('()=>{window.Worker=class {terminate(){} postMessage(d){'+code+'}}}')
        v.locator('#e3-next').click()
        expect(v.locator('#e3-warning')).to_contain_text('作戦を計算できません')
        refused(saved)
        assert v.evaluate('document.activeElement.id')=='e3-next'
    v.evaluate('()=>{window.Worker=Real}')
    v.locator('#e3-next').click()
    v.wait_for_function('window.framesSeen?.length>=4')
    old=v.evaluate('''()=>{window.old=lastWorker.onmessage;window.oldId=input.id;
        dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));
        dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));return oldId}''')
    refused(saved)
    v.locator('#e3-next').click()
    v.wait_for_function('window.input.id>'+str(old))
    v.evaluate('old({data:{id:oldId}})')
    expect(v.locator(REVIEW)).to_be_visible(timeout=15000)
    assert read()==saved
    v.locator('#review-cancel').click()
    v.locator('#e3-next').click()
    v.wait_for_function('window.input.id>'+str(old+1))
    assert read()==saved
    page.reload()
    page.locator('#e3-next[data-action="F4C_PROPOSE"]:enabled').wait_for()
    refused(saved)
    print('init/error/messageerror/malformed/stale/retry/pagehide/reload PASS')
    page.emulate_media(reduced_motion='reduce')
    v=open_plan(page,fixture(9,BEFORE,0),BEFORE,True)
    v.locator('#e3-next').click()
    expect(page.locator('#e3-warning')).to_contain_text('ヒーラー')
    assert v.evaluate('new Set(framesSeen).size===1 && framesSeen[0]==="none"')
    assert not page.locator(BUSY).count()
    print('reduced motion and actual refusal PASS')
    ctx.close()

if __name__=='__main__':
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch()
            check(browser)
            browser.close()
    finally:
        server.shutdown()
