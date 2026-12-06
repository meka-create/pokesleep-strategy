/* v173 transition for the existing registration. Wait for v172 clients to
 * close before taking over. Their old cache remains available until acceptance. */
self.addEventListener('fetch', event => {
 const request = event.request;
 if (request.method !== 'GET' || request.mode !== 'navigate') return;
 const url = new URL(request.url);
 const legacy = new URL(self.registration.scope);
 if (url.origin !== legacy.origin ||
     (url.pathname !== legacy.pathname && url.pathname !== legacy.pathname + 'index.html')) return;
 const root = new URL('../', legacy);
 root.search = url.search;
 root.hash = url.hash;
 event.respondWith(Response.redirect(root.href));
});
