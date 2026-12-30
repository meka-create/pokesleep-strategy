"""M04: install the actual accepted v172 worker, then migrate at the Pages project path."""
from io import BytesIO
import json
import hashlib
import subprocess
from zipfile import ZipFile
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urljoin, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
V172 = 'f95ff07c099aded5f75e6fb07a483ceb7b928b82'
V173 = '5c25b119e98f08202c41fc2449c6497d88434934'
V182 = '74c9d6ecd31eb4fb50e7e8b1b4a9ec2408565995'
V183 = '75ec16f567e8973ae544f6037026920a0061d562'
V184 = '5bc507bc36c41db729a1f25674151fe7fbc63fa2'
V185 = 'e22b3a16ec8214145c9523cc3dcce3e3131a883e'
V186 = '2efd57bc2fa59d2ce6f8e4cdb9396423586fe5a4'
V187 = '5b8fa4d55d9c60589101d67e277bcec3fcc9deae'
V188 = 'da71834a7837009561bdb92ed5f9e9dc887fd882'
V189 = '6348e80f3f0654236a106dffa1098d937ee0d482'
V190 = '971aaa68e0e8ba6e67a3219efd22481ed856bc68'
V192 = 'cf2050fe8d7f74402adf5aae7f375428ceee582e'
V191 = 'a004e7ad19252eabb3465665df8355fb4b1595e6'
PREFIX = '/pokesleep-strategy/'
LEGACY = 'e7-preview/'
WORKER = 'e7-sw-v50.js'
MANIFEST = 'e7-manifest-v50.webmanifest'


class ReleaseServer(ThreadingHTTPServer):
    # Permit Chromium's concurrent precache requests to queue on Windows too.
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    # Reuse loopback connections for the repeated asset requests.
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path.startswith('/sibling-pwa/'):
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript' if path.endswith('.js') else 'text/html')
            body = b'' if path.endswith('.js') else b'<title>Sibling test app</title>'
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if not path.startswith(PREFIX):
            self.send_error(404)
            return
        self.path = '/' + self.path[len(PREFIX):]
        release = self.server.releases[self.server.stage]
        if 'If-Modified-Since' in self.headers:
            del self.headers['If-Modified-Since']
        if self.server.fail_asset and path == PREFIX + 'app/e7-select.css':
            self.send_error(503)
            return
        try:
            if release is ROOT:
                self.directory = str(ROOT)
                return super().do_GET()
            name = unquote(path[len(PREFIX):])
            if not name or name.endswith('/'):
                name += 'index.html'
            body = release.get(name)
            if body is None:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(name))
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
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


def wait_for_state(page, expression, arg=None):
    # Evaluate the resolved boolean on each attempt, including asynchronous state.
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if page.evaluate(expression, arg):
            return
        page.wait_for_timeout(25)
    raise AssertionError(expression)


def extract(commit, destination, files):
    # Serve the exact archived bytes without writing and reopening thousands of files.
    raw = subprocess.check_output(['git', 'archive', '--format=zip', '-0', commit, *files], cwd=ROOT)
    with ZipFile(BytesIO(raw)) as archive:
        for entry in archive.infolist():
            if not entry.is_dir():
                destination[entry.filename] = archive.read(entry)


with ReleaseServer(('127.0.0.1', 0), Handler) as server:
    prior, bridge, accepted, accepted183, accepted184 = [{} for _ in range(5)]
    (released185, released186, released187, released188, released189, released190, released191,
     released192, released193, released194, released195, released196, released197, released198, released199, released200, released201, released202, released203, released204, released205, released206, released207, released208, released209, released210, released211, released212, released213) = [
        {} for _ in range(29)]
    extract(V172, prior, ['index.html', 'e7-preview', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V173, bridge, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                           'e7-preview', 'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V182, accepted, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                             'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V183, accepted183, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V184, accepted184, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V185, released185, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V186, released186, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V187, released187, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V188, released188, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V189, released189, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V190, released190, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V191, released191, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract(V192, released192, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('790206905114e2fa665346f42fdfbb68333f75af', released193, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('d3a819a89f83277bd1bc945a90ff13206561c672', released194, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('848f7160fec18c80cde48d6654131d6f78028e3e', released195, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('3456a8612eaea725d0e786d401c2c79aae948ca5', released196, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('ddd93dabad75bf72617a6bfe07d02d95e8023bc0', released197, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('fe9752994e68dfed3f50e10682239c1530a9b163', released198, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('9996725f256422e0dabd728a7d0eba64bf9a5775', released199, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('acb36f4766cfa0ac16817ff6fa6caa16eb5a913e', released200, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('e6c0baba95c530fe2018760e6aa546287d913bc4', released201, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('df887ccb4b685fa1e7a7ed44a37e507f349cc027', released202, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('12023bf9e15f613ff1e2559efa5c17b93efeb667', released203, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('462fe3fd98712b8ac048e2998c480805d4075aa8', released204, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('30a05d16ec3dafd44fbfe1e5b848bf43a9e9c492', released205, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('9ffb84d7e1a8d180eb10b206dcef6bdb474a2bfa', released206, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('08d57f7f6996d37291c74acb266f6b385ca07a9e', released207, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('4eda738de761aa54a50650cd43477cf60b8a0da3', released208, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('e91e2c10ad53efb66e31d1d5e204654f218180d2', released209, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('27ff55705ea799d62c3e1ecaa09ace0af348bc77', released210, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('2d43be0b2fb0e956c8e6bdf53ef99a125ca84629', released211, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('0cc213c785ec1b82eb399bc66c3789347461e2d4', released212, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    extract('0000f0244f54d9f2e63f8bd5cc635775009d2194', released213, ['index.html', 'e7-sw-v50.js', 'e7-manifest-v50.webmanifest',
                               'app', 'src', 'f1', 'f3', 'f4', 'f5'])
    server.releases = [prior, bridge, accepted, accepted183, accepted184, released185, released186, released187, released188, released189, released190, released191, released192, released193, released194, released195, released196, released197, released198, released199, released200, released201, released202, released203, released204, released205, released206, released207, released208, released209, released210, released211, released212, released213, ROOT]
    server.stage = 0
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
        server.stage = 1
        server.fail_asset = True
        app = context.new_page()
        app.goto(base + '?tab=box#saved')
        app.locator('#view-box').wait_for()
        wait_for_state(app, """async()=>{
         const registration=await navigator.serviceWorker.getRegistration(location.href);
         return !registration?.installing;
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
        wait_for_state(existing, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        existing.reload()
        assert existing.locator('meta[name=application-version]').get_attribute('content') == 'v172'
        existing.close()
        wait_for_state(app, """async scope=>{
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
        assert app.evaluate("async()=> (await caches.keys()).some(k=>k.startsWith('pokesleep-strategy-e7-v'))")
        server.stage = 2
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v173'
        fresh.close()
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v182') && !await caches.has('pokesleep-strategy-root-v173');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=box&releaseCheck=175')
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v182'
        wait_for_state(app, """async scope=>!(
         (await navigator.serviceWorker.getRegistrations()).some(r=>r.scope===scope) ||
         (await caches.keys()).some(k=>k.startsWith('pokesleep-strategy-e7-v'))
        )""", arg=old_scope)
        context.set_offline(False)
        for suffix in ('', 'index.html',MANIFEST,WORKER):
            assert app.request.get(base + LEGACY + suffix).status == 404
        assert sibling.evaluate("""async()=>[
          localStorage.getItem('sibling-fixture'),await caches.has('sibling-cache'),
          await caches.has('pokesleep-strategy-sprites-fixture'),
          (await navigator.serviceWorker.getRegistration()).scope
        ]""") == ['preserved',True,True,origin+'/sibling-pwa/']
        context.set_offline(True)
        app.close()
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v182'
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct accepted v182 -> candidate v183 migration at the same root.
        context.set_offline(False)
        server.stage = 3
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v182'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v183') && !await caches.has('pokesleep-strategy-root-v182');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v183'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct accepted v183 -> candidate v184 migration at the same root.
        context.set_offline(False)
        server.stage = 4
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v183'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v184') && !await caches.has('pokesleep-strategy-root-v183');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v184'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct accepted v184 -> candidate v185 migration at the same root.
        context.set_offline(False)
        server.stage = 5
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v184'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v185') && !await caches.has('pokesleep-strategy-root-v184');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v185'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v185 -> accepted v186 migration at the same root.
        context.set_offline(False)
        server.stage = 6
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v185'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v186') && !await caches.has('pokesleep-strategy-root-v185');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v186'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v186 -> released v187 migration at the same root.
        context.set_offline(False)
        server.stage = 7
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v186'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v187') && !await caches.has('pokesleep-strategy-root-v186');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v187'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v187 -> released v188 migration, same identity and saves.
        context.set_offline(False)
        server.stage = 8
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v187'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v188') && !await caches.has('pokesleep-strategy-root-v187');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v188'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v188 -> released v189 migration, same identity and saves.
        context.set_offline(False)
        server.stage = 9
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v188'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v189') && !await caches.has('pokesleep-strategy-root-v188');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v189'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v189 -> released v190 migration, same identity and saves.
        context.set_offline(False)
        server.stage = 10
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v189'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v190') && !await caches.has('pokesleep-strategy-root-v189');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v190'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v190 -> released v191; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 11
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v190'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v191') && !await caches.has('pokesleep-strategy-root-v190');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v191'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v191 -> released v192; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 12
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v191'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v192') && !await caches.has('pokesleep-strategy-root-v191');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v192'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v192 -> released v193; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 13
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v192'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v193') && !await caches.has('pokesleep-strategy-root-v192');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v193'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v193 -> released v194; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 14
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v193'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v194') && !await caches.has('pokesleep-strategy-root-v193');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v194'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v194 -> released v195; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 15
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v194'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v195') && !await caches.has('pokesleep-strategy-root-v194');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v195'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v195 -> released v196; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 16
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v195'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v196') && !await caches.has('pokesleep-strategy-root-v195');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v196'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())

        # Direct released v196 -> released v197; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 17
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v196'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v197') && !await caches.has('pokesleep-strategy-root-v196');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v197'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())

        # Direct released v197 -> released v198; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 18
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v197'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v198') && !await caches.has('pokesleep-strategy-root-v197');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v198'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v198 -> released v199; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 19
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v198'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v199') && !await caches.has('pokesleep-strategy-root-v198');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v199'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v199 -> released v200; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 20
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v199'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v200') && !await caches.has('pokesleep-strategy-root-v199');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v200'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v200 -> released v201; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 21
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v200'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v201') && !await caches.has('pokesleep-strategy-root-v200');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v201'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v201 -> released v202; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 22
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v201'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v202') && !await caches.has('pokesleep-strategy-root-v201');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v202'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v202 -> released v203; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 23
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v202'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v203') && !await caches.has('pokesleep-strategy-root-v202');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v203'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v203 -> released v204; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 24
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v203'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v204') && !await caches.has('pokesleep-strategy-root-v203');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v204'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v204 -> released v205; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 25
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v204'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v205') && !await caches.has('pokesleep-strategy-root-v204');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v205'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())

        # Direct released v205 -> released v206; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 26
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v205'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v206') && !await caches.has('pokesleep-strategy-root-v205');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v206'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v206 -> released v207; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 27
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v206'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v207') && !await caches.has('pokesleep-strategy-root-v206');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v207'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v207 -> released v208; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 28
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v207'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v208') && !await caches.has('pokesleep-strategy-root-v207');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v208'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v208 -> released v209; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 29
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v208'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v209') && !await caches.has('pokesleep-strategy-root-v208');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v209'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v209 -> released v210; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 30
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v209'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v210') && !await caches.has('pokesleep-strategy-root-v209');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v210'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v210 -> released v211; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 31
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v210'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v211') && !await caches.has('pokesleep-strategy-root-v210');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v211'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v211 -> released v212; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 32
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v211'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v212') && !await caches.has('pokesleep-strategy-root-v211');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v212'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v212 -> released v213; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 33
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v212'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v213') && !await caches.has('pokesleep-strategy-root-v212');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v213'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Direct released v213 -> candidate v214; preserve the complete prior migration chain.
        context.set_offline(False)
        server.stage = 34
        app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
        wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
        app.reload()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v213'
        app.close()
        wait_for_state(sibling, """async base=>{
         const registration=await navigator.serviceWorker.getRegistration(base);
         return registration?.active?.state==='activated' && !registration.waiting &&
          await caches.has('pokesleep-strategy-root-v214') && !await caches.has('pokesleep-strategy-root-v213');
        }""", arg=base)
        context.set_offline(True)
        app = context.new_page()
        app.goto(base + '?tab=prep')
        app.locator('#view-prep').wait_for()
        assert app.locator('meta[name=application-version]').get_attribute('content') == 'v214'
        assert manifest_identity(app) == (old_identity,base,base)
        assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
        # Verify the installed recognition code and all references while still offline.
        stock = ['app/e7-stock-' + suffix for suffix in ('worker.js', 'import.js', 'features.json')]
        stock += [f'app/assets/ingredients/ingredient-{i:02}.png' for i in range(1, 21)]
        hashes = app.evaluate('''files=>Promise.all(files.map(async file=>{
          const r=await fetch(file);
          if(!r.ok)throw Error(file);
          const hash=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
          return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
        }))''', stock)
        assert hashes == [hashlib.sha256((ROOT / f).read_bytes()).hexdigest() for f in stock]
        browser.close()
    server.shutdown()
