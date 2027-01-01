/* F4-C v112 local real-individual persistence, event-scoped.
 * Adopted display snapshots and stable IDs stay in local storage.
 * A Box canonical-row change or ambiguous duplicates fail closed.
 */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PokeF4CRealStoreV112=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const PREFIX='pokesleep-strategy-f4c-v112:',BOX='pokesleep-strategy-e7-box-v1';
 const LEDGER=PREFIX+'box-ledger';
 const SHARED_UNDO=PREFIX+'shared-undo';
 const BOX_PENDING=PREFIX+'box-sync-pending';
 const UNDO_PENDING=PREFIX+'undo-pending';
 const SELECTED='pokesleep-strategy-u3-e3-v1:selected';
 const undoPending=storage=>storage.getItem(UNDO_PENDING)!==null;
 const SLEEP_GLOBAL=PREFIX+'sleep-template-global-v126';
 const FIELDS=['nickname','pokemon','level','skillLevel','ing1','ing2','ing3',
  'mainSkill','nature','mint','lv10','lv25','lv50','lv70','lv80',
  'ribbon','shiny','favorite'];
 const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const idOK=x=>typeof x==='string'&&/^f4c_[0-9a-f-]{32,40}$/.test(x);
 const five=a=>Array.isArray(a)&&a.length===5&&new Set(a).size===5&&a.every(idOK);
 const fail=reason=>Object.freeze({status:'BLOCKED',reason});
 const PARTIAL='pokesleep-strategy-f5-v119:partial:';
 // Only raw owner IDs enter here. Suffixes sliced from keys stay encoded.
 const ownerSuffix=(week,id)=>week+':'+encodeURIComponent(id);
 const key=(kind,week,id)=>PREFIX+kind+':'+ownerSuffix(week,id);
 const weekOK=week=>typeof week==='string'&&/^\d{4}-\d\d-\d\d$/.test(week)&&
  Number.isFinite(Date.parse(week+'T04:00:00+09:00'));
 const ownerOK=ctx=>ctx?.status==='CONTEXT_READY'&&weekOK(ctx.weekStart)&&
  typeof ctx.eventId==='string'&&ctx.eventId.length>0&&ctx.eventId.length<=160&&
  typeof ctx.conditionRevision==='string'&&typeof ctx.inventoryRevision==='string';
 const sleepOwnerOK=ctx=>ownerOK(ctx)||ctx?.status==='SLEEP_CONTEXT_READY'&&
  (ctx.weekStart===null&&ctx.eventId===null||weekOK(ctx.weekStart)&&
   typeof ctx.eventId==='string'&&ctx.eventId.length>0&&ctx.eventId.length<=160);
 const PREPARATION_SKILLS=Object.freeze({potExtra:200,tastyExtra:70});
 const ACTUAL_SKILLS=Object.freeze({potExtra:null,tastyExtra:null});
 const skillLimits={potExtra:200,tastyExtra:70};
 const skillNumber=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
 const validSkills=(v,allowAuto=false)=>isObj(v)&&
  (allowAuto&&v.potExtra===null||skillNumber(v.potExtra,skillLimits.potExtra))&&
  (allowAuto&&v.tastyExtra===null||skillNumber(v.tastyExtra,skillLimits.tastyExtra));
 const preparationSkillBasis=v=>['PREP_SKILLS',v.potExtra,v.tastyExtra];
 const skillPhase=c=>['BEFORE','DURING'].includes(c?.clock?.phase)?c.clock.phase:null;
 const skillKey=c=>key(skillPhase(c)==='BEFORE'?'prep-skills':'actual-skills',c.weekStart,c.eventId);
 // M15-E: observations expire as manual inputs at meal boundaries, not at
 // the sleep-team switch. JST evening continues across midnight to 07:30.
 function skillMealPeriod(instant){
  const at=typeof instant==='string'?Date.parse(instant):NaN;
  if(!Number.isFinite(at))return null;
  const jst=at+9*3600000,day=Math.floor(jst/86400000),offset=jst-day*86400000;
  return offset<7.5*3600000?day*3-1:
   day*3+(offset<12*3600000?0:offset<18*3600000?1:2);
 }
 function storedSkillOrigins(storage,c,start,latest){
  const origins={};
  try{
   const v=entry(storage,skillKey(c)).value;
   if(v?.version!==3||v.weekStart!==c.weekStart||v.eventId!==c.eventId||
    v.conditionRevision!==c.conditionRevision)return origins;
   for(const [k,max] of Object.entries(skillLimits)){
    const r=v.origins?.[k],at=Date.parse(r?.at);
    if(skillNumber(r?.value,max)&&typeof r.at==='string'&&start<=at&&at<start+7*86400000&&at<=latest&&
     typeof r.inventoryRevision==='string'&&typeof r.auto==='boolean')
     origins[k]={value:r.value,at:r.at,inventoryRevision:r.inventoryRevision,auto:r.auto,
      ...(r.legacy===true?{legacy:true}:{})};
   }
  }catch(_){}
  return origins;
 }
 function readSkillOrigins(storage,c){
  if(!ownerOK(c)||skillPhase(c)!=='DURING')return {};
  const anchor=Date.parse(c.inventorySavedAt),now=Date.parse(c.clock.asOf);
  const start=Date.parse(c.weekStart+'T04:00:00+09:00');
  return start<=anchor&&anchor<start+7*86400000&&anchor<=now?
   storedSkillOrigins(storage,c,start,anchor):{};
 }
 function readSkills(storage,c){
  const before=skillPhase(c)==='BEFORE',defaults=before?PREPARATION_SKILLS:ACTUAL_SKILLS;
  if(!ownerOK(c)||!skillPhase(c))return defaults;
  if(!before){
   const anchor=skillMealPeriod(c.inventorySavedAt),now=skillMealPeriod(c.clock.asOf);
   if(anchor===null||now===null||anchor!==now||Date.parse(c.inventorySavedAt)>Date.parse(c.clock.asOf))
    return defaults;
  }
  try{
   const v=entry(storage,skillKey(c)).value;
   if(v?.weekStart!==c.weekStart||v.eventId!==c.eventId)return defaults;
   if(before)return v.version===1&&validSkills(v)?{potExtra:v.potExtra,tastyExtra:v.tastyExtra}:defaults;
   if(v.version===3){
    const origins=readSkillOrigins(storage,c),values={...defaults};
    for(const [k,r] of Object.entries(origins))
     if(!r.auto&&r.at===c.inventorySavedAt&&r.inventoryRevision===c.inventoryRevision)values[k]=r.value;
    return values;
   }
   if(v.conditionRevision!==c.conditionRevision||v.inventoryRevision!==c.inventoryRevision)return defaults;
   if(v.version===2&&v.inventorySavedAt===(c.inventorySavedAt??null)&&validSkills(v,true))
    return {potExtra:v.potExtra,tastyExtra:v.tastyExtra};
   // v1 always wrote both fields. A zero could be the initial value of the
   // untouched field, whereas a positive value required an actual edit.
   if(v.version===1&&validSkills(v))
    return {potExtra:v.potExtra||null,tastyExtra:v.tastyExtra||null};
  }catch(_){}
  return defaults;
 }
 // Independent from meal expiry and legacy actual-skills writers.
 const zoneKey=c=>key('mago-v1',c.weekStart,c.eventId);
 function parseZone(text){
  if(typeof text!=='string'||!/^\d{1,2}(\.\d)?$/.test(text))return null;
  const [i,d='0']=text.split('.'),x=10*Number(i)+Number(d);
  return x<=240?x:null;
 }
 function validZone(v,k){
  if(!isObj(v)||Object.keys(v).length!==9||v.value===null&&v.inventoryRevision!==null||v.version!==1||!weekOK(v.weekStart)||!v.eventId||typeof v.eventId!=='string'||
    k!==zoneKey(v)||typeof v.field!=='string'||typeof v.revision!=='string'||!v.revision||
    typeof v.at!=='string'||!(v.value===null||skillNumber(v.value,240)&&v.field&&
     typeof v.inventoryRevision==='string'&&v.inventoryRevision))return false;
  const t=Date.parse(v.at)-Date.parse(v.weekStart+'T04:00:00+09:00');
  const {check,...body}=v;
  return t>=0&&t<604800000&&globalThis.PokeCollection.checksum(body)===check;
 }
 function zoneRecord(c,at,field,value){
  const body={version:1,weekStart:c.weekStart,eventId:c.eventId,revision:depsRevision(),
   at,field,value,inventoryRevision:value===null?null:c.inventoryRevision};
  return {...body,check:globalThis.PokeCollection.checksum(body)};
 }
 function readZone(storage,c){
  const k=zoneKey(c),raw=storage.getItem(k);
  if(raw===null)return null;
  const v=JSON.parse(raw);
  if(!validZone(v,k))throw Error('ZONE_INVALID');
  return v;
 }
 function zoneMove(storage,c,previous,field,at){
  if(!previous||!field||previous===field||Date.parse(at)<Date.parse(c.weekStart+'T04:00:00+09:00'))return [];
  const k=zoneKey(c),old=storage.getItem(k);
  if(old===null&&![key('plan',c.weekStart,c.eventId),PARTIAL+ownerSuffix(c.weekStart,c.eventId)]
    .some(id=>storage.getItem(id)?.includes('"timeline":')))return [];
  if(old!==null&&!validZone(JSON.parse(old),k))throw Error('ZONE_INVALID');
  return [[k,old,JSON.stringify(zoneRecord(c,at,field,null))]];
 }
 function saveZone(storage,c,text,expected,clear=false){
  try{
   const value=clear?null:parseZone(text),at=Date.parse(c.inventorySavedAt),now=Date.parse(c.clock.asOf);
   const k=zoneKey(c),old=storage.getItem(k),prev=readZone(storage,c);
   if(!ownerOK(c)||undoPending(storage)||c.clock.phase!=='DURING'||(!clear&&value===null)||
    !(at<=now&&now-at<=1800000)||!c.clock.windows.some(w=>Date.parse(w.startsAt)<=at&&now<Date.parse(w.endsAt))||
    (prev?.revision??null)!==expected||prev&&Date.parse(prev.at)>at)return fail('ZONE_STALE');
   const v=zoneRecord(c,c.inventorySavedAt,c.fields.field,value);
   if(!validZone(v,k))return fail('ZONE_INVALID');
   // The receipt belongs to this edit only. Restore the original observation
   // verbatim (including absence), never stamp it with the current inventory.
   const written=JSON.stringify(v),partial=PARTIAL+ownerSuffix(c.weekStart,c.eventId);
   const parent=key('plan',c.weekStart,c.eventId);
   const plans=[parent,partial].map(id=>[id,storage.getItem(id)]);
   commitLocal(storage,[[k,old,written]],null,plans);
   let active=true;
   function undo(current){
    try{
     if(!active||!ownerOK(current)||undoPending(storage)||current.clock.phase!=='DURING'||
       zoneKey(current)!==k||current.fields.field!==v.field||current.conditionRevision!==c.conditionRevision||
       current.inventoryRevision!==c.inventoryRevision||current.inventorySavedAt!==v.at||
       prev&&prev.field!==v.field)return fail('ZONE_STALE');
     commitLocal(storage,[[k,written,old]],null,plans);
     active=false;
     return {status:'SAVED',zone:old===null?null:JSON.parse(old)};
    }catch{return fail('ZONE_WRITE_FAILED');}
   }
   return {status:'SAVED',zone:v,undo};
  }catch{return fail('ZONE_WRITE_FAILED');}
 }
 function saveSkills(storage,c,values,keys=Object.keys(skillLimits),discard=false){
  if(undoPending(storage))return fail('UNDO_PENDING');
  const phase=skillPhase(c);
  if(!ownerOK(c)||!phase||!validSkills(values,phase==='DURING')||
   !keys.every(k=>Object.hasOwn(skillLimits,k)))return fail('PREP_SKILLS_INVALID');
  try{
   const k=skillKey(c);
   let record={weekStart:c.weekStart,eventId:c.eventId,version:1,
    potExtra:values.potExtra,tastyExtra:values.tastyExtra};
   if(phase==='DURING'){
    const anchor=Date.parse(c.inventorySavedAt),now=Date.parse(c.clock.asOf);
    const start=Date.parse(c.weekStart+'T04:00:00+09:00');
    const active=c.clock.windows?.find(w=>Date.parse(w.startsAt)<=anchor&&anchor<Date.parse(w.endsAt));
    const current=readSkills(storage,c);
    const observes=!discard&&keys.some(key=>values[key]!==null&&current[key]!==values[key]);
    if(observes&&!(start<=anchor&&anchor<start+7*86400000&&now>=anchor&&now-anchor<=30*60000&&
     active&&now<Date.parse(active.endsAt)))return fail('PREP_SKILLS_INVENTORY_REQUIRED');
    const origins=storedSkillOrigins(storage,c,start,Infinity);
    if(!discard&&keys.some(key=>Date.parse(origins[key]?.at)>anchor))return fail('PREP_SKILLS_OBSERVATION_NEWER');
    for(const key of keys){
     if(discard)delete origins[key];
     else if(values[key]!==null&&current[key]!==values[key])origins[key]={value:values[key],
      at:c.inventorySavedAt,inventoryRevision:c.inventoryRevision,auto:false};
     else if(values[key]===null&&origins[key])origins[key]={...origins[key],auto:true};
    }
    // A same-snapshot legacy value can still be shown, but has no verified
    // item-specific origin and must never become a replay seed implicitly.
    for(const key of Object.keys(skillLimits)){
     if(origins[key]||current[key]===null||keys.includes(key)&&(discard||values[key]===null))continue;
     origins[key]={value:current[key],at:c.inventorySavedAt,inventoryRevision:c.inventoryRevision,
      auto:false,legacy:true};
    }
    record={weekStart:c.weekStart,eventId:c.eventId,version:3,conditionRevision:c.conditionRevision,origins};
   }
   const raw=JSON.stringify(record);
   if(storage.getItem(k)===raw)return {status:'SAVED'};
   storage.setItem(k,raw);
   return storage.getItem(k)===raw?{status:'SAVED'}:fail('PREP_SKILLS_WRITE_NOT_CONFIRMED');
  }catch(_){return fail('PREP_SKILLS_WRITE_FAILED');}
 }
 // Compare only after the saved record has passed its original integrity checks.
 // v197 inserted the serialized F3 preference ahead of the skill tuples.
 function samePlanningBasis(record,current){
  if(record.planningBasis===current)return true;
  try{
   const saved=JSON.parse(record.planningBasis);
   if(!Array.isArray(saved)||typeof saved[5]!=='string')return false;
   const pref=JSON.parse(saved[5]);
   if(pref?.kind!=='F3_STOCKPILE_PREF_V120'||pref.version!==1||
      pref.weekStart!==record.weekStart||pref.eventId!==record.eventId)return false;
   saved.splice(5,1);
   return JSON.stringify(saved)===current;
  }catch{return false;}
 }
 const planningBasis=ctx=>JSON.stringify([ctx.fields,ctx.player,
  ctx.savedBerrySetup??null,ctx.autoSleep,null,
  ...(ctx.preparationSkillBasis?[ctx.preparationSkillBasis]:ctx.openingPotExtra?[ctx.openingPotExtra]:[])]);
 const potKey=ctx=>key('pot',ctx.weekStart,ctx.eventId);
 function readPot(storage,ctx){
  if(!ownerOK(ctx))return 0;
  try{
   const value=entry(storage,potKey(ctx)).value;
   return value?.version===1&&value.weekStart===ctx.weekStart&&value.eventId===ctx.eventId&&
    value.inventoryRevision===ctx.inventoryRevision&&value.conditionRevision===ctx.conditionRevision&&
    Number.isSafeInteger(value.extra)&&value.extra>=0&&value.extra<=200?value.extra:0;
  }catch(_){return 0;}
 }
 function savePot(storage,ctx,extra){
  if(undoPending(storage))return fail('UNDO_PENDING');
  if(!ownerOK(ctx)||!Number.isSafeInteger(extra)||extra<0||extra>200)
   return fail('POT_INPUT_INVALID');
  try{
   const k=potKey(ctx),raw=JSON.stringify({version:1,weekStart:ctx.weekStart,eventId:ctx.eventId,
    conditionRevision:ctx.conditionRevision,inventoryRevision:ctx.inventoryRevision,extra});
   storage.setItem(k,raw);
   return storage.getItem(k)===raw?{status:'SAVED'}:fail('POT_WRITE_NOT_CONFIRMED');
  }catch(_){return fail('POT_WRITE_FAILED');}
 }
 const canonical=row=>{
  if(!isObj(row)||!FIELDS.every(f=>Object.hasOwn(row,f)))return null;
  const vals=FIELDS.map(k=>row[k]===undefined?null:row[k]);
  if(vals.some(v=>v!==null&&!['string','boolean','number'].includes(typeof v)||
   typeof v==='number'&&!Number.isFinite(v)||
   typeof v==='string'&&v.length>400))return null;
  return JSON.stringify(['f4c-real-identity-v112',...vals]);
 };
 const abilityFields=FIELDS.filter(k=>!['nickname','shiny','favorite'].includes(k));
 const ability=(row,rates)=>JSON.stringify(abilityFields.map(k=>{
  if(k==='ribbon'&&rates?.ribbonTier)return rates.ribbonTier(row.ribbon??0);
  if(k==='mint')return row.mint??false;
  return row[k]??null;
 }));
 // Stable IDs are the only persisted keys. Resolve to original row positions
 // once per verified snapshot, before any ranking or candidate truncation.
 function exclusionList(box){
  const list=Object.hasOwn(box,'excludedIds')?box.excludedIds:[];
  if(!Array.isArray(list))throw Error('INVALID_EXCLUDED_IDS');
  return list;
 }
 // Only non-empty lists require stable-ID verification. Invalid types throw.
 const hasExclusions=box=>exclusionList(box).length>0;
 function exclusions(box,ids){
  const list=exclusionList(box),selected=new Set(list);
  if(selected.size!==list.length||list.length>ids.length)
   throw Error('INVALID_EXCLUDED_IDS');
  const excludedIndices=new Set();
  ids.forEach((id,i)=>{if(selected.has(id))excludedIndices.add(i);});
  if(excludedIndices.size!==selected.size)throw Error('UNKNOWN_EXCLUDED_ID');
  return {excludedIndices,exclusionKey:list.length?JSON.stringify([...list].sort()):undefined};
 }
 async function boxBasis(refs,crypto,rates){
  const rows=refs.rows.map((row,i)=>[refs.ids[i],ability(row,rates)]);
  rows.sort(([a],[b])=>a.localeCompare(b));
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))));
 }
 const hex=bytes=>[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
 async function hashes(rows,salt,crypto){
  if(!Array.isArray(rows)||rows.length<1||rows.length>10000||
   !/^[0-9a-f]{32}$/.test(salt)||!crypto?.subtle||
   typeof TextEncoder==='undefined')return null;
  const encoder=new TextEncoder(),out=[];
  for(const row of rows){
   const c=canonical(row);if(!c)return null;
   out.push(hex(new Uint8Array(await crypto.subtle.digest('SHA-256',
    encoder.encode('f4c-v112|'+salt+'|'+c)))));
  }
  return out;
 }
 function entry(storage,k){
  const value=storage.getItem(k);
  if(value===null)return {raw:null,value:null};
  if(value.length>4000000)throw Error('STORAGE_TOO_BIG');
  return {raw:value,value:JSON.parse(value)};
 }
 // Called before proposal, save or restore. A ledger write changes NO
 // registered Pokemon / event / inventory. Revoked if concurrent update.
 // The row digest covers content. The ledger seal also covers its ordered
 // association with opaque IDs. Only an explicit Box sync changes the binding
 // while retaining the same salt and the IDs selected by the sync mapping.
 function ledgerCheck(r){
  // Also used by Box-only screens, without the calculation kernel.
  const data=JSON.stringify([r.salt,r.syncRevision,r.ledger.entries.map(x=>[x.digest,x.id])]);
  let h=2166136261;
  for(let i=0;i<data.length;i++)h=Math.imul(h^data.charCodeAt(i),16777619);
  return (h>>>0).toString(36);
 }
 function sealedLedger(salt,ledger,syncRevision){
  const r={version:2,salt,ledger,syncRevision};
  return {...r,check:ledgerCheck(r)};
 }
 const validLedger=(r,identity)=>/^[0-9a-f]{32}$/.test(r?.salt)&&identity.validate(r.ledger)&&
  (r.version===1?!Object.hasOwn(r,'check'):r.version===2&&r.check===ledgerCheck(r));
 function identityPlans(storage){
  const plans=[];
  for(let i=0;i<storage.length;i++){
   const k=storage.key(i);
   if(k&&isPlanKey(k)){
    const p=entry(storage,k).value;
    if(p?.collectionVersion===2||p?.collectionCheck!==undefined)plans.push(p);
   }
  }
  return plans;
 }
 function ledgerBasis(record){
  return {scope:record.salt,...(record.version===1?{original:ledgerCheck(record)}:{})};
 }
 function sameLedger(plan,refs){
  const link=plan?.inputBasis?.ledger;
  return !link||link.scope===refs?.ledgerBasis?.scope&&
   (refs.ledgerBasis.original===undefined||link.original===refs.ledgerBasis.original);
 }
 async function linkedPlans(plans,record,refs,crypto){
  let basis;
  for(const p of plans){
   if(!sameLedger(p,refs))return false;
   if(record.version===2&&record.syncRevision)continue; // authenticated explicit edit or deletion
   if(p.slots.some(w=>w.teamIds.some(id=>!refs.byId.has(id))))return false;
   // Earlier v197 test records predate the seal. With no intervening Box
   // sync, their adopted ability/ID fingerprint is an independent witness.
   if(!p.inputBasis?.ledger&&p.inputBasis?.box&&!JSON.parse(refs.boxRaw).syncRevision){
    basis??=await boxBasis(refs,crypto,globalThis.PokeF1BaseRates);
    if(basis!==p.inputBasis.box)return false;
   }
  }
  return true;
 }
 function identities(storage,rows,deps={}){
  return boxLock(()=>establishIdentities(storage,rows,deps));
 }
 async function establishIdentities(storage,rows,deps){
  try{
   await recoverUndo(storage);
   recoverBox(storage,deps.identity);
   if(!deps.identity?.reconcile||!deps.identity?.validate||
    !deps.crypto?.subtle||!deps.crypto?.randomUUID||
    !deps.crypto?.getRandomValues||!storage?.getItem)
    return fail('SECURE_LOCAL_IDENTITY_UNAVAILABLE');
   const boxRaw=storage.getItem(BOX);
   if(!boxRaw||!Array.isArray(rows)||
      JSON.stringify(JSON.parse(boxRaw)?.items)!==JSON.stringify(rows))
    return fail('BOX_CHANGED_BEFORE_MAPPING');
   // Parallel E7 lifecycle refreshes may both read an empty ledger.
   // Only a SAME-Box ledger race is retried. A changed Box, malformed
   // ledger, changed user row, or reused ID still fails closed.
   for(let attempt=0;attempt<4;attempt++){
    const old=entry(storage,LEDGER);
    const plans=identityPlans(storage);
    if(old.raw===null?plans.length:!validLedger(old.value,deps.identity))
     return fail('BOX_LEDGER_CORRUPTED');
    if(old.value?.version===2&&old.value.syncRevision!==JSON.parse(boxRaw).syncRevision)
     return fail('BOX_LEDGER_NOT_CURRENT');
    if(old.value?.version===1&&plans.length){
     const prior={ledgerBasis:ledgerBasis(old.value)};
     if(plans.some(p=>!sameLedger(p,prior)))return fail('PLAN_LEDGER_MISMATCH');
    }
    const salt=old.value?.salt||hex(deps.crypto.getRandomValues(new Uint8Array(16)));
    const digests=await hashes(rows,salt,deps.crypto);
    if(!digests)return fail('UNSUPPORTED_PRIVATE_BOX_ROW');
    const mapped=deps.identity.reconcile(digests,old.value?.ledger||null,
      ()=>'f4c_'+deps.crypto.randomUUID());
    if(mapped.status!=='IDENTITY_READY')return fail(mapped.reason);
    if(storage.getItem(BOX)!==boxRaw)return fail('BOX_CHANGED_BEFORE_MAPPING');
    if(storage.getItem(LEDGER)!==old.raw)continue;
    // A read must not turn a broken digest into a newly issued identity.
    if(old.value&&mapped.identityChanged&&(plans.length||old.value.version===2)){
     const retained=new Set(mapped.ledger.entries.map(x=>x.id));
     if(old.value.ledger.entries.some(x=>!retained.has(x.id)))return fail('BOX_LEDGER_NOT_CURRENT');
    }
    const record=mapped.identityChanged||!old.value?
     sealedLedger(salt,mapped.ledger,JSON.parse(boxRaw).syncRevision):old.value;
    const encoded=record===old.value?old.raw:JSON.stringify(record);
    const ids=mapped.ledger.entries.map(x=>x.id),byId=new Map(ids.map((id,i)=>[id,i]));
    const refs={ids,byId,digests,boxRaw,ledgerRevision:encoded,rows,ledgerBasis:ledgerBasis(record)};
    if(!await linkedPlans(plans,record,refs,deps.crypto))return fail('PLAN_LEDGER_MISMATCH');
    if(storage.getItem(BOX)!==boxRaw||storage.getItem(LEDGER)!==old.raw)continue;
    const selection=exclusions(JSON.parse(boxRaw),mapped.ledger.entries.map(e=>e.id));
    if(selection.excludedIndices.size&&encoded!==old.raw)return fail('BOX_LEDGER_NOT_CURRENT');
    if(encoded!==old.raw)storage.setItem(LEDGER,encoded);
    if(storage.getItem(BOX)!==boxRaw)return fail('BOX_CHANGED_BEFORE_MAPPING');
    if(storage.getItem(LEDGER)!==encoded)continue;
    return {status:'IDENTITIES_READY',...refs,...selection};
   }
   return fail('IDENTITY_LEDGER_CONTENTION_EXCEEDED');
  }catch(_){return fail('IDENTITY_READ_OR_SAVE_FAILED');}
 }
 // F3 v124: verify an already-established ledger WITHOUT reconciling or
 // writing it. A changed Box or stale ledger is not a reason to assign new IDs.
 async function verifyExistingIdentities(storage,rows,deps={}){
  try{
   if(undoPending(storage))return fail('UNDO_PENDING');
   if(!deps.crypto?.subtle||!deps.identity?.validate||!storage?.getItem)
    return fail('SECURE_READONLY_IDENTITY_UNAVAILABLE');
   const boxRaw=storage.getItem(BOX),ledgerRaw=storage.getItem(LEDGER);
   if(!boxRaw||!ledgerRaw||!Array.isArray(rows)||
    JSON.stringify(JSON.parse(boxRaw)?.items)!==JSON.stringify(rows))
    return fail('BOX_CHANGED_BEFORE_READONLY_MAPPING');
   const record=JSON.parse(ledgerRaw);
   if(!validLedger(record,deps.identity)||record.ledger.entries.length!==rows.length||
    record.version===2&&record.syncRevision!==JSON.parse(boxRaw).syncRevision)
    return fail('BOX_LEDGER_NOT_CURRENT');
   const digests=rows.length?await hashes(rows,record.salt,deps.crypto):[];
   if(!digests||digests.some((d,i)=>record.ledger.entries[i].digest!==d))
    return fail('BOX_LEDGER_DIGEST_MISMATCH');
   if(storage.getItem(BOX)!==boxRaw||storage.getItem(LEDGER)!==ledgerRaw)
    return fail('BOX_CHANGED_DURING_READONLY_MAPPING');
   const ids=record.ledger.entries.map(e=>e.id);
   const refs={ids,...exclusions(JSON.parse(boxRaw),ids),byId:new Map(ids.map((id,i)=>[id,i])),
    digests,boxRaw,ledgerRevision:ledgerRaw,readOnly:true,rows,ledgerBasis:ledgerBasis(record)};
   if(!await linkedPlans(identityPlans(storage),record,refs,deps.crypto))return fail('PLAN_LEDGER_MISMATCH');
   if(storage.getItem(BOX)!==boxRaw||storage.getItem(LEDGER)!==ledgerRaw)return fail('BOX_CHANGED_DURING_READONLY_MAPPING');
   return {status:'IDENTITIES_READY',...refs};
  }catch(_){return fail('READONLY_IDENTITY_VERIFICATION_FAILED');}
 }
 function uniqueUsed(ids,identity){
  const used=ids.map(id=>identity.byId.get(id));
  if(used.some(i=>i===undefined))return false;
  const count=new Map();
  for(const d of identity.digests)count.set(d,(count.get(d)||0)+1);
  return used.every(i=>count.get(identity.digests[i])===1);
 }
 const displayFields=['pokemon','level','skillLevel','nickname','shiny'];
 const displayRow=(row)=>row&&typeof row.pokemon==='string'&&
  Number.isInteger(row.level)&&Number.isInteger(row.skillLevel)?
  Object.fromEntries(displayFields.map(k=>[k,row[k]??null])):null;
 function displayAt(plan,slot,position,original=null){
  const index=plan?.displayTeams?.[slot]?.[position];
  if(!Number.isInteger(index))return null;
  return displayRow(index<0?original?.displayIndividuals?.[-index-1]:plan?.displayIndividuals?.[index]);
 }
 // Each slot references the representation at its own adoption. F5 carries
 // the display of protected slots forward while dropping unused entries.
 function displaySnapshot(slots,identity,prior=null,protectedThrough=-1,original=null){
  const displayIndividuals=[],indices=new Map();
  for(const [index,row] of (original?.displayIndividuals??[]).entries()){
   const display=displayRow(row);
   if(display)indices.set(JSON.stringify(display),-index-1);
  }
  const displayTeams=slots.map((slot,s)=>slot.teamIds.map((id,i)=>{
   const old=prior?.slots?.[s];
   const preserve=s<=protectedThrough&&old?.teamIds?.[i]===id;
   const row=preserve&&Object.hasOwn(prior,'displayTeams')?
    displayAt(prior,s,i,original):displayRow(identity?.rows?.[identity.byId.get(id)]);
   if(!row)return null;
   const signature=JSON.stringify(row);
   if(!indices.has(signature)){
    indices.set(signature,displayIndividuals.length);displayIndividuals.push(row);
   }
   return indices.get(signature);
  }));
  return {displayIndividuals,displayTeams};
 }
 function historicalIdentity(identity){
  if(identity?.status!=='IDENTITIES_READY')return null;
  const counts=new Map();
  for(const d of identity.digests)counts.set(d,(counts.get(d)||0)+1);
  const byId=new Map([...identity.byId].filter(([,i])=>counts.get(identity.digests[i])===1));
  return {...identity,byId};
 }
 function commitLocal(storage,writes,journal=null,guard=[],verify=null){
  const check=()=>storage.getItem(UNDO_PENDING)===journal&&matchesStorage(storage,guard);
  if(!check()||writes.some(([k,before])=>storage.getItem(k)!==before))throw Error('STORAGE_CHANGED');
  const set=(k,v)=>v===null?storage.removeItem(k):storage.setItem(k,v);
  const done=[];
  try{
   for(const [k,before,after] of writes){
    if(before===after)continue;
    if(!check()||storage.getItem(k)!==before)throw Error('STORAGE_CHANGED');
    set(k,after);done.push([k,before,after]);
    if(storage.getItem(k)!==after)throw Error('WRITE_NOT_CONFIRMED');
   }
   verify?.(); // Include whole-store restore verification in the same rollback scope.
  }catch(error){
   for(const [k,before,after] of done.reverse()){
    if(storage.getItem(k)===after)set(k,before);
   }
   throw error;
  }
 }
 function boxLock(task){
  const locks=globalThis.navigator?.locks;
  return locks?locks.request(LEDGER,task):task();
 }
 async function checksum(value){
  if(value===null)return null;
  const bytes=new TextEncoder().encode(value);
  return hex(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)));
 }
 function undoScope(storage,owner,recovering=false){
  const {weekStart,eventId,revision}=owner??{};
  if(!weekOK(weekStart)||typeof eventId!=='string'||!eventId.trim()||eventId.length>160||
   typeof revision!=='string'||!revision||revision.length>120)throw Error('INVALID_UNDO_OWNER');
  const suffix=ownerSuffix(weekStart,eventId);
  const plan=key('plan',weekStart,eventId),partial=PARTIAL+suffix;
  const sourceKeys=[SELECTED,key('undo',weekStart,eventId),SHARED_UNDO,plan,partial];
  const guard=sourceKeys.map(k=>[k,storage.getItem(k)]);
  const [selected,local,shared,original,replan]=guard.map(([,raw])=>JSON.parse(raw));
  const owns=record=>record?.weekStart===weekStart&&record.eventId===eventId&&record.revision===revision;
  if(original?.collectionVersion!==undefined||replan?.collectionVersion!==undefined||
    original?.collectionCheck!==undefined||replan?.collectionCheck!==undefined)
   checkedPlans(guard.slice(3).filter(([,v])=>v!==null).map(([key,value])=>({key,value})),true);
  if(selected?.id!==eventId||selected.weekStart!==weekStart||!owns(local)||
   local.version!==1||!owns(replan??original))throw Error('UNDO_OWNER_CHANGED');
  const sharedOwned=owns(shared)&&shared.version===1&&Array.isArray(shared.blocked);
  const unlocked=group=>sharedOwned&&!shared.blocked.includes(group);
  const base='pokesleep-strategy-u3-e3-v1:'+suffix+':';
  // Large values are referenced from the already protected adoption baseline.
  const targets=new Map([
   ['pokesleep-strategy-u2-e2-v1:'+suffix+':timeline',{reference:local.stock}],
   [base+'conditions',{reference:local.conditions}],[base+'plan',{}],
   [key('prep-skills',weekStart,eventId),{}],[key('actual-skills',weekStart,eventId),{}]
  ]);
  // Only an already sealed pre-v198 journal may finish a legacy preference change.
  if(recovering&&Object.hasOwn(local,'preferences'))
   targets.set('pokesleep-strategy-f3-v120:prep:'+suffix,{reference:local.preferences});
  if(unlocked('box')&&shared.boxCaptured){
   const saved=JSON.parse(shared.ledger),box=JSON.parse(shared.box);
   if(!saved||!box||saved.ledger.entries.length!==box.items.length||
      !(saved.version===1&&!Object.hasOwn(saved,'check')||saved.version===2&&
        saved.check===ledgerCheck(saved)&&saved.syncRevision===box.syncRevision)||
      [original,replan].some(p=>!sameLedger(p,{ledgerBasis:ledgerBasis(saved)})))
    throw Error('UNDO_BOX_MISMATCH');
   targets.set(BOX,{reference:shared.box});targets.set(LEDGER,{reference:shared.ledger});
  }
  if(unlocked('sleep'))targets.set(SLEEP_GLOBAL,{});
  if(unlocked('player'))targets.set('pokesleep-strategy-e7-player-v1',{});
  return {guard,targets};
 }
 const validRaw=value=>value===null||typeof value==='string';
 const validHash=value=>value===null||typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 const guardHashes=guard=>Promise.all(guard.map(([,raw])=>checksum(raw)));
 const matchesStorage=(storage,entries)=>entries.every(([key,raw])=>storage.getItem(key)===raw);
 function validateUndoKeys(keys,targets){
  const unique=new Set(keys);
  if(!keys.length||unique.size!==keys.length||keys.some(k=>!targets.has(k))||
   unique.has(BOX)!==unique.has(LEDGER))throw Error('INVALID_UNDO_TARGETS');
 }
 // The caller holds the same lock as CSV replacement and identity mapping.
 async function commitUndo(storage,owner,writes,isCurrent=()=>true){
  if(undoPending(storage)||storage.getItem(BOX_PENDING)!==null)throw Error('STORAGE_PENDING');
  const {guard,targets}=undoScope(storage,owner);
  validateUndoKeys(writes.map(([k])=>k),targets);
  if(writes.some(([k])=>k===BOX)){
   const box=JSON.parse(targets.get(BOX).reference),saved=JSON.parse(targets.get(LEDGER).reference);
   const digests=box.items.length?await hashes(box.items,saved.salt,globalThis.crypto):[];
   if(!digests||digests.some((d,i)=>d!==saved.ledger.entries[i].digest))
    throw Error('UNDO_BOX_MISMATCH');
  }
  const changes=await Promise.all(writes.map(async ([k,before,after])=>{
   const target=targets.get(k),reference=Object.hasOwn(target,'reference');
   if(!validRaw(before)||!validRaw(after)||before===after&&k!==LEDGER||reference&&after!==target.reference)
    throw Error('INVALID_UNDO_CHANGE');
   return [k,await checksum(before),...(reference?[]:[after])];
  }));
  const record=JSON.stringify({version:1,owner,guards:await guardHashes(guard),changes});
  const journal=JSON.stringify({record,checksum:await checksum(record)});
  if(!isCurrent()||!matchesStorage(storage,guard)||!matchesStorage(storage,writes)||undoPending(storage)||
   storage.getItem(BOX_PENDING)!==null)throw Error('UNDO_SCOPE_CHANGED');
  storage.setItem(UNDO_PENDING,journal);
  if(storage.getItem(UNDO_PENDING)!==journal)throw Error('UNDO_JOURNAL_WRITE_FAILED');
  try{
   commitLocal(storage,writes,journal,[...guard,...writes.filter(([k,b,a])=>k===LEDGER&&b===a)]);
  }catch(error){
   if(matchesStorage(storage,writes)&&storage.getItem(UNDO_PENDING)===journal)storage.removeItem(UNDO_PENDING);
   throw error;
  }
  storage.removeItem(UNDO_PENDING);
 }
 async function recoverUndo(storage){
  const journal=storage.getItem(UNDO_PENDING);
  if(journal===null)return;
  if(storage.getItem(BOX_PENDING)!==null)throw Error('OVERLAPPING_STORAGE_RECOVERY');
  const envelope=JSON.parse(journal);
  if(typeof envelope?.record!=='string'||!validHash(envelope.checksum)||
   envelope.checksum!==await checksum(envelope.record))throw Error('INVALID_UNDO_JOURNAL');
  const record=JSON.parse(envelope.record);
  if(record?.version!==1||!Array.isArray(record.changes)||!Array.isArray(record.guards))
   throw Error('INVALID_UNDO_JOURNAL');
  const {guard,targets}=undoScope(storage,record.owner,true);
  if(JSON.stringify(await guardHashes(guard))!==JSON.stringify(record.guards))
   throw Error('UNDO_RECOVERY_OWNER_CHANGED');
  if(record.changes.some(change=>!Array.isArray(change)))throw Error('INVALID_UNDO_CHANGE');
  validateUndoKeys(record.changes.map(([k])=>k),targets);
  const recovered=await Promise.all(record.changes.map(async ([k,changed,...stored])=>{
   const target=targets.get(k),reference=Object.hasOwn(target,'reference');
   const after=reference?target.reference:stored[0],current=storage.getItem(k);
   if(!validHash(changed)||!validRaw(after)||stored.length!==(reference?0:1)||
    current!==after&&await checksum(current)!==changed)throw Error('UNDO_RECOVERY_CONFLICT');
   // Settings-only undo still binds the unchanged ledger. It is a guard,
   // not evidence that the transaction has written its first change.
   if(k===LEDGER&&changed===await checksum(after)){
    if(current!==after)throw Error('UNDO_RECOVERY_CONFLICT');
    guard.push([k,current]);return null;
   }
   return [k,current,after];
  }));
  const writes=recovered.filter(Boolean);
  // A crash (including during rollback) leaves a written prefix. If nothing
  // was written, abandon the intent. Otherwise finish the reviewed operation.
  const prefix=writes.findIndex(([,current,after])=>current!==after);
  if(prefix>=0&&writes.slice(prefix).some(([,current,after])=>current===after)||
   storage.getItem(UNDO_PENDING)!==journal||!matchesStorage(storage,guard)||
   !matchesStorage(storage,writes))throw Error('UNDO_RECOVERY_CONFLICT');
  if(prefix>0)commitLocal(storage,writes.slice(prefix),journal,guard);
  storage.removeItem(UNDO_PENDING);
 }
 let screenRecovery=false;
 function guardUndoScreen(root){
  if(screenRecovery)return false;
  if(!undoPending(root.localStorage))return true;
  screenRecovery=true;
  root.__pokesleepE7ResetRevoked=true;
  const main=root.document.querySelector('main');
  if(main){main.inert=true;main.style.visibility='hidden';}
  void boxLock(()=>recoverUndo(root.localStorage)).then(()=>root.location.reload(),()=>{
   root.PokeUI?.toast('中断した取り消しを復旧できません。保存内容を保護しました。',{error:true,duration:30000});
  });
  return false;
 }
 function recoverBox(storage,identity){
  if(undoPending(storage))throw Error('UNDO_PENDING');
  const pending=entry(storage,BOX_PENDING);
  if(!pending.value)return;
  const box=entry(storage,BOX);
  const {revision,ledger}=pending.value;
  if(typeof revision!=='string'||!validLedger(ledger,identity)||
   ledger.version===2&&ledger.syncRevision!==revision)throw Error('INVALID_PENDING_BOX_SYNC');
  const before=storage.getItem(LEDGER);
  const writes=[];
  if(box.value?.syncRevision===revision){
   if(box.value.items?.length!==ledger.ledger.entries.length)throw Error('PENDING_BOX_MISMATCH');
   writes.push([LEDGER,before,JSON.stringify(ledger)]);
  }
  writes.push([BOX_PENDING,pending.raw,null]);
  commitLocal(storage,writes);
 }
 function sharedUndoGuard(storage,group,box=null){
  const undo=entry(storage,SHARED_UNDO);
  if(undo.value?.version!==1||undo.value.blocked.includes(group))return [];
  const selected=entry(storage,'pokesleep-strategy-u3-e3-v1:selected').value;
  const own=selected?.id===undo.value.eventId&&selected?.weekStart===undo.value.weekStart;
  if(own&&(!box||undo.value.boxCaptured))return [];
  const next=own?{...undo.value,...box,boxCaptured:true}:
   {...undo.value,blocked:[...undo.value.blocked,group]};
  return [[SHARED_UNDO,undo.raw,JSON.stringify(next)]];
 }
 async function setExcluded(storage,refs,index,on,deps,isCurrent=()=>true){
  return boxLock(async()=>{
   await recoverUndo(storage);
   recoverBox(storage,deps.identity);
   const live=await verifyExistingIdentities(storage,refs.rows,deps);
   if(live.status!=='IDENTITIES_READY'||refs.boxRaw!==live.boxRaw||
    refs.ledgerRevision!==live.ledgerRevision||!Number.isInteger(index)||
    !live.ids[index]||live.ids[index]!==refs.ids[index]||typeof on!=='boolean')
    throw Error('BOX_CHANGED');
   const box=JSON.parse(live.boxRaw),ids=new Set(box.excludedIds);
   if(on)ids.add(live.ids[index]);else ids.delete(live.ids[index]);
   if(ids.size)box.excludedIds=[...ids].sort();else delete box.excludedIds;
   const next=JSON.stringify(box);
   if(next.length>4000000)throw Error('STORAGE_TOO_BIG');
   if(!isCurrent())throw Error('BOX_CHANGED');
   commitLocal(storage,[...sharedUndoGuard(storage,'box',{box:live.boxRaw,ledger:live.ledgerRevision}),
    [BOX,live.boxRaw,next]],null,[[LEDGER,live.ledgerRevision],[BOX_PENDING,null]]);
   return {...live,boxRaw:next,...exclusions(box,live.ids)};
  });
 }
 async function replaceBox(storage,expected,next,oldIndices,deps,isCurrent){
  return boxLock(async()=>{
   const {crypto,identity}=deps;
   await recoverUndo(storage);
   recoverBox(storage,identity);
   if(storage.getItem(BOX)!==expected||!isCurrent())throw Error('BOX_CHANGED');
   const old=entry(storage,LEDGER);
   const previous=JSON.parse(expected)??{},rows=previous.items??[];
   const verified=old.raw!==null?await verifyExistingIdentities(storage,rows,deps):null;
   if((old.raw!==null||hasExclusions(previous)||identityPlans(storage).length)&&
    (verified?.status!=='IDENTITIES_READY'||verified.ledgerRevision!==old.raw))throw Error('BOX_CHANGED');
   const salt=old.value?.salt||hex(crypto.getRandomValues(new Uint8Array(16)));
   const before=rows.length?await hashes(rows,salt,crypto):[];
   const mapped=identity.reconcile(before,old.value?.ledger??null,()=> 'f4c_'+crypto.randomUUID());
   if(mapped.status!=='IDENTITY_READY'&&oldIndices.some(i=>i!==null))throw Error(mapped.reason);
   const digests=next.items.length?await hashes(next.items,salt,crypto):[];
   if(!digests||oldIndices.length!==digests.length||oldIndices.some(i=>i!==null&&(!Number.isInteger(i)||i<0||i>=rows.length)))
    throw Error('INVALID_BOX_REPLACEMENT');
   const ledger={version:1,entries:digests.map((digest,i)=>({
    digest,id:oldIndices[i]===null?'f4c_'+crypto.randomUUID():mapped.ledger.entries[oldIndices[i]].id
   }))};
   if(!identity.validate(ledger)||!isCurrent())throw Error('BOX_CHANGED');
   if(rows.length===next.items.length&&rows.every((row,i)=>canonical(row)===canonical(next.items[i]))&&old.value?.ledger&&
    JSON.stringify(ledger)===JSON.stringify(old.value.ledger))return false;
   // Adopted displays are sealed at adoption. A Box sync must never
   // retrofit a snapshot into an unidentified or damaged plan.
   const syncRevision=crypto.randomUUID();
   const currentLedger=sealedLedger(salt,ledger,syncRevision);
   const marker=JSON.stringify({revision:syncRevision,ledger:currentLedger});
   const updated={...next,syncRevision};
   delete updated.excludedIds;
   const retained=ledger.entries.filter((_,i)=>verified?.excludedIndices?.has(oldIndices[i])).map(e=>e.id);
   if(retained.length)updated.excludedIds=retained.sort();
   const nextBox=JSON.stringify(updated);
   if(nextBox.length>4000000)throw Error('STORAGE_TOO_BIG');
   // The Box revision is the commit marker. If the page stops before writing
   // its ledger, the next locked reader can finish the same association.
   commitLocal(storage,[...sharedUndoGuard(storage,'box',{box:expected,ledger:old.raw}),
    [BOX_PENDING,null,marker],[BOX,expected,nextBox],[LEDGER,old.raw,JSON.stringify(currentLedger)]]);
   try{storage.removeItem(BOX_PENDING);}catch(_){/* Recovered by the next locked reader. */}
   return true;
  });
 }
 // The adoption keys share the Box lock, but the ledger, skills, inventory
 // and sleep template are never reset. An unknown format is not a legacy plan.
 const isPlanKey=k=>k.startsWith(PREFIX+'plan:')||k.startsWith(PARTIAL);
 // The v158 weekly writer predates both slot forecasts and input snapshots.
 // Require its complete signature, never infer age from missing forecasts alone.
 function beforeForecasts(p){
  return !Object.hasOwn(p,'inputBasis')&&p.sourceCommit==='663bf018f69633d2d7d108b5f833d97874b74c41'&&
   p.scoreModel==='M1_LV70_TASTY_EVENT_ENERGY'&&
   ['M1_NEUTRAL_LIGHTWEIGHT','VERIFIED_EVENT_LIGHTWEIGHT_REFERENCE'].includes(p.sourceMode)&&
   typeof p.autoSleep==='boolean'&&typeof p.previousWeekCarryUnknown==='boolean'&&
   Number.isInteger(p.candidatePairsChecked)&&p.candidatePairsChecked>0&&
   Number.isFinite(p.expectedEnergy)&&p.expectedEnergy>=0&&Number.isFinite(p.rankingEnergyProxy)&&
   Array.isArray(JSON.parse(p.planningBasis))&&
   p.slots.every(w=>!Object.hasOwn(w,'energyForecast')&&Object.keys(w).every(k=>
    ['day','slot','source','startsAt','endsAt','teamIds','recipeId','potChance','foodChance'].includes(k)));
 }
 function checkedPlans(records,strict=false){
  const removed=new Set(),plans=new Map(),invalid=new Set();
  const groups=new Map();
  const bad=()=>{throw Error('保存された作戦の形式または所有者を確認できません。');};
  for(const r of records){
   if(strict&&r.key.startsWith(PREFIX+'mago-v1:')&&!validZone(JSON.parse(r.value),r.key))bad();
   if(!isPlanKey(r.key))continue;
   const partial=r.key.startsWith(PARTIAL);
   const suffix=r.key.slice((partial?PARTIAL:PREFIX+'plan:').length);
   if(!groups.has(suffix))groups.set(suffix,[]);
   groups.get(suffix).push(r.key);
   try{
    const p=JSON.parse(r.value);
    if(typeof p.eventId!=='string'||!p.eventId||p.eventId.length>160||
     suffix!==ownerSuffix(p.weekStart,p.eventId)||
     typeof p.revision!=='string'||!p.revision.trim()||
     typeof p.conditionRevision!=='string'||typeof p.inventoryRevision!=='string'||
     !/^[0-9a-f]{40}$/.test(p.sourceCommit)||!idOK(p.primaryId)||
     !(p.secondaryId===null||idOK(p.secondaryId))||p.primaryId===p.secondaryId||
     !Array.isArray(p.slots)||p.slots.length!==29)bad();
    const clock=globalThis.PokeF4BGameWeek.build(p.weekStart,p.weekStart+'T04:00:00+09:00');
    const first=p.firstAnchorIndex??0,active=partial?p.anchorIndex:0;
    if(partial){
     if(p.kind!=='F5_PARTIAL_PLAN_V119'||p.version!==1||
      p.pastEvidence!=='UNOBSERVED_ADOPTED_FORECAST_ONLY'||p.actualObservedCount!==0||
      !Number.isInteger(first)||first<0||first>active||!Number.isInteger(active)||active<0||active>28||
      (p.rootPlanRevision===null)!==Number.isInteger(p.firstAnchorIndex)||
      Date.parse(p.inventorySavedAt)!==Date.parse(p.anchorAt))bad();
    }else if(!baseShape(p))bad();
    const legacy=!Object.hasOwn(p,'collectionVersion');
    if(legacy){
     if(['openingSeed','collectionCheck','anchorEffects','rootCheck'].some(k=>Object.hasOwn(p,k)))bad();
    }else if(!globalThis.PokeCollection.validPlan(p))bad();
    const historic=legacy&&!partial&&beforeForecasts(p);
    let total=0,inherited=0;
    for(const [i,w] of p.slots.entries()){
     const ref=clock.windows[i];
     if(['day','slot','source','startsAt','endsAt'].some(k=>ref[k]!==w[k])||
      !(five(w.teamIds)||(i===0||i<first)&&Array.isArray(w.teamIds)&&!w.teamIds.length)||
      w.recipeId!==null&&(w.slot==='sleep'||typeof w.recipeId!=='string'))bad();
     const e=w.energyForecast;
     if(i<first){if(e!==undefined||w.teamIds.length||w.recipeId!==null)bad();continue;}
     if(partial){
      const phase=i<active?'PAST_FORECAST_ONLY':i===active?'ACTIVE_REMAINDER':'FUTURE_FORECAST';
      if(w.windowPhase!==phase||!(w.remainingHours>=0&&w.remainingHours<=ref.hours))bad();
     }
     if(!legacy||historic)continue;
     if(partial&&i<active&&i===inherited&&e===undefined&&p.rootPlanRevision){
      inherited++;continue;
     }
     if(e?.version!==1||!Object.keys(e).every(k=>['version','from','instant','spread','before','knownBefore'].includes(k))||
      !(Date.parse(w.startsAt)<=Date.parse(e.from)&&Date.parse(e.from)<Date.parse(w.endsAt))||
      i>=active&&Date.parse(e.from)!==Date.parse(partial&&i===active?p.anchorAt:w.startsAt))bad();
     for(const key of ['berry','meal','skill']){
      const ok=n=>Number.isFinite(n)&&n>=0;
      if(!ok(e.instant[key])||!ok(e.spread[key])||
       e.before!==null&&!ok(e.before[key])||e.knownBefore!==undefined&&!ok(e.knownBefore[key]))bad();
      if(i>=active)total+=e.instant[key]+e.spread[key];
     }
    }
    const expected=partial?p.expectedRemainingEnergy:p.expectedEnergy;
    if(legacy&&!historic&&(!Number.isFinite(expected)||Math.abs(total-expected)>.001))bad();
    plans.set(r.key,{p,legacy,historic,inherited,clock});
   }catch(_){invalid.add(suffix);}
  }
  for(const [suffix,keys] of groups){
   const root=plans.get(PREFIX+'plan:'+suffix),part=plans.get(PARTIAL+suffix);
   const recipes=globalThis.PokeRecipes;
   const mismatch=part&&(part.p.rootPlanRevision!==(root?.p.revision??null)||
    root&&(root.legacy!==part.legacy||root.p.sourceCommit!==part.p.sourceCommit||
     root.p.revision===part.p.revision)||
    part.inherited&&(!root?.historic||part.p.slots.slice(0,part.inherited).some((w,i)=>
     w.remainingHours!==0||w.recipeId!==root.p.slots[i].recipeId||
     JSON.stringify(w.teamIds)!==JSON.stringify(root.p.slots[i].teamIds)))||
    !part.legacy&&!globalThis.PokeCollection.validPlan(part.p,root?.p??null));
   // At restore use the same catalogue and validators as the strategy screen.
   if(invalid.has(suffix)||mismatch||strict&&recipes&&(
    root&&!root.legacy&&planSourcesReason(root.p,root.clock,recipes)||
    part&&!part.legacy&&globalThis.PokeF5MidweekV119.shape(part.p,part.clock,recipes,false,root?.p??null))){
    if(strict)bad();
    continue;
   }
   if((part??root).legacy)for(const k of keys)removed.add(k);
  }
  for(const r of records)if(r.key===SHARED_UNDO||r.key.startsWith(PREFIX+'undo:')){
   try{
    const v=JSON.parse(r.value);
    if(v?.version!==1||typeof v.revision!=='string'||!v.revision.trim()||
     !weekOK(v.weekStart)||typeof v.eventId!=='string'||!v.eventId.trim()||
     r.key!==SHARED_UNDO&&r.key!==key('undo',v.weekStart,v.eventId))throw Error('INVALID_UNDO_OWNER');
    const suffix=ownerSuffix(v.weekStart,v.eventId);
    const owner=plans.get(PARTIAL+suffix)??plans.get(PREFIX+'plan:'+suffix);
    if(strict&&owner&&(owner.p.revision!==v.revision||
     r.key===SHARED_UNDO&&(!Array.isArray(v.blocked)||typeof v.boxCaptured!=='boolean')))bad();
    for(const k of [PREFIX+'plan:'+suffix,PARTIAL+suffix])
     if(removed.has(k)&&plans.get(k).p.revision===v.revision)removed.add(r.key);
   }catch(_){if(strict)bad(); /* No proven owner: preserve the original. */}
  }
  return removed;
 }
 function resetOldPlans(storage){
  if(undoPending(storage)||storage.getItem(BOX_PENDING)!==null)throw Error('RECOVERY_PENDING');
  const records=[];
  for(let i=0;i<storage.length;i++){
   const k=storage.key(i);
   if(k&&(isPlanKey(k)||k===SHARED_UNDO||k.startsWith(PREFIX+'undo:')))
    records.push({key:k,value:storage.getItem(k)});
  }
  const remove=checkedPlans(records);
  if(!remove.size)return 0;
  const guard=[[BOX_PENDING,null],[BOX,storage.getItem(BOX)],[LEDGER,storage.getItem(LEDGER)]];
  const writes=[];
  for(const {key:k,value:v} of records){
   if(remove.has(k))writes.push([k,v,null]);
   else guard.push([k,v]);
  }
  // Remove snapshots before partial plans and roots so a restart can finish.
  const order=k=>k.startsWith(PARTIAL)?1:isPlanKey(k)?2:0;
  writes.sort(([a],[b])=>order(a)-order(b));
  commitLocal(storage,writes,null,guard,()=>{
   if(!matchesStorage(storage,guard)||writes.some(([k])=>storage.getItem(k)!==null))
    throw Error('RESET_CONFLICT');
  });
  return writes.length;
 }
 function validEventOmissions(keys){
  return keys===undefined||Array.isArray(keys)&&keys.length>0&&keys.length<=20&&
   new Set(keys).size===keys.length&&keys.every(k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9]{0,59}$/.test(k));
 }
 function planShape(p){
  return globalThis.PokeCollection.validPlan(p)&&baseShape(p);
 }
 function baseShape(p){
  if(!isObj(p)||p.kind!=='REAL_BOX_PLAN_V112'||!validEventOmissions(p.eventOmissions)||
   !weekOK(p.weekStart)||typeof p.eventId!=='string'||
   typeof p.sourceCommit!=='string'||!/^[0-9a-f]{40}$/.test(p.sourceCommit)||
   typeof p.conditionRevision!=='string'||typeof p.inventoryRevision!=='string'||
   typeof p.planningBasis!=='string'||p.planningBasis.length>50000||
   !idOK(p.primaryId)||
   (p.secondaryId===null?p.sourceMode!=='VERIFIED_EVENT_LIGHTWEIGHT_REFERENCE':!idOK(p.secondaryId))||
   p.primaryId===p.secondaryId||
   !Array.isArray(p.slots)||p.slots.length!==29)return false;
  for(let i=0;i<29;i++){
   const w=p.slots[i];
   if(!isObj(w)||!Number.isInteger(w.day)||
    typeof w.slot!=='string'||typeof w.source!=='string'||
    typeof w.startsAt!=='string'||typeof w.endsAt!=='string'||
    (!five(w.teamIds)&&!(i===0&&p.previousWeekCarryUnknown===true&&
       Array.isArray(w.teamIds)&&w.teamIds.length===0))||
    (w.potChance!==undefined&&(w.recipeId===null||!Number.isFinite(w.potChance)||
     w.potChance<=0||w.potChance>1))||
    (w.foodChance!==undefined&&(w.recipeId===null||!Number.isFinite(w.foodChance)||
     w.foodChance<=0||w.foodChance>1))||
    !(w.recipeId===null||typeof w.recipeId==='string'&&
       /^[a-z][a-z0-9_]{0,79}$/.test(w.recipeId)))return false;
   if(i===0&&w.source!=='PREVIOUS_WEEK_SLEEP')return false;
   if(i===28&&w.source!=='FINAL_NIGHT_TRUNCATED')return false;
  }
  return true;
 }
 // Use the SAME invariants before any write and at restoration time.
 // A rejected proposal must never leave a malformed plan in localStorage.
 function planSourcesReason(p,clock,recipes){
  if(!planShape(p))return 'PLAN_SHAPE_INVALID';
  if(clock?.status!=='TIMELINE_READY'||clock.windows?.length!==29||
     !Array.isArray(recipes))return 'SAVED_PLAN_TIMELINE_CHANGED';
  for(let i=0;i<29;i++){
   const w=p.slots[i],c=clock.windows[i];
   if(w.day!==c.day||w.slot!==c.slot||w.source!==c.source||
      w.startsAt!==c.startsAt||w.endsAt!==c.endsAt)
    return 'SAVED_PLAN_TIMELINE_CHANGED';
   if(w.slot==='sleep'&&w.recipeId!==null)
    return 'SLEEP_WINDOW_RECIPE_NOT_ALLOWED';
   if(i===0){
    if(p.previousWeekCarryUnknown===true&&w.teamIds.length!==0||
       p.previousWeekCarryUnknown!==true&&w.teamIds.length!==5)
     return 'PREVIOUS_WEEK_CARRY_TEAM_MISMATCH';
   }else if(w.teamIds.length!==5)return 'INCOMPLETE_REAL_TEAM';
  }
  const allowed=new Set(recipes.map(r=>r.id));
  if(p.slots.some(w=>w.recipeId!==null&&!allowed.has(w.recipeId)))
   return 'SAVED_RECIPE_SOURCE_CHANGED';
  const mornings=p.slots.filter(w=>w.slot==='morning');
  const others=p.slots.filter(w=>w.slot==='noon'||w.slot==='evening');
  const nights=p.slots.filter(w=>w.slot==='sleep'&&w.day>=0);
  if(mornings.length!==7||others.length!==14||nights.length!==7||
     mornings.some(w=>w.teamIds[4]!==p.primaryId||p.secondaryId!==null&&w.teamIds[3]!==p.secondaryId)||
     others.some(w=>globalThis.PokeCollection.secondaryConflict(p,w)||w.teamIds[4]!==p.primaryId))
   return 'SAVED_HEALER_POSITIONS_CHANGED';
  return null;
 }
 // Optional selected forecast. Damage detection only. Keep the existing
 // collection checks and ownership rules independent of this attachment.
 function stamp(value){
  const s=JSON.stringify(value);let a=2166136261,b=5381;
  for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
 }
 function forecastKey(p,data){
  return stamp([p.kind??p.stage,p.weekStart,p.eventId,p.sourceCommit,p.revision,p.rootPlanRevision,
   p.collectionCheck,p.conditionRevision,p.inventoryRevision,p.planningBasis,p.inputBasis,
   p.anchorAt,p.anchorIndex,p.firstAnchorIndex,p.breakfastUse,p.earlyBreakfast,p.openingSeed,
   ...(Object.hasOwn(p,'earlyDays')?[['earlyDays',p.earlyDays]]:[]),
   p.primaryId??p.selectedPrimary,p.secondaryId??p.selectedSecondary,p.expectedRemainingEnergy??p.expectedEnergy,
   p.slots.map(w=>[w.startsAt,w.endsAt,w.teamIds??w.team,w.recipeId,w.mealAt,w.remainingHours,w.energyForecast?.check]),data]);
 }
 function selectedForecast(plan){
  try{
   const x=plan?.individualForecast;
   if(!x||x.v!==1||x.method!=='individual-week-v1')return null;
   const {check,...data}=x;
   if(check!==forecastKey(plan,data)||!['週間','作戦期間','残期間'].includes(x.period)||
    !['berry','meal','skill'].every(k=>[x.energy[k],x.before[k]].every(v=>Number.isFinite(v)&&v>=0))||
    !Array.isArray(x.effects)||x.at!==Date.parse(plan.anchorAt??plan.slots[0].startsAt)||
    (x.states&&x.states.length!==12))return null;
   return x;
  }catch(_){return null;}
 }
 function attachForecast(record,proposal,identity){
  if(proposal.reviewCodes?.length){
   record.reviewCodes={codes:proposal.reviewCodes,key:stamp([record.revision,record.collectionCheck,proposal.reviewCodes])};
  }
  const x=selectedForecast(proposal);
  if(!x)return !proposal.individualForecast&&proposal.individualWeek?.method!=='individual-week-v1';
  const {check,...data}=x;
  const map=id=>identity.ids[Number(id.slice(1))];
  if(record.slots.some((w,i)=>JSON.stringify(w.teamIds)!==JSON.stringify(proposal.slots[i].team.map(map))))return false;
  if(data.states)data.states=data.states.map(s=>({...s,actors:s.actors.map(([id,...rest])=>{
   const real=map(id);if(!real)throw Error('ANCHOR_ID');return [real,...rest];
  })}));
  record.individualForecast={...data,check:forecastKey(record,data)};
  return !!selectedForecast(record);
 }
 function createRecord(ctx,proposal,identity){
  if(!ownerOK(ctx)||proposal?.status!=='PROVISIONAL'||proposal.generation!=='v217/2'||
   proposal.eventId!==ctx.eventId||proposal.weekStart!==ctx.weekStart||
   proposal.conditionRevision!==ctx.conditionRevision||
   proposal.inventoryRevision!==ctx.inventoryRevision||
   proposal.planningBasis!==planningBasis(ctx)||
   !/^[0-9a-f]{40}$/.test(proposal.sourceCommit||'')||
   proposal.slots?.length!==29)return fail('PROPOSAL_CONTEXT_MISMATCH');
  const translate=ids=>{
   if(!Array.isArray(ids))return null;
   const resolved=ids.map(id=>{
    if(typeof id!=='string'||!/^p(?:0|[1-9]\d*)$/.test(id))return null;
    return identity.ids[Number(id.slice(1))]||null;
   });
   return resolved.every(Boolean)?resolved:null;
  };
  const slots=proposal.slots.map(s=>({...s,teamIds:translate(s.team)}));
  if(slots.some(s=>s.teamIds===null))return fail('INVALID_TEMPORARY_BOX_REF');
  const primaryId=translate([proposal.selectedPrimary])?.[0];
  const secondaryId=proposal.selectedSecondary===null?null:translate([proposal.selectedSecondary])?.[0];
  const allIds=[primaryId,...(secondaryId===null?[]:[secondaryId]),...slots.flatMap(s=>s.teamIds)];
  if(!uniqueUsed(allIds,identity))return fail('DUPLICATE_INDIVIDUAL_IDENTITY_AMBIGUOUS');
  const out={kind:'REAL_BOX_PLAN_V112',collectionVersion:2,revision:depsRevision(),
   ...(ctx.inputBasis?{inputBasis:{...ctx.inputBasis,ledger:identity.ledgerBasis}}:{}),openingSeed:proposal.openingSeed,weekStart:ctx.weekStart,eventId:ctx.eventId,
   conditionRevision:ctx.conditionRevision,inventoryRevision:ctx.inventoryRevision,
   planningBasis:proposal.planningBasis,
   sourceCommit:proposal.sourceCommit,primaryId,secondaryId,
   previousWeekCarryUnknown:proposal.previousWeekCarryUnknown===true,
   sourceMode:proposal.m1Reference?
    (proposal.eventSourceId?'VERIFIED_EVENT_LIGHTWEIGHT_REFERENCE':'M1_NEUTRAL_LIGHTWEIGHT'):
    proposal.officialEffectsExcluded?'UNBONUSED_EVENT_REFERENCE':'NEUTRAL',
   scoreModel:proposal.m1Reference?'M1_LV70_TASTY_EVENT_ENERGY':'BOUND_HEALER_RECOVERY_PROXY',candidatePairsChecked:proposal.candidatePairsChecked,
   expectedEnergy:proposal.expectedEnergy,rankingEnergyProxy:proposal.rankingEnergyProxy,
   ...(proposal.eventOmissions?{eventOmissions:proposal.eventOmissions}:{}),
   autoSleep:proposal.autoSleep===true,
   ...(identity.rows?displaySnapshot(slots,identity):{}),
   slots:slots.map(s=>({day:s.day,slot:s.slot,source:s.source,
    startsAt:s.startsAt,endsAt:s.endsAt,
    teamIds:s.teamIds,recipeId:s.recipeId,
    ...(s.potChance!==undefined?{potChance:s.potChance}:{}),
    ...(s.foodChance!==undefined?{foodChance:s.foodChance}:{}),
    ...(s.energyForecast?{energyForecast:s.energyForecast}:{})}))};
  globalThis.PokeCollection.bindActors(out.slots);
  out.collectionCheck=globalThis.PokeCollection.planCheck(out);
  if(!attachForecast(out,proposal,identity))return fail('FORECAST_CHANGED');
  return planShape(out)?{status:'PLAN_READY',plan:out}:fail('PLAN_SHAPE_INVALID');
 }
 function readPlan(storage,ctx,identity,sourceCommit,recipes,clock){
  try{
   if(!ownerOK(ctx)||identity?.status!=='IDENTITIES_READY')
    return fail('VERIFIED_CONTEXT_AND_BOX_REQUIRED');
   const r=entry(storage,key('plan',ctx.weekStart,ctx.eventId));
   if(r.raw===null)return {status:'EMPTY'};
   const p=r.value;
   if(storage.getItem(LEDGER)!==identity.ledgerRevision||storage.getItem(BOX)!==identity.boxRaw)
    return fail('SAVED_BOX_CHANGED_OR_AMBIGUOUS');
   if(!planShape(p)||!sameLedger(p,identity)||p.weekStart!==ctx.weekStart||p.eventId!==ctx.eventId)
    return fail('STORED_PLAN_INVALID_OR_FOREIGN');
   // Changed settings/inventory mark a saved lineup STALE, but do not erase
   // it before the next explicit adoption. Invalid owner/Box still fail.
   if(p.sourceCommit!==sourceCommit)return fail('VERIFIED_SOURCE_CHANGED');
   const staleReason=p.autoSleep!==ctx.autoSleep?'SAVED_SLEEP_MODE_CHANGED':
    (p.conditionRevision!==ctx.conditionRevision||
     p.inventoryRevision!==ctx.inventoryRevision)?'SAVED_PLAN_INPUTS_CHANGED':
    !samePlanningBasis(p,planningBasis(ctx))?'PLAYER_OR_BERRY_SETTINGS_CHANGED':
    ctx.clock?.phase==='DURING'&&ctx.preparationSkillBasis&&
     (ctx.openingPotExtra!=null||ctx.openingTastyExtra!=null)?
     'ACTUAL_PREP_SKILLS_CHANGED':null;
   const invalid=planSourcesReason(p,clock,recipes);
   if(invalid)return fail(invalid);
   const all=[p.primaryId,...(p.secondaryId===null?[]:[p.secondaryId]),...p.slots.flatMap(s=>s.teamIds)];
   if(!uniqueUsed(all,identity))return fail('SAVED_BOX_CHANGED_OR_AMBIGUOUS');
   const index=identity.byId;
   const slots=p.slots.map(w=>({...w,
    teamIndices:w.teamIds.map(id=>index.get(id))}));
   return {status:staleReason?'STALE_ADOPTED':'ADOPTED',
    ...(staleReason?{reason:staleReason}:{}),plan:p,slots,revision:r.raw};
  }catch(_){return fail('SAVED_PLAN_READ_FAILED');}
 }
 // Called only on writes, after the Box and ledger revisions were checked.
 // Rebuild from the bound Box, never from proposal/display attributes.
 function adoptionTeamIssue(ctx,identity,slots,first,storage,inherited=false,plan=null){
  const invalid='ADOPTION_TEAM_UNVERIFIED',model=ctx.teamModel;
  const fresh=slots.slice(first-Number(inherited));
  if(!fresh.length)return null;
  if(!model?.roster?.adapt||!model.skillValues?.legalSpecialTeam)return invalid;
  const box=identity.rows?JSON.parse(identity.boxRaw):null;
  const items=box?box.items:ctx.privateBoxRows;
  if(!Array.isArray(items)||items.length!==identity.ids.length)return invalid;
  const roster=model.roster.adapt({items,camp:false,fieldBonus:0,favoriteTypes:[]},model);
  if(roster.status!=='READY')return invalid;
  const profiles=new Map(roster.profiles.map(p=>[p.id,p]));
  const excluded=box?exclusions(box,identity.ids).excludedIndices:new Set();
  // Rebuild effective roles from the bound rows for new qualifications.
  // Never re-qualify historical lineups, or trust Worker-provided skill data.
  if(plan&&fresh.slice(Number(inherited)).some(w=>w.slot!=='sleep')){
   const ids=[plan.primaryId,plan.secondaryId].filter(Boolean).map(id=>'p'+identity.byId.get(id));
   const actors=ids.map(id=>profiles.get(id));
   if(actors.some(p=>!p||p.sleepOnly||!p.healerRole&&!model.skillValues.dualRole?.(p.skillCode)))return invalid;
   if(actors.some(p=>!p.healerRole||p.selectedMainSkillLevel<5)){
    const auto=globalThis.PokeF4CAutoV112,event=model.m1Lite?.event(ctx,model.master);
    if(!auto||event?.status!=='EVENT_READY')return invalid;
    const roster=model.roster.adapt({items,camp:ctx.fields.camp,fieldBonus:ctx.player.bonuses[ctx.fields.field],
     favoriteTypes:event.favoriteTypes??auto.favorites(ctx,model.master)},model);
    if(roster.status!=='READY')return invalid;
    const active=roster.profiles.filter(p=>ids.includes(p.id));
    const result=model.m1Lite.withEvent(active,event,model.skillValues);
    if(result.status!=='ROSTER_READY'||result.profiles.length!==ids.length)return invalid;
    const ready=auto.prepareHealers(result.profiles,model.skillValues);
    if(ids.length===2&&!auto.healerPairQuality(ids,new Map(ready.map(p=>[p.id,p])),model.skillValues).qualified)return invalid;
    if(ids.length===1&&(!ready[0].healerRole||!ready[0].eventAddsSkillChance||ready[0].selectedMainSkillLevel<5))return invalid;
   }
  }
  const manual=excluded.size&&ctx.autoSleep===false?readSleep(storage,ctx,identity):null;
  for(const slot of fresh){
   if(slot.teamIds.length!==5||new Set(slot.teamIds).size!==5)return invalid;
   if(!(inherited&&slot===fresh[0])&&slot.teamIds.some(id=>excluded.has(identity.byId.get(id)))){
    const picks=manual?.teams?.[slot.day];
    if(slot.slot!=='sleep'||manual?.status!=='SLEEP_READY'||!picks||
     !slot.teamIds.every((id,i)=>identity.ids[picks[i]]===id))return 'ADOPTION_EXCLUDED_INDIVIDUAL';
   }
   const team=slot.teamIds.map(id=>{
    const index=identity.byId.get(id);
    return identity.ids[index]===id&&profiles.get('p'+index);
   });
   if(team.some(p=>!p))return invalid;
   if(plan&&!(inherited&&slot===fresh[0])&&slot.slot!=='sleep'){
    const pair=slot.slot==='morning'&&plan.secondaryId!==null;
    const fillers=team.slice(0,pair?3:4);
    if(fillers.some(p=>p.healerRole)||slot.teamIds[4]!==plan.primaryId||
     pair&&slot.teamIds[3]!==plan.secondaryId)return invalid;
    if(plan.secondaryId===null&&model.skillValues.dualRole?.(team[4].skillCode))return invalid;
   }
   if(!model.skillValues.legalSpecialTeam(team))return 'ADOPTION_SPECIAL_TEAM_LIMIT';
  }
  return null;
 }
 // Validate both owner snapshots before committing either of them.
 function adoptionUndo(ctx,plan){
  if(!ctx.undoWrites)return [];
  const writes=ctx.undoWrites(plan.revision),local=key('undo',plan.weekStart,plan.eventId);
  const pending=new Set([local,SHARED_UNDO]);
  for(const [k,,raw] of writes){
   if(raw===null&&k.startsWith(PREFIX+'undo:')&&k!==local)continue;
   const owner=JSON.parse(raw);
   if(!pending.delete(k)||owner?.version!==1||owner.revision!==plan.revision||
    owner.eventId!==plan.eventId||owner.weekStart!==plan.weekStart||
    k===SHARED_UNDO&&(!Array.isArray(owner.blocked)||typeof owner.boxCaptured!=='boolean'))
    throw Error('INVALID_UNDO_OWNER');
  }
  if(pending.size)throw Error('MISSING_UNDO_OWNER');
  return writes;
 }
 function adopt(storage,ctx,proposal,identity,sourceCommit,recipes,clock,expectedOldPlanRaw){
  try{
   const made=createRecord(ctx,proposal,identity);
   if(made.status!=='PLAN_READY')return made;
   if(made.plan.sourceCommit!==sourceCommit)return fail('MODEL_SOURCE_CHANGED');
   const invalid=planSourcesReason(made.plan,clock,recipes);
   if(invalid)return fail('PROPOSED_'+invalid);
   if(storage.getItem(BOX)!==identity.boxRaw||
     storage.getItem(LEDGER)!==identity.ledgerRevision)
    return fail('BOX_CHANGED_BEFORE_ADOPTION');
   const check=entry(storage,key('plan',ctx.weekStart,ctx.eventId));
   // A proposal reviewed before another tab's adoption cannot overwrite it.
   if(expectedOldPlanRaw!==undefined&&check.raw!==expectedOldPlanRaw)
    return fail('SAVED_PLAN_CHANGED_AFTER_REVIEW');
   if(check.raw!==null&&(!sameLedger(check.value,identity)||planSourcesReason(check.value,clock,recipes)||check.value.weekStart!==ctx.weekStart||
    check.value.eventId!==ctx.eventId))return fail('FOREIGN_OR_CORRUPT_OLD_PLAN');
   if(made.plan.autoSleep!==ctx.autoSleep)return fail('PROPOSAL_CONTEXT_MISMATCH');
   const teamIssue=adoptionTeamIssue(ctx,identity,made.plan.slots,1,storage,false,made.plan);
   if(teamIssue)return fail(teamIssue);
   const partial=PARTIAL+ownerSuffix(ctx.weekStart,ctx.eventId);
   if(storage.getItem(partial)!==null)return fail('F5_ADOPTION_EXISTS');
   const adopted=made.plan;
   const now=JSON.stringify(adopted);
   const preview={getItem:k=>k===key('plan',ctx.weekStart,ctx.eventId)?now:storage.getItem(k)};
   const checked=readPlan(preview,ctx,identity,sourceCommit,recipes,clock);
   if(checked.status!=='ADOPTED'||!!selectedForecast(checked.plan)!==!!selectedForecast(proposal))
    return fail(checked.reason||'FORECAST_CHANGED');
   if(storage.getItem(key('plan',ctx.weekStart,ctx.eventId))!==check.raw)
    return fail('CONCURRENT_PLAN_EDIT');
   const writes=[[key('plan',ctx.weekStart,ctx.eventId),check.raw,now]];
   writes.push(...adoptionUndo(ctx,adopted));
   commitLocal(storage,writes,null,[[partial,null],[BOX,identity.boxRaw],[LEDGER,identity.ledgerRevision],[BOX_PENDING,null]],()=>{
    if(writes.some(([k,,v])=>storage.getItem(k)!==v))throw Error('PLAN_WRITE_NOT_CONFIRMED');
   });
   if(storage.getItem(key('plan',ctx.weekStart,ctx.eventId))!==now)
    return fail('PLAN_WRITE_NOT_CONFIRMED');
   return readPlan(storage,ctx,identity,sourceCommit,recipes,clock);
  }catch(_){return fail('PLAN_WRITE_FAILED');}
 }
 function depsRevision(){
  if(typeof crypto!=='undefined'&&crypto?.randomUUID)return crypto.randomUUID();
  return ''+Date.now();
 }
 // Manual seven-night teams belong to the player, not an event/week.
 // Event-owned adopted plans and confirmed previous-Sunday carry are separate.
 function sleepIDs(teams,identity){
  if(!Array.isArray(teams)||teams.length!==7||
   teams.some(t=>t!==null&&(!Array.isArray(t)||t.length!==5||
    new Set(t).size!==5||t.some(i=>!Number.isSafeInteger(i)||
     i<0||i>=identity.ids.length))))return null;
  const ids=teams.map(t=>t===null?null:t.map(i=>identity.ids[i]));
  return uniqueUsed(ids.filter(Boolean).flat(),identity)?ids:null;
 }
 const sleepShape=v=>v?.version===1&&
  Array.isArray(v.teams)&&v.teams.length===7&&
  v.teams.some(Boolean)&&v.teams.every(row=>row===null||five(row));
 function mapSleep(v,identity,scope){
  if(!sleepShape(v))return fail('SLEEP_SAVE_INVALID');
  if(!uniqueUsed(v.teams.filter(Boolean).flat(),identity))
   return {...fail('SAVED_SLEEP_INDIVIDUAL_CHANGED'),
    teams:v.teams.map(row=>row&&uniqueUsed(row,identity)?row.map(id=>identity.byId.get(id)):null),
    stableTeams:v.teams.map(row=>row&&[...row])};
  return {status:'SLEEP_READY',source:scope,
   teams:v.teams.map(row=>row===null?null:row.map(id=>identity.byId.get(id))),
   revision:v.revision??null,stableTeams:v.teams.map(row=>row&&[...row])};
 }
 function legacySleep(storage,ctx,identity){
  const own=ctx.weekStart&&ctx.eventId?entry(storage,key('sleep',ctx.weekStart,ctx.eventId)):{value:null};
  if(own.value){
   const v=own.value;
   if(v.version!==1||v.weekStart!==ctx.weekStart||v.eventId!==ctx.eventId)
    return fail('SLEEP_OWNER_MISMATCH');
   return mapSleep(v,identity,'LEGACY_EVENT');
  }
  // Old UUID revisions carry no timestamp. For a previous event use the
  // newest event WEEK, but fail closed if multiple events share that week.
  if(typeof storage.length!=='number'||typeof storage.key!=='function')
   return {status:'EMPTY',teams:null};
  const matches=[];
  for(let i=0;i<storage.length;i++){
   const k=storage.key(i),m=/^pokesleep-strategy-f4c-v112:sleep:(\d{4}-\d\d-\d\d):(.+)$/.exec(k||'');
   if(!m||!weekOK(m[1]))continue;
   let id;try{id=decodeURIComponent(m[2]);}catch(_){continue;}
   if(encodeURIComponent(id)!==m[2])continue;
   const raw=entry(storage,k);
   if(!raw.value||raw.value.weekStart!==m[1]||
    raw.value.eventId!==id||!sleepShape(raw.value))continue;
   matches.push({week:m[1],entry:raw.value});
  }
  matches.sort((a,b)=>b.week.localeCompare(a.week));
  if(!matches.length)return {status:'EMPTY',teams:null};
  if(matches.length>1&&matches[0].week===matches[1].week)
   return fail('LEGACY_SLEEP_MULTIPLE_EVENTS_AMBIGUOUS');
  return mapSleep(matches[0].entry,identity,'LEGACY_PREVIOUS_EVENT');
 }
 function readSleep(storage,ctx,identity){
  try{
   if(!sleepOwnerOK(ctx)||identity?.status!=='IDENTITIES_READY')
    return fail('BOX_NOT_VERIFIED');
   const current=entry(storage,SLEEP_GLOBAL);
   if(current.raw!==null){
    const v=current.value;
    if(v?.kind!=='GLOBAL_MANUAL_SLEEP_V126'||!sleepShape(v)||
      typeof v.revision!=='string'||!v.revision)
     return fail('GLOBAL_SLEEP_SAVE_INVALID');
    return mapSleep(v,identity,'GLOBAL');
   }
   return legacySleep(storage,ctx,identity);
  }catch(_){return fail('SAVED_SLEEP_READ_FAILED');}
 }
 function saveSleep(storage,ctx,identity,teams,options={}){
  try{
   if(!sleepOwnerOK(ctx)||identity?.status!=='IDENTITIES_READY')
    return fail('BOX_NOT_VERIFIED');
   const ids=sleepIDs(teams,identity);
   if(!ids||!ids.some(Boolean))return fail('SLEEP_INPUT_INVALID');
   if(storage.getItem(BOX)!==identity.boxRaw||
      storage.getItem(LEDGER)!==identity.ledgerRevision)
    return fail('BOX_CHANGED_BEFORE_SLEEP_SAVE');
   const before=entry(storage,SLEEP_GLOBAL);
   if(Object.hasOwn(options,'expectedRaw')&&before.raw!==options.expectedRaw)
    return fail('SLEEP_CONCURRENT_UPDATE');
   if(before.raw!==null){
    if(before.value?.kind!=='GLOBAL_MANUAL_SLEEP_V126'||
     !sleepShape(before.value)||typeof before.value.revision!=='string'||!before.value.revision)
     return fail('GLOBAL_SLEEP_SAVE_INVALID');
   }
   let next=ids;
   // Single-night edits replace ONLY explicitly edited nights. An unmapped
   // stable-ID row in another night is not the same thing as an empty night.
   // Keep its opaque IDs without permitting them as a real plan.
   if(options.changedDays!==undefined){
    const days=options.changedDays;
    if(!Array.isArray(days)||!days.length||new Set(days).size!==days.length||
     days.some(d=>!Number.isInteger(d)||d<0||d>6||ids[d]===null))
     return fail('SLEEP_EDIT_SCOPE_INVALID');
    let prior=before.value?.teams;
    if(!prior){
     const legacy=legacySleep(storage,ctx,identity);
     if(legacy.status!=='EMPTY'&&!legacy.stableTeams)
      return fail('LEGACY_SLEEP_EDIT_SCOPE_UNVERIFIED');
     prior=legacy.stableTeams||Array(7).fill(null);
    }
    next=prior.map((row,d)=>days.includes(d)?ids[d]:row);
   }
   if(before.raw!==null&&JSON.stringify(next)===JSON.stringify(before.value.teams))
    return {status:'SLEEP_SAVED',scope:'GLOBAL',unchanged:true};
   const raw=JSON.stringify({version:1,kind:'GLOBAL_MANUAL_SLEEP_V126',
     teams:next,revision:depsRevision()});
   if(storage.getItem(SLEEP_GLOBAL)!==before.raw)
    return fail('SLEEP_CONCURRENT_UPDATE');
   commitLocal(storage,[[SLEEP_GLOBAL,before.raw,raw],...sharedUndoGuard(storage,'sleep')]);
   return storage.getItem(SLEEP_GLOBAL)===raw?
    {status:'SLEEP_SAVED',scope:'GLOBAL'}:fail('SLEEP_SAVE_FAILED');
  }catch(_){return fail('SLEEP_SAVE_FAILED');}
 }
 function migrateSleep(storage,ctx,identity){
  // Never replace an existing global choice with a legacy event snapshot.
  if(storage.getItem(SLEEP_GLOBAL)!==null)return readSleep(storage,ctx,identity);
  const legacy=readSleep(storage,ctx,identity);
  if(legacy.status!=='SLEEP_READY'||!legacy.source.startsWith('LEGACY_'))
   return legacy;
  const written=saveSleep(storage,ctx,identity,legacy.teams);
  if(written.status!=='SLEEP_SAVED')return fail('LEGACY_SLEEP_MIGRATION_FAILED');
  return readSleep(storage,ctx,identity);
 }
 const previousSunday=week=>{
  const d=Date.parse(week+'T12:00:00Z');
  return Number.isFinite(d)?new Date(d-86400000).toISOString().slice(0,10):null;
 };
 // An adopted prior-week PLAN is not evidence of an actually played Sunday.
 // Use a user-confirmed, event-scoped lineup; never fill in a missing record.
 function readCarry(storage,ctx,identity){
  try{
   if(!ownerOK(ctx)||identity?.status!=='IDENTITIES_READY')return fail('BOX_NOT_VERIFIED');
   const r=entry(storage,key('carry',ctx.weekStart,ctx.eventId));
   if(!r.value)return {status:'EMPTY',team:null,revision:null};
   const v=r.value;
   if(v.version!==1||v.eventId!==ctx.eventId||v.weekStart!==ctx.weekStart||
      v.previousSunday!==previousSunday(ctx.weekStart)||
      v.source!=='USER_CONFIRMED_PREVIOUS_SUNDAY'||!five(v.teamIds)||
      typeof v.revision!=='string'||!v.revision)
    return fail('PREVIOUS_SUNDAY_CONFIRMATION_INVALID');
   if(!uniqueUsed(v.teamIds,identity))
    return fail('PREVIOUS_SUNDAY_BOX_CHANGED_OR_AMBIGUOUS');
   return {status:'CARRY_READY',team:v.teamIds.map(id=>identity.byId.get(id)),
    revision:v.revision};
  }catch(_){return fail('PREVIOUS_SUNDAY_READ_FAILED');}
 }
 function saveCarry(storage,ctx,identity,team){
  try{
   if(!ownerOK(ctx)||identity?.status!=='IDENTITIES_READY'||
      !Array.isArray(team)||team.length!==5||new Set(team).size!==5||
      team.some(i=>!Number.isSafeInteger(i)||i<0||i>=identity.ids.length))
    return fail('PREVIOUS_SUNDAY_INPUT_INVALID');
   const teamIds=team.map(i=>identity.ids[i]);
   if(!uniqueUsed(teamIds,identity))return fail('PREVIOUS_SUNDAY_IDENTITY_AMBIGUOUS');
   if(storage.getItem(BOX)!==identity.boxRaw||
      storage.getItem(LEDGER)!==identity.ledgerRevision)
    return fail('BOX_CHANGED_BEFORE_PREVIOUS_SUNDAY_SAVE');
   const k=key('carry',ctx.weekStart,ctx.eventId),before=entry(storage,k);
   if(before.value&&(before.value.weekStart!==ctx.weekStart||
      before.value.eventId!==ctx.eventId||
      before.value.source!=='USER_CONFIRMED_PREVIOUS_SUNDAY'))
    return fail('PREVIOUS_SUNDAY_OWNER_MISMATCH');
   const raw=JSON.stringify({version:1,weekStart:ctx.weekStart,eventId:ctx.eventId,
    previousSunday:previousSunday(ctx.weekStart),
    source:'USER_CONFIRMED_PREVIOUS_SUNDAY',teamIds,revision:depsRevision()});
   if(storage.getItem(k)!==before.raw)return fail('PREVIOUS_SUNDAY_CONCURRENT_EDIT');
   storage.setItem(k,raw);
   return storage.getItem(k)===raw?{status:'CARRY_SAVED'}:
    fail('PREVIOUS_SUNDAY_WRITE_FAILED');
  }catch(_){return fail('PREVIOUS_SUNDAY_SAVE_FAILED');}
 }
 return Object.freeze({generation:'v217/2',stamp,forecastKey,selectedForecast,attachForecast,samePlanningBasis,checkedPlans,resetOldPlans,identityPlans,sameLedger,PREFIX,LEDGER,SLEEP_GLOBAL,PREPARATION_SKILLS,zoneKey,zoneMove,parseZone,validZone,readZone,saveZone,readSkills,readSkillOrigins,saveSkills,skillMealPeriod,preparationSkillBasis,key,identities,verifyExistingIdentities,createRecord,
  readPlan,adopt,adoptionUndo,adoptionTeamIssue,readPot,savePot,readSleep,saveSleep,migrateSleep,readCarry,saveCarry,planShape,
  planSourcesReason,displaySnapshot,displayAt,historicalIdentity,replaceBox,setExcluded,hasExclusions,commitLocal,boxLock,
  SHARED_UNDO,boxBasis,ability,sharedUndoGuard,recoverBox,BOX_PENDING,
  UNDO_PENDING,undoPending,guardUndoScreen,commitUndo,recoverUndo});
});
