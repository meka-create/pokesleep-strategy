"""Local release transition check. Run separately with the v189 commit available."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib, io, json, subprocess, threading, zipfile
from urllib.parse import urlsplit
from preview_browser_ui01 import isolated, fixture, BEFORE, DURING, STOCK, PROBE, proposal, server, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
SCOPE='/pokesleep-strategy/'
OLD='6348e80f3f0654236a106dffa1098d937ee0d482'
archive=zipfile.ZipFile(io.BytesIO(subprocess.check_output(
    ['git', '-c', 'core.autocrlf=false', 'archive','--format=zip',OLD,'index.html','e7-sw-v50.js','e7-manifest-v50.webmanifest',
     'app','src','f1','f3','f4','f5'],cwd=ROOT)))
latest=False

def asset(path,new):
    return (ROOT/path).read_bytes() if new else archive.read(path)

class Site(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        path=urlsplit(self.path).path
        if not path.startswith(SCOPE) or '..' in path:
            return self.send_error(404)
        path=path[len(SCOPE):] or 'index.html'
        if path.split('/')[0] not in ('app','f1','f3','f4','f5','src','index.html','e7-sw-v50.js','e7-manifest-v50.webmanifest') or '\\' in path:
            return self.send_error(404)
        try:
            body=asset(path,latest)
        except (KeyError,OSError):
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type',self.guess_type(path))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(body)

def verify(page,new):
    values=page.evaluate("""async version=>{
      const cache=await caches.open('pokesleep-strategy-root-v'+version);
      const all=await cache.keys();
      const proof=new URL('.installed-sha256',location).href;
      const keys=all.filter(k=>k.url!==proof);
      let record;
      if(version===220){
        record=await (await cache.match(proof)).json();
        if(record.release!=='pokesleep-strategy-root-v220'||keys.some(k=>!record.hashes[k.url]))
          throw Error('missing release digest');
      }
      return Promise.all(keys.map(async k=>{
        const bytes=await (await fetch(k.url)).arrayBuffer();
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        const digest=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
        if(record&&record.hashes[k.url]!==digest)throw Error('incorrect release digest');
        return [new URL(k.url).pathname,digest];
      }));
    }""",220 if new else 189)
    assert len(values)==93,len(values)
    for url,digest in values:
        assert url.startswith(SCOPE)
        assert hashlib.sha256(asset(url[len(SCOPE):],new)).hexdigest()==digest,url
    print('all responses matched',len(values))

site=ThreadingHTTPServer(('127.0.0.1',0),Site)
threading.Thread(target=site.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{site.server_port}{SCOPE}?tab=plan&previewNow={BEFORE}'
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        ctx=isolated(browser,viewport={'width':350,'height':760})
        page=ctx.new_page()
        page.goto(url)
        page.wait_for_function('!!navigator.serviceWorker.controller')
        page.evaluate('d=>Object.assign(localStorage,d)',fixture(9,BEFORE))
        # Let v189 serialize the legacy U3 settings before taking the update baseline.
        page.reload()
        page.frame_locator('#view-plan').locator('#e3-next[data-action="F4C_PROPOSE"]:enabled').wait_for()
        page.reload()
        page.frame_locator('#view-plan').locator('#e3-next[data-action="F4C_PROPOSE"]:enabled').wait_for()
        saved=page.evaluate('({...localStorage})')
        verify(page,False)
        latest=True
        page.evaluate('async()=>{await (await navigator.serviceWorker.ready).update()}')
        for _ in range(200):
            if page.evaluate('async()=>!!(await navigator.serviceWorker.ready).waiting'):
                break
            page.wait_for_timeout(100)
        assert page.evaluate('async()=>!!(await navigator.serviceWorker.ready).waiting')
        verify(page,False)
        observer=ctx.new_page()
        observer.goto(url.split(SCOPE)[0]+'/outside')
        page.close()
        for _ in range(200):
            if 'pokesleep-strategy-root-v189' not in observer.evaluate('caches.keys()'):
                break
            observer.wait_for_timeout(100)
        assert observer.evaluate('caches.keys()')==['pokesleep-strategy-root-v220']
        page=ctx.new_page()
        page.goto(url)
        ctx.set_offline(True)
        page.reload()
        assert page.locator('meta[name="application-version"]').get_attribute('content')=='v220'
        verify(page,True)
        view=page.frame_locator('#view-plan').locator('#e3-next[data-action="F4C_PROPOSE"]:enabled').element_handle().owner_frame()
        after=page.evaluate('({...localStorage})')
        assert after==saved,[(k,len(saved.get(k,'')),len(after.get(k,''))) for k in saved.keys()|after.keys() if saved.get(k)!=after.get(k)]
        view.evaluate(PROBE)
        proposal(page,view,'F4C_PROPOSE')
        after=page.evaluate('({...localStorage})')
        assert after==saved,[(k,len(saved.get(k,'')),len(after.get(k,''))) for k in saved.keys()|after.keys() if saved.get(k)!=after.get(k)]
        view.locator('#review-adopt').click()
        view.locator('#week-plan-body').wait_for()
        stock=json.loads(fixture(9,DURING)[STOCK])
        stock['currentInventory'].update(revision='during')
        stock['currentInventory']['values']['とくせんリンゴ']-=1
        page.evaluate('([k,v])=>localStorage.setItem(k,v)',[STOCK,json.dumps(stock)])
        page.goto(url.replace(BEFORE,DURING))
        view=page.frame_locator('#view-plan').locator('#e3-next[data-action="F5_REPROPOSE"]:enabled').element_handle().owner_frame()
        view.evaluate(PROBE)
        proposal(page,view,'F5_REPROPOSE',True)
        print('v189 waiting -> v220 offline root, F4/F5 and raw data PASS')
        browser.close()
finally:
    site.shutdown()
    server.shutdown()
