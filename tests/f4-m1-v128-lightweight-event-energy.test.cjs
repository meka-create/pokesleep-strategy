'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
function load(p){
 const scope={module:{exports:{}},globalThis:{}};
 vm.runInNewContext(read(p),scope,{filename:p,timeout:15000});
 return scope.module.exports;
}
const lite=load('f4/f4-m1-lite-energy-v128.js'),
 cooking=load('f4/f4-c-cooking-skills-v102.js'),
 values=load('f1/f1-c-skill-values-v1.js');
const recipes=load('app/e7-recipes-v122.js');
const WEEK='2026-08-10',manual=week=>({weekStart:week,eventId:'manual:'+week,fields:{source:null}});
function official(effects={},target={},week=WEEK){
 const id='pokesleep-tool:synthetic cooking week:'+week;
 return {weekStart:week,eventId:id,fields:{source:{
  id,start:week,upstreamRevision:'a'.repeat(40),
  verifiedEffects:effects,verifiedTarget:target,unknownEffects:false
 }}};
}
const neutral=lite.event(manual(WEEK));
const event=(effects,target)=>lite.event(official(effects,target));
const apple=recipes.find(r=>r.id==='apple_curry');
function cook(state,day,bonus=1){
 return lite.cook(state,apple,0,bonus,day,cooking);
}
test('M1: 81 recipes are pinned to Lv70; strength70 is not boosted twice',()=>{
 assert.equal(recipes.length,81);
 assert.equal(apple.baseStrength,748);
 assert.equal(apple.strength70,2678);
 assert.equal(lite.recipeEnergy(apple,0,1).base,2678);
 assert.equal(lite.recipeEnergy(apple,0,1.5).base,4017);
 assert.equal(lite.recipeEnergy(apple,60,1.5).base,6427);
 assert.equal(lite.recipeEnergy({...apple,strength70:undefined},0,1).status,'BLOCKED');
});
test('M1: event owner, event provenance and unknown bonuses fail closed',()=>{
 assert.equal(neutral.status,'EVENT_READY');
 assert.equal(neutral.dish,1);
 assert.equal(event({dish:1.5,skillTrigger:1.25}).dish,1.5);
 assert.equal(event({dish:1.5,skillTrigger:1.25}).skillTrigger,1.25);
 assert.equal(lite.event({...official({dish:1.5}),eventId:'pokesleep-tool:other:2026-08-10'}).status,'BLOCKED');
 const nope=event({dish:1.5,unknownExcitingBuff:20});
 assert.equal(nope.status,'BLOCKED');
 assert.equal(nope.reason,'M1_EVENT_EFFECT_UNMODELED');
 assert.equal(event({potSize:2}).status,'EVENT_READY','M2 models verified pot capacity separately from skill procs');
 assert.equal(event({potSize:2}).potSize,2);
 assert.equal(event({dish:-1}).status,'BLOCKED');
});
test('M1: verified target scope applies skill proc, ingredient +1 and level independently',()=>{
 const raw=id=>({
  id,source:'F1_B_PINNED_66_SPECIES',skillCode:'Tasty Chance S',
  skillSpecialty:id==='p1'?'Skills':'Ingredients',pokemonType:'psychic',
  selectedMainSkillLevel:1,carryLimit:42,
  ratesByTeammateBonus:Array.from({length:5},()=>({
   status:'BASE_RATES_AVAILABLE',helpSeconds:3000,
   skillProbabilityPerEligibleHelp:.15,ingredientProbabilityPerHelp:.25,
   ingredientCountsPerHelp:{apple:.5,milk:.25},ingredientRollsPerHelp:{apple:.125,milk:.125},berryItemsPerHelp:1,
   berryCountPerBerryHelp:1,berryEnergyPerHelp:50
  }))
 });
 const source=event({skillTrigger:1.5,skillLevel:3,ingredient:1},{specialty:'Skills'});
 assert.equal(source.status,'EVENT_READY',source.reason);
 const got=lite.withEvent([raw('p1'),raw('p2')],source,values);
 assert.equal(got.status,'ROSTER_READY',got.reason);
 assert.equal(got.profiles[0].selectedMainSkillLevel,4);
 assert.equal(got.profiles[1].selectedMainSkillLevel,1);
 assert(Math.abs(got.profiles[0].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp-.225)<1e-8);
 assert.equal(got.profiles[1].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.15);
 const adjusted=got.profiles[0].ratesByTeammateBonus[0].ingredientCountsPerHelp;
 assert.equal(adjusted.apple,.625);
 assert.equal(adjusted.milk,.375);
 assert.equal((adjusted.apple+adjusted.milk)*100,100);
 assert.equal(got.profiles[1].ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,.5);
});
test('M1: probabilistic tasty chance reuses v102 carry, success reset, weekday/Sunday',()=>{
 const start=cooking.initial({potExtra:0,tastyExtra:0});
 const after=lite.expectedTastyCast(start,1,1,1,values,cooking);
 assert.equal(after.status,'STATE_READY',after.reason);
 assert(Math.abs(after.tastyDistribution[4]-1)<1e-8);
 const monday=cook(after,0);
 assert.equal(monday.status,'COOKED');
 assert(Math.abs(monday.criticalProbability-.14)<1e-8);
 const tuesday=cook(monday.state,1);
 assert(Math.abs(tuesday.criticalProbability-.1344)<1e-8);
 const sunday=cook(after,6);
 assert(Math.abs(sunday.criticalProbability-.34)<1e-8);
 const half=lite.expectedTastyCast(start,1,.5,1,values,cooking);
 assert.equal(half.tastyDistribution[4],.5);
 assert.equal(half.tastyDistribution[0],.5);
 assert(Math.abs(cook(half,0).criticalProbability-.12)<1e-8);
 const two=lite.expectedTastyCast(start,1,1,2,values,cooking);
 assert(Math.abs(two.tastyDistribution[0]-.25)<1e-8);
 assert(Math.abs(two.tastyDistribution[4]-.5)<1e-8);
 assert(Math.abs(two.tastyDistribution[8]-.25)<1e-8);
});
test('M1: cooking bonus raises value of tasty chance and can reverse the winning team',()=>{
 const start=cooking.initial({potExtra:0,tastyExtra:0});
 const after=lite.expectedTastyCast(start,1,1,1,values,cooking);
 const increment=bonus=>cook(after,0,bonus).energyExpected-
  cook(start,0,bonus).energyExpected;
 const noEvent=increment(1),highEvent=increment(3);
 assert(noEvent>0);
 assert(highEvent>noEvent*2.9&&highEvent<noEvent*3.1);
 const berryAlternative=200; // illustrative extra berry energy from another team
 assert(noEvent<berryAlternative,'normal week favors the berry alternative');
 assert(highEvent>berryAlternative,'cooking-bonus week favors the tasty-chance user');
});
test('M1: event and chance adjustments do not modify original profiles or source',()=>{
 const raw={id:'p1',skillSpecialty:'Skills',pokemonType:'psychic',carryLimit:40,
  selectedMainSkillLevel:1,skillCode:'Tasty Chance S',
  ratesByTeammateBonus:[{ingredientProbabilityPerHelp:.1,
   ingredientCountsPerHelp:{apple:.2},ingredientRollsPerHelp:{apple:.1},skillProbabilityPerEligibleHelp:.4,
   berryItemsPerHelp:1,berryCountPerBerryHelp:1,berryEnergyPerHelp:50}]};
 const clone=JSON.stringify(raw);
 const ev=event({skillTrigger:1.5,ingredient:1},{specialty:'Skills'});
 const adjusted=lite.withEvent([raw],ev,values);
 assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
 assert.equal(JSON.stringify(raw),clone);
 assert(Math.abs(adjusted.profiles[0].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp-.6)<1e-10);
});
test('M1: E7 injection, F4 and F5 scoring call verified shared module',()=>{
 const html=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const ui=read('app/e7-f4c-integrated-v112.js');
 const f4=read('f4/f4-c-auto-v112.js');
 const f5=read('f5/f5-midweek-v119.js');
 const item=read('f4/f4-c-item-aware-rank-v101.js');
 assert.match(html,/f4-m1-lite-energy-v128\.js/);
 assert.match(html,/f4-c-cooking-skills-v102\.js/);
 assert.match(ui,/m1Lite:root\.PokeM1LiteEnergyV128/);
 assert.match(f4,/deps\.m1Lite\.withEvent/);
 assert.match(f5,/deps\.m1Lite\.withEvent/);
 assert.match(item,/M1_LIGHTWEIGHT_EVENT_V128/);
 assert.match(item,/expectedTastyCast/);
});

test('tasty support competes with replacement energy for the next cook only',()=>{
 const dishes=[{size:5,baseStrength:10000,requirements:{apple:5}},
  {size:90,baseStrength:30000,requirements:{milk:90}}];
 const windows=[{day:5,slot:'morning'},{day:5,slot:'noon'},
  {day:5,slot:'sleep'},{day:6,slot:'morning'}];
 const credit=lite.nextMealCredit(dishes,80,false,windows);
 const stock={apple:5,milk:90};
 assert.equal(credit[0](stock,20),2000);
 assert.equal(credit[0](stock,30),3000);
 assert.equal(credit[0](stock,40),3000);
 assert.equal(credit[0]({},30),0);
 assert.equal(credit[1](stock,20),6000);
 const mixture=Array(71).fill(0);mixture[0]=0.5;mixture[40]=0.5;
 assert.equal(credit[0](stock,{tastyDistribution:mixture}),1500);
 assert.equal(credit[3](stock,30),0);
});

test('M5: Lv70 cooking applies field and event once, then rounds each outcome',()=>{
 // Current base 748, independently confirmed. Lv70 adds round(748 × 2.58)=1930.
 // At +60% field and ×1.5 event, 2678 × 2.4 = 6427.2.
 const normal=lite.recipeEnergy(apple,60,1.5);
 assert.deepEqual({...normal},{status:'ENERGY_READY',base:6427,
  weekdaySuccess:12854,sundaySuccess:19280});
 // +35% field and ×1.5 event gives 5422.95: multiplying before flooring matters.
 const fractional=lite.recipeEnergy(apple,35,1.5);
 assert.deepEqual({...fractional},{status:'ENERGY_READY',base:5422,
  weekdaySuccess:10845,sundaySuccess:16268});
 // Wiki's measured soda: displayed 1166, extra 3313, +5% field.
 const soda=lite.recipeEnergy({strength70:1166},5,1,3313);
 assert.equal(soda.base,4702);
 assert.equal(soda.sundaySuccess,14108);
 // Measured bean curry: 11,821.25 -> 17,731 -> 35,462.
 const bean=lite.recipeEnergy({strength70:3863},25,1,5594);
 assert.equal(bean.sundaySuccess,35462);
 const initial=cooking.initial({potExtra:0,tastyExtra:0});
 const monday=lite.cook(initial,apple,35,1.5,0,cooking);
 const sunday=lite.cook(initial,apple,35,1.5,6,cooking);
 assert(Math.abs(monday.energyExpected-(.9*5422+.1*10845))<1e-8);
 assert(Math.abs(sunday.energyExpected-(.7*5422+.3*16268))<1e-8);
 const withTasty=lite.expectedTastyCast(initial,1,1,1,values,cooking);
 assert(Math.abs(lite.cook(withTasty,apple,35,1.5,6,cooking).energyExpected-
  (.66*5422+.34*16268))<1e-8);
 for(const recipe of recipes)
  assert.equal(recipe.strength70,recipe.baseStrength+Math.round(recipe.baseStrength*2.58),recipe.id);
});

test('Maintenance 08: whole extras spend only collected surplus after all scheduled recipe needs',()=>{
 const policy=lite.extraFoodPolicy(['apple','tail','milk'],{apple:90,tail:342,milk:98});
 const dish={size:7,requirements:{apple:7,tail:0,milk:0}};
 const later={size:11,requirements:{apple:3,tail:2,milk:6}};
 const reserve=policy.reserves([{recipeId:'now'},{recipeId:null},{recipeId:'later'}],
  new Map([['now',dish],['later',later]]));
 const stock={apple:11.9,tail:4.8,milk:6.4};
 const uncertainPot=new Map([[0,.01],[32,.99]]);
 assert.equal(policy.consume(stock,reserve[0],dish,uncertainPot,7,false,false),0);
 assert.equal(policy.consume(stock,reserve[0],dish,uncertainPot,9,false,false),2*342);
 assert.equal(stock.tail,2.8);
 assert.equal(stock.apple,11.9);
 assert.equal(stock.milk,6.4);
 for(const f of ['apple','tail','milk'])stock[f]-=dish.requirements[f];
 assert.equal(policy.consume(stock,reserve[2],later,new Map([[0,1]]),7,true,true),90);
 assert.equal(Math.floor(stock.apple),3);
 assert.equal(Math.floor(stock.tail),2);
 assert.equal(Math.floor(stock.milk),6);
 assert.equal(policy.consume({...stock,milk:5},reserve[2],later,new Map([[30,1]]),7,true,true),0);
 assert.equal(lite.keepsMeal({recipeId:'later',potChance:.5,foodChance:.8},
  {recipeId:'later',potChance:.4,foodChance:1}),false);
 assert.equal(lite.keepsMeal({recipeId:'later',potChance:.5,foodChance:.8},
  {recipeId:'later',potChance:1,foodChance:.7}),false);
});
test('Maintenance 08: fillers get field, event and Sunday success factors on raw ingredients only',()=>{
 const state=cooking.initial({potExtra:0,tastyExtra:40});
 const outcome=lite.cook(state,{strength70:1001},50,1.25,6,cooking,342);
 // Floor((1001+342)*1.5*1.25) and double the separately floored Sunday value.
 const base=Math.floor(1343*1.5*1.25);
 const success=2*Math.floor(1343*1.5*1.25*1.5);
 assert(Math.abs(outcome.energyExpected-(base*.30+success*.70))<1e-9);
 assert(Math.abs(outcome.state.tastyDistribution[0]-.7)<1e-9);
 assert(Math.abs(outcome.state.tastyDistribution[40]-.3)<1e-9);
});

test('C13-01: malformed roll distributions fail closed only when food bonus applies',()=>{
 const rate={ingredientProbabilityPerHelp:.25,ingredientCountsPerHelp:{apple:.5,milk:.25},
  ingredientRollsPerHelp:{apple:.125,milk:.125}};
 const raw={id:'p',skillSpecialty:'Ingredients',pokemonType:'grass',carryLimit:40};
 const apply=(r,ev=event({ingredient:1},{specialty:'Ingredients'}))=>
  lite.withEvent([{...raw,ratesByTeammateBonus:[r]}],ev,values);
 for(const bad of [undefined,null,{apple:.25},{apple:.125,egg:.125},
  {apple:.125,milk:.1},{apple:.375,milk:-.125},{apple:Infinity,milk:0},
  {apple:NaN,milk:.125},{apple:.25,milk:0}]){
  assert.equal(apply({...rate,ingredientRollsPerHelp:bad}).reason,
   'M1_INGREDIENT_ROLLS_UNVERIFIED');
 }
 for(const bad of [{apple:-.5,milk:1.25},{apple:NaN,milk:.25},
  {apple:Infinity,milk:.25},{apple:'0.5',milk:.25}]){
  assert.equal(apply({...rate,ingredientCountsPerHelp:bad}).reason,
   'M1_INGREDIENT_HELP_PROBABILITY_UNVERIFIED');
 }
 for(const prob of [-.1,1.1,NaN,Infinity,undefined])
  assert.equal(apply({...rate,ingredientProbabilityPerHelp:prob}).reason,
   'M1_INGREDIENT_HELP_PROBABILITY_UNVERIFIED');
 for(const ev of [event({ingredient:0},{}),event({ingredient:2},{specialty:'Skills'})]){
  const r=apply({...rate,ingredientRollsPerHelp:undefined},ev);
  assert.equal(r.status,'ROSTER_READY',r.reason);
  assert.deepEqual({...r.profiles[0].ratesByTeammateBonus[0].ingredientCountsPerHelp},
   {apple:.5,milk:.25});
 }
 const zero=apply({ingredientProbabilityPerHelp:0,ingredientCountsPerHelp:{},ingredientRollsPerHelp:{}});
 assert.equal(zero.status,'ROSTER_READY',zero.reason);
 assert.equal(Object.keys(zero.profiles[0].ratesByTeammateBonus[0].ingredientCountsPerHelp).length,0);
});


test('Maintenance 14: classify independent, out-of-model and unsafe effects',()=>{
 const cases=[
  [{dish:1.25,ingredient:1},'EVENT_READY',['APPLIED','APPLIED'],[]],
  [{dreamShard:2},'EVENT_READY',['OUTSIDE_MODEL'],[]],
  [{dish:1.25,skillIngredient:1.5},'EVENT_READY',['APPLIED','REFERENCE'],['skillIngredient']],
  [{berryBurst:1.4},'EVENT_READY',['REFERENCE'],['berryBurst']],
  [{energyFromDish:5},'EVENT_READY',['REFERENCE'],['energyFromDish']],
  [{dish:1.25,futureBonus:true},'BLOCKED',['APPLIED','BLOCKED'],['futureBonus']],
  [{futureBonus:true},'BLOCKED',['BLOCKED'],['futureBonus']],
  [{bigBerry:'dependent',carryLimitAdd:8},'BLOCKED',['BLOCKED','APPLIED'],['bigBerry']],
  [{extraIng:'nuts'},'BLOCKED',['BLOCKED'],['extraIng']],
  [{dish:null},'BLOCKED',[],[]],
  [{berryBurst:.5},'BLOCKED',[],[]],
  [{dreamShard:'2'},'BLOCKED',[],[]]
 ];
 for(const [effects,status,states,unmodeled] of cases){
  const result=event(effects);
  assert.equal(result.status,status,JSON.stringify(effects));
  assert.deepEqual(Array.from(result.rows??[],x=>x.state),states);
  assert.deepEqual([...(result.unmodeled??[])],unmodeled);
 }
 assert.equal(event({dish:1.5},{type:['invalid']}).reason,'M1_EVENT_TARGET_UNVERIFIED');
 assert.equal(event({dish:1.5,skillIngredient:1.5}).dish,1.5);
});

test('Maintenance 14: Holiday 2026 field scope and profile expectations including EX stacking',()=>{
 const week='2026-12-21',id='pokesleep-tool:holiday 2026:'+week;
 const source={id,start:week,end:'2026-12-28',upstreamRevision:'59b08da54e29bcda9f877be31dc832a4618bdc1a',
  sourceKey:'holiday 2026',
  verifiedTarget:{type:['ice']},verifiedEffects:{ingredient:1,skillTrigger:1.25,skillLevel:3,
   dreamShard:2,fixedBerries:['ice',null,null],fixedAreas:[0,7]}};
 const master={types:{ice:'こおり',fire:'ほのお',water:'みず',fairy:'フェアリー',flying:'ひこう'}};
 const ready=(field,types=['ice','fire','water'],exEffect='skill',metadata=source)=>
  lite.event({weekStart:week,eventId:id,fields:{field,source:metadata},
   savedBerrySetup:{types,exEffect}},master);
 assert.equal(ready('').reason,'M1_EVENT_FIELD_REQUIRED');
 assert.equal(ready('ワカクサ本島',['ice','','']).reason,'EVENT_FAVORITE_BERRIES_UNKNOWN');
 assert.equal(ready('ワカクサ本島',['ice','ice','water']).status,'BLOCKED');
 assert.equal(ready('ワカクサ本島',['fire','ice','water']).status,'BLOCKED');
 const resolve=metadata=>ready('ワカクサ本島',undefined,undefined,metadata);
 for(const revision of ['', ' ', '   ', '\t\n'])
  assert.equal(resolve({...source,upstreamRevision:revision}).reason,'M1_EVENT_PROVENANCE_MISMATCH');
 for(const sourceKey of ['halloween 2026','holiday 2026:2026-12-28','',null,['holiday 2026']])
  assert.equal(resolve({...source,sourceKey}).reason,'M1_EVENT_PROVENANCE_MISMATCH');
 const legacy={...source};delete legacy.sourceKey;
 assert.equal(resolve(legacy).status,'EVENT_READY');
 assert.equal(ready('ワカクサ本島',undefined,undefined,{...source,end:'2026-12-29'}).status,'BLOCKED');
 assert.equal(ready('ワカクサ本島',undefined,undefined,{
  ...source,verifiedEffects:{...source.verifiedEffects,skillLevel:2}}).reason,'M1_EVENT_PROVENANCE_MISMATCH');
 const profile={id:'p0',skillCode:'Charge Strength M',skillSpecialty:'Skills',pokemonType:'ice',
  selectedMainSkillLevel:2,carryLimit:42,berryEnergyPerItem:100,
  ratesByTeammateBonus:[{helpSeconds:3000,skillProbabilityPerEligibleHelp:.16,
   ingredientProbabilityPerHelp:.25,ingredientCountsPerHelp:{apple:.5},
   ingredientRollsPerHelp:{apple:.25},berryItemsPerHelp:1,berryCountPerBerryHelp:1,berryEnergyPerHelp:100}]};
 const p=(field,types,exEffect,base=profile)=>{
  const applied=ready(field,types,exEffect);
  assert.equal(applied.status,'EVENT_READY',applied.reason);
  const roster=lite.withEvent([base],applied,values);
  assert.equal(roster.status,'ROSTER_READY',roster.reason);
  return roster.profiles[0];
 };
 const normal=p('ワカクサ本島'),ex=p('ワカクサ本島EX'),cyan=p('シアンの砂浜EX',['water','fire','ice'],'berry');
 assert.equal(normal.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.20);
 assert.equal(normal.ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,.75);
 assert.equal(normal.selectedMainSkillLevel,5);
 assert.equal(ex.ratesByTeammateBonus[0].helpSeconds,2700);
 assert.equal(ex.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.20);
 assert.equal(ex.selectedMainSkillLevel,6);
 const exIngredient=p('ワカクサ本島EX',undefined,'ingredient',{...profile,skillSpecialty:'All'});
 assert.equal(exIngredient.ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,.875);
 const capped=p('ワカクサ本島EX',undefined,'skill',{...profile,selectedMainSkillLevel:7});
 assert.equal(capped.selectedMainSkillLevel,7);
 assert.equal(cyan.ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,.5);
 assert.equal(cyan.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.16);
 assert.equal(cyan.berryEnergyPerItem,120);
 assert.equal(cyan.selectedMainSkillLevel,2);
 for(const [actor,prob] of [[normal,.20],[ex,.20],[cyan,.16]]){
  const stock=values.windowStock(actor,actor.ratesByTeammateBonus[0],10);
  assert(Math.abs(stock.mean-require('./f13-oracle.cjs')(10,prob).mean)<1e-12);
 }
 const fields={
  'シアンの砂浜':['water','fairy','flying'],'トープ洞窟':['fire','ground','rock'],
  'ウノハナ雪原':['ice','normal','dark'],'ラピスラズリ湖畔':['grass','fighting','psychic'],
  'ゴールド旧発電所':['electric','ghost','steel'],'アンバー渓谷':['poison','bug','dragon']
 };
 for(const [field,favorites] of Object.entries(fields)){
  const result=ready(field);
  assert.equal(result.status,'EVENT_READY',result.reason);
  assert.deepEqual([...result.favoriteTypes],favorites);
  assert(result.rows.every(r=>r.state==='OUTSIDE_FIELD'));
  assert.equal(p(field),profile);
 }
});

test('Maintenance 14: verified two-slot rule, range mismatches and F3 feasibility boundary',()=>{
 const m3=load('f3/f3-m3-event-v131.js'),field='トープ洞窟';
 const ctx=official({fixedBerries:['fire',null,'ice'],fixedAreas:[2],potSize:1.5});
 const s=ctx.fields.source;
 s.eligibleFields=[field];
 s.end='2026-08-17';
 ctx.fields.field=field;
 ctx.savedBerrySetup={types:['fire','ghost','ice']};
 const m3Input={weekStart:ctx.weekStart,eventId:ctx.eventId,source:s,field,berrySetup:ctx.savedBerrySetup,potCapacity:57};
 const result=m3.resolve(m3Input,lite);
 assert.equal(result.effectivePot,85);
 assert.deepEqual([...result.event.favoriteTypes],['fire','ghost','ice']);
 assert.equal(m3.resolve({...m3Input,berrySetup:{types:['fire','ice','ghost']}},lite).status,'BLOCKED');
 assert.equal(m3.resolve({...m3Input,source:{...s,eligibleFields:null}},lite).reason,'M1_EVENT_SCOPE_UNVERIFIED');
 assert.equal(m3.resolve({...m3Input,source:{...s,eligibleFields:['ワカクサ本島']}},lite).reason,'M1_EVENT_SCOPE_UNVERIFIED');
 assert.equal(m3.resolve({...m3Input,source:{...s,verifiedEffects:{fixedBerries:['fire',null,'fire']}}},lite).reason,'M1_EVENT_EFFECT_INVALID');
 const reference=m3.resolve({...m3Input,source:{...s,verifiedEffects:{...s.verifiedEffects,ingredientDraw:1.5}}},lite);
 assert.equal(reference.effectivePot,85);
 assert.equal(m3.adjust([],reference.event,lite,values).reason,'M3_PRODUCTION_REFERENCE_ONLY');
 const all=event({skillTrigger:1.25},{specialty:'Berries'});
 assert.equal(lite.applies({skillSpecialty:'All'},all),true);
 assert.equal(lite.applies({skillSpecialty:'Ingredients'},all),false);
});
