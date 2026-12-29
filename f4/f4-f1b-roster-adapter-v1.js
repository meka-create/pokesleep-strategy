/* F4-A v91: read-only local-box -> 0-energy F1-B help-rate profiles.
 * No nickname, individual build, or private CSV contents in returned profiles.
 * Does NOT model health, main skills, inventory changes or choose night teams.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF4F1RosterAdapter=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const SPECIAL_TEAM_SPECIES=new Set([150,151,243,244,245,380,381,488,491]);
 const FOOD=new Set(['leek','mushroom','egg','potato','apple','herb','sausage','milk',
  'honey','oil','ginger','tomato','cacao','tail','soy','corn','coffee','pumpkin','avocado','nuts']);
 const FAV=new Set(['normal','fire','water','electric','grass','ice','fighting','poison','ground',
  'flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy']);
 const blocked=(reason,message)=>Object.freeze({status:'BLOCKED',reason,message,
  stage:'F4_A_VERIFIED_ROSTER_ADAPTER',userRowsRetained:false});
 const valid=(o)=>o&&typeof o==='object'&&!Array.isArray(o);
 const roundUp=x=>Math.ceil(x-1e-9);
 function berryUnit(type,lv,favorites,fieldBonus,master){
  const b0=master.berry[type];
  if(!Number.isSafeInteger(b0)||b0<1||b0>100||
   !Number.isSafeInteger(lv)||lv<1||lv>100||
   !Number.isSafeInteger(fieldBonus)||fieldBonus<0||fieldBonus>100)throw Error('BERRY_REFERENCE');
  const raw=Math.max(b0+lv-1,Math.round(Math.pow(1.025,lv-1)*b0));
  return roundUp(roundUp(raw*(1+fieldBonus/100))*(favorites.includes(type)?2:1));
 }
 function adapt(input={},deps={}){
  try{
   const minimum=input?.forIngredientRecommendations===true?1:5;
   if(!valid(input)||!Array.isArray(input.items)||input.items.length<minimum||
    input.items.length>10000||typeof input.camp!=='boolean'||
    !Number.isSafeInteger(input.fieldBonus)||input.fieldBonus<0||input.fieldBonus>100||
    !Array.isArray(input.favoriteTypes)||input.favoriteTypes.length>3||
    new Set(input.favoriteTypes).size!==input.favoriteTypes.length||
    input.favoriteTypes.some(x=>!FAV.has(x)))
    return blocked('ROSTER_OPTIONS','実個体・きのみ・キャンプ・フィールド設定を確認してください。');
   const {snapshot,traits,legal,rates,master}=deps;
   if(!valid(snapshot)||!valid(traits)||!valid(master?.berry)||
    typeof legal?.auditBuild!=='function'||typeof rates?.evaluate!=='function'||
    typeof rates?.validateTraits!=='function')
    return blocked('SOURCE_MISSING','F1-Bの検証済み計算原典がありません。');
   rates.validateTraits(snapshot,traits);
   if(snapshot?.upstream?.commit!==traits?.source?.commit||
    !/^[a-f0-9]{40}$/.test(snapshot?.upstream?.commit||''))
    throw Error('SOURCE_PROVENANCE');
   const names=new Map(snapshot.targets.map(t=>[legal.norm(t.name),t]));
   const bonusName=snapshot.dictionaries?.subskills?.['Helping Bonus'];
   if(typeof bonusName!=='string'||!bonusName)throw Error('HELPING_BONUS_NAME');
   const results=[];let unsupported=0,invalid=0;
   for(let idx=0;idx<input.items.length;idx++){
    const row=input.items[idx];
    const name=legal.speciesName(row?.pokemon);
    const target=names.get(name)||legal.additionalForm(name);
    if(!target){unsupported++;continue;}
    // Stored Lv101–150 rows retain their original indices but cannot be evaluated.
    if(!valid(row)||!Number.isSafeInteger(row.level)||
     (row.level>=101&&row.level<=150)||
     (target.upstreamName==='Mew'&&(row.level<1||row.level>100))){
     invalid++;continue;
    }
    // Same documented treatment as F1-D for optional fields. Mark the
    // presence of assumptions without returning individual private details.
    const assumedMint=row.mint==null,assumedRibbon=row.ribbon==null;
    const normalized={...row,mint:assumedMint?false:row.mint,
     ribbon:assumedRibbon?0:row.ribbon};
    const berryEnergyPerItem=berryUnit(target.type,row.level,
     input.favoriteTypes,input.fieldBonus,master);
    const ratesByTeammateBonus=[];
    let rate,skill=target.sourceProfile?.mainSkill;
    try{
      rate=rates.evaluate(normalized,snapshot,traits,{rosterProfiles:true,goodCamp:input.camp});
      if(target.upstreamName==='Mew'){
       if(rate?.status!=='SPECIAL_REVIEW_REQUIRED'||rate.sourceStatus!=='REVIEW_REQUIRED'||
        !rate.selectedMewSkill)throw Error('MEW_SELECTION_UNVERIFIED');
       skill=rate.selectedMewSkill;
      }else if(rate?.status!=='BASE_RATES_AVAILABLE')throw Error('INCOMPLETE_RATE');
      if(rate.teamSeconds?.length!==5||rate.teamSeconds.some(x=>!Number.isFinite(x)||x<=0)||
       typeof rate.helpingBonus!=='boolean'||
       !Number.isFinite(rate.ingredientProbabilityPerHelp)||
       !Number.isFinite(rate.berryProbabilityPerHelp)||
       !Number.isFinite(rate.berryCountPerBerryHelp)||
       !valid(rate.ingredientCountsPerHelp)||
       Object.entries(rate.ingredientCountsPerHelp).some(([k,v])=>
        !FOOD.has(k)||!Number.isFinite(v)||v<0))throw Error('INCOMPLETE_RATE');
      const berry=rate.berryProbabilityPerHelp*
       rate.berryCountPerBerryHelp*berryEnergyPerItem;
      if(!Number.isSafeInteger(rate.carryLimit)||rate.carryLimit<1||rate.carryLimit>2000||
       !Number.isFinite(rate.berryProbabilityPerHelp*rate.berryCountPerBerryHelp)||
       rate.berryProbabilityPerHelp*rate.berryCountPerBerryHelp<0)
       throw Error('CARRY_OR_ITEM_RATE_UNVERIFIED');
      for(const helpSeconds of rate.teamSeconds)ratesByTeammateBonus.push({
       status:'BASE_RATES_AVAILABLE',helpSeconds,
       berryEnergyPerHelp:berry,ingredientCountsPerHelp:rate.ingredientCountsPerHelp,
       ingredientProbabilityPerHelp:rate.ingredientProbabilityPerHelp,
       ingredientRollsPerHelp:rate.ingredientRollsPerHelp,
       // F4-C uses anonymous item counts/individual capacity for a separate
       // state replay. F4-A/B normalizeProfiles ignores these extra fields.
       berryItemsPerHelp:rate.berryProbabilityPerHelp*rate.berryCountPerBerryHelp,
       berryCountPerBerryHelp:rate.berryCountPerBerryHelp,
       carryLimit:rate.carryLimit,baseCarryLimit:rate.baseCarryLimit,
       skillProbabilityPerEligibleHelp:rate.mainSkillProbabilityPerEligibleHelp,
       selectedMainSkillLevel:rate.selectedMainSkillLevel
      });
    }catch(_){invalid++;continue;}
    // Only pinned source main skills that heal the whole party qualify.
    // A self-heal, random cheer or targeted heal is not substituted for
    // the user's team-wide main/secondary healer by speculation.
    const drawPool=skill==='Ingredient Draw S (Super Luck)'?['mushroom','sausage','soy','coffee']:
     skill==='Ingredient Draw S (Hyper Cutter)'?['potato','oil','tomato','corn']:
     skill==='Ingredient Magnet S (Plus)'?(target.pokedexId===311?['coffee']:['milk']):
     skill==='Ingredient Draw S'?
     ['ing1','ing2','ing3'].map(key=>target.sourceProfile[key]?.name):null;
    const healerRole=skill==='Energy for Everyone S'||
     skill==='Energy for Everyone S (Berry Juice)'?'TEAM_WIDE_HEALER':null;
    results.push({id:'p'+idx,source:'F1_B_PINNED_66_SPECIES',
     ...(target.type==='psychic'?{magoBase:berryUnit(target.type,row.level,[],0,master),
      magoMultiplier:input.favoriteTypes.includes(target.type)?2:1}:{}),
     pokemonType:target.type,speciesId:target.pokedexId,berryEnergyPerItem,
     ...(SPECIAL_TEAM_SPECIES.has(target.pokedexId)?{specialTeamMember:true}:{}),
     // The daytime model assumes sustained high energy and cannot price Nightmare.
     sleepOnly:target.upstreamName==='Darkrai',
     helpingBonus:rate.helpingBonus,ratesByTeammateBonus,healerRole,
     // Fixed F1 source classification, not CSV-controlled arbitrary effects.
     skillCode:skill,skillSpecialty:target.specialty,
     ...(drawPool?.every(key=>FOOD.has(key))&&new Set(drawPool).size===drawPool.length?
      {ingredientDrawPool:drawPool}:{}),
     carryLimit:ratesByTeammateBonus[0].carryLimit,
     baseCarryLimit:ratesByTeammateBonus[0].baseCarryLimit,goodCamp:input.camp,
     // Skill probability is not a trigger or an automatically applied effect.
     skillProbabilityPerEligibleHelp:ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,
     selectedMainSkillLevel:ratesByTeammateBonus[0].selectedMainSkillLevel});
   }
   if(results.length<minimum&&input.inspectIndividuals!==true)
    return blocked('INSUFFICIENT_VERIFIED_POKEMON',
     '合法個体が5匹未満のためF4参考編成を生成できません。');
   return {status:'READY',source:'F1_B_PINNED_66_SPECIES',
    stage:'F4_A_VERIFIED_ROSTER_ADAPTER',sourceCommit:snapshot.upstream.commit,
    profiles:results,eligibleCount:results.length,unsupportedCount:unsupported,
    excludedCount:invalid,userRowsRetained:false,
    caveat:'全個体構成・ニックネームはデバイス内だけで扱い、出力は匿名の参照IDです。'};
  }catch(_){
   return blocked('INVALID_SOURCE','個体別の計算出典が一致しません。');
  }
 }
 function inspect(items,deps){
  const roster=adapt({items,camp:false,fieldBonus:0,favoriteTypes:[],
   forIngredientRecommendations:true,inspectIndividuals:true},deps);
  return roster.status==='READY'?new Map(roster.profiles.map(p=>[Number(p.id.slice(1)),p])):null;
 }
 function automatic(profiles,excludedIndices){
  return excludedIndices?.size?profiles.filter(p=>!excludedIndices.has(Number(p.id.slice(1)))):profiles;
 }
 return Object.freeze({adapt,berryUnit,inspect,automatic});
});
