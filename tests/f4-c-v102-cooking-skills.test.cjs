'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
function load(p){
 const box={module:{exports:{}},globalThis:{...require('./collection-host.cjs'),}};
 vm.runInNewContext(read(p),box,{filename:p,timeout:15000});
 return box.module.exports;
}
const k=load('f4/f4-c-cooking-skills-v102.js');
const values=load('f1/f1-c-skill-values-v1.js');
const ranker=load('f4/f4-c-item-aware-rank-v101.js');
const search=load('f4/f4-c-healer-search-v100.js');
const policy=load('f4/f4-c-healer-policy-v100.js');
const base=load('f4/f4-chronological-core-v1.js');
const clock=load('f4/f4-b-game-week-v1.js');
const deps={cookingSkills:k,skillValues:values,search,policy,base,clock};
const clone=x=>JSON.parse(JSON.stringify(x));
function input(extra={}){
 const profiles=Array.from({length:8},(_,i)=>({
  id:'p'+i,source:'F1_B_PINNED_66_SPECIES',helpingBonus:i===2,
  healerRole:i<2?'TEAM_WIDE_HEALER':null,carryLimit:40,
  skillSpecialty:'Skills',skillCode:i===2?'Cooking Power-Up S':
   i===3?'Tasty Chance S':i===4?'Ingredient Magnet S':
   i<2?'Energy for Everyone S':'Charge Strength S',
  selectedMainSkillLevel:1,nickname:'PRIVATE_NEVER_OUTPUT_'+i,
  ratesByTeammateBonus:Array.from({length:5},(_,b)=>({
   status:'BASE_RATES_AVAILABLE',helpSeconds:3600-b*20,
   berryEnergyPerHelp:5,berryItemsPerHelp:.5,
   berryCountPerBerryHelp:1,ingredientCountsPerHelp:{apple:.1},
   skillProbabilityPerEligibleHelp:.1
  }))
 }));
 return {weekStart:'2026-11-16',
  asOf:'2026-11-15T21:00:00+09:00',eventSource:null,
  eventMode:'NEUTRAL_REFERENCE_ONLY',
  healthScenario:'HEALER_MAINTAINS_80_PLUS_REFERENCE',sleepScore:100,
  primaryHealerId:'p0',secondaryHealerId:'p1',
  camp:false,fieldBonus:0,foodMode:'curry',potCapacity:57,
  bagCapacity:400,initialInventory:{apple:100},
  profiles,recipes:[
   {id:'little',type:'curry',baseStrength:100,requirements:{apple:2}},
   {id:'giant',type:'curry',baseStrength:2000,requirements:{apple:60}}
  ],autoSleep:false,
  nightTeams:Array.from({length:7},()=>['p0','p2','p3','p4','p5']),
  previousWeekSleepTeam:['p0','p2','p3','p4','p5'],
  beamWidth:6,dayCandidateCount:6,
  collectionScenario:'DAILY_EIGHT_COLLECTIONS',
  initialHeldScenario:'EMPTY_AT_0730',
  skillScenario:'CAPPED_EXPECTED_DIRECT_ONLY',
  criticalScenario:'BASE_10_30_EXPECTATION',
  cookingSkillScenario:'EXPLICIT_TAP_EVENTS_V1',
  recipeChoicePolicy:'GREEDY_AWARE',
  initialCookingBuffs:{potExtra:0,tastyExtra:0},
  cookingSkillEvents:[
   {atWindowIndex:5,actorId:'p2',count:1},
   {atWindowIndex:5,actorId:'p3',count:1},
   {atWindowIndex:5,actorId:'p4',count:1}
  ],unlockedIngredientCodes:['apple','milk','sausage'],...extra};
}
test('v102: pot stacks, Sunday doubles base only, camp applies after skill, reset on meal',()=>{
 const first=k.initial({potExtra:0,tastyExtra:0});
 assert.equal(first.status,'STATE_READY');
 const add=k.cast(first,{skill:'Cooking Power-Up S',level:1,count:1},{skillValues:values});
 assert.equal(add.status,'APPLIED');
 assert.equal(add.state.potExtra,7);
 assert.equal(k.capacity(add.state,{basePot:33,sunday:false,camp:false}).capacity,40);
 assert.equal(k.capacity(add.state,{basePot:33,sunday:false,camp:true}).capacity,60);
 assert.equal(k.capacity(add.state,{basePot:33,sunday:true,camp:false}).capacity,73);
 assert.equal(k.capacity(add.state,{basePot:33,sunday:true,camp:true}).capacity,110);
 const meal=k.cook(add.state,{baseEnergy:1000,successEnergy:2000,day:0,useCritical:true});
 assert.equal(meal.status,'COOKED');
 assert.equal(meal.consumedPotBonus,7);
 assert.equal(meal.state.potExtra,0);
 const atCap=k.initial({potExtra:200,tastyExtra:0});
 assert.equal(k.cast(atCap,{skill:'Cooking Power-Up S',level:1,count:1},
  {skillValues:values}).reason,'POT_ALREADY_MAX');
 const nearCap=k.initial({potExtra:198,tastyExtra:0});
 const capped=k.cast(nearCap,{skill:'Cooking Power-Up S',level:1,count:1},
  {skillValues:values});
 assert.equal(capped.state.potExtra,200);
 assert.equal(capped.unappliedUnits,5);
});
test('v102: tasty chance carries on failure, resets probabilistically on success',()=>{
 const before=k.initial({potExtra:0,tastyExtra:0});
 const add=k.cast(before,{skill:'Tasty Chance S',level:1,count:1},
  {skillValues:values});
 assert.equal(add.status,'APPLIED');
 const first=k.cook(add.state,{baseEnergy:1000,successEnergy:2000,day:0,useCritical:true});
 assert.equal(first.criticalProbability,.14);
 assert.equal(first.energyExpected,1140);
 const second=k.cook(first.state,{baseEnergy:1000,successEnergy:2000,day:0,useCritical:true});
 assert.equal(second.energyExpected,1134.4);
 assert.equal(second.criticalProbability,.1344);
 const sunday=k.cook(add.state,{baseEnergy:1000,successEnergy:3000,day:6,useCritical:true});
 assert.equal(sunday.energyExpected,1680);
 const max=k.initial({potExtra:0,tastyExtra:70});
 assert.equal(k.cast(max,{skill:'Tasty Chance S',level:1,count:1},
  {skillValues:values}).reason,'TASTY_CAP_PATH_UNRESOLVED');
 const future=k.initial({potExtra:0,tastyExtra:68});
 assert.equal(k.cast(future,{skill:'Tasty Chance S',level:1,count:1},
  {skillValues:values}).state.tastyDistribution[70],1);
});
test('Maintenance 02: capped tasty stock survives floating-point rounding and resets on Sunday',()=>{
 const lite=load('f4/f4-m1-lite-energy-v128.js');
 const opening=k.initial({potExtra:0,tastyExtra:70});
 const buff=lite.expectedTastyCast(opening,1,0.122,2,values,k);
 assert.equal(buff.status,'STATE_READY',buff.reason);
 assert(Math.abs(buff.tastyDistribution[70]-1)<1e-12);
 const sunday=k.cook(buff,{baseEnergy:1000,successEnergy:3000,day:6,useCritical:true});
 assert.equal(sunday.status,'COOKED',sunday.reason);
 assert.equal(sunday.energyExpected,3000);
 assert.equal(sunday.criticalProbability,1);
 const monday=k.cook(sunday.state,{baseEnergy:1000,successEnergy:2000,day:0,useCritical:true});
 assert.equal(monday.energyExpected,1100);
});
test('v102: ingredient magnet uses declared unlocked pool and respects bag capacity',()=>{
 const state=k.initial({potExtra:0,tastyExtra:0}),food=base.FOOD;
 const ev={skill:'Ingredient Magnet S',level:1,count:1,
  unlockedIngredientCodes:['apple','milk','sausage'],bagCapacity:20};
 const first=k.cast(state,ev,{skillValues:values,foodCodes:food},{apple:10,milk:0,sausage:0});
 assert.equal(first.status,'APPLIED');
 assert.equal(first.ingredientExpectedAdded,6);
 assert.equal(first.bag.apple,12);
 assert.equal(first.bag.milk,2);
 assert.equal(first.bag.sausage,2);
 assert.equal(k.cast(state,ev,{skillValues:values,foodCodes:food},
  {apple:20}).reason,'INGREDIENT_SKILL_BAG_FULL');
 assert.equal(k.cast(state,{...ev,unlockedIngredientCodes:['apple','milk']},
  {skillValues:values,foodCodes:food},{apple:10}).reason,
  'UNLOCKED_FOOD_AND_BAG_REQUIRED');
 assert.equal(k.cast(state,{...ev,skill:'Ingredient Draw S'},
  {skillValues:values,foodCodes:food},{apple:10}).status,'BLOCKED');
});
test('v102: 29-window reference integrates explicit pot, chance and magnet casts, healer policy unchanged',()=>{
 const scenario=input(),before=JSON.stringify(scenario);
 const result=ranker.rank(scenario,deps);
 assert.equal(result.status,'PROVISIONAL',result.reason);
 assert.equal(result.stage,'F4_C_V102_COOKING_STATE_REFERENCE');
 assert.equal(result.slotCount,29);
 assert.equal(result.sleepScoreAssumed,100);
 assert.equal(result.weeklyEnergyCertified,false);
 assert.equal(result.writesSavedData,false);
 assert.equal(result.explicitCookingSkillCasts,3);
 assert.equal(result.explicitCookingSkillCastsAreObserved,false);
 assert.equal(result.slots[5].potCapacityAtMeal,64);
 assert.equal(result.addedIngredientMeanExpected,6);
 assert(result.evaluatedCandidates>=2);
 assert.equal(result.slots[0].source,'PREVIOUS_WEEK_SLEEP');
 assert.equal(result.slots[28].source,'FINAL_NIGHT_TRUNCATED');
 for(let d=0;d<7;d++){
  const b=result.slots.slice(1+4*d,5+4*d);
  assert.equal(b[0].team.at(-1),'p0');
  assert.equal(b[0].team.at(-2),'p1');
  assert.equal(b[1].team.at(-1),'p0');
  assert(!b[1].team.includes('p1'));
  assert.deepEqual([...b[3].team],scenario.nightTeams[d]);
 }
 assert.equal(JSON.stringify(scenario),before);
 assert(!JSON.stringify(result).includes('PRIVATE_NEVER_OUTPUT_'));
});
test('v102: opt-in is isolated; v101 callers retain old stage and no new effects',()=>{
 const scenario=input();
 delete scenario.cookingSkillScenario;
 const result=ranker.rank(scenario,deps);
 assert.equal(result.status,'PROVISIONAL',result.reason);
 assert.equal(result.stage,'F4_C_V101_ITEM_AWARE_RERANK');
 assert.equal(result.explicitCookingSkillCasts,undefined);
});
test('v102: bad schedule, unknown actor, missing consent, bag overflow and live event fail closed',()=>{
 const cases=[
  [{cookingSkillScenario:undefined},null],
  [{cookingSkillScenario:'ANY'},'COOKING_SKILL_SCENARIO_INVALID'],
  [{cookingSkillEvents:[{atWindowIndex:0,actorId:'p2',count:1}]},
   'COOKING_SKILL_EVENTS_INVALID'],
  [{cookingSkillEvents:[{atWindowIndex:4,actorId:'p2',count:1}]},
   'COOKING_SKILL_EVENTS_INVALID'],
  [{cookingSkillEvents:[{atWindowIndex:1,actorId:'p99',count:1}]},
   'SKILL_ACTOR_NOT_PREVIOUS_PARTY'],
  [{cookingSkillEvents:[{atWindowIndex:1,actorId:'p2',count:2},
   {atWindowIndex:1,actorId:'p2',count:1}]},'DUPLICATE_COOKING_SKILL_EVENT'],
  [{initialCookingBuffs:{potExtra:201,tastyExtra:0}},
   'EXPLICIT_INITIAL_BUFFS_REQUIRED'],
  [{eventSource:{id:'event'}},'EXPLICIT_UNVERIFIED_SCENARIO_REQUIRED']
 ];
 for(const [patch,reason] of cases){
  const r=ranker.rank(input(patch),deps);
  assert.equal(r.status,reason?'BLOCKED':'PROVISIONAL');
  if(reason)assert.equal(r.reason,reason,JSON.stringify(patch));
 }
});
test('v102: no new public app writes or source leaks',()=>{
 const code=read('f4/f4-c-cooking-skills-v102.js');
 for(const token of ['localStorage','sessionStorage','.setItem(','fetch(',
  'console.log','nickname','privateBoxRows'])
  assert(!code.includes(token),'unexpected: '+token);
 assert(!read('index.html').includes('f4-c-cooking-skills-v102'));
 assert(!read('index.html').includes('f4-c-cooking-skills-v102'));
});

test('M5 v165: F4 Monday breakfast uses confirmed carry once, only at sufficient capacity',()=>{
 const recipe={id:'giant',type:'curry',baseStrength:500,strength70:2000,requirements:{apple:60}};
 const m1Lite=load('f4/f4-m1-lite-energy-v128.js');
 const scenario=input({
  cookingSkillScenario:undefined,m1Mode:'M1_LIGHTWEIGHT_EVENT_V128',
  m1Event:{status:'EVENT_READY',dish:1},weeklyOptimization:true,
  previousWeekCarryUnknown:true,previousWeekSleepTeam:[],
  initialInventory:{apple:120},
  recipes:[recipe,...Array.from({length:80},(_,i)=>({...recipe,id:'extra_'+i}))],
 });
 for(const p of scenario.profiles)
  for(const r of p.ratesByTeammateBonus)r.skillProbabilityPerEligibleHelp=0;
 const timelines=clock.build(scenario.weekStart,scenario.asOf);
 const slots=timelines.windows.map((w,i)=>({...w,team:i===0?[]:['p0','p1','p2','p3','p4'],
  recipeId:i===1||i===2?'giant':null}));
 const oracle={...deps,m1Lite,search:{plan:()=>({status:'PROVISIONAL',slotCount:29,
  finalists:[{slots}],weeklyEnergyCertified:false,writesSavedData:false})}};
 for(const extra of [0,2,3,4]){
  const outcome=ranker.rank({...scenario,openingPotExtra:extra},oracle);
  assert.equal(outcome.status,'PROVISIONAL',outcome.reason);
  assert.equal(outcome.slots[1].cookedRecipeId,extra>=3?'giant':null);
  assert.equal(outcome.slots[1].mealEnergyExpected,extra>=3?2200:0);
  assert.equal(outcome.slots[2].cookedRecipeId,null);
 }
});

// Opening prep buffs apply to the first cooked meal, not every meal.
test('Maintenance 02 v171: F4 prestart input buffs, pot consumed and tasty reset distribution',()=>{
 const m1Lite=load('f4/f4-m1-lite-energy-v128.js');
 const prep=load('f4/f4-c-real-storage-v112.js').PREPARATION_SKILLS;
 assert.equal(prep.potExtra,200);assert.equal(prep.tastyExtra,70);
 const big={id:'giant',type:'curry',baseStrength:500,strength70:2000,requirements:{apple:60}};
 const small={...big,id:'small',requirements:{apple:50}};
 const scenario=input({cookingSkillScenario:undefined,m1Mode:'M1_LIGHTWEIGHT_EVENT_V128',
  m1Event:{status:'EVENT_READY',dish:1},weeklyOptimization:true,
  previousWeekCarryUnknown:true,previousWeekSleepTeam:[],
  initialInventory:{apple:120},recipes:[big,small,...Array.from({length:79},(_,i)=>({...big,id:'extra_'+i}))]});
 for(const p of scenario.profiles)for(const r of p.ratesByTeammateBonus)r.skillProbabilityPerEligibleHelp=0;
 const timeline=clock.build(scenario.weekStart,scenario.asOf);
 const slots=timeline.windows.map((w,i)=>({...w,team:i===0?[]:['p0','p1','p2','p3','p4'],
  recipeId:i===1?'giant':i===2?'small':null}));
 const oracle={...deps,m1Lite,search:{plan:()=>({status:'PROVISIONAL',slotCount:29,
  finalists:[{slots}],weeklyEnergyCertified:false,writesSavedData:false})}};
 const full=ranker.rank({...scenario,openingPotExtra:prep.potExtra,openingTastyExtra:prep.tastyExtra},oracle);
 assert.equal(full.status,'PROVISIONAL',full.reason);
 assert.equal(full.slots[1].cookedRecipeId,'giant');
 assert.equal(full.slots[1].mealEnergyExpected,3600);
 assert.equal(full.slots[2].cookedRecipeId,'small');
 assert.equal(full.slots[2].mealEnergyExpected,2480);
 const empty=ranker.rank({...scenario,openingPotExtra:0,openingTastyExtra:0},oracle);
 assert.equal(empty.status,'PROVISIONAL',empty.reason);
 assert.equal(empty.slots[1].cookedRecipeId,null);
 assert.equal(empty.slots[2].mealEnergyExpected,2200);
 const middle=ranker.rank({...scenario,openingPotExtra:3,openingTastyExtra:25},oracle);
 assert.equal(middle.slots[1].cookedRecipeId,'giant');
 assert.equal(middle.slots[1].mealEnergyExpected,2700);
 assert.equal(middle.slots[2].mealEnergyExpected,2525);
 const short=ranker.rank({...scenario,openingPotExtra:2,openingTastyExtra:25},oracle);
 assert.equal(short.slots[1].cookedRecipeId,null);
 assert.equal(short.slots[2].mealEnergyExpected,2700);
});
