"""Isolated browser, synthetic data, real root service worker."""
import json
from preview_browser_f4c_v112 import BASE, seed, server, sync_playwright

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
    for frame_id in [None, 'view-prep', 'view-plan', 'view-box']:
        doc = page if not frame_id else page.frame_locator('#' + frame_id)
        doc.locator('link[href$="e7-feedback-v66.css"]').wait_for(state='attached')
        assert doc.locator('html').evaluate("""root => {
          const probe = root.ownerDocument.createElement('button');
          root.ownerDocument.body.append(probe);
          const transparent = [...root.ownerDocument.querySelectorAll('*')].every(
            el => getComputedStyle(el).webkitTapHighlightColor === 'rgba(0, 0, 0, 0)');
          probe.remove();
          return transparent;
        }""")
    for width in (320, 360, 393):
        page.set_viewport_size({'width': width, 'height': 640})
        page.evaluate("E7Settings.open('player')")
        version = page.locator('#e7-running-version')
        assert not version.is_visible()
        page.locator('#e7-settings-close').click()
        page.evaluate("E7Settings.open('backup')")
        assert version.text_content() == page.locator('meta[name=application-version]').get_attribute('content') == 'v211'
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
    # Fail closed offline. Restore only bytes pinned by the installation.
    # Chromium may keep the SW network alive in an offline page context.
    handler = server.RequestHandlerClass
    def unavailable(request, address, srv):
        request.close()
    server.RequestHandlerClass = unavailable
    assert page.evaluate("""async()=>{
      const cache=await caches.open('pokesleep-strategy-root-v211');
      const file='app/e7-proposal-worker.js';
      return await cache.delete(file)&&(await fetch(file)).status===503;
    }""")
    server.RequestHandlerClass = handler
    context.set_offline(False)
    assert page.evaluate("""async()=>{
      const cache=await caches.open('pokesleep-strategy-root-v211');
      const {hashes}=await (await cache.match('.installed-sha256')).json();
      for(const file of ['app/e7-proposal-worker.js','index.html','f4/f4-c-auto-v112.js']){
        await cache.delete(file);
        const results=await Promise.all([fetch(file),fetch(file)]);
        if(!results.every(r=>r.ok))return false;
        const bytes=await (await cache.match(file)).arrayBuffer();
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        if(hashes[new URL(file,location).href]!==Array.from(new Uint8Array(hash),
          b=>b.toString(16).padStart(2,'0')).join(''))return false;
      }
      return true;
    }""")
    context.set_offline(True)
    page.reload()
    page.wait_for_function('window.E7Settings && window.PokeCollection')
    context.set_offline(False)
    # Generate two independent ledgers for exactly the same synthetic Box.
    source = context.new_page()
    source.goto(BASE.split('/app/')[0]+'/?tab=plan&previewNow=2026-11-16T00:10')
    strategy=source.frame_locator('#view-plan')
    def fresh():
        source.evaluate("d=>{localStorage.clear();Object.assign(localStorage,d)}",seed)
        source.reload()
        source.wait_for_function("document.getElementById('view-plan').contentWindow.PokeF4CIntegratedUI?.status().identityReady")
        return source.evaluate("({...localStorage})")
    ledger = 'pokesleep-strategy-f4c-v112:box-ledger'
    first = fresh()
    strategy.locator('#e3-next').click()
    strategy.locator('#review-adopt').click()
    strategy.locator('#review-dialog').wait_for(state='hidden')
    adopted = source.evaluate("({...localStorage})")
    assert any(k.startswith('pokesleep-strategy-f4c-v112:plan:') for k in adopted)
    other = fresh()
    source.close()
    assert first[ledger] != other[ledger]
    page.reload()
    page.wait_for_function('window.E7Settings')
    page.evaluate("E7Settings.open('backup')")
    before = page.evaluate("({...localStorage})")
    crossed = json.loads(adopted[ledger])
    rows = crossed['ledger']['entries']
    rows[0]['id'],rows[1]['id'] = rows[1]['id'],rows[0]['id']
    for candidate,valid in [(None,False),(other[ledger],False),(json.dumps(crossed),False),(adopted[ledger],True)]:
        records = {**adopted,ledger:candidate}
        backup = dict(format='pokesleep-strategy-backup',version=1,exportedAt='2026-11-16T00:10:00Z',
                      records=[dict(key=k,value=v) for k,v in records.items() if v is not None])
        page.locator('#e7-settings-import-file').set_input_files({
            'name':'check.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
        page.wait_for_function("""()=>!document.querySelector('#e7-settings-restore').disabled||
            document.querySelector('#e7-backup-status').textContent""")
        assert page.locator('#e7-settings-restore').is_enabled()==valid
        assert page.evaluate("({...localStorage})")==before
    print('adopted Box mapping, missing ledger, different adoption and swapped IDs PASS')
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
