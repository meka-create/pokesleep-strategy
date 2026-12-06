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
function full(ctx){
 const tried=new Map();
 const result=deps.auto.propose(ctx,{weeklyOptimization:true},{...deps,itemRank:{rank:(input,dd)=>{
  const x=deps.itemRank.rank(input,dd);
  tried.set(input.primaryHealerId+'|'+input.secondaryHealerId,x);
  return x;
 }}});
 return {result,tried};
}
const nights=Array.from({length:7},()=>[2,3,4,5,6]);
function remaining(ctx,previous=null,storage={getItem:()=>null}){
 return deps.mid.reference(ctx,previous,{status:'IDENTITIES_READY'},
  {...deps,base:deps.baseCore,policy:deps.healerPolicy,storage,initial:previous===null,
   weeklyOptimization:true,manualNights:nights});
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
