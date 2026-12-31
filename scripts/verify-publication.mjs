import {readFileSync, existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const entry = read('index.html');
const worker = read('e7-sw-v50.js');
const manifest = JSON.parse(read('e7-manifest-v50.webmanifest'));
// Publication contracts are checked by role, including multiple roles in one file.
// Keep the storage format and the pinned upstream independent of the release.
const collectionVersion = '2';
const sourceCommit = '663bf018f69633d2d7d108b5f833d97874b74c41';

function check(path, role, actual, expected) {
  assert.equal(actual, expected, `${path}: ${role}: expected ${expected}, got ${actual}`);
}
function single(path, role, values, expected) {
  check(path, role + ' occurrences', values.length, 1);
  if (expected !== undefined) check(path, role, values[0], expected);
  return values[0];
}

// The SW install guard also looks for this exact name/content pair.
const html = entry.replace(/<!--[\s\S]*?-->/g, '');
const head = html.split(/<\/head>/i)[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const tags = head.match(/<meta\b[^>]*\sname\s*=\s*["']application-version["'][^>]*>/gi) ?? [];
const tag = single('index.html', 'application-version', tags);
const release = /\sname="application-version" content="(v[1-9]\d*)"/.exec(tag)?.[1];
assert(release, `index.html: application-version: expected v<positive integer> in SW install format, got ${tag}`);
const generation = `${release}/${collectionVersion}`;

// Narrow literal checks for the current classic scripts, not a general JS parser.
// Skip comments, keep quoted values separate from code, normalize token spacing.
function contracts(path, fields = 0, source = read(path)) {
  const strings = [];
  const code = source.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g,
    token => {
      if (token.startsWith('/')) return ' ';
      if (token === '"generation"' || token === "'generation'") return '@generation@';
      const value = token.slice(1, -1);
      if (value === 'PROVISIONAL' || value === 'strategy-generation') return `@${value}@`;
      return `@${strings.push(value) - 1}@`;
    })
    .replace(/\s+/g, ' ').replace(/\s*([^\w\s$])\s*/g, '$1')
    // Normalize quoted keys only in property position, leaving string values masked.
    .replace(/([,{])@generation@:/g, '$1generation:');
  // Also catch an extra property overriding an otherwise correct declaration.
  const properties = code.match(/[,{]generation:/g) ?? [];
  if (properties.length > fields) check(path, 'generation properties', properties.length, fields);
  return (role, pattern, expected = generation) => {
    const values = Array.from(code.matchAll(pattern), ([, value]) => {
      const literal = /^@(\d+)@$/.exec(value);
      return literal ? strings[literal[1]] : value;
    });
    single(path, role, values, expected);
  };
}
const inline = Array.from(html.matchAll(/<script\s*>([\s\S]*?)<\/script>/gi), m => m[1]).join('\n');
const declaration = /\bconst generation=(@\d+@)[;,]/g;
const api = /\breturn Object\.freeze\(\{generation:(@\d+@),/g;
const proposal = /\bstatus:@PROVISIONAL@,generation:(@\d+@),stage:/g;
const adoption = /\bproposal\.generation!==(@\d+@)\|\|/g;
contracts('index.html', 0, inline)('root generation', declaration);
const sw = contracts('e7-sw-v50.js', 0, worker);
sw('CACHE', /\bconst CACHE=(@\d+@);/g, `pokesleep-strategy-root-${release}`);
sw('generation request', /if\(event\.data\?\.type===@(strategy-generation)@\)\{event\.ports/g, 'strategy-generation');
sw('generation reply', /event\.ports\[0\]\?\.postMessage\((@\d+@)\)/g);
const ui = contracts('app/e7-f4c-integrated-v112.js');
ui('UI generation', declaration);
contracts('app/e7-proposal-worker.js')('Worker generation', declaration);
const settings = contracts('app/e7-settings-v56.js', 2);
settings('restore guard', /store\?\.generation!==(@\d+@)\|\|/g);
settings('settings API', /window\.E7Settings=Object\.freeze\(\{generation:(@\d+@),/g);
settings('boot API', /window\.E7SettingsBoot=Object\.freeze\(\{generation:(@\d+@),/g);
const weekly = contracts('f4/f4-c-auto-v112.js', 2);
weekly('weekly proposal', proposal);
weekly('weekly API', api);
const store = contracts('f4/f4-c-real-storage-v112.js', 1);
store('weekly adoption', adoption);
store('storage API', api);
const collection = contracts('f4/f4-collection-v197.js', 1);
collection('collection API', /\bconst api=\{generation:(@\d+@),/g);
contracts('f4/f4-m1-lite-energy-v128.js', 1)('energy API', api);
const midweek = contracts('f5/f5-midweek-v119.js', 2);
midweek('remaining proposal', proposal);
midweek('remaining adoption', adoption);
midweek('remaining API', api);

store('linked plans', /p\?\.collectionVersion===(\d+)\|\|/g, collectionVersion);
store('weekly record', /\bcollectionVersion:(\d+),/g, collectionVersion);
midweek('partial record', /\bcollectionVersion:(\d+),/g, collectionVersion);
collection('plan validation', /p\?\.collectionVersion!==(\d+)\|\|/g, collectionVersion);
store('legacy sourceCommit', /\bp\.sourceCommit===(@\d+@)&&/g, sourceCommit);
ui('proposal sourceCommit', /result\.sourceCommit!==([\w.]+)\|\|/g, 'input.models.snapshot.upstream.commit');
contracts('f1/f1-b-legal-build-v2.js')('PIN commit', /\bcommit:(@\d+@),/g, sourceCommit);
for (const [path, key] of [['f1/f1-b-target-source-v1.json', 'upstream'], ['f1/f1-b-help-traits-v1.json', 'source']]) {
  check(path, key + '.commit', JSON.parse(read(path))[key]?.commit, sourceCommit);
}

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
// Include lazy imports too. Refuse unrecognized arguments instead of
// silently checking only the initial importScripts call.
const scripts = [...read(proposalWorker).matchAll(/\bimportScripts\s*\(([^)]*)\)/g)];
assert(scripts.length, 'proposal Worker imports missing');
for (const [,args] of scripts) {
  for (const item of args.split(',')) {
    const literal = /^\s*(['"])([^'"]+)\1\s*$/.exec(item);
    assert(literal, 'unresolved proposal Worker dependency: ' + item);
    const asset = new URL(literal[2], new URL(proposalWorker, root)).href;
    assert(precache.some(file => new URL(file, root).href === asset), literal[2]);
  }
}
for (const icon of manifest.icons) assert(precache.includes(icon.src.split('?')[0]), icon.src);
console.log(release + ' publication inputs verified, ' + precache.length + ' PWA assets');
