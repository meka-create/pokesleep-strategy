"""Test-only adapters. Real shell navigations use the normal HTTP handler."""
from http.server import SimpleHTTPRequestHandler
from io import BytesIO
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
RELEASE = '12023bf9e15f613ff1e2559efa5c17b93efeb667'

class Fixtures(SimpleHTTPRequestHandler):
    def respond(self, path, data):
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(path) + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        return BytesIO(data)

    def send_head(self):
        path = urlsplit(self.path).path.lstrip('/')
        if path.endswith('/'):
            path += 'index.html'
        if path in ('f1d-preview/index.html', 'f1d-preview/f1-d-ui.js',
                    'f4b-preview/index.html', 'f4b-preview/f4-b-ui-v93.js'):
            assert not (ROOT / path).exists()
            return self.respond(path, subprocess.check_output(
                ['git', 'show', RELEASE + ':' + path], cwd=ROOT))
        return super().send_head()

class IsolatedViews(Fixtures):
    def send_head(self):
        path = urlsplit(self.path).path.lstrip('/')
        if (self.headers.get('Sec-Fetch-Dest') == 'document' and
                re.fullmatch(r'app/U[234]_\w+\.html', path)):
            # Exercise view-local protocols without redirecting the top-level test.
            data, count = re.subn(rb'<script id="shell-entry">.*?</script>', b'',
                                  (ROOT / path).read_bytes(), flags=re.S)
            assert count == 1
            return self.respond(path, data)
        return super().send_head()
