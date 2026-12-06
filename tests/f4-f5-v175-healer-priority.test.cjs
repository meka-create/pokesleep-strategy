'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const files={auto:'f4/f4-c-auto-v112.js',mid:'f5/f5-midweek-v119.js',
 skillValues:'f1/f1-c-skill-values-v1.js',legal:'f1/f1-b-legal-build-v2.js',
 rates:'f1/f1-b-base-rates-v1.js',roster:'f4/f4-f1b-roster-adapter-v1.js',
 master:'app/e7-master-v122.js',snapshot:'f1/f1-b-target-source-v1.json',
 traits:'f1/f1-b-help-traits-v1.json',recipes:'app/e7-recipes-v122.js',
 baseCore:'f4/f4-chronological-core-v1.js',weekClock:'f4/f4-b-game-week-v1.js',
 bridge:'f4/f4-b-e7-readonly-v1.js',healerPolicy:'f4/f4-c-healer-policy-v100.js',
 healerSearch:'f4/f4-c-healer-search-v100.js',itemRank:'f4/f4-c-item-aware-rank-v101.js',
 diversity:'f4/f4-c-diverse-candidates-v125.js',m1Lite:'f4/f4-m1-lite-energy-v128.js',
 cookingSkills:'f4/f4-c-cooking-skills-v102.js',store:'f4/f4-c-real-storage-v112.js'};
const deps={};
for(const [k,p] of Object.entries(files)){
 const source=fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 if(p.endsWith('.json'))deps[k]=JSON.parse(source);
 else{
  const env={module:{exports:{}},globalThis:{},require:()=>deps.legal};
  vm.runInNewContext(source,env,{filename:p,timeout:30000});
  deps[k]=env.module.exports;
 }
}
const d=deps.snapshot.dictionaries;
const neutral=['Inventory Up S','Inventory Up M','Inventory Up L','Sleep EXP Bonus','Research EXP Bonus'];
const trigger=['Skill Trigger M','Skill Trigger S','Helping Speed M','Inventory Up L','Sleep EXP Bonus'];
const row=(name,level=50,skillLevel=6,nature='Hardy',subs=neutral)=>{
 const t=deps.snapshot.targets.find(x=>x.name===name);
 return {pokemon:name,level,skillLevel,nature:d.natures[nature],mint:false,ribbon:0,
  mainSkill:t.sourceProfile.mainSkillJa,ing1:d.ingredients[t.sourceProfile.ing1.name],
  ing2:d.ingredients[t.sourceProfile.ing1.name],ing3:d.ingredients[t.sourceProfile.ing1.name],
  ...Object.fromEntries(subs.map((s,i)=>['lv'+[10,25,50,70,80][i],d.subskills[s]]))};
};
const fillers=['フシギバナ','キテルグマ','カメックス','ライチュウ','バクフーン'].map(n=>row(n,50,3));
const A=[row('サーナイト'),row('ニンフィア'),...fillers];
const B=[row('サーナイト',50,6,'Careful',trigger),
 row('ニンフィア',50,5,'Lax',['Berry Finding S','Helping Bonus','Helping Speed M','Inventory Up L','Sleep EXP Bonus']),...fillers];
const C=[row('サーナイト',50,5,'Lax'),
 row('ニンフィア',50,6,'Careful',['Skill Trigger M','Helping Bonus','Helping Speed M','Inventory Up L','Sleep EXP Bonus']),...fillers];
const W='2026-12-07',PRE='2026-12-06T17:00:00+09:00',MID='2026-12-09T12:00:00+09:00';
const field='ラピスラズリ湖畔',favorite=['grass','fighting','psychic'];
function context(items,at=PRE,f=field,extra={}){
 return {status:'CONTEXT_READY',weekStart:W,eventId:'manual:'+W,
  clock:deps.weekClock.build(W,at),fields:{field:f,source:null,camp:false,food:'curry'},
  player:{bag:800,pot:57,bonuses:{[f]:50}},inventorySavedAt:at,
  inventoryValues:Object.fromEntries(Object.values(deps.master.ingredients).map(k=>[k,0])),
  privateBoxRows:items,autoSleep:at===PRE,conditionRevision:'c',inventoryRevision:'i',...extra};
}
function profiles(items,camp=false,favs=favorite){
 const r=deps.roster.adapt({items,camp,fieldBonus:50,favoriteTypes:favs},deps);
 assert.equal(r.status,'READY',r.reason);assert.equal(r.profiles.length,items.length);
 return new Map(r.profiles.map(p=>[p.id,p]));
}
const q=(ids,p)=>deps.auto.healerPairQuality(ids,p,deps.skillValues);
const rank=(ids,p,energy)=>deps.auto.rankingScore({energyExpected:energy},ids,p,deps.skillValues);
function full(ctx,independentStrategySearch=false){
 const tried=new Map();
 const result=deps.auto.propose(ctx,{weeklyOptimization:true},{...deps,independentStrategySearch,itemRank:{rank:(input,dd)=>{
  const x=deps.itemRank.rank(input,dd);
  tried.set(input.primaryHealerId+'|'+input.secondaryHealerId,x);
  return x;
 }}});
 return {result,tried};
}
const nights=Array.from({length:7},()=>[2,3,4,5,6]);
function remaining(ctx,previous=null,storage={getItem:()=>null},independentStrategySearch=false){
 return deps.mid.reference(ctx,previous,{status:'IDENTITIES_READY'},
  {...deps,base:deps.baseCore,policy:deps.healerPolicy,storage,initial:previous===null,
   weeklyOptimization:true,manualNights:nights,independentStrategySearch});
}
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
test('v175 pinned equal-level rates: independent recovery and favorite-berry oracle',()=>{
 const p=profiles(A),g=p.get('p0'),s=p.get('p1');
 close(g.ratesByTeammateBonus[0].helpSeconds,2400*451/500);
 close(s.ratesByTeammateBonus[0].helpSeconds,2600*451/500);
 close(g.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.042);
 close(s.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.04);
 close(g.ratesByTeammateBonus[0].berryEnergyPerHelp,262*.856);
 close(s.ratesByTeammateBonus[0].berryEnergyPerHelp,131*.822);
 const gg=24*3600/(2400*451/500*.45)*.042*18;
 const ss=24*3600/(2600*451/500*.45)*.04*18;
 close(deps.auto.assessHealer(g,deps.skillValues).expectedDaily,gg);
 close(deps.auto.assessHealer(s,deps.skillValues).expectedDaily,ss);
 close(q(['p0','p1'],p).expected,gg*16.5/24+ss*4.5/24);
 assert.equal(q(['p0','p1'],p).recoveryPriority,57.1);
 assert.equal(q(['p1','p0'],p).recoveryPriority,53.1);
});
for(const [name,items,want,priorities] of [['A',A,'p0',[57.1,53.1]],['B',B,'p0',[99,51.3]],['C',C,'p1',[49.4,86.3]]]){
 test('v175 '+name+': real legal adapter + F4 and F5 role selection',()=>{
  const p=profiles(items);
  assert.equal(q(['p0','p1'],p).recoveryPriority,priorities[0]);
  assert.equal(q(['p1','p0'],p).recoveryPriority,priorities[1]);
  const {result,tried}=full(context(items));
  assert.equal(result.status,'PROVISIONAL',result.reason);
  assert.equal(result.selectedPrimary,want);
  assert.equal(result.candidatePairsChecked,2);
  assert.equal(result.rankingEnergyProxy,result.expectedEnergy);
  if(name==='B'||name==='C'){
   const other=want==='p0'?'p1':'p0';
   assert(tried.get(other+'|'+want).energyExpected>result.expectedEnergy,
    'old energy-only winner differs from recovery-priority winner');
  }
  for(const w of result.slots.filter(w=>w.slot!=='sleep')){
   assert.equal(w.team[4],want);
   if(w.slot==='morning')assert.equal(w.team[3],result.selectedSecondary);
  }
  const mid=remaining(context(items,MID));
  assert.equal(mid.status,'PROVISIONAL',mid.reason);
  assert.equal(mid.selectedPrimary,want);
  assert.equal(mid.candidatePairsChecked,2);
 });
}
test('v175 recovery saturation does not inflate energy; both strong species may win on production',()=>{
 const p=profiles([row('サーナイト',50,6,'Careful',trigger),row('ニンフィア',50,6,'Careful',trigger),...fillers],true);
 const g=rank(['p0','p1'],p,100),s=rank(['p1','p0'],p,200);
 assert.equal(g.recoveryPriority,99);assert.equal(s.recoveryPriority,99);
 assert.equal(g.score,100);assert.equal(s.score,200);
 assert(g.healerQualified&&s.healerQualified);
});
test('v175 bounded candidate screen keeps recovery and energy leaders independently',()=>{
 const choices=Array.from({length:35},(_,i)=>({key:'p'+i+'|s',ids:['p'+i,'s'],priority:i,rough:100-i}));
 const selected=deps.auto.shortlistHealerPairs(choices,18);
 assert.equal(selected.length,18);assert.equal(new Set(selected.map(x=>x.key)).size,18);
 assert(selected.some(x=>x.priority===34));assert(selected.some(x=>x.rough===100));
});
test('v175 fewer than two qualified healers still fail closed (F4/F5)',()=>{
 for(const items of [[{...A[0],skillLevel:4},A[1],...fillers],
  [{...A[0],skillLevel:4},{...A[1],skillLevel:4},...fillers]]){
  assert.equal(full(context(items)).result.reason,'TWO_QUALIFIED_HEALERS_REQUIRED');
  assert.equal(remaining(context(items,MID)).reason,'F5_TWO_QUALIFIED_HEALERS_REQUIRED');
 }
});
test('v175 event and both EX effects reach the common recovery gate and priority',()=>{
 const low=[row('サーナイト',50,4),row('ニンフィア',50,4),...fillers];
 const p=profiles(low);
 const source={id:'pokesleep-tool:synthetic_skill:2026-12-07',start:W,upstreamRevision:'synthetic-test',
  verifiedEffects:{skillTrigger:1.5,skillLevel:1},verifiedTarget:{specialty:'Skills'}};
 const c=context(low,PRE,field,{eventId:source.id,fields:{field,source,camp:false,food:'curry'}});
 const event=deps.m1Lite.event(c,deps.master);
 assert.equal(event.status,'EVENT_READY');
 const adjusted=deps.m1Lite.withEvent([...p.values()],event,deps.skillValues);
 const pp=new Map(adjusted.profiles.map(x=>[x.id,x]));
 assert.equal(deps.auto.assessHealer(p.get('p0'),deps.skillValues).qualified,false);
 assert.equal(deps.auto.assessHealer(pp.get('p0'),deps.skillValues).level,5);
 close(pp.get('p0').ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.063);
 assert(q(['p0','p1'],pp).qualified);
 for(const [f,types,mainTime,otherTime] of [
  ['ワカクサ本島EX',['psychic','grass','fighting'],.9,1.15],
  ['シアンの砂浜EX',['fairy','water','flying'],.8,1.35]]){
  const c=context(A,PRE,f,{savedBerrySetup:{types,exEffect:'skill'}});
  const ex=deps.m1Lite.event(c,deps.master),base=profiles(A,false,types);
  const rr=deps.m1Lite.withEvent([...base.values()],ex,deps.skillValues);
  assert.equal(rr.status,'ROSTER_READY',rr.reason);
  const main=types[0]==='psychic'?'p0':'p1',other=main==='p0'?'p1':'p0';
  const mp=new Map(rr.profiles.map(x=>[x.id,x]));
  close(mp.get(main).ratesByTeammateBonus[0].helpSeconds,base.get(main).ratesByTeammateBonus[0].helpSeconds*mainTime);
  close(mp.get(other).ratesByTeammateBonus[0].helpSeconds,base.get(other).ratesByTeammateBonus[0].helpSeconds*otherTime);
  assert(q([main,other],mp).qualified);
  const x=full(c).result,y=remaining({...c,clock:deps.weekClock.build(W,MID),inventorySavedAt:MID,autoSleep:false});
  assert.equal(x.status,'PROVISIONAL',x.reason);assert.equal(y.status,'PROVISIONAL',y.reason);
 }
});

test('v176 draw probabilities honor batches, exclusive outcomes, carry room and missed pot spending',()=>{
 const model=deps.m1Lite;
 const pool=['potato','corn','pumpkin'];
 const actor={id:'p0',skillCode:'Ingredient Draw S',skillSpecialty:'Skills',
  ingredientDrawPool:pool,selectedMainSkillLevel:7};
 const batch=model.forecastDraw(actor,1,deps.skillValues);
 const mixed=model.collectDraws([],[batch],36);
 const potato={potato:30},twoFoods={potato:30,corn:18};
 const chance=(stock,recipe,draws=mixed)=>model.mealFoodChance(stock,recipe,draws);
 // Each of two stock slots gives a specific food with probability (1/2)/3.
 close(chance({potato:28},potato),11/36);
 close(chance({potato:11},potato),1/36);
 close(chance({potato:28,corn:17},twoFoods),1/18);
 close(chance({potato:28,corn:17},twoFoods,mixed.slice(0,1)),0);
 close(chance({potato:30},potato),1);
 close(chance({potato:30},{potato:30,mushroom:1}),0);
 close(chance({potato:28},potato,model.collectDraws([],[batch],17)),0);
 assert.equal(model.collectDraws(mixed,[batch],100).length,3);
 const low=model.forecastDraw({...actor,selectedMainSkillLevel:1},1,deps.skillValues);
 close(chance({potato:24},potato,model.collectDraws([],[low],36)),1/36);
 assert.equal(model.forecastDraw({...actor,skillCode:'Ingredient Draw S (Super Luck)'},1,deps.skillValues),null);
 assert.deepEqual([...model.mergeHeldDraws([batch],[],['p1'])],[]);
 assert.equal(model.mergeHeldDraws([batch],[batch],['p0'])[0].mean,2);
 const capacityBatch=model.windowDraw({...actor,carryLimit:6},
  {berryItemsPerHelp:1,ingredientCountsPerHelp:{pumpkin:1},skillProbabilityPerEligibleHelp:.5},2,deps.skillValues);
 assert.equal(model.mergeHeldDraws([capacityBatch],[capacityBatch],['p0'])[0].mean,1.5);
 const pot=model.spendPot(new Map([[0,.5],[18,.5]]),95,80,false,false,.5,.25);
 close(pot.get(18),.375);
 close(pot.get(0),.625);
});

test('v176 real legal Sandslash: F4 and F5 credit a meal, preserve ordinary stock and do not guarantee a draw',()=>{
 const common=['サーナイト','ニンフィア','ライチュウ','カメックス','キテルグマ','フシギバナ'].map(n=>row(n));
 const sd=row('サンドパン',50,7,'Careful',trigger),alt=row('タツベイ',50,3);
 const book=deps.recipes.find(r=>r.id==='salad_51');
 const sunday='2026-12-13T10:00:00+09:00';
 const setup=(actor,at,potato,mushroom=27)=>context([...common,actor],at,field,{
  fields:{field,source:null,camp:false,food:'salad'},player:{bag:800,pot:69,bonuses:{[field]:50}},
  inventoryValues:{...context(common).inventoryValues,...Object.fromEntries(
   Object.entries({...book.requirements,potato,mushroom}).map(([k,v])=>[deps.master.ingredients[k],v]))}
 });
 const meals=result=>{
  assert.equal(result.status,'PROVISIONAL',result.reason);
  return result.slots.filter(w=>w.recipeId===book.id);
 };
 const profile=profiles([...common,sd]).get('p6');
 assert.deepEqual([...profile.ingredientDrawPool].sort(),['corn','potato','pumpkin']);
 assert.deepEqual(Object.keys(profile.ratesByTeammateBonus[0].ingredientCountsPerHelp),['pumpkin']);
 const weekly=full(setup(sd,PRE,28)).result;
 const [f4]=meals(weekly);
 assert.equal(meals(weekly).length,1);
 assert(f4.energyForecast.instant.meal>0&&f4.energyForecast.instant.meal<217857.3);
 const mid=remaining(setup(sd,sunday,28));
 const [f5]=meals(mid);
 assert.equal(meals(mid).length,1);
 assert.equal(f5.slot,'evening');
 // Independently derive the three retained slot probabilities from the
 // legal profile: 2h in the active remainder, then 6h until dinner.
 const foodRoll=hours=>Math.min(2,Math.min(hours*3600/(2171.96*.45),22/(.9136+.1296))*.0794)/6;
 close(f5.energyForecast.instant.meal,217857.3*(1-(1-foodRoll(2))*(1-foodRoll(6))**2));
 const [normal]=meals(remaining(setup(alt,sunday,28)));
 close(normal.energyForecast.instant.meal,217857.3);
 const [stocked]=meals(remaining(setup(sd,sunday,30)));
 assert.equal(stocked.slot,'noon');
 close(stocked.energyForecast.instant.meal,217857.3);
 assert.equal(meals(remaining(setup(sd,sunday,28,26))).length,0);
});

test('v176 Sandslash uses the existing event and both EX skill-level and rate rule sets',()=>{
 const sd=row('サンドパン',50,5,'Careful',trigger),rows=[...A,sd];
 const source={id:'pokesleep-tool:synthetic_skill:'+W,start:W,upstreamRevision:'synthetic-test',
  verifiedEffects:{skillTrigger:1.5,skillLevel:1},verifiedTarget:{specialty:'Skills'}};
 for(const [f,types,factor,amount] of [[field,favorite,1,16],
  ['ワカクサ本島EX',['ground','water','flying'],.9,18],
  ['シアンの砂浜EX',['water','psychic','flying'],1.35,16]]){
  const c=context(rows,PRE,f,{eventId:source.id,fields:{field:f,source,camp:false,food:'salad'},
   savedBerrySetup:{types,exEffect:'skill'}});
  const model=deps.m1Lite,event=model.event(c,deps.master);
  const adjusted=model.withEvent([...profiles(rows,false,types).values()],event,deps.skillValues);
  assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
  const actor=adjusted.profiles.at(-1),rate=actor.ratesByTeammateBonus[0];
  close(rate.helpSeconds,2171.96*factor);
  close(rate.skillProbabilityPerEligibleHelp,.1191);
  assert.equal(model.forecastDraw(actor,model.drawMean(actor,rate,10),deps.skillValues).amount,amount);
 }
});

const v177Berries=['ライチュウ','メガニウム','オーダイル','バクフーン','ジュカイン']
 .map(name=>row(name,60,5,'Adamant',['Berry Finding S','Helping Speed M','Helping Bonus','Inventory Up L','Sleep EXP Bonus']));
const v177Skills=['エーフィ','デンリュウ','オンバーン','ヘルガー'].map(name=>row(name,60,7,'Careful',trigger));
const v177Tasty=['デデンネ','ラグラージ'].map(name=>row(name,60,6,'Careful',trigger));
const v177Ingredients=['フシギバナ','キテルグマ','カメックス','クワガノン','ジバコイル','ボーマンダ','サンドパン']
 .map(name=>row(name,60,7,'Quiet',['Ingredient Finder M','Ingredient Finder S','Helping Speed M','Inventory Up L','Sleep EXP Bonus']));
const v177Box=[...A.slice(0,2),...v177Berries,...v177Skills,...v177Tasty,...v177Ingredients];
const flatStock=Object.fromEntries(Object.values(deps.master.ingredients).map(k=>[k,39]));
const v177Event=(effects)=>({id:'pokesleep-tool:synthetic_dish:'+W,start:W,
 upstreamRevision:'synthetic-test',verifiedEffects:effects,verifiedTarget:{}});
const v177Context=(items,at=PRE,{f=field,food='curry',source=null,stock=flatStock,tasty=0,types}={})=>
 context(items,at,f,{eventId:source?.id||'manual:'+W,
  fields:{field:f,source,camp:false,food},player:{bag:800,pot:69,bonuses:{[f]:50}},
  openingTastyExtra:tasty,inventoryValues:stock,
  ...(types?{savedBerrySetup:{types,exEffect:'skill'}}:{})});
const mealCount=p=>p.slots.filter(w=>w.energyForecast?.instant?.meal>0).length;
const dayTeams=p=>p.slots.filter(w=>w.slot!=='sleep'&&w.windowPhase!=='PAST_FORECAST_ONLY').map(w=>w.team);
const countTasty=(team,rows)=>team.filter(id=>rows[Number(id.slice(1))].mainSkill==='料理チャンスS').length;
function compareV177(before,after,energyKey){
 for(const result of [before,after]){
  assert.equal(result.status,'PROVISIONAL',result.reason);
  assert.equal(result.slots.length,29);
 }
 assert.equal(after.strategyComparison.baselineEnergy,before[energyKey]);
 assert(after[energyKey]>=before[energyKey]);
 assert.equal(after.selectedPrimary,before.selectedPrimary);
 assert.equal(after.selectedSecondary,before.selectedSecondary);
 assert.deepEqual({...after.strategyComparison.finalists},{berry:2,cooking:2,skill:2,balanced:2});
 assert(after.strategyComparison.addedCandidates>0);
}

test('v177 F4 preserves the v176 floor and finds additional feasible meals with a berry-heavy lineup',()=>{
 const c=v177Context(v177Box);
 const before=full(c).result,after=full(c,true).result;
 compareV177(before,after,'expectedEnergy');
 assert(after.expectedEnergy>before.expectedEnergy);
 assert(mealCount(after)>mealCount(before));
 const primaryBerries=new Set(v177Berries.map(x=>x.pokemon));
 assert(dayTeams(after).every(team=>team.filter(id=>primaryBerries.has(v177Box[Number(id.slice(1))].pokemon)).length>=3));
 assert(dayTeams(after).every(team=>countTasty(team,v177Box)===0));
 assert.deepEqual(after.slots.filter(w=>w.slot==='sleep').map(w=>w.team),
  before.slots.filter(w=>w.slot==='sleep').map(w=>w.team));
});

test('v177 F5 compares single and multiple Tasty Chance users and window switches on a stocked Sunday',()=>{
 const sunday='2026-12-13T06:00:00+09:00';
 const settings={food:'salad',tasty:70,source:v177Event({dish:3,skillTrigger:1})};
 const c=v177Context(v177Box,sunday,settings);
 const before=remaining(c),after=remaining(c,null,undefined,true);
 compareV177(before,after,'expectedRemainingEnergy');
 assert.equal(after.strategyComparison.selected,'cooking');
 assert(after.expectedRemainingEnergy>before.expectedRemainingEnergy);
 assert.equal(mealCount(after),3);
 assert.equal(mealCount(before),3);
 assert.deepEqual([...dayTeams(after).map(team=>countTasty(team,v177Box))],[2,2,0]);
 const potActor=v177Box.findIndex(p=>p.pokemon==='ジバコイル');
 assert(dayTeams(after).some(team=>team.includes('p'+potActor)));
 const onlyOne=v177Box.filter(p=>p.pokemon!=='ラグラージ');
 const single=remaining(v177Context(onlyOne,sunday,settings),null,undefined,true);
 assert.equal(single.status,'PROVISIONAL',single.reason);
 assert.equal(Math.max(...dayTeams(single).map(team=>countTasty(team,onlyOne))),1);
});

test('v177 both EX fields and an event skill boost keep the shared F4/F5 constraints',()=>{
 for(const [f,types] of [['ワカクサ本島EX',['psychic','grass','fighting']],
  ['シアンの砂浜EX',['fairy','water','flying']]]){
  const items=[...A.slice(0,2),...v177Skills,...v177Tasty];
  const source=v177Event({skillTrigger:1.5});
  const before=full(v177Context(items,PRE,{f,source,types})).result;
  const after=full(v177Context(items,PRE,{f,source,types}),true).result;
  compareV177(before,after,'expectedEnergy');
  const mid=remaining(v177Context(items,MID,{f,source,types}),null,undefined,true);
  assert.equal(mid.status,'PROVISIONAL',mid.reason);
  assert(mid.expectedRemainingEnergy>=mid.strategyComparison.baselineEnergy);
  for(const [planned,teams] of [[after,dayTeams(after)],[mid,dayTeams(mid)]]){
   assert(teams.every(team=>team.at(-1)===planned.selectedPrimary));
   assert(teams.some(team=>team.filter(id=>Number(id.slice(1))>=2&&Number(id.slice(1))<=5).length>=2));
  }
 }
});

test('v177 meal pruning credit uses Sunday multiplier, actual stock and pot probability',()=>{
 const recipe={id:'test',size:22,baseStrength:1000,weekdaySuccess:2000,sundaySuccess:3000,
  requirements:{apple:12,ginger:10}};
 const credit=day=>deps.m1Lite.strategyMealCredit([recipe],10,false,
  [{day,slot:'morning'},{day,slot:'noon'}])[0];
 const odds=new Map([[0,.75],[12,.25]]);
 const stock={apple:12,ginger:10};
 close(credit(0)(stock,25,odds).futureTasty,62.5);
 close(credit(6)(stock,25,odds).futureTasty,125);
 close(credit(6)({apple:12,ginger:0},25,odds).futureTasty,0);
 close(credit(6)(stock,70,odds).futureCooking,.25*3000);
});

test('v177 F5 adoption and reload protect elapsed meals and the active team',()=>{
 const settings={food:'salad',tasty:70,source:v177Event({dish:3,skillTrigger:1})};
 const ctx=v177Context(v177Box,'2026-12-13T06:00:00+09:00',settings);
 const ids=v177Box.map((_,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const identity={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),
  boxRaw:'synthetic-box',ledgerRevision:'synthetic-ledger'};
 const data=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],
  [deps.store.LEDGER,identity.ledgerRevision]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 const plan=remaining(ctx,null,storage,true);
 const commit=deps.snapshot.upstream.commit;
 const saved=deps.mid.adopt(storage,ctx,plan,identity,commit,deps.recipes,ctx.clock,deps.store);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 const later={...v177Context(v177Box,'2026-12-13T13:00:00+09:00',settings),inventoryRevision:'updated'};
 const previous=deps.mid.read(storage,later,identity,commit,deps.recipes,later.clock,deps.store);
 assert.equal(previous.status,'STALE_ADOPTED',previous.reason);
 const next=remaining(later,previous,storage,true);
 assert.equal(next.status,'PROVISIONAL',next.reason);
 assert(next.expectedRemainingEnergy>=next.strategyComparison.baselineEnergy);
 for(let i=0;i<=next.anchorIndex;i++){
  assert.deepEqual(Array.from(next.slots[i].team),Array.from(plan.slots[i].team));
  assert.equal(next.slots[i].recipeId,plan.slots[i].recipeId);
  if(i<next.anchorIndex)assert.equal(JSON.stringify(next.slots[i].energyForecast),JSON.stringify(plan.slots[i].energyForecast));
 }
 const adopted=deps.mid.adopt(storage,later,next,identity,commit,deps.recipes,later.clock,deps.store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 assert.equal(adopted.plan.actualObservedCount,0);
});

const soloHealers=['サーナイト','ニンフィア'].map(n=>row(n,60,6,'Careful',trigger));
const cookingBox=[...soloHealers,...v177Tasty,...v177Ingredients,v177Skills[0]];
const cookingBoost=v177Event({skillTrigger:1.8,dish:4});
const assertProposal=r=>assert.equal(r.status,'PROVISIONAL',r.reason);

test('v178 independent solo recovery oracle requires applied trigger, actual level and Helping Bonus',()=>{
 const holder=row('キテルグマ',50,3,'Hardy',
  ['Helping Bonus','Inventory Up M','Inventory Up L','Sleep EXP Bonus','Research EXP Bonus']);
 const rows=[...A.slice(0,2),holder,...fillers.filter(p=>p.pokemon!=='キテルグマ')];
 const base=[...profiles(rows).values()],p=base[0];
 const ctx=v177Context(rows,PRE,{source:{...v177Event({skillTrigger:1}),verifiedTarget:{type:['psychic']}}});
 const model=deps.m1Lite;
 const perHour=bonus=>3600/(p.ratesByTeammateBonus[bonus].helpSeconds*.45)*.042*18;
 close(perHour(0),3600/(2400*451/500*.45)*.042*18);
 assert(perHour(1)>perHour(0));
 const multiplier=6/((perHour(0)+perHour(1))/2);
 const change=event=>model.withEvent(base,event,deps.skillValues).profiles;
 const possible=deps.auto.soloHealerCandidates(change({...model.event(ctx,deps.master),skillTrigger:multiplier}),deps.skillValues);
 assert.equal(possible.length,1);
 assert.equal(possible[0].ids[0],'p0');
 assert.deepEqual(Array.from(possible[0].eligibleBonusCounts),[1]);
 close(possible[0].hourlyRecovery[1],perHour(1)*multiplier);
 assert(4.5*possible[0].hourlyRecovery[1]>=27);
 assert(12*possible[0].hourlyRecovery[1]>=72);
 const roster=change({...model.event(ctx,deps.master),skillTrigger:multiplier});
 const policy=deps.healerPolicy.validate({profiles:roster,primaryHealerId:'p0',
  secondaryHealerId:null,soloBonusCounts:possible[0].eligibleBonusCounts,sleepScore:100});
 assert.equal(policy.status,'POLICY_READY',policy.reason);
 assert.equal(deps.healerPolicy.makeTeam(policy,'morning',['p3','p4','p5','p6']).status,'BLOCKED');
 assert.deepEqual(Array.from(deps.healerPolicy.makeTeam(policy,'morning',['p2','p4','p5','p6']).team),
  ['p2','p4','p5','p6','p0']);
 const exContext=v177Context(rows,PRE,{f:'ワカクサ本島EX',types:['psychic','grass','fighting'],
  source:{...v177Event({skillTrigger:1.2,skillLevel:1}),verifiedTarget:{type:['psychic']}}});
 const masked=change(model.event(exContext,deps.master));
 close(masked[0].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,.042*1.25);
 assert.equal(masked[0].eventAddsSkillChance,false);
 assert.equal(masked[1].eventAddsSkillChance,false);
 assert.equal(deps.auto.soloHealerCandidates(masked,deps.skillValues).length,0);
});

test('v178 F4 and F5 choose the solo cooking plan when its common energy is higher',()=>{
 const options={food:'salad',source:cookingBoost};
 const plans=[full(v177Context(cookingBox,PRE,options),true).result,
  remaining(v177Context(cookingBox,MID,options),null,undefined,true)];
 for(const plan of plans){
  assertProposal(plan);
  const {one,two}=plan.healerComparison;
  assert.equal(plan.selectedSecondary,null);
  assert(one.energy>two.energy);
  assert.equal(plan.expectedEnergy??plan.expectedRemainingEnergy,one.energy);
  assert(one.recovery>=6*(plan.expectedEnergy?115.5:dayTeams(plan).length*4.5));
  assert(dayTeams(plan).every(t=>t[4]===plan.selectedPrimary&&!t.slice(0,4).some(id=>id==='p0'||id==='p1')));
  assert(dayTeams(plan).some(t=>countTasty(t,cookingBox)>=1));
  const pot=cookingBox.findIndex(x=>x.pokemon==='ジバコイル');
  assert(dayTeams(plan).some(t=>t.includes('p'+pot)));
  assert.equal(plan.strategyComparison.finalists.balanced,2);
 }
 assert(dayTeams(plans[0]).filter((_,i)=>i%3===0).some(t=>countTasty(t,cookingBox)===2));
});

test('v178 eligible event can retain two healers when the secondary is a better producer',()=>{
 const weakFillers=['タツベイ','ミズゴロウ','ロコン','ヒノアラシ'].map(n=>row(n,1,1));
 const sylveon=row('ニンフィア',60,6,'Hardy',
  ['Berry Finding S','Helping Bonus','Helping Speed M','Inventory Up L','Sleep EXP Bonus']);
 const c=v177Context([soloHealers[0],sylveon,...weakFillers],PRE,
  {f:'シアンの砂浜',source:v177Event({skillTrigger:1.8})});
 const plan=full(c,true).result;
 assertProposal(plan);
 assert(plan.healerComparison.one.energy<plan.healerComparison.two.energy);
 assert.deepEqual([plan.selectedPrimary,plan.selectedSecondary].sort(),['p0','p1']);
 assert(dayTeams(plan).filter((_,i)=>i%3===0).every(t=>
  t[3]===plan.selectedSecondary&&t[4]===plan.selectedPrimary));
});

test('v178 unmet and untargeted boosts retain the v175 two-healer policy',()=>{
 for(const [items,source] of [[A,null],[A,v177Event({skillTrigger:1.5})],
  [[...soloHealers,...fillers],{...v177Event({skillTrigger:3}),verifiedTarget:{specialty:'Berries'}}]]){
  const a=full(v177Context(items,PRE,{source})).result;
  const b=remaining(v177Context(items,MID,{source}));
  for(const plan of [a,b]){
   assertProposal(plan);
   assert.equal(typeof plan.selectedSecondary,'string');
   assert.equal(plan.healerComparison,undefined);
   assert(plan.slots.filter(w=>w.slot==='morning'&&w.team.length).every(w=>w.team[3]===plan.selectedSecondary));
  }
 }
 const minimal=[soloHealers[0],...fillers.slice(0,4)];
 const positive=full(v177Context(minimal,PRE,{source:cookingBoost})).result;
 assertProposal(positive);
 assert.equal(positive.selectedSecondary,null);
 assert.equal(full(v177Context(minimal)).result.reason,'TWO_VERIFIED_HEALERS_MISSING');
});

test('v178 both EX fields apply event-specific trigger and admit legal solo rosters',()=>{
 const items=[...soloHealers,...v177Berries,...v177Tasty];
 for(const [f,types] of [['ワカクサ本島EX',['psychic','grass','fighting']],
  ['シアンの砂浜EX',['fairy','water','flying']]]){
  const cfg={f,types,source:v177Event({skillTrigger:1.8,skillLevel:1,dish:2})};
  const pre=full(v177Context(items,PRE,cfg)).result;
  const mid=remaining(v177Context(items,MID,cfg));
  for(const plan of [pre,mid]){
   assertProposal(plan);
   assert(plan.healerComparison.one.energy>0);
   assert(plan.healerComparison.two.energy>0);
   assert(dayTeams(plan).every(t=>t[4]===plan.selectedPrimary));
  }
 }
});

test('v178 persisted solo plans replan to two when the boost ends and preserve manual nights and past',()=>{
 const settings={food:'salad',source:cookingBoost};
 const ctx={...v177Context(cookingBox,PRE,settings),autoSleep:false};
 const proposal=deps.auto.propose(ctx,{weeklyOptimization:true,manualNights:nights},
  {...deps,independentStrategySearch:true});
 assertProposal(proposal);
 assert.equal(proposal.selectedSecondary,null);
 const ids=cookingBox.map((_,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const identity={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),boxRaw:'synthetic-box',ledgerRevision:'synthetic-ledger'};
 const newStorage=()=>{
  const map=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],
   [deps.store.LEDGER,identity.ledgerRevision]]);
  return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
 };
 const storage=newStorage();
 const commit=deps.snapshot.upstream.commit;
 const accepted=deps.store.adopt(storage,ctx,proposal,identity,commit,deps.recipes,ctx.clock,null);
 assert.equal(accepted.status,'ADOPTED',accepted.reason);
 assert.equal(accepted.plan.secondaryId,null);
 const midCtx=v177Context(cookingBox,'2026-12-09T13:00:00+09:00',settings);
 const options={...deps,base:deps.baseCore,policy:deps.healerPolicy,storage,
  weeklyOptimization:true,manualNights:nights,independentStrategySearch:true};
 const rooted=deps.mid.reference(midCtx,accepted,identity,options);
 assertProposal(rooted);
 assert.deepEqual(Array.from(rooted.slots[rooted.anchorIndex].team),
  Array.from(proposal.slots[rooted.anchorIndex].team));

 const partialStorage=newStorage(),initialCtx=v177Context(cookingBox,MID,settings);
 const partialOptions={...options,storage:partialStorage};
 const prep=deps.mid.reference(initialCtx,null,identity,{...partialOptions,initial:true});
 assertProposal(prep);
 assert.equal(prep.selectedSecondary,null);
 const midAdopted=deps.mid.adopt(partialStorage,initialCtx,prep,identity,commit,deps.recipes,initialCtx.clock,deps.store);
 assert.equal(midAdopted.status,'ADOPTED',midAdopted.reason);
 assert.equal(midAdopted.plan.secondaryId,null);
 const off={...v177Context(cookingBox,'2026-12-09T14:00:00+09:00',
  {...settings,source:v177Event({skillTrigger:1,dish:4})}),
  conditionRevision:'new-event-rate',inventoryRevision:'new-stock'};
 const previous=deps.mid.read(partialStorage,off,identity,commit,deps.recipes,off.clock,deps.store);
 assert.equal(previous.status,'STALE_ADOPTED',previous.reason);
 const next=deps.mid.reference(off,previous,identity,partialOptions);
 assertProposal(next);
 assert.equal(typeof next.selectedSecondary,'string');
 for(let i=0;i<=next.anchorIndex;i++){
  assert.deepEqual(Array.from(next.slots[i].team),Array.from(prep.slots[i].team));
  assert.equal(next.slots[i].recipeId,prep.slots[i].recipeId);
  if(i<next.anchorIndex)assert.equal(JSON.stringify(next.slots[i].energyForecast),JSON.stringify(prep.slots[i].energyForecast));
 }
 for(const w of next.slots.slice(next.anchorIndex+1).filter(w=>w.slot==='sleep')){
  assert.deepEqual(Array.from(w.team),nights[w.day].map(i=>'p'+i));
 }
 const resaved=deps.mid.adopt(partialStorage,off,next,identity,commit,deps.recipes,off.clock,deps.store);
 assert.equal(resaved.status,'ADOPTED',resaved.reason);
 assert.equal(resaved.plan.actualObservedCount,0);
});
