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
    browser.close()
server.shutdown()
