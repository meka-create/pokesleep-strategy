/* F5 v119: event-owned, stock-anchored remaining-window reference.
 * Past adopted forecasts are NOT observed history. Never run a full-week
 * optimizer with a midweek inventory as its initial week-start inventory.
 * The active window is frozen to the previously adopted lineup, with only
 * its unelapsed hours simulated. No meal or collection is invented at anchor.
 */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PokeF5MidweekV119=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const PREFIX='pokesleep-strategy-f5-v119:partial:',HOUR=3600000;
 const fail=(reason,inventoryIssue)=>Object.freeze({status:'BLOCKED',reason,weeklyEnergyCertified:false,
  ...(inventoryIssue?{inventoryIssue}:{})});
 const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const finite=x=>typeof x==='number'&&Number.isFinite(x);
 const five=x=>Array.isArray(x)&&x.length===5&&new Set(x).size===5;
 const oldKey=(store,c)=>store.key('plan',c.weekStart,c.eventId);
 const key=c=>PREFIX+c.weekStart+':'+encodeURIComponent(c.eventId);
 const productionBasis=c=>[c.fields,c.player,c.savedBerrySetup??null,c.autoSleep,c.previousCarryRevision??null];
 const basis=c=>JSON.stringify([...productionBasis(c),
  ...(c.prepPreferenceRevision?[c.prepPreferenceRevision]:[]),
  ...(Object.keys(c.actualSkillOrigins??{}).length?[[
   'ACTUAL_PREP_ORIGINS',c.actualSkillOrigins.potExtra??null,c.actualSkillOrigins.tastyExtra??null]]:[]),
  ...(c.openingPotExtra!=null||c.openingTastyExtra!=null?
   [['ACTUAL_PREP_SKILLS',c.openingPotExtra??null,c.openingTastyExtra??null]]:[])]);
 function reusableHistory(plan,ctx){
  // Inventory revisions are not production inputs. A condition re-save
  // additionally needs the same owner and verified stable-ID/ability hash.
  if(plan?.conditionRevision!==ctx.conditionRevision&&
   (!plan?.conditionRevision||!ctx.conditionRevision||plan.weekStart!==ctx.weekStart||
    plan.eventId!==ctx.eventId||!/^[0-9a-f]{64}$/.test(plan.inputBasis?.box)||
    plan.inputBasis.box!==ctx.inputBasis?.box))return false;
  try{
   const saved=JSON.parse(plan.planningBasis);
   if(!Array.isArray(saved)||saved.length<5)return false;
   // Replay uses the locked team in each saved row. The selection mode
   // for future nights does not alter any member of those teams.
   const current=productionBasis(ctx);
   if(typeof saved[3]==='boolean')current[3]=saved[3];
   return JSON.stringify(saved.slice(0,5))===JSON.stringify(current);
  }catch(_){return false;}
 }
 const boundedInput=(value,max)=>value==null||Number.isSafeInteger(value)&&value>=0&&value<=max;
 const rev=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
 const clockFields=(a,b)=>a.day===b.day&&a.slot===b.slot&&a.source===b.source&&
  a.startsAt===b.startsAt&&a.endsAt===b.endsAt;
 const statusFor=(w,anchor)=>Date.parse(w.endsAt)<=anchor?'PAST_FORECAST_ONLY':
  Date.parse(w.startsAt)<=anchor?'ACTIVE_REMAINDER':'FUTURE_FORECAST';
 function anchorIssue(clock,anchor){
  const now=Date.parse(clock?.asOf);
  const fresh=inventoryIssue=>({reason:'FRESH_MIDWEEK_INVENTORY_REQUIRED',inventoryIssue});
  // Original gates and precedence are unchanged; detail is diagnostic only.
  if(clock?.phase!=='DURING'||!Number.isFinite(now))return fresh('CLOCK_INVALID_OR_OUTSIDE');
  if(!Number.isFinite(anchor))return fresh('TIMESTAMP_INVALID');
  if(anchor<Date.parse(clock.startsAt)||anchor>=Date.parse(clock.endsAt))return fresh('WEEK_MISMATCH');
  if(now<anchor)return fresh('TIMESTAMP_FUTURE');
  if(now-anchor>30*60000)return fresh('AGE_EXCEEDED');
  const active=clock.windows.find(w=>Date.parse(w.startsAt)<=anchor&&anchor<Date.parse(w.endsAt));
  return !active||now>=Date.parse(active.endsAt)?
   {reason:'F5_INVENTORY_WINDOW_CHANGED',inventoryIssue:'WINDOW_CHANGED'}:null;
 }
 function canConfirmBreakfast(clock,inventorySavedAt){
  const anchor=Date.parse(inventorySavedAt),morning=clock?.windows?.[1];
  return morning?.day===0&&morning.slot==='morning'&&anchor>=Date.parse(morning.startsAt)&&
   anchor<Date.parse(morning.endsAt)&&!anchorIssue(clock,anchor);
 }
 const breakfastStatus=c=>canConfirmBreakfast(c.clock,c.inventorySavedAt)?
  (c.breakfastStatus==='COOKED'?'COOKED':'UNCOOKED'):null;
 // Both the catalog and the inventory labels are pinned by the caller.
 const stockSignature=stock=>JSON.stringify(Object.keys(stock).sort().map(label=>stock[label]));
 // FNV-1a over canonical label/quantity pairs detects damaged saved breakdowns.
 function breakfastChecksum(used){
  const entries=JSON.stringify(Object.keys(used).sort().map(label=>[label,used[label]]));
  let hash=0xcbf29ce484222325n;
  for(let i=0;i<entries.length;i++)
   hash=BigInt.asUintN(64,(hash^BigInt(entries.charCodeAt(i)))*0x100000001b3n);
  return hash.toString(16).padStart(16,'0');
 }
 const breakfastSlot=plan=>plan?.firstAnchorIndex===1&&plan.slots?.[1]?.recipeId?plan.slots[1]:null;
 // The original stock timestamp and contents identify the pre-meal snapshot.
 // A revision change or a later clock reading alone says nothing about stock.
 function breakfastAdjustment(plan,ctx,recipes,dict){
  const meal=breakfastSlot(plan);
  if(!meal)return {same:false};
  const saved=Date.parse(ctx.inventorySavedAt),at=Date.parse(meal.mealAt??plan.prepForecastFrom??plan.anchorAt);
  if(saved>at)return {same:false};
  const usage=plan.breakfastUse,stock=ctx.inventoryValues;
  const dish=recipes.find(r=>r.id===meal.recipeId);
  if(!meal.mealAt||saved!==at||!dish||!finite(meal.foodChance)||meal.foodChance<=0||meal.foodChance>1||
   !plain(usage?.used)||!plain(stock)||
   usage.snapshot!==stockSignature(stock))return null;
  const amounts=Object.entries(usage.used);
  const required=Object.entries(dish.requirements);
  if(!amounts.length||amounts.some(([label,n])=>!Object.hasOwn(stock,label)||
   !Number.isSafeInteger(n)||n<=0||!Number.isSafeInteger(stock[label])||n>stock[label])||
   amounts.reduce((n,[,qty])=>n+qty,0)<required.reduce((n,[,qty])=>n+qty,0)||
   dict&&required.some(([food,n])=>(usage.used[dict[food]]??0)<n)||
   usage.checksum!==breakfastChecksum(usage.used))return null;
  return {same:true,used:usage.used};
 }
 const idsOK=(ids,identity)=>Array.isArray(ids)&&ids.every(id=>identity.byId.has(id));
 const sameLine=(a,b)=>a.join('|')===b.join('|');
 // Display-only predictions, never observations. "before" freezes the
 // elapsed portion of THIS window (null if unknown). "instant" is the
 // assumed tap/meal at from; "spread" is linear within the remaining window.
 const zero=()=>({berry:0,meal:0,skill:0});
 const validEnergy=x=>plain(x)&&['berry','meal','skill'].every(k=>finite(x[k])&&x[k]>=0);
 const plus=(a,b)=>({berry:a.berry+b.berry,meal:a.meal+b.meal,skill:a.skill+b.skill});
 const scale=(a,f)=>({berry:a.berry*f,meal:a.meal*f,skill:a.skill*f});
 const energySum=a=>a.berry+a.meal+a.skill;
 const hasForecast=w=>w!=null&&Object.hasOwn(w,'energyForecast');
 const forecastField=w=>hasForecast(w)?{energyForecast:w.energyForecast}:{};
 function validForecast(w){
  if(typeof w?.energyForecast?.from!=='string')return false;
  const e=w.energyForecast,start=Date.parse(w?.startsAt),end=Date.parse(w?.endsAt),from=Date.parse(e?.from);
  return e?.version===1&&Number.isFinite(start)&&Number.isFinite(end)&&
   from>=start&&from<end&&(e.before===null||validEnergy(e.before))&&
   (e.knownBefore===undefined||e.before===null&&validEnergy(e.knownBefore))&&
   validEnergy(e.instant)&&validEnergy(e.spread);
 }
 // A saved active row starts at the adoption instant. Future rows start
 // at the window boundary. Past rows no longer carry their former anchor.
 function verifiedForecast(w,plan,i){
  if(!validForecast(w))return false;
  const from=Date.parse(w.energyForecast.from);
  if(!plan){
   if(w.windowPhase==='ACTIVE_REMAINDER')
    return from===Date.parse(w.endsAt)-Math.round(w.remainingHours*HOUR);
   return w.windowPhase!=='FUTURE_FORECAST'||from===Date.parse(w.startsAt);
  }
  if(plan.kind==='F5_PARTIAL_PLAN_V119'||plan.stage==='F5_REMAINING_V119'){
   if(i<plan.anchorIndex)return true;
   if(i===plan.anchorIndex)return from===Date.parse(plan.anchorAt)&&
    (plan.inventorySavedAt===undefined||from===Date.parse(plan.inventorySavedAt));
  }
  return from===Date.parse(w.startsAt);
 }
 function damagedInterval(plan,index){
  if(!plan)return false;
  const first=plan.slots[index].slot==='sleep'&&index>0?index-1:index;
  for(let i=first;i<=index;i++){
   const w=plan.slots[i];
   if(hasForecast(w)&&!verifiedForecast(w,plan,i))return true;
  }
  return false;
 }
 // If the old anchor alone proves a contradiction, that evidence will
 // disappear at rollover. Preserve the known elapsed part separately,
 // keeping the weekly total unknown even after the next reload.
 function lostOrigin(plan,index){
  return plan?.slots.slice(0,index).some((w,i)=>validForecast(w)&&!verifiedForecast(w,plan,i));
 }
 function elapsedPart(w,anchor,allowPartial=false){
  if(!validForecast(w))return null;
  const e=w.energyForecast,from=Date.parse(e.from),end=Date.parse(w.endsAt);
  if((e.before===null&&!allowPartial)||anchor<from)return null;
  const prior=e.before??e.knownBefore??zero();
  // Replanning freezes the current meal and elapsed production even when
  // the first estimate for this slot started after the start of the slot.
  return plus(plus(prior,e.instant),scale(e.spread,Math.min(1,(anchor-from)/(end-from))));
 }
 const elapsedForecast=(w,anchor)=>elapsedPart(w,anchor);
 function energySummary(slots,plan){
  if(!Array.isArray(slots)||slots.length!==29)return {weekly:null,remaining:null};
  let weekly=zero(),remaining=zero(),known=true,remainingKnown=true;
  for(const [i,w] of slots.entries()){
   if(!verifiedForecast(w,plan,i)){
    known=false;if(w?.windowPhase!=='PAST_FORECAST_ONLY')remainingKnown=false;
    continue;
   }
   const e=w.energyForecast,rest=plus(e.instant,e.spread);
   if(e.before===null)known=false;else weekly=plus(weekly,plus(e.before,rest));
   if(w.windowPhase!=='PAST_FORECAST_ONLY')remaining=plus(remaining,rest);
  }
  return {weekly:known&&validEnergy(weekly)?weekly:null,
   remaining:remainingKnown&&validEnergy(remaining)?remaining:null};
 }
 // Replay the adopted forecast from each supported observation. The
 // observation itself is scoped to the stock snapshot where it was entered.
 function openingSkillState({ctx,previous,initial,old,anchor,anchorIndex,recipes,
   level70ById,m1Lite,kernel,fieldBonus,event,effectivePot,projectCasts,collected,replayBreakfast}){
  const potManual=ctx.openingPotExtra!=null,tastyManual=ctx.openingTastyExtra!=null;
  const compatible=!initial&&reusableHistory(previous?.plan,ctx);
  let from=anchor;
  if(compatible){
   const first=previous.plan.firstAnchorIndex;
   const legacyStart=Number.isInteger(first)?
    Date.parse(old[first]?.energyForecast?.from??old[first]?.startsAt):Date.parse(old[1].startsAt);
   const priorStart=previous.plan.prepForecastFrom?Date.parse(previous.plan.prepForecastFrom):legacyStart;
   if(Number.isFinite(priorStart)&&priorStart<=anchor)from=priorStart;
  }
  const seed=(key,max)=>{
   const v=ctx.actualSkillOrigins?.[key],at=Date.parse(v?.at);
   return !v?.legacy&&v?.value!=null&&boundedInput(v.value,max)&&at>=from&&at<=anchor?
    {at,value:v.value}:null;
  };
  const potSeed=seed('potExtra',200),tastySeed=seed('tastyExtra',70);
  const potFrom=potManual?anchor:potSeed?.at??from,tastyFrom=tastyManual?anchor:tastySeed?.at??from;
  const initialTasty=value=>kernel.initial({potExtra:0,tastyExtra:value});
  let potOdds=new Map([[(potManual?ctx.openingPotExtra:potSeed?.value)??0,1]]);
  let tasty=initialTasty((tastyManual?ctx.openingTastyExtra:tastySeed?.value)??0);
  let potHeld=null,tastyHeld=null,pending=null;
  if(replayBreakfast||Math.min(potFrom,tastyFrom)<anchor){
   const byRecipe=new Map(recipes.map(r=>[r.id,r]));
   for(let i=0;i<=anchorIndex;i++){
    const w=old[i],start=Date.parse(w.startsAt),end=Date.parse(w.endsAt);
    if(end<=from||!w.team.length||w.source==='PREVIOUS_WEEK_SLEEP')continue;
    const forecast=w.energyForecast,mealAt=Date.parse(w.mealAt??w.startsAt);
    const predictedMeal=w.slot!=='sleep'&&mealAt<=anchor&&w.recipeId&&
     (!forecast||forecast.instant.meal>0||(forecast.before?.meal??0)>0||
      (forecast.knownBefore?.meal??0)>0);
    const savedBreakfast=i===1&&w.mealAt!==undefined;
    // A new meal category filters future candidates only. The adopted first
    // breakfast still refers to the original recipe in the pinned catalog.
    const dish=predictedMeal?(savedBreakfast?level70ById:byRecipe).get(w.recipeId):null;
    const usesSeed=(seed,at)=>mealAt>at||mealAt===at&&(!seed||w.mealAt!==undefined);
    const atBreakfast=replayBreakfast&&savedBreakfast;
    const usePot=atBreakfast||!potManual&&usesSeed(potSeed,potFrom);
    const useTasty=atBreakfast||!tastyManual&&usesSeed(tastySeed,tastyFrom);
    if(dish&&(usePot||useTasty)){
     const sunday=w.day===6,camp=ctx.fields.camp;
     // Legacy records do not distinguish a guaranteed food supply from a
     // draw-dependent recipe. Resume conservatively with no carried bonus.
     const foodChance=w.foodChance;
     const chance=savedBreakfast||!usePot?w.potChance??1:
      m1Lite.potProbability(potOdds,dish.size,effectivePot,sunday,camp);
     if(foodChance===undefined){
      if(usePot)potOdds=new Map([[0,1]]);
      if(useTasty)tasty=initialTasty(0);
     }else{
      const mealChance=chance*foodChance;
      if(useTasty&&mealChance>0){
       const outcome=m1Lite.cook(tasty,level70ById.get(dish.id),fieldBonus,event.dish,w.day,kernel);
       if(outcome.status!=='COOKED')throw Error('F5_HISTORICAL_MEAL_MODEL_INVALID');
       tasty=m1Lite.mixTasty(tasty,outcome.state,mealChance);
      }
      if(usePot&&savedBreakfast){
       // The adopted active meal keeps its forecast odds. The first stock
       // anchor has no modeled production before that meal.
       const retained=new Map([[0,mealChance]]);
       for(const [extra,mass] of potOdds)if(mealChance<1)
        retained.set(extra,(retained.get(extra)||0)+mass*(1-mealChance));
       potOdds=retained;
      }else if(usePot&&chance>0){
       potOdds=m1Lite.spendPot(potOdds,dish.size,effectivePot,sunday,camp,chance,foodChance);
      }
     }
    }
    const stop=Math.min(end,anchor);
    const potHours=(stop-Math.max(start,potFrom))/HOUR,tastyHours=(stop-Math.max(start,tastyFrom))/HOUR;
    // The summary includes the elapsed projection. For continued production
    // replay from the pre-cast state, so the same tap is capped only once.
    if(potHours>0||tastyHours>0){
     const base={tasty,potOdds};
     const projected=projectCasts(w.team,potHours,tastyHours,w.slot,{tasty,potOdds,potHeld,tastyHeld},
      (stop-Math.max(start,from))/HOUR,old[i+1]?.team,collected[i]);
     ({potHeld,tastyHeld}=projected);
     if(i===anchorIndex||w.slot==='evening'&&end===anchor&&old[anchorIndex].slot==='sleep')
      pending={...base,held:new Map([...potHeld,...tastyHeld])};
     if(w.slot!=='evening'||stop===anchor)({tasty,potOdds}=projected);
    }
   }
  }
  if(tasty.status!=='STATE_READY')throw Error('F5_M1_INITIAL_TASTY_INVALID');
  const expectedPot=[...potOdds].reduce((n,[value,mass])=>n+value*mass,0);
  const expectedTasty=tasty.tastyDistribution.reduce((n,mass,value)=>n+value*mass,0);
  const mode=(manual,origin)=>manual?'MANUAL':origin||from<anchor?'AUTO_PROJECTED':'AUTO_BASELINE';
  return {tasty,potOdds,pending,expectedPot,expectedTasty,from:new Date(from).toISOString(),
   summary:{pot:{mode:mode(potManual,potSeed),expected:expectedPot},
    tasty:{mode:mode(tastyManual,tastySeed),expected:expectedTasty}}};
 }
 // Independence is equivalent to rank one. Relative tolerance covers
 // only roundoff, never a missing joint outcome of positive probability.
 function dependentCasts(mass){
  for(let i=1;i<mass.length;i++)for(let h=0;h<i;h++)
   for(let j=1;j<mass[i].length;j++)for(let k=0;k<j;k++){
    const a=mass[i][j]*mass[h][k],b=mass[i][k]*mass[h][j];
    if(Math.abs(a-b)>16*Number.EPSILON*Math.max(a,b))return true;
   }
  return false;
 }
 // A shared fractional trial boundary preserves the F13 equal-rate run.
 function mixedStock(left,n,q,cap,skills){
  const {n:x,p,cap:c}=left;
  if(left.prefix||q==null)throw Error('F5_SKILL_HISTORY_UNVERIFIED');
  const mass=Array.from({length:c+1},()=>Array(cap+1).fill(0));
  function add(a,b,w){
   const l=skills.stockDistribution(a,p,c).mass,r=skills.stockDistribution(b,q,cap).mass;
   for(let i=0;i<=c;i++)for(let j=0;j<=cap;j++)
    mass[i][Math.min(j,Math.max(0,cap-i))]+=w*l[i]*r[j];
  }
  if(p!==q)add(x,n,1);
  else{
   const cuts=[0,1,1-x%1,1-(x+n)%1].sort((a,b)=>a-b);
   for(let i=1;i<cuts.length;i++){
    const u=(cuts[i-1]+cuts[i])/2,a=Math.floor(x+u);
    add(a,Math.floor(x+n+u)-a,cuts[i]-cuts[i-1]);
   }
  }
  const marginal=mass[0].map((_,j)=>mass.reduce((sum,row)=>sum+row[j],0));
  return {mass,stock:{mass:marginal,mean:marginal[1]+2*(marginal[2]??0)}};
 }
 function reference(ctx,previous,identity,deps={}){
  try{
   const initial=deps.initial===true;
   if(ctx?.status!=='CONTEXT_READY'||ctx.clock?.phase!=='DURING'||
    (!initial&&!['ADOPTED','STALE_ADOPTED'].includes(previous?.status))||
    identity?.status!=='IDENTITIES_READY'||!deps.weekClock?.build||
    !deps.roster?.adapt||!deps.base?.normalizeProfiles||
    !deps.base?.normalizeRecipes||!deps.policy?.validate||
    !deps.policy?.candidateTeams||!deps.auto?.favorites||
    !deps.auto?.rankingScore||!deps.auto?.assessHealer||
    !deps.auto?.healerPairQuality||!deps.skillValues?.skillValue)
    return fail('F5_CONTEXT_OR_PREVIOUS_PLAN_REQUIRED');
   const anchor=Date.parse(ctx.inventorySavedAt);
   const issue=anchorIssue(ctx.clock,anchor);
   if(issue)return fail(issue.reason,issue.inventoryIssue);
   const clock=deps.weekClock.build(ctx.weekStart,ctx.inventorySavedAt);
   if(clock.status!=='TIMELINE_READY'||clock.windowCount!==29||
    (!initial&&(!Array.isArray(previous.slots)||previous.slots.length!==29)))
    return fail('F5_TIMELINE_INVALID');
   const rootRaw=deps.storage?.getItem(oldKey(deps.store,ctx));
   const partialRaw=deps.storage.getItem(key(ctx));
   const unplanned=previous?.plan?.firstAnchorIndex;
   const rootPlan=initial?null:JSON.parse(rootRaw);
   if(initial){
    if(rootRaw!==null||partialRaw!==null)return fail('F5_EXISTING_ADOPTION_REQUIRED');
   }else{
    if(!rootRaw&&!Number.isInteger(unplanned))return fail('F5_ORIGINAL_ADOPTION_MISSING');
    if(rootRaw&&(rootPlan.kind!=='REAL_BOX_PLAN_V112'||rootPlan.weekStart!==ctx.weekStart||
     rootPlan.eventId!==ctx.eventId||typeof rootPlan.revision!=='string'))
     return fail('F5_ORIGINAL_OWNER_INVALID');
    if(previous.plan?.kind==='F5_PARTIAL_PLAN_V119'&&
       previous.plan.rootPlanRevision!==(rootPlan?.revision??null))
     return fail('F5_PREVIOUS_PLAN_ROOT_CHANGED');
    if(partialRaw!==null&&previous.plan?.kind!=='F5_PARTIAL_PLAN_V119')
     return fail('F5_LATEST_ADOPTION_NOT_LOADED');
    if(partialRaw===null&&previous.plan?.kind==='F5_PARTIAL_PLAN_V119'||
       partialRaw!==null&&partialRaw!==previous.revision)
     return fail('F5_LATEST_ADOPTION_CHANGED');
   }
   const m1=!!(deps.m1Lite&&deps.cookingSkills);
   if(ctx.fields?.source!=null&&!m1)return fail('F5_M1_EVENT_EVALUATOR_REQUIRED');
   const optimize=m1&&deps.weeklyOptimization===true;
   if(!boundedInput(ctx.openingPotExtra,200)||!boundedInput(ctx.openingTastyExtra,70))
    return fail('F5_PREP_SKILL_INPUT_INVALID');
   const event=m1?deps.m1Lite.event(ctx,deps.master):null;
   if(m1&&event.status!=='EVENT_READY')
    return fail(event.reason||'F5_M1_EVENT_UNMODELED');
   const favorite=event?.favoriteTypes??deps.auto.favorites(ctx,deps.master);
   if(!favorite||ctx.fields.field.endsWith('EX')&&!event?.ex)
    return fail('F5_BERRY_OR_EX_MODEL_UNVERIFIED');
   const player=ctx.player,fieldBonus=player?.bonuses?.[ctx.fields.field];
   const effectivePot=m1?Math.floor(player.pot*event.potSize+1e-9):player.pot;
   if(!Number.isSafeInteger(effectivePot)||effectivePot<7||
    effectivePot>5000)return fail('F5_M2_EVENT_POT_UNVERIFIED');
   if(!Number.isSafeInteger(fieldBonus)||fieldBonus<0||fieldBonus>100||
    !Number.isSafeInteger(player?.bag)||player.bag<1||player.bag>5000||
    !Number.isSafeInteger(player?.pot)||player.pot<7||player.pot>5000)
    return fail('F5_PLAYER_VALUES_REQUIRED');
   const foods=deps.base.FOOD,dict=deps.master?.ingredients;
   if(!Array.isArray(foods)||!plain(dict)||![19,20].includes(foods.length)||
    Object.keys(dict).length!==foods.length||
    Object.keys(ctx.inventoryValues||{}).length!==foods.length||
    !Array.isArray(deps.recipes)||
    !((foods.length===19&&deps.recipes.length===78)||
      (foods.length===20&&deps.recipes.length===81)))
    return fail('F5_PINNED_CATALOG_INPUT_REQUIRED');
   const inventory={};
   for(const f of foods){
    const val=ctx.inventoryValues[dict[f]];
    if(!Number.isSafeInteger(val)||val<0||val>10000)
     return fail('F5_STOCK_INVALID');
    inventory[f]=val;
   }
   if(Object.values(inventory).reduce((a,b)=>a+b,0)>player.bag)
    return fail('F5_STOCK_OVER_CAPACITY');
   const breakfastStock=breakfastAdjustment(JSON.parse(partialRaw),ctx,deps.recipes,dict);
   if(!breakfastStock)return fail('F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
   if(breakfastStock.same)for(const f of foods)inventory[f]-=breakfastStock.used[dict[f]]??0;
   const roster=deps.roster.adapt({items:ctx.privateBoxRows,
    camp:ctx.fields.camp,fieldBonus,favoriteTypes:favorite},
    {snapshot:deps.snapshot,traits:deps.traits,legal:deps.legal,
     rates:deps.rates,master:deps.master});
   if(roster?.status!=='READY')return fail(roster?.reason||'F5_ROSTER_INVALID');
   if(roster.sourceCommit!==deps.snapshot?.upstream?.commit)
    return fail('F5_SOURCE_COMMIT_MISMATCH');
   const adjusted=m1?deps.m1Lite.withEvent(roster.profiles,event,deps.skillValues):
    {status:'ROSTER_READY',profiles:roster.profiles};
   if(adjusted.status!=='ROSTER_READY')
    return fail(adjusted.reason||'F5_M1_ROSTER_UNVERIFIED');
   const automatic=identity.excludedIndices?.size?
    deps.roster.automatic(adjusted.profiles,identity.excludedIndices):adjusted.profiles;
   const automaticIds=new Set(automatic.map(p=>p.id));
   // Validate all prior slots (including future slots before replacement)
   // and explicit sleep references without admitting them to new selections.
   const fixedTeams=[];
   const retain=indices=>{
    if(!Array.isArray(indices)||indices.length>5)throw Error('FIXED_TEAM_SIZE');
    fixedTeams.push(indices.map(i=>'p'+i));
   };
   if(!initial)for(const slot of previous.slots)retain(slot.teamIndices.filter(i=>i>=0));
   if(!ctx.autoSleep&&Array.isArray(deps.manualNights))
    for(const team of deps.manualNights.slice(0,7))if(team!=null)retain(team);
   const fixedIds=new Set(fixedTeams.flat());
   const liveProfiles=adjusted.profiles.filter(p=>automaticIds.has(p.id)||fixedIds.has(p.id));
   const magnetMean=m1?(deps.skillValues.averageIngredientEnergy?.(deps.master)??null):null;
   const magnetValues=new Map(liveProfiles.map(p=>[p.id,
    m1?(deps.skillValues.ingredientMagnetReference?.(p,1,magnetMean)??null):null]));
   if(typeof deps.weekClock.hasCurrentWeekCollection!=='function')
    return fail('MAGNET_COLLECTION_BOUNDARY_MISSING');
   const collected=clock.windows.map((_,i)=>deps.weekClock.hasCurrentWeekCollection(clock,i));
   const finalEvening=clock.windows.findIndex(w=>w.day===6&&w.slot==='evening');
   const comparison=s=>s.energy+(s.magnetReference||0);
   const usesTeamHelps=p=>m1&&deps.skillValues.usesTeamHelps?.(p);
   const supportsTeamHelps=liveProfiles.some(usesTeamHelps);
   const rawById=new Map(liveProfiles.map(p=>[p.id,p]));
   const legalSpecialTeam=ids=>deps.skillValues.legalSpecialTeam?.(ids.map(id=>rawById.get(id)))!==false;
   const profiles=deps.base.normalizeProfiles(liveProfiles);
   const people=new Map(profiles.map(p=>[p.id,p]));
   const eligible=new Set(profiles.map(p=>p.id));
   const anchorIndex=clock.windows.findIndex(w=>Date.parse(w.endsAt)>anchor);
   if(anchorIndex<0)return fail('F5_NO_REMAINING_WINDOWS');
   const savedPlan=initial?null:partialRaw?JSON.parse(partialRaw):rootPlan;
   if(damagedInterval(savedPlan,anchorIndex))return fail('F5_SKILL_HISTORY_UNVERIFIED');
   const unknownPrefix=lostOrigin(savedPlan,anchorIndex);
   const old=initial?clock.windows.map(w=>({...w,team:[],recipeId:null})):previous.slots.map((w,i)=>{
    if(!clockFields(w,clock.windows[i])||!Array.isArray(w.teamIndices))
     throw Error('PRIOR_SLOT_TIMELINE_INVALID');
    const team=w.teamIndices.map(j=>'p'+j);
    if(identity.generationIds&&i>anchorIndex&&!team.length)return {...clock.windows[i],team:[],recipeId:null};
    if(team.some(id=>!eligible.has(id)&&!(identity.generationIds&&i<anchorIndex&&/^p-[1-5]$/.test(id)))||
       !(five(team)||team.length===0&&(i===0||i<unplanned))||
       clock.windows[i].slot==='sleep'&&w.recipeId!==null)
     throw Error('PRIOR_SLOT_ID_INVALID');
    return {day:w.day,slot:w.slot,source:w.source,startsAt:w.startsAt,
     ...(w.potChance!==undefined?{potChance:w.potChance}:{}),
     ...(w.foodChance!==undefined?{foodChance:w.foodChance}:{}),
     ...(w.mealAt!==undefined?{mealAt:w.mealAt}:{}),
     endsAt:w.endsAt,team,recipeId:w.recipeId??null,
     ...(verifiedForecast(w,savedPlan,i)?forecastField(w):{})};
   });
   if(previous?.plan?.kind==='F5_PARTIAL_PLAN_V119'&&anchor<Date.parse(previous.plan.anchorAt))
    return fail('F5_INVENTORY_PREDATES_ADOPTION');
   const breakfast=initial?breakfastStatus(ctx):null;
   const nightTeams=new Map();
   const refreshNights=initial||identity.refreshNights||(!ctx.autoSleep&&Array.isArray(deps.manualNights))||
    (ctx.autoSleep&&previous?.plan?.autoSleep===false);
   for(const w of clock.windows.slice(anchorIndex+Number(!initial))){
    if(w.slot!=='sleep'||w.day<0)continue;
    const i=clock.windows.indexOf(w);
    if(!refreshNights&&(!ctx.autoSleep||old[i].team.every(id=>automaticIds.has(id)))&&legalSpecialTeam(old[i].team))continue;
    // Night selection has its own overnight potential objective (including
    // next-week carry). Only this week's path valuation uses collected[].
    const indices=ctx.autoSleep?deps.auto.selectNight?.(automatic,deps.skillValues,
     Math.min(w.hours,(Date.parse(w.endsAt)-anchor)/HOUR),fieldBonus,magnetMean):deps.manualNights?.[w.day];
    if(!five(indices)||indices.some(i=>!eligible.has('p'+i)))
     return fail('SLEEP_PARTIES_NOT_CONFIGURED');
    const ids=indices.map(i=>'p'+i);
    if(!legalSpecialTeam(ids))return fail('F5_SPECIAL_TEAM_LIMIT');
    nightTeams.set(w.day,ids);
   }
   const recipes=deps.base.normalizeRecipes(deps.recipes)
    .filter(r=>ctx.fields.food==='all'||r.type===ctx.fields.food);
   const level70ById=new Map(deps.recipes.map(r=>[r.id,r]));
   const fillers=optimize&&deps.extraFoodRerank===true?
    deps.m1Lite.extraFoodPolicy(foods,deps.master.strength):null;
   const dishes=fillers?new Map(recipes.map(r=>[r.id,r])):null;
   if(m1&&(deps.recipes.length!==81||deps.recipes.some(r=>
    !Number.isSafeInteger(r.strength70)||r.strength70<=0)))
    return fail('F5_M1_LV70_RECIPES_UNVERIFIED');
   if(m1)for(const recipe of recipes){
    const energy=deps.m1Lite.recipeEnergy(level70ById.get(recipe.id),fieldBonus,event.dish);
    if(energy.status!=='ENERGY_READY')return fail(energy.reason);
    recipe.baseStrength=energy.base;
    recipe.weekdaySuccess=energy.weekdaySuccess;
    recipe.sundaySuccess=energy.sundaySuccess;
   }
   if(!recipes.length)return fail('F5_NO_ALLOWED_RECIPES');
    const pref=deps.prepPreference?.selectedRecipes??{},budget=deps.prepPreference?.targetCounts??{};
    if(!plain(pref)||!plain(budget)||Object.keys(pref).some(c=>
      !['curry','salad','dessert'].includes(c)||
      !recipes.some(r=>r.id===pref[c]&&r.type===c)||
      !Number.isSafeInteger(budget[c])||budget[c]<1||budget[c]>21))
     return fail('F5_PREFERRED_RECIPES_INVALID');
    const elapsed=old.slice(0,anchorIndex+1);
    const remainingBudget={};
    for(const c of Object.keys(pref))
     remainingBudget[c]=Math.max(0,budget[c]-elapsed.filter(w=>w.recipeId===pref[c]).length);
    const preferredIds=new Set(Object.values(pref));
    const preferredTotal=state=>Object.keys(pref).reduce((n,c)=>
     n+Math.min(remainingBudget[c],state.prefCount?.[c]||0),0);
   const allHealers=automatic.filter(p=>p.healerRole==='TEAM_WIDE_HEALER');
   const healerIds=allHealers.filter(p=>
    deps.auto.assessHealer(p,deps.skillValues).qualified).map(p=>p.id);
   if(automatic.filter(p=>!p.sleepOnly&&!p.healerRole).length<4)
    return fail('F5_HEALER_ROSTER_INSUFFICIENT');
   const screen=deps.policy.daytimeScreen?.(automatic,deps.skillValues.legalSpecialTeam);
   const solo=deps.auto.soloHealerCandidates?.(automatic,deps.skillValues,screen)??[];
   if(healerIds.length<2&&!solo.length)return fail('F5_TWO_QUALIFIED_HEALERS_REQUIRED');
   function rate(id,team){
    const p=people.get(id);
    if(!p)throw Error('UNKNOWN_POKEMON');
    const bonus=team.reduce((n,other)=>n+Number(other!==id&&people.get(other)?.helpingBonus),0);
    if(!p.rates[bonus])throw Error('MISSING_TEAM_RATE');
    return p.rates[bonus];
   }
   const demand=Object.fromEntries(foods.map(f=>[f,0]));
   for(const r of (preferredIds.size?recipes.filter(x=>preferredIds.has(x.id)):[...recipes].sort((a,b)=>b.baseStrength-a.baseStrength).slice(0,7)))
    for(const f of foods)demand[f]+=r.requirements[f]||0;
   const totalDemand=Math.max(1,Object.values(demand).reduce((a,b)=>a+b,0));
   function directPerCast(id,team){
    const own=rawById.get(id);
    const burst=m1&&own?.skillCode==='Berry Burst';
    if(!burst&&!['Charge Strength S','Charge Strength M',
     'Charge Strength S (Random)','Charge Strength M (Bad Dreams)'].includes(own?.skillCode))return 0;
    if(burst){
     const allies=team.reduce((total,other)=>total+(other===id?0:
      rawById.get(other)?.berryEnergyPerItem||0),0);
     return deps.skillValues.berryBurstEnergy?.(own,allies)||0;
    }
    const effect=deps.skillValues.skillValue(own.skillCode,
     own.selectedMainSkillLevel,{fieldBonusPercent:fieldBonus});
    return (effect?.status==='BASE_VALUE_ONLY'||own.skillCode==='Charge Strength M (Bad Dreams)'&&effect?.status==='PARTIAL_SIDE_EFFECT_UNMODELED')&&
     ['ENERGY_PER_ACTIVATION','ENERGY_PER_ACTIVATION_EXPECTED'].includes(effect.unit)&&
     Number.isFinite(effect.value)&&effect.value>=0?effect.value:0;
   }
   function teamValue(team,weight,collectible=true,hours=6){
    return team.reduce((sum,id)=>{
     const r=rate(id,team),hourly=3600/r.helpSeconds;
     const own=rawById.get(id),bonus=team.reduce((n,other)=>n+Number(other!==id&&people.get(other).helpingBonus),0);
     const raw=own?.ratesByTeammateBonus?.[bonus];
     const value=collectible?directPerCast(id,team)+(magnetValues.get(id)||0):0;
     const skill=value?(deps.skillValues.windowStock(own,raw,hours*hourly/.45)?.mean??0)*value*.45/hours:0;
     return sum+skill+hourly*(r.berryEnergyPerHelp+weight*
      foods.reduce((s,f)=>s+r.ingredientCountsPerHelp[f]*demand[f]/totalDemand,0));
    },0);
   }
   const prepEffects=new Map();
   if(m1)for(const own of liveProfiles){
    if(own.skillCode==='Tasty Chance S')prepEffects.set(own.id,{tasty:true});
    if(optimize&&own.skillCode==='Cooking Power-Up S'){
     const effect=deps.skillValues.skillValue(own.skillCode,own.selectedMainSkillLevel);
     if(effect.status==='BASE_VALUE_ONLY'&&effect.unit==='POT_CAPACITY_DELTA')
      prepEffects.set(own.id,{pot:effect.value});
    }
   }
   const stable=id=>identity.generationIds?.[Number(id.slice(1))]??id;
   const continues=(ids,id)=>ids.some(x=>stable(x)===stable(id));
   function productionRates(id,team,hours,slot,held,collect=true){
    const own=rawById.get(id);
    const bonus=team.reduce((n,other)=>n+Number(other!==id&&people.get(other)?.helpingBonus),0);
    const r=people.get(id).rates[bonus],raw=own.ratesByTeammateBonus[bonus];
    const help=hours*3600/(r.helpSeconds*(slot==='sleep'?1:.45));
    const prior=held?.get(stable(id));
    const itemsPerHelp=raw.berryItemsPerHelp+foods.reduce((sum,f)=>sum+r.ingredientCountsPerHelp[f],0);
    const capacityKnown=finite(itemsPerHelp)&&itemsPerHelp>=0&&Number.isSafeInteger(own.carryLimit)&&
     own.carryLimit>0&&finite(own.berryEnergyPerItem)&&finite(raw.berryCountPerBerryHelp);
    if(!capacityKnown&&(event?.ex||own.carryLimit!==undefined))throw Error('F5_ITEM_CAPACITY_UNVERIFIED');
    const occupied=prior?.items??0;
    const eligibleHelps=capacityKnown&&itemsPerHelp>0?
     Math.min(help,Math.max(0,own.carryLimit-occupied)/itemsPerHelp):help;
    const cap=['Skills','All'].includes(own.skillSpecialty)?2:1;
    const chance=raw.skillProbabilityPerEligibleHelp;
    const earlier=prior?.earlier??(prior?.actor&&prior.actor!==id?prior:null);
    const n=eligibleHelps+(prior?.earlier?prior.n:0);
    // An unevaluated shard rate is not a zero rate. Old casts are
    // independent of later attempts. Only a priced NEW cast can need
    // the unknown room left by an earlier, unevaluated stock.
    const valued=(actor,party)=>prepEffects.has(actor.id)||usesTeamHelps(actor)||
     directPerCast(actor.id,party)>0||m1&&deps.skillValues.isIngredientMagnet?.(actor.skillCode)||
     optimize&&actor.ingredientDrawPool;
    if(collect&&earlier){
     const unknown=earlier.stock===null&&earlier.n>0;
     if(unknown&&valued(rawById.get(earlier.actor),earlier.team)||
      n>0&&valued(own,team)&&(chance==null||unknown&&chance>0))
      throw Error('F5_SKILL_HISTORY_UNVERIFIED');
    }
    const mixed=earlier?.stock&&chance!=null?mixedStock(earlier.stock,n,chance,cap,deps.skillValues):null;
    const stock=mixed?.stock??(chance==null?null:earlier?
     (earlier.stock===null&&earlier.n>0&&n>0&&chance>0?null:deps.skillValues.appendStock(undefined,n,chance,cap)):
     deps.skillValues.appendStock(prior?.stock,eligibleHelps,chance,cap));
    return {own,r,raw,help,eligibleHelps,cap,stock,casts:stock?.mean,mixed,earlier,
     held:{items:capacityKnown?Math.max(occupied,Math.min(own.carryLimit,occupied+eligibleHelps*itemsPerHelp)):0,
      actor:id,team,stock,earlier,n:!earlier&&prior?prior.n+n:n}};
   }
   function priorRates(rates){
    const prev=rates.earlier;
    if(!prev?.stock?.mean)return null;
    return {own:rawById.get(prev.actor),stock:prev.stock,casts:prev.stock.mean,cap:prev.stock.cap,team:prev.team};
   }
   function applyMixed(rates,tasty,potOdds,carry=false,collect=true){
    const prior=priorRates(rates);
    if(!prior||!prepEffects.has(prior.own.id))return applyPrepCast(rates,tasty,potOdds,carry);
    if(!rates.mixed)return applyPrepCast(prior,tasty,potOdds,carry);
    const oldEffect=prepEffects.get(prior.own.id),newEffect=prepEffects.get(rates.own.id);
    // Marginals cannot describe a shared stock constraint between two
    // different meal resources. Check the whole remaining state, not just
    // the capacity needed by the first dish.
    if(collect&&!carry&&newEffect&&!!oldEffect.tasty!==!!newEffect.tasty&&rates.casts>0&&
     tasty.tastyDistribution.some((v,k)=>v>0&&k<70)&&[...potOdds].some(([k,v])=>v>0&&k<200)&&
     (fillers||recipes.some(r=>r.size>Math.ceil(effectivePot*(ctx.fields.camp?1.5:1))))&&
     dependentCasts(rates.mixed.mass))throw Error('F5_MIXED_MEAL_DEPENDENCE');
    const odds=new Map(),dist=Array(71).fill(0);
    const fixed=(r,k)=>({...r,casts:k,stock:{mean:k,mass:Array.from({length:r.cap+1},(_,i)=>Number(k===i))}});
    rates.mixed.mass.forEach((row,i)=>row.forEach((weight,j)=>{
     if(!weight)return;
     const first=applyPrepCast(fixed(prior,i),tasty,potOdds,carry);
     const last=applyPrepCast(fixed(rates,j),first.tasty,first.potOdds,carry);
     for(const [k,v] of last.potOdds)odds.set(k,(odds.get(k)||0)+weight*v);
     last.tasty.tastyDistribution.forEach((v,k)=>dist[k]+=weight*v);
    }));
    return {tasty:{...tasty,tastyDistribution:dist},potOdds:odds};
   }
   function applyPrepCast({own,casts,cap,stock},tasty,potOdds,carry=false){
    const effect=prepEffects.get(own.id);
    if(!effect||!stock||casts<=0)return {tasty,potOdds};
    if(effect.tasty){
     tasty=deps.m1Lite.expectedTastyCast(tasty,own.selectedMainSkillLevel,stock,cap,
      deps.skillValues,deps.cookingSkills);
     if(tasty.status!=='STATE_READY')throw Error('F5_M1_TASTY_INVALID');
    }else if(!carry)potOdds=deps.m1Lite.potCast(potOdds,effect.pot,stock,cap);
    return {tasty,potOdds};
   }
   function projectCasts(team,potHours,tastyHours,slot,{tasty,potOdds,potHeld,tastyHeld},elapsed,next,collect){
    const nextPot=new Map(),nextTasty=new Map();
    for(const id of team){
     const key=stable(id),effect=prepEffects.get(id);
     const previous=slot==='sleep'?(potHeld?.get(key)??tastyHeld?.get(key)):null;
     const changing=slot==='evening'&&next?.some(other=>other!==id&&stable(other)===key);
     if(!effect&&!changing&&!previous)continue;
     const isTasty=effect?.tasty;
     const hours=effect?(isTasty?tastyHours:potHours):elapsed;
     if(hours<=0)continue;
     const held=previous?new Map([[key,previous]]):null;
     const production=productionRates(id,team,hours,slot,held,collect);
     ({tasty,potOdds}=applyMixed(production,tasty,potOdds,false,collect));
     (isTasty?nextTasty:nextPot).set(key,production.held);
    }
    return {tasty,potOdds,potHeld:nextPot,tastyHeld:nextTasty};
   }
   const opening=m1?openingSkillState({ctx,previous,initial,old,anchor,anchorIndex,recipes,
    level70ById,m1Lite:deps.m1Lite,kernel:deps.cookingSkills,fieldBonus,event,effectivePot,projectCasts,collected,
    replayBreakfast:breakfastStock.same}):null;
   // X01: reconstruct only the current collection interval. The previous
   // forecast is evidence of modeled exposure, never of observed stock.
   // Prep skills already have independent seeds and must not be replayed twice.
   const active=old[anchorIndex],partial=previous?.plan?.kind==='F5_PARTIAL_PLAN_V119';
   const continuous=!initial&&collected[anchorIndex]&&validForecast(active)&&
    reusableHistory(previous?.plan,ctx)&&Date.parse(active.energyForecast.from)<=anchor;
   function intervalHeld(){
    const result=new Map(opening?.pending?.held);
    const replayed=new Set(result.keys());
    if(!continuous)return result;
    const origin=Date.parse(opening?.from??previous.plan.anchorAt??active.energyForecast.from);
    const first=active.slot==='sleep'?anchorIndex-1:anchorIndex;
    for(let i=first;i<=anchorIndex;i++){
     const w=old[i];
     if(!validForecast(w))continue;
     const hours=(Math.min(anchor,Date.parse(w.endsAt))-Math.max(origin,Date.parse(w.startsAt)))/HOUR;
     if(!(hours>0))continue;
     for(const id of w.team){
      if(!continues(active.team,id)||replayed.has(stable(id))||prepEffects.has(id))continue;
      result.set(stable(id),productionRates(id,w.team,hours,w.slot,result).held);
     }
    }
    return result;
   }
   const activeHeld=intervalHeld();
   // A first F5 adoption over an active F4 row folds the preceding tap
   // into before. Once F5 has planned an earlier row, later rows start
   // with no such credit. Compare the immutable prefix in stable-ID space.
   const historyUnknown=()=>{throw Error('F5_SKILL_HISTORY_UNVERIFIED');};
   function frozenDirect(){
    if(!partial||!collected[anchorIndex]||active.slot==='evening'||!validForecast(active))return 0;
    const e=active.energyForecast,elapsed=elapsedPart(active,anchor,true);
    if(!elapsed||e.instant.skill!==0)return historyUnknown();
    let preceding=0;
    if(rootPlan&&previous.plan.anchorIndex===anchorIndex&&e.before?.skill>0){
     const root=rootPlan.slots[anchorIndex];
     if(!validForecast(root))return historyUnknown();
     if(root.energyForecast.instant.skill>0&&
        rootPlan.slots.slice(0,anchorIndex).every((w,i)=>
         JSON.stringify(w.energyForecast)===JSON.stringify(old[i].energyForecast))){
      if(!clockFields(root,active)||!sameLine(root.teamIds,previous.plan.slots[anchorIndex].teamIds)||
         e.before.skill<root.energyForecast.instant.skill)return historyUnknown();
      preceding=root.energyForecast.instant.skill;
     }
    }
    // The latest anchor alone cannot identify a partial interval's
    // original start. Do not restart from empty over an existing credit.
    const frozen=elapsed.skill-preceding;
    if(frozen>0&&!continuous)return historyUnknown();
    if(frozen>0&&previous.plan.anchorIndex===anchorIndex){
     const origin=Date.parse(previous.plan.prepForecastFrom);
     const prior=(e.before??e.knownBefore)?.skill??0;
     if(!Number.isFinite(origin)||origin>Date.parse(e.from)||
        prior>preceding&&origin===Date.parse(e.from))return historyUnknown();
    }
    return frozen;
   }
   const frozen=frozenDirect();
   function remainingDirect(total){
    if(frozen>total+1e-8)throw Error('F5_SKILL_HISTORY_CONFLICT');
    return Math.max(0,total-frozen);
   }
   function produce(stock,production,carry,tasty,potOdds,collectible,night){
    const got={...stock},items=Object.fromEntries(foods.map(f=>[f,0]));
    let berry=0,skillEnergy=0,magnetReference=0,magnetUnpriced=0,afterTaste=tasty,afterPot=potOdds;
    const draws=[];
    for(const {rates,perCast} of production){
     const {own,r,raw,help,eligibleHelps,casts}=rates;
     if(help>eligibleHelps)berry+=(help-eligibleHelps)*raw.berryCountPerBerryHelp*own.berryEnergyPerItem;
     // X02: uncollected regular items are forfeited at the night switch.
     // The full-bag berry tail above is automatic. Terminal production has
     // no in-week next tap and keeps the existing E12-02 accounting.
     if(night&&!continues(night,own.id))continue;
     berry+=eligibleHelps*r.berryEnergyPerHelp;
     const prior=collectible?priorRates(rates):null;
      if(prior){
       skillEnergy+=prior.casts*directPerCast(prior.own.id,prior.team);
       if(m1&&deps.skillValues.isIngredientMagnet?.(prior.own.skillCode)){
        const value=magnetValues.get(prior.own.id);
        if(value==null)magnetUnpriced+=prior.casts;else magnetReference+=prior.casts*value;
       }
       if(optimize&&prior.own.ingredientDrawPool){
        if(own.ingredientDrawPool&&casts>0){
         if(own.selectedMainSkillLevel!==prior.own.selectedMainSkillLevel||
          JSON.stringify(own.ingredientDrawPool)!==JSON.stringify(prior.own.ingredientDrawPool))
          throw Error('F5_SKILL_HISTORY_UNVERIFIED');
         const mass=Array(rates.cap+1).fill(0);
         if(prior.cap!==rates.cap)throw Error('F5_SKILL_HISTORY_UNVERIFIED');
         rates.mixed.mass.forEach((row,i)=>row.forEach((prob,j)=>{if(prob)mass[i+j]+=prob;}));
         draws.push(deps.m1Lite.forecastDraw(own,{mass,mean:prior.casts+casts},deps.skillValues));
        }else{
        const draw=deps.m1Lite.forecastDraw(prior.own,prior.stock,deps.skillValues);
        if(draw)draws.push(draw);
        }
       }
      }
      if(collectible&&perCast>0&&casts>0)skillEnergy+=casts*perCast;
     if(m1&&collectible&&deps.skillValues.isIngredientMagnet?.(own.skillCode)&&casts>0){
      const value=magnetValues.get(own.id);
      if(value===null)magnetUnpriced+=casts;
      else magnetReference+=casts*value;
     }
     if(collectible&&(prepEffects.has(own.id)||prior&&prepEffects.has(prior.own.id))){
      const next=applyMixed(rates,afterTaste,afterPot,carry);
      afterTaste=next.tasty;
      afterPot=next.potOdds;
     }
     if(optimize&&collectible&&own.ingredientDrawPool&&!prior?.own.ingredientDrawPool){
      const draw=deps.m1Lite.forecastDraw(own,rates.stock,deps.skillValues);
      if(draw)draws.push(draw);
     }
     for(const f of foods)items[f]+=eligibleHelps*r.ingredientCountsPerHelp[f];
    }
    const used=Object.values(got).reduce((a,b)=>a+b,0);
    const incoming=Object.values(items).reduce((a,b)=>a+b,0);
    const factor=incoming?Math.min(1,Math.max(0,player.bag-used)/incoming):0;
    for(const f of foods)got[f]+=items[f]*factor;
    return {stock:got,berry:carry?0:berry,skillEnergy:carry?0:skillEnergy,
     magnetReference,magnetUnpriced,tasty:afterTaste,potOdds:afterPot,draws};
   }
   const lookahead=m1?deps.m1Lite.nextMealCredit(recipes,effectivePot,ctx.fields.camp,clock.windows,optimize):null;
   const rank=state=>comparison(state)+state.pendingCredit+(state.nextMealCredit||0)+Object.values(state.stock).reduce((a,b)=>a+b,0)*8;
   const preferenceOrder=(a,b)=>preferredIds.size?
    preferredTotal(b)-preferredTotal(a):0;
   const cap=healerIds.length<=5?20:18;
   const pairs=[],profileMap=rawById;
   const primaryEnergy=new Map(healerIds.map(id=>[id,12*teamValue([id],100)]));
   for(const primary of healerIds)for(const secondary of healerIds){
    if(primary===secondary||!deps.auto.healerPairQuality(
     [primary,secondary],profileMap,deps.skillValues).qualified||
     screen&&!screen(profileMap.get(primary),profileMap.get(secondary)))continue;
    const ids=[primary,secondary],energy=4.5*teamValue(ids,100)+primaryEnergy.get(primary);
    const recover=deps.auto.rankingScore({energyExpected:energy},ids,
     profileMap,deps.skillValues);
    if(!finite(recover?.score)||!finite(recover?.recoveryProxyPoints))
     return fail('F5_HEALER_RECOVERY_MODEL_INVALID');
    const pair={ids,key:ids.join('|'),rough:recover.score,
     openSpecialSlot:!!screen&&ids.every(id=>!profileMap.get(id).specialTeamMember),
     priority:recover.recoveryPriority??0};
    if(deps.auto.collectPair)deps.auto.collectPair(pairs,pair,cap);
    else pairs.push(pair);
   }
   if(!pairs.length&&!solo.length)return fail('F5_HEALER_PAIR_RECOVERY_INSUFFICIENT');
   // F4 and F5 share the bounded recovery/production candidate screen.
   // Legacy injected test doubles may only implement rankingScore.
   const short=deps.auto.shortlistHealerPairs?
    deps.auto.shortlistHealerPairs(pairs,cap):
    [...pairs].sort((a,b)=>b.priority-a.priority||b.rough-a.rough||a.key.localeCompare(b.key)).slice(0,cap);
   const possibilities=[],soloPossibilities=[];
   const independent=optimize&&deps.independentStrategySearch===true&&
    typeof deps.diversity?.strategyFrontier==='function';
   const futureCredit=independent?deps.m1Lite.strategyMealCredit(
    recipes,effectivePot,ctx.fields.camp,clock.windows,pref):null;
   const newlyPlannedHours=w=>initial||w.windowPhase==='FUTURE_FORECAST'?w.remainingHours:0;
   function searchPair(ids,enhanced=false,soloOption=null){
    const [primary,secondary]=ids;
    const policy=deps.policy.validate({profiles:automatic,
     primaryHealerId:primary,secondaryHealerId:secondary,
     soloBonusCounts:soloOption?.eligibleBonusCounts,
     legalSpecialTeam:deps.skillValues.legalSpecialTeam,sleepScore:100});
    if(policy.status!=='POLICY_READY')return null;
    const choices={};
    let afternoon;
    let bad=false;
    const separateFinal=m1&&finalEvening>=anchorIndex&&!collected[finalEvening]&&
     (initial||finalEvening>anchorIndex);
    for(const key of ['morning','noon','evening',...(separateFinal?['finalEvening']:[])]){
     const terminal=key==='finalEvening',slot=terminal?'evening':key;
     if(typeof deps.diversity?.selectTeams==='function'){
      const chosen=key==='evening'?afternoon:deps.diversity.selectTeams({policy,slot,profiles,
       rawProfiles:liveProfiles,recipes,foods,inventory,
       count:8,potCapacity:effectivePot,camp:ctx.fields.camp,expandedPot:optimize,
       skillValues:deps.skillValues,preferredRecipes:pref,fieldBonus,
       drawModel:optimize?deps.m1Lite:null,bagCapacity:player.bag,
       collectible:!terminal,magnetMean:terminal?null:magnetMean,independent:enhanced,openingTasty:opening?.expectedTasty??0,openingPot:opening?.expectedPot??0});
      if(chosen.status!=='CANDIDATES_READY'||!(enhanced?chosen.strategies:chosen.teams?.length))return null;
      if(slot==='noon')afternoon=chosen;
      choices[key]=enhanced?chosen.strategies:chosen.teams;
      continue;
     }
     const candidates=new Map();
     for(const weight of [0,300,1500,5000]){
      const sorted=[...policy.fillerIds].sort((a,b)=>
       teamValue([b],weight,!terminal,slot==='morning'?4.5:6)-teamValue([a],weight,!terminal,slot==='morning'?4.5:6)||a.localeCompare(b));
      const teams=deps.policy.candidateTeams(policy,slot,sorted,24);
      if(teams.status!=='CANDIDATES_READY'){
       if(soloOption)continue;
       bad=true;break;
      }
      for(const t of teams.teams)candidates.set(t.join('|'),t);
     }
     if(bad)break;
     choices[key]=[...candidates.values()].sort((a,b)=>
      teamValue(b,600,!terminal,slot==='morning'?4.5:6)-teamValue(a,600,!terminal,slot==='morning'?4.5:6)||a.join().localeCompare(b.join())).slice(0,6);
     if(!choices[key].length){bad=true;break;}
    }
    if(bad)return null;
    function search(strategy,path=null){
    const reserves=path?fillers.reserves(path.slots,dishes):null;
    const dayTeams=slot=>strategy?choices[slot][strategy]:choices[slot];
    // A missing opening trace means forecast only the remaining exposure.
    // No observed zero count is inferred or written into the adopted plan.
    const start=opening?.pending??opening;
    let beam=[{stock:{...inventory},heldDraws:[],draws:[],energy:0,magnetReference:0,magnetUnpriced:0,slots:[],signature:'',prefCount:{},
     held:activeHeld,tasty:start?.tasty??null,potOdds:start?.potOdds??new Map([[0,1]])}];
    for(let i=anchorIndex;i<29;i++){
     const w=clock.windows[i],future=i>anchorIndex;
     const remaining=Math.max(0,(Date.parse(w.endsAt)-
      Math.max(Date.parse(w.startsAt),anchor))/HOUR);
     const fixed=path?.slots[i-anchorIndex];
     const candidateKey=separateFinal&&i===finalEvening?'finalEvening':w.slot;
     const teams=fixed?[fixed.team]:initial?(w.slot==='sleep'?[nightTeams.get(w.day)??[]]:dayTeams(candidateKey)):
      !future?[old[i].team]:w.slot==='sleep'?[nightTeams.get(w.day)??old[i].team]:dayTeams(candidateKey);
     const mondayBreakfast=w.day===0&&w.slot==='morning';
     const canCook=w.slot!=='sleep'&&(future||initial&&
      (mondayBreakfast?breakfast==='UNCOOKED':anchor===Date.parse(w.startsAt)));
     const expanded=[];
     const tap=w.slot!=='sleep',carry=w.source==='PREVIOUS_WEEK_SLEEP';
     const collectible=collected[i]&&w.slot!=='evening';
     // The fixed night follows without a tap. Price its combined stock
     // before pruning the evening, then book it once in the sleep window.
     const night=w.slot==='evening'&&collected[i]?
      path?.slots[i+1-anchorIndex]?.team??nightTeams.get(w.day)??old[i+1].team:null;
     function project(team,hours,slot,prior){
      return team.map(id=>({rates:productionRates(id,team,hours,slot,prior,collected[i]),perCast:directPerCast(id,team)}));
     }
     const daytimeProduction=tap?new Map(teams.map(team=>{
      const production=project(team,remaining,w.slot,future?null:activeHeld);
      const held=new Map(production.map(({rates})=>[stable(rates.own.id),rates.held]));
      const overnight=night?project(night,clock.windows[i+1].hours,'sleep',held):null;
      return [team,{production,overnight,held}];
     })):null;
     for(const state of beam){
       const extra=tap&&state.pendingTeamHelp?state.pendingTeamHelp.reduce((acc,pending)=>{
       const next=deps.skillValues.settleTeamHelp(pending,acc.inventory,player.bag);
       return {...next,berry:acc.berry+next.berry};
      },{inventory:state.stock,berry:0}):null;
     const stock=extra?.inventory??state.stock;
      const extraBerry=extra?.berry??0;
      const teamProduction=teams.map(team=>{
       const day=daytimeProduction?.get(team);
       const production=day?.production??state.overnight??project(team,remaining,w.slot,state.held);
       const members=production.map(({rates})=>rates.own);
       const casts=supportsTeamHelps&&collectible?production.filter(({rates})=>usesTeamHelps(rates.own)&&rates.casts>0)
        .map(({rates})=>({actor:rates.own,count:rates.casts})):[];
       const batches=[];
       if(supportsTeamHelps&&collectible)for(const {rates} of production){
        const prior=priorRates(rates);
        if(prior&&usesTeamHelps(prior.own))
         batches.push(deps.skillValues.teamHelpPending(prior.team.map(id=>rawById.get(id)),
          [{actor:prior.own,count:prior.casts}],null));
       }
       if(casts.length)batches.push(deps.skillValues.teamHelpPending(members,casts,null));
       const pendingTeamHelp=batches.length?batches:null;
       let pendingCredit=0;
       for(const {rates,perCast} of day?.overnight??[]){
        const prior=priorRates(rates);
        if(prior)pendingCredit+=prior.casts*(directPerCast(prior.own.id,prior.team)+(magnetValues.get(prior.own.id)||0));
        if(rates.casts>0)pendingCredit+=rates.casts*(perCast+(magnetValues.get(rates.own.id)||0));
       }
       for(const batch of batches)pendingCredit+=deps.skillValues.teamHelpYield(batch.team,batch.stocks)?.berry??0;
       return {team,production,pendingTeamHelp,overnight:day?.overnight,pendingCredit,held:day?.held};
      });
      const pot=Math.round(effectivePot*(w.day===6?2:1)*(ctx.fields.camp?1.5:1));
      const potChances=new Map();
      const chanceOf=size=>{
       if(size<=pot)return 1;
       if(!optimize)return 0;
       if(!potChances.has(size))potChances.set(size,deps.m1Lite.potProbability(state.potOdds,size,effectivePot,w.day===6,ctx.fields.camp));
       return potChances.get(size);
      };
      const availableDraws=optimize&&tap?deps.m1Lite.collectDraws(
       state.draws,state.heldDraws,player.bag-Object.values(stock).reduce((a,b)=>a+b,0)):state.draws;
      const foodChances=new Map();
      const foodChance=r=>{
       if(!availableDraws.length)return Number(foods.every(f=>stock[f]+1e-8>=r.requirements[f]));
       if(!foodChances.has(r))foodChances.set(r,deps.m1Lite.mealFoodChance(stock,r.requirements,availableDraws));
       return foodChances.get(r);
      };
      const wanted=fixed&&canCook?dishes.get(fixed.recipeId):null;
      if(wanted&&(!chanceOf(wanted.size)||!foodChance(wanted)))return [];
      const feasible=fixed?(wanted?[wanted]:[]):!canCook?[]:recipes.filter(r=>chanceOf(r.size)>0&&foodChance(r)>0)
       .sort((a,b)=>Number(pref[b.type]===b.id&&(state.prefCount[b.type]||0)<remainingBudget[b.type])-
         Number(pref[a.type]===a.id&&(state.prefCount[a.type]||0)<remainingBudget[a.type])||
         b.baseStrength*chanceOf(b.size)*foodChance(b)-a.baseStrength*chanceOf(a.size)*foodChance(a)).slice(0,3);
      for(const dish of wanted?feasible:[null,...feasible]){
       const eaten={...stock};
       const chanceFood=dish?foodChance(dish):1;
       const extraEnergy=path&&dish&&chanceFood===1&&chanceOf(dish.size)===1?
        fillers.consume(eaten,reserves[i-anchorIndex],dish,state.potOdds,effectivePot,w.day===6,ctx.fields.camp):0;
       if(dish)for(const f of foods)eaten[f]=Math.max(0,eaten[f]-dish.requirements[f]);
       let meal=dish?Math.floor(dish.baseStrength*(1+fieldBonus/100)+1e-9):0;
       const potChance=optimize&&dish?chanceOf(dish.size):1,chanceMeal=potChance*chanceFood;
       const breakfastUsed=initial&&!future&&mondayBreakfast&&dish?
        Object.fromEntries(foods.filter(f=>stock[f]>eaten[f]).map(f=>[dict[f],stock[f]-eaten[f]])):null;
       let afterMeal=state.tasty,afterPot=state.potOdds;
       if(m1&&dish){
        const outcome=deps.m1Lite.cook(state.tasty,level70ById.get(dish.id),
         fieldBonus,event.dish,w.day,deps.cookingSkills,extraEnergy);
        if(outcome.status!=='COOKED')throw Error('F5_M1_MEAL_INVALID');
        if(optimize){
         afterPot=deps.m1Lite.spendPot(state.potOdds,dish.size,effectivePot,w.day===6,ctx.fields.camp,potChance,chanceFood);
        }
        meal=outcome.energyExpected*chanceMeal;
        afterMeal=optimize?deps.m1Lite.mixTasty(state.tasty,outcome.state,chanceMeal):outcome.state;
       }
       for(const {team,production,pendingTeamHelp,held,overnight,pendingCredit} of teamProduction){
        const estimated=produce(eaten,production,
         w.source==='PREVIOUS_WEEK_SLEEP',afterMeal,afterPot,collectible,night);
        if(!future&&collectible)estimated.skillEnergy=remainingDirect(estimated.skillEnergy);
        const row=future||initial?{...old[i],team:[...team],recipeId:dish?.id||null}:
         {...old[i]};
        if(future||initial){
         delete row.potChance;
         delete row.foodChance;
         if(optimize&&dish?.size>pot)row.potChance=potChance;
         if(dish&&(m1||breakfastUsed))row.foodChance=chanceFood;
         if(initial&&!future&&dish)row.mealAt=clock.asOf;
         if(breakfastUsed)row.breakfastUsed=breakfastUsed;
        }
        row.windowPhase=future?'FUTURE_FORECAST':'ACTIVE_REMAINDER';
        row.remainingHours=remaining;
        const before=future?zero():unknownPrefix?null:elapsedForecast(old[i],anchor);
        const knownBefore=before===null?elapsedPart(old[i],anchor,true):null;
        row.energyForecast={version:1,from:future?w.startsAt:clock.asOf,before,
         ...(knownBefore?{knownBefore}:{}),
         instant:{berry:extraBerry,meal,skill:0},
         spread:{berry:estimated.berry,meal:0,skill:estimated.skillEnergy}};
        const heldDraws=estimated.draws;
        const retainedDraws=chanceFood<1?[]:availableDraws;
        expanded.push({stock:estimated.stock,held,overnight,pendingCredit,heldDraws,draws:retainedDraws,
         ...(pendingTeamHelp?{pendingTeamHelp}:{}),
         ...(strategy&&strategy!=='berry'?{...futureCredit[i](estimated.stock,estimated.tasty,estimated.potOdds,
          heldDraws.length?deps.m1Lite.collectDraws(retainedDraws,heldDraws,
           player.bag-Object.values(estimated.stock).reduce((a,b)=>a+b,0)):retainedDraws),
          }:{}),
         berryTotal:(state.berryTotal||0)+estimated.berry+extraBerry,
         skillTotal:(state.skillTotal||0)+estimated.skillEnergy+extraBerry,
         nextMealCredit:!path&&!strategy&&lookahead?lookahead[i](estimated.stock,estimated.tasty,
           heldDraws.length?deps.m1Lite.collectDraws(retainedDraws,heldDraws,
            player.bag-Object.values(estimated.stock).reduce((a,b)=>a+b,0)):retainedDraws):0,
         energy:state.energy+meal+estimated.berry+estimated.skillEnergy+extraBerry,
         magnetReference:state.magnetReference+estimated.magnetReference,
         magnetUnpriced:state.magnetUnpriced+estimated.magnetUnpriced,
         prefCount:dish&&pref[dish.type]===dish.id?
          {...state.prefCount,[dish.type]:(state.prefCount[dish.type]||0)+chanceMeal}:state.prefCount,
         slots:[...state.slots,row],tasty:estimated.tasty,potOdds:estimated.potOdds,
         signature:state.signature+(dish?.id||'-')+':'+team.join(',')+';'});
       }
      }
     }
     if(path)beam=expanded;
     else if(strategy){
      beam=deps.diversity.strategyFrontier(expanded,strategy,preferredTotal);
     }else if(typeof deps.diversity?.selectStates==='function'){
      const frontier=deps.diversity.selectStates({states:expanded,count:8,
       recipes,stockKey:'stock',rankEnergy:rank,
       preferredCount:preferredTotal,preferredRecipes:pref});
      beam=frontier.status==='FRONTIER_READY'?frontier.states:[];
     }else{
      expanded.sort((a,b)=>preferenceOrder(a,b)||rank(b)-rank(a)||
       a.signature.localeCompare(b.signature));
      beam=expanded.slice(0,8);
     }
     if(!beam.length)break;
    }
    return beam;
    }
    const paths=enhanced?deps.diversity.strategies.map(name=>search(name)
     .map(path=>({...path,strategy:name}))):[search(null)];
    const finalists=[...new Map(paths.flat().map(path=>[path.signature,path])).values()];
    if(!finalists.length)return null;
    const comparePath=(a,b)=>preferenceOrder(a,b)||comparison(b)-comparison(a)||
     a.signature.localeCompare(b.signature);
    const original=fillers?[...finalists].sort(comparePath)[0]:null;
    let withoutExtras=null;
    const beam=fillers?finalists.map(path=>{
     const [replay]=search(null,path);
     const priced=replay&&comparison(replay)>comparison(path)&&path.slots.every((w,j)=>
      deps.m1Lite.keepsMeal(w,replay.slots[j]))?{...replay,strategy:path.strategy}:path;
     if(path===original)withoutExtras={score:comparison(path),
      preferredAchieved:preferredTotal(path),repricedEnergy:priced.energy};
     return priced;
    }):finalists;
    const winner=[...beam].sort(comparePath)[0];
    // Same bounded recovery coverage proxy as F4-C, NOT actual skill procs.
    const soloRecovery=soloOption?deps.auto.plannedDaytimeRecovery(winner.slots,profileMap,
     newlyPlannedHours,deps.skillValues,soloOption):null;
    if(soloOption&&soloRecovery===null)return null;
    const ranked=soloOption?{score:comparison(winner),recoveryProxyPoints:soloRecovery,recoveryPriority:99}:
     deps.auto.rankingScore({energyExpected:winner.energy,ingredientMagnetReferenceExpected:winner.magnetReference},ids,profileMap,deps.skillValues);
    if(!finite(ranked?.score))return null;
    return {primary,secondary,winner,soloOption,score:ranked.score,finalists:beam.length,
     ...(withoutExtras?{withoutExtras}:{}),
     ...(enhanced?{strategyFinalists:Object.fromEntries(deps.diversity.strategies.map(
      (name,i)=>[name,paths[i].length]))}:{}),
     preferredAchieved:preferredTotal(winner),
     recoveryProxyPoints:ranked.recoveryProxyPoints,
     recoveryPriority:ranked.recoveryPriority??0};
   }
   for(const pair of short){
    const possibility=searchPair(pair.ids);
    if(possibility)possibilities.push(possibility);
   }
   for(const option of solo){
    const possibility=searchPair(option.ids,false,option);
    if(possibility)soloPossibilities.push(possibility);
   }
   const compareEnergy=(a,b)=>(preferredIds.size?b.preferredAchieved-a.preferredAchieved:0)||
    b.score-a.score||Number(Boolean(a.soloOption))-Number(Boolean(b.soloOption))||
    (a.primary+'|'+a.secondary).localeCompare(b.primary+'|'+b.secondary);
   const original=x=>x.withoutExtras?{...x,...x.withoutExtras}:x;
   function choose(group,compare){
    let winner=group.sort((a,b)=>compare(original(a),original(b)))[0],strategyComparison;
    if(!winner)return null;
    if(independent){
     const baseline=winner;
     const candidate=searchPair([winner.primary,winner.secondary],true,winner.soloOption);
     if(candidate&&preferenceOrder(candidate.winner,baseline.winner)<=0&&
      comparison(candidate.winner)>comparison(baseline.winner))winner=candidate;
     strategyComparison={baselineEnergy:Math.round(baseline.winner.energy*1000)/1000,
      baselineCandidates:baseline.finalists,addedCandidates:candidate?.finalists??0,
      ...(candidate?.strategyFinalists?{finalists:candidate.strategyFinalists}:{}),
      selected:winner.winner.strategy??'baseline',
      ...(baseline.withoutExtras?{originalFinalist:baseline.withoutExtras,
       strategyOriginalFinalist:candidate?.withoutExtras}:{})};
    }
    return {...winner,strategyComparison};
   }
   const one=choose(soloPossibilities,compareEnergy);
   let two=choose(possibilities,(a,b)=>b.recoveryPriority-a.recoveryPriority||compareEnergy(a,b));
   if(one&&two&&possibilities.length>1){
    const leader=[...possibilities].sort((a,b)=>compareEnergy(original(a),original(b)))[0];
    if((leader.primary!==two.primary||leader.secondary!==two.secondary)&&
     compareEnergy(original(leader),original(two))<0&&leader.score>=two.score){
     const other=choose([leader],compareEnergy);
     if(compareEnergy(other,two)<0&&other.score>=two.score)two=other;
    }
   }
   if(!two&&!one)return fail(healerIds.length<2?'F5_TWO_QUALIFIED_HEALERS_REQUIRED':
    pairs.length?'F5_NO_FEASIBLE_REMAINING_PLAN':'F5_HEALER_PAIR_RECOVERY_INSUFFICIENT');
   const best=two&&one?(compareEnergy(one,two)<0&&one.score>=two.score?one:two):one||two;
   const {strategyComparison}=best;
   const modeSummary=x=>x?{energy:Math.round(x.winner.energy*1000)/1000,
    recovery:deps.auto.plannedDaytimeRecovery(x.winner.slots,profileMap,newlyPlannedHours,
     deps.skillValues,x.soloOption)}:null;
   const healerComparison=solo.length?{one:modeSummary(one),two:modeSummary(two)}:null;
   const prefix=old.slice(0,anchorIndex).map((w,i)=>({...w,...forecastField(savedPlan?.slots[i]),
    windowPhase:'PAST_FORECAST_ONLY',remainingHours:0}));
   const slots=[...prefix,...best.winner.slots];
   if(slots.length!==29||slots.some((s,i)=>!clockFields(s,clock.windows[i])))
    return fail('F5_OUTPUT_TIMELINE_MISMATCH');
   const breakfastUsed=initial?slots[1].breakfastUsed:null;
   const eventOmissions=event?.unmodeled??[];
   // Conditions can change during the week. Earlier and active forecasts retain
   // the limitations reported when those forecasts were adopted.
   const priorEventOmissions=[...new Set([
    ...(previous?.plan?.priorEventOmissions??[]),...(previous?.plan?.eventOmissions??[])])];
   return Object.freeze({
    status:'PROVISIONAL',stage:'F5_REMAINING_V119',weekStart:ctx.weekStart,
    eventId:ctx.eventId,sourceCommit:roster.sourceCommit,
    conditionRevision:ctx.conditionRevision,inventoryRevision:ctx.inventoryRevision,
    inventorySavedAt:ctx.inventorySavedAt,planningBasis:basis(ctx),
    ...(eventOmissions.length?{eventOmissions}:{}),
    ...(priorEventOmissions.length?{priorEventOmissions}:{}),
    anchorAt:clock.asOf,anchorIndex,rootPlanRaw:rootRaw,
    ...(opening?{prepForecastFrom:opening.from,openingSkills:opening.summary}:{}),
    expectedPartialRaw:partialRaw,baseRaw:previous?.revision??null,
    ...(initial?{initial:true,firstAnchorIndex:anchorIndex,breakfastStatus:breakfast}:
     Number.isInteger(unplanned)?{firstAnchorIndex:unplanned}:{}),
    ...(breakfastUsed?{breakfastUse:{snapshot:stockSignature(ctx.inventoryValues),used:breakfastUsed,
     checksum:breakfastChecksum(breakfastUsed)}}:{}),
    selectedPrimary:best.primary,selectedSecondary:best.secondary,
    ...(preferredIds.size?{preferredMealsExpected:best.preferredAchieved}:{}),
    expectedRemainingEnergy:Math.round(best.winner.energy*1000)/1000,
    ingredientMagnetReferenceExpected:Math.round(best.winner.magnetReference*1000)/1000,
    ingredientMagnetUnpricedExpected:Math.round(best.winner.magnetUnpriced*1000)/1000,
    candidatePairsChecked:possibilities.length+soloPossibilities.length,
    ...(healerComparison?{healerComparison}:{}),
    ...(strategyComparison?{strategyComparison}:{}),
    candidateStrategy:typeof deps.diversity?.selectTeams==='function'?
     'V125_DIVERSE_STRATEGY_SCREEN':'LEGACY_WEIGHTED',
    healerRecoveryProxyPoints:best.recoveryProxyPoints,slots,
    pastEvidence:'UNOBSERVED_ADOPTED_FORECAST_ONLY',actualObservedCount:0,
    officialEffectsExcluded:ctx.fields.source!=null&&!m1,autoSleep:ctx.autoSleep,
    ...(m1?{m1Reference:true,eventSourceId:event.sourceId,
     eventDishMultiplier:event.dish}:{}),
    weeklyEnergyCertified:false,officialEventEnergyCertified:false,
    canAdopt:true,writesSavedData:false,
    scopeNote:m1?'Lv70料理・大成功・料理チャンス・確認済みイベント倍率を含む残期間の軽量参考計算。過去の採用作戦は実績未確認':
     '現在庫からACTIVE残部と未来のみ参考試算。経過済み編成と料理は旧採用予測であり、実績未確認'});
  }catch(error){
   return fail(['F5_MIXED_MEAL_DEPENDENCE','F5_SKILL_HISTORY_CONFLICT','F5_SKILL_HISTORY_UNVERIFIED'].includes(error?.message)?
    error.message:'F5_REFERENCE_INPUT_OR_MODEL_INVALID');
  }
 }
 function shape(p,clock,recipes,initialAdoption=false){
  const validOmissions=keys=>keys===undefined||Array.isArray(keys)&&keys.length>0&&
   keys.length<=20&&new Set(keys).size===keys.length&&
   keys.every(k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9]{0,59}$/.test(k));
  if(!plain(p)||p.kind!=='F5_PARTIAL_PLAN_V119'||
   !validOmissions(p.eventOmissions)||!validOmissions(p.priorEventOmissions)||
   !Array.isArray(p.slots)||p.slots.length!==29||
   !Number.isInteger(p.anchorIndex)||p.anchorIndex<0||p.anchorIndex>=29||
   !Number.isFinite(Date.parse(p.anchorAt))||
   p.pastEvidence!=='UNOBSERVED_ADOPTED_FORECAST_ONLY'||
   p.actualObservedCount!==0||p.primaryId===p.secondaryId||
   p.secondaryId===null&&p.sourceMode!=='VERIFIED_EVENT_LIGHTWEIGHT_REFERENCE'||
   !Array.isArray(recipes)||clock?.status!=='TIMELINE_READY')return 'F5_RECORD_SHAPE_INVALID';
  if((p.rootPlanRevision===null)!==Number.isInteger(p.firstAnchorIndex))
   return 'F5_INITIAL_OWNER_INVALID';
  if(p.rootPlanRevision===null&&(!Number.isInteger(p.firstAnchorIndex)||
   p.firstAnchorIndex<0||p.firstAnchorIndex>p.anchorIndex))
   return 'F5_INITIAL_ANCHOR_INVALID';
  const at=Date.parse(p.anchorAt),firstActive=p.anchorIndex+Number(!initialAdoption);
  if(p.prepForecastFrom!==undefined){
   const from=Date.parse(p.prepForecastFrom);
   if(typeof p.prepForecastFrom!=='string'||!Number.isFinite(from)||
    from<Date.parse(clock.windows[0].startsAt)||from>at)return 'F5_PREP_FORECAST_ORIGIN_INVALID';
  }
  const allowed=new Set(recipes.map(r=>r.id));
  for(let i=0;i<29;i++){
   const w=p.slots[i],ref=clock.windows[i];
   // Older accepted records could label the exact start instant as future.
   const legacyBoundary=i===p.anchorIndex&&at===Date.parse(ref.startsAt)&&
    w?.windowPhase==='FUTURE_FORECAST';
   if(!plain(w)||!clockFields(w,ref)||
    (w.windowPhase!==statusFor(ref,at)&&!legacyBoundary)||
    !Array.isArray(w.teamIds)||
    !(five(w.teamIds)||w.teamIds.length===0&&(i===0||i<p.firstAnchorIndex))||
    (i<p.firstAnchorIndex&&(w.teamIds.length||w.recipeId!==null||w.energyForecast))||
    (w.potChance!==undefined&&(w.recipeId===null||!finite(w.potChance)||
     w.potChance<=0||w.potChance>1))||
    (w.foodChance!==undefined&&(w.recipeId===null||!finite(w.foodChance)||
     w.foodChance<=0||w.foodChance>1))||
    (w.mealAt!==undefined&&(w.recipeId===null||i!==p.firstAnchorIndex||typeof w.mealAt!=='string'||
     !(Date.parse(ref.startsAt)<=Date.parse(w.mealAt)&&Date.parse(w.mealAt)<Date.parse(ref.endsAt)&&
       Date.parse(w.mealAt)<=at)))||
    w.recipeId!==null&&(!allowed.has(w.recipeId)||ref.slot==='sleep'))
    return 'F5_RECORD_TIMELINE_OR_SOURCE_INVALID';
   if(i<p.anchorIndex&&w.remainingHours!==0)return 'F5_PAST_RECOMPUTED';
   if(i===p.anchorIndex&&
    (w.remainingHours<=0||w.remainingHours>ref.hours))
    return 'F5_ACTIVE_REMAINDER_INVALID';
   if(i>p.anchorIndex&&w.remainingHours!==ref.hours)
    return 'F5_FUTURE_HOURS_INVALID';
   if(i>=firstActive&&ref.slot==='morning'&&
    (w.teamIds[4]!==p.primaryId||p.secondaryId!==null&&w.teamIds[3]!==p.secondaryId))
    return 'F5_FUTURE_HEALER_INVALID';
   if(i>=firstActive&&['noon','evening'].includes(ref.slot)&&
    (w.teamIds[4]!==p.primaryId||w.teamIds.includes(p.secondaryId)))
    return 'F5_FUTURE_HEALER_INVALID';
  }
  if(p.slots.findIndex(w=>w.windowPhase!=='PAST_FORECAST_ONLY')!==p.anchorIndex)
   return 'F5_SPLIT_INDEX_INVALID';
  return null;
 }
 function read(storage,ctx,identity,sourceCommit,recipes,clock,store){
  try{
   if(ctx?.status!=='CONTEXT_READY'||identity?.status!=='IDENTITIES_READY')
    return fail('F5_READ_CONTEXT_REQUIRED');
   const raw=storage.getItem(key(ctx));
   if(raw===null)return {status:'EMPTY'};
   if(raw.length>4000000)return fail('F5_RECORD_TOO_BIG');
   const p=JSON.parse(raw),root=storage.getItem(oldKey(store,ctx));
   const original=JSON.parse(root);
   if((root===null?p.rootPlanRevision!==null:
    original.kind!=='REAL_BOX_PLAN_V112'||original.weekStart!==ctx.weekStart||
    original.eventId!==ctx.eventId||original.revision!==p.rootPlanRevision)||
    p.eventId!==ctx.eventId||p.weekStart!==ctx.weekStart||
    p.sourceCommit!==sourceCommit)return fail('F5_SAVED_OWNER_SOURCE_OR_ROOT_CHANGED');
   const wrong=shape(p,clock,recipes);
   if(wrong)return fail(wrong);
   const all=[p.primaryId,...(p.secondaryId===null?[]:[p.secondaryId]),...p.slots.flatMap(w=>w.teamIds)];
   const required=ctx.generation?.revision===p.revision&&ctx.binding?
    all.filter(id=>identity.byId.has(id)||!ctx.binding.proof.removed.includes(id)):all;
   if(!idsOK(required,identity)||required.some(id=>
     identity.digests.filter(x=>x===identity.digests[identity.byId.get(id)]).length!==1))
    return fail('F5_SAVED_BOX_CHANGED_OR_AMBIGUOUS');
   const stale=p.conditionRevision!==ctx.conditionRevision||
    p.inventoryRevision!==ctx.inventoryRevision||
    p.planningBasis!==basis(ctx)||
    p.autoSleep!==ctx.autoSleep;
   return {status:stale?'STALE_ADOPTED':'ADOPTED',
    ...(stale?{reason:'F5_SAVED_INPUTS_CHANGED'}:{}),
    displayRoot:original,
    plan:{...p,previousWeekCarryUnknown:original===null||original.previousWeekCarryUnknown===true},
    revision:raw,slots:p.slots.map(w=>({...w,
     teamIndices:w.teamIds.map(id=>identity.byId.get(id))}))};
  }catch(_){return fail('F5_SAVED_READ_FAILED');}
 }
 function adopt(storage,ctx,proposal,identity,sourceCommit,recipes,clock,store,ingredients){
  try{
   if(proposal?.status!=='PROVISIONAL'||proposal.stage!=='F5_REMAINING_V119'||
    ctx?.status!=='CONTEXT_READY'||identity?.status!=='IDENTITIES_READY'||
    ctx.weekStart!==proposal.weekStart||ctx.eventId!==proposal.eventId||
    ctx.inventoryRevision!==proposal.inventoryRevision||
    ctx.conditionRevision!==proposal.conditionRevision||
    ctx.inventorySavedAt!==proposal.inventorySavedAt||
    basis(ctx)!==proposal.planningBasis||
    proposal.sourceCommit!==sourceCommit)
    return fail('F5_PROPOSAL_CONTEXT_CHANGED');
   const freshness=anchorIssue(clock,Date.parse(proposal.inventorySavedAt));
   if(freshness)return fail(freshness.reason,freshness.inventoryIssue);
   if(proposal.initial===true&&breakfastStatus(ctx)!==proposal.breakfastStatus)
    return fail('F5_PROPOSAL_CONTEXT_CHANGED');
   const currentRoot=storage.getItem(oldKey(store,ctx));
   const currentPartial=storage.getItem(key(ctx));
   if(currentRoot!==proposal.rootPlanRaw||
    currentPartial!==proposal.expectedPartialRaw||
    proposal.baseRaw!==(currentPartial??currentRoot))
    return fail('F5_ADOPTION_CHANGED_SINCE_REVIEW');
   if(storage.getItem('pokesleep-strategy-e7-box-v1')!==identity.boxRaw||
    storage.getItem(store.LEDGER)!==identity.ledgerRevision)
    return fail('F5_BOX_CHANGED_SINCE_REVIEW');
   const old=JSON.parse(currentRoot);
   const baseline=currentPartial?JSON.parse(currentPartial):old;
   if(!breakfastAdjustment(baseline,ctx,recipes,ingredients))
    return fail('F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
   const translate=team=>team.map(id=>{
    if(typeof id!=='string'||!/^p(?:0|[1-9]\d*)$/.test(id))
     throw Error('BAD_ROSTER_REFERENCE');
    const ret=identity.ids[Number(id.slice(1))];
    if(!ret)throw Error('BAD_ROSTER_REFERENCE');
    return ret;
   });
   const slots=proposal.slots.map((w,i)=>({
    day:w.day,slot:w.slot,source:w.source,
    startsAt:w.startsAt,endsAt:w.endsAt,teamIds:ctx.binding&&i<=proposal.anchorIndex?baseline.slots[i].teamIds:translate(w.team),
    recipeId:w.recipeId,...(w.potChance!==undefined?{potChance:w.potChance}:{}),
    ...(w.foodChance!==undefined?{foodChance:w.foodChance}:{}),
    ...(w.mealAt!==undefined?{mealAt:w.mealAt}:{}),windowPhase:w.windowPhase,
    remainingHours:w.remainingHours,
    ...forecastField(w)
   }));
   const breakfastUse=currentPartial?baseline.breakfastUse:proposal.breakfastUse;
   const record={kind:'F5_PARTIAL_PLAN_V119',version:1,
    weekStart:ctx.weekStart,eventId:ctx.eventId,
    rootPlanRevision:old?.revision??null,
    ...(Number.isInteger(proposal.firstAnchorIndex)?{firstAnchorIndex:proposal.firstAnchorIndex}:{}),
    ...(breakfastUse!==undefined?{breakfastUse}:{}),
    conditionRevision:ctx.conditionRevision,
    inventoryRevision:ctx.inventoryRevision,inventorySavedAt:ctx.inventorySavedAt,
    planningBasis:proposal.planningBasis,sourceCommit,
    anchorAt:proposal.anchorAt,anchorIndex:proposal.anchorIndex,
    ...(proposal.prepForecastFrom?{prepForecastFrom:proposal.prepForecastFrom}:{}),
    primaryId:translate([proposal.selectedPrimary])[0],
    secondaryId:proposal.selectedSecondary===null?null:translate([proposal.selectedSecondary])[0],
    expectedRemainingEnergy:proposal.expectedRemainingEnergy,
    ...(proposal.eventOmissions?{eventOmissions:proposal.eventOmissions}:{}),
    ...(proposal.priorEventOmissions?{priorEventOmissions:proposal.priorEventOmissions}:{}),
    candidatePairsChecked:proposal.candidatePairsChecked,
    pastEvidence:'UNOBSERVED_ADOPTED_FORECAST_ONLY',
    actualObservedCount:0,autoSleep:ctx.autoSleep,
    sourceMode:proposal.m1Reference?
    (proposal.eventSourceId?'VERIFIED_EVENT_LIGHTWEIGHT_REFERENCE':'M1_NEUTRAL_LIGHTWEIGHT'):
    proposal.officialEffectsExcluded?'UNBONUSED_EVENT_REFERENCE':'NEUTRAL',
    weeklyEnergyCertified:false,slots,...(ctx.generation??{revision:rev()}),
    ...(ctx.inputBasis?{inputBasis:ctx.inputBasis}:{}),
    ...(identity.rows?store.displaySnapshot(slots,identity,baseline,proposal.anchorIndex,old):{})};
   const issue=shape(record,clock,recipes,currentPartial===null&&currentRoot===null);
   if(issue)return fail('PROPOSED_'+issue);
   if(!baseline&&breakfastSlot(record)&&!breakfastAdjustment(record,ctx,recipes,ingredients)?.same)
    return fail('F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
   // All earlier windows + active team's historical projection remain byte-
   // equivalent in stable-ID space. No past is made into a verified observation.
   for(let i=0;baseline&&i<=proposal.anchorIndex;i++){
    const a=record.slots[i],b=baseline.slots[i];
    if(a.recipeId!==b.recipeId||a.potChance!==b.potChance||a.foodChance!==b.foodChance||
     a.mealAt!==b.mealAt||!sameLine(a.teamIds,b.teamIds))
     return fail('F5_PAST_OR_ACTIVE_TEAM_CHANGED');
   }
   // Validate display ledger without changing existing ranking or legacy reads.
   if(damagedInterval(baseline,record.anchorIndex))return fail('F5_SKILL_HISTORY_UNVERIFIED');
   {
    const summary=energySummary(record.slots,record),at=Date.parse(record.anchorAt);
    if(!summary.remaining||!finite(record.expectedRemainingEnergy)||
     Math.abs(energySum(summary.remaining)-record.expectedRemainingEnergy)>0.001)
     return fail('F5_ENERGY_FORECAST_MISMATCH');
    for(let i=0;i<record.anchorIndex;i++){
     const previous=baseline?.slots[i],row=record.slots[i];
     if(hasForecast(row)!==hasForecast(previous)||
        JSON.stringify(row.energyForecast)!==JSON.stringify(previous?.energyForecast))
      return fail('F5_PAST_ENERGY_FORECAST_CHANGED');
     if(hasForecast(previous))row.energyForecast=previous.energyForecast;
    }
    const active=record.slots[record.anchorIndex];
    const prior=baseline?.slots[record.anchorIndex];
    const before=lostOrigin(baseline,record.anchorIndex)?null:elapsedForecast(prior,at);
    const known=before===null?elapsedPart(prior,at,true):null;
    if(Date.parse(active.energyForecast?.from)!==at||
     JSON.stringify(active.energyForecast?.before)!==JSON.stringify(before)||
     JSON.stringify(active.energyForecast?.knownBefore??null)!==JSON.stringify(known))
     return fail('F5_ACTIVE_ENERGY_FORECAST_CHANGED');
   }
   const dup=record.slots.slice(ctx.binding?proposal.anchorIndex+1:0).flatMap(w=>w.teamIds)
    .concat(record.primaryId,record.secondaryId===null?[]:[record.secondaryId]);
   if(!idsOK(dup,identity))return fail('F5_IDENTITY_INVALID');
   // Only the saved baseline can establish an inherited ACTIVE team.
   // Inventory time has already passed the current-window freshness check.
   const anchor=Date.parse(ctx.inventorySavedAt);
   const activeIndex=clock.windows.findIndex(w=>Date.parse(w.endsAt)>anchor);
   if(record.anchorIndex!==activeIndex||Date.parse(record.anchorAt)!==anchor||
    (!baseline&&record.firstAnchorIndex!==activeIndex))return fail('F5_PROPOSAL_CONTEXT_CHANGED');
   const teamIssue=store.adoptionTeamIssue(ctx,identity,slots,activeIndex+Number(!!baseline),storage);
   if(teamIssue)return fail(teamIssue);
   if(storage.getItem(key(ctx))!==currentPartial||
    storage.getItem(oldKey(store,ctx))!==currentRoot)
    return fail('F5_CONCURRENT_PLAN_CHANGE');
   const raw=JSON.stringify(record);
   // Validate the exact serialized candidate with the normal reader before
   // consuming proof or undo. Confirm the entire write set inside rollback.
   const target=key(ctx),rootKey=oldKey(store,ctx);
   const preview={getItem:k=>k===target?raw:storage.getItem(k)};
   const checked=read(preview,ctx,identity,sourceCommit,recipes,clock,store);
   if(checked.status!=='ADOPTED')return fail(checked.reason||'F5_PROPOSAL_CONTEXT_CHANGED');
   const writes=[[target,currentPartial,raw]];
   if(ctx.undoWrites){
    if(ctx.generation)writes.push([store.proofKey(ctx),storage.getItem(store.proofKey(ctx)),null]);
    writes.push(...ctx.undoWrites(record.revision));
   }
   const guard=[[rootKey,currentRoot],['pokesleep-strategy-e7-box-v1',identity.boxRaw],[store.LEDGER,identity.ledgerRevision]];
   store.commitLocal(storage,writes,null,guard,()=>{
    if(guard.some(([k,before])=>storage.getItem(k)!==before)||
     writes.some(([k,,after])=>storage.getItem(k)!==after))throw Error('F5_WRITE_NOT_CONFIRMED');
   });
   return checked;
  }catch(_){return fail('F5_ADOPTION_FAILED_WITHOUT_CONFIRMED_SAVE');}
 }
 return Object.freeze({mixedStock,dependentCasts,key,reference,read,adopt,shape,energySummary,elapsedForecast,canConfirmBreakfast,anchorIssue});
});
