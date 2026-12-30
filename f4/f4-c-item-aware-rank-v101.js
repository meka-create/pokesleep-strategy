/* F4-C v101: re-rank bounded v100 29-window candidates using individual
 * held items, explicit assumed collection windows and supported skill/cooking
 * expectations. PROVISIONAL, never a certified live-event weekly energy.
 * A scenario tap is NEVER reported as an observed user action.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF4CItemAwareRank=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const collection=globalThis.PokeCollection;
 const fail=reason=>Object.freeze({status:'BLOCKED',reason,
  stage:'F4_C_V101_ITEM_AWARE_RERANK',
  weeklyEnergyCertified:false,writesSavedData:false,privateIndividualDataInResult:false});
 const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const valid=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
 const sum=x=>Object.values(x).reduce((a,b)=>a+b,0);
 const R=n=>Math.round(n*1000)/1000;
 const empty=keys=>Object.fromEntries(keys.map(k=>[k,0]));
 const SLOTS=['morning','noon','evening'];
 function rank(input={},deps={}){
  try{
   if(input.collectionScenario!=='DAILY_EIGHT_COLLECTIONS'||
    input.initialHeldScenario!=='EMPTY_AT_0730'||
    input.eventSource!==null||input.eventMode!=='NEUTRAL_REFERENCE_ONLY'||
    input.skillScenario!=='CAPPED_EXPECTED_DIRECT_ONLY'||
    !['NO_CRITICAL','BASE_10_30_EXPECTATION'].includes(input.criticalScenario))
    return fail('EXPLICIT_UNVERIFIED_SCENARIO_REQUIRED');
   const {search,base,clock,policy,skillValues}=deps;
   if(typeof search?.plan!=='function'||typeof base?.normalizeProfiles!=='function'||
    typeof base?.normalizeRecipes!=='function'||typeof clock?.build!=='function'||
    typeof policy?.validate!=='function'||typeof skillValues?.skillValue!=='function')
    return fail('PINNED_DEPENDENCIES_MISSING');
   const m1=input.m1Mode==='M1_LIGHTWEIGHT_EVENT_V128';
   if(input.m1Mode!=null&&!m1)return fail('M1_MODE_INVALID');
   if(m1&&(!deps.m1Lite?.recipeEnergy||!deps.m1Lite?.expectedTastyCast||
    !deps.m1Lite?.cook||input.m1Event?.status!=='EVENT_READY'||
    input.criticalScenario!=='BASE_10_30_EXPECTATION'))
    return fail('M1_DEPENDENCIES_OR_EVENT_INVALID');
   const optimize=m1&&input.weeklyOptimization===true;
   const cookingMode=input.cookingSkillScenario==='EXPLICIT_TAP_EVENTS_V1';
   if(m1&&cookingMode)return fail('M1_EXPLICIT_CASTS_CONFLICT');
   if(input.cookingSkillScenario!=null&&!cookingMode)
    return fail('COOKING_SKILL_SCENARIO_INVALID');
   if((cookingMode||m1)&&(!deps.cookingSkills?.initial||
    !deps.cookingSkills?.cast||!deps.cookingSkills?.capacity||
    !deps.cookingSkills?.cook))return fail('COOKING_SKILL_KERNEL_MISSING');
   const width=input.beamWidth??12,n=Math.min(12,Math.max(2,Math.floor(width)));
   const candidate=search.plan({...input,maxFinalists:n},{base,clock,policy,
    diversity:deps.diversity,skillValues,m1Lite:deps.m1Lite,cookingSkills:deps.cookingSkills});
   if(candidate.status!=='PROVISIONAL'||candidate.slotCount!==29||
    !Array.isArray(candidate.finalists)||candidate.finalists.length<1||
    candidate.weeklyEnergyCertified!==false||candidate.writesSavedData!==false)
    return fail(candidate.reason||'CANDIDATE_SOURCE_INVALID');
   const timeline=clock.build(input.weekStart,input.asOf);
   if(timeline.status!=='TIMELINE_READY'||timeline.windowCount!==29)
    return fail('CLOCK_INVALID');
   const rows=input.profiles,normal=base.normalizeProfiles(rows);
   const recipes=base.normalizeRecipes(input.recipes),recipeMap=new Map(recipes.map(r=>[r.id,r]));
   const lv70ById=new Map(input.recipes.map(r=>[r.id,r]));
   if(m1&&(input.recipes.some(r=>!Number.isSafeInteger(r.strength70)||
    r.strength70<=0)||input.recipes.length!==81))
    return fail('M1_LV70_RECIPE_CATALOG_UNVERIFIED');
   const idMap=new Map(rows.map(r=>[r.id,r])),rateMap=new Map(normal.map(r=>[r.id,r]));
   const foods=base.FOOD;
   const overrides=input.displayedRecipeEnergies||{};
   if(!plain(overrides)||Object.keys(overrides).some(id=>
    !recipeMap.has(id)||!Number.isSafeInteger(overrides[id])||
    overrides[id]<1||overrides[id]>5000000))return fail('RECIPE_LEVEL_INPUT_INVALID');
   const critical=input.criticalScenario==='BASE_10_30_EXPECTATION';
   const events=new Map();
   if(cookingMode){
    if(!plain(input.initialCookingBuffs)||
     !['KEEP_CANDIDATE','GREEDY_AWARE'].includes(input.recipeChoicePolicy)||
     !Array.isArray(input.cookingSkillEvents)||
     input.cookingSkillEvents.length>63)
     return fail('COOKING_SKILL_EVENTS_INVALID');
    const start=deps.cookingSkills.initial(input.initialCookingBuffs);
    if(start.status!=='STATE_READY')
     return fail(start.reason||'INITIAL_COOKING_BUFF_INVALID');
    for(const ev of input.cookingSkillEvents){
     if(!plain(ev)||!Number.isSafeInteger(ev.atWindowIndex)||
      ev.atWindowIndex<1||ev.atWindowIndex>=29||
      !SLOTS.includes(timeline.windows[ev.atWindowIndex]?.slot)||
      typeof ev.actorId!=='string'||!Number.isSafeInteger(ev.count)||
      ev.count<1||ev.count>2)
      return fail('COOKING_SKILL_EVENTS_INVALID');
     const key=ev.atWindowIndex+':'+ev.actorId;
     if(events.has(key))return fail('DUPLICATE_COOKING_SKILL_EVENT');
     events.set(key,ev);
    }
   }
   const source=new Map();
   for(const p of rows){
    if(!Number.isSafeInteger(p.carryLimit)||p.carryLimit<1||p.carryLimit>2000||
     !Array.isArray(p.ratesByTeammateBonus)||p.ratesByTeammateBonus.length!==5||
     !['Skills','All','Berries','Ingredients',null].includes(p.skillSpecialty??null))
     return fail('INDIVIDUAL_CAPACITY_OR_SKILL_SOURCE_MISSING');
    if(p.skillCode!=null&&
     (typeof p.skillCode!=='string'||!Number.isSafeInteger(p.selectedMainSkillLevel)||
      p.selectedMainSkillLevel<1||p.selectedMainSkillLevel>8))
     return fail('SKILL_LEVEL_MISSING');
    const rates=[];
    for(const v of p.ratesByTeammateBonus){
     if(!valid(v.berryItemsPerHelp,0,100)||!valid(v.berryCountPerBerryHelp,1,20)||
      !valid(v.berryEnergyPerHelp,0,100000)||
      v.skillProbabilityPerEligibleHelp!==null&&
      !valid(v.skillProbabilityPerEligibleHelp,0,1))
      return fail('ITEM_OR_SKILL_PROBABILITY_MISSING');
     if(!v.berryItemsPerHelp&&v.berryEnergyPerHelp)
      return fail('BERRY_UNIT_MISSING');
     rates.push(v);
    }
    source.set(p.id,{carry:p.carryLimit,skill:p.skillCode,
     level:p.selectedMainSkillLevel,skillCap:['Skills','All'].includes(p.skillSpecialty)?2:1,
     rates,profile:p});
   }
   const repairRecipes=input.independentStrategySearch?recipes.filter(r=>
    input.foodMode==='all'||r.type===input.foodMode):[];
   const supportsTeamHelps=m1&&rows.some(p=>skillValues.usesTeamHelps?.(p));
   const fillers=optimize&&input.extraFoodStrength?
    deps.m1Lite.extraFoodPolicy(foods,input.extraFoodStrength):null;
   function simulate(path,recipeMode='KEEP_CANDIDATE',reserves=null){
    if(!Array.isArray(path?.slots)||path.slots.length!==29)
     return fail('PATH_MISMATCH');
    let bag=empty(foods);
    for(const [k,v] of Object.entries(input.initialInventory||{})){
     if(!foods.includes(k)||!valid(v,0,10000))return fail('BAG_INITIAL_INVALID');
     bag[k]=v;
    }
    if(sum(bag)>input.bagCapacity+1e-8)return fail('BAG_INITIAL_OVERFLOW');
    let held={};
    const log=collection.ledger(),initial={...bag};
    const protection=reserves??collection.reserves(foods,path.slots,recipeMap);
    const guard=collection.guard(foods,recipes);
    const step=collection.engine(idMap,skillValues,m1?deps.m1Lite:null,deps.cookingSkills,
     input.bagCapacity,input.extraFoodStrength,input.fieldBonus,input.magnetMean);
    let flow=null;
    let prior=[],berries=0,carry=0,skills=0,meals=0,criticalGain=0,
     sneaky=0,forfeited=0,foodOverflow=0,
     blockedCooking=0,skillUnpriced=0,skillExpected=0,fullWindows=0;
    const windows=[];
    let cooking=m1?deps.cookingSkills.initial({potExtra:0,tastyExtra:input.openingTastyExtra??0}):
     cookingMode?deps.cookingSkills.initial(input.initialCookingBuffs):null;
    if(m1&&cooking.status!=='STATE_READY')return fail('M1_TASTY_STATE_INVALID');
    let potOdds=new Map([[input.openingPotExtra??0,1]]);
    let casts=0,ingredientAdded=0,potUsed=0,ingredientMissed=0,extraHelpBerry=0;
    let bonusReference=0,magnetReference=0,magnetUnpriced=0;
    let availableDraws=[];
    const stocked=r=>foods.every(k=>bag[k]+1e-8>=r.requirements[k]);
    const foodProbability=r=>availableDraws.length?
     deps.m1Lite.mealFoodChance(bag,r.requirements,availableDraws):Number(stocked(r));

    for(let i=0;i<timeline.windows.length;i++){
     const w=timeline.windows[i],s=path.slots[i];
     if(w.day!==s?.day||w.slot!==s?.slot||w.source!==s?.source||
      w.startsAt!==s?.startsAt||w.endsAt!==s?.endsAt||
      !Array.isArray(s.team)||(i===0?s.team.length!==0:s.team.length!==5||new Set(s.team).size!==5)||
      s.team.some(id=>!source.has(id))||
      (w.slot==='sleep'&&s.recipeId!==null))
      return fail('PATH_MISMATCH');
     const tap=SLOTS.includes(w.slot);
     if(cookingMode&&tap){
      for(const ev of events.values()){
       if(ev.atWindowIndex!==i)continue;
       if(!prior.includes(ev.actorId))return fail('SKILL_ACTOR_NOT_PREVIOUS_PARTY');
       const actor=source.get(ev.actorId);
       if(!actor||!['Cooking Power-Up S','Tasty Chance S',
        'Ingredient Magnet S'].includes(actor.skill)||
        ev.count>actor.skillCap)
        return fail('SKILL_ACTOR_OR_STOCK_NOT_VERIFIED');
       const applied=deps.cookingSkills.cast(cooking,{
        skill:actor.skill,level:actor.level,count:ev.count,
        unlockedIngredientCodes:input.unlockedIngredientCodes,
        bagCapacity:input.bagCapacity
       },{skillValues,foodCodes:foods},bag);
       if(applied.status!=='APPLIED')return fail(applied.reason);
       cooking=applied.state;casts+=ev.count;
       if(applied.kind==='INGREDIENT_MEAN'){
        for(const k of foods){log.extra[k]=(log.extra[k]||0)+applied.bag[k]-bag[k];bag[k]=applied.bag[k];}
        ingredientAdded+=applied.ingredientExpectedAdded;
        ingredientMissed+=applied.ingredientUncollectedExpected;
       }
      }
     }
     const pre={...bag};
     let cooked=null,meal=0,missed=false;
     const potState=cookingMode?deps.cookingSkills.capacity(cooking,{
      basePot:input.potCapacity,sunday:w.day===6,camp:input.camp
     }):null;
     if(cookingMode&&potState.status!=='CAPACITY_READY')
      return fail(potState.reason);
     const pot=cookingMode?potState.capacity:
      Math.round(input.potCapacity*(w.day===6?2:1)*(input.camp?1.5:1));
     const dishId=reserves?s.cookedRecipeId:s.recipeId;
     let dish=dishId!==null?recipeMap.get(dishId):null;
     if(cookingMode&&recipeMode==='GREEDY_AWARE'&&tap){
      const possible=recipes.filter(r=>
       (input.foodMode==='all'||r.type===input.foodMode)&&r.size<=pot&&stocked(r));
      possible.sort((a,b)=>(overrides[b.id]??b.baseStrength)-
       (overrides[a.id]??a.baseStrength)||a.id.localeCompare(b.id));
      dish=possible[0]||null;
     }
     const potProbability=r=>deps.m1Lite.potProbability(potOdds,r.size,
      input.potCapacity,w.day===6,input.camp);
     // The proxy can promise more food than the replay actually collects.
     // Preserve planned skips, but try an affordable alternative to a failed meal.
     if(recipeMode==='REPAIR_MEAL'&&dish&&(!potProbability(dish)||!foodProbability(dish))){
      let best=0;
      dish=null;
      for(const alternative of repairRecipes){
       const chance=potProbability(alternative)*foodProbability(alternative);
       if(!chance)continue;
       const outcome=deps.m1Lite.cook(cooking,lv70ById.get(alternative.id),
        input.fieldBonus,input.m1Event.dish,w.day,deps.cookingSkills);
       const energy=potOdds.link&&potProbability(alternative)<1?
         deps.m1Lite.conditionalMeal(potOdds,alternative.size,input.potCapacity,w.day,input.camp,foodProbability(alternative),
          t=>deps.m1Lite.cook(t,lv70ById.get(alternative.id),input.fieldBonus,input.m1Event.dish,w.day,deps.cookingSkills)).meal:
         outcome.energyExpected*chance;
       if(energy>best){best=energy;dish=alternative;}
      }
     }
     let potChance=1,foodChance=1;
     if(optimize&&dish){
      potChance=potProbability(dish);
      if(potChance<=0){dish=null;missed=true;}
     }
     if(dish){
      if(!recipeMap.has(dish.id))return fail('UNKNOWN_RECIPE');
      if(!optimize&&dish.size>pot)return fail('RECIPE_POT_LIMIT');
      foodChance=foodProbability(dish);
      if(foodChance>0){
       // Reserve ordinary ingredients and draw opportunities once on this path.
       // A failed cook may leave more food than this conservative projection.
       if(availableDraws.length&&foods.some(k=>bag[k]+1e-8<dish.requirements[k]))availableDraws=[];
       const extraEnergy=reserves&&potChance===1&&foodChance===1?fillers.consume(bag,
        reserves[i],dish,potOdds,input.potCapacity,w.day===6,input.camp):0;
       for(const k of foods)bag[k]=Math.max(0,bag[k]-dish.requirements[k]);
       const levelEnergy=Object.hasOwn(overrides,dish.id)?
        overrides[dish.id]:dish.baseStrength;
       const baseEnergy=Math.floor(levelEnergy*(1+input.fieldBonus/100)+1e-9);
       const successEnergy=Math.floor(levelEnergy*(1+input.fieldBonus/100)*
        (w.day===6?3:2)+1e-9);
       let extra;
       if(m1){
        const outcome=deps.m1Lite.cook(cooking,lv70ById.get(dish.id),
         input.fieldBonus,input.m1Event.dish,w.day,deps.cookingSkills,extraEnergy);
        if(outcome.status!=='COOKED')return fail(outcome.reason||'M1_RECIPE_MODEL_INVALID');
        const chanceMeal=potChance*foodChance;
        cooking=optimize?deps.m1Lite.mixTasty(cooking,outcome.state,chanceMeal):outcome.state;
        meal=outcome.energyExpected*chanceMeal;
        extra=outcome.criticalIncrementExpected*chanceMeal;
        if(potOdds.link&&potChance<1){
         const v=deps.m1Lite.conditionalMeal(potOdds,dish.size,input.potCapacity,w.day,input.camp,foodChance,
          t=>deps.m1Lite.cook(t,lv70ById.get(dish.id),input.fieldBonus,input.m1Event.dish,w.day,deps.cookingSkills,extraEnergy));
         cooking=v.tasty;meal=v.meal;extra=v.extra;
        }
        if(optimize)potOdds=deps.m1Lite.spendPot(potOdds,dish.size,input.potCapacity,w.day===6,input.camp,potChance,foodChance);
       }else if(cookingMode){
        const outcome=deps.cookingSkills.cook(cooking,{
         baseEnergy,successEnergy,day:w.day,useCritical:critical
        });
        if(outcome.status!=='COOKED')return fail(outcome.reason);
        meal=outcome.energyExpected;extra=outcome.criticalIncrementExpected;
        cooking=outcome.state;potUsed+=outcome.consumedPotBonus;
       }else{
        extra=critical?(successEnergy-baseEnergy)*(w.day===6?.30:.10):0;
        meal=baseEnergy+extra;
       }
       criticalGain+=extra;cooked=dish.id;
      }else missed=true;
     }
     blockedCooking+=Number(missed);
     meals+=meal;
     collection.add(log.eaten,pre);
     collection.add(log.eaten,bag,-1);
     const reserve=protection?.[i]??guard;
     collection.post(bag,held,prior,input.bagCapacity,reserve,input.extraFoodStrength,log);
     const planned=path.slots[i+1];
     const next=recipeMap.get(reserves?planned?.cookedRecipeId:planned?.recipeId);
     const feasible=odds=>next&&(optimize?deps.m1Lite.potProbability(odds,next.size,input.potCapacity,
      timeline.windows[i+1].day===6,input.camp)>0:next.size<=pot)?next:null;
     const z=step(s.team,w,0,bag,held,cooking,potOdds,availableDraws,reserve,log,feasible,flow,true);
     flow=z.flow;
     bag=z.stock;held=z.held;cooking=z.tasty;potOdds=z.potOdds;availableDraws=z.draws;
     berries+=z.berry;skills+=z.skillEnergy;magnetReference+=z.magnetReference;bonusReference+=z.bonusReference;
     magnetUnpriced+=z.magnetUnpriced;
     const windowSneaky=z.detail.taps.reduce((n,t)=>n+t[2],0);
     sneaky+=windowSneaky;skillExpected=log.casts;
     extraHelpBerry+=z.detail.taps.reduce((n,t)=>n+t[4],0);
     if(windowSneaky>0)fullWindows++

     windows.push({day:w.day,slot:w.slot,source:w.source,
      startsAt:w.startsAt,endsAt:w.endsAt,
      team:[...s.team],recipeId:recipeMode==='REPAIR_MEAL'?cooked:s.recipeId,
      ...(optimize&&cooked&&dish.size>pot?{potChance}:{}),
      cookedRecipeId:cooked,recipeSkippedForStock:reserves?s.recipeSkippedForStock:missed,
      ...(m1&&cooked?{foodChance}:{}),
      ...(cookingMode?{recommendedRecipeId:cooked,
       potCapacityAtMeal:pot,unconsumedPotBonus:cooking.potExtra}:{}),
      energyForecast:{version:1,from:w.startsAt,before:{berry:0,meal:0,skill:0},...z.detail,
       instant:{berry:0,meal,skill:0},spread:{berry:z.berry,meal:0,skill:z.skillEnergy}},
      mealEnergyExpected:R(meal),sneakyBerryEnergy:R(windowSneaky),
      helpsExpected:R(z.helps),bagAfter:R(sum(bag)),
      overflowItemExpectation:R(sum(log.loss)-forfeited)});
     forfeited=sum(log.loss);prior=[...s.team];
    }
    collection.balance(log,initial,bag,held);
    foodOverflow=log.overflow;skillUnpriced=log.unpriced;
    berries-=sneaky;
    return {status:'PROVISIONAL',weekStart:input.weekStart,
     startsAt:timeline.startsAt,endsAt:timeline.endsAt,
     slotCount:29,slots:windows,mealsExpected:R(meals),
     berryEnergyExpected:R(berries+sneaky),
     directSkillEnergyExpected:R(skills),
     criticalEnergyExpected:R(criticalGain),
     energyExpected:R(meals+berries+sneaky+skills),
     bonusReference:R(bonusReference),ingredientMagnetReferenceExpected:R(magnetReference),
     ingredientMagnetUnpricedExpected:R(magnetUnpriced),
     carryBerryExcludedExpected:R(carry),
     sneakyBerryEnergyExpected:R(sneaky),
     skillActivationsExpected:R(skillExpected),
     otherSkillsNotPricedExpected:R(skillUnpriced),
     ...(supportsTeamHelps?{teamHelpBerryExpected:R(extraHelpBerry)}:{}),
     skippedRecipesDueToStock:reserves?path.skippedRecipesDueToStock:blockedCooking,
     individualCarryOverflowWindows:fullWindows,
     forfeitedHeldItemsExpected:R(forfeited),
     ingredientBagOverflowExpected:R(foodOverflow),
     endingBagExpected:R(sum(bag)),
      ...(cookingMode?{
       explicitCookingSkillCasts:casts,
       addedIngredientMeanExpected:R(ingredientAdded),
       ingredientSkillCapacityLossExpected:R(ingredientMissed),
       potBonusesConsumedTotal:potUsed,
       endingPotBonus:cooking.potExtra,
       endingTastyChanceExpected:R(cooking.tastyDistribution.reduce(
        (a,b,i)=>a+b*i,0)),
       recipeChoicePolicy:recipeMode
      }:{}),
     weeklyEnergyCertified:false,writesSavedData:false,
     privateIndividualDataInResult:false};
   }
   // Rebuild reservations from what was cooked, including repairs and skips.
   function replayFixed(path){
    return simulate(path,'KEEP_CANDIDATE',collection.reserves(foods,path.slots,recipeMap));
   }
   const evaluated=[];
   let firstFailure;
   let withoutExtras=null;
    const preferred=input.preferredRecipes??{},limits=input.preferredMealCounts??{};
    const comparison=collection.resultComparison;
    const compare=(a,b)=>(Object.keys(preferred).length?b.preferredAchieved-a.preferredAchieved:0)||
     comparison(b)-comparison(a)||a.skippedRecipesDueToStock-b.skippedRecipesDueToStock||
     a.candidateIndex-b.candidateIndex;
    const preferredCount=rows=>Object.keys(preferred).reduce((sum,cat)=>
     sum+Math.min(limits[cat]||0,rows.reduce((count,w)=>count+
      (w.cookedRecipeId===preferred[cat]?(w.foodChance??1)*(w.potChance??1):0),0)),0);
   function modesFor(i){
    return cookingMode&&input.recipeChoicePolicy==='GREEDY_AWARE'?
     ['KEEP_CANDIDATE','GREEDY_AWARE']:input.independentStrategySearch&&
      ['cooking','balanced'].includes(candidate.finalists[i].strategy)?
      ['KEEP_CANDIDATE','REPAIR_MEAL']:['KEEP_CANDIDATE'];
   }
   for(let i=0;i<candidate.finalists.length;i++){
    for(const mode of modesFor(i)){
     const original=simulate(candidate.finalists[i],mode);
     if(original.status!=='PROVISIONAL'){
      firstFailure??=original;
      continue;
     }
     const baseline={bonusReference:original.bonusReference,energyExpected:original.energyExpected,ingredientMagnetReferenceExpected:original.ingredientMagnetReferenceExpected,preferredAchieved:preferredCount(original.slots),
      skippedRecipesDueToStock:original.skippedRecipesDueToStock,candidateIndex:i};
     let result=original;
     if(fillers){
      const replay=replayFixed(original);
      if(replay.status==='PROVISIONAL'&&comparison(replay)>comparison(original)&&
       original.slots.every((w,j)=>deps.m1Lite.keepsMeal(w,replay.slots[j],'cookedRecipeId')))result=replay;
      if(!withoutExtras||compare(baseline,withoutExtras)<0)
       withoutExtras={...baseline,repricedEnergy:result.energyExpected};
     }
     evaluated.push({candidateIndex:i,searchStrategy:candidate.finalists[i].strategy,...result,
      preferredAchieved:result===original?baseline.preferredAchieved:preferredCount(result.slots)});
    }
   }
   if(!evaluated.length)return fail(firstFailure?.reason||'NO_FEASIBLE_CANDIDATE');
   evaluated.sort(compare);
   let winner=evaluated[0];
   // Fixed replay uses the cooked schedule, including skipped and repaired
   // meals. The caller retains one simulator per proposal, never in storage.
   if(fillers&&deps.bindReplay)deps.bindReplay(slots=>{
    const result=replayFixed({slots});
    if(result.status!=='PROVISIONAL')throw Error(result.reason);
    return result;
   });
   collection.seal(winner.slots);return Object.freeze({...winner,
    ...(withoutExtras?{withoutExtras}:{}),
    status:'PROVISIONAL',
    stage:m1?'F4_C_M1_LIGHTWEIGHT_V128':cookingMode?'F4_C_V102_COOKING_STATE_REFERENCE':
     'F4_C_V101_ITEM_AWARE_RERANK',
    model:m1?'LV70_EVENT_TASTY_BOUNDED_DISTRIBUTION_REFERENCE':
      cookingMode?'EXPLICIT_COOKING_SKILL_29_WINDOW_REFERENCE':
     'BOUNDED_ASSUMED_COLLECTION_STATE_REFERENCE',
    ...(candidate.strategyFinalists?{strategyFinalists:candidate.strategyFinalists}:{}),
    evaluatedCandidates:evaluated.length,chosenCandidateIndex:winner.candidateIndex,
    collectionScenario:input.collectionScenario,
    sleepScoreAssumed:100,
    daytimeHealerPolicy:input.secondaryHealerId===null?'SINGLE_DAYTIME':'DOUBLE_MORNING_SINGLE_LATER',
    sourceWeekCertified:false,
    directSkillExpectationPriced:true,
    unsupportedSkillEffectsPriced:false,
    ...(cookingMode?{cookingSkillScenario:input.cookingSkillScenario,
     explicitCookingSkillCastsAreObserved:false,
     greedyRecipeChoiceIsGlobalOptimum:false,
     stochasticFoodDrawsExact:false}:{}),
    previousWeekCarryUnknown:true,
    healthRecoveredActual:false,
    exactDiscreteProbabilityModeled:false,
    cookingBaseCriticalChanceUnverified:true,
    recipeEnergyMode:m1?'ALL_RECIPES_LV70_FIXED_EVENT_AWARE':
     Object.keys(overrides).length?'MIXED_EXPLICIT_DISPLAY_ENERGY':'BASE_LEVEL_ONLY',
    ...(m1?{m1EventMode:input.m1Event.official?'VERIFIED_EVENT':'NEUTRAL',
     m1EventDishMultiplier:input.m1Event.dish,
     tastyChanceExpectedIncluded:true}:{}),
    assumptions:[
     '毎日8回の回収は比較用シナリオ。ユーザーの観測済み行動ではない',
     '00:00も全員回収後に睡眠編成へ交代し、離脱時に残った食材は失う',
     '所持上限到達以降をきのみのおてつだいにし、食材生成・スキル抽選は行わない',
     '食材・きのみ・スキル抽選は連続期待値の比例近似で、個数の離散性は未検証',
     'スキルストックは1または2回上限の保守的期待値。発動保証ではない',
     m1?
      '料理チャンスは回収ごとに1/2ストック上限と実Lv別発動期待数で近似。大成功後のリセットはv102の確率分布を適用':cookingMode?
      '明示した発動の鍋・料理チャンス・食材ゲットのみ参照計算。実発動は保証しない':
      '全体回復・料理チャンス・鍋拡張・食材ゲットなどの効果量はエナジーへ換算しない',
     m1?'Lv70固定の既存81レシピを使用。イベント料理倍率は該当成分に一度だけ適用':
      'レシピ表示エナジーを未指定の場合は基礎エナジー。大成功率は検証Wikiの仮説値',
     ...(supportsTeamHelps?['追加おてつだいのきのみ・食材は発動側の編成で回収し、追加発動は計上しない']:[]),
     m1?'確認済みイベント補正のみ。未評価間接スキルと実げんき時系列は未接続':
      '公式イベントやEX補正・20/81新食材カタログは未接続。週間エナジーは未認証'
    ]});
  }catch(_){return fail('INVALID_ITEM_AWARE_INPUT');}
 }
 return Object.freeze({rank});
});
