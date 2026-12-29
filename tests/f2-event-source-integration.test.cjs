'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const context=vm.createContext({window:{},Date,AbortController,setTimeout,clearTimeout,URL});
vm.runInContext(read('app/e7-f2-event-catalog-v1.js'),context);
const F2=context.window.PokeE7F2Catalog;
const data={
 bonus:[
  {name:'bountiful banquet week vol1',start:'2026-11-16T04:00:00',end:'2026-11-23T04:00:00',
   target:{specialty:'Ingredients'},effects:{extraIng:'nuts',ingredient:1,carryLimitAdd:10}},
  {name:'dream shard week 3',start:'2026-11-23T04:00:00',end:'2026-11-30T04:00:00',
   target:{},effects:{skillTrigger:1.25,dreamShard:1.5}},
  {name:'super skill week part 3',start:'2026-01-19T04:00:00',end:'2026-01-26T04:00:00',
   target:{specialty:'Skills'},effects:{skillTrigger:1.5,skillLevel:3}}
 ],
 drowsy:[{name:'GSD',day:'2026-11-23',bonus:1.5},{name:'GSD',day:'2026-11-24',bonus:3}]
};
const lang={events:{
 'bountiful banquet week vol1':'なんでもペロリ！ごちそうウィーク vol.1',
 'dream shard week 3':'ゆめのかけらGETウィーク vol.3',
 'super skill week part 3':'$t(events.super skill week) vol.3',
 'super skill week':'連発！スキルウィーク'
}};
const SHA='a'.repeat(40);
const mirror=v=>JSON.parse(JSON.stringify(v));
const catalog=()=>mirror(F2.prepare(data,lang,{revision:SHA,checkedAt:'2026-11-13T10:00:00Z'}));
const store=()=>{const map=new Map([['pokesleep-strategy-u3-e3-v1:selected','PRIVATE'],
 ['pokesleep-strategy-u3-e3-v1:2026-11-16:event:conditions','PROTECTED']]);
 return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
const responder=(up,ja,s=SHA)=>(url)=>{
 if(url===F2.API)return Promise.resolve({ok:true,text:async()=>JSON.stringify({sha:s})});
 if(url.endsWith('/'+F2.DATA))return Promise.resolve({ok:true,text:async()=>JSON.stringify(up)});
 if(url.endsWith('/'+F2.LANG))return Promise.resolve({ok:true,text:async()=>JSON.stringify(ja)});
 throw Error('Unexpected fetch URL '+url);
};
test('F2: source-pinned bilingual import validates 7-day JST and keeps daily drowsy separate',()=>{
 const result=catalog();
 assert.equal(result.bonus.length,3);assert.equal(result.drowsy.length,2);
 assert.equal(result.bonus[0].name,'super skill week part 3');
 assert.equal(result.translations['super skill week part 3'],'連発！スキルウィーク vol.3');
 const out=mirror(F2.candidate(result.bonus.find(e=>e.name==='dream shard week 3'),result));
 assert.equal(out.id,'pokesleep-tool:dream shard week 3:2026-11-23');
 assert.equal(out.eligibleFields,null);
 assert.deepEqual(out.dailyDrowsy.map(x=>x.bonus),[1.5,3]);
 assert.deepEqual(out.verifiedEffects,{skillTrigger:1.25,dreamShard:1.5});
 assert.match(out.bonus,/スキル発生率/);
 assert.doesNotMatch(out.bonus,/ねむけパワー/);
 const meal=mirror(F2.candidate(result.bonus.find(e=>e.name==='bountiful banquet week vol1'),result));
 assert.equal(meal.foodAll,true);assert.equal(meal.unknownEffects,true);
 assert.equal(meal.verifiedTarget.specialty,'Ingredients');
});
test('F2: quarantine 6/14/backwards/offset/seconds/shape/translation anomalies without losing normal events',()=>{
 const wrong=[
  {...data.bonus[0],end:'2026-11-22T04:00:00'},
  {...data.bonus[0],end:'2026-11-30T04:00:00'},
  {...data.bonus[0],end:'2026-11-09T04:00:00'},
  {...data.bonus[0],start:'2026-11-16T04:00:00+00:00'},
  {...data.bonus[0],start:'2026-11-16T04:00:30'},
  {...data.bonus[0],effects:null},
  {...data.bonus[0],target:{specialty:'Unknown'}},
  {...data.bonus[0],effects:{skillTrigger:-1}},
  {...data.bonus[0],effects:{fixedBerries:['ghost','ghost',null]}},
  {...data.bonus[0],name:'untranslated event'}
 ];
 const result=mirror(F2.prepare({bonus:[data.bonus[1],...wrong],drowsy:[
  ...data.drowsy,{name:'GSD',day:'2026-11-24',bonus:-2}]},lang,{revision:SHA}));
 assert.equal(result.bonus.length,1);
 assert.equal(result.invalidCount,11);
 assert.equal(result.drowsy.length,2);
 assert.throws(()=>F2.prepare({bonus:[],drowsy:[]},lang,{revision:SHA}),/No valid/);
 assert.throws(()=>F2.prepare({bonus:data.bonus},lang,{revision:SHA}),/schema/);
});
test('F2: fixed berries preserve null slots; area indices are not promoted to confirmed field',()=>{
 const row={...data.bonus[0],effects:{fixedBerries:['ghost',null,null],fixedAreas:[0,7]}};
 const got=mirror(F2.candidate(row,F2.prepare({bonus:[row],drowsy:[]},lang,{revision:SHA})));
 assert.deepEqual(got.verifiedEffects.fixedBerries,['ghost',null,null]);
 assert.equal(got.eligibleFields,null);
 assert.equal(got.changesBerries,true);
 assert.equal(got.unknownEffects,true);
});
test('F2: pinned same-commit fetch persists only public catalog; readback validates LKG',async()=>{
 const storage=store();
 const got=mirror(await F2.refresh({fetchImpl:responder(data,lang),storage,timeoutMs:1500,nowISO:'2026-11-13T10:00:00Z'}));
 assert.equal(got.revision,SHA);
 assert.equal(got.bonus.length,3);
 assert.equal(storage.map.get('pokesleep-strategy-u3-e3-v1:selected'),'PRIVATE');
 assert.equal(storage.map.get('pokesleep-strategy-u3-e3-v1:2026-11-16:event:conditions'),'PROTECTED');
 assert.equal(mirror(F2.readLastKnownGood(storage)).bonus.length,3);
 assert(!JSON.stringify(got).includes('PRIVATE'));
 assert.equal(storage.map.size,3);
});
test('F2: failed pair fetch, invalid commit, corrupted source, suspicious shrink cannot overwrite LKG',async()=>{
 const storage=store();
 await F2.refresh({fetchImpl:responder(data,lang),storage});
 const before=storage.getItem(F2.KEY);
 const invalidFns=[
  async()=>{throw Error('offline');},
  responder(data,lang,'invalid'),
  responder({bonus:[],drowsy:[]},lang),
  responder({bonus:[data.bonus[0]],drowsy:[]},lang),
  url=>url.endsWith('/'+F2.LANG)?Promise.reject(Error('Japanese source failed')):responder(data,lang)(url)
 ];
 for(const fn of invalidFns){
  await assert.rejects(()=>F2.refresh({fetchImpl:fn,storage,timeoutMs:1500}));
  assert.equal(storage.getItem(F2.KEY),before);
  assert.equal(mirror(F2.readLastKnownGood(storage)).bonus.length,3);
 }
 storage.setItem(F2.KEY,JSON.stringify({...catalog(),bonus:[{...data.bonus[0],start:'2026-11-16T04:00:00+00:00'}]}));
 assert.equal(F2.readLastKnownGood(storage),null);
});
test('F2: E7 selection is read-only until Save; service worker offline asset and root protection retained',()=>{
 const u3=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const sw=read('e7-sw-v50.js');
 assert.match(u3,/e7-f2-event-catalog-v1\.js/);
 assert.match(u3,/const cached=F2\.readLastKnownGood\(localStorage\)/);
 assert.match(u3,/F2\.refresh\(\{fetchImpl:fetch,storage:localStorage/);
 assert.match(u3,/Catalog refresh never mutates e3Selected, eventInfo, ledger, adopted plan or stock/);
 assert.match(u3,/pendingEventSource=structuredClone\(latest\)/);
 assert.match(u3,/const confirmed=E1\.confirmEventConditions\(edited,\{userConfirmed:true\}\)/);
 const save=u3.slice(u3.indexOf('function saveEventConditions'),u3.indexOf('// Share the save lock'));
 assert.match(save,/pointer=JSON\.stringify\(selection\)/);
 assert.match(save,/commitLocal\(localStorage,\[\.\.\.departing,\s*\.\.\.PokeF4CRealStoreV112\.zoneMove\(localStorage,confirmed,prev\.confirmed\?\.fields\.field,fields\.field,nowInJapan\(\)\+':00\+09:00'\),\s*\[planKey,oldPlan,raw\],\s*\[ledgerKey,oldLedger,ledger\],\[E3_SELECTED_KEY,selectedRaw,pointer\]\]/);
 assert.match(sw,/e7-f2-event-catalog-v1\.js/);
 assert.match(sw,/const CACHE='pokesleep-strategy-root-v[0-9]+'/ );
 assert(!read('index.html').includes('e7-f2-event-catalog-v1.js'));
});

test('pre-F3: corrupting one upcoming event, name, or daily bonus cannot poison the last-good catalog',async()=>{
 const storage=store(),at='2026-11-13T10:00:00Z';
 await F2.refresh({fetchImpl:responder(data,lang),storage,nowISO:at});
 const initial=storage.getItem(F2.KEY);
 const malformed=mirror(data);
 malformed.bonus[0].effects.ingredient=-3;
 await assert.rejects(()=>F2.refresh({fetchImpl:responder(malformed,lang),storage,nowISO:at}),
  /Previously validated upcoming event/);
 assert.equal(storage.getItem(F2.KEY),initial);
 const noJapanese=mirror(lang);
 delete noJapanese.events['dream shard week 3'];
 await assert.rejects(()=>F2.refresh({fetchImpl:responder(data,noJapanese),storage,nowISO:at}),
  /Previously validated upcoming event/);
 assert.equal(storage.getItem(F2.KEY),initial);
 const badDaily=mirror(data);
 badDaily.drowsy[0].bonus=-1;
 await assert.rejects(()=>F2.refresh({fetchImpl:responder(badDaily,lang),storage,nowISO:at}),
  /Previously validated upcoming daily bonus/);
 assert.equal(storage.getItem(F2.KEY),initial);
 // A malformed *historical* event is isolated without blocking valid future data.
 const historical=mirror(data);
 historical.bonus[2].effects.skillTrigger=-1;
 const updated=mirror(await F2.refresh({fetchImpl:responder(historical,lang),storage,nowISO:at}));
 assert.equal(updated.bonus.length,2);
 assert.equal(updated.invalidCount,1);
 assert(updated.bonus.some(x=>x.name==='bountiful banquet week vol1'));
 assert(updated.bonus.some(x=>x.name==='dream shard week 3'));
});
test('pre-F3: bundled offline 11/16 ingredient bonus matches pinned upstream; only explicit Save updates names',()=>{
 const u3=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const a=u3.indexOf('const EVENT_EMBEDDED_SNAPSHOT=');
 const b=u3.indexOf(';\nlet eventCandidates=',a);
 assert(a>=0&&b>a,'Bundled source changed format');
 const embedded=JSON.parse(u3.slice(a+'const EVENT_EMBEDDED_SNAPSHOT='.length,b));
 const event=embedded.find(x=>x.name==='bountiful banquet week vol1');
 assert(event,'11/16 event absent in offline bootstrap');
 assert.deepEqual(event.effects,{extraIng:'nuts',ingredient:1,carryLimitAdd:10});
 assert.match(u3,/JSON\.stringify\(\{name:latest\.name,effects:latest\.verifiedEffects/);
 assert.match(u3,/pendingEventSource=structuredClone\(latest\)/);
 assert.match(u3,/const confirmed=E1\.confirmEventConditions\(edited,\{userConfirmed:true\}\)/);
 const shell=read('index.html');
 assert.match(shell,/tab==='box'\?'global-box-v1':stamp\(\)/);
 assert(!F2.KEY.startsWith('pokesleep-strategy-e7-'),
  'Source cache key must not trigger Box hard-refresh in persistent shell');
});

test('Maintenance 14: Holiday origin mismatch preserves public LKG and private saves',async()=>{
 const browser=vm.createContext({window:{},Date,AbortController,setTimeout,clearTimeout,URL});
 vm.runInContext(read('f4/f4-m1-lite-energy-v128.js'),browser);
 browser.window.PokeM1LiteEnergyV128=browser.PokeM1LiteEnergyV128;
 vm.runInContext(read('app/e7-f2-event-catalog-v1.js'),browser);
 const f2=browser.window.PokeE7F2Catalog,storage=store();
 const supplied={name:'holiday 2026',start:'2026-12-21T04:00:00',end:'2026-12-28T04:00:00',
  target:{type:['ice']},effects:{ingredient:1,skillTrigger:1.25,skillLevel:3,dreamShard:2,
   fixedBerries:['ice',null,null],fixedAreas:[0,7]}};
 const translated={events:{...lang.events,'holiday 2026':'ホリデー2026'}};
 const upstream={...data,bonus:[...data.bonus,supplied]};
 const checked=await f2.refresh({fetchImpl:responder(upstream,translated),storage,nowISO:'2026-12-12T12:00:00+09:00'});
 const actual=f2.candidate(checked.bonus.find(row=>row.name===supplied.name),checked);
 assert.deepEqual([...actual.eligibleFields],['ワカクサ本島','ワカクサ本島EX']);
 assert.deepEqual(mirror(actual.verifiedEffects),supplied.effects);
 assert.equal(f2.holidayCandidate().upstreamRevision,'59b08da54e29bcda9f877be31dc832a4618bdc1a');
 const before=storage.getItem(f2.KEY);
 for(const effects of [{...supplied.effects,skillTrigger:1.5},{...supplied.effects,fixedAreas:[0,8]},
  {...supplied.effects,fixedBerries:['ice','ice',null]}]){
  await assert.rejects(()=>f2.refresh({storage,nowISO:'2026-12-12T12:00:00+09:00',
   fetchImpl:responder({...upstream,bonus:[...data.bonus,{...supplied,effects}]},translated,'b'.repeat(40))}));
  assert.equal(storage.getItem(f2.KEY),before);
 }
 assert.equal(storage.map.get('pokesleep-strategy-u3-e3-v1:selected'),'PRIVATE');
 assert.equal(storage.map.get('pokesleep-strategy-u3-e3-v1:2026-11-16:event:conditions'),'PROTECTED');
});
