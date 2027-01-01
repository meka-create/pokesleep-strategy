/* One selected anchor. Replay only the interval since its adoption.
 * IDs in persisted states belong to the Box ledger. No past row is ranked.
 */
(function(root){
 'use strict';
 const store=root.PokeF4CRealStoreV112,engine=root.PokeEnergyState;
 const zero=()=>({berry:0,meal:0,skill:0});
 const basis=ctx=>store.stamp([ctx.fields,ctx.player,ctx.savedBerrySetup]);
 function finish(plan,ctx,dict){
  const week=plan.individualWeek;
  if(week?.method!=='individual-week-v1')return plan;
  const a=week.anchor??{at:Date.parse(ctx.clock.startsAt),tap:0,period:'週間',before:zero(),
   bag:Object.fromEntries(Object.entries(dict).map(([k,label])=>[k,ctx.inventoryValues[label]]))};
  const data={v:1,method:week.method,...a,basis:basis(ctx),energy:week.energy,effects:week.effectCodes};
  const result={...plan,individualForecast:{...data,check:store.forecastKey(plan,data)}};
  if(!store.selectedForecast(result))throw Error('BAD_SELECTED_FORECAST');
  return result;
 }
 // A missing individual history can still have a verified F5 projection.
 // Take one midpoint per stratum for discrete pot capacity. Preserve the
 // conditional 0..70 percentage-point distribution within that branch.
 function fromOdds(snapshot,kernel){
  const branches=snapshot.link??[[1,snapshot.pot,snapshot.tasty]];
  const bucket=[];let end=0;
  for(const [weight,pots,tasty] of branches)for(const [pot,mass] of pots){
   if(weight*mass<=0)continue;
   end+=weight*mass;
   bucket.push({end,pot,tasty});
  }
  if(!bucket.length||Math.abs(end-1)>1e-6)throw Error('F5_COOKING_ODDS');
  const base=kernel.initial({potExtra:0,tastyExtra:0});
  return Array.from({length:12},(_,i)=>{
   const b=bucket.find(x=>x.end>(i+.5)/12);
   return {actors:[],pot:b.pot,cooking:{...base,tastyDistribution:b.tasty}};
  });
 }
 function projection(opening,deps){
  const odds=opening.potOdds;
  return fromOdds({pot:[...odds],tasty:opening.tasty.tastyDistribution,
   link:odds.link?deps.m1Lite.packLink(odds):null},deps.cookingSkills);
 }
 // Apply a new observation at its own timestamp, after already paid work.
 // A later observation must never modify an earlier meal or uncollected helps.
 // F5 flow uses stable keys. Use its projection only for the first
 // remaining-only boundary. Subsequent cuts carry each of the 12 series.
 function projectedFlow(flow,identity,unknown){
  const miss={};
  for(const [key,value] of Object.entries(flow?.miss??{})){
   const i=identity.byId.get(key);
   if(!Number.isInteger(i))throw Error('ANCHOR_ACTOR');
   miss['p'+i]=value;
  }
  return {zone:flow?.zone,unknown:flow?.unknown??unknown,miss};
 }
 function checkpoint(s){
  const actors=Object.entries(s.members).map(([id,m])=>{
   const row=[id,m.points,m.ms,m.helps,s.held[id]??null,m.run];
   // Optional tail stays with the actor through both stable-ID mappings.
   if(m.miss!=null||m.priceSum!=null)row.push(m.miss??null,m.priceSum??null);
   return row;
  });
  return {pot:s.pot,cooking:s.cooking,actors,...(s.zone?{zone:s.zone}:{}),...(s.unknown?{unknown:true}:{})};
 }
 function elapsed(env,seed,at,updates,repeated,zone){
  const {pot,chance,potFrom,tastyFrom}=updates;
  const cuts=new Set([at]);
  // Input is in tenths of a percent. Apply after settling the prefix;
  // a repeated revision must not erase later Psystrike gains.
  const zoneAt=zone&&Math.max(env.anchor.at,Date.parse(zone.at));
  if(zone)cuts.add(zoneAt);
  if(pot!==null)cuts.add(potFrom);
  if(chance!==null)cuts.add(tastyFrom);
  let state;
  for(const end of [...cuts].sort((a,b)=>a-b)){
   state=engine.run(env,{seed,start:state?.at,state,end});
   if(zone&&end===zoneAt)state.zone=zone.value===null?undefined:env.collection.zoneSeed(zone.value);
   if(pot!==null&&end===potFrom)state.pot=repeated?.[seed].pot??pot;
   if(chance!==null&&end===tastyFrom)state.cooking=repeated?.[seed].cooking??
    env.kernel.initial({potExtra:0,tastyExtra:chance});
  }
  return state;
 }
 function resume({ctx,input,deps,old,identity,saved,initial,index,at,early,opening,breakfast,forecastHistory}){
  const a={at,tap:ctx.clock.windows.flatMap(w=>w.collectionTimes).filter(t=>Date.parse(t)<=at).length,
   bag:input.initialInventory,firstMeal:initial&&index>0,
   period:initial?(at===Date.parse(ctx.clock.startsAt)?'週間':'作戦期間'):'残期間',before:zero(),
   origin:at,approximate:true,parent:saved?.revision??null};
  const prior=store.selectedForecast(saved);
  if(!prior||prior.basis!==basis(ctx)||ctx.boxUpdated||early&&!saved.earlyBreakfast){
   if(saved)Object.assign(a,forecastHistory(saved,prior,at,breakfast));
   return a;
  }
  const id=key=>{
   if(!identity.byId.has(key))throw Error('ANCHOR_ACTOR');
   return 'p'+identity.byId.get(key);
  };
  const anchor={...prior,states:prior.states?.map(s=>({...s,actors:s.actors.map(([key,...rest])=>[id(key),...rest])}))};
  const config=engine.prepare({...input,openingPotExtra:saved.openingSeed[0],openingTastyExtra:saved.openingSeed[1]},ctx,deps);
  const slots=old.map((w,i)=>{
   // A settled dish is history even if its lineup is still in the future.
   // Remove it before reservation, collection and fixed-menu replay.
   if(w.slot==='morning'&&saved.earlyDays&(1<<w.day))return {...w,recipeId:null};
   return anchor.firstMeal&&i===saved.anchorIndex?{...w,breakfastUsed:saved.breakfastUse?.used}:w;
  });
  // An adopted remaining-only start stores these odds already in
  // anchorEffects. Rebuild them on the next update without a schema change.
  const cookingStart=!anchor.states&&saved.anchorAt&&!anchor.firstMeal?
   fromOdds(saved.anchorEffects,deps.cookingSkills):null;
  const startFlow=!anchor.states&&saved.anchorAt?
   projectedFlow(saved.anchorEffects?.flow,identity,Number.isInteger(saved.firstAnchorIndex)):null;
  const zone=ctx.zone&&ctx.zone.revision!==saved.anchorEffects?.flow?.revision?ctx.zone:null;
  const env=engine.schedule({...config,anchor,replayEnd:at===anchor.at?0:at,startFlow,cookingStart,labels:deps.master.ingredients,early:!!saved.earlyBreakfast,
   skipBefore:saved.anchorIndex??0,blankUntil:saved.firstAnchorIndex??1},slots);
  Object.assign(a,forecastHistory(saved,prior));
  a.approximate=!!prior.approximate;
  const u=opening.updates;
  const repeated=u.repeat&&(u.pot!==null||u.chance!==null)?projection(opening,deps):null;
  const settled=breakfast?.transition&&breakfast.day>0?old[breakfast.target]:null;
  if(settled)a.before.meal+=settled.energyForecast.instant.meal;
  a.states=Array.from({length:12},(_,seed)=>{
   const s=elapsed(env,seed,at,u,repeated,zone);
   if(settled){
    if(u.pot===null)s.pot=0;
    if(u.chance===null)s.cooking=settled.recipeId?
     deps.cookingSkills.cook(s.cooking,{baseEnergy:1,successEnergy:2,day:settled.day,useCritical:true}).state:
     deps.cookingSkills.initial({potExtra:0,tastyExtra:0});
   }
   if(s.tap!==a.tap)throw Error('ANCHOR_TAP');
   for(const k in s.energy)a.before[k]+=s.energy[k]/12;
   return checkpoint(s);
  });
  return a;
 }
 function compare(args){
  const {ctx,input,deps,old,initial,index,early,best,others,replay,rank}=args;
  const anchor=resume(args);
  const startFlow=anchor.states?null:projectedFlow(args.opening.flow,args.identity,initial);
  const period={anchor,early,startFlow,cookingStart:!initial&&!anchor.states?projection(args.opening,deps):null,skipBefore:index,blankUntil:args.saved?.firstAnchorIndex??(initial?index:1),
   editFrom:index+Number(!initial),labels:deps.master.ingredients};
  const full=path=>({path,slots:[...old.slice(0,index),...path.slots]});
  const entry=r=>({original:r,pair:[r.primary,r.secondary],solo:r.soloOption,result:full(r.winner)});
  const result=root.PokeWeekComparison.choose({input,ctx,deps,period,win:entry(best),group:others.map(entry),
   replay:slots=>{const path=replay(slots.slice(index));return path&&full(path);},
   rank:(r,e)=>rank(r.path,e)});
  const picked=result.selection;
  const forecast={...result.forecast,anchor};
  return {best:{...(picked.original??best),winner:picked.result.path,
   recoveryProxyPoints:picked.recoveryProxyPoints??picked.original?.recoveryProxyPoints??best.recoveryProxyPoints},forecast};
 }
 root.PokeEnergyAnchor=Object.freeze({compare,finish});
})(globalThis);
