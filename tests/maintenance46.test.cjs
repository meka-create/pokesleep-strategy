'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
test('M46 adopted F4/F5: morning controls require a new inventory save',t=>{
 const child=spawnSync('python3',['-B','tests/maintenance46_browser.py'],{
  cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8',stdio:['ignore','pipe','inherit']});
 if(child.error)throw child.error;
 assert.equal(child.signal,null);
 assert.equal(child.status,0);
 const raw=child.stdout;
 const rows=raw.trim().split(/\r?\n/).map(x=>JSON.parse(x));
 const cases=rows.filter(x=>x.kind||x.uncooked);
 assert.deepEqual(cases.map(x=>x.kind||x.uncooked),['F4','F5','hidden']);
 assert.deepEqual(rows.filter(x=>x.evidence).map(x=>x.evidence),['F4-box','setting','F5-box','future']);
 for(const x of rows)if(x.evidence||cases.includes(x))t.diagnostic(JSON.stringify(x));
});
