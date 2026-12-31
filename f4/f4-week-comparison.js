/* F4 and F5 bounded comparison. The old winner is always row zero.
 * One immutable cooked menu per plan, same seed per actor/tap for all plans.
 */
(function(root){
 'use strict';
 const engine=root.PokeEnergyState;
 const hours=3600000, count=12, limit=14;
 const sum=o=>Object.values(o).reduce((n,x)=>n+x,0);
 const mean=a=>a.reduce((v,x)=>v+x,0)/a.length;
 const token=s=>s.map(w=>w.team.join(',')+'/'+w.recipeId).join('|');
 const recipe=w=>Object.hasOwn(w,'cookedRecipeId')?w.cookedRecipeId:w.recipeId;
 const power=p=>{
  const r=p.ratesByTeammateBonus[0];
  return (r.berryEnergyPerHelp+sum(r.ingredientCountsPerHelp)*10)/r.helpSeconds;
 };
 function policyFor(entry,profiles,deps){
  return deps.healerPolicy.validate({profiles,primaryHealerId:entry.pair[0],
   secondaryHealerId:entry.pair[1],sleepScore:100,soloBonusCounts:entry.solo?.eligibleBonusCounts,
   legalSpecialTeam:deps.skillValues.legalSpecialTeam});
 }
 function validate(entry,slots,env,pool,ctx,deps){
  const rule=policyFor(entry,pool,deps);
  if(rule.status!=='POLICY_READY')return false;
  const allowed=new Set(pool.map(p=>p.id));
  return slots.slice(env.editFrom??1).every((w,i)=>{
   const ids=w.team,team=ids.map(id=>env.profiles.get(id));
   if(ids.length!==5||new Set(ids).size!==5||team.some(p=>!p)||!env.values.legalSpecialTeam(team))return false;
   if(w.slot==='sleep')return ctx.autoSleep?ids.every(id=>allowed.has(id)):
    ids.join()===env.input.nightTeams[w.day].join();
   const n=w.slot==='morning'&&entry.pair[1]!==null?3:4;
   return ids.every(id=>allowed.has(id))&&deps.healerPolicy.makeTeam(rule,w.slot,ids.slice(0,n)).team?.join()===ids.join();
  });
 }
 // Use the entire eligible roster, before the legacy filler shortlist.
 function supplement(win,pool,env,ctx,deps,add,reason){
  const rule=policyFor(win,pool,deps);
  const ordered=pool.slice().sort((a,b)=>power(b)-power(a)||a.id.localeCompare(b.id));
  const fillers=ordered.filter(p=>!p.sleepOnly&&!p.healerRole&&p.id!==win.pair[0]);
  const find=fn=>fillers.find(p=>fn(p)&&!env.profiles.get(p.id).unsupported);
  const link=code=>find(p=>p.skillCode===code)??fillers.find(p=>p.skillCode===code);
  const pulse=link(engine.effects.PULSE),meteor=link('Berry Burst (Draco Meteor)');
  const eligible=fillers.filter(p=>!p.specialTeamMember&&!env.profiles.get(p.id).unsupported);
  const base=win.result.slots;
  // Preserve existing general seats first. Solo recovery can require a specific HB count.
  function daytime(label,required,removeLinks){
   if(required.some(p=>!p)){reason(label,'INELIGIBLE_OR_ABSENT');return;}
   if(required.some(p=>env.profiles.get(p.id).unsupported)){reason(label,'UNSUPPORTED_INPUT');return;}
   const forced=required.map(p=>p.id);
   let touched=0,impossible=0,requiredSlots=0;
   const slots=base.map((w,i)=>{
    if(i<(env.editFrom??1)||w.slot==='sleep')return w;
    const n=w.slot==='morning'&&win.pair[1]!==null?3:4;
    requiredSlots++;
    // Upper bound includes unsupported and special fillers. Only a proven
    // shortage is infeasible. A failed search with enough seats is unresolved.
    if(removeLinks&&forced.length+rule.fillerIds.filter(id=>!forced.includes(id)&&
     !(n===3&&id===win.pair[1])&&![380,381].includes(env.profiles.get(id).speciesId)).length<n){
     impossible++;return w;
    }
    const old=w.team.slice(0,n);
    const rest=[...new Set([...old,...eligible.map(p=>p.id)])].filter(id=>{
     const p=env.profiles.get(id);
     return !forced.includes(id)&&!(n===3&&id===win.pair[1])&&
      !(removeLinks&&[380,381].includes(p.speciesId))&&!env.profiles.get(id).unsupported;
    });
    const tail=rest.filter(id=>!env.profiles.get(id).specialTeamMember);
    for(const order of [rest,tail,tail.slice().sort((a,b)=>Number(env.profiles.get(b).helpingBonus)-Number(env.profiles.get(a).helpingBonus))]){
     const ids=[...forced,...order].slice(0,n);
     const built=deps.healerPolicy.makeTeam(rule,w.slot,ids);
     if(built.status==='TEAM_READY'&&env.values.legalSpecialTeam(built.team.map(id=>env.profiles.get(id)))){
      touched++;return {...w,team:built.team};
     }
    }
    return w;
   });
   if(impossible)reason(label,'INSUFFICIENT_FILLERS',impossible);
   if(!requiredSlots){reason(label,'NO_OPEN_DAY');return;}
   if(impossible===requiredSlots)return;
   if(!touched||removeLinks&&touched+impossible!==requiredSlots){reason(label,'NOT_GENERATED');return;}
   add(impossible?label+'-partial':label,win,slots);
  }
  if(pulse||meteor){
   daytime('neither',[],true);daytime('pulse',[pulse],true);
   daytime('meteor',[meteor],true);daytime('linked',[pulse,meteor],true);
  }
  for(const kind of ['self','cheer']){
   const p=find(x=>env.profiles.get(x.id).kind===kind);
   if(p)daytime(kind,[p],false);
  }
  if(!ctx.autoSleep){reason('night','MANUAL_ORDER_LOCKED');return;}
  const dark=ordered.find(p=>env.profiles.get(p.id).kind==='drain');
  const usable=ordered.filter(p=>!p.specialTeamMember&&!env.profiles.get(p.id).unsupported);
  function nights(label,include){
   let changed=0;
   const slots=base.map((w,i)=>{
    if(i<(env.editFrom??1)||w.slot!=='sleep'||!i||i===28)return w;
    const next=base[i+1].team,previous=base[i-1].team;
    const protect=next.filter(id=>previous.includes(id)&&!env.profiles.get(id).specialTeamMember);
    const ids=[...new Set([...(include?[include.id]:[]),...protect,...usable.map(p=>p.id)])].slice(0,5);
    if(ids.length!==5)return w;
    changed++;return {...w,team:ids};
   });
   if(changed)add(label,win,slots);else reason(label,'NOT_GENERATED');
  }
  nights('rest',null);if(dark)nights('drain',dark);
 }
 function changes(slots){
  let switches=0,replacements=0;
  for(let i=2;i<slots.length;i++){
   const added=slots[i].team.filter(id=>!slots[i-1].team.includes(id)).length;
   if(added)switches++;
   replacements+=added;
  }
  return {switches,replacements};
 }
 function measure(env,opt){
  const s=engine.run(env,opt),byId={};
  for(const [id,a] of Object.entries(s.members))byId[id]={low:a.low/hours,day:a.day/hours,
   high:a.high/hours,longest:a.longest/hours,ratio:a.day?a.low/a.day:0};
  const low=Object.values(byId).reduce((n,x)=>n+x.low,0);
  return {energy:s.energy,total:sum(s.energy),low,byId,activity:s.activity,meals:s.meals,casts:s.casts};
 }
 function summarize(runs){
  const rows=runs.map(r=>r.byId),ids=Object.keys(rows[0]);
  const byId=Object.fromEntries(ids.map(id=>[id,Object.fromEntries(Object.keys(rows[0][id]).map(k=>[k,mean(rows.map(r=>r[id][k]))]))]));
  const energy=Object.fromEntries(['berry','meal','skill'].map(k=>[k,mean(runs.map(r=>r.energy[k]))]));
  const bad=[...runs].sort((a,b)=>b.low-a.low).slice(0,Math.ceil(runs.length/4));
  const meals=runs[0].meals.map((_,i)=>Object.fromEntries(['cooked','food','pot','none'].map(k=>[k,runs.filter(r=>r.meals[i]===k).length])));
  return {energy,total:sum(energy),byId,low:mean(runs.map(r=>r.low)),downside:mean(bad.map(r=>r.low)),meals};
 }
 // Only compare deterioration in matching seats in time (same ID, same interval).
 function risk(base,row){
  const shared={},delta=[],extra=new Set(),out=new Set();
  row.runs.forEach((r,n)=>{
   const b=base.runs[n];delta.push(r.total-b.total);
   r.activity.forEach((window,i)=>{
    const prior=b.activity[i];
    for(const id in window){
     if(Object.hasOwn(prior,id))shared[id]=(shared[id]||0)+(window[id]-prior[id])/count;
     else extra.add(id);
    }
    for(const id in prior)if(!Object.hasOwn(window,id))out.add(id);
   });
  });
  const gain=mean(delta),se=Math.sqrt(delta.reduce((a,x)=>a+(x-gain)**2,0)/(count*(count-1)));
  const a=row.summary,b=base.summary;
  const burden=Math.max(0,a.switches-b.switches)+Math.max(0,a.replacements-b.replacements)/4;
  const worst=Math.max(0,...Object.values(shared));
  const continuing=Object.keys(shared).filter(id=>a.byId[id].day===b.byId[id].day&&!extra.has(id)&&!out.has(id));
  const prolonged=continuing.some(id=>a.byId[id].longest>b.byId[id].longest+2&&
   a.byId[id].ratio>b.byId[id].ratio+.025);
  const marginLost=continuing.some(id=>a.byId[id].high+6<b.byId[id].high);
  // Conservative policy thresholds, not observed player tolerances. No energy penalties.
  const threshold=Math.max(2*se,b.total*(.004+.001*burden));
  const reason=prolonged||worst>2||a.low>b.low+5?'REGULAR_DEFICIT':
   a.downside>b.downside+8?'DOWNSIDE':gain<=threshold*(marginLost?1.5:1)?(gain<0?'LOWER_ENERGY':'UNCERTAIN'):'ADVANTAGE';
  return {gain,se,threshold,worst,prolonged,marginLost,shared,added:[...extra],removed:[...out],reason};
 }
 function choose({input,ctx,deps,win,group,replay,rank,period}){
  const t=()=>root.performance?.now?.()??Date.now(),start=t();
  const config=engine.prepare(input,ctx,deps),pool=input.automaticProfiles??input.profiles;
  if(period)Object.assign(config,period);
  const entries=[],issues=[],seen=new Map();
  if(ctx.excludedIndices?.size)issues.push({label:'automatic',reason:'EXCLUDED',count:ctx.excludedIndices.size});
  const unsupported=pool.filter(p=>config.profiles.get(p.id).unsupported);
  if(unsupported.length)issues.push({label:'roster',reason:'UNSUPPORTED_INPUT',count:unsupported.length});
  if(pool.some(p=>p.sleepOnly))issues.push({label:'daytime',reason:'SLEEP_ONLY'});
  const reason=(label,reason,count)=>issues.push({label,reason,count});
  let replayMs=0;
  function add(label,entry,changed){
   const proposed=(changed??entry.result.slots).map(w=>({...w,recipeId:recipe(w)}));
   const key=token(proposed);
   if(seen.has(key)){seen.get(key).labels.push(label);return;}
   if(entries.length>=limit){reason(label,'LIMIT');return;}
   if(!validate(entry,proposed,config,pool,ctx,deps)){reason(label,'INVALID_TEAM');return;}
   if(changed){
    const at=t();
    const result=replay(proposed);
    replayMs+=t()-at;
    if(!result){reason(label,'REPLAY_FAILED');return;}
    if(!period)root.PokeCollection.seal(result.slots);
    const rating=rank(result,entry);
    if(!rating||!Number.isFinite(rating.score)){reason(label,'INVALID_ROLE');return;}
    entry={pair:entry.pair,solo:entry.solo,result,...rating};
   }
   const slots=entry.result.slots.map(w=>({...w,recipeId:recipe(w)}));
   const fixed=token(slots);
   if(seen.has(fixed)){seen.get(fixed).labels.push(label);return;}
   if(slots.slice(config.skipBefore??0).some(w=>w.team.some(id=>config.profiles.get(id)?.unsupported))){
    if(label==='current')throw Error('CURRENT_UNSUPPORTED');
    reason(label,'UNSUPPORTED_INPUT');return;
   }
   const env=engine.schedule(config,slots);
   const item={labels:[label],entry,env};
   entries.push(item);seen.set(fixed,item);seen.set(key,item);
  }
  add('current',win);
  if(!entries.length)throw Error('CURRENT_TEAM_INVALID');
  supplement(win,pool,config,ctx,deps,add,reason);
  if(issues.some(x=>['linked','meteor','pulse','neither'].includes(x.label.split('-')[0])&&!['INELIGIBLE_OR_ABSENT','INSUFFICIENT_FILLERS','NO_OPEN_DAY'].includes(x.reason))){
   throw Error('LINK_CONTRAST_INCOMPLETE:'+JSON.stringify(issues));
  }
  for(const e of group)add(e.solo?'solo':'healers',e);
  const baseline=entries[0],at=t();
  for(const row of entries){
   row.runs=Array.from({length:count},(_,seed)=>measure(row.env,{seed}));
   row.summary={...summarize(row.runs),...changes(row.env.slots)};
   const stress=measure(row.env,{seed:0,stress:true});
   row.summary.forced={total:stress.total,low:stress.low};
   if(row!==baseline)row.summary.comparison=risk(baseline,row);
  }
  let best=baseline;
  for(const row of entries.slice(1)){
   if(row.summary.comparison.reason==='ADVANTAGE'&&row.summary.total>best.summary.total)best=row;
  }
  const sensitivity=[];
  if(best!==baseline){
   const kinds=new Set([baseline,best].flatMap(row=>row.env.teams.flat().map(p=>p.kind)));
   for(const [kind,variant] of [['pulse','inclusive'],['cheer','uniform'],['party','decimal'],[null,'reverse'],...(period?.anchor.approximate?[[null,'lowStart']]:[])]){
    if(kind&&!kinds.has(kind))continue;
    const check=row=>({runs:Array.from({length:count},(_,seed)=>measure(row.env,{seed,variant}))});
    const b=check(baseline),a=check(best);
    b.summary={...summarize(b.runs),...changes(baseline.env.slots)};
    a.summary={...summarize(a.runs),...changes(best.env.slots)};
    const result=risk(b,a);
    sensitivity.push({variant,gain:result.gain,reason:result.reason});
    if(result.reason!=='ADVANTAGE'){best=baseline;break;}
   }
  }
  const evaluationMs=t()-at;
  const selected=entries.indexOf(best);
  const rows=entries.map(({labels,entry,summary},i)=>({labels,pair:entry.pair,
   decision:i===selected?'SELECTED':summary.comparison?.reason==='ADVANTAGE'?
    (selected?'OTHER_ADVANTAGE':'SENSITIVE'):summary.comparison?.reason??'REPLACED',
   ...summary}));
  const effectCodes=[...new Set(best.env.teams.flat().map(p=>p.kind).filter(Boolean))];
  const picked=best.entry;
  const selection=period?picked:best===baseline?win:{...picked,selectedNights:Array.from({length:7},(_,i)=>
   picked.result.slots[4+4*i].team.map(id=>Number(id.slice(1))))};
  return {selection,forecast:{method:'individual-week-v1',selected,rows,issues,sensitivity,
   period:[period?ctx.inventorySavedAt:ctx.clock.startsAt,ctx.clock.endsAt],evaluatedUntil:ctx.clock.evaluationEndsAt,
   reason:selected?'STABLE_GAIN':rows.length===1?'NO_ALTERNATIVE':sensitivity.length?'SENSITIVE':'KEEP_CURRENT',
   energy:best.summary.energy,total:best.summary.total,effectCodes,
   resume:{week:ctx.weekStart,seedRange:[0,count-1],initialPoints:100,opening:[input.openingPotExtra,input.openingTastyExtra]},
   timing:{replayMs,evaluationMs,additionalMs:t()-start}}};
 }
 root.PokeWeekComparison=Object.freeze({choose,risk,measure,limit});
})(globalThis);
