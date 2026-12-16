"""Real F4 -> F5 -> interrupted undo, reloaded on the standalone Prep screen."""
from preview_browser_f4c_v112 import BASE, seed, server, sync_playwright

pending = 'pokesleep-strategy-f4c-v112:undo-pending'
prep = BASE.replace('U3_Strategy_UI', 'U2_Prep_Local_Ingredients').replace('00:10', '14:00') + '&eventId=manual%3A2026-11-16'
during = BASE.replace('00:10', '14:00')


def snapshot(page):
    return page.evaluate('({...localStorage})')


def adopt(page, action):
    page.wait_for_function('window.PokeF4CIntegratedUI?.status().identityReady')
    page.locator('#e3-next[data-action="'+action+'"]').click()
    page.locator('#review-adopt').click(timeout=90000)
    page.locator('#review-dialog').wait_for(state='hidden')


def verify(browser):
    p = browser.new_page(timezone_id='Asia/Tokyo')
    p.goto(BASE)
    p.evaluate('d=>{localStorage.clear();Object.assign(localStorage,d)}', seed)
    p.reload()
    adopt(p, 'F4C_PROPOSE')
    p.goto(prep)
    p.locator('#btn-inventory').click()
    p.locator('#inventory-panel input[data-key=apple]').fill('74')
    p.locator('#save-inventory').click()
    p.wait_for_function("""()=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>k.endsWith(':timeline'))])
        .currentInventory.values['とくせんリンゴ']===74""")
    p.goto(during)
    adopt(p, 'F5_REPROPOSE')
    assert any(k.startswith('pokesleep-strategy-f5-v119:partial:') for k in snapshot(p))
    p.locator('#m5-prep-skills-open').click()
    p.locator('#m5-current-pot-extra').fill('14')
    p.locator('#m5-current-tasty-extra').fill('22')
    p.locator('#m5-current-tasty-extra').press('Enter')
    p.locator('#e3-undo').click()
    p.evaluate("""key=>{
      sessionStorage.cuts='[]';
      sessionStorage.removeItem('undoDone');
      for(const op of ['setItem','removeItem']){
        const original=Storage.prototype[op];
        Storage.prototype[op]=function(...args){
          original.apply(this,args);
          if(this!==localStorage)return;
          if(localStorage[key])sessionStorage.cuts=JSON.stringify([...JSON.parse(sessionStorage.cuts),{...localStorage}]);
          // Capture all keys before U3 reload refreshes the event catalog timestamp.
          if(op==='removeItem'&&args[0]===key)sessionStorage.undoDone=JSON.stringify({...localStorage});
        };
      }
    }""", pending)
    p.locator('#e7-feedback-ok').click()
    p.wait_for_function('k=>JSON.parse(sessionStorage.cuts).length>=2&&!localStorage[k]',arg=pending)
    cuts = p.evaluate('JSON.parse(sessionStorage.cuts)')
    done = p.evaluate('JSON.parse(sessionStorage.undoDone)')
    assert pending not in done
    assert cuts[0] != cuts[-1]
    for index, state in enumerate([cuts[0], cuts[-1]]):
        expected = done if index else {k:v for k,v in state.items() if k!=pending}
        q = browser.new_page(timezone_id='Asia/Tokyo')
        q.goto(BASE.split('/app/')[0]+'/app/e7-select.css')
        q.evaluate('d=>Object.assign(localStorage,d)',state)
        q.goto(prep)
        q.wait_for_function('k=>!localStorage[k]',arg=pending,timeout=6000)
        assert snapshot(q)==expected
        q.reload()
        assert snapshot(q)==expected
        q.close()
    print('standalone U2 F5 journal before/after write and reload PASS')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        try:
            verify(browser)
        finally:
            browser.close()
            server.shutdown()
