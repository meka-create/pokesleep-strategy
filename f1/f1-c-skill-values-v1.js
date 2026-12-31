/* F1-C foundation: main-skill value tables transcribed from pinned
 * nitoyon/pokesleep-tool/src/util/MainSkill.ts @ 663bf018.
 * These are per-activation quantities, NOT expected daily/weekly energy.
 * Stateful / randomized / healing effects remain explicitly contextual.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF1SkillValues=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 // M39: nitoyon/pokesleep-tool MainSkill.ts @ b5ef00fd. Only priced components.
 const LUNAR='Energy for Everyone S (Lunar Blessing)',COVER='Skillful Help S';
 const AURA='Dream Shard Magnet S (Aura Sphere)',PLUS='Ingredient Magnet S (Plus)';
 const MOON='Charge Energy S (Moonlight)',NUZZLE='Energizing Cheer S (Nuzzle)';
 // M39-C2. The second component always uses the same capped cast count.
 const ZONE='Berry Zone (Psystrike)',DISGUISE='Berry Burst (Disguise)';
 const BULK='Cooking Assist S (Bulk Up)',FIRE='Cooking Advance S (Mystical Fire)';
 const compoundPoints=level=>[1,2,2,3,3,4,5][level-1];
 // M43-F4-R1 §3. Minus points are not pot capacity. Moonlight uses
 // Charge Energy's base, including the second roll (not Cheer).
 const MINUS='Cooking Power-Up S (Minus)';
 const minusRecovery=Object.freeze([8,10,13,17,23,30,35]);
 const isPartner=code=>code===PLUS||code===MINUS;
 function recoveryPoints(code,level,effect){
  if(code===MINUS)return minusRecovery[level-1];
  if(code===MOON)return TABLES['Charge Energy S'][level-1];
  return effect.value;
 }
 const zoneStep=level=>[6,8,10,12,16,20][level-1];
 const TABLES=Object.freeze({
  [ZONE]:[1408,2002,2762,3813,5264,7274],
  [BULK]:[6,8,11,14,17,21,24],
  [FIRE]:[7,10,12,17,22,27,31],
  [DISGUISE]:[8,10,15,17,19,21],
  [LUNAR]:[3,4,5,7,9,11],
  [COVER]:[3,3,4,4,5,6,7],
  [NUZZLE]:[9,12,16,20,27,35],
  [AURA]:[200,285,393,542,748,1033,1501,2042],
  [PLUS]:[5,7,9,11,13,16,18],
  [MINUS]:[5,7,9,12,16,20,24],
  'Ingredient Draw S (Super Luck)':[5,6,8,11,13,16,18],
  'Ingredient Draw S (Hyper Cutter)':[5,6,8,11,13,16,18],
  'Charge Strength S':[400,569,785,1083,1496,2066,3212],
  'Charge Strength M':[880,1251,1726,2383,3290,4546,6858],
  'Charge Strength M (Bad Dreams)':[2640,3753,5178,7149,9870,13638,18515],
  'Charge Energy S':[12,16,21,27,34,43],
  'Energizing Cheer S':[12,15,20,25,33,44],
  'Energizing Cheer S (Heal Pulse)':[6,8,10,13,17,22],
  'Energy for Everyone S':[5,7,9,11,15,18],
  'Energy for Everyone S (Berry Juice)':[5,7,9,11,15,18],
  'Ingredient Magnet S':[6,8,11,14,17,21,24],
  'Ingredient Magnet S (Present)':[4,6,8,10,12,15,17],
  'Ingredient Draw S':[5,6,8,11,13,16,18],
  'Extra Helpful S':[6,7,8,9,10,11,12],
  'Cooking Power-Up S':[7,10,12,17,22,27,31],
  'Tasty Chance S':[4,5,6,7,8,10],
  'Berry Burst':[11,14,21,24,27,30],
  'Dream Shard Magnet S (Random)':[300,425,600,837.5,1150,1575,2250,2875]
 });
 const HELP_BOOST=Object.freeze({
  1:[2,3,3,4,4,5],2:[2,3,3,4,5,6],
  3:[3,4,5,6,7,8],4:[4,5,6,7,8,9],5:[6,7,8,9,10,11]
 });
 const RANDOM_CHARGE=Object.freeze([
  [200,800],[285,1138],[393,1570],[542,2166],[748,2992],
  [1033,4132],[1606,6424]
 ]);
 const METEOR='Berry Burst (Draco Meteor)';
 const CONTEXTUAL=new Set([MOON,METEOR,'Charge Strength S (Stockpile)','Metronome',
  'Skill Copy (Transform)','Skill Copy (Mimic)','Versatile']);
 const SPECIFIC_UNIT=Object.freeze({
  [BULK]:'INGREDIENT_ITEMS',[FIRE]:'POT_CAPACITY_DELTA',[DISGUISE]:'BERRIES',
  [LUNAR]:'TEAM_ENERGY_POINTS_EACH',[COVER]:'EXTRA_HELPS',
  [NUZZLE]:'TARGET_ENERGY_POINTS',[PLUS]:'INGREDIENT_ITEMS',
  [MINUS]:'POT_CAPACITY_DELTA',
  'Ingredient Draw S (Super Luck)':'INGREDIENT_ITEMS',
  'Ingredient Draw S (Hyper Cutter)':'INGREDIENT_ITEMS',
  'Charge Energy S':'SELF_ENERGY_POINTS',
  'Energizing Cheer S':'TARGET_ENERGY_POINTS',
  'Energizing Cheer S (Heal Pulse)':'TARGET_ENERGY_POINTS',
  'Energy for Everyone S':'TEAM_ENERGY_POINTS_EACH',
  'Energy for Everyone S (Berry Juice)':'TEAM_ENERGY_POINTS_EACH',
  'Ingredient Magnet S':'INGREDIENT_ITEMS',
  'Ingredient Magnet S (Present)':'INGREDIENT_ITEMS',
  'Ingredient Draw S':'INGREDIENT_ITEMS',
  'Extra Helpful S':'EXTRA_HELPS',
  'Cooking Power-Up S':'POT_CAPACITY_DELTA',
  'Tasty Chance S':'EXTRA_TASTY_CHANCE_POINTS',
  'Berry Burst':'BERRIES',
  'Dream Shard Magnet S (Random)':'DREAM_SHARDS_EXPECTED',
  'Helper Boost':'EXTRA_HELPS_PER_MEMBER'
 });
 const fail=code=>Object.assign(new Error('F1-C skill values: '+code),{code});
 const maxLevel=skill=>{
  if(skill===MOON)return 6;
  if(Object.hasOwn(TABLES,skill))return TABLES[skill].length;
  if(CONTEXTUAL.has(skill)&&skill==='Versatile')return 8;
  if(skill==='Dream Shard Magnet S'||skill==='Dream Shard Magnet S (Random)')return 8;
  if(skill==='Helper Boost'||['Charge Energy S','Energizing Cheer S',
    'Energizing Cheer S (Heal Pulse)','Energy for Everyone S',
    'Energy for Everyone S (Berry Juice)','Tasty Chance S',
    'Berry Burst',METEOR].includes(skill))return 6;
  if(Object.hasOwn(TABLES,skill)||CONTEXTUAL.has(skill)||
     skill==='Charge Strength S (Random)')return 7;
  return null;
 };
 const output=(skill,level,status,unit,value,notes)=>Object.freeze({
  skill,level,status,unit,value,notes:Object.freeze(notes||[]),
  // Never pretend a per-proc figure equals expected energy.
  weeklyEnergy:null
 });
 // Seven scalar entries at most. A change of FB (including fractional FB)
 // or either endpoint evicts the old result for that level.
 const lastRolls=[];
 function randomStrength(level,fieldBonusPercent=0){
  if(!Number.isInteger(level)||level<1||level>7||
     !Number.isFinite(fieldBonusPercent)||fieldBonusPercent<0||fieldBonusPercent>100)
   throw fail('RANDOM_ARGUMENT');
  const [lo,hi]=RANDOM_CHARGE[level-1];
  const prior=lastRolls[level];
  if(prior?.fb===fieldBonusPercent&&prior.lo===lo&&prior.hi===hi)return prior.value;
  let result=0;
  for(let i=0;i<=150;i++)
   // Largest integer numerator is 150 * 6424 * 200. Round each roll.
   result+=Number.isInteger(fieldBonusPercent)?
    Math.ceil(((150-i)*lo+i*hi)*(100+fieldBonusPercent)/15000):
    Math.ceil((lo+(hi-lo)*i/150)*(1+fieldBonusPercent/100));
  const value=result/151;
  lastRolls[level]={lo,hi,fb:fieldBonusPercent,value};
  return value;
 }
 function skillValue(skill,level,options={}){
  const cap=maxLevel(skill);
  if(cap===null)return output(skill,level,'UNSUPPORTED_SKILL',null,null,['UNKNOWN_SKILL']);
  if(!Number.isInteger(level)||level<1||level>cap)
   return output(skill,level,'INVALID_LEVEL',null,null,['SKILL_LEVEL_LIMIT']);
  if(!options||typeof options!=='object'||Array.isArray(options))
   throw fail('OPTIONS');
  const bonus=options.fieldBonusPercent??0;
  if(!Number.isFinite(bonus)||bonus<0||bonus>100)throw fail('FIELD_BONUS');
  // Known non-energy skill. No shard quantity is needed for production or ranking.
  if(skill==='Dream Shard Magnet S')return output(skill,level,'NON_ENERGY',null,null);
  if(CONTEXTUAL.has(skill))return output(skill,level,'CONTEXT_REQUIRED',null,null,
   [skill==='Versatile'?'MEW_SELECTED_SKILL_AND_CHANCE':'SKILL_STATE_OR_TARGET_REQUIRED']);
  if(skill==='Helper Boost'){
   const n=options.distinctSpeciesCount;
   if(!Number.isInteger(n)||n<1||n>5)
    return output(skill,level,'CONTEXT_REQUIRED',null,null,['DISTINCT_SPECIES_COUNT_REQUIRED']);
   return output(skill,level,'BASE_VALUE_ONLY',SPECIFIC_UNIT[skill],HELP_BOOST[n][level-1],
    ['TEAM_SPECIES_COMPOSITION_REQUIRED_FOR_TOTAL']);
  }
  if(skill==='Charge Strength S (Random)')
   return output(skill,level,'BASE_VALUE_ONLY','ENERGY_PER_ACTIVATION_EXPECTED',
    randomStrength(level,bonus),['151_EQUALLY_SPACED_RESULTS','CEIL_PER_ROLL']);
  const series=TABLES[skill];
  if(!series)return output(skill,level,'UNSUPPORTED_SKILL',null,null,['MISSING_SOURCE_TABLE']);
  const raw=series[level-1];
  if(skill===ZONE||skill===AURA||skill.startsWith('Charge Strength ')){
   const notes=skill.includes('Bad Dreams')?['PARTIAL_NIGHTMARE_TEAM_ENERGY_COST_UNMODELED']:[];
   return output(skill,level,notes.length?'PARTIAL_SIDE_EFFECT_UNMODELED':'BASE_VALUE_ONLY',
    'ENERGY_PER_ACTIVATION',Number.isInteger(bonus)?
     Math.ceil(raw*(100+bonus)/100):Math.ceil(raw*(1+bonus/100)),notes);
  }
  const note=[];
  if(skill==='Energy for Everyone S (Berry Juice)')note.push('BERRY_JUICE_EXTRA_EFFECT_UNMODELED');
  if(skill==='Energizing Cheer S (Heal Pulse)')note.push('HEAL_PULSE_EXTRA_EFFECT_UNMODELED');
  if(skill==='Ingredient Magnet S (Present)')note.push('PRESENT_ADDITIONAL_EFFECT_UNMODELED');
  if(skill==='Ingredient Draw S')note.push('INGREDIENT_SELECTION_AND_RANDOMNESS_UNMODELED');
  if(skill==='Berry Burst')note.push('BERRY_TYPES_AND_FIELD_BONUS_UNMODELED');
  if(skill==='Dream Shard Magnet S (Random)')note.push('RANDOM_RANGE_AVERAGE_ONLY');
  return output(skill,level,note.length?'PARTIAL_SIDE_EFFECT_UNMODELED':'BASE_VALUE_ONLY',
   SPECIFIC_UNIT[skill],raw,note);
 }
 // Berry units already include each member's level, favorite and field bonus.
 // Skill quantities are independent of the number gained per regular help.
 const ALLY_BURST_COUNTS=Object.freeze([1,2,2,3,4,5]);
 // M36, MainSkill.ts @ b5ef00fd. Each row is self/ally for 1..5
 // distinct dragons, followed by the additional self count with Latias.
 const METEOR_COUNTS=[
  [12,1,14,1,18,1,18,2,20,2,2],
  [21,1,24,1,29,1,30,2,33,2,4],
  [29,1,29,2,35,2,37,3,41,3,6],
  [38,1,39,2,42,3,45,4,49,4,8],
  [43,2,44,3,48,4,49,5,53,5,9],
  [48,3,50,4,55,4,55,5,58,5,10]
 ];
 const LUNAR_COUNTS=[
  [5,1,7,1,9,1,12,1,14,2],[9,1,12,1,15,1,16,2,19,3],
  [13,1,17,1,18,2,20,3,24,4],[17,1,19,2,25,2,28,3,29,5],
  [21,1,24,2,27,3,28,5,30,7],[25,1,29,2,30,4,31,6,32,9]
 ];
 const isBurst=p=>p?.skillCode===DISGUISE&&p.speciesId===778||p?.skillCode===LUNAR&&p.speciesId===488||p?.skillCode==='Berry Burst'||p?.skillCode===METEOR&&p.speciesId===381;
 function meteorCounts(level,team){
  const row=METEOR_COUNTS[level];
  if(team?.length!==5)return [row[0],row[1]]; // solo screening only
  const dragons=new Set(team.filter(p=>p.pokemonType==='dragon').map(p=>p.speciesId));
  const i=2*(dragons.size-1);
  return [row[i]+(dragons.has(380)?row[10]:0),row[i+1]];
 }
 // Compare both species over the same three-hour collection. All contenders
 // see the same four reference allies, without a pairing or type bonus.
 function linkPairs(profiles){
  if(!profiles.some(p=>p.speciesId===381)||!profiles.some(p=>p.speciesId===380))return [];
  let unit=0,berry=0,n=0;
  for(const p of profiles)if(!p.specialTeamMember){
   unit+=p.berryEnergyPerItem||0;
   berry+=p.ratesByTeammateBonus[0].berryEnergyPerHelp;
   n++;
  }
  const rank=(a,b)=>b.score-a.score||a.id.localeCompare(b.id);
  const left=[],right=[];
  for(const p of profiles){
   if(p.speciesId!==380&&p.speciesId!==381)continue;
   const rate=p.ratesByTeammateBonus[0],helps=10800/.45/rate.helpSeconds;
   const casts=windowStock(p,rate,helps)?.mean||0;
   const per=p.speciesId===381?berryBurstEnergy(p,4*unit/(n||1)):
    teamHelpQuantity(p,[p])*2*berry/(n||1);
   const list=p.speciesId===380?left:right;
   list.push({id:p.id,score:rate.berryEnergyPerHelp*helps+casts*per});
   list.sort(rank);
   if(list.length>2)list.pop();
  }
  return left.flatMap(a=>right.map(b=>({ids:[a.id,b.id],score:a.score+b.score})))
   .sort((a,b)=>b.score-a.score).slice(0,2).map(x=>x.ids);
 }
 // One winning completion per pair. Protect healer seats and natural pairs.
 function linkTeams(team,seats,pairs,accept,score){
  const result=[];
  for(const pair of pairs){
   const missing=pair.filter(id=>!team.includes(id));
   if(!missing.length)continue;
   let best=null,value=-Infinity;
   function visit(from,ids,j){
    if(j===missing.length){
     if(!accept(ids))return;
     const next=score(ids);
     if(next>value){best=ids;value=next;}
     return;
    }
    for(let i=from;i<seats;i++)if(!pair.includes(ids[i]))
     visit(i+1,ids.with(i,missing[j]),j+1);
   }
   visit(0,team,0);
   if(best)result.push(best);
  }
  return result;
 }
 function berryBurstEnergy(actor,allyBerryEnergy,team){
  if(!isBurst(actor))return 0;
  const level=actor.selectedMainSkillLevel-1;
  const own=actor.berryEnergyPerItem;
  if(!Number.isInteger(level)||level<0||level>=ALLY_BURST_COUNTS.length||
   !Number.isFinite(own)||own<=0||!Number.isFinite(allyBerryEnergy)||allyBerryEnergy<0)return 0;
  if(actor.skillCode===LUNAR){
   if(team&&!team.some(p=>p.id===actor.id))return 0;
   const types=new Set(team?.filter(p=>p.pokemonType==='psychic').map(p=>p.speciesId));
   const i=2*(Math.max(1,types.size)-1),row=LUNAR_COUNTS[level];
   return row[i]*own+row[i+1]*allyBerryEnergy;
  }
  if(actor.skillCode===METEOR){
   const [count,each]=meteorCounts(level,team);
   return count*own+each*allyBerryEnergy;
  }
  return TABLES[actor.skillCode][level]*own+ALLY_BURST_COUNTS[level]*allyBerryEnergy;
 }
 // Match the pinned help tables. The team's adjusted per-help yields
 // already contain its berry, ingredient and field effects.
 const HEAL_PULSE_HELPS=Object.freeze([1,2,2,3,4,4]);
 const TEAM_HELPS=new Set([COVER,'Helper Boost','Extra Helpful S','Energizing Cheer S (Heal Pulse)']);
 const usesTeamHelps=p=>TEAM_HELPS.has(p?.skillCode);
 // The roster adapter derives membership solely from the pinned Pokedex ID.
 // Only the exact Latias/Latios pair is exempt.
 function legalSpecialTeam(team){
  const special=team.filter(p=>p?.specialTeamMember===true);
  return special.length<=1||special.length===2&&
   special.some(p=>p.speciesId===380)&&special.some(p=>p.speciesId===381);
 }
 function teamHelpQuantity(actor,team){
  if(!usesTeamHelps(actor))return 0;
  const level=actor.selectedMainSkillLevel;
  if(actor.skillCode==='Energizing Cheer S (Heal Pulse)')return (team?.length===5&&
   team.some(p=>p.speciesId===381)?[2,3,4,5,6,7]:HEAL_PULSE_HELPS)[level-1]||0;
  if(actor.skillCode===COVER)return TABLES[COVER][level-1]||0;
  if(actor.skillCode==='Extra Helpful S')return TABLES['Extra Helpful S'][level-1]||0;
  if(!actor.pokemonType||!Number.isSafeInteger(actor.speciesId))return 0;
  const distinct=new Set(team.filter(p=>p.pokemonType===actor.pokemonType&&
   Number.isSafeInteger(p.speciesId)).map(p=>p.speciesId)).size;
  return HELP_BOOST[distinct]?.[level-1]||0;
 }
 // F13-01. Absolute probability/mean tolerance 1e-12. Use the survival
 // probability directly for tiny p, where 1 - exp(logZero) loses precision.
 function stockDistribution(n,p,cap){
  if(!Number.isFinite(n)||n<0||!Number.isFinite(p)||p<0||p>1||(cap!==1&&cap!==2))
   throw RangeError('INVALID_SKILL_STOCK');
  const lo=Math.floor(n),fraction=n-lo;
  const log=p===1?0:Math.log1p(-p);
  function integer(m){
   if(!m||!p)return cap===1?[1,0]:[1,0,0];
   if(p===1)return cap===1?[0,1]:m===1?[0,1,0]:[0,0,1];
   const zero=Math.exp(m*log),any=-Math.expm1(m*log);
   if(cap===1)return [zero,any];
   if(m===1)return [1-p,p,0];
   // In the rare-event tail, any - one cancels. Expand P(X>=2)
   // through the cubic term (absolute remainder below 1e-20).
   if(m*p<1e-5){
    const two=(m*p)*((m-1)*p)/2*(1-2*((m-2)*p)/3);
    return [zero,any-two,two];
   }
   const one=Math.min(any,m*p*Math.exp((m-1)*log));
   return [zero,one,any-one];
  }
  const mass=integer(lo);
  if(fraction){
   const upper=integer(lo+1);
   for(let i=0;i<=cap;i++)mass[i]=(1-fraction)*mass[i]+fraction*upper[i];
  }
  return stockResult(mass,cap);
 }
 const STOCK_EPS=1e-12;
 function checkedMass(stock,cap){
  const mass=stock?.mass;
  if(!Array.isArray(mass)||mass.length!==cap+1)throw RangeError('INVALID_SKILL_MASS');
  let sum=0,mean=0;
  for(let i=0;i<=cap;i++){
   const v=mass[i];
   if(!Object.hasOwn(mass,i)||!Number.isFinite(v)||v<0||v>1+STOCK_EPS)
    throw RangeError('INVALID_SKILL_MASS');
   sum+=v;
   mean+=i*v;
  }
  if(Math.abs(sum-1)>STOCK_EPS||mean>cap+STOCK_EPS||
   ('mean' in stock&&(!Number.isFinite(stock.mean)||stock.mean<0||
    stock.mean>cap+STOCK_EPS||Math.abs(stock.mean-mean)>STOCK_EPS)))
   throw RangeError('INVALID_SKILL_MASS');
  return sum===1?mass:mass.map(v=>v/sum);
 }
 function stockResult(mass,cap){
  let mean=mass[1]+(cap===2?2*mass[2]:0);
  if(mean>cap){
   // Only correct a verified floating-point overshoot. Keep tiny tails.
   mass=checkedMass({mass,mean},cap);
   mean=mass[1]+(cap===2?2*mass[2]:0);
   if(mean>cap){
    mass[cap]=(cap-(cap===2?mass[1]:0))/cap;
    mean=mass[1]+(cap===2?2*mass[2]:0);
   }
  }
  return {mass,mean};
 }
 function combineStock(a,b,cap){
  if(cap!==1&&cap!==2)throw RangeError('INVALID_SKILL_MASS');
  const left=checkedMass(a,cap),right=checkedMass(b,cap);
  const mass=Array(cap+1).fill(0);
  for(let i=0;i<=cap;i++)for(let j=0;j<=cap;j++)
   mass[Math.min(cap,i+j)]+=left[i]*right[j];
  return stockResult(mass,cap);
 }
 // Keep only the last equal-rate run and a saturated prefix until the tap.
 function appendStock(prior,n,p,cap){
  if(prior===null)return null; // unevaluated
  if(prior&&prior.cap!==cap)throw RangeError('SKILL_CAP_CHANGED');
  const same=prior?.p===p;
  const prefix=same?prior.prefix:prior;
  if(!Number.isFinite(n)||n<0)throw RangeError('INVALID_HELP_COUNT');
  if(same)n+=prior.n;
  const run=stockDistribution(n,p,cap);
  const total=prefix?combineStock(prefix,run,cap):run;
  return {mass:total.mass,mean:total.mean,n,p,cap,prefix:prefix?{mass:prefix.mass}:undefined};
 }
 function windowStock(profile,rate,helps,prior){
  if(!Number.isFinite(helps)||helps<0)throw RangeError('INVALID_HELP_COUNT');
  const p=rate.skillProbabilityPerEligibleHelp;
  if(p==null||prior===null)return null;
  const items=(rate.berryItemsPerHelp??0)+Object.values(rate.ingredientCountsPerHelp).reduce((a,b)=>a+b,0);
  const room=(profile.carryLimit??Infinity)-(prior?.items??0);
  if(!Number.isFinite(items)||items<0||!(room>=-1e-9))throw RangeError('INVALID_SKILL_CAPACITY');
  const n=items>0?Math.min(helps,Math.max(0,room)/items):helps;
  const stock=appendStock(prior,n,p,teamHelpStockCap(profile));
  stock.items=(prior?.items??0)+n*items;
  return stock;
 }
 function teamHelpCastCount(profile,rate,helps){
  return windowStock(profile,rate,helps)?.mean??0;
 }
 const teamHelpStockCap=p=>['Skills','All'].includes(p.skillSpecialty)?2:1;
 function teamHelpPending(team,casts,uncollected){
  if(!casts?.length)return null;
  const prior=uncollected?.stocks;
  const stocks=casts.map(({actor,count})=>({actor,count:Math.min(teamHelpStockCap(actor),
   count+(prior?.find(p=>p.actor.id===actor.id)?.count||0))})).filter(p=>p.count>0);
  return stocks.length?{team,stocks}:null;
 }
 function teamHelpYield(team,stocks,detail=null,berryOnly=false){
  if(!stocks?.some(s=>s.count>0)||team.length!==5||!legalSpecialTeam(team))return null;
  let everyone=0,totalPulse=0;
  const targeted=new Map();
  const excluded=new Map();
  for(const {actor,count,recipients} of stocks){
   const quantity=teamHelpQuantity(actor,team);
   if(!quantity||count<=0||!team.some(member=>member.id===actor.id))continue;
   const helps=quantity*count;
   if(actor.skillCode==='Energizing Cheer S (Heal Pulse)'){
    // An individual simulation supplies the exact pair for this cast.
    if(recipients){
     if(recipients.length!==2||new Set(recipients).size!==2||
      recipients.some(id=>!team.some(p=>p.id===id)))throw Error('INVALID_PULSE_PAIR');
     for(const id of recipients)targeted.set(id,(targeted.get(id)||0)+helps);
     continue;
    }
    // Under the fixed-energy model, two distinct teammates are equally
    // likely among the other four (reference optimizer).
    totalPulse+=helps/2;
    excluded.set(actor.id,(excluded.get(actor.id)||0)+helps/2);
   }else everyone+=actor.skillCode===COVER||actor.skillCode==='Extra Helpful S'?helps/team.length:helps;
  }
  if(!everyone&&!totalPulse&&!targeted.size)return null;
  const helpers=team.filter(p=>p.helpingBonus).length;
  const food={};
  let berry=0;
  function itemsPerHelp(rate){
   return (rate.berryItemsPerHelp||0)+Object.values(rate.ingredientCountsPerHelp).reduce((a,b)=>a+b,0);
  }
  function add(rate,count){
   berry+=count*rate.berryEnergyPerHelp;
   if(berryOnly)return;
   for(const [key,n] of Object.entries(rate.ingredientCountsPerHelp))
    if(n>0)food[key]=(food[key]||0)+count*n;
  }
  for(const member of team){
   const rate=member.ratesByTeammateBonus[helpers-Number(Boolean(member.helpingBonus))];
   // Heal Pulse keeps its existing regular-help yield. Share the 999
   // extra-item limit proportionally even when both kinds are present.
   const pulse=(targeted.get(member.id)||0)+totalPulse-(excluded.get(member.id)||0);
   const extra=rate.baseYield??rate;
   const items=everyone*itemsPerHelp(extra)+pulse*itemsPerHelp(rate);
   if(detail)detail.push([items,everyone*extra.berryEnergyPerHelp+pulse*rate.berryEnergyPerHelp]);
   const scale=items>999?999/items:1;
   if(everyone)add(extra,everyone*scale);
   if(pulse)add(rate,pulse*scale);
  }
  return {berry,food};
 }
 function takeTeamHelpFood(inventory,food,capacity){
  const incoming=Object.values(food).reduce((a,b)=>a+b,0);
  if(!incoming)return {inventory,overflow:0};
  const free=Math.max(0,capacity-Object.values(inventory).reduce((a,b)=>a+b,0));
  const retained=Math.min(free,incoming);
  if(!retained)return {inventory,overflow:incoming};
  const stock={...inventory};
  for(const [key,n] of Object.entries(food))stock[key]=(stock[key]||0)+n*retained/incoming;
  return {inventory:stock,overflow:incoming-retained};
 }
 function settleTeamHelp(pending,inventory,capacity){
  const result=pending?teamHelpYield(pending.team,pending.stocks):null;
  return result?{...takeTeamHelpFood(inventory,result.food,capacity),berry:result.berry}:
   {inventory,berry:0,overflow:0};
 }
 // C13-03-01: reference valuation only; never grant items or Snorlax energy.
 const isIngredientMagnet=skill=>skill===BULK||skill===PLUS||skill==='Ingredient Magnet S'||skill==='Ingredient Magnet S (Present)';
 // One price per proposal. Callers that omit the bonus get the raw food mean.
 function averageIngredientEnergy(master,fieldBonus=0){
  if(!Number.isSafeInteger(fieldBonus)||fieldBonus<0||fieldBonus>100||fieldBonus%5!==0)return null;
  const names=master?.ingredients,values=master?.strength;
  if(!names||typeof names!=='object'||Array.isArray(names)||
   !values||typeof values!=='object'||Array.isArray(values))return null;
  const entries=Object.entries(names).filter(([k])=>! /^(unknown|dummy)(?:[0-9_-]|$)/i.test(k));
  if(!entries.length||new Set(entries.map(([,name])=>name)).size!==entries.length||
   entries.some(([k,name])=>! /^[a-z][a-z0-9_]*$/.test(k)||typeof name!=='string'||!name.trim()||
    !Object.hasOwn(values,k)||!Number.isSafeInteger(values[k])||values[k]<=0))return null;
  const total=entries.reduce((n,[k])=>n+values[k],0);
  return Number.isSafeInteger(total)?total/entries.length*(1+fieldBonus/100):null;
 }
 function ingredientMagnetReference(profile,casts,mean){
  if(!isIngredientMagnet(profile?.skillCode)||!Number.isFinite(casts)||casts<0||
   !Number.isFinite(mean)||mean<=0)return null;
  const effect=skillValue(profile.skillCode,profile.selectedMainSkillLevel);
  if(!['BASE_VALUE_ONLY','PARTIAL_SIDE_EFFECT_UNMODELED'].includes(effect.status)||
   effect.unit!=='INGREDIENT_ITEMS'||!Number.isFinite(effect.value)||effect.value<=0)return null;
  const reference=casts*effect.value*mean;
  return Number.isFinite(reference)?reference:null;
 }
 // TEAM_ENERGY_POINTS_EACH denotes unconditional, deterministic coverage,
 // including the actor. Targeted and conditional effects use different units.
 const teamRecovery=code=>Object.hasOwn(TABLES,code)&&SPECIFIC_UNIT[code]==='TEAM_ENERGY_POINTS_EACH';
 const dualRole=code=>teamRecovery(code)&&code!=='Energy for Everyone S'&&
  code!=='Energy for Everyone S (Berry Juice)';
 const trials=p=>(p.skillCode===COVER?[1,2,2,3,4,5,6]:
  p.skillCode===NUZZLE?[2,3,4,5,6,7]:[])[p.selectedMainSkillLevel-1]||0;
 // One opportunity per recipient per collection, outside ordinary stock.
 // Base individual probability precedes event/EX multipliers. No recursive grants.
 function bonusReference(team,sources,fieldBonusPercent,mean,stocks=[],fixed=null){
  if(!sources.length||team.length!==5||!legalSpecialTeam(team))return 0;
  let total=0,before;
  for(const p of team){
   const prob=p.skillProbabilityPerEligibleHelp;
   if(!(prob>0&&prob<=1)||p.bonusHeld||p.skillBlocked)continue;
   // Only the static target price is reusable within one fixed screen.
   let value=fixed?.get(p);
   if(value===undefined){
    const effect=skillValue(p.skillCode,p.selectedMainSkillLevel,{fieldBonusPercent});
    value=effect.unit?.startsWith('ENERGY_PER_ACTIVATION')?effect.value:
     isIngredientMagnet(p.skillCode)?ingredientMagnetReference(p,1,mean)||0:0;
    fixed?.set(p,value);
   }
   if(p.skillCode==='Berry Burst')value=berryBurstEnergy(p,
    team.reduce((s,x)=>s+(x.id===p.id?0:x.berryEnergyPerItem),0),team);
   else if(p.skillCode==='Extra Helpful S'||p.skillCode===COVER){
    before??=teamHelpYield(team,stocks,null,true)?.berry||0;
    const after=teamHelpYield(team,[...stocks,{actor:p,count:1}],null,true)?.berry||0;
    value=Math.max(0,after-before);
   }
   if(!value)continue;
   let none=1;
   for(const {k,mass} of sources){
    const miss=1-(1-(1-prob)**k)/5;
    none*=mass[0]+miss*(mass[1]+miss*(mass[2]||0));
   }
   total+=Math.max(0,1-none)*value;
  }
  return total;
 }
 return Object.freeze({dualRole,teamRecovery,trials,bonusReference,TABLES,HELP_BOOST,RANDOM_CHARGE,CONTEXTUAL,maxLevel,
  MOON,NUZZLE,MINUS,isPartner,recoveryPoints,ZONE,DISGUISE,FIRE,BULK,zoneStep,compoundPoints,
  isIngredientMagnet,averageIngredientEnergy,ingredientMagnetReference,
  randomStrength,skillValue,isBurst,berryBurstEnergy,linkPairs,linkTeams,usesTeamHelps,legalSpecialTeam,teamHelpQuantity,
  stockDistribution,combineStock,appendStock,windowStock,teamHelpCastCount,teamHelpPending,teamHelpYield,takeTeamHelpFood,settleTeamHelp});
});
