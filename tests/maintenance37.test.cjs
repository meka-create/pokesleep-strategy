'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const snapshot=JSON.parse(read('f1/f1-b-target-source-v1.json'));
const traits=JSON.parse(read('f1/f1-b-help-traits-v1.json'));
function boot(){
 const h={Uint8Array,TextEncoder,crypto,structuredClone};
 h.window=h.self=h;
 h.fetch=async url=>({ok:true,json:async()=>url.includes('traits')?traits:snapshot});
 h.importScripts=(...files)=>files.forEach(f=>vm.runInNewContext(read('app/'+f),h,{filename:f}));
 h.importScripts('e7-species-v59.js','e7-sprites-v59.js','e7-proposal-worker.js',
  'e7-box-individual-stats-v105.js','e7-ingredient-quantities-v79.js','e7-box-csv-v50.js',
  '../f3/f3-b-production-scenario-v1.js','../f4/f4-c-stable-box-ids-v1.js');
 return h;
}
const host=boot();
const {PokeF1LegalBuild:legal,PokeF1BaseRates:rates,PokeF4F1RosterAdapter:roster,
 PokeMaster:master,PokeF1SkillValues:skills}=host;
const deps={snapshot,traits,legal,rates,roster,master,skillValues:skills,recipes:host.PokeRecipes,
 m1Lite:host.PokeM1LiteEnergyV128};
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b);
test('M37 raw price, invalid prices and recipe independence',()=>{
 assert.equal(skills.averageIngredientEnergy(master),143.15);
 for(const b of [null,false,'50',NaN,Infinity,-5,1,50.5,105,{}])
  assert.equal(skills.averageIngredientEnergy(master,b),null);
 assert.equal(skills.averageIngredientEnergy({...master,strength:{}},50),null);
 for(const strength70 of [1,50000])for(const [b,expected] of [[0,143.15],[50,214.725],[60,229.04],[100,286.3]])
  near(skills.averageIngredientEnergy({...master,recipes:[{strength70}]},b),expected);
});
for(const [skillCode,amounts] of [['Ingredient Magnet S',[6,8,11,14,17,21,24]],
 ['Ingredient Magnet S (Present)',[4,6,8,10,12,15,17]]]){
 test('M37 one field multiplier across levels and stock for '+skillCode,()=>{
  for(const [i,q] of amounts.entries())for(const b of [0,5,50,60,100])for(const n of [0,.5,1,2]){
   const p={skillCode,selectedMainSkillLevel:i+1};
   near(skills.ingredientMagnetReference(p,n,skills.averageIngredientEnergy(master,b)),2863*q*n*(100+b)/2000);
   assert.equal(skills.ingredientMagnetReference(p,n,null),null);
  }
 });
}

test('M37 empty or duplicate normalized additions fail before publication',()=>{
 const source=read('f1/f1-b-legal-build-v2.js');
 for(const bad of ['　','  ロコン （アローラ）  ']){
  const scope={};
  assert.throws(()=>vm.runInNewContext(source.replace("alolaFox('キュウコン (アローラ)'","alolaFox('"+bad+"'"),scope),
   {code:'ADDITIONAL_FORM_NAME'});
  assert.equal(scope.PokeF1LegalBuild,undefined);
 }
});
test('M37 collision and provenance checks still apply after successful lookups',()=>{
 const source=structuredClone(snapshot);
 assert.equal(legal.validateSource(source).size,66);
 source.targets[0].name=' ロコン （アローラ） ';
 assert.throws(()=>legal.validateSource(source),{code:'TARGET_PROFILE'});
 source.upstream.pokemonJson.gitBlob='0'.repeat(40);
 assert.throws(()=>legal.validateSource(source),{code:'PROVENANCE'});
});
test('M37 each worker owns one private index and immutable definitions',()=>{
 const second=boot().PokeF1LegalBuild;
 for(const api of [legal,second]){
  assert(!Object.values(api).some(x=>Object.prototype.toString.call(x)==='[object Map]'));
  for(const f of api.ADDITIONAL_FAMILIES){
   assert(Object.isFrozen(f));
   for(const t of f){
    assert(Object.isFrozen(t)&&Object.isFrozen(t.sourceProfile));
    assert.equal(api.additionalForm(' '+t.name+' '),t);
   }
  }
  for(const bad of [null,'','未登録','ロコン(アローラ)','ピカチュウ (ハロウィン3)'])
   assert.equal(api.additionalForm(bad),null);
 }
 assert.notEqual(second.additionalForm('ラティオス'),legal.additionalForm('ラティオス'));
});

const groups=legal.ADDITIONAL_FAMILIES.slice(5,5+82),added=groups.flat();
const profile=item=>roster.inspect([item],deps).get(0);
const jp=k=>snapshot.dictionaries.ingredients[k];
function row(t,level=60){
 const p=t.sourceProfile,first=jp(p.ing1.name);
 return {nickname:null,pokemon:t.name,level,skillLevel:skills.maxLevel(p.mainSkill),
  ing1:first,ing2:first,ing3:first,mainSkill:p.mainSkillJa,nature:'てれや',mint:false,
  lv10:'睡眠EXPボーナス',lv25:'リサーチEXPボーナス',lv50:'ゆめのかけらボーナス',
  lv70:'おてつだいスピードS',lv80:'きのみの数S',ribbon:0,shiny:null,favorite:null};
}
const item=name=>row(legal.additionalForm(name));
test('M37 150 source records grouped by ancestor and form, including partial lineages',()=>{
 // SHA-256 of UTF-8 JSON arrays extracted from nitoyon/pokesleep-tool b5ef00fd,
 // pokemon.json (da9ddc01) in source order, grouped by (ancestor ?? id, form),
 // translated via ja/pokemons and ja/skills. Missing third choice is null.
 const data=groups.map(g=>g.map(t=>{
  const p=t.sourceProfile;
  return [t.name,t.upstreamName,t.pokedexId,t.type,t.specialty,t.evolutionCount,t.evolutionLeft,
   p.frequency,p.carryLimit,p.ingredientRate,p.skillRate,p.mainSkill,p.mainSkillJa,p.ing1,p.ing2,p.ing3];
 }));
 assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(data)).digest('hex'),
  'ad4c9189b4931454c6f4d85019055d05bcd2796dfa2350a2199daaa7a393010d');
 assert.equal(added.length,150);
 const all=[...snapshot.targets,...legal.ADDITIONAL_FAMILIES.flat()];
 for(const k of ['name','upstreamName'])assert.equal(new Set(all.map(t=>legal.norm(t[k]))).size,258);
 assert.equal(legal.validateSource(snapshot).size,66);
});
test('M37 display master, skill and evolution fields agree for each addition',()=>{
 assert.equal(new Set(master.species.map(m=>m.name)).size,258);
 for(const t of added){
  const m=master.species.find(m=>m.name===t.name),p=t.sourceProfile;
  assert.deepEqual([m.id,m.english,m.type,m.specialty,m.skill,m.skillName,m.frequency,m.carryLimit,
   m.ingRate,m.skillRate,m.evolutionCount,m.evolutionLeft],
   [t.pokedexId,t.upstreamName,t.type,t.specialty,p.mainSkill,p.mainSkillJa,p.frequency,p.carryLimit,
    p.ingredientRate,p.skillRate,t.evolutionCount,t.evolutionLeft],t.name);
  assert.equal(legal.additionalForm(t.name),t);
  assert(!profile({...row(t),skillLevel:skills.maxLevel(p.mainSkill)+1}));
 }
 for(const [name,n,left] of [['ピカチュウ',1,1],['イーブイ',0,1],['タマザラシ',0,2]]){
  const m=master.species.find(x=>x.name===name);
  assert.deepEqual([m.evolutionCount,m.evolutionLeft],[n,left]);
  for(const costume of master.species.filter(x=>x.name.startsWith(name+' (')))
   assert.deepEqual([costume.evolutionCount,costume.evolutionLeft],[-1,0]);
 }
});
test('M37 all 886 legal ingredient combinations reach the roster with correct quantities',()=>{
 let count=0;
 for(const t of added){
  const m=master.species.find(x=>x.name===t.name);
  const choices=[1,2,3].map(i=>m.ings.filter(x=>x&&x['c'+i]>0));
  for(const a of choices[0])for(const b of choices[1])for(const c of choices[2]){
   const x={...row(t),ing1:jp(a.name),ing2:jp(b.name),ing3:jp(c.name)};
   const u=profile(x),r=u.ratesByTeammateBonus[0];
   assert.equal(u.speciesId,m.id);
   assert.equal(u.carryLimit,m.carryLimit+5*Math.max(0,m.evolutionCount));
   near(r.helpSeconds,m.frequency*.882);
   near(r.skillProbabilityPerEligibleHelp,m.skillRate/100);
   const expected={};
   [a,b,c].forEach((food,i)=>{
    const q=food['c'+(i+1)];
    assert.equal(host.PokeE7IngredientQuantities.get(x.pokemon,jp(food.name),i+1),q);
    expected[food.name]=(expected[food.name]||0)+q*m.ingRate/300;
   });
   assert.deepEqual(Object.keys(r.ingredientCountsPerHelp).sort(),Object.keys(expected).sort());
   for(const k in expected)near(r.ingredientCountsPerHelp[k],expected[k]);
   count++;
  }
  assert(!profile({...row(t),ing1:jp(m.ings[1].name)}));
 }
 assert.equal(count,886);
});
test('Four C2 forms enter scope while Night Cap stays outside calculation',async()=>{
 for(const pokemon of ['ミュウツー','ヘラクロス','ムウマージ','ミミッキュ']){
  assert.equal(legal.auditBuild({pokemon},snapshot).inScope,true);
  assert.notEqual((await host.PokeE7BoxStats.calculate({pokemon})).state,'OUT_OF_SCOPE');
 }
 const excluded=['Pikachu (Low Key)'];
 for(const pokemon of excluded){
  assert.equal(legal.auditBuild({pokemon},snapshot).inScope,false);
  assert.equal((await host.PokeE7BoxStats.calculate({pokemon})).state,'OUT_OF_SCOPE');
 }
});
test('M37 form sprite mapping, both ordinary and shiny',()=>{
 for(const [name,id] of [['ウパー (パルデア)',10253],['ピカチュウ (キャプテン)',25],
  ['ムウマ',200],['モンメン',546],['エルフーン',547],
  ...['こだましゅ','ちゅうだましゅ','おおだましゅ','ギガだましゅ'].flatMap((size,i)=>[
   ['バケッチャ ('+size+')',[10027,710,10028,10029][i]],
   ['パンプジン ('+size+')',[10030,711,10031,10032][i]]])]){
  for(const shiny of [false,true])assert(host.PokeSprite.spriteUrl({pokemon:name,shiny})
   .endsWith('/pokemon/'+(shiny?'shiny/':'')+id+'.png'));
 }
});
test('M37 roster qualification and production skills do not expand special eligibility',()=>{
 const counts={};
 for(const t of added){
  const p=profile(row(t));
  counts[p.skillCode]=(counts[p.skillCode]||0)+1;
  assert.equal(p.healerRole==='TEAM_WIDE_HEALER',p.skillCode==='Energy for Everyone S');
  assert(!p.specialTeamMember&&!p.sleepOnly);
  if(p.skillCode==='Ingredient Magnet S')near(skills.ingredientMagnetReference(p,1,
   skills.averageIngredientEnergy(master,50)),5153.4);
  if(p.skillCode==='Ingredient Draw S'){
   const pool={27:['potato','corn','pumpkin'],557:['potato','oil','avocado'],558:['potato','oil','avocado'],
    701:['herb','ginger','sausage'],742:['honey','oil','corn'],743:['honey','oil','corn']};
   const draw=deps.m1Lite.forecastDraw(p,1,skills);
   assert.deepEqual([...draw.pool].sort(),pool[t.pokedexId].sort());
   assert.equal(draw.amount,18);
  }
 }
 assert.deepEqual(counts,{'Ingredient Magnet S':21,'Charge Energy S':28,'Charge Strength S':18,
  'Charge Strength S (Random)':13,'Charge Strength M':14,'Energy for Everyone S':13,
  'Energizing Cheer S':5,'Ingredient Draw S':6,'Extra Helpful S':5,'Cooking Power-Up S':11,
  'Tasty Chance S':5,'Berry Burst':7,'Dream Shard Magnet S (Random)':4});
 const magnets=[...snapshot.targets,...legal.ADDITIONAL_FAMILIES.flat()].filter(t=>skills.isIngredientMagnet(t.sourceProfile.mainSkill));
 assert.equal(magnets.length,32);
 for(const t of magnets)near(skills.ingredientMagnetReference(profile(row(t)),1,skills.averageIngredientEnergy(master,60)),
  (t.name==='デリバード'?17:t.sourceProfile.mainSkill==='Ingredient Magnet S (Plus)'?18:24)*229.04);
});

test('M37 two choices, unlock boundaries, ribbon and trained forms',()=>{
 const x=item('コイル'),t=legal.additionalForm(x.pokemon);
 assert(!t.sourceProfile.ing3);
 for(const [level,n] of [[29,1],[30,2],[59,2],[60,3],[100,3]]){
  const p=profile({...x,level}),a=t.sourceProfile.ing1;
  near(p.ratesByTeammateBonus[0].ingredientCountsPerHelp[a.name],
   (a.c1+(n>=2?a.c2:0)+(n===3?a.c3:0))/n*t.sourceProfile.ingredientRate/100);
 }
 assert(!profile({...x,level:101}));
 assert(!profile({...x,ing3:null}));
 const y=item('ピカチュウ');
 for(const [ribbon,bonus] of [[0,0],[200,1],[500,3],[1000,6],[2000,8]]){
  const p=profile({...y,ribbon});
  assert.equal(p.carryLimit,22+bonus);
  const camp=roster.adapt({items:[{...y,ribbon}],camp:true,fieldBonus:50,favoriteTypes:[],forIngredientRecommendations:true},deps);
  assert.equal(camp.profiles[0].carryLimit,Math.ceil((22+bonus)*1.2));
 }
 const speed=level=>profile({...y,level}).ratesByTeammateBonus[0].helpSeconds;
 near(speed(69),2700*.864);
 near(speed(70),2700*.8016);
 const trained={...y,nature:'いじっぱり'};
 near(profile({...trained,mint:true}).ratesByTeammateBonus[0].helpSeconds,speed(60));
 assert(profile(trained).ratesByTeammateBonus[0].helpSeconds<speed(60));
});
test('M37 CSV, incomplete details, duplicate species and F3 normal production',async()=>{
 for(const name of ['ムウマ','エルフーン','イーブイ','フシギダネ','ウパー (パルデア)']){
  const x=item(name),original=JSON.stringify(x);
  const parsed=host.E7BoxCsv.parseBox(Object.keys(x).join(',')+'\n'+Object.values(x).join(','));
  assert(parsed.ok);
  assert.deepEqual(profile(parsed.items[0]),profile(x));
  const twins=roster.inspect([x,{...x,level:45}],deps);
  assert.equal(twins.size,2);
  assert.notEqual(twins.get(0).id,twins.get(1).id);
  assert.equal((await host.PokeE7BoxStats.calculate(x)).state,'F1_VERIFIED_FORMULA');
  assert.equal((await host.PokeE7BoxStats.calculate({...x,mint:null})).state,'SPECIES_BASE_ONLY');
  const k=legal.additionalForm(name).sourceProfile.ing1.name;
  const rec=host.PokeF3ProductionScenario.recommend({items:[x],camp:false,targetIngredients:{[k]:1}},deps);
  assert.deepEqual([...rec.byIngredient[k]],[0]);
  assert.equal(JSON.stringify(x),original);
 }
});

test('M37 each independent screen loads the common tap style',()=>{
 const docs=['index.html',...['U2_Prep_Local_Ingredients','U3_Strategy_UI','U4_Box_Preview']
  .map(name=>'app/'+name+'_20261109_v50_E7.html')];
 for(const doc of docs)assert.match(read(doc),/rel="stylesheet" href="(?:app\/)?e7-feedback-v66\.css"/);
 assert.match(read('app/e7-feedback-v66.css'),/:root\s*\{\s*-webkit-tap-highlight-color: transparent;\s*\}\s*$/);
});

function context(items,time='2026-12-06T17:00:00+09:00',bonus=50){
 const weekStart='2026-12-07',field='ワカクサ本島';
 return {status:'CONTEXT_READY',weekStart,eventId:'manual:'+weekStart,
  clock:host.PokeF4BGameWeek.build(weekStart,time),fields:{field,source:null,camp:false,food:'curry'},
  savedBerrySetup:{types:['fire','water','ice'],exEffect:null},
  player:{bag:800,pot:57,bonuses:{[field]:bonus}},inventorySavedAt:time,
  inventoryValues:Object.fromEntries(Object.values(master.ingredients).map(k=>[k,0])),
  privateBoxRows:items,autoSleep:true,conditionRevision:'c',inventoryRevision:time};
}
function worker(h,ctx,identity,previous,plans=new Map()){
 let result;
 h.postMessage=reply=>{result=reply.result;};
 h.onmessage({data:structuredClone({id:1,generation:h.PokeCollection.generation,
  context:ctx,previous,identity,plans,options:{weeklyOptimization:true},models:{snapshot,traits}})});
 return result;
}
const team=()=>['ユキハミ','モスノウ','フシギダネ','イーブイ','ゼニガメ','シャワーズ'].map(item);
test('M37 missing field settings cannot take the single argument default',()=>{
 const ctx=context(team());
 delete ctx.player.bonuses[ctx.fields.field];
 assert.equal(worker(boot(),ctx).reason,'FIELD_BONUS_REQUIRED');
});
test('M37 weekly and remaining worker use one real price, preserving the adopted past',async()=>{
 const h=boot(),store=h.PokeF4CRealStoreV112,mid=h.PokeF5MidweekV119,items=team();
 const original=h.PokeF1SkillValues,prices=[];
 h.PokeF1SkillValues={...original,averageIngredientEnergy(...args){
  const value=original.averageIngredientEnergy(...args);
  prices.push(value);
  return value;
 }};
 const key='pokesleep-strategy-e7-box-v1',raw=JSON.stringify({version:1,items});
 const map=new Map([[key,raw]]);
 const storage={get length(){return map.size;},key:i=>[...map.keys()][i],
  getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const identity=await store.identities(storage,items,{identity:h.PokeF4CStableBoxIDs,crypto});
 const pre=context(items),now=context(items,'2026-12-09T13:35:00+09:00');
 const w=worker(h,pre,identity);
 assert.equal(w.status,'PROVISIONAL',w.reason);
 assert.equal(w.slots.length,29);
 assert(w.ingredientMagnetReferenceExpected>0);
 const commit=snapshot.upstream.commit;
 assert.equal(store.adopt(storage,{...pre,teamModel:deps},w,identity,commit,deps.recipes,pre.clock,null).status,'ADOPTED');
 const prior=store.readPlan(storage,now,identity,commit,deps.recipes,now.clock);
 const plans=new Map([store.key('plan',now.weekStart,now.eventId),mid.key(now)].map(k=>[k,storage.getItem(k)]));
 const saved=JSON.stringify([...map]);
 const next=worker(h,now,identity,prior,plans);
 assert.equal(next.status,'PROVISIONAL',next.reason);
 assert(next.ingredientMagnetReferenceExpected>0);
 assert.equal(prices.length,2);
 prices.forEach(v=>near(v,214.725));
 for(let i=0;i<=next.anchorIndex;i++)assert.deepEqual([...next.slots[i].team],
  Array.from(prior.slots[i].teamIndices,j=>'p'+j));
 assert.equal(JSON.stringify([...map]),saved);
 assert.equal(map.get(key),raw);
});

// M38 shares the real Worker, roster, storage and source fixtures above.
const promotedNames=[
 'ピカチュウ (ホリデー)','ニャース','ペルシアン','イーブイ (ホリデー)','リオル',
 'ピィ','ピッピ','ピクシー','トゲピー','トゲチック','マネネ','バリヤード','フワンテ',
 'ピカチュウ (ハロウィン)','イーブイ (ハロウィン)'
];
const promoted=promotedNames.map(name=>legal.additionalForm(name));
const costumes=[...promotedNames.filter(s=>s.includes(' (')),'ピカチュウ (キャプテン)','タマザラシ (ホリデー)'];
const form=name=>legal.additionalForm(name)||snapshot.targets.find(t=>t.name===name);
test('M38 17 physical forms, 15 definitions and two year aliases, pinned upstream stats',()=>{
 // Independently serialized from b5ef00fd pokemon.json and ja dictionaries in promotedNames order.
 // Both Halloween2 entries differ only by name, form and arrival.
 const records=promoted.map(t=>{
  const p=t.sourceProfile;
  return [t.name,t.upstreamName,t.pokedexId,t.type,t.specialty,t.evolutionCount,t.evolutionLeft,
   p.frequency,p.carryLimit,p.ingredientRate,p.skillRate,p.mainSkill,p.mainSkillJa,p.ing1,p.ing2,p.ing3];
 });
 assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(records)).digest('hex'),
  'd33400bea5e30e6aeff0a5d15527433012f2f245f4914b81d1f514af49b51401');
 const all=[...snapshot.targets,...legal.ADDITIONAL_FAMILIES.flat()];
 assert.equal(new Set(all.map(t=>t.pokedexId)).size,239);
 assert.equal(new Set(all.map(t=>legal.speciesName(t.name))).size,258);
 assert.equal(legal.ADDITIONAL_FAMILIES.slice(87,97).length,10);
 assert.equal(master.species.length,258);
});
test('M38 all 86 legal ingredient combinations reach the roster with correct quantities',()=>{
 let count=0;
 for(const t of promoted){
  const m=master.species.find(x=>x.name===t.name);
  const choices=[1,2,3].map(i=>m.ings.filter(x=>x&&x['c'+i]>0));
  for(const a of choices[0])for(const b of choices[1])for(const c of choices[2]){
   const x={...row(t),ing1:jp(a.name),ing2:jp(b.name),ing3:jp(c.name)};
   const u=profile(x),r=u.ratesByTeammateBonus[0];
   assert.equal(u.speciesId,m.id);
   assert.equal(u.carryLimit,m.carryLimit+5*Math.max(0,m.evolutionCount));
   near(r.helpSeconds,m.frequency*.882);
   near(r.skillProbabilityPerEligibleHelp,m.skillRate/100);
   const expected={};
   [a,b,c].forEach((food,i)=>{
    const q=food['c'+(i+1)];
    assert.equal(host.PokeE7IngredientQuantities.get(x.pokemon,jp(food.name),i+1),q);
    expected[food.name]=(expected[food.name]||0)+q*m.ingRate/300;
   });
   assert.deepEqual(Object.keys(r.ingredientCountsPerHelp).sort(),Object.keys(expected).sort());
   for(const k in expected)near(r.ingredientCountsPerHelp[k],expected[k]);
   count++;
  }
  assert(!profile({...row(t),ing1:jp(m.ings[1].name)}));
 }
 assert.equal(count,86);
});
test('M38 legal levels, stock, unpriced effects and invalid builds',()=>{
 let count=0;
 for(const [i,t] of promoted.entries()){
  const k=t.sourceProfile.mainSkill,cap=i<5?8:7;
  assert.equal(rates.skillMax(k),cap);
  assert.equal(skills.maxLevel(k),cap);
  for(let n=1;n<=cap;n++){
   const p=profile({...row(t),skillLevel:n}),r=p.ratesByTeammateBonus[0];
   assert(!p.specialTeamMember&&!p.healerRole);
   assert.equal(p.skillCode,k);
   const stock=host.PokeCollection.screen(skills,p,r,'morning');
   assert(stock.mean>0);
   assert.equal(stock.parts[0].cap,[3,5,6,7,10,11,13].includes(i)?1:2);
   const v=skills.skillValue(k,n);
   if(i<13)assert.deepEqual([v.status,v.unit,v.value,v.weeklyEnergy],
    [i<5?'NON_ENERGY':'CONTEXT_REQUIRED',null,null,null]);
   count++;
  }
  for(const n of [0,cap+1,1.5]){
   assert.equal(skills.skillValue(k,n).status,'INVALID_LEVEL');
   assert(!profile({...row(t),skillLevel:n}));
  }
  assert(!profile({...row(t),mainSkill:'へんしん (スキルコピー)'}));
 }
 assert.equal(count,110);
 assert(!Object.hasOwn(skills.TABLES,'Dream Shard Magnet S'));
 assert.equal(skills.skillValue('Dream Shard Magnet S (Random)',8).value,2875);
 assert.equal(skills.skillValue('Unknown',1).status,'UNSUPPORTED_SKILL');
 assert(!legal.MEW_SKILL_KEYS.includes('Skill Copy (Mimic)'));
});
test('M38 event and EX skill boosts cap independently of numeric effects',()=>{
 const input=promoted.map((t,i)=>profile({...row(t),skillLevel:i<5?6:5}));
 const event={status:'EVENT_READY',official:true,target:{},skillLevel:1,skillTrigger:1.25,
  ingredient:0,berry:0,carryLimitAdd:0,globalCarryLimitAdd:0,carryLimitMul:1};
 for(const [i,p] of input.entries()){
  const ex={types:[p.pokemonType],mainTime:.9,otherTime:1.15,mainCarry:0,effect:'skill'};
  for(const [e,inc] of [[event,1],[{...event,ex},2],[{...event,ex,skillLevel:3},2]]){
   const r=deps.m1Lite.withEvent([p],e,skills);
   assert.equal(r.status,'ROSTER_READY',r.reason);
   assert.equal(r.profiles[0].selectedMainSkillLevel,p.selectedMainSkillLevel+inc);
   near(r.profiles[0].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,
    p.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp*1.25);
  }
 }
});
test('M38 costume spelling only affects lookup, including pinned Spheal and F3',async()=>{
 for(const name of costumes){
  const t=form(name),x=row(t),k=t.sourceProfile.ing1.name;
  for(const gap of ['',' '])for(const full of [true,false]){
   const pokemon=name.replace(' (',gap+(full?'（':'(')).replace(')',full?'）':')');
   const y={...x,pokemon},raw=JSON.stringify(y);
   assert.equal(legal.speciesName(pokemon),name);
   assert.deepEqual(profile(y),profile(x));
   assert.equal((await host.PokeE7BoxStats.calculate(y)).state,'F1_VERIFIED_FORMULA');
   assert.equal(host.PokeE7IngredientQuantities.get(pokemon,y.ing1,1),t.sourceProfile.ing1.c1);
   const rec=host.PokeF3ProductionScenario.recommend({items:[y],camp:false,targetIngredients:{[k]:1}},deps);
   assert.equal(rec.byIngredient[k][0],0);
   assert.equal(JSON.stringify(y),raw);
  }
 }
 for(const bad of ['ロコン(アローラ)','ピカチュウ(ハロウィン2)','リオル(ホリデー2)','イーブイ(キャプテン)'])
  assert.equal(legal.additionalForm(bad),null);
 assert.equal(legal.norm('ピカチュウ（ホリデー）'),'ピカチュウ(ホリデー)');
});
test('M38 Halloween values and Helper Boost count distinct dex numbers only',()=>{
 const team=['ピカチュウ',...costumes.filter(n=>n.startsWith('ピカチュウ'))].map(n=>profile(row(form(n))));
 const actor={pokemonType:'electric',speciesId:243,skillCode:'Helper Boost',selectedMainSkillLevel:6};
 assert.equal(new Set(team.map(p=>p.speciesId)).size,1);
 assert.equal(skills.teamHelpQuantity(actor,[actor,...team]),skills.teamHelpQuantity(actor,[actor,team[0]]));
 assert.equal(profile(row(form('ピカチュウ (ハロウィン)'))).skillCode,'Charge Strength S (Random)');
 const eevee=profile(row(promoted[14]));
 near(skills.ingredientMagnetReference(eevee,1,skills.averageIngredientEnergy(master,50)),5153.4);
});
test('M38 six costumes keep normal and shiny URLs and accessible labels',()=>{
 for(const pokemon of costumes)for(const shiny of [true,false]){
  const p={pokemon,shiny,nickname:'テスト'},api=host.PokeSprite;
  assert.equal(api.spriteUrl(p),api.spriteUrl({...p,pokemon:pokemon.split(' ')[0]}));
  assert(api.icon(p).includes('data-costume="'+(pokemon==='タマザラシ (ホリデー)'?'wreath':
    pokemon.includes('ホリデー')?'hat':pokemon.includes('キャプテン')?'anchor':'pumpkin')+'"'));
  assert.equal(api.accessibleName(p),'テスト、'+pokemon);
  assert.equal(api.accessibleName({...p,nickname:pokemon}),pokemon);
 }
 for(const pokemon of ['イーブイ','タマザラシ','ロコン (アローラ)','イーブイ (キャプテン)','バケッチャ (こだましゅ)'])
  assert(!host.PokeSprite.icon({pokemon,nickname:costumes[0]}).includes('data-costume'));
});
test('M38 costume backgrounds match the four approved transparent SVG originals',()=>{
 const css=read('app/e7-pokemon-detail-shared-v81.css');
 const expected={
  pumpkin:'8d9d25f851235894a7019f2a4482eb00102d9781c615dbcaa70b5e476e488528',
  hat:'75f5ea4a6d1687dc16048235cf267b363b5914d31c81bcbc8d5ae77a5c0662ce',
  anchor:'6b8cdfac64dc0cc222a28f000f70d2afc340d89fc9d91c8c218eebe43a3a76ec',
  wreath:'64fba1c88a26ccecbe9008ab7d81d80b66f4be3e2cad84f42f1d03b379214d1a'
 };
 const matches=[...css.matchAll(/\.poke-art\[data-costume="(\w+)"\]::after\s*\{\s*background-image:url\("data:image\/svg\+xml,([^"]+)"\)/g)];
 assert.equal(matches.length,4);
 const actual=Object.fromEntries(matches.map(([,key,encoded])=>{
  const svg=decodeURIComponent(encoded);
  return [key,require('node:crypto').createHash('sha256').update(svg).digest('hex')];
 }));
 assert.deepEqual(actual,expected);
});
const codes=['Skillful Help S','Energizing Cheer S (Nuzzle)','Cooking Power-Up S (Minus)',
  'Charge Energy S (Moonlight)','Charge Strength S (Stockpile)','Metronome',
  'Skill Copy (Transform)','Skill Copy (Mimic)','darkrai'];
const reviewSelection=(slots,rows,source,build)=>host.PokeF5MidweekV119.selectedOmissions(
 slots,rows,source,build,host.PokeF1SkillValues);
const reviewText=(codes,effects=[])=>Array.from(host.PokeF5MidweekV119.reviewMessages(codes,effects,host.PokeF1SkillValues));
test('M38 review warnings use selected profiles once and ignore past and expired slots',()=>{
 const get=reviewSelection;
 const rows=['マネネ','トゲキッス','ピィ','フワンテ','メタモン','マルノーム','ニャース','ミュウ','ラティオス','フワライド']
  .map(pokemon=>({pokemon,mainSkill:'ゆびをふる'}));
 const check=(...slots)=>Array.from(get(slots,rows,snapshot,legal));
 const team=rows.map((_,i)=>'p'+i);
 const expected=['Charge Strength S (Stockpile)','Metronome','Skill Copy (Transform)','Skill Copy (Mimic)'];
 assert.deepEqual(check({team}),expected);
 for(const [i,id] of [3,1,4,0].entries())assert.deepEqual(check({team:['p'+id]}),[expected[i]]);
 assert.deepEqual(check({team,windowPhase:'PAST_FORECAST_ONLY'},{team,windowPhase:'ACTIVE_REMAINDER',remainingHours:0}),[]);
 assert.deepEqual(check({team:['p1','p2'],windowPhase:'ACTIVE_REMAINDER',remainingHours:.25},
  {team:['p0'],windowPhase:'FUTURE_FORECAST'}),[expected[1],expected[3]]);
 assert.deepEqual(check({team:team.slice(5,9)}),['Metronome']);
 assert.deepEqual(check({team:['p5','p6','p8']}),[]);
 rows[7].mainSkill='エナジーチャージM';
 assert.deepEqual(check({team:['p7']}),[]);
 rows[7].mainSkill='オールマイティー';
 assert.deepEqual(check({team:['p7']}),[]);
});

test('M42 all selected forms, Mew choices and sleep warnings',()=>{
 const get=reviewSelection;
 const check=(row,...slots)=>Array.from(get(slots,[row],snapshot,legal));
 const sleep={slot:'sleep',team:['p0']},day={slot:'morning',team:['p0']};


 assert.equal(legal.MEW_SKILL_KEYS.length,12);
 assert.equal(Object.values(legal.MEW_RATES).filter(x=>x===.04).length,6);
 for(const key of legal.MEW_SKILL_KEYS){
  const row={pokemon:'ミュウ',mainSkill:snapshot.dictionaries.mainSkills[key]};
  assert.equal(legal.mewSelection(row.mainSkill,snapshot.dictionaries),key);
  assert.deepEqual(check(row,day,sleep),key==='Metronome'?[key]:[]);
  console.log('M42 Mew',key,legal.MEW_RATES[key],check(row,day));
 }
 const seen=new Set();
 const forms=[...snapshot.targets,...legal.ADDITIONAL_FAMILIES.flat()];
 // Halloween2 has the same Japanese form ID and skill as Halloween.
 for(const dex of [25,133]){
  const alias=forms.find(x=>x.pokedexId===dex&&x.name.includes('ハロウィン'));
  assert(alias);
  forms.push({...alias,upstreamName:alias.upstreamName.replace('Halloween','Halloween2')});
 }
 assert.equal(new Set(forms.map(x=>x.upstreamName)).size,260);
 for(const form of forms){
  const row={pokemon:form.name},skill=form.name==='ダークライ'?'darkrai':form.sourceProfile.mainSkill;
  const expected=codes.includes(skill)&&skill!==host.PokeF1SkillValues.MINUS?[skill]:[];
  if(skill===host.PokeF1SkillValues.MINUS){
   for(const pokemon of ['プラスル','マイナン']){
    const pair=get([{team:['p0','p1']}],[row,{pokemon}],snapshot,legal);
    assert.deepEqual(Array.from(pair),[skill]);seen.add(skill);
   }
  }
  assert.deepEqual(check(row,day,sleep,day),expected,form.name);
  assert.deepEqual(check(row,{...sleep,windowPhase:'PAST_FORECAST_ONLY'},
   {...day,windowPhase:'ACTIVE_REMAINDER',remainingHours:0}),[]);
  if(expected.length)seen.add(skill);
  assert.doesNotMatch(reviewText(expected).join(''),/推定発動率|通常生産のみ|共通推定|ミュウのアメ/);
 }
 assert.equal(seen.size,codes.length);
 assert.deepEqual(check({pokemon:'ダークライ'},day,{...sleep,windowPhase:'PAST_FORECAST_ONLY'}),[]);
});

test('M42 review renders approved messages once in first occurrence order',()=>{
 const messages=[
  "おてつだいカバーによる追加のスキル発動は予測エナジーに含みません。",
  "ほっぺすりすりによるげんき回復と追加のスキル発動は予測に含みません。",
  "マイナスによる味方のげんき回復は予測に含みません。",
  "つきのひかりによるげんき回復は予測に含みません。",
  "たくわえるの効果は予測に含みません。",
  "ゆびをふるの効果は予測に含みません。",
  "へんしんはエナジーチャージのコピーのみを予測しています。",
  "ものまねはエナジーチャージのコピーのみを予測しています。",
  "ダークライによる味方のげんき低下は予測に含みません。"
];
 const note={};
 const review=keys=>{note.lines=reviewText(keys)};

 assert.deepEqual(reviewText(codes.slice(0,4),['nuzzle','minus','moon']),[messages[0],
  'ほっぺすりすりによる追加のスキル発動は予測エナジーに含みません。']);
 assert.deepEqual(reviewText(['darkrai'],['drain']),[]);
 codes.forEach((key,i)=>{review([key]);assert.deepEqual(note.lines,[messages[i]]);});
 const both='へんしん・ものまねはエナジーチャージのコピーのみを予測しています。';
 review(codes);
 assert.deepEqual(note.lines,[...messages.slice(0,6),both,messages[8]]);
 const get=reviewSelection;
 const rows=['メタモン','マネネ','トゲキッス','ミュウ','バリヤード','ライチュウ'].map(pokemon=>({pokemon,mainSkill:'ゆびをふる'}));
 function check(slots,indices,lines){
  const active=get(slots,rows,snapshot,legal);
  assert.deepEqual(Array.from(active),indices.map(i=>codes[i]));
  review(active);
  assert.deepEqual(note.lines,lines);
 }
 const slot=(...ids)=>({team:ids.map(i=>'p'+i)});
 const past={...slot(0),windowPhase:'PAST_FORECAST_ONLY'};
 const expired={...slot(1),windowPhase:'ACTIVE_REMAINDER',remainingHours:0};
 check([slot(0)],[6],[messages[6]]);
 check([slot(1)],[7],[messages[7]]);
 check([slot(1),slot(0)],[6,7],[both]);
 check([slot(5)],[],[]);
 check([slot(1,4),slot(4)],[7],[messages[7]]);
 check([past,slot(1)],[7],[messages[7]]);
 check([expired,slot(0)],[6],[messages[6]]);
 check([slot(0,1,2,3),slot(0,1)],[5,6,7],[messages[5],both]);
 check([past,expired],[],[]);
});
