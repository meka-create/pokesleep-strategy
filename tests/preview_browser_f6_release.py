"""M04: install the actual accepted v172 worker, then migrate at the Pages project path."""
from io import BytesIO
import json
import re
import sys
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



# For the next release, pin the outgoing candidate here and move ROOT to the
# new version. Keep the legacy bridge and SW/asset boundaries fixed; only
# the last three versions roll forward (previous stable, stable, candidate).
COMMON = ('src', 'f1', 'f3', 'f4', 'f5')
LEGACY_FILES = ('index.html', 'e7-preview', *COMMON)
BRIDGE_FILES = ('index.html', WORKER, MANIFEST, 'e7-preview', 'app', *COMMON)
ROOT_FILES = ('index.html', WORKER, MANIFEST, 'app', *COMMON)
BOUNDARIES = (172, 173, 182, 189, 190, 192, 193, 196, 197, 198, 203, 204)
HISTORY = (
    (172, 'f95ff07c099aded5f75e6fb07a483ceb7b928b82', LEGACY_FILES),
    (173, '5c25b119e98f08202c41fc2449c6497d88434934', BRIDGE_FILES),
    (182, '74c9d6ecd31eb4fb50e7e8b1b4a9ec2408565995', ROOT_FILES),
    (183, '75ec16f567e8973ae544f6037026920a0061d562', ROOT_FILES),
    (184, '5bc507bc36c41db729a1f25674151fe7fbc63fa2', ROOT_FILES),
    (185, 'e22b3a16ec8214145c9523cc3dcce3e3131a883e', ROOT_FILES),
    (186, '2efd57bc2fa59d2ce6f8e4cdb9396423586fe5a4', ROOT_FILES),
    (187, '5b8fa4d55d9c60589101d67e277bcec3fcc9deae', ROOT_FILES),
    (188, 'da71834a7837009561bdb92ed5f9e9dc887fd882', ROOT_FILES),
    (189, '6348e80f3f0654236a106dffa1098d937ee0d482', ROOT_FILES),
    (190, '971aaa68e0e8ba6e67a3219efd22481ed856bc68', ROOT_FILES),
    (191, 'a004e7ad19252eabb3465665df8355fb4b1595e6', ROOT_FILES),
    (192, 'cf2050fe8d7f74402adf5aae7f375428ceee582e', ROOT_FILES),
    (193, '790206905114e2fa665346f42fdfbb68333f75af', ROOT_FILES),
    (194, 'd3a819a89f83277bd1bc945a90ff13206561c672', ROOT_FILES),
    (195, '848f7160fec18c80cde48d6654131d6f78028e3e', ROOT_FILES),
    (196, '3456a8612eaea725d0e786d401c2c79aae948ca5', ROOT_FILES),
    (197, 'ddd93dabad75bf72617a6bfe07d02d95e8023bc0', ROOT_FILES),
    (198, 'fe9752994e68dfed3f50e10682239c1530a9b163', ROOT_FILES),
    (199, '9996725f256422e0dabd728a7d0eba64bf9a5775', ROOT_FILES),
    (200, 'acb36f4766cfa0ac16817ff6fa6caa16eb5a913e', ROOT_FILES),
    (201, 'e6c0baba95c530fe2018760e6aa546287d913bc4', ROOT_FILES),
    (202, 'df887ccb4b685fa1e7a7ed44a37e507f349cc027', ROOT_FILES),
    (203, '12023bf9e15f613ff1e2559efa5c17b93efeb667', ROOT_FILES),
    (204, '462fe3fd98712b8ac048e2998c480805d4075aa8', ROOT_FILES),
    (205, '30a05d16ec3dafd44fbfe1e5b848bf43a9e9c492', ROOT_FILES),
    (206, '9ffb84d7e1a8d180eb10b206dcef6bdb474a2bfa', ROOT_FILES),
    (207, '08d57f7f6996d37291c74acb266f6b385ca07a9e', ROOT_FILES),
    (208, '4eda738de761aa54a50650cd43477cf60b8a0da3', ROOT_FILES),
    (209, 'e91e2c10ad53efb66e31d1d5e204654f218180d2', ROOT_FILES),
    (210, '27ff55705ea799d62c3e1ecaa09ace0af348bc77', ROOT_FILES),
    (211, '2d43be0b2fb0e956c8e6bdf53ef99a125ca84629', ROOT_FILES),
    (212, '0cc213c785ec1b82eb399bc66c3789347461e2d4', ROOT_FILES),
    (213, '0000f0244f54d9f2e63f8bd5cc635775009d2194', ROOT_FILES),
    # v214 retired the src directory. Keep it in the older archives.
    (214, '0d6b82c054321612b7deb0b67436fca4a7b30965', tuple(p for p in ROOT_FILES if p != 'src')),
    (215, '8607f1f57e2002d7ac601c0df2f734608597510f', tuple(p for p in ROOT_FILES if p != 'src')),
    (216, '8fdfd7088f30632e4fcde83fc3b4e63b610e09d4', tuple(p for p in ROOT_FILES if p != 'src')),
    (217, 'dde7a1d22aef9b58596172f6ae13149b6425d66d', tuple(p for p in ROOT_FILES if p != 'src')),
    (218, 'af1fce87cc4b45ac634db4f675e36da275c03f2a', tuple(p for p in ROOT_FILES if p != 'src')),
    (219, 'd9d9200b6108367be608e2025d2267389feab7bd', tuple(p for p in ROOT_FILES if p != 'src')),
    (220, ROOT, ()),
)


def select_route(args):
    if args not in ([], ['--full-history']):
        raise SystemExit('usage: preview_browser_f6_release.py [--full-history]')
    if not __debug__:
        raise RuntimeError('F6 requires assertions')
    versions = tuple(row[0] for row in HISTORY)
    candidate = versions[-1]
    if (versions != (172, 173, *range(182, candidate + 1))
            or HISTORY[-1] != (candidate, ROOT, ())
            or f'name="application-version" content="v{candidate}"' not in
            (ROOT / 'index.html').read_text(encoding='utf-8')):
        raise ValueError('incomplete or unordered history, or incorrect candidate')
    commits = [commit for _, commit, _ in HISTORY[:-1]]
    if len(set(commits)) != len(commits) or not all(
            isinstance(h, str) and re.fullmatch('[0-9a-f]{40}', h) for h in commits):
        raise ValueError('missing or duplicate pinned release')
    required = set(BOUNDARIES).union(versions[-3:])
    route = HISTORY if args else tuple(row for row in HISTORY if row[0] in required)
    if not required.issubset(versions) or route[-3:] != HISTORY[-3:]:
        raise ValueError('missing migration boundary or recent release')
    return route


START = time.monotonic()


def progress(phase, version, state):
    print(f'F6 {time.monotonic() - START:.3f}s {phase} {version} {state}', flush=True)


def load_release(version, commit, files):
    if commit is ROOT:
        return ROOT
    progress('archive', f'v{version}', 'start')
    raw = subprocess.check_output(['git', '-c', 'core.autocrlf=false', 'archive', '--format=zip', '-0', commit, *files], cwd=ROOT)
    with ZipFile(BytesIO(raw)) as archive:
        release = {i.filename: archive.read(i) for i in archive.infolist() if not i.is_dir()}
    progress('archive', f'v{version}', 'done')
    return release


def migrate(server, index, previous, target, context, app, sibling, base, old_identity, fixtures):
    # index is the position in this route, not the original history stage.
    step = f'v{previous}->v{target}'
    progress('migrate', step, 'start')
    context.set_offline(False)
    server.stage = index
    app.evaluate('async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()}')
    wait_for_state(app, 'async()=>!!(await navigator.serviceWorker.ready).waiting')
    app.reload()
    assert app.locator('meta[name=application-version]').get_attribute('content') == f'v{previous}'
    app.close()
    wait_for_state(sibling, """async ([base, previous, target])=>{
     const registration=await navigator.serviceWorker.getRegistration(base);
     return registration?.active?.state==='activated' && !registration.waiting &&
      await caches.has('pokesleep-strategy-root-v'+target) && !await caches.has('pokesleep-strategy-root-v'+previous);
    }""", arg=[base, previous, target])
    context.set_offline(True)
    app = context.new_page()
    app.goto(base + '?tab=prep')
    app.locator('#view-prep').wait_for()
    assert app.locator('meta[name=application-version]').get_attribute('content') == f'v{target}'
    assert manifest_identity(app) == (old_identity,base,base)
    assert app.evaluate('keys=>keys.map(key=>localStorage.getItem(key))', list(fixtures)) == list(fixtures.values())
    progress('migrate', step, 'done')
    return app


def main():
    route = select_route(sys.argv[1:])
    with ReleaseServer(('127.0.0.1', 0), Handler) as server:
        server.releases = [load_release(*row) for row in route]
        progress('launch', 'v172', 'start')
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
            progress('launch', 'v172', 'done')
            progress('migrate', 'v172->v173', 'start')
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
            progress('migrate', 'v172->v173', 'done')
            progress('migrate', 'v173->v182', 'start')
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
            progress('migrate', 'v173->v182', 'done')
            for index in range(3, len(route)):
                app = migrate(server, index, route[index-1][0], route[index][0],
                              context, app, sibling, base, old_identity, fixtures)

            candidate = f'v{route[-1][0]}'
            progress('assets', candidate, 'start')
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
            progress('assets', candidate, 'done')
            browser.close()
        server.shutdown()


if __name__ == '__main__':
    main()
