"""M04: install the actual accepted v172 worker, then migrate at the Pages project path."""
import json
import subprocess
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
V172 = 'f95ff07c099aded5f75e6fb07a483ceb7b928b82'
PREFIX = '/pokesleep-strategy/'
LEGACY = 'e7-preview/'
WORKER = 'e7-sw-v50.js'
MANIFEST = 'e7-manifest-v50.webmanifest'


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path.startswith('/sibling-pwa/'):
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript' if path.endswith('.js') else 'text/html')
            self.end_headers()
            self.wfile.write(b'' if path.endswith('.js') else b'<title>Sibling test app</title>')
            return
        if not path.startswith(PREFIX):
            self.send_error(404)
            return
        self.path = '/' + self.path[len(PREFIX):]
        self.directory = str(ROOT if self.server.released else self.server.prior)
        if self.server.fail_asset and path == PREFIX + 'app/e7-select.css':
            self.send_error(503)
            return
        try:
            return super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass


def manifest_identity(page):
    url, data = page.evaluate("""async()=>{
     const url=document.querySelector('link[rel=manifest]').href;
     return [url,await (await fetch(url)).json()];
    }""")
    start = urljoin(url, data['start_url'])
    parsed = urlsplit(start)
    return urljoin(f'{parsed.scheme}://{parsed.netloc}/', data['id']), start, urljoin(url, data['scope'])


with tempfile.TemporaryDirectory() as prior, ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
    files = ['index.html', 'e7-preview', 'src', 'f1', 'f3', 'f4', 'f5']
    with subprocess.Popen(['git', 'archive', V172, *files], cwd=ROOT, stdout=subprocess.PIPE) as archive:
        subprocess.run(['tar', 'xf', '-', '-C', prior], stdin=archive.stdout, check=True)
        assert archive.wait() == 0
    server.prior = Path(prior)
    server.released = False
    server.fail_asset = False
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    base = origin + PREFIX
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
        context = browser.new_context(viewport={'width':393,'height':852})
        sibling = context.new_page()
        sibling.goto(origin + '/sibling-pwa/')
        sibling.evaluate("""async()=>{
          await navigator.serviceWorker.register('worker.js');
          await navigator.serviceWorker.ready;
          await caches.open('sibling-cache');
          localStorage.setItem('sibling-fixture','preserved');
        }""")
        existing = context.new_page()
        existing.goto(base + LEGACY)
        existing.wait_for_function('!!navigator.serviceWorker.controller')
        assert existing.locator('meta[name=application-version]').get_attribute('content') == 'v172'
        old_identity, old_start, old_scope = manifest_identity(existing)
        assert old_start == old_scope == base + LEGACY
        fixtures = {
            'pokesleep-strategy-e7-box-v1': json.dumps({'version':1,'items':[]}),
            'pokesleep-strategy-f4c-v112:prep-skills:2026-12-07:fixture': json.dumps({'potExtra':20,'tastyExtra':35}),
            'pokesleep-strategy-f4c-v112:actual-skills:2026-12-07:fixture': json.dumps({'potExtra':4,'tastyExtra':10}),
        }
        existing.evaluate("""async entries=>{
          for(const [key,value] of Object.entries(entries))localStorage.setItem(key,value);
          await caches.open('pokesleep-strategy-sprites-fixture');
        }""", fixtures)
        server.released = True
        server.fail_asset = True
        app = context.new_page()
        app.goto(base + '?tab=box#saved')
        app.locator('#view-box').wait_for()
        app.wait_for_function("""async()=>{
         const registration=await navigator.serviceWorker.getRegistration(location.href);
         return !!registration && !registration.installing;
        }""")
        assert app.evaluate('!navigator.serviceWorker.controller')
        # A root precache failure cannot remove the working v172 generation.
        context.set_offline(True)
        existing.reload()
        assert existing.locator('meta[name=application-version]').get_attribute('content') == 'v172'
        context.set_offline(False)
        server.fail_asset = False
        app.reload()
        app.wait_for_function('navigator.serviceWorker.controller?.scriptURL === new URL("e7-sw-v50.js",location.href).href')
        assert app.url == base + '?tab=box#saved'
        assert manifest_identity(app) == (old_identity,base,base)
        app_manifest = json.loads(app.request.get(base + LEGACY + MANIFEST).text())
        assert urljoin(base + LEGACY, app_manifest['start_url']) == base
        assert app_manifest['id'] == './U5_Integrated_20261109_v50_E7.html'
        # Publish the legacy worker but keep the old client on its installed generation.
        existing.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        existing.wait_for_function('async()=>!!(await navigator.serviceWorker.ready).waiting')
        existing.reload()
        assert existing.locator('meta[name=application-version]').get_attribute('content') == 'v172'
        existing.close()
        app.wait_for_function("""async scope=>{
         const reg=(await navigator.serviceWorker.getRegistrations()).find(r=>r.scope===scope);
         return reg?.active?.state==='activated' && !reg.waiting && !reg.installing;
        }""", arg=old_scope)
        context.set_offline(True)
        legacy_launch = context.new_page()
        legacy_launch.goto(base + LEGACY + '?tab=prep#saved')
        assert legacy_launch.url == base + '?tab=prep#saved'
        legacy_launch.locator('#view-prep').wait_for()
        assert legacy_launch.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        legacy_launch.close()
        app.close()
        app = context.new_page()
        app.goto(base)
        for tab in ('plan','prep','box'):
            app.locator('#tab-' + tab).click()
            app.wait_for_function('(tab)=>document.documentElement.dataset.activeTab===tab', arg=tab)
        assert sibling.evaluate("""async()=>[
         localStorage.getItem('sibling-fixture'),await caches.has('sibling-cache'),
         await caches.has('pokesleep-strategy-sprites-fixture'),
         (await navigator.serviceWorker.getRegistration()).scope
        ]""") == ['preserved',True,True,origin+'/sibling-pwa/']
        context.set_offline(False)
        fresh = browser.new_page()
        fresh.goto(base)
        fresh.wait_for_function('!!navigator.serviceWorker.controller')
        assert manifest_identity(fresh) == (old_identity,base,base)
        assert fresh.request.get(base + LEGACY + 'e7-select.js').status == 404
        browser.close()
    server.shutdown()
