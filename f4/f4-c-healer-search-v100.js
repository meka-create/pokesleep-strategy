/* F4-C v100: bounded, read-only 29-window healer-constrained optimizer.
 * The primary healer works all day. A two-healer plan also uses its
 * secondary healer in the morning.
 * Seven sleep parties and previous-Sunday rollover remain independent.
 * High-energy helping speed (80+ tier) is a scenario proxy, NOT a
 * claim that skills proc, sleep restores exactly 100 energy or taps occur.
 * Reuses the F4-B chronology and pinned F1-B neutral rates.
 * The 19-food/78-recipe unbonused model remains NEUTRAL ONLY.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF4CHealerSearch=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const blocked=reason=>Object.freeze({status:'BLOCKED',reason,
  stage:'F4_C_V100_HEALER_FIRST_REFERENCE',
  weeklyEnergyCertified:false,writesSavedData:false,
  privateIndividualDataInResult:false});
 const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
 const finite=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
 const round3=n=>Math.round(n*1000)/1000;
 function plan(input={},deps={}){
  try{
   if(!plain(input)||input.eventMode!=='NEUTRAL_REFERENCE_ONLY'||
    input.eventSource!==null)return blocked('OFFICIAL_EVENT_NOT_MODELED');
   if(input.healthScenario!=='HEALER_MAINTAINS_80_PLUS_REFERENCE'||
    input.sleepScore!==100)
    return blocked('USER_HEALER_SLEEP_SCENARIO_REQUIRED');
   if(typeof deps.policy?.validate!=='function'||
    typeof deps.policy?.candidateTeams!=='function'||
    typeof deps.base?.normalizeProfiles!=='function'||
    typeof deps.base?.normalizeRecipes!=='function'||
    typeof deps.clock?.build!=='function')return blocked('DEPENDENCIES_MISSING');
   const clock=deps.clock.build(input.weekStart,input.asOf);
   if(clock.status!=='TIMELINE_READY'||clock.windowCount!==29||
    clock.totalHours!==168)return blocked('GAME_WEEK_INVALID');
   if(!integer(input.potCapacity,7,5000)||!integer(input.bagCapacity,1,5000)||
    !integer(input.fieldBonus,0,100)||typeof input.camp!=='boolean'||
    typeof input.autoSleep!=='boolean'||input.autoSleep!==false||
    !['curry','salad','dessert','all'].includes(input.foodMode))
    return blocked('SETTINGS_OR_SLEEP_MODE_INVALID');
   // Sleeping parties are explicitly selected real anonymous individuals.
   // No POOL IDs, automatic overnight changes or inferred prior-week team.
   const profiles=deps.base.normalizeProfiles(input.profiles);
   const rawById=new Map(input.profiles.map(p=>[p.id,p]));
   const recipes=deps.base.normalizeRecipes(input.recipes);
   const lightweight=input.m1Mode==='M1_LIGHTWEIGHT_EVENT_V128';
   if(lightweight){
    for(const [i,recipe] of recipes.entries()){
     const energy=deps.m1Lite.recipeEnergy(input.recipes[i],input.fieldBonus,input.m1Event.dish);
     if(energy.status!=='ENERGY_READY')return blocked(energy.reason);
     recipe.baseStrength=energy.base;
     recipe.weekdaySuccess=energy.weekdaySuccess;
     recipe.sundaySuccess=energy.sundaySuccess;
    }
   }
   const foods=deps.base.FOOD,byId=new Map(profiles.map(p=>[p.id,p]));
   const verified=ids=>Array.isArray(ids)&&ids.length===5&&
    new Set(ids).size===5&&ids.every(id=>byId.has(id));
   if((input.previousWeekCarryUnknown===true?!(Array.isArray(input.previousWeekSleepTeam)&&input.previousWeekSleepTeam.length===0):!verified(input.previousWeekSleepTeam))||
    !Array.isArray(input.nightTeams)||input.nightTeams.length!==7||
    input.nightTeams.some(t=>!verified(t)))
    return blocked('REAL_MANUAL_SLEEP_TEAMS_REQUIRED');
   const policy=deps.policy.validate({profiles:input.automaticProfiles??input.profiles,
    primaryHealerId:input.primaryHealerId,
    secondaryHealerId:input.secondaryHealerId,soloBonusCounts:input.soloBonusCounts,
    legalSpecialTeam:deps.skillValues?.legalSpecialTeam,sleepScore:100});
   if(policy.status!=='POLICY_READY')return blocked(policy.reason);
   const allowed=recipes.filter(r=>input.foodMode==='all'||r.type===input.foodMode);
   if(!allowed.length)return blocked('NO_RECIPES');
   const preferred=input.preferredRecipes??{},limits=input.preferredMealCounts??{};
   if(!plain(preferred)||!plain(limits)||Object.keys(preferred).some(cat=>
     !['curry','salad','dessert'].includes(cat)||
     !allowed.some(r=>r.type===cat&&r.id===preferred[cat])||
     !integer(limits[cat],1,21))||
     Object.keys(limits).some(cat=>!Object.hasOwn(preferred,cat)))
    return blocked('PREP_PREFERENCE_INVALID');
   const preferredId=new Set(Object.values(preferred));
   const preferredBoost=x=>Object.keys(preferred).reduce((n,cat)=>
    n+Math.min(x.prefCount?.[cat]||0,limits[cat]),0);
   const inventory=Object.fromEntries(foods.map(k=>[k,0]));
   if(!plain(input.initialInventory)||
    Object.keys(input.initialInventory).some(k=>!foods.includes(k)))
    return blocked('INVENTORY_CODES_INVALID');
   for(const [k,v] of Object.entries(input.initialInventory)){
    if(!finite(v,0,10000))return blocked('INVENTORY_INVALID');
    inventory[k]=v;
   }
   if(Object.values(inventory).reduce((a,b)=>a+b,0)>input.bagCapacity)
    return blocked('BAG_OVER_CAPACITY');
   const beamWidth=input.beamWidth??12,candidateCount=input.dayCandidateCount??8;
   const maxFinalists=input.maxFinalists??1;
   if(!integer(maxFinalists,1,12))return blocked('FINALISTS_LIMIT');
   if(!integer(beamWidth,2,60)||!integer(candidateCount,1,24))
    return blocked('SEARCH_LIMIT');
   const demand=Object.create(null);
   for(const r of (preferredId.size?allowed.filter(r=>preferredId.has(r.id)):[...allowed].sort((a,b)=>b.baseStrength-a.baseStrength).slice(0,7))){
    for(const [k,v] of Object.entries(r.requirements))
     if(v>0)demand[k]=(demand[k]||0)+v;
   }
   const totalDemand=Math.max(1,Object.values(demand).reduce((a,b)=>a+b,0));
   function rate(id,team){
    const bonus=team.reduce((n,other)=>n+Number(other!==id&&byId.get(other).helpingBonus),0);
    return byId.get(id).rates[bonus];
   }
   const v125=input.candidateStrategy==='V125_DIVERSE';
   if(v125&&typeof deps.diversity?.selectTeams!=='function')
    return blocked('V125_DIVERSITY_DEPENDENCY_REQUIRED');
   const favorites=new Map();
   const magnetValues=new Map(input.profiles.map(p=>[p.id,
    lightweight?(deps.skillValues?.ingredientMagnetReference?.(p,1,input.magnetMean)??0):0]));
   const comparison=s=>s.energy+(s.magnetReference||0);
   const hasMagnet=[...magnetValues.values()].some(v=>v>0);
   if(hasMagnet&&typeof deps.clock.hasCurrentWeekCollection!=='function')return blocked('MAGNET_COLLECTION_BOUNDARY_MISSING');
   const collected=clock.windows.map((_,i)=>hasMagnet&&deps.clock.hasCurrentWeekCollection(clock,i));
   const finalEvening=clock.windows.findIndex(w=>w.day===6&&w.slot==='evening');
   const separateFinal=lightweight&&finalEvening>=0;
   function score(team,weight,magnetEligible=true,hours=6){
    let berries=0,ingredients=0;
    for(const id of team){
     const r=rate(id,team),help=3600/r.helpSeconds;
     berries+=r.berryEnergyPerHelp*help;
     const own=rawById.get(id),bonus=team.reduce((n,other)=>n+Number(other!==id&&byId.get(other).helpingBonus),0);
     const raw=own?.ratesByTeammateBonus?.[bonus],magnet=magnetValues.get(id)||0;
     if(magnetEligible&&magnet&&Number.isFinite(raw?.skillProbabilityPerEligibleHelp))berries+=deps.skillValues.windowStock(own,raw,hours*help/.45).mean*.45/hours*magnet;
     for(const k of foods)ingredients+=help*r.ingredientCountsPerHelp[k]*
      (demand[k]||0)/totalDemand;
    }
    return berries+weight*ingredients;
   }
   const optimize=lightweight&&input.weeklyOptimization===true;
   if(lightweight&&!integer(input.openingTastyExtra??0,0,70))return blocked('INITIAL_TASTY_INVALID');
   const independent=optimize&&input.independentStrategySearch===true&&v125;
   const candidateProof=[];
   let afternoon;
   for(const key of ['morning','noon','evening',...(separateFinal?['finalEvening']:[])]){
    const terminal=key==='finalEvening',slot=terminal?'evening':key;
    if(v125){
     const chosen=key==='evening'?afternoon:deps.diversity.selectTeams({policy,slot,profiles,
      rawProfiles:input.profiles,recipes:allowed,foods,inventory,
      count:candidateCount,skillValues:deps.skillValues,
      potCapacity:input.potCapacity,camp:input.camp,expandedPot:optimize,
      preferredRecipes:preferred,fieldBonus:input.fieldBonus,
      drawModel:optimize?deps.m1Lite:null,bagCapacity:input.bagCapacity,
      collectible:!terminal,magnetMean:terminal?null:input.magnetMean,independent,openingTasty:input.openingTastyExtra??0,openingPot:input.openingPotExtra??0});
     if(chosen.status!=='CANDIDATES_READY'||!(independent?chosen.strategies:chosen.teams?.length))
      return blocked(chosen.reason||'V125_DIVERSITY_SCREEN_EMPTY');
     if(slot==='noon')afternoon=chosen;
     favorites.set(key,independent?chosen.strategies:chosen.teams);
     if(!terminal)candidateProof.push({slot,screenedCombinations:chosen.screenedCombinations,
      selected:chosen.selected,lanes:chosen.lanes});
     continue;
    }
    const candidates=new Map();
    for(const weight of [0,300,1200,4000,9000]){
     const sorted=[...policy.fillerIds].sort((a,b)=>
      score([b],weight,!terminal,slot==='morning'?4.5:6)-score([a],weight,!terminal,slot==='morning'?4.5:6)||a.localeCompare(b));
     const generated=deps.policy.candidateTeams(policy,slot,sorted,24);
     if(generated.status!=='CANDIDATES_READY')return blocked(generated.reason);
     for(const party of generated.teams)
      candidates.set(party.join('|'),party);
    }
    const top=[...candidates.values()]
     .sort((a,b)=>score(b,600,!terminal,slot==='morning'?4.5:6)-score(a,600,!terminal,slot==='morning'?4.5:6)||a.join(',').localeCompare(b.join(',')))
     .slice(0,candidateCount);
    if(!top.length)return blocked('NO_HEALER_CONSTRAINED_TEAM');
    favorites.set(key,top);
   }
   // Only the daytime helping-speed proxy uses a constant high-energy tier.
   // Night and prior Sunday's carry use the older 0-energy reference rate.
   // No implicit heal occurrence, tap schedule, box recovery or skill energy.
   function production(team,w){
    const expected=Object.fromEntries(foods.map(k=>[k,0]));
    let berries=0;
    const factor=w.slot==='sleep'?1:0.45;
    for(const id of team){
     const r=rate(id,team),helps=w.hours*3600/(r.helpSeconds*factor);
     let collected=helps;
     if(independent){
      const p=rawById.get(id);
      const bonus=team.reduce((n,other)=>n+Number(other!==id&&byId.get(other).helpingBonus),0);
      const raw=p.ratesByTeammateBonus[bonus];
      const items=raw.berryItemsPerHelp+foods.reduce((n,k)=>n+r.ingredientCountsPerHelp[k],0);
      if(items>0)collected=Math.min(helps,p.carryLimit/items);
      berries+=(helps-collected)*(raw.baseYield??raw).berryCountPerBerryHelp*p.berryEnergyPerItem;
     }
     berries+=collected*r.berryEnergyPerHelp;
     for(const k of foods)expected[k]+=collected*r.ingredientCountsPerHelp[k];
    }
    const incoming=Object.values(expected).reduce((a,b)=>a+b,0);
    return {expected,incoming,berries};
   }
   function produce(bag,{expected,incoming,berries}){
    const next={...bag};
    const available=Math.max(0,input.bagCapacity-
     Object.values(next).reduce((a,b)=>a+b,0));
    const scale=incoming?Math.min(1,available/incoming):0;
    for(const k of foods)next[k]+=expected[k]*scale;
    return {inventory:next,berry:berries,discarded:incoming*(1-scale)};
   }
   // Evaluate evening and its fixed night together before pruning.
   // Only members present at the next tap can spend the stock.
   const supportsTeamHelps=lightweight&&input.profiles.some(p=>deps.skillValues.usesTeamHelps?.(p));
   const effects=new Map();
   if(lightweight)for(const p of input.profiles){
    const effect=deps.skillValues.skillValue(p.skillCode,p.selectedMainSkillLevel,
     {fieldBonusPercent:input.fieldBonus});
    if((effect?.status==='BASE_VALUE_ONLY'||p.skillCode==='Charge Strength M (Bad Dreams)'&&
     effect?.status==='PARTIAL_SIDE_EFFECT_UNMODELED')&&
     ['ENERGY_PER_ACTIVATION','ENERGY_PER_ACTIVATION_EXPECTED','EXTRA_TASTY_CHANCE_POINTS',...(optimize?['POT_CAPACITY_DELTA']:[])].includes(effect.unit))
     effects.set(p.id,{profile:p,value:effect.value,tasty:effect.unit==='EXTRA_TASTY_CHANCE_POINTS',pot:effect.unit==='POT_CAPACITY_DELTA'});
    else if(supportsTeamHelps&&deps.skillValues.usesTeamHelps(p))effects.set(p.id,{profile:p,teamHelp:true});
    else if(optimize&&p.ingredientDrawPool)effects.set(p.id,{profile:p,draw:true});
    else if(p.skillCode==='Berry Burst')effects.set(p.id,{profile:p,burst:true});
    else if(magnetValues.get(p.id)>0)effects.set(p.id,{profile:p,magnet:magnetValues.get(p.id)});
   }
   const berryUnits=new Map(input.profiles.map(p=>[p.id,p.berryEnergyPerItem||0]));
   function windowSkills(team,w,index){
    let direct=0,magnet=0;
    const pot=[],tasty=[],draws=[],teamCasts=[];
    const next=w.slot==='evening'?clock.windows[index+1]:null;
    const members=next?input.nightTeams[w.day]:team;
    if(!lightweight||(w.slot==='sleep'&&index!==0)||index>=finalEvening)
     return {direct,magnet,tasty,pot,draws,teamCasts,members};
    const teamBerryUnits=members.reduce((total,id)=>total+berryUnits.get(id),0);
    for(const id of members){
     const effect=effects.get(id);
     if(!effect)continue;
     const p=effect.profile;
     function accumulate(party,window,prior){
      const bonus=party.reduce((n,other)=>n+Number(other!==id&&byId.get(other).helpingBonus),0);
      const rate=p.ratesByTeammateBonus[bonus];
      const helps=window.hours*3600/(rate.helpSeconds*(window.slot==='sleep'?1:.45));
      return deps.skillValues.windowStock(p,rate,helps,prior);
     }
     let stock=team.includes(id)?accumulate(team,w):undefined;
     if(next)stock=accumulate(members,next,stock);
     if(!stock?.mean)continue;
     const casts=stock.mean;
     if(effect.teamHelp){
      teamCasts.push({actor:p,count:casts});
     }else if(effect.draw){
      const draw=deps.m1Lite.forecastDraw(p,stock,deps.skillValues);
      if(draw)draws.push(draw);
     }else if(effect.tasty)tasty.push([effect.value,stock,stock.cap]);
     else if(effect.pot)pot.push([effect.value,stock,stock.cap]);
     else if(effect.magnet)magnet+=casts*effect.magnet;
     else if(effect.burst)direct+=casts*(deps.skillValues.berryBurstEnergy?.(p,
      teamBerryUnits-berryUnits.get(id))||0);
     else direct+=casts*effect.value;
    }
    return {direct,magnet,tasty,pot,draws,teamCasts,members};
   }
   const start={inventory,heldDraws:[],draws:[],energy:0,magnetReference:0,meals:0,berry:0,meal:0,carry:0,discarded:0,
    lastTeam:[],slots:[],signature:'',prefCount:{},tasteOdds:new Map([[input.openingTastyExtra??0,1]]),tasty:lightweight?(input.openingTastyExtra??0):0,potOdds:new Map([[input.openingPotExtra??0,1]])};
   const lookahead=lightweight?deps.m1Lite.nextMealCredit(allowed,input.potCapacity,input.camp,clock.windows,optimize):null;
   function rank(s){
    const stock=foods.reduce((n,k)=>n+s.inventory[k]*8,0);
    return comparison(s)+stock+(s.nextMealCredit||0);
   }
   function take(states){
    if(v125&&typeof deps.diversity?.selectStates==='function'){
     const result=deps.diversity.selectStates({states,count:beamWidth,
      recipes:allowed,stockKey:'inventory',rankEnergy:rank,
      preferredCount:preferredBoost,preferredRecipes:preferred});
     return result.status==='FRONTIER_READY'?result.states:[];
    }
    states.sort((a,b)=>(preferredId.size?preferredBoost(b)-preferredBoost(a):0)||
     rank(b)-rank(a)||b.meal-a.meal||
     a.signature.localeCompare(b.signature));
    const picked=[],seen=new Set();
    for(const s of states){
     // Normal v100 de-duplicates coarse stock states. Reranking needs
     // distinct paths even if their last 5 Pokemon and stock bins match.
     const key=maxFinalists>1?s.signature:
      s.lastTeam.join('|')+'|'+s.meals+'|'+foods.filter(k=>
       s.inventory[k]>0).map(k=>k+Math.floor(s.inventory[k]/5)).join(';');
     if(seen.has(key))continue;
     seen.add(key);picked.push(s);
     if(picked.length>=beamWidth)break;
    }
    return picked;
   }
   const futureCredit=independent?deps.m1Lite.strategyMealCredit(
    allowed,input.potCapacity,input.camp,clock.windows,preferred):null;
   function search(strategy){
   let beam=[start];
   for(const [index,w] of clock.windows.entries()){
    const sleep=w.slot==='sleep';
    // Unknown historical team: explicitly EMPTY carry, never invented.
    const fixed=w.source==='PREVIOUS_WEEK_SLEEP'?
     [input.previousWeekCarryUnknown===true?[]:input.previousWeekSleepTeam]:sleep?
     [input.nightTeams[w.day]]:strategy?favorites.get(separateFinal&&index===finalEvening?'finalEvening':w.slot)[strategy]:
     favorites.get(separateFinal&&index===finalEvening?'finalEvening':w.slot);
    const skills=new Map(fixed.map(team=>[team,windowSkills(team,w,index)]));
    const productionByTeam=new Map(fixed.map(team=>[team,production(team,w)]));
    const carry=w.source==='PREVIOUS_WEEK_SLEEP';
    const supportByTeam=new Map();
    if(supportsTeamHelps&&!carry)for(const team of fixed){
     const casts=skills.get(team).teamCasts;
     if(casts.length){
      const members=skills.get(team).members.map(id=>rawById.get(id));
      supportByTeam.set(team,deps.skillValues.teamHelpPending(members,casts,null));
     }
    }
    const pot=Math.round(input.potCapacity*(w.day===6?2:1)*
     (input.camp?1.5:1));
    const expanded=[];
    for(const s of beam){
     const extra=!sleep&&s.pendingTeamHelp?deps.skillValues.settleTeamHelp(s.pendingTeamHelp,
      s.inventory,input.bagCapacity):null;
     const stock=extra?.inventory??s.inventory;
     const extraBerry=extra?.berry??0;
     const potChances=new Map();
     const chanceOf=size=>{
      if(size<=pot)return 1;
      if(!optimize)return 0;
      if(!potChances.has(size))potChances.set(size,deps.m1Lite.potProbability(s.potOdds,size,input.potCapacity,w.day===6,input.camp));
      return potChances.get(size);
     };
     const availableDraws=optimize&&!sleep?deps.m1Lite.collectDraws(s.draws,s.heldDraws,
      input.bagCapacity-Object.values(stock).reduce((a,b)=>a+b,0)):s.draws;
     const foodChances=new Map();
     const foodChance=r=>{
      if(!availableDraws.length)return Number(foods.every(k=>stock[k]+1e-8>=r.requirements[k]));
      if(!foodChances.has(r))foodChances.set(r,deps.m1Lite.mealFoodChance(stock,r.requirements,availableDraws));
      return foodChances.get(r);
     };
     const feasible=sleep?[]:allowed.filter(r=>chanceOf(r.size)>0&&foodChance(r)>0)
      .sort((a,b)=>Number(preferredId.has(b.id)&&(s.prefCount[b.type]||0)<(limits[b.type]||0))-
       Number(preferredId.has(a.id)&&(s.prefCount[a.type]||0)<(limits[a.type]||0))||
       b.baseStrength*chanceOf(b.size)*foodChance(b)-a.baseStrength*chanceOf(a.size)*foodChance(a)||a.id.localeCompare(b.id))
      .slice(0,3);
     for(const dish of [null,...feasible]){
      const chancePot=dish?chanceOf(dish.size):1;
      const chanceFood=dish?foodChance(dish):1;
      const chanceMeal=chancePot*chanceFood;
      const afterPot=dish&&optimize?deps.m1Lite.spendPot(s.potOdds,dish.size,
       input.potCapacity,w.day===6,input.camp,chancePot,chanceFood):s.potOdds;
      const after={...stock};
      if(dish)for(const k of foods)after[k]=Math.max(0,after[k]-dish.requirements[k]);
      const chance=(w.day===6?.30:.10)+s.tasty/100;
      const meal=!dish?0:lightweight?chanceMeal*(dish.baseStrength+chance*
       ((w.day===6?dish.sundaySuccess:dish.weekdaySuccess)-dish.baseStrength)):
       Math.floor(dish.baseStrength*(1+input.fieldBonus/100)+1e-9);
      let remainingTaste=s.tasteOdds;
      if(dish&&lightweight){
       remainingTaste=new Map([[0,0]]);
       for(const [points,mass] of s.tasteOdds){
        const reset=mass*chanceMeal*((w.day===6?.30:.10)+points/100);
        remainingTaste.set(0,remainingTaste.get(0)+reset);
        remainingTaste.set(points,(remainingTaste.get(points)||0)+mass-reset);
       }
      }
      for(const team of fixed){
       const got=produce(after,productionByTeam.get(team));
       const countedBerry=carry?0:got.berry+extraBerry;
       const tasteOdds=skills.get(team).tasty.reduce((odds,args)=>
        deps.m1Lite.potCast(odds,...args,70),remainingTaste);
       let tasty=0;
       for(const [points,mass] of tasteOdds)tasty+=points*mass;
       const potOdds=skills.get(team).pot.reduce((odds,args)=>
        deps.m1Lite.potCast(odds,...args),afterPot);
       const heldDraws=optimize?deps.m1Lite.mergeHeldDraws(
        sleep?s.heldDraws:[],skills.get(team).draws,team):[];
       const skillEnergy=skills.get(team).direct;
       const retainedDraws=chanceFood<1?[]:availableDraws;
       const pendingTeamHelp=sleep?s.pendingTeamHelp:supportByTeam.get(team);
       expanded.push({inventory:got.inventory,tasty,tasteOdds,potOdds,heldDraws,
        ...(pendingTeamHelp?{pendingTeamHelp}:{}),
        ...(strategy&&strategy!=='berry'?{...futureCredit[index](got.inventory,tasty,potOdds,
         heldDraws.length?deps.m1Lite.collectDraws(retainedDraws,heldDraws,
          input.bagCapacity-Object.values(got.inventory).reduce((a,b)=>a+b,0)):retainedDraws),
         }:{}),
        berryTotal:s.berry+countedBerry,skillTotal:(s.skillTotal||0)+skillEnergy+extraBerry,
        draws:retainedDraws,
        nextMealCredit:!strategy&&lookahead?lookahead[index](got.inventory,tasty,
          heldDraws.length?deps.m1Lite.collectDraws(retainedDraws,heldDraws,
           input.bagCapacity-Object.values(got.inventory).reduce((a,b)=>a+b,0)):retainedDraws):0,
        energy:s.energy+countedBerry+meal+skillEnergy,berry:s.berry+countedBerry,
        magnetReference:s.magnetReference+(collected[index]?skills.get(team).magnet:0),
        meal:s.meal+meal,carry:s.carry+(carry?got.berry:0),
        discarded:s.discarded+got.discarded+(extra?.overflow??0),meals:s.meals+Number(Boolean(dish)),
        lastTeam:team,
         prefCount:dish&&preferred[dish.type]===dish.id?
          {...s.prefCount,[dish.type]:(s.prefCount[dish.type]||0)+chanceMeal}:s.prefCount,
         signature:s.signature+(dish?.id||'-')+':'+team.join(',')+';',
        slots:[...s.slots,{day:w.day,slot:w.slot,source:w.source,
         startsAt:w.startsAt,endsAt:w.endsAt,hours:w.hours,team:[...team],
         recipeId:dish?.id||null,recipeCategory:dish?.type||null,
         mealEnergyProxy:meal,berryEnergyProxy:round3(countedBerry),
         carryBerryExcludedProxy:round3(carry?got.berry:0),
         inventoryAfter:Object.fromEntries(foods.map(k=>[k,round3(got.inventory[k])]))}]});
      }
     }
    }
    beam=strategy?deps.diversity.strategyFrontier(expanded,strategy,preferredBoost):take(expanded);
    if(!beam.length)break;
   }
   return beam;
   }
   const strategyPaths=independent?deps.diversity.strategies.map(strategy=>search(strategy).map(path=>({...path,strategy}))):[search(null)];
   const beam=[...new Map(strategyPaths.flat().map(path=>[path.signature,path])).values()];
   if(!beam.length)return blocked('EMPTY_BEAM');
   const best=[...beam].sort((a,b)=>(preferredId.size?preferredBoost(b)-preferredBoost(a):0)||comparison(b)-comparison(a)||
    a.signature.localeCompare(b.signature))[0];
   if(!best||best.slots.length!==29||
    best.slots[0].source!=='PREVIOUS_WEEK_SLEEP'||
    best.slots[28].source!=='FINAL_NIGHT_TRUNCATED'||
    best.slots.filter(x=>x.slot!=='sleep').length!==21)
    return blocked('INCOMPLETE_WEEK');
   return Object.freeze({status:'PROVISIONAL',stage:'F4_C_V100_HEALER_FIRST_REFERENCE',
    model:'BOUNDED_HEALER_CONSTRAINED_29_WINDOW_PROXY',
    startsAt:clock.startsAt,endsAt:clock.endsAt,weekStart:input.weekStart,
    slotCount:29,totalHours:168,mealOpportunities:21,sleepSlots:7,
    sleepScoreAssumed:100,daytimeHealerPolicy:policy.secondaryHealerId===null?'SINGLE_DAYTIME':'DOUBLE_MORNING_SINGLE_LATER',
    primaryHealerId:policy.primaryHealerId,secondaryHealerId:policy.secondaryHealerId,
    healthScenario:'HEALER_MAINTAINS_80_PLUS_REFERENCE',
    overnights:'EXPLICIT_MANUAL_ONLY',autoSleep:false,
    berryEnergyProxy:Math.round(best.berry),mealEnergyProxy:Math.round(best.meal),
    energyProxy:Math.round(best.energy),
    magnetReferenceProxy:round3(best.magnetReference),
    carryBerryExcludedProxy:Math.round(best.carry),
    mealsCooked:best.meals,preferredAchieved:preferredBoost(best),discardedIngredientExpectation:round3(best.discarded),
    finalExpectedInventory:Object.fromEntries(foods.map(k=>
     [k,round3(best.inventory[k])])),
    slots:best.slots,
    // Explicit only: consumers may rerank alternative full-week paths
    // with individual carry/collection/skill/cooking state. Never persist.
    ...(maxFinalists>1?{finalists:[...beam].sort((a,b)=>
      (preferredId.size?preferredBoost(b)-preferredBoost(a):0)||comparison(b)-comparison(a)||a.signature.localeCompare(b.signature))
     .slice(0,maxFinalists).map(s=>({
      energyProxy:Math.round(s.energy),
      magnetReferenceProxy:round3(s.magnetReference),
      strategy:s.strategy,
      slots:s.slots.map(w=>({day:w.day,slot:w.slot,source:w.source,
       startsAt:w.startsAt,endsAt:w.endsAt,
       team:[...w.team],recipeId:w.recipeId}))
     }))}:{}),
    candidateStrategy:v125?'V125_DIVERSE_STRATEGY_SCREEN':'LEGACY_WEIGHTED',
    candidateProof:v125?candidateProof:[],
    ...(independent?{strategyFinalists:Object.fromEntries(deps.diversity.strategies.map(
     (name,i)=>[name,strategyPaths[i].length]))}:{}),
    previousWeekCarryUnknown:input.previousWeekCarryUnknown===true,
    healthRecoveredActual:false,skillTriggersModeled:false,
    itemCollectionScheduleModeled:false,
    weeklyEnergyCertified:false,writesSavedData:false,
    privateIndividualDataInResult:false,
    assumptions:[
     '朝は主・副のヒーラー2匹、昼夜は主1匹を必須とし他のヒーラーを自由枠に入れない',
     '睡眠スコア100を前提とするが、起床時の全個体げんき100を保証しない',
     '朝昼夜はげんき80超の固定速度シナリオ。スキル発動数・回復量は計算しない',
     '夜間・前週持越しは旧F4-Bの基礎速度参考値。睡眠回復とボックス5%回復は計算しない',
     '個体所持・回収・実料理レベル・大成功・公式イベント効果は週間探索に未接続',
     '食材は連続期待値で、確定入手数ではない。既存F4-B同様、バッグ飽和は比例近似'
    ]});
  }catch(_){return blocked('INVALID_HEALER_SEARCH_INPUT');}
 }
 return Object.freeze({plan});
});
