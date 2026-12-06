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
 assert.deepEqual(rangeFor('push',push,c,[a]),{base:a,head:c});
 assert.deepEqual(rangeFor('push',push,c,[a,b]),{base:a,head:c});
 for(const event of [{...push,forced:true},{...push,after:b},{...push,before:'0'.repeat(40)},{...push,ref:'refs/heads/other'}]) assert.equal(rangeFor('push',event,c,[a]),null);
 assert.equal(rangeFor('push',push,c,[b]),null);
});
test('CI scope: main documentation shortcut requires unique exact merged PR evidence',async()=>{
 const {mergedEvidence}=await import('../scripts/ci-scope.mjs');
 const repo='meka-create/pokesleep-strategy';
 const pr={merged_at:'2026-12-07T00:00:00Z',merge_commit_sha:c,base:{ref:'main',repo:{full_name:repo}}};
 assert.equal(mergedEvidence([pr],c,repo),true);
 for(const data of [[],null,[pr,pr],[{...pr,merged_at:null}],[{...pr,merge_commit_sha:b}],[{...pr,base:{ref:'other',repo:{full_name:repo}}}],[{...pr,base:{ref:'main',repo:{full_name:'other/repo'}}}]]) assert.equal(mergedEvidence(data,c,repo),false);
});
