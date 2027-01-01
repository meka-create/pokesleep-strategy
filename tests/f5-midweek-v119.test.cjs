'use strict';
const oracle=require('./f13-oracle.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const isolatedContext=require('./isolated-context.cjs');
const load=p=>{
 const env={module:{exports:{}},globalThis:{...require('./collection-host.cjs'),}};
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),
  isolatedContext(env),{filename:p,timeout:20000});
 return env.module.exports;
};
const clock=load('f4/f4-b-game-week-v1.js');
const core=load('f4/f4-chronological-core-v1.js');
const policy=load('f4/f4-c-healer-policy-v100.js');
const mid=load('f5/f5-midweek-v119.js');
const store=load('f4/f4-c-real-storage-v112.js');
const W='2026-11-16',ID='manual:'+W,COMMIT='a'.repeat(40);
const anchor='2026-11-18T13:35:00+09:00';
const now='2026-11-18T13:40:00+09:00';
const opaque=i=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000';
const byId=new Map(Array.from({length:7},(_,i)=>[opaque(i),i]));
const identity={status:'IDENTITIES_READY',ids:[...byId.keys()],byId,
 digests:Array.from({length:7},(_,i)=>String(i).padStart(64,'0')),
 boxRaw:'{"version":1,"items":[]}',ledgerRevision:'{"version":1}'};
const profiles=Array.from({length:7},(_,i)=>({
 id:'p'+i,source:'F1_B_PINNED_66_SPECIES',
 healerRole:i<2?'TEAM_WIDE_HEALER':null,helpingBonus:false,
 ratesByTeammateBonus:Array.from({length:5},(_,j)=>({
  status:'BASE_RATES_AVAILABLE',helpSeconds:3600,
  berryEnergyPerHelp:i<2?10+i*2:100-i*8,
  ingredientCountsPerHelp:{apple:i<2?0:1}
 }))
}));
const dict=Object.fromEntries(core.FOOD.map(c=>[c,'F5_NAME_'+c]));
const recipes=Array.from({length:81},(_,i)=>({
 id:'recipe_'+i,type:'curry',baseStrength:100+i,
 requirements:{apple:i%3+1}
}));
const deps={weekClock:clock,roster:{adapt:()=>({
 status:'READY',sourceCommit:COMMIT,profiles})},
 base:core,policy,master:{ingredients:dict},recipes,
 auto:{favorites:()=>['water','fairy','flying'],
 rankingScore:(r,p)=>({score:r.energyExpected*(p[0]==='p0'?0.95:1),recoveryProxyPoints:20}),
  assessHealer:()=>({qualified:true}),healerPairQuality:()=>({qualified:true})},
 skillValues:{...load('f1/f1-c-skill-values-v1.js'),skillValue:()=>({status:'BASE_VALUE_ONLY'})},
 snapshot:{upstream:{commit:COMMIT}},traits:{},legal:{},rates:{},store};
function make(){
 const raw=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],
  [store.LEDGER,identity.ledgerRevision]]);
 const storage={getItem:k=>raw.has(k)?raw.get(k):null,
  setItem:(k,v)=>raw.set(k,v),removeItem:k=>raw.delete(k),raw};
 const wk=clock.build(W,now);
 const ctx={status:'CONTEXT_READY',weekStart:W,eventId:ID,teamModel:deps,
  clock:wk,inventorySavedAt:anchor,
  inventoryRevision:'inv-new',conditionRevision:'cond-1',autoSleep:true,
  previousCarryRevision:null,
  fields:{field:'シアンの砂浜',food:'curry',camp:false,source:null},
  savedBerrySetup:{types:['water','fairy','flying']},
  player:{pot:57,bag:500,bonuses:{'シアンの砂浜':50}},
  privateBoxRows:Array.from({length:7},(_,i)=>({pokemon:'SECRET_TEST_'+i})),
  inventoryValues:Object.fromEntries(core.FOOD.map(f=>[dict[f],f==='apple'?25:0]))};
 const week=clock.build(W,'2026-11-15T12:00:00+09:00');
 const slots=week.windows.map((w,i)=>{
  const team=i===0?[]:w.slot==='sleep'?
   [2,3,4,5,6]:w.slot==='morning'?[2,3,4,1,0]:[2,3,4,5,0];
  return {day:w.day,slot:w.slot,source:w.source,
   startsAt:w.startsAt,endsAt:w.endsAt,
   teamIds:team.map(k=>identity.ids[k]),
   teamIndices:team,recipeId:w.slot==='sleep'?null:'recipe_1'};
 });
 const full={kind:'REAL_BOX_PLAN_V112',revision:'root-rev',previousWeekCarryUnknown:true,weekStart:W,
  eventId:ID,slots,collectionVersion:2,openingSeed:[0,0],expectedEnergy:0,
  primaryId:opaque(0),secondaryId:opaque(1),conditionRevision:'cond-1',inventoryRevision:'inv-old',
  sourceCommit:COMMIT,planningBasis:'[]'};
 const host=require('./collection-host.cjs');
 host.seedForecast(slots);
 full.collectionCheck=host.PokeCollection.planCheck(full);
 const rootRaw=JSON.stringify(full);
 storage.setItem(store.key('plan',W,ID),rootRaw);
 const previous={status:'STALE_ADOPTED',plan:full,slots,revision:rootRaw};
 return {storage,ctx,previous};
}
function sealRoot(f,plan=f.previous.plan){
 const c=require('./collection-host.cjs').PokeCollection;
 c.seal(plan.slots);
 plan.collectionCheck=c.planCheck(plan);
 const raw=JSON.stringify(plan);
 f.storage.setItem(store.key('plan',W,plan.eventId),raw);
 return raw;
}
const build=(f)=>mid.reference(f.ctx,f.previous,identity,{...deps,storage:f.storage});
test('F5: 29 windows use only the fresh stock snapshot, never turn prior forecast into observed history',()=>{
 const f=make(),writes=f.storage.raw.size;
 const p=build(f);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 assert.equal(f.storage.raw.size,writes,'preview is read-only');
 assert.equal(p.slots.length,29);
 assert.equal(p.pastEvidence,'UNOBSERVED_ADOPTED_FORECAST_ONLY');
 assert.equal(p.actualObservedCount,0);
 assert.equal(p.weeklyEnergyCertified,false);
 assert(p.anchorIndex>0&&p.anchorIndex<28);
 const timeline=clock.build(W,anchor);
 const active=p.slots[p.anchorIndex];
 assert.equal(active.windowPhase,'ACTIVE_REMAINDER');
 assert.equal(active.remainingHours,timeline.windows[p.anchorIndex].hours-
  timeline.windows[p.anchorIndex].elapsedHours);
 for(let i=0;i<p.anchorIndex;i++){
  assert.equal(p.slots[i].windowPhase,'PAST_FORECAST_ONLY');
  assert.equal(p.slots[i].recipeId,f.previous.slots[i].recipeId);
  assert.deepEqual([...p.slots[i].team],f.previous.slots[i].teamIndices.map(i=>'p'+i));
 }
 assert.deepEqual([...active.team],f.previous.slots[p.anchorIndex].teamIndices.map(i=>'p'+i));
 assert.equal(active.recipeId,f.previous.slots[p.anchorIndex].recipeId);
 for(let i=p.anchorIndex+1;i<29;i++){
  const w=p.slots[i];assert.equal(w.windowPhase,'FUTURE_FORECAST');
  if(w.slot==='morning'){
   assert.equal(w.team[3],p.selectedSecondary);
   assert.equal(w.team[4],p.selectedPrimary);
  }
  if(w.slot==='noon'||w.slot==='evening'){
   assert.equal(w.team[4],p.selectedPrimary);
   assert(!w.team.includes(p.selectedSecondary));
  }
 }
});
test('F5: adoption saves only stable IDs; restores, respects event owner and stock revisions',()=>{
 const f=make(),p=build(f);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 const first=mid.adopt(f.storage,f.ctx,p,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(first.status,'ADOPTED',first.reason);
 const saved=f.storage.getItem(mid.key(f.ctx));
 assert(saved);
 assert(!saved.includes('SECRET_TEST')&&!saved.includes('"nickname"'));
 assert(!saved.includes('"team":["p'));
 const other={...f.ctx,eventId:'manual:2026-11-23'};
 assert.equal(mid.read(f.storage,other,identity,COMMIT,recipes,f.ctx.clock,store).status,'EMPTY');
 assert.equal(first.slots.length,29);
 const changed={...f.ctx,inventoryRevision:'inv-newer'};
 const stale=mid.read(f.storage,changed,identity,COMMIT,recipes,changed.clock,store);
 assert.equal(stale.status,'STALE_ADOPTED');
 const replay={ctx:changed,storage:f.storage,previous:stale};
 replay.ctx={...changed,inventorySavedAt:'2026-11-18T13:38:00+09:00'};
 const next=build(replay);
 assert.equal(next.status,'PROVISIONAL',next.reason);
 for(let i=0;i<=next.anchorIndex;i++){
  assert.equal(next.slots[i].recipeId,stale.slots[i].recipeId);
  assert.deepEqual([...next.slots[i].team],[...stale.slots[i].teamIndices].map(i=>'p'+i));
 }
 assert.equal(mid.adopt(f.storage,replay.ctx,next,identity,COMMIT,recipes,
  replay.ctx.clock,store).status,'ADOPTED');
});
test('F5: stale review, tampered past or current slot, changed root, and stale stock fail without clobbering records',()=>{
 const f=make(),p=build(f),key=mid.key(f.ctx);
 const bad={...p,slots:p.slots.map((w,i)=>i===2?
  {...w,team:['p0','p2','p3','p4','p5']}:w)};
 assert.equal(mid.adopt(f.storage,f.ctx,bad,identity,COMMIT,recipes,
  f.ctx.clock,store).status,'BLOCKED');
 assert.equal(f.storage.getItem(key),null);
 const taken=mid.adopt(f.storage,f.ctx,p,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(taken.status,'ADOPTED',taken.reason);
 const current=f.storage.getItem(key);
 const oldReview=mid.adopt(f.storage,f.ctx,p,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(oldReview.reason,'F5_ADOPTION_CHANGED_SINCE_REVIEW');
 assert.equal(f.storage.getItem(key),current);
 const crossed={...f.ctx,inventorySavedAt:'2026-11-18T11:55:00+09:00',
  clock:clock.build(W,'2026-11-18T12:05:00+09:00')};
 assert.equal(build({...f,ctx:crossed}).reason,'F5_INVENTORY_WINDOW_CHANGED');
 const oldStock={...f.ctx,inventorySavedAt:'2026-11-18T10:00:00+09:00'};
 assert.equal(build({...f,ctx:oldStock}).reason,'FRESH_MIDWEEK_INVENTORY_REQUIRED');
 f.storage.setItem(store.key('plan',W,ID),JSON.stringify({
  ...JSON.parse(f.storage.getItem(store.key('plan',W,ID))),revision:'other-rev'}));
 assert.equal(mid.read(f.storage,f.ctx,identity,COMMIT,recipes,f.ctx.clock,store).status,'BLOCKED');
});
test('F5: an inventory saved exactly at lunch preserves the started slot and can be adopted',()=>{
 const f=make(),at='2026-11-18T12:00:00+09:00';
 f.ctx={...f.ctx,inventorySavedAt:at,clock:clock.build(W,'2026-11-18T12:02:00+09:00')};
 const p=build(f);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 const slot=p.slots[p.anchorIndex];
 assert.equal(slot.slot,'noon');
 assert.equal(slot.windowPhase,'ACTIVE_REMAINDER');
 assert.deepEqual([...slot.team],f.previous.slots[p.anchorIndex].teamIndices.map(i=>'p'+i));
 const taken=mid.adopt(f.storage,f.ctx,p,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(taken.status,'ADOPTED',taken.reason);
 assert.equal(taken.plan.previousWeekCarryUnknown,true);
 const old=JSON.parse(taken.revision);
 old.slots[p.anchorIndex].windowPhase='FUTURE_FORECAST';
 f.storage.setItem(mid.key(f.ctx),JSON.stringify(old));
 assert.equal(mid.read(f.storage,f.ctx,identity,COMMIT,recipes,f.ctx.clock,store).status,'BLOCKED');
});
test('F5: a review left open across the noon switch or freshness limit cannot rewrite history',()=>{
 const f=make();
 f.ctx={...f.ctx,inventorySavedAt:'2026-11-18T11:55:00+09:00',
  clock:clock.build(W,'2026-11-18T11:56:00+09:00')};
 const p=build(f);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 for(const [stamp,reason] of [['12:00','F5_INVENTORY_WINDOW_CHANGED'],['12:26','FRESH_MIDWEEK_INVENTORY_REQUIRED']]){
  const ctx={...f.ctx,clock:clock.build(W,'2026-11-18T'+stamp+':00+09:00')};
  assert.equal(mid.adopt(f.storage,ctx,p,identity,COMMIT,recipes,ctx.clock,store).reason,reason);
  assert.equal(f.storage.getItem(mid.key(ctx)),null);
 }
});
test('F5: preview load, SW cache and event deletion include the exact-owner partial record',()=>{
 const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
 const html=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const ui=read('app/e7-f4c-integrated-v112.js');
 const sw=read('e7-sw-v50.js');
 const del=read('app/e7-event-delete-v71.js');
 assert(html.includes('../f5/f5-midweek-v119.js'));
 const worker=read('app/e7-proposal-worker.js');
 assert(ui.includes("new Worker('e7-proposal-worker.js')")&&sw.includes("'e7-proposal-worker.js'"));
 assert(worker.includes("'../f4/f4-c-auto-v112.js'")&&worker.includes("'../f5/f5-midweek-v119.js'"));
 assert(worker.includes('PokeF5MidweekV119.reference(')&&worker.includes('auto.propose('));
 assert(ui.includes('mid.adopt(')&&ui.includes('mid.read('));
 assert.doesNotMatch(worker,/localStorage|\.adopt\(/);
 assert(ui.includes('PAST_FORECAST_ONLY'));
 assert(sw.includes('../f5/f5-midweek-v119.js'));
 assert(del.includes("F5+week+':'+encoded"));
 // Backup preflight uses the same timeline validator and catalogue as F5.
 const shell=read('index.html');
 for(const script of ['f4-collection-v197','e7-recipes-v122','f5-midweek-v119'])
  assert(shell.indexOf(script)>0&&shell.indexOf(script)<shell.indexOf('e7-settings-v56.js'));
});
test('F5 v127: insufficient skill-level healers block future plan while past adoption remains untouched',()=>{
 const f=make(),initial=f.storage.getItem(store.key('plan',W,ID));
 const ref=mid.reference(f.ctx,f.previous,identity,{...deps,storage:f.storage,
  auto:{...deps.auto,assessHealer:p=>({qualified:p.id==='p0'})}});
 assert.equal(ref.status,'BLOCKED');
 assert.equal(ref.reason,'F5_TWO_QUALIFIED_HEALERS_REQUIRED');
 assert.equal(f.storage.getItem(store.key('plan',W,ID)),initial);
 assert.equal(f.storage.getItem(mid.key(f.ctx)),null);
});

test('M1 F5: uses the same Lv70 and baseline great-success distribution while preserving past',()=>{
 const f=make(),legacy=build(f);
 assert.equal(legacy.status,'PROVISIONAL',legacy.reason);
 const scorer=load('f4/f4-m1-lite-energy-v128.js');
 const kernel=load('f4/f4-c-cooking-skills-v102.js');
 const d={...deps,storage:f.storage,m1Lite:scorer,cookingSkills:kernel,
  recipes:deps.recipes.map(x=>({...x,strength70:Math.round(x.baseStrength*3.58)}))};
 const modern=mid.reference(f.ctx,f.previous,identity,d);
 assert.equal(modern.status,'PROVISIONAL',modern.reason);
 assert.equal(modern.m1Reference,true);
 assert.equal(modern.eventDishMultiplier,1);
 assert(modern.expectedRemainingEnergy>legacy.expectedRemainingEnergy,
  'Lv70 plus standard great success increases the remaining-week energy estimate');
 assert.equal(modern.slots.length,29);
 for(let i=0;i<modern.anchorIndex;i++){
  assert.equal(modern.slots[i].recipeId,legacy.slots[i].recipeId);
  assert.deepEqual([...modern.slots[i].team],[...legacy.slots[i].team]);
  assert.equal(modern.slots[i].windowPhase,'PAST_FORECAST_ONLY');
 }
});
test('M1 F5: unsupported official event is not silently evaluated as neutral',()=>{
 const f=make();
 const id='pokesleep-tool:synthetic event:2026-11-16';
 const source={id,start:f.ctx.weekStart,upstreamRevision:'a'.repeat(40),
  verifiedEffects:{extraIng:'nuts'},verifiedTarget:{},unknownEffects:false};
 const scorer=load('f4/f4-m1-lite-energy-v128.js');
 const kernel=load('f4/f4-c-cooking-skills-v102.js');
 const c={...f.ctx,eventId:id,fields:{...f.ctx.fields,source}};
 // The event must own the original adopted plan before the event-bonus
 // model gate is reached. Avoid testing a missing owner instead.
 const original=JSON.parse(f.storage.getItem(store.key('plan',W,ID)));
 original.eventId=id;
 f.storage.setItem(store.key('plan',W,id),JSON.stringify(original));
 const result=mid.reference(c,f.previous,identity,{
  ...deps,storage:f.storage,m1Lite:scorer,cookingSkills:kernel,
  recipes:deps.recipes.map(x=>({...x,strength70:Math.round(x.baseStrength*3.58)}))});
 assert.equal(result.status,'BLOCKED');
 assert.equal(result.reason,'M1_EVENT_EFFECT_UNMODELED');
});

test('M3 v132: v198 prep-only change permits F5 adoption without rewriting original history',()=>{
 const f=make();
 f.ctx={...f.ctx,prepPreferenceRevision:'saved-prep-1'};
 const draft=build(f);
 assert.equal(draft.status,'PROVISIONAL',draft.reason);
 const rootBefore=f.storage.getItem(store.key('plan',W,ID));
 const contextChanged={...f.ctx,prepPreferenceRevision:'saved-prep-2'};
 const old=f.storage.getItem(mid.key(f.ctx));
 const allowed=mid.adopt(f.storage,contextChanged,draft,identity,COMMIT,
  recipes,contextChanged.clock,store);
 assert.equal(allowed.status,'ADOPTED',allowed.reason);
 assert.notEqual(f.storage.getItem(mid.key(f.ctx)),old);
 assert.equal(f.storage.getItem(store.key('plan',W,ID)),rootBefore);
});

test('M4 v133 F5: 3 stored prep categories with single curry week remain re-plannable',()=>{
 const f=make();
 const all={categories:['curry','salad','dessert'],
  selectedRecipes:{curry:'recipe_1',salad:'unrelated_salad',dessert:'unrelated_dessert'},
  targetCounts:{curry:2,salad:2,dessert:2},food:'curry'};
 const projected={selectedRecipes:{curry:'recipe_1'},targetCounts:{curry:2}};
 const result=mid.reference(f.ctx,f.previous,identity,{...deps,
  storage:f.storage,prepPreference:projected});
 assert.equal(result.status,'PROVISIONAL',result.reason);
 assert.equal(result.slots.length,29);
 assert.equal(result.pastEvidence,'UNOBSERVED_ADOPTED_FORECAST_ONLY');
 assert.equal(f.storage.getItem(mid.key(f.ctx)),null,'F5 preview must not auto-save');
 const unfiltered=mid.reference(f.ctx,f.previous,identity,{...deps,
  storage:f.storage,prepPreference:{
   selectedRecipes:all.selectedRecipes,targetCounts:all.targetCounts}});
 assert.deepEqual(unfiltered.slots,result.slots);
 assert.equal(unfiltered.expectedRemainingEnergy,result.expectedRemainingEnergy);
 assert.deepEqual(build(f).slots,result.slots);
});

test('v159: full ledger preserves the weekly forecast; remaining breakdown matches ranking energy',()=>{
 const f=make(),p=build(f);assert.equal(p.status,'PROVISIONAL',p.reason);
 const s=mid.energySummary(p.slots);assert(s.weekly);assert(s.remaining);
 assert(Math.abs(Object.values(s.remaining).reduce((a,b)=>a+b,0)-p.expectedRemainingEnergy)<0.001);
});
test('v159: elapsed predictions survive consecutive replans without double counting',()=>{
 const f=make(),zero={berry:0,meal:0,skill:0};
 const row=f.previous.slots[10].energyForecast;
 row.instant.meal=100;
 row.spread.berry=60;
 row.taps[0][1]=row.taps[1][1]=30;
 f.previous.plan.expectedEnergy=160;
 f.previous.revision=sealRoot(f);
 const p=build(f);assert.equal(p.status,'PROVISIONAL',p.reason);
 const ix=p.anchorIndex,a=p.slots[ix],before=a.energyForecast.before;
 assert.equal(before.meal,100);assert.equal(before.skill,0);
 const prior=f.previous.slots[ix],fraction=(Date.parse(p.anchorAt)-Date.parse(prior.startsAt))/
  (Date.parse(prior.endsAt)-Date.parse(prior.startsAt));
 assert(Math.abs(before.berry-(60*fraction))<1e-8);
 const summary=mid.energySummary(p.slots);assert(summary.weekly&&summary.remaining);
 const past=p.slots.slice(0,ix).map(w=>JSON.stringify(w.energyForecast));
 const saved=mid.adopt(f.storage,f.ctx,p,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 assert.equal(JSON.stringify(mid.energySummary(saved.slots)),JSON.stringify(summary));
 f.previous=saved;f.ctx={...f.ctx,inventorySavedAt:'2026-11-18T13:38:00+09:00'};
 const next=build(f);assert.equal(next.status,'PROVISIONAL',next.reason);
 assert.deepEqual(Array.from(next.slots.slice(0,ix),w=>JSON.stringify(w.energyForecast)),Array.from(past));
 const updated=next.slots[ix].energyForecast.before;
 const dt=(Date.parse(next.anchorAt)-Date.parse(p.anchorAt))/(Date.parse(a.endsAt)-Date.parse(p.anchorAt));
 assert(Math.abs(updated.berry-(before.berry+a.energyForecast.spread.berry*dt))<1e-8);
 assert.equal(updated.meal,before.meal);
 assert(Math.abs(updated.skill-(before.skill+a.energyForecast.spread.skill*dt))<1e-8);
 const wrong={...next,slots:next.slots.map((w,i)=>i===1?{...w,energyForecast:{...w.energyForecast,instant:{berry:999,meal:0,skill:0}}}:w)};
 assert.equal(mid.adopt(f.storage,f.ctx,wrong,identity,COMMIT,recipes,f.ctx.clock,store).status,'BLOCKED');
 assert.equal(mid.adopt(f.storage,f.ctx,next,identity,COMMIT,recipes,f.ctx.clock,store).status,'ADOPTED');
});

test('M5: F5 counts Burst in skill energy and retains the previously adopted elapsed forecast',()=>{
 const f=make();
 const values=load('f1/f1-c-skill-values-v1.js');
 function run(chance){
  const adjusted=profiles.map((p,i)=>({...p,berryEnergyPerItem:100+i*10,
   skillCode:i===2?'Berry Burst':null,selectedMainSkillLevel:i===2?6:null,
   skillSpecialty:i===2?'Skills':null,
   ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,
    skillProbabilityPerEligibleHelp:i===2?chance:0}))}));
  const d={...deps,storage:f.storage,skillValues:values,
   roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:adjusted})},
   m1Lite:load('f4/f4-m1-lite-energy-v128.js'),cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
   recipes:recipes.map(r=>({...r,strength70:r.baseStrength+Math.round(r.baseStrength*2.58)}))};
  const result=mid.reference(f.ctx,f.previous,identity,d);
  assert.equal(result.status,'PROVISIONAL',result.reason);
  return result;
 }
 const historical=f.previous.slots[1].energyForecast;
 historical.instant.meal=200;
 f.previous.plan.expectedEnergy=200;
 f.previous.revision=sealRoot(f);
 const zero=run(0),burst=run(.10);
 assert.equal(zero.slots[zero.anchorIndex].energyForecast.spread.skill,0);
 const active=burst.slots[burst.anchorIndex];
 assert.equal(active.slot,'noon');
 // From 13:35 to 18:00, 1 help/h at zero energy, then the model's .45 multiplier.
 // Actor berry 120, allies 130 + 140 + 150 + 100.
 const activeExpected=(oracle((17/12)/.45,.10).mean+oracle(3/.45,.10).mean)*(30*120+5*520);
 assert(Math.abs(active.energyForecast.spread.skill-activeExpected)<1e-6);
 assert.deepEqual(JSON.parse(JSON.stringify(burst.slots[1].energyForecast)),JSON.parse(JSON.stringify(historical)));
 assert(burst.expectedRemainingEnergy>zero.expectedRemainingEnergy);
 const forecast=mid.energySummary(burst.slots);
 assert(forecast.remaining.skill>0);
 assert(Math.abs(Object.values(forecast.remaining).reduce((sum,n)=>sum+n,0)-
  burst.expectedRemainingEnergy)<.001);
});

test('M5 v165: first midweek adoption leaves history empty and remains the anchor for a later replan',()=>{
 const f=make(),rootKey=store.key('plan',W,ID);
 f.storage.removeItem(rootKey);
 const d={...deps,storage:f.storage,initial:true,
  auto:{...deps.auto,selectNight:()=>[2,3,4,5,6]}};
 const draft=mid.reference(f.ctx,null,identity,d);
 assert.equal(draft.status,'PROVISIONAL',draft.reason);
 const a=draft.anchorIndex;
 assert.equal(draft.slots[a].remainingHours,4+25/60);
 assert.equal(draft.slots[a].recipeId,null);
 assert(draft.slots.slice(0,a).every(w=>w.team.length===0&&
  w.recipeId===null&&!w.energyForecast));
 assert.equal(mid.energySummary(draft.slots).weekly,null);
 const adopted=mid.adopt(f.storage,f.ctx,draft,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 assert.equal(f.storage.getItem(rootKey),null);
 assert.equal(adopted.plan.firstAnchorIndex,a);
 assert.equal(mid.displayEnergy(draft).period,'作戦期間');
 assert.deepEqual(mid.displayEnergy(draft),mid.displayEnergy(adopted.plan));
 assert.equal(mid.reference(f.ctx,null,identity,d).reason,'F5_EXISTING_ADOPTION_REQUIRED');
 const later={...f.ctx,inventorySavedAt:now,inventoryRevision:'later-same-window'};
 const sameWindow=mid.reference(later,adopted,identity,{...d,initial:false});
 assert.equal(sameWindow.status,'PROVISIONAL',sameWindow.reason);
 const elapsed=sameWindow.slots[a].energyForecast;
 assert.equal(elapsed.before,null);
 assert(Math.abs(elapsed.knownBefore.berry-draft.slots[a].energyForecast.spread.berry/53)<1e-9);
 const sameSaved=mid.adopt(f.storage,later,sameWindow,identity,COMMIT,recipes,later.clock,store);
 assert.equal(sameSaved.status,'ADOPTED',sameSaved.reason);
 const next={...f.ctx,clock:clock.build(W,'2026-11-19T08:01:00+09:00'),
  inventorySavedAt:'2026-11-19T08:00:00+09:00',inventoryRevision:'next'};
 const replan=mid.reference(next,sameSaved,identity,{...d,initial:false});
 assert.equal(replan.status,'PROVISIONAL',replan.reason);
 assert.equal(JSON.stringify(replan.slots[a].energyForecast),JSON.stringify(sameWindow.slots[a].energyForecast));
 const saved=mid.adopt(f.storage,next,replan,identity,COMMIT,recipes,next.clock,store);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 assert.equal(saved.plan.firstAnchorIndex,a);
 const display=mid.displayEnergy(saved.plan);
 assert.equal(display.period,'作戦期間');
 assert.deepEqual(mid.displayEnergy(replan),display);
 const remaining=mid.energySummary(saved.plan.slots,saved.plan).remaining;
 const gap=structuredClone(saved.plan);
 delete gap.slots[a+1].energyForecast;
 assert.equal(mid.displayEnergy(gap).period,'残期間');
 assert.deepEqual(mid.displayEnergy(gap).values,remaining);
 delete gap.slots[28].energyForecast;
 assert.equal(mid.displayEnergy(gap).values,null);
 const broken=structuredClone(saved.plan);
 broken.slots[a+1].energyForecast.before=null;
 broken.slots[a+1].energyForecast.knownBefore={berry:1,skill:0,meal:0};
 require('./collection-host.cjs').PokeCollection.seal(broken.slots.slice(a));
 assert.equal(mid.displayEnergy(broken).period,'残期間');
 const badTime=structuredClone(saved.plan);
 badTime.inventorySavedAt=now;
 assert.equal(mid.displayEnergy(badTime).values,null);
 const legacy=structuredClone(saved.plan);
 delete legacy.firstAnchorIndex;
 assert.equal(mid.displayEnergy(legacy).period,'残期間');
 assert.equal(mid.energySummary(saved.slots).weekly,null);
});

test('M5 v165: first midweek snapshot at the exact lunch boundary may plan that meal',()=>{
 const f=make();
 f.storage.removeItem(store.key('plan',W,ID));
 const instant='2026-11-21T12:00:00+09:00';
 const at={...f.ctx,clock:clock.build(W,instant),inventorySavedAt:instant,autoSleep:false};
 const d={...deps,storage:f.storage,initial:true,manualNights:Array(7).fill([2,3,4,5,6])};
 const result=mid.reference(at,null,identity,d);
 assert.equal(result.status,'PROVISIONAL',result.reason);
 const meal=result.slots[result.anchorIndex];
 assert.equal(meal.slot,'noon');
 assert.equal(meal.remainingHours,6);
 assert(meal.recipeId);
 assert.equal(mid.reference({...at,clock:clock.build(W,'2026-11-23T04:00:00+09:00')},
  null,identity,d).status,'BLOCKED');
});

function breakfastFixture(){
 const f=make();
 f.storage.removeItem(store.key('plan',W,ID));
 const catalog=recipes.map((r,i)=>({...r,type:i===80?'salad':r.type,strength70:1000,
  requirements:i===80?{milk:3}:{apple:8}}));
 const roster=profiles.map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>
  ({...r,ingredientCountsPerHelp:{}}))}));
 const d={...deps,storage:f.storage,initial:true,recipes:catalog,weeklyOptimization:true,
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:roster})},
  m1Lite:load('f4/f4-m1-lite-energy-v128.js'),cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
  manualNights:Array(7).fill([2,3,4,5,6])};
 function context(at,breakfastStatus){
  return {...f.ctx,clock:clock.build(W,at),inventorySavedAt:at,breakfastStatus,autoSleep:false,
   player:{...f.ctx.player,pot:7,bonuses:{'シアンの砂浜':0}},
   inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:8},openingPotExtra:1,openingTastyExtra:20,
   actualSkillOrigins:{potExtra:{at,value:1},tastyExtra:{at,value:20}}};
 }
 const stamp=t=>`${W}T${t}+09:00`;
 return {f,catalog,d,context,stamp};
}

test('M28: lock the dish, not the team, across early, active and past windows',()=>{
 const {f,catalog,d,context,stamp}=breakfastFixture();
 const collection=require('./collection-host.cjs').PokeCollection;
 const adopt=(c,r)=>mid.adopt(f.storage,c,r,identity,COMMIT,catalog,c.clock,store,dict);
 const ctx=t=>{
  const at=stamp(t+':00');
  return {...context(at,'COOKED'),teamModel:d,inventoryRevision:'e2:'+at,actualSkillOrigins:{},
   openingPotExtra:null,openingTastyExtra:null};
 };
 const c=ctx('06:00');
 const unknown=mid.reference(c,null,identity,d);
 assert.equal(mid.canConfirmBreakfast(ctx('04:00').clock,ctx('04:00').inventorySavedAt),true);
 const override=mid.reference({...c,openingPotExtra:0,openingTastyExtra:17},null,identity,d);
 assert.deepEqual([...override.openingSeed],[0,17]);
 assert.equal(unknown.slots[1].recipeId,null);
 assert.deepEqual([...unknown.openingSeed],[0,0]);
 assert.equal(unknown.slots[1].team.length,5);
 assert.equal(f.storage.getItem(mid.key(c)),null);
 const start=context(c.inventorySavedAt,'UNCOOKED');
 const first=mid.reference(start,null,identity,d);
 const initial=adopt(start,first);
 assert.equal(initial.status,'ADOPTED',initial.reason);
 const old=initial.plan,meal=old.slots[1];
 assert.equal(meal.energyForecast.instant.meal,1300);
 const next=ctx('06:15');
 const timeline={weekStart:W,eventId:ID,version:2,currentInventory:{weekStart:W,
  revision:next.inventoryRevision,savedAt:next.inventorySavedAt,values:next.inventoryValues}};
 const undo={weekStart:W,eventId:ID,version:1,revision:old.revision,phase:'DURING',
  at:stamp('06:05:00'),inventoryAt:old.inventorySavedAt,stock:JSON.stringify({weekStart:W,eventId:ID,
   currentInventory:{weekStart:W,revision:old.inventoryRevision,savedAt:old.inventorySavedAt,values:start.inventoryValues}})};
 const proof=(u,t=timeline)=>mid.breakfastProof(next,old,t,u,Date.parse(undo.at));
 assert.equal(proof({...undo,at:next.inventorySavedAt}),null);
 assert.equal(proof({...undo,revision:'other'}),null);
 assert.equal(proof(undo,{...timeline,eventId:'other'}),null);
 assert.equal(mid.breakfastProof(next,old,timeline,null,Date.parse(next.inventorySavedAt)),null);
 const opts={...d,initial:false};
 const empty=ctx('06:12');
 empty.inventoryValues[dict.apple]=0;
 assert.equal(mid.reference({...empty,breakfastStatus:'UNCOOKED'},initial,identity,opts).slots[1].recipeId,null);
 assert.equal(mid.reference(next,initial,identity,opts).reason,'F5_BREAKFAST_SAVE_REQUIRED');
 assert.deepEqual(proof(null),proof(undo));
 next.breakfastProof=proof(undo);
 next.teamModel={...d,scope:{scopedKey:()=> 'inventory'}};
 f.storage.setItem('inventory',JSON.stringify(timeline));
 f.storage.setItem(store.key('undo',W,ID),JSON.stringify(undo));
 const changed=mid.reference({...next,openingPotExtra:8,openingTastyExtra:0},initial,identity,opts);
 assert.equal(changed.openingSkills.pot.expected,8);
 assert.equal(changed.openingSkills.tasty.expected,0);
 const r=mid.reference(next,initial,identity,opts);
 assert.equal(r.status,'PROVISIONAL',r.reason);
 assert.equal(r.slots[1].energyForecast.before.meal,1300);
 assert.equal(r.slots[1].energyForecast.instant.meal,0);
 assert.equal(r.slots[1].recipeId,meal.recipeId);
 assert.equal(r.anchorEffects.pot[0][0],0);
 assert(Math.abs(r.anchorEffects.tasty[20]-.7)<1e-10);
 assert(Math.abs(r.anchorEffects.tasty[0]-.3)<1e-10);
 assert.equal(adopt({...next,breakfastStatus:'UNCOOKED'},r).status,'BLOCKED');
 for(const mutate of [p=>delete p.earlyBreakfast,p=>p.slots[1].recipeId='recipe_7',
  p=>p.anchorEffects.pot=[[200,1]],p=>p.slots[1].energyForecast.before.meal++]){
  const bad=structuredClone(r);mutate(bad);
  collection.seal(bad.slots);
  assert.equal(adopt(next,bad).status,'BLOCKED');
  assert.equal(f.storage.getItem(mid.key(next)),initial.revision);
 }
 f.storage.removeItem(store.key('undo',W,ID));
 assert.equal(adopt(next,r).status,'BLOCKED');
 f.storage.setItem(store.key('undo',W,ID),JSON.stringify(undo));
 const write=f.storage.setItem;
 f.storage.setItem=()=>{throw Error('quota');};
 assert.equal(adopt(next,r).status,'BLOCKED');
 f.storage.setItem=write;
 assert.equal(f.storage.getItem(mid.key(next)),initial.revision);
 let prior=adopt(next,r);
 assert.equal(prior.status,'ADOPTED',prior.reason);
 for(const mutate of [p=>delete p.earlyBreakfast,p=>p.earlyBreakfast.v=2,
  p=>p.slots[1].recipeId=null,p=>p.anchorEffects=null]){
  const bad=structuredClone(prior.plan);mutate(bad);
  if(bad.earlyBreakfast)bad.collectionCheck=collection.planCheck(bad);
  const raw=JSON.stringify(bad);
  f.storage.setItem(mid.key(next),raw);
  assert.equal(mid.read(f.storage,next,identity,COMMIT,catalog,next.clock,store).status,'BLOCKED');
  assert.equal(f.storage.getItem(mid.key(next)),raw);
 }
 f.storage.setItem(mid.key(next),prior.revision);
 for(const i of [0,1,2]){
  const p=structuredClone(prior.plan),e=p.slots[i].energyForecast;
  e.before=null;e.knownBefore={berry:0,skill:0,meal:0};
  collection.seal(p.slots);
  assert.equal(!!mid.energySummary(p.slots,p).weekly,i===0);
  e.knownBefore.berry=1;collection.seal(p.slots);
  assert.equal(mid.energySummary(p.slots,p).weekly,null);
 }
 for(const t of ['06:15','06:40','07:40','12:10']){
  const live=ctx(t);
  if(t!=='06:15')live.inventoryValues[dict.apple]=0;
  // The old auto origins precede the saved post-breakfast distribution.
  live.actualSkillOrigins={potExtra:{value:1,at:start.inventorySavedAt,auto:true},
   tastyExtra:{value:20,at:start.inventorySavedAt,auto:true}};
  const plan=mid.reference(live,prior,identity,opts);
  assert.equal(plan.status,'PROVISIONAL',plan.reason);
  assert.equal(plan.openingSkills.pot.expected,0);
  assert(Math.abs(plan.openingSkills.tasty.expected-14)<1e-9);
  prior=adopt(live,plan);
  assert.equal(prior.status,'ADOPTED',prior.reason);
  const p=prior.plan,s=mid.energySummary(p.slots,p);
  // Same stock can still fund one Sunday dish (30% + 14% critical, x3).
  const later=t==='06:15'?1880:0;
  assert.equal(mid.displayEnergy(p).period,'週間');
  assert.equal(s.weekly.meal,1300+later);
  assert.equal(s.remaining.meal,later);
  assert.equal(p.slots[0].energyForecast.before,null);
  assert.equal(p.slots[1].recipeId,meal.recipeId);
  assert.equal(p.slots[1].energyForecast.before.meal,1300);
  assert.equal(p.earlyBreakfast.status,'COOKED');
 }
});

function observedAfterBreakfast(start,values,mode,day=W){
 const {f,catalog,d,context}=breakfastFixture(),storage=f.storage;
 let prior=null;
 function at(t,date=W){
  const stamp=date+'T'+t+':00+09:00';
  const c={...context(stamp,'COOKED'),inventoryRevision:'e2:'+stamp,teamModel:d};
  const current=store.readSkills(storage,c);
  return {...c,openingPotExtra:current.potExtra,openingTastyExtra:current.tastyExtra,
   actualSkillOrigins:store.readSkillOrigins(storage,c)};
 }
 function run(c){
  const r=mid.reference(c,prior,identity,{...d,initial:!prior});
  assert.equal(r.status,'PROVISIONAL',r.reason);
  prior=mid.adopt(storage,c,r,identity,COMMIT,catalog,c.clock,store,dict);
  assert.equal(prior.status,'ADOPTED',prior.reason);
  return r;
 }
 run(at(start));
 run(at('12:10'));
 const observation=at('13:00',day);
 assert.equal(store.saveSkills(storage,observation,values).status,'SAVED');
 if(mode!=='keep')assert.equal(store.saveSkills(storage,observation,{potExtra:null,tastyExtra:null},
  Object.keys(values),mode==='discard').status,'SAVED');
 const c=at('13:05',day),stock=JSON.stringify(c.inventoryValues);
 const r=run(c),state=r.anchorEffects;
 assert.equal(JSON.stringify(c.inventoryValues),stock);
 const next=r.slots.find(w=>w.recipeId);
 return {start,mode,day,values,origins:c.actualSkillOrigins,from:r.prepForecastFrom,at:c.inventorySavedAt,
  result:[r.openingSkills.pot.expected,r.openingSkills.tasty.expected],state,
  next:[next?.day,next?.slot,next?.recipeId],stockUnchanged:true};
}

test('M28-C1: later auto observations follow the same rules after either breakfast start',()=>{
 for(const [start,mode,potExtra,tastyExtra,day] of [
  ['06:00','auto',10,20],['07:40','auto',10,20],['06:00','keep',10,20],
  ['06:00','discard',10,20],['06:00','auto',10,null],['06:00','auto',null,20],
  ['06:00','auto',0,0],['06:00','auto',10,20,'2026-11-17']]){
  const r=observedAfterBreakfast(start,{potExtra,tastyExtra},mode,day);
  const [pot,chance]=mode==='discard'?[0,0]:[potExtra??0,tastyExtra??0];
  assert.deepEqual(r.result,[pot,chance]);
  assert.equal(r.state.tasty[chance],1);
  assert.equal(r.state.pot.length,1);
  assert.deepEqual([...r.state.pot[0]],[pot,1]);
  for(const [k,v] of Object.entries(r.values)){
   if(v===null||mode==='discard')assert.equal(r.origins[k],undefined);
   else{
    assert.equal(r.origins[k].auto,mode==='auto');
    assert.equal(r.origins[k].at,r.day+'T13:00:00+09:00');
    assert.equal(r.origins[k].value,v);
   }
  }
  // Eight apples fit a seven-slot weekday pot only with expansion.
  assert.equal(r.next[0]<6,pot>0);
 }
});

test('12-J: initial Monday breakfast is enabled by default and uses stock and prep skills once',()=>{
 const {f,catalog,d,context,stamp}=breakfastFixture();
 for(const [t,answer,eligible,cooks] of [['07:29:59',null,true,false],['07:30:00',null,true,true],
  ['07:30:00','UNCOOKED',true,true],['07:30:01','UNCOOKED',true,true],
  ['07:40:00','UNCOOKED',true,true],['07:40:00','COOKED',true,false],['12:00:00','UNCOOKED',false,false]]){
  const c=context(stamp(t),answer);
  assert.equal(mid.canConfirmBreakfast(c.clock,c.inventorySavedAt),eligible);
  const plan=mid.reference(c,null,identity,d);
  assert.equal(plan.status,'PROVISIONAL',plan.reason);
  assert.equal(Boolean(plan.slots[1].energyForecast?.instant.meal),cooks||t==='07:29:59');
  if(cooks){
   assert.equal(plan.slots[1].energyForecast.instant.meal,1300);
   assert.equal(plan.slots[1].potChance,1);
   assert.equal(plan.slots[1].foodChance,1);
   assert.equal(plan.slots[1].mealAt,c.clock.asOf);
   assert.equal(plan.slots.filter(w=>w.recipeId).length,1);
  }
 }
 const c=context(stamp('07:40:00'),'UNCOOKED'),plan=mid.reference(c,null,identity,d);
 const planKey=mid.key(c);
 const cancelled=mid.adopt(f.storage,{...c,breakfastStatus:'COOKED'},plan,identity,COMMIT,catalog,c.clock,store);
 assert.equal(cancelled.reason,'F5_PROPOSAL_CONTEXT_CHANGED');
 assert.equal(f.storage.getItem(planKey),null);
 const withoutUse={...plan,breakfastUse:undefined};
 assert.equal(mid.adopt(f.storage,c,withoutUse,identity,COMMIT,catalog,c.clock,store,dict).reason,
  'F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
 assert.equal(f.storage.getItem(planKey),null);
 const adopted=mid.adopt(f.storage,c,plan,identity,COMMIT,catalog,c.clock,store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 assert.deepEqual({...adopted.plan.breakfastUse.used},{[dict.apple]:8});
 const same={...c,clock:clock.build(W,stamp('07:44:00')),openingPotExtra:null,openingTastyExtra:null};
 const confirm=(fields,previous=adopted,options=d)=>mid.reference(fields,previous,identity,{...options,initial:false});
 const check=(repeated,tasty=14)=>{
  assert.equal(repeated.status,'PROVISIONAL',repeated.reason);
  assert.equal(repeated.openingSkills.pot.expected,0);
  assert(Math.abs(repeated.openingSkills.tasty.expected-tasty)<1e-8);
  assert.equal(repeated.slots[2].energyForecast.instant.meal,0);
  assert.equal(repeated.slots[1].energyForecast.knownBefore.meal,1300);
  assert.deepEqual([...repeated.slots[1].team],Array.from(adopted.slots[1].teamIndices,i=>'p'+i));
 };
 for(const [input,tasty] of [[c,14],[same,14],[{...same,openingTastyExtra:25},16.25],
  [{...c,openingPotExtra:0},14],[{...c,openingTastyExtra:0},0],
  [{...same,inventoryRevision:'internal-only',clock:clock.build(W,stamp('08:10:00'))},14]])
  check(confirm(input),tasty);
 const forecast=proposal=>JSON.stringify(proposal.slots.map(w=>[w.recipeId,w.energyForecast]));
 assert.equal(forecast(confirm({...same,inventoryRevision:'revision-only-manual'})),
  forecast(confirm({...c,clock:same.clock})),
  'F-I02: an unchanged same-anchor observation gives the same forecast after a revision-only change');
 check(confirm({...c,fields:{...c.fields,food:'salad'},conditionRevision:'meal-category-changed',
  actualSkillOrigins:{}}));
 assert.equal(confirm({...same,clock:clock.build(W,stamp('08:10:00.001'))}).inventoryIssue,'AGE_EXCEEDED');
 assert.equal(confirm({...same,inventorySavedAt:stamp('11:50:00'),clock:clock.build(W,stamp('12:00:00'))})
  .inventoryIssue,'WINDOW_CHANGED');
 assert.equal(f.storage.getItem(planKey),adopted.revision,'a preview alone leaves the adopted plan intact');
 let current=adopted;
 for(let i=0;i<2;i++){
  const repeated=confirm(same,current);
  check(repeated);
  const written=mid.adopt(f.storage,same,repeated,identity,COMMIT,catalog,same.clock,store,dict);
  assert.equal(written.status,'ADOPTED',written.reason);
  current=mid.read(f.storage,same,identity,COMMIT,catalog,same.clock,store);
  assert.equal(JSON.stringify(current.plan.breakfastUse),JSON.stringify(adopted.plan.breakfastUse));
  assert.equal(same.inventoryValues[dict.apple],8,'real stock is read only');
 }
 const later={...context(stamp('07:45:00'),'UNCOOKED'),inventoryRevision:'new-stock',
  actualSkillOrigins:c.actualSkillOrigins,openingPotExtra:null,openingTastyExtra:null,
  inventoryValues:{...c.inventoryValues,[dict.apple]:0}};
 const restored=mid.read(f.storage,later,identity,COMMIT,catalog,later.clock,store);
 const replan=mid.reference(later,restored,identity,{...d,initial:false});
 assert.equal(replan.status,'PROVISIONAL',replan.reason);
 assert.equal(replan.slots[1].mealAt,adopted.slots[1].mealAt);
 assert.equal(replan.slots[1].energyForecast.instant.meal,0);
 assert.equal(replan.slots[1].energyForecast.knownBefore.meal,1300);
 assert.equal(replan.openingSkills.pot.expected,0);
 assert.equal(replan.openingSkills.tasty.expected,14);
 const newReal={...later,inventoryValues:{...later.inventoryValues,[dict.apple]:8},openingPotExtra:1,openingTastyExtra:20};
 const post=confirm(newReal,restored);
 assert.equal(post.openingSkills.pot.expected,1);
 assert.equal(post.openingSkills.tasty.expected,20);
 assert(post.slots.slice(2).some(w=>w.energyForecast.instant.meal>0),'confirmed stock supports another meal');
 const mismatch={...same,inventoryValues:{...same.inventoryValues,[dict.apple]:9}};
 assert.equal(confirm(mismatch,current).reason,'F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
 const reviewed=confirm(same,current);
 for(const broken of [undefined,{...current.plan.breakfastUse,used:{[dict.apple]:-1}},
  {...current.plan.breakfastUse,used:{[dict.milk]:8}}]){
  const raw=JSON.stringify({...current.plan,breakfastUse:broken});
  f.storage.setItem(planKey,raw);
  const legacy=mid.read(f.storage,same,identity,COMMIT,catalog,same.clock,store);
  assert.equal(legacy.status,'BLOCKED');
  const poisoned={...reviewed,expectedPartialRaw:raw,baseRaw:raw};
  assert.equal(mid.adopt(f.storage,same,poisoned,identity,COMMIT,catalog,same.clock,store,dict).status,'BLOCKED');
  assert.equal(f.storage.getItem(planKey),raw);
 }

 // The extra-food replay chooses its final fillers once. Include them in
 // the persisted difference and retain that difference through replans.
 f.storage.removeItem(planKey);
 const fullPot={...c,openingPotExtra:4,inventoryValues:{...c.inventoryValues,[dict.milk]:3}};
 const extraDeps={...d,extraFoodRerank:true,master:{...d.master,
  strength:Object.fromEntries(core.FOOD.map(k=>[k,100]))}};
 const withExtra=mid.reference(fullPot,null,identity,extraDeps);
 assert.equal(withExtra.status,'PROVISIONAL',withExtra.reason);
 assert.deepEqual({...withExtra.breakfastUse.used},{[dict.apple]:8,[dict.milk]:3});
 assert(withExtra.slots[1].energyForecast.instant.meal>1300);
 const extraSaved=mid.adopt(f.storage,fullPot,withExtra,identity,COMMIT,catalog,c.clock,store,dict);
 assert.equal(extraSaved.status,'ADOPTED',extraSaved.reason);
 const usage=extraSaved.plan.breakfastUse;
 assert.deepEqual({...usage.used},{[dict.apple]:8,[dict.milk]:3});
 const intact=confirm(fullPot,extraSaved,extraDeps);
 assert.equal(intact.status,'PROVISIONAL',intact.reason);
 assert.equal(intact.slots[2].energyForecast.instant.meal,0);
 const readopted=mid.adopt(f.storage,fullPot,intact,identity,COMMIT,catalog,c.clock,store,dict);
 assert.equal(readopted.status,'ADOPTED',readopted.reason);
 const reloaded=mid.read(f.storage,fullPot,identity,COMMIT,catalog,c.clock,store);
 assert.deepEqual(reloaded.plan.breakfastUse,usage);
 const salad={...fullPot,fields:{...c.fields,food:'salad'},conditionRevision:'salad'};
 const noMilk=confirm(salad,reloaded,extraDeps);
 assert.equal(noMilk.status,'PROVISIONAL',noMilk.reason);
 assert(noMilk.slots.slice(2).every(w=>w.recipeId===null));
 const review=confirm(fullPot,reloaded,extraDeps);
 assert.equal(review.status,'PROVISIONAL',review.reason);
 const fresh={...newReal,inventoryValues:{...newReal.inventoryValues,[dict.milk]:3}};
 const freshIntact=confirm(fresh,reloaded,extraDeps);
 assert.equal(freshIntact.status,'PROVISIONAL',freshIntact.reason);
 const newMilk=confirm({...fresh,fields:salad.fields,conditionRevision:salad.conditionRevision},reloaded,extraDeps);
 assert.equal(newMilk.status,'PROVISIONAL',newMilk.reason);
 assert(newMilk.slots.slice(2).some(w=>w.recipeId==='recipe_80'));
 for(const damaged of [{...usage,used:{[dict.apple]:8}},
  {...usage,used:{...usage.used,[dict.milk]:2}},{...usage,checksum:undefined}]){
  const raw=JSON.stringify({...reloaded.plan,breakfastUse:damaged});
  f.storage.setItem(planKey,raw);
  const preserved=mid.read(f.storage,fullPot,identity,COMMIT,catalog,c.clock,store);
  assert.equal(preserved.status,'BLOCKED');
  const staleReview={...review,expectedPartialRaw:raw,baseRaw:raw};
  assert.equal(mid.adopt(f.storage,fullPot,staleReview,identity,COMMIT,catalog,same.clock,store,dict).status,'BLOCKED');
  assert.equal(f.storage.getItem(planKey),raw);
  assert.equal(fullPot.inventoryValues[dict.milk],3);
 }
 const conditional={...adopted.plan,slots:adopted.plan.slots.map((w,i)=>i===1?
  {...w,potChance:.5,foodChance:.8}:w)};
 f.storage.setItem(planKey,JSON.stringify(conditional));
 assert.equal(mid.read(f.storage,same,identity,COMMIT,catalog,same.clock,store).status,'BLOCKED');
});

test('E12-02: 40 helps, carry room through sleep, and stock for the next meal',()=>{
 const f=make();
 const catalog=recipes.map(r=>({...r,requirements:{apple:20}}));
 const roster=profiles.map((p,i)=>({...p,carryLimit:50,berryEnergyPerItem:100,
  ...(i===2?{skillCode:'Charge Strength S',selectedMainSkillLevel:1,skillSpecialty:'Skills'}:{}),
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,helpSeconds:i===2?1200:3600,
   berryItemsPerHelp:i===2?1.5:0,berryCountPerBerryHelp:i===2?2:0,berryEnergyPerHelp:i===2?150:0,
   ingredientCountsPerHelp:{apple:i===2?1:0},skillProbabilityPerEligibleHelp:i===2?.04:0}))}));
 const d={...deps,storage:f.storage,recipes:catalog,
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:roster})},
  skillValues:{...deps.skillValues,skillValue:()=>({status:'BASE_VALUE_ONLY',unit:'ENERGY_PER_ACTIVATION',value:100})}};
 function run(at,options=d){
  const c={...f.ctx,clock:clock.build(W,at),inventorySavedAt:at,
   inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:0}};
  const plan=mid.reference(c,f.previous,identity,options);
  assert.equal(plan.status,'PROVISIONAL',plan.reason);
  return plan.slots.slice(plan.anchorIndex);
 }
 const [evening,sleep]=run('2026-11-22T18:00:00+09:00');
 assert.equal(evening.energyForecast.spread.berry,6000);
 assert(Math.abs(evening.energyForecast.spread.skill-300*oracle(40/3,.04).mean)<1e-9);
 assert.equal(sleep.energyForecast.spread.berry,0);
 assert.equal(sleep.energyForecast.spread.skill,0);
 const [exact]=run('2026-11-22T21:00:00+09:00');
 assert.equal(exact.energyForecast.spread.berry,3000);
 assert(Math.abs(exact.energyForecast.spread.skill-100*(oracle(20/3,.04).mean+oracle(40/3,.04).mean))<1e-9);
 const [before]=run('2026-11-22T21:09:00+09:00');
 assert(Math.abs(before.energyForecast.spread.berry-2850)<1e-8);
 assert(Math.abs(before.energyForecast.spread.skill-100*(oracle(17/3,.04).mean+oracle(40/3,.04).mean))<1e-9);
 const [sat,night,morning]=run('2026-11-21T18:00:00+09:00');
 assert(Math.abs(sat.energyForecast.spread.skill-100*(3*oracle(40/3,.04).mean))<1e-9);
 assert(Math.abs(night.energyForecast.spread.skill-100*oracle(20,.04).mean)<1e-9);
 assert(morning.recipeId);
 assert(morning.energyForecast.spread.skill>0,'the morning collection clears the capacity');
 const [, , tooLarge]=run('2026-11-21T18:00:00+09:00',
  {...d,recipes:catalog.map(r=>({...r,requirements:{apple:61}}))});
 assert.equal(tooLarge.recipeId,null);
});

test('M5 v165: compare independent pot cast odds and weekday/Sunday energy',()=>{
 const model=load('f4/f4-m1-lite-energy-v128.js');
 const kernel=load('f4/f4-c-cooking-skills-v102.js');
 // Two independent 25% stocks, each adding 7. P(X>=1)=7/16 and P(X=2)=1/16.
 const zero=new Map([[0,1]]);
 const odds=model.potCast(zero,7,0.5,2);
 assert.equal(model.potProbability(odds,58,57,false,false),7/16);
 assert.equal(model.potProbability(odds,64,57,false,false),7/16);
 assert.equal(model.potProbability(odds,65,57,false,false),1/16);
 assert.equal(model.potProbability(odds,72,57,false,false),0);
 assert.equal(model.potLimit(57,true,true,7),182);
 const after=model.spendPot(odds,65,57,false,false,1/16);
 assert.equal(after.get(0),10/16);
 assert.equal(after.get(7),6/16);
 const recipe={strength70:1000};
 const state=kernel.initial({potExtra:0,tastyExtra:0});
 assert.equal(model.cook(state,recipe,0,1,5,kernel).energyExpected,1100);
 assert.equal(model.cook(state,recipe,0,1,6,kernel).energyExpected,1600);
 assert.equal(model.cook(state,recipe,0,1.5,6,kernel).energyExpected,2400);
 // Confirmed opening capacity is spent on the first successful meal only.
 const confirmed=new Map([[7,1]]);
 const first=model.potProbability(confirmed,64,57,false,false);
 assert.equal(first,1);
 assert.equal(model.potProbability(model.spendPot(confirmed,64,57,false,false,first),
  64,57,false,false),0);
});

test('M5 v165: scarce Saturday stock is saved for Sunday only when the expected gain warrants it',()=>{
 const f=make(),instant='2026-11-21T17:59:00+09:00';
 f.storage.removeItem(store.key('plan',W,ID));
 const model=load('f4/f4-m1-lite-energy-v128.js');
 const kernel=load('f4/f4-c-cooking-skills-v102.js');
 const candidates=recipes.map(r=>({...r,strength70:500,requirements:{apple:60}}));
 const limitedProfiles=profiles.map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(rate=>
  ({...rate,ingredientCountsPerHelp:{}}))}));
 const c={...f.ctx,clock:clock.build(W,instant),inventorySavedAt:instant,
  player:{...f.ctx.player,pot:30,bonuses:{'シアンの砂浜':0}},
  inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:60}};
 const d={...deps,initial:true,storage:f.storage,weeklyOptimization:true,
  m1Lite:model,cookingSkills:kernel,recipes:candidates,
  auto:{...deps.auto,selectNight:()=>[2,3,4,5,6]},roster:{adapt:()=>({
   status:'READY',sourceCommit:COMMIT,profiles:limitedProfiles})}};
 // Two small recipes: 2 × 300 × 1.6 = 960, below Sunday large dish at 1,000 × 1.6.
 candidates[0]={...candidates[0],strength70:1000};
 candidates[1]={...candidates[1],strength70:300,requirements:{apple:30}};
 const hold=mid.reference(c,null,identity,d);
 assert.equal(hold.status,'PROVISIONAL',hold.reason);
 assert.deepEqual(Array.from(hold.slots.filter(w=>w.recipeId),w=>[w.day,w.recipeId]),[[6,'recipe_0']]);
 assert.equal(mid.energySummary(hold.slots).remaining.meal,1600);
 // Two high-energy small meals on Sunday now beat one large meal.
 candidates[1]={...candidates[1],strength70:900};
 const cook=mid.reference(c,null,identity,d);
 assert.equal(cook.status,'PROVISIONAL',cook.reason);
 assert.deepEqual(Array.from(cook.slots.filter(w=>w.recipeId),w=>[w.day,w.recipeId]),
  [[6,'recipe_1'],[6,'recipe_1']]);
 assert.equal(mid.energySummary(cook.slots).remaining.meal,2880);
 // With three small portions and only a 60-item pot, Saturday cooking
 // is still useful when it doesn't prevent any of Sunday's three meals.
 const full={...c,inventoryValues:{...c.inventoryValues,[dict.apple]:120}};
 const both=mid.reference(full,null,identity,d);
 assert.equal(both.status,'PROVISIONAL',both.reason);
 assert.equal(both.slots.filter(w=>w.day===5&&w.recipeId).length,1);
 assert.equal(mid.energySummary(both.slots).remaining.meal,5310);
});

test('M5 v165: a pot specialist wins only when its expected Sunday meal gain exceeds its berry cost',()=>{
 const f=make(),instant='2026-11-22T17:00:00+09:00',value=load('f1/f1-c-skill-values-v1.js');
 f.storage.removeItem(store.key('plan',W,ID));
 const c={...f.ctx,clock:clock.build(W,instant),inventorySavedAt:instant,
  player:{...f.ctx.player,pot:7,bonuses:{'シアンの砂浜':0}},
  inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:21}};
 const donors=profiles.map((p,i)=>({...p,
  skillCode:i===6?'Cooking Power-Up S':null,
  skillSpecialty:i===6?'Skills':null,
  selectedMainSkillLevel:i===6?1:null,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,ingredientCountsPerHelp:{},
   berryEnergyPerHelp:i===6?10:r.berryEnergyPerHelp,
   skillProbabilityPerEligibleHelp:i===6?.09:0}))}));
 const d={...deps,initial:true,storage:f.storage,weeklyOptimization:true,skillValues:value,
  m1Lite:load('f4/f4-m1-lite-energy-v128.js'),
  cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
  auto:{...deps.auto,selectNight:()=>[2,3,4,5,6]},
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:donors})},
  recipes:recipes.map(r=>({...r,strength70:3000,requirements:{apple:21}}))};
 const result=mid.reference(c,null,identity,d);
 assert.equal(result.status,'PROVISIONAL',result.reason);
 assert(result.slots[result.anchorIndex].team.includes('p6'));
 const next=result.slots[result.anchorIndex+1];
 const chance=1-oracle(1/.45,.09).mass[0];
 assert(Math.abs(next.potChance-chance)<1e-10);
 assert(Math.abs(mid.energySummary(result.slots).remaining.meal-4800*chance)<1e-9);
 for(const extra of [6,7,8]){
  const opening={...c,openingPotExtra:extra};
  const plan=mid.reference(opening,null,identity,d);
  assert.equal(plan.status,'PROVISIONAL',plan.reason);
  assert.equal(plan.slots[plan.anchorIndex].team.includes('p6'),extra===6);
  assert.equal(plan.slots[plan.anchorIndex+1].potChance,extra>=7?1:next.potChance);
  if(extra>=7){
   assert.equal(mid.energySummary(plan.slots).remaining.meal,4800);
   assert(plan.expectedRemainingEnergy>result.expectedRemainingEnergy);
  }
 }
});

test('Stage 4: repeated replans may change future healers while the initial active team stays fixed',()=>{
 const f=make();
 f.storage.removeItem(store.key('plan',W,ID));
 const d={...deps,storage:f.storage,initial:true,
  auto:{...deps.auto,selectNight:()=>[2,3,4,5,6]}};
 const first=mid.reference(f.ctx,null,identity,d);
 const index=first.anchorIndex;
 let saved=mid.adopt(f.storage,f.ctx,first,identity,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 let earned=0;
 for(const [minute,primary] of [[40,'p0'],[45,'p1']]){
  const instant='2026-11-18T13:'+minute+':00+09:00';
  const ctx={...f.ctx,clock:clock.build(W,instant),inventorySavedAt:instant,inventoryRevision:instant};
  const opts={...d,initial:false,auto:{...d.auto,rankingScore:(r,pair)=>({
   score:r.energyExpected+(pair[0]===primary?1e9:0),recoveryProxyPoints:20})}};
  const old=saved.slots[index].energyForecast;
  earned+=old.spread.berry*300000/(Date.parse(saved.slots[index].endsAt)-Date.parse(old.from));
  const proposal=mid.reference(ctx,saved,identity,opts);
  assert.equal(proposal.status,'PROVISIONAL',proposal.reason);
  assert.equal(proposal.selectedPrimary,primary);
  assert.deepEqual(proposal.slots[index].team,first.slots[index].team);
  saved=mid.adopt(f.storage,ctx,proposal,identity,COMMIT,recipes,ctx.clock,store);
  assert.equal(saved.status,'ADOPTED',saved.reason);
  assert(Math.abs(saved.slots[index].energyForecast.knownBefore.berry-earned)<1e-8);
  const rest=mid.energySummary(proposal.slots,proposal).remaining;
  assert(Math.abs(mid.displayEnergy(proposal).values.berry-rest.berry-earned)<1e-8);
  assert.deepEqual(mid.displayEnergy(proposal),mid.displayEnergy(saved.plan));
  saved=mid.read(f.storage,ctx,identity,COMMIT,recipes,ctx.clock,store);
  assert.equal(saved.status,'ADOPTED',saved.reason);
 }
});


test('Maintenance 02: F5 replan uses only fresh confirmed pot extras and keeps active/past teams',()=>{
 const f=make(),instant='2026-11-22T17:00:00+09:00';
 const c={...f.ctx,clock:clock.build(W,instant),inventorySavedAt:instant,
  inventoryRevision:'sun-stock',player:{...f.ctx.player,pot:7,bonuses:{'シアンの砂浜':0}},
  inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:21}};
 const model=load('f4/f4-m1-lite-energy-v128.js'),kernel=load('f4/f4-c-cooking-skills-v102.js');
 const noPot=profiles.map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,
  ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:0}))}));
 function run(size,ctx,extraFoodRerank=false){
  const catalog=recipes.map(r=>({...r,strength70:3000,requirements:{apple:size}}));
  const d={...deps,storage:f.storage,weeklyOptimization:true,m1Lite:model,cookingSkills:kernel,extraFoodRerank,
   master:{...deps.master,strength:Object.fromEntries(core.FOOD.map(k=>[k,90]))},recipes:catalog,roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:noPot})}};
  const p=mid.reference({...ctx,openingPotExtra:store.readSkills(f.storage,ctx).potExtra,
   openingTastyExtra:store.readSkills(f.storage,ctx).tastyExtra},f.previous,identity,d);
  assert.equal(p.status,'PROVISIONAL',p.reason);
  for(let i=0;i<=p.anchorIndex;i++){
   assert.equal(p.slots[i].recipeId,f.previous.slots[i].recipeId);
   assert.deepEqual([...p.slots[i].team],f.previous.slots[i].teamIndices.map(n=>'p'+n));
  }
  return p;
 }
 const zero=run(21,c),normal=run(14,c);
 assert.equal(mid.energySummary(zero.slots).remaining.meal,0);
 assert.equal(mid.energySummary(normal.slots).remaining.meal,4800);
 assert.equal(store.saveSkills(f.storage,c,{potExtra:7,tastyExtra:0}).status,'SAVED');
 const confirmed=run(21,c),normalPlus=run(14,c);
 assert.equal(confirmed.slots[confirmed.anchorIndex+1].potChance,1);
 assert.equal(mid.energySummary(confirmed.slots).remaining.meal,4800);
 assert.equal(confirmed.expectedRemainingEnergy-zero.expectedRemainingEnergy,4800);
 assert.equal(normalPlus.expectedRemainingEnergy,normal.expectedRemainingEnergy);
 assert.equal(store.saveSkills(f.storage,c,{potExtra:7,tastyExtra:35}).status,'SAVED');
 const boosted=run(21,c);
 // Sunday: floor strength = 3000, success = 9000, chance = 0.30 + 0.35.
 assert.equal(mid.energySummary(boosted.slots).remaining.meal,6900);
 const noSpace=run(21,c,true);
 assert.equal(noSpace.expectedRemainingEnergy,boosted.expectedRemainingEnergy);
 assert.deepEqual(noSpace.slots,boosted.slots);
 assert.notEqual(boosted.planningBasis,confirmed.planningBasis);
 for(const changed of [{...c,inventoryRevision:'fresh'},{...c,conditionRevision:'changed'}]){
  assert.equal(store.readSkills(f.storage,changed).potExtra,null);
  assert.equal(mid.energySummary(run(21,changed).slots).remaining.meal,0);
 }
 assert.equal(store.readSkills(f.storage,{...c,eventId:'other'}).potExtra,null);
 assert.equal(model.potProbability(new Map([[0,1]]),64,57,false,false),0);
 assert.equal(model.potProbability(new Map([[7,1]]),64,57,false,false),1);
 assert.equal(model.potProbability(new Map([[7,1]]),65,57,false,false),0);
 assert.equal(model.potLimit(57,true,false,7),121);
});

test('Maintenance 11: adopted casts seed each automatic field and manual values replace it once',()=>{
 const f=make(),instant='2026-11-22T17:00:00+09:00';
 const value=load('f1/f1-c-skill-values-v1.js');
 const c={...f.ctx,clock:clock.build(W,instant),inventorySavedAt:instant,
  player:{...f.ctx.player,pot:7,bonuses:{'シアンの砂浜':0}},
  inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:21}};
 const history={...f.previous.plan,conditionRevision:c.conditionRevision,
  planningBasis:JSON.stringify([c.fields,c.player,c.savedBerrySetup,c.autoSleep,null]),
  prepForecastFrom:'2026-11-22T16:00:00+09:00'};
 const profilesWithSupport=profiles.map((p,i)=>({...p,
  skillCode:i===4?'Cooking Power-Up S':i===5?'Tasty Chance S':null,
  skillSpecialty:i===4||i===5?'Skills':null,selectedMainSkillLevel:i===4||i===5?1:null,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,ingredientCountsPerHelp:{},
   skillProbabilityPerEligibleHelp:i===4||i===5?.09:0}))}));
 const catalog=recipes.map(r=>({...r,strength70:3000,requirements:{apple:21}}));
 const d={...deps,storage:f.storage,weeklyOptimization:true,skillValues:value,recipes:catalog,
  m1Lite:load('f4/f4-m1-lite-energy-v128.js'),
  cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:profilesWithSupport})}};
 // Active row has two preparation actors in its second collection interval.
 const effects=history.slots[26].energyForecast;
 effects.effects=[[1,[3/.45,.09,2,3/.45,7,1],[3/.45,.09,2,3/.45,0,1]]];
 const before={...f.previous,plan:history,revision:sealRoot(f,history)};
 const near=(got,want)=>assert(Math.abs(got-want)<1e-9,String(got)+' vs '+want);
 function run(fields={},previous=before,options=d){
  const ctx={...c,...fields},p=mid.reference(ctx,previous,identity,options);
  assert.equal(p.status,'PROVISIONAL',p.reason);
  return p;
 }
 const auto=run(),potZero=run({openingPotExtra:0}),tastyZero=run({openingTastyExtra:0});
 const both=run({openingPotExtra:7,openingTastyExtra:35});
 const potOnly=run({openingPotExtra:7}),tastyOnly=run({openingTastyExtra:35});
 const hour=oracle(1/.45,.09),bothHours=oracle(3/.45,.09),past=oracle(2/.45,.09);
 const odds=1-past.mass[0]*hour.mass[0],halfOdds=1-hour.mass[0];
 near(auto.openingSkills.pot.expected,past.mean*7);
 near(auto.openingSkills.tasty.expected,past.mean*4);
 assert.equal(auto.openingSkills.pot.mode,'AUTO_PROJECTED');
 assert.equal(auto.openingSkills.tasty.mode,'AUTO_PROJECTED');
 assert.equal(potZero.openingSkills.pot.expected,0);
 assert.equal(tastyZero.openingSkills.tasty.expected,0);
 near(potZero.openingSkills.tasty.expected,past.mean*4);
 near(tastyZero.openingSkills.pot.expected,past.mean*7);
 assert.equal(both.openingSkills.pot.expected,7);
 assert.equal(both.openingSkills.tasty.expected,35);
 near(potOnly.openingSkills.tasty.expected,past.mean*4);
 near(tastyOnly.openingSkills.pot.expected,past.mean*7);
 assert.equal(auto.planningBasis,run({openingPotExtra:null,openingTastyExtra:null}).planningBasis);
 assert.notEqual(auto.planningBasis,potZero.planningBasis);
 const meals=p=>mid.energySummary(p.slots).remaining.meal;
 assert(meals(both)>meals(potOnly));
 assert(meals(tastyOnly)>meals(tastyZero));
 // 17:00 is a temporary collection. Both independent stocks can contribute.
 near(auto.slots[auto.anchorIndex+1].potChance,odds);
 near(potZero.slots[potZero.anchorIndex+1].potChance,halfOdds);
 const roundedMeal=Math.round((3000+6000*(.3+.04*(past.mean+hour.mean)))*1e6)/1e6;
 near(meals(auto),odds*roundedMeal);
 near(meals(potZero),halfOdds*roundedMeal);
 near(meals(both),3000+6000*(.65+.04*hour.mean));
 const preference={selectedRecipes:{curry:'recipe_0'},targetCounts:{curry:1}};
 const goalHistory={...before,slots:before.slots.map(w=>({...w,recipeId:null}))};
 const overlay=base=>{
  base.plan={...history,slots:base.slots};
  base.revision=sealRoot(f,base.plan);
 };
 overlay(goalHistory);
 const goalDeps={...d,prepPreference:preference};
 const goal=run({},goalHistory,goalDeps);
 assert.equal(goal.preferredMealsExpected,undefined);
 for(const change of [{},{openingPotExtra:7},{inventoryValues:{...c.inventoryValues,[dict.apple]:0}}]){
  const a=run(change,goalHistory),b=run(change,goalHistory,goalDeps);
  assert.equal(a.status,'PROVISIONAL');assert.deepEqual(a.slots,b.slots);
  assert.equal(a.expectedRemainingEnergy,b.expectedRemainingEnergy);
 }
 assert.equal(run({},goalHistory).preferredMealsExpected,undefined);
 // Draw coverage is exercised with a real draw actor in the Sandslash test.
 sealRoot(f,history);
 const adopted=mid.adopt(f.storage,c,auto,identity,COMMIT,catalog,c.clock,store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 const replay=run({},adopted);
 near(replay.openingSkills.pot.expected,past.mean*7);
 near(replay.openingSkills.tasty.expected,past.mean*4);
 const changed=run({conditionRevision:'changed'},adopted);
 assert.equal(changed.openingSkills.pot.mode,'AUTO_BASELINE');
 near(changed.openingSkills.tasty.expected,past.mean*4);
 assert.deepEqual([...replay.slots[replay.anchorIndex].team],[...auto.slots[auto.anchorIndex].team]);

 // Fixture has the active team cook a base-pot Sunday dish right at 18:00.
 // Three hours share a capped stock. All pot stock is consumed.
 // Retained tasty expectation is E[B*(.7-B/100)].
 f.storage.removeItem(mid.key(c));
 const next='2026-11-22T18:00:00+09:00';
 const day=auto.anchorIndex+1;
 const cooked={...before,slots:before.slots.map((w,i)=>i===day?{...w,recipeId:'recipe_0',foodChance:1}:w)};
 overlay(cooked);
 const after=run({clock:clock.build(W,next),inventorySavedAt:next},cooked,
  {...d,recipes:catalog.map((r,i)=>i===0?{...r,requirements:{apple:7}}:r)});
 assert.equal(after.openingSkills.pot.expected,0);
 near(after.openingSkills.tasty.expected,bothHours.mean*4*.7-16*(bothHours.mass[1]+4*bothHours.mass[2])/100);
 // Independent item-specific observation times in a single adopted window.
 sealRoot(f,history);
 const timed=run({actualSkillOrigins:{potExtra:{at:'2026-11-22T16:15:00+09:00',value:20},
  tastyExtra:{at:'2026-11-22T16:30:00+09:00',value:0}}});
 near(timed.openingSkills.pot.expected,20+7*oracle(.75/.45,.09).mean);
 near(timed.openingSkills.tasty.expected,4*oracle(.5/.45,.09).mean);
 const uncertain={...cooked,slots:cooked.slots.map((w,i)=>i===day?{...w,foodChance:.25}:w)};
 overlay(uncertain);
 const chance=run({clock:clock.build(W,next),inventorySavedAt:next,
  actualSkillOrigins:{potExtra:{at:next,value:20},tastyExtra:{at:next,value:20}}},uncertain,
  {...d,recipes:catalog.map((r,i)=>i===0?{...r,requirements:{apple:7}}:r),
   roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles})}});
 near(chance.openingSkills.pot.expected,20);
 // Sunday has 30% base critical probability plus the observed 20 points.
 near(chance.openingSkills.tasty.expected,20);
});

test('C13-01 F5: remaining-week dinner feasibility uses corrected event yields',()=>{
 const f=make(),instant='2026-11-22T12:00:00+09:00';
 const id='pokesleep-tool:synthetic food:'+W;
 const source={id,start:W,upstreamRevision:'a'.repeat(40),verifiedEffects:{ingredient:1},
  verifiedTarget:{},unknownEffects:false};
 const original={...f.previous.plan,eventId:id};
 const root=sealRoot(f,original);
 f.storage.setItem(store.key('plan',W,id),root);
 const previous={...f.previous,plan:original,revision:root};
 const ctx={...f.ctx,eventId:id,inventorySavedAt:instant,
  clock:clock.build(W,'2026-11-22T12:05:00+09:00'),
  fields:{...f.ctx.fields,source},
  player:{...f.ctx.player,bonuses:{'シアンの砂浜':0}},
  inventoryValues:Object.fromEntries(core.FOOD.map(k=>[dict[k],0]))};
 const raw=profiles.map(p=>({...p,skillSpecialty:'Ingredients',carryLimit:100,
  berryEnergyPerItem:p.ratesByTeammateBonus[0].berryEnergyPerHelp,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,helpSeconds:3600,
   berryItemsPerHelp:1,berryCountPerBerryHelp:1,
   ingredientProbabilityPerHelp:.25,ingredientCountsPerHelp:{apple:.25,milk:.5},
   ingredientRollsPerHelp:{apple:.125,milk:.125},skillProbabilityPerEligibleHelp:0}))}));
 const lite=load('f4/f4-m1-lite-energy-v128.js');
 const kernel=load('f4/f4-c-cooking-skills-v102.js');
 const d={...deps,storage:f.storage,m1Lite:lite,cookingSkills:kernel,
  recipes:recipes.map(r=>({...r,strength70:1000,requirements:{apple:24}})),
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:raw})}};
 const actual=mid.reference(ctx,previous,identity,d);
 assert.equal(actual.status,'PROVISIONAL',actual.reason);
 // After Sunday lunch, 5 x (6h / .45h) x .375 = 25 apples.
 // Old allocation gives 22.222...; 24 apples are needed for the last meal.
 const evening=actual.slots.find(w=>w.day===6&&w.slot==='evening');
 assert(evening.recipeId);
 assert.equal(mid.energySummary(actual.slots).remaining.meal,1600);
 // Replay with independently fixed old yields to show the feasibility boundary.
 const oldLite={...lite,withEvent:(roster)=>({status:'ROSTER_READY',profiles:roster.map(p=>({...p,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,
   ingredientCountsPerHelp:{apple:1/3,milk:2/3}}))}))})};
 const old=mid.reference(ctx,previous,identity,{...d,m1Lite:oldLite});
 assert.equal(old.status,'PROVISIONAL',old.reason);
 assert.equal(mid.energySummary(old.slots).remaining.meal,0);
 assert.equal(f.storage.getItem(store.key('plan',W,id)),root);
 assert.equal(f.storage.getItem(mid.key(ctx)),null);
 for(let i=0;i<actual.anchorIndex;i++){
  assert.equal(actual.slots[i].recipeId,previous.slots[i].recipeId);
  assert.deepEqual([...actual.slots[i].team],previous.slots[i].teamIndices.map(n=>'p'+n));
 }
});

test('C13-03-01 F5: remaining reference changes rank, not forecast or saved past/inventory',()=>{
 // Sunday morning still has a collectible future noon window.
 const f=make(),instant='2026-11-22T07:30:00+09:00';
 const ctx={...f.ctx,inventorySavedAt:instant,clock:clock.build(W,'2026-11-22T07:35:00+09:00'),
  inventoryValues:Object.fromEntries(core.FOOD.map(k=>[dict[k],0]))};
 const skills=load('f1/f1-c-skill-values-v1.js'),auto=load('f4/f4-c-auto-v112.js');
 const master={...load('app/e7-master-v122.js'),ingredients:dict};
 const raw=profiles.map((p,i)=>({...p,pokemonType:'water',skillSpecialty:i<2?'Skills':'Ingredients',
  skillCode:i<2?'Energy for Everyone S':i===6?'Ingredient Magnet S (Present)':null,
  selectedMainSkillLevel:i<2?6:i===6?7:null,carryLimit:100,berryEnergyPerItem:200,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,helpSeconds:3600,
   berryEnergyPerHelp:i<2?10:i===6?90:100,berryItemsPerHelp:.5,berryCountPerBerryHelp:1,
   ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:i<2?.1:i===6?.5:0}))}));
 const d={...deps,storage:f.storage,master,auto,skillValues:skills,
  diversity:load('f4/f4-c-diverse-candidates-v125.js'),
  m1Lite:load('f4/f4-m1-lite-energy-v128.js'),cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
  weeklyOptimization:true,extraFoodRerank:true,independentStrategySearch:true,
  recipes:recipes.map(r=>({...r,strength70:1000})),
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:raw})}};
 const before=JSON.stringify([...f.storage.raw]),stock=JSON.stringify(ctx.inventoryValues);
 // Keep all C13 assertions on the original search, then check the real
 // final proposal independently: the reference cannot veto a berry gain.
 const run=skillValues=>mid.reference(ctx,f.previous,identity,{...d,skillValues,
  auto:{...auto,improve:()=>null}});
 const old=run({...skills,averageIngredientEnergy:()=>null}),priced=run(skills);
 for(const result of [old,priced])assert.equal(result.status,'PROVISIONAL',result.reason);
 assert(priced.ingredientMagnetReferenceExpected>0);
 assert.equal(priced.ingredientMagnetUnpricedExpected,0);
 // With reference disabled the weaker actor is not chosen before the last tap.
 assert.equal(old.ingredientMagnetUnpricedExpected,0);
 const ledger=mid.energySummary(priced.slots).remaining;
 assert.equal(ledger.meal,0);
 assert.equal(ledger.skill,0);
 assert(Math.abs(ledger.berry-priced.expectedRemainingEnergy)<.001);
 assert.equal(JSON.stringify([...f.storage.raw]),before);
 assert.equal(JSON.stringify(ctx.inventoryValues),stock);
 for(let i=0;i<=priced.anchorIndex;i++){
  assert.equal(priced.slots[i].recipeId,f.previous.slots[i].recipeId);
  assert.deepEqual([...priced.slots[i].team],f.previous.slots[i].teamIndices.map(n=>'p'+n));
 }
 const future=result=>result.slots.slice(result.anchorIndex+1,27).filter(w=>w.slot!=='sleep'&&w.team.includes('p6')).length;
 assert(future(priced)>future(old));
 assert(!priced.slots[27].team.includes('p6'));
 const improved=mid.reference(ctx,f.previous,identity,d);
 assert.equal(improved.status,'PROVISIONAL',improved.reason);
 assert(improved.expectedRemainingEnergy>priced.expectedRemainingEnergy);
 assert.equal(improved.ingredientMagnetReferenceExpected,0);
 assert.equal(future(improved),0);
 assert(!improved.slots[27].team.includes('p6'));
 assert.deepEqual(improved.slots.slice(0,26),priced.slots.slice(0,26));
 assert.deepEqual(improved.slots[28],priced.slots[28]);
 assert.equal(JSON.stringify([...f.storage.raw]),before);
 assert.equal(JSON.stringify(ctx.inventoryValues),stock);
 const adopted=mid.adopt(f.storage,ctx,priced,identity,COMMIT,d.recipes,ctx.clock,store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 const saved=JSON.parse(f.storage.getItem(mid.key(ctx)));
 assert(!Object.hasOwn(saved,'ingredientMagnetReferenceExpected'));
 assert.equal(saved.expectedRemainingEnergy,priced.expectedRemainingEnergy);
});

test('I01: F5 last tap and terminal remainder exclude priced/unpriced magnet, preserve fixed forecast',()=>{
 const f=make(),skills=load('f1/f1-c-skill-values-v1.js'),auto=load('f4/f4-c-auto-v112.js');
 const master={...load('app/e7-master-v122.js'),ingredients:dict};
 const raw=profiles.map((p,i)=>({...p,pokemonType:'water',skillSpecialty:'Skills',
  skillCode:i<2?'Energy for Everyone S':i===6?'Ingredient Magnet S':null,
  selectedMainSkillLevel:i<2?6:i===6?7:null,carryLimit:100,berryEnergyPerItem:200,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,helpSeconds:3600,
   berryEnergyPerHelp:100,berryItemsPerHelp:.5,berryCountPerBerryHelp:1,
   ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:i<2?.1:i===6?.5:0}))}));
 // Freeze the active noon/evening and night to include the magnet actor.
 const slots=f.previous.slots.map((w,i)=>i===26||i===27?{...w,
  teamIndices:[2,3,4,6,0],teamIds:[2,3,4,6,0].map(n=>identity.ids[n])}:w);
 const plan={...f.previous.plan,slots},revision=sealRoot(f,plan);
 f.storage.setItem(store.key('plan',W,f.ctx.eventId),revision);
 const previous={...f.previous,plan,slots,revision};
 const diversity=load('f4/f4-c-diverse-candidates-v125.js');
 const fixedScreen={...diversity,selectTeams:({policy:pol,slot})=>{
  const chosen=policy.makeTeam(pol,slot,slot==='morning'?['p2','p3','p4']:['p2','p3','p4','p5']);
  const teams=[chosen.team];
  return {status:'CANDIDATES_READY',teams,strategies:Object.fromEntries(diversity.strategies.map(k=>[k,teams]))};
 }};
 const d={...deps,storage:f.storage,master,auto,skillValues:skills,diversity:fixedScreen,
  m1Lite:load('f4/f4-m1-lite-energy-v128.js'),cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
  weeklyOptimization:true,extraFoodRerank:true,independentStrategySearch:true,
  recipes:recipes.map(r=>({...r,strength70:1000})),
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:raw})}};
 const before=JSON.stringify([...f.storage.raw]);
 const cases=[
  ['2026-11-22T18:00:00+09:00',27,0],
  ['2026-11-22T23:00:00+09:00',27,0],
  ['2026-11-23T00:30:00+09:00',28,0],
  ['2026-11-22T17:30:00+09:00',26,5/9],
  ['2026-11-22T12:00:00+09:00',26,2*oracle(3/.45,.5).mean],
  ['2026-11-22T00:30:00+09:00',24,oracle((170/.45+200/.52+50/.58)/60,.5).mean]
 ];
 for(const [instant,index,casts] of cases){
  const ctx={...f.ctx,inventorySavedAt:instant,
   clock:clock.build(W,new Date(Date.parse(instant)+5*60000).toISOString()),
   inventoryValues:Object.fromEntries(core.FOOD.map(k=>[dict[k],0]))};
  const stock=JSON.stringify(ctx.inventoryValues);
  const actual=mid.reference(ctx,previous,identity,d);
  const unknown=mid.reference(ctx,previous,identity,{...d,skillValues:{...skills,averageIngredientEnergy:()=>null}});
  for(const result of [actual,unknown]){
   assert.equal(result.status,'PROVISIONAL',result.reason);
   assert.equal(result.anchorIndex,index);
   for(let i=0;i<=index;i++){
    assert.equal(result.slots[i].recipeId,previous.slots[i].recipeId);
    assert.deepEqual([...result.slots[i].team],previous.slots[i].teamIndices.map(n=>'p'+n));
   }
  }
  assert(Math.abs(actual.ingredientMagnetReferenceExpected-casts*24*(2863/20)*1.5)<.001,instant);
  assert(Math.abs(unknown.ingredientMagnetUnpricedExpected-casts)<.001,instant);
  assert.equal(actual.ingredientMagnetUnpricedExpected,0);
  assert.equal(unknown.ingredientMagnetReferenceExpected,0);
  assert.equal(actual.expectedRemainingEnergy,unknown.expectedRemainingEnergy);
  const zero=mid.reference({...ctx,player:{...ctx.player,bonuses:{[ctx.fields.field]:0}}},previous,identity,d);
  assert.equal(zero.status,'PROVISIONAL',zero.reason);
  assert(Math.abs(zero.ingredientMagnetReferenceExpected-casts*24*143.15)<.001);
  assert.deepEqual(JSON.parse(JSON.stringify(actual.slots)),JSON.parse(JSON.stringify(unknown.slots)));
  const ledger=mid.energySummary(actual.slots).remaining;
  assert(Math.abs(ledger.berry+ledger.meal+ledger.skill-actual.expectedRemainingEnergy)<.001);
  assert.equal(JSON.stringify(ctx.inventoryValues),stock);
  assert.equal(JSON.stringify([...f.storage.raw]),before);
 }
 // The truncated night's candidate is not scored as a current-week receipt,
 // but remains legal and may be chosen for next-week carry.
 const nightProfiles=[...raw.slice(2),{...raw[5],id:'p7'}].map(p=>({...p,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,berryEnergyPerHelp:p.id==='p6'?90:100}))}));
 assert(!auto.selectNight(nightProfiles,skills,4,50).includes(6));
 assert(auto.selectNight(nightProfiles,skills,4,50,143.15).includes(6));
 // Present, cap 1, normal collectible remainder and final night.
 raw[6].skillCode='Ingredient Magnet S (Present)';raw[6].skillSpecialty='Ingredients';
 for(const [instant,casts] of [['2026-11-22T17:30:00+09:00',oracle(.5/.45,.5,1).mean],
  ['2026-11-22T12:00:00+09:00',2*oracle(3/.45,.5,1).mean],['2026-11-23T00:30:00+09:00',0]]){
  const ctx={...f.ctx,inventorySavedAt:instant,
   clock:clock.build(W,new Date(Date.parse(instant)+5*60000).toISOString()),
   inventoryValues:Object.fromEntries(core.FOOD.map(k=>[dict[k],0]))};
  const result=mid.reference(ctx,previous,identity,d);
  assert.equal(result.status,'PROVISIONAL',result.reason);
  assert(Math.abs(result.ingredientMagnetReferenceExpected-casts*17*(2863/20)*1.5)<.001);
 }
 // Actual event adjustment + both EX fields at the last night: level/rate
 // remain valid and the in-week receipt is still zero (priced and unknown).
 raw[6].skillSpecialty='Skills';raw[6].selectedMainSkillLevel=6;
 const instant='2026-11-23T00:30:00+09:00';
 const eventId='pokesleep-tool:synthetic magnet boundary:'+W;
 const source={id:eventId,start:W,upstreamRevision:'fixed',
  verifiedEffects:{skillTrigger:1.5,skillLevel:1},verifiedTarget:{specialty:'Skills'},unknownEffects:false};
 for(const field of ['シアンの砂浜','ワカクサ本島EX','シアンの砂浜EX']){
  const ctx={...f.ctx,eventId,inventorySavedAt:instant,autoSleep:false,
   clock:clock.build(W,new Date(Date.parse(instant)+5*60000).toISOString()),
   fields:{...f.ctx.fields,field,source},savedBerrySetup:{types:['water','psychic','flying'],exEffect:'skill'},
   player:{...f.ctx.player,bonuses:{[field]:50}},
   inventoryValues:Object.fromEntries(core.FOOD.map(k=>[dict[k],0]))};
  const dd={...d,initial:true,storage:{getItem:()=>null},
   diversity,manualNights:Array.from({length:7},()=>[2,3,4,5,6])};
  for(const skillValues of [skills,{...skills,averageIngredientEnergy:()=>null}]){
   const result=mid.reference(ctx,null,identity,{...dd,skillValues});
   assert.equal(result.status,'PROVISIONAL',result.reason);
   assert.equal(result.ingredientMagnetReferenceExpected,0);
   assert.equal(result.ingredientMagnetUnpricedExpected,0);
   assert(result.slots[28].team.includes('p6'));
  }
 }

});

test('Maintenance 12-C: same-window stock is accepted through exactly 30 minutes and classified beyond',()=>{
 const f=make(),stamp=Date.parse(anchor),root=f.storage.getItem(store.key('plan',W,ID));
 for(const delta of [0,30*60000-1,30*60000]){
  const ctx={...f.ctx,clock:clock.build(W,new Date(stamp+delta).toISOString())};
  const result=build({...f,ctx});
  assert.equal(result.status,'PROVISIONAL',result.reason);
 }
 const proposal=build(f);
 for(const [savedAt,instant,detail] of [
  [anchor,new Date(stamp+30*60000+1).toISOString(),'AGE_EXCEEDED'],
  ['2026-11-18T11:55:00+09:00','2026-11-18T12:00:00+09:00','WINDOW_CHANGED'],
  ['invalid',now,'TIMESTAMP_INVALID'],
  ['2026-11-18T13:41:00+09:00',now,'TIMESTAMP_FUTURE'],
  ['2026-11-15T13:35:00+09:00',now,'WEEK_MISMATCH']
 ]){
  const ctx={...f.ctx,inventorySavedAt:savedAt,clock:clock.build(W,instant)};
  const blocked=build({...f,ctx});
  assert.equal(blocked.status,'BLOCKED');
  assert.equal(blocked.inventoryIssue,detail,blocked.reason);
  assert.equal(f.storage.getItem(store.key('plan',W,ID)),root);
  assert.equal(f.storage.getItem(mid.key(ctx)),null);
 }
 const expired={...f.ctx,clock:clock.build(W,new Date(stamp+30*60000+1).toISOString())};
 const rejected=mid.adopt(f.storage,expired,proposal,identity,COMMIT,recipes,expired.clock,store);
 assert.equal(rejected.inventoryIssue,'AGE_EXCEEDED');
 assert.equal(f.storage.getItem(mid.key(f.ctx)),null);
 const exact={...f.ctx,clock:clock.build(W,new Date(stamp+30*60000).toISOString())};
 const atLimit=mid.adopt(f.storage,exact,proposal,identity,COMMIT,recipes,exact.clock,store);
 assert.equal(atLimit.status,'ADOPTED',atLimit.reason);
 assert.equal(f.storage.getItem(store.key('plan',W,ID)),root);
 const refreshed={...expired,inventorySavedAt:expired.clock.asOf,inventoryRevision:'confirmed-again'};
 const next=mid.reference(refreshed,atLimit,identity,{...deps,storage:f.storage});
 assert.equal(next.status,'PROVISIONAL',next.reason);
 assert.equal(mid.adopt(f.storage,refreshed,next,identity,COMMIT,recipes,refreshed.clock,store).status,'ADOPTED');
});

test('F13 F5 Sunday active direct skill matches F4 ten-help collection and excludes the final overnight stock',()=>{
 const f=make(),at='2026-11-22T13:30:00+09:00';
 f.ctx.player.bonuses[f.ctx.fields.field]=0;
 const roster=profiles.map((p,i)=>({...p,carryLimit:40,berryEnergyPerItem:100,
  skillSpecialty:'Skills',skillCode:i===2?'Charge Strength S':null,selectedMainSkillLevel:i===2?1:null,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,berryItemsPerHelp:.5,
   berryCountPerBerryHelp:1,ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:i===2 ? .1 : 0}))}));
 const result=mid.reference({...f.ctx,clock:clock.build(W,at),inventorySavedAt:at},f.previous,identity,
  {...deps,storage:f.storage,skillValues:load('f1/f1-c-skill-values-v1.js'),
   roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:roster})}});
 assert.equal(result.status,'PROVISIONAL',result.reason);
 const noon=400*(oracle(1.5/.45,.1).mean+oracle(3/.45,.1).mean);
 const evening=3*400*oracle(2/.45,.1).mean;
 assert(Math.abs(mid.energySummary(result.slots).remaining.skill-noon-evening)<1e-9);
 assert(Math.abs(result.slots[27].energyForecast.spread.skill-evening)<1e-9);
 assert.equal(result.slots[28].energyForecast.spread.skill,0);
});

test('X02 two departures preserve collected contents, not automatic berries or observed apples',()=>{
 const f=make(),at='2026-11-21T18:00:00+09:00';
 const roster=profiles.map((p,i)=>({...p,carryLimit:4,berryEnergyPerItem:100,
  ratesByTeammateBonus:p.ratesByTeammateBonus.map(r=>({...r,
   berryItemsPerHelp:1,berryCountPerBerryHelp:2,berryEnergyPerHelp:100,
   ingredientCountsPerHelp:{apple:i===2||i===3?1:0},skillProbabilityPerEligibleHelp:0}))}));
 const catalog=recipes.map(r=>({...r,requirements:{apple:4}}));
 const run=(stay,apples)=>{
  const inventoryValues={...f.ctx.inventoryValues,[dict.apple]:apples};
  const c={...f.ctx,autoSleep:false,clock:clock.build(W,at),inventorySavedAt:at,inventoryValues};
  const plan=mid.reference(c,f.previous,identity,{...deps,storage:f.storage,recipes:catalog,
   manualNights:Array(7).fill(stay?[2,3,4,5,6]:[0,1,4,5,6]),
   roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:roster})}});
  assert.equal(plan.status,'PROVISIONAL',plan.reason);
  assert.equal(inventoryValues[dict.apple],apples);
  return plan.slots;
 };
 const lost=run(false,0),kept=run(true,0);
 // Each two-hour segment settles two 2-help and three 4-help pockets.
 const evening=3*((2/.45-2)*200*2+(2/.45-4)*200*3+1600);
 for(const rows of [lost,kept])assert(Math.abs(rows[23].energyForecast.spread.berry-evening)<1e-8);
 assert(lost[25].recipeId); // All twelve apples collected before departure.
 assert(kept[25].recipeId);
 assert(run(false,4)[25].recipeId);
});

test('19D inventory age includes 30 minutes, crosses only intermediate collections',()=>{
 for(const h of [10,12,15,18,20,22,24,31.5]){
  const end=Date.parse(W+'T00:00:00+09:00')+h*3600000;
  const c=clock.build(W,new Date(end).toISOString());
  assert.equal(mid.anchorIssue(c,end-1800000)?.inventoryIssue??null,
   [10,15,20,22].includes(h)?null:'WINDOW_CHANGED');
  assert.equal(mid.anchorIssue(c,end-1800001).inventoryIssue,'AGE_EXCEEDED');
  assert.equal(mid.anchorIssue(c,end),null);
 }
});
function initial19(at,options={},small=false){
 const f=make();
 f.storage.removeItem(store.key('plan',W,ID));
 const c={...f.ctx,inventorySavedAt:at,clock:clock.build(W,at),
  inventoryValues:{...f.ctx.inventoryValues,[dict.apple]:210},...options};
 const catalog=recipes.map((r,i)=>small&&i>0?{...r,requirements:{apple:8},strength70:100}:
  {...r,requirements:{apple:small?16:10},strength70:1000});
 const limited=profiles.map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(rate=>
  ({...rate,ingredientCountsPerHelp:{}}))}));
 const d={...deps,storage:f.storage,weeklyOptimization:true,recipes:catalog,
  auto:{...deps.auto,selectNight:()=>[2,3,4,5,6]},m1Lite:load('f4/f4-m1-lite-energy-v128.js'),
  cookingSkills:load('f4/f4-c-cooking-skills-v102.js'),
  roster:{adapt:()=>({status:'READY',sourceCommit:COMMIT,profiles:limited})}};
 // Force a feasible initial meal for this accounting test. In a free
 // search the pot can instead be saved for Sunday. Keep every later
 // decision subject to the ordinary stock and pot checks.
 if(small)d.diversity={selectStates:({states,count,rankEnergy})=>{
  const forced=states.filter(s=>s.slots.length===1&&s.slots[0].breakfastUsed);
  return {status:'FRONTIER_READY',states:(forced.length?forced:states)
   .sort((a,b)=>rankEnergy(b)-rankEnergy(a)).slice(0,count)};
 }};
 const run=(ctx,prev=null)=>mid.reference(ctx,prev,identity,{...d,initial:!prev});
 const save=(ctx,p)=>{
  assert.equal(p.status,'PROVISIONAL',p.reason);
  const v=mid.adopt(f.storage,ctx,p,identity,COMMIT,catalog,ctx.clock,store,dict);
  assert.equal(v.status,'ADOPTED',v.reason);
  const r=mid.read(f.storage,ctx,identity,COMMIT,catalog,ctx.clock,store);
  assert.equal(r.status,'ADOPTED',r.reason);
  return r;
 };
 return {c,run,save,storage:f.storage};
}
test('19C-M02 Monday initial seeds are per field, including zero, cooked and excluded time',()=>{
 for(const [hour,settings,pot,tasty] of [
  ['04:00',{},200,70],['04:10',{openingPotExtra:0},0,70],
  ['04:20',{openingTastyExtra:0},200,0],['04:30',{},200,70],
  ['04:30',{actualSkillOrigins:{potExtra:{at:W+'T04:30:00+09:00',value:0}}},0,70],
  ['04:30',{openingPotExtra:0,actualSkillOrigins:{potExtra:{at:W+'T04:30:00+09:00',value:17},
   tastyExtra:{at:W+'T04:30:00+09:00',value:9}}},0,9],['07:29',{},200,70],['07:30',{},200,70],['09:25',{openingPotExtra:0},0,70],
  ['11:59',{openingTastyExtra:0},200,0],['10:20',{breakfastStatus:'COOKED'},0,0],
  ['11:00',{breakfastStatus:'COOKED',openingPotExtra:20},20,0],['12:00',{},0,0]]){
  const {c,run,save}=initial19(W+'T'+hour+':00+09:00',settings);
  const p=run(c);
  assert.equal(p.status,'PROVISIONAL',p.reason);
  assert.deepEqual([...p.openingSeed],[pot,tasty]);
  if(settings.breakfastStatus)assert.equal(p.slots[1].recipeId,null);
  if(hour<'07:30'){
   assert.equal(p.slots[0].team.length,0);
   assert.equal(p.slots[0].energyForecast.taps.length,0);
   const again=run(c,save(c,p));
   assert.equal(again.status,'PROVISIONAL',again.reason);
   assert.deepEqual([...again.openingSeed],[pot,tasty]);
   save(c,again);
  }
 }
});
for(const h of ['07:30','12:00','18:00'])test('19B2-I01 initial meal at '+h+' is debited once',()=>{
 const {c,run,save}=initial19('2026-11-21T'+h+':00+09:00');
 const stock=JSON.stringify(c.inventoryValues);
 const p=run(c),i=p.anchorIndex;
 assert.equal(p.status,'PROVISIONAL',p.reason);
 assert.equal(p.breakfastUse.used[dict.apple],10);
 let prior=save(c,p);
 for(let j=0;j<2;j++){
  const q=run(c,prior);
  assert.equal(q.status,'PROVISIONAL',q.reason);
  assert.equal(q.slots[i].energyForecast.instant.meal,0);
  assert.equal(q.slots[i].energyForecast.knownBefore.meal,p.slots[i].energyForecast.instant.meal);
  assert.equal(mid.displayEnergy(q).values.meal,mid.displayEnergy(p).values.meal);
  assert.equal(q.slots.slice(i+1).filter(w=>w.recipeId).length,p.slots.slice(i+1).filter(w=>w.recipeId).length);
  prior=save(c,q);
 }
 const values={...c.inventoryValues,[dict.apple]:10};
 const at=new Date(Date.parse(c.inventorySavedAt)+60000).toISOString();
 assert.equal(run({...c,inventoryValues:values},prior).reason,'F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
 const fresh=run({...c,clock:clock.build(W,at),inventorySavedAt:at,inventoryRevision:'new',inventoryValues:values},prior);
 assert.equal(fresh.status,'PROVISIONAL',fresh.reason);
 assert.equal(fresh.slots.slice(i+1).filter(w=>w.recipeId).length,1);
 assert.equal(JSON.stringify(c.inventoryValues),stock);
});
test('19D final display night remains selectable with zero score, even after reload',()=>{
 const {c,run,save}=initial19('2026-11-23T01:00:00+09:00');
 const p=run(c);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 assert.equal(p.expectedRemainingEnergy,0);
 assert.equal(p.slots[28].team.length,5);
 const q=run(c,save(c,p));
 assert.equal(q.expectedRemainingEnergy,0);
 assert.equal(q.slots[28].energyForecast.taps.length,0);
});

test('19D verified legacy ownership, backup filtering and reset rollback',()=>{
 const {previous,storage:s}=make();
 const {raw}=s;
 Object.defineProperties(s,{length:{get:()=>raw.size},key:{value:i=>[...raw.keys()][i]}});
 const k=store.key('plan',W,ID),undo=store.key('undo',W,ID);
 const old=JSON.parse(previous.revision);
 delete old.collectionVersion;delete old.openingSeed;delete old.collectionCheck;
 for(const {energyForecast:e} of old.slots)
  for(const key of ['taps','knots','grants','effects','curve','check'])delete e[key];
 const records=()=>[...raw].map(([key,value])=>({key,value}));
 const owner={version:1,eventId:ID,weekStart:W,revision:old.revision};
 for(const key of ['player','inventory','skills','exclusions','actual','prep','event',store.SLEEP_GLOBAL])
  s.setItem(key,'unchanged');
 s.setItem(store.SHARED_UNDO,JSON.stringify({...owner,eventId:'other'}));
 const keep=new Map(raw);keep.delete(k);
 s.setItem(undo,JSON.stringify(owner));
 assert.equal(store.resetOldPlans(s),0);
 assert.equal(store.checkedPlans(records(),true).size,0);
 for(const invalid of ['{',JSON.stringify({...old,eventId:'other'}),JSON.stringify({...old,collectionVersion:2}),
  JSON.stringify({...old,expectedEnergy:20}),JSON.stringify({...old,slots:old.slots.slice(1)})]){
  s.setItem(k,invalid);
  assert.equal(store.resetOldPlans(s),0);
  assert.throws(()=>store.checkedPlans(records(),true));
  assert.equal(s.getItem(k),invalid);
 }
 s.setItem(k,JSON.stringify(old));
 for(const key of [store.UNDO_PENDING,store.BOX_PENDING]){
  s.setItem(key,'pending');
  assert.throws(()=>store.resetOldPlans(s));
  s.removeItem(key);
 }
 assert.deepEqual([...store.checkedPlans(records(),true)].sort(),[k,undo].sort());
 const before=new Map(raw),remove=s.removeItem;
 s.removeItem=key=>{if(key===k)throw Error('quota');remove(key);};
 assert.throws(()=>store.resetOldPlans(s),/quota/);
 assert.deepEqual(raw,before);
 s.removeItem=key=>{remove(key);if(key===undo)s.setItem(k,previous.revision);};
 assert.throws(()=>store.resetOldPlans(s));
 assert.equal(s.getItem(k),previous.revision);
 s.removeItem=remove;
 s.setItem(k,JSON.stringify(old));
 assert.equal(store.resetOldPlans(s),2);
 assert.equal(store.resetOldPlans(s),0);
 assert.deepEqual(raw,keep);
});

test('19B2-I01 spending the last sixteen apples leaves none until a new observation',()=>{
 for(const h of ['07:30','12:00','18:00']){
  // The initial +20 is the only way to fit the 16-apple recipe.
  // Sunday pot 14 holds one 8-apple dish. There is no food production.
  const {c,run,save}=initial19('2026-11-21T'+h+':00+09:00',{openingPotExtra:20},true);
  c.player.pot=7;c.inventoryValues[dict.apple]=16;
  const p=run(c),i=p.anchorIndex;
  assert.equal(p.status,'PROVISIONAL',p.reason);
  assert.equal(p.slots[i].recipeId,'recipe_0');
  assert.equal(p.breakfastUse.used[dict.apple],16);
  let prev=save(c,p);
  for(let j=0;j<2;j++){
   const q=run(c,prev);
   assert.equal(q.status,'PROVISIONAL',q.reason);
   assert.equal(q.slots.slice(i+1).filter(w=>w.recipeId).length,0);
   prev=save(c,q);
  }
  const stamp=new Date(Date.parse(c.inventorySavedAt)+60000).toISOString();
  const next=run({...c,inventoryRevision:'restocked',inventorySavedAt:stamp,
   clock:clock.build(W,stamp),openingPotExtra:null},prev);
  assert.equal(next.status,'PROVISIONAL',next.reason);
  assert.equal(next.slots.slice(i+1).filter(w=>w.recipeId).length,2);
  assert.equal(c.inventoryValues[dict.apple],16);
 }
});

// Generated offline with the released v158 F4 and v196 F5 writers, using
// six synthetic individuals. Only plan fields and pseudonymous IDs remain.
test('19E1-I02 genuine unforecast weekly history and the inherited prefix reset together',()=>{
 const [weekly,partial]=require('./fixtures/v158-v196-plans.json');
 for(const both of [false,true]){
  const owner=both?partial:weekly;
  const {weekStart,eventId,revision}=owner;
  const k=store.key('plan',weekStart,eventId),l=mid.key(owner);
  const undo=store.key('undo',weekStart,eventId);
  const before=new Map([[k,JSON.stringify(weekly)],[undo,JSON.stringify({version:1,weekStart,eventId,revision})],
   [store.SHARED_UNDO,JSON.stringify({version:1,weekStart,eventId:'other',revision})]]);
  if(both)before.set(l,JSON.stringify(partial));
  const records=()=>[...before].map(([key,value])=>({key,value}));
  const keys=both?[k,l,undo]:[k,undo];
  const storage={get length(){return before.size;},key:i=>[...before.keys()][i],
   getItem:k=>before.get(k)??null,removeItem:k=>before.delete(k)};
  for(const invalid of [{...weekly,collectionVersion:2},{...weekly,scoreModel:null},
    {...weekly,openingSeed:[200,70]},{...weekly,inputBasis:{}},{...weekly,revision:''}]){
   before.set(k,JSON.stringify(invalid));
   assert.throws(()=>store.checkedPlans(records(),true));
   assert.equal(store.resetOldPlans(storage),0);
  }
  before.set(k,JSON.stringify(weekly));
  assert.deepEqual([...store.checkedPlans(records(),true)].sort(),keys.sort());
  assert.equal(store.resetOldPlans(storage),keys.length);
  assert.deepEqual([...before.keys()],[store.SHARED_UNDO]);
 }
});

test('19E1-I03/I04/I05 same rejection on read, restore, replan and adoption, including display links',()=>{
 const f=make(),root=f.previous.plan;
 const rows=identity.ids.map((_,i)=>({pokemon:'Test',level:50,skillLevel:5,nickname:'n'+(i===3?2:i)}));
 const refs={...identity,rows,boxRaw:JSON.stringify({version:1,items:rows})};
 f.storage.setItem('pokesleep-strategy-e7-box-v1',refs.boxRaw);
 Object.assign(root,store.displaySnapshot(root.slots,refs));
 assert.equal(root.displayTeams[2][0],root.displayTeams[2][1]); // two IDs, one display
 f.previous.revision=sealRoot(f);
 const proposal=build(f);
 const adopt=p=>mid.adopt(f.storage,f.ctx,p,refs,COMMIT,recipes,f.ctx.clock,store);
 const read=()=>mid.read(f.storage,f.ctx,refs,COMMIT,recipes,f.ctx.clock,store);
 assert.equal(adopt({...proposal,generation:undefined}).status,'BLOCKED');
 const undo=store.key('undo',W,ID);
 const before=new Map(f.storage.raw);
 for(const mismatch of [undo,store.SHARED_UNDO]){
  f.ctx.undoWrites=revision=>[undo,store.SHARED_UNDO].map(k=>[k,null,JSON.stringify({
   version:1,eventId:ID,weekStart:W,revision:k===mismatch?'foreign':revision,boxCaptured:false,blocked:[]
  })]);
  assert.equal(adopt(proposal).status,'BLOCKED');
  assert.deepEqual(f.storage.raw,before);
 }
 delete f.ctx.undoWrites;
 assert.equal(adopt(proposal).status,'ADOPTED');
 const k=mid.key(f.ctx),raw=f.storage.getItem(k);
 const records=()=>[...f.storage.raw].map(([key,value])=>({key,value}));
 assert.equal(store.checkedPlans(records(),true).size,0);
 const fresh=read();
 const next=mid.reference(f.ctx,fresh,refs,{...deps,storage:f.storage});
 assert.equal(next.status,'PROVISIONAL',next.reason);
 const mutations=[
  p=>p.slots[0].remainingHours=1,p=>p.prepForecastFrom='invalid',p=>p.boxAdjustedCredit=0,
  p=>p.version=99,p=>delete p.revision,p=>p.revision='  ',p=>delete p.collectionVersion,
  p=>p.rootPlanRevision='foreign',p=>p.rootCheck='bad',p=>delete p.displayTeams,
  p=>p.slots.forEach(w=>delete w.energyForecast),
  ...[2,next.anchorIndex,next.anchorIndex+1].flatMap(i=>[
   p=>p.displayTeams[i][0]=p.displayTeams[i][2],p=>p.displayTeams[i][0]=-999,
   p=>p.displayTeams[i][0]=999,p=>p.displayTeams[i].reverse()])
 ];
 for(const mutate of mutations){
  const p=JSON.parse(raw);mutate(p);
  const bad=JSON.stringify(p);assert.notEqual(bad,raw);
  f.storage.setItem(k,bad);
  assert.equal(read().status,'BLOCKED');
  assert.throws(()=>store.checkedPlans(records(),true));
  assert.equal(mid.reference(f.ctx,{...fresh,plan:p,revision:bad},refs,{...deps,storage:f.storage}).status,'BLOCKED');
  assert.equal(adopt({...next,baseRaw:bad,expectedPartialRaw:bad}).status,'BLOCKED');
  assert.equal(f.storage.getItem(k),bad);
 }
 f.storage.setItem(k,raw);
 rows[2].level=55;
 assert.equal(read().status,'ADOPTED');
 assert.equal(store.displayAt(read().plan,2,0,root).level,50);
 assert.equal(adopt(next).status,'ADOPTED');
 root.displayIndividuals.reverse();
 sealRoot(f);
 assert.equal(read().status,'BLOCKED');
 assert.throws(()=>store.checkedPlans(records(),true));
});

test('19E2-I01 only numerical dust may cross an extra-food integer boundary',()=>{
 const m=load('f4/f4-m1-lite-energy-v128.js');
 const policy=m.extraFoodPolicy(['apple'],{apple:84});
 for(const keep of [0,2])for(const [free,n] of [[6-1e-9,5],[6-Number.EPSILON*4,6],[6,6],[6+1e-9,6]]){
  const stock={apple:free+keep};
  assert.equal(policy.consume(stock,{apple:keep},{size:0,requirements:{apple:0}},new Map([[0,1]]),7,false,false),84*n);
  assert(stock.apple>=keep&&Math.abs(stock.apple-keep-free+n)<1e-12);
 }
});

test('19E3B1-I03 first inventory refresh is not a new observation or a meal',()=>{
 const stamp=time=>W+'T'+time+'+09:00';
 const start=stamp('04:10:00');
 for(const [time,pot,tasty,extra,want] of [
  ['04:10:00',0,null,{},[0,70]],['04:10:00.001',10,null,{},[10,70]],
  ['04:11:00',null,0,{},[200,0]],['04:11:00',0,0,{},[0,0]],
  ['04:11:00',10,null,{openingTastyExtra:0},[10,0]],
  ['04:11:00',10,null,{openingPotExtra:0},[0,70]],
  ['04:11:00',10,null,{conditionRevision:'other'},[200,70]],
  ['07:30:00',10,0,{breakfastStatus:'UNCOOKED'},[10,0]],
  ['07:30:00',10,20,{breakfastStatus:'COOKED'},[0,0]],
  ['12:00:00',10,20,{},[0,0]]
 ]){
  const {c,storage,run}=initial19(start);
  assert.equal(store.saveSkills(storage,c,{potExtra:pot,tastyExtra:tasty}).status,'SAVED');
  const at=stamp(time),next={...c,inventoryRevision:'new',inventorySavedAt:at,clock:clock.build(W,at),...extra};
  const origins=store.readSkillOrigins(storage,next);
  for(const v of Object.values(origins))assert.equal(v.at,start);
  const raw=JSON.stringify(next.inventoryValues);
  const p=run({...next,actualSkillOrigins:origins});
  assert.equal(p.status,'PROVISIONAL',p.reason);
  assert.deepEqual([...p.openingSeed],want,time);
  assert.equal(JSON.stringify(next.inventoryValues),raw);
 }
});
test('19E3B1-I03 blank returns to automatic, explicit discard removes only its origin',()=>{
 const {c,run,storage}=initial19(W+'T12:03:00+09:00');
 const blank={potExtra:null,tastyExtra:null};
 assert.equal(store.saveSkills(storage,c,{potExtra:10,tastyExtra:0}).status,'SAVED');
 assert.equal(store.saveSkills(storage,c,blank,['potExtra']).status,'SAVED');
 const at=W+'T12:05:00+09:00';
 const next={...c,inventoryRevision:'fresh',inventorySavedAt:at,clock:clock.build(W,at)};
 const origins=store.readSkillOrigins(storage,next);
 assert.equal(origins.potExtra.auto,true);
 assert.equal(store.readSkills(storage,next).potExtra,null);
 const values=actualSkillOrigins=>[...run({...next,actualSkillOrigins}).openingSeed];
 assert.deepEqual(values(origins),[10,0]);
 assert.deepEqual(values({potExtra:{value:10,at,legacy:true},tastyExtra:{value:50,at:W+'T12:06:00+09:00'}}),[0,0]);
 assert.equal(store.saveSkills(storage,next,blank,['potExtra'],true).status,'SAVED');
 const cleared=store.readSkillOrigins(storage,next);
 assert.equal(cleared.potExtra,undefined);
 assert.equal(cleared.tastyExtra.at,c.inventorySavedAt);
 assert.deepEqual(values(cleared),[0,0]);
});

test('R5G priority: saved adoption, event evaluator and preparation precede event access',()=>{
 const f=make(),calls=[];
 f.ctx.fields.source='official';
 f.ctx.openingPotExtra=201;
 const d={...deps,storage:f.storage};
 assert.equal(mid.reference.length,3);
 assert.equal(mid.reference(f.ctx,f.previous,identity,d).reason,'F5_M1_EVENT_EVALUATOR_REQUIRED');
 d.m1Lite={event(){calls.push(this);return {reason:'event rejected'}}};
 d.cookingSkills={};
 const reason=()=>mid.reference(f.ctx,f.previous,identity,d).reason;
 assert.equal(reason(),'F5_PREP_SKILL_INPUT_INVALID');
 assert.equal(calls.length,0);
 f.ctx.openingPotExtra=200;
 assert.equal(reason(),'event rejected');
 assert.equal(calls[0],d.m1Lite);
 f.storage.setItem(mid.key(f.ctx),'{}');
 assert.equal(reason(),'F5_LATEST_ADOPTION_NOT_LOADED');
 assert.equal(calls.length,1);
});
test('R5G keys: missing optionals are absent on a regular frozen proposal',()=>{
 const f=make(),p=build(f);
 assert.equal(p.status,'PROVISIONAL');
 assert(Object.isFrozen(p));
 for(const k of ['initial','firstAnchorIndex','breakfastUse','earlyBreakfast','eventOmissions','m1Reference'])
  assert.equal(Object.hasOwn(p,k),false,k);
 assert.equal(p.expectedPartialRaw,null);
 assert.equal(p.baseRaw,f.previous.revision);
 assert.equal(p.writesSavedData,false);
});
test('R5G breakfast: a repeated snapshot spends the early meal exactly once',()=>{
 const {c,run,save}=initial19('2026-11-21T07:30:00+09:00',{openingPotExtra:20},true);
 c.player.pot=7;c.inventoryValues[dict.apple]=24;
 const p=run(c),a=save(c,p),q=run(c,a);
 assert.equal(p.breakfastUse.used[dict.apple],16);
 assert.equal(q.status,'PROVISIONAL',q.reason);
 assert.equal(q.slots.slice(p.anchorIndex+1).filter(w=>w.recipeId).length,1);
 assert.equal(c.inventoryValues[dict.apple],24);
});
test('R5G storage: another tab changed the adoption, reject without writes',()=>{
 const f=make(),p=build(f);
 f.storage.setItem(mid.key(f.ctx),'other');
 const before=[...f.storage.raw];
 const r=mid.adopt(f.storage,f.ctx,p,identity,COMMIT,recipes,f.ctx.clock,store,dict);
 assert.equal(r.reason,'F5_ADOPTION_CHANGED_SINCE_REVIEW');
 assert.deepEqual([...f.storage.raw],before);
});

test('R5 breakfast replies use the stored mark and actual window, independent of worker initial',()=>{
 const {context,stamp}=breakfastFixture();
 const slots=[{}, {recipeId:null,energyForecast:{before:{meal:0},instant:{meal:0},spread:{meal:0}}}];
 const mark={v:1,status:'COOKED'},prior={slots},marked={slots,earlyBreakfast:mark};
 for(const [p,t,answer,index,choice,keep] of [
  [null,'07:10:00','COOKED',0,'COOKED',true],
  [null,'07:10:00','UNCOOKED',0,'UNCOOKED',false],
  [null,'08:00:00','COOKED',1,'COOKED',false],
  [prior,'08:00:00','COOKED',1,null,false],
  [prior,'07:10:00','UNCOOKED',0,'UNCOOKED',false],
  [marked,'07:10:00','UNCOOKED',0,'COOKED',true],
  [marked,'12:00:00',null,2,'COOKED',true],
  [null,'12:00:00','COOKED',2,null,false]]){
  const c=context(stamp(t),answer);
  const draft={slots,anchorIndex:index,initial:!!p,breakfastStatus:choice};
  assert.equal(mid.matchesBreakfast(c,p,draft),!keep,t);
  assert.equal(mid.matchesBreakfast(c,p,{...draft,earlyBreakfast:mark}),keep,t);
 }
});

test('R5 F5 pinned combinations and later M1 recipe validation are separate',()=>{
 for(const [size,count,m1,missing] of [[19,78,false],[19,78,true],[20,81,true],[20,81,false],
  [19,81,true],[20,78,true],[20,77,false],[20,82,true],[18,78,false],[21,81,true],[20,81,true,true]]){
  const f=make(),before=[...f.storage.raw],foods=core.FOOD.slice(0,size);
  if(size===21)foods.push('extra');
  const ingredients=Object.fromEntries(foods.map(k=>[k,'F5_NAME_'+k]));
  f.ctx.inventoryValues=Object.fromEntries(foods.map(k=>[ingredients[k],k==='apple'?25:0]));
  const rows=Array.from({length:count},(_,i)=>({...recipes[i%81],id:'recipe_'+i,strength70:missing&&!i?undefined:1000}));
  let normalized=0;
  const base={...core,FOOD:foods,normalizeRecipes(r){normalized++;return core.normalizeRecipes(r)}};
  const d={...deps,storage:f.storage,base,master:{ingredients},recipes:rows};
  if(m1)Object.assign(d,{m1Lite:load('f4/f4-m1-lite-energy-v128.js'),cookingSkills:load('f4/f4-c-cooking-skills-v102.js')});
  const p=mid.reference(f.ctx,f.previous,identity,d);
  const paired=size===19&&count===78||size===20&&count===81;
  const expected=!paired?'F5_PINNED_CATALOG_INPUT_REQUIRED':
   m1&&(count!==81||missing)?'F5_M1_LV70_RECIPES_UNVERIFIED':'PROVISIONAL';
  assert.equal(p.reason??p.status,expected,[size,count,m1,missing].join('/'));
  assert.equal(normalized,paired?1:0);
  assert.deepEqual([...f.storage.raw],before);
 }
});

test('M42 display keeps prior credits once and excludes the uncollected last night',()=>{
 const host=require('./collection-host.cjs');
 const slots=clock.build(W,now).windows.map(w=>({...w}));
 host.seedForecast(slots);
 const plan={weekStart:W,stage:'F5_REMAINING_V119',slots,firstAnchorIndex:26,
  anchorIndex:27,anchorAt:slots[27].startsAt,inventorySavedAt:slots[27].startsAt};
 for(const [i,w] of slots.entries()){
  w.windowPhase=i<27?'PAST_FORECAST_ONLY':i===27?'ACTIVE_REMAINDER':'FUTURE_FORECAST';
  if(i<26)delete w.energyForecast;
 }
 const past=slots[26].energyForecast,active=slots[27].energyForecast;
 past.before=null;
 past.knownBefore={berry:2,meal:10,skill:1};
 past.spread.berry=past.taps[0][1]=3;
 active.instant.meal=20;
 active.spread.berry=active.taps[0][1]=4;
 host.PokeCollection.seal(slots.slice(26));
 assert.deepEqual({...mid.displayEnergy(plan).values},{berry:9,meal:30,skill:1});
 assert.deepEqual({...mid.energySummary(slots,plan).remaining},{berry:4,meal:20,skill:0});
 active.spread.berry=active.taps[0][1]=6;
 host.PokeCollection.seal(slots.slice(26));
 assert.equal(mid.displayEnergy(plan).values.berry,11);
 delete slots[26].energyForecast;
 delete slots[27].energyForecast;
 slots[27].windowPhase='PAST_FORECAST_ONLY';
 const last=slots[28];
 last.windowPhase='ACTIVE_REMAINDER';
 last.energyForecast.before=null;
 host.PokeCollection.seal([last]);
 Object.assign(plan,{anchorAt:last.startsAt,inventorySavedAt:last.startsAt,firstAnchorIndex:28,anchorIndex:28});
 assert.equal(mid.displayEnergy(plan).period,'作戦期間');
 assert.deepEqual({...mid.displayEnergy(plan).values},{berry:0,meal:0,skill:0});
 last.energyForecast.spread.berry=1;
 assert.equal(mid.displayEnergy(plan).values,null);
});

// M44: one 8-apple recipe, no food production. The stock permits exactly
// one meal per eight apples. Calendar dates and expectations are JST.
function earlyFixture(){
 const {f,d,context,catalog}=breakfastFixture(),storage=f.storage;
 d.scope={scopedKey:()=> 'stock'};
 const stamp=(day,t)=>'2026-11-'+(16+day)+'T'+t+'+09:00';
 function input(day,t='06:00:00',breakfastStatus='COOKED',n=144){
  const at=stamp(day,t),c=context(at,breakfastStatus);
  c.player.pot=8;c.inventoryValues[dict.apple]=n;
  return {...c,teamModel:d,inventoryRevision:'e2:'+at,actualSkillOrigins:{},openingPotExtra:null,openingTastyExtra:null};
 }
 const propose=(c,p=null)=>mid.reference(c,p,identity,{...d,initial:!p});
 const adopt=(c,r,at=c.clock)=>mid.adopt(storage,c,r,identity,COMMIT,catalog,at,store,dict);
 function save(c,p){
  const timeline={version:2,weekStart:W,eventId:ID,currentInventory:{weekStart:W,values:c.inventoryValues,
   savedAt:c.inventorySavedAt,revision:c.inventoryRevision}};
  storage.setItem('stock',JSON.stringify(timeline));
  c.breakfastObservedAt=Date.parse(p.plan.anchorAt)+1;
  c.breakfastProof=mid.breakfastProof(c,p.plan,timeline,null,c.breakfastObservedAt);
  return c;
 }
 function accept(c,r){
  assert.equal(r.status,'PROVISIONAL',r.reason);
  assert.equal(mid.matchesBreakfast(c,JSON.parse(r.baseRaw),r),true);
  const a=adopt(c,r);assert.equal(a.status,'ADOPTED',a.reason);
  const loaded=mid.read(storage,c,identity,COMMIT,catalog,c.clock,store);
  assert.equal(loaded.status,'ADOPTED',loaded.reason);
  return loaded;
 }
 return {input,save,propose,adopt,accept,storage};
}
test('M44 JST table: first and repeated choices, shelf life and boundary crossing',()=>{
 const {input,propose,adopt}=earlyFixture();
 for(let day=0;day<7;day++){
  for(const t of ['03:59:59','04:00:00','07:29:59','07:30:00','07:30:01','12:00:00','18:00:00']){
   const c=input(day,t,null),early=t>='04'&&t<'07:30';
   assert.equal(mid.earlyDay(c.clock),early?day:-1);
   assert.equal(mid.canConfirmBreakfast(c.clock,c.inventorySavedAt),early||day===0&&t>='07:30'&&t<'12');
   if(early)for(const p of [null,{}]){
    const r={anchorIndex:day*4,breakfastStatus:'UNCOOKED'};
    assert(mid.matchesBreakfast(c,p,r));
    assert(!mid.matchesBreakfast(c,p,{...r,breakfastStatus:'COOKED'}));
   }
  }
 }
 const c=input(1,'03:59:59',null),r=propose(c);
 const four=input(1,'04:00:00').clock;
 assert.equal(r.status,'PROVISIONAL');assert.equal(adopt(c,r,four).status,'BLOCKED');
 assert.equal(propose({...c,clock:four,breakfastStatus:'COOKED'}).reason,'F5_BREAKFAST_SAVE_REQUIRED');
 const last=input(1,'07:29:59'),p=propose(last);
 assert.equal(adopt(last,p,input(1,'07:30:00').clock).status,'BLOCKED');
 for(const [t,issue] of [['05:59:59','TIMESTAMP_FUTURE'],['06:30:00',undefined],['06:30:01','AGE_EXCEEDED']])
  assert.equal(mid.anchorIssue(input(1,t).clock,Date.parse(input(1).inventorySavedAt))?.inventoryIssue,issue);
});
test('M44 Tue 06:00: one lunch, no second debit, no Monday seed, sleep stays live',()=>{
 for(const n of [0,8,144])for(const done of [false,true]){
  const {input,propose,accept}=earlyFixture();
  const c=input(1,'06:00:00',done?'COOKED':'UNCOOKED',n),r=propose(c);
  assert.equal(r.status,'PROVISIONAL',r.reason);
  const [sleep,am,noon]=r.slots.slice(4,7);
  assert.equal(r.anchorIndex,4);assert.equal(sleep.remainingHours,1.5);
  assert.equal(am.team.length,5);assert.equal(sleep.team.length,5);
  assert.deepEqual([...r.openingSeed],[0,0]);
  assert.equal(sleep.energyForecast.taps.length,1);
  assert.equal(sleep.energyForecast.taps[0][0],7.5);
  assert.equal(am.energyForecast.instant.meal,n&&!done?1100:0);
  assert.equal(noon.energyForecast.instant.meal,n>=16||done&&n?1100:0);
  const sum=mid.energySummary(r.slots,r);
  assert.equal(sum.remaining.meal,n===144?(done?20200:21300):n?1100:0);
  assert.equal(sum.weekly,null);assert.equal(c.inventoryValues[dict.apple],n);
  assert.deepEqual([r.slots.length,c.clock.mealOpportunities,c.clock.collections.length],[29,21,56]);
  console.log('M44 stock',JSON.stringify({n,done,am:am.recipeId,noon:noon.recipeId,sleep:sleep.energyForecast.taps,
   hours:sleep.remainingHours,remaining:sum.remaining,rounded:r.expectedRemainingEnergy,seed:r.openingSeed}));
  const a=accept(c,r);assert.equal(a.plan.earlyDays,done?2:undefined);
  if(done){
   const repeat=propose({...c,breakfastStatus:null},a);
   assert.equal(repeat.slots[5].recipeId,null);
   assert.equal(repeat.slots[6].recipeId,noon.recipeId);
   assert.equal(repeat.expectedRemainingEnergy,r.expectedRemainingEnergy);
   accept(c,repeat);
  }
 }
});
test('M44 settle once, keep origin and seals across active, noon, gaps and Sunday',()=>{
 const {input,propose,accept,adopt,save,storage}=earlyFixture();
 const first=input(0);let p=accept(first,propose(first));
 const collection=require('./collection-host.cjs').PokeCollection;
 for(const [day,mask] of [[1,2],[2,6],[4,22],[6,86]]){
  const c=save(input(day),p),i=day*4+1,w=p.slots[i];
  const raw=storage.getItem(mid.key(c));
  const before=propose({...c,breakfastStatus:null},p);
  assert.equal(before.breakfastStatus,'UNCOOKED');
  assert.equal(before.slots[i].energyForecast.instant.meal,day===6?1600:1100);
  const r=propose(c,p);
  assert.equal(r.status,'PROVISIONAL',r.reason);
  assert.equal(r.earlyDays,mask);assert.equal(r.earlyBreakfast.status,'COOKED');
  assert.equal(r.firstAnchorIndex,0);assert.equal(r.slots[i].recipeId,w.recipeId);
  assert.equal(r.slots[i].energyForecast.before.meal,w.energyForecast.instant.meal);
  assert.equal(r.slots[i].energyForecast.instant.meal,0);
  for(const change of [q=>q.earlyDays|=1,q=>q.slots[i].energyForecast.before.meal++,q=>q.anchorEffects.pot=[[200,1]]]){
   const q=structuredClone(r);change(q);collection.seal(q.slots);
   assert.equal(adopt(c,q).status,'BLOCKED');
   assert.equal(storage.getItem(mid.key(c)),raw);
  }
  p=accept(c,r);
  for(const mask of [0,1,128,3.5,'2',null]){
   const bad={...p.plan,earlyDays:mask};bad.collectionCheck=collection.planCheck(bad);
   assert(!collection.validPlan(bad));
  }
  const later=input(day,day===1?'07:40:00':'12:10:00',null);
  const next=propose(later,p);
  assert.equal(next.slots[i].energyForecast.before.meal,w.energyForecast.instant.meal);
  p=accept(later,next);
  console.log('M44 history',JSON.stringify({day,mask,meal:w.energyForecast.instant.meal,
   later:later.inventorySavedAt,display:mid.displayEnergy(p.plan)}));
 }
});
test('M44 known morning at risk: reset once, explicit zero, same-count save and failed writes',()=>{
 for(const day of [1,6]){
  const {input,propose,accept,adopt,storage,save}=earlyFixture();
  const first={...input(day,'05:55:00',null),openingPotExtra:10,openingTastyExtra:20};
  const p=accept(first,propose(first)),c=input(day),key=mid.key(c);
  assert.equal(propose(c,p).reason,'F5_BREAKFAST_SAVE_REQUIRED');
  save(c,p);
  const zero=propose({...c,openingPotExtra:8,openingTastyExtra:0},p);
  assert.equal(zero.openingSkills.pot.expected,8);assert.equal(zero.openingSkills.tasty.expected,0);
  const r=propose(c,p),expected=day===6?10:14;
  assert.equal(r.openingSkills.pot.expected,0);
  assert.equal(r.openingSkills.tasty.expected,expected);
  const put=storage.setItem;
  storage.setItem=()=>{throw Error('quota')};
  assert.equal(adopt(c,r).status,'BLOCKED');storage.setItem=put;
  assert.equal(storage.getItem(key),p.revision);
  const saved=accept(c,r),again=propose({...c,breakfastStatus:null},saved);
  assert.equal(again.openingSkills.tasty.expected,expected);
  assert.equal(again.slots[day*4+1].energyForecast.before.meal,day===6?2000:1300);
  console.log('M44 odds',JSON.stringify({day,expected,opening:r.openingSkills,repeat:again.openingSkills,manual:zero.openingSkills}));
 }
});
