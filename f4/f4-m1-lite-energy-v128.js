/* M1 v128: shared, bounded event-aware energy model.
 * Energy is a comparison estimate, not a game-exact stochastic simulator.
 * Immutable public provenance only; no box writes or user-identifying data.
 * Tasty chance reuses the v102 71-state cooking probability kernel.
 */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeM1LiteEnergyV128=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const fail=reason=>Object.freeze({status:'BLOCKED',reason});
 const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const valid=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 const MULTIPLIERS=['dish','skillTrigger','carryLimitMul','potSize','dreamShard',
  'skillIngredient','ingredientMagnet','ingredientDraw','berryBurst'];
 const INTEGERS=['ingredient','berry','skillLevel','carryLimitAdd','globalCarryLimitAdd','energyFromDish'];
 const OUTSIDE=new Set(['dreamShard']);
 // These bonuses can be omitted only in a labeled estimate. Ingredient
 // multipliers below 1 could overstate recipe feasibility and are blocked.
 const REFERENCE=new Set(['skillIngredient','ingredientMagnet','ingredientDraw','berryBurst','energyFromDish']);
 const TYPES=new Set(['normal','fire','water','electric','grass','ice','fighting','poison','ground',
  'flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy']);
 const FIELD_TYPES=Object.freeze({
  'シアンの砂浜':['water','fairy','flying'],
  'トープ洞窟':['fire','ground','rock'],
  'ウノハナ雪原':['ice','normal','dark'],
  'ラピスラズリ湖畔':['grass','fighting','psychic'],
  'ゴールド旧発電所':['electric','ghost','steel'],
  'アンバー渓谷':['poison','bug','dragon']
 });
 // Pinned upstream field IDs are used only to check an independently supplied scope.
 const AREA_FIELDS=['ワカクサ本島',...Object.keys(FIELD_TYPES),'ワカクサ本島EX','シアンの砂浜EX'];
 const RANDOM_FIELDS=new Set(['ワカクサ本島','ワカクサ本島EX','シアンの砂浜EX']);
 const HOLIDAY_ID='pokesleep-tool:holiday 2026:2026-12-21';
 const GREENGRASS=Object.freeze(['ワカクサ本島','ワカクサ本島EX']);
 const holiday=Object.freeze({
  end:'2026-12-28',fields:GREENGRASS,type:'ice',
  effects:Object.freeze({ingredient:1,skillTrigger:1.25,skillLevel:3,dreamShard:2,
   fixedBerries:Object.freeze(['ice',null,null]),fixedAreas:Object.freeze([0,7])}),
  url:'https://www.pokemonsleep.net/news/343734363633303739343630373332393334/'
 });
 const confirmedFixedEvents=new Map([
  [HOLIDAY_ID,holiday],
  ['pokesleep-tool:halloween 2026:2026-10-26',{
   end:'2026-11-02',fields:GREENGRASS,type:'ghost',
   effects:{ingredient:1,skillTrigger:1.25,skillLevel:3,fixedBerries:['ghost',null,null],fixedAreas:[0,7]},
   url:'https://www.pokemonsleep.net/news/343433383634343334313633353830393330/'
  }]
 ]);
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const unique=x=>new Set(x).size===x.length;
 const validFields=x=>Array.isArray(x)&&x.length>0&&unique(x)&&x.every(f=>AREA_FIELDS.includes(f));
 const code=(v,master)=>TYPES.has(v)?v:Object.keys(master?.types??{}).find(k=>TYPES.has(k)&&master.types[k]===v);
 function verifiedScope(source){
  const rule=confirmedFixedEvents.get(source.id);
  if(!rule)return null;
  const fx=source.verifiedEffects;
  const matchingFields=scope=>scope==null||validFields(scope)&&same([...scope].sort(),[...rule.fields].sort());
  const matches=source.end===rule.end&&!source.foodAll&&
   (source.officialSource==null||source.officialSource===rule.url)&&same(source.verifiedTarget,{type:[rule.type]})&&
   plain(fx)&&Object.keys(fx).every(k=>Object.hasOwn(rule.effects,k))&&
   Object.entries(rule.effects).every(([k,v])=>k==='fixedAreas'&&!Object.hasOwn(fx,k)||same(fx[k],v))&&
   matchingFields(source.eligibleFields)&&matchingFields(source.fixedBerryFields);
  return matches?{fields:[...rule.fields],url:rule.url}:fail('M1_EVENT_PROVENANCE_MISMATCH');
 }
 function inspectEvent({weekStart,eventId,fields}){
  const {field,source}=fields??{};
  if(typeof weekStart!=='string'||typeof eventId!=='string')return fail('M1_EVENT_OWNER_MISSING');
  if(field&&!AREA_FIELDS.includes(field))return fail(typeof field==='string'&&field.endsWith('EX')?
   'EX_EVENT_CONDITIONS_UNVERIFIED':'M1_EVENT_FIELD_INVALID');
  if(source==null){
   const prefix='manual:'+weekStart,suffix=eventId.slice(prefix.length);
   return eventId===prefix||eventId.startsWith(prefix)&&/^-[1-9][0-9]*$/.test(suffix)?
    {status:'EVENT_READY',applicable:false,fixed:[],rows:[],unmodeled:[]}:fail('M1_EVENT_SOURCE_REQUIRED');
  }
  if(!plain(source)||source.id!==eventId||source.start!==weekStart||!eventId.endsWith(':'+weekStart)||
   !/^pokesleep-tool:[\w \-]+:\d{4}-\d\d-\d\d$/.test(eventId)||
   typeof source.upstreamRevision!=='string'||!source.upstreamRevision.trim()||
   Object.hasOwn(source,'sourceKey')&&(typeof source.sourceKey!=='string'||
    eventId!=='pokesleep-tool:'+source.sourceKey+':'+weekStart)||
   !plain(source.verifiedEffects)||!plain(source.verifiedTarget))
   return fail('M1_EVENT_PROVENANCE_MISMATCH');
  if(source.end!=null){
   const start=Date.parse(weekStart+'T00:00:00Z'),end=Date.parse(source.end+'T00:00:00Z');
   if(end-start!==7*86400000)return fail('M1_EVENT_PROVENANCE_MISMATCH');
  }
  const fx=source.verifiedEffects,target=source.verifiedTarget,verified=verifiedScope(source);
  if(verified?.status==='BLOCKED')return verified;
  if(Object.keys(target).some(k=>!['specialty','type'].includes(k))||
   Object.hasOwn(target,'specialty')&&!['Berries','Ingredients','Skills','All'].includes(target.specialty)||
   Object.hasOwn(target,'type')&&(!Array.isArray(target.type)||!target.type.length||
    !unique(target.type)||target.type.some(t=>!TYPES.has(t))))
   return fail('M1_EVENT_TARGET_UNVERIFIED');
  if(MULTIPLIERS.some(k=>Object.hasOwn(fx,k)&&!valid(fx[k],.05,20))||
   INTEGERS.some(k=>Object.hasOwn(fx,k)&&(!Number.isSafeInteger(fx[k])||fx[k]<0||fx[k]>1000)))
   return fail('M1_EVENT_EFFECT_INVALID');
  if(Object.entries(fx).some(([key,value])=>!['fixedBerries','fixedAreas'].includes(key)&&
   (!/^[a-zA-Z][a-zA-Z0-9]{0,59}$/.test(key)||
    !['string','boolean','number'].includes(typeof value)||
    typeof value==='number'&&!valid(value,-10000,10000)||
    typeof value==='string'&&value.length>100||
    REFERENCE.has(key)&&key!=='energyFromDish'&&value<1||
    ['extraIng','bigBerry'].includes(key)&&(typeof value!=='string'||!value||value.length>80))))
   return fail('M1_EVENT_EFFECT_INVALID');
  const scope=verified?.fields??source.eligibleFields;
  const fixed=Object.hasOwn(fx,'fixedBerries')?fx.fixedBerries:[null,null,null];
  if(!Array.isArray(fixed)||fixed.length!==3||fixed.some(t=>t!==null&&!TYPES.has(t))||
   !unique(fixed.filter(Boolean)))return fail('M1_EVENT_EFFECT_INVALID');
  const hasFixed=fixed.some(Boolean),areas=fx.fixedAreas;
  if(Object.hasOwn(fx,'fixedAreas')&&(!Array.isArray(areas)||!areas.length||!unique(areas)||
   areas.some(i=>!Number.isInteger(i)||!AREA_FIELDS[i])))return fail('M1_EVENT_EFFECT_INVALID');
  if(scope!=null&&!validFields(scope))return fail('M1_EVENT_SCOPE_UNVERIFIED');
  const berryScope=source.fixedBerryFields??scope;
  if(areas&&!hasFixed||hasFixed&&(!source.end||!validFields(scope)||!validFields(berryScope)||
    berryScope.some(f=>!scope.includes(f))||
   areas&&!same(areas.map(i=>AREA_FIELDS[i]).sort(),[...berryScope].sort())))
   return fail('M1_EVENT_SCOPE_UNVERIFIED');
  if((scope||hasFixed)&&!field)return fail('M1_EVENT_FIELD_REQUIRED');
  const applicable=!scope||scope.includes(field),fixedHere=hasFixed&&berryScope.includes(field);
  if(fixedHere&&EX_FIELDS[field]?.mainTypes&&fixed[0]&&!EX_FIELDS[field].mainTypes.includes(fixed[0]))
   return fail('M1_EVENT_FAVORITES_CONFLICT');
  const rows=Object.entries(fx).filter(([key])=>key!=='fixedAreas').map(([key,value])=>{
   let state;
   if(!applicable||key==='fixedBerries'&&!fixedHere)state='OUTSIDE_FIELD';
   else if(OUTSIDE.has(key))state='OUTSIDE_MODEL';
   else if(REFERENCE.has(key))state=value===(key==='energyFromDish'?0:1)?'APPLIED':'REFERENCE';
   else if(MULTIPLIERS.includes(key)||INTEGERS.includes(key)||key==='fixedBerries')state='APPLIED';
   else state='BLOCKED';
   return {key,value,state};
  });
  const blocked=rows.filter(row=>row.state==='BLOCKED').map(row=>row.key);
  if(blocked.length)return {...fail('M1_EVENT_EFFECT_UNMODELED'),rows,unmodeled:blocked,fixed:fixedHere?fixed:[]};
  return {status:'EVENT_READY',applicable,fixed:fixedHere?fixed:[],rows,
   unmodeled:rows.filter(row=>row.state==='REFERENCE').map(row=>row.key)};
 }
 function omissionNames(keys){
  const labels={skillIngredient:'食材獲得系スキルの個数補正',ingredientMagnet:'食材ゲットSの個数補正',
   ingredientDraw:'食材セレクトSの個数補正',berryBurst:'きのみバースト倍率',energyFromDish:'料理のげんき回復'};
  return keys.map(key=>Object.hasOwn(labels,key)?labels[key]:key).join('、');
 }
 function eventIssue(result){
  const reasons={
   M1_EVENT_OWNER_MISSING:'対象週とイベントを確認してください。',
   M1_EVENT_SOURCE_REQUIRED:'イベントの補正データを確認できません。イベントを選択し直してください。',
   M1_EVENT_PROVENANCE_MISMATCH:'イベント補正を原典と照合できません。作戦タブで最新の補正を選択し、イベント条件を保存してください。',
   M1_EVENT_TARGET_UNVERIFIED:'補正対象のポケモンを確認できません。イベントの最新データを確認してください。',
   M1_EVENT_FIELD_INVALID:'フィールドを確認し、イベント条件を保存してください。',
   M1_EVENT_FIELD_REQUIRED:'補正の適用判定にフィールドが必要です。フィールドを選択してください。',
   M1_EVENT_SCOPE_UNVERIFIED:'補正の適用範囲を確認できません。イベントの最新データを確認してください。',
   M1_EVENT_EFFECT_INVALID:'補正の値または形式が不正です。イベントの最新データを確認してください。',
   M1_EVENT_EFFECT_UNMODELED:'安全に分離できない補正があります。イベントの最新データを確認してください。',
   M1_EVENT_FAVORITES_CONFLICT:'イベントの確定きのみとフィールドの条件が競合しています。',
   EVENT_FAVORITE_BERRIES_UNKNOWN:'好物きのみ3種を確認し、イベント条件を保存してください。',
   EX_EVENT_CONDITIONS_UNVERIFIED:'EXのフィールド・好物きのみ・週替わり効果を確認し、保存してください。'
  };
  return reasons[result?.reason]||'';
 }
 function needsBerrySetup(field,inspection){
  return !!field&&(RANDOM_FIELDS.has(field)||!!inspection.fixed?.length);
 }
 function favoriteTypes(ctx,master,inspection=inspectEvent(ctx)){
  if(inspection.status!=='EVENT_READY')return null;
  const field=ctx.fields?.field;
  const chosen=needsBerrySetup(field,inspection)?
   ctx.savedBerrySetup?.types:FIELD_TYPES[field];
  if(!Array.isArray(chosen)||chosen.length!==3)return null;
  const types=chosen.map(v=>code(v,master));
  return types.every(Boolean)&&unique(types)&&inspection.fixed.every((type,i)=>!type||type===types[i])?types:null;
 }
 const neutral=Object.freeze({status:'EVENT_READY',official:false,dish:1,
  skillTrigger:1,ingredient:0,berry:0,skillLevel:0,potSize:1,
  carryLimitAdd:0,globalCarryLimitAdd:0,carryLimitMul:1,
  target:Object.freeze({}),sourceId:null,unmodeled:[],
  referenceOnly:true});
 const EX_FIELDS=Object.freeze({
  'ワカクサ本島EX':Object.freeze({mainTime:.90,otherTime:1.15,mainCarry:0}),
  'シアンの砂浜EX':Object.freeze({mainTime:.80,otherTime:1.35,mainCarry:5,
   mainTypes:Object.freeze(['fairy','flying','water'])})
 });
 function exField(ctx,master){
  const field=ctx?.fields?.field;
  if(typeof field!=='string'||!field.endsWith('EX'))return null;
  const rules=EX_FIELDS[field],setup=ctx.savedBerrySetup;
  const labels=master?.types;
  if(!rules||!labels||!Array.isArray(setup?.types)||setup.types.length!==3||
   !['berry','ingredient','skill'].includes(setup.exEffect))
   return fail('EX_EVENT_CONDITIONS_UNVERIFIED');
  const types=setup.types.map(type=>typeof type==='string'&&(Object.hasOwn(labels,type)?type:
   Object.keys(labels).find(key=>labels[key]===type)));
  if(types.some(type=>!type)||new Set(types).size!==3||
   rules.mainTypes&&!rules.mainTypes.includes(types[0]))
   return fail('EX_EVENT_CONDITIONS_UNVERIFIED');
  return Object.freeze({status:'EX_READY',field,types:Object.freeze(types),
   effect:setup.exEffect,...rules});
 }
 // Only the saved F3 form can project a pot from incomplete weekly choices.
 // Never construct an energy model or fill missing slots here.
 function pendingPrepPot(ctx,master){
  const verified=inspectEvent(ctx);
  if(verified.status!=='EVENT_READY')return verified;
  const {field,source}=ctx.fields,setup=ctx.savedBerrySetup,rules=EX_FIELDS[field];
  const invalid=fail(rules?'EX_EVENT_CONDITIONS_UNVERIFIED':'EVENT_FAVORITE_BERRIES_UNKNOWN');
  if(!needsBerrySetup(field,verified)||!plain(setup)||!Array.isArray(setup.types)||
   setup.types.length!==3||Object.keys(setup).some(k=>!['types','exEffect'].includes(k))||
   (rules?!['','berry','ingredient','skill'].includes(setup.exEffect):setup.exEffect!==null))
   return invalid;
  const chosen=new Set();
  for(let i=0;i<3;i++){
   const value=setup.types[i],fixed=verified.fixed[i];
   if(value===''&&!fixed)continue;
   const type=typeof value==='string'&&code(value,master);
   if(!type||chosen.has(type)||fixed&&fixed!==type||
    i===0&&rules?.mainTypes&&!rules.mainTypes.includes(type))return invalid;
   chosen.add(type);
  }
  if(chosen.size===3&&setup.exEffect!=='')return invalid;
  return {status:'PREP_PENDING',potSize:verified.applicable?source.verifiedEffects.potSize??1:1};
 }
 function event(ctx,master){
  const verified=inspectEvent(ctx??{});
  if(verified.status!=='EVENT_READY')return verified;
  const ex=exField(ctx,master);
  if(ex?.status==='BLOCKED')return ex;
  const favorites=favoriteTypes(ctx,master,verified);
  if(ctx.fields?.field&&!favorites)return fail('EVENT_FAVORITE_BERRIES_UNKNOWN');
  const source=ctx.fields?.source,fx=verified.applicable?source.verifiedEffects:{};
  if(!verified.applicable)return Object.freeze({...neutral,...(ex?{ex}:{}),
   ...(favorites?{favoriteTypes:favorites}:{}),...(source?{sourceId:source.id}:{}),rows:verified.rows});
  return Object.freeze({...neutral,official:true,sourceId:source.id,target:source.verifiedTarget,
   dish:fx.dish??1,skillTrigger:fx.skillTrigger??1,ingredient:fx.ingredient??0,berry:fx.berry??0,
   skillLevel:fx.skillLevel??0,carryLimitAdd:fx.carryLimitAdd??0,globalCarryLimitAdd:fx.globalCarryLimitAdd??0,
   carryLimitMul:fx.carryLimitMul??1,potSize:fx.potSize??1,
   ...(ex?{ex}:{}),...(favorites?{favoriteTypes:favorites}:{}),
   rows:verified.rows,unmodeled:verified.unmodeled});
 }
 const applies=(p,event)=>{
  if(!event.official)return false;
  const target=event.target;
  return (target.specialty==null||p.skillSpecialty===target.specialty||p.skillSpecialty==='All')&&
   (target.type==null||Array.isArray(target.type)&&
    typeof p.pokemonType==='string'&&target.type.includes(p.pokemonType));
 };
 function skillLevelBonus(p,event){
  return (applies(p,event)?event.skillLevel:0)+Number(event.ex?.types[0]===p.pokemonType&&!!event.ex);
 }
 // Multiply the verified decimal multiplier as a fraction so an exact
 // integer (e.g. 25 * 1.12) is never rounded up twice.
 function adjustedCarry(base,add,mul,camp){
  const n=(base+add)*(camp?6:1),d=camp?5:1;
  if(mul===1)return Math.ceil(n/d);
  const [whole,part='']=String(mul).split('.');
  const divisor=BigInt(d)*10n**BigInt(part.length);
  return Number((BigInt(n)*BigInt(whole+part)+divisor-1n)/divisor);
 }
 function withEvent(profiles,event,skillValues){
  if(event?.status!=='EVENT_READY'||!Array.isArray(profiles))
   return fail('M1_EVENT_ROSTER_MISSING');
  if(!event.official&&!event.ex)return {status:'ROSTER_READY',profiles};
  const list=[];
  for(const p of profiles){
   if(!plain(p)||!Array.isArray(p.ratesByTeammateBonus))return fail('M1_ROSTER_INVALID');
   const affected=applies(p,event),ex=event.ex;
   const favorite=ex?.types.includes(p.pokemonType);
   const main=ex?.types[0]===p.pokemonType&&favorite;
   const time=ex?(main?ex.mainTime:favorite?1:ex.otherTime):1;
   const skillLevel=skillLevelBonus(p,event);
   // The fixed main +1 stacks. Same-kind weekly/event chance and ingredient
   // effects use the stronger applicable bonus, as in the upstream model.
   const eventTrigger=affected?event.skillTrigger:1;
   const exTrigger=favorite&&ex.effect==='skill'?1.25:1;
   const skillTrigger=exTrigger>1?Math.max(exTrigger,eventTrigger):eventTrigger;
   let eventAddsSkillChance=false;
   const ingredientBonus=Math.max(affected?event.ingredient:0,favorite&&ex.effect==='ingredient'?
    (['Ingredients','All'].includes(p.skillSpecialty)?1.5:1):0);
   const berryMultiplier=favorite&&ex.effect==='berry'?2.4:2;
   const unit=berryMultiplier===2?p.berryEnergyPerItem:
    Math.ceil(p.berryEnergyPerItem/2*berryMultiplier-1e-9);
   if(berryMultiplier!==2&&!valid(unit,1,100000))return fail('EX_BERRY_UNIT_UNVERIFIED');
   const level=p.selectedMainSkillLevel;
   let nextLevel=level;
   if(skillLevel>0&&p.skillCode){
    if(!Number.isSafeInteger(level)||!skillValues?.skillValue)
     return fail('M1_EVENT_SKILL_LEVEL_SOURCE_MISSING');
    // Skill level ceilings are independently pinned by F1-C even for
    // contextual skills (Metronome, Skill Copy, Versatile, Stockpile).
    // A missing numeric *effect* table must not make the legal level
    // increment invalid or block the entire real Box roster.
    // This does NOT price contextual effects into weekly energy.
    let max=skillValues.maxLevel?.(p.skillCode);
    if(!Number.isSafeInteger(max)||max<1||max>8){
     // Backward-compatible oracle dependency: numeric effect tables alone
     // may still establish a cap for supported direct-value skills.
     max=0;
     for(let n=1;n<=8;n++){
      const x=skillValues.skillValue(p.skillCode,n);
      if(['BASE_VALUE_ONLY','PARTIAL_SIDE_EFFECT_UNMODELED'].includes(x?.status))
       max=n;
     }
    }
    if(!max)return fail('M1_EVENT_SKILL_LEVEL_UNVERIFIED');
    if(level<1||level>max)return fail('M1_EVENT_SKILL_LEVEL_SOURCE_MISSING');
    nextLevel=Math.min(max,level+skillLevel);
   }
   const rates=[];
   for(const r of p.ratesByTeammateBonus){
    if(!plain(r))return fail('M1_RATE_INVALID');
    const next={...r};
    if(ex){
     if(!valid(r.helpSeconds,1,100000))return fail('EX_HELP_INTERVAL_UNVERIFIED');
     next.helpSeconds=r.helpSeconds*time;
    }
    if(skillTrigger!==1){
     const base=r.skillProbabilityPerEligibleHelp;
     if(base!==null&&base!==undefined){
      if(!valid(base,0,1))return fail('M1_SKILL_PROBABILITY_UNVERIFIED');
      next.skillProbabilityPerEligibleHelp=Math.min(1,base*skillTrigger);
      if(next.skillProbabilityPerEligibleHelp>Math.min(1,base*exTrigger))
       eventAddsSkillChance=true;
     }
    }
    if(ingredientBonus>0){
     const prob=r.ingredientProbabilityPerHelp;
     const food=r.ingredientCountsPerHelp;
     const all=plain(food)?Object.values(food).reduce((a,b)=>a+b,0):NaN;
     if(!valid(prob,0,1)||!valid(all,0,100)||
      Object.values(food).some(v=>!valid(v,0,100)))
      return fail('M1_INGREDIENT_HELP_PROBABILITY_UNVERIFIED');
     // C13-01: each selected ingredient slot gets the extra items, not
     // a proportion of its original quantity. F1 merges equal-food rolls.
     // Use the same verified roll distribution for normal and EX fields.
     const rolls=r.ingredientRollsPerHelp;
     if(!plain(rolls)||Object.keys(rolls).length!==Object.keys(food).length||
      Object.keys(food).some(k=>!Object.hasOwn(rolls,k)||!valid(rolls[k],0,1)||
       (rolls[k]===0?food[k]!==0:food[k]+1e-8<rolls[k]))||
      Math.abs(Object.values(rolls).reduce((a,b)=>a+b,0)-prob)>1e-8)
      return fail(ex?'EX_INGREDIENT_ROLLS_UNVERIFIED':'M1_INGREDIENT_ROLLS_UNVERIFIED');
     next.ingredientCountsPerHelp=Object.fromEntries(Object.entries(food)
      .map(([k,v])=>[k,v+rolls[k]*ingredientBonus]));
    }
    if(affected&&event.berry>0){
     const qty=r.berryCountPerBerryHelp,old=r.berryItemsPerHelp;
     if(!valid(qty,1,20)||!valid(old,0,20)||
      !valid(r.berryEnergyPerHelp,0,100000))
      return fail('M1_BERRY_SOURCE_UNVERIFIED');
     const ratio=(qty+event.berry)/qty;
     next.berryItemsPerHelp=old*ratio;
     next.berryCountPerBerryHelp=qty+event.berry;
     next.berryEnergyPerHelp=r.berryEnergyPerHelp*ratio;
    }
    if(berryMultiplier!==2)next.berryEnergyPerHelp=next.berryItemsPerHelp*unit;
    // Only regular helps receive quantity bonuses. Keep the original
    // rolls and counts, but price them at the applicable berry unit.
    if(ingredientBonus>0||(affected&&event.berry>0)){
     next.baseYield={berryCountPerBerryHelp:r.berryCountPerBerryHelp,
      berryItemsPerHelp:r.berryItemsPerHelp,ingredientCountsPerHelp:r.ingredientCountsPerHelp,
      berryEnergyPerHelp:berryMultiplier===2?r.berryEnergyPerHelp:r.berryItemsPerHelp*unit};
    }
    rates.push(next);
   }
   let carry=p.carryLimit;
   if(Number.isSafeInteger(carry)){
    const add=event.globalCarryLimitAdd+(affected?event.carryLimitAdd:0)+(main?ex.mainCarry:0);
    const base=p.baseCarryLimit??carry;
    if(!Number.isSafeInteger(base)||base<1||(p.goodCamp&&p.baseCarryLimit==null))
     return fail('M1_CARRY_SOURCE_UNVERIFIED');
    carry=Math.min(2000,adjustedCarry(base,add,affected?event.carryLimitMul:1,p.goodCamp));
   }
   list.push({...p,selectedMainSkillLevel:nextLevel,
    ...(p.magoBase&&berryMultiplier!==2?{magoMultiplier:berryMultiplier}:{}),
    berryEnergyPerItem:unit,carryLimit:carry,ratesByTeammateBonus:rates,
    ...(p.healerRole==='TEAM_WIDE_HEALER'?{eventAddsSkillChance}:{})});
  }
  return {status:'ROSTER_READY',profiles:list};
 }
 function recipeEnergy(recipe,fieldBonus,dishMultiplier=1,extraIngredientEnergy=0){
  if(!Number.isSafeInteger(recipe?.strength70)||recipe.strength70<=0||
   !valid(fieldBonus,0,100)||!valid(dishMultiplier,.05,20)||
   !Number.isSafeInteger(extraIngredientEnergy)||extraIngredientEnergy<0)
   return fail('M1_LV70_RECIPE_VALUE_MISSING');
  // strength70 already includes the separate recipe base and level rounding.
  // Fillers add only their raw energy. Apply field, event and success before flooring.
  const unrounded=(recipe.strength70+extraIngredientEnergy)*(1+fieldBonus/100)*dishMultiplier;
  return {status:'ENERGY_READY',base:Math.floor(unrounded+1e-9),
   weekdaySuccess:Math.floor(unrounded*2+1e-9),
   // Sunday doubles the already truncated 1.5x display value.
   sundaySuccess:2*Math.floor(unrounded*1.5+1e-9)};
 }
 // Numeric inputs are retained only for legacy mean-only callers.
 function castMass(stock,cap){
  if(cap!==1&&cap!==2)throw RangeError('INVALID_CAST_CAP');
  if(typeof stock==='number'){
   if(!valid(stock,0,cap))throw RangeError('INVALID_CAST_MEAN');
   const p=stock/cap;
   return cap===2?[(1-p)**2,2*p*(1-p),p*p]:[1-p,p];
  }
  const mass=stock?.mass;
  if(!Array.isArray(mass)||mass.length!==cap+1)throw RangeError('INVALID_CAST_MASS');
  let sum=0,mean=0;
  for(let i=0;i<=cap;i++){
   if(!Object.hasOwn(mass,i)||!valid(mass[i],0,1+1e-12))throw RangeError('INVALID_CAST_MASS');
   sum+=mass[i];mean+=i*mass[i];
  }
  if(Math.abs(sum-1)>1e-12||mean>cap+1e-12||('mean' in stock&&
   (!valid(stock.mean,0,cap+1e-12)||Math.abs(mean-stock.mean)>1e-12)))
   throw RangeError('INVALID_CAST_MASS');
  return sum===1?mass:mass.map(v=>v/sum);
 }
 function expectedTastyCast(state,level,stock,countCap,skillValues,kernel){
  if(!kernel?.stateOK?.(state)||!Number.isSafeInteger(level))
   return fail('M1_TASTY_EXPECTATION_INVALID');
  let powers;
  try{powers=castMass(stock,countCap);}catch(_){return fail('M1_TASTY_EXPECTATION_INVALID');}
  const lookup=skillValues?.skillValue?.('Tasty Chance S',level);
  if(lookup?.status!=='BASE_VALUE_ONLY'||
   lookup.unit!=='EXTRA_TASTY_CHANCE_POINTS'||
   !Number.isSafeInteger(lookup.value)||lookup.value<1||lookup.value>70)
   return fail('M1_TASTY_SKILL_VALUE_MISSING');
  const next=Array(71).fill(0);
  for(let b=0;b<=70;b++){
   const mass=state.tastyDistribution[b];
   if(!mass)continue;
   for(let k=0;k<powers.length;k++)
    next[Math.min(70,b+k*lookup.value)]+=mass*powers[k];
  }
  // Delegate state validity and the critical reset transition to v102.
  const result={status:'STATE_READY',potExtra:state.potExtra,
   tastyDistribution:next,weeklyEnergyCertified:false,writesSavedData:false};
  return kernel.stateOK(result)?result:fail('M1_TASTY_PROBABILITY_INVALID');
 }
 // Bonus items are not doubled on Sunday.
 function potCast(distribution,delta,casts,cap,limit=200){
  const stock=castMass(casts,cap);
  if(!delta||casts===0)return distribution;
  const next=new Map();
  for(const [extra,mass] of distribution)for(let k=0;k<stock.length;k++){
   if(stock[k]===0)continue;
   const size=Math.min(limit,extra+k*delta);
   next.set(size,(next.get(size)||0)+mass*stock[k]);
  }
  return next;
 }
 const potLimit=(base,sunday,camp,extra=0)=>
  Math.ceil((base*(sunday?2:1)+extra)*(camp?1.5:1)-1e-9);
 function potProbability(distribution,size,base,sunday,camp){
  if(size<=potLimit(base,sunday,camp))return 1;
  let chance=0,miss=false;
  for(const [extra,mass] of distribution){
   if(potLimit(base,sunday,camp,extra)>=size)chance+=mass;
   else if(mass>0)miss=true;
  }
  return !miss&&Math.abs(chance-1)<=1e-12?1:Math.min(1,chance);
 }
 function spendPot(distribution,size,base,sunday,camp,chance,foodChance=1){
  if(chance===1&&foodChance===1)return new Map([[0,1]]);
  const next=new Map([[0,chance*foodChance]]);
  for(const [extra,mass] of distribution){
   const fits=potLimit(base,sunday,camp,extra)>=size;
   const retained=mass*(fits?1-foodChance:1);
   if(retained>0)next.set(extra,(next.get(extra)||0)+retained);
  }
  return next;
 }
 // Versioned compound grants share K. Keep only the latest joint draw
 // until the next meal, then marginalize. Each branch is local to this path.
 function grant(potOdds,tasty,delta,points,stock){
  const powers=castMass(stock,stock.cap);
  function shift(pot,state,mass){
   const next=Array(71).fill(0);
   if(points)state.tastyDistribution.forEach((p,i)=>{
    if(p)mass.forEach((q,k)=>{next[Math.min(70,i+points*k)]+=p*q;});
   });
   return {potOdds:delta?potCast(pot,delta,{mass},stock.cap):pot,
    tasty:points?{...state,tastyDistribution:next}:state};
  }
  const out=shift(potOdds,tasty,powers);
  if(delta&&points){
   if(!potOdds.has(200)||potOdds.size>1){
    const branches=[];
    powers.forEach((weight,i)=>{
     if(weight)branches.push({weight,...shift(potOdds,tasty,powers.map((_,j)=>Number(i===j)))});
    });
    if(branches.length>1)out.potOdds.link=branches;
   }
  }else if(potOdds.link){
   if(!delta)out.potOdds=new Map(potOdds);
   out.potOdds.link=potOdds.link.map(b=>({weight:b.weight,...shift(b.potOdds,b.tasty,powers)}));
  }
  return out;
 }
 function conditionalMeal(pot,size,base,day,camp,food,price){
  const next=Array(71).fill(0);
  let meal=0,extra=0;
  for(const {weight,potOdds,tasty} of pot.link){
   const chance=food*potProbability(potOdds,size,base,day===6,camp);
   const outcome=price(tasty);
   meal+=weight*chance*outcome.energyExpected;
   extra+=weight*chance*outcome.criticalIncrementExpected;
   const state=mixTasty(tasty,outcome.state,chance);
   state.tastyDistribution.forEach((p,i)=>{next[i]+=weight*p;});
  }
  return {meal,extra,tasty:{...pot.link[0].tasty,tastyDistribution:next}};
 }
 function packLink(pot){
  return pot.link?.map(b=>[b.weight,[...b.potOdds],b.tasty.tastyDistribution]);
 }
 function restoreLink(pot,tasty,link){
  if(link)pot.link=link.map(([weight,entries,dist])=>({weight,potOdds:new Map(entries),
   tasty:{...tasty,tastyDistribution:dist}}));
  return pot;
 }
 function forecastDraw(profile,stock,skillValues,team){
  const pool=profile?.ingredientDrawPool;
  const code=profile?.skillCode,plus=code==='Ingredient Magnet S (Plus)';
  const luck=code==='Ingredient Draw S (Super Luck)',double=code==='Ingredient Draw S (Hyper Cutter)';
  if(!Array.isArray(pool)||stock==null||pool.length!==(plus?1:luck||double?4:3))return null;
  if(plus){
   if(team?.length!==5||!team.some(p=>p.id===profile.id)||
    !team.some(p=>p.id!==profile.id&&(p.skillCode===code||p.skillCode==='Cooking Power-Up S (Minus)')))return null;
  }else if(!luck&&!double&&code!=='Ingredient Draw S')return null;
  const cap=['Skills','All'].includes(profile.skillSpecialty)?2:1;
  const mass=typeof stock==='number'?null:castMass(stock,cap);
  const mean=mass?mass[1]+2*(mass[2]??0):stock;
  if(!valid(mean,0,Infinity)||mean===0)return null;
  const value=skillValues.skillValue(profile.skillCode,profile.selectedMainSkillLevel);
  if(value.unit!=='INGREDIENT_ITEMS'||!Number.isSafeInteger(value.value)||value.value<=0)return null;
  const level=profile.selectedMainSkillLevel;
  const amount=plus?(profile.speciesId===311?[6,7,8,9,10,11,12]:[6,7,9,10,12,13,14])[level-1]:value.value;
  // Plus shares K with the random food. Reserve one basic lot per opportunity.
  const rule=plus?{reserve:value.value}:luck?{probability:.215}:double?{double:.1668}:{};
  return {id:profile.id,pool,amount,...rule,cap,mean:Math.min(cap,mean),...(stock?.mass?{stock}:{})};
 }
 function drawMean(profile,rate,helps,skillValues){
  if(!profile?.ingredientDrawPool)return 0;
  if(skillValues)return skillValues.windowStock(profile,rate,helps)?.mean;
  // Legacy per-help volume probe, not used in window valuation.
  const items=rate.berryItemsPerHelp+Object.values(rate.ingredientCountsPerHelp).reduce((a,b)=>a+b,0);
  return Math.min(helps,items>0?profile.carryLimit/items:helps)*rate.skillProbabilityPerEligibleHelp;
 }
 function windowDraw(profile,rate,helps,skillValues,prior){
  const stock=skillValues.windowStock(profile,rate,helps,prior);
  const draw=forecastDraw(profile,stock,skillValues);
  if(draw)return {...draw,profile,rate,helps,skillValues};
  if(profile.skillCode!=='Ingredient Draw S'||!profile.ingredientDrawPool||stock?.mean>0)return null;
  // Occupancy is still relevant at p=0. An unevaluated window poisons
  // the remainder of this interval only, never a later collection.
  return {id:profile.id,stock,cap:stock?.cap,mean:stock===null?null:0,profile,rate,helps,skillValues};
 }
 function mergeHeldDraws(held,produced,team){
  const retained=new Map(held.filter(draw=>draw&&team.includes(draw.id)).map(draw=>[draw.id,draw]));
  for(const draw of produced){
   // Produced batches can already target the fixed night party during
   // F4 evening lookahead. The team filter applies to prior holdings only.
   if(!draw)continue;
   const before=retained.get(draw.id);
   if(!before)retained.set(draw.id,draw);
   else if(Object.hasOwn(draw,'stock')){
    if(!Object.hasOwn(before,'stock')||!draw.rate)throw Error('DRAW_INTERVAL_MISSING');
    const combined=windowDraw(draw.profile,draw.rate,draw.helps,draw.skillValues,before.stock);
    if(!combined)throw Error('INVALID_DRAW_INTERVAL');
    retained.set(draw.id,combined);
   }else if(!Object.hasOwn(before,'stock')){
    retained.set(draw.id,{...draw,mean:Math.min(draw.cap,draw.capacityMean??Infinity,before.mean+draw.mean)});
   }else throw Error('DRAW_INTERVAL_MISSING');
  }
  return [...retained.values()];
 }
 // Keep at most three whole draw opportunities and reserve room for all of
 // them, giving ordinary food priority. Omitting overflow and extra draws
 // lowers the estimated assistance and keeps the weekly beam bounded.
 function collectDraws(previous,batches,room){
  if(!previous.length&&!batches.length)return previous;
  const latest=[...previous];
  for(const {pool,amount,cap,mean,stock,probability,double,reserve} of batches){
   const rule=probability?{probability}:double?{double}:reserve?{reserve}:{};
   if(stock===null)continue;
   if(stock===undefined){
    if(!valid(mean,0,cap))throw RangeError('INVALID_DRAW_MEAN');
    if(!mean)continue;
    for(let i=0;i<cap;i++)latest.push({pool,amount,...rule,chance:mean/cap});
    continue;
   }
   // One group per tap. If room or the three-slot limit truncates a pair,
   // retain one opportunity with P(at least one), never half the mean.
   const mass=castMass(stock,cap),group={mass};
   const expected=mass[1]+2*(mass[2]??0);
   if(mean!==undefined&&(!valid(mean,0,cap+1e-12)||Math.abs(mean-expected)>1e-12))
    throw RangeError('INVALID_DRAW_MEAN');
   if(!expected)continue;
   for(let i=0;i<cap;i++)latest.push({pool,amount,...rule,group,chance:mass[1]+(mass[2]??0)});
  }
  const kept=[];
  for(const draw of latest.slice(-3)){
   const cost=draw.amount+(draw.reserve||0);
   if(cost>room+1e-8)continue;
   room-=cost;
   if(draw.double&&room+1e-8<draw.amount)kept.push({...draw,double:0});
   else{
    if(draw.double)room-=draw.amount;
    kept.push(draw);
   }
  }
  return kept;
 }
 function mealFoodChance(stock,requirements,draws){
  const missing={};
  let kinds=0;
  for(const key in requirements){
   const deficit=requirements[key]-(stock[key]||0);
   if(deficit<=1e-8)continue;
   if(draws.length<=kinds)return 0;
   // Upper bound only. Never turn a fractional or mutually exclusive
   // opportunity into inventory. Most candidate recipes fail here.
   let maximum=0;
   for(const d of draws)if(d.pool.includes(key))maximum+=d.amount*(d.double?2:1);
   if(maximum+1e-8<deficit)return 0;
   missing[key]=deficit;
   kinds++;
  }
  function success(index,left,forced=false){
   if(left===0)return 1;
   if(draws.length-index<left)return 0;
   const {pool,amount,chance,group,probability,double}=draws[index];
   const pair=!forced&&group&&draws[index+1]?.group===group;
   const odds=(forced?1:chance)*(probability??1/pool.length);
   // For two slots branch on the stock count before rolling food types.
   if(pair){
    const [zero,one,two]=group.mass;
    return zero*success(index+2,left)+one*success(index+1,left,true)+
     two*success(index,left,true);
   }
   const nextForced=!!(forced&&group&&draws[index+1]?.group===group);
   let result=0,unchanged=1;
   for(const key of pool){
    const deficit=missing[key];
    if(!(deficit>1e-8))continue;
    unchanged-=odds;
    missing[key]=deficit-amount;
    result+=odds*(1-(double||0))*success(index+1,left-Number(missing[key]<=1e-8),nextForced);
    if(double){
     missing[key]=deficit-2*amount;
     result+=odds*double*success(index+1,left-Number(missing[key]<=1e-8),nextForced);
    }
    missing[key]=deficit;
   }
   return result+(unchanged>1e-12?unchanged*success(index+1,left,nextForced):0);
  }
  return Math.min(1,success(0,kinds));
 }
 function mixTasty(before,after,chance){
  if(chance===1)return after;
  return {...after,tastyDistribution:before.tastyDistribution.map((mass,i)=>
   mass*(1-chance)+after.tastyDistribution[i]*chance)};
 }
 // Frontier credit helps keep Saturday paths with ingredients for Sunday.
 // It never enters the final weekly energy, which scores actual choices.
 function nextMealCredit(recipes,pot,camp,windows,optimize=false,settled=-1){
  const dishes=[...recipes].sort((a,b)=>b.baseStrength-a.baseStrength)
   .map(r=>({base:r.baseStrength,weekdayGain:(r.weekdaySuccess??r.baseStrength*2)-r.baseStrength,
    sundayGain:(r.sundaySuccess??r.baseStrength*3)-r.baseStrength,
    size:r.size,requirements:r.requirements,needs:Object.entries(r.requirements).filter(([,n])=>n>0)}));
  const byDay=[false,true].map(sunday=>dishes.filter(r=>
   r.size<=Math.round(pot*(camp?1.5:1)*(sunday?2:1))));
  const sundayDensity=optimize?[...byDay[1]].sort((a,b)=>
   (b.base+b.sundayGain*.30)/b.size-(a.base+a.sundayGain*.30)/a.size):[];
  function sundayValue(order,stock,points){
   const bag={...stock};
   let total=0;
   const count=windows[settled]?.day===6?2:3;
   for(let meal=0;meal<count;meal++){
    const recipe=order.find(r=>r.needs.every(([k,n])=>(bag[k]||0)+1e-8>=n));
    if(!recipe)break;
    total+=recipe.base+recipe.sundayGain*(.30+(meal===0?points/100:0));
    for(const [food,n] of recipe.needs)bag[food]-=n;
   }
   return total;
  }
  return windows.map((_,i)=>{
   const next=windows.slice(i+1).find((w,j)=>i+1+j!==settled&&w.slot!=='sleep');
   if(!next)return ()=>0;
   const sunday=next.day===6,limit=sunday?10:30;
   const nearSunday=optimize&&windows[i].day===5&&windows.some(w=>w.day===6);
   return (stock,tasty,draws=[])=>{
    if(tasty==null)return 0;
    const points=typeof tasty==='number'?Math.min(limit,tasty):
     tasty.tastyDistribution.reduce((sum,mass,b)=>sum+mass*Math.min(limit,b),0);
    const sundayReserve=nearSunday?Math.max(sundayValue(byDay[1],stock,points),
     sundayValue(sundayDensity,stock,points)):0;
    // Preserve a draw-dependent dish through pruning only for its
    // incremental expected benefit over the best ordinary alternative.
    let drawCredit=0;
    if(draws.length){
     for(const r of byDay[Number(sunday)]){
      const chance=mealFoodChance(stock,r.requirements,draws);
      if(chance===1){drawCredit=Math.max(0,drawCredit-r.base);break;}
      drawCredit=Math.max(drawCredit,r.base*chance);
     }
    }
    if(!points)return Math.max(drawCredit,sundayReserve);
    const dish=byDay[Number(sunday)].find(r=>r.needs.every(([k,n])=>(stock[k]||0)+1e-8>=n));
    return Math.max(drawCredit,sundayReserve)+(dish?(sunday?dish.sundayGain:dish.weekdayGain)*points/100:0);
   };
  });
 }
 // Estimate the value of food and retained bonus up to the next meals.
 // This is used for search pruning only. Actual meal credit and bonus
 // consumption belong to the chronological evaluator.
 function strategyMealCredit(recipes,pot,camp,windows,preferred={},settled=-1){
  const pinned=new Set(Object.values(preferred));
  const sorted=recipes.slice().sort((a,b)=>Number(pinned.has(b.id))-Number(pinned.has(a.id))||
   b.baseStrength-a.baseStrength);
  const shortlist=[false,true].map(sunday=>{
   const capacity=Math.round(pot*(camp?1.5:1)*(sunday?2:1));
   const base=sorted.filter(r=>r.size<=capacity).slice(0,6);
   const expanded=sorted.filter(r=>r.size>capacity&&r.size<=capacity+200).slice(0,4);
   return [...base,...expanded].map(r=>({r,needs:Object.entries(r.requirements).filter(([,n])=>n>0)}));
  });
  return windows.map((_,i)=>{
   const upcoming=windows.slice(i+1).filter((w,j)=>i+1+j!==settled&&w.slot!=='sleep').slice(0,3);
   if(!upcoming.length)return ()=>({futureCooking:0,futureTasty:0});
   return (stock,tasty,potOdds,draws=[])=>{
    const points=typeof tasty==='number'?tasty:tasty?.tastyDistribution.reduce((n,mass,b)=>n+mass*b,0)||0;
    const bag={...stock};
    let retained=points,odds=potOdds,futureCooking=0,futureTasty=0;
    for(const [index,w] of upcoming.entries()){
     const sunday=w.day===6,baseline=sunday?.3:.1;
     let highest=0,bonus=0,chosen=null,ready=0,chosenPot=1,chosenFood=0;
     for(const {r,needs} of shortlist[Number(sunday)]){
      const potChance=potProbability(odds,r.size,pot,sunday,camp);
      if(!potChance)continue;
      const cover=Math.min(1,...needs.map(([f,n])=>(bag[f]||0)/n));
      const foodChance=cover>=1?1:index===0&&draws.length?mealFoodChance(bag,r.requirements,draws):0;
      const gain=(sunday?r.sundaySuccess:r.weekdaySuccess)-r.baseStrength;
      const extra=gain*retained/100*foodChance*potChance;
      const score=(r.baseStrength+baseline*gain)*Math.max(foodChance,cover*.65)*potChance+extra;
      if(score>highest){
       highest=score;bonus=extra;chosen={r,needs};
       chosenPot=potChance;chosenFood=foodChance;ready=foodChance*potChance;
      }
     }
     if(!chosen)break;
     const discount=index===0?1:index===1?.65:.45;
     futureCooking+=discount*highest;
     futureTasty+=discount*bonus;
     if(!ready)break;
     odds=spendPot(odds,chosen.r.size,pot,sunday,camp,chosenPot,chosenFood);
     for(const [f,n] of chosen.needs)bag[f]=Math.max(0,(bag[f]||0)-n*ready);
     retained*=1-(baseline+retained/100)*ready;
    }
    return {futureCooking,futureTasty};
   };
  });
 }
 // Only the fixed final path is replayed with fillers. These reserves
 // protect every later scheduled recipe without crediting future supply.
 function extraFoodPolicy(foods,strength){
  if(!foods.every(f=>Number.isSafeInteger(strength?.[f])&&strength[f]>0))return null;
  const priority=[...foods].sort((a,b)=>strength[b]-strength[a]||a.localeCompare(b));
  function reserves(slots,recipes){
   const totals=Object.fromEntries(foods.map(f=>[f,0]));
   const result=new Array(slots.length);
   for(let i=slots.length-1;i>=0;i--){
    result[i]={...totals};
    const r=recipes.get(slots[i].recipeId);
    if(r)for(const f of foods)totals[f]+=r.requirements[f]||0;
   }
   return result;
  }
  function consume(stock,reserve,dish,potOdds,base,sunday,camp){
   if(foods.some(f=>stock[f]+1e-8<dish.requirements[f]))return 0;
   let guaranteed=Infinity;
   for(const [extra,mass] of potOdds)if(mass>0)
    guaranteed=Math.min(guaranteed,potLimit(base,sunday,camp,extra));
   if(!Number.isFinite(guaranteed))return 0;
   let room=guaranteed-dish.size,energy=0;
   if(room<=0)return energy;
   for(const f of priority){
    const protectedCount=dish.requirements[f]+reserve[f];
    const free=stock[f]-protectedCount;
    // Proportional receipts and sales can miss an integer by a few ulps.
    // Snap only at this discrete decision, never round the stock ledger.
    const whole=Math.round(free);
    const tolerance=4*Number.EPSILON*Math.max(1,stock[f],protectedCount);
    const n=Math.min(room,Math.max(0,whole-free<=tolerance?whole:Math.floor(free)));
    if(n>0)stock[f]=Math.max(protectedCount,stock[f]-n);
    energy+=n*strength[f];
    room-=n;
    if(room===0)break;
   }
   return energy;
  }
  return {reserves,consume};
 }
 // Compare like-for-like scheduled dishes and preserve both feasibility
 // components. A larger bag can change which weighted food is collected.
 const keepsMeal=(baseline,replay,recipeKey='recipeId')=>baseline[recipeKey]===replay[recipeKey]&&
  (replay.potChance??1)+1e-9>=(baseline.potChance??1)&&
  (replay.foodChance??1)+1e-9>=(baseline.foodChance??1);
 function cook(state,recipe,fieldBonus,dishMultiplier,day,kernel,extraIngredientEnergy=0){
  const level=recipeEnergy(recipe,fieldBonus,dishMultiplier,extraIngredientEnergy);
  if(level.status!=='ENERGY_READY')return level;
  return kernel.cook(state,{baseEnergy:level.base,
   successEnergy:day===6?level.sundaySuccess:level.weekdaySuccess,
   day,useCritical:true});
 }
 return Object.freeze({generation:'v217/2',event,inspectEvent,pendingPrepPot,eventIssue,omissionNames,favoriteTypes,needsBerrySetup,verifiedScope,HOLIDAY_ID,HOLIDAY_EFFECTS:holiday.effects,exField,applies,skillLevelBonus,withEvent,recipeEnergy,grant,conditionalMeal,packLink,restoreLink,expectedTastyCast,extraFoodPolicy,keepsMeal,nextMealCredit,strategyMealCredit,potLimit,potCast,potProbability,spendPot,mixTasty,cook,forecastDraw,drawMean,windowDraw,mergeHeldDraws,collectDraws,mealFoodChance});
});
