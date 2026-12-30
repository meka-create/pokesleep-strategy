'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
test('F4 lazy reference must skip private box scan and pinned JSON until explicit expansion',()=>{
 const s=read('app/e7-f3-prep-goals-v88.js');
 assert.match(s,/productionDetails\.addEventListener\('toggle',requestOpenScenario\)/);
 assert.match(s,/if\(!productionDetails\.open\|\|!currentScenario\)return/);
 assert.match(s,/if\(lastRequestedToken===token\)return/);
 assert.doesNotMatch(s,/^\s*void refreshProduction\(ctx,result,token\);/m);
 assert.doesNotMatch(s,/localStorage\.setItem|localStorage\.removeItem/);
 assert.match(read('e7-sw-v50.js'),/const CACHE='pokesleep-strategy-root-v[0-9]+'/ );
});
