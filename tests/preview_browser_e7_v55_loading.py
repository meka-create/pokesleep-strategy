"""E7 v55: control the shell clock independently of real iframe response time."""
import functools
import threading
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BOX = '/app/U4_Box_Preview_20261109_v50_E7.html'
PLAN = '/app/U3_Strategy_UI_20261109_v50_E7.html'


class Quiet(SimpleHTTPRequestHandler):
    def do_GET(self):
        gate = self.server.gates.get(self.path.split('?', 1)[0])
        if gate and not gate.wait(timeout=30):
            return self.send_error(504)
        super().do_GET()

    def log_message(self, *args):
        pass


trace_script = """
(() => {
  if (window !== window.top) return;
  window.__loadingTrace = [];
  document.addEventListener('DOMContentLoaded', () => {
    const status = document.getElementById('status');
    const record = () => window.__loadingTrace.push({
      at: performance.now(),
      hidden: status.hidden,
      message: status.dataset.showMessage,
      tab: document.documentElement.dataset.activeTab
    });
    new MutationObserver(record).observe(status, {
      attributes: true, attributeFilter: ['hidden','data-show-message']
    });
    record();
  }, {once:true});
})();
"""


def check_box(browser, slow):
    context = browser.new_context(viewport={'width':393, 'height':852},
                                  timezone_id='Asia/Tokyo', service_workers='block')
    context.add_init_script(script=trace_script)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    server.gates = {BOX: threading.Event(), PLAN: threading.Event()}
    # Freeze before navigation. The shell arms its own timer and the observer
    # takes its first sample at the same virtual instant, even on a busy host.
    start = datetime(2026, 11, 15, tzinfo=timezone.utc)
    page.clock.install(time=start)
    page.clock.pause_at(start + timedelta(minutes=1))
    status = page.locator('#status')
    message = status.locator('span')

    def trace():
        return page.evaluate('window.__loadingTrace')

    def overlay():
        assert status.evaluate("""s=>{
          const r=s.getBoundingClientRect(), v=document.querySelector('#view-box').getBoundingClientRect();
          const style=getComputedStyle(s);
          return !s.hidden && style.opacity==='1' && style.visibility==='visible' &&
            style.backgroundColor.startsWith('rgb(') &&
            r.width>0 && r.height>0 && r.left<=v.left && r.right>=v.right &&
            r.top<=v.top && r.bottom>=v.bottom;
        }"""), trace()

    def box_ready():
        assert status.is_hidden() and status.get_attribute('data-show-message') == 'false', trace()
        assert page.locator('#view-box').is_visible() and page.locator('#view-plan').is_hidden()
        assert page.locator('html').get_attribute('data-active-tab') == 'box'

    try:
        page.goto(base + '?tab=box', wait_until='domcontentloaded')
        overlay()
        initial = trace()
        first = next(i for i, x in enumerate(initial) if not x['hidden'])
        armed = initial[first]
        assert armed['message'] == 'false', initial
        assert message.is_hidden(), trace()
        page.clock.run_for(349 if slow else 100)
        overlay()
        assert message.is_hidden() and not any(x['message'] == 'true' for x in trace()), trace()
        if slow:
            # Allow ample time after the boundary, not a deadline at 350 ms.
            page.clock.run_for(651)
            overlay()
            assert message.is_visible(), trace()
            samples = trace()
            shown = [x for x in samples if not x['hidden'] and x['message'] == 'true']
            assert shown and shown[0]['at'] - armed['at'] >= 350, samples
        held = trace()
        assert all(not x['hidden'] for x in held[first:]), held
        server.gates[BOX].set()
        status.wait_for(state='hidden', timeout=20000)
        box_ready()
        completed = trace()
        done = next(i for i, x in enumerate(completed) if i > first and x['hidden'])
        if not slow:
            assert completed[done]['at'] - armed['at'] < 350, completed
            # Visit a pending tab and return before its response or notice.
            page.locator('#tab-plan').click()
            assert status.is_visible() and page.locator('#view-box').is_hidden()
            page.clock.run_for(100)
            page.locator('#tab-box').click()
            box_ready()
            page.clock.run_for(500)
            box_ready()
        server.gates[PLAN].set()
        if not slow:
            page.frame_locator('#view-plan').locator('#event-details').wait_for(state='attached')
        page.clock.run_for(1000)
        box_ready()
        samples = trace()
        assert all(x['hidden'] for x in samples[done:] if x['tab'] == 'box'), samples
        assert not any(x['message'] == 'true' for x in samples[done if slow else 0:]), samples
        assert not errors, errors
        print('slow' if slow else 'short', samples)
    finally:
        for gate in server.gates.values():
            gate.set()
        context.close()


server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        check_box(browser, True)
        check_box(browser, False)
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print('E7 v55 deferred label / slow-visible / fast-suppressed / tab cancellation: PASS')
