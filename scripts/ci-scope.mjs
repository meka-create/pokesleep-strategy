import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync, appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const sha = s => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s) && !/^0+$/.test(s);
const docPath = p => /^development\/[A-Za-z0-9_-]+\.md$/.test(p);
const git = (...args) => execFileSync('git', args, {encoding:'utf8', maxBuffer:16*1024*1024});
const full = reason => ({mode:'full', reason});

// Compare the actual checked-out tree, not the PR head or an API file list.
// Raw mode/status prevents symlinks, submodules, mode changes and renames
// from being mistaken for ordinary Markdown edits.
export function documentPaths(raw) {
  if (!raw || !raw.endsWith('\0')) return null;
  const parts = raw.slice(0,-1).split('\0');
  if (parts.length % 2) return null;
  const paths = [];
  for (let i=0;i<parts.length;i+=2) {
    const m = /^:(000000|100644) 100644 [0-9a-f]+ [0-9a-f]+ ([AM])$/.exec(parts[i]);
    if (!m || (m[2]==='A') !== (m[1]==='000000') || !docPath(parts[i+1])) return null;
    paths.push(parts[i+1]);
  }
  if (new Set(paths.map(p => p.toLowerCase())).size !== paths.length) return null;
  return paths.length ? paths : null;
}

export function rangeFor(eventName, event, head, parents) {
  if (!sha(head) || !Array.isArray(parents) || parents.includes(head) || parents[0] === parents[1]) return null;
  if (eventName === 'pull_request') {
    const pr = event.pull_request;
    if (pr?.base?.ref !== 'main' || !sha(pr.base.sha) || !sha(pr.head?.sha) ||
        parents.length !== 2 || parents[0] !== pr.base.sha || parents[1] !== pr.head.sha) return null;
    return {base:pr.base.sha, head};
  }
  if (eventName === 'push') {
    if (event.ref !== 'refs/heads/main' || event.forced !== false || event.created !== false ||
        event.deleted !== false || event.after !== head || !sha(event.before) ||
        parents[0] !== event.before || parents.length !== 2 || !sha(parents[1])) return null;
    return {base:event.before, head};
  }
  return null;
}

// GitHub UTC seconds. Round-trip rejects normalized dates such as February 30.
export function mergedEvidence(prs, head, repo, second) {
  if (!Array.isArray(prs) || prs.length !== 1 || !sha(second)) return false;
  const pr = prs[0], at = pr?.merged_at;
  return typeof at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(at) &&
    Date.parse(at) > 0 && Date.parse(at) <= Date.now() &&
    new Date(at).toISOString() === at.slice(0,-1)+'.000Z' &&
    pr.merge_commit_sha === head && pr.head?.sha === second &&
    pr.base?.ref === 'main' && pr.base?.repo?.full_name === repo;
}

function grepFiles(pattern, paths) {
  try {
    return git('grep','-Ilz','-E',pattern,'--',...paths).split('\0').filter(Boolean);
  } catch (error) {
    if (error.status === 1) return [];
    throw error;
  }
}

async function classify() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  const head = git('rev-parse','HEAD').trim();
  const parents = git('show','-s','--format=%P',head).trim().split(' ').filter(Boolean);
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo !== 'meka-create/pokesleep-strategy' ||
      (process.env.GITHUB_EVENT_NAME === 'pull_request' &&
       event.pull_request?.base?.repo?.full_name !== repo)) return full('unknown repository');
  const range = rangeFor(process.env.GITHUB_EVENT_NAME,event,head,parents);
  if (!range) return full('unknown range, dispatch, or nonstandard push');
  const paths = documentPaths(git('diff','--raw','-z','--no-renames',range.base,range.head));
  if (!paths) return full('non-document, mixed, empty, or ambiguous change');
  // Direct main pushes are not eligible. For a normal merge require
  // GitHub's merged-PR association, not a commit message or SHA guess.
  if (process.env.GITHUB_EVENT_NAME === 'push') {
    if (!process.env.GH_TOKEN?.trim()) return full('no PR evidence');
    const url = process.env.GITHUB_API_URL + '/repos/' + repo + '/commits/' + head + '/pulls?per_page=100';
    const response = await fetch(url,{redirect:'error',headers:{Authorization:'Bearer '+process.env.GH_TOKEN,
      Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
    if (response.ok !== true || response.status !== 200 || response.headers.has('link') ||
        !mergedEvidence(await response.json(),head,repo,parents[1]))
      return full('no unique merged PR evidence');
  }
  // Development Markdown is not a runtime input. Existing source-contract
  // and privacy tests DO read it; retain all tests with document references.
  // A new/unknown executable dependency on development documents fails closed.
  const runtimeRefs = grepFiles('development/|["' + "'" + ']development["' + "'" + ']',[
    'index.html','app','src','f1','f3','f4','f5','f1d-preview','f4b-preview',
    'e7-sw-v50.js','scripts/verify-publication.mjs','package.json']);
  if (runtimeRefs.length) return full('runtime document reference');
  const hits = grepFiles('development|\\.md',['tests']);
  // W: only line 38 denies serving development/. Re-audit on any byte change.
  const server = 'tests/strategy_browser.py';
  const known = [
    'tests/ci-scope.test.cjs', 'tests/e7-v85-pre-f2-source-contract.test.cjs',
    'tests/f5-prestart-independent-audit.test.cjs', 'tests/game-spec-consistency.test.cjs'
  ];
  if (!hits.includes(server) ||
      createHash('sha256').update(readFileSync(server)).digest('hex') !==
      'b407253e3d741eb983ad91db8260b9fb4b87825d653ff9730803c63eaa541a55')
    return full('server review required');
  const tests = hits.filter(p => p !== server);
  if (tests.length !== known.length || known.some(p => !tests.includes(p)))
    return full('document test set changed');
  if (tests.some(p => !/^tests\/[A-Za-z0-9_-]+\.test\.cjs$/.test(p) ||
      /playwright|preview_browser|python\s/i.test(readFileSync(p,'utf8')))) {
    return full('non-lightweight document dependency');
  }
  return {mode:'docs', ...range, paths, tests:[...new Set([
    'tests/e7-pre-f1-publish-guard.test.cjs', ...tests])].sort()};
}

// Reviewed Node 22 leaf tests in sorted file order. Reconcile with the five
// sources on changes. Never derive expectations from the job being validated.
const expected = [
  "CI scope: only regular development Markdown additions and modifications qualify",
  "CI scope: actual PR merge tree and exact main push range required",
  "CI scope: main documentation shortcut requires unique exact merged PR evidence",
  "CI scope: reject ambiguous integration metadata",
  "CI scope: require exact publication and completed TAP",
  "E7 publishing has a single deployment owner; preflight is read-only",
  "E7 offline installation precaches every local script, stylesheet and image",
  "E7 shows one selected event across three tabs, not a Box-only subtitle",
  "E7 confirms destructive actions with custom UI, not native browser dialogs",
  "v157: entire precache manifest and installed-app icons exist, not only direct HTML imports",
  "pre-F2: source URL and roadmap both point to actual upstream paths",
  "pre-F2: accepted weekly bonuses have 04:00 JST boundaries, distinct from drowsy daily rows",
  "pre-F2: 6/14/reversed days, unexpected offset, seconds and missing shapes cannot become confirmed candidates",
  "pre-F2: source data is display-only and condition confirmation/Box/F1 scopes stay independent",
  "F5 prestart: public F1 sources never contain source CSV file fingerprint",
  "F5 prestart: pinned upstream provenance still protects the full 66-form profile",
  "F5 prestart: immutable 04:00/29-window boundaries and no premature formal adoption",
  "food codes, display order, recognition names and digits",
  "U2 goal and stock pairs, numbered PNGs and offline inclusion",
  "every dish has a unique ID and name, category, usable values and known ingredients",
  "species, display quantities, fixed F1 sample and current forms",
  "BOX columns and unlock keys, dictionaries vs legal choices",
  "direct energy membership only, preserving burst and effect-specific handling",
  "type IDs and labels, area IDs, fixed favorites and Cyan EX main slot",
  "event multiplier and addition keys, including U3 multiplier rendering",
  "negative controls identify the changed path and ID, not just a changed count",
];

export function verifyBuild(text) {
  const reports = text.split(/\r?\n/).filter(line => line.includes('publication inputs verified'));
  if (reports.length !== 1 || !/^v[1-9]\d* publication inputs verified, 93 PWA assets$/.test(reports[0]))
    throw Error('unexpected publication verification');
}

// Accept only complete, successful flat TAP. No directives or unknown records.
export function verifyTap(text, names = expected) {
  const lines = text.split(/\r?\n/);
  let i = 0;
  function take(value) {
    if (lines[i++] !== value) throw Error('unexpected TAP line '+i+' (expected '+value+')');
  }
  function duration(prefix) {
    const line = lines[i++];
    if (!line?.startsWith(prefix) || !/^\d+(?:\.\d+)?$/.test(line.slice(prefix.length)))
      throw Error('invalid TAP duration at '+i);
  }
  const n = names.length;
  if (!n || new Set(names).size !== n) throw Error('invalid test list');
  take('TAP version 13');
  names.forEach((name,index) => {
    take('# Subtest: '+name);
    take('ok '+(index+1)+' - '+name);
    take('  ---');
    duration('  duration_ms: ');
    take("  type: 'test'");
    take('  ...');
  });
  take('1..'+n);
  take('# tests '+n);
  take('# suites 0');
  take('# pass '+n);
  for (const field of ['fail','cancelled','skipped','todo']) take('# '+field+' 0');
  duration('# duration_ms ');
  take('');
  if (i !== lines.length) throw Error('trailing TAP');
}

function checked(command, args, verify) {
  const text = execFileSync(command,args,{encoding:'utf8',stdio:['ignore','pipe','inherit']});
  process.stdout.write(text);
  verify(text);
}

async function main() {
  let result;
  try { result = await classify(); }
  catch { result = full('classification or evidence unavailable'); }
  console.log('CI scope:',result.mode,result.reason ?? result.paths.join(', '));
  if (result.mode === 'docs') {
    // A failed validation fails the job; never turn it into a green skip.
    execFileSync('git',['diff','--check',result.base,result.head],{stdio:'inherit'});
    for (const path of result.paths) {
      const content = new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path));
      if (content.includes('\0')) throw new Error('NUL in Markdown: '+path);
    }
    checked('npm',['run','build'],verifyBuild);
    checked(process.execPath,['--test','--test-reporter=tap',...result.tests],verifyTap);
  }
  appendFileSync(process.env.GITHUB_OUTPUT,'mode='+result.mode+'\n');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
