// Diagnostic only. Python owns the matching logic, Node checks the emitted contract.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
test('Offline external block reports anonymous URL differences within 8 KiB',()=>{
 const result=spawnSync('python3',['-B','-c',`
import sys
from types import SimpleNamespace
from offline_audit import _block_summary
u='https://mock.invalid/?secret='
rows=[]
for i in range(50):
 for j in range(50):
  rows.append([len(rows),0,'fail',u+str(i),'net::ERR_FAILED'])
rows.append([len(rows),0,'route',u+'extra','Image'])
sys.stderr.write(_block_summary(SimpleNamespace(rows=rows,url='http://127.0.0.1:9',scope='1-2',target='p')))
`],{cwd:__dirname,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 assert.equal(result.stdout,'');
 const s=result.stderr;
 assert.ok(s.startsWith('R2_BLOCK ') && Buffer.byteLength(s)<=8192);
 assert.doesNotMatch(s,/secret|mock|https/);
 const d=JSON.parse(s.slice(9));
 assert.deepEqual(d.ABC,[0,1,2500]);
 assert.equal(d.AB,1);
 assert.equal(d.BC,51);
 assert.equal(d.omitURLs+d.details.length,51);
 assert.equal(d.omitRows+d.details.reduce((n,x)=>n+x.events.length,0),2501);
 assert.deepEqual(d.details[0].diff,[-1,1]);
});
