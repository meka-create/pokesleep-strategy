'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const a='a'.repeat(40), b='b'.repeat(40), c='c'.repeat(40);
const raw=(p, status='M', from='100644', to='100644')=>':'+from+' '+to+' abcdef 123456 '+status+'\0'+p+'\0';
test('CI scope: only regular development Markdown additions and modifications qualify',async()=>{
 const {documentPaths}=await import('../scripts/ci-scope.mjs');
 assert.deepEqual(documentPaths(raw('development/ROADMAP_CURRENT.md')+raw('development/RECORD_20261207.md','A','000000')),['development/ROADMAP_CURRENT.md','development/RECORD_20261207.md']);
 for(const path of ['app/file.js','tests/test.cjs','package.json','.github/workflows/ci.yml','development/input.json','development/nested/a.md','development/../index.md','docs/fixture.json','index.html','unknown.md']) {
  assert.equal(documentPaths(raw(path)),null);
  assert.equal(documentPaths(raw('development/ROADMAP_CURRENT.md')+raw(path)),null);
 }
 for(const data of ['',raw('development/A.md','D','100644','000000'),raw('development/A.md','M','100644','120000'),raw('development/A.md','M','100755'),raw('development/A.md').slice(0,-1),raw('development/A.md','R100')]) assert.equal(documentPaths(data),null);
});
test('CI scope: actual PR merge tree and exact main push range required',async()=>{
 const {rangeFor}=await import('../scripts/ci-scope.mjs');
 const pr={pull_request:{base:{ref:'main',sha:a},head:{sha:b}}};
 assert.deepEqual(rangeFor('pull_request',pr,c,[a,b]),{base:a,head:c});
 assert.equal(rangeFor('pull_request',pr,c,[a,c]),null);
 assert.equal(rangeFor('pull_request',pr,c,[b,a]),null);
 assert.equal(rangeFor('workflow_dispatch',{},c,[a]),null);
 const push={ref:'refs/heads/main',before:a,after:c,forced:false,created:false,deleted:false};
 assert.equal(rangeFor('push',push,c,[a]),null);
 assert.deepEqual(rangeFor('push',push,c,[a,b]),{base:a,head:c});
 for(const event of [{...push,forced:true},{...push,after:b},{...push,before:'0'.repeat(40)},{...push,ref:'refs/heads/other'}]) assert.equal(rangeFor('push',event,c,[a,b]),null);
 assert.equal(rangeFor('push',push,c,[b]),null);
});
test('CI scope: main documentation shortcut requires unique exact merged PR evidence',async()=>{
 const {mergedEvidence}=await import('../scripts/ci-scope.mjs');
 const repo='meka-create/pokesleep-strategy';
 const pr={head:{sha:b},merged_at:'2026-12-07T00:00:00Z',merge_commit_sha:c,base:{ref:'main',repo:{full_name:repo}}};
 assert.equal(mergedEvidence([pr],c,repo,b),true);
 for(const data of [[],null,[pr,pr],[{...pr,merged_at:null}],[{...pr,merge_commit_sha:b}],[{...pr,base:{ref:'other',repo:{full_name:repo}}}],[{...pr,base:{ref:'main',repo:{full_name:'other/repo'}}}]]) assert.equal(mergedEvidence(data,c,repo,b),false);
});

test('CI scope: reject ambiguous integration metadata',async()=>{
 const {mergedEvidence}=await import('../scripts/ci-scope.mjs');
 const repo='owner/repo';
 const pr={merged_at:'2024-02-29T23:59:59Z',merge_commit_sha:c,head:{sha:b},base:{ref:'main',repo:{full_name:repo}}};
 assert(mergedEvidence([pr],c,repo,b));
 for(const merged_at of [false,'false',1,'2026-02-29T00:00:00Z','2024-02-30T00:00:00Z','9999-01-01T00:00:00Z'])
  assert(!mergedEvidence([{...pr,merged_at}],c,repo,b));
 assert(!mergedEvidence([pr,{}],c,repo,b));
 assert(!mergedEvidence([pr],c,repo,a));
});

test('CI scope: require exact publication and completed TAP',async()=>{
 const {verifyBuild,verifyTap}=await import('../scripts/ci-scope.mjs');
 const report='v220 publication inputs verified, 93 PWA assets\n';
 verifyBuild(report);
 for(const x of ['',report+report,report.replace('93','92')]) assert.throws(()=>verifyBuild(x));
 const tap=['TAP version 13','# Subtest: X','ok 1 - X','  ---','  duration_ms: 1',"  type: 'test'",'  ...',
  '1..1','# tests 1','# suites 0','# pass 1','# fail 0','# cancelled 0','# skipped 0','# todo 0','# duration_ms 2',''].join('\n');
 verifyTap(tap,['X']);
 for(const x of ['',tap+tap,tap.slice(0,-1),tap.replace('ok ','not ok '),tap.replace('ok 1 - X','ok 1 - X # SKIP'),
  tap.replace('todo 0','todo 1'),tap.replace('cancelled 0','cancelled 1')]) assert.throws(()=>verifyTap(x,['X']));
 assert.throws(()=>verifyTap(tap,['Y']));
 assert.throws(()=>verifyTap(tap));
});
