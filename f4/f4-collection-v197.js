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
 const directSkills=new Set(['Charge Strength S','Charge Strength M','Charge Strength S (Random)','Charge Strength M (Bad Dreams)']);
 function engine(profiles,values,model,kernel,capacity,strength,bonus,magnet){
  // Never reuse inventory-dependent projections or share a cache between proposals.
  const projections=new Map();
  function project(team,w,a,b,h){
   const clean=!Object.keys(h).length;
   const key=team.join(',')+'|'+w.slot+'|'+a+'|'+b;
   if(clean&&projections.has(key))return projections.get(key);
   const members=team.map(id=>profiles.get(id));
   const hb=members.filter(p=>p.helpingBonus).length;
   const units=members.reduce((s,p)=>s+(p.berryEnergyPerItem||0),0);
   const dt=duration(w,a,b),food={},stocks=[],prep=[],draw=[],knots=[],curve=[],grants=[];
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
    const prob=rate.skillProbabilityPerEligibleHelp;
    if(!prob||!q||!values)continue;
    const t=values.appendStock(undefined,q,prob,['Skills','All'].includes(p.skillSpecialty)?2:1);
    if(!t.mean)continue;
    const code=p.skillCode,level=p.selectedMainSkillLevel;
    const effect=values.skillValue(code,level,{fieldBonusPercent:bonus});
    const direct=directSkills.has(code)?effect?.value||0:
     model&&values.isBurst(p)?values.berryBurstEnergy(p,units-p.berryEnergyPerItem,members)||0:0;
    casts+=t.mean;
    // [eligible helps, probability, stock cap, all helps, value per cast]
    const exposure=[q,prob,t.cap,n];
    if(direct){skill+=direct*t.mean;curve.push([...exposure,direct]);}
    else if(model&&values.isIngredientMagnet(code)){
     const value=values.ingredientMagnetReference(p,t.mean,magnet);
     if(value==null)unpriced+=t.mean;
     else reference+=value;
    }else if(model&&values.usesTeamHelps(p)){
     stocks.push({actor:p,count:t.mean});
     grants.push(exposure);
    }else if(model&&effect?.status==='BASE_VALUE_ONLY'&&
      (effect.unit==='POT_CAPACITY_DELTA'||code==='Tasty Chance S')){
     prep.push({t,row:[...exposure,code==='Tasty Chance S'?0:effect.value,level]});
    }else if(model&&p.ingredientDrawPool){
     const batch=model.forecastDraw(p,t,values);
     if(batch)draw.push(batch);
    }else other+=t.mean;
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
   const result={other,help,auto,berry,skill,reference,unpriced,casts,food,amount:total(food),
    extra,prep,draw,knots,curve,grants};
   if(clean&&projections.size<3000)projections.set(key,result);
   return result;
  }
  return function step(team,w,from,bag,held,tasty,potOdds,draws,reserve,log,nextDish=null){
   const h=clone(held),events=[],knots=[],curve=[],grants=[],effects=[];
   depart(h,team,log?.loss);
   let stock={...bag},berry=0,skillEnergy=0,magnetReference=0,magnetUnpriced=0,helps=0,pressure=false;
   for(const [a,b] of pieces(w,from)){
    const part=project(team,w,a,b,h);
    const {food,extra,prep,draw}=part;
    for(const {t,row} of prep){
     if(row[4])potOdds=model.potCast(potOdds,row[4],t,t.cap);
     else tasty=model.expectedTastyCast(tasty,row[5],t,t.cap,values,kernel);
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
    skillEnergy+=part.skill;
    magnetReference+=part.reference;
    magnetUnpriced+=part.unpriced;
    const j=events.length;
    if(part.knots.length)knots.push([j,...part.knots]);
    if(part.curve.length)curve.push([j,...part.curve]);
    if(part.grants.length)grants.push([j,...part.grants]);
    if(prep.length)effects.push([j,...prep.map(p=>p.row)]);
    events.push([b,part.berry,part.auto,part.skill,extra?.berry||0]);
   }
   return {stock,held:h,tasty,potOdds,draws,pressure,helps,berry,skillEnergy,
    magnetReference,magnetUnpriced,detail:{taps:events,knots,curve,grants,effects}};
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
 function valid(w){
  const e=w?.energyForecast;
  if(e?.version!==1||typeof e.from!=='string'||!Array.isArray(e.taps)||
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
        key==='effects'?row.length!==6||!Number.isInteger(row[5])||row[5]<1||row[5]>8:
        row.length!==5))return false;
    }
   }
  }
  for(const [j,t] of e.taps.entries()){
   const knots=rows(e.knots,j);
   if(Math.abs(knots.reduce((s,k)=>s+k[1],0)-t[2])>EPS||
    knots.reduce((s,k)=>s+k[2],0)>t[1]+EPS||
    Math.abs(rows(e.curve,j).reduce((n,row)=>n+row[4]*exposure(row,1).mean,0)-t[3])>EPS||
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
  if(partial&&p.anchorEffects!==null){
   const state=p.anchorEffects;
   const distribution=a=>Array.isArray(a)&&a.every(positive)&&Math.abs(a.reduce((s,v)=>s+v,0)-1)<1e-12;
   if(!Array.isArray(state?.pot)||state.pot.length>201||
    !state.pot.every(x=>Array.isArray(x)&&x.length===2&&Number.isInteger(x[0])&&x[0]>=0&&x[0]<=200)||
    !distribution(state.pot.map(x=>x[1]))||!distribution(state.tasty)||state.tasty.length!==71||
    !Array.isArray(state.inputs)||state.inputs.length!==2||
    !state.inputs.every((v,i)=>v===null||Number.isInteger(v)&&v>=0&&v<=(i?70:200)))return false;
  }
  let total=0;
  for(const [i,w] of p.slots.entries()){
   if(!w||i===0&&w.teamIds?.length)return false;
   if(partial&&(w.windowPhase!==(i<active?'PAST_FORECAST_ONLY':i===active?'ACTIVE_REMAINDER':'FUTURE_FORECAST')||
    i<active&&w.remainingHours!==0))return false;
   if(i<first){if(w.energyForecast!==undefined||w.teamIds?.length||w.recipeId!==null)return false;continue;}
   if(!valid(w))return false;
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
 const api={generation:"v209/2",pieces,sleep,duration,screen,collect,post,depart,reserves,guard,rescue,engine,
  ledger,balance,clone,add,rows,visit,exposure,support,elapsed,seal,valid,validPlan,planCheck,checksum};
 root.PokeCollection=Object.freeze(api);
 if(typeof module==='object'&&module.exports)module.exports=root.PokeCollection;
})(globalThis);
