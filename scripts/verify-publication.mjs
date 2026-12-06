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
assert.doesNotMatch(entry, /e7-preview\//);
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
for (const icon of manifest.icons) assert(precache.includes(icon.src.split('?')[0]), icon.src);
const legacyManifest = JSON.parse(read('e7-preview/e7-manifest-v50.webmanifest'));
const project = new URL('https://example.test/pokesleep-strategy/');
const legacy = new URL('e7-preview/', project);
assert.equal(legacyManifest.id, manifest.id);
assert.equal(new URL(legacyManifest.start_url, legacy).href, project.href);
assert.equal(new URL(legacyManifest.scope, legacy).href, project.href);
assert.deepEqual(legacyManifest.icons.map(icon => new URL(icon.src, legacy).href),
  manifest.icons.map(icon => new URL(icon.src, project).href));
let destination;
vm.runInNewContext(read('e7-preview/index.html').match(/<script>([\s\S]*?)<\/script>/)[1], {
 URL, location: {href: legacy.href, search: '?tab=prep', hash: '#anchor', replace: value => {destination = value.href;}},
});
assert.equal(destination, project.href + '?tab=prep#anchor');
console.log(release + ' publication inputs verified, ' + precache.length + ' PWA assets');
