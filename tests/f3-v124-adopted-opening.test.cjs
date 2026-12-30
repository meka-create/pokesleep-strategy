'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const load=p=>{const c={module:{exports:{}},globalThis:{},TextEncoder:globalThis.TextEncoder};vm.runInNewContext(read(p),c,{filename:p});return c.module.exports;};
const store=load('f4/f4-c-real-storage-v112.js');
const idsMod=load('f4/f4-c-stable-box-ids-v1.js');
const stable=i=>'f4c_'+String(i).padStart(32,'0');
test('v124: two-tab code paths use one no-write stable ledger read method',async()=>{
 const row=Object.fromEntries([
  'nickname','pokemon','level','skillLevel','ing1','ing2','ing3',
  'mainSkill','nature','mint','lv10','lv25','lv50','lv70','lv80',
  'ribbon','shiny','favorite'
 ].map(k=>[k,k==='level'?20:'']));
 row.pokemon='ピカチュウ';
 const rows=Array.from({length:5},(_,i)=>({...row,nickname:'unique'+i}));
 const boxRaw=JSON.stringify({version:1,items:rows});
 const salt='0123456789abcdef0123456789abcdef';
 const digests=rows.map(one=>{
  const order=['nickname','pokemon','level','skillLevel','ing1','ing2','ing3',
   'mainSkill','nature','mint','lv10','lv25','lv50','lv70','lv80','ribbon','shiny','favorite'];
  const c=JSON.stringify(['f4c-real-identity-v112',...order.map(k=>one[k])]);
  return crypto.createHash('sha256').update('f4c-v112|'+salt+'|'+c).digest('hex');
 });
 const ledgerRaw=JSON.stringify({version:1,salt,ledger:{version:1,
  entries:digests.map((digest,i)=>({digest,id:stable(i)}))}});
 const values=new Map([
  ['pokesleep-strategy-e7-box-v1',boxRaw],[store.LEDGER,ledgerRaw]]);
 const storage={getItem:key=>values.get(key)??null,setItem:()=>{throw Error('MUST_NEVER_WRITE');}};
 const verified=await store.verifyExistingIdentities(storage,rows,{
  identity:idsMod,crypto:crypto.webcrypto});
 assert.equal(verified.status,'IDENTITIES_READY',verified.reason);
 assert.equal(verified.ids.length,5);
 assert.equal(verified.byId.get(stable(1)),1);
 const altered=await store.verifyExistingIdentities(storage,[...rows].reverse(),{
  identity:idsMod,crypto:crypto.webcrypto});
 assert.equal(altered.status,'BLOCKED');
 assert.equal(values.get(store.LEDGER),ledgerRaw);
});
test('M15-G: recipe-based preparation goals never apply the retired adopted-opening projection',()=>{
 const html=read('app/U2_Prep_Local_Ingredients_20261109_v50_E7.html');
 const ui=read('app/e7-f3-prep-goals-v88.js');
 const sw=read('e7-sw-v50.js');
 assert.doesNotMatch(html,/src="\.\.\/f3\/f3-adopted-opening-v124\.js"/);
 assert.doesNotMatch(sw,/f3-adopted-opening-v124\.js/);
 assert.doesNotMatch(ui,/applyAdoptedOpening|PokeF3AdoptedOpening|watchedPlan|refreshPlan|Store\.readPlan|deductedExpected|控除/);
 assert.match(ui,/const result=Opt\.make\(/);
 assert.match(ui,/drawGoals\(result\.goals\)/);
 assert.match(ui,/syncFreeCapacity\(result\.goals,ctx\.bag\)/);
 assert.match(html,/src="\.\.\/f4\/f4-c-real-storage-v112\.js"/);
 assert.match(html,/id="e7-v94-landscape-food-grid"/);
 assert.match(html,/aspect-ratio:5 \/ 4/);
 assert.match(read('app/e7-ingredient-size-v123.css'),/scale\(1\.13\)/);
});
test('M15-G: preparation recommendation retains no-write identity verification and stale-response protection',()=>{
 const ui=read('app/e7-f3-prep-goals-v88.js');
 assert.match(ui,/verifyExistingIdentities\(localStorage/);
 assert.match(ui,/if\(token!==renderToken\)return/);
 assert.match(ui,/hasExclusions\(box\)/);
 assert.match(ui,/verifiedLedger!==undefined/);
 assert.match(ui,/currentScenario=caveat\?null/);
 assert.match(ui,/guardUndoScreen\(window\)/);
 assert.match(ui,/showRecommendations\(result,box\.items\)/);
});
