/* M3 v131: shared read-only event boundary for preparation, aligned to M1/F4/F5. */
(function(root,factory){'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root)root.PokeF3M3EventV131=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const blocked=reason=>Object.freeze({status:'BLOCKED',reason});
 function resolve(input,lite,master){
  if(typeof input?.weekStart!=='string'||typeof input?.eventId!=='string'||
   !Number.isSafeInteger(input?.potCapacity)||input.potCapacity<7||
   input.potCapacity>5000||typeof lite?.event!=='function')
   return blocked('M3_PREP_EVENT_OR_POT_REQUIRED');
  const event=lite.event({weekStart:input.weekStart,eventId:input.eventId,
   fields:{field:input.field,source:input.source??null},savedBerrySetup:input.berrySetup},master);
  if(event?.status!=='EVENT_READY')
   return blocked(event?.reason||'M3_EVENT_NOT_VERIFIED');
  return projectPot(input.potCapacity,event);
 }
 function projectPot(capacity,model){
  const effectivePot=Math.floor(capacity*model.potSize+1e-9);
  if(!Number.isSafeInteger(effectivePot)||effectivePot<7||effectivePot>5000)
   return blocked('M3_EVENT_POT_UNVERIFIED');
  return Object.freeze({status:model.status,event:model.status==='EVENT_READY'?model:null,effectivePot,
   readOnly:true,productionCertified:false});
 }
 function resolveSaved(input,lite,master){
  const {weekStart,eventId,fields,potCapacity,planRaw}=input;
  if(typeof fields?.field!=='string'||!fields.field)return blocked('M1_EVENT_FIELD_REQUIRED');
  let saved;
  try{saved=JSON.parse(planRaw||'null');}catch(_){return blocked('M1_EVENT_PROVENANCE_MISMATCH');}
  const info=saved?.eventInfo;
  const matching=saved?.version===1&&saved.weekStart===weekStart&&info?.start===weekStart&&
   info.field===fields.field&&JSON.stringify(info.source??null)===JSON.stringify(fields.source??null);
  if(planRaw!=null&&(!matching||saved.eventId!==undefined&&saved.eventId!==eventId))
   return blocked('M1_EVENT_PROVENANCE_MISMATCH');
  const berrySetup=matching?info.berrySetup:null;
  if(berrySetup?.exEffect!=null&&!fields.field.endsWith('EX'))
   return blocked('M1_EVENT_PROVENANCE_MISMATCH');
  const full=resolve({weekStart,eventId,potCapacity,field:fields.field,source:fields.source,
   berrySetup},lite,master);
  if(!matching||!['EVENT_FAVORITE_BERRIES_UNKNOWN','EX_EVENT_CONDITIONS_UNVERIFIED'].includes(full.reason))
   return full;
  if(info.camp!==fields.camp||info.food!==fields.food)return blocked('M1_EVENT_PROVENANCE_MISMATCH');
  if(input.missingFields!==undefined){
   const expected=[fields.field.endsWith('EX')?'きのみ・EXの週条件':'きのみ'];
   if(!fields.food)expected.push('料理カテゴリ');
   if(!Array.isArray(input.missingFields)||input.missingFields.length!==expected.length||
    !expected.every(label=>input.missingFields.includes(label)))return blocked('M1_EVENT_PROVENANCE_MISMATCH');
  }
  const pending=lite.pendingPrepPot?.({weekStart,eventId,fields,savedBerrySetup:berrySetup},master);
  return pending?.status==='PREP_PENDING'?projectPot(potCapacity,pending):full;
 }
 function adjust(profiles,event,lite,skillValues){
  if(event?.status!=='EVENT_READY'||!Array.isArray(profiles)||
   typeof lite?.withEvent!=='function'||typeof skillValues?.skillValue!=='function')
   return blocked('M3_PRODUCTION_MODEL_REQUIRED');
  if(event.unmodeled?.length)return blocked('M3_PRODUCTION_REFERENCE_ONLY');
  const r=lite.withEvent(profiles,event,skillValues);
  if(r?.status!=='ROSTER_READY')
   return blocked(r?.reason||'M3_PRODUCTION_EFFECT_UNVERIFIED');
  return {status:'ROSTER_READY',profiles:r.profiles,
   readOnly:true,productionCertified:false};
 }
 return Object.freeze({resolve,resolveSaved,adjust});
});
