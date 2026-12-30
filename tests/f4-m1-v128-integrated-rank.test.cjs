'use strict';
const oracle=require('./f13-oracle.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function load(p){
 const mod={module:{exports:{}},globalThis:{...require('./collection-host.cjs'),}};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'),mod,
  {filename:p,timeout:15000});return mod.module.exports;
}
const lite=load('f4/f4-m1-lite-energy-v128.js'),
 cooking=load('f4/f4-c-cooking-skills-v102.js'),
 skillValues=load('f1/f1-c-skill-values-v1.js'),
 recipes=load('app/e7-recipes-v122.js'),
 ranker=load('f4/f4-c-item-aware-rank-v101.js'),
 search=load('f4/f4-c-healer-search-v100.js'),
 policy=load('f4/f4-c-healer-policy-v100.js'),
 base=load('f4/f4-chronological-core-v1.js'),
 clock=load('f4/f4-b-game-week-v1.js');
const deps={m1Lite:lite,cookingSkills:cooking,skillValues,search,policy,base,clock};
function fixture(dish){
 const profiles=Array.from({length:8},(_,i)=>({
  id:'p'+i,source:'F1_B_PINNED_66_SPECIES',helpingBonus:i===2,
  healerRole:i<2?'TEAM_WIDE_HEALER':null,carryLimit:40,
  skillSpecialty:'Skills',
  skillCode:i===3?'Tasty Chance S':i===2?'Charge Strength M':
   i<2?'Energy for Everyone S':'Charge Energy S',
  selectedMainSkillLevel:i===3?6:6,
  ratesByTeammateBonus:Array.from({length:5},(_,b)=>({
   status:'BASE_RATES_AVAILABLE',helpSeconds:3600-b*20,
   berryEnergyPerHelp:7,berryItemsPerHelp:.5,
   berryCountPerBerryHelp:1,ingredientCountsPerHelp:{apple:.1},
   skillProbabilityPerEligibleHelp:.1
  }))
 }));
 return {
  weekStart:'2026-11-16',asOf:'2026-11-15T21:00:00+09:00',
  eventSource:null,eventMode:'NEUTRAL_REFERENCE_ONLY',
  healthScenario:'HEALER_MAINTAINS_80_PLUS_REFERENCE',sleepScore:100,
  primaryHealerId:'p0',secondaryHealerId:'p1',camp:false,
  fieldBonus:0,foodMode:'curry',potCapacity:57,bagCapacity:400,
  initialInventory:{apple:100},profiles,recipes,
  autoSleep:false,
  nightTeams:Array.from({length:7},()=>['p0','p2','p3','p4','p5']),
  previousWeekSleepTeam:['p0','p2','p3','p4','p5'],
  beamWidth:4,dayCandidateCount:4,
  collectionScenario:'DAILY_EIGHT_COLLECTIONS',
  initialHeldScenario:'EMPTY_AT_0730',
  skillScenario:'CAPPED_EXPECTED_DIRECT_ONLY',
  criticalScenario:'BASE_10_30_EXPECTATION',
  m1Mode:'M1_LIGHTWEIGHT_EVENT_V128',
  m1Event:{status:'EVENT_READY',official:dish!==1,sourceId:dish!==1?'synthetic':null,dish}
 };
}
test('M1 v128 F4 real 29-window reranker prices level70 meals and dish event multiplier',()=>{
 const common=ranker.rank(fixture(1),deps);
 assert.equal(common.status,'PROVISIONAL',common.reason);
 assert.equal(common.stage,'F4_C_M1_LIGHTWEIGHT_V128');
 assert.equal(common.slotCount,29);
 assert.equal(common.recipeEnergyMode,'ALL_RECIPES_LV70_FIXED_EVENT_AWARE');
 assert.equal(common.tastyChanceExpectedIncluded,true);
 assert(common.mealsExpected>0);
 assert(common.criticalEnergyExpected>0);
 const summary=load('f5/f5-midweek-v119.js').energySummary(common.slots);
 assert(summary.weekly);
 for(const [key,expected] of [['berry',common.berryEnergyExpected],['meal',common.mealsExpected],['skill',common.directSkillEnergyExpected]])
  assert(Math.abs(summary.weekly[key]-expected)<0.001,key);
 assert(Math.abs(Object.values(summary.weekly).reduce((a,b)=>a+b,0)-common.energyExpected)<0.001);
 const boosted=ranker.rank(fixture(1.5),deps);
 assert.equal(boosted.status,'PROVISIONAL',boosted.reason);
 assert.equal(boosted.slotCount,29);
 assert(boosted.mealsExpected>common.mealsExpected);
 assert(boosted.criticalEnergyExpected>common.criticalEnergyExpected);
 assert(boosted.energyExpected>common.energyExpected);
 assert.equal(boosted.m1EventDishMultiplier,1.5);
 assert.equal(boosted.weeklyEnergyCertified,false);
 assert.equal(boosted.writesSavedData,false);
});

test('v138: the bounded weekly search responds to cooking bonuses and verified direct skill value',()=>{
 const diversity=load('f4/f4-c-diverse-candidates-v125.js');
 function run(dish,chance){
  const input=fixture(dish);
  input.candidateStrategy='V125_DIVERSE';
  input.beamWidth=8;
  input.dayCandidateCount=8;
  input.initialInventory={};
  input.potCapacity=7;
  input.previousWeekCarryUnknown=true;
  input.previousWeekSleepTeam=[];
  input.nightTeams=Array.from({length:7},()=>['p0','p1','p2','p3','p4']);
  for(const [i,p] of input.profiles.entries()){
   p.helpingBonus=false;
   p.skillCode=i===7?'Charge Strength S (Random)':null;
   p.selectedMainSkillLevel=i===7?7:null;
   p.skillSpecialty=i===7?'Skills':i===6?'Ingredients':'Berries';
   for(const rate of p.ratesByTeammateBonus){
    rate.berryEnergyPerHelp=i<2?1:i<=5?200:2;
    rate.helpSeconds=3600;
    rate.ingredientCountsPerHelp={apple:i===6?0.75:0};
    rate.skillProbabilityPerEligibleHelp=i===7?chance:0;
   }
  }
  const result=ranker.rank(input,{...deps,diversity});
  assert.equal(result.status,'PROVISIONAL',result.reason);
  return result;
 }
 const normal=run(1,0),cookingEvent=run(4,0),skill=run(1,.9);
 const daytimeCount=(r,id)=>r.slots.filter(w=>w.slot!=='sleep'&&w.team.includes(id)).length;
 assert(daytimeCount(normal,'p6')<daytimeCount(cookingEvent,'p6'));
 assert(cookingEvent.mealsExpected>normal.mealsExpected);
 assert(daytimeCount(skill,'p7')>daytimeCount(normal,'p7'));
 assert(skill.directSkillEnergyExpected>0);
 assert.equal(normal.directSkillEnergyExpected,0);
});

test('M5: Lapis Skill Week Berry Burst changes the winning 29-window team and skill forecast',()=>{
 const diversity=load('f4/f4-c-diverse-candidates-v125.js');
 const browser=vm.createContext({});
 for(const file of ['f1/f1-b-legal-build-v2.js','f1/f1-b-base-rates-v1.js',
  'f4/f4-f1b-roster-adapter-v1.js']){
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),
   browser,{filename:file,timeout:15000});
 }
 const snapshot=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../f1/f1-b-target-source-v1.json')));
 const traits=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../f1/f1-b-help-traits-v1.json')));
 const master=load('app/e7-master-v122.js');
 const pokemon='ジュカイン',level=60;
 const sceptile={pokemon,level,mainSkill:'きのみバースト',skillLevel:3,
  ing1:'とくせんエッグ',ing2:'めざましコーヒー',ing3:'ふといながねぎ',
  nature:'てれや',lv10:'スキル確率アップM',lv25:'おてつだいスピードM',
  lv50:'最大所持数アップL',lv70:'食材確率アップS',lv80:'リサーチEXPボーナス'};
 const roster=browser.PokeF4F1RosterAdapter.adapt({items:Array.from({length:5},()=>sceptile),camp:false,
  fieldBonus:50,favoriteTypes:['grass','fighting','psychic']},{
  snapshot,traits,master,legal:browser.PokeF1LegalBuild,rates:browser.PokeF1BaseRates});
 assert.equal(roster.status,'READY',roster.reason);
 const actor={...roster.profiles[0],id:'p7'};
 // Lv60 Durin: round(30 × 1.025^59)=129, ceil(129 × 1.50)×2=388.
 assert.equal(actor.berryEnergyPerItem,388);
 const weekStart='2026-12-07',id='pokesleep-tool:super skill week part 4:'+weekStart;
 const event=lite.event({weekStart,eventId:id,fields:{source:{id,start:weekStart,
  upstreamRevision:'verified-fixture',verifiedEffects:{skillTrigger:1.5,skillLevel:3},
  verifiedTarget:{specialty:'Skills'},unknownEffects:false}}});
 assert.equal(event.status,'EVENT_READY');
 const boosted=lite.withEvent([actor],event,skillValues).profiles[0];
 const baseRate=actor.ratesByTeammateBonus[0],boostedRate=boosted.ratesByTeammateBonus[0];
 assert.equal(boosted.selectedMainSkillLevel,6);
 assert.equal(boostedRate.berryEnergyPerHelp,baseRate.berryEnergyPerHelp);
 assert.equal(boostedRate.skillProbabilityPerEligibleHelp,baseRate.skillProbabilityPerEligibleHelp*1.5);
 const allyBerries=360+290+190+120;
 assert.equal(skillValues.berryBurstEnergy(boosted,allyBerries),16440);
 assert.equal(skillValues.berryBurstEnergy(boosted,allyBerries+100),16940);
 assert.equal(skillValues.berryBurstEnergy({...boosted,skillCode:'Berry Burst (Disguise)'},allyBerries),0);
 assert.equal(skillValues.berryBurstEnergy({...boosted,skillCode:'Berry Burst (Draco Meteor)'},allyBerries),0);

 function run(boost){
  const input=fixture(1);
  Object.assign(input,{weekStart,asOf:'2026-12-06T21:00:00+09:00',fieldBonus:50,
   initialInventory:{},previousWeekCarryUnknown:true,previousWeekSleepTeam:[],
   potCapacity:7,candidateStrategy:'V125_DIVERSE',beamWidth:8,dayCandidateCount:8,m1Event:event});
  for(const [i,p] of input.profiles.entries()){
   Object.assign(p,{helpingBonus:false,skillCode:null,selectedMainSkillLevel:null,
    berryEnergyPerItem:[360,290,190,120,150,170,180,0][i]});
   for(const rate of p.ratesByTeammateBonus)Object.assign(rate,{
    helpSeconds:2200,berryEnergyPerHelp:p.berryEnergyPerItem*(i<2?.8:3),
    ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:0});
  }
  input.profiles[7]=boost;
  const result=ranker.rank(input,{...deps,diversity});
  assert.equal(result.status,'PROVISIONAL',result.reason);
  return result;
 }
 const nightly=fixture(1).profiles.slice(0,5).map(p=>({...p,skillCode:null,helpingBonus:false,
  berryEnergyPerItem:250,ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,
   berryEnergyPerHelp:400,berryCountPerBerryHelp:1,skillProbabilityPerEligibleHelp:0}))}));
 const auto=load('f4/f4-c-auto-v112.js');
 assert(auto.selectNight([...nightly,boosted],skillValues).includes(7));
 const former=run({...boosted,skillCode:null,selectedMainSkillLevel:null});
 const result=run(boosted);
 const dayCount=r=>r.slots.filter(w=>['morning','noon','evening'].includes(w.slot)&&w.team.includes('p7')).length;
 assert.equal(dayCount(former),0);
 assert(dayCount(result)>0);
 assert(result.directSkillEnergyExpected>0);
 assert(result.energyExpected>former.energyExpected);
 const weekly=load('f5/f5-midweek-v119.js').energySummary(result.slots).weekly;
 assert(Math.abs(weekly.skill-result.directSkillEnergyExpected)<.001);
 assert(Math.abs(weekly.berry-result.berryEnergyExpected)<.001);
 assert(Math.abs(weekly.skill+weekly.meal+weekly.berry-result.energyExpected)<.001);
});

test('C13-01 F4: candidate search and final replay can cook at the corrected food threshold',()=>{
 const input=fixture(1),weekStart=input.weekStart,id='pokesleep-tool:synthetic food:'+weekStart;
 const event=lite.event({weekStart,eventId:id,fields:{source:{
  id,start:weekStart,upstreamRevision:'a'.repeat(40),verifiedEffects:{ingredient:1},
  verifiedTarget:{},unknownEffects:false}}});
 assert.equal(event.status,'EVENT_READY',event.reason);
 input.initialInventory={};
 input.previousWeekCarryUnknown=true;
 input.previousWeekSleepTeam=[];
 input.recipes=input.recipes.map(r=>({...r,requirements:{apple:18}}));
 for(const p of input.profiles){
  p.helpingBonus=false;
  p.skillCode=null;p.selectedMainSkillLevel=null;p.carryLimit=100;
  for(const r of p.ratesByTeammateBonus)
   Object.assign(r,{helpSeconds:3600,ingredientProbabilityPerHelp:.25,
    ingredientCountsPerHelp:{apple:.25,milk:.5},ingredientRollsPerHelp:{apple:.125,milk:.125},
    skillProbabilityPerEligibleHelp:0});
 }
 const adjusted=lite.withEvent(input.profiles,event,skillValues);
 assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
 const run=profiles=>ranker.rank({...input,profiles,m1Event:event},deps);
 const actual=run(adjusted.profiles);
 // Independent fixed post-event rates: selected slots 2+1 and 4+1.
 const oracle=run(input.profiles.map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>
  ({...r,ingredientCountsPerHelp:{apple:.375,milk:.625}}))})));
 const old=run(input.profiles.map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>
  ({...r,ingredientCountsPerHelp:{apple:1/3,milk:2/3}}))})));
 for(const result of [actual,oracle,old])assert.equal(result.status,'PROVISIONAL',result.reason);
 assert.equal(actual.energyExpected,oracle.energyExpected);
 assert.deepEqual(JSON.parse(JSON.stringify(actual.slots)),JSON.parse(JSON.stringify(oracle.slots)));
 // Monday breakfast-to-lunch: 5 x 10 helps x .375 = 18.75 apples,
 // whereas the old formula gives 16.666..., below the 18-apple recipe.
 const lunch=r=>r.slots.find(w=>w.day===0&&w.slot==='noon');
 assert(lunch(actual).cookedRecipeId,'corrected yield can cook Monday lunch');
 assert.equal(lunch(old).cookedRecipeId,null,'old yield cannot cook Monday lunch');
});

test('C13-03-01: all-food mean, standard/Present reference and invalid inputs',()=>{
 const master=load('app/e7-master-v122.js');
 // Independently summed the 20 current ordinary food values.
 const mean=2863/20;
 assert.equal(skillValues.averageIngredientEnergy(master),mean);
 const profile={skillCode:'Ingredient Magnet S',selectedMainSkillLevel:7};
 const present={...profile,skillCode:'Ingredient Magnet S (Present)'};
 for(const [p,amount] of [[profile,24],[present,17]]){
  for(const casts of [0,.5,1,2.5])
   assert(Math.abs(skillValues.ingredientMagnetReference(p,casts,mean)-casts*amount*mean)<1e-9);
  assert.equal(skillValues.ingredientMagnetReference(p,1,100),amount*100);
  assert.equal(skillValues.ingredientMagnetReference(p,.5,100),amount*50);
  for(const count of [NaN,Infinity,-1])assert.equal(skillValues.ingredientMagnetReference(p,count,mean),null);
  for(const bad of [null,0,-1,NaN,Infinity])assert.equal(skillValues.ingredientMagnetReference(p,1,bad),null);
  assert.equal(skillValues.ingredientMagnetReference({...p,selectedMainSkillLevel:8},1,mean),null);
 }
 for(const [skill,level,amount] of [['Ingredient Magnet S',1,6],['Ingredient Magnet S',4,14],
  ['Ingredient Magnet S (Present)',1,4],['Ingredient Magnet S (Present)',4,10]])
  assert.equal(skillValues.ingredientMagnetReference({skillCode:skill,selectedMainSkillLevel:level},2,100),amount*200);
 assert.equal(skillValues.ingredientMagnetReference({...profile,skillCode:'Ingredient Draw S'},1,mean),null);
 const small={ingredients:{apple:'A',milk:'M',unknown1:'?',dummy:'D'},
  strength:{apple:90,milk:110,unknown1:0,dummy:100000,nonfood:100000}};
 assert.equal(skillValues.averageIngredientEnergy(small),100);
 assert.equal(skillValues.averageIngredientEnergy({...small,strength:{apple:90}}),null);
 assert.equal(skillValues.averageIngredientEnergy({...small,strength:{apple:90,milk:NaN}}),null);
 assert.equal(skillValues.averageIngredientEnergy({...small,ingredients:{apple:'A',milk:'A'}}),null);
 assert.equal(skillValues.averageIngredientEnergy({ingredients:{unknown:'?'},strength:{unknown:0}}),null);
 assert.equal(skillValues.averageIngredientEnergy({...small,ingredients:{...small.ingredients,newfood:'N'},
  strength:{...small.strength,newfood:160}}),120);
});

test('C13-03-01 F4: collected magnet reference is separate from forecast, bag and meals',()=>{
 const input=fixture(1);
 Object.assign(input,{previousWeekCarryUnknown:true,previousWeekSleepTeam:[],initialInventory:{},fieldBonus:60,
  nightTeams:Array.from({length:7},()=>['p2','p3','p4','p5','p6'])});
 for(const p of input.profiles){
  p.helpingBonus=false;p.carryLimit=100;p.skillCode=null;p.selectedMainSkillLevel=null;p.skillSpecialty='Ingredients';
  for(const r of p.ratesByTeammateBonus)Object.assign(r,{helpSeconds:3600,skillProbabilityPerEligibleHelp:0});
 }
 const actor=input.profiles[4];actor.selectedMainSkillLevel=7;
 for(const r of actor.ratesByTeammateBonus)r.skillProbabilityPerEligibleHelp=.1;
 const timeline=clock.build(input.weekStart,input.asOf);
 const slots=timeline.windows.map((w,i)=>({...w,recipeId:null,
  team:i===0?[]:w.slot==='sleep'?['p2','p3','p4','p5','p6']:
   w.slot==='morning'?['p2','p3','p4','p1','p0']:['p2','p3','p4','p5','p0']}));
 const fixed={plan:()=>({status:'PROVISIONAL',slotCount:29,weeklyEnergyCertified:false,writesSavedData:false,finalists:[{slots}]})};
 for(const [code,amount] of [['Ingredient Magnet S',24],['Ingredient Magnet S (Present)',17]]){
  actor.skillCode=code;
  const run=mean=>ranker.rank({...input,magnetMean:mean},{...deps,search:fixed});
  const unpriced=run(null),priced=run(143.15);
  const adjusted=run(skillValues.averageIngredientEnergy(load('app/e7-master-v122.js'),input.fieldBonus));
  assert.deepEqual(adjusted.slots,priced.slots);
  assert.equal(adjusted.energyExpected,priced.energyExpected);
  assert.equal(adjusted.endingBagExpected,priced.endingBagExpected);
  // The last three collections still occur after Sunday's final meal.
  for(const result of [unpriced,priced])assert.equal(result.status,'PROVISIONAL',result.reason);
  // Each stock saturates independently. Six full nights are collected.
  const casts=7*[2.5,2,3,3,2,2,2].reduce((n,h)=>n+oracle(h/.45,.1,1).mean,0)+
   6*oracle((200/.45+200/.52+50/.58)/60,.1,1).mean-3*oracle(2/.45,.1,1).mean;
  assert.equal(adjusted.ingredientMagnetReferenceExpected,Math.round(casts*amount*143.15*1.6*1000)/1000);
  assert(Math.abs(priced.ingredientMagnetReferenceExpected-casts*amount*143.15)<.001);
  assert(Math.abs(unpriced.ingredientMagnetUnpricedExpected-casts)<.001);
  assert.equal(priced.ingredientMagnetUnpricedExpected,0);
  assert.equal(priced.energyExpected,unpriced.energyExpected);
  assert.equal(priced.directSkillEnergyExpected,0);
  assert.equal(priced.mealsExpected,0);
  assert.deepEqual(JSON.parse(JSON.stringify(priced.slots)),JSON.parse(JSON.stringify(unpriced.slots)));
  assert.equal(priced.endingBagExpected,unpriced.endingBagExpected);
 }
});

test('C13-03-01 F4: real search, withoutExtras and auto sleep use magnet reference, not forecast energy',()=>{
 const diversity=load('f4/f4-c-diverse-candidates-v125.js'),auto=load('f4/f4-c-auto-v112.js');
 const master=load('app/e7-master-v122.js');
 const input=fixture(1);
 Object.assign(input,{candidateStrategy:'V125_DIVERSE',beamWidth:8,dayCandidateCount:8,
  initialInventory:{},previousWeekCarryUnknown:true,previousWeekSleepTeam:[],potCapacity:7,
  weeklyOptimization:true,extraFoodStrength:master.strength,
  nightTeams:Array.from({length:7},()=>['p0','p1','p2','p3','p4'])});
 for(const [i,p] of input.profiles.entries()){
  p.helpingBonus=false;p.carryLimit=100;p.skillCode=i===7?'Ingredient Magnet S':null;
  p.selectedMainSkillLevel=i===7?7:null;p.skillSpecialty='Ingredients';
  for(const rate of p.ratesByTeammateBonus)Object.assign(rate,{helpSeconds:3600,
   berryEnergyPerHelp:i===7?90:100,ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:i===7?.5:0});
 }
 const run=mean=>ranker.rank({...input,magnetMean:mean},{...deps,diversity});
 const old=run(null),priced=run(143.15);
 for(const result of [old,priced])assert.equal(result.status,'PROVISIONAL',result.reason);
 const count=result=>result.slots.filter(w=>w.slot!=='sleep'&&w.team.includes('p7')).length;
 assert(count(priced)>count(old));
 assert(!priced.slots[27].team.includes('p7'),'no Sunday evening price for the weaker berry actor');
 assert(priced.slots.slice(1,27).some(w=>w.slot!=='sleep'&&w.team.includes('p7')));
 assert(priced.ingredientMagnetReferenceExpected>0);
 assert(priced.withoutExtras.ingredientMagnetReferenceExpected>0);
 assert.equal(priced.directSkillEnergyExpected,0);
 assert.equal(priced.mealsExpected,0);
 const ledger=load('f5/f5-midweek-v119.js').energySummary(priced.slots).weekly;
 assert(Math.abs(ledger.berry+ledger.meal+ledger.skill-priced.energyExpected)<.001);
 assert(priced.energyExpected+priced.ingredientMagnetReferenceExpected>old.energyExpected);
 const profiles=input.profiles.slice(2);
 assert(!auto.selectNight(profiles,skillValues,7.5,50).includes(7));
 assert(auto.selectNight(profiles,skillValues,7.5,50,143.15).includes(7));
 // Fixed production, only the candidate price changes.
 for(const p of profiles)for(const r of p.ratesByTeammateBonus)r.berryEnergyPerHelp=p.id==='p7'?90:350;
 const night=b=>auto.selectNight(profiles,skillValues,7.5,50,skillValues.averageIngredientEnergy(master,b));
 assert(!night(0).includes(7));
 assert.equal(night(50)[0],7);
});

test('C13-03-01: regular and both EX use already-adjusted skill level/rate, no further field or dish multiplier',()=>{
 const master=load('app/e7-master-v122.js'),mean=143.15;
 const p={...fixture(1).profiles[4],pokemonType:'water',skillSpecialty:'Ingredients',
  skillCode:'Ingredient Magnet S',selectedMainSkillLevel:6,berryEnergyPerItem:100};
 for(const r of p.ratesByTeammateBonus)r.skillProbabilityPerEligibleHelp=.1;
 const weekStart='2026-12-07',eventId='pokesleep-tool:synthetic magnet:'+weekStart;
 for(const field of ['シアンの砂浜','ワカクサ本島EX','シアンの砂浜EX']){
  const event=lite.event({weekStart,eventId,fields:{field,source:{id:eventId,start:weekStart,
   upstreamRevision:'fixed',verifiedEffects:{skillTrigger:1.5,skillLevel:1,dish:2},
   verifiedTarget:{specialty:'Ingredients'},unknownEffects:false}},
   savedBerrySetup:{types:['water','psychic','flying'],exEffect:'skill'}},master);
  assert.equal(event.status,'EVENT_READY',event.reason);
  const adjusted=lite.withEvent([p],event,skillValues);
  assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
  const q=adjusted.profiles[0];
  assert.equal(q.selectedMainSkillLevel,7);
  assert(Math.abs(q.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp-.15)<1e-9);
  assert(Math.abs(skillValues.ingredientMagnetReference(q,.6,mean)-.6*24*mean)<1e-9);
 }
 const reference=lite.event({weekStart,eventId,fields:{field:'シアンの砂浜',source:{id:eventId,start:weekStart,
  upstreamRevision:'fixed',verifiedEffects:{ingredientMagnet:2},verifiedTarget:{},unknownEffects:false}}},master);
 assert.equal(reference.status,'EVENT_READY',reference.reason);
 assert.deepEqual([...reference.unmodeled],['ingredientMagnet']);
 const result=lite.withEvent([p],reference,skillValues);
 assert.equal(result.status,'ROSTER_READY',result.reason);
 assert(Math.abs(skillValues.ingredientMagnetReference(result.profiles[0],.6,mean)-.6*21*mean)<1e-9);
});

test('I01/I02: actual game-week collection boundaries distinguish current production from carry',()=>{
 const t=clock.build('2026-11-16','2026-11-22T18:00:00+09:00');
 const expected=Array.from({length:29},(_,i)=>i>=1&&i<=27);
 assert.deepEqual(Array.from(t.windows,(_,i)=>clock.hasCurrentWeekCollection(t,i)),expected);
 assert.equal(t.windows[26].endsAt,'2026-11-22T09:00:00.000Z');
 assert.equal(t.windows[27].startsAt,t.windows[26].endsAt);
 assert.equal(t.windows[28].source,'FINAL_NIGHT_TRUNCATED');
 assert.equal(clock.build('2026-11-16','2026-11-23T04:00:00+09:00').phase,'ENDED');
 assert.equal(clock.hasCurrentWeekCollection(t,-1),false);
 assert.equal(clock.hasCurrentWeekCollection(t,29),false);
});

test('I02: real F4 beam and final replay include final evening and exclude final night, keep normal collection',()=>{
 const input=fixture(1),diversity=load('f4/f4-c-diverse-candidates-v125.js');
 Object.assign(input,{previousWeekCarryUnknown:true,previousWeekSleepTeam:[],
  initialInventory:{},potCapacity:7,beamWidth:4,dayCandidateCount:4,
  candidateStrategy:'V125_DIVERSE',weeklyOptimization:true,magnetMean:143.15,
  nightTeams:Array.from({length:7},(_,d)=>d===6?['p2','p3','p4','p5','p7']:['p2','p3','p4','p5','p6'])});
 for(const p of input.profiles){
  p.helpingBonus=false;p.carryLimit=100;p.skillSpecialty='Skills';
  p.skillCode=p.id==='p7'?'Ingredient Magnet S':null;
  p.selectedMainSkillLevel=p.id==='p7'?7:null;
  for(const r of p.ratesByTeammateBonus)Object.assign(r,{helpSeconds:3600,
   berryEnergyPerHelp:100,berryItemsPerHelp:.5,ingredientCountsPerHelp:{},
   skillProbabilityPerEligibleHelp:p.id==='p7'?.5:0});
 }
 for(const enhanced of [false,true]){
  const seen=[];
  const screening={...diversity,selectTeams:args=>{
   seen.push([args.slot,args.magnetMean]);
   const {slot,policy:pol}=args;
   const terminal=args.magnetMean===null;
   const fillers=slot==='morning'?['p2','p3','p4']:['p2','p3','p4',terminal?'p7':'p5'];
   const chosen=policy.makeTeam(pol,slot,fillers);
   assert.equal(chosen.status,'TEAM_READY',chosen.reason);
   const teams=[chosen.team];
   return {status:'CANDIDATES_READY',teams,strategies:Object.fromEntries(diversity.strategies.map(k=>[k,teams]))};
  }};
  const captured=[];
  const run=ranker.rank({...input,independentStrategySearch:enhanced},
   {...deps,diversity:screening,search:{plan:(i,d)=>{
    const result=search.plan(i,d);captured.push(result);return result;
   }}});
  assert.equal(run.status,'PROVISIONAL',run.reason);
  assert(seen.every(([,m])=>m===143.15));
  assert(!run.slots[27].team.includes('p7')&&run.slots[28].team.includes('p7'));
  assert.equal(run.ingredientMagnetReferenceExpected,0);
  assert.equal(captured[0].magnetReferenceProxy,0);
  assert(captured[0].finalists.every(s=>s.magnetReferenceProxy===0));
  assert.equal(run.directSkillEnergyExpected,0);
  assert.equal(run.mealsExpected,0);
  // A normal Saturday night does get collected on Sunday morning.
  const nights=input.nightTeams.map((t,i)=>i===5?input.nightTeams[6]:t);
  const normal=ranker.rank({...input,nightTeams:nights,independentStrategySearch:enhanced},{...deps,diversity:screening});
  assert.equal(normal.status,'PROVISIONAL',normal.reason);
  assert(Math.abs(normal.ingredientMagnetReferenceExpected-oracle((200/.45+200/.52+50/.58)/60,.5).mean*24*143.15)<.001);
  assert.equal(normal.directSkillEnergyExpected,0);
 }
});

test('F13 F4 direct skill resets at every tap including midnight',()=>{
 const input=fixture(1);
 Object.assign(input,{previousWeekCarryUnknown:true,previousWeekSleepTeam:[],initialInventory:{},
  candidateStrategy:'V125_DIVERSE',weeklyOptimization:true,potCapacity:7});
 for(const p of input.profiles){
  p.helpingBonus=false;
  p.skillCode=p.id==='p2'?'Charge Strength S':null;
  p.selectedMainSkillLevel=p.skillCode?1:null;
  for(const r of p.ratesByTeammateBonus)Object.assign(r,{helpSeconds:3600,
   ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:p.skillCode ? .1 : 0});
 }
 input.nightTeams[1]=['p0','p3','p4','p5','p6'];
 const diversity={...load('f4/f4-c-diverse-candidates-v125.js'),selectTeams:({slot})=>({
  status:'CANDIDATES_READY',teams:[slot==='morning'?['p2','p3','p4','p1','p0']:['p2','p3','p4','p5','p0']]
 })};
 const result=ranker.rank(input,{...deps,diversity});
 assert.equal(result.status,'PROVISIONAL',result.reason);
 const actual=i=>result.slots[i].energyForecast.spread.skill;
 const night=oracle((200/.45+200/.52+50/.58)/60,.1).mean;
 assert(Math.abs(actual(1)-400*(oracle(2.5/.45,.1).mean+oracle(2/.45,.1).mean))<1e-9);
 assert(Math.abs(actual(4)-400*night)<1e-9);
 assert.equal(actual(8),0);
 const total=7*[2.5,2,3,3,2,2,2].reduce((n,h)=>n+oracle(h/.45,.1).mean,0)+5*night;
 assert(Math.abs(result.directSkillEnergyExpected-total*400)<.001);
});

// Small shared F4/F5 roster. One base help per hour, no Helping Bonus,
// no carry saturation. Change only the opportunity cost under test.
function eightTapCase(count=6){
 const input=fixture(1),auto=load('f4/f4-c-auto-v112.js'),mid=load('f5/f5-midweek-v119.js');
 const store=load('f4/f4-c-real-storage-v112.js'),sourceCommit='b'.repeat(40);
 input.profiles.length=count;
 for(const [i,p] of input.profiles.entries()){
  Object.assign(p,{helpingBonus:false,carryLimit:1000,berryEnergyPerItem:125,
   speciesId:i+1,pokemonType:'water',selectedMainSkillLevel:i<2?6:1});
  if(i>=2)p.skillCode='Charge Strength S';
  for(const rate of p.ratesByTeammateBonus)Object.assign(rate,{helpSeconds:3600,berryItemsPerHelp:1,
   berryEnergyPerHelp:125,ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:i<2?.12:0});
 }
 input.recipes=Array.from({length:81},(_,i)=>({id:'recipe_'+i,type:i?'salad':'curry',
  baseStrength:500,strength70:1000,requirements:{milk:7}}));
 Object.assign(input,{weeklyOptimization:true,beamWidth:8,dayCandidateCount:8,maxFinalists:8,initialInventory:{},previousWeekSleepTeam:[],previousWeekCarryUnknown:true,
  extraFoodStrength:Object.fromEntries(base.FOOD.map(k=>[k,k==='honey'?30:84]))});
 const ids=input.profiles.map((p,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const refs={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),boxRaw:'synthetic',ledgerRevision:'synthetic'};
 const db=new Map([[store.LEDGER,refs.ledgerRevision],['pokesleep-strategy-e7-box-v1',refs.boxRaw]]);
 const storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
 const ingredients=Object.fromEntries(base.FOOD.map(k=>[k,k]));
 const d={...deps,auto,store,storage,weekClock:clock,manualNights:input.nightTeams.map(()=>[0,2,3,4,5]),
  master:{ingredients,strength:input.extraFoodStrength},recipes:input.recipes,weeklyOptimization:true,
  extraFoodRerank:true,snapshot:{upstream:{commit:sourceCommit}},
  roster:{adapt:()=>({status:'READY',profiles:input.profiles,sourceCommit})}};
 function context(at){
  const stamp=at+':00+09:00',weekStart=input.weekStart;
  return {status:'CONTEXT_READY',teamModel:d,weekStart,eventId:'manual:'+weekStart,autoSleep:false,
   fields:{field:'シアンの砂浜',food:'curry',camp:false,source:null},savedBerrySetup:{types:['water','fairy','flying']},
   player:{pot:input.potCapacity,bag:input.bagCapacity,bonuses:{'シアンの砂浜':0}},
   inventorySavedAt:stamp,clock:clock.build(weekStart,stamp),conditionRevision:'c',inventoryRevision:stamp,
   inventoryValues:{...Object.fromEntries(base.FOOD.map(k=>[k,0])),...input.initialInventory},
   privateBoxRows:ids.map(pokemon=>({pokemon}))};
 }
 return {input,auto,context,
  propose:(ctx,prior=null)=>mid.reference(ctx,prior,refs,{...d,initial:!prior}),
  adopt:(ctx,p)=>mid.adopt(storage,ctx,p,refs,sourceCommit,input.recipes,ctx.clock,store,ingredients),
  full:()=>auto.propose(context('2026-11-15T21:00'),{weeklyOptimization:true,manualNights:d.manualNights},
   {...d,baseCore:base,healerSearch:search,healerPolicy:policy,itemRank:ranker,
    bridge:{buildNeutralInput:()=>({status:'READY',input,sourceCommit})}})};
}
test('19E2-I01 fixed F4 path spends six apples after two receipts',()=>{
 const {input}=eightTapCase();
 input.initialInventory={apple:3,milk:7};
 input.profiles[2].ratesByTeammateBonus[0].ingredientCountsPerHelp={apple:.3};
 const path=search.plan(input,deps);
 assert.equal(path.status,'PROVISIONAL',path.reason);
 const slots=path.slots.map((s,i)=>({...s,recipeId:i===2?'recipe_0':null}));
 const ranked=ranker.rank(input,{...deps,search:{plan:()=>({...path,finalists:[{slots}]})}});
 // 3 + .3*(150+120)/27 = 6, base 1000, each extra 84.
 assert(Math.abs(ranked.slots[2].energyForecast.instant.meal-1654.4)<1e-8);
});
test('19E2-I01 F5 proportional sale leaves one whole honey at the last dinner',()=>{
 const {input,context,propose}=eightTapCase();
 input.bagCapacity=7;input.initialInventory={milk:4,honey:3};
 input.recipes[0].requirements={apple:2,milk:4};
 input.profiles[2].ratesByTeammateBonus[0].ingredientCountsPerHelp={apple:2.25,honey:.45};
 const plan=propose(context('2026-11-22T17:00'));
 assert.equal(plan.status,'PROVISIONAL',plan.reason);
 // Sell 2.4, collect .4. Sunday 1.6 times (1000 + 30).
 assert.equal(plan.slots[27].energyForecast.instant.meal,1648);
});
test('19E2-I02 a qualifying partner distinguishes individual and combined recovery on both paths',()=>{
 for(const [chance,qualified] of [[.0274,false],[.0275,true],[.0276,true]]){
  const {input,auto,full,context,propose}=eightTapCase();
  const h=input.profiles[1];
  for(const rate of h.ratesByTeammateBonus)Object.assign(rate,{helpSeconds:3168,skillProbabilityPerEligibleHelp:chance});
  assert.equal(auto.assessHealer(h,skillValues).qualified,qualified);
  for(const p of [full(),propose(context('2026-11-16T07:30'))]){
   assert.equal(p.status==='PROVISIONAL',qualified,p.reason);
   if(qualified)assert.deepEqual([p.selectedPrimary,p.selectedSecondary],['p0','p1']);
   else assert.match(p.reason,/HEALER/);
  }
 }
});
test('19E2-I03 stock saturation beats 124 per help in morning and evening only',()=>{
 const {input,context,propose}=eightTapCase(7);
 const p=input.profiles[6];p.berryEnergyPerItem=1;
 for(const r of p.ratesByTeammateBonus)Object.assign(r,{berryEnergyPerHelp:1,skillProbabilityPerEligibleHelp:.5});
 // At 400 per cast, cap two, 27 min/help, the independent net advantages
 // for 150+120, 180+180 and 120+120+120 min are +171.111, -124.167, +380.
 for(const plan of [search.plan(input,deps),ranker.rank(input,deps),propose(context('2026-11-16T07:30'))]){
  assert.equal(plan.status,'PROVISIONAL',plan.reason);
  assert.deepEqual([1,2,3].map(i=>plan.slots[i].team.includes('p6')),[true,false,true]);
 }
});
test('19E2-I03 genuine conditional dinner, expected energy and remaining effects after adoption',()=>{
 const {input,context,propose,adopt}=eightTapCase();
 input.bagCapacity=19;input.potCapacity=7;input.initialInventory={milk:14};
 input.recipes[0].requirements={milk:14,apple:5};
 input.profiles[2].skillCode='Cooking Power-Up S';
 Object.assign(input.profiles[4],{skillCode:'Ingredient Draw S',ingredientDrawPool:['apple','apple','honey']});
 for(const i of [2,4])input.profiles[i].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp=.5;
 const ctx={...context('2026-11-22T17:06'),openingTastyExtra:20};
 const plan=propose(ctx),meal=plan.slots[27];
 // Two independent helps per actor. Only one draw fits. Apple chance
 // (1-.5^2)*2/3, pot chance (1-.5^2). Sunday with 20 extra points.
 assert(Math.abs(meal.foodChance-.5)<1e-12);assert(Math.abs(meal.potChance-.75)<1e-12);
 assert(Math.abs(meal.energyForecast.instant.meal-750)<1e-8);
 const saved=adopt(ctx,plan);assert.equal(saved.status,'ADOPTED',saved.reason);
 const next=propose(context('2026-11-22T18:00'),saved);
 assert(Math.abs(next.openingSkills.pot.expected-3.5)<1e-8);
 assert(Math.abs(next.openingSkills.tasty.expected-16.25)<1e-8);
});

test('R5 F4 M1 catalog validation after a real finalist, separate from search refusal',()=>{
 const input=fixture(1);
 const candidate=search.plan({...input,maxFinalists:4},deps);
 assert.equal(candidate.status,'PROVISIONAL');
 const accepted={...deps,search:{plan:()=>candidate}};
 for(const [size,n,missing] of [[20,81,false],[19,78,false],[19,81,false],[20,78,false],[20,77,false],[20,82,false],[20,81,true]]){
  const rows=recipes.slice(0,n);
  if(n===82)rows.push({...rows[0],id:'extra'});
  if(missing)rows[0]={...rows[0],strength70:undefined};
  const bag=Object.fromEntries(base.FOOD.slice(0,size).map(k=>[k,k==='apple'?100:0]));
  const result=ranker.rank({...input,recipes:rows,initialInventory:bag},accepted);
  assert.equal(result.reason??result.status,n===81&&!missing?'PROVISIONAL':'M1_LV70_RECIPE_CATALOG_UNVERIFIED');
 }
 const stopped=ranker.rank({...input,recipes:[]},{...deps,search:{plan:()=>({reason:'EARLY_STOP'})}});
 assert.equal(stopped.reason,'EARLY_STOP');
});
