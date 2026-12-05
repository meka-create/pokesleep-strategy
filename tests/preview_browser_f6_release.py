"""Exercise official entry, existing app update and offline on the Pages project path."""
import functools
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PREFIX = '/pokesleep-strategy'
APP = '/e7-preview/'
version_tag = re.search(r'<meta name="application-version" content="(v[0-9]+)">', (ROOT / 'index.html').read_text())
assert version_tag
version = version_tag[1]
worker_path = ROOT / 'e7-preview/e7-sw-v50.js'
cache_name = re.search(r"^const CACHE='([^']+)';", worker_path.read_text(), re.MULTILINE)[1]
prior_cache = cache_name.removesuffix('-v167-f6-release') if version == 'v167' else 'pokesleep-strategy-e7-prior-release-fixture'
assert prior_cache != cache_name
release = False
fail_precache = False


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith(PREFIX + '/'):
            self.send_error(404)
            return
        self.path = self.path[len(PREFIX):]
        if fail_precache and path == PREFIX + APP + 'e7-select.css':
            self.send_error(503)
            return
        if not release and path in (PREFIX + APP, PREFIX + APP + 'index.html'):
            html = (ROOT / 'e7-preview/index.html').read_text()
            body = html.replace(version_tag[0], '').encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(body)
            return
        if not release and path == PREFIX + APP + 'e7-sw-v50.js':
            worker = (ROOT / 'e7-preview/e7-sw-v50.js').read_text()
            body = worker.replace(cache_name, prior_cache, 1).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript')
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


def wait_for(page, expression):
    # Await actual booleans. A pending Promise must never count as success.
    for _ in range(100):
        if page.evaluate(expression):
            return
        page.wait_for_timeout(150)
    raise AssertionError(expression)


with ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(ROOT))) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}{PREFIX}/'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
        context = browser.new_context(viewport={'width': 393, 'height': 852})
        existing = context.new_page()
        existing.goto(base + 'e7-preview/')
        existing.wait_for_function('!!navigator.serviceWorker.controller')
        manifest = existing.evaluate("""async()=>{
          const url=document.querySelector('link[rel=manifest]').href;
          return [url,await (await fetch(url)).json()];
        }""")
        existing.evaluate("""async()=>{
          localStorage.setItem('pokesleep-strategy-e7-box-v1', '{"version":1,"items":[]}');
          localStorage.setItem('pokesleep-strategy-old-root-fixture','prototype');
          await caches.open('old-root-fixture');
        }""")
        assert existing.locator('meta[name=application-version]').count() == 0
        release = True
        fail_precache = True
        assert existing.evaluate("""async()=>{
          const registration=await navigator.serviceWorker.ready;
          await registration.update();
          const worker=registration.installing;
          if (!worker) return !registration.waiting;
          return await new Promise(resolve=>{
            const check=()=>{
              if(worker.state==='redundant'||worker.state==='installed')
                resolve(worker.state==='redundant');
            };
            worker.addEventListener('statechange',check);
            check();
          });
        }""")
        context.set_offline(True)
        existing.reload()
        assert existing.locator('meta[name=application-version]').count() == 0
        context.set_offline(False)
        fail_precache = False
        existing.evaluate('async()=>{const registration=await navigator.serviceWorker.ready; await registration.update()}')
        wait_for(existing, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        old_js = existing.evaluate("async()=>await (await fetch('e7-select.js')).text()")
        # Keep a same-origin page outside the installed worker scope to observe activation.
        monitor = context.new_page()
        monitor.goto(base + 'README.md')
        existing.close()
        wait_for(monitor, """async()=>{
          const names=(await caches.keys()).filter(k=>k.startsWith('pokesleep-strategy-e7-'));
          return names.length===1&&names[0]===EXPECTED_CACHE;
        }""".replace('EXPECTED_CACHE', repr(cache_name)))
        app = context.new_page()
        app.goto(base + '?tab=box#saved')
        app.wait_for_url(base + 'e7-preview/?tab=box#saved')
        assert app.locator('html').get_attribute('data-active-tab') == 'box'
        assert app.evaluate("""()=>localStorage.getItem('pokesleep-strategy-e7-box-v1')""") == '{"version":1,"items":[]}'
        assert app.evaluate("()=>localStorage.getItem('pokesleep-strategy-old-root-fixture')") == 'prototype'
        assert app.evaluate("async()=>await caches.has('old-root-fixture')")
        assert app.evaluate("""async()=>{
          const url=document.querySelector('link[rel=manifest]').href;
          return [url,await (await fetch(url)).json()];
        }""") == manifest
        assert app.evaluate("async()=>await (await fetch('e7-select.js')).text()") == old_js
        context.set_offline(True)
        app.close()
        app = context.new_page()
        app.goto(base + 'e7-preview/')
        app.locator('#tab-box').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == version
        fresh = browser.new_page()
        fresh.goto(base + '?tab=prep')
        fresh.wait_for_url(base + 'e7-preview/?tab=prep')
        for tab in ('plan', 'prep', 'box'):
            fresh.locator('#tab-' + tab).click()
            fresh.wait_for_function('(tab)=>document.documentElement.dataset.activeTab===tab', arg=tab)
        browser.close()
    server.shutdown()
