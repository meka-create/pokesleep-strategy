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
  return paths.length ? paths : null;
}

export function rangeFor(eventName, event, head, parents) {
  if (!sha(head) || !Array.isArray(parents)) return null;
  if (eventName === 'pull_request') {
    const pr = event.pull_request;
    if (pr?.base?.ref !== 'main' || !sha(pr.base.sha) || !sha(pr.head?.sha) ||
        parents.length !== 2 || parents[0] !== pr.base.sha || parents[1] !== pr.head.sha) return null;
    return {base:pr.base.sha, head};
  }
  if (eventName === 'push') {
    if (event.ref !== 'refs/heads/main' || event.forced !== false || event.created !== false ||
        event.deleted !== false || event.after !== head || !sha(event.before) ||
        parents[0] !== event.before || parents.length > 2) return null;
    return {base:event.before, head};
  }
  return null;
}

export function mergedEvidence(prs, head, repo) {
  return Array.isArray(prs) && prs.filter(pr =>
    pr.merged_at && pr.merge_commit_sha === head &&
    pr.base?.ref === 'main' && pr.base?.repo?.full_name === repo
  ).length === 1;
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
  const range = rangeFor(process.env.GITHUB_EVENT_NAME,event,head,parents);
  if (!range) return full('unknown range, dispatch, or nonstandard push');
  const paths = documentPaths(git('diff','--raw','-z','--no-renames',range.base,range.head));
  if (!paths) return full('non-document, mixed, empty, or ambiguous change');
  // Direct main pushes are not eligible. For a squash/merge commit require
  // GitHub's merged-PR association, not a commit message or SHA guess.
  if (process.env.GITHUB_EVENT_NAME === 'push') {
    const repo = process.env.GITHUB_REPOSITORY;
    if (!repo || !process.env.GH_TOKEN) return full('no PR evidence');
    const url = process.env.GITHUB_API_URL + '/repos/' + repo + '/commits/' + head + '/pulls?per_page=100';
    const response = await fetch(url,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,
      Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
    if (!response.ok || !mergedEvidence(await response.json(),head,repo)) return full('no unique merged PR evidence');
  }
  // Development Markdown is not a runtime input. Existing source-contract
  // and privacy tests DO read it; retain all tests with document references.
  // A new/unknown executable dependency on development documents fails closed.
  const runtimeRefs = grepFiles('development/|["' + "'" + ']development["' + "'" + ']',[
    'index.html','app','src','f1','f3','f4','f5','f1d-preview','f4b-preview',
    'e7-sw-v50.js','scripts/verify-publication.mjs','package.json']);
  if (runtimeRefs.length) return full('runtime document reference');
  const tests = grepFiles('development|\\.md',['tests']);
  if (tests.some(p => !/^tests\/[A-Za-z0-9_-]+\.test\.cjs$/.test(p) ||
      /playwright|preview_browser|python\s/i.test(readFileSync(p,'utf8')))) {
    return full('non-lightweight document dependency');
  }
  return {mode:'docs', ...range, paths, tests:[...new Set([
    'tests/e7-pre-f1-publish-guard.test.cjs', ...tests])].sort()};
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
    execFileSync('npm',['run','build'],{stdio:'inherit'});
    execFileSync(process.execPath,['--test',...result.tests],{stdio:'inherit'});
  }
  appendFileSync(process.env.GITHUB_OUTPUT,'mode='+result.mode+'\n');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
