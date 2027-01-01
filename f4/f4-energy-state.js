/* Individual activity ledger. Time in UTC ms, energy in points, food in items.
 * No Box writes. Only a scheduled tap can settle inventory and skill stock.
 * A checkpoint at a tap is AFTER settlement. Resting members keep their state.
 */
(function(root){
 'use strict';
 const clockUnit=600000, hour=3600000;
 const PULSE='Energizing Cheer S (Heal Pulse)',DREAM='Charge Strength M (Bad Dreams)';
 const ALL='Energy for Everyone S',SELF='Charge Energy S',CHEER='Energizing Cheer S';
 const LUNAR='Energy for Everyone S (Lunar Blessing)';
 const effects=new Map([[PULSE,'pulse'],[ALL,'party'],[SELF,'self'],[CHEER,'cheer'],[DREAM,'drain'],[LUNAR,'lunar']]);
 const {MOON,NUZZLE,MINUS}=root.PokeF1SkillValues;
 effects.set(MOON,'moon');effects.set(NUZZLE,'nuzzle');effects.set(MINUS,'minus');
 // Only the verified party heal. No item credit or ordinary All decimal variant.
 effects.set('Energy for Everyone S (Berry Juice)','party');
 const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
 const requireValue=(ok,reason)=>{if(!ok)throw Error(reason);};
 const rateFor=(p,hb)=>p.ratesByTeammateBonus[hb-Number(p.helpingBonus)];
 // Index by anonymous roster ID, never by position in a filtered roster.
 function traits(row,deps){
  const {natures,subskills}=deps.snapshot.dictionaries;
  const norm=deps.legal.norm;
  const nature=Object.keys(natures).find(k=>norm(natures[k])===norm(row.nature));
  if(!nature||row.mint!=null&&typeof row.mint!=='boolean')return null;
  const recovery=row.mint?1:['Lonely','Hasty','Mild','Gentle'].includes(nature)?.88:
   ['Bold','Relaxed','Impish','Lax'].includes(nature)?1.2:1;
  const bonus=subskills['Energy Recovery Bonus'];
  if(!bonus)return null;
  return {recovery,bonus:[10,25,50,70,80].some(l=>l<=row.level&&norm(row['lv'+l])===norm(bonus))};
 }
 // Stable order for bounded search. Duplicate rows keep separate states and
 // occurrence streams. The storage ledger remains authoritative on mutation.
 function rosterKeys(ctx){
  const counts=new Map();
  return ctx.privateBoxRows.map((row,i)=>{
   // Canonicalize the simulation key only. Keep the ledger and row untouched.
   const normalized=row.mint==null?{...row,mint:false}:row;
   const key=JSON.stringify([row.nickname,Object.keys(normalized).sort().map(k=>[k,normalized[k]])]);
   const group=Number(!!ctx.excludedIndices?.has(i))+key;
   const occurrence=counts.get(group)||0;
   counts.set(group,occurrence+1);
   let stream=2166136261;
   for(let j=0;j<group.length;j++)stream=Math.imul(stream^group.charCodeAt(j),16777619);
   return {i,key:group,stream:(stream+occurrence)|0};
  });
 }
 function ordered(ctx){
  const collate=new Intl.Collator('en',{numeric:true});
  return rosterKeys(ctx).sort((a,b)=>collate.compare(a.key,b.key)||(a.key<b.key?-1:a.key>b.key?1:0)).map(x=>x.i);
 }
 // Stable paired draws: unrelated actors cannot shift an existing draw.
 function draw(seed,tap,id,channel){
  let x=Math.imul(seed+1,0x9e3779b1)^Math.imul(tap+1,0x85ebca6b)^Math.imul(id,0xc2b2ae35)^Math.imul(channel+1,0x27d4eb2d);
  x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
 }
 function canonicalSearch(ctx,options,execute){
   const order=ordered(ctx);
   if(order.every((v,i)=>v===i))return execute(ctx,options);
   const inverse=new Map(order.map((v,i)=>[v,i]));
   const canonical={...ctx,privateBoxRows:order.map(i=>ctx.privateBoxRows[i]),
    excludedIndices:new Set(Array.from(ctx.excludedIndices??[],i=>inverse.get(i)))};
   const plan=execute(canonical,{...options,manualNights:options.manualNights?.map(team=>team?.map(i=>inverse.get(i))??null)},order,inverse);
   if(plan.status!=='PROVISIONAL')return plan;
   const id=x=>typeof x==='string'&&/^p\d+$/.test(x)?'p'+order[Number(x.slice(1))]:x;
   const restore=x=>Array.isArray(x)?x.map(restore):x&&typeof x==='object'?
    Object.fromEntries(Object.entries(x).map(([k,v])=>[id(k),restore(v)])):id(x);
   return Object.freeze({...plan,selectedPrimary:id(plan.selectedPrimary),selectedSecondary:id(plan.selectedSecondary),
    slots:restore(plan.slots),...(plan.strategyComparison?{strategyComparison:restore(plan.strategyComparison)}:{}),
    ...(plan.individualWeek?{individualWeek:restore(plan.individualWeek)}:{})});
 }
 function fresh(){return {points:100,ms:0,helps:0,low:0,high:0,day:0,run:0,longest:0};}
 function advance(a,ms,day,seconds){
  while(ms>0){
   const p=a.points,factor=p>80?.45:p>60?.52:p>40?.58:p>0?.66:1;
   const edge=p>80?80:p>60?60:p>40?40:0;
   const step=p>0?Math.min(ms,(p>=100?Math.floor(p-100)+1:Math.ceil(p-edge))*clockUnit-a.ms):ms;
   a.helps+=step/(1000*seconds*factor);
   if(day){
    a.day+=step;
    if(p>=100)a.high+=step;
    if(p<=80){a.low+=step;a.run+=step;a.longest=Math.max(a.run,a.longest);}
    else a.run=0;
   }else a.run=0;
   const total=a.ms+step;
   a.points=Math.max(0,p-Math.floor(total/clockUnit));a.ms=total%clockUnit;ms-=step;
  }
 }
 function wake(a,trait,count){
  a.points=Math.max(a.points,Math.min(trait.bonus?105:100,a.points+100*trait.recovery*(1+.14*count)));
 }
 function targets(kind,actor,team,state,random,variant){
  const pick=(list,k)=>list[Math.floor(random(k)*list.length)];
  if(kind==='self')return [actor];
  if(kind==='drain')return team.filter(p=>p.id!==actor.id&&p.pokemonType!=='dark');
  if(kind==='pulse'){
   const list=variant==='inclusive'?team:team.filter(p=>p.id!==actor.id);
   const first=pick(list,1);
   return [first,pick(list.filter(p=>p!==first),2)];
  }
  if(kind==='moon'){
   // Choose from pre-recovery points, even when the actor is selected twice.
   return random(3)<.5?[actor,...targets('cheer',actor,team,state,random,variant)]:[actor];
  }
  if(kind==='minus'&&!team.some(p=>p.id!==actor.id&&root.PokeF1SkillValues.isPartner(p.skillCode)))return [];
  if(kind==='cheer'||kind==='nuzzle'||kind==='minus'){
   const low=Math.min(...team.map(p=>state[p.id].points));
   const pool=variant!=='uniform'&&random(1)<.65?team.filter(p=>state[p.id].points===low):team;
   return [pick(pool,2)];
  }
  return team;
 }
 function settle(kind,amount,actor,team,state,random,variant){
  const group=targets(kind,actor,team,state,random,variant);
  return group.map(p=>{
   const a=state[p.id],before=a.points;
   a.points=kind==='drain'?Math.max(0,before-amount):Math.min(150,before+amount*p.trait.recovery);
   return {id:p.id,before,after:a.points};
  });
 }
 function prepare(input,ctx,deps){
  const {baseCore,skillValues:values,m1Lite:model,cookingSkills:kernel}=deps;
  const recipes=new Map(baseCore.normalizeRecipes(input.recipes).map(r=>[r.id,r]));
  const catalog=new Map(input.recipes.map(r=>[r.id,r]));
  const keys=rosterKeys(ctx);
  const profiles=new Map(input.profiles.map(p=>{
   const trait=traits(ctx.privateBoxRows[Number(p.id.slice(1))],deps);
   const code=p.skillCode,kind=effects.get(code);
   const effect=values.skillValue(code,p.selectedMainSkillLevel,{fieldBonusPercent:input.fieldBonus});
   const amount=kind==='drain'?12:kind?values.recoveryPoints(code,p.selectedMainSkillLevel,effect):0;
   const unsupported=!trait||
    effect.status==='INVALID_LEVEL'||effect.status==='UNSUPPORTED_SKILL'||
    effect.status==='CONTEXT_REQUIRED'&&code!==MOON&&!values.isBurst(p)&&!values.usesTeamHelps(p);
   return [p.id,{...p,stream:keys[Number(p.id.slice(1))].stream,trait,kind,amount,effect,unsupported}];
  }));
  return {input,collection:root.PokeCollection,clock:ctx.clock,profiles,values,model,kernel,recipes,catalog,
   foods:baseCore.FOOD,fillers:input.extraFoodStrength&&model.extraFoodPolicy(baseCore.FOOD,input.extraFoodStrength)};
 }
 function meal(env,s,index,dishId,proof=null){
  const {recipes,catalog,input,model,kernel,foods}=env;
  if(dishId===null)return 'none';
  const r=recipes.get(dishId),day=env.clock.windows[index].day;
  requireValue(r&&catalog.has(dishId),'UNKNOWN_RECIPE');
  if(r.size>model.potLimit(input.potCapacity,day===6,input.camp,s.pot))return 'pot';
  if(foods.some(k=>s.bag[k]<r.requirements[k]))return 'food';
  // F5's first cook already has an exact reviewed allocation. Do not
  // choose different extras when replaying against a later menu.
  let extra=0;
  if(proof){
   requireValue(sum(proof)<=model.potLimit(input.potCapacity,day===6,input.camp,s.pot),'OPENING_CAPACITY');
   for(const k of foods){
    const n=proof[env.labels[k]]??0,additional=n-r.requirements[k];
    requireValue(Number.isSafeInteger(n)&&additional>=0&&n<=s.bag[k],'OPENING_USAGE');
    s.bag[k]-=additional;extra+=additional*input.extraFoodStrength[k];
   }
  }else extra=env.fillers?env.fillers.consume(s.bag,env.reserve[index],r,new Map([[s.pot,1]]),input.potCapacity,day===6,input.camp):0;
  for(const k of foods)s.bag[k]-=r.requirements[k];
  const result=model.cook(s.cooking,catalog.get(dishId),input.fieldBonus,input.m1Event.dish,day,kernel,extra);
  requireValue(result.status==='COOKED','COOKING_STATE');
  s.cooking=result.state;s.pot=0;s.energy.meal+=result.energyExpected;
  return 'cooked';
 }
 // Probability is per item group, not a multiplier on the sampled amount.
 function drawFood(info,u){
  if(!info.probability)return info.pool[Math.floor(u*info.pool.length)];
  return info.pool.find((_,i)=>u<(i+1)*info.probability);
 }
 // The stock has already been sampled. Use a one-cast transition for
 // both components, never the probability distribution that generated it.
 const once={mean:1,cap:1,mass:[0,1]};
 function compound(env,s,actor,direct){
  const {collection:C,values:v,model}=env;
  const {skillCode:code,selectedMainSkillLevel:level,effect,id}=actor;
  if(code===v.BULK||code===v.FIRE){
   const delta=code===v.FIRE?effect.value:0;
   const next=model.grant(new Map([[s.pot,1]]),s.cooking,delta,v.compoundPoints(level),once);
   s.pot=next.potOdds.keys().next().value;s.cooking=next.tasty;
  }else if(code===v.ZONE){
   s.zone=C.advanceZone(s.zone,v.zoneStep(level),once,true);
  }else if(code===v.DISGUISE){
   const member=s.members[id];
   const proc=C.disguise(once,member.miss??(s.unknown?0:1),direct);
   member.miss=proc.S;
   return proc.extra;
  }
  return 0;
 }
 function cast(env,s,team,actor,n,grants,extra,opt){
  const {values,model,kernel,input}=env;
  const {skillCode:code,kind,amount,effect,id,selectedMainSkillLevel:level}=actor;
  const random=k=>draw(opt.seed,s.tap,actor.stream,10+n*10+k);
  const suppressed=kind&&kind!=='drain'&&opt.stress&&[10,12,15,18].includes((new Date(s.at).getUTCHours()+9)%24);
  if(suppressed&&kind!=='minus')return;
  const direct=values.isBurst(actor)?values.berryBurstEnergy(actor,team.reduce((v,p)=>v+(p===actor?0:p.berryEnergyPerItem),0),team):
   effect.unit?.startsWith('ENERGY_PER_ACTIVATION')?effect.value:0;
  const bonus=compound(env,s,actor,direct);
  s.energy.skill+=direct+bonus;
  const points=code===ALL&&opt.variant==='decimal'?({4:11.4,6:18.1}[level]??amount):amount;
  const recipients=kind&&!suppressed?settle(kind,points,actor,team,s.members,random,opt.variant):[];
  const helps=values.teamHelpQuantity(actor,team);
  if(helps)grants.push({actor,count:1,...(kind==='pulse'?{recipients:recipients.map(p=>p.id)}:{})});
  if(effect.unit==='POT_CAPACITY_DELTA'&&code!==values.FIRE)s.pot=Math.min(200,s.pot+effect.value);
  if(code==='Tasty Chance S')s.cooking=model.expectedTastyCast(s.cooking,level,{mass:[0,1],cap:1},1,values,kernel);
  if(effect.unit==='INGREDIENT_ITEMS'){
   const drawInfo=model.forecastDraw(actor,1,values,team);
   if(values.isIngredientMagnet(code)){
    // Uniform mean over the available catalog. Do not add a second reference score.
    for(const k of env.foods)extra[k]=(extra[k]||0)+effect.value/env.foods.length;
   }
   if(drawInfo){
    const k=drawFood(drawInfo,random(4));
    if(k!==undefined)extra[k]=(extra[k]||0)+drawInfo.amount*(random(5)<(drawInfo.double||0)?2:1);
   }
  }
  if(kind)s.casts[kind]=(s.casts[kind]||0)+1;
  if(opt.trace&&s.events.length<160)s.events.push({at:s.at,id,code,level,recipients,helps,direct,bonus,pot:s.pot,zone:s.zone?.mean,miss:s.members[id].miss});
 }
 function collect(env,s,team,w,i,opt){
  const {values,input,collection:C}=env,grants=[],extra={},stocks=[];
  const hb=team.filter(p=>p.helpingBonus).length;
  const wakeup=w.slot==='sleep',bonus=wakeup?team.filter(p=>p.trait.bonus).length:0;
  // First-success opportunity resets at the scheduled morning collection,
  // not on a swap, an observation or a new proposal.
  if(wakeup){
   s.unknown=false;
   for(const m of Object.values(s.members))delete m.miss;
  }
  // Prices for grants and burst are fixed before this tap's zone casts.
  if(s.zone?.mean)team=team.map(p=>C.reprice(p,C.zonePrice(p,input.fieldBonus,s.zone)));
  const food={},before=s.energy.berry;
  for(const p of team){
   const a=s.members[p.id],r=rateFor(p,hb),id=p.id;
   if(wakeup)wake(a,p.trait,bonus);
   const held=s.held[id]??={},prior=sum(held),items=r.berryItemsPerHelp+sum(r.ingredientCountsPerHelp);
   const eligible=items?Math.min(a.helps,Math.max(0,p.carryLimit-prior)/items):a.helps;
   // An observation can divide one collection. Use the price earned in
   // each subinterval, even though the stock is settled only at this tap.
   const unit=a.priceSum!=null&&a.helps?a.priceSum/a.helps:p.berryEnergyPerItem;
   s.energy.berry+=eligible*r.berryEnergyPerHelp*(unit===p.berryEnergyPerItem?1:unit/p.berryEnergyPerItem)+
    (a.helps-eligible)*(r.baseYield??r).berryCountPerBerryHelp*unit;
   delete a.priceSum;
   C.add(held,r.ingredientCountsPerHelp,eligible);
   C.add(food,r.ingredientCountsPerHelp,eligible);
   const cap=['Skills','All'].includes(p.skillSpecialty)?2:1;
   const {mass}=values.stockDistribution(eligible,r.skillProbabilityPerEligibleHelp,cap);
   const u=draw(opt.seed,s.tap,p.stream,0);
   const count=u<mass[0]?0:cap===1||u<mass[0]+mass[1]?1:2;
   stocks.push({p,count});a.helps=0;

  }
  const order=opt.variant==='reverse'?stocks.reverse():stocks;
  for(const {p,count} of order)for(let n=0;n<count;n++)cast(env,s,team,p,n,grants,extra,opt);
  const credit=grants.length?values.teamHelpYield(team,grants):null;
  if(credit){s.energy.berry+=credit.berry;C.add(extra,credit.food);}
  const next=w.endsAt===new Date(s.at).toISOString()?i+1:i;
  const dish=next>i?env.recipes.get(env.slots[next]?.recipeId):null;
  const ids=team.map(p=>p.id);
  C.collect(s.bag,s.held,ids,input.bagCapacity,env.reserve[i],input.extraFoodStrength,s.sold,dish?.requirements);
  const received=values.takeTeamHelpFood(s.bag,extra,input.bagCapacity);
  s.bag=received.inventory;s.overflow+=received.overflow;
  if(opt.trace)s.last={food,extra,additionalBerry:credit?.berry||0,berry:s.energy.berry-before};
 }
 // Only the committed prefix is bound. Later meals/teams may change at a new anchor.
 function schedule(config,slots){
  const {profiles,clock,collection:C}=config;
  requireValue(slots.length===clock.windows.length,'SCHEDULE_LENGTH');
  const teams=slots.map((w,i)=>{
   const ref=clock.windows[i];
   requireValue(w.startsAt===ref.startsAt&&w.endsAt===ref.endsAt&&w.team.length===(i&&(i>=(config.blankUntil??1)||w.team.length)?5:0)&&
    (ref.slot==='sleep'?w.recipeId===null:w.recipeId===null||config.recipes.has(w.recipeId)),'SCHEDULE_INVALID');
   // A replay needs actors only up to its cut. Subsequent proposals
   // validate the new active/future teams separately.
   if(i<(config.skipBefore??0)||Date.parse(w.startsAt)>=config.replayEnd)return [];
   return w.team.map(id=>{
    const p=profiles.get(id);
    requireValue(p&&!p.unsupported,'UNSUPPORTED_INPUT:'+id);
    return p;
   });
  });
  return {...config,teams,slots,reserve:C.reserves(config.foods,slots,config.recipes)};
 }
 function run(env,opt={}){
  const {clock,input,collection:C,teams,slots,foods}=env;
  const seed=opt.seed??0,limit=Date.parse(clock.evaluationEndsAt);
  const start=opt.start??env.anchor?.at??Date.parse(clock.startsAt),end=opt.end??Date.parse(clock.endsAt);
  requireValue(start>=Date.parse(clock.startsAt)&&start<=end&&end<=Date.parse(clock.endsAt),'TIME_RANGE');
  const prefix=t=>slots.filter(w=>Date.parse(w.startsAt)<=t).map(w=>[w.team,w.recipeId]);
  const s=opt.state?structuredClone(opt.state):{
   at:Date.parse(clock.startsAt),tap:0,seed,week:clock.weekStart,members:{},held:{},sold:{},overflow:0,
   energy:{berry:0,meal:0,skill:0},casts:{},activity:[],meals:[],events:[],
   bag:{...input.initialInventory},pot:input.openingPotExtra,
   cooking:env.kernel.initial({potExtra:0,tastyExtra:input.openingTastyExtra})};
  if(!opt.state&&env.anchor){
   // A legacy parent may supply only cooking odds, never invented actors.
   const a=env.anchor,checkpoint=a.states?.[seed]??env.cookingStart?.[seed];
   s.at=a.at;s.tap=a.tap;s.bag={...a.bag};
   const flow=env.startFlow;
   s.zone=checkpoint?.zone??flow?.zone;
   s.unknown=checkpoint?.unknown??flow?.unknown??false;
   if(flow?.miss)for(const [id,miss] of Object.entries(flow.miss))s.members[id]={...fresh(),miss};
   if(checkpoint){
    s.pot=checkpoint.pot;s.cooking=structuredClone(checkpoint.cooking);
    for(const [id,points,ms,helps,held,run,miss,priceSum] of checkpoint.actors){
     s.members[id]={...fresh(),points,ms,helps,run,miss:miss??s.members[id]?.miss,priceSum};
     if(held)s.held[id]={...held};
    }
   }
   if(a.firstMeal){
    const i=env.skipBefore,slot=slots[i];
    if(slot.recipeId!==null){
     requireValue(slot.breakfastUsed,'OPENING_PROOF');
     const result=meal(env,s,i,slot.recipeId,slot.breakfastUsed);
     requireValue(result==='cooked','OPENING_MEAL_UNCERTAIN');
     for(const k of foods)requireValue(Math.abs(a.bag[k]-s.bag[k]-(slot.breakfastUsed?.[env.labels[k]]??0))<1e-6,'OPENING_USAGE');
     s.meals.push(result);
    }
   }
  }
  requireValue(s.at===start&&s.week===clock.weekStart&&s.seed===seed&&
   (!opt.state||JSON.stringify(s.fixed)===JSON.stringify(prefix(start))),'ANCHOR_CHANGED');
  if(opt.inventory){
   const {values,savedAt,now}=opt.inventory;
   const slot=t=>clock.windows.findIndex(w=>Date.parse(w.endsAt)>t);
   requireValue(savedAt===start&&now>=start&&now-start<=1800000&&slot(now)===slot(start)&&
    foods.every(k=>Number.isFinite(values[k])&&values[k]>=0)&&Object.keys(values).length===foods.length&&
    sum(values)<=input.bagCapacity,'STALE_INVENTORY');
   s.bag={...values};
  }
  const options={...opt,seed};
  for(let i=0;i<28&&s.at<end;i++){
   const w=clock.windows[i],team=teams[i],hb=team.filter(p=>p.helpingBonus).length;
   for(const iso of w.collectionTimes){
    const tap=Date.parse(iso);
    if(tap<=s.at||s.at>=end)continue;
    const before=opt.trace?{...s.bag}:null;
    const stop=Math.min(end,tap),day=w.slot!=='sleep';
    const row=s.activity[s.tap]??={};
    for(const p of team){
     const a=s.members[p.id]??=(opt.variant==='lowStart'&&i===env.skipBefore?{...fresh(),points:80}:fresh()),prev=a.low;
     const accrued=a.helps;
     advance(a,stop-s.at,day,rateFor(p,hb).helpSeconds);
     if(p.magoBase)a.priceSum=(a.priceSum??accrued*p.berryEnergyPerItem)+
      (a.helps-accrued)*C.zonePrice(p,input.fieldBonus,s.zone);
     if(day)row[p.id]=(row[p.id]||0)+(a.low-prev)/hour;
    }
    s.at=stop;
    if(stop<tap)break;
    const sold=opt.trace?{...s.sold}:null;
    if(i)collect(env,s,team,w,i,options);
    const next=i+1,change=iso===w.endsAt,slot=slots[next];
    const prior=s.energy.meal;let result,consumed;
    if(change){
     if(slot.slot!=='sleep'){
      const pre=opt.trace?{...s.bag}:null;
      result=meal(env,s,next,env.early&&next===1?null:slot.recipeId);s.meals.push(result);
      if(pre){consumed=pre;C.add(consumed,s.bag,-1);}
     }
     C.post(s.bag,s.held,slots[i].team,input.bagCapacity,env.reserve[next],input.extraFoodStrength,s);
     C.depart(s.held,slot.team);
     for(const p of team)if(!slot.team.includes(p.id))s.members[p.id].run=0;
    }
    if(opt.trace){
     const sale={...s.sold};C.add(sale,sold,-1);
     (s.taps??=[]).push({i,iso,team:slots[i].team,before,...s.last,sale,consumed,after:{...s.bag},
      result,recipe:result?slot.recipeId:undefined,meal:s.energy.meal-prior});
    }
    s.tap++;
   }
  }
  // No new tap or Monday wake credit during the truncated last night.
  if(end>limit)s.at=end;
  if(end<Date.parse(clock.endsAt))s.fixed=prefix(end);
  requireValue(s.at===end&&Number.isFinite(sum(s.energy)),'INCOMPLETE_FORECAST');
  return s;
 }
 root.PokeEnergyState=Object.freeze({canonicalSearch,prepare,schedule,run,meal,drawFood,advance,fresh,wake,settle,traits,targets,
  effects:Object.freeze({PULSE,ALL,CHEER,SELF,DREAM,LUNAR})});
})(globalThis);
