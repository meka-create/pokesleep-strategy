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
  const effectivePot=Math.floor(input.potCapacity*event.potSize+1e-9);
  if(!Number.isSafeInteger(effectivePot)||effectivePot<7||effectivePot>5000)
   return blocked('M3_EVENT_POT_UNVERIFIED');
  return Object.freeze({status:'EVENT_READY',event,effectivePot,
   readOnly:true,productionCertified:false});
 }
 function resolveSaved(input,lite,master){
  const {weekStart,eventId,fields,potCapacity,planRaw}=input;
  if(!fields?.field)return blocked('M1_EVENT_FIELD_REQUIRED');
  let saved;
  try{saved=JSON.parse(planRaw||'null');}catch(_){return blocked('M1_EVENT_PROVENANCE_MISMATCH');}
  const info=saved?.eventInfo;
  const matching=saved?.version===1&&saved.weekStart===weekStart&&info?.start===weekStart&&
   info.field===fields.field&&JSON.stringify(info.source||null)===JSON.stringify(fields.source||null);
  return resolve({weekStart,eventId,potCapacity,field:fields.field,source:fields.source,
   berrySetup:matching?info.berrySetup:null},lite,master);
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
