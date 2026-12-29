/* E7 v71: event-scoped deletion; used by the calendar; development reset UI retired in v155.
 * Never delete records by matching a week prefix. This module does not
 * mutate until the caller has displayed an explicit confirmation.
 */
((root)=>{
'use strict';
const PREFIX='pokesleep-strategy-u3-e3-v1:';
const SELECTED=PREFIX+'selected';
const PREP='pokesleep-strategy-u2-e6-prep-v1:';
const TIMELINE='pokesleep-strategy-u2-e2-v1:';
const F4C='pokesleep-strategy-f4c-v112:';
const F5='pokesleep-strategy-f5-v119:partial:';
const PREP120='pokesleep-strategy-f3-v120:prep:';
function valid(selection){
 if(!selection||typeof selection.id!=='string'||!selection.id.trim()||
    selection.id.length>160||typeof selection.weekStart!=='string'||
    !/^\d{4}-\d{2}-\d{2}$/.test(selection.weekStart))return false;
 const d=new Date(selection.weekStart+'T12:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===selection.weekStart&&d.getUTCDay()===1;
}
function same(a,b){return !!a&&a.id===b.id&&a.weekStart===b.weekStart;}
function readJSON(raw){try{return JSON.parse(raw);}catch(e){throw Error('保存内容が壊れています。削除を中止しました。');}}
// Validate the stored observation, independent of today's inventory and meal window.
function validActualSkills(raw,week,id){
 let data;
 try{data=JSON.parse(raw);}catch{return false;}
 if(data?.weekStart!==week||data.eventId!==id||typeof data.conditionRevision!=='string')return false;
 // Match the explicit-offset inventory timestamps accepted by E1 instantMs.
 const INSTANT_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/;
 const timestamp=v=>typeof v==='string'&&INSTANT_RE.test(v)?Date.parse(v):NaN;
 const limits={potExtra:200,tastyExtra:70};
 const inRange=(key,value)=>Number.isSafeInteger(value)&&value>=0&&value<=limits[key];
 if(data.version===1||data.version===2){
  if(typeof data.inventoryRevision!=='string')return false;
  if(data.version===2&&data.inventorySavedAt!==null&&
     !Number.isFinite(timestamp(data.inventorySavedAt)))return false;
  return Object.keys(limits).every(key=>inRange(key,data[key])||data.version===2&&data[key]===null);
 }
 const {origins}=data;
 if(data.version!==3||!origins||typeof origins!=='object'||Array.isArray(origins))return false;
 const start=Date.parse(week+'T04:00:00+09:00');
 return Object.entries(origins).every(([key,r])=>{
  if(!Object.hasOwn(limits,key)||!inRange(key,r?.value))return false;
  const at=timestamp(r.at);
  return start<=at&&at<start+7*86400000&&typeof r.inventoryRevision==='string'&&
   typeof r.auto==='boolean'&&(!Object.hasOwn(r,'legacy')||r.legacy===true);
 });
}
function snapshot(storage,selection,{requireSelected=false}={}){
 if(!valid(selection))throw Error('削除対象のイベントを特定できません。');
 const week=selection.weekStart,id=selection.id,encoded=encodeURIComponent(id);
 const base=PREFIX+week+':'+encoded+':';
 const keys=[base+'conditions',base+'plan',PREP+week+':'+encoded];
 // New real-box adopted and manual sleep state belong to this exact owner.
 // Include them in the same comparison/rollback transaction as E7 deletion.
 const sidecars=[F4C+'mago-v1:'+week+':'+encoded,F4C+'plan:'+week+':'+encoded,F4C+'sleep:'+week+':'+encoded,F4C+'carry:'+week+':'+encoded,F4C+'pot:'+week+':'+encoded,F4C+'prep-skills:'+week+':'+encoded,F4C+'actual-skills:'+week+':'+encoded,F5+week+':'+encoded,PREP120+week+':'+encoded];
 const values={};
 for(const key of keys)values[key]=storage.getItem(key);
 for(const key of sidecars){
  const raw=storage.getItem(key);
  if(raw===null)continue;
  if(key.startsWith(F4C+'mago-v1:')&&!globalThis.PokeF4CRealStoreV112.validZone(readJSON(raw),key))
   throw Error('きのみゾーンの記録を確認できないため削除を中止しました。');
  if(key.startsWith(F4C+'actual-skills:')){
   if(!validActualSkills(raw,week,id))
    throw Error('準備スキルの実績データを確認できません。データ保護のため削除を中止しました。');
   keys.push(key);values[key]=raw;
   continue;
  }
  const data=readJSON(raw);
  if(data?.weekStart!==week||data?.eventId!==id||
   (key.startsWith(F5)?
     data.kind!=='F5_PARTIAL_PLAN_V119':
     key.startsWith(PREP120)?
     data.kind!=='F3_STOCKPILE_PREF_V120':
     key.startsWith(F4C+'plan:')?
     data.kind!=='REAL_BOX_PLAN_V112':
     key.startsWith(F4C+'carry:')?
      data.version!==1||data.source!=='USER_CONFIRMED_PREVIOUS_SUNDAY':
      data.version!==1))
   throw Error('実個体の作戦または睡眠編成の所有者が一致しません。');
  keys.push(key);values[key]=raw;
 }
 for(const key of [F4C+'undo:'+week+':'+encoded,F4C+'shared-undo']){
  const raw=storage.getItem(key);
  if(raw===null)continue;
  const owner=readJSON(raw);
  if(owner?.weekStart===week&&owner?.eventId===id&&owner.version===1){
   keys.push(key);values[key]=raw;
  }
 }
 const ledger=values[base+'conditions']===null?null:readJSON(values[base+'conditions']);
 const plan=values[base+'plan']===null?null:readJSON(values[base+'plan']);
 if(!ledger||ledger.weekStart!==week||ledger.eventId!==id||
    !ledger.confirmed||ledger.confirmed.weekStart!==week||ledger.confirmed.eventId!==id)
  throw Error('イベント条件を検証できません。データを保護しました。');
 if(!plan||plan.version!==1||plan.weekStart!==week||
    plan.eventInfo?.start!==week||
    (plan.eventInfo?.source?.id||'manual:'+week)!==id)
  throw Error('作戦データを検証できません。データを保護しました。');
 const prep=values[keys[2]]===null?null:readJSON(values[keys[2]]);
 if(prep&&(prep.weekStart!==week||prep.eventId!==id))
  throw Error('備蓄設定の所有イベントが一致しません。');
 const ownStockKey=TIMELINE+week+':'+encoded+':timeline';
 const ownStockRaw=storage.getItem(ownStockKey);
 if(ownStockRaw!==null){
  const owner=readJSON(ownStockRaw);
  if(!owner||owner.version!==2||owner.weekStart!==week||owner.eventId!==id)
   throw Error('食材在庫の所有イベントが一致しません。削除を中止しました。');
  keys.push(ownStockKey);values[ownStockKey]=ownStockRaw;
 }
 const stockKey=TIMELINE+week+':timeline',stockRaw=storage.getItem(stockKey);
 if(stockRaw!==null){
  // Existing week-only inventory may coexist with new scoped records;
  // remove it only if its owner exactly matches the event being deleted.
  const stock=readJSON(stockRaw);
  if(stock?.eventId===id&&stock.weekStart===week){
   keys.push(stockKey);values[stockKey]=stockRaw;
  }
 }
 const pointerRaw=storage.getItem(SELECTED);
 const pointer=pointerRaw===null?null:readJSON(pointerRaw);
 const selected=same(pointer,selection);
 if(requireSelected&&!selected)throw Error('選択中のイベントが変更されました。削除を中止しました。');
 if(selected){keys.push(SELECTED);values[SELECTED]=pointerRaw;}
 return {selection:{weekStart:week,id},keys,values,selected};
}
function remove(storage,before){
 if(!before||!valid(before.selection))throw Error('削除対象が不正です。');
 // Compare all contents and key ownership again after an async dialog.
 const latest=snapshot(storage,before.selection,{requireSelected:before.selected});
 if(latest.keys.length!==before.keys.length||
    latest.keys.some((key,i)=>key!==before.keys[i]||
      latest.values[key]!==before.values[key]))
  throw Error('確認中に保存内容が変更されました。削除を中止しました。');
 let removed=false;
 try{
  for(const key of before.keys)storage.removeItem(key);
  removed=true;
  for(const key of before.keys)if(storage.getItem(key)!==null)
   throw Error('削除結果を確認できませんでした。');
 }catch(e){
  let restored=true;
  for(const key of before.keys){
   try{
    if(before.values[key]===null)storage.removeItem(key);
    else storage.setItem(key,before.values[key]);
   }catch(err){restored=false;}
  }
  throw Error(restored?'削除に失敗しました。元の保存内容を復元しました。':
   '削除に失敗しました。保存領域を確認し、バックアップからの復元を検討してください。');
 }
 return {selected:before.selected,deletedKeys:removed?before.keys.slice():[]};
}
root.PokeE7EventDeletion=Object.freeze({valid,snapshot,remove});
})(typeof window!=='undefined'?window:globalThis);
