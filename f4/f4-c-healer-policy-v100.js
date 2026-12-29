/* F4-C v100: user-approved healer-first daytime party policy.
 * A pair uses its secondary healer only in the morning. A qualified solo
 * healer keeps the rightmost position throughout the day.
 * Sleep teams remain the explicit 7-night roster and 04:00 carry-over team.
 * Sleeping score 100 is a scenario assumption, not "energy always 100".
 * Only pinned TEAM_WIDE_HEALER profiles qualify; no inferred skill procs.
 * Pure function; no box rows, private metadata, storage or external I/O.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF4CHealerPolicy=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const blocked=reason=>Object.freeze({status:'BLOCKED',reason,
  weeklyEnergyCertified:false,writesSavedData:false,
  privateIndividualDataInResult:false});
 const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const integer=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
 const DAY=new Set(['morning','noon','evening']);
 // Construct one legal completion without enumerating 3/4-member subsets.
 // Ordinary members never constrain a later choice. If several specials
 // are needed, try each first special to allow legacy-compatible groups.
 function completion(healers,fillers,legal,bonus=null){
  if(!legal(healers))return null;
  const need=5-healers.length;
  const fits=(p,chosen)=>bonus===null||chosen.filter(x=>!!x.helpingBonus===!!p.helpingBonus).length<
   (p.helpingBonus?bonus:need-bonus);
  const ordinary=[],special=[];
  for(const p of fillers){
   if(healers.some(x=>x.id===p.id))continue;
   if(p.specialTeamMember)special.push(p);
   else if(fits(p,ordinary))ordinary.push(p);
   if(ordinary.length===need)return ordinary.map(x=>x.id);
  }
  for(let i=0;i<special.length;i++){
   const chosen=ordinary.slice();
   for(let j=i;j<special.length;j++){
    const p=special[j];
    if(!fits(p,chosen)||!legal([...healers,...chosen,p])){
     if(j===i)break;
     continue;
    }
    chosen.push(p);
    if(chosen.length===need)return chosen.map(x=>x.id);
   }
  }
  return null;
 }
 function daytimeScreen(profiles,legal){
  if(!legal||profiles.filter(p=>p.specialTeamMember).length<2&&!profiles.some(p=>p.recovery&&!p.healerRole))return null;
  const fillers=profiles.filter(p=>!p.sleepOnly&&!p.healerRole);
  const cache=new Map();
  function possible(healers,bonus=null){
   const key=JSON.stringify([bonus,...healers.map(p=>p.specialTeamMember||!p.healerRole?p.id:null)]);
   if(!cache.has(key))cache.set(key,!!completion(healers,fillers,legal,bonus));
   return cache.get(key);
  }
  return (primary,secondary,bonus)=>secondary?
   possible([primary,secondary])&&possible([primary]):possible([primary],bonus);
 }
 function validate(options={}){
  const solo=options?.secondaryHealerId===null;
  // Structural bound matches the Box format, independent of the detailed search budget.
  if(!plain(options)||!Array.isArray(options.profiles)||
   options.profiles.length<(solo||options.profiles.some(p=>p?.recovery&&!p.healerRole)?5:6)||options.profiles.length>10000||
   !integer(options.sleepScore,100,100)||
   typeof options.primaryHealerId!=='string'||
   !solo&&typeof options.secondaryHealerId!=='string'||
   options.primaryHealerId===options.secondaryHealerId)
   return blocked('HEALER_POLICY_INPUT_INVALID');
  const roster=options.profiles;
  const byId=new Map(roster.map(p=>[p?.id,p]));
  if(byId.size!==roster.length||
   [...byId].some(([id,p])=>typeof id!=='string'||!id||
    !plain(p)||p.source!=='F1_B_PINNED_66_SPECIES'||
    !['TEAM_WIDE_HEALER',null].includes(p.healerRole)))
   return blocked('HEALER_SOURCE_NOT_VERIFIED');
  const primary=byId.get(options.primaryHealerId),secondary=byId.get(options.secondaryHealerId);
  if(!(primary?.recovery?primary.recovery.primary:primary?.healerRole==='TEAM_WIDE_HEALER')||
   !solo&&!(secondary?.recovery?secondary.recovery.secondary:secondary?.healerRole==='TEAM_WIDE_HEALER')||
   solo&&(!primary.healerRole||primary.recovery&&!primary.recovery.legacy))
   return blocked('EXPLICIT_TWO_HEALERS_REQUIRED');
  if(solo&&(primary.eventAddsSkillChance!==true||
   !Array.isArray(options.soloBonusCounts)||!options.soloBonusCounts.length||
   options.soloBonusCounts.some(n=>!integer(n,0,4))))
   return blocked('SOLO_HEALER_RECOVERY_UNVERIFIED');
  const fillers=roster.filter(p=>p.id!==primary.id&&!p.sleepOnly&&p.healerRole!== 'TEAM_WIDE_HEALER');
  if(fillers.length<4)return blocked('FOUR_NON_HEALERS_REQUIRED');
  const legalSpecialTeam=options.legalSpecialTeam;
  const specialOverlap=typeof legalSpecialTeam==='function'&&roster.filter(p=>p.specialTeamMember).length>1;
  const accept=ids=>{
   if(ids.length===3&&ids.includes(secondary?.id))return false;
   if(solo&&!options.soloBonusCounts.includes(
    ids.filter(id=>byId.get(id)?.helpingBonus).length))return false;
   if(!specialOverlap)return true;
   const team=ids.map(id=>byId.get(id));
   team.push(primary);
   // Three fillers occur only on mornings with a secondary healer.
   if(ids.length===3&&secondary)team.push(secondary);
   return legalSpecialTeam(team);
  };

  return Object.freeze({status:'POLICY_READY',primaryHealerId:primary.id,
   secondaryHealerId:secondary?.id??null,sleepScore:100,
   ...(solo?{soloBonusCounts:options.soloBonusCounts}:{}),
   ...(solo||specialOverlap||secondary&&!secondary.healerRole?{acceptsFillers:accept}:{}),
   ...(specialOverlap?{fallbackFillers:slot=>{
    const healers=slot==='morning'&&secondary?[primary,secondary]:[primary];
    for(const count of solo?options.soloBonusCounts:[null]){
     const ids=completion(healers,fillers,legalSpecialTeam,count);
     if(ids)return ids;
    }
    return null;
   }}:{}),
   dayTimeAssumption:'HEALER_MAINTAINS_HIGH_ENERGY_PROXY',
   fillerIds:fillers.map(p=>p.id),
   morningHealers:solo?1:2,noonHealers:1,eveningHealers:1,
   sleepPartyIsIndependent:true,weeklyEnergyCertified:false,
   writesSavedData:false,privateIndividualDataInResult:false});
 }
 const secondaryAt=(policy,slot)=>slot==='morning'&&policy.secondaryHealerId!==null;
 function makeTeam(policy,slot,fillers){
  if(policy?.status!=='POLICY_READY'||!DAY.has(slot)||
   !Array.isArray(fillers)||fillers.length!==(secondaryAt(policy,slot)?3:4)||
   new Set(fillers).size!==fillers.length||
   fillers.some(id=>!policy.fillerIds.includes(id))||
   policy.acceptsFillers&&!policy.acceptsFillers(fillers))return blocked('FILLER_TEAM_INVALID');
  // Keep main healer on far right, secondary second from the right.
  return Object.freeze({status:'TEAM_READY',slot,
   team:[...fillers,...(secondaryAt(policy,slot)?[policy.secondaryHealerId]:[]),
    policy.primaryHealerId],
   weeklyEnergyCertified:false,writesSavedData:false});
 }
 function candidateTeams(policy,slot,orderedFillers,maxCandidates=12){
  const members=Array.isArray(policy?.fillerIds)?new Set(policy.fillerIds):null;
  if(policy?.status!=='POLICY_READY'||!DAY.has(slot)||
   !members||!Array.isArray(orderedFillers)||orderedFillers.length!==policy.fillerIds.length||
   new Set(orderedFillers).size!==orderedFillers.length||
   orderedFillers.some(id=>!members.has(id))||
   !integer(maxCandidates,1,24))return blocked('CANDIDATE_INPUT_INVALID');
  const count=secondaryAt(policy,slot)?3:4,pool=orderedFillers.slice(0,Math.min(12,orderedFillers.length));
  const results=[];
  function choose(start,items){
   if(items.length===count){
    if(policy.acceptsFillers&&!policy.acceptsFillers(items))return;
    const x=makeTeam(policy,slot,items);
    if(x.status!=='TEAM_READY')throw Error('INVALID_TEAM');
    results.push(x.team);return;
   }
   for(let i=start;i<=pool.length-(count-items.length);i++)
    choose(i+1,[...items,pool[i]]);
  }
  choose(0,[]);
  if(!results.length&&policy.fallbackFillers){
   const ids=policy.fallbackFillers(slot);
   if(ids)choose(0,ids);
  }
  if(!results.length&&policy.acceptsFillers)return blocked('NO_LEGAL_DAYTIME_TEAM');
  return Object.freeze({status:'CANDIDATES_READY',
   teams:results.slice(0,maxCandidates),count:Math.min(results.length,maxCandidates),
   weeklyEnergyCertified:false,writesSavedData:false});
 }
 return Object.freeze({validate,makeTeam,candidateTeams,daytimeScreen});
});
