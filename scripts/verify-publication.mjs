import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const app = new URL('e7-preview/', root);
const read = url => readFileSync(url, 'utf8');
const entry = read(new URL('index.html', root));
const worker = read(new URL('e7-sw-v50.js', app));
const manifest = JSON.parse(read(new URL('e7-manifest-v50.webmanifest', app)));
const release = /name="application-version" content="(v\d+)"/.exec(entry)?.[1];
const cacheName = /^const CACHE='(pokesleep-strategy-e7-[^']+)';/m.exec(worker)?.[1];
const cacheRelease = cacheName?.match(/(?:^|-)v[0-9]+(?=-|$)/g)?.at(-1)?.replace(/^-/, '');
assert(release && cacheRelease === release, 'entry and active worker cache generation must agree');
assert(read(new URL('index.html', app)).includes('content="' + release + '"'));
assert.equal(manifest.id, './U5_Integrated_20261109_v50_E7.html');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert(!existsSync(new URL('dist/index.html', root)));
const precache = vm.runInNewContext(worker.split('const allowed=')[0] + '\nFILES');
assert.equal(new Set(precache).size, precache.length);
for (const file of precache) assert(existsSync(new URL(file, app)), file);
for (const icon of manifest.icons) assert(existsSync(new URL(icon.src, app)), icon.src);
for (const pathname of ['/', '/index.html']) {
  const href = 'https://example.test/pokesleep-strategy' + pathname + '?tab=prep#anchor';
  let destination;
  vm.runInNewContext(entry.match(/<script>([\s\S]*?)<\/script>/)[1], {
    URL, location: { href, search: '?tab=prep', hash: '#anchor', replace: value => { destination = value.href; } },
  });
  assert.equal(destination, 'https://example.test/pokesleep-strategy/e7-preview/?tab=prep#anchor');
}
console.log(release + ' publication inputs verified, ' + precache.length + ' PWA assets');
