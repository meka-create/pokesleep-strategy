import {readFileSync, existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const entry = read('index.html');
const worker = read('e7-sw-v50.js');
const manifest = JSON.parse(read('e7-manifest-v50.webmanifest'));
const release = /name="application-version" content="(v\d+)"/.exec(entry)?.[1];
assert(release && worker.includes(`const CACHE='pokesleep-strategy-root-${release}';`));
assert.match(entry, /rel="manifest" href="e7-manifest-v50\.webmanifest\?/);
assert.match(entry, /serviceWorker\.register\('e7-sw-v50\.js',\{scope:'\.\/'\}\)/);
assert(!existsSync(new URL('e7-preview/', root)));
assert.doesNotMatch(entry, /(?:src|href)="[^"]*e7-preview\//);
assert.equal(manifest.id, './U5_Integrated_20261109_v50_E7.html');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert(!existsSync(new URL('dist/index.html', root)));
const precache = vm.runInNewContext(worker.split('const allowed=')[0] + '\nFILES');
assert.equal(new Set(precache).size, precache.length);
for (const file of precache) {
  assert.match(file, /^(?:index\.html$|e7-manifest-v50\.webmanifest$|(?:app|src|f[1345])\/)/);
  assert(!file.split('/').includes('..'));
  assert(existsSync(new URL(file, root)), file);
}
for (const [,src] of entry.matchAll(/<script\s+[^>]*src="([^"]+)"/g)) {
  assert(precache.includes(src.split('?')[0]), src);
}
const proposalWorker = 'app/e7-proposal-worker.js';
assert(precache.includes(proposalWorker));
const imports = /importScripts\(([^)]+)\)/.exec(read(proposalWorker))[1];
for (const [,path] of imports.matchAll(/'([^']+)'/g)) {
  const asset = new URL(path, new URL(proposalWorker, root)).href;
  assert(precache.some(file => new URL(file, root).href === asset), path);
}
for (const icon of manifest.icons) assert(precache.includes(icon.src.split('?')[0]), icon.src);
console.log(release + ' publication inputs verified, ' + precache.length + ' PWA assets');
