"""Isolated browser, synthetic data, real root service worker."""
from preview_browser_f4c_v112 import BASE, server, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    context = browser.new_context(viewport={'width': 320, 'height': 640}, timezone_id='Asia/Tokyo')
    page = context.new_page()
    page.goto(BASE.split('/app/')[0] + '/')
    page.wait_for_function('window.E7Settings && window.PokeF1SkillValues && window.PokeCollection')
    page.evaluate('async()=>{await navigator.serviceWorker.ready}')
    assert page.evaluate("""async()=>!!await caches.match('f4/f4-collection-v197.js')""")
    context.set_offline(True)
    page.reload()
    page.wait_for_function('window.E7Settings && window.PokeF1SkillValues && window.PokeCollection')
    for width in (320, 360, 393):
        page.set_viewport_size({'width': width, 'height': 640})
        page.evaluate("E7Settings.open('player')")
        version = page.locator('#e7-running-version')
        assert not version.is_visible()
        page.locator('#e7-settings-close').click()
        page.evaluate("E7Settings.open('backup')")
        assert version.text_content() == page.locator('meta[name=application-version]').get_attribute('content') == 'v197'
        assert version.evaluate("e=>getComputedStyle(e).fontSize") == '12px'
        title, label, close = [page.locator('#e7-'+name).bounding_box()
                               for name in ('settings-title','running-version','settings-close')]
        assert title['x']+title['width'] <= label['x'] < label['x']+label['width'] <= close['x']
        assert close['x']+close['width'] <= width
        page.locator('#e7-settings-close').click()
    print('offline root, cached kernel and modal version at 320/360/393 CSS px PASS')
    # An unversioned request must be rejected before reading calculation inputs.
    result = page.evaluate("""() => new Promise((resolve,reject)=>{
      const worker=new Worker('app/e7-proposal-worker.js');
      worker.onerror=reject;
      worker.onmessage=e=>{worker.terminate();resolve(e.data)};
      worker.postMessage({id:123});
    })""")
    assert result['id'] == 123 and result['generation'] == page.evaluate('strategyGeneration')
    assert result['result'] == {'status': 'BLOCKED', 'reason': 'RELEASE_MISMATCH'}
    # Even online, a missing executable cannot be replaced by an arbitrary
    # network generation. Only the isolated test context's cache is touched.
    context.set_offline(False)
    assert page.evaluate("""async()=>{
      const cache=await caches.open('pokesleep-strategy-root-v197');
      const file='app/e7-proposal-worker.js';
      return await cache.delete(file)&&(await fetch(file)).status===503;
    }""")
    page.add_init_script("""{
      const send=ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage=function(request,ports){
        if(request.type==='strategy-generation')ports[0].postMessage('old');
        else send.call(this,request,ports);
      };
    }""")
    page.reload()
    page.wait_for_function("document.body.innerText.includes('開き直し')")
    assert not page.locator('#view-plan').count()
    print('worker request, cache miss and incompatible controller PASS')
    browser.close()
server.shutdown()
