'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function load(p){
 const mod={module:{exports:{}},globalThis:{}};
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
  collectionScenario:'ASSUMED_AT_0730_1200_1800',
  initialHeldScenario:'EMPTY_AT_0400_ASSUMED',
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
