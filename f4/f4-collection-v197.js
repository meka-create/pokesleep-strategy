/* Shared production and settlement for a single formation. Hours are offsets
 * from its original start, including after an inventory observation. */
(function(root){
 'use strict';
 const H=3600000,EPS=1e-8;
 const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
 const total=h=>Object.values(h).reduce((a,b)=>a+sum(b),0);
 const clone=h=>Object.fromEntries(Object.entries(h||{}).map(([id,x])=>[id,{...x}]));
 function add(to,from,scale=1){
  for(const k in from)if(from[k])to[k]=(to[k]||0)+from[k]*scale;
  return to;
 }
 function pieces(w,from=0,to=w.hours){
  if(w.day===-1||w.source==='FINAL_NIGHT_TRUNCATED'||from>=to)return [];
  const ends=root.PokeF4BGameWeek.collectionOffsets(w.slot);
  const result=[];
  for(const end of [...ends,to])if(end>from&&end<=to){
   result.push([from,end]);
   from=end;
  }
  return result;
 }
 function sleep(a,b){
  const band=(lo,hi)=>Math.max(0,Math.min(hi,b*60)-Math.max(lo,a*60));
  return (band(0,200)/.45+band(200,400)/.52+band(400,450)/.58)/60;
 }
 const duration=(w,a,b)=>w.slot==='sleep'?sleep(a,b):(b-a)/.45;
 function screen(values,own,rate,slot){
  const parts=pieces({slot,hours:slot==='morning'?4.5:6}).map(([a,b])=>
   values.windowStock(own,rate,(b-a)*3600/.45/rate.helpSeconds));
  return {mean:parts.reduce((n,t)=>n+(t?.mean||0),0),parts};
 }
 // Only the outgoing team can be collected. The exact same fraction applies
 // to every item even when a single required ingredient drives the sale.
 function collect(bag,held,ids,cap,reserve=null,strength={},sold={},required=null){
  const pending=()=>ids.reduce((n,id)=>n+(held[id]?sum(held[id]):0),0);
  function move(){
   const all=pending();
   if(!all)return 0;
   const fraction=Math.min(1,Math.max(0,cap-sum(bag))/all);
   if(!fraction)return 0;
   for(const id of ids)if(held[id]){
    const items=held[id];
    add(bag,items,fraction);
    if(fraction===1)delete held[id];
    else for(const k in items)items[k]*=1-fraction;
   }
   return fraction*all;
  }
  const moved=move();
  if(!reserve)return moved;
  let need=pending();
  if(!need)return moved;
  if(required){
   let fraction=0,surplus=0;
   for(const k in bag)surplus+=Math.max(0,bag[k]-(reserve[k]||0));
   for(const k in required){
    const gap=required[k]-(bag[k]||0);
    if(gap<=EPS)continue;
    const available=ids.reduce((n,id)=>n+(held[id]?.[k]||0),0);
    if(available+EPS<gap)return moved;
    fraction=Math.max(fraction,Math.min(1,gap/available));
   }
   need*=fraction;
   if(need>surplus+EPS)return moved;
  }
  if(need<=1e-10)return moved;
  const order=Object.keys(bag).sort((a,b)=>Number(!!reserve[a])-Number(!!reserve[b])||
   (strength[a]||0)-(strength[b]||0)||a.localeCompare(b));
  for(const k of order){
   const q=Math.min(need,Math.max(0,bag[k]-(reserve[k]||0)));
   if(q){sold[k]=(sold[k]||0)+q;bag[k]-=q;need-=q;}
   if(need<=1e-10)break;
  }
  return moved+move();
 }
 function post(bag,held,team,cap,reserve,strength,log){
  if(Object.keys(held).length)collect(bag,held,team,cap,reserve,strength,log?.sold);
 }
 function depart(held,team,loss){
  for(const id in held)if(!team.includes(id)){
   if(loss)add(loss,held[id]);
   delete held[id];
  }
 }
 function reserves(foods,slots,recipes){
  const totals=Object.fromEntries(foods.map(k=>[k,0])),result=[];
  for(let i=slots.length-1;i>=0;i--){
   result[i]={...totals};
   const w=slots[i],r=recipes.get(Object.hasOwn(w,'cookedRecipeId')?w.cookedRecipeId:w.recipeId);
   if(r)add(totals,r.requirements);
  }
  return result;
 }
 function guard(foods,recipes){
  return Object.fromEntries(foods.map(k=>[k,Math.max(0,...recipes.map(r=>r.requirements[k]||0))]));
 }
 function rescue(stock,held,ids,cap,strength,recipes,normal,chance,future,preferred){
  if(!ids.length||!held||!Object.keys(held).length)return null;
  const available={};
  for(const id of ids)add(available,held[id]);
  const choices=recipes.filter(r=>!normal.includes(r)&&chance(r.size)>0&&
   Object.keys(r.requirements).some(k=>r.requirements[k]>stock[k]+EPS)&&
   Object.keys(r.requirements).every(k=>r.requirements[k]<=stock[k]+(available[k]||0)+EPS));
  choices.sort((a,b)=>Number(preferred[b.type]===b.id)-Number(preferred[a.type]===a.id)||
   b.baseStrength*chance(b.size)-a.baseStrength*chance(a.size)||a.id.localeCompare(b.id));
  for(const recipe of choices){
   const next={...stock},h=clone(held),sold={};
   collect(next,h,ids,cap,add({...future},recipe.requirements),strength,sold,recipe.requirements);
   if(Object.keys(recipe.requirements).every(k=>next[k]+EPS>=recipe.requirements[k]))
    return {recipe,stock:next,held:h,sold};
  }
  return null;
 }
 // Small per-type balance for fixed path replay. Recollection transfers
 // existing inventory and is deliberately absent from both sides.
 function ledger(){return {made:{},extra:{},sold:{},loss:{},eaten:{},casts:0,overflow:0,unpriced:0};}
 function balance(log,begin,bag,held){
  const remaining=add(add({...begin},log.made),log.extra);
  for(const x of [log.eaten,log.sold,log.loss,bag,...Object.values(held)])add(remaining,x,-1);
  if(!Object.values(remaining).every(v=>Math.abs(v)<=EPS))throw Error('INGREDIENT_BALANCE');
 }
 // Zone points are tenths of one percentage point. Only fixed paths carry
 // a PMF. A beam state interpolates prices on its own reachable grid.
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 function zoneSeed(x=0){return {start:x,step:0,mean:x,mass:[[x,1]]};}
 function advanceZone(zone,delta,t,exact){
  const z=zone||zoneSeed();
  if(z.mean===240||!t.mean)return z;
  const step=gcd(z.step,delta);
  if(!exact)return {start:z.start,step,mean:Math.min(240,z.mean+delta*t.mean)};
  const out=new Map();
  for(const [x,p] of z.mass)t.mass.forEach((q,k)=>{
   if(q>0){
    const y=Math.min(240,x+k*delta);
    out.set(y,(out.get(y)||0)+p*q);
   }
  });
  if(out.size===1)return zoneSeed(out.keys().next().value);
  const mass=[...out];
  return {start:z.start,step,mass,mean:mass.reduce((s,[x,p])=>s+x*p,0)};
 }
 function zonePrice(p,bonus,z){
  if(!p.magoBase||!z?.mean)return p.berryEnergyPerItem;
  const unit=x=>Math.ceil(Math.ceil(p.magoBase*(100+bonus)*(1000+x)/100000-1e-9)*p.magoMultiplier-1e-9);
  if(z.mass)return z.mass.reduce((s,[x,q])=>s+unit(x)*q,0);
  if(z.mean>=240)return unit(240);
  const lo=z.start+Math.floor((z.mean-z.start)/z.step)*z.step;
  const hi=Math.min(240,lo+z.step);
  return unit(lo)+(unit(hi)-unit(lo))*(z.mean-lo)/(hi-lo);
 }
 function reprice(p,unit){
  if(unit===p.berryEnergyPerItem)return p;
  const rate=r=>({...r,berryEnergyPerHelp:r.berryEnergyPerHelp*unit/p.berryEnergyPerItem,
   ...(r.baseYield?{baseYield:rate(r.baseYield)}:{})});
  return {...p,berryEnergyPerItem:unit,ratesByTeammateBonus:p.ratesByTeammateBonus.map(rate)};
 }
 function disguise(t,S,V){
  const miss=t.mass.reduce((s,w,k)=>s+w*.815**k,0);
  return {S:S*miss,extra:2*V*S*Math.max(0,1-miss)};
 }
 // Common typed cooking transition. One draw, possibly two effects.
 function applyCast(model,kernel,values,potOdds,tasty,row,t){
  const delta=row[4],points=row[6]??(delta?0:values.skillValue('Tasty Chance S',row[5]).value);
  if(row.length>6||potOdds.link)return model.grant(potOdds,tasty,delta,points,t);
  if(delta)potOdds=model.potCast(potOdds,delta,t,t.cap);
  else tasty=model.expectedTastyCast(tasty,row[5],t,t.cap,values,kernel);
  return {potOdds,tasty};
 }
 // Credit only normal production of the already chosen legal later nights.
 // Replace this estimate at each frontier, never add it to the path's E/Q.
 function nightCredit(profiles,nights,bonus,from,z){
  if(!z?.mean||!nights)return 0;
  let credit=0;
  for(let day=from;day<6;day++){
   const team=nights.get?.(day)??nights[day];
   if(!team)continue;
   const members=team.map(id=>profiles.get(id));
   const hb=members.filter(p=>p?.helpingBonus).length;
   for(const p of members)if(p?.magoBase){
    const r=p.ratesByTeammateBonus[hb-Number(!!p.helpingBonus)];
    credit+=(zonePrice(p,bonus,z)-p.berryEnergyPerItem)*r.berryItemsPerHelp*sleep(0,7.5)*3600/r.helpSeconds;
   }
  }
  return credit;
 }
 // A frozen source is independent of its output rows. Only these skills
 // need a seat-to-cast mapping in windows with C2 effects.
 const specialSkills=new Map([
  ['Berry Zone (Psystrike)',150],['Berry Burst (Disguise)',778],
  ['Cooking Advance S (Mystical Fire)',429],['Cooking Assist S (Bulk Up)',214]
 ]);
 const singles=['Cooking Power-Up S','Cooking Power-Up S (Minus)','Tasty Chance S'];
 const copySkills=new Set(['Skill Copy (Mimic)','Skill Copy (Transform)']);
 const excludedFromCopy=new Set(['Charge Strength M (Bad Dreams)','Energizing Cheer S (Heal Pulse)',
  'Berry Burst (Draco Meteor)','Berry Zone (Psystrike)']);
 // Equal weight per eligible teammate, including unpriced seats. No chaining.
 function copyDirect(actor,members,values,bonus){
  const fixed='Charge Strength S';
  const price=key=>values.skillValue(key,Math.min(actor.selectedMainSkillLevel,values.maxLevel(key)),
   {fieldBonusPercent:bonus}).value;
  let seats=0,total=0;
  for(const peer of members){
   if(peer===actor||excludedFromCopy.has(peer.skillCode))continue;
   seats++;
   const key=copySkills.has(peer.skillCode)?fixed:peer.skillCode;
   if(key===fixed||key==='Charge Strength M'||key==='Charge Strength S (Random)')total+=price(key);
  }
  return seats?total/seats:price(fixed);
 }
 const directSkills=new Set(['Berry Zone (Psystrike)','Dream Shard Magnet S (Aura Sphere)','Charge Strength S','Charge Strength M','Charge Strength S (Random)','Charge Strength M (Bad Dreams)']);
 // One pair of caches per beam state. Resolve the model only on a miss.
 function mealChances(foods,optimize,deps,basePot,fields){
  return function forState(stock,state,pot,w){
   const potChances=new Map();
   const chanceOf=size=>{
    if(size<=pot)return 1;
    if(!optimize)return 0;
    if(!potChances.has(size))potChances.set(size,deps.m1Lite.potProbability(state.potOdds,size,basePot(),w.day===6,fields().camp));
    return potChances.get(size);
   };
   const availableDraws=state.draws;
   let foodChances;
   const foodChance=r=>{
    if(!availableDraws.length){
     for(let i=0,n=foods.length;i<n;i++){
      if(!(i in foods))continue;
      const k=foods[i];
      if(!(stock[k]+1e-8>=r.requirements[k]))return 0;
     }
     return 1;
    }
    foodChances??=new Map();
    if(!foodChances.has(r))foodChances.set(r,deps.m1Lite.mealFoodChance(stock,r.requirements,availableDraws));
    return foodChances.get(r);
   };
   return {chanceOf,foodChance,availableDraws};
  };
 }
 function engine(profiles,values,model,kernel,capacity,strength,bonus,magnet,setupMeals=null){
  if(typeof setupMeals==='function')setupMeals(mealChances);
  // Never reuse inventory-dependent projections or share a cache between proposals.
  const projections=new Map();
  function project(team,w,a,b,h,zone){
   const clean=!Object.keys(h).length;
   const terminal=w.day===6&&w.slot==='evening';
   // Only the outgoing prices enter this projection. Keep the ordered,
   // unrounded units in its existing bounded key. State transitions,
   // inventories and history stay local to step(), including on a hit.
   const unitsBySeat=zone?.mean&&team.some(id=>profiles.get(id).magoBase)?
    team.map(id=>zonePrice(profiles.get(id),bonus,zone)):null;
   const key=Number(terminal)+'|'+team.join(',')+'|'+w.slot+'|'+a+'|'+b+(unitsBySeat?'|'+unitsBySeat.join(','):'');
   if(clean&&projections.has(key))return projections.get(key);
   const members=team.map((id,i)=>unitsBySeat?reprice(profiles.get(id),unitsBySeat[i]):profiles.get(id));
   const hb=members.filter(p=>p.helpingBonus).length;
   const units=members.reduce((s,p)=>s+(p.berryEnergyPerItem||0),0);
   const eligible=[],dt=duration(w,a,b),food={},special=[],stocks=[],sources=[],prep=[],draw=[],knots=[],curve=[],grants=[];
   let other=0,auto=0,berry=0,skill=0,reference=0,unpriced=0,casts=0,help=0;
   for(const p of members){
    const rate=p.ratesByTeammateBonus[hb-Number(!!p.helpingBonus)];
    const amount=sum(rate.ingredientCountsPerHelp)+(rate.berryItemsPerHelp||0);
    const n=dt*3600/rate.helpSeconds,room=Math.max(0,(p.carryLimit??Infinity)-sum(h[p.id]||{}));
    const q=amount?Math.min(n,room/amount):n;
    const unit=p.berryEnergyPerItem??(rate.berryItemsPerHelp?rate.berryEnergyPerHelp/rate.berryItemsPerHelp:0);
    const sneaky=(n-q)*((rate.baseYield??rate).berryCountPerBerryHelp||0)*unit;
    const ordinary=q*rate.berryEnergyPerHelp;
    if(q<n)knots.push([q/n,sneaky,ordinary]);
    help+=n;auto+=sneaky;berry+=ordinary;
    add(food[p.id]={},rate.ingredientCountsPerHelp,q);
    eligible.push(q);
    const prob=rate.skillProbabilityPerEligibleHelp;
    if(!prob||!q||!values)continue;
    const t=values.appendStock(undefined,q,prob,['Skills','All'].includes(p.skillSpecialty)?2:1);
    if(!t.mean)continue;
    const code=p.skillCode,level=p.selectedMainSkillLevel;
    const effect=values.skillValue(code,level,{fieldBonusPercent:bonus});
    const direct=directSkills.has(code)?effect?.value||0:
     model&&copySkills.has(code)?copyDirect(p,members,values,bonus):
     model&&values.isBurst(p)?values.berryBurstEnergy(p,units-p.berryEnergyPerItem,members)||0:0;
    const k=model&&values.trials?.(p);
    if(k)sources.push({k,mass:t.mass});
    if(model&&p.ingredientDrawPool&&!terminal){
     const batch=model.forecastDraw(p,t,values,members);
     if(batch)draw.push(batch);
    }
    casts+=t.mean;
    // [eligible helps, probability, stock cap, all helps, value per cast]
    const exposure=[q,prob,t.cap,n];
    if(code===values.ZONE||code===values.DISGUISE){
     special.push({prices:members.map(m=>m.berryEnergyPerItem),seat:team.indexOf(p.id),zone:code===values.ZONE,level,t,exposure,direct});
    }
    if(code===values.FIRE||code===values.BULK){
     const fire=code===values.FIRE;
     prep.push({t,row:[...exposure,fire?effect.value:0,level,values.compoundPoints(level),fire?429:214,team.indexOf(p.id)]});
    }
    if(direct){skill+=direct*t.mean;curve.push([...exposure,direct]);}
    else if(model&&values.isIngredientMagnet(code)){
     // No remaining meal can use this reference. Keep actual production.
     if(terminal)continue;
     const value=values.ingredientMagnetReference(p,t.mean,magnet);
     if(value==null)unpriced+=t.mean;
     else reference+=value;
    }else if(model&&values.usesTeamHelps(p)){
     stocks.push({actor:p,count:t.mean});
     grants.push(exposure);
    }else if(model&&code!==values.FIRE&&effect?.status==='BASE_VALUE_ONLY'&&
      (effect.unit==='POT_CAPACITY_DELTA'||code==='Tasty Chance S')){
     prep.push({t,row:[...exposure,code==='Tasty Chance S'?0:effect.value,level]});
    }else if(!model||!p.ingredientDrawPool)other+=t.mean;
   }
   const recipients=[];
   const extra=stocks.length?values.teamHelpYield(members,stocks,recipients):null;
   if(extra?.berry){
    // On saturation retain unscaled items and berries per recipient and
    // per actor so the 999 cap can be reapplied at any earlier instant.
    const capped=recipients.some(([items])=>items>999);
    for(const [i,stock] of stocks.entries()){
     const yields=[];
     const solo=stocks.length===1&&!capped?extra:values.teamHelpYield(members,[stock],yields);
     if(capped)grants[i].push(...yields.flat().map(x=>x/stock.count));
     else grants[i].push((solo?.berry||0)/stock.count);
    }
   }else grants.length=0;
   const bonusReference=sources.length?values.bonusReference(members,sources,bonus,terminal?null:magnet,stocks):0;
   const result={bonusReference,other,help,auto,berry,skill,reference,unpriced,casts,food,amount:total(food),
    extra,prep,draw,knots,curve,grants,special,eligible};
   if(clean&&projections.size<3000)projections.set(key,result);
   return result;
  }
  return function step(team,w,from,bag,held,tasty,potOdds,draws,reserve,log,nextDish=null,flow=null,exact=false,stable=null){
   const h=clone(held),events=[],knots=[],curve=[],grants=[],effects=[];
   const timeline=[],prices=[],preReset=[];
   let zoned=false;
   const tracked=team.some(id=>specialSkills.has(profiles.get(id).skillCode));
   const sources=[];
   if(tracked){
    const hb=team.filter(id=>profiles.get(id).helpingBonus).length;
    team.forEach((id,seat)=>{
     const p=profiles.get(id),code=p.skillCode;
     if(!specialSkills.has(code)&&!singles.includes(code))return;
     const rate=p.ratesByTeammateBonus[hb-Number(!!p.helpingBonus)];
     sources.push([seat,code,p.selectedMainSkillLevel,rate.skillProbabilityPerEligibleHelp??0,
      ['Skills','All'].includes(p.skillSpecialty)?2:1,rate.helpSeconds,[]]);
    });
   }
   depart(h,team,log?.loss);
   let stock={...bag},berry=0,skillEnergy=0,bonusReference=0,magnetReference=0,magnetUnpriced=0,helps=0,pressure=false;
   for(const [a,b] of pieces(w,from)){
    const part=project(team,w,a,b,h,flow?.zone);
    zoned||=!!flow?.zone?.mean;
    for(const src of sources)src[6].push(part.eligible[src[0]]);
    const reset=w.slot==='sleep'&&b===7.5,prior=flow;
    if(reset&&(flow?.miss||flow?.unknown))
     flow={...flow,miss:{},unknown:false};
    let extraSkill=0;
    for(const {seat,zone,level,t,exposure,direct,prices:units} of part.special){
     prices.push(units);
     const id=stable?.[Number(team[seat].slice(1))]??team[seat];
     const S=flow?.miss?.[id]??(flow?.unknown?0:1);
     if(zone)flow={...flow,zone:advanceZone(flow?.zone,values.zoneStep(level),t,exact)};
     else{
      // The scheduled tap uses S=1. A provisional tap BEFORE that
      // boundary still belongs to the previous success interval.
      if(reset)preReset.push(prior?.miss?.[id]??(prior?.unknown?0:1));
      const proc=disguise(t,S,direct);
      extraSkill+=proc.extra;
      flow={...flow,miss:{...flow?.miss,[id]:proc.S}};
     }
     timeline.push([events.length,seat,zone?150:778,level,...exposure,direct,zone?values.zoneStep(level):S]);
    }
    const {food,extra,prep,draw}=part;
    for(const {t,row} of prep){
     ({potOdds,tasty}=applyCast(model,kernel,values,potOdds,tasty,row,t));
    }
    const free=!log&&!Object.keys(h).length&&capacity-sum(stock)>part.amount+EPS;
    if(free){
     for(const id of team)add(stock,food[id]);
    }else{
     for(const id of team){
      if(sum(food[id]))add(h[id]??={},food[id]);
      if(log)add(log.made,food[id]);
     }
     // Last interval before a meal: make only the space for that recipe.
     // Unknown search dishes branch later, before the lineup is changed.
     const meal=b===w.hours&&w.slot!=='evening';
     const sold=log?.sold??{};
     const dish=meal&&nextDish?nextDish(potOdds):null;
     collect(stock,h,team,capacity,meal&&!dish?null:reserve,strength,sold,dish?.requirements);
     pressure||=!!Object.keys(h).length||!!Object.keys(sold).length;
    }
    if(extra){
     const accepted=values.takeTeamHelpFood(stock,extra.food,capacity);
     if(log){
      add(log.extra,accepted.inventory);
      add(log.extra,stock,-1);
      log.overflow+=accepted.overflow;
     }
     stock=accepted.inventory;
    }
    if(draws.length||draw.length)draws=model.collectDraws(draws,draw,capacity-sum(stock));
    if(log){log.casts+=part.casts;log.unpriced+=part.other+part.unpriced;}
    helps+=part.help;
    berry+=part.berry+part.auto+(extra?.berry||0);
    skillEnergy+=part.skill+extraSkill;
    bonusReference+=part.bonusReference;
    magnetReference+=part.reference;
    magnetUnpriced+=part.unpriced;
    const j=events.length;
    if(part.knots.length)knots.push([j,...part.knots]);
    if(part.curve.length)curve.push([j,...part.curve]);
    if(part.grants.length)grants.push([j,...part.grants]);
    if(prep.length)effects.push([j,...prep.map(p=>p.row)]);
    events.push([b,part.berry,part.auto,part.skill+extraSkill,extra?.berry||0]);
   }
   const extended=zoned||tracked&&events.length;
   return {flow,stock,held:h,tasty,potOdds,draws,pressure,helps,berry,skillEnergy,
    bonusReference,magnetReference,magnetUnpriced,detail:{...(extended?{version:tracked?3:2,timeline,prices,bonus,...(tracked?{sources,preReset}:{})}:{}),taps:events,knots,curve,grants,effects}};
  };
 }
 const rows=(groups,j)=>groups.find(x=>x[0]===j)?.slice(1)??[];
 function exposure([q,p,cap,n],fraction){
  return root.PokeF1SkillValues.appendStock(undefined,Math.min(q,n*fraction),p,cap);
 }
 function support(grants,f){
  if(!grants.length)return 0;
  const counts=grants.map(row=>exposure(row,f).mean);
  if(grants[0].length===5)return grants.reduce((n,row,i)=>n+counts[i]*row[4],0);
  let value=0;
  for(let k=4;k<14;k+=2){
   let items=0,berry=0;
   for(const [i,row] of grants.entries()){
    items+=counts[i]*row[k];
    berry+=counts[i]*row[k+1];
   }
   value+=berry*(items>999?999/items:1);
  }
  return value;
 }
 function visit(w,anchor,fn){
  const e=w.energyForecast,origin=Date.parse(w.startsAt);
  let a=(Date.parse(e.from)-origin)/H;
  const x=(anchor-origin)/H;
  for(const [j,t] of e.taps.entries()){
   if(x<=a)break;
   const b=t[0],f=x>=b?1:duration(w,a,x)/duration(w,a,b);
   fn(j,t,f);
   a=b;
  }
 }
 function elapsed(w,anchor){
  const e=w.energyForecast;
  let berry=0,skill=0;
  visit(w,anchor,(j,[,normal,auto,direct,extra],f)=>{
   if(f===1){berry+=normal+auto+extra;skill+=direct;return;}
   let ordinary=normal*f;
   for(const [u,sneaky,regular] of rows(e.knots,j)){
    ordinary+=regular*((u?Math.min(1,f/u):1)-f);
    berry+=sneaky*Math.max(0,f-u)/(1-u);
   }
   berry+=Math.max(0,ordinary)+support(rows(e.grants,j),f);
   skill+=disguiseExtra(e,j,f);
   for(const row of rows(e.curve,j))skill+=exposure(row,f).mean*row[4];
  });
  return {berry,skill,meal:0};
 }
 // A checksum detects accidental edits to the timing, totals or curves.
 // The record format separately requires every planned row to exist.
 function checksum(data){
  let hash=2166136261;
  const str=JSON.stringify(data);
  for(let i=0;i<str.length;i++)hash=Math.imul(hash^str.charCodeAt(i),16777619);
  return (hash>>>0).toString(36);
 }
 function checkRow(w){
  const {check,...data}=w.energyForecast;
  return checksum([w.startsAt,w.endsAt,Object.hasOwn(w,"cookedRecipeId")?w.cookedRecipeId:w.recipeId??null,data]);
 }
 function seal(slots){
  for(const w of slots)w.energyForecast.check=checkRow(w);
 }
 const positive=x=>Number.isFinite(x)&&x>=0;
 const energy=x=>x&&[x.berry,x.skill,x.meal].every(positive);
 function disguiseExtra(e,j,fraction){
  if(!e.timeline)return 0;
  let value=0,i=0;
  for(const row of e.timeline)if(row[0]===j&&row[2]===778){
   const start=fraction<1&&e.taps[j][0]===7.5?e.preReset?.[i++]??row[9]:row[9];
   value+=disguise(exposure(row.slice(4),fraction),start,row[8]).extra;
  }
  return value;
 }
 const seatOK=x=>Number.isInteger(x)&&x>=0&&x<5;
 const odds=x=>positive(x)&&x<=1;
 function validTimeline(e){
  if(e.version!==3&&('sources' in e||'preReset' in e))return false;
  if(e.version===1)return ['timeline','prices','actors','bonus'].every(k=>!Object.hasOwn(e,k));
  if(![2,3].includes(e.version)||!Array.isArray(e.timeline)||!Array.isArray(e.prices)||e.prices.length!==e.timeline.length||
    !Number.isInteger(e.bonus)||e.bonus<0||e.bonus>100)return false;
  let last=-1;
  for(const [i,row] of e.timeline.entries()){
   const units=e.prices[i];
   if(!Array.isArray(units)||units.length!==5||!units.every(v=>positive(v)&&v>0))return false;
   if(!Array.isArray(row)||row.length!==10||!row.every(positive))return false;
   const [j,seat,dex,sl,q,p,cap,n,value,x]=row;
   if(!Number.isInteger(j)||!e.taps[j]||!seatOK(seat)||5*j+seat<=last||
    !Number.isInteger(sl)||sl<1||sl>6||!q||q>n||!p||p>1||cap!==2||!value||
    !(dex===150?x===root.PokeF1SkillValues.zoneStep(sl):dex===778&&odds(x)))return false;
   if(!rows(e.curve,j).some(r=>r.length===5&&r.every((v,k)=>v===row[k+4])))return false;
   const skills=root.PokeF1SkillValues;
   const price=dex===150?skills.skillValue(skills.ZONE,sl,{fieldBonusPercent:e.bonus}).value:
    skills.berryBurstEnergy({skillCode:skills.DISGUISE,speciesId:778,selectedMainSkillLevel:sl,berryEnergyPerItem:units[seat]},
     units.reduce((s,v)=>s+v,0)-units[seat]);
   if(Math.abs(price-value)>EPS)return false;
   last=j*5+seat;
  }
  return true;
 }
 function validSingle(row){
  const [, , , ,amount,level]=row;
  return Number.isInteger(level)&&level>=1&&singles.some(code=>
   level<=root.PokeF1SkillValues.maxLevel(code)&&
   (code==='Tasty Chance S'?amount===0:root.PokeF1SkillValues.skillValue(code,level).value===amount));
 }
 function validCompound(row,e,j){
  const [q,p,cap,n,delta,level,points,dex,seat]=row;
  if(![2,3].includes(e.version)||!Array.isArray(e.timeline)||row.length!==9||!seatOK(seat)||!q||!p||cap!==2||
   !Number.isInteger(level)||level<1||level>7||points!==root.PokeF1SkillValues.compoundPoints(level)||
   !(dex===429?delta===[7,10,12,17,22,27,31][level-1]:dex===214&&delta===0))return false;
  const batch=rows(e.effects,j);
  return !e.timeline.some(x=>x?.[0]===j&&x[1]===seat)&&
   batch.filter(x=>x?.[8]===seat).length===1;
 }
 function validSnapshot(state,distribution){
  if(state.flow){
   const {zone,miss,unknown,revision}=state.flow;
   if(typeof unknown!=='boolean'||typeof revision!=='string'||!miss||Array.isArray(miss)||
     typeof miss!=='object'||!Object.keys(miss).every(k=>/^f4c_[0-9a-f-]{32,40}$/.test(k))||!Object.values(miss).every(odds))return false;
   if(zone){
    if(!Array.isArray(zone.mass)||zone.mass.length>121||!zone.mass.every(x=>Array.isArray(x)&&x.length===2&&
     Number.isInteger(x[0])&&x[0]>=0&&x[0]<=240)||!distribution(zone.mass.map(x=>x[1]))||
     new Set(zone.mass.map(x=>x[0])).size!==zone.mass.length||
     !Number.isInteger(zone.start)||zone.start<0||zone.start>240||!Number.isInteger(zone.step)||zone.step<0||zone.step>20||
     !positive(zone.mean)||Math.abs(zone.mean-zone.mass.reduce((s,[x,p])=>s+x*p,0))>EPS)return false;
   }
  }
  if(!state.link)return true;
  const link=state.link,ps=Array(201).fill(0),ts=Array(71).fill(0);
  if(!Array.isArray(link)||link.length<2||link.length>3||!link.every(x=>Array.isArray(x)&&x.length===3)||
     !distribution(link.map(x=>x[0])))return false;
  for(const [weight,pot,tasty] of link){
   if(!Array.isArray(pot)||pot.length>201||!pot.every(x=>Array.isArray(x)&&x.length===2&&
     Number.isInteger(x[0])&&x[0]>=0&&x[0]<=200)||!distribution(pot.map(x=>x[1]))||
     !Array.isArray(tasty)||tasty.length!==71||!distribution(tasty))return false;
   for(const [k,p] of pot)ps[k]+=p*weight;
   tasty.forEach((p,i)=>{ts[i]+=p*weight;});
  }
  for(const [k,p] of state.pot)ps[k]-=p;
  return ps.every(v=>Math.abs(v)<EPS)&&ts.every((v,i)=>Math.abs(v-state.tasty[i])<EPS);
 }
 // Match the ordered occurrence, not just the distribution. Two different
 // seats can legitimately have identical output and stock parameters.
 function validSources(w){
  const e=w.energyForecast,values=root.PokeF1SkillValues;
  if(!Array.isArray(e.sources)||!Array.isArray(e.preReset)||!e.preReset.every(odds))return false;
  let last=-1,night=0;
  for(const src of e.sources){
   if(!Array.isArray(src)||src.length!==7)return false;
   const [seat,code,sl,prob,cap,seconds,q]=src;
   if(!seatOK(seat)||seat<=last||!specialSkills.has(code)&&!singles.includes(code)||
     !Number.isInteger(sl)||sl<1||sl>values.maxLevel(code)||!odds(prob)||
     ![1,2].includes(cap)||!(positive(seconds)&&seconds>0)||
     !Array.isArray(q)||q.length!==e.taps.length||!q.every(positive))return false;
   last=seat;
  }
  let a=(Date.parse(e.from)-Date.parse(w.startsAt))/H,idx=0;
  for(const [j,[b]] of e.taps.entries()){
   const prep=rows(e.effects,j),curve=rows(e.curve,j);
   let z=0;
   for(const [seat,code,sl,prob,cap,seconds,qs] of e.sources){
    const q=qs[j],n=duration(w,a,b)*3600/seconds,dex=specialSkills.get(code);
    if(q>n+EPS)return false;
    if(!q||!prob)continue;
    let cast;
    if(dex===150||dex===778){
     const r=e.timeline[idx++];
     if(!r||r[0]!==j||r[1]!==seat||r[2]!==dex||r[3]!==sl)return false;
     cast=r.slice(4);
     const match=curve.findIndex(x=>x.every((v,k)=>v===cast[k]));
     if(match<0)return false;
     curve.splice(match,1);
     if(dex===778&&w.slot==='sleep'&&b===7.5)night++;
    }else{
     cast=prep[z++];
     if(!cast||cast[5]!==sl)return false;
     if(dex){
      if(cast.length!==9||cast[7]!==dex||cast[8]!==seat)return false;
     }else if(cast.length!==6||cast[4] !== (code==='Tasty Chance S'?0:values.skillValue(code,sl).value))return false;
    }
    if(cast[0]!==q||cast[1]!==prob||cast[2]!==cap||Math.abs(cast[3]-n)>EPS)return false;
   }
   if(z!==prep.length)return false;
   a=b;
  }
  return idx===e.timeline.length&&night===e.preReset.length;
 }
 function valid(w){
  const e=w?.energyForecast;
  if(!e||!Array.isArray(e.curve)||!Array.isArray(e.taps)||typeof e.from!=='string'||!Array.isArray(e.taps)||
   !energy(e.instant)||!energy(e.spread)||e.instant.berry||e.instant.skill||e.spread.meal||
   !(e.before===null||energy(e.before))||
   e.knownBefore!==undefined&&(e.before!==null||!energy(e.knownBefore))||
   e.check!==checkRow(w))return false;
  const start=Date.parse(w.startsAt),end=Date.parse(w.endsAt),from=Date.parse(e.from);
  if(!(start<=from&&from<end))return false;
  const intervals=pieces(w,(from-start)/H,(end-start)/H);
  if(e.taps.length!==intervals.length)return false;
  let berry=0,skill=0;
  for(const [i,t] of e.taps.entries()){
   if(!Array.isArray(t)||t.length!==5||!t.every(positive)||t[0]!==intervals[i][1])return false;
   berry+=t[1]+t[2]+t[4];skill+=t[3];
  }
  for(const key of ['knots','curve','grants','effects']){
   if(!Array.isArray(e[key]))return false;
   let last=-1;
   for(const group of e[key]){
    if(!Array.isArray(group)||group.length<2||group.length>6)return false;
    const [j,...list]=group;
    if(!Number.isInteger(j)||j<=last||!e.taps[j])return false;
    last=j;
    for(const row of list){
     if(!Array.isArray(row)||!row.every(positive))return false;
     if(key==='knots'){
      if(row.length!==3||row[0]>=1)return false;
     }else if(row[0]>row[3]||row[1]>1||![1,2].includes(row[2])||
       (key==='grants'?![5,14].includes(row.length)||row.length!==list[0].length:
        key==='effects'?(row.length===6?!validSingle(row):!validCompound(row,e,j)):
        row.length!==5))return false;
    }
   }
  }
  if(!validTimeline(e)||e.version===3&&!validSources(w))return false;
  for(const [j,t] of e.taps.entries()){
   const knots=rows(e.knots,j);
   if(Math.abs(knots.reduce((s,k)=>s+k[1],0)-t[2])>EPS||
    knots.reduce((s,k)=>s+k[2],0)>t[1]+EPS||
    Math.abs(rows(e.curve,j).reduce((n,row)=>n+row[4]*exposure(row,1).mean,0)+disguiseExtra(e,j,1)-t[3])>EPS||
    Math.abs(support(rows(e.grants,j),1)-t[4])>EPS)return false;
  }
  return Math.abs(berry-e.spread.berry)<=EPS&&Math.abs(skill-e.spread.skill)<=EPS;
 }
 function planCheck(p){
  return checksum([p.kind,p.version,p.revision,p.sourceCommit,p.conditionRevision,p.inventoryRevision,
   p.planningBasis,p.sourceMode,p.inputBasis,p.displayTeams,p.displayIndividuals,p.rootCheck,p.prepForecastFrom,
   p.weekStart,p.eventId,p.rootPlanRevision,p.firstAnchorIndex,
   p.anchorIndex,p.anchorAt,p.primaryId,p.secondaryId,p.openingSeed,p.anchorEffects,p.breakfastUse,
   // Absent on older plans. Keep their exact checksum tuple.
   ...(Object.hasOwn(p,'earlyBreakfast')?[['earlyBreakfast',p.earlyBreakfast]]:[]),
   ...(Object.hasOwn(p,'earlyDays')?[['earlyDays',p.earlyDays]]:[]),
   p.slots.map(w=>[w.day,w.slot,w.source,w.startsAt,w.endsAt,w.windowPhase,w.remainingHours,w.teamIds,w.recipeId,w.foodChance,w.potChance,w.mealAt,w.energyForecast?.check])]);
 }
 // Bind the ordered stable IDs to their adopted displays. Equal rows may be
 // shared, including references into the immutable weekly parent.
 function validDisplay(p,parent){
  if(p.displayTeams===undefined&&p.displayIndividuals===undefined)return !p.inputBasis;
  const rows=p.displayIndividuals;
  if(!Array.isArray(rows)||!rows.every(r=>typeof r?.pokemon==='string'&&
   Number.isInteger(r.level)&&Number.isInteger(r.skillLevel))||
   !Array.isArray(p.displayTeams)||p.displayTeams.length!==29)return false;
  return p.displayTeams.every((team,i)=>Array.isArray(team)&&team.length===p.slots[i].teamIds?.length&&
   team.every(k=>Number.isInteger(k)&&(k<0?
    !!p.rootCheck&&(parent===undefined||!!parent?.displayIndividuals?.[-1-k]):k<rows.length)));
 }
 // Bind local v2 rows to the stable seats at adoption. Never reseal
 // previously frozen slots when replacing only a partial forecast.
 function bindActors(slots,from=0){
  for(const w of slots.slice(from)){
   const e=w.energyForecast;
   if(e?.version!==2&&e?.version!==3)continue;
   w.energyForecast={...e,actors:[...w.teamIds]};
   w.energyForecast.check=checkRow(w);
  }
 }
 function checkActors(p,parent,i,miss,rates){
  const w=p.slots[i],e=w.energyForecast;
  if(e.version>=2&&(!Array.isArray(e.actors)||e.actors.length!==w.teamIds.length||
    e.actors.some((id,n)=>!id||id!==w.teamIds[n])))return false;
  const who=n=>{
   const idx=p.displayTeams?.[i]?.[n];
   return idx<0?parent?.displayIndividuals?.[-idx-1]:p.displayIndividuals?.[idx];
  };
  if(new Set(w.teamIds).size!==w.teamIds.length)return false;
  const codes=w.teamIds.map((id,n)=>{
   const actor=who(n);
   if(!actor)return undefined;
   const legal=root.PokeF1LegalBuild;
   // Only v3 stores the independent seat-to-cast list. Older frames
   // retain their original checks, including previews without sources.
   return e.version===3?legal.formSkill(actor.pokemon):legal.additionalForm(actor.pokemon)?.sourceProfile.mainSkill;
  });
  if(e.version===3){
   // A negative display reference may be deferred until the parent is
   // supplied. Never treat an unknown resolved actor as a wildcard.
   if(codes.some((code,n)=>!code&&!(parent===undefined&&p.displayTeams?.[i]?.[n]<0)))return false;
   for(const [n,code] of e.sources)if(codes[n]&&codes[n]!==code)return false;
   if(codes.some((code,n)=>(specialSkills.has(code)||singles.includes(code))&&!e.sources.some(s=>s[0]===n)))return false;
  }
  for(const [j,tap] of e.taps.entries()){
   if(w.slot==='sleep'&&tap[0]===7.5){
    if(e.version===3&&miss.default!==undefined){
     let k=0;
     for(const row of e.timeline)if(row[2]===778&&
       Math.abs(e.preReset[k++]-(miss.get(w.teamIds[row[1]])??miss.default))>EPS)return false;
    }
    miss.clear();miss.default=1;
   }
   const seen=new Set();
   // V4 preview rows lack frozen rates. Cross-check repeated casts in
   // the same adoption only. Earlier slots may come from older builds.
   const take=(n,dex,prob)=>{
    const id=w.teamIds[n];
    if(!id||seen.has(n)||who(n)&&specialSkills.get(codes[n])!==dex)return false;
    seen.add(n);
    if(e.version===2&&i>=(p.anchorIndex??0)){
     if(rates.has(id)&&rates.get(id)!==prob)return false;
     rates.set(id,prob);
    }
    return true;
   };
   for(const [k,n,dex,sl,q,prob,cap,total,v,s] of e.timeline){
    if(k!==j)continue;
    const id=w.teamIds[n];
    if(!take(n,dex,prob))return false;
    if(dex===778&&miss.default!==undefined){
     if(Math.abs((miss.get(id)??miss.default)-s)>EPS)return false;
     miss.set(id,disguise(exposure([q,prob,cap,total],1),s,v).S);
    }
   }
   const prep=rows(e.effects,j);
   for(const row of prep)if(row.length===9&&!take(row[8],row[7],row[1]))return false;
   if(e.version===2&&(codes.some((code,n)=>specialSkills.has(code)&&!seen.has(n))||
     prep.filter(r=>r.length===6).length>codes.filter(code=>!code||singles.includes(code)).length))return false;
  }
  return true;
 }
 function validOrigin(p,state){
  const flow=state?.flow;
  if(!flow?.revision&&!p.planningBasis?.includes?.('"MAGO1"'))return true;
  try{
   const basis=JSON.parse(p.planningBasis),tags=basis.filter(r=>Array.isArray(r)&&r[0]==='MAGO1');
   if(tags.length!==1||tags[0].length!==2)return false;
   const tag=tags[0][1],store=root.PokeF4CRealStoreV112;
   if(!store.validZone(tag,store.zoneKey(p))||tag.revision!==flow?.revision||
     tag.field!==basis[0].field||p.inputBasis?.zone&&p.inputBasis.zone!==tag.revision)return false;
   const at=Date.parse(tag.at),anchor=Date.parse(p.anchorAt);
   if(!(at<=anchor))return false;
   const z=flow.zone,x=tag.value;
   if(x===null)return at<anchor||!z;
   if(!z||!Array.isArray(z.mass)||z.mass.some(r=>!Array.isArray(r)||r[0]<x))return false;
   if(at===anchor&&tag.inventoryRevision!==p.inventoryRevision)return false;
   if(at===anchor||x===240)return z.start===x&&z.step===0&&z.mean===x&&
     z.mass.length===1&&z.mass[0].length===2&&z.mass[0][0]===x&&z.mass[0][1]===1;
   if(z.start===240)return z.mean===240&&z.step===0&&z.mass.length===1;
   // A certain cast can collapse the support to a new point before
   // saturation. Subsequent rolls then use that point as the origin.
   if(z.start<x||(z.start-x)%2)return false;
   if(!z.step)return z.mass.length===1&&z.mass[0][0]===z.start&&z.mean===z.start;
   return z.step%2===0&&z.mass.every(([v])=>v===240||v>=z.start&&(v-z.start)%z.step===0);
  }catch{return false;}
 }
 function validPlan(p,parent){

  if(p?.collectionVersion!==2||!Array.isArray(p.slots)||p.slots.length!==29||
   !Array.isArray(p.openingSeed)||p.openingSeed.length!==2||
   !p.openingSeed.every((x,i)=>Number.isInteger(x)&&x>=0&&x<=(i?70:200)))return false;
  if(p.slots.some(w=>!w)||p.collectionCheck!==planCheck(p))return false;
  const partial=p.kind==='F5_PARTIAL_PLAN_V119';
  if(typeof p.revision!=='string'||!p.revision.trim()||!validDisplay(p,parent))return false;
  if(partial){
   if(p.version!==1||Object.hasOwn(p,'boxAdjustedCredit')||
    (p.rootPlanRevision===null?(!Number.isInteger(p.firstAnchorIndex)||p.rootCheck!==null):
     (typeof p.rootPlanRevision!=='string'||!p.rootPlanRevision.trim()||p.firstAnchorIndex!==undefined||
      typeof p.rootCheck!=='string'||!p.rootCheck)))return false;
   if(parent!==undefined&&(p.rootPlanRevision!==(parent?.revision??null)||p.rootCheck!==(parent?.collectionCheck??null)||
    parent&&(parent.kind!=='REAL_BOX_PLAN_V112'||parent.eventId!==p.eventId||parent.weekStart!==p.weekStart||
      parent.revision===p.revision||parent.sourceCommit!==p.sourceCommit||!validPlan(parent))))return false;
   if(p.prepForecastFrom!==undefined&&!(typeof p.prepForecastFrom==='string'&&
    Date.parse(p.slots[0].startsAt)<=Date.parse(p.prepForecastFrom)&&Date.parse(p.prepForecastFrom)<=Date.parse(p.anchorAt)))return false;
  }else if(p.kind!=='REAL_BOX_PLAN_V112'||p.version!==undefined||p.firstAnchorIndex!==undefined||
   p.rootPlanRevision!==undefined||p.rootCheck!==undefined)return false;
  const first=p.firstAnchorIndex??0,active=partial?p.anchorIndex:0;
  if(!Number.isInteger(first)||!Number.isInteger(active)||first<0||active<first||active>28)return false;
  if(partial&&Date.parse(p.anchorAt)!==Date.parse(p.inventorySavedAt))return false;
  if(Object.hasOwn(p,'earlyBreakfast')){
   const mark=p.earlyBreakfast,w=p.slots[1],e=w.energyForecast;
   if(!partial||mark?.v!==1||mark.status!=='COOKED'||Object.keys(mark).length!==2||
      first!==0||!p.anchorEffects||p.breakfastUse!==undefined||
      w.mealAt!==undefined||w.foodChance!==undefined||w.potChance!==undefined||
      !energy(e?.before)||e.instant?.meal!==0||e.spread?.meal!==0||
      (w.recipeId===null?e.before.meal!==0:!e.before.meal)||
      active===0&&(e.before.berry||e.before.skill))return false;
  }
  // M44: bit 1..6 = Tue..Sun. Monday retains its v1 mark and checks.
  if(Object.hasOwn(p,'earlyDays')){
   const days=p.earlyDays,at=Date.parse(p.anchorAt),start=Date.parse(p.weekStart+'T04:00:00+09:00');
   if(!partial||!p.anchorEffects||!Number.isInteger(days)||days<2||days>126||days%2)return false;
   for(let day=1;day<7;day++)if(days&(1<<day)){
    const i=4*day+1,w=p.slots[i],e=w.energyForecast;
    if(first>=i||!(at>=start+day*24*H)||w.day!==day||w.slot!=='morning'||
       w.mealAt!==undefined||w.foodChance!==undefined||w.potChance!==undefined||
       !energy(e?.before)||e.instant?.meal!==0||e.spread?.meal!==0||
       w.recipeId===null&&e.before.meal!==0||active<i&&(e.before.berry||e.before.skill))return false;
   }
  }
  if(partial&&!validOrigin(p,p.anchorEffects))return false;
  if(partial&&p.anchorEffects!==null){
   const state=p.anchorEffects;
   const distribution=a=>Array.isArray(a)&&a.every(positive)&&Math.abs(a.reduce((s,v)=>s+v,0)-1)<1e-12;
   if(!Array.isArray(state?.pot)||state.pot.length>201||
    !state.pot.every(x=>Array.isArray(x)&&x.length===2&&Number.isInteger(x[0])&&x[0]>=0&&x[0]<=200)||
    !distribution(state.pot.map(x=>x[1]))||!distribution(state.tasty)||state.tasty.length!==71||
    !validSnapshot(state,distribution)||!Array.isArray(state.inputs)||state.inputs.length!==2||
    !state.inputs.every((v,i)=>v===null||Number.isInteger(v)&&v>=0&&v<=(i?70:200)))return false;
  }
  let total=0;
  const miss=new Map(),rates=new Map();
  for(const [i,w] of p.slots.entries()){
   if(!w||i===0&&w.teamIds?.length)return false;
   if(partial&&(w.windowPhase!==(i<active?'PAST_FORECAST_ONLY':i===active?'ACTIVE_REMAINDER':'FUTURE_FORECAST')||
    i<active&&w.remainingHours!==0))return false;
   if(i<first){if(w.energyForecast!==undefined||w.teamIds?.length||w.recipeId!==null)return false;continue;}
   if(i===active){
    const flow=p.anchorEffects?.flow;
    const unseen=partial&&Number.isInteger(p.firstAnchorIndex)&&
     !p.slots.slice(first,i).some(s=>s.slot==='sleep'&&s.day>=0);
    miss.clear();miss.default=(flow?.unknown??unseen)?0:1;
    for(const [id,s] of Object.entries(flow?.miss??{}))miss.set(id,s);
   }
   if(!valid(w))return false;
   if(w.energyForecast.version>=2){
    if(!checkActors(p,parent,i,i<active?new Map():miss,rates))return false;
   }else if(w.energyForecast.taps.length&&p.displayTeams?.[i]?.some(idx=>{
    // A C2 actor with a collection cannot be downgraded to an
    // ordinary legacy window by removing all extension fields.
    const actor=idx<0?parent?.displayIndividuals?.[-idx-1]:p.displayIndividuals[idx];
    return actor&&specialSkills.has(root.PokeF1LegalBuild?.additionalForm(actor.pokemon)?.sourceProfile.mainSkill);
   }))return false;
   if(i>=active&&w.energyForecast.version===1&&w.slot==='sleep'&&w.day>=0){miss.clear();miss.default=1;}
   const e=w.energyForecast;
   if(i>=active){
    const start=partial&&i===active?p.anchorAt:w.startsAt;
    if(Date.parse(e.from)!==Date.parse(start)||
     partial&&w.remainingHours!==(Date.parse(w.endsAt)-Date.parse(start))/H)return false;
    total+=e.instant.meal+e.spread.skill+e.spread.berry;
   }
  }
  const expected=partial?p.expectedRemainingEnergy:p.expectedEnergy;
  return positive(expected)&&Math.abs(total-expected)<=.001;
 }
 // Only the sealed display at that slot can establish dual eligibility
 // after a Box edit. Negative references point into the adopted root plan.
 function secondaryConflict(plan,slot,parent){
  const pos=slot.teamIds.indexOf(plan.secondaryId);
  if(pos<0)return false;
  const i=plan.displayTeams?.[plan.slots.indexOf(slot)]?.[pos];
  const who=i<0?parent?.displayIndividuals?.[-i-1]:plan.displayIndividuals?.[i];
  const code=root.PokeF1LegalBuild?.additionalForm(who?.pokemon)?.sourceProfile.mainSkill;
  return !root.PokeF1SkillValues?.dualRole?.(code);
 }
 // Search and replay have different shapes. Neither reference belongs
 // in the earned-energy ledger or the final energy-only improvement gate.
 const comparisonTotal=(energy,magnet,bonus)=>energy+(magnet||0)+(bonus||0);
 const stateComparison=s=>comparisonTotal(s.energy,s.magnetReference,s.bonusReference);
 const resultComparison=r=>comparisonTotal(r.energyExpected,r.ingredientMagnetReferenceExpected,r.bonusReference);
 const api={generation:"v217/2",bindActors,advanceZone,zoneSeed,zonePrice,reprice,nightCredit,applyCast,disguise,pieces,sleep,duration,screen,collect,post,depart,reserves,guard,rescue,engine,
  ledger,balance,clone,add,rows,visit,exposure,support,elapsed,seal,valid,validPlan,planCheck,checksum,secondaryConflict,stateComparison,resultComparison};
 root.PokeCollection=Object.freeze(api);
 if(typeof module==='object'&&module.exports)module.exports=root.PokeCollection;
})(globalThis);
