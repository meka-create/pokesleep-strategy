/* F4-C v112 integrated real-Box, automatic primary+secondary healers.
 * Candidate comparison explicitly includes favorite berry energy of healers,
 * other members, cooking, team bonuses, and bounded healing coverage proxy.
 * No persistence, UI, private Pokemon rows or event-owner mutation.
 * An unknown pre-week carry is an EMPTY/UNOBSERVED time window, never a
 * fabricated actual sleeping team. Whole week is a provisional scenario.
 */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PokeF4CAutoV112=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const FIXED=Object.freeze({
  'シアンの砂浜':['water','fairy','flying'],
  'トープ洞窟':['fire','ground','rock'],
  'ウノハナ雪原':['ice','normal','dark'],
  'ラピスラズリ湖畔':['grass','fighting','psychic'],
  'ゴールド旧発電所':['electric','ghost','steel'],
  'アンバー渓谷':['poison','bug','dragon']
 });
 const fail=reason=>Object.freeze({status:'BLOCKED',reason,canAdopt:false,
  weeklyEnergyCertified:false,officialEventEnergyCertified:false});
 const five=x=>Array.isArray(x)&&x.length===5&&new Set(x).size===5&&
  x.every(i=>Number.isSafeInteger(i)&&i>=0&&i<10000);
 const sum=(arr,fn)=>arr.reduce((n,x)=>n+fn(x),0);
 function favorites(ctx,master){
  const types=master?.types;
  if(!types)return null;
  const source=ctx?.savedBerrySetup?.types;
  const select=FIXED[ctx?.fields?.field]??source;
  if(!Array.isArray(select)||select.length!==3)return null;
  const codes=select.map(v=>Object.hasOwn(types,v)?v:
   Object.keys(types).find(k=>types[k]===v));
  return codes.every(Boolean)&&new Set(codes).size===3?codes:null;
 }
 // v127: A healer's role is an eligibility constraint, not a berry
 // preference. The fixed-100%-energy strategy needs strong HEALING even
 // though it does not simulate minute-by-minute recovery.
 // Conservative reference thresholds; NOT a guarantee of actual 100% energy.
 const HEALER_MIN_EFFECT_PER_CAST=15; // verified E4E/Berry Juice Lv5+ (Lv6=18)
 const HEALER_MIN_RECOVERY_PER_DAY=30;
 const HEALER_MIN_PRIMARY=20; // 16.5h reference
 const HEALER_MIN_SECONDARY=5; // 4.5h reference
 const DAYTIME_RECOVERY_PER_HOUR=6;
 const HEALER_MIN_PAIR=30; // each member's expected recovery over 21h combined
 const HEALER_SKILLS=new Set(['Energy for Everyone S',
  'Energy for Everyone S (Berry Juice)']);
 // Preserve inclusive thresholds across the rounding of rates and durations.
 const reaches=(value,limit)=>value>=limit||limit-value<=2*Number.EPSILON*limit;
 function assessHealer(p,skillValues,teammateBonuses=0){
  const invalid=(reason)=>Object.freeze({qualified:false,reason,
   expectedDaily:0,expectedPrimary:0,expectedSecondary:0,
   level:p?.selectedMainSkillLevel??null,healPerCast:0});
  if(p?.healerRole!=='TEAM_WIDE_HEALER'||!HEALER_SKILLS.has(p.skillCode))
   return invalid('NOT_VERIFIED_TEAM_HEALER');
  const rate=p.ratesByTeammateBonus?.[teammateBonuses];
  if(!rate||!Number.isFinite(rate.helpSeconds)||rate.helpSeconds<=0||
   !Number.isFinite(rate.skillProbabilityPerEligibleHelp)||
   rate.skillProbabilityPerEligibleHelp<0||rate.skillProbabilityPerEligibleHelp>1)
   return invalid('HEALER_RATE_UNVERIFIED');
  const skill=skillValues?.skillValue?.(p.skillCode,p.selectedMainSkillLevel);
  // Berry Juice has a separately unpriced item bonus, but its team healing
  // amount (5/7/9/11/15/18) is still verified and usable.
  if(!['BASE_VALUE_ONLY','PARTIAL_SIDE_EFFECT_UNMODELED'].includes(skill?.status)||
   skill.unit!=='TEAM_ENERGY_POINTS_EACH'||!Number.isFinite(skill.value)||
   skill.value<=0)return invalid('HEALER_SKILL_LEVEL_UNVERIFIED');
  const expectedPerDay=24*3600/(rate.helpSeconds*.45)*
   rate.skillProbabilityPerEligibleHelp*skill.value;
  const qualified=skill.value>=HEALER_MIN_EFFECT_PER_CAST&&
   reaches(expectedPerDay,HEALER_MIN_RECOVERY_PER_DAY);
  return Object.freeze({qualified,
   reason:qualified?null:'HEALER_RECOVERY_TOO_LOW',
   expectedDaily:expectedPerDay,
   expectedPrimary:expectedPerDay*16.5/24,
   expectedSecondary:expectedPerDay*4.5/24,
   level:p.selectedMainSkillLevel,healPerCast:skill.value});
 }
 function healerPairQuality(pair,profiles,skillValues){
  const p=assessHealer(profiles.get(pair[0]),skillValues);
  const s=assessHealer(profiles.get(pair[1]),skillValues);
  const expected=p.expectedPrimary+s.expectedSecondary;
  // v175: nominal daytime depletion is 6 points/hour. Protect the
  // main-only 12h as well as the double-healer morning (4.5h).
  // Saturation is a selection proxy, NOT actual energy or a guarantee.
  // Morning overflow is not credited to later hours in this conservative model.
  const morning=p.expectedDaily*4.5/24+s.expectedSecondary;
  const later=p.expectedDaily*12/24;
  const recoveryPriority=Math.round((Math.min(4.5*DAYTIME_RECOVERY_PER_HOUR,morning)+Math.min(12*DAYTIME_RECOVERY_PER_HOUR,later))*10)/10;
  return Object.freeze({qualified:p.qualified&&s.qualified&&
   reaches(p.expectedPrimary,HEALER_MIN_PRIMARY)&&
   reaches(s.expectedSecondary,HEALER_MIN_SECONDARY)&&
   reaches(expected,HEALER_MIN_PAIR),
   expected,recoveryPriority,primary:p,secondary:s});
 }
 // The v175 coverage proxy saturates at 6 recovery points per daytime
 // hour. A single healer must cover that rate in every newly planned
 // daytime lineup, using the actual number of Helping Bonus teammates.
 function soloHealerCandidates(profiles,skillValues,screen){
  const fillers=profiles.filter(p=>!p.sleepOnly&&!p.healerRole);
  const reachable=Math.min(4,fillers.filter(p=>p.helpingBonus).length);
  const options=[];
  for(const p of profiles){
   if(p.eventAddsSkillChance!==true||p.sleepOnly)continue;
   const recoveryByBonus=Array.from({length:5},(_,count)=>
    assessHealer(p,skillValues,count));
   const eligibleBonusCounts=recoveryByBonus.flatMap((q,count)=>
    q.qualified&&count<=reachable&&reaches(q.expectedDaily/24,DAYTIME_RECOVERY_PER_HOUR)&&
    (!screen||screen(p,null,count))?[count]:[]);
   if(!eligibleBonusCounts.length)continue;
   options.push({ids:[p.id,null],key:p.id,eligibleBonusCounts,
    hourlyRecovery:recoveryByBonus.map(q=>q.expectedDaily/24),
    priority:recoveryByBonus[eligibleBonusCounts.at(-1)].expectedDaily,
    rough:quickScore(p,true,0)});
  }
  // Keep both strong recovery and strong production within a small budget.
  return shortlistHealerPairs(options,4);
 }
 function plannedDaytimeRecovery(slots,profiles,hoursFor,skillValues,solo=null){
  let expected=0;
  for(const w of slots){
   if(w.slot==='sleep')continue;
   const hours=hoursFor(w);
   if(hours<=0)continue;
   const healers=w.team.filter(id=>profiles.get(id)?.healerRole==='TEAM_WIDE_HEALER');
   if(solo&&(healers.length!==1||w.team.at(-1)!==solo.ids[0]))return null;
   for(const id of healers){
    const bonuses=w.team.filter(other=>other!==id&&profiles.get(other)?.helpingBonus).length;
    if(solo&&!solo.eligibleBonusCounts.includes(bonuses))return null;
    const hourly=solo?solo.hourlyRecovery[bonuses]:
     assessHealer(profiles.get(id),skillValues,bonuses).expectedDaily/24;
    expected+=hours*hourly;
   }
  }
  return Math.round(expected*10)/10;
 }
 function chargeValue(p,skillValues,fieldBonus){
  if(!['Charge Strength S','Charge Strength M','Charge Strength S (Random)',
   'Charge Strength M (Bad Dreams)'].includes(p.skillCode))return 0;
  const effect=skillValues?.skillValue?.(p.skillCode,p.selectedMainSkillLevel,
   {fieldBonusPercent:fieldBonus});
  return (effect?.status==='BASE_VALUE_ONLY'||p.skillCode==='Charge Strength M (Bad Dreams)'&&
   effect?.status==='PARTIAL_SIDE_EFFECT_UNMODELED')&&
   ['ENERGY_PER_ACTIVATION','ENERGY_PER_ACTIVATION_EXPECTED'].includes(effect.unit)&&
   Number.isFinite(effect.value)?effect.value:0;
 }
 // Zero teammate bonuses for screening only. Keep bounded lists even for a full Box.
 function improvementPool(ids,profiles,skillValues,fieldBonus){
  const power=[],bonus=[],tasty=[];
  function add(list,id,value,limit){
   if(list.length===limit&&list.at(-1).value>=value)return;
   list.push({id,value});
   list.sort((a,b)=>b.value-a.value);
   if(list.length>limit)list.pop();
  }
  for(const id of ids){
   const p=profiles.get(id),r=p.ratesByTeammateBonus[0];
   const direct=skillValues.isBurst?.(p)?skillValues.berryBurstEnergy(p,0):chargeValue(p,skillValues,fieldBonus);
   const casts=r.skillProbabilityPerEligibleHelp/r.helpSeconds;
   const energy=r.berryEnergyPerHelp/r.helpSeconds+casts*direct;
   add(power,id,energy,4);
   if(p.helpingBonus)add(bonus,id,energy,3);
   if(p.skillCode==='Tasty Chance S')add(tasty,id,casts*p.selectedMainSkillLevel,2);
  }
  const terminal=[...new Set([...power,...bonus].map(x=>x.id))];
  return {terminal,day:[...new Set([...terminal,...tasty.map(x=>x.id)])]};
 }
 // S0 is immutable. Each round compares siblings against one source and carries
 // forward only a strict gain in replayed energy, never the search proxy.
 function improve({path,pair,pairs,solo,profiles,automatic,windows,initial=false,
  hoursFor,fieldBonus,policy,skillValues,m1Lite,cookingSkills,step,replay,recipeKey,linkedNights}){
  const energy=x=>x.energyExpected??x.energy;
  const validate=ids=>policy.validate({profiles:automatic,primaryHealerId:ids[0],
   secondaryHealerId:ids[1],soloBonusCounts:solo?.eligibleBonusCounts,
   legalSpecialTeam:skillValues.legalSpecialTeam,sleepScore:100});
  let best={path,pair,rule:validate(pair)};
  // Index zero is the previous night or the F5 anchor. A missing dish does
  // not remove a cooking opportunity from the clock.
  const day=windows.map((w,i)=>i).filter(i=>i>0&&windows[i].slot!=='sleep');
  if(!day.length)return null;
  const terminal=day.at(-1);
  function consider(source,slots,ids=source.pair,rule=source.rule,afterMeals=false){
   const next=replay(slots);
   if(!next||!Number.isFinite(energy(next))||energy(next)<=energy(best.path)+1e-6||
    Math.round(energy(next)*1000)<=Math.round(energy(best.path)*1000))return;
   if(!source.path.slots.every((s,i)=>{
    const n=next.slots[i];
    return m1Lite.keepsMeal(s,n,recipeKey)&&
     (!(afterMeals||i===0)||s.energyForecast.instant.meal===n.energyForecast.instant.meal);
   }))return;
   if(initial&&JSON.stringify(path.slots[0].breakfastUsed)!==JSON.stringify(next.slots[0].breakfastUsed))return;
   const recovery=plannedDaytimeRecovery(next.slots,profiles,hoursFor,skillValues,solo);
   if(!Number.isFinite(recovery))return;
   best={path:next,pair:ids,rule,recovery};
  }
  const count=w=>w.slot==='morning'&&!solo?3:4;
  // G. Only the healer positions may change. An initial F5 anchor also
  // participates in the new plan's healer contract, but cannot be edited.
  const original=best;
  if(!solo){
   const floor=healerPairQuality(pair,profiles,skillValues).recoveryPriority;
   for(const ids of pairs){
    if(ids[0]===pair[0]&&ids[1]===pair[1])continue;
    const quality=healerPairQuality(ids,profiles,skillValues);
    if(!quality.qualified||quality.recoveryPriority<floor)continue;
    const active=path.slots[0];
    if(initial&&active.slot!=='sleep'&&(active.team[4]!==ids[0]||
     active.slot==='morning'&&active.team[3]!==ids[1]))continue;
    const rule=validate(ids);
    if(rule.status!=='POLICY_READY')continue;
    const slots=path.slots.slice();
    const valid=day.every(i=>{
     const s=slots[i],made=policy.makeTeam(rule,s.slot,s.team.slice(0,count(s)));
     if(made.status!=='TEAM_READY')return false;
     slots[i]={...s,team:made.team};
     return true;
    });
    if(valid)consider(original,slots,ids,rule);
   }
  }
  const pool=improvementPool(best.rule.fillerIds,profiles,skillValues,fieldBonus);
  const replace=(source,i,team)=>{
   const slots=source.path.slots.slice();
   slots[i]={...slots[i],team};
   return slots;
  };
  // C. One pass, with the terminal window reserved for T.
  const hourly=i=>{
   const w=best.path.slots[i],e=w.energyForecast.spread;
   return (e.berry+e.skill)/hoursFor(w);
  };
  const weak=[...day].sort((a,b)=>hourly(a)-hourly(b)||a-b).slice(0,2);
  for(const i of new Set([...weak,...day.slice(-2)])){
   if(i===terminal)continue;
   const source=best,s=source.path.slots[i],fill=s.team.slice(0,count(s));
   for(let j=0;j<fill.length;j++)for(const id of pool.day){
    if(fill.includes(id))continue;
    const copy=fill.slice();
    copy[j]=id;
    const made=policy.makeTeam(source.rule,s.slot,copy);
    if(made.status==='TEAM_READY')consider(source,replace(source,i,made.team));
   }
  }
  // A better overnight screen can still cost a meal. Replay a single
  // conditional alternative, preserving the original path on loss or tie.
  if(linkedNights?.size){
   const slots=best.path.slots.map((s,i)=>i>0&&s.slot==='sleep'&&linkedNights.has(s.day)?
    {...s,team:linkedNights.get(s.day)}:s);
   consider(best,slots);
  }
  // T. At most C(11,4) short collection runs with empty hands. Only the
  // two ordinary leaders plus at most two new links get a real replay from the original inventory and stocks.
  const source=best,last=source.path.slots[terminal],n=count(last);
  const members=[...new Set([...last.team.slice(0,n),...pool.terminal])],leaders=[];
  function visit(start,fill){
   if(fill.length<n){
    for(let k=start;k<=members.length-n+fill.length;k++)visit(k+1,[...fill,members[k]]);
    return;
   }
   const made=policy.makeTeam(source.rule,last.slot,fill);
   if(made.status!=='TEAM_READY')return;
   const z=step(made.team,windows[terminal],0,{},{},cookingSkills.initial({tastyExtra:0,potExtra:0}),
    new Map([[0,1]]),[],{},null);
   leaders.push({team:made.team,value:z.berry+z.skillEnergy});
   leaders.sort((a,b)=>b.value-a.value);
   if(leaders.length>2)leaders.pop();
  }
  visit(0,[]);
  for(const {team} of leaders){
   if(team.every((id,j)=>last.team[j]===id))continue;
   consider(source,replace(source,terminal,team),source.pair,source.rule,true);
  }
  const links=skillValues.linkPairs?.(automatic)||[];
  if(links.length&&!last.team.slice(n).some(id=>profiles.get(id).specialTeamMember)){
   const key=team=>team.slice(0,n).sort().join('|');
   const tried=new Set([key(last.team),...leaders.map(x=>key(x.team))]);
   const extra=skillValues.linkTeams(last.team,n,links,
    ids=>policy.makeTeam(source.rule,last.slot,ids.slice(0,n)).status==='TEAM_READY',ids=>{
     const z=step(ids,windows[terminal],0,{},{},cookingSkills.initial({tastyExtra:0,potExtra:0}),
      new Map([[0,1]]),[],{},null);
     return z.berry+z.skillEnergy;
    });
   for(const team of extra)if(!tried.has(key(team)))
    consider(source,replace(source,terminal,team),source.pair,source.rule,true);
  }
  return best===original?null:best;
 }
 function quickScore(p,primary,allyGain){
  const rate=p.ratesByTeammateBonus[0];
  const hours=primary?16.5:4.5;
  return (rate.berryEnergyPerHelp+
   sum(Object.values(rate.ingredientCountsPerHelp),v=>v)*8)*
   3600/Math.max(rate.helpSeconds,1)*hours+
   (p.helpingBonus?allyGain*hours:0);
 }
 function nightScores(profiles,skillValues,hours,fieldBonus,magnetMean=null,end=hours,reserve=null){
  // Quick overnight screen still uses ingredient potential, but all known
  // direct-energy skill gains are priced at the *actual* main-skill level.
  const compare=(a,b)=>b.score-a.score||a.id.localeCompare(b.id);
  function value(p,otherHolders){
   const rate=p.ratesByTeammateBonus[otherHolders]||p.ratesByTeammateBonus[0];
   const helps=globalThis.PokeCollection.sleep(end-hours,end)*3600/rate.helpSeconds;
   const food=sum(Object.values(rate.ingredientCountsPerHelp),x=>x);
   const items=helps*(food+rate.berryItemsPerHelp);
   const accepted=items>0&&Number.isFinite(p.carryLimit)?Math.min(1,p.carryLimit/items):1;
   const casts=skillValues?.windowStock?.(p,rate,helps)?.mean;
   const berryUnit=rate.berryItemsPerHelp>0?rate.berryEnergyPerHelp/rate.berryItemsPerHelp:0;
   const berries=helps*(accepted*rate.berryEnergyPerHelp+
    (accepted<1?(1-accepted)*(rate.baseYield??rate).berryCountPerBerryHelp*berryUnit:0));
   const direct=casts!=null?chargeValue(p,skillValues,fieldBonus)*casts:0;
   const burstCasts=skillValues?.isBurst?.(p)?(casts??0):0;
   const teamCasts=skillValues?.usesTeamHelps?.(p)?casts:0;
   const magnet=skillValues?.ingredientMagnetReference?.(p,casts,magnetMean)??0;
   return {id:p.id,direct,magnet,burstCasts,teamCasts,score:(berries+food*helps*accepted*100+direct+magnet)/hours};
  }
  const holders=profiles.filter(p=>p.helpingBonus),others=profiles.filter(p=>!p.helpingBonus);
  const size=Math.min(5,profiles.length);
  const byId=new Map(profiles.map(p=>[p.id,p]));
  const legal=team=>skillValues?.legalSpecialTeam?.(team.map(row=>byId.get(row.id)))!==false;
  const hasSpecial=profiles.some(p=>p.specialTeamMember);
  const pairs=skillValues?.linkPairs?.(profiles)||[];
  function scoreTeam(team){
   const allyUnits=sum(team,row=>byId.get(row.id).berryEnergyPerItem||0);
   const base=sum(team,row=>{
    const profile=byId.get(row.id);
    const burst=row.burstCasts*(skillValues?.berryBurstEnergy?.(profile,
     allyUnits-(profile.berryEnergyPerItem||0),row.burstCasts?team.map(x=>byId.get(x.id)):null)||0);
    return row.score+burst/hours;
   });
   const stocks=team.filter(row=>row.teamCasts>0).map(row=>({actor:byId.get(row.id),count:row.teamCasts}));
   const extra=stocks.length?skillValues.teamHelpYield(team.map(row=>byId.get(row.id)),stocks):null;
   return base+(extra?(extra.berry+sum(Object.values(extra.food),n=>n)*100)/hours:0);
  }
  let best=null,bestScore=-Infinity,link=null,linkScore=-Infinity;
  // At fixed holder count each member's speed is independent of the other identities.
  for(let n=Math.max(0,size-others.length);n<=Math.min(size,holders.length);n++){
   const withBonus=holders.map(p=>value(p,Math.max(0,n-1))).sort(compare);
   const without=others.map(p=>value(p,Math.min(4,n))).sort(compare);
   const all=[...withBonus,...without];
   let initial=[...withBonus.slice(0,n),...without.slice(0,size-n)];
   const linked=[];
   if(pairs.length){
    const rows=new Map(all.map(x=>[x.id,x]));
    const a=withBonus.filter(x=>!byId.get(x.id).specialTeamMember);
    const b=without.filter(x=>!byId.get(x.id).specialTeamMember);
    for(const pair of pairs){
     const k=pair.filter(id=>byId.get(id).helpingBonus).length;
     const x=n-k,y=size-n-(2-k);
     if(x<0||y<0||x>a.length||y>b.length)continue;
     const candidate=[...a.slice(0,x),...b.slice(0,y),...pair.map(id=>rows.get(id))];
     if(legal(candidate))linked.push(candidate);
    }
   }
   for(const candidate of linked){
    const score=scoreTeam(candidate);
    if(score>linkScore){
     linkScore=score;
     const ids=new Set(candidate.map(x=>x.id));
     link=candidate.sort(compare).concat(all.filter(x=>!ids.has(x.id)));
    }
   }
   if(hasSpecial&&!legal(initial)){
    const plain=rows=>rows.filter(row=>!byId.get(row.id).specialTeamMember);
    const a=plain(withBonus),b=plain(without);
    const possible=[null,...all.filter(row=>byId.get(row.id).specialTeamMember)].flatMap(row=>{
     const inA=Boolean(row&&byId.get(row.id).helpingBonus);
     const x=n-Number(inA),y=size-n-Number(Boolean(row)&&!inA);
     return x<0||y<0||x>a.length||y>b.length?[]:
      [[...a.slice(0,x),...b.slice(0,y),...(row?[row]:[])]];
    });
    possible.sort((a,b)=>scoreTeam(b)-scoreTeam(a));
    if(!possible.length)continue;
    initial=possible[0];
   }
   const selected=new Set(initial.map(row=>row.id));
   const bench=all.filter(row=>!selected.has(row.id));
   let team=initial,score=scoreTeam(team);
   // Check team-dependent gains without changing the Helping Bonus count.
   if([...initial,...bench].some(row=>row.burstCasts>0||row.teamCasts>0)){
    for(const replacement of bench)for(const [position,member] of initial.entries()){
     if(byId.get(replacement.id).helpingBonus!==byId.get(member.id).helpingBonus)continue;
     const candidate=initial.with(position,replacement);
     if(hasSpecial&&!legal(candidate))continue;
     const candidateScore=scoreTeam(candidate);
     if(candidateScore>score){team=candidate;score=candidateScore;}
    }
   }
   if(!best||score>bestScore){
    bestScore=score;
    const chosen=new Set(team.map(row=>row.id));
    best=team.sort(compare).concat([...withBonus,...without].filter(row=>!chosen.has(row.id)));
   }
  }
  if(linkScore>bestScore){
   if(!best||!reserve)return link;
   reserve.push(...link.slice(0,5).map(p=>p.id));
  }
  return best??[];
 }
 function selectNight(profiles,skillValues,hours=7.5,fieldBonus=0,magnetMean=null,end=hours,reserve=null){
  return nightScores(profiles,skillValues,hours,fieldBonus,magnetMean,end,reserve).slice(0,5).map(p=>Number(p.id.slice(1)));
 }
 // This compares energy earned IN THE FULL DAYTIME ROSTER (berry/food/meal/
 // skill) with expected availability of sustained high-energy helping.
 // Coverage is a bounded engineering scenario, not recorded heal triggers.
 const comparisonEnergy=result=>result.energyExpected+(result.ingredientMagnetReferenceExpected||0);
 function rankingScore(result,pair,profiles,skillValues){
  const quality=healerPairQuality(pair,profiles,skillValues);
  // The user-approved fixed-energy scenario does not convert healing into
  // additional Snorlax energy. Keep eligibility and capped recovery priority
  // separate from the reported/forecast energy.
  return {score:quality.qualified?comparisonEnergy(result):-Infinity,
   recoveryProxyPoints:Math.round(quality.expected*7*10)/10,
   recoveryPriority:quality.recoveryPriority,
   coverage:quality.qualified?1:0,healerQualified:quality.qualified};
 }
 // Shared bounded screen: preserve recovery-leading and production-leading
 // candidates independently. No recovery-to-Snorlax-energy coefficient.
 const rough=(a,b)=>b.rough-a.rough||a.key.localeCompare(b.key);
 const priority=(a,b)=>b.priority-a.priority||rough(a,b);
 // A pair below both top-cap lists cannot enter either final list. Keep
 // the best open-slot pair separately even when it ranks below both.
 function collectPair(rows,pair,cap){
  rows.push(pair);
  if(rows.length<cap*16)return;
  const recovery=[...rows].sort(priority);
  const leaders=new Set([...recovery.slice(0,cap),...rows.sort(rough).slice(0,cap)]);
  const open=recovery.find(p=>p.openSpecialSlot);
  if(open)leaders.add(open);
  rows.length=0;
  rows.push(...leaders);
 }
 function shortlistHealerPairs(choices,cap){
  const byRecovery=[...choices].sort(priority),byEnergy=[...choices].sort(rough);
  if(choices.length<=cap)return byRecovery;
  const chosen=new Map();
  const add=p=>{if(chosen.size<cap)chosen.set(p.key,p);};
  for(const p of byRecovery.slice(0,Math.ceil(cap/2)))add(p);
  for(const p of byEnergy.slice(0,Math.floor(cap/2)))add(p);
  // Keep a recovery-leading pair that leaves the special slot free.
  // Prefer a spare seat from overlapping lists, otherwise use the last
  // production seat, retaining both leaders and the existing total cap.
  const open=byRecovery.find(p=>p.openSpecialSlot);
  if(open&&![...chosen.values()].some(p=>p.openSpecialSlot)){
   if(chosen.size===cap)chosen.delete([...chosen.keys()].at(-1));
   add(open);
  }
  for(const p of byRecovery)add(p);
  return [...chosen.values()];
 }
 function extract(input,ctx,deps){
  const screen=deps.healerPolicy.daytimeScreen?.(input.profiles,deps.skillValues.legalSpecialTeam);
  const solo=soloHealerCandidates(input.profiles,deps.skillValues,screen);
  const pairSet=new Set(input.profiles.filter(p=>
   p.healerRole==='TEAM_WIDE_HEALER').map(p=>p.id));
  if(pairSet.size<2&&!solo.length)return {error:'TWO_VERIFIED_HEALERS_MISSING'};
  const daytimePartners=input.profiles.filter(p=>!p.sleepOnly&&!p.healerRole);
  if(daytimePartners.length<4)
   return {error:'FOUR_NON_HEALERS_MISSING'};
  const healers=input.profiles.filter(p=>pairSet.has(p.id)&&
   assessHealer(p,deps.skillValues).qualified);
  if(healers.length<2&&!solo.length)return {error:'TWO_QUALIFIED_HEALERS_REQUIRED'};
  const map=new Map(healers.map(p=>[p.id,p]));
  // Approximate healer shortlist only: marginal hourly gain of four productive
  // daytime partners. The full paths below use the actual five rates.
  const partners=daytimePartners.map(p=>{
   const [base,boosted]=p.ratesByTeammateBonus;
   const unit=base.berryEnergyPerHelp+sum(Object.values(base.ingredientCountsPerHelp),v=>v)*8;
   const hourly=unit*3600/(base.helpSeconds*.45);
   return {hourly,gain:boosted?hourly*(base.helpSeconds/boosted.helpSeconds-1):0};
  }).sort((a,b)=>b.hourly-a.hourly).slice(0,4);
  const mainGain=sum(partners,p=>p.gain);
  const morningGain=sum(partners.slice(0,3),p=>p.gain);
  const choices=[],cap=healers.length<=5?20:18;
  const main=new Map(healers.map(p=>[p.id,quickScore(p,true,mainGain)]));
  const second=new Map(healers.map(p=>[p.id,quickScore(p,false,morningGain)]));
  for(const a of healers)for(const b of healers){
   if(a.id===b.id)continue;
   const q=healerPairQuality([a.id,b.id],map,deps.skillValues);
   if(!q.qualified||screen&&!screen(a,b))continue;
   collectPair(choices,{key:a.id+'|'+b.id,ids:[a.id,b.id],priority:q.recoveryPriority,
    openSpecialSlot:!!screen&&!a.specialTeamMember&&!b.specialTeamMember,
    rough:main.get(a.id)+second.get(b.id)},cap);
  }
  const shortlist=shortlistHealerPairs(choices,cap).map(p=>p.ids);
  return shortlist.length||solo.length?{shortlist,solo,
   fallbackReason:healers.length<2?'TWO_QUALIFIED_HEALERS_REQUIRED':'HEALER_PAIR_RECOVERY_INSUFFICIENT'}:
   {error:'HEALER_PAIR_RECOVERY_INSUFFICIENT'};
 }
 function propose(ctx,options={},deps={}){
  try{
   if(ctx?.status!=='CONTEXT_READY'||ctx.clock?.status!=='TIMELINE_READY'||
    ctx.clock.windowCount!==29||ctx.clock.phase!=='BEFORE')
    return fail('FULL_WEEK_REQUIRES_PRESTART_VERIFIED_CONTEXT');
   if(!deps.bridge?.buildNeutralInput||!deps.roster?.adapt||
    !deps.itemRank?.rank||!deps.healerSearch?.plan||
    !deps.healerPolicy?.validate||!deps.skillValues?.skillValue||
    !deps.baseCore?.normalizeProfiles||!deps.weekClock?.build)
    return fail('F4_C_DEPENDENCIES_MISSING');
   const m1=!!(deps.m1Lite&&deps.cookingSkills);
   if(ctx.fields.field.endsWith('EX')&&!m1)return fail('EX_EVENT_CONDITIONS_UNVERIFIED');
   // Never label an official event optimized when its verified effects
   // cannot be priced. Legacy tests may still use the neutral-only model.
   if(ctx.fields.source!=null&&!m1)return fail('M1_EVENT_EVALUATOR_REQUIRED');
   const event=m1?deps.m1Lite.event(ctx,deps.master):null;
   if(m1&&event.status!=='EVENT_READY')
    return fail(event.reason||'M1_EVENT_EFFECT_UNMODELED');
   const favorite=event?.favoriteTypes??favorites(ctx,deps.master);
   if(!favorite)return fail('EVENT_FAVORITE_BERRIES_UNKNOWN');
   const player=ctx.player;
   const fieldBonus=player?.bonuses?.[ctx.fields.field];
   if(!Number.isSafeInteger(fieldBonus)||fieldBonus<0||fieldBonus>100||fieldBonus%5!==0)
    return fail('FIELD_BONUS_REQUIRED');
   const magnetMean=m1?(deps.skillValues.averageIngredientEnergy?.(deps.master,fieldBonus)??null):null;
   const basic=deps.roster.adapt({items:ctx.privateBoxRows,
    camp:ctx.fields.camp,fieldBonus:player.bonuses[ctx.fields.field],
    favoriteTypes:favorite},
    {snapshot:deps.snapshot,traits:deps.traits,legal:deps.legal,
     rates:deps.rates,master:deps.master});
   if(basic?.status!=='READY')return fail(basic?.reason||'LEGAL_ROSTER_MISSING');
   const basicByIndex=new Map(basic.profiles.map(p=>[Number(p.id.slice(1)),p]));
   const legalSpecialTeam=indices=>deps.skillValues.legalSpecialTeam?.(
    indices.map(i=>basicByIndex.get(i)))!==false;
   const linkedNights=new Map();
   let nights=options.manualNights,alternative=null;
   if(ctx.autoSleep===true){
    const roster=m1?deps.m1Lite.withEvent(basic.profiles,event,deps.skillValues):basic;
    if(!roster.profiles)return fail(roster.reason||'M1_EVENT_PROFILE_INVALID');
    const pool=ctx.excludedIndices?.size?deps.roster.automatic(roster.profiles,ctx.excludedIndices):roster.profiles;
    if(pool.length<5)return fail('INSUFFICIENT_VERIFIED_POKEMON');
    const byHours=new Map();
    const order=Array.from({length:7},(_,day)=>{
     const w=ctx.clock.windows.find(w=>w.slot==='sleep'&&w.day===day);
     const hours=day===6?7.5:w?.hours??7.5;
     // Use ordinary overnight potential for display even on the unevaluated last night.
     if(!byHours.has(hours)){
      const reserve=[];
      const rows=nightScores(pool,deps.skillValues,hours,player.bonuses[ctx.fields.field],magnetMean,hours,reserve);
      byHours.set(hours,{rows,reserve});
     }
     const {rows,reserve}=byHours.get(hours);
     if(reserve.length)linkedNights.set(day,reserve);
     return rows;
    });
    nights=order.map(rows=>rows.slice(0,5).map(p=>Number(p.id.slice(1))));
    // Compare one skill-focused substitution. Preserve the rest of the night team.
    alternative=order.map((rows,day)=>{
     const chosen=rows.slice(0,5);
     const skillScore=p=>p.direct+p.magnet;
     const weakest=chosen.filter(p=>skillScore(p)>0).sort((a,b)=>skillScore(a)-skillScore(b))[0];
     const bench=rows.slice(5).filter(p=>skillScore(p)>0).sort((a,b)=>skillScore(b)-skillScore(a))[0];
     if(!weakest||!bench||skillScore(bench)<=skillScore(weakest))return nights[day];
     const candidate=chosen.map(p=>Number((p===weakest?bench:p).id.slice(1)));
     return legalSpecialTeam(candidate)?candidate:nights[day];
    });
   }
   if(!Array.isArray(nights)||nights.length!==7||
    nights.some(t=>!five(t)||t.some(i=>!basicByIndex.has(i))))
    return fail('SLEEP_PARTIES_NOT_CONFIGURED');
   if(nights.some(team=>!legalSpecialTeam(team)))return fail('SPECIAL_TEAM_LIMIT');
   const unknown=true;
   const copy={...ctx,autoSleep:false,hasSavedSleepSetting:true,
    fields:{...ctx.fields,source:null}};
   const prepared=deps.bridge.buildNeutralInput(copy,{
    neutralReferenceOnly:true,favoriteTypes:favorite,verifiedEX:!!event?.ex,
    realNightTeamIndices:nights
   },deps);
   if(prepared?.status!=='READY')return fail(prepared?.reason||'INPUT_NOT_READY');
   const input={...prepared.input,previousWeekCarryUnknown:unknown,

    autoSleep:false};
   if(m1){
    const adjusted=deps.m1Lite.withEvent(input.profiles,event,deps.skillValues);
    if(adjusted.status!=='ROSTER_READY')
     return fail(adjusted.reason||'M1_EVENT_PROFILE_INVALID');
    input.profiles=adjusted.profiles;
    input.m1Event=event;
    input.magnetMean=magnetMean;
    input.weeklyOptimization=options.weeklyOptimization===true;
    if(deps.extraFoodRerank===true)input.extraFoodStrength=deps.master.strength;
    input.openingPotExtra=ctx.openingPotExtra??200;
    input.openingTastyExtra=ctx.openingTastyExtra??70;
    input.m1Mode='M1_LIGHTWEIGHT_EVENT_V128';
    // Event potSize acts on the base pot, before Sunday and camp.
    // Fractional input is conservatively rounded downward.
    input.potCapacity=Math.floor(input.potCapacity*event.potSize+1e-9);
    if(!Number.isSafeInteger(input.potCapacity)||
     input.potCapacity<7||input.potCapacity>5000)
     return fail('M2_EVENT_POT_CAPACITY_UNVERIFIED');
   }
   if(![78,81].includes(input.recipes.length)||input.eventSource!==null)
    return fail('RECIPE_OR_EVENT_SOURCE_INVALID');
   // Retain original p IDs for manual nights and carry, outside daytime selection.
   if(ctx.excludedIndices?.size){
    input.automaticProfiles=deps.roster.automatic(input.profiles,ctx.excludedIndices);
    const fixed=new Set(input.nightTeams.flat());
    const candidates=new Set(input.automaticProfiles);
    input.profiles=input.profiles.filter(p=>candidates.has(p)||fixed.has(p.id));
   }
   const found=extract(input.automaticProfiles?{...input,profiles:input.automaticProfiles}:input,ctx,deps);
   if(found.error)return fail(found.error);
   const profileMap=new Map(input.profiles.map(p=>[p.id,p]));
   const v125=typeof deps.diversity?.selectTeams==='function';
   const errors=[];
   const windowHours=w=>(Date.parse(w.endsAt)-Date.parse(w.startsAt))/3600000;
   let replayWeek;
   function evaluate(pair,nightTeams,independentStrategySearch=false,solo=null){
    const result=deps.itemRank.rank({...input,nightTeams,
     primaryHealerId:pair[0],secondaryHealerId:pair[1],
     ...(solo?{soloBonusCounts:solo.eligibleBonusCounts}:{}),
     healthScenario:'HEALER_MAINTAINS_80_PLUS_REFERENCE',
     sleepScore:100,
     collectionScenario:'DAILY_EIGHT_COLLECTIONS',
     initialHeldScenario:'EMPTY_AT_0730',
     skillScenario:'CAPPED_EXPECTED_DIRECT_ONLY',
     criticalScenario:m1?'BASE_10_30_EXPECTATION':'NO_CRITICAL',
     independentStrategySearch,
     beamWidth:12,
     dayCandidateCount:v125?12:8,
     candidateStrategy:v125?'V125_DIVERSE':'LEGACY_WEIGHTED'
    },{search:deps.healerSearch,policy:deps.healerPolicy,
     base:deps.baseCore,clock:deps.weekClock,skillValues:deps.skillValues,
     diversity:deps.diversity,m1Lite:deps.m1Lite,
     cookingSkills:deps.cookingSkills,bindReplay:fn=>{replayWeek??=fn;}});
    if(result?.status!=='PROVISIONAL'||result.slots?.length!==29||
     result.weeklyEnergyCertified!==false){errors.push(result?.reason||'BAD_RESULT');return null;}
    if(solo){
     const recoveryProxyPoints=plannedDaytimeRecovery(result.slots,profileMap,windowHours,deps.skillValues,solo);
     return recoveryProxyPoints===null||!Number.isFinite(result.energyExpected)?null:
      {pair,result,solo,score:comparisonEnergy(result),recoveryPriority:99,recoveryProxyPoints,coverage:1};
    }
    const ranked=rankingScore(result,pair,profileMap,deps.skillValues);
    if(!ranked.healerQualified||!Number.isFinite(ranked.score))return null;
    return {pair,result,...ranked};
   }
   const compareEnergy=(a,b)=>
    b.score-a.score||b.result.energyExpected-a.result.energyExpected||
    Number(Boolean(a.solo))-Number(Boolean(b.solo))||
    a.pair.join('|').localeCompare(b.pair.join('|'));
   const comparePair=(a,b)=>b.recoveryPriority-a.recoveryPriority||compareEnergy(a,b);
   const original=x=>x.result.withoutExtras?
    {...x,result:x.result.withoutExtras,score:comparisonEnergy(x.result.withoutExtras)}:x;
   function choose(group,compare){
    const compareOriginal=(a,b)=>compare(original(a),original(b));
    let winner=group.sort(compareOriginal)[0],selectedNights=nights;
    if(!winner)return null;
    if(m1&&alternative?.some((team,day)=>team!==nights[day])){
     const other=evaluate(winner.pair,alternative.map(team=>team.map(i=>'p'+i)),false,winner.solo);
     // Use the same night refinement as v180 before comparing final scores.
     if(other&&compareOriginal(other,winner)<0){winner=other;selectedNights=alternative;}
    }
    let strategyComparison;
    if(m1&&input.weeklyOptimization&&v125&&deps.independentStrategySearch===true){
     const baseline=winner.result;
     const enhanced=evaluate(winner.pair,selectedNights.map(team=>team.map(i=>'p'+i)),true,winner.solo);
     const accepted=enhanced&&comparisonEnergy(enhanced.result)>=comparisonEnergy(baseline)&&compare(enhanced,winner)<0;
     if(accepted)winner=enhanced;
     strategyComparison={baselineEnergy:baseline.energyExpected,
      baselineCandidates:baseline.evaluatedCandidates,
      addedCandidates:enhanced?.result.evaluatedCandidates??0,
      ...(enhanced?.result.strategyFinalists?{finalists:enhanced.result.strategyFinalists}:{}),
      selected:accepted?enhanced.result.searchStrategy:'baseline',
      ...(baseline.withoutExtras?{originalFinalist:baseline.withoutExtras,
       strategyOriginalFinalist:enhanced?.result.withoutExtras}:{})};
    }
    return {...winner,selectedNights,strategyComparison};
   }
   const pairGroup=found.shortlist.map(pair=>evaluate(pair,input.nightTeams)).filter(Boolean);
   const soloGroup=found.solo.map(option=>evaluate(option.ids,input.nightTeams,false,option)).filter(Boolean);
   let one=choose(soloGroup,compareEnergy);
   let two=choose(pairGroup,comparePair);
   // Preserve the v177 recovery-led result, and give the best production-led
   // pair the same refinement in events where a solo alternative is feasible.
   if(one&&two&&pairGroup.length>1){
    const leader=[...pairGroup].sort((a,b)=>compareEnergy(original(a),original(b)))[0];
    if(leader.pair!==two.pair&&compareEnergy(original(leader),original(two))<0&&leader.score>=two.score){
     const other=choose([leader],compareEnergy);
     if(compareEnergy(other,two)<0&&other.score>=two.score)two=other;
    }
   }
   if(!two&&!one)return fail(errors[0]||(found.shortlist.length?'NO_FEASIBLE_HEALER_PAIR':found.fallbackReason));
   let win=two&&one?(compareEnergy(one,two)<0&&one.score>=two.score?one:two):one||two;
   if(replayWeek&&win.strategyComparison){
    const change=improve({path:win.result,pair:win.pair,pairs:pairGroup.map(x=>x.pair),
     solo:win.solo,profiles:profileMap,automatic:input.automaticProfiles??input.profiles,
     windows:ctx.clock.windows,hoursFor:windowHours,fieldBonus:input.fieldBonus,
     policy:deps.healerPolicy,skillValues:deps.skillValues,m1Lite:deps.m1Lite,cookingSkills:deps.cookingSkills,
     step:globalThis.PokeCollection.engine(profileMap,deps.skillValues,deps.m1Lite,deps.cookingSkills,
      input.bagCapacity,input.extraFoodStrength,input.fieldBonus,input.magnetMean),
     replay:replayWeek,linkedNights,recipeKey:'cookedRecipeId'});
    if(change){
     const {path:result,pair}=change;
     globalThis.PokeCollection.seal(result.slots);
     const ranked=win.solo?{score:comparisonEnergy(result),recoveryProxyPoints:change.recovery}:
      rankingScore(result,pair,profileMap,deps.skillValues);
     const selectedNights=win.selectedNights.map((team,day)=>{
      const ids=result.slots[4+day*4].team;
      return linkedNights.get(day)?.every((id,i)=>id===ids[i])?ids.map(id=>Number(id.slice(1))):team;
     });
     win={...win,pair,result,...ranked,selectedNights};
     if(win.solo)one=win;else two=win;
    }
   }
   const {strategyComparison}=win;
   nights=win.selectedNights;
   const healerComparison=found.solo.length?{
    one:one?{energy:one.result.energyExpected,recovery:one.recoveryProxyPoints}:null,
    two:two?{energy:two.result.energyExpected,recovery:plannedDaytimeRecovery(
     two.result.slots,profileMap,windowHours,deps.skillValues)}:null}:null;
   const slots=win.result.slots;
   for(let i=0;i<29;i++){
    const w=slots[i],ref=ctx.clock.windows[i];
    if(w.day!==ref.day||w.slot!==ref.slot||
     w.source!==ref.source||w.startsAt!==ref.startsAt||
     w.endsAt!==ref.endsAt)return fail('TIMELINE_MISMATCH');
    if(unknown&&i===0){
     if(w.team.length!==0)return fail('PREVIOUS_SLEEP_MUST_BE_UNOBSERVED');
     continue;
    }
    if(!five(w.team.map(x=>/^p\d+$/.test(x)?Number(x.slice(1)):-1)))
     return fail('INVALID_REAL_TEAM');
    // Slot zero is the previous Sunday, outside the newly proposed week.
    if(i>0&&!legalSpecialTeam(w.team.map(id=>Number(id.slice(1)))))
     return fail('SPECIAL_TEAM_LIMIT');
   }
   for(let day=0;day<7;day++){
    const [morning,noon,evening,night]=slots.slice(day*4+1,day*4+5);
    if(morning.team[4]!==win.pair[0]||win.pair[1]!==null&&morning.team[3]!==win.pair[1]||
     noon.team[4]!==win.pair[0]||evening.team[4]!==win.pair[0]||
     noon.team.includes(win.pair[1])||evening.team.includes(win.pair[1])||
     night.team.join('|')!==nights[day].map(i=>'p'+i).join('|'))
     return fail('DAYTIME_HEALER_OR_SLEEP_POLICY');
   }
   return Object.freeze({status:'PROVISIONAL',generation:'v209/2',
    stage:'F4_C_INTEGRATED_V112',eventId:ctx.eventId,weekStart:ctx.weekStart,
    sourceCommit:prepared.sourceCommit,
    conditionRevision:ctx.conditionRevision,inventoryRevision:ctx.inventoryRevision,
    planningBasis:JSON.stringify([ctx.fields,ctx.player,ctx.savedBerrySetup??null,ctx.autoSleep,null,
  ...(ctx.preparationSkillBasis?[ctx.preparationSkillBasis]:ctx.openingPotExtra?[ctx.openingPotExtra]:[])]),
    openingSeed:[input.openingPotExtra??0,input.openingTastyExtra??0],
    selectedPrimary:win.pair[0],selectedSecondary:win.pair[1],
    candidatePairsChecked:pairGroup.length+soloGroup.length,
    ...(strategyComparison?{strategyComparison}:{}),
    ...(healerComparison?{healerComparison}:{}),
    candidateStrategy:v125?'V125_DIVERSE_STRATEGY_SCREEN':'LEGACY_WEIGHTED',
    favoriteTypes:favorite,previousWeekCarryUnknown:unknown,
    autoSleep:ctx.autoSleep===true,
    healerRecoveryProxyPoints:win.recoveryProxyPoints,
    healerCoverageScenario:win.coverage,
    expectedEnergy:win.result.energyExpected,
    ingredientMagnetReferenceExpected:win.result.ingredientMagnetReferenceExpected||0,
    ingredientMagnetUnpricedExpected:win.result.ingredientMagnetUnpricedExpected||0,
    rankingEnergyProxy:win.score,
    officialEffectsExcluded:ctx.fields.source!=null&&!m1,
    ...(m1?{m1Reference:true,eventSourceId:event.sourceId,
     eventDishMultiplier:event.dish}:{}),
    ...(event?.unmodeled?.length?{eventOmissions:event.unmodeled}:{}),
    slots:slots.map(s=>({day:s.day,slot:s.slot,source:s.source,
     startsAt:s.startsAt,endsAt:s.endsAt,team:[...s.team],
     recipeId:Object.hasOwn(s,'cookedRecipeId')?s.cookedRecipeId:s.recipeId??null,
     ...(s.potChance!==undefined?{potChance:s.potChance}:{}),
     ...(s.foodChance!==undefined?{foodChance:s.foodChance}:{}),
     ...(s.energyForecast?{energyForecast:s.energyForecast}:{})})),
    // Only the user may adopt after seeing the review; not yet certified.
    canAdopt:true,weeklyEnergyCertified:false,
    officialEventEnergyCertified:false,writesSavedData:false,
    scopeNote:m1?'Lv70料理・大成功確率・料理チャンスの発動期待値と、確認済みのイベント倍率を考慮する軽量週間参考計算。特殊イベントの未評価効果やげんき実測は含まない':
     v125?'きのみ・食材・料理・スキル候補を保護した限定探索。未評価のスキル効果・げんき実測は含まない':
     '20食材/81料理の限定探索。主副ヒーラーのきのみと回復を含む参考シナリオ'});
  }catch(_){return fail('INVALID_INTEGRATED_PROPOSAL_INPUT');}
 }
 return Object.freeze({generation:'v209/2',favorites,propose,rankingScore,selectNight,
  assessHealer,healerPairQuality,collectPair,shortlistHealerPairs,soloHealerCandidates,plannedDaytimeRecovery,improve});
});
