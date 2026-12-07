/* M1 v128: shared, bounded event-aware energy model.
 * Energy is a comparison estimate, not a game-exact stochastic simulator.
 * Immutable public provenance only; no box writes or user-identifying data.
 * Tasty chance reuses the v102 71-state cooking probability kernel.
 */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeM1LiteEnergyV128=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const fail=reason=>Object.freeze({status:'BLOCKED',reason});
 const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const valid=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 const known=new Set(['dish','skillTrigger','ingredient','berry','skillLevel',
  'carryLimitAdd','globalCarryLimitAdd','carryLimitMul','dreamShard','energyFromDish','potSize']);
 const neutral=Object.freeze({status:'EVENT_READY',official:false,dish:1,
  skillTrigger:1,ingredient:0,berry:0,skillLevel:0,potSize:1,
  carryLimitAdd:0,globalCarryLimitAdd:0,carryLimitMul:1,
  target:Object.freeze({}),sourceId:null,unmodeled:[],
  referenceOnly:true});
 const EX_FIELDS=Object.freeze({
  'ワカクサ本島EX':Object.freeze({mainTime:.90,otherTime:1.15,mainCarry:0}),
  'シアンの砂浜EX':Object.freeze({mainTime:.80,otherTime:1.35,mainCarry:5,
   mainTypes:Object.freeze(['fairy','flying','water'])})
 });
 function exField(ctx,master){
  const field=ctx?.fields?.field;
  if(typeof field!=='string'||!field.endsWith('EX'))return null;
  const rules=EX_FIELDS[field],setup=ctx.savedBerrySetup;
  const labels=master?.types;
  if(!rules||!labels||!Array.isArray(setup?.types)||setup.types.length!==3||
   !['berry','ingredient','skill'].includes(setup.exEffect))
   return fail('EX_EVENT_CONDITIONS_UNVERIFIED');
  const types=setup.types.map(type=>typeof type==='string'&&(Object.hasOwn(labels,type)?type:
   Object.keys(labels).find(key=>labels[key]===type)));
  if(types.some(type=>!type)||new Set(types).size!==3||
   rules.mainTypes&&!rules.mainTypes.includes(types[0]))
   return fail('EX_EVENT_CONDITIONS_UNVERIFIED');
  return Object.freeze({status:'EX_READY',field,types:Object.freeze(types),
   effect:setup.exEffect,...rules});
 }
 function event(ctx,master){
  const ex=exField(ctx,master);
  if(ex?.status==='BLOCKED')return ex;
  if(typeof ctx?.weekStart!=='string'||typeof ctx?.eventId!=='string')
   return fail('M1_EVENT_OWNER_MISSING');
  const source=ctx.fields?.source;
  if(source==null){
   const prefix='manual:'+ctx.weekStart;
   const suffix=ctx.eventId.slice(prefix.length);
   // Multiple distinct user-created events can share the same week.
   // Only same-week numeric suffixes are neutral manual events; never
   // reinterpret an official/mismatched ID as a manual event.
   if(ctx.eventId!==prefix&&
    !(ctx.eventId.startsWith(prefix)&&/^-[1-9][0-9]*$/.test(suffix)))
    return fail('M1_EVENT_SOURCE_REQUIRED');
   return ex?Object.freeze({...neutral,ex}):neutral;
  }
  if(!plain(source)||source.id!==ctx.eventId||source.start!==ctx.weekStart||
   !/^pokesleep-tool:[\w \-]+:\d{4}-\d\d-\d\d$/.test(source.id)||
   typeof source.upstreamRevision!=='string'||!source.upstreamRevision||
   !plain(source.verifiedEffects)||!plain(source.verifiedTarget))
   return fail('M1_EVENT_PROVENANCE_MISMATCH');
  const fx=source.verifiedEffects,unmodeled=Object.keys(fx).filter(k=>!known.has(k));
  if(unmodeled.length)return Object.freeze({status:'BLOCKED',
   reason:'M1_EVENT_EFFECT_UNMODELED',unmodeled});
  const target=source.verifiedTarget;
  if(Object.keys(target).some(k=>!['specialty','type'].includes(k))||
   target.specialty!=null&&!['Berries','Ingredients','Skills'].includes(target.specialty)||
   target.type!=null&&(!Array.isArray(target.type)||!target.type.length||
    target.type.some(t=>typeof t!=='string')))
   return fail('M1_EVENT_TARGET_UNVERIFIED');
  const multipliers=['dish','skillTrigger','carryLimitMul','potSize'];
  const integers=['ingredient','berry','skillLevel','carryLimitAdd','globalCarryLimitAdd'];
  if(multipliers.some(k=>fx[k]!=null&&!valid(fx[k],.05,20))||
   integers.some(k=>fx[k]!=null&&(!Number.isSafeInteger(fx[k])||fx[k]<0||fx[k]>1000)))
   return fail('M1_EVENT_EFFECT_INVALID');
  const fields={dish:fx.dish??1,skillTrigger:fx.skillTrigger??1,
   ingredient:fx.ingredient??0,berry:fx.berry??0,
   skillLevel:fx.skillLevel??0,carryLimitAdd:fx.carryLimitAdd??0,
   globalCarryLimitAdd:fx.globalCarryLimitAdd??0,
   carryLimitMul:fx.carryLimitMul??1,potSize:fx.potSize??1};
  if(source.unknownEffects===true)return fail('M1_EVENT_SOURCE_UNVERIFIED');
  return Object.freeze({status:'EVENT_READY',official:true,
   sourceId:source.id,target:Object.freeze({...target}),
   ...fields,...(ex?{ex}:{}),unmodeled:[],referenceOnly:true});
 }
 const applies=(p,event)=>{
  if(!event.official)return false;
  const target=event.target;
  return (target.specialty==null||p.skillSpecialty===target.specialty)&&
   (target.type==null||Array.isArray(target.type)&&
    typeof p.pokemonType==='string'&&target.type.includes(p.pokemonType));
 };
 function skillLevelBonus(p,event){
  return (applies(p,event)?event.skillLevel:0)+Number(event.ex?.types[0]===p.pokemonType&&!!event.ex);
 }
 function withEvent(profiles,event,skillValues){
  if(event?.status!=='EVENT_READY'||!Array.isArray(profiles))
   return fail('M1_EVENT_ROSTER_MISSING');
  if(!event.official&&!event.ex)return {status:'ROSTER_READY',profiles};
  const list=[];
  for(const p of profiles){
   if(!plain(p)||!Array.isArray(p.ratesByTeammateBonus))return fail('M1_ROSTER_INVALID');
   const affected=applies(p,event),ex=event.ex;
   const favorite=ex?.types.includes(p.pokemonType);
   const main=ex?.types[0]===p.pokemonType&&favorite;
   const time=ex?(main?ex.mainTime:favorite?1:ex.otherTime):1;
   const skillLevel=skillLevelBonus(p,event);
   // The fixed main +1 stacks. Same-kind weekly/event chance and ingredient
   // effects use the stronger applicable bonus, as in the upstream model.
   const eventTrigger=affected?event.skillTrigger:1;
   const exTrigger=favorite&&ex.effect==='skill'?1.25:1;
   const skillTrigger=exTrigger>1?Math.max(exTrigger,eventTrigger):eventTrigger;
   let eventAddsSkillChance=false;
   const ingredientBonus=Math.max(affected?event.ingredient:0,favorite&&ex.effect==='ingredient'?
    (['Ingredients','All'].includes(p.skillSpecialty)?1.5:1):0);
   const berryMultiplier=favorite&&ex.effect==='berry'?2.4:2;
   const unit=berryMultiplier===2?p.berryEnergyPerItem:
    Math.ceil(p.berryEnergyPerItem/2*berryMultiplier-1e-9);
   if(berryMultiplier!==2&&!valid(unit,1,100000))return fail('EX_BERRY_UNIT_UNVERIFIED');
   const level=p.selectedMainSkillLevel;
   let nextLevel=level;
   if(skillLevel>0&&p.skillCode){
    if(!Number.isSafeInteger(level)||!skillValues?.skillValue)
     return fail('M1_EVENT_SKILL_LEVEL_SOURCE_MISSING');
    // Skill level ceilings are independently pinned by F1-C even for
    // contextual skills (Metronome, Skill Copy, Versatile, Stockpile).
    // A missing numeric *effect* table must not make the legal level
    // increment invalid or block the entire real Box roster.
    // This does NOT price contextual effects into weekly energy.
    let max=skillValues.maxLevel?.(p.skillCode);
    if(!Number.isSafeInteger(max)||max<1||max>8){
     // Backward-compatible oracle dependency: numeric effect tables alone
     // may still establish a cap for supported direct-value skills.
     max=0;
     for(let n=1;n<=8;n++){
      const x=skillValues.skillValue(p.skillCode,n);
      if(['BASE_VALUE_ONLY','PARTIAL_SIDE_EFFECT_UNMODELED'].includes(x?.status))
       max=n;
     }
    }
    if(!max)return fail('M1_EVENT_SKILL_LEVEL_UNVERIFIED');
    if(level<1||level>max)return fail('M1_EVENT_SKILL_LEVEL_SOURCE_MISSING');
    nextLevel=Math.min(max,level+skillLevel);
   }
   const rates=[];
   for(const r of p.ratesByTeammateBonus){
    if(!plain(r))return fail('M1_RATE_INVALID');
    const next={...r};
    if(ex){
     if(!valid(r.helpSeconds,1,100000))return fail('EX_HELP_INTERVAL_UNVERIFIED');
     next.helpSeconds=r.helpSeconds*time;
    }
    if(skillTrigger!==1){
     const base=r.skillProbabilityPerEligibleHelp;
     if(base!==null&&base!==undefined){
      if(!valid(base,0,1))return fail('M1_SKILL_PROBABILITY_UNVERIFIED');
      next.skillProbabilityPerEligibleHelp=Math.min(1,base*skillTrigger);
      if(next.skillProbabilityPerEligibleHelp>Math.min(1,base*exTrigger))
       eventAddsSkillChance=true;
     }
    }
    if(ingredientBonus>0){
     const prob=r.ingredientProbabilityPerHelp;
     const food=r.ingredientCountsPerHelp;
     const all=plain(food)?Object.values(food).reduce((a,b)=>a+b,0):NaN;
     if(!valid(prob,0,1)||!valid(all,0,100)||
      Object.values(food).some(v=>!valid(v,0,100)))
      return fail('M1_INGREDIENT_HELP_PROBABILITY_UNVERIFIED');
     // C13-01: each selected ingredient slot gets the extra items, not
     // a proportion of its original quantity. F1 merges equal-food rolls.
     // Use the same verified roll distribution for normal and EX fields.
     const rolls=r.ingredientRollsPerHelp;
     if(!plain(rolls)||Object.keys(rolls).length!==Object.keys(food).length||
      Object.keys(food).some(k=>!Object.hasOwn(rolls,k)||!valid(rolls[k],0,1)||
       (rolls[k]===0?food[k]!==0:food[k]+1e-8<rolls[k]))||
      Math.abs(Object.values(rolls).reduce((a,b)=>a+b,0)-prob)>1e-8)
      return fail(ex?'EX_INGREDIENT_ROLLS_UNVERIFIED':'M1_INGREDIENT_ROLLS_UNVERIFIED');
     next.ingredientCountsPerHelp=Object.fromEntries(Object.entries(food)
      .map(([k,v])=>[k,v+rolls[k]*ingredientBonus]));
    }
    if(affected&&event.berry>0){
     const qty=r.berryCountPerBerryHelp,old=r.berryItemsPerHelp;
     if(!valid(qty,1,20)||!valid(old,0,20)||
      !valid(r.berryEnergyPerHelp,0,100000))
      return fail('M1_BERRY_SOURCE_UNVERIFIED');
     const ratio=(qty+event.berry)/qty;
     next.berryItemsPerHelp=old*ratio;
     next.berryCountPerBerryHelp=qty+event.berry;
     next.berryEnergyPerHelp=r.berryEnergyPerHelp*ratio;
    }
    if(berryMultiplier!==2)next.berryEnergyPerHelp=next.berryItemsPerHelp*unit;
    rates.push(next);
   }
   let carry=p.carryLimit;
   if(Number.isSafeInteger(carry)){
    const add=event.globalCarryLimitAdd+(affected?event.carryLimitAdd:0)+(main?ex.mainCarry:0);
    carry=Math.min(2000,Math.ceil((carry+add)*(affected?event.carryLimitMul:1)));
   }
   list.push({...p,selectedMainSkillLevel:nextLevel,
    berryEnergyPerItem:unit,carryLimit:carry,ratesByTeammateBonus:rates,
    ...(p.healerRole==='TEAM_WIDE_HEALER'?{eventAddsSkillChance}:{})});
  }
  return {status:'ROSTER_READY',profiles:list};
 }
 function recipeEnergy(recipe,fieldBonus,dishMultiplier=1,extraIngredientEnergy=0){
  if(!Number.isSafeInteger(recipe?.strength70)||recipe.strength70<=0||
   !valid(fieldBonus,0,100)||!valid(dishMultiplier,.05,20)||
   !Number.isSafeInteger(extraIngredientEnergy)||extraIngredientEnergy<0)
   return fail('M1_LV70_RECIPE_VALUE_MISSING');
  // strength70 already includes the separate recipe base and level rounding.
  // Fillers add only their raw energy. Apply field, event and success before flooring.
  const unrounded=(recipe.strength70+extraIngredientEnergy)*(1+fieldBonus/100)*dishMultiplier;
  return {status:'ENERGY_READY',base:Math.floor(unrounded+1e-9),
   weekdaySuccess:Math.floor(unrounded*2+1e-9),
   // Sunday doubles the already truncated 1.5x display value.
   sundaySuccess:2*Math.floor(unrounded*1.5+1e-9)};
 }
 // Bounded expected skill stocks: 1-stock = Bernoulli(mean), 2-stock =
 // Binomial(2,mean/2). This is a stated approximation, NOT exact proc timing.
 function expectedTastyCast(state,level,mean,countCap,skillValues,kernel){
  if(!kernel?.initial||!kernel?.cook||!plain(state)||
   state.status!=='STATE_READY'||!Number.isSafeInteger(countCap)||
   ![1,2].includes(countCap)||!valid(mean,0,countCap)||
   !Number.isSafeInteger(level))
   return fail('M1_TASTY_EXPECTATION_INVALID');
  const lookup=skillValues?.skillValue?.('Tasty Chance S',level);
  if(lookup?.status!=='BASE_VALUE_ONLY'||
   lookup.unit!=='EXTRA_TASTY_CHANCE_POINTS'||
   !Number.isSafeInteger(lookup.value)||lookup.value<1||lookup.value>70)
   return fail('M1_TASTY_SKILL_VALUE_MISSING');
  const a=mean/countCap,powers=[];
  if(countCap===1)powers.push(1-a,a);
  else powers.push((1-a)**2,2*a*(1-a),a*a);
  const next=Array(71).fill(0);
  for(let b=0;b<=70;b++){
   const mass=state.tastyDistribution[b];
   if(!mass)continue;
   for(let k=0;k<powers.length;k++)
    next[Math.min(70,b+k*lookup.value)]+=mass*powers[k];
  }
  // Delegate state validity and the critical reset transition to v102.
  const probe=kernel.initial({potExtra:0,tastyExtra:0});
  if(probe.status!=='STATE_READY'||next.some(v=>!valid(v,0,1+1e-12)))return fail('M1_TASTY_PROBABILITY_INVALID');
  return {status:'STATE_READY',potExtra:state.potExtra,
   tastyDistribution:next,weeklyEnergyCertified:false,writesSavedData:false};
 }
 // The probability of zero, one or two stocked casts uses the same
 // approximation as Tasty Chance. Bonus items are not doubled on Sunday.
 function potCast(distribution,delta,mean,cap){
  if(!delta||!mean)return distribution;
  const p=Math.min(1,mean/cap);
  const stock=cap===2?[(1-p)**2,2*p*(1-p),p*p]:[1-p,p];
  const next=new Map();
  for(const [extra,mass] of distribution)for(let k=0;k<stock.length;k++){
   if(stock[k]===0)continue;
   const size=Math.min(200,extra+k*delta);
   next.set(size,(next.get(size)||0)+mass*stock[k]);
  }
  return next;
 }
 const potLimit=(base,sunday,camp,extra=0)=>
  Math.ceil((base*(sunday?2:1)+extra)*(camp?1.5:1)-1e-9);
 function potProbability(distribution,size,base,sunday,camp){
  if(size<=potLimit(base,sunday,camp))return 1;
  let chance=0;
  for(const [extra,mass] of distribution)
   if(potLimit(base,sunday,camp,extra)>=size)chance+=mass;
  return Math.min(1,chance);
 }
 function spendPot(distribution,size,base,sunday,camp,chance,foodChance=1){
  if(chance===1&&foodChance===1)return new Map([[0,1]]);
  const next=new Map([[0,chance*foodChance]]);
  for(const [extra,mass] of distribution){
   const fits=potLimit(base,sunday,camp,extra)>=size;
   const retained=mass*(fits?1-foodChance:1);
   if(retained>0)next.set(extra,(next.get(extra)||0)+retained);
  }
  return next;
 }
 // A tap stocks one or two Bernoulli opportunities, using the same capped
 // mean as Tasty Chance. All outcomes of one opportunity are exclusive.
 function forecastDraw(profile,mean,skillValues){
  const pool=profile?.ingredientDrawPool;
  if(profile?.skillCode!=='Ingredient Draw S'||!Array.isArray(pool)||
   pool.length!==3||!valid(mean,0,Infinity)||mean===0)return null;
  const value=skillValues.skillValue(profile.skillCode,profile.selectedMainSkillLevel);
  if(value.unit!=='INGREDIENT_ITEMS'||!Number.isSafeInteger(value.value)||value.value<=0)return null;
  const cap=['Skills','All'].includes(profile.skillSpecialty)?2:1;
  return {id:profile.id,pool,amount:value.value,cap,mean:Math.min(cap,mean)};
 }
 function drawMean(profile,rate,helps){
  if(!profile?.ingredientDrawPool||!valid(rate.skillProbabilityPerEligibleHelp,0,1))return 0;
  const items=rate.berryItemsPerHelp+
   Object.values(rate.ingredientCountsPerHelp).reduce((total,value)=>total+value,0);
  return Math.min(helps,items>0?profile.carryLimit/items:helps)*rate.skillProbabilityPerEligibleHelp;
 }
 function windowDraw(profile,rate,helps,skillValues){
  const draw=forecastDraw(profile,drawMean(profile,rate,helps),skillValues);
  return draw?{...draw,capacityMean:drawMean(profile,rate,Infinity)}:null;
 }
 // At the midnight team switch, discard held slots for members that left.
 // Retained slots combine expected counts before the next meal-time tap.
 function mergeHeldDraws(held,produced,team){
  if(!held.length)return produced;
  const retained=new Map(held.filter(draw=>team.includes(draw.id)).map(draw=>[draw.id,draw]));
  for(const draw of produced){
   const before=retained.get(draw.id);
   retained.set(draw.id,before?{...draw,mean:Math.min(draw.cap,draw.capacityMean??Infinity,before.mean+draw.mean)}:draw);
  }
  return [...retained.values()];
 }
 // Keep at most three whole draw opportunities and reserve room for all of
 // them, giving ordinary food priority. Omitting overflow and extra draws
 // lowers the estimated assistance and keeps the weekly beam bounded.
 function collectDraws(previous,batches,room){
  if(!previous.length&&!batches.length)return previous;
  const latest=[...previous];
  for(const {pool,amount,cap,mean} of batches)
   for(let i=0;i<cap;i++)latest.push({pool,amount,chance:mean/cap});
  const kept=[];
  for(const draw of latest.slice(-3)){
   if(draw.amount>room+1e-8)continue;
   kept.push(draw);
   room-=draw.amount;
  }
  return kept;
 }
 function mealFoodChance(stock,requirements,draws){
  const missing={};
  let kinds=0;
  for(const key in requirements){
   const deficit=requirements[key]-(stock[key]||0);
   if(deficit<=1e-8)continue;
   if(!draws.length)return 0;
   missing[key]=deficit;
   kinds++;
  }
  function success(index,left){
   if(left===0)return 1;
   if(draws.length-index<left)return 0;
   const {pool,amount,chance}=draws[index];
   const odds=chance/pool.length;
   let result=0,unchanged=1;
   for(const key of pool){
    const deficit=missing[key];
    if(!(deficit>1e-8))continue;
    unchanged-=odds;
    missing[key]=deficit-amount;
    result+=odds*success(index+1,left-Number(missing[key]<=1e-8));
    missing[key]=deficit;
   }
   return result+(unchanged>1e-12?unchanged*success(index+1,left):0);
  }
  return Math.min(1,success(0,kinds));
 }
 function mixTasty(before,after,chance){
  if(chance===1)return after;
  return {...after,tastyDistribution:before.tastyDistribution.map((mass,i)=>
   mass*(1-chance)+after.tastyDistribution[i]*chance)};
 }
 // Frontier credit helps keep Saturday paths with ingredients for Sunday.
 // It never enters the final weekly energy, which scores actual choices.
 function nextMealCredit(recipes,pot,camp,windows,optimize=false){
  const dishes=[...recipes].sort((a,b)=>b.baseStrength-a.baseStrength)
   .map(r=>({base:r.baseStrength,weekdayGain:(r.weekdaySuccess??r.baseStrength*2)-r.baseStrength,
    sundayGain:(r.sundaySuccess??r.baseStrength*3)-r.baseStrength,
    size:r.size,needs:Object.entries(r.requirements).filter(([,n])=>n>0)}));
  const byDay=[false,true].map(sunday=>dishes.filter(r=>
   r.size<=Math.round(pot*(camp?1.5:1)*(sunday?2:1))));
  const sundayDensity=optimize?[...byDay[1]].sort((a,b)=>
   (b.base+b.sundayGain*.30)/b.size-(a.base+a.sundayGain*.30)/a.size):[];
  function sundayValue(order,stock,points){
   const bag={...stock};
   let total=0;
   for(let meal=0;meal<3;meal++){
    const recipe=order.find(r=>r.needs.every(([k,n])=>(bag[k]||0)+1e-8>=n));
    if(!recipe)break;
    total+=recipe.base+recipe.sundayGain*(.30+(meal===0?points/100:0));
    for(const [food,n] of recipe.needs)bag[food]-=n;
   }
   return total;
  }
  return windows.map((_,i)=>{
   const next=windows.slice(i+1).find(w=>w.slot!=='sleep');
   if(!next)return ()=>0;
   const sunday=next.day===6,limit=sunday?10:30;
   const nearSunday=optimize&&windows[i].day===5&&windows.some(w=>w.day===6);
   return (stock,tasty)=>{
    if(tasty==null)return 0;
    const points=typeof tasty==='number'?Math.min(limit,tasty):
     tasty.tastyDistribution.reduce((sum,mass,b)=>sum+mass*Math.min(limit,b),0);
    const sundayReserve=nearSunday?Math.max(sundayValue(byDay[1],stock,points),
     sundayValue(sundayDensity,stock,points)):0;
    if(!points)return sundayReserve;
    const dish=byDay[Number(sunday)].find(r=>r.needs.every(([k,n])=>(stock[k]||0)+1e-8>=n));
    return sundayReserve+(dish?(sunday?dish.sundayGain:dish.weekdayGain)*points/100:0);
   };
  });
 }
 // Estimate the value of food and retained bonus up to the next meals.
 // This is used for search pruning only. Actual meal credit and bonus
 // consumption belong to the chronological evaluator.
 function strategyMealCredit(recipes,pot,camp,windows,preferred={}){
  const pinned=new Set(Object.values(preferred));
  const sorted=recipes.slice().sort((a,b)=>Number(pinned.has(b.id))-Number(pinned.has(a.id))||
   b.baseStrength-a.baseStrength);
  const shortlist=[false,true].map(sunday=>{
   const capacity=Math.round(pot*(camp?1.5:1)*(sunday?2:1));
   const base=sorted.filter(r=>r.size<=capacity).slice(0,6);
   const expanded=sorted.filter(r=>r.size>capacity&&r.size<=capacity+200).slice(0,4);
   return [...base,...expanded].map(r=>({r,needs:Object.entries(r.requirements).filter(([,n])=>n>0)}));
  });
  return windows.map((_,i)=>{
   const upcoming=windows.slice(i+1).filter(w=>w.slot!=='sleep').slice(0,3);
   if(!upcoming.length)return ()=>({futureCooking:0,futureTasty:0});
   return (stock,tasty,potOdds,draws=[])=>{
    const points=typeof tasty==='number'?tasty:tasty?.tastyDistribution.reduce((n,mass,b)=>n+mass*b,0)||0;
    const bag={...stock};
    let retained=points,odds=potOdds,futureCooking=0,futureTasty=0;
    for(const [index,w] of upcoming.entries()){
     const sunday=w.day===6,baseline=sunday?.3:.1;
     let highest=0,bonus=0,chosen=null,ready=0,chosenPot=1,chosenFood=0;
     for(const {r,needs} of shortlist[Number(sunday)]){
      const potChance=potProbability(odds,r.size,pot,sunday,camp);
      if(!potChance)continue;
      const cover=Math.min(1,...needs.map(([f,n])=>(bag[f]||0)/n));
      const foodChance=cover>=1?1:index===0&&draws.length?mealFoodChance(bag,r.requirements,draws):0;
      const gain=(sunday?r.sundaySuccess:r.weekdaySuccess)-r.baseStrength;
      const extra=gain*retained/100*foodChance*potChance;
      const score=(r.baseStrength+baseline*gain)*Math.max(foodChance,cover*.65)*potChance+extra;
      if(score>highest){
       highest=score;bonus=extra;chosen={r,needs};
       chosenPot=potChance;chosenFood=foodChance;ready=foodChance*potChance;
      }
     }
     if(!chosen)break;
     const discount=index===0?1:index===1?.65:.45;
     futureCooking+=discount*highest;
     futureTasty+=discount*bonus;
     if(!ready)break;
     odds=spendPot(odds,chosen.r.size,pot,sunday,camp,chosenPot,chosenFood);
     for(const [f,n] of chosen.needs)bag[f]=Math.max(0,(bag[f]||0)-n*ready);
     retained*=1-(baseline+retained/100)*ready;
    }
    return {futureCooking,futureTasty};
   };
  });
 }
 // Only the fixed final path is replayed with fillers. These reserves
 // protect every later scheduled recipe without crediting future supply.
 function extraFoodPolicy(foods,strength){
  if(!foods.every(f=>Number.isSafeInteger(strength?.[f])&&strength[f]>0))return null;
  const priority=[...foods].sort((a,b)=>strength[b]-strength[a]||a.localeCompare(b));
  function reserves(slots,recipes){
   const totals=Object.fromEntries(foods.map(f=>[f,0]));
   const result=new Array(slots.length);
   for(let i=slots.length-1;i>=0;i--){
    result[i]={...totals};
    const r=recipes.get(slots[i].recipeId);
    if(r)for(const f of foods)totals[f]+=r.requirements[f]||0;
   }
   return result;
  }
  function consume(stock,reserve,dish,potOdds,base,sunday,camp){
   if(foods.some(f=>stock[f]+1e-8<dish.requirements[f]))return 0;
   let guaranteed=Infinity;
   for(const [extra,mass] of potOdds)if(mass>0)
    guaranteed=Math.min(guaranteed,potLimit(base,sunday,camp,extra));
   if(!Number.isFinite(guaranteed))return 0;
   let room=guaranteed-dish.size,energy=0;
   if(room<=0)return energy;
   for(const f of priority){
    const n=Math.min(room,Math.max(0,Math.floor(stock[f]-dish.requirements[f]-reserve[f])));
    stock[f]-=n;
    energy+=n*strength[f];
    room-=n;
    if(room===0)break;
   }
   return energy;
  }
  return {reserves,consume};
 }
 // Compare like-for-like scheduled dishes and preserve both feasibility
 // components. A larger bag can change which weighted food is collected.
 const keepsMeal=(baseline,replay,recipeKey='recipeId')=>baseline[recipeKey]===replay[recipeKey]&&
  (replay.potChance??1)+1e-9>=(baseline.potChance??1)&&
  (replay.foodChance??1)+1e-9>=(baseline.foodChance??1);
 function cook(state,recipe,fieldBonus,dishMultiplier,day,kernel,extraIngredientEnergy=0){
  const level=recipeEnergy(recipe,fieldBonus,dishMultiplier,extraIngredientEnergy);
  if(level.status!=='ENERGY_READY')return level;
  return kernel.cook(state,{baseEnergy:level.base,
   successEnergy:day===6?level.sundaySuccess:level.weekdaySuccess,
   day,useCritical:true});
 }
 return Object.freeze({event,exField,applies,skillLevelBonus,withEvent,recipeEnergy,expectedTastyCast,extraFoodPolicy,keepsMeal,nextMealCredit,strategyMealCredit,potLimit,potCast,potProbability,spendPot,mixTasty,cook,forecastDraw,drawMean,windowDraw,mergeHeldDraws,collectDraws,mealFoodChance});
});
