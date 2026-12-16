'use strict';
/* M3 v131: event source validation, prep projection and F5 candidate alignment. */
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(dir,p),'utf8');
function load(p){const sandbox={module:{exports:{}},globalThis:{}};
 vm.runInNewContext(read(p),sandbox,{filename:p});return sandbox.module.exports;}
const m3=load('f3/f3-m3-event-v131.js');
const m1=load('f4/f4-m1-lite-energy-v128.js');
const v124=load('f3/f3-adopted-opening-v124.js');
const stockpile=load('f3/f3-stockpile-v120.js');
const weekClock=load('f4/f4-b-game-week-v1.js');
const week='2026-11-23',eventId='pokesleep-tool:official:2026-11-23';
const official=(effects,target={specialty:'Ingredients'})=>({
 id:eventId,start:week,upstreamRevision:'fixed-source',
 verifiedEffects:effects,verifiedTarget:target,unknownEffects:false});
const stable=i=>'f4c_'+String(i).padStart(32,'0');
function scenario(){
 const meal={id:'two_apples',type:'curry',baseStrength:100,requirements:{apple:12}};
 const ctx={status:'CONTEXT_READY',weekStart:week,eventId,
  clock:weekClock.build(week,'2026-11-19T10:00:00+09:00')};
 const ids=Array.from({length:5},(_,i)=>stable(i));
 const slots=ctx.clock.windows.map((w,i)=>({
  day:w.day,slot:w.slot,source:w.source,startsAt:w.startsAt,endsAt:w.endsAt,
  teamIds:i===0?[]:[...ids],recipeId:i===1||i===2?meal.id:null
 }));
 const profiles=ids.map((_,i)=>({id:'p'+i,skillSpecialty:i===0?'Ingredients':'Berries',
  helpingBonus:false,ratesByTeammateBonus:Array.from({length:5},()=>({
   helpSeconds:3600,carryLimit:30,berryItemsPerHelp:0,
   skillProbabilityPerEligibleHelp:.1,ingredientProbabilityPerHelp:.5,
   ingredientCountsPerHelp:{apple:i===0?1:0},ingredientRollsPerHelp:{apple:i===0?.5:0}
  }))}));
 const base=stockpile.make({recipes:[meal],categories:['curry'],
  potCapacity:30,bagCapacity:120,camp:false,currentStock:{},
  selectedRecipes:{curry:meal.id},targetMeals:{curry:2}});
 assert.equal(base.status,'PROVISIONAL');
 return {ctx,plan:{kind:'REAL_BOX_PLAN_V112',weekStart:week,eventId,
  sourceCommit:'a'.repeat(40),previousWeekCarryUnknown:true,slots},
  identity:{status:'IDENTITIES_READY',byId:new Map(ids.map((id,i)=>[id,i]))},
  roster:{sourceCommit:'a'.repeat(40),profiles},recipes:[meal],base,
  bagCapacity:120,currentStock:Object.fromEntries(v124.FOODS.map(f=>[f,0]))};
}
test('M3 potSize: shared verified event source, conservative capacity, no false event default',()=>{
 const result=m3.resolve({weekStart:week,eventId,potCapacity:40,
  source:official({potSize:1.5,ingredient:1})},m1);
 assert.equal(result.status,'EVENT_READY',result.reason);
 assert.equal(result.effectivePot,60);
 assert.equal(result.event.ingredient,1);
 assert.equal(result.productionCertified,false);
 assert.equal(m3.resolve({weekStart:week,eventId,
  source:official({unknownEX:3}),potCapacity:40},m1).status,'BLOCKED');
 assert.equal(m3.resolve({weekStart:week,eventId:'manual:'+week,
  source:null,potCapacity:40},m1).effectivePot,40);
 assert.equal(m3.resolve({weekStart:week,eventId:'manual:'+week+'-2',
  source:null,potCapacity:40},m1).effectivePot,40);
 assert.equal(m3.resolve({weekStart:week,eventId:'manual:2026-11-30-2',
  source:null,potCapacity:40},m1).status,'BLOCKED');
 assert.equal(m3.resolve({weekStart:week,eventId,
  source:official({potSize:20}),potCapacity:400},m1).status,'BLOCKED');
 assert.equal(m3.resolve({weekStart:week,eventId:'pokesleep-tool:other:2026-11-23',
  source:official({ingredient:1}),potCapacity:40},m1).status,'BLOCKED');
});
test('M3: use verified ingredient rate only for adopted forecast, raw roster unchanged',()=>{
 const input=scenario(),raw=v124.calculate(input);
 assert.equal(raw.status,'PROVISIONAL',raw.reason);
 const event=m3.resolve({weekStart:week,eventId,potCapacity:40,
  source:official({ingredient:1})},m1);
 const adjusted=m3.adjust(input.roster.profiles,event.event,m1,
  {skillValue:()=>({status:'BASE_VALUE_ONLY'})});
 assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
 assert.equal(input.roster.profiles[0].ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,1);
 assert.equal(adjusted.profiles[0].ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,1.5);
 assert.equal(adjusted.profiles[1].ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,0);
 const result=v124.calculate({...input,roster:{...input.roster,profiles:adjusted.profiles}});
 assert.equal(result.status,'PROVISIONAL',result.reason);
 // 07:30 to noon: 4.5h / (1h × 0.45) = 10 helps before collection.
 // Ten baseline apples leave 14. Fifteen boosted apples meet the noon meal.
 assert.equal(raw.goals.apple,14);
 assert.equal(result.goals.apple,12);
 assert.equal(result.deductedExpected.apple,12);
 assert.equal(result.productionCertified,false);
 assert.equal(m3.adjust(input.roster.profiles,{status:'BLOCKED'},m1,
  {skillValue:()=>null}).status,'BLOCKED');
});
test('M14-I01: F3 restores bundled and legacy Halloween sources and rejects damaged identifiers',()=>{
 const weekStart='2026-10-26',eventId='pokesleep-tool:halloween 2026:'+weekStart;
 const source={id:eventId,start:weekStart,end:'2026-11-02',sourceKey:'halloween 2026',
  upstreamRevision:'verified-bundled-20261113',verifiedTarget:{type:['ghost']},
  verifiedEffects:{ingredient:1,skillTrigger:1.25,skillLevel:3,fixedBerries:['ghost',null,null],fixedAreas:[0,7]}};
 const setup=source=>m3.resolveSaved({weekStart,eventId,fields:{field:'ワカクサ本島',source},potCapacity:57,
  planRaw:JSON.stringify({version:1,weekStart,eventInfo:{start:weekStart,field:'ワカクサ本島',source,
   berrySetup:{types:['ghost','fire','water']}}})},m1);
 assert.equal(setup(source).effectivePot,57);
 const legacy={...source};delete legacy.sourceKey;
 assert.equal(setup(legacy).effectivePot,57);
 for(const patch of [{upstreamRevision:' '},{sourceKey:'holiday 2026'}])
  assert.equal(setup({...source,...patch}).reason,'M1_EVENT_PROVENANCE_MISMATCH');
});
test('M3 UI / M15-G: event-aligned recipe goals and protected asynchronous recommendations',()=>{
 const html=read('app/U2_Prep_Local_Ingredients_20261109_v50_E7.html');
 const settings=read('app/e7-prep-settings-v120.js');
 const goals=read('app/e7-f3-prep-goals-v88.js');
 const sw=read('e7-sw-v50.js');
 assert(html.indexOf('f3-m3-event-v131.js')<html.indexOf('e7-prep-settings-v120.js'));
 assert.match(settings,/PokeF3M3EventV131\?\.resolve/);
 assert.match(goals,/PokeF3M3EventV131\?\.resolveSaved/);
 assert.match(goals,/bridge\.recommend\(\{items:box\.items,excludedIndices,camp:ctx\.camp,\s*targetIngredients:base\.demand\},deps\)/);
 assert.doesNotMatch(goals,/\.withEvent\(/);
 assert.match(goals,/if\(token!==renderToken\)return/);
 assert.match(goals,/verifiedLedger!==undefined/);
 assert.doesNotMatch(goals,/applyAdoptedOpening|PokeF3AdoptedOpeningV124/);
 assert.match(sw,/'\.\.\/f3\/f3-m3-event-v131\.js'/);
});
test('M3 F5 diverse candidate uses the same event-adjusted roster as its scoring',()=>{
 const f5=read('f5/f5-midweek-v119.js');
 assert.match(f5,/rawProfiles:liveProfiles,recipes,foods,inventory/);
 assert.doesNotMatch(f5,/rawProfiles:roster\.profiles,recipes,foods,inventory/);
 assert.match(f5,/deps\.m1Lite\.withEvent\(roster\.profiles,event/);
});

test('v198 event-adjusted stockpile validation stays in U2',()=>{
 const u3=read('app/e7-f4c-integrated-v112.js');
 assert.doesNotMatch(u3,/const event=deps\.m1Lite\?\.event\(c,deps\.master\)/);
 assert.doesNotMatch(u3,/calc\.catalog\(deps\.recipes,cat,effectivePot,c\.fields\.camp\)/);
 assert.doesNotMatch(u3,/calc\.catalog\(deps\.recipes,cat,c\.player\.pot,c\.fields\.camp\)/);
});

test('C13-01 F3: adopted-plan production deduction uses the correct per-food yield',()=>{
 const input=scenario();
 const producer=input.roster.profiles[0];
 for(const r of producer.ratesByTeammateBonus){
  Object.assign(r,{helpSeconds:3000,ingredientProbabilityPerHelp:.25,
   ingredientCountsPerHelp:{apple:.5,milk:.25},ingredientRollsPerHelp:{apple:.125,milk:.125}});
 }
 const event=m3.resolve({weekStart:week,eventId,potCapacity:40,
  source:official({ingredient:1})},m1);
 const adjusted=m3.adjust(input.roster.profiles,event.event,m1,{skillValue:()=>({status:'BASE_VALUE_ONLY'})});
 assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
 const result=v124.calculate({...input,roster:{...input.roster,profiles:adjusted.profiles}});
 assert.equal(result.status,'PROVISIONAL',result.reason);
 // First meal needs 12 apples. Before lunch, 4.5h / (3000s*.45) = 12 helps;
 // .625 apples/help gives 7.5, hence 5 more opening apples, not the old 4.
 assert.equal(result.goals.apple,17);
 assert.equal(result.deductedExpected.apple,7);
 assert.equal(input.roster.profiles[0].ratesByTeammateBonus[0].ingredientCountsPerHelp.apple,.5);
});

test('C13-03-02 F3: event/EX adjusted carry reaches adopted opening goals exactly once',()=>{
 const master=load('app/e7-master-v122.js');
 for(const [field,fx,target,baseCarry,seconds,carry,goal] of [
  ['シアンの砂浜',{}, {},50,1200,50,55],
  ['シアンの砂浜',{carryLimitAdd:5},{specialty:'Ingredients'},50,1200,55,53],
  ['シアンの砂浜',{globalCarryLimitAdd:5},{specialty:'Skills'},50,1200,55,53],
  ['シアンの砂浜',{carryLimitMul:1.2},{specialty:'Ingredients'},50,1200,60,50],
  ['シアンの砂浜',{carryLimitAdd:5},{specialty:'Skills'},50,1200,50,55],
  ['ワカクサ本島EX',{}, {},50,1200,50,55],
  ['シアンの砂浜EX',{}, {},50,1200,55,53],
  ['シアンの砂浜EX',{carryLimitAdd:5},{specialty:'Ingredients'},50,1200,60,50],
  ['シアンの砂浜',{carryLimitAdd:5},{specialty:'Ingredients'},56,900,61,50],
  ['シアンの砂浜',{carryLimitAdd:5},{specialty:'Ingredients'},50,3000,55,68]
 ]){
  const input=scenario(),meal=input.recipes[0];
  meal.requirements.apple=40;
  input.base=stockpile.make({recipes:[meal],categories:['curry'],potCapacity:60,
   bagCapacity:120,camp:false,currentStock:{},selectedRecipes:{curry:meal.id},targetMeals:{curry:2}});
  for(const [i,p] of input.roster.profiles.entries()){
   p.pokemonType=i===0?'water':'fire';p.carryLimit=baseCarry;
   for(const r of p.ratesByTeammateBonus)Object.assign(r,{helpSeconds:seconds,
    carryLimit:baseCarry,berryItemsPerHelp:i===0?1:0,
    ingredientProbabilityPerHelp:i===0?.5:0});
  }
  const before=JSON.stringify(input);
  const event=m1.event({weekStart:week,eventId,fields:{field,source:official(fx,target)},
   savedBerrySetup:{types:['water','psychic','flying'],exEffect:'skill'}},master);
  assert.equal(event.status,'EVENT_READY',event.reason);
  const adjusted=m3.adjust(input.roster.profiles,event,m1,{skillValue:()=>null});
  assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
  assert.equal(adjusted.profiles[0].carryLimit,carry);
  assert.equal(adjusted.profiles[0].ratesByTeammateBonus[0].carryLimit,baseCarry);
  const result=v124.calculate({...input,roster:{...input.roster,profiles:adjusted.profiles}});
  // 50/2=25 -> opening 55; 55/2=27.5 -> opening 53 (safe integer).
  // Larger base represents already adjusted F1 camp/subskill capacity.
  assert.equal(result.status,'PROVISIONAL',result.reason);
  assert.equal(result.goals.apple,goal,field+JSON.stringify(fx));
  assert.equal(result.deductedExpected.apple,80-goal);
  assert.equal(result.readOnly,true);
  assert.equal(JSON.stringify(input),before,'adopted plan and raw rates must not change');
  if(carry!==baseCarry){
   const bad=adjusted.profiles.map((p,i)=>i===0?{...p,carryLimit:NaN}:p);
   assert.equal(v124.calculate({...input,roster:{...input.roster,profiles:bad}}).status,'BLOCKED');
  }
 }
});

test('v193: only valid incomplete saved choices expose a pot, never an energy model',()=>{
 const green='ワカクサ本島',ex=green+'EX',cyan='シアンの砂浜EX';
 const master={types:{water:'みず',fire:'ほのお',grass:'くさ',ice:'こおり'}};
 function check(field,types,exEffect,patch={}){
  const fields={field,source:official({potSize:1.5,ingredient:1}),food:'',camp:true,...patch.fields};
  const berrySetup={types,exEffect,...patch.setup};
  const planRaw=JSON.stringify({version:1,weekStart:week,eventInfo:{start:week,...fields,berrySetup,...patch.info},...patch.plan});
  const input={weekStart:week,eventId,fields,potCapacity:41,planRaw,...patch.input};
  return m3.resolveSaved(input,m1,master);
 }
 const empty=['','',''],all=['みず','くさ','ほのお'];
 for(const field of [green,ex,cyan]){
  const effects=field===green?[null]:['','berry','ingredient','skill'];
  for(const effect of effects)for(let mask=0;mask<8;mask++){
   const types=all.map((v,i)=>mask&(1<<i)?v:'');
   const result=check(field,types,effect);
   const direct=m1.event({weekStart:week,eventId,fields:{field,source:official({potSize:1.5,ingredient:1})},
    savedBerrySetup:{types,exEffect:effect}},master);
   assert.equal(result.effectivePot,61);
   if(mask===7&&effect!==''){
    assert.equal(result.status,'EVENT_READY');
    assert.equal(JSON.stringify(result.event),JSON.stringify(direct));
   }else{
    assert.equal(direct.status,'BLOCKED');
    assert.equal(result.status,'PREP_PENDING');
    assert.equal(result.event,null);
    assert.equal(m3.adjust([],result.event,m1,{}).status,'BLOCKED');
   }
  }
 }
 const recipes=[...Array(6)].map((_,i)=>({id:String(i),type:'curry',baseStrength:100-i,requirements:{apple:96-i}}));
 const pot=check(ex,empty,'').effectivePot;
 assert.equal(stockpile.catalog(recipes,'curry',pot,true).length,6);
 assert.equal(stockpile.catalog(recipes,'curry',pot,false).length,5);
 assert.equal(check(ex,empty,'',{fields:{source:{...official({potSize:2}),eligibleFields:[green]}}}).effectivePot,41);
 const fixed={...official({fixedBerries:['ice',null,null]}),end:'2026-11-30',eligibleFields:[ex]};
 assert.equal(check(ex,['こおり','',''],'',{fields:{source:fixed}}).status,'PREP_PENDING');
 for(const r of [
  check(ex,empty,'',{fields:{source:fixed}}),check(ex,all,'',{fields:{source:fixed}}),
  check(ex,['みず','water',''],''),check(ex,['未知','',''],''),check(ex,[null,'',''],''),
  check(ex,['',''],''),check(ex,empty,'bad'),check(ex,empty,null),check(green,empty,'skill'),
  check(cyan,['くさ','',''],''),check('未知EX',empty,''),check(ex,empty,'',{setup:{unknown:true}}),
  ...[{input:{missingFields:[]}},{input:{missingFields:['未知条件']}},{plan:{version:2}},{plan:{eventId:'other'}},{info:{field:green}},{info:{camp:false}},
   {info:{source:null}},{input:{planRaw:null}},{input:{planRaw:'{'}},{input:{potCapacity:6}},
   {input:{potCapacity:4000}},{fields:{source:official({unknown:1})}},
   {fields:{source:{...official({}),id:'other'}}}].map(p=>check(ex,empty,'',p))
 ])assert.equal(r.status,'BLOCKED',JSON.stringify(r));
});
