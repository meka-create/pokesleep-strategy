'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;
const load=p=>{const sandbox={module:{exports:{}},globalThis:{...require('./collection-host.cjs'),crypto},TextEncoder};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'),sandbox,{filename:p,timeout:15000});
 return sandbox.module.exports;};
const auto=load('f4/f4-c-auto-v112.js');
const safe=load('f4/f4-c-real-storage-v112.js');
const ids=load('f4/f4-c-stable-box-ids-v1.js');
const host=require('./collection-host.cjs');
const records=host.PokeF4BGameWeek.build('2026-11-16','2026-11-15T12:00:00Z').windows;
const player={pot:57,bag:600,bonuses:{'シアンの砂浜':60}};
test('12-D shares identical display snapshots across windows and F4/F5, preserving an updated future individual',()=>{
 const old=Array.from({length:5},(_,i)=>({
  pokemon:'ピカチュウ',nickname:'試験'+i,level:50,skillLevel:5,shiny:false,nature:'てれや'
 }));
 const byId=new Map(old.map((_,i)=>['id'+i,i]));
 const slots=records.map(w=>({...w,teamIds:[...byId.keys()]}));
 const original={slots,...safe.displaySnapshot(slots,{rows:old,byId})};
 const rows=[{...old[0],level:51},...old.slice(1)];
 const partial={slots,...safe.displaySnapshot(slots,{rows,byId},original,12,original)};
 assert.equal(original.displayIndividuals.length,5);
 assert.equal(partial.displayIndividuals.length,1);
 assert.equal(safe.displayAt(partial,12,0,original).level,50);
 assert.equal(safe.displayAt(partial,13,0,original).level,51);
 assert.equal(safe.displayAt(partial,13,4,original).nickname,'試験4');
 assert.equal(safe.displayAt(partial,13,0,original).nature,undefined);
 assert.ok(Buffer.byteLength(JSON.stringify(safe.displaySnapshot(slots,{rows,byId},original,12,original)))<1000);
});
test('12-E a failed Box transaction rolls back and a persisted commit marker recovers the intended IDs',async()=>{
 const boxKey='pokesleep-strategy-e7-box-v1',ledgerKey=safe.LEDGER;
 const row={nickname:'試験個体',pokemon:'ピカチュウ',level:50,skillLevel:5,ing1:'とくせんリンゴ',
  ing2:'あったかジンジャー',ing3:'とくせんリンゴ',mainSkill:'エナジーチャージS',
  nature:'てれや',mint:false,lv10:'きのみの数S',lv25:'おてつだいボーナス',
  lv50:'おてつだいスピードS',lv70:'',lv80:'',ribbon:0,shiny:false,favorite:''};
 const old=JSON.stringify({version:1,items:[row]}),values=new Map([[boxKey,old]]);
 let failLedger=false;
 const storage={get length(){return values.size;},key:i=>[...values.keys()][i],
  getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k),
  setItem(k,v){if(failLedger&&k===ledgerKey)throw Error('QUOTA');values.set(k,v);}};
 const deps={identity:ids,crypto:require('node:crypto').webcrypto};
 const original=await safe.identities(storage,[row],deps);
 assert.equal(original.status,'IDENTITIES_READY');
 const newer={version:1,items:[{...row,level:51}]},before=storage.getItem(ledgerKey);
 failLedger=true;
 await assert.rejects(safe.replaceBox(storage,old,newer,[0],deps,()=>true),/QUOTA/);
 assert.equal(storage.getItem(boxKey),old);assert.equal(storage.getItem(ledgerKey),before);
 assert.equal(storage.getItem(safe.BOX_PENDING),null);
 failLedger=false;
 await assert.rejects(safe.replaceBox(storage,old,newer,[0],deps,()=>false),/BOX_CHANGED/);
 assert.equal(await safe.replaceBox(storage,old,newer,[0],deps,()=>true),true);
 const box=JSON.parse(storage.getItem(boxKey)),ledger=storage.getItem(ledgerKey);
 assert.equal(JSON.parse(ledger).ledger.entries[0].id,original.ids[0]);
 storage.setItem(ledgerKey,before);
 storage.setItem(safe.BOX_PENDING,JSON.stringify({revision:box.syncRevision,ledger:JSON.parse(ledger)}));
 safe.recoverBox(storage,ids);
 assert.equal(storage.getItem(ledgerKey),ledger);
 assert.equal(storage.getItem(safe.BOX_PENDING),null);
});
async function undoFixture(deleteOne){
 const weekStart='2026-11-16',eventId='manual:'+weekStart,revision='adopted';
 const owner={weekStart,eventId,revision},box='pokesleep-strategy-e7-box-v1',ledger=safe.LEDGER;
 const storageKeys={box,ledger,stock:'pokesleep-strategy-u2-e2-v1:'+weekStart+':'+encodeURIComponent(eventId)+':timeline',
  prep:safe.key('prep-skills',weekStart,eventId),plan:safe.key('plan',weekStart,eventId)};
 const rows=Array.from({length:7},(_,i)=>({nickname:'試験'+i,pokemon:'ピカチュウ',
  level:50,skillLevel:5,ing1:'とくせんリンゴ',ing2:'あったかジンジャー',ing3:'とくせんリンゴ',
  mainSkill:'エナジーチャージS',nature:'てれや',mint:false,lv10:'きのみの数S',lv25:'おてつだいボーナス',
  lv50:'おてつだいスピードS',lv70:'',lv80:'',ribbon:0,shiny:false,favorite:''}));
 const toBox=items=>JSON.stringify({version:1,items});
 const boxBefore=toBox(rows),stockBefore=JSON.stringify({
  eventId,weekStart,currentInventory:{savedAt:'2026-11-15T17:00:00Z',revision:'1',values:{'とくせんリンゴ':100}}
 });
 const deps={identity:ids,crypto};
 const storage=trackedStorage(new Map([[box,boxBefore],[storageKeys.stock,stockBefore]]));
 const refs=await safe.identities(storage,rows,deps);
 assert.equal(refs.status,'IDENTITIES_READY');
 const ledgerBefore=storage.getItem(ledger),adopted={...owner,teamIds:refs.ids.slice(0,5)};
 storage.setItem(storageKeys.plan,JSON.stringify(adopted));
 storage.setItem('pokesleep-strategy-u3-e3-v1:selected',JSON.stringify({weekStart,id:eventId}));
 storage.setItem(safe.key('undo',weekStart,eventId),JSON.stringify({version:1,...owner,stock:stockBefore}));
 storage.setItem(safe.SHARED_UNDO,JSON.stringify({version:1,...owner,boxCaptured:false,blocked:[]}));
 storage.setItem(safe.SLEEP_GLOBAL,JSON.stringify({version:1,kind:'GLOBAL_MANUAL_SLEEP_V126',
  revision:'manual',teams:Array.from({length:7},()=>refs.ids.slice(0,5))}));
 const updated=rows.map(row=>({...row,level:51})).slice(0,deleteOne?6:7);
 await safe.replaceBox(storage,boxBefore,{version:1,items:updated},updated.map((_,i)=>i),deps,()=>true);
 const writes=[[box,storage.getItem(box),boxBefore],[ledger,storage.getItem(ledger),ledgerBefore]];
 if(deleteOne){
  for(const [i,value] of [123,145].entries()){
   const stock=JSON.parse(stockBefore);
   stock.currentInventory={savedAt:'2026-11-15T17:0'+(i+1)+':00Z',revision:String(i+2),values:{'とくせんリンゴ':value}};
   storage.setItem(storageKeys.stock,JSON.stringify(stock));
  }
  writes.push([storageKeys.stock,storage.getItem(storageKeys.stock),stockBefore]);
  storage.setItem(storageKeys.prep,JSON.stringify({potExtra:1,tastyExtra:0}));
  writes.push([storageKeys.prep,storage.getItem(storageKeys.prep),null]);
 }
 return {storage,storageKeys,owner,writes,deps,rows,adopted,refs};
}
function trackedStorage(initial){
 const values=new Map(initial);
 return {values,afterWrite:null,beforeWrite:null,get length(){return values.size;},
  key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,
  setItem(k,v){this.beforeWrite?.(k);values.set(k,v);this.afterWrite?.(k);},
  removeItem(k){this.beforeWrite?.(k);values.delete(k);this.afterWrite?.(k);}};
}
test('G-I01 restart at every undo write boundary preserves the seven adopted IDs, scope and exact stock time',async t=>{
 for(const deleteOne of [false,true]){
  const {storage,storageKeys,owner,writes,deps,rows,adopted,refs}=await undoFixture(deleteOne);
  const snapshots=new Map();
  storage.afterWrite=k=>{if(storage.getItem(safe.UNDO_PENDING))snapshots.set(k,new Map(storage.values));};
  await safe.commitUndo(storage,owner,writes);
  assert.equal(storage.getItem(safe.UNDO_PENDING),null);
  for(const [boundary,raw] of snapshots){
   const restarted=trackedStorage(raw);
   await safe.recoverUndo(restarted);
   const untouched=boundary===safe.UNDO_PENDING;
   for(const [key,before,after] of writes)assert.equal(restarted.getItem(key),untouched?before:after,key);
   assert.equal(restarted.getItem(safe.UNDO_PENDING),null);
   if(!untouched){
    const restored=await safe.identities(restarted,rows,deps);
    assert.deepEqual(Array.from(restored.ids),Array.from(refs.ids));
    const teams=safe.readSleep(restarted,{...owner,status:'SLEEP_CONTEXT_READY'},restored);
    assert.equal(teams.status,'SLEEP_READY');
    assert.deepEqual(JSON.parse(JSON.stringify(teams.teams[0])),[0,1,2,3,4]);
    assert.deepEqual(JSON.parse(restarted.getItem(storageKeys.plan)),JSON.parse(JSON.stringify(adopted)));
   }
  }
  assert.equal(snapshots.size,writes.length+1);
  const journal=snapshots.get(safe.UNDO_PENDING).get(safe.UNDO_PENDING);
  assert.ok(!journal.includes('ピカチュウ'));
  t.diagnostic('G-I01 temporary UTF-8 bytes ('+(deleteOne?'compound':'Box only')+'): '+Buffer.byteLength(journal));
 }
});
test('G-I01 recovery can itself restart; conflicts and both kinds of write error leave data protected',async()=>{
 const {storage,storageKeys,owner,writes}=await undoFixture(true);
 const before=new Map(storage.values);
 await assert.rejects(safe.commitUndo(storage,owner,writes,()=>false),/UNDO_SCOPE_CHANGED/);
 assert.deepEqual(storage.values,before);
 for(const failKey of [safe.UNDO_PENDING,storageKeys.ledger,storageKeys.stock]){
  storage.beforeWrite=k=>{if(k===failKey)throw Error('QUOTA');};
  await assert.rejects(safe.commitUndo(storage,owner,writes),/QUOTA/);
  assert.deepEqual(storage.values,before);
 }
 storage.beforeWrite=null;
 let interrupted;
 storage.afterWrite=k=>{if(k===storageKeys.box)interrupted=new Map(storage.values);};
 await safe.commitUndo(storage,owner,writes);
 for(const [key,external] of [[storageKeys.stock,'new-observation'],[safe.SHARED_UNDO,'{}'],
  [safe.UNDO_PENDING,'{}'],[storageKeys.plan,'{}']]){
  const conflicted=trackedStorage(interrupted);
  conflicted.setItem(key,external);
  const protectedState=new Map(conflicted.values);
  await assert.rejects(safe.recoverUndo(conflicted));
  assert.deepEqual(conflicted.values,protectedState);
 }
 const recovering=trackedStorage(interrupted);
 let interruptedAgain;
 recovering.afterWrite=k=>{if(k===storageKeys.ledger)interruptedAgain=new Map(recovering.values);};
 await safe.recoverUndo(recovering);
 const restarted=trackedStorage(interruptedAgain);
 await safe.recoverUndo(restarted);
 assert.deepEqual(restarted.values,storage.values);
});
const getCtx=()=>({
 teamModel:{roster:fake().deps.roster,skillValues:load('f1/f1-c-skill-values-v1.js')},
 status:'CONTEXT_READY',weekStart:'2026-11-16',
 eventId:'manual:2026-11-16',conditionRevision:'cond-a',
 inventoryRevision:'stock-a',autoSleep:true,
 fields:{food:'all',camp:true,field:'シアンの砂浜',source:null},
 privateBoxRows:Array.from({length:6},(_,i)=>({pokemon:'TEST_'+i,level:50})),
 player,clock:{status:'TIMELINE_READY',phase:'BEFORE',windowCount:29,totalHours:168,
  startsAt:'2026-11-16T04:00',endsAt:'2026-11-23T04:00',windows:records}
});
const names=['alpha','beta','F1','F2','F3','F4'];
function profiles(fav,probability=.06){
 return names.map((_,i)=>({
  id:'p'+i,source:'F1_B_PINNED_66_SPECIES',healerRole:i<2?'TEAM_WIDE_HEALER':null,
  skillCode:i<2?'Energy for Everyone S':null,
  selectedMainSkillLevel:i===0?6:5,helpingBonus:false,
  ratesByTeammateBonus:[{
   berryEnergyPerHelp:i===0?(fav[0]==='grass'?30:3):
    i===1?(fav[0]==='water'?30:3):1,
   ingredientCountsPerHelp:{apple:1},
   helpSeconds:3600,skillProbabilityPerEligibleHelp:probability
  }]
 }));
}
function fake(probability=.06){
 const state={checked:[],source:null,favorites:[],nights:[]};
 let active=null;
 const deps={
  master:{types:{water:'みず',fairy:'フェアリー',flying:'ひこう',
   grass:'くさ',fire:'ほのお',normal:'ノーマル'}},
  roster:{adapt:({favoriteTypes})=>{state.favorites=favoriteTypes;
   active=profiles(favoriteTypes,probability);
   return {status:'READY',profiles:active};}},
  bridge:{buildNeutralInput:(ctx,opt)=>{
   state.source=ctx.fields.source;state.nights=opt.realNightTeamIndices;
   return {status:'READY',sourceCommit:'a'.repeat(40),input:{
    autoSleep:false,eventSource:null,recipes:Array.from({length:78},
     (_,i)=>({id:'recipe'+i})),profiles:active,
    weekStart:ctx.weekStart,nightTeams:opt.realNightTeamIndices.map(t=>t.map(i=>'p'+i)),
    previousWeekSleepTeam:[]
   }};
  }},
  itemRank:{rank:(inp)=>{
   state.checked.push([inp.primaryHealerId,inp.secondaryHealerId]);
   const p=inp.primaryHealerId,secondary=inp.secondaryHealerId;
   const get=i=>active[Number(i.slice(1))];
   const energy=1000*get(p).ratesByTeammateBonus[0].berryEnergyPerHelp+
    100*get(secondary).ratesByTeammateBonus[0].berryEnergyPerHelp;
   const slots=records.map((r,i)=>({
    ...r,team:i===0?(inp.previousWeekCarryUnknown?[]:inp.previousWeekSleepTeam):r.slot==='sleep'?
    inp.nightTeams[r.day]:r.slot==='morning'?
    ['p2','p3','p4',secondary,p]:['p2','p3','p4','p5',p],
    cookedRecipeId:r.slot==='sleep'?null:'recipe1',recipeId:r.slot==='sleep'?null:'recipe1'
   }));
   host.seedForecast(slots,energy);
   return {status:'PROVISIONAL',slots,energyExpected:energy,
    weeklyEnergyCertified:false,slotCount:29};
  }},
  healerSearch:{plan:()=>{}},healerPolicy:{validate:()=>{}},
  skillValues:{skillValue:(code,level)=>({status:'BASE_VALUE_ONLY',unit:'TEAM_ENERGY_POINTS_EACH',value:level===6?18:15})},
  baseCore:{normalizeProfiles:()=>{}},weekClock:{build:()=>{}}
 };
 return {deps,state};
}
test('field favorite berry energy can beat higher-healing Pokemon when both recovery priorities saturate',()=>{
 const {deps,state}=fake(.18),c=getCtx();
 const a=auto.propose(c,{previousWeekSleepIndices:null},{...deps});
 assert.equal(a.status,'PROVISIONAL',a.reason);
 assert.equal(a.selectedPrimary,'p1','preferred water healer should beat strong healer p0');
 assert.deepEqual(Array.from(state.favorites),['water','fairy','flying']);
 assert.equal(state.source,null);
 assert.equal(a.previousWeekCarryUnknown,true);
 assert.equal(a.slots[0].team.length,0,'historical sleep never fabricated');
 assert.equal(a.slots.length,29);
 assert.equal(a.weeklyEnergyCertified,false);
 assert.equal(a.canAdopt,true);
 assert(state.checked.some(([m,s])=>m==='p0'&&s==='p1'));
 assert(state.checked.some(([m,s])=>m==='p1'&&s==='p0'));
});
test('a berry favorite change can restore the recovery-strong primary healer at equal saturated priority',()=>{
 const {deps}=fake(.18),c=getCtx();
 c.savedBerrySetup={types:['grass','fire','normal']};
 const ordinary=auto.propose(c,{},deps);
 assert.equal(ordinary.status,'PROVISIONAL',ordinary.reason);
 assert.deepEqual(Array.from(ordinary.favoriteTypes),['water','fairy','flying']);
 assert.equal(ordinary.selectedPrimary,'p1');
 const field='ワカクサ本島';
 const p=auto.propose({...c,fields:{...c.fields,field},
  player:{...c.player,bonuses:{[field]:60}}},{},deps);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 assert.equal(p.selectedPrimary,'p0');
 assert.deepEqual(Array.from(p.favoriteTypes),['grass','fire','normal']);
});
test('higher capped recovery priority wins even against preferred berry energy when recovery is insufficient',()=>{
 const {deps}=fake(),c=getCtx();
 const p=auto.propose(c,{},deps);
 assert.equal(p.status,'PROVISIONAL',p.reason);
 assert.equal(p.selectedPrimary,'p0');
});
test('unverified favorite berry combinations fail without guessing',()=>{
 const {deps}=fake(),c=getCtx();
 c.fields.field='ワカクサ本島';c.player.bonuses['ワカクサ本島']=60;
 assert.equal(auto.propose(c,{},deps).reason,'EVENT_FAVORITE_BERRIES_UNKNOWN');
});
const opaque=i=>'f4c_'+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000';
test('adoption replaces pN refs with stable opaque IDs and validates owner/revisions',()=>{
 const c=getCtx(),{deps}=fake();
 const proposal=auto.propose(c,{},deps);
 assert.equal(proposal.status,'PROVISIONAL');
 const map=new Map(Array.from({length:6},(_,i)=>[opaque(i),i]));
 const identity={status:'IDENTITIES_READY',ids:[...map.keys()],byId:map,
  digests:Array.from({length:6},(_,i)=>String(i).padStart(64,'0')),
  boxRaw:'{"version":1,"items":[]}',ledgerRevision:'{"version":1}'};
 const made=safe.createRecord(c,proposal,identity);
 assert.equal(made.status,'PLAN_READY',made.reason);
 const formal=ref=>{
  assert.match(ref,/^p(?:0|[1-9]\d*)$/);
  const id=identity.ids[Number(ref.slice(1))];
  assert.match(id,/^f4c_/);
  return id;
 };
 function checkRefs(plan){
  assert.equal(plan.primaryId,formal(proposal.selectedPrimary));
  assert.equal(plan.secondaryId,proposal.selectedSecondary===null?null:formal(proposal.selectedSecondary));
  assert.equal(plan.slots.length,proposal.slots.length);
  plan.slots.forEach((s,i)=>assert.deepEqual(Array.from(s.teamIds),
   Array.from(proposal.slots[i].team,formal)));
  const body=JSON.stringify(plan);
  assert(!body.includes('TEST_')&&!body.includes('nickname'));
  // Check the digest by value. Its base-36 digits can legitimately include p0.
  assert.equal(plan.collectionCheck,host.PokeCollection.planCheck(plan));
  const {collectionCheck,...record}=plan;
  function inspect(value){
   if(typeof value==='string')assert.doesNotMatch(value,/^p\d+$/);
   else if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){
    assert.doesNotMatch(key,/^p\d+$/);
    inspect(item);
   }
  }
  inspect(record);
 }
 assert.equal(made.plan.slots[0].teamIds.length,0);
 checkRefs(made.plan);
 // Exercise the previously failing revision and its adjacent millisecond.
 for(const revision of ['1797503520075','1797503520076']){
  const plan={...made.plan,revision};
  plan.collectionCheck=host.PokeCollection.planCheck(plan);
  checkRefs(plan);
 }
 for(const change of [
  p=>p.primaryId='p0',p=>p.secondaryId='p1',p=>p.slots[1].teamIds[0]='p2',
  p=>p.primaryId=opaque(99),p=>p.unexpected='p3',p=>p.unexpected='TEST_0',p=>p.nickname='x'
 ]){
  const plan=structuredClone(made.plan);
  change(plan);
  // A valid checksum must not mask an invalid reference.
  plan.collectionCheck=host.PokeCollection.planCheck(plan);
  assert.throws(()=>checkRefs(plan),assert.AssertionError);
 }
 const raw=new Map([
 ['pokesleep-strategy-e7-box-v1',identity.boxRaw],
 [safe.LEDGER,identity.ledgerRevision]
 ]);
 const storage={getItem:k=>raw.has(k)?raw.get(k):null,
  setItem:(k,v)=>raw.set(k,v),removeItem:k=>raw.delete(k)};
 const read=safe.adopt(storage,c,proposal,identity,'a'.repeat(40),
  Array.from({length:78},(_,i)=>({id:'recipe'+i})),c.clock);
 assert.equal(read.status,'ADOPTED',read.reason);
 assert.equal(read.slots.length,29);
 checkRefs(JSON.parse(raw.get(safe.key('plan',c.weekStart,c.eventId))));
 const altered={...c,inventoryRevision:'stock-new'};
 const stale=safe.readPlan(storage,altered,identity,'a'.repeat(40),
  Array.from({length:78},(_,i)=>({id:'recipe'+i})),c.clock);
 assert.equal(stale.status,'STALE_ADOPTED');
 assert.equal(stale.slots.length,29);
 assert.equal(stale.reason,'SAVED_PLAN_INPUTS_CHANGED');
 const changedPlayer={...c,player:{...c.player,pot:90}};
 const playerStale=safe.readPlan(storage,changedPlayer,identity,'a'.repeat(40),
  Array.from({length:78},(_,i)=>({id:'recipe'+i})),c.clock);
 assert.equal(playerStale.status,'STALE_ADOPTED');
 assert.equal(playerStale.reason,'PLAYER_OR_BERRY_SETTINGS_CHANGED');
 const changedBerry={...c,savedBerrySetup:{types:['grass','fire','normal']}};
 assert.equal(safe.readPlan(storage,changedBerry,identity,'a'.repeat(40),
  Array.from({length:78},(_,i)=>({id:'recipe'+i})),c.clock).status,'STALE_ADOPTED');
});

test('stored Sunday data cannot affect adoption or production',()=>{
 const c=getCtx(),{deps}=fake(),p=auto.propose(c,{},deps);
 const map=new Map(Array.from({length:6},(_,i)=>[opaque(i),i]));
 const identity={status:'IDENTITIES_READY',ids:[...map.keys()],byId:map,
  digests:Array.from({length:6},(_,i)=>String(i).padStart(64,'0')),
  boxRaw:'{"version":1,"items":[]}',ledgerRevision:'{"version":1}'};
 const raw=new Map([['pokesleep-strategy-e7-box-v1',identity.boxRaw],
  [safe.LEDGER,identity.ledgerRevision]]);
 const storage={getItem:k=>raw.has(k)?raw.get(k):null,setItem:(k,v)=>raw.set(k,v)};
 const recipes=Array.from({length:78},(_,i)=>({id:'recipe'+i}));
 assert.equal(safe.adopt(storage,c,p,identity,'a'.repeat(40),recipes,c.clock).status,'ADOPTED');
 assert.equal(safe.readCarry(storage,c,identity).status,'EMPTY');
 assert.equal(safe.saveCarry(storage,c,identity,[0,2,3,4,5]).status,'CARRY_SAVED');
 const confirmed=safe.readCarry(storage,c,identity);
 assert.equal(confirmed.status,'CARRY_READY');
 assert.deepEqual([...confirmed.team],[0,2,3,4,5]);
 assert.equal(JSON.parse(storage.getItem(safe.key('carry',c.weekStart,c.eventId))).previousSunday,
   '2026-11-15');
 const changed={...c,previousCarryRevision:confirmed.revision};
 assert.equal(safe.readPlan(storage,changed,identity,'a'.repeat(40),recipes,c.clock).status,
  'ADOPTED');
 const newProposal=auto.propose(changed,{previousWeekSleepIndices:confirmed.team},deps);
 assert.equal(newProposal.status,'PROVISIONAL',newProposal.reason);
 assert.equal(newProposal.previousWeekCarryUnknown,true);
 assert.deepEqual(Array.from(newProposal.slots[0].team),[]);
 const next=safe.adopt(storage,changed,newProposal,identity,'a'.repeat(40),recipes,c.clock);
 assert.equal(next.status,'ADOPTED',next.reason);
 assert.equal(next.slots[0].teamIds.length,0);
 const other={...changed,eventId:'manual:2026-11-23'};
 assert.equal(safe.readCarry(storage,other,identity).status,'EMPTY','event-owned data does not leak');
 const corruptedRaw=JSON.parse(storage.getItem(safe.key('carry',c.weekStart,c.eventId)));
 corruptedRaw.eventId='manual:other';
 storage.setItem(safe.key('carry',c.weekStart,c.eventId),JSON.stringify(corruptedRaw));
 assert.equal(safe.readCarry(storage,changed,identity).status,'BLOCKED');
});
test('real Strategy modal loads the same F1-B numerical source as Box, not placeholder values',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../app/U3_Strategy_UI_20261109_v50_E7.html'),'utf8');
 const ui=fs.readFileSync(path.resolve(__dirname,'../app/e7-f4c-integrated-v112.js'),'utf8');
 assert(html.includes('e7-box-individual-stats-v105.js'));
 assert(ui.includes('root.PokeE7BoxStats?.calculate?.(item)'));
 assert(ui.includes('eligibleIndices.has(i)'));
 assert(!ui.includes("store.readCarry(localStorage,c,refs)"),
   'lightweight UI must never read legacy Sunday registrations');
 assert(!ui.includes('previousWeekSleepIndices'),
   'every new plan treats prior-Sunday carry as unobserved');
});

test('v115 parallel real-Box identity initialization converges on one ledger and stable IDs',async()=>{
 const crypto=require('node:crypto');
 const idEngine=load('f4/f4-c-stable-box-ids-v1.js');
 const secure={subtle:crypto.webcrypto.subtle,
  randomUUID:()=>crypto.randomUUID(),
  getRandomValues:a=>crypto.randomFillSync(a)};
 const rows=Array.from({length:7},(_,i)=>({
  nickname:'private'+i,pokemon:'fixture'+i,level:50,skillLevel:3,
  ing1:'apple',ing2:'milk',ing3:'oil',mainSkill:'test',nature:'てれや',
  mint:false,lv10:'a',lv25:'b',lv50:'c',lv70:'d',lv80:'e',
  ribbon:0,shiny:false,favorite:''
 }));
 const box=JSON.stringify({version:1,items:rows});
 const values=new Map([['pokesleep-strategy-e7-box-v1',box]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,
  setItem:(k,v)=>values.set(k,v)};
 const results=await Promise.all(Array.from({length:8},()=>safe.identities(
  storage,rows,{identity:idEngine,crypto:secure})));
 for(const result of results){
  assert.equal(result.status,'IDENTITIES_READY',result.reason);
  assert.equal(result.boxRaw,box);
  assert.equal(result.ids.length,7);
  assert.equal(result.ledgerRevision,results[0].ledgerRevision);
  assert.deepEqual([...result.ids],[...results[0].ids]);
 }
 assert.equal(new Set(results[0].ids).size,7);
 assert.equal(storage.getItem(safe.LEDGER),results[0].ledgerRevision);
});

test('v118 independent audit: malformed proposals are rejected BEFORE writing event-owned plan',()=>{
 const c=getCtx(),{deps}=fake(),valid=auto.propose(c,{},deps);
 assert.equal(valid.status,'PROVISIONAL');
 const byId=new Map(Array.from({length:6},(_,i)=>[opaque(i),i]));
 const identity={status:'IDENTITIES_READY',ids:[...byId.keys()],byId,
  digests:Array.from({length:6},(_,i)=>String(i).padStart(64,'0')),
  boxRaw:'{"version":1,"items":[]}',ledgerRevision:'{"version":1}'};
 const raw=new Map([
  ['pokesleep-strategy-e7-box-v1',identity.boxRaw],
  [safe.LEDGER,identity.ledgerRevision]]);
 const storage={getItem:k=>raw.has(k)?raw.get(k):null,setItem:(k,v)=>raw.set(k,v)};
 const recipes=Array.from({length:78},(_,i)=>({id:'recipe'+i}));
 const planKey=safe.key('plan',c.weekStart,c.eventId);
 const alter=(i,fn)=>({...valid,slots:valid.slots.map((slot,n)=>
  n===i?fn({...slot,team:[...slot.team]}):slot)});
 const incorrect=[
  ['CLOCK',alter(1,s=>({...s,startsAt:'tampered'})),
   'PLAN_SHAPE_INVALID'],
  ['HEALER',alter(1,s=>({...s,team:[...s.team.slice(0,3),
     s.team[4],s.team[3]]})),'PROPOSED_SAVED_HEALER_POSITIONS_CHANGED'],
  ['RECIPE',alter(2,s=>({...s,recipeId:'recipe_not_in_catalog'})),
   'PLAN_SHAPE_INVALID'],
  ['SLEEP_RECIPE',alter(4,s=>({...s,recipeId:'recipe1'})),
   'PLAN_SHAPE_INVALID']
 ];
 for(const [label,p,expected] of incorrect){
  const got=safe.adopt(storage,c,p,identity,'a'.repeat(40),recipes,c.clock,null);
  assert.equal(got.status,'BLOCKED',label+': '+got.reason);
  assert.equal(got.reason,expected,label);
  assert.equal(storage.getItem(planKey),null,'invalid '+label+' must not persist');
 }
 assert.equal(safe.adopt(storage,c,valid,identity,'a'.repeat(40),recipes,c.clock,null).status,
  'ADOPTED');
 const committed=storage.getItem(planKey);
 const oldReview=safe.adopt(storage,c,valid,identity,'a'.repeat(40),recipes,c.clock,null);
 assert.equal(oldReview.status,'BLOCKED');
 assert.equal(oldReview.reason,'SAVED_PLAN_CHANGED_AFTER_REVIEW');
 assert.equal(storage.getItem(planKey),committed,'stale review must not overwrite');
 const currentReview=safe.adopt(storage,c,valid,identity,'a'.repeat(40),
  recipes,c.clock,committed);
 assert.equal(currentReview.status,'ADOPTED');
});
test('v118 UI passes exact reviewed plan revision and never upgrades past to observed',()=>{
 const src=fs.readFileSync(path.resolve(__dirname,'../app/e7-f4c-integrated-v112.js'),'utf8');
 assert.match(src,/draftPlanRaw=localStorage\.getItem\(store\.key\('plan',c\.weekStart,c\.eventId\)\)/);
 assert.match(src,/deps\.recipes,c\.clock,draftPlanRaw/);
 assert.doesNotMatch(src,/localStorage\.setItem\(/);
});

test('v154 when planning becomes ready the exact seven real manual nights feed the solver, not mock rows',()=>{
 const {deps,state}=fake(),c=getCtx();
 c.autoSleep=false;
 const nights=Array.from({length:7},(_,d)=>Array.from({length:5},(_,i)=>(d+i)%6));
 const result=auto.propose(c,{manualNights:nights,previousWeekSleepIndices:null},deps);
 assert.equal(result.status,'PROVISIONAL',result.reason);
 assert.deepEqual(JSON.parse(JSON.stringify(state.nights)),nights);
 for(const w of result.slots.filter(w=>w.slot==='sleep'&&w.day>=0))
  assert.deepEqual(Array.from(w.team),nights[w.day].map(i=>'p'+i));
 assert.equal(auto.propose(c,{manualNights:null},deps).reason,'SLEEP_PARTIES_NOT_CONFIGURED');
});

test('Maintenance 02 keeps planned and observed skill values in separate event and revision scopes',()=>{
 const rows=new Map();
 const storage={getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value)};
 const before=getCtx(),at='2026-11-18T14:00:00+09:00';
 const week=load('f4/f4-b-game-week-v1.js');
 const during={...before,clock:week.build(before.weekStart,at),inventorySavedAt:at};
 const pair=c=>Object.values(safe.readSkills(storage,c));
 assert.deepEqual(pair(before),[200,70]);
 assert.deepEqual(pair(during),[null,null]);
 // v170 records do not identify whether their value was planned or observed.
 assert.equal(safe.savePot(storage,during,30).status,'SAVED');
 assert.deepEqual(pair(during),[null,null]);
 assert.equal(safe.saveSkills(storage,before,{potExtra:0,tastyExtra:23}).status,'SAVED');
 assert.equal(safe.saveSkills(storage,during,{potExtra:190,tastyExtra:70}).status,'SAVED');
 assert.deepEqual(pair({...before,inventoryRevision:'new',conditionRevision:'new'}),[0,23]);
 assert.deepEqual(pair(during),[190,70]);
 assert.deepEqual(pair({...during,inventoryRevision:'new'}),[null,null]);
 assert.deepEqual(pair({...during,conditionRevision:'new'}),[null,null]);
 assert.deepEqual(pair({...before,eventId:'other'}),[200,70]);
 assert.deepEqual(pair({...during,weekStart:'2026-11-23'}),[null,null]);
 for(const v of [-1,201,1.5,NaN,'0']){
  assert.equal(safe.saveSkills(storage,during,{potExtra:v,tastyExtra:0}).status,'BLOCKED');
  assert.deepEqual(pair(during),[190,70]);
 }
 assert.equal(safe.saveSkills(storage,before,{potExtra:0,tastyExtra:0}).status,'SAVED');
 assert.deepEqual(pair(before),[0,0]);
 // The preexisting backup format serializes key/value pairs, including these scoped records.
 const restored=new Map(JSON.parse(JSON.stringify([...rows])));
 assert.deepEqual(Object.values(safe.readSkills({getItem:k=>restored.get(k)??null},before)),[0,0]);
 rows.set(safe.key('actual-skills',during.weekStart,during.eventId),'{"version":1,"tastyExtra":99}');
 assert.deepEqual(pair(during),[null,null]);
 const actualKey=safe.key('actual-skills',during.weekStart,during.eventId);
 const {weekStart,eventId,inventoryRevision,conditionRevision}=during;
 const legacy={version:1,weekStart,eventId,inventoryRevision,conditionRevision,potExtra:0,tastyExtra:35};
 rows.set(actualKey,JSON.stringify(legacy));
 assert.deepEqual(pair(during),[null,35]);
 rows.set(actualKey,JSON.stringify({...legacy,potExtra:7,tastyExtra:0}));
 assert.deepEqual(pair(during),[7,null]);
 rows.set(actualKey,JSON.stringify({...legacy,tastyExtra:0}));
 assert.deepEqual(pair(during),[null,null]);
 const anchored={...during,inventorySavedAt:at};
 assert.equal(safe.saveSkills(storage,anchored,{potExtra:0,tastyExtra:null}).status,'SAVED');
 assert.deepEqual(pair(anchored),[0,null]);
 assert.deepEqual(pair({...anchored,inventorySavedAt:'2026-11-18T14:10:00+09:00'}),[null,null]);
 assert.equal(safe.saveSkills(storage,anchored,{potExtra:null,tastyExtra:0}).status,'SAVED');
 assert.deepEqual(pair(anchored),[null,0]);
 assert.equal(safe.saveSkills(storage,anchored,{potExtra:null,tastyExtra:null}).status,'SAVED');
 assert.deepEqual(pair(anchored),[null,null]);
 const later='2026-11-18T14:10:00+09:00';
 const refreshed={...during,clock:week.build(before.weekStart,later),
  inventorySavedAt:later,inventoryRevision:'stock-b'};
 assert.equal(safe.readSkillOrigins(storage,refreshed).potExtra.value,0);
 assert.equal(safe.saveSkills(storage,refreshed,{potExtra:null,tastyExtra:20},['tastyExtra']).status,'SAVED');
 assert.deepEqual(pair(refreshed),[null,20]);
 const raw=rows.get(actualKey);
 assert.equal(safe.saveSkills(storage,refreshed,{potExtra:null,tastyExtra:20},['tastyExtra']).status,'SAVED');
 assert.equal(rows.get(actualKey),raw);
 const origins=safe.readSkillOrigins(storage,refreshed);
 assert.equal(origins.potExtra.at,at);
 assert.equal(origins.tastyExtra.at,later);
 assert.equal(safe.saveSkills(storage,during,{potExtra:null,tastyExtra:25},['tastyExtra']).reason,
  'PREP_SKILLS_OBSERVATION_NEWER');
 assert.equal(rows.get(actualKey),raw);
 assert.equal(safe.readSkillOrigins(storage,{...refreshed,conditionRevision:'new'}).tastyExtra,undefined);
 assert.equal(safe.readSkillOrigins(storage,{...refreshed,inventorySavedAt:'invalid'}).tastyExtra,undefined);
 assert.equal(safe.saveSkills(storage,refreshed,{potExtra:null,tastyExtra:20},['potExtra'],true).status,'SAVED');
 assert.equal(safe.readSkillOrigins(storage,refreshed).potExtra,undefined);
 assert.equal(safe.readSkillOrigins(storage,refreshed).tastyExtra.at,later);
 const stale={...refreshed,clock:week.build(before.weekStart,'2026-11-18T14:41:00+09:00')};
 assert.equal(safe.saveSkills(storage,stale,{potExtra:null,tastyExtra:25},['tastyExtra']).reason,
  'PREP_SKILLS_INVENTORY_REQUIRED');
 assert.equal(safe.saveSkills(storage,stale,{potExtra:null,tastyExtra:null},['tastyExtra']).status,'SAVED');
 assert.deepEqual(pair(stale),[null,null]);
 assert.equal(safe.readSkillOrigins(storage,stale).tastyExtra.at,later);
 assert.equal(safe.readPot(storage,during),30);
});

test('Stage7 stable duplicate IDs, rollback, settings-only undo and sync lifecycle',async()=>{
 const {storageKeys:{box,ledger},owner,storage,rows,deps,writes}=await undoFixture(false);
 await safe.commitUndo(storage,owner,writes);
 const original=storage.getItem(box),raw=storage.getItem(ledger);
 const start=await safe.identities(storage,rows,deps);
 assert.equal(start.exclusionKey,undefined);
 storage.beforeWrite=k=>{if(k===box)throw Error('QUOTA');};
 await assert.rejects(safe.setExcluded(storage,start,1,true,deps),/QUOTA/);
 storage.beforeWrite=null;
 assert.equal(storage.getItem(box),original);
 const on=await safe.setExcluded(storage,start,1,true,deps);
 await assert.rejects(safe.setExcluded(storage,start,2,true,deps),/BOX_CHANGED/);
 assert.equal(storage.getItem(ledger),raw);
 assert.deepEqual([...on.excludedIndices],[1]);
 assert.equal(await safe.boxBasis(on,crypto),await safe.boxBasis(start,crypto));
 const snapshots=[];
 storage.afterWrite=k=>{if(storage.getItem(safe.UNDO_PENDING))snapshots.push(new Map(storage.values));};
 await safe.commitUndo(storage,owner,[[box,on.boxRaw,original],[ledger,raw,raw]]);
 storage.afterWrite=null;
 assert.equal(snapshots.length,2);
 for(const [i,values] of snapshots.entries()){
  const restart=trackedStorage(values);
  await safe.recoverUndo(restart);
  assert.equal(restart.getItem(box),i?original:on.boxRaw);
  assert.equal(restart.getItem(ledger),raw);
 }
 let live=start;
 for(const flag of [true,false,true])live=await safe.setExcluded(storage,live,1,flag,deps);
 const items=[{...rows[1],level:55,nickname:rows[0].nickname},rows[0],rows[0]];
 await safe.replaceBox(storage,live.boxRaw,{version:1,items},[1,null,0],deps,()=>true);
 const updated=await safe.identities(storage,items,deps);
 assert.equal(updated.ids[0],start.ids[1]);
 assert.deepEqual([...updated.excludedIndices],[0]);
 for(const invalid of [null,{},false,'x',['unknown'],[start.ids[1],start.ids[1]]]){
  storage.setItem(box,JSON.stringify({version:1,items,excludedIds:invalid}));
  assert.equal((await safe.identities(storage,items,deps)).status,'BLOCKED');
  await assert.rejects(safe.replaceBox(storage,storage.getItem(box),{items:[]},[],deps,()=>true));
 }
 storage.setItem(box,updated.boxRaw);
 await safe.replaceBox(storage,updated.boxRaw,{version:1,items:[]},[],deps,()=>true);
 assert(!Object.hasOwn(JSON.parse(storage.getItem(box)),'excludedIds'));
 await safe.replaceBox(storage,storage.getItem(box),{version:1,items},[null,null,null],deps,()=>true);
 const fresh=await safe.identities(storage,items,deps);
 assert.equal(fresh.excludedIndices.size,0);
 assert(!fresh.ids.includes(start.ids[1]));
});

test('S7-I02 empty exclusions match absent settings across empty, populated and cleared Boxes',async()=>{
 const {storageKeys:{box},rows,deps}=await undoFixture(false);
 for(const fields of [{},{excludedIds:[]}]){
  for(const initial of [[],rows]){
   const storage=trackedStorage(new Map());
   const seed=items=>storage.setItem(box,JSON.stringify({version:1,items,...fields}));
   const replace=(items,indices)=>safe.replaceBox(storage,storage.getItem(box),{version:1,items},indices,deps,()=>true);
   seed(initial);
   assert.equal(safe.hasExclusions(JSON.parse(storage.getItem(box))),false);
   await replace(rows,rows.map((_,i)=>i<initial.length?i:null));
   const first=await safe.identities(storage,rows,deps);
   assert.equal(first.status,'IDENTITIES_READY');
   // Only the optional exclusions field changes. Keep the Box sync marker.
   const current=JSON.parse(storage.getItem(box));
   storage.setItem(box,JSON.stringify({...current,...fields}));
   const updated=rows.map(r=>({...r,level:r.level+1})).reverse();
   await replace(updated,rows.map((_,i)=>i).reverse());
   const next=await safe.verifyExistingIdentities(storage,updated,deps);
   assert.deepEqual([...next.ids],[...first.ids].reverse());
   assert.equal(next.excludedIndices.size,0);
   await replace([],[]);
   assert.equal(JSON.parse(storage.getItem(safe.LEDGER)).ledger.entries.length,0);
   storage.setItem(box,JSON.stringify({...JSON.parse(storage.getItem(box)),...fields}));
   await replace(rows,rows.map(()=>null));
   const readded=await safe.verifyExistingIdentities(storage,rows,deps);
   assert(readded.ids.every(id=>!first.ids.includes(id)));
   assert.equal(storage.getItem(safe.BOX_PENDING),null);
   assert(!Object.hasOwn(JSON.parse(storage.getItem(box)),'excludedIds'));
  }
 }
});

test('S7-I02/I03 invalid settings or unresolved non-empty IDs never fall back to all OFF',async()=>{
 const {storageKeys:{box},rows,deps,refs}=await undoFixture(false);
 const id=refs.ids[0];
 for(const items of [[],rows]){
  for(const excludedIds of [null,false,0,'',{},[id,id],['unknown'],[id]]){
   const raw=JSON.stringify({version:1,items,excludedIds});
   const storage=trackedStorage(new Map([[box,raw]]));
   if(!Array.isArray(excludedIds))assert.throws(()=>safe.hasExclusions({excludedIds}),/INVALID_EXCLUDED_IDS/);
   else assert(safe.hasExclusions({excludedIds}));
   await assert.rejects(safe.replaceBox(storage,raw,{version:1,items:rows},rows.map(()=>null),deps,()=>true));
   assert.deepEqual([...storage.values],[[box,raw]]);
  }
 }
 const storage=trackedStorage(new Map([[box,JSON.stringify({version:1,items:rows})]]));
 const live=await safe.identities(storage,rows,deps);
 const on=await safe.setExcluded(storage,live,0,true,deps);
 const damaged=JSON.parse(on.ledgerRevision);
 damaged.ledger.entries.reverse();
 storage.setItem(safe.LEDGER,JSON.stringify(damaged));
 const before=[...storage.values];
 assert.equal((await safe.verifyExistingIdentities(storage,rows,deps)).status,'BLOCKED');
 await assert.rejects(safe.replaceBox(storage,on.boxRaw,{version:1,items:[]},[],deps,()=>true));
 assert.deepEqual([...storage.values],before);
});

test('M15-E: JST meal expiry is read-only; midnight is not expiry; fresh stock and origins remain independent',()=>{
 const rows=new Map(),storage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)};
 const base=getCtx(),week=load('f4/f4-b-game-week-v1.js');
 const context=(at,now=at,revision='stock-a')=>({...base,inventoryRevision:revision,
  inventorySavedAt:at,clock:week.build(base.weekStart,now)});
 const pair=c=>Object.values(safe.readSkills(storage,c));
 const cases=[
  ['2026-11-18T07:30:00+09:00','2026-11-18T11:59:59+09:00','2026-11-18T12:00:00+09:00'],
  ['2026-11-18T12:00:00+09:00','2026-11-18T17:59:59+09:00','2026-11-18T18:00:00+09:00'],
  ['2026-11-18T18:00:00+09:00','2026-11-19T00:00:00+09:00','2026-11-19T07:30:00+09:00'],
  ['2026-11-19T02:00:00+09:00','2026-11-19T07:29:59+09:00','2026-11-19T07:30:00+09:00']
 ];
 for(const [at,retain,expire] of cases){
  rows.clear();
  const c=context(at),key=safe.key('actual-skills',c.weekStart,c.eventId);
  assert.equal(safe.saveSkills(storage,c,{potExtra:0,tastyExtra:20}).status,'SAVED');
  const raw=rows.get(key),same=context(at,retain),later=context(at,expire);
  assert.equal(safe.skillMealPeriod(at),safe.skillMealPeriod(retain));
  assert.notEqual(safe.skillMealPeriod(at),safe.skillMealPeriod(expire));
  assert.deepEqual(pair(same),[0,20]);
  assert.deepEqual(pair(later),[null,null]);
  assert.deepEqual(pair(context(expire,expire,'stock-b')),[null,null]);
  assert.equal(safe.readSkillOrigins(storage,later).potExtra.value,0);
  assert.equal(safe.readSkillOrigins(storage,later).tastyExtra.at,at);
  assert.equal(rows.get(key),raw,'expiry must not rewrite observations');
  assert.equal(safe.saveSkills(storage,later,{potExtra:7,tastyExtra:null},['potExtra']).reason,'PREP_SKILLS_INVENTORY_REQUIRED');
  assert.equal(rows.get(key),raw);
  const fresh=context(expire,expire,'stock-b');
  assert.equal(safe.saveSkills(storage,fresh,{potExtra:7,tastyExtra:null},['potExtra']).status,'SAVED');
  assert.deepEqual(pair(fresh),[7,null]);
  assert.equal(safe.readSkillOrigins(storage,fresh).potExtra.at,expire);
  assert.equal(safe.readSkillOrigins(storage,fresh).tastyExtra.at,at);
  assert.equal(safe.readSkillOrigins(storage,{...fresh,conditionRevision:'different'}).potExtra,undefined);
 }
 const same='2026-11-19T02:00:00+09:00';
 assert.equal(safe.skillMealPeriod(same),safe.skillMealPeriod('2026-11-18T17:00:00.000Z'));
 assert.equal(safe.skillMealPeriod('invalid'),null);
 const before={...base,clock:week.build(base.weekStart,'2026-11-15T23:50:00+09:00')};
 assert.deepEqual(pair(before),[200,70]);
 assert.equal(safe.saveSkills(storage,before,{potExtra:30,tastyExtra:20}).status,'SAVED');
 assert.deepEqual(pair({...before,clock:week.build(base.weekStart,'2026-11-16T03:59:59+09:00')}),[30,20]);
 assert.deepEqual(pair({...before,clock:week.build(base.weekStart,'2026-11-16T04:00:00+09:00')}),[null,null]);
});

test('19E3B1-I01 preserve the adopted ledger across edits, reject missing and crossed identities',async()=>{
 const {storage,storageKeys:{box,ledger,plan},deps,refs}=await undoFixture(false);
 const data=JSON.parse(storage.getItem(box)),items=data.items;
 const record=JSON.parse(storage.getItem(ledger));
 const link={collectionVersion:2,slots:[{teamIds:refs.ids.slice(0,5)}],inputBasis:{ledger:refs.ledgerBasis}};
 storage.setItem(plan,JSON.stringify(link));
 const check=()=>safe.verifyExistingIdentities(storage,items,deps);
 assert.equal((await check()).status,'IDENTITIES_READY');
 const other=await undoFixture(false);
 for(const mutation of ['missing','other','swap','digest','revision','downgrade']){
  const bad=JSON.parse(JSON.stringify(record)),rows=bad.ledger.entries;
  if(mutation==='swap')[rows[2].id,rows[5].id]=[rows[5].id,rows[2].id];
  if(mutation==='digest')rows[2].digest='a'.repeat(64);
  if(mutation==='revision')bad.syncRevision='unknown';
  if(mutation==='downgrade'){bad.version=1;delete bad.check;}
  if(mutation==='missing')storage.removeItem(ledger);
  else if(mutation==='other'){
   storage.setItem(ledger,other.storage.getItem(ledger));
   storage.setItem(box,other.storage.getItem(box));
  }else storage.setItem(ledger,JSON.stringify(bad));
  const before=[...storage.values];
  assert.equal((await check()).status,'BLOCKED',mutation);
  assert.equal((await safe.identities(storage,items,deps)).status,'BLOCKED',mutation);
  await assert.rejects(safe.replaceBox(storage,storage.getItem(box),data,items.map((_,i)=>i),deps,()=>true));
  assert.deepEqual([...storage.values],before,mutation);
  storage.setItem(box,JSON.stringify(data));
 }
 storage.setItem(ledger,JSON.stringify(record));
 assert.equal((await check()).status,'IDENTITIES_READY');
});

test('19E3B1-I01 shared undo cannot install crossed Box rows or a damaged captured ledger',async()=>{
 for(const target of ['box','ledger']){
  const {storage,storageKeys,owner,writes}=await undoFixture(false);
  const shared=JSON.parse(storage.getItem(safe.SHARED_UNDO)),data=JSON.parse(shared[target]);
  if(target==='box')data.items[1].level++;
  else{
   const rows=data.ledger.entries;
   [rows[1].id,rows[2].id]=[rows[2].id,rows[1].id];
  }
  shared[target]=JSON.stringify(data);
  writes.find(([k])=>k===storageKeys[target])[2]=shared[target];
  storage.setItem(safe.SHARED_UNDO,JSON.stringify(shared));
  const raw=[...storage.values];
  await assert.rejects(safe.commitUndo(storage,owner,writes),/UNDO_BOX_MISMATCH/);
  assert.deepEqual([...storage.values],raw);
 }
});

test('R5 owner suffix is byte-compatible across plan, zone, undo and F5',()=>{
 const mid=load('f5/f5-midweek-v119.js');
 for(const [id,encoded] of [['manual:2026-11-16','manual%3A2026-11-16'],
  ['朝 %/:','%E6%9C%9D%20%25%2F%3A'],['a%3Ab','a%253Ab'],['a:b','a%3Ab']]){
  for(const weekStart of ['2026-11-16','2026-11-23']){
   const owner={weekStart,eventId:id},suffix=weekStart+':'+encoded;
   for(const kind of ['plan','undo','mago-v1'])
    assert.equal(safe.key(kind,weekStart,id),'pokesleep-strategy-f4c-v112:'+kind+':'+suffix);
   assert.equal(safe.zoneKey(owner),safe.key('mago-v1',weekStart,id));
   assert.equal(mid.key(owner),'pokesleep-strategy-f5-v119:partial:'+suffix);
  }
 }
 assert.throws(()=>safe.key('plan','2026-11-16','\ud800'),{name:'URIError'});
 for(const eventId of ['',null,'a'.repeat(161)]){
  const db=trackedStorage([]);
  assert.equal(safe.saveSkills(db,{...getCtx(),eventId},{potExtra:1,tastyExtra:1}).status,'BLOCKED');
  assert.equal(db.length,0);
 }
});
test('R5 owner cleanup removes undo, partial, root in order and restores the exact prefix in reverse',()=>{
 const [root,part]=require('./fixtures/v158-v196-plans.json'),mid=load('f5/f5-midweek-v119.js');
 const {weekStart,eventId,revision}=part;
 const k=safe.key('plan',weekStart,eventId),l=mid.key(part),u=safe.key('undo',weekStart,eventId);
 const initial=[[k,JSON.stringify(root)],[l,JSON.stringify(part)],[u,JSON.stringify({version:1,weekStart,eventId,revision})]];
 const db=trackedStorage(initial),order=[];
 db.beforeWrite=key=>{order.push(key);if(key===k)throw Error('quota')};
 assert.throws(()=>safe.resetOldPlans(db),/quota/);
 assert.deepEqual(order,[u,l,k,l,u]);
 assert.deepEqual(db.values,new Map(initial));
});

test('R5 skill limits agree with UI, null only for observations and invalid writes never start',()=>{
 const ui=fs.readFileSync(path.resolve(__dirname,'../app/e7-f4c-integrated-v112.js'),'utf8');
 const before=getCtx(),at='2026-11-18T14:00:00+09:00';
 const during={...before,clock:host.PokeF4BGameWeek.build(before.weekStart,at),inventorySavedAt:at};
 for(const [key,max] of [['potExtra',200],['tastyExtra',70]]){
  assert.match(ui,new RegExp("\\['"+key+"','[^']+',"+max+","));
  for(const c of [before,during])for(const v of [0,max,max+1,-1,1.5,null]){
   const db=trackedStorage([]),writes=[];
   db.beforeWrite=k=>writes.push(k);
   const input={potExtra:0,tastyExtra:0,[key]:v};
   const ok=v===0||v===max||c===during&&v===null;
   assert.equal(safe.saveSkills(db,c,input).status,ok?'SAVED':'BLOCKED',key+' '+v);
   if(!ok){assert.deepEqual(writes,[]);continue}
   const restored=trackedStorage(JSON.parse(JSON.stringify([...db.values])));
   assert.deepEqual({...safe.readSkills(restored,c)},input);
  }
 }
});

test('R5 F4 bridge output gates recipe count and source before ranking, independent of food count',()=>{
 for(const [foods,count,source] of [[19,78],[20,81],[19,81],[20,78],[20,77],[20,82],[20,81,'unexpected']]){
  const {deps,state}=fake(.18),c=getCtx(),bridge=deps.bridge.buildNeutralInput;
  deps.bridge.buildNeutralInput=(...args)=>{
   const ready=bridge(...args);
   ready.input.recipes=Array.from({length:count},(_,i)=>({id:'recipe'+i}));
   ready.input.initialInventory=Object.fromEntries(Array.from({length:foods},(_,i)=>['food'+i,0]));
   ready.input.eventSource=source??null;
   return ready;
  };
  const result=auto.propose(c,{previousWeekSleepIndices:null},deps);
  const accepted=!source&&(count===78||count===81);
  assert.equal(state.checked.length>0,accepted);
  assert.equal(result.reason??result.status,accepted?'PROVISIONAL':'RECIPE_OR_EVENT_SOURCE_INVALID');
 }
});
