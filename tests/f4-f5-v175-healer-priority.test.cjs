'use strict';
const oracle=require('./f13-oracle.cjs');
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
  privateBoxRows:items,teamModel:deps,autoSleep:at===PRE,conditionRevision:'c',inventoryRevision:'i',...extra};
}
function profiles(items,camp=false,favs=favorite){
 const r=deps.roster.adapt({items,camp,fieldBonus:50,favoriteTypes:favs},deps);
 assert.equal(r.status,'READY',r.reason);assert.equal(r.profiles.length,items.length);
 return new Map(r.profiles.map(p=>[p.id,p]));
}
const q=(ids,p)=>deps.auto.healerPairQuality(ids,p,deps.skillValues);
const rank=(ids,p,energy)=>deps.auto.rankingScore({energyExpected:energy},ids,p,deps.skillValues);
function full(ctx,independentStrategySearch=false,extraDeps={},options={}){
 const tried=new Map();
 const result=deps.auto.propose(ctx,{weeklyOptimization:true,...options},{...deps,...extraDeps,independentStrategySearch,itemRank:{rank:(input,dd)=>{
  const x=deps.itemRank.rank(input,dd);
  if(process.env.F13_SIZE)tried.set(tried.size,x);
   tried.set(input.primaryHealerId+'|'+input.secondaryHealerId,x);
  return x;
 }}});
 return {result,tried};
}
const nights=Array.from({length:7},()=>[2,3,4,5,6]);
function remaining(ctx,previous=null,storage={getItem:()=>null},independentStrategySearch=false,extraDeps={}){
 return deps.mid.reference(ctx,previous,{status:'IDENTITIES_READY'},
  {...deps,base:deps.baseCore,policy:deps.healerPolicy,storage,initial:previous===null,
   weeklyOptimization:true,manualNights:nights,independentStrategySearch,...extraDeps});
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
  // C13-03-01: comparison includes the separate magnet reference.
  // Recovery does not grant forecast energy, and neither does the reference.
  assert(result.ingredientMagnetReferenceExpected>0);
  close(result.rankingEnergyProxy,result.expectedEnergy+result.ingredientMagnetReferenceExpected);
  const ledger=deps.mid.energySummary(result.slots).weekly;
  assert(ledger);
  assert(Math.abs(ledger.berry+ledger.meal+ledger.skill-result.expectedEnergy)<.001);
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
 assert.equal(model.mergeHeldDraws([capacityBatch],[capacityBatch],['p0'])[0].mean,1.375);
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
 const baseline=full(setup(sd,PRE,28)).result;
 const weekly=full(setup(sd,PRE,28),true).result;
 assertProposal(baseline);
 assert(weekly.expectedEnergy>=baseline.expectedEnergy);
 const [f4]=meals(weekly);
 assert.equal(meals(weekly).length,1);
 assert(f4.energyForecast.instant.meal>0&&f4.energyForecast.instant.meal<217857.3);
 const goal={selectedRecipes:{salad:book.id},targetCounts:{salad:1}};
 const preferred=full(setup(sd,PRE,28),false,{}, {prepPreference:goal}).result;
 const expectedGoal=meals(preferred).reduce((counts,w)=>counts+(w.foodChance??1)*(w.potChance??1),0);
 close(preferred.preferredMealsExpected,Math.min(1,expectedGoal));
 assert(preferred.preferredMealsExpected>0);
 const mid=remaining(setup(sd,sunday,28));
 const [f5]=meals(mid);
 assert.equal(meals(mid).length,1);
 assert.equal(f5.slot,'evening');
 // One retained opportunity from the first tap and a full second batch.
 const batch=hours=>oracle(Math.min(hours*3600/(2171.96*.45),22/(.9136+.1296)),.0794).mass;
 const [zero,one,two]=batch(6);
 const expectedFood=1-(1-(1-batch(2)[0])/3)*(zero+one*2/3+two*4/9);
 close(f5.energyForecast.instant.meal,217857.3*expectedFood);
 close(f5.foodChance,expectedFood);
 const ids=[...common,sd].map((_,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const identity={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),boxRaw:'synthetic-box',ledgerRevision:'synthetic-ledger'};
 const data=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],[deps.store.LEDGER,identity.ledgerRevision]]);
 const writer={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const source=deps.snapshot.upstream.commit;
 const c=setup(sd,sunday,28);
 const restored=deps.mid.adopt(writer,c,mid,identity,source,deps.recipes,c.clock,deps.store);
 assert.equal(restored.status,'ADOPTED',restored.reason);
 close(restored.slots.find(w=>w.recipeId===book.id).foodChance,expectedFood);
 data.delete(deps.mid.key(c));
 const pre=setup(sd,PRE,28);
 const f4Restored=deps.store.adopt(writer,pre,weekly,identity,source,deps.recipes,pre.clock,null);
 assert.equal(f4Restored.status,'ADOPTED',f4Restored.reason);
 assert(f4.foodChance<1);
 close(f4Restored.slots.find(w=>w.recipeId===book.id).foodChance,f4.foodChance);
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
 // Morning now keeps two berry specialists plus a direct skill user.
 for(const w of after.slots.filter(w=>w.slot!=='sleep')){
  const members=w.team.map(id=>v177Box[Number(id.slice(1))]);
  assert.equal(members.filter(p=>primaryBerries.has(p.pokemon)).length,w.slot==='morning'?2:4);
  if(w.slot==='morning')assert(members.some(p=>v177Skills.includes(p)));
 }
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

test('v178 F4 and F5 compare both healer modes using the common cooking score',()=>{
 const options={food:'salad',source:cookingBoost};
 const plans=[full(v177Context(cookingBox,PRE,options),true).result,
  remaining(v177Context(cookingBox,MID,options),null,undefined,true)];
 for(const plan of plans){
  assertProposal(plan);
  const {one,two}=plan.healerComparison;
  const solo=plan.selectedSecondary===null;
  assert.equal(solo,one.energy>two.energy);
  assert.equal(plan.expectedEnergy??plan.expectedRemainingEnergy,Math.max(one.energy,two.energy));
  assert(one.recovery>=6*(plan.expectedEnergy?115.5:dayTeams(plan).length*4.5));
  for(const w of plan.slots.filter(w=>w.slot!=='sleep'&&w.windowPhase!=='PAST_FORECAST_ONLY')){
   assert.equal(w.team[4],plan.selectedPrimary);
   if(!solo&&w.slot==='morning')assert.equal(w.team[3],plan.selectedSecondary);
   else assert(!w.team.slice(0,4).some(id=>id==='p0'||id==='p1'));
  }
  assert(dayTeams(plan).some(t=>countTasty(t,cookingBox)>=1));
  const pot=cookingBox.findIndex(x=>x.pokemon==='ジバコイル');
  assert(dayTeams(plan).some(t=>t.includes('p'+pot)));
  assert.equal(plan.strategyComparison.finalists.balanced,2);
 }
 assert.deepEqual(plans.map(p=>p.selectedSecondary),['p1',null]);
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

test('H05-01 adopted F4 solo plan to rooted F5 with the same applied event',()=>{
 const preference={selectedRecipes:{salad:'salad_51'},targetCounts:{salad:5}};
 const ids=cookingBox.map((_,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const identity={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),boxRaw:'synthetic-box',ledgerRevision:'synthetic-ledger'};
 const commit=deps.snapshot.upstream.commit;
 const trace=[];
 const source=fs.readFileSync(path.join(__dirname,'..',files.mid),'utf8');
 const marker='const {strategyComparison}=best;';
 assert(source.includes(marker));
 const env={module:{exports:{}},globalThis:{capture:(one,two)=>trace.push([one,two])}};
 vm.runInNewContext(source.replace(marker,'globalThis.capture(one,two);'+marker),env);
 const mid=env.module.exports;
 const report=[];
 for(const [f,types] of [[field,undefined],['ワカクサ本島EX',['psychic','grass','fighting']]]){
  const settings={f,types,food:'salad',source:cookingBoost};
  const start={...v177Context(cookingBox,PRE,settings),autoSleep:false};
  const adoptedResult=full(start,true,{extraFoodRerank:true},{manualNights:nights});
  const proposal=adoptedResult.result;
  assertProposal(proposal);
  assert.equal(proposal.selectedSecondary,null);
  report.push({f,stage:'F4',selected:proposal.selectedPrimary,comparison:proposal.healerComparison,
   energy:deps.mid.energySummary(proposal.slots).weekly,magnet:proposal.ingredientMagnetReferenceExpected});
  const map=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],
   [deps.store.LEDGER,identity.ledgerRevision]]);
  const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  const adopted=deps.store.adopt(storage,start,proposal,identity,commit,deps.recipes,start.clock,null);
  assert.equal(adopted.status,'ADOPTED',adopted.reason);
  for(const [at,stock,control,prepPreference] of [
   ['2026-12-07T07:30:00+09:00',flatStock], [MID,flatStock],
   ['2026-12-10T00:13:00+09:00',flatStock], ['2026-12-10T07:29:59+09:00',flatStock],
   ['2026-12-10T07:30:00+09:00',flatStock], ['2026-12-10T07:40:00+09:00',flatStock],
   ['2026-12-10T07:40:00+09:00',context(cookingBox).inventoryValues],
   ['2026-12-10T07:40:00+09:00',flatStock,false,preference],
   ['2026-12-10T07:40:00+09:00',flatStock,true]
  ]){
   const live=v177Context(cookingBox,at,{...settings,stock,
    ...(control?{source:{...cookingBoost,verifiedEffects:{dish:4}}}:{})});
   if(control)live.conditionRevision='disabled-boost';
   const next=mid.reference(live,adopted,identity,{...deps,base:deps.baseCore,policy:deps.healerPolicy,
    storage,manualNights:nights,weeklyOptimization:true,independentStrategySearch:true,
    extraFoodRerank:true,prepPreference});
   assertProposal(next);
   for(let i=0;i<=next.anchorIndex;i++){
    assert.deepEqual([...next.slots[i].team],[...proposal.slots[i].team]);
    assert.equal(next.slots[i].recipeId,proposal.slots[i].recipeId);
   }
   const [one,two]=trace.pop();
   const expectedSolo=one&&(!two||one.score>=two.score&&
    (one.preferredAchieved>two.preferredAchieved||one.preferredAchieved===two.preferredAchieved&&one.score>two.score));
   assert.equal(next.selectedSecondary===null,Boolean(expectedSolo));
   const event=deps.m1Lite.event(live,deps.master);
   const adjusted=deps.m1Lite.withEvent([...profiles(cookingBox,false,types).values()],event,deps.skillValues).profiles;
   const byId=new Map(adjusted.map(p=>[p.id,p]));
   const summary=x=>x&&({primary:x.primary,secondary:x.secondary,score:x.score,
    magnet:x.winner.magnetReference,goal:x.preferredAchieved,recovery:x.recoveryProxyPoints,
    energy:x.winner.slots.reduce((acc,w)=>{
     for(const k of ['berry','meal','skill'])acc[k]+=w.energyForecast.instant[k]+w.energyForecast.spread[k];
     return acc;
    },{berry:0,meal:0,skill:0}),windows:x.winner.slots.filter(w=>w.slot!=='sleep').map(w=>({
     day:w.day,slot:w.slot,team:w.team,bonus:w.team.filter(id=>id!==x.primary&&byId.get(id).helpingBonus).length,
     phase:w.windowPhase})),eligibleBonusCounts:x.soloOption&&[...x.soloOption.eligibleBonusCounts]});
   if(one)for(const w of summary(one).windows.filter(w=>w.phase==='FUTURE_FORECAST'))
    assert(summary(one).eligibleBonusCounts.includes(w.bonus));
   report.push({f,stage:'F5',at,stock:stock===flatStock?'same':'empty',control:!!control,
    goal:!!prepPreference,selected:[next.selectedPrimary,next.selectedSecondary],checked:next.candidatePairsChecked,
    one:summary(one),two:summary(two)});
  }
 }
 if(process.env.H05_REPORT)fs.writeFileSync(process.env.H05_REPORT,JSON.stringify(report,null,2)+'\n');
});

test('v179 team help independent oracle: quantities, distinct species, recipient rates and item limits',()=>{
 const values=deps.skillValues;
 const profile=(id,speciesId,pokemonType,berry,food,skillCode=null,selectedMainSkillLevel=6,helpingBonus=false)=>
  ({id,speciesId,pokemonType,skillCode,selectedMainSkillLevel,helpingBonus,skillSpecialty:'Skills',carryLimit:20,
   ratesByTeammateBonus:Array.from({length:5},(_,bonus)=>({
    berryEnergyPerHelp:berry+bonus,berryItemsPerHelp:1,ingredientCountsPerHelp:{apple:food},
    skillProbabilityPerEligibleHelp:.1
   }))});
 const actor=profile('a',243,'electric',10,1,'Helper Boost',6);
 const allies=[profile('b',26,'electric',20,2,null,6,true),profile('c',26,'electric',30,3),
  profile('d',181,'electric',40,4),profile('e',149,'dragon',50,5)];
 const team=[actor,...allies];
 const produce=(p,count=1)=>values.teamHelpYield([p,...allies],[{actor:p,count}]);
 // Three species at Lv6 grant 8 helps to each member. The only Helping
 // Bonus holder does not apply its own bonus to its per-help profile.
 assert.equal(values.teamHelpQuantity(actor,team),8);
 close(produce(actor,1.5).berry,12*(11+20+31+41+51));
 close(produce(actor,1.5).food.apple,12*15);
 const low={...actor,selectedMainSkillLevel:1};
 assert.equal(values.teamHelpQuantity(low,[low,...allies]),3);
 const supporter={...actor,skillCode:'Extra Helpful S',selectedMainSkillLevel:7};
 close(produce(supporter).berry,12/5*(11+20+31+41+51));
 close(produce(supporter).food.apple,12/5*15);
 const pulse={...actor,skillCode:'Energizing Cheer S (Heal Pulse)',selectedMainSkillLevel:6};
 close(produce(pulse).berry,2*(20+31+41+51));
 close(produce(pulse).food.apple,2*(2+3+4+5));
 const first=values.teamHelpPending(team,[{actor,count:1.25}],null);
 const kept=values.teamHelpPending(team,[{actor,count:1}],first);
 assert.equal(kept.stocks[0].count,2);
 assert.equal(values.teamHelpPending(allies,[],first),null);
 close(values.teamHelpCastCount(actor,actor.ratesByTeammateBonus[0],100),.9152226308);
 const food=values.settleTeamHelp(kept,{apple:9,ginger:1},12);
 close(food.inventory.apple,11);
 close(food.overflow,238);
 close(produce(actor,1000).food.apple,999*(1/2+2/3+3/4+4/5+5/6));
 assert.equal(values.teamHelpYield(team,[{actor:{...actor,id:'removed'},count:1}]),null);
});

const teamSupportActors=[row('ライコウ',60,6,'Careful',trigger),row('ミカルゲ',60,7,'Careful',trigger),
 row('ラティアス',60,6,'Careful',trigger)];
const teamSupportAllies=['ライチュウ','デンリュウ','デデンネ','レントラー'].map(n=>
 row(n,60,n==='デデンネ'?6:7,'Hardy',['Berry Finding S','Helping Speed M','Helping Bonus','Inventory Up L','Sleep EXP Bonus']));
const skillField='ゴールド旧発電所';
const supportEvent=v177Event({skillTrigger:1.5,dish:1.5});
const supportOff={skillValues:{...deps.skillValues,usesTeamHelps:()=>false}};
test('v179 routes each supported skill through the actual F4 replay and F5 receipt ledger',()=>{
 for(const actor of teamSupportActors){
  const items=[...A.slice(0,2),actor,...teamSupportAllies];
  const pre={...v177Context(items,PRE,{f:skillField,source:supportEvent}),autoSleep:false};
  const manual={manualNights:nights};
  const after=full(pre,true,{},manual),before=full(pre,true,supportOff,manual);
  assertProposal(after.result);
  assertProposal(before.result);
  assert([...after.tried.values()].some(p=>p.teamHelpBerryExpected>0),actor.pokemon);
  assert([...before.tried.values()].every(p=>p.teamHelpBerryExpected===undefined));
  assert(after.result.expectedEnergy>=before.result.expectedEnergy);
  for(const w of after.result.slots.filter(w=>w.slot==='sleep'&&w.day>=0))
   assert.deepEqual(Array.from(w.team),nights[w.day].map(i=>'p'+i));
  const mid=v177Context(items,MID,{f:skillField,source:supportEvent});
  const next=remaining(mid,null,undefined,true),old=remaining(mid,null,undefined,true,supportOff);
  assertProposal(next);
  assertProposal(old);
  assert(next.slots.some(w=>w.energyForecast?.instant?.berry>0),actor.pokemon);
  assert(old.slots.every(w=>!w.energyForecast?.instant?.berry),actor.pokemon);
  // X02 removes forfeited evening items. In the 800-item Spiritomb
  // case the extra food fills the bag before the next mushroom harvest.
  // Hold teams constant and check the actual recipe threshold as well as
  // the original positive support comparison with room in the bag.
  if(actor===teamSupportActors[1]){
   assert.equal(JSON.stringify(dayTeams(next)),JSON.stringify(dayTeams(old)));
   const energy=p=>deps.mid.energySummary(p.slots).remaining;
   assert(energy(next).berry>energy(old).berry);
   close(energy(next).skill,energy(old).skill);
   assert.equal(next.slots[26].recipeId,'curry_21');
   assert.equal(old.slots[26].recipeId,'curry_25');
   close(next.expectedRemainingEnergy,2831300.578);
   close(old.expectedRemainingEnergy,2886337.616);
   const roomy={...mid,player:{...mid.player,bag:1000}};
   const assisted=remaining(roomy,null,undefined,true),control=remaining(roomy,null,undefined,true,supportOff);
   assertProposal(assisted);assertProposal(control);
   assert(assisted.expectedRemainingEnergy>=control.expectedRemainingEnergy);
  }else assert(next.expectedRemainingEnergy>=old.expectedRemainingEnergy);
  assert.equal(next.slots.at(-1).energyForecast.instant.berry,0);
 }
});

test('v179 EX and targeted skill boosts apply once, regular berry bonuses stay out of extra helps',()=>{
 const actor=teamSupportActors[0],rows=[...A.slice(0,2),actor,...teamSupportAllies];
 const source={...v177Event({skillTrigger:1.5,skillLevel:1,berry:1}),verifiedTarget:{type:['electric']}};
 for(const [f,types] of [['ワカクサ本島EX',['electric','psychic','fairy']],
  ['シアンの砂浜EX',['water','fairy','electric']]]){
  const c=v177Context(rows,PRE,{f,source,types});
  const base=[...profiles(rows,false,types).values()];
  const adjusted=deps.m1Lite.withEvent(base,deps.m1Lite.event(c,deps.master),deps.skillValues);
  assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
  const raw=adjusted.profiles[2],rate=raw.ratesByTeammateBonus[0];
  close(rate.skillProbabilityPerEligibleHelp,base[2].ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp*1.5);
  assert.equal(raw.selectedMainSkillLevel,6);
  const team=adjusted.profiles.slice(2);
  assert.equal(deps.skillValues.teamHelpQuantity(raw,team),11);
  const castResult=deps.skillValues.teamHelpYield(team,[{actor:raw,count:1}]);
  const holders=team.filter(p=>p.helpingBonus).length;
  close(castResult.berry,11*base.slice(2).reduce((sum,p)=>{
   const r=p.ratesByTeammateBonus[holders-Number(p.helpingBonus)];
   return sum+(1-r.ingredientProbabilityPerHelp)*r.berryCountPerBerryHelp*p.berryEnergyPerItem;
  },0));
 }
});

test('v179 new legendary support excludes a second special member without changing valid old sleep choices',()=>{
 const items=[...A.slice(0,2),teamSupportActors[0],teamSupportActors[2],...teamSupportAllies];
 const c=v177Context(items,PRE,{f:skillField,source:supportEvent});
 const after=full(c,true).result;
 assertProposal(after);
 assert(after.slots.every(w=>!['p2','p3'].every(id=>w.team.includes(id))));
 const manual=full({...c,autoSleep:false},true,{}, {manualNights:nights}).result;
 assert.equal(manual.reason,'SPECIAL_TEAM_LIMIT');
 const mid=remaining(v177Context(items,MID,{f:skillField,source:supportEvent}));
 assert.equal(mid.reason,'F5_SPECIAL_TEAM_LIMIT');
});

test('v179 F5 support receipts survive adoption and are never forecast again in past windows',()=>{
 const items=[...A.slice(0,2),teamSupportActors[1],...teamSupportAllies];
 const cfg={f:skillField,source:supportEvent};
 const c=v177Context(items,MID,cfg);
 const ids=items.map((_,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const identity={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),boxRaw:'synthetic-box',ledgerRevision:'synthetic-ledger'};
 const data=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],[deps.store.LEDGER,identity.ledgerRevision]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 const commit=deps.snapshot.upstream.commit;
 const first=remaining(c,null,storage,true);
 assertProposal(first);
 const receipt=first.slots.find(w=>w.energyForecast?.instant?.berry>0);
 assert(receipt);
 const adopted=deps.mid.adopt(storage,c,first,identity,commit,deps.recipes,c.clock,deps.store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 const at=receipt.endsAt;
 const nextCtx={...v177Context(items,at,cfg),inventoryRevision:'later'};
 const previous=deps.mid.read(storage,nextCtx,identity,commit,deps.recipes,nextCtx.clock,deps.store);
 const next=remaining(nextCtx,previous,storage,true);
 assertProposal(next);
 const oldReceipt=next.slots.find(w=>w.startsAt===receipt.startsAt);
 assert.equal(oldReceipt.windowPhase,'PAST_FORECAST_ONLY');
 assert.equal(JSON.stringify(oldReceipt.energyForecast),JSON.stringify(receipt.energyForecast));
 assert.equal(next.slots[next.anchorIndex].energyForecast.instant.berry,0);
 const readBack=deps.mid.adopt(storage,nextCtx,next,identity,commit,deps.recipes,nextCtx.clock,deps.store);
 assert.equal(readBack.status,'ADOPTED',readBack.reason);
});

test('Maintenance 08: final F4/F5 candidates use the same extra food score as the original finalist',()=>{
 const box=[...A.slice(0,2),...v177Berries,...v177Skills.slice(0,2),...v177Tasty,
  ...v177Ingredients.slice(0,3),row('マスカーニャ',60,5,'Quiet',
   ['Berry Finding S','Helping Speed M','Helping Bonus','Inventory Up L','Sleep EXP Bonus'])];
 const stock={...flatStock,'おいしいシッポ':65,'ずっしりカボチャ':65};
 const toggled={extraFoodRerank:true};
 const f4=v177Context(box,PRE,{stock,source:v177Event({dish:2.5,skillTrigger:1.5})});
 f4.player.bag=1000;
 f4.openingPotExtra=200;
 const fullA=full(f4,true).result,fullB=full(f4,true,toggled).result;
 assert.equal(fullA.status,'PROVISIONAL',fullA.reason);
 assert.equal(fullB.status,'PROVISIONAL',fullB.reason);
 assert.equal(fullB.strategyComparison.selected,'baseline');
 const f4Original=fullB.strategyComparison.originalFinalist;
 assert.equal(f4Original.energyExpected,fullA.expectedEnergy);
 assert.equal(f4Original.repricedEnergy,fullB.expectedEnergy);
 assert.equal(mealCount(fullA),mealCount(fullB));
 assert(fullB.expectedEnergy>fullA.expectedEnergy);
 const f5=v177Context(box,MID,{f:'シアンの砂浜EX',types:['フェアリー','エスパー','みず'],stock});
 f5.player.bag=1000;
 const midA=remaining(f5,null,undefined,true),midB=remaining(f5,null,undefined,true,toggled);
 assert.equal(midA.status,'PROVISIONAL',midA.reason);
 assert.equal(midB.status,'PROVISIONAL',midB.reason);
 const {originalFinalist,strategyOriginalFinalist}=midB.strategyComparison;
 assert.equal(Math.round(originalFinalist.score*1000)/1000,midA.expectedRemainingEnergy);
 assert(strategyOriginalFinalist.score<originalFinalist.score);
 assert.equal(midB.strategyComparison.selected,'baseline');
 assert.equal(midB.expectedRemainingEnergy,Math.round(originalFinalist.repricedEnergy*1000)/1000);
 assert(midB.expectedRemainingEnergy>strategyOriginalFinalist.repricedEnergy);
 assert(midB.expectedRemainingEnergy>midA.expectedRemainingEnergy);
 assert.equal(mealCount(midA),3);
 assert.equal(mealCount(midB),3);
 assert.deepEqual([...midA.slots.slice(0,midA.anchorIndex)],[...midB.slots.slice(0,midB.anchorIndex)]);
});


test('Maintenance 14: legal F4 and F5 reference predictions retain the applied bonuses',()=>{
 const fixed={
  id:'pokesleep-tool:synthetic fixed event:'+W,start:W,end:'2026-12-14',
  sourceKey:'synthetic fixed event',
  upstreamRevision:'a'.repeat(40),eligibleFields:['ワカクサ本島'],
  verifiedTarget:{type:['grass']},verifiedEffects:{fixedBerries:['grass','fire',null],ingredient:1,dish:1.25}
 };
 const stock=flatStock,field='ワカクサ本島',types=['grass','fire','water'];
 const build=(at,source)=>v177Context(A,at,{f:field,source,types,stock});
 const withOmission={...fixed,verifiedEffects:{...fixed.verifiedEffects,berryBurst:1.4}};
 const withoutBonuses={...fixed,verifiedEffects:{fixedBerries:['grass','fire',null]}};
 for(const patch of [{upstreamRevision:' '},{sourceKey:'another event'}]){
  const invalid={...withOmission,...patch};
  assert.equal(full(build(PRE,invalid)).result.reason,'M1_EVENT_PROVENANCE_MISMATCH');
  assert.equal(remaining(build(MID,invalid)).reason,'M1_EVENT_PROVENANCE_MISMATCH');
 }
 const before=full(build(PRE,fixed)).result;
 const reference=full(build(PRE,withOmission)).result;
 const neutral=full(build(PRE,withoutBonuses)).result;
 for(const plan of [before,reference,neutral])assertProposal(plan);
 assert.deepEqual([...reference.favoriteTypes],types);
 assert.deepEqual([...reference.eventOmissions],['berryBurst']);
 assert(!before.eventOmissions);
 assert.equal(reference.expectedEnergy,before.expectedEnergy);
 assert.equal(JSON.stringify(reference.slots),JSON.stringify(before.slots));
 assert(reference.expectedEnergy>neutral.expectedEnergy);
 const adopted=remaining(build(MID,fixed));
 const during=remaining(build(MID,withOmission));
 const midNeutral=remaining(build(MID,withoutBonuses));
 for(const plan of [adopted,during,midNeutral])assertProposal(plan);
 assert.deepEqual([...during.eventOmissions],['berryBurst']);
 assert.equal(during.expectedRemainingEnergy,adopted.expectedRemainingEnergy);
 assert.equal(JSON.stringify(during.slots),JSON.stringify(adopted.slots));
 assert(during.expectedRemainingEnergy>midNeutral.expectedRemainingEnergy);
});

// Opt-in paired benchmark. Use a separate process per size and revision.
if(process.env.F13_SIZE)test('F13 paired benchmark',()=>{
 const large=process.env.F13_SIZE==='large';
 const items=large?[...cookingBox,...Array.from({length:5},()=>[...v177Berries,...v177Skills,...v177Ingredients]).flat()]:cookingBox;
 profiles(items);
 const settings={food:'salad',source:cookingBoost};
 for(let pass=0;pass<3;pass++)for(const phase of ['F4','F5']){
  global.gc?.();
  const start=performance.now();
  const run=phase==='F4'?full(v177Context(items,PRE,settings),true,{extraFoodRerank:true}):
   {result:remaining(v177Context(items,MID,settings),null,undefined,true,{extraFoodRerank:true})};
  const ms=Math.round(performance.now()-start),memory=process.memoryUsage();
  const r=run.result;
  assertProposal(r);
  const x=[...run.tried?.values()||[]].find(v=>v.energyExpected===r.expectedEnergy);
  const windows=r.slots.filter(w=>w.energyForecast);
  const sum=k=>windows.reduce((a,w)=>a+w.energyForecast.instant[k]+w.energyForecast.spread[k],0);
  console.log('F13',JSON.stringify({size:items.length,pass,phase,ms,heap:Math.round(memory.heapUsed/1048576),
   rss:Math.round(memory.rss/1048576),peak:Math.round(process.resourceUsage().maxRSS/1024),
   team:dayTeams(r)[0],healers:r.healerComparison,choice:r.selectedSecondary,
   total:r.expectedEnergy??r.expectedRemainingEnergy,reference:r.ingredientMagnetReferenceExpected,
   berry:x?.berryEnergyExpected??sum('berry'),meal:x?.mealsExpected??sum('meal'),
   direct:x?.directSkillEnergyExpected??sum('skill'),casts:x?.skillActivationsExpected,
   critical:x?.criticalEnergyExpected,rank:x?.chosenCandidateIndex,
   pot:r.slots.filter(w=>w.potChance!=null).map(w=>w.potChance),
   meals:mealCount(r),strategy:r.strategyComparison?.selected}));
 }
});

// Same legal party and meal schedule on each revision, without re-selection.
if(process.env.F13_FIXED)test('F13 fixed replay',()=>{
 const settings={food:'salad',source:cookingBoost};
 const ctx=v177Context(cookingBox,PRE,settings);
 const team=['p11','p2','p8','p4','p0'];
 const slots=ctx.clock.windows.map((w,i)=>({...w,team:i===0?[]:
  w.slot==='morning'?['p11','p2','p8','p1','p0']:team,recipeId:i===2?'salad_51':null}));
 const candidate={status:'PROVISIONAL',slotCount:29,weeklyEnergyCertified:false,writesSavedData:false,finalists:[{slots}]};
 const {tried}=full(ctx,false,{healerSearch:{plan:()=>candidate}},{manualNights:Array(7).fill([11,2,8,4,0])});
 const x=tried.get('p0|p1');
 assertProposal(x);
 const adjusted=deps.m1Lite.withEvent([...profiles(cookingBox).values()],deps.m1Lite.event(ctx,deps.master),deps.skillValues);
 const recovery=adjusted.profiles.slice(0,2).map(actor=>{
  const rate=actor.ratesByTeammateBonus[0];
  const proxy=deps.auto.assessHealer(actor,deps.skillValues).expectedDaily/24;
  const forHours=hours=>{
   const items=rate.berryItemsPerHelp+Object.values(rate.ingredientCountsPerHelp).reduce((a,b)=>a+b,0);
   const n=Math.min(hours*3600/(rate.helpSeconds*.45),actor.carryLimit/items);
   return oracle(n,rate.skillProbabilityPerEligibleHelp).mean*18/hours;
  };
  return {proxy,morning:forHours(4.5),noon:forHours(6)};
 });
 console.log('fixed',JSON.stringify({berry:x.berryEnergyExpected,meal:x.mealsExpected,
  critical:x.criticalEnergyExpected,skill:x.directSkillEnergyExpected,casts:x.skillActivationsExpected,
  total:x.energyExpected,magnet:x.ingredientMagnetReferenceExpected,pot:x.slots[2].potChance,recovery}));
});

const saturday='2026-12-12T18:00:00+09:00';
function f13Storage(items){
 const ids=items.map((_,i)=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const identity={status:'IDENTITIES_READY',ids,byId:new Map(ids.map((id,i)=>[id,i])),
  digests:ids.map((_,i)=>String(i).padStart(64,'0')),boxRaw:'synthetic-box',ledgerRevision:'synthetic-ledger'};
 const map=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],[deps.store.LEDGER,identity.ledgerRevision]]);
 return {identity,storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},commit:deps.snapshot.upstream.commit};
}
test('X01 F4 to F5 preserves one collection through repeated active adoptions',()=>{
 for(const boost of [1.8,1]){
  const items=[...soloHealers,v177Skills[0],v177Tasty[0],v177Ingredients[0],v177Ingredients[4]];
  const manualNights=Array.from({length:7},()=>[0,2,3,4,5]);
  const settings={food:'salad',source:boost===1?null:v177Event({skillTrigger:boost})};
  function at(time){
   const c=v177Context(items,time,settings);
   c.fields.camp=true;c.autoSleep=false;c.inventoryRevision=time;
   return c;
  }
  const {identity,storage,commit}=f13Storage(items);
  const c=at(PRE),proposal=full(c,true,{extraFoodRerank:true},{manualNights}).result;
  assertProposal(proposal);
  let prior=deps.store.adopt(storage,c,proposal,identity,commit,deps.recipes,c.clock,null);
  assert.equal(prior.status,'ADOPTED',prior.reason);
  const expected=oracle(22.128915115751248,.0813*boost).mean*10287;
  for(const time of [saturday,...['00:00','03:45','07:29','07:30'].map(t=>'2026-12-13T'+t+':00+09:00')]){
   const ctx=at(time);
   if(time.includes('00:00:00+09:00')){
    const direct=remaining(at('2026-12-13T03:45:00+09:00'),prior,storage,true,{manualNights,extraFoodRerank:true});
    assertProposal(direct);
    close(direct.slots[24].energyForecast.before.skill,expected/2);
    close(direct.slots[24].energyForecast.spread.skill,expected/2);
   }
   const plan=remaining(ctx,prior,storage,true,{manualNights,extraFoodRerank:true});
   assertProposal(plan);
   const w=plan.slots[24].energyForecast;
   assert(plan.slots[23].team.includes('p2'));
   assert.deepEqual([...plan.slots[24].team],['p0','p2','p3','p4','p5']);
   close(w.before.skill+w.spread.skill,expected);
   if(time.includes('03:45')){
    close(w.before.skill,expected/2);close(w.spread.skill,expected/2);
    if(boost===1.8)close(expected,18775.086293523);
   }
   if(time.includes('07:29')){
    close(w.spread.skill,expected/450);
    if(boost===1.8){
     // A pre-fix adoption at 03:45 can already have frozen too much by
     // 07:29. Never rewrite the elapsed evidence or save a negative rest.
     const key=deps.mid.key(ctx),saved=storage.getItem(key),legacy=JSON.parse(saved);
     legacy.slots[24].energyForecast.spread.skill=11698.318461;
     const raw=JSON.stringify(legacy);
     storage.setItem(key,raw);
     const priorLegacy=deps.mid.read(storage,ctx,identity,commit,deps.recipes,ctx.clock,deps.store);
     const blocked=remaining(ctx,priorLegacy,storage,true,{manualNights});
     assert.equal(blocked.reason,'F5_SKILL_HISTORY_CONFLICT');
     assert.equal(storage.getItem(key),raw);
     storage.setItem(key,saved);
    }
   }
   if(time.includes('07:30'))assert(plan.slots[25].energyForecast.spread.skill>0);
   for(let i=0;i<=plan.anchorIndex;i++){
    assert.deepEqual([...plan.slots[i].team],Array.from(prior.slots[i].teamIndices,n=>'p'+n));
    if(i<plan.anchorIndex)assert.equal(JSON.stringify(plan.slots[i].energyForecast),JSON.stringify(prior.slots[i].energyForecast));
   }
   const summary=deps.mid.energySummary(plan.slots);
   assert(summary.weekly);
   assert(Math.abs(Object.values(summary.remaining).reduce((a,b)=>a+b)-plan.expectedRemainingEnergy)<.001);
   const saved=deps.mid.adopt(storage,ctx,plan,identity,commit,deps.recipes,ctx.clock,deps.store);
   assert.equal(saved.status,'ADOPTED',saved.reason);
   prior=deps.mid.read(storage,ctx,identity,commit,deps.recipes,ctx.clock,deps.store);
   assert.equal(prior.status,'ADOPTED',prior.reason);
   assert.equal(JSON.stringify(deps.mid.energySummary(prior.slots)),JSON.stringify(summary));
   assert.equal(prior.plan.actualObservedCount,0);
  }
 }
});
test('X02 Bagon leaves before collection and cannot enable salad_29',()=>{
 const items=[...A.slice(0,2),row('タツベイ',50,1),v177Skills[0],v177Ingredients[1],v177Ingredients[3]];
 const stock=context(items).inventoryValues;
 for(const [key,count] of Object.entries({potato:13,egg:9,sausage:7,apple:6}))stock[deps.master.ingredients[key]]=count;
 for(const [f,types] of [[field,undefined],['ワカクサ本島EX',['psychic','grass','fighting']],['シアンの砂浜EX',['water','psychic','fighting']]])
 for(const extraFoodRerank of [false,true])for(const stay of [false,true]){
  const ctx=v177Context(items,saturday,{food:'salad',stock,f,types});
  const manualNights=Array.from({length:7},()=>[0,stay?2:1,3,4,5]);
  const plan=remaining(ctx,null,undefined,true,{manualNights,extraFoodRerank,
   prepPreference:{selectedRecipes:{salad:'salad_29'},targetCounts:{salad:1}}});
  assertProposal(plan);
  const evening=plan.slots[23],morning=plan.slots[25];
  assert(evening.team.includes('p2'));
  assert.equal(plan.slots[24].team.includes('p2'),stay);
  assert.equal(ctx.inventoryValues[deps.master.ingredients.potato],13);
  const target=w=>w.recipeId==='salad_29'?(w.foodChance??1)*(w.potChance??1):0;
  const goal=plan.slots.slice(23).reduce((sum,w)=>sum+target(w),0);
  close(plan.preferredMealsExpected,Math.min(1,goal));
  if(!stay)assert.equal(target(morning),0);
  if(f===field&&!extraFoodRerank){
   close(evening.energyForecast.spread.berry,stay?25069.380574668125:22273.76161470494);
   const r=profiles(items).get('p2').ratesByTeammateBonus[0];
   close(6*3600/(r.helpSeconds*.45)*r.ingredientCountsPerHelp.potato,3.147722043258168);
   assert.equal(target(morning),Number(stay));
   close(morning.energyForecast.instant.meal,stay?43302.4:0);
  }
 }
});

test('X01 initial partial sleep keeps one-stock, Burst, support and draw exposure after reload',()=>{
 const items=[...A.slice(0,2),v177Ingredients[3],v177Berries[4],teamSupportActors[1],v177Ingredients[0],row('サンドパン',50,7,'Careful',trigger)];
 const {identity,storage,commit}=f13Storage(items);
 const adjusted=profiles(items);
 assert.equal(adjusted.get('p2').skillSpecialty,'Ingredients');
 assert.equal(adjusted.get('p3').skillCode,'Berry Burst');
 const manualNights=Array(7).fill([2,3,4,5,6]);
 let prior=null,first=null;
 for(const t of ['01:00','03:45','07:29']){
  const at='2026-12-13T'+t+':00+09:00',ctx=v177Context(items,at);
  const draws=[];
  const plan=remaining(ctx,prior,storage,false,{manualNights,m1Lite:{...deps.m1Lite,
   forecastDraw:(p,stock,sv)=>{if(p.id==='p6')draws.push(stock.mean);return deps.m1Lite.forecastDraw(p,stock,sv);}}});
  assertProposal(plan);
  const sleep=plan.slots[24].energyForecast;
  const total=sleep.spread.skill+(sleep.knownBefore?.skill??0);
  const receipt=plan.slots[25].energyForecast.instant.berry;
  assert.equal(sleep.before,null);
  assert.equal(deps.mid.energySummary(plan.slots).weekly,null);
  assert(total>0&&receipt>0&&draws[0]>0);
  if(!first)first={total,receipt,draw:draws[0]};
  close(total,first.total);close(receipt,first.receipt);close(draws[0],first.draw);
  const saved=deps.mid.adopt(storage,ctx,plan,identity,commit,deps.recipes,ctx.clock,deps.store);
  assert.equal(saved.status,'ADOPTED',saved.reason);
  prior=deps.mid.read(storage,ctx,identity,commit,deps.recipes,ctx.clock,deps.store);
  assert.equal(prior.status,'ADOPTED');
 }
});

function r1Fixture(boost,night){
 const items=[...soloHealers,v177Skills[0],v177Tasty[0],v177Ingredients[0],v177Ingredients[4]];
 const manualNights=Array(7).fill([0,2,3,4,5]);
 const {identity,storage,commit}=f13Storage(items);
 const settings={food:'salad',source:boost===1?null:v177Event({skillTrigger:boost})};
 function at(t){
  const time=(night&&t<'12:00'?'2026-12-13T':'2026-12-12T')+t+':00+09:00';
  const c=v177Context(items,time,settings);
  c.inputBasis={box:'a'.repeat(64)};c.fields.camp=true;c.inventoryRevision=time;
  return c;
 }
 const key=deps.mid.key(at('12:00'));
 const read=c=>deps.mid.read(storage,c,identity,commit,deps.recipes,c.clock,deps.store);
 const propose=c=>remaining(c,storage.getItem(key)?read(c):null,storage,true,{manualNights,extraFoodRerank:true});
 function adopt(c,p=propose(c)){
  assertProposal(p);
  const saved=deps.mid.adopt(storage,c,p,identity,commit,deps.recipes,c.clock,deps.store);
  assert.equal(saved.status,'ADOPTED',saved.reason);
  assert.equal(read(c).plan.actualObservedCount,0);
  return saved.plan.slots[p.anchorIndex].energyForecast;
 }
 return {at,key,storage,read,propose,adopt,identity,commit};
}
test('X01-R1 cabdf697 partial day and sleep spreads: subtract, stop and recover',()=>{
 // Recorded from two actual cabdf697 adoptions. Pin only the faulty spread
 // so CI needs neither a git history nor a copy of the old engine.
 for(const [boost,night,total,legacy] of [
  [1.8,false,18775.086293522974,16603.711504551346],[1,false,14337.330696153229,11427.707538340494],
  [1.8,true,16405.590852874415,11698.318461314831],[1,true,11211.920522317037,7089.94616708494]]){
  const {at,key,storage,propose,adopt}=r1Fixture(boost,night);
  close(adopt(at(night?'01:00':'12:00')).spread.skill,total);
  const second=adopt(at(night?'03:45':'15:00'));
  const old=JSON.parse(storage.getItem(key)),i=old.anchorIndex;
  old.slots[i].energyForecast.spread.skill=legacy;
  const raw=JSON.stringify(old);
  storage.setItem(key,raw);
  const c=at(night?'03:46':'15:01'),safe=propose(c);
  assertProposal(safe);
  const e=safe.slots[i].energyForecast;
  close(e.knownBefore.skill,second.knownBefore.skill+legacy/(night?225:180));
  close(e.spread.skill,total-e.knownBefore.skill);
  if(!night&&boost===1.8)close(e.spread.skill,9295.300305069535);
  const late=at(night?'07:29':'17:59');
  for(const conditionRevision of ['c','resaved']){
   const stopped=propose({...late,conditionRevision});
   assert.equal(stopped.reason,'F5_SKILL_HISTORY_CONFLICT');
   assert.equal(storage.getItem(key),raw);
  }
  const after=at(night?'07:30':'18:00');
  adopt(after);
  assert.deepEqual(JSON.parse(storage.getItem(key)).slots[i].energyForecast,old.slots[i].energyForecast);
 }
});
test('X01-R1 revision, ambiguous origin and absolute energy tolerance',()=>{
 const {at,key,storage,propose,adopt}=r1Fixture(1.8,false);
 const total=adopt(at('12:00')).spread.skill;
 const c={...at('13:00'),conditionRevision:'resaved'};
 const one=adopt(c);
 close(one.knownBefore.skill,total/6);close(one.spread.skill,total*5/6);
 const next={...at('14:00'),conditionRevision:'resaved'};
 const two=adopt(next);
 close(two.knownBefore.skill,total/3);close(two.spread.skill,total*2/3);
 const raw=storage.getItem(key);
 for(const delta of [{fields:{...next.fields,camp:false}},{conditionRevision:'new',inputBasis:null},
  {conditionRevision:'new',inputBasis:{box:'b'.repeat(64)}}]){
  assert.equal(propose({...next,...delta}).reason,'F5_SKILL_HISTORY_UNVERIFIED');
  assert.equal(storage.getItem(key),raw);
 }
 const unknown=JSON.parse(raw);
 unknown.prepForecastFrom=unknown.anchorAt;
 storage.setItem(key,JSON.stringify(unknown));
 assert.equal(propose(next).reason,'F5_SKILL_HISTORY_UNVERIFIED');
 delete unknown.prepForecastFrom;
 storage.setItem(key,JSON.stringify(unknown));
 assert.equal(propose(next).reason,'F5_SKILL_HISTORY_UNVERIFIED');
 for(const diff of [5e-9,2e-8]){
  const prior=JSON.parse(raw);
  prior.slots[prior.anchorIndex].energyForecast.knownBefore.skill=total+diff;
  storage.setItem(key,JSON.stringify(prior));
  const p=propose(next);
  if(diff<1e-8){assertProposal(p);assert.equal(p.slots[p.anchorIndex].energyForecast.spread.skill,0);}
  else assert.equal(p.reason,'F5_SKILL_HISTORY_CONFLICT');
 }
 storage.setItem(key,raw);
 const last=adopt({...at('17:59'),conditionRevision:'resaved'});
 close(last.spread.skill,total/360);
 adopt(at('18:00'));
});
test('X01-R1 F4 preceding tap stays frozen outside the current day interval',()=>{
 const items=[...soloHealers,v177Skills[0],v177Tasty[0],v177Ingredients[0],v177Ingredients[4]];
 const manualNights=Array(7).fill([0,2,3,4,5]);
 const settings={food:'salad',source:v177Event({skillTrigger:1.8})};
 const {identity,storage,commit}=f13Storage(items);
 function at(time){
  const c=v177Context(items,time,settings);
  c.fields.camp=true;c.autoSleep=false;c.inventoryRevision=time;
  return c;
 }
 const c=at(PRE),proposal=full(c,true,{extraFoodRerank:true},{manualNights}).result;
 assertProposal(proposal);
 let prior=deps.store.adopt(storage,c,proposal,identity,commit,deps.recipes,c.clock,null);
 assert.equal(prior.status,'ADOPTED');
 const instant=prior.slots[22].energyForecast.instant.skill;
 assert(instant>0);
 let total;
 for(const t of ['13:00','14:00','17:59','18:00']){
  const ctx=at('2026-12-12T'+t+':00+09:00');
  const p=remaining(ctx,prior,storage,true,{manualNights,extraFoodRerank:true});
  assertProposal(p);
  const e=p.slots[22].energyForecast;
  if(total===undefined){
   close(e.before.skill,instant);total=e.spread.skill;assert(total>0);
  }
  close(e.before.skill+e.spread.skill,instant+total);
  if(t==='17:59')close(e.spread.skill,total/300);
  const saved=deps.mid.adopt(storage,ctx,p,identity,commit,deps.recipes,ctx.clock,deps.store);
  assert.equal(saved.status,'ADOPTED',saved.reason);
  prior=deps.mid.read(storage,ctx,identity,commit,deps.recipes,ctx.clock,deps.store);
  assert.equal(prior.status,'ADOPTED');
 }
});

test('X01-R3 invalid saved sleep forecast blocks until collection and survives as unknown history',()=>{
 const {at,storage,identity,commit}=r1Fixture(1,true);
 function live(t){
  const c=at(t),weekStart='2026-11-16';
  const time=c.inventorySavedAt.replace('2026-12-12','2026-11-21').replace('2026-12-13','2026-11-22');
  return {...c,weekStart,eventId:'manual:'+weekStart,clock:deps.weekClock.build(weekStart,time),
   inventorySavedAt:time,inventoryRevision:time};
 }
 const key=deps.mid.key(live('18:00')),manualNights=Array(7).fill([0,2,3,4,5]);
 const read=c=>deps.mid.read(storage,c,identity,commit,deps.recipes,c.clock,deps.store);
 const propose=c=>remaining(c,storage.getItem(key)?read(c):null,storage,true,{manualNights});
 const save=(c,p)=>deps.mid.adopt(storage,c,p,identity,commit,deps.recipes,c.clock,deps.store);
 for(const t of ['18:00','03:45']){
  const c=live(t),p=propose(c);
  assertProposal(p);assert.equal(save(c,p).status,'ADOPTED');
 }
 const good=storage.getItem(key),late=live('07:29'),next=live('07:30');
 const control=propose(late);
 assertProposal(control);
 const legacy=JSON.parse(good);
 for(const w of legacy.slots)delete w.energyForecast;
 storage.setItem(key,JSON.stringify(legacy));
 const old=propose(late);
 assertProposal(old);
 assert.equal(deps.mid.energySummary(old.slots).weekly,null);
 assert.equal(save(late,old).status,'ADOPTED');
 for(const from of ['invalid-origin','2026-11-22T03:44:00+09:00',null,false]){
  const plan=JSON.parse(good),w=plan.slots[24],e=w.energyForecast;
  e.before.skill=e.spread.skill=1188.190687731793;
  if(typeof from==='string')e.from=from;else w.energyForecast=from;
  const raw=JSON.stringify(plan),stock=JSON.stringify(late.inventoryValues);
  storage.setItem(key,raw);
  assert.equal(deps.mid.energySummary(read(late).slots).remaining,null);
  assert.equal(propose(late).reason,'F5_SKILL_HISTORY_UNVERIFIED');
  assert.equal(save(late,{...control,baseRaw:raw,expectedPartialRaw:raw}).reason,'F5_SKILL_HISTORY_UNVERIFIED');
  assert.equal(storage.getItem(key),raw);
  assert.equal(JSON.stringify(late.inventoryValues),stock);
  const p=propose(next);
  assertProposal(p);
  const change=(i,value)=>({...p,slots:p.slots.map((row,j)=>j===i?{...row,energyForecast:value}:row)});
  for(const bad of [change(24,{}),change(24,undefined),change(25,{from:'bad'}),
   change(26,{...p.slots[26].energyForecast,from:'2026-11-22T12:01:00+09:00'}),
   {...p,slots:p.slots.map(({energyForecast,...rest})=>rest)}]){
   assert.equal(save(next,bad).status,'BLOCKED');
   assert.equal(storage.getItem(key),raw);
  }
  assert.equal(save(next,p).status,'ADOPTED');
  const saved=read(next),summary=deps.mid.energySummary(saved.slots);
  assert.equal(saved.status,'ADOPTED');assert.equal(saved.plan.actualObservedCount,0);
  assert.equal(JSON.stringify(saved.slots[24].energyForecast),JSON.stringify(w.energyForecast));
  assert.equal(summary.weekly,null);assert(summary.remaining);
  assert(Math.abs(Object.values(summary.remaining).reduce((a,b)=>a+b)-p.expectedRemainingEnergy)<.001);
  assertProposal(propose(live('07:31')));
 }
});

// F13-02: reuse real planner fixtures and the stage 4 independent oracle.
const mewChoices=[
 ['Charge Strength S (Random)',.064,7],['Charge Energy S',.064,6],
 ['Energizing Cheer S',.0439,6],['Energy for Everyone S',.0337,6],
 ['Berry Burst',.0284,6],['Dream Shard Magnet S (Random)',null,8]
];
const mewRow=(i,overrides={})=>({...row('ミュウ',50,8,'Hardy',[]),
 mainSkill:d.mainSkills[mewChoices[i][0]],
 ing2:d.ingredients.oil,ing3:null,...overrides});
const adaptMew=items=>deps.roster.adapt({items,camp:false,fieldBonus:50,
 favoriteTypes:favorite,forIngredientRecommendations:true},deps);
test('F13-02 explicit selections, validity, unlock boundaries and F3 recommendations',()=>{
 const prep={module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../f3/f3-b-production-scenario-v1.js'),'utf8'),prep);
 const choices=mewChoices.map((_,i)=>mewRow(i));
 const rejected=['Charge Strength M','Ingredient Magnet S','Tasty Chance S','Cooking Power-Up S',
  'Extra Helpful S','Metronome','Versatile','Charge Strength S'].map(k=>d.mainSkills[k])
  .concat([null,{},1,'','不明']).map(mainSkill=>mewRow(0,{mainSkill}));
 const bad=[{ing1:null},{level:29,ing2:null},{level:59,ing3:'不正'},{level:60},
  {lv25:d.subskills['Helping Bonus']},{lv10:'不正'},{lv10:'きのみの数S',lv25:'きのみの数S'},
  {nature:'不正'},{mint:true},{mint:1},{ribbon:-1},{level:0},{skillLevel:9}]
  .map(o=>mewRow(4,o));
 const valid=[mewRow(0,{mainSkill:' エナジーチャージＳ（ランダム） ',level:29}),
  mewRow(5,{mainSkill:'ゆめのかけらゲットS（ランダム）',level:59}),
  mewRow(4,{level:60,ing3:d.ingredients.tail})];
 const items=[...choices,...valid,...rejected,...bad],before=JSON.stringify(items);
 const result=adaptMew(items);
 assert.deepEqual(Array.from(result.profiles,p=>p.id),Array.from({length:9},(_,i)=>'p'+i));
 assert.equal(result.profiles[6].ratesByTeammateBonus[0].ingredientCountsPerHelp.oil,undefined);
 assert(result.profiles[8].ratesByTeammateBonus[0].ingredientCountsPerHelp.tail>0);
 for(const [i,item] of choices.entries()){
  const f3=prep.module.exports.recommend({items:[...rejected,...bad,item],camp:false,targetIngredients:{egg:10}},deps);
  assert.deepEqual([...f3.byIngredient.egg],[rejected.length+bad.length]);
  assert.equal(result.profiles[i].healerRole,i===3?'TEAM_WIDE_HEALER':null);
 }
 assert.equal(JSON.stringify(items),before);
});
test('F13-02 per-choice caps, stock, event and EX, nature, bonus and camp',()=>{
 const sv=deps.skillValues;
 for(const [i,[code,p,max]] of mewChoices.entries()){
  for(const level of [1,max,8]){
   const item=mewRow(i,{skillLevel:level}),actor=adaptMew([item]).profiles[0];
   assert.equal(actor.skillCode,code);
   assert.equal(actor.skillSpecialty,'All');
   assert(actor.specialTeamMember);
   assert.equal(actor.selectedMainSkillLevel,Math.min(level,max));
   assert.equal(sv.maxLevel(code),max);
   assert.equal(actor.skillProbabilityPerEligibleHelp,p);
   assert.equal(actor.carryLimit,26);
   for(const [official,ex,mult,inc] of [[false,null,1,0],[true,null,1.5,1],
    [false,'ワカクサ本島EX',1.25,1],[true,'ワカクサ本島EX',1.5,2],[false,'シアンの砂浜EX',1,0]]){
    const source=official?{...v177Event({skillTrigger:1.5,skillLevel:1}),verifiedTarget:{specialty:'Skills'}}:null;
    const types=ex==='シアンの砂浜EX'?['fairy','water','flying']:['psychic','grass','fighting'];
    const ctx=v177Context([item],PRE,{source,f:ex||field,types:ex?types:null});
    const model=deps.m1Lite,event=model.event(ctx,deps.master);
    const adjusted=model.withEvent([actor],event,sv);
    assert.equal(adjusted.status,'ROSTER_READY',adjusted.reason);
    const a=adjusted.profiles[0],r=a.ratesByTeammateBonus[0];
    assert.equal(a.selectedMainSkillLevel,Math.min(level+inc,max));
    assert.equal(r.skillProbabilityPerEligibleHelp,p===null?null:p*mult);
    for(const n of [8,8.5,30]){
     const stock=sv.windowStock(a,r,n);
     if(p===null)assert.equal(stock,null);
     else assert(Math.abs(stock.mean-oracle(Math.min(n,26/2.2),p*mult).mean)<1e-12);
    }
   }
  }
 }
 const boosted=mewRow(3,{nature:d.natures.Careful,lv10:d.subskills['Skill Trigger M'],
  lv25:d.subskills['Skill Trigger S'],lv50:d.subskills['Helping Bonus']});
 const calc=(o={})=>deps.rates.evaluate({...boosted,...o},deps.snapshot,deps.traits,
  {teammateHelpingBonusCount:2,goodCamp:true});
 assert.equal(calc().mainSkillProbabilityPerEligibleHelp,.0622);
 assert.equal(calc({mint:true}).mainSkillProbabilityPerEligibleHelp,.0518);
 assert.equal(calc({level:24}).mainSkillProbabilityPerEligibleHelp,.0549);
 close(calc().referenceHelpSeconds,2900*.7667/1.2);
 const healer=adaptMew([mewRow(3),mewRow(3,{skillLevel:4})]).profiles;
 close(deps.auto.assessHealer(healer[0],sv).expectedDaily,86400/(2900*.902*.45)*.0337*18);
 assert(deps.auto.assessHealer(healer[0],sv).qualified);
 assert(!deps.auto.assessHealer(healer[1],sv).qualified);
});
const mewAllies=['ウツボット','キュウコン','ラッタ','リーフィア'].map(n=>row(n));
test('F13-02 Mew healer and filler respect the special limit in search and auto sleep',()=>{
 const items=[mewRow(3),A[0],mewRow(0),mewRow(5),...mewAllies];
 const p=profiles(items),sv=deps.skillValues;
 assert(!sv.legalSpecialTeam([p.get('p0'),p.get('p3')]));
 assert(!sv.legalSpecialTeam([p.get('p2'),p.get('p3')]));
 for(const primary of ['p0','p1']){
  const secondary=primary==='p0'?'p1':'p0';
  const policy=deps.healerPolicy.validate({profiles:[...p.values()],primaryHealerId:primary,
   secondaryHealerId:secondary,sleepScore:100,legalSpecialTeam:sv.legalSpecialTeam});
  assert(!policy.acceptsFillers(['p2','p4','p5']));
  assert.equal(policy.acceptsFillers(['p2','p4','p5','p6']),primary==='p1');
 }
 const plan=full(context(items),true).result;
 assertProposal(plan);
 assert([plan.selectedPrimary,plan.selectedSecondary].includes('p0'));
 for(const w of plan.slots){
  assert(w.team.filter(id=>p.get(id).specialTeamMember).length<=1);
  if(w.slot!=='sleep')assert.equal(w.team[4],plan.selectedPrimary);
  if(w.slot==='morning')assert.equal(w.team[3],plan.selectedSecondary);
 }
 assert.equal(remaining(context(items,MID)).reason,'F5_SPECIAL_TEAM_LIMIT');
 const mid=remaining(context(items,MID),null,undefined,true,{manualNights:Array(7).fill([2,4,5,6,7])});
 assertProposal(mid);
 for(const team of dayTeams(mid))assert(team.filter(id=>p.get(id)?.specialTeamMember).length<=1);
});
test('F13-02 real F4 replay and F5: one receipt, no shard/heal energy, no Sunday carry',()=>{
 for(const i of [0,4,1,2,5]){
  const items=[...A.slice(0,2),mewRow(i),...mewAllies];
  const p=profiles(items),start=performance.now();
  const {result,tried}=full(context(items));
  assertProposal(result);
  const mid=remaining(context(items,MID));
  assertProposal(mid);
  const random=Array.from({length:151},(_,k)=>Math.ceil((1606+4818*k/150)*1.5))
   .reduce((a,b)=>a+b,0)/151;
  const value=team=>i===0?random:i===4?30*p.get('p2').berryEnergyPerItem+
   5*team.reduce((s,id)=>s+(id==='p2'?0:p.get(id).berryEnergyPerItem),0):0;
  const expected=(hours,team)=>team.includes('p2')&&value(team)?
   oracle(Math.min(26/2.2,hours*3600/(2900*.902)),mewChoices[i][1]).mean*value(team):0;
  let total=0;
  for(let day=0;day<7;day++){
   const [am,noon,pm,sleep]=result.slots.slice(1+4*day,5+4*day);
   close(noon.energyForecast.instant.skill,expected(4.5/.45,am.team));
   close(pm.energyForecast.instant.skill,expected(6/.45,noon.team));
   total+=expected(4.5/.45,am.team)+expected(6/.45,noon.team);
   if(day<6){
    const night=expected(7.5+(pm.team.includes('p2')?6/.45:0),sleep.team);
    close(result.slots[5+4*day].energyForecast.instant.skill,night);
    total+=night;
   }
  }
  const replay=tried.get(result.selectedPrimary+'|'+result.selectedSecondary);
  assert.equal(replay.directSkillEnergyExpected,Math.round(total*1000)/1000);
  if(i===0||i===4)assert(total>0);
  const sleep=mid.slots[24],pm=mid.slots[23];
  close(sleep.energyForecast.spread.skill+pm.energyForecast.spread.skill,
   expected(7.5+(pm.team.includes('p2')?6/.45:0),sleep.team));
  for(const w of mid.slots.slice(-2))close(w.energyForecast.spread.skill,0);
  if(process.env.F13_MEW)console.log(i,random,p.get('p2').berryEnergyPerItem,total,
   replay.directSkillEnergyExpected,sleep.energyForecast.spread.skill,performance.now()-start);
 }
});
test('F13-02 F4 to F5 event stock survives partial sleep and adoption',()=>{
 const items=[...A.slice(0,2),mewRow(0,{skillLevel:6}),...mewAllies];
 const source={...v177Event({skillTrigger:1.5,skillLevel:1}),verifiedTarget:{specialty:'Skills'}};
 const at=t=>({...v177Context(items,t,{source}),autoSleep:false,inventoryRevision:t});
 const {identity,storage,commit}=f13Storage(items);
 const ctx=at(PRE),proposal=full(ctx,true,{},{manualNights:nights}).result;
 assertProposal(proposal);
 let prior=deps.store.adopt(storage,ctx,proposal,identity,commit,deps.recipes,ctx.clock,null);
 assert.equal(prior.status,'ADOPTED',prior.reason);
 const expected=oracle(26/2.2,.096).mean*(909471/151);
 for(const t of [saturday,'2026-12-13T03:45:00+09:00','2026-12-13T07:29:00+09:00']){
  const c=at(t),plan=remaining(c,prior,storage,true);
  assertProposal(plan);
  const w=plan.slots[24].energyForecast;
  assert(plan.slots[23].team.includes('p2'));
  close(w.before.skill+w.spread.skill,expected);
  if(t.includes('03:45'))close(w.before.skill,expected/2);
  for(let i=0;i<=plan.anchorIndex;i++){
   assert.deepEqual([...plan.slots[i].team],Array.from(prior.slots[i].teamIndices,n=>'p'+n));
   if(i<plan.anchorIndex)assert.equal(JSON.stringify(plan.slots[i].energyForecast),JSON.stringify(prior.slots[i].energyForecast));
  }
  assert.equal(deps.mid.adopt(storage,c,plan,identity,commit,deps.recipes,c.clock,deps.store).status,'ADOPTED');
  prior=deps.mid.read(storage,c,identity,commit,deps.recipes,c.clock,deps.store);
  assert.equal(prior.status,'ADOPTED');
 }
});
test('F13-02 both EX fields: Burst from the adjusted actor and four night allies',()=>{
 for(const [f,types,speed,triggerMultiplier] of [
  ['ワカクサ本島EX',['psychic','grass','fighting'],.9,1.25],
  ['シアンの砂浜EX',['fairy','water','flying'],1.35,1]]){
  const items=[...A.slice(0,2),mewRow(4,{skillLevel:5}),...mewAllies];
  const settings={f,types},p=profiles(items,false,types);
  const plan=full(v177Context(items,PRE,settings)).result;
  assertProposal(plan);
  assert(deps.mid.energySummary(plan.slots).weekly.skill>0);
  const mid=remaining(v177Context(items,MID,settings));
  assertProposal(mid);
  const pm=mid.slots[23],night=mid.slots[24];
  const hours=7.5+(pm.team.includes('p2')?6/.45:0);
  const casts=oracle(Math.min(26/2.2,hours*3600/(2900*.902*speed)),.0284*triggerMultiplier).mean;
  const allies=mewAllies.reduce((n,_,i)=>n+p.get('p'+(3+i)).berryEnergyPerItem,0);
  const burst=triggerMultiplier>1?30*262+5*allies:27*131+4*allies;
  close(night.energyForecast.spread.skill+pm.energyForecast.spread.skill,casts*burst);
 }
});

// Stage 5 cross-checks. Same order and box as the independent X01 report.
const x01Box=(n=5)=>[...Array.from({length:n},(_,i)=>({
 ...row('ミュウ',54+i,8,'Careful',['Skill Trigger M','Skill Trigger S','Inventory Up L','Inventory Up M','Inventory Up S']),
 mainSkill:d.mainSkills['Energy for Everyone S'],ing2:d.ingredients.soy,ing3:d.ingredients.tail})),
 row('サーナイト',35,5),row('ニンフィア',35,5),
 ...['ラッタ','リーフィア','キュウコン','ウツボット'].map(name=>row(name,43,3))];
test('Stage5 X01 original 11: F4, F5 auto and fixed nights',()=>{
 const items=x01Box(),p=profiles(items),weekly=full(context(items),true);
 let shortlist;
 const auto=remaining(context(items,MID,field,{autoSleep:true}),null,undefined,true,
  {auto:{...deps.auto,shortlistHealerPairs:(pairs,cap)=>{
   assert.equal(pairs.length,22);
   shortlist=deps.auto.shortlistHealerPairs(pairs,cap);
   return shortlist;
  }}});
 const manual=remaining(context(items,MID),null,undefined,true,{manualNights:Array(7).fill([5,7,8,9,10])});
 const plans=[weekly.result,auto,manual];
 close(q(['p5','p6'],p).expected,46.091944536);
 assert(shortlist.some(x=>x.key==='p5|p6'));
 for(const plan of plans){
  assertProposal(plan);
  assert.equal(plan.candidatePairsChecked,18);
  for(const w of plan.slots){
   assert(deps.skillValues.legalSpecialTeam(w.team.map(id=>p.get(id))));
   if(w.slot!=='sleep'&&w.team.length)assert.equal(w.team[4],plan.selectedPrimary);
   if(w.slot==='morning'&&w.team.length)assert.equal(w.team[3],plan.selectedSecondary);
  }
 }
 assert(weekly.tried.has('p5|p6'));
 assert.equal(weekly.tried.size,18);
});
test('Stage5 X01 box size and order, scarce legal fillers and impossible pairs',()=>{
 for(const items of [x01Box(4),x01Box(6).reverse()]){
  const weekly=full(context(items)).result;
  const mid=remaining(context(items,MID,field,{autoSleep:true}));
  for(const x of [weekly,mid]){
   assertProposal(x);
   assert.equal(x.candidatePairsChecked,18);
  }
 }
 const box=x01Box(1),sv=deps.skillValues;
 const crowded=[box[0],box[1],...Array.from({length:13},(_,i)=>mewRow(0,{level:40+i})),...box.slice(3)];
 const roster=[...profiles(crowded).values()];
 const policy=deps.healerPolicy.validate({profiles:roster,primaryHealerId:'p0',secondaryHealerId:'p1',
  sleepScore:100,legalSpecialTeam:sv.legalSpecialTeam});
 const result=deps.healerPolicy.candidateTeams(policy,'noon',policy.fillerIds);
 assert.equal(result.status,'CANDIDATES_READY');
 assert.deepEqual([...result.teams[0]],['p15','p16','p17','p18','p0']);
 const plan=full(context(crowded),true).result;
 assertProposal(plan);
 const short=crowded.slice(0,-1);
 const screen=deps.healerPolicy.daytimeScreen(roster.slice(0,-1),sv.legalSpecialTeam);
 assert(!screen(roster[0],roster[1]));
 assert(screen(roster[1],roster[0]));
 const only=full(context(short)).result;
 assertProposal(only);
 assert.equal(only.selectedPrimary,'p1');
 assert.equal(only.candidatePairsChecked,1);
 const impossible=crowded.slice(0,-2);
 assert.equal(full(context(impossible)).result.status,'BLOCKED');
 assert.equal(remaining(context(impossible,MID,field,{autoSleep:true})).status,'BLOCKED');
});
test('Stage5 X01 event solo shortlist excludes unfillable bonus counts before its cap',()=>{
 const items=[...x01Box().slice(0,5),row('サーナイト',50,6,'Careful',trigger),
  mewRow(0,{lv10:d.subskills['Helping Bonus']}),...mewAllies.slice(0,3)];
 const source=v177Event({skillTrigger:3});
 const c=v177Context(items,PRE,{source}),sv=deps.skillValues;
 const roster=deps.m1Lite.withEvent([...profiles(items).values()],deps.m1Lite.event(c,deps.master),sv).profiles;
 const screen=deps.healerPolicy.daytimeScreen(roster,sv.legalSpecialTeam);
 const options=deps.auto.soloHealerCandidates(roster,sv,screen);
 assert.deepEqual(Array.from(options,x=>x.key),['p5']);
 assert.deepEqual([...options[0].eligibleBonusCounts],[1]);
 const plan=full(c,true).result;
 assertProposal(plan);
 assert(plan.healerComparison.one&&plan.healerComparison.two);
 assert.equal(plan.selectedPrimary,'p5');
});
const x02Items=()=>[...A.slice(0,2),mewRow(0),...mewAllies,mewRow(5)];
const replaceTeam=(plan,index,team=['p2','p3','p4','p5','p7'])=>({...plan,
 slots:plan.slots.map((w,i)=>i===index?{...w,team}:w)});
function boundBox(items){
 const {identity,commit}=f13Storage(items);
 identity.rows=items;
 identity.boxRaw=JSON.stringify({version:1,items});
 const map=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],[deps.store.LEDGER,identity.ledgerRevision],
  ['inventory','retained'],['notification','retained'],[deps.store.SHARED_UNDO,'retained']]);
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const raw=()=>JSON.stringify([...map]);
 const save4=(c,p,old=null)=>deps.store.adopt(storage,c,p,identity,commit,deps.recipes,c.clock,old);
 const save5=(c,p)=>deps.mid.adopt(storage,c,p,identity,commit,deps.recipes,c.clock,deps.store,deps.master.ingredients);
 return {identity,storage,commit,raw,save4,save5};
}
test('Stage5 X02 F4 sleep 4 and F5 future 24, initial ACTIVE, no writes',()=>{
 const items=x02Items(),pre=context(items),c=context(items,MID);
 const b=boundBox(items),weekly=full(pre).result,mid=remaining(c);
 assertProposal(weekly);assertProposal(mid);
 const before=b.raw(),limit='ADOPTION_SPECIAL_TEAM_LIMIT';
 assert.equal(b.save4(pre,replaceTeam(weekly,4)).reason,limit);
 assert.equal(b.save4(pre,replaceTeam(weekly,2,['p2','p3','p4','p7',weekly.selectedPrimary])).reason,limit);
 assert.equal(b.save5(c,replaceTeam(mid,24)).reason,limit);
 const current=replaceTeam(mid,mid.anchorIndex,['p2','p3','p4','p7',mid.selectedPrimary]);
 assert.equal(b.save5(c,{...current,initial:false}).reason,limit);
 assert.equal(b.save5({...c,teamModel:null},mid).reason,'ADOPTION_TEAM_UNVERIFIED');
 assert.equal(b.raw(),before);
 const saved=b.save5(c,mid);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 const next=remaining(c,saved,b.storage);
 assertProposal(next);
 const prior=b.raw();
 assert.equal(b.save5(c,replaceTeam(next,24)).reason,limit);
 assert.equal(b.raw(),prior);
 assert.equal(b.save5(c,next).status,'ADOPTED');
});
test('Stage5 X02 carry, old past and inherited ACTIVE remain readable and adoptable',()=>{
 const items=x02Items(),pre=context(items),c=context(items,'2026-12-11T01:00:00+09:00');
 const b=boundBox(items),priorNight=[2,3,4,5,7];
 const weekly=full(pre,false,{},{previousWeekSleepIndices:priorNight}).result;
 assertProposal(weekly);
 const root=b.save4(pre,weekly);
 assert.equal(root.status,'ADOPTED',root.reason);
 const key=deps.store.key('plan',W,c.eventId),old=JSON.parse(b.storage.getItem(key));
 const ids=priorNight.map(i=>b.identity.ids[i]);
 assert.deepEqual(old.slots[0].teamIds,ids);
 for(const i of [4,16])old.slots[i].teamIds=ids;
 const raw=JSON.stringify(old);
 b.storage.setItem(key,raw);
 const prior=deps.store.readPlan(b.storage,c,b.identity,b.commit,deps.recipes,c.clock);
 assert(['ADOPTED','STALE_ADOPTED'].includes(prior.status));
 const next=remaining(c,prior,b.storage);
 assertProposal(next);assert.equal(next.anchorIndex,16);
 const before=b.raw();
 assert.equal(b.save5(c,replaceTeam(next,24)).reason,'ADOPTION_SPECIAL_TEAM_LIMIT');
 assert.equal(b.raw(),before);
 const saved=b.save5(c,next);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 for(const i of [0,4,16])assert.deepEqual([...saved.slots[i].teamIds],ids);
 assert.equal(b.storage.getItem(key),raw);
});
const shard=()=>mewRow(5,{level:60,ing3:d.ingredients.oil,lv10:d.subskills['Berry Finding S']});
const darkrai=()=>({...row('ダークライ',60,5),ing1:'とくせんリンゴ',ing2:null,ing3:null});
test('N06 six species, all 21 pairs and all Mew choices use species alone',()=>{
 const items=[mewRow(5),...['ライコウ','エンテイ','スイクン','ラティアス'].map(n=>row(n)),darkrai()];
 const ordinary={...fillers[0],nickname:'ミュウ'};
 const p=profiles([...items,ordinary,...items,...mewChoices.map((_,i)=>mewRow(i))]);
 const legal=deps.skillValues.legalSpecialTeam,normal=p.get('p6');
 assert(legal([normal]));
 for(let i=0;i<6;i++){
  const actor=p.get('p'+i);
  assert.equal(actor.speciesId,[151,243,244,245,380,491][i]);
  assert(legal([actor,normal]));
  for(let j=i;j<6;j++)assert(!legal([actor,normal,p.get('p'+(7+j))]),i+' / '+j);
 }
 for(let i=0;i<mewChoices.length;i++)assert(!legal([p.get('p'+(13+i)),p.get('p5')]));
 assert(!legal([p.get('p0'),p.get('p4'),p.get('p5')]));
 assert.equal(deps.roster.inspect([{...items[4],pokemon:'ラティオス'}],deps).size,0);
 // Policy-only fixture. The real adapter above still rejects Latios.
 const latias=p.get('p4'),latios={id:'future',speciesId:381,specialTeamMember:true};
 assert(legal([latios,normal,latias]));
 assert(!legal([latias,latios,p.get('p0')]));
 assert(!legal([latios,p.get('p5')]));
});
for(const [label,second] of [['Darkrai',darkrai()],['Mew',mewRow(5,{level:49})]]){
 test('N06 shard Mew + '+label+' automatic F4/F5 and bound adoption',()=>{
  const items=[...A.slice(0,2),shard(),...mewAllies,second];
  const b=boundBox(items),pre=context(items),mid=context(items,MID,field,{autoSleep:true});
  const weekly=full(pre).result,partial=remaining(mid);
  assertProposal(weekly);assertProposal(partial);
  const before=b.raw();
  for(const [plan,start,save,c] of [[weekly,1,b.save4,pre],[partial,partial.anchorIndex,b.save5,mid]]){
   const fresh=plan.slots.slice(start);
   assert.equal(fresh.length,29-start);
   for(const w of fresh){
    assert.equal(w.team.length,5);assert.equal(new Set(w.team).size,5);
    assert(w.team.every(id=>/^p[0-7]$/.test(id)));
    assert(!(w.team.includes('p2')&&w.team.includes('p7')),w.slot);
   }
   assert.equal(save(c,replaceTeam(plan,24)).reason,'ADOPTION_SPECIAL_TEAM_LIMIT');
   assert.equal(b.raw(),before);
  }
  assert.equal(b.save4(pre,weekly).status,'ADOPTED');
  assert.equal(b.storage.getItem('pokesleep-strategy-e7-box-v1'),b.identity.boxRaw);
  // Old auto nights may be reused only if still legal. Keep the original plan intact.
  const key=deps.store.key('plan',W,pre.eventId),old=JSON.parse(b.storage.getItem(key));
  old.slots[24].teamIds=[2,3,4,5,7].map(i=>b.identity.ids[i]);
  const raw=JSON.stringify(old);
  b.storage.setItem(key,raw);
  const prior=deps.store.readPlan(b.storage,mid,b.identity,b.commit,deps.recipes,mid.clock);
  const next=remaining(mid,prior,b.storage);
  assertProposal(next);
  const repaired=next.slots[24].team;
  assert.equal(new Set(repaired).size,5);
  assert(!(repaired.includes('p2')&&repaired.includes('p7')));
  assert.equal(b.save5(mid,next).status,'ADOPTED');
  assert.equal(b.storage.getItem(key),raw);
 });
}
test('N06 manual changes validate the resulting five, preserve other nights and allow repair',()=>{
 const items=x02Items();items[2]=mewRow(5,{level:49});
 const b=boundBox(items),pre=context(items,PRE,field,{autoSleep:false}),mid=context(items,MID);
 const bad=nights.with(5,[2,3,4,5,7]),swap=nights.with(5,[7,3,4,5,6]);
 assert.equal(full(pre,false,{},{manualNights:bad}).result.reason,'SPECIAL_TEAM_LIMIT');
 assert.equal(remaining(mid,null,b.storage,false,{manualNights:bad}).reason,'F5_SPECIAL_TEAM_LIMIT');
 const fixed=full(pre,false,{},{manualNights:swap}).result;
 assertProposal(fixed);
 assert.deepEqual([...fixed.slots[24].team],swap[5].map(i=>'p'+i));
 const next=remaining(mid,null,b.storage,false,{manualNights:swap.with(0,bad[5])});
 assertProposal(next);
 assert.deepEqual([...next.slots[24].team],swap[5].map(i=>'p'+i));
 assert.equal(b.save5(mid,next).status,'ADOPTED');
});

// Stage 7 uses the same real models as X01/X02. Keep the bound row IDs
// throughout so a filter that compacts the Box fails these comparisons.
function exclude(b,indices){
 const {identity:id}=b;
 id.excludedIndices=new Set(indices);
 id.boxRaw=JSON.stringify({version:1,items:id.rows,excludedIds:indices.map(i=>id.ids[i])});
 b.storage.setItem('pokesleep-strategy-e7-box-v1',id.boxRaw);
}
const mid7=(c,b,prior=null,options={})=>deps.mid.reference(c,prior,b.identity,
 {...deps,base:deps.baseCore,policy:deps.healerPolicy,storage:b.storage,
  initial:!prior,weeklyOptimization:true,manualNights:nights,...options});
test('Stage7 individual eligibility and top three after filtering',()=>{
 const bad=mewRow(0,{mainSkill:null});
 for(const item of [...mewChoices.map((_,i)=>mewRow(i)),row('フワライド',50,3),row('トゲキッス',50,3)]){
  assert.deepEqual([...deps.roster.inspect([item],deps).keys()],[0],item.pokemon);
 }
 assert.equal(deps.roster.inspect([bad],deps).size,0);
 assert.equal(deps.roster.inspect([bad],{...deps,traits:null}),null);
 const prep={module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../f3/f3-b-production-scenario-v1.js'),'utf8'),prep);
 const items=[bad,...Array(5).fill(mewRow(0))];
 for(const [indices,want] of [[[1,3],[2,4,5]],[[1,2,3,4],[5]],[[1,2,3,4,5],[]]]){
  const result=prep.module.exports.recommend({items,excludedIndices:new Set(indices),camp:false,targetIngredients:{egg:1}},deps);
  assert.deepEqual([...result.byIngredient.egg],want);
 }
});
test('Stage7 manual night retains all five rates, carry, X02 and initial F5',()=>{
 const b=boundBox(A),excludedIndices=new Set([2]);
 exclude(b,[2]);
 const pre=context(A,PRE,field,{autoSleep:false,excludedIndices}),c=context(A,MID);
 const weekly=full(pre,false,{},{manualNights:nights,previousWeekSleepIndices:nights[0]}).result;
 const mid=mid7(c,b);
 for(const plan of [weekly,mid]){
  assertProposal(plan);
  for(const w of plan.slots.filter(w=>w.team.length)){
   assert.equal(w.team.includes('p2'),w.slot==='sleep');
   if(w.slot==='sleep')assert.deepEqual([...w.team],nights[0].map(i=>'p'+i));
  }
 }
 const before=b.raw();
 assert.equal(b.save4(pre,weekly).reason,'ADOPTION_EXCLUDED_INDIVIDUAL');
 assert.equal(b.raw(),before);
 b.storage.setItem(deps.store.SLEEP_GLOBAL,JSON.stringify({version:1,kind:'GLOBAL_MANUAL_SLEEP_V126',
  revision:'signed',teams:nights.map(t=>t.map(i=>b.identity.ids[i]))}));
 const bad=replaceTeam(mid,mid.anchorIndex,['p2',...mid.slots[mid.anchorIndex].team.slice(1)]);
 const saved=b.raw();
 assert.equal(b.save5(c,bad).reason,'ADOPTION_EXCLUDED_INDIVIDUAL');
 assert.equal(b.raw(),saved);
 assert.equal(b.save5(c,mid).status,'ADOPTED');
 assert.equal(b.save4(pre,weekly).status,'ADOPTED');
});
test('Stage7 F5 reuses legal nights, replaces excluded nights and preserves ACTIVE',()=>{
 const b=boundBox(A),pre=context(A),c=context(A,MID,field,{autoSleep:true});
 const weekly=full(pre).result,root=b.save4(pre,weekly);
 assert.equal(root.status,'ADOPTED');
 let calls=0;
 const run=()=>mid7(c,b,root,{auto:{...deps.auto,selectNight(...args){calls++;return deps.auto.selectNight(...args);}}});
 const first=run();assertProposal(first);assert.equal(calls,0);
 const k=first.anchorIndex,active=weekly.slots[k].team;
 const future=weekly.slots.slice(k+1).filter(w=>w.slot==='sleep');
 const id=active.find(id=>Number(id.slice(1))>=2&&future.some(w=>w.team.includes(id)));
 assert(id);exclude(b,[Number(id.slice(1))]);
 const next=run();assertProposal(next);
 assert.equal(calls,future.filter(w=>w.team.includes(id)).length);
 assert.deepEqual([...next.slots[k].team],[...active]);
 assert(next.slots.slice(k+1).every(w=>!w.team.includes(id)));
 assert.equal(b.save5(c,next).status,'ADOPTED');
});
test('Stage7 X01 shortlist, automatic sleep, insufficient pool and recovery',()=>{
 const items=x01Box(),b=boundBox(items);
 for(const indices of [[4,5],[7],items.map((_,i)=>i),[]]){
  exclude(b,indices);
  const pre=context(items,PRE,field,{excludedIndices:b.identity.excludedIndices});
  const c=context(items,MID,field,{autoSleep:true});
  for(const plan of [full(pre).result,mid7(c,b)]){
   if(indices.includes(7)){assert.equal(plan.status,'BLOCKED');continue;}
   assertProposal(plan);
   assert(plan.slots.every(w=>w.team.every(id=>!indices.includes(Number(id.slice(1))))));
  }
 }
});

test('A09-I01 large Box retains manual nights, carry and inherited ACTIVE',()=>{
 const items=[...B,...Array.from({length:94},(_,i)=>({...A[2+i%5],nickname:'limit'+i}))];
 const b=boundBox(items),c=context(items,MID,field,{autoSleep:true});
 assert.equal(deps.baseCore.normalizeProfiles([...profiles(items).values()]).length,101);
 const reordered=[...items.slice(2),...items.slice(0,2)];
 const late=boundBox(reordered);
 for(const plan of [full(context(reordered)).result,mid7(context(reordered,MID),late)]){
  assertProposal(plan);
  assert.deepEqual(new Set([plan.selectedPrimary,plan.selectedSecondary]),new Set(['p99','p100']));
 }
 exclude(b,[2]);
 const pre=context(items,PRE,field,{autoSleep:false,excludedIndices:new Set([2])});
 const weekly=full(pre,false,{},{manualNights:nights,previousWeekSleepIndices:nights[0]}).result;
 const initial=mid7(context(items,MID),b);
 for(const proposal of [weekly,initial]){
  assertProposal(proposal);
  for(const slot of proposal.slots.filter(s=>s.team.length))
   assert.equal(slot.team.includes('p2'),slot.slot==='sleep');
 }
 b.storage.setItem(deps.store.SLEEP_GLOBAL,JSON.stringify({version:1,kind:'GLOBAL_MANUAL_SLEEP_V126',
  revision:'signed',teams:nights.map(t=>t.map(i=>b.identity.ids[i]))}));
 const root=b.save4(pre,weekly);
 assert.equal(root.status,'ADOPTED',root.reason);
 const active=weekly.slots[initial.anchorIndex].team.find(id=>Number(id.slice(1))>1);
 exclude(b,[Number(active.slice(1))]);
 const next=mid7(c,b,root);
 assertProposal(next);
 for(const [i,w] of next.slots.entries()){
  if(i<=next.anchorIndex)assert.deepEqual([...w.team],[...weekly.slots[i].team]);
  else assert(!w.team.includes(active));
 }
 assert.equal(b.save5(c,next).status,'ADOPTED');
});

test('A09-I01 incremental pair selection equals full recovery and production ranking',()=>{
 for(const cap of [18,20]){
  const all=[],bounded=[];
  for(let i=0;i<5000;i++){
   const pair={key:'p'+i+'|p'+(i+1),rough:i%29,priority:i%37,openSpecialSlot:i===17};
   all.push(pair);
   deps.auto.collectPair(bounded,pair,cap);
  }
  assert(bounded.length<cap*16);
  assert.deepEqual(deps.auto.shortlistHealerPairs(bounded,cap),
   deps.auto.shortlistHealerPairs(all,cap));
 }
});

test('18-L2: a lower Box estimate clamps only the active collection credit',()=>{
 for(const night of [false,true]){
  const {at,adopt,propose,storage,key}=r1Fixture(1,night);
  adopt(at(night?'01:00':'12:00'));
  const prior=adopt(at(night?'06:50':'17:30'));
  const c=at(night?'07:00':'17:40');
  c.privateBoxRows=c.privateBoxRows.map((row,i)=>i===2?{...row,skillLevel:1}:row);
  c.inputBasis={box:'b'.repeat(64)};
  c.boxUpdated=true;
  const e=adopt(c);
  assert(e.knownBefore.skill>prior.knownBefore.skill);
  close(e.spread.skill,0);
  const again={...c,inventoryRevision:'again',boxUpdated:false};
  close(adopt(again).spread.skill,0);
  const saved=JSON.parse(storage.getItem(key));
  close(saved.boxAdjustedCredit,e.knownBefore.skill);
  saved.slots[saved.anchorIndex].energyForecast.knownBefore.skill++;
  storage.setItem(key,JSON.stringify(saved));
  assert.equal(propose(again).reason,'F5_SKILL_HISTORY_CONFLICT');
 }
});

test('18-L4: validate saved interval credit before repricing even when the Box recovers',()=>{
 const {at,adopt,propose,storage,key}=r1Fixture(1,false);
 adopt(at('12:00'));
 adopt(at('17:30'));
 const low=at('17:40');
 low.privateBoxRows=low.privateBoxRows.map((r,i)=>i===2?{...r,skillLevel:1}:r);
 low.inputBasis={box:'b'.repeat(64)};
 low.boxUpdated=true;
 const e=adopt(low),raw=storage.getItem(key);
 close(e.spread.skill,0);
 const recovered={...at('17:45'),boxUpdated:true};
 assert(propose(recovered).slots[JSON.parse(raw).anchorIndex].energyForecast.spread.skill>0);
 for(const delta of [5e-9,2e-8,400]){
  const plan=JSON.parse(raw);
  plan.boxAdjustedCredit-=delta;
  const altered=JSON.stringify(plan);
  storage.setItem(key,altered);
  for(const ctx of [low,{...low,boxUpdated:false},recovered]){
   const result=propose(ctx);
   if(delta<1e-8)assertProposal(result);
   else assert.equal(result.reason,'F5_SKILL_HISTORY_CONFLICT');
   assert.equal(storage.getItem(key),altered);
  }
 }
 adopt({...at('18:00'),boxUpdated:true});
 assert(!Object.hasOwn(JSON.parse(storage.getItem(key)),'boxAdjustedCredit'));
});

test('18-L2: mobile skills, Box updates, saved displays and atomic adoption',
 {timeout:150000},()=>require('node:child_process').execFileSync('python3',
  [require('node:path').join(__dirname,'maintenance18-lite.py')],{timeout:140000}));

test('v196 regular quantities stay separate from boost, support and Heal Pulse',()=>{
 const source=v177Event({ingredient:1,berry:1,skillTrigger:1.5,skillLevel:1});
 for(const [i,actor] of teamSupportActors.entries()){
  const rows=[actor,...teamSupportAllies];
  const types=['water','fairy','electric'];
  const original=[...profiles(rows,false,types).values()];
  for(const exEffect of ['ingredient','berry']){
   const c=v177Context(rows,PRE,{f:'シアンの砂浜EX',source,types});
   c.savedBerrySetup.exEffect=exEffect;
   const event=deps.m1Lite.event(c,deps.master);
   const team=deps.m1Lite.withEvent(original,event,deps.skillValues).profiles;
   const got=deps.skillValues.teamHelpYield(team,[{actor:team[0],count:1}]);
   let berry=0;
   const food={};
   for(const [j,p] of original.entries()){
    const n=[11,12/5,j===0?0:2][i];
    const rate=p.ratesByTeammateBonus[0],regular=team[j].ratesByTeammateBonus[0];
    const unit=exEffect==='berry'&&types.includes(p.pokemonType)?
     Math.ceil(p.berryEnergyPerItem*1.2):p.berryEnergyPerItem;
    const qty=(p.skillSpecialty==='Berries'?2:1)+Number(j>0);
    assert.equal(regular.berryCountPerBerryHelp,qty+1);
    berry+=n*(qty+Number(i===2))*(1-rate.ingredientProbabilityPerHelp)*unit;
    for(const [key,x] of Object.entries(rate.ingredientCountsPerHelp)){
     const rolls=rate.ingredientRollsPerHelp[key];
     const bonus=exEffect==='ingredient'&&types.includes(p.pokemonType)&&p.skillSpecialty==='Ingredients'?1.5:1;
     close(regular.ingredientCountsPerHelp[key],x+bonus*rolls);
     food[key]=(food[key]||0)+n*(x+(i===2?bonus*rolls:0));
    }
   }
   close(got.berry,berry);
   for(const [key,x] of Object.entries(food))close(got.food[key]||0,x);
   if(i===0)close(Object.values(got.food).reduce((a,b)=>a+b,0),27.838066666667);
  }
 }
});

test('v196 F1 pocket before camp, targeted and global additions, EX and decimal boundaries',()=>{
 const subs=['Sleep EXP Bonus','Research EXP Bonus','Dream Shard Bonus','Inventory Up M','Inventory Up L'];
 const rows=['オーダイル','カメックス','ライチュウ'].map(n=>row(n,60,6,'Hardy',subs));
 rows.push({...row('カメックス',60),ribbon:500},row('オーダイル',60,6,'Hardy',subs));
 const types=['water','fairy','psychic'];
 for(const camp of [false,true]){
  const base=[...profiles(rows,camp,types).values()];
  // Two evolutions each. Last member also has S/M/L (+36) and 500 hours (+3).
  const limits=[29,27,31,66,29];
  for(const [j,p] of base.entries())assert.equal(p.carryLimit,Math.ceil(limits[j]*(camp?6:5)/5));
  for(const ex of [false,true])for(const [global,add,mul] of [[0,0,100],[2,0,100],[0,3,100],[0,0,150],[2,4,125],[0,23,112]]){
   const source={...v177Event({globalCarryLimitAdd:global,carryLimitAdd:add,carryLimitMul:mul/100}),
    verifiedTarget:{type:['water']}};
   const c=v177Context(rows,PRE,{f:ex?'シアンの砂浜EX':field,source,types:ex?types:null});
   c.fields.camp=camp;
   const event=deps.m1Lite.event(c,deps.master);
   const result=deps.m1Lite.withEvent(base,event,deps.skillValues);
   assert.equal(result.status,'ROSTER_READY',result.reason);
   for(const [j,p] of result.profiles.entries()){
    const water=j!==2;
    const total=limits[j]+global+(water?add+(ex?5:0):0);
    assert.equal(p.carryLimit,Math.ceil(total*(water?mul:100)*(camp?6:5)/500));
   }
  }
 }
});

test('v196 F4 and F5 split normal and full-pocket berries across the morning boundary',()=>{
 const rows=[...soloHealers,...fillers.slice(0,4)];
 rows[5]=row('ライチュウ',60,3,'Adamant',['Berry Finding S','Helping Speed M','Helping Speed S','Inventory Up L','Sleep EXP Bonus']);
 const base=profiles(rows),manualNights=Array.from({length:7},()=>[0,2,3,4,5]);
 for(const mul of [1,1.5]){
  const source={...v177Event({berry:1,carryLimitMul:mul}),verifiedTarget:{specialty:'Berries'}};
  for(const at of [PRE,'2026-12-07T07:30:00+09:00']){
   const c=context(rows,at,field,{autoSleep:false,eventId:source.id,fields:{field,source,camp:false,food:'curry'}});
   const plan=at===PRE?full(c,true,{}, {manualNights}).result:remaining(c,null,undefined,true,{manualNights});
   assertProposal(plan);
   const morning=plan.slots[1];
   assert(morning.team.includes('p5'));
   let normal=0,tail=0;
   for(const id of morning.team){
    const p=base.get(id),r=p.ratesByTeammateBonus[0],target=p.skillSpecialty==='Berries';
    const count=id==='p5'?3:r.berryCountPerBerryHelp;
    const berry=(count+Number(target))*(1-r.ingredientProbabilityPerHelp);
    const helps=4.5*3600/(.45*r.helpSeconds);
    const items=berry+Object.values(r.ingredientCountsPerHelp).reduce((a,b)=>a+b,0);
    const eligible=Math.min(helps,Math.ceil(p.carryLimit*(target?mul:1))/items);
    if(id==='p5')assert(eligible>0&&eligible<helps);
    normal+=eligible*berry*p.berryEnergyPerItem;
    tail+=(helps-eligible)*count*p.berryEnergyPerItem;
   }
   close(morning.energyForecast.spread.berry,tail+(at===PRE?0:normal));
  }
 }
});
