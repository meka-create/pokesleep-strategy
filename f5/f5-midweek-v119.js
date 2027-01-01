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
 const collection=globalThis.PokeCollection;
 const PREFIX='pokesleep-strategy-f5-v119:partial:',HOUR=3600000;
 const fail=(reason,inventoryIssue)=>Object.freeze({status:'BLOCKED',reason,weeklyEnergyCertified:false,
  ...(inventoryIssue?{inventoryIssue}:{})});
 const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const finite=x=>typeof x==='number'&&Number.isFinite(x);
 const five=x=>Array.isArray(x)&&x.length===5&&new Set(x).size===5;
 const oldKey=(store,c)=>store.key('plan',c.weekStart,c.eventId);
 const key=c=>PREFIX+c.weekStart+':'+encodeURIComponent(c.eventId);
 const productionBasis=c=>[c.fields,c.player,c.savedBerrySetup??null,c.autoSleep,null];
 const basis=c=>JSON.stringify([...productionBasis(c),...(c.zone?[['MAGO1',c.zone]]:[]),
  ...(Object.keys(c.actualSkillOrigins??{}).length?[[
   'ACTUAL_PREP_ORIGINS',c.actualSkillOrigins.potExtra??null,c.actualSkillOrigins.tastyExtra??null]]:[]),
  ...(c.openingPotExtra!=null||c.openingTastyExtra!=null?
   [['ACTUAL_PREP_SKILLS',c.openingPotExtra??null,c.openingTastyExtra??null]]:[])]);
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
 // Game days start at 04:00 JST. The sleep team and its taps stay on
 // the stock clock. Only the upcoming morning can be settled early.
 function earlyDay(clock,at=Date.parse(clock?.asOf)){
  if(clock?.phase!=='DURING')return -1;
  const day=Math.floor((at-Date.parse(clock.startsAt))/(24*HOUR));
  return day>=0&&day<7&&at<Date.parse(clock.windows[4*day+1].startsAt)?day:-1;
 }
 const cookedOn=(plan,day)=>day===0?!!plan?.earlyBreakfast:day>0&&!!(plan?.earlyDays&(1<<day));
 function canConfirmBreakfast(clock,inventorySavedAt){
  const anchor=Date.parse(inventorySavedAt),morning=clock?.windows?.[1];
  return !anchorIssue(clock,anchor)&&(earlyDay(clock)>=0||
   morning?.day===0&&morning.slot==='morning'&&anchor<Date.parse(morning.endsAt));
 }
 const breakfastStatus=c=>canConfirmBreakfast(c.clock,c.inventorySavedAt)?
  (c.breakfastStatus==='COOKED'?'COOKED':'UNCOOKED'):null;
 // Proof is built from event-owned storage on the main thread. The worker
 // receives only the reviewed revision and time, never the undo snapshot.
 function breakfastProof(c,p,timeline,undo,observedAt){
  const stock=timeline?.currentInventory,at=Date.parse(c.inventorySavedAt);
  if(earlyDay(c.clock,at)!==earlyDay(c.clock)||!p||p.weekStart!==c.weekStart||p.eventId!==c.eventId||
     timeline?.version!==2||timeline.weekStart!==c.weekStart||timeline.eventId!==c.eventId||
     stock?.weekStart!==c.weekStart||stock.savedAt!==c.inventorySavedAt||
     stock.revision!==c.inventoryRevision||stock.revision!=='e2:'+stock.savedAt||
     stock.revision===p.inventoryRevision||!plain(stock.values)||
     stockSignature(stock.values)!==stockSignature(c.inventoryValues)||
     !Object.keys(c.inventoryValues).every(k=>stock.values[k]===c.inventoryValues[k]))return null;
  const partial=p.kind==='F5_PARTIAL_PLAN_V119',start=Date.parse(c.clock.startsAt);
  let after=observedAt;
  if(undo!==null){
   if(!plain(undo)||typeof undo.stock!=='string')return null;
   const snapshot=JSON.parse(undo.stock),prior=snapshot?.currentInventory;
   if(snapshot?.eventId!==p.eventId||snapshot.weekStart!==p.weekStart)return null;
   if(undo.version!==1||undo.revision!==p.revision||undo.weekStart!==p.weekStart||undo.eventId!==p.eventId||
      undo.phase!==(partial?'DURING':'BEFORE')||prior?.weekStart!==p.weekStart||
      prior.revision!==p.inventoryRevision||prior.savedAt!==undo.inventoryAt||
      (partial&&undo.inventoryAt!==p.inventorySavedAt)||
      (p.inputBasis&&p.inputBasis.inventoryAt!==undo.inventoryAt))return null;
   after=Date.parse(undo.at);
   if(!(Date.parse(undo.inventoryAt)<=after&&(partial?after>=start:after<start)))return null;
  }else if(!partial&&Date.parse(p.inputBasis?.inventoryAt)<start)after=start-1;
  return finite(after)&&at>after?{revision:p.revision,after}:null;
 }
 function confirmsSave(c,p){
  const proof=c.breakfastProof;
  return proof?.revision===p.revision&&finite(proof.after)&&
   (p.anchorAt===undefined||Date.parse(p.anchorAt)<=proof.after)&&
   proof.after<Date.parse(c.inventorySavedAt)&&c.inventoryRevision!==p.inventoryRevision&&
   c.inventoryRevision==='e2:'+c.inventorySavedAt;
 }
 const earlyMark=()=>({v:1,status:'COOKED'});
 function carriedMeal(p,day){
  const w=p?.slots[4*day+1],e=w?.energyForecast;
  return {id:w?.recipeId??null,energy:p?(cookedOn(p,day)?e.before.meal:e.instant.meal):0};
 }
 function breakfastDecision(ctx,prior,initial,index){
  const day=earlyDay(ctx.clock),marked=cookedOn(prior,day);
  // Preserve the historical Monday response outside an early window.
  const choice=marked||day<0&&prior?.earlyBreakfast?'COOKED':
   (initial||day>=0)?breakfastStatus(ctx):null;
  const exclude=day>=0&&index===4*day&&choice==='COOKED';
  return {day,choice,exclude,target:exclude?4*day+1:-1,
   keepMark:!!prior?.earlyBreakfast||exclude&&day===0,
   days:(prior?.earlyDays??0)|(exclude&&day>0?1<<day:0),
   transition:exclude&&!!prior&&!marked};
 }
 function validChoice(ctx,p,state){
  return !state.exclude||earlyDay(ctx.clock,Date.parse(ctx.inventorySavedAt))===state.day&&
   (!state.transition||confirmsSave(ctx,p));
 }
 function matchesBreakfast(ctx,p,draft){
  const state=breakfastDecision(ctx,p,!p,draft.anchorIndex);
  if(draft.breakfastStatus!==state.choice||!validChoice(ctx,p,state)||
     (state.days?draft.earlyDays!==state.days:Object.hasOwn(draft,'earlyDays')))return false;
  if(state.keepMark?draft.earlyBreakfast?.v!==1||draft.earlyBreakfast.status!=='COOKED'||
     Object.keys(draft.earlyBreakfast).length!==2:Object.hasOwn(draft,'earlyBreakfast'))return false;
  for(let day=0;day<7;day++){
   if(!cookedOn(draft,day))continue;
   const w=draft.slots[4*day+1],meal=carriedMeal(p,day),e=w?.energyForecast;
   if(w?.recipeId!==meal.id||e?.before?.meal!==meal.energy||e.instant.meal!==0||e.spread.meal!==0||
      w.foodChance!==undefined||w.potChance!==undefined||w.mealAt!==undefined)return false;
  }
  return true;
 }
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
 const breakfastSlot=plan=>{
  const i=plan?.firstAnchorIndex;
  return i!=null&&plan?.firstAnchorIndex===i&&plan.slots?.[i]?.recipeId?plan.slots[i]:null
 }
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
 // assumed meal at from. The interval ledger partitions the spread.
 const zero=()=>({berry:0,meal:0,skill:0});
 const validEnergy=x=>plain(x)&&['berry','meal','skill'].every(k=>finite(x[k])&&x[k]>=0);
 const plus=(a,b)=>({berry:a.berry+b.berry,meal:a.meal+b.meal,skill:a.skill+b.skill});
 const energySum=a=>a.berry+a.meal+a.skill;
 const hasForecast=w=>w!=null&&Object.hasOwn(w,'energyForecast');
 const forecastField=w=>hasForecast(w)?{energyForecast:w.energyForecast}:{};
 function validForecast(w){
  if(typeof w?.energyForecast?.from!=='string')return false;
  const e=w.energyForecast,start=Date.parse(w?.startsAt),end=Date.parse(w?.endsAt),from=Date.parse(e?.from);
  return [1,2,3].includes(e?.version)&&Number.isFinite(start)&&Number.isFinite(end)&&
   from>=start&&from<end&&(e.before===null||validEnergy(e.before))&&
   (e.knownBefore===undefined||e.before===null&&validEnergy(e.knownBefore))&&
   validEnergy(e.instant)&&validEnergy(e.spread)&&collection.valid(w);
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
 // Only the unreleased C2 prototype omitted the pre-reset snapshot.
 // Its weekly/partial parent is a sufficient source for the active night.
 function nightInput(w,prior){
  if(w.slot!=='sleep'||w.energyForecast.version!==2||
    !w.energyForecast.timeline.some(r=>r[2]===778))return w;
  const start=prior.anchorIndex??0,flow=prior.anchorEffects?.flow;
  let fallback=(flow?.unknown??(Number.isInteger(prior.firstAnchorIndex)&&
   !prior.slots.slice(prior.firstAnchorIndex,start).some(s=>s.slot==='sleep'&&s.day>=0)))?0:1;
  const miss=new Map(Object.entries(flow?.miss??{}));
  for(const row of prior.slots.slice(start)){
   if(row.startsAt===w.startsAt){
    const preReset=w.energyForecast.timeline.filter(r=>r[2]===778)
     .map(r=>miss.get(row.teamIds[r[1]])??fallback);
    return {...w,energyForecast:{...w.energyForecast,preReset}};
   }
   if(row.slot==='sleep'&&row.day>=0){miss.clear();fallback=1;}
   for(const [,seat,dex,,q,p,cap,n,V,S] of row.energyForecast?.timeline??[])
    if(dex===778)miss.set(row.teamIds[seat],collection.disguise(collection.exposure([q,p,cap,n],1),S,V).S);
  }
  throw Error('F5_SKILL_HISTORY_UNVERIFIED');
 }
 function elapsedPart(w,anchor,allowPartial=false,priorPlan=null){
  if(!validForecast(w))return null;
  const e=w.energyForecast,from=Date.parse(e.from),end=Date.parse(w.endsAt);
  if((e.before===null&&!allowPartial)||anchor<from)return null;
  const prior=e.before??e.knownBefore??zero();
  // Replanning freezes the current meal and elapsed production even when
  // the first estimate for this slot started after the start of the slot.
  return plus(plus(prior,e.instant),collection.elapsed(priorPlan?nightInput(w,priorPlan):w,anchor));
 }
 const elapsedForecast=(w,anchor)=>elapsedPart(w,anchor);
 function emptyOpening(w,plan){
  const e=w.energyForecast,team=w.teamIds??w.team;
  const start=Date.parse(plan.weekStart+'T04:00:00+09:00');
  return plan.earlyBreakfast?.v===1&&plan.earlyBreakfast.status==='COOKED'&&
   w.day===-1&&w.slot==='sleep'&&w.source==='PREVIOUS_WEEK_SLEEP'&&
   Date.parse(w.startsAt)===start&&Date.parse(w.endsAt)===start+3.5*HOUR&&
   Array.isArray(team)&&!team.length&&w.recipeId===null&&
   !energySum(e.instant)&&!energySum(e.spread)&&(!e.knownBefore||!energySum(e.knownBefore));
 }
 function energySummary(slots,plan){
  if(!Array.isArray(slots)||slots.length!==29)return {weekly:null,remaining:null};
  let weekly=zero(),remaining=zero(),known=true,remainingKnown=true;
  for(const [i,w] of slots.entries()){
   if(!verifiedForecast(w,plan,i)){
    known=false;if(w?.windowPhase!=='PAST_FORECAST_ONLY')remainingKnown=false;
    continue;
   }
   const e=w.energyForecast,rest=plus(e.instant,e.spread);
   // Only the unevaluated, empty opening may be absent. Keep its stored
   // unknown prefix intact and never turn other unknown history into zero.
   if(i===0&&plan?.earlyBreakfast){
    if(!emptyOpening(w,plan)||energySum(e.before??zero()))known=false;
   }else if(e.before===null)known=false;
   else weekly=plus(weekly,plus(e.before,rest));
   if(w.windowPhase!=='PAST_FORECAST_ONLY')remaining=plus(remaining,rest);
  }
  return {weekly:known&&validEnergy(weekly)?weekly:null,
   remaining:remainingKnown&&validEnergy(remaining)?remaining:null};
 }
 // Display only. The adoption check still compares the remaining horizon.
 // Resolve once against the proposal's verified Box, never the current Box at redraw.
 const omittedSkills=new Map([
  ['Skillful Help S','おてつだいカバーによる追加のスキル発動は予測エナジーに含みません。'],
  ['Energizing Cheer S (Nuzzle)','ほっぺすりすりによるげんき回復と追加のスキル発動は予測に含みません。'],
  ['Cooking Power-Up S (Minus)','マイナスによる味方のげんき回復は予測に含みません。'],
  ['Charge Energy S (Moonlight)','つきのひかりによるげんき回復は予測に含みません。'],
  ['Charge Strength S (Stockpile)','たくわえるの効果は予測に含みません。'],
  ['Metronome','ゆびをふるの効果は予測に含みません。'],
  ['Skill Copy (Transform)','へんしんはエナジーチャージのコピーのみを予測しています。'],
  ['Skill Copy (Mimic)','ものまねはエナジーチャージのコピーのみを予測しています。'],
  ['darkrai','ダークライによる味方のげんき低下は予測に含みません。']
 ]);
 // Review only. Evidence of evaluation is independent of proc count and caps.
 function reviewMessages(reviewCodes,effects,values){
  const {MOON,MINUS,NUZZLE}=values;
  const coveredBy=new Map([[MOON,'moon'],[MINUS,'minus'],['darkrai','drain']]);
  const messages=[];
  const codes=[...new Set(reviewCodes)].filter(code=>!effects.includes(coveredBy.get(code)));
  const bothCopies=codes.includes('Skill Copy (Transform)')&&codes.includes('Skill Copy (Mimic)');
  for(const code of codes){
   if(bothCopies&&code==='Skill Copy (Mimic)')continue;
   const message=bothCopies&&code==='Skill Copy (Transform)'?
    'へんしん・ものまねはエナジーチャージのコピーのみを予測しています。':
     code===NUZZLE&&effects.includes('nuzzle')?
     'ほっぺすりすりによる追加のスキル発動は予測エナジーに含みません。':omittedSkills.get(code);
   if(message)messages.push(message);
  }
  return messages;
 }
 function selectedOmissions(slots,rows,snapshot,legal,values){
  const selected=new Map(),codes=new Set();
  function skill(id){
   if(selected.has(id))return selected.get(id);
   const row=rows[Number(id.slice(1))],name=legal.speciesName(row?.pokemon);
   const form=legal.additionalForm(name)||snapshot.targets.find(t=>t.name===name);
   const code=name==='ダークライ'?'darkrai':name==='ミュウ'?
    legal.mewSelection(row?.mainSkill,snapshot.dictionaries):form?.sourceProfile.mainSkill;
   selected.set(id,code);
   return code;
  }
  for(const slot of slots){
   if(slot.windowPhase==='PAST_FORECAST_ONLY'||
      (slot.windowPhase==='ACTIVE_REMAINDER'&&!(slot.remainingHours>0)))continue;
   const team=slot.team.map(skill);
   for(const code of team){
    if(code==='darkrai'&&slot.slot!=='sleep')continue;
    if(code===values.MINUS&&team.filter(values.isPartner).length<2)continue;
    codes.add(code);
   }
  }
  return [...omittedSkills.keys()].filter(code=>codes.has(code));
 }
 // Only a verified prefix may precede an individual forecast. At a reset
 // start at the previous checkpoint instead: its before is already paid.
 // A read stops BEFORE instant at the cut. A new adoption freezes that
 // meal and the ledger up to the inventory observation, just like elapsedPart.
 function ledgerPrefix(plan,cut,delta,adopting){
  const {slots,firstAnchorIndex:first,anchorIndex:active}=plan;
  const start=Date.parse(plan.weekStart+'T04:00:00+09:00'),end=start+168*HOUR;
  const partial=Number.isInteger(first),lo=delta?active??0:partial?first:0;
  if(slots?.length!==29||!(start<=cut&&cut<end)||Date.parse(slots[0].startsAt)!==start||
     Date.parse(slots[28].endsAt)!==end||lo<0||lo>28||
     partial&&(first>active||slots.slice(0,first).some(hasForecast)))return null;
  let before=zero();
  for(let i=lo;i<slots.length;i++){
   const w=slots[i];
   if(!verifiedForecast(w,plan,i)||i&&slots[i-1].endsAt!==w.startsAt||
      plan.anchorAt&&w.windowPhase!==statusFor(w,Date.parse(plan.anchorAt)))return null;
   const e=w.energyForecast,from=Date.parse(e.from);
   if(cut<from)return null; // an older cut inside a folded before is not splittable
   if(!delta){
    if(e.before===null&&i!==first&&!(i===0&&emptyOpening(w,plan)))return null;
    before=plus(before,e.before??e.knownBefore??zero());
   }
   if(cut<Date.parse(w.endsAt)){
    if(adopting||cut>from)before=plus(before,plus(e.instant,collection.elapsed(nightInput(w,plan),cut)));
    // Early breakfast is booked on the following morning row. In delta
    // mode the prior checkpoint already owns this credit.
    if(!delta&&w.slot==='sleep'&&cookedOn(plan,w.day+1)){
     const morning=slots[i+1];
     if(!verifiedForecast(morning,plan,i+1)||!morning.energyForecast.before)return null;
     before.meal+=morning.energyForecast.before.meal;
    }
    return validEnergy(before)?before:null;
   }
   before=plus(before,plus(e.instant,e.spread));
  }
  return null;
 }
 function forecastHistory(plan,x,resetAt,breakfast){
  const partial=Number.isInteger(plan.firstAnchorIndex);
  const first=plan.slots[plan.firstAnchorIndex];
  const start=Date.parse(partial?first?.mealAt??first?.energyForecast?.from:plan.slots[0].startsAt);
  let origin=x?.origin??x?.at,period=x?.period,before={...x?.before};
  if(!x||period==='残期間'&&origin<=x.at){
   const prefix=ledgerPrefix(plan,x?origin:resetAt,false,!x);
   if(prefix){
    period=partial?'作戦期間':'週間';origin=start;
    before=x?plus(prefix,before):prefix;
   }else if(!x)return null;
  }
  if(resetAt!==undefined){
   if(x){
    const delta=ledgerPrefix(plan,resetAt,true,true);
    if(!delta||resetAt<x.at)return null;
    before=plus(before,delta);
   }
   if(breakfast?.transition)before.meal+=carriedMeal(plan,breakfast.day).energy;
  }
  if(period==='作戦期間'&&origin===Date.parse(plan.slots[0].startsAt))period='週間';
  return validEnergy(before)?{origin,period,before}:null;
 }
 function displayEnergy(plan){
  const x=globalThis.PokeF4CRealStoreV112?.selectedForecast?.(plan);
  if(x){
   const {period,before}=forecastHistory(plan,x)??x;
   return {period,values:plus(before,x.energy),individual:true,approximate:x.approximate};
  }
  const slots=plan?.slots,{weekly,remaining}=energySummary(slots,plan);
  if(weekly)return {period:'週間',values:weekly};
  if(plan?.kind!=='F5_PARTIAL_PLAN_V119'&&plan?.stage!=='F5_REMAINING_V119')
   return {period:'週間',values:null};
  const fallback={period:'残期間',values:remaining};
  const {firstAnchorIndex:first,anchorIndex:active}=plan;
  if(!remaining||!Number.isInteger(first)||!Number.isInteger(active)||
     first<0||first>active||active>=slots.length||plan.earlyBreakfast)return fallback;
  const at=Date.parse(plan.anchorAt);
  const end=Date.parse(plan.weekStart+'T04:00:00+09:00')+168*HOUR;
  if(Date.parse(slots[28].endsAt)!==end||slots.slice(0,first).some(hasForecast))return fallback;
  let total=zero();
  for(let i=first;i<slots.length;i++){
   const w=slots[i];
   if(!verifiedForecast(w,plan,i)||w.windowPhase!==statusFor(w,at)||
      (i>first&&slots[i-1].endsAt!==w.startsAt))return fallback;
   const e=w.energyForecast;
   // Only the first window can start with unplanned time. Repeated
   // proposals move "from" and freeze the covered part in knownBefore.
   if(e.before===null&&i!==first)return fallback;
   const prior=e.before??e.knownBefore;
   if(prior)total=plus(total,prior);
   total=plus(total,plus(e.instant,e.spread));
  }
  return validEnergy(total)?{period:'作戦期間',values:total}:fallback;
 }
 // Replay the adopted forecast from each supported observation. The
 // observation itself is scoped to the stock snapshot where it was entered.
 function effectSnapshot(ctx,pot,tasty,flow){
  const carry=flow&&(flow.zone||flow.revision||Object.keys(flow.miss).length);
  return {...(carry?{flow}:{}),pot:[...pot],...(pot.link?{link:globalThis.PokeM1LiteEnergyV128.packLink(pot)}:{}),tasty:tasty.tastyDistribution,inputs:[
   ctx.openingPotExtra??ctx.actualSkillOrigins?.potExtra?.value??null,
   ctx.openingTastyExtra??ctx.actualSkillOrigins?.tastyExtra?.value??null]};
 }
 function openingSkillState({ctx,prior,initial,old,anchor,anchorIndex,store,
   level70ById,m1Lite,kernel,fieldBonus,event,effectivePot}){
  const potManual=ctx.openingPotExtra!=null,tastyManual=ctx.openingTastyExtra!=null;
  // The previous anchor stores post-meal state. Replay only newly elapsed
  // projections, in tap order, including the new temporary collection.
  const {transition,day,target}=breakfastDecision(ctx,prior,initial,anchorIndex);
  const from=initial?anchor:Date.parse(prior.anchorAt??old[anchorIndex===0?0:1].startsAt);
  const defaults=initial&&anchorIndex<=1&&breakfastStatus(ctx)==='UNCOOKED'?[200,70]:[0,0];
  const seed=(key,max)=>{
   const v=ctx.actualSkillOrigins?.[key],at=Date.parse(v?.at);
   // The first inventory is a collection boundary, not an observation.
   // Only carry a proven value through an interval without a possible meal.
   const carry=initial&&at<anchor&&at>=Date.parse(ctx.weekStart+'T04:00:00+09:00')&&
    (anchorIndex<=1&&breakfastStatus(ctx)==='UNCOOKED'||
     (anchorIndex>1||breakfastStatus(ctx)===null)&&
     store.skillMealPeriod(v.at)===store.skillMealPeriod(ctx.inventorySavedAt));
   // A confirmed breakfast excludes pre-cook observations at the transition.
   // Later observations, including auto, use the normal anchor/input guards.
   if((transition||initial&&breakfastStatus(ctx)==='COOKED')&&
      (at!==anchor||v?.inventoryRevision!==ctx.inventoryRevision||v.auto))return null;
   return !v?.legacy&&v?.value!=null&&boundedInput(v.value,max)&&(at>=from||carry)&&at<=anchor?
    {at,value:v.value}:null;
  };
  const potSeed=seed('potExtra',200),tastySeed=seed('tastyExtra',70);
  const base=prior?.openingSeed??defaults;
  const openingSeed=initial?[ctx.openingPotExtra??potSeed?.value??base[0],
   ctx.openingTastyExtra??tastySeed?.value??base[1]]:base;
  const init=value=>kernel.initial({potExtra:0,tastyExtra:value});
  const state=prior?.anchorEffects;
  let potOdds=new Map(state?.pot??[[openingSeed[0],1]]);
  let tasty=state?{...init(0),tastyDistribution:state.tasty}:init(openingSeed[1]);
  if(state?.link)m1Lite.restoreLink(potOdds,tasty,state.link);
  if(transition&&day===0){
   // No casts or uncertain production before 07:30. Use the adopted
   // distribution and the kernel's weekday reset, never today's pot/price.
   const w=prior.slots[1];
   if(w.recipeId){
    if(prior.anchorAt&&!state||(w.foodChance??1)!==1||(w.potChance??1)!==1)throw Error('F5_SKILL_HISTORY_UNVERIFIED');
    tasty=kernel.cook(tasty,{baseEnergy:1,successEnergy:2,day:0,useCritical:true}).state;
   }else tasty=init(0);
   potOdds=new Map([[0,1]]);
  }
  // A repeated pre-meal snapshot already had its meal applied. A changed
  // explicit value is still meaningful, including zero.
  const observed=(manual,origin,k,i)=>{
   const value=manual?ctx[k]:origin?.value;
   if(value==null||state&&origin?.at===from&&!manual&&state.inputs[i]===value)return null;
   if(state&&from===anchor&&state.inputs[i]===value)return null;
   return value;
  };
  const pot=observed(potManual,potSeed,'openingPotExtra',0);
  const previousField=prior?.planningBasis?.startsWith('[')?JSON.parse(prior.planningBasis)?.[0]?.field:null;
  const moved=previousField&&previousField!==ctx.fields.field;
  const unseen=initial||Number.isInteger(prior?.firstAnchorIndex)&&
   !prior.slots.slice(prior.firstAnchorIndex,prior.anchorIndex).some(w=>w.slot==='sleep'&&w.day>=0);
  const flow={unknown:unseen,revision:'',...state?.flow,miss:{...state?.flow?.miss}};
  let zoneFrom=from;
  if(moved){delete flow.zone;flow.revision='';zoneFrom=anchor;}
  if(ctx.zone&&ctx.zone.revision!==flow.revision){
   const at=Date.parse(ctx.zone.at);
   if(at>anchor||!Number.isFinite(at)||!boundedInput(ctx.zone.value,240))throw Error('ZONE_ORIGIN_INVALID');
   flow.revision=ctx.zone.revision;
   zoneFrom=Math.max(from,at);
   if(ctx.zone.value===null)delete flow.zone;
   else flow.zone=collection.zoneSeed(ctx.zone.value);
  }
  const chance=observed(tastyManual,tastySeed,'openingTastyExtra',1)??(moved?0:null);
  if(pot!==null)potOdds=new Map([[pot,1]]);
  if(chance!==null){tasty=init(chance);potOdds=new Map(potOdds);}
  const potFrom=pot===null?from:potManual?anchor:potSeed.at;
  const tastyFrom=chance===null?from:tastyManual||!tastySeed?anchor:tastySeed.at;
  if(!initial&&anchorIndex>0)for(let i=prior.anchorIndex??1;i<=anchorIndex;i++){
   const w=old[i],start=Date.parse(w.startsAt);
   if(!w.team.length)continue;
   // The first adoption has already paid for its active meal. Other
   // recipes consume only the odds forecast for that saved meal.
   const dish=w.recipeId&&level70ById.get(w.recipeId);
   const repeat=state&&i===prior.anchorIndex&&w.mealAt&&Date.parse(w.mealAt)===anchor;
   if(dish&&!(w.slot==='morning'&&cookedOn(prior,w.day))&&(!state||i!==prior.anchorIndex||repeat)){
    const food=w.foodChance??1,prob=w.potChance??1;
    if(repeat?chance!==null:start>tastyFrom||start===tastyFrom&&chance===null){
     const result=m1Lite.cook(tasty,dish,fieldBonus,event.dish,w.day,kernel);
      const size=Object.values(dish.requirements).reduce((n,v)=>n+v,0);
      tasty=potOdds.link&&prob<1?m1Lite.conditionalMeal(potOdds,size,effectivePot,w.day,ctx.fields.camp,food,
       t=>m1Lite.cook(t,dish,fieldBonus,event.dish,w.day,kernel)).tasty:m1Lite.mixTasty(tasty,result.state,food*prob);
    }
    if(repeat?pot!==null:start>potFrom||start===potFrom&&pot===null){
     const size=Object.values(dish.requirements).reduce((n,v)=>n+v,0);
     const odds=m1Lite.potProbability(potOdds,size,effectivePot,w.day===6,ctx.fields.camp);
     potOdds=m1Lite.spendPot(potOdds,size,effectivePot,w.day===6,ctx.fields.camp,odds,food);
    }
   }
   collection.visit(w,anchor,(j,t,f)=>{
    const end=Math.min(anchor,start+t[0]*HOUR);
    const e=w.energyForecast,left=j?e.taps[j-1][0]:(Date.parse(e.from)-start)/HOUR;
    const after=at=>end<=at?0:Math.max(0,f-(at>start+left*HOUR?
     collection.duration(w,left,(at-start)/HOUR)/collection.duration(w,left,t[0]):0));
    if(w.slot==='sleep'&&t[0]===7.5&&f===1){flow.miss={};flow.unknown=false;}
    for(const [tap,seat,dex,,q,p,cap,n,V,x] of e.timeline??[]){
     if(tap!==j)continue;
     const id=prior.slots[i].teamIds[seat];
     if(dex===150){
      const part=after(zoneFrom);
      if(part)flow.zone=collection.advanceZone(flow.zone,x,collection.exposure([q,p,cap,n],part),true);
     }else{
      const startS=w.slot==='sleep'&&f<1?(flow.miss[id]??(flow.unknown?0:1)):x;
      flow.miss[id]=collection.disguise(collection.exposure([q,p,cap,n],f),startS,V).S;
     }
    }
    for(const row of collection.rows(e.effects,j)){
     if(row.length===6){
      const part=after(row[4]?potFrom:tastyFrom);
      if(part)({potOdds,tasty}=collection.applyCast(m1Lite,kernel,globalThis.PokeF1SkillValues,
       potOdds,tasty,row,collection.exposure(row,part)));
      continue;
     }
     // Observing one side cuts the joint draw at that temporary collection.
     const a=row[4]?after(potFrom):0,b=after(tastyFrom),common=Math.min(a,b);
     if(a!==b)({potOdds,tasty}=m1Lite.grant(potOdds,tasty,a>b?row[4]:0,b>a?row[6]:0,
      collection.exposure(row,Math.abs(a-b))));
     if(common)({potOdds,tasty}=m1Lite.grant(potOdds,tasty,row[4],row[6],collection.exposure(row,common)));
    }
   });
  }
  // Tue-Sun: settle elapsed casts first. Post-cook observations override
  // each component independently, including explicit zero.
  if(transition&&day>0){
   if(pot===null)potOdds=new Map([[0,1]]);
   if(chance===null)tasty=prior.slots[target].recipeId?
    kernel.cook(tasty,{baseEnergy:1,successEnergy:2,day,useCritical:true}).state:init(0);
  }
  if(tasty.status!=='STATE_READY')throw Error('F5_M1_INITIAL_TASTY_INVALID');
  const expectedPot=[...potOdds].reduce((n,[value,mass])=>n+value*mass,0);
  const expectedTasty=tasty.tastyDistribution.reduce((n,mass,value)=>n+value*mass,0);
  const mode=(manual,origin)=>manual?'MANUAL':origin||from<anchor?'AUTO_PROJECTED':'AUTO_BASELINE';
  // Share the decision made by observed(), not the original text fields.
  // null preserves that member of each simulated pair. Zero is an observation.
  const updates={pot,chance,potFrom,tastyFrom,
   repeat:!!state&&Date.parse(old[anchorIndex]?.mealAt)===anchor&&prior.anchorIndex===anchorIndex};
  return {flow,tasty,potOdds,openingSeed,expectedPot,expectedTasty,updates,from:new Date(Math.min(anchor,from)).toISOString(),
   summary:{pot:{mode:mode(potManual,potSeed),expected:expectedPot},
    tasty:{mode:mode(tastyManual,tastySeed),expected:expectedTasty}}};
 }
 function loadSavedAdoption(ctx,previous,identity,deps,initial){
  const rootRaw=deps.storage?.getItem(oldKey(deps.store,ctx));
  const partialRaw=deps.storage.getItem(key(ctx));
  const unplanned=previous?.plan?.firstAnchorIndex;
  const rootPlan=initial?null:JSON.parse(rootRaw);
  if(initial){
   if(rootRaw!==null||partialRaw!==null)return fail('F5_EXISTING_ADOPTION_REQUIRED');
  }else{
   if(!deps.store.sameLedger(previous.plan,identity)||!deps.store.sameLedger(rootPlan,identity))
    return fail('F5_PREVIOUS_PLAN_ROOT_CHANGED');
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
  return {rootRaw,partialRaw,unplanned,rootPlan};
 }
 // Retain every referenced id, even in slots that will be replaced.
 // Manual nights are references only. Automatic selection keeps its own pool.
 function referencedIds(initial,previous,ctx,deps){
  const fixedTeams=[];
  const retain=indices=>{
   if(!Array.isArray(indices)||indices.length>5)throw Error('FIXED_TEAM_SIZE');
   fixedTeams.push(indices.map(i=>'p'+i));
  };
  if(!initial)for(const slot of previous.slots)retain(slot.teamIndices);
  if(!ctx.autoSleep&&Array.isArray(deps.manualNights))
   for(const team of deps.manualNights.slice(0,7))if(team!=null)retain(team);
  return new Set(fixedTeams.flat());
 }
 function priorSlots(initial,previous,clock,eligible,unplanned,savedPlan){
  return initial?clock.windows.map(w=>({...w,team:[],recipeId:null})):previous.slots.map((w,i)=>{
   if(!clockFields(w,clock.windows[i])||!Array.isArray(w.teamIndices))
    throw Error('PRIOR_SLOT_TIMELINE_INVALID');
   const team=w.teamIndices.map(j=>'p'+j);
   if(team.some(id=>!eligible.has(id))||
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
 }
 function resolveNights(clock,first,old,keepNight,selectNight,eligible,legalSpecialTeam){
  const nightTeams=new Map(),linkedNights=new Map(),productionNights=new Map();
  for(const w of clock.windows.slice(first)){
   if(w.slot!=='sleep'||w.day<0)continue;
   const i=clock.windows.indexOf(w);
   if(keepNight&&keepNight(old[i].team))continue;
   const reserve=[],steady=[];
   const indices=selectNight(w,i,reserve,steady);
   if(reserve.length)linkedNights.set(w.day,reserve);
   if(!five(indices)||indices.some(i=>!eligible.has('p'+i)))
    return fail('SLEEP_PARTIES_NOT_CONFIGURED');
   const ids=indices.map(i=>'p'+i);
   if(!legalSpecialTeam(ids))return fail('F5_SPECIAL_TEAM_LIMIT');
   if(steady.length&&legalSpecialTeam(steady))productionNights.set(w.day,steady);
   nightTeams.set(w.day,ids);
  }
  // Resolve only the actual eligible later night choices, including
  // unchanged inherited manual nights. Do not create extra search lanes.
  const futureNights=new Map(nightTeams);
  for(const w of old)if(w.slot==='sleep'&&w.day>=0&&!futureNights.has(w.day)&&w.team.length)
   futureNights.set(w.day,w.team);
  const steadyNights=new Map([...futureNights,...productionNights]);
  return {nightTeams,linkedNights,productionNights,futureNights,steadyNights};
 }
 // choose sorts each supplied group in place. The alternative screen sees
 // the sorted solo group and the original pair order.
 function selectFinalists(possibilities,soloPossibilities,profileMap,deps,independent,searchPair,comparison){
  const compareEnergy=(a,b)=>
   b.score-a.score||Number(Boolean(a.soloOption))-Number(Boolean(b.soloOption))||
   (a.primary+'|'+a.secondary).localeCompare(b.primary+'|'+b.secondary);
  const original=x=>x.withoutExtras?{...x,...x.withoutExtras}:x;
  function choose(group,compare){
   let winner=group.sort((a,b)=>compare(original(a),original(b)))[0],strategyComparison;
   if(!winner)return null;
   if(independent){
    const baseline=winner;
    const candidate=searchPair([winner.primary,winner.secondary],true,winner.soloOption);
    if(candidate&&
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
  let one=choose(soloPossibilities,compareEnergy);
  const alternativePair=deps.auto.selectHealerAlternative?.(
   possibilities,soloPossibilities,profileMap,original,compareEnergy);
  let two=choose(alternativePair?[alternativePair.winner]:possibilities,
   (a,b)=>b.recoveryPriority-a.recoveryPriority||compareEnergy(a,b));
  if(one&&two&&possibilities.length>1){
   const leader=[...possibilities].sort((a,b)=>compareEnergy(original(a),original(b)))[0];
   if((leader.primary!==two.primary||leader.secondary!==two.secondary)&&
    compareEnergy(original(leader),original(two))<0&&leader.score>=two.score){
    const other=choose([leader],compareEnergy);
    if(compareEnergy(other,two)<0&&other.score>=two.score)two=other;
   }
  }
  const best=two&&one?(compareEnergy(one,two)<0&&one.score>=two.score?one:two):one||two;
  return {one,two,alternativePair,best};
 }
 function finalizeForecast(winner,state,savedPlan,anchorIndex){
  // Keep the dish out of search, reservations and filler replay. Only
  // the selected forecast carries the already earned cooking credit.
  if(state.exclude){
   const meal=carriedMeal(savedPlan,state.day),morning=winner.slots[state.target-anchorIndex];
   morning.recipeId=meal.id;
   morning.energyForecast.before.meal=meal.energy;
  }
  collection.seal(winner.slots);
  return winner.slots;
 }
 function joinForecast(old,anchorIndex,savedPlan,winner,state,clock,legalSpecialTeam){
  const prefix=old.slice(0,anchorIndex).map((w,i)=>({...w,...forecastField(savedPlan?.slots[i]),
   windowPhase:'PAST_FORECAST_ONLY',remainingHours:0}));
  const remaining=finalizeForecast(winner,state,savedPlan,anchorIndex);
  const slots=[...prefix,...remaining];
  if(slots.length!==29||slots.some((s,i)=>!clockFields(s,clock.windows[i])))
   return fail('F5_OUTPUT_TIMELINE_MISMATCH');
  // The fixed active team must still be legal. Leave past snapshots alone.
  if(slots.slice(anchorIndex).some(w=>w.day>=0&&!legalSpecialTeam(w.team)))
   return fail('F5_SPECIAL_TEAM_LIMIT');
  return {slots};
 }
 function inheritedOmissions(previous){
  // Conditions can change during the week. Earlier and active forecasts retain
  // the limitations reported when those forecasts were adopted.
  return [...new Set([
   ...(previous?.plan?.priorEventOmissions??[]),...(previous?.plan?.eventOmissions??[])])];
 }
 function referenceConditions(ctx,deps){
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
  const minPot=7,maxPot=5000;
  const effectivePot=m1?Math.floor(player.pot*event.potSize+1e-9):player.pot;
  if(!Number.isSafeInteger(effectivePot)||effectivePot<minPot||
   effectivePot>maxPot)return fail('F5_M2_EVENT_POT_UNVERIFIED');
  if(!Number.isSafeInteger(fieldBonus)||fieldBonus<0||fieldBonus>100||fieldBonus%5!==0||
   !Number.isSafeInteger(player?.bag)||player.bag<1||player.bag>5000||
   !Number.isSafeInteger(player?.pot)||player.pot<minPot||player.pot>maxPot)
   return fail('F5_PLAYER_VALUES_REQUIRED');
  return {status:'READY',m1,optimize,event,favorite,player,fieldBonus,effectivePot};
 }
 function proposalOrigin(initial,anchorIndex,unplanned){
  if(initial)return {initial:true,firstAnchorIndex:anchorIndex};
  return Number.isInteger(unplanned)?{firstAnchorIndex:unplanned}:{};
 }
 const proposalEnergy=value=>Math.round(value*1000)/1000;
 function reference(ctx,previous,identity,deps={}){
  if(!deps.individualWeek||!globalThis.PokeEnergyState||!identity?.ids)return remaining(ctx,previous,identity,deps);
  try{
   return globalThis.PokeEnergyState.canonicalSearch({...ctx,excludedIndices:identity.excludedIndices},deps,(c,d,order,inverse)=>{
    if(!order)return remaining(c,previous,identity,d);
    const ids=order.map(i=>identity.ids[i]);
    const mapped={...identity,ids,byId:new Map(ids.map((id,i)=>[id,i])),excludedIndices:c.excludedIndices};
    const fixed=previous&&{...previous,slots:previous.slots.map(w=>({...w,teamIndices:w.teamIndices.map(i=>inverse.get(i))}))};
    return remaining(c,fixed,mapped,d);
   });
  }catch(_){return fail('F5_REFERENCE_INPUT_OR_MODEL_INVALID');}
 }
 function remaining(ctx,previous,identity,deps={}){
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
   const saved=loadSavedAdoption(ctx,previous,identity,deps,initial);
   if(saved.status==='BLOCKED')return saved;
   const {rootRaw,partialRaw,unplanned,rootPlan}=saved;
   const conditions=referenceConditions(ctx,deps);
   if(conditions.status==='BLOCKED')return conditions;
   const {m1,optimize,event,favorite,player,fieldBonus,effectivePot}=conditions;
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
   const partialPlan=JSON.parse(partialRaw);
   const breakfastStock=breakfastAdjustment(partialPlan,ctx,deps.recipes,dict);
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
   const anchorIndex=clock.windows.findIndex(w=>Date.parse(w.endsAt)>anchor);
   const periods=deps.auto.remainingPeriods?.(clock.windows.slice(anchorIndex+Number(!initial)),anchor);
   const prepared=deps.auto.prepareHealers?.(adjusted.profiles,deps.skillValues,identity.excludedIndices,periods)??adjusted.profiles;
   const automatic=identity.excludedIndices?.size?
    deps.roster.automatic(prepared,identity.excludedIndices):prepared;
   const automaticIds=new Set(automatic.map(p=>p.id));
   const fixedIds=referencedIds(initial,previous,ctx,deps);
   const liveProfiles=prepared.filter(p=>automaticIds.has(p.id)||fixedIds.has(p.id));
   const magnetMean=m1?(deps.skillValues.averageIngredientEnergy?.(deps.master,fieldBonus)??null):null;
   const magnetValues=new Map(liveProfiles.map(p=>[p.id,
    m1?(deps.skillValues.ingredientMagnetReference?.(p,1,magnetMean)??null):null]));
   if(typeof deps.weekClock.hasCurrentWeekCollection!=='function')
    return fail('MAGNET_COLLECTION_BOUNDARY_MISSING');
   const comparison=collection.stateComparison;
   const rawById=new Map(liveProfiles.map(p=>[p.id,p]));
   const legalSpecialTeam=ids=>deps.skillValues.legalSpecialTeam?.(ids.map(id=>rawById.get(id)))!==false;
   const profiles=deps.base.normalizeProfiles(liveProfiles);
   const people=new Map(profiles.map(p=>[p.id,p]));
   const eligible=new Set(profiles.map(p=>p.id));
   if(anchorIndex<0)return fail('F5_NO_REMAINING_WINDOWS');
   const savedPlan=initial?null:partialRaw?partialPlan:rootPlan;
   if(!initial&&(partialRaw!==null?shape(savedPlan,clock,deps.recipes,false,rootPlan):
    !collection.validPlan(rootPlan))||damagedInterval(savedPlan,anchorIndex))
    return fail('F5_SKILL_HISTORY_UNVERIFIED');
   if(savedPlan&&previous.slots.some((w,i)=>w.energyForecast?.check!==savedPlan.slots[i].energyForecast?.check||
     hasForecast(w)&&!verifiedForecast(w,savedPlan,i)))return fail('F5_SKILL_HISTORY_UNVERIFIED');
   const unknownPrefix=lostOrigin(savedPlan,anchorIndex);
   const old=priorSlots(initial,previous,clock,eligible,unplanned,savedPlan);
   if(previous?.plan?.kind==='F5_PARTIAL_PLAN_V119'&&anchor<Date.parse(previous.plan.anchorAt))
    return fail('F5_INVENTORY_PREDATES_ADOPTION');
   const state=breakfastDecision(ctx,savedPlan,initial,anchorIndex);
   const {choice:breakfast,exclude:cookedEarly,keepMark,target,days}=state;
   if(!validChoice(ctx,savedPlan,state))
    return fail('F5_BREAKFAST_SAVE_REQUIRED');
   if(cookedEarly&&!m1)return fail('F5_SKILL_HISTORY_UNVERIFIED');
   const refreshNights=initial||(!ctx.autoSleep&&Array.isArray(deps.manualNights))||
    (ctx.autoSleep&&(ctx.boxUpdated||previous?.plan?.autoSleep===false));
   const keepNight=refreshNights?null:team=>
    (!ctx.autoSleep||team.every(id=>automaticIds.has(id)))&&legalSpecialTeam(team);
   // The last night uses ordinary overnight potential only for display.
   const selectNight=(w,i,reserve,steady)=>ctx.autoSleep?deps.auto.selectNight?.(automatic,deps.skillValues,
     w.day===6?7.5:Math.min(w.hours,(Date.parse(w.endsAt)-anchor)/HOUR),fieldBonus,magnetMean,7.5,i>anchorIndex?reserve:null,i>anchorIndex?steady:null):deps.manualNights?.[w.day];
   const nights=resolveNights(clock,anchorIndex+Number(!initial),old,keepNight,selectNight,eligible,legalSpecialTeam);
   if(nights.status==='BLOCKED')return nights;
   const {nightTeams,linkedNights,productionNights,futureNights,steadyNights}=nights;
   const recipes=deps.base.normalizeRecipes(deps.recipes)
    .filter(r=>ctx.fields.food==='all'||r.type===ctx.fields.food);
   const level70ById=new Map(deps.recipes.map(r=>[r.id,r]));
   const fillers=optimize&&deps.extraFoodRerank===true?
    deps.m1Lite.extraFoodPolicy(foods,deps.master.strength):null;
   const dishes=new Map(recipes.map(r=>[r.id,r]));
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
   const allHealers=automatic.filter(p=>p.healerRole==='TEAM_WIDE_HEALER'||p.recovery);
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
   for(const r of ([...recipes].sort((a,b)=>b.baseStrength-a.baseStrength).slice(0,7)))
    for(const f of foods)demand[f]+=r.requirements[f]||0;
   const totalDemand=Math.max(1,Object.values(demand).reduce((a,b)=>a+b,0));
   function directPerCast(id,team){
    const own=rawById.get(id);
    const burst=m1&&deps.skillValues.isBurst(own);
    if(!burst&&!['Berry Zone (Psystrike)','Dream Shard Magnet S (Aura Sphere)','Charge Strength S','Charge Strength M',
     'Charge Strength S (Random)','Charge Strength M (Bad Dreams)'].includes(own?.skillCode))return 0;
    if(burst){
     const allies=team.reduce((total,other)=>total+(other===id?0:
      rawById.get(other)?.berryEnergyPerItem||0),0);
     return deps.skillValues.berryBurstEnergy?.(own,allies,team.map(id=>rawById.get(id)))||0;
    }
    const effect=deps.skillValues.skillValue(own.skillCode,
     own.selectedMainSkillLevel,{fieldBonusPercent:fieldBonus});
    return (effect?.status==='BASE_VALUE_ONLY'||own.skillCode==='Charge Strength M (Bad Dreams)'&&effect?.status==='PARTIAL_SIDE_EFFECT_UNMODELED')&&
     ['ENERGY_PER_ACTIVATION','ENERGY_PER_ACTIVATION_EXPECTED'].includes(effect.unit)&&
     Number.isFinite(effect.value)&&effect.value>=0?effect.value:0;
   }
   function teamValue(team,weight,slot){
    const hours=slot==='morning'?4.5:6;
    return team.reduce((sum,id)=>{
     const r=rate(id,team),hourly=3600/r.helpSeconds;
     const own=rawById.get(id),bonus=team.reduce((n,other)=>n+Number(other!==id&&people.get(other).helpingBonus),0);
     const raw=own?.ratesByTeammateBonus?.[bonus];
     const value=directPerCast(id,team)+(magnetValues.get(id)||0);
     const skill=value?(collection.screen(deps.skillValues,own,raw,slot)?.mean??0)*value*.45/hours:0;
     return sum+skill+hourly*(r.berryEnergyPerHelp+weight*
      foods.reduce((s,f)=>s+r.ingredientCountsPerHelp[f]*demand[f]/totalDemand,0));
    },0);
   }
   const opening=m1?openingSkillState({ctx,prior:savedPlan,initial,old,anchor,anchorIndex,store:deps.store,
    level70ById,m1Lite:deps.m1Lite,kernel:deps.cookingSkills,fieldBonus,event,effectivePot}):null;
   const active=old[anchorIndex];
   let chances;
   const step=collection.engine(rawById,deps.skillValues,m1?deps.m1Lite:null,deps.cookingSkills,
    player.bag,deps.master.strength,fieldBonus,magnetMean,
    setup=>{chances=setup(foods,optimize,deps,()=>effectivePot,()=>ctx.fields);});
   const guard=collection.guard(foods,recipes);
   const offset=(anchor-Date.parse(active.startsAt))/HOUR;
   const lookahead=m1?deps.m1Lite.nextMealCredit(recipes,effectivePot,ctx.fields.camp,clock.windows,optimize,target):null;
   const rank=state=>comparison(state)+(state.zoneCredit||0)+(state.nextMealCredit||0)+Object.values(state.stock).reduce((a,b)=>a+b,0)*8;
   const cap=healerIds.length<=5?20:18;
   const pairs=[],profileMap=rawById;
   const primaryEnergy=new Map(healerIds.map(id=>[id,6*(teamValue([id],100,'noon')+teamValue([id],100,'evening'))]));
   const roleCandidates=healerIds.map(id=>profileMap.get(id));
   const pool=main=>deps.auto.rolePool?.(roleCandidates,main,p=>main?primaryEnergy.get(p.id):
    teamValue([p.id],100,'morning')).map(p=>p.id)??healerIds;
   const mains=pool(true),seconds=pool(false);
   for(const primary of mains)for(const secondary of seconds){
    if(primary===secondary||!deps.auto.healerPairQuality(
     [primary,secondary],profileMap,deps.skillValues).qualified||
     screen&&!screen(profileMap.get(primary),profileMap.get(secondary)))continue;
    const ids=[primary,secondary],energy=4.5*teamValue(ids,100,'morning')+primaryEnergy.get(primary);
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
    recipes,effectivePot,ctx.fields.camp,clock.windows,{},target):null;
   const newlyPlannedHours=w=>initial||w.windowPhase==='FUTURE_FORECAST'?w.remainingHours:0;
   // Fixed paths bypass candidate selection and reuse the exact same anchor,
   // pending skills and ledger as the original finalists.
   function search(strategy,path=null,without=false,choices=null){
    const specialized=strategy&&strategy!=='production';
    const ledger=path?collection.ledger():null;
    const reserves=path?collection.reserves(foods,path.slots,dishes):null;
    function windowTeams(w,i,fixed,planned){
     const night=(strategy==='production'&&productionNights.get(w.day))||nightTeams.get(w.day);
     if(fixed)return [fixed.team];
     if(!planned)return [old[i].team];
     if(w.slot==='sleep')return [night??(initial?[]:old[i].team)];
     return strategy?choices[w.slot][strategy]:choices[w.slot];
    }
    function takeBeam(expanded){
     if(path)return expanded;
     if(specialized){
      return deps.diversity.strategyFrontier(expanded,strategy,()=>0);
     }
     if(typeof deps.diversity?.selectStates==='function'){
      const frontier=deps.diversity.selectStates({states:expanded,count:8,
       recipes,stockKey:'stock',rankEnergy:rank,
       });
      return frontier.status==='FRONTIER_READY'?frontier.states:[];
     }
     expanded.sort((a,b)=>rank(b)-rank(a)||
      a.signature.localeCompare(b.signature));
     return expanded.slice(0,8);
    }
    // A missing opening trace means forecast only the remaining exposure.
    // No observed zero count is inferred or written into the adopted plan.
    const useExtras=fillers&&path&&!without;
    const start=opening?.pending??opening;
    let beam=[{flow:opening?.flow,stock:{...inventory},draws:[],energy:0,magnetReference:0,magnetUnpriced:0,slots:[],signature:'',
     held:{},tasty:start?.tasty??null,potOdds:start?.potOdds??new Map([[0,1]])}];
    for(let i=anchorIndex;i<29;i++){
     const w=clock.windows[i],future=i>anchorIndex;
     const remaining=Math.max(0,(Date.parse(w.endsAt)-
      Math.max(Date.parse(w.startsAt),anchor))/HOUR);
     const fixed=path?.slots[i-anchorIndex];
     const planned=future||initial,first=initial&&!future;
     const teams=windowTeams(w,i,fixed,planned);
     const mondayBreakfast=w.day===0&&w.slot==='morning';
     const canCook=i!==target&&w.slot!=='sleep'&&(future||initial&&
      (mondayBreakfast?breakfast==='UNCOOKED':anchor===Date.parse(w.startsAt)));
     function nextRecipe(odds){
      const r=dishes.get(path?.slots[i+1-anchorIndex]?.recipeId);
      if(!r)return null;
      const sunday=clock.windows[i+1].day===6;
      return (optimize?deps.m1Lite.potProbability(odds,r.size,effectivePot,sunday,ctx.fields.camp)>0:
       r.size<=Math.round(effectivePot*(sunday?2:1)*(ctx.fields.camp?1.5:1)))?r:null;
     }
     const expanded=[];
     for(const state of beam){
      const stock=state.stock;
      const last=state.slots.at(-1)?.team||[]
      const hold=collection.clone(state.held)
      const reserve=reserves?.[i-anchorIndex]??guard;

      const pot=Math.round(effectivePot*(w.day===6?2:1)*(ctx.fields.camp?1.5:1));
      const {chanceOf,foodChance,availableDraws}=chances(stock,state,pot,w);
      let options,rescue=null;
      if(!canCook)options=[null];
      else if(fixed){
       const wanted=dishes.get(fixed.recipeId);
       if(wanted&&(!chanceOf(wanted.size)||!foodChance(wanted))){
        if(!path.pressure)return [];
        options=[null];
       }else options=[wanted||null];
      }else{
       rescue=collection.rescue(stock,hold,last,player.bag,deps.master.strength,recipes,[],chanceOf,{},{});
       const feasible=recipes.filter(r=>chanceOf(r.size)>0&&foodChance(r)>0)
        .sort((a,b)=>b.baseStrength*chanceOf(b.size)*foodChance(b)-a.baseStrength*chanceOf(a.size)*foodChance(a)).slice(0,3);
       if(rescue&&!feasible.includes(rescue.recipe))feasible.push(rescue.recipe);
       options=[null,...feasible];
      }
      for(const dish of options){
       const alt=rescue&&rescue.recipe===dish?rescue:null
       const eaten={...(alt?.stock??stock)};
       const fromStock=dish&&!alt;
       const chanceFood=fromStock?foodChance(dish):1;
       const usesDraw=fromStock&&availableDraws.length&&foods.some(k=>stock[k]+1e-8<dish.requirements[k]);
       const extraEnergy=useExtras&&dish&&chanceFood===1&&chanceOf(dish.size)===1?
        fillers.consume(eaten,reserves[i-anchorIndex],dish,state.potOdds,effectivePot,w.day===6,ctx.fields.camp):0;
       if(dish)for(const f of foods)eaten[f]=Math.max(0,eaten[f]-dish.requirements[f]);
       let meal=dish?Math.floor(dish.baseStrength*(1+fieldBonus/100)+1e-9):0;
       const potChance=optimize&&dish?chanceOf(dish.size):1,chanceMeal=potChance*chanceFood;
       const breakfastUsed=first&&dish?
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
        if(state.potOdds.link&&potChance<1){
         const v=deps.m1Lite.conditionalMeal(state.potOdds,dish.size,effectivePot,w.day,ctx.fields.camp,chanceFood,
          t=>deps.m1Lite.cook(t,level70ById.get(dish.id),fieldBonus,event.dish,w.day,deps.cookingSkills,extraEnergy));
         meal=v.meal;afterMeal=v.tasty;
        }
       }
       const held0=collection.clone(alt?.held??hold)
       if(ledger){collection.add(ledger.eaten,stock);collection.add(ledger.eaten,eaten,-1);}
       collection.post(eaten,held0,last,player.bag,reserve,deps.master.strength,ledger)
       for(const team of teams){
        const estimated=step(team,w,future?0:offset,eaten,held0,afterMeal,afterPot,usesDraw?[]:availableDraws,reserve,ledger,
         nextRecipe,state.flow,!!path,identity.ids);
        const held=estimated.held;

        const row=planned?{...old[i],team:[...team],recipeId:dish?.id||null}:
         {...old[i]};
        if(planned){
         delete row.potChance;
         delete row.foodChance;
         if(optimize&&dish?.size>pot)row.potChance=potChance;
         if(dish&&(m1||breakfastUsed))row.foodChance=chanceFood;
         if(first&&dish)row.mealAt=clock.asOf;
         if(breakfastUsed)row.breakfastUsed=breakfastUsed;
        }
        row.windowPhase=future?'FUTURE_FORECAST':'ACTIVE_REMAINDER';
        row.remainingHours=remaining;
        const before=future?zero():unknownPrefix?null:elapsedPart(old[i],anchor,false,savedPlan);
        const knownBefore=before===null?elapsedPart(old[i],anchor,true,savedPlan):null;
        row.energyForecast={version:1,from:future?w.startsAt:clock.asOf,before,
         ...(knownBefore?{knownBefore}:{}),...estimated.detail,
         instant:{berry:0,meal,skill:0},
         spread:{berry:estimated.berry,meal:0,skill:estimated.skillEnergy}};
        if(!future&&row.energyForecast.version===1&&(opening?.flow?.revision||opening?.flow?.zone||afterPot?.link||
          Object.keys(opening?.flow?.miss??{}).length))
         Object.assign(row.energyForecast,{version:2,timeline:[],prices:[],bonus:fieldBonus});
        const retainedDraws=estimated.draws;
        expanded.push({flow:estimated.flow,zoneCredit:!path&&estimated.flow?.zone?collection.nightCredit(rawById,
          strategy==='production'?steadyNights:futureNights,fieldBonus,w.day+Number(w.slot==='sleep'),estimated.flow.zone):0,
         stock:estimated.stock,pressure:state.pressure||!!alt||estimated.pressure,anchorEffects:future?state.anchorEffects:
         afterMeal?effectSnapshot(ctx,afterPot,afterMeal,opening?.flow):null,held,draws:retainedDraws,

         ...(specialized&&strategy!=='berry'?{...futureCredit[i](estimated.stock,estimated.tasty,estimated.potOdds,
          retainedDraws),
          }:{}),
         berryTotal:(state.berryTotal||0)+estimated.berry,
         skillTotal:(state.skillTotal||0)+estimated.skillEnergy,
         nextMealCredit:!path&&!specialized&&lookahead?lookahead[i](estimated.stock,estimated.tasty,
           retainedDraws):0,
         energy:state.energy+meal+estimated.berry+estimated.skillEnergy,
         bonusReference:(state.bonusReference||0)+estimated.bonusReference,magnetReference:state.magnetReference+estimated.magnetReference,
         magnetUnpriced:state.magnetUnpriced+estimated.magnetUnpriced,
         slots:[...state.slots,row],tasty:estimated.tasty,potOdds:estimated.potOdds,
         signature:state.signature+(dish?.id||'-')+':'+team.join(',')+';'});
       }
      }
     }
     beam=takeBeam(expanded);
     if(!beam.length)break;
    }
    if(ledger&&beam.length)collection.balance(ledger,inventory,beam[0].stock,beam[0].held)
    return strategy==='production'?beam.sort((a,b)=>comparison(b)-comparison(a)||
     a.signature.localeCompare(b.signature)).slice(0,2):beam;
   }
   function pairChoices(primary,secondary,enhanced,soloOption){
    const policy=deps.policy.validate({profiles:automatic,
     primaryHealerId:primary,secondaryHealerId:secondary,
     soloBonusCounts:soloOption?.eligibleBonusCounts,
     legalSpecialTeam:deps.skillValues.legalSpecialTeam,sleepScore:100});
    if(policy.status!=='POLICY_READY')return null;
    const choices={};
    for(const slot of ['morning','noon','evening']){
     if(typeof deps.diversity?.selectTeams==='function'){
      const chosen=deps.diversity.selectTeams({policy,slot,profiles,
       rawProfiles:liveProfiles,recipes,foods,inventory,
       count:8,potCapacity:effectivePot,camp:ctx.fields.camp,expandedPot:optimize,
       skillValues:deps.skillValues,fieldBonus,
       drawModel:optimize?deps.m1Lite:null,bagCapacity:player.bag,
       collectible:true,magnetMean:magnetMean,independent:enhanced,openingTasty:opening?.expectedTasty??0,openingPot:opening?.expectedPot??0});
      if(chosen.status!=='CANDIDATES_READY'||!(enhanced?chosen.strategies:chosen.teams?.length))return null;
      choices[slot]=enhanced?chosen.strategies:chosen.teams;
      continue;
     }
     const candidates=new Map();
     for(const weight of [0,300,1500,5000]){
      const sorted=[...policy.fillerIds].sort((a,b)=>
       teamValue([b],weight,slot)-teamValue([a],weight,slot)||a.localeCompare(b));
      const teams=deps.policy.candidateTeams(policy,slot,sorted,24);
      if(teams.status!=='CANDIDATES_READY'){
       if(soloOption)continue;
       return null;
      }
      for(const t of teams.teams)candidates.set(t.join('|'),t);
     }
     choices[slot]=[...candidates.values()].sort((a,b)=>
      teamValue(b,600,slot)-teamValue(a,600,slot)||a.join().localeCompare(b.join())).slice(0,6);
     if(!choices[slot].length)return null;
    }
    return choices;
   }
   function repriceFinalists(finalists){
    const comparePath=(a,b)=>comparison(b)-comparison(a)||
     a.signature.localeCompare(b.signature);
    const original=fillers?[...finalists].sort(comparePath)[0]:null;
    let withoutExtras=null;
    const beam=finalists.map(path=>{
     if(!fillers&&!path.pressure&&!path.flow?.zone)return path;
     const [replay]=search(null,path);
     let priced=path;
     if(path.pressure||path.flow?.zone){
      const [plain]=fillers&&(path.pressure||!replay||path.slots.some((w,j)=>
       !deps.m1Lite.keepsMeal(w,replay.slots[j])))?search(null,path,true):[];
      const valid=[replay,plain].filter(Boolean).sort(comparePath)[0];
      if(!valid)return null;
      priced={...valid,strategy:path.strategy};
     }else if(replay&&comparison(replay)>comparison(path)&&path.slots.every((w,j)=>
      deps.m1Lite.keepsMeal(w,replay.slots[j]))){
      priced={...replay,strategy:path.strategy};
     }
     if(path===original)withoutExtras={score:comparison(path),repricedEnergy:priced.energy};
     return priced;
    }).filter(Boolean);
    return {winner:beam.length?[...beam].sort(comparePath)[0]:null,count:beam.length,withoutExtras};
   }
   function searchPair(ids,enhanced=false,soloOption=null){
    const [primary,secondary]=ids;
    const choices=pairChoices(primary,secondary,enhanced,soloOption);
    if(!choices)return null;
    const lanes=enhanced?[...deps.diversity.strategies]:[];
    if(enhanced&&Object.values(choices).every(s=>s.production?.length))lanes.push('production');
    const paths=enhanced?lanes.map(name=>search(name,null,false,choices)
     .map(path=>({...path,strategy:name}))):[search(null,null,false,choices)];
    const finalists=[...new Map(paths.flat().map(path=>[path.signature,path])).values()];
    if(!finalists.length)return null;
    const {winner,count,withoutExtras}=repriceFinalists(finalists);
    if(!winner)return null;
    // Same bounded recovery coverage proxy as F4-C, NOT actual skill procs.
    const soloRecovery=soloOption?deps.auto.plannedDaytimeRecovery(winner.slots,profileMap,
     newlyPlannedHours,deps.skillValues,soloOption):null;
    if(soloOption&&soloRecovery===null)return null;
    const ranked=soloOption?{score:comparison(winner),recoveryProxyPoints:soloRecovery,recoveryPriority:99}:
     deps.auto.rankingScore({energyExpected:winner.energy,bonusReference:winner.bonusReference,ingredientMagnetReferenceExpected:winner.magnetReference},ids,profileMap,deps.skillValues);
    if(!finite(ranked?.score))return null;
    return {primary,secondary,winner,soloOption,score:ranked.score,finalists:count,
     ...(withoutExtras?{withoutExtras}:{}),
     ...(enhanced?{strategyFinalists:Object.fromEntries(lanes.map(
      (name,i)=>[name,paths[i].length]))}:{}),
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
   let {one,two,alternativePair,best}=selectFinalists(possibilities,soloPossibilities,profileMap,
    deps,independent,searchPair,comparison);
   if(!two&&!one)return fail(healerIds.length<2?'F5_TWO_QUALIFIED_HEALERS_REQUIRED':
    pairs.length?'F5_NO_FEASIBLE_REMAINING_PLAN':'F5_HEALER_PAIR_RECOVERY_INSUFFICIENT');
   if(independent&&fillers){
    const change=deps.auto.improve({path:best.winner,pair:[best.primary,best.secondary],
     pairs:alternativePair?.pairs??possibilities.map(x=>[x.primary,x.secondary]),solo:best.soloOption,
     profiles:profileMap,automatic,windows:clock.windows.slice(anchorIndex),initial,
     hoursFor:newlyPlannedHours,fieldBonus,policy:deps.policy,skillValues:deps.skillValues,
     m1Lite:deps.m1Lite,cookingSkills:deps.cookingSkills,step,
     replay:slots=>search(null,{slots})[0],linkedNights,recipeKey:'recipeId'});
    if(change){
     const {path:winner,pair:[primary,secondary]}=change;
     const ranked=best.soloOption?{score:comparison(winner),recoveryProxyPoints:change.recovery}:
      deps.auto.rankingScore({energyExpected:winner.energy,bonusReference:winner.bonusReference,ingredientMagnetReferenceExpected:winner.magnetReference},
       change.pair,profileMap,deps.skillValues);
     best={...best,primary,secondary,winner,...ranked};
     if(best.soloOption)one=best;else two=best;
    }
   }
   let individualWeek;
   if(optimize&&deps.individualWeek){
    try{
     const input={profiles:liveProfiles,automaticProfiles:automatic,recipes:deps.recipes,
      initialInventory:inventory,potCapacity:effectivePot,bagCapacity:player.bag,camp:ctx.fields.camp,
      fieldBonus,m1Event:event,extraFoodStrength:deps.master.strength,
      // openingSeed belongs to the original plan. Only a first proposal
      // starts from it. Later windows receive a checkpoint or projected odds.
      openingPotExtra:initial?opening.openingSeed[0]:0,openingTastyExtra:initial?opening.openingSeed[1]:0,
      nightTeams:Array.from({length:7},(_,day)=>futureNights.get(day))};
     const compared=globalThis.PokeEnergyAnchor.compare({input,ctx:{...ctx,clock,excludedIndices:identity.excludedIndices},
      deps,opening,old,identity,saved:savedPlan,initial,index:anchorIndex,at:anchor,early:keepMark,breakfast:state,best,forecastHistory,
      // A changed team may lose a planned meal. Establish the actual
      // menu with the existing pressure replay before freezing it for all seeds.
      others:[...possibilities,...soloPossibilities],replay:slots=>search(null,{slots,pressure:true})[0],
      rank:(path,e)=>{
       if(!e.solo)return deps.auto.rankingScore({energyExpected:path.energy,bonusReference:path.bonusReference,
        ingredientMagnetReferenceExpected:path.magnetReference},e.pair,profileMap,deps.skillValues);
       const recovery=deps.auto.plannedDaytimeRecovery(path.slots,profileMap,newlyPlannedHours,deps.skillValues,e.solo);
       return recovery===null?null:{score:comparison(path),recoveryProxyPoints:recovery};
      }});
     best=compared.best;individualWeek=compared.forecast;
    }catch(error){individualWeek={method:'current',reason:error.message};}
   }
   const {strategyComparison}=best;
   const modeSummary=x=>x?{energy:Math.round(x.winner.energy*1000)/1000,
    recovery:deps.auto.plannedDaytimeRecovery(x.winner.slots,profileMap,newlyPlannedHours,
     deps.skillValues,x.soloOption,[x.primary,x.secondary])}:null;
   const healerComparison=solo.length?{one:modeSummary(one),two:modeSummary(two)}:null;
   const joined=joinForecast(old,anchorIndex,savedPlan,best.winner,state,clock,legalSpecialTeam);
   if(joined.status==='BLOCKED')return joined;
   const {slots}=joined;
   const breakfastUsed=initial?slots[anchorIndex].breakfastUsed:null;
   const eventOmissions=event?.unmodeled??[];
   const priorEventOmissions=inheritedOmissions(previous);
   return Object.freeze({
    status:'PROVISIONAL',generation:'v220/2',stage:'F5_REMAINING_V119',weekStart:ctx.weekStart,
    eventId:ctx.eventId,sourceCommit:roster.sourceCommit,
    conditionRevision:ctx.conditionRevision,inventoryRevision:ctx.inventoryRevision,
    inventorySavedAt:ctx.inventorySavedAt,planningBasis:basis(ctx),
    ...(eventOmissions.length&&{eventOmissions}),
    ...(priorEventOmissions.length&&{priorEventOmissions}),

    anchorAt:clock.asOf,anchorIndex,rootPlanRaw:rootRaw,
    ...(opening&&{prepForecastFrom:opening.from,openingSkills:opening.summary}),
    expectedPartialRaw:partialRaw,baseRaw:previous?.revision??null,

    breakfastStatus:breakfast,
    ...(keepMark&&{earlyBreakfast:earlyMark()}),
    ...(days&&{earlyDays:days}),
    ...proposalOrigin(initial,anchorIndex,unplanned),
    ...(breakfastUsed&&{breakfastUse:{snapshot:stockSignature(ctx.inventoryValues),used:breakfastUsed,
     checksum:breakfastChecksum(breakfastUsed)}}),

    ...(individualWeek?{individualWeek}:{}),selectedPrimary:best.primary,selectedSecondary:best.secondary,
    openingSeed:opening?.openingSeed??[0,0],anchorEffects:best.winner.anchorEffects,
    expectedRemainingEnergy:proposalEnergy(best.winner.energy),
    ingredientMagnetReferenceExpected:proposalEnergy(best.winner.magnetReference),
    ingredientMagnetUnpricedExpected:proposalEnergy(best.winner.magnetUnpriced),
    candidatePairsChecked:short.length+solo.length,
    ...(healerComparison&&{healerComparison}),
    ...(strategyComparison&&{strategyComparison}),
    candidateStrategy:typeof deps.diversity?.selectTeams==='function'?
     'V125_DIVERSE_STRATEGY_SCREEN':'LEGACY_WEIGHTED',
    healerRecoveryProxyPoints:best.recoveryProxyPoints,slots,

    pastEvidence:'UNOBSERVED_ADOPTED_FORECAST_ONLY',actualObservedCount:0,
    officialEffectsExcluded:ctx.fields.source!=null&&!m1,autoSleep:ctx.autoSleep,
    ...(m1&&{m1Reference:true,eventSourceId:event.sourceId,
     eventDishMultiplier:event.dish}),
    weeklyEnergyCertified:false,officialEventEnergyCertified:false,
    canAdopt:true,writesSavedData:false,
    scopeNote:m1?'Lv70料理・大成功・料理チャンス・確認済みイベント倍率を含む残期間の軽量参考計算。過去の採用作戦は実績未確認':
     '現在庫からACTIVE残部と未来のみ参考試算。経過済み編成と料理は旧採用予測であり、実績未確認'});
  }catch(error){
   return fail(['F5_SKILL_HISTORY_CONFLICT','F5_SKILL_HISTORY_UNVERIFIED'].includes(error?.message)?
    error.message:'F5_REFERENCE_INPUT_OR_MODEL_INVALID');
  }
 }
 function shape(p,clock,recipes,initialAdoption=false,parent){
  if(!collection.validPlan(p,parent))return 'F5_SKILL_HISTORY_UNVERIFIED';
  if(p.earlyBreakfast&&(!emptyOpening(p.slots[0],p)||
     energySum(p.slots[0].energyForecast.before??zero())))return 'F5_SKILL_HISTORY_UNVERIFIED';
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
  if(p.boxAdjustedCredit!==undefined)return 'F5_SKILL_HISTORY_UNVERIFIED';
  if(p.prepForecastFrom!==undefined){
   const from=Date.parse(p.prepForecastFrom);
   if(typeof p.prepForecastFrom!=='string'||!Number.isFinite(from)||
    from<Date.parse(clock.windows[0].startsAt)||from>at)return 'F5_PREP_FORECAST_ORIGIN_INVALID';
  }
  const allowed=new Set(recipes.map(r=>r.id));
  for(let i=0;i<29;i++){
   const w=p.slots[i],ref=clock.windows[i];
   if(!plain(w)||!clockFields(w,ref)||
    w.windowPhase!==statusFor(ref,at)||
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
    (w.teamIds[4]!==p.primaryId||collection.secondaryConflict(p,w,parent)))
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
   if(storage.getItem(store.LEDGER)!==identity.ledgerRevision||
    storage.getItem('pokesleep-strategy-e7-box-v1')!==identity.boxRaw)return fail('F5_BOX_CHANGED_SINCE_REVIEW');
   if(!store.sameLedger(p,identity)||original&&(!store.planShape(original)||!store.sameLedger(original,identity)))return fail('F5_SKILL_HISTORY_UNVERIFIED');
   const wrong=shape(p,clock,recipes,false,original);
   if(wrong)return fail(wrong);
   const all=[p.primaryId,...(p.secondaryId===null?[]:[p.secondaryId]),...p.slots.flatMap(w=>w.teamIds)];
   if(!idsOK(all,identity)||all.some(id=>
     identity.digests.filter(x=>x===identity.digests[identity.byId.get(id)]).length!==1))
    return fail('F5_SAVED_BOX_CHANGED_OR_AMBIGUOUS');
   const stale=p.conditionRevision!==ctx.conditionRevision||
    p.inventoryRevision!==ctx.inventoryRevision||
    !store.samePlanningBasis(p,basis(ctx))||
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
   ctx={...ctx,clock};
   const freshness=anchorIssue(clock,Date.parse(proposal.inventorySavedAt));
   if(freshness)return fail(freshness.reason,freshness.inventoryIssue);
   if(proposal.generation!=='v220/2'||store.generation!==proposal.generation)return fail('RELEASE_MISMATCH');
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
   if(!store.sameLedger(baseline,identity)||old&&(!store.planShape(old)||!store.sameLedger(old,identity))||
    currentPartial&&shape(baseline,clock,recipes,false,old))return fail('F5_SKILL_HISTORY_UNVERIFIED');
   if(!matchesBreakfast(ctx,baseline,proposal))return fail('F5_PROPOSAL_CONTEXT_CHANGED');
   const decision=breakfastDecision(ctx,baseline,!baseline,proposal.anchorIndex);
   if(decision.exclude){
    // Verify post-cook odds independently of the Worker. Elapsed replay
    // only needs team presence and the sealed adopted forecasts.
    const deps=ctx.teamModel;
    const old=baseline?baseline.slots.map(w=>({...w,team:w.teamIds})):clock.windows;
    const expected=openingSkillState({ctx,prior:baseline,initial:!baseline,old,
     anchor:Date.parse(ctx.inventorySavedAt),anchorIndex:proposal.anchorIndex,store,kernel:deps.cookingSkills,
     m1Lite:deps.m1Lite,level70ById:new Map(recipes.map(r=>[r.id,r])),
     ...(decision.day>0?referenceConditions(ctx,deps):{})});
    if(JSON.stringify(expected.openingSeed)!==JSON.stringify(proposal.openingSeed)||
       JSON.stringify(effectSnapshot(ctx,expected.potOdds,expected.tasty,expected.flow))!==JSON.stringify(proposal.anchorEffects))
     return fail('F5_SKILL_HISTORY_UNVERIFIED');
   }
   if(decision.transition){
    const scoped=ctx.teamModel.scope.scopedKey(ctx.weekStart,ctx.eventId);
    const undo=storage.getItem(store.key('undo',ctx.weekStart,ctx.eventId));
    const proof=breakfastProof(ctx,baseline,JSON.parse(storage.getItem(scoped)),
     undo===null?null:JSON.parse(undo),ctx.breakfastObservedAt);
    if(!proof||proof.after!==ctx.breakfastProof.after)return fail('F5_BREAKFAST_SAVE_REQUIRED');
   }
   if(!breakfastAdjustment(baseline,ctx,recipes,ingredients))
    return fail('F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED');
   const translate=team=>team.map(id=>{
    if(typeof id!=='string'||!/^p(?:0|[1-9]\d*)$/.test(id))
     throw Error('BAD_ROSTER_REFERENCE');
    const ret=identity.ids[Number(id.slice(1))];
    if(!ret)throw Error('BAD_ROSTER_REFERENCE');
    return ret;
   });
   const slots=proposal.slots.map(w=>({
    day:w.day,slot:w.slot,source:w.source,
    startsAt:w.startsAt,endsAt:w.endsAt,teamIds:translate(w.team),
    recipeId:w.recipeId,...(w.potChance!==undefined?{potChance:w.potChance}:{}),
    ...(w.foodChance!==undefined?{foodChance:w.foodChance}:{}),
    ...(w.mealAt!==undefined?{mealAt:w.mealAt}:{}),windowPhase:w.windowPhase,
    remainingHours:w.remainingHours,
    ...forecastField(w)
   }));
   const breakfastUse=currentPartial?baseline.breakfastUse:proposal.breakfastUse;
   const record={kind:'F5_PARTIAL_PLAN_V119',version:1,collectionVersion:2,
    ...(proposal.earlyBreakfast?{earlyBreakfast:earlyMark()}:{}),
    ...(proposal.earlyDays?{earlyDays:proposal.earlyDays}:{}),
    openingSeed:proposal.openingSeed,anchorEffects:proposal.anchorEffects,
    weekStart:ctx.weekStart,eventId:ctx.eventId,
    rootPlanRevision:old?.revision??null,rootCheck:old?.collectionCheck??null,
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
    weeklyEnergyCertified:false,slots,revision:rev(),
    ...(ctx.inputBasis?{inputBasis:{...ctx.inputBasis,ledger:identity.ledgerBasis}}:{}),
    ...(identity.rows?store.displaySnapshot(slots,identity,baseline,proposal.anchorIndex,old):{})};
   collection.bindActors(slots,record.anchorIndex);
   record.collectionCheck=collection.planCheck(record);
   if(!store.attachForecast(record,proposal,identity))return fail('F5_FORECAST_CHANGED');
   const issue=shape(record,clock,recipes,currentPartial===null&&currentRoot===null,old);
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
    const before=lostOrigin(baseline,record.anchorIndex)?null:elapsedPart(prior,at,false,baseline);
    const known=before===null?elapsedPart(prior,at,true,baseline):null;
    if(Date.parse(active.energyForecast?.from)!==at||
     JSON.stringify(active.energyForecast?.before)!==JSON.stringify(before)||
     JSON.stringify(active.energyForecast?.knownBefore??null)!==JSON.stringify(known))
     return fail('F5_ACTIVE_ENERGY_FORECAST_CHANGED');
   }
   const dup=record.slots.flatMap(w=>w.teamIds)
    .concat(record.primaryId,record.secondaryId===null?[]:[record.secondaryId]);
   if(!idsOK(dup,identity))return fail('F5_IDENTITY_INVALID');
   // Only the saved baseline can establish an inherited ACTIVE team.
   // Inventory time has already passed the current-window freshness check.
   const anchor=Date.parse(ctx.inventorySavedAt);
   const activeIndex=clock.windows.findIndex(w=>Date.parse(w.endsAt)>anchor);
   if(record.anchorIndex!==activeIndex||Date.parse(record.anchorAt)!==anchor||
    (!baseline&&record.firstAnchorIndex!==activeIndex))return fail('F5_PROPOSAL_CONTEXT_CHANGED');
   const teamIssue=store.adoptionTeamIssue(ctx,identity,slots,Math.max(1,activeIndex+Number(!!baseline)),storage,!!baseline&&activeIndex>0,record);
   if(teamIssue)return fail(teamIssue);
   if(storage.getItem(key(ctx))!==currentPartial||
    storage.getItem(oldKey(store,ctx))!==currentRoot)
    return fail('F5_CONCURRENT_PLAN_CHANGE');
   const raw=JSON.stringify(record);
   // Validate the exact serialized candidate with the normal reader before
   // changing the plan or undo. Confirm the entire write set inside rollback.
   const target=key(ctx),rootKey=oldKey(store,ctx);
   const preview={getItem:k=>k===target?raw:storage.getItem(k)};
   const checked=read(preview,ctx,identity,sourceCommit,recipes,clock,store);
   if(checked.status!=='ADOPTED'||!!store.selectedForecast(checked.plan)!==!!store.selectedForecast(proposal))return fail(checked.reason||'F5_PROPOSAL_CONTEXT_CHANGED');
   const writes=[[target,currentPartial,raw]];
   writes.push(...store.adoptionUndo(ctx,record));
   const guard=[[store.BOX_PENDING,null],[rootKey,currentRoot],['pokesleep-strategy-e7-box-v1',identity.boxRaw],[store.LEDGER,identity.ledgerRevision]];
   store.commitLocal(storage,writes,null,guard,()=>{
    if(guard.some(([k,before])=>storage.getItem(k)!==before)||
     writes.some(([k,,after])=>storage.getItem(k)!==after))throw Error('F5_WRITE_NOT_CONFIRMED');
   });
   return checked;
  }catch(_){return fail('F5_ADOPTION_FAILED_WITHOUT_CONFIRMED_SAVE');}
 }
 return Object.freeze({generation:'v220/2',key,reference,read,adopt,shape,energySummary,displayEnergy,forecastHistory,selectedOmissions,reviewMessages,elapsedForecast,earlyDay,cookedOn,canConfirmBreakfast,anchorIssue,breakfastProof,matchesBreakfast});
});
