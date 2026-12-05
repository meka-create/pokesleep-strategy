'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const load=p=>{
 const env={module:{exports:{}},globalThis:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),
  env,{filename:p,timeout:20000});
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
 skillValues:{skillValue:()=>({status:'BASE_VALUE_ONLY'})},
 snapshot:{upstream:{commit:COMMIT}},traits:{},legal:{},rates:{},store};
function make(){
 const raw=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],
  [store.LEDGER,identity.ledgerRevision]]);
 const storage={getItem:k=>raw.has(k)?raw.get(k):null,
  setItem:(k,v)=>raw.set(k,v),removeItem:k=>raw.delete(k),raw};
 const wk=clock.build(W,now);
 const ctx={status:'CONTEXT_READY',weekStart:W,eventId:ID,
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
  eventId:ID,slots};
 const rootRaw=JSON.stringify(full);
 storage.setItem(store.key('plan',W,ID),rootRaw);
 const previous={status:'STALE_ADOPTED',plan:full,slots,revision:rootRaw};
 return {storage,ctx,previous};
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
 assert.equal(mid.read(f.storage,f.ctx,identity,COMMIT,recipes,f.ctx.clock,store).status,'ADOPTED');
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
 const html=read('e7-preview/U3_Strategy_UI_20261109_v50_E7.html');
 const ui=read('e7-preview/e7-f4c-integrated-v112.js');
 const sw=read('e7-preview/e7-sw-v50.js');
 const del=read('e7-preview/e7-event-delete-v71.js');
 assert(html.includes('../f5/f5-midweek-v119.js'));
 assert(ui.includes('mid.reference(')&&ui.includes('mid.adopt(')&&ui.includes('mid.read('));
 assert(ui.includes('PAST_FORECAST_ONLY'));
 assert(sw.includes('../f5/f5-midweek-v119.js'));
 assert(del.includes("F5+week+':'+encoded"));
 assert(!read('index.html').includes('f5-midweek-v119'));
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

test('M3 v132: changing saved prep preference during F5 review cannot overwrite history or partial sidecar',()=>{
 const f=make();
 f.ctx={...f.ctx,prepPreferenceRevision:'saved-prep-1'};
 const draft=build(f);
 assert.equal(draft.status,'PROVISIONAL',draft.reason);
 const rootBefore=f.storage.getItem(store.key('plan',W,ID));
 const contextChanged={...f.ctx,prepPreferenceRevision:'saved-prep-2'};
 const old=f.storage.getItem(mid.key(f.ctx));
 const denied=mid.adopt(f.storage,contextChanged,draft,identity,COMMIT,
  recipes,contextChanged.clock,store);
 assert.equal(denied.status,'BLOCKED');
 assert.equal(denied.reason,'F5_PROPOSAL_CONTEXT_CHANGED');
 assert.equal(f.storage.getItem(mid.key(f.ctx)),old);
 assert.equal(f.storage.getItem(store.key('plan',W,ID)),rootBefore);
});

test('M4 v133 F5: 3 stored prep categories with single curry week remain re-plannable',()=>{
 const f=make(),projector=load('f3/f3-m4-food-preference-v133.js');
 const all={categories:['curry','salad','dessert'],
  selectedRecipes:{curry:'recipe_1',salad:'unrelated_salad',dessert:'unrelated_dessert'},
  targetCounts:{curry:2,salad:2,dessert:2},food:'curry'};
 const projected=projector.project(all);
 assert.equal(projected.status,'READY',projected.reason);
 assert.deepEqual(Object.keys(projected.selectedRecipes),['curry']);
 const result=mid.reference(f.ctx,f.previous,identity,{...deps,
  storage:f.storage,prepPreference:projected});
 assert.equal(result.status,'PROVISIONAL',result.reason);
 assert.equal(result.slots.length,29);
 assert.equal(result.pastEvidence,'UNOBSERVED_ADOPTED_FORECAST_ONLY');
 assert.equal(f.storage.getItem(mid.key(f.ctx)),null,'F5 preview must not auto-save');
 // Raw, unprojected categories must still fail: only the event-valid
 // subset is passed by the UI, not a weaker cooking gate inside F5.
 const unfiltered=mid.reference(f.ctx,f.previous,identity,{...deps,
  storage:f.storage,prepPreference:{
   selectedRecipes:all.selectedRecipes,targetCounts:all.targetCounts}});
 assert.equal(unfiltered.reason,'F5_PREFERRED_RECIPES_INVALID');
});

test('v159: legacy has no invented weekly forecast; remaining breakdown matches ranking energy',()=>{
 const f=make(),p=build(f);assert.equal(p.status,'PROVISIONAL',p.reason);
 const s=mid.energySummary(p.slots);assert.equal(s.weekly,null);assert(s.remaining);
 assert(Math.abs(Object.values(s.remaining).reduce((a,b)=>a+b,0)-p.expectedRemainingEnergy)<0.001);
});
test('v159: elapsed predictions survive consecutive replans without double counting',()=>{
 const f=make(),zero={berry:0,meal:0,skill:0};
 for(const [i,w] of f.previous.slots.entries())w.energyForecast={
  version:1,from:w.startsAt,before:{...zero},
  instant:{berry:i?10:0,meal:w.recipeId?100:0,skill:i?5:0},
  spread:{berry:i?60:0,meal:0,skill:0}};
 const root=JSON.stringify(f.previous.plan);f.previous.revision=root;
 f.storage.setItem(store.key('plan',W,ID),root);
 const p=build(f);assert.equal(p.status,'PROVISIONAL',p.reason);
 const ix=p.anchorIndex,a=p.slots[ix],before=a.energyForecast.before;
 assert.equal(before.meal,100);assert.equal(before.skill,5);
 const prior=f.previous.slots[ix],fraction=(Date.parse(p.anchorAt)-Date.parse(prior.startsAt))/
  (Date.parse(prior.endsAt)-Date.parse(prior.startsAt));
 assert(Math.abs(before.berry-(10+60*fraction))<1e-8);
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
 const historical={version:1,from:f.previous.slots[1].startsAt,
  before:{berry:0,meal:0,skill:0},instant:{berry:100,meal:200,skill:300},
  spread:{berry:400,meal:0,skill:0}};
 f.previous.slots[1].energyForecast=historical;
 const zero=run(0),burst=run(.10);
 assert.equal(zero.slots[zero.anchorIndex].energyForecast.spread.skill,0);
 const active=burst.slots[burst.anchorIndex];
 assert.equal(active.slot,'noon');
 // From 13:35 to 18:00, 1 help/h at zero energy, then the model's .45 multiplier.
 // Actor berry 120, allies 130 + 140 + 150 + 100.
 const activeExpected=(53/12)/.45*.10*(30*120+5*520);
 assert(Math.abs(active.energyForecast.spread.skill-activeExpected)<1e-6);
 assert.deepEqual(JSON.parse(JSON.stringify(burst.slots[1].energyForecast)),historical);
 assert(burst.expectedRemainingEnergy>zero.expectedRemainingEnergy);
 const forecast=mid.energySummary(burst.slots);
 assert(forecast.remaining.skill>0);
 assert(Math.abs(Object.values(forecast.remaining).reduce((sum,n)=>sum+n,0)-
  burst.expectedRemainingEnergy)<.001);
});
