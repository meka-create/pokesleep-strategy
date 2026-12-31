'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const snapshot=JSON.parse(read('f1/f1-b-target-source-v1.json'));
const traits=JSON.parse(read('f1/f1-b-help-traits-v1.json'));
const host={Uint8Array,TextEncoder,crypto,structuredClone};
host.self=host.window=host;
host.fetch=async url=>({ok:true,json:async()=>url.includes('traits')?traits:snapshot});
host.importScripts=(...files)=>{
 for(const file of files)vm.runInNewContext(read('app/'+file),host,{filename:file});
};
host.importScripts('e7-proposal-worker.js','e7-box-individual-stats-v105.js',
 'e7-pokemon-detail-shared-v81.js','e7-ingredient-quantities-v79.js','e7-box-csv-v50.js',
 '../f4/f4-c-stable-box-ids-v1.js');
const {PokeF1LegalBuild:legal,PokeF1BaseRates:rates,PokeF4F1RosterAdapter:roster,
 PokeMaster:master,PokeF1SkillValues:skills,PokeF4CRealStoreV112:store}=host;
const deps={snapshot,traits,legal,rates,roster,master,skillValues:skills,
 recipes:host.PokeRecipes,m1Lite:host.PokeM1LiteEnergyV128};
const fox={nickname:null,shiny:null,favorite:null,pokemon:'ロコン',level:70,skillLevel:1,nature:'やんちゃ',mint:false,ribbon:1000,
 ing1:'ワカクサ大豆',ing2:'ワカクサ大豆',ing3:'ワカクサ大豆',mainSkill:'げんきエールS',
 lv10:'睡眠EXPボーナス',lv25:'きのみの数S',lv50:'おてつだいボーナス',
 lv70:'おてつだいスピードS',lv80:'食材確率アップM'};
const variant={...fox,pokemon:'ﾛｺﾝ',ing1:'ﾜｶｸｻ大豆',mainSkill:'げんきｴｰﾙＳ',
 lv25:'きのみの数Ｓ',lv50:'おてつだいﾎﾞｰﾅｽ',lv70:'おてつだいスピードＳ'};
const profile=row=>roster.inspect([row],deps).get(0);
const evaluate=(row,options)=>rates.evaluate(row,snapshot,traits,options);
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b);
test('M26-I01 Vulpix status and independent team times',async()=>{
 const detail=evaluate(fox,{individualDetail:true,goodCamp:true,teammateHelpingBonusCount:4});
 near(detail.referenceHelpSeconds,3221.38);
 const shown=await host.PokeE7BoxStats.calculate(fox);
 assert.equal(shown.helpTime,'53分41秒');
 assert.equal(shown.carry,'19');
 assert.deepEqual([detail.berryCountPerBerryHelp,detail.ingredientProbabilityPerHelp,
  detail.mainSkillProbabilityPerEligibleHelp],[3,.168,.0256]);
 for(const [i,seconds] of [3047.95,2874.99,2701.56,2528.60,2355.17].entries()){
  near(evaluate(fox,{teammateHelpingBonusCount:i}).referenceHelpSeconds,seconds);
  near(profile(fox).ratesByTeammateBonus[i].helpSeconds,seconds);
 }
 near(evaluate(fox,{goodCamp:true}).referenceHelpSeconds,2539.958333333333);
});
test('M26-I01 locked, absent and capped bonuses',()=>{
 const locked={...fox,lv50:fox.lv80,lv80:fox.lv50};
 assert.equal(profile(locked).helpingBonus,false);
 near(evaluate(locked).referenceHelpSeconds,3221.38);
 assert.equal(profile({...locked,level:80}).helpingBonus,true);
 const capped={...fox,lv10:'おてつだいスピードM'};
 for(const i of [2,3,4])near(profile(capped).ratesByTeammateBonus[i].helpSeconds,2251.30);
 assert.equal(profile({...fox,lv50:'リサーチEXPボーナス'}).helpingBonus,false);
});
test('M26-I05 equivalent builds, active modifiers, detail grades and edits',()=>{
 const alt={...variant,lv50:fox.lv50.normalize('NFD'),nature:' やんちゃ　'};
 for(const row of [variant,alt]){
  assert.deepEqual(profile(row),profile(fox));
  assert.deepEqual(evaluate(row),evaluate(fox));
 }
 const ambiguous=structuredClone(snapshot);
 ambiguous.dictionaries.subskills['Inventory Up L']=variant.lv25;
 assert.throws(()=>legal.validateSource(ambiguous));
 const row={...fox,lv10:'最大所持数アップL',lv25:'スキル確率アップM',nature:'いじっぱり'};
 const mixed={...row,lv10:'最大所持数ｱｯﾌﾟＬ',lv25:'スキル確率アップＭ',nature:row.nature.normalize('NFD')};
 assert.deepEqual(profile(mixed),profile(row));
 const grade=host.PokeE7PokemonDetail.grade;
 assert.deepEqual([variant.lv25,alt.lv50,mixed.lv10,mixed.lv25,variant.lv70,'不明Ｓ'].map(grade),
  ['gold','gold','blue','blue','white','unknown']);
 alt.lv50='リサーチEXPボーナス';
 assert.equal(profile(alt).helpingBonus,false);
 assert.equal(profile(variant).helpingBonus,true);
});
test('M26-I05 exact forms only, duplicates and invalid builds excluded',()=>{
 for(const [pokemon,food,mainSkill] of [
  ['ロコン (アローラ)','ワカクサ大豆','おてつだいサポートS'],
  ['タマザラシ (ホリデー)','ピュアなオイル','料理チャンスS'],
  ['パンプジン (ギガだましゅ)','ずっしりカボチャ','エナジーチャージS']]){
  const row={...fox,pokemon,mainSkill,ing1:food,ing2:food,ing3:food};
  const other={...row,pokemon:(' '+pokemon.replace(' (','　 （').replace(')','） ')).normalize('NFD')};
  assert(profile(row));
  assert.deepEqual(profile(other),profile(row));
  const compact={...row,pokemon:pokemon.replace(' ','')};
  if(pokemon==='タマザラシ (ホリデー)'){
   assert.deepEqual(profile(compact),profile(row));
   assert.equal(profile({...row,pokemon:'タマザラシ(ホリデー2)'}),undefined);
  }else assert.equal(profile(compact),undefined);
 }
 assert.equal(host.PokeE7IngredientQuantities.get('ﾛｺﾝ　 （ｱﾛｰﾗ）','ﾜｶｸｻ大豆',3),4);
 for(const change of [{lv10:fox.lv25},{lv10:variant.lv25},{lv10:'きのみの数SS'},
  {ing2:'ほっこりポテト'},{pokemon:'ロコン (不明)'}]){
  const row={...fox,...change};
  assert(['INVALID','OUTSIDE_SCOPE'].includes(legal.auditBuild(row,snapshot).status));
  assert.equal(profile(row),undefined);
 }
});
test('M26-I06 fixed boundaries and per-roll 151-point mean',()=>{
 const value=(kind,level,fb)=>skills.skillValue('Charge Strength '+kind,level,{fieldBonusPercent:fb}).value;
 for(const [code,lv,fb,expected] of [['S',1,10,440],['M',1,10,968],['M',5,10,3619],
  ['M (Bad Dreams)',1,10,2904],['M (Bad Dreams)',1,35,3564],['S (Random)',1,10,83110/151],
  ['S',1,12.5,450]])assert.equal(value(code,lv,fb),expected);
});
const box='pokesleep-strategy-e7-box-v1';
function memory(items){
 const map=new Map([[box,JSON.stringify({version:1,items})]]);
 return {get length(){return map.size;},key:i=>[...map.keys()][i],
  getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
test('M26-I08-A import is atomic, legacy storage limits and stable indices differ',()=>{
 const keys=Object.keys(fox);
 for(const level of [0,1,70,71,79,80,100,101,150,151]){
  const row={...variant,level},items=[fox,row];
  for(const sep of [',','\t']){
   const csv=[keys,...items.map(x=>keys.map(k=>x[k]))].map(x=>x.join(sep)).join('\n');
   const parsed=host.E7BoxCsv.parseBox(csv);
   assert.equal(parsed.ok,level>=1&&level<=100);
   if(parsed.ok)assert.deepEqual(profile(parsed.items[1]),profile({...fox,level}));
   else{assert.equal(parsed.items.length,0);assert.match(parsed.errors[0],/3行目/);}
  }
  const ctx=host.PokeF4BE7ReadOnly.readSleepContext(memory(items),{
   weekClock:host.PokeF4BGameWeek,scope:{validWeek:()=>true,validEventId:()=>true}});
  assert.equal(ctx.status,level>=1&&level<=150?'SLEEP_CONTEXT_READY':'BLOCKED');
  if(level===101||level===150){
   const profiles=roster.inspect([row,fox],deps);
   assert(!profiles.has(0));assert.equal(profiles.get(1).id,'p1');
   assert.equal(roster.adapt({items:[row,fox,fox,fox,fox],camp:false,fieldBonus:0,
    favoriteTypes:[]},deps).reason,'INSUFFICIENT_VERIFIED_POKEMON');
  }
 }
});
test('M26 synthetic weekly Worker, adoption, legacy mixed Box and remaining Worker',async()=>{
 // Seven synthetic builds from the fixed M26 reference case, plus one archived Lv101.
 const member=(pokemon,food,mainSkill,extra)=>({...fox,pokemon,ing1:food,ing2:food,ing3:food,
  mainSkill,nature:'がんばりや',level:50,skillLevel:3,lv10:'最大所持数アップS',lv25:'最大所持数アップL',
  lv50:'最大所持数アップM',lv70:'おてつだいスピードM',lv80:'おてつだいスピードS',...extra});
 const items=[member('サーナイト','とくせんリンゴ','げんきオールS',{level:70,skillLevel:6,
  nature:'しんちょう',lv10:'スキル確率アップM',lv25:'スキル確率アップS',lv50:'おてつだいスピードM',
  lv70:fox.lv50,lv80:'最大所持数アップL'}),
  member('ニンフィア','モーモーミルク','げんきオールS',{level:70,skillLevel:6}),variant,
  member('ライチュウ','とくせんリンゴ','エナジーチャージS'),
  member('バクフーン','あったかジンジャー','エナジーチャージS (ランダム)',{
   lv10:fox.lv50,lv25:fox.lv70,lv50:'おてつだいスピードM',lv70:fox.lv25,lv80:'スキル確率アップS'}),
  member('カメックス','モーモーミルク','食材ゲットS'),
  member('オーダイル','マメミート','エナジーチャージS (ランダム)'),{...fox,level:101}];
 const storage=memory(items),raw=storage.getItem(box);
 const idDeps={identity:host.PokeF4CStableBoxIDs,crypto};
 const identity=await store.identities(storage,items,idDeps);
 assert.equal(identity.status,'IDENTITIES_READY',identity.reason);
 const weekStart='2026-12-07',eventId='manual:'+weekStart,field='ワカクサ本島';
 const ctx=t=>({status:'CONTEXT_READY',weekStart,eventId,clock:host.PokeF4BGameWeek.build(weekStart,t),
  fields:{field,source:null,camp:false,food:'curry'},savedBerrySetup:{types:['fire','water','electric'],exEffect:null},
  player:{bag:800,pot:57,bonuses:{[field]:50}},inventorySavedAt:t,
  inventoryValues:Object.fromEntries(Object.values(master.ingredients).map(k=>[k,0])),
  privateBoxRows:items,autoSleep:false,conditionRevision:'c',inventoryRevision:t});
 function run(context,previous){
  const plans=new Map([store.key('plan',weekStart,eventId),host.PokeF5MidweekV119.key(context)]
   .map(k=>[k,storage.getItem(k)]));
  const options={weeklyOptimization:true,manualNights:Array.from({length:7},()=>[2,3,4,5,6])};
  let result;
  host.postMessage=reply=>{result=reply.result;};
  host.onmessage({data:structuredClone({id:1,generation:host.PokeCollection.generation,
   context,previous,identity,plans,options,models:{snapshot,traits}})});
  assert.equal(result.status,'PROVISIONAL',result.reason);
  assert(result.slots.every(slot=>!slot.team.includes('p7')));
  return result;
 }
 const pre=ctx('2026-12-06T17:00:00+09:00'),mid=ctx('2026-12-09T13:35:00+09:00');
 const weekly=run(pre),commit=snapshot.upstream.commit;
 assert.equal(weekly.expectedEnergy,2077716.294);
 assert.equal(store.adopt(storage,{...pre,teamModel:deps},weekly,identity,commit,
  deps.recipes,pre.clock,null).status,'ADOPTED');
 const restored=await store.verifyExistingIdentities(storage,JSON.parse(storage.getItem(box)).items,idDeps);
 assert.deepEqual(restored.ids,identity.ids);
 const loaded=store.readPlan(storage,mid,restored,commit,deps.recipes,mid.clock);
 assert.equal(loaded.status,'STALE_ADOPTED');
 // Retain the pinned S0 result and independently sum the improved ledger.
 const auto=host.PokeF4CAutoV112;
 let baseline;
 host.PokeF4CAutoV112={...auto,improve:args=>{
  baseline=args.path;
  return auto.improve(args);
 }};
 let remaining;
 try{remaining=run(mid,loaded);}finally{host.PokeF4CAutoV112=auto;}
 assert.equal(Math.round(baseline.energy*1000)/1000,1374124.222);
 assert.equal(remaining.expectedRemainingEnergy,1374260.158);
 const future=remaining.slots.slice(remaining.anchorIndex);
 const sum=future.reduce((s,w,i)=>{
  const prev=baseline.slots[i],e=w.energyForecast;
  assert.equal(prev.recipeId,w.recipeId);
  assert((w.foodChance??1)>=(prev.foodChance??1)-1e-9);
  assert((w.potChance??1)>=(prev.potChance??1)-1e-9);
  if(!i||w.slot==='sleep')assert.deepEqual([...w.team],[...prev.team]);
  return s+e.spread.berry+e.spread.skill+e.instant.meal;
 },0);
 assert.equal(Math.round(sum*1000)/1000,remaining.expectedRemainingEnergy);
 assert.equal(storage.getItem(box),raw);
});
test('M26 Worker rejects a previous runtime generation before input access',()=>{
 let reply;
 host.postMessage=data=>{reply=data;};
 for(const generation of ['v202/2','v203/2','v204/2','v205/2','v206/2','v207/2','v208/2','v209/2','v210/2','v211/2','v212/2','v213/2','v214/2']){
  reply=null;
  host.onmessage({data:{id:2,generation}});
  assert.equal(reply.result.reason,'RELEASE_MISMATCH');
  assert.equal(reply.generation,'v216/2');
 }
});
