/* F4/F5 v125: strategy-diverse, read-only candidate generation.
 * This is a SCREEN, not a weekly-energy evaluator. It preserves high-berry,
 * high-food, direct-energy skill, cooking-support skill and each recipe's
 * ingredient-complementing teams before the existing 29-window simulation.
 * Scores are only selection heuristics; NEVER report them as weekly energy.
 * Private rows, nicknames and save data never leave the caller.
 */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF4CStrategyDiversityV125=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const collection=globalThis.PokeCollection;
 // Stable partial selection using exactly the full ordering of the screen.
 function bestEntries(entries,key,limit,eligible){
  const best=[];
  for(const x of entries){
   if(!eligible(x.measure,x))continue;
   const score=key(x.measure);
   let i=best.length;
   while(i){
    const y=best[i-1];
    if((score-y.score||x.measure.hybrid-y.measure.hybrid||y.key.localeCompare(x.key))<=0)break;
    i--;
   }
   if(i<limit){
    best.splice(i,0,{...x,score});
    if(best.length>limit)best.pop();
   }
  }
  return best;
 }
 const DAY=new Set(['morning','noon','evening']);
 // Only skills with a verified level-dependent effect may reserve a skill lane.
 // Fixed-energy health recovery / context-unknown effects do not get a bonus.
 const SUPPORT_CAP=Object.freeze({
  'Cooking Power-Up S (Minus)':7,'Skillful Help S':7,
  'Ingredient Draw S (Super Luck)':7,'Ingredient Draw S (Hyper Cutter)':7,
  'Cooking Power-Up S':7,'Tasty Chance S':6,
  'Ingredient Draw S':7,'Extra Helpful S':7,'Berry Burst':6
 });
 const SUPPORT_UNIT=Object.freeze({
  'Cooking Power-Up S (Minus)':'POT_CAPACITY_DELTA','Skillful Help S':'EXTRA_HELPS',
  'Ingredient Draw S (Super Luck)':'INGREDIENT_ITEMS','Ingredient Draw S (Hyper Cutter)':'INGREDIENT_ITEMS',
  'Cooking Power-Up S':'POT_CAPACITY_DELTA',
  'Tasty Chance S':'EXTRA_TASTY_CHANCE_POINTS',
  'Ingredient Draw S':'INGREDIENT_ITEMS',
  'Extra Helpful S':'EXTRA_HELPS','Berry Burst':'BERRIES'
 });
 const DIRECT=new Set(['Berry Zone (Psystrike)','Dream Shard Magnet S (Aura Sphere)','Charge Strength S','Charge Strength M','Charge Strength S (Random)','Charge Strength M (Bad Dreams)']);
 const fail=reason=>Object.freeze({status:'BLOCKED',reason,
  weeklyEnergyCertified:false,writesSavedData:false});
 const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const unique=xs=>[...new Set(xs)];
 const sum=x=>Object.values(x).reduce((n,v)=>n+v,0);
 function selectTeams({policy,slot,profiles,rawProfiles,recipes,foods,
   inventory={},count=12,skillValues,potCapacity=5000,camp=false,
   preferredRecipes={},fieldBonus=0,expandedPot=false,drawModel,bagCapacity=5000,
   collectible=true,independent=false,openingTasty=0,openingPot=0,magnetMean=null}={}){
  try{
   if(policy?.status!=='POLICY_READY'||!DAY.has(slot)||
    !Array.isArray(profiles)||!Array.isArray(rawProfiles)||!Array.isArray(recipes)||
    !Array.isArray(foods)||!foods.length||new Set(foods).size!==foods.length||
    !Number.isSafeInteger(count)||count<4||count>24||
    !Number.isSafeInteger(potCapacity)||potCapacity<7||
    !Array.isArray(policy.fillerIds)||policy.fillerIds.length<4)
    return fail('V125_DIVERSITY_SOURCE_MISSING');
   const levelWeightCache=new Map();
   function supportWeight(skill,level){
    if(drawModel&&skill==='Ingredient Draw S')return 0;
    if(!Object.hasOwn(SUPPORT_CAP,skill)||!Number.isSafeInteger(level))return 0;
    const key=skill+'|'+level;
    if(levelWeightCache.has(key))return levelWeightCache.get(key);
    const proc=skillValues?.skillValue?.(skill,level);
    const max=skillValues?.skillValue?.(skill,SUPPORT_CAP[skill]);
    const good=v=>['BASE_VALUE_ONLY','PARTIAL_SIDE_EFFECT_UNMODELED'].includes(v?.status)&&
     v.unit===SUPPORT_UNIT[skill]&&finite(v.value)&&v.value>0;
    const weight=good(proc)&&good(max)?Math.min(1,proc.value/max.value):0;
    levelWeightCache.set(key,weight);return weight;
   }
   const all=new Map(profiles.map(p=>[p.id,p]));
   const raw=new Map(rawProfiles.map(p=>[p.id,p]));
   const fill=slot==='morning'?policy.fillerIds.filter(id=>id!==policy.secondaryHealerId):policy.fillerIds,dual=policy.secondaryHealerId!==null;
   const morningPair=slot==='morning'&&dual,need=morningPair?3:4;
   if(fill.some(id=>!all.has(id)||!raw.has(id))||
    !all.has(policy.primaryHealerId)||dual&&!all.has(policy.secondaryHealerId))
    return fail('V125_DIVERSITY_INDIVIDUAL_MISMATCH');
   const healers=morningPair?
    [policy.secondaryHealerId,policy.primaryHealerId]:[policy.primaryHealerId];
   const rawRecipes=recipes.filter(r=>r&&
    typeof r.id==='string'&&finite(r.baseStrength)&&
    r.requirements&&Object.keys(r.requirements).length&&
    Object.entries(r.requirements).every(([k,v])=>foods.includes(k)&&finite(v))&&
    Object.values(r.requirements).some(v=>v>0)&&
    finite(r.size)&&r.size<=(expandedPot?potCapacity*2+200:potCapacity)*(camp?1.5:1))
    .sort((a,b)=>b.baseStrength-a.baseStrength||a.id.localeCompare(b.id))
    .map(r=>({...r,requirements:Object.fromEntries(
     Object.entries(r.requirements).filter(([,v])=>v>0))}));
   const preferred=new Set(Object.values(preferredRecipes||{}));
   const targets=[...rawRecipes.filter(r=>preferred.has(r.id)),...rawRecipes]
    .filter((r,i,all)=>all.findIndex(a=>a.id===r.id)===i).slice(0,6);
   // Single-member value is for CANDIDATE POOL only. It never limits later
   // team synergy by assigning an ingredient to a Pokemon "specialty".
   const directValues=new Map(rawProfiles.filter(p=>DIRECT.has(p.skillCode)).map(p=>{
    const effect=skillValues?.skillValue?.(p.skillCode,p.selectedMainSkillLevel,
     {fieldBonusPercent:fieldBonus});
    const verified=(effect?.status==='BASE_VALUE_ONLY'||p.skillCode==='Charge Strength M (Bad Dreams)'&&effect?.status==='PARTIAL_SIDE_EFFECT_UNMODELED')&&finite(effect.value)&&
     ['ENERGY_PER_ACTIVATION','ENERGY_PER_ACTIVATION_EXPECTED'].includes(effect.unit);
    return [p.id,verified?effect.value:0];
   }));
   const allies=new Set([...fill,...healers]);
   const strongestAllyBerries=rawProfiles.filter(p=>allies.has(p.id))
    .sort((a,b)=>(b.berryEnergyPerItem||0)-(a.berryEnergyPerItem||0)).slice(0,5);
   function drawFor(own,rate,hourly,team){
    if(!collectible||!drawModel||!own?.ingredientDrawPool)return null;
    const stock=screenStock(own,rate,hourly);
    const batches=stock?.parts.map(t=>drawModel.forecastDraw(own,t,skillValues,team)).filter(Boolean);
    return batches?.length?{...batches[0],batches,mean:batches.reduce((n,t)=>n+t.mean,0)}:null;
   }
   const dayHours=slot==='morning'?4.5:6;
   const magnetValues=new Map(rawProfiles.map(p=>[p.id,
    skillValues?.ingredientMagnetReference?.(p,1,magnetMean)??0]));
   // At most five bonus rates per profile, scoped to this screen.
   const windows=new Map();
   function screenStock(own,rate,hourly){
    if(!collectible||rate?.skillProbabilityPerEligibleHelp==null)return null;
    let rates=windows.get(own);
    if(!rates)windows.set(own,rates=new Map());
    if(!rates.has(rate))rates.set(rate,collection.screen(skillValues,own,rate,slot));
    return rates.get(rate);
   }
   const single=id=>{
    const p=all.get(id),r=p.rates?.[0];
    if(!r||!finite(r.helpSeconds)||r.helpSeconds<=0)throw Error('INVALID_RATE');
    const hourly=3600/r.helpSeconds;
    const food=Object.fromEntries(foods.map(k=>[k,(r.ingredientCountsPerHelp[k]||0)*hourly]));
    const own=raw.get(id),stock=screenStock(own,own?.ratesByTeammateBonus?.[0],hourly);
    const castsHourly=(stock?.mean??0)*.45/dayHours;
    const skill=own?.skillCode;
    const allyBerries=strongestAllyBerries.filter(p=>p.id!==id).slice(0,4)
     .reduce((total,p)=>total+(p.berryEnergyPerItem||0),0);
    const burst=skillValues?.berryBurstEnergy?.(own,allyBerries)||0;
    const direct=castsHourly*((directValues.get(id)||0)+burst);
    const support=castsHourly*supportWeight(skill,own?.selectedMainSkillLevel);
    return {id,berry:(r.berryEnergyPerHelp||0)*hourly,
     food,draw:drawFor(own,own?.ratesByTeammateBonus?.[0],hourly),amount:sum(food),direct,
     magnet:castsHourly*(magnetValues.get(id)||0),support,pot:(skill==='Cooking Power-Up S'||skill==='Cooking Power-Up S (Minus)')?support:0,tasty:skill==='Tasty Chance S'?support:0};
   };
   const helpers=collectible?fill.filter(id=>skillValues?.usesTeamHelps?.(raw.get(id))):[];
   // First occurrence per type/species, in the same order as the full scan.
   const peers=new Map();
   if(helpers.length)for(const id of fill){
    const p=raw.get(id);
    if(!peers.has(p.pokemonType))peers.set(p.pokemonType,new Map());
    const group=peers.get(p.pokemonType);
    if(!group.has(p.speciesId))group.set(p.speciesId,p);
   }
   const helpRank=new Map(helpers.map(id=>{
    const actor=raw.get(id),r=actor.ratesByTeammateBonus[0];
    const distinct=[actor];
    for(const p of peers.get(actor.pokemonType).values()){
     if(p.speciesId!==actor.speciesId)distinct.push(p);
     if(distinct.length===5)break;
    }
    return [id,collection.screen(skillValues,actor,r,slot).mean*
     skillValues.teamHelpQuantity(actor,actor.skillCode==='Helper Boost'?distinct:[actor])];
   }));
   const supportActors=helpers.sort((a,b)=>helpRank.get(b)-helpRank.get(a)||a.localeCompare(b)).slice(0,3);
   const singles=fill.map(single),byId=new Map(singles.map(x=>[x.id,x]));
   const hasDraws=singles.some(x=>x.draw);
   const order=(key)=>singles.slice().sort((a,b)=>key(b)-key(a)||
    a.id.localeCompare(b.id)).map(x=>x.id);
   const berry=order(x=>x.berry),ingredients=order(x=>x.amount),
    direct=order(x=>x.direct+x.magnet),support=order(x=>x.support);
   const byFood=new Map(foods.map(k=>[k,order(x=>x.food[k]||0)]));
   const holders=order(x=>x.berry+x.direct+x.magnet+100*x.amount).filter(id=>all.get(id).helpingBonus);
   const mandatory=policy.soloBonusCounts?holders.slice(0,Math.min(...policy.soloBonusCounts)):[];
   const pools=[];
   const tastyUsers=order(x=>x.tasty).filter(id=>byId.get(id).tasty>0);
   const supportPool=order(x=>x.support).slice(0,3);
   const addPool=(ids)=>{
    const p=unique([...mandatory,...ids]).filter(id=>byId.has(id)).slice(0,12);
    if(p.length>=need&& !pools.some(x=>x.join('|')===p.join('|')))pools.push(p);
   };
   // Seed the existing bounded pool with a grant source and a linked pair.
   // Their actual values are recomputed only against complete legal teams.
   const linked=direct.filter(id=>raw.get(id).skillCode==='Ingredient Magnet S (Plus)');
   const grant=order(x=>x.support).find(id=>skillValues?.trials?.(raw.get(id)));
   if(grant||linked.length){
    const partner=direct.find(id=>id!==linked[0]&&
     ['Ingredient Magnet S (Plus)','Cooking Power-Up S (Minus)'].includes(raw.get(id).skillCode));
    addPool([grant,linked[0],partner,...direct.slice(0,4),...berry,...fill]);
   }
   const foundation=unique([...berry.slice(0,4),...ingredients.slice(0,4),
    ...direct.slice(0,2),...order(x=>x.tasty).filter(id=>byId.get(id).tasty>0).slice(0,1),...support.slice(0,2)]);
   addPool([...foundation,...fill]);
   const potUsers=expandedPot?order(x=>x.pot).filter(id=>byId.get(id).pot>0):[];
   if(potUsers.length)addPool([...potUsers.slice(0,2),...foundation,...fill]);
   if(independent){
    addPool([...berry.slice(0,8),...fill]);
    addPool([...direct.slice(0,6),...supportPool,...berry,...fill]);
   }
   // A holder below the individual cutoffs can still improve all four allies.
   if(holders.length)addPool([...holders.slice(0,need),...foundation,...fill]);
   for(const id of supportActors){
    const actor=raw.get(id);
    // Reserve a pool where a support actor can meet viable allies of its
    // type as well as strong producers of other types.
    const sameType=actor.skillCode==='Helper Boost'?order(x=>x.berry+x.direct+x.magnet+180*x.amount)
     .filter(other=>other!==id&&raw.get(other).pokemonType===actor.pokemonType&&
      !raw.get(other).specialTeamMember)
     .filter((other,i,list)=>list.findIndex(x=>raw.get(x).speciesId===raw.get(other).speciesId)===i)
     .slice(0,4):[];
    addPool([id,...sameType,...berry.slice(0,4),...ingredients.slice(0,4),...direct,...fill]);
   }
   for(const recipe of targets){
    const req=Object.keys(recipe.requirements).sort((a,b)=>
     recipe.requirements[b]-recipe.requirements[a]||a.localeCompare(b));
    const drawProducers=hasDraws?req.filter(k=>(inventory[k]||0)<recipe.requirements[k]).flatMap(k=>
     order(x=>x.food[k]*6+(x.draw?.pool.includes(k)?x.draw.amount*x.draw.mean*(x.draw.probability??1/x.draw.pool.length)*(1+(x.draw.double||0)):0))
      .slice(0,2).filter(id=>byId.get(id).draw?.pool.includes(k))):[];
    const producers=req.flatMap(k=>byFood.get(k).slice(0,2));
    if(independent)addPool([...tastyUsers.slice(0,3),...potUsers.slice(0,1),
     ...drawProducers.slice(0,1),...producers.slice(0,5),...berry.slice(0,2),...fill]);
    if(supportActors.length)addPool([...supportActors.slice(0,2),...producers.slice(0,7),...berry,...fill]);
    addPool([...drawProducers,...producers,...berry.slice(0,3),...direct.slice(0,2),
     ...support.slice(0,2),...ingredients.slice(0,2),...fill]);
   }
   // Two seeds at most, each exactly the required size (not two more
   // 12-member combinations). The usual policy and duplicate checks apply.
   const protect=independent&&singles.some(x=>x.magnet>0);
   if(protect){
    for(const score of [x=>x.berry+x.direct+100*x.amount,x=>x.berry+x.direct])
     addPool(unique([...mandatory,...order(score)]).slice(0,need));
   }
   const seen=new Map();
   const required=targets.map(r=>Object.entries(r.requirements).filter(([,v])=>v>0));
   const sparse=new Map()
   const zeroFood=Object.fromEntries(foods.map(k=>[k,0]))
   // Start each limit from the event-adjusted pot, before camp rounding.
   const basePot=independent?drawModel.potLimit(potCapacity,false,camp):0;
   const sundayPot=independent?drawModel.potLimit(potCapacity,true,camp):0;
   const openingCapacity=independent?drawModel.potLimit(potCapacity,false,camp,openingPot):0;
   // Local to ONE slot, policy, inventory, event and recipe screen. After ID
   // legality checks, this numeric proxy depends only on ordered abilities.
   // Never reuse teams, stock, draws or paths. Keep each copy in the ranking.
   const classes=new Map(),codes=new Map(),measures=new Map(),fixed=new Map();
   function code(id){
    if(!codes.has(id)){
     const signature=JSON.stringify([{...raw.get(id),id:null},{...all.get(id),id:null}]);
     if(!classes.has(signature))classes.set(signature,classes.size);
     codes.set(id,classes.get(signature));
    }
    return codes.get(id);
   }
   function metrics(team){
    const key=team.map(code).join(',');
    if(measures.has(key))return measures.get(key);
    const value=measureTeam(team);
    measures.set(key,value);
    return value;
   }
   function measureTeam(team){
    let berry=0,direct=0,magnet=0,support=0,tasty=0,pot=0,tastyCount=0,tastyPoints=0,potOdds=null,food={...zeroFood};
    const draws=[],teamCasts=[],sources=[],members=team.map(id=>raw.get(id));
    const hb=team.reduce((s,k)=>all.get(k).helpingBonus?s+1:s,0);const berryUnits=team.reduce((total,id)=>total+(raw.get(id)?.berryEnergyPerItem||0),0);
    for(const id of team){
     const p=all.get(id),own=raw.get(id);
     const bonus=hb-Number(!!p.helpingBonus);
     const rate=p.rates?.[bonus];
     if(!rate||!finite(rate.helpSeconds)||rate.helpSeconds<=0)
      throw Error('MISSING_TEAM_RATE');
     const hourly=3600/rate.helpSeconds;
     berry+=hourly*rate.berryEnergyPerHelp;
     {
       let keys=sparse.get(rate)
       if(!keys)sparse.set(rate,keys=foods.filter(k=>rate.ingredientCountsPerHelp[k]))
       for(const k of keys)food[k]+=hourly*rate.ingredientCountsPerHelp[k]
     }
     const baseRate=own?.ratesByTeammateBonus?.[bonus];
     const stock=screenStock(own,baseRate,hourly);
     const castsHourly=(stock?.mean??0)*.45/dayHours;
     magnet+=castsHourly*(magnetValues.get(id)||0);
     const draw=drawFor(own,baseRate,hourly,members);
     if(draw)draws.push(...draw.batches);
     if(stock){
      const skill=own.skillCode;
      const k=skillValues?.trials?.(own);
      if(k)sources.push({k,parts:stock.parts});
      if(helpers.length&&skillValues.usesTeamHelps(own))
       teamCasts.push({actor:own,parts:stock.parts});
      const burst=skillValues?.isBurst?.(own)?skillValues.berryBurstEnergy(own,
       berryUnits-(own.berryEnergyPerItem||0),members):0;
      direct+=castsHourly*((directValues.get(id)||0)+burst);
      const weight=castsHourly*supportWeight(skill,own.selectedMainSkillLevel);
      support+=weight;
      if(skill==='Tasty Chance S')tasty+=weight;
      if((skill==='Cooking Power-Up S'||skill==='Cooking Power-Up S (Minus)'))pot+=weight;
      if(independent&&(skill==='Tasty Chance S'||(skill==='Cooking Power-Up S'||skill==='Cooking Power-Up S (Minus)'))){
       const effect=skillValues.skillValue(skill,own.selectedMainSkillLevel);
       if(effect.status==='BASE_VALUE_ONLY'&&effect.value>0){
        if(skill==='Tasty Chance S'&&stock.mean>0){tastyCount++;tastyPoints+=stock.mean*effect.value;}
        if((skill==='Cooking Power-Up S'||skill==='Cooking Power-Up S (Minus)'))potOdds=stock.parts.reduce((o,t)=>drawModel.potCast(o,effect.value,t,t.cap),potOdds??new Map([[0,1]]));
       }
      }
     }
    }
    if(sources.length)for(let j=0;j<sources[0].parts.length;j++)
     direct+=skillValues.bonusReference(members,sources.map(x=>({k:x.k,mass:x.parts[j].mass})),
      fieldBonus,magnetMean,teamCasts.map(x=>({actor:x.actor,count:x.parts[j].mean})),fixed)*.45/dayHours;
    const extra=teamCasts.length?{berry:0,food:{}}:null;
    if(extra)for(let j=0;j<teamCasts[0].parts.length;j++){
     const part=skillValues.teamHelpYield(members,
      teamCasts.map(({actor,parts})=>({actor,count:parts[j].mean})));
     if(part){extra.berry+=part.berry;collection.add(extra.food,part.food);}
    }
    const supportBerry=extra?extra.berry*.45/dayHours:0;
    if(extra){
     berry+=supportBerry;
     for(const [key,count] of Object.entries(extra.food))food[key]+=count/6;
    }
    // Six hours is a screening horizon, NOT a predicted cooking time. The
    // minimum bottleneck ratio avoids treating unrelated surplus as useful
    // for a high-energy recipe that lacks one mandatory ingredient.
    const forecast=draws.length?Object.fromEntries(foods.map(k=>[k,(inventory[k]||0)+food[k]*6])):null;
    const ready=forecast?drawModel.collectDraws([],draws,bagCapacity-sum(forecast)):[];
    let drawGain=0,cookingPlan=0,tastyGain=0,potGain=0;
    const recipe=targets.map((r,j)=>{
     let cover=1
     {
      const req=required[j]
      for(let i=0;i<req.length;i++){
       const k=req[i][0]
       cover=Math.min(cover,((inventory[k]||0)+food[k]*6)/req[i][1])
      }
     }
     const benefit=ready.length&&cover<1?drawModel.mealFoodChance(forecast,r.requirements,ready)*r.baseStrength:0;
     drawGain=Math.max(drawGain,benefit);
     if(independent){
      const weekday=r.size<=basePot?1:potOdds?drawModel.potProbability(potOdds,r.size,potCapacity,false,camp):0;
      const sunday=r.size<=sundayPot?1:potOdds?drawModel.potProbability(potOdds,r.size,potCapacity,true,camp):0;
      const readiness=Math.max(cover,r.baseStrength>0?benefit/r.baseStrength:0);
      const weekdayGain=(r.weekdaySuccess??r.baseStrength*2)-r.baseStrength;
      const sundayGain=(r.sundaySuccess??r.baseStrength*3)-r.baseStrength;
      const marginal=sundayMeal=>{
       const base=sundayMeal?.3:.1;
       const afterReset=base+openingTasty/100;
       const immediate=Math.min(70-openingTasty,tastyPoints);
       const reset=Math.min(70,tastyPoints);
       return (immediate*(1-afterReset)+reset*afterReset)/100;
      };
      const critical=readiness*(weekday*weekdayGain*marginal(false)*6+
       sunday*sundayGain*marginal(true))/7;
      const firstMeal=openingPot>0&&r.size<=openingCapacity?1:weekday;
      const everyday=readiness*((weekday*5+firstMeal)*(r.baseStrength+.1*weekdayGain)+
       sunday*(r.baseStrength+.3*sundayGain))/7;
      tastyGain=Math.max(tastyGain,critical);
      if(r.size>basePot)potGain=Math.max(potGain,everyday+critical);
      cookingPlan=Math.max(cookingPlan,everyday+critical);
     }
     return Math.max(cover*r.baseStrength,benefit);
    });
    const cooking=recipe.length?Math.max(...recipe):0;
    const throughput=sum(food);
    return {berry,direct,magnet,support,supportBerry,tasty,pot,throughput,cooking,recipe,
     drawGain,tastyCount,tastyGain,potGain,cookingPlan,hybrid:berry*6+(direct+magnet)*6+cooking};
   }
   function makeTeams(ids){
    const rec=(index,chosen)=>{
     if(chosen.length===need){
      if(policy.acceptsFillers&&!policy.acceptsFillers(chosen))return;
      const key=chosen.slice().sort().join('|');
      if(seen.has(key))return;
      const team=[...chosen,...healers];
      const measure=metrics(team);
      if(Object.values(measure).some(x=>typeof x==='number'&&!Number.isFinite(x)))
       throw Error('INVALID_TEAM_SCORE');
      seen.set(key,{team,measure,key});
      return;
     }
     for(let i=index;i<=ids.length-(need-chosen.length);i++)
      rec(i+1,[...chosen,ids[i]]);
    };
    rec(0,[]);
   }
   for(const p of pools)makeTeams(p);
   if(!seen.size&&policy.fallbackFillers){
    const ids=policy.fallbackFillers(slot);
    if(ids)makeTeams(ids);
   }
   const entries=[...seen.values()];
   if(!entries.length)return fail('V125_NO_FEASIBLE_TEAMS');
   function supplement(teams){
    if(!teams.length||!collectible||!skillValues?.linkPairs||
     healers.some(id=>raw.get(id).specialTeamMember))return;
    const pairs=skillValues.linkPairs(rawProfiles.filter(p=>allies.has(p.id)));
    if(!pairs.length)return;
    const key=team=>team.slice(0,need).sort().join('|');
    const chosen=new Set(teams.map(key));
    const extra=skillValues.linkTeams(teams[0],need,pairs,
     ids=>!policy.acceptsFillers||policy.acceptsFillers(ids.slice(0,need)),ids=>{
      const k=key(ids);
      if(!seen.has(k))seen.set(k,{team:ids,measure:metrics(ids),key:k});
      return seen.get(k).measure.hybrid;
     });
    for(const team of extra)if(!chosen.has(key(team)))teams.push(team);
   }
   if(independent){
    const actionEnergy=m=>(m.berry+m.direct+m.magnet)*(slot==='morning'?4.5:6)/.45;
    const top=(rank,n,eligible=()=>true)=>bestEntries(entries,rank,n,eligible);
    const cookingRank=m=>m.cookingPlan+actionEnergy(m);
    const cookingTeams=[
     ...top(m=>m.cookingPlan,2,m=>m.tastyCount===0),
     ...top(cookingRank,1,m=>m.tastyCount===1&&m.tastyGain>0),
     ...top(cookingRank,1,m=>m.tastyCount>=2&&m.tastyGain>0),
     ...top(cookingRank,1,m=>m.potGain>0&&m.tastyCount>0),
     ...top(cookingRank,1)
    ];
    const strategies={
     berry:top(m=>m.berry,3).map(x=>x.team),
     cooking:cookingTeams.filter((x,i,list)=>list.findIndex(y=>y.key===x.key)===i).map(x=>x.team),
     skill:top(m=>(m.direct+m.magnet+m.supportBerry)*dayHours/.45+m.tastyGain,3).map(x=>x.team),
     balanced:top(cookingRank,3).map(x=>x.team)
    };
    // One narrow path through legal, already screened formations. The
    // ordinary food weight is the same one used by the overnight screen.
    if(protect){
     const ranked=top(m=>m.berry+m.direct+100*m.throughput,morningPair?2:1);
     if(!morningPair){
      const [power]=top(m=>m.berry+m.direct,1);
      if(power.key!==ranked[0].key)ranked.push(power);
     }
     strategies.production=ranked.map(x=>x.team);
    }
    supplement(strategies.balanced);
    return {status:'CANDIDATES_READY',strategies,screenedCombinations:seen.size,
     selected:new Set(Object.values(strategies).flat()).size};
   }
   const picked=[],pickedKeys=new Set(),lanes={};
   const take=(name,key,amount,positiveOnly=false)=>{
    if(picked.length>=count){lanes[name]=0;return}
    const order=bestEntries(entries,key,Math.min(count-picked.length,amount),
     (m,x)=>!pickedKeys.has(x.key)&&(!positiveOnly||key(m)>0));
    let n=0;
    for(const p of order){
     if(picked.length>=count||n>=amount)break;
     if(!pickedKeys.has(p.key)){
      picked.push(p);pickedKeys.add(p.key);n++;
     }
    }
    lanes[name]=n;
   };
   // Reserve a place for every modeled avenue BEFORE blending energy.
   take('berry',m=>m.berry,2);
   take('ingredients',m=>m.throughput,1);
   take('direct',m=>m.direct+m.magnet+m.supportBerry,1,true);
   take('tasty',m=>m.tasty,1,true);
   if(potUsers.length)take('pot',m=>m.pot,1,true);
   if(hasDraws)take('ingredient_draw',m=>m.drawGain,1,true);
   take('support_skill',m=>m.support,1,true);
   take('mixed',m=>m.hybrid,1);
   for(let i=0;i<targets.length;i++)
    take('recipe_'+i,m=>m.recipe[i]||0,1,true);
   take('hybrid',m=>m.hybrid,count);
   const teams=picked.map(x=>x.team);
   supplement(teams);
   return Object.freeze({status:'CANDIDATES_READY',
    teams,screenedCombinations:seen.size,selected:teams.length,
    recipeLanes:targets.length,lanes:Object.freeze(lanes),
    stage:'V125_DIVERSE_STRATEGY_SCREEN',
    scoreIsWeeklyEnergy:false,indirectSkillEnergyPriced:false,
    weeklyEnergyCertified:false,writesSavedData:false});
  }catch(_){return fail('V125_DIVERSITY_CALCULATION_INVALID');}
 }
 // Preserve recipe-completion trajectories through a beam, not just during
 // its initial team screening. Each chosen state is still scored by the
 // existing stateful week simulation; these lanes are NOT energy estimates.
 function selectStates({states,count=12,recipes,stockKey='inventory',
   rankEnergy,preferredCount,preferredRecipes={}}={}){
  try{
   if(!Array.isArray(states)||!states.length||states.length>50000||
    !Number.isSafeInteger(count)||count<2||count>60||
    !Array.isArray(recipes)||typeof rankEnergy!=='function'||
    !['stock','inventory'].includes(stockKey))
    return fail('V125_STATE_FRONTIER_INPUT_INVALID');
   const available=recipes.filter(r=>r?.requirements&&finite(r.baseStrength)&&
    Object.values(r.requirements).some(v=>finite(v)&&v>0))
    .sort((a,b)=>b.baseStrength-a.baseStrength||a.id.localeCompare(b.id));
   const pinned=new Set(Object.values(preferredRecipes||{}));
   const viable=[...available.filter(r=>pinned.has(r.id)),...available]
    .filter((r,i,all)=>all.findIndex(x=>x.id===r.id)===i)
    .slice(0,6).map(r=>({energy:r.baseStrength,
     req:Object.entries(r.requirements).filter(([,v])=>v>0)}));
   const pref=typeof preferredCount==='function'?preferredCount:()=>0;
   // Cache all metrics ONCE. A 29-window run invokes this at every slot;
   // sorting each lane repeatedly is unnecessarily slow on Android.
   const rows=states.map((state,i)=>{
    const stock=state[stockKey]||{},values=Object.values(stock);
    const ingredientTotal=values.reduce((a,b)=>a+b,0);
    const recipe=viable.map(r=>{
     const frac=r.req.map(([k,n])=>Math.min(4,(stock[k]||0)/n));
     const bottleneck=Math.min(...frac);
     return r.energy*(0.8*bottleneck+0.2*
      frac.reduce((a,b)=>a+b,0)/frac.length);
    });
    const energy=rankEnergy(state),preference=pref(state);
    if(!finite(energy)||!finite(ingredientTotal)||!finite(preference)||
     recipe.some(x=>!finite(x)))throw Error('INVALID_FRONTIER_SCORE');
    return {state,key:state.signature||String(i),energy,
     preference,ingredientTotal,recipe,used:false};
   });
   const picked=[],lanes={};
   function pick(name,metric,max,positiveOnly=false){
    let selected=0;
    for(let k=0;k<max&&picked.length<count;k++){
     let best=null,score=-Infinity;
     for(const row of rows){
      if(row.used)continue;
      const value=metric(row);
      if(positiveOnly&&value<=0)continue;
      if(value>score||value===score&&(row.energy>(best?.energy??-Infinity)||
       row.energy===(best?.energy??-Infinity)&&row.key<(best?.key??''))){
       best=row;score=value;
      }
     }
     if(!best)break;
     best.used=true;picked.push(best.state);selected++;
    }
    lanes[name]=selected;
   }
   pick('energy',x=>x.energy,Math.min(2,count));
   pick('preferred',x=>x.preference,1,true);
   pick('ingredients',x=>x.ingredientTotal,1,true);
   for(let i=0;i<viable.length;i++)
    pick('recipe_'+i,x=>x.recipe[i],1,true);
   pick('energy_fill',x=>x.energy,count);
   return Object.freeze({status:'FRONTIER_READY',states:picked,
    lanes,screenedStates:states.length,recipeLanes:viable.length,
    scoreIsWeeklyEnergy:false,weeklyEnergyCertified:false,writesSavedData:false});
  }catch(_){return fail('V125_STATE_FRONTIER_CALCULATION_INVALID');}
 }
 const strategies=Object.freeze(['berry','cooking','skill','balanced']);
 // These scores only prune each independent search. The returned paths are
 // compared using realized forecast energy from the normal evaluator.
 function strategyFrontier(states,strategy,preferredCount){
  const comparison=s=>s.energy+(s.magnetReference||0)+(s.bonusReference||0);
  const value=s=>comparison(s)+(s.pendingCredit||0)+(strategy==='cooking'?s.futureCooking||0:
   strategy==='balanced'?(s.futureCooking||0)*.45:
   strategy==='skill'?(s.skillTotal||0)*.65+(s.futureTasty||0):
   (s.berryTotal||0)*.45);
  const ranked=states.map(s=>({s,preferred:preferredCount(s),score:value(s)}))
   .sort((a,b)=>b.preferred-a.preferred||b.score-a.score||comparison(b.s)-comparison(a.s)||
    a.s.signature.localeCompare(b.s.signature));
  return ranked.slice(0,2).map(x=>x.s);
 }
 return Object.freeze({selectTeams,selectStates,strategies,strategyFrontier});
});
