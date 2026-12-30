'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../app');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const script=read('e7-event-delete-v71.js');
function engine(){
 const win={};
 vm.runInNewContext(script,{window:win,Date,JSON,encodeURIComponent});
 return win.PokeE7EventDeletion;
}
function storage(initial={}){
 const m=new Map(Object.entries(initial));
 return {m,get length(){return m.size;},key(i){return [...m.keys()][i]||null;},
  getItem(k){return m.has(k)?m.get(k):null;},
  setItem(k,v){m.set(k,String(v));},
  removeItem(k){m.delete(k);}};
}
const WEEK='2026-11-09',PREFIX='pokesleep-strategy-u3-e3-v1:',
  SELECTED=PREFIX+'selected';
function record(eventId,week=WEEK){
 const source=eventId.startsWith('manual:')?null:{id:eventId,name:'公式イベント'};
 const suffix=week+':'+encodeURIComponent(eventId)+':';
 const condition={version:1,weekStart:week,eventId,
  confirmed:{weekStart:week,eventId,status:'CONFIRMED',
   fields:{field:'シアンの砂浜',food:'all',camp:true,source},
   revision:'r1',savedAt:'2026-11-11T00:00:00Z',missingFields:[]}};
 const plan={version:1,weekStart:week,eventInfo:{start:week,source}};
 return {[PREFIX+suffix+'conditions']:JSON.stringify(condition),
  [PREFIX+suffix+'plan']:JSON.stringify(plan),
  ['pokesleep-strategy-u2-e6-prep-v1:'+week+':'+encodeURIComponent(eventId)]:
   JSON.stringify({version:1,weekStart:week,eventId,prep:{count:3,categories:['curry','salad','dessert']}})};
}
function values(store){return Object.fromEntries(store.m);}
test('E7 v78: snapshots are read-only, only selected manual event is removed',()=>{
 const e=engine(),manual={id:'manual:'+WEEK,weekStart:WEEK},official='saved-event';
 const future='2026-11-16';
 const initial={...record(manual.id),...record(official),...record('later',future),
  [SELECTED]:JSON.stringify(manual),
  ['pokesleep-strategy-u2-e2-v1:'+WEEK+':timeline']:
   JSON.stringify({version:1,weekStart:WEEK,eventId:official,currentInventory:{values:{}}}),
  ['other-project:unrelated']:'untouched'};
 const s=storage(initial);
 const snapshot=e.snapshot(s,manual,{requireSelected:true});
 assert.deepEqual(values(s),initial,'opening a confirmation cannot mutate data');
 const result=e.remove(s,snapshot);
 assert.equal(result.selected,true);
 assert.equal(result.deletedKeys.length,4,'conditions, plan, prep, pointer only');
 for(const key of result.deletedKeys)assert.equal(s.getItem(key),null,key);
 for(const key of Object.keys(initial).filter(k=>!result.deletedKeys.includes(k)))
  assert.equal(s.getItem(key),initial[key],key);
});
test('E7 v78: only the target-owned week inventory may be removed',()=>{
 const e=engine(),id='official:2026/11',selection={id,weekStart:WEEK};
 const stockKey='pokesleep-strategy-u2-e2-v1:'+WEEK+':timeline';
 const s=storage({...record(id),...record('manual:'+WEEK),
  [SELECTED]:JSON.stringify(selection),
  [stockKey]:JSON.stringify({weekStart:WEEK,eventId:id})});
 const result=e.remove(s,e.snapshot(s,selection,{requireSelected:true}));
 assert(result.deletedKeys.includes(stockKey));
 assert(s.getItem(PREFIX+WEEK+':'+encodeURIComponent('manual:'+WEEK)+':conditions'));
});
test('E7 v78: stale snapshot or changed selection fails closed without deletion',()=>{
 const e=engine(),selection={id:'manual:'+WEEK,weekStart:WEEK};
 const s=storage({...record(selection.id),[SELECTED]:JSON.stringify(selection)});
 const previous=e.snapshot(s,selection,{requireSelected:true});
 s.setItem(PREFIX+WEEK+':'+encodeURIComponent(selection.id)+':plan',
  JSON.stringify({version:1,weekStart:WEEK,eventInfo:{start:WEEK},changed:true}));
 const changed=values(s);
 assert.throws(()=>e.remove(s,previous),/変更/);
 assert.deepEqual(values(s),changed);
 const next=e.snapshot(s,selection,{requireSelected:true});
 s.setItem(SELECTED,JSON.stringify({id:'different',weekStart:WEEK}));
 const foreign=values(s);
 assert.throws(()=>e.remove(s,next),/選択中のイベントが変更/);
 assert.deepEqual(values(s),foreign);
});
test('E7 v78: mixed or corrupt owner keys never cause a cross-event deletion',()=>{
 const e=engine(),selection={id:'manual:'+WEEK,weekStart:WEEK},
  prepKey='pokesleep-strategy-u2-e6-prep-v1:'+WEEK+':'+encodeURIComponent(selection.id);
 const s=storage({...record(selection.id),[SELECTED]:JSON.stringify(selection)});
 s.setItem(prepKey,JSON.stringify({eventId:'other',weekStart:WEEK}));
 assert.throws(()=>e.snapshot(s,selection,{requireSelected:true}),/所有イベント/);
 assert.equal(s.m.size,4);
 s.setItem(prepKey,'{bad-json');
 assert.throws(()=>e.snapshot(s,selection,{requireSelected:true}),/壊れています/);
 assert.equal(s.m.size,4);
});
test('E7 v78: a failed storage write rolls back all removed records',()=>{
 const e=engine(),selection={id:'manual:'+WEEK,weekStart:WEEK};
 const s=storage({...record(selection.id),[SELECTED]:JSON.stringify(selection)});
 const start=values(s),before=e.snapshot(s,selection,{requireSelected:true});
 const original=s.removeItem.bind(s);
 let failed=false;
 s.removeItem=(key)=>{
  if(key===SELECTED&&!failed){failed=true;throw Error('quota');}
  original(key);
 };
 assert.throws(()=>e.remove(s,before),/元の保存内容を復元/);
 assert.deepEqual(values(s),start);
});
test('E7 v78: rollback does not materialize an originally absent prep key',()=>{
 const e=engine(),selection={id:'manual:'+WEEK,weekStart:WEEK};
 const initial={...record(selection.id),[SELECTED]:JSON.stringify(selection)};
 const prep='pokesleep-strategy-u2-e6-prep-v1:'+WEEK+':'+encodeURIComponent(selection.id);
 delete initial[prep];
 const s=storage(initial),before=e.snapshot(s,selection,{requireSelected:true});
 const original=s.removeItem.bind(s);let failed=false;
 s.removeItem=(key)=>{
  if(key===SELECTED&&!failed){failed=true;throw Error('quota');}
  original(key);
 };
 assert.throws(()=>e.remove(s,before),/元の保存内容を復元/);
 assert.deepEqual(values(s),initial);
 assert.equal(s.getItem(prep),null);
});
test('F4-C v114: confirmed previous-Sunday roster is deleted only with its exact event',()=>{
 const e=engine(),a={id:'manual:'+WEEK,weekStart:WEEK},b='other-event';
 const base='pokesleep-strategy-f4c-v112:carry:'+WEEK+':';
 const carry=id=>JSON.stringify({version:1,eventId:id,weekStart:WEEK,
  source:'USER_CONFIRMED_PREVIOUS_SUNDAY',teamIds:[],revision:'confirmed'});
 const ka=base+encodeURIComponent(a.id),kb=base+encodeURIComponent(b);
 const s=storage({...record(a.id),...record(b),[SELECTED]:JSON.stringify(a),
  [ka]:carry(a.id),[kb]:carry(b)});
 const before=e.snapshot(s,a,{requireSelected:true});
 assert(before.keys.includes(ka));
 assert(!before.keys.includes(kb));
 e.remove(s,before);
 assert.equal(s.getItem(ka),null);
 assert.equal(s.getItem(kb),carry(b));
 assert(s.getItem(PREFIX+WEEK+':'+encodeURIComponent(b)+':plan'));
 const foreign=storage({...record(a.id),[SELECTED]:JSON.stringify(a),
  [ka]:carry(b)});
 assert.throws(()=>e.snapshot(foreign,a,{requireSelected:true}),/所有者/);
});

test('E7 v78: UI, shell, service worker and legacy paths use scoped deletion',()=>{
 const u3=read('U3_Strategy_UI_20261109_v50_E7.html');
 const u2=read('U2_Prep_Local_Ingredients_20261109_v50_E7.html');
 const parent=read('../index.html'),sw=read('../e7-sw-v50.js');
 assert.match(u3,/id="e7-event-delete"/);
 // Save and Delete must share exactly one row, never separate rows or simultaneous display.
 assert.equal((u3.match(/id="event-save"/g)||[]).length,1);
 assert.equal((u3.match(/id="e7-event-delete"/g)||[]).length,1);
 assert.match(u3,/id="e7-event-action-row" hidden><button[^>]+id="event-save" hidden>保存<\/button><button[^>]+id="e7-event-delete"[^>]*>削除<\/button><\/div>/);
 assert.match(u3,/\.e7-event-action-row\{display:flex;flex-direction:row;justify-content:flex-end;align-items:center;min-height:44px;/);
 assert.match(u3,/#e7-event-delete\{height:32px;min-height:32px;/);
 assert.match(u3,/#e7-event-action-row'\)\.hidden=!\(canDelete\|\|canSave\)/);
 assert.match(u3,/#event-save'\)\.hidden=!canSave/);
 assert.match(u3,/#e7-event-delete'\)\.hidden=!canDelete/);
 assert.match(u3,/const canSave=!canDelete&&\(\!\!e3Selected\|\|e7HasDraftInput\(\)\)/);
 assert.match(u3,/function e7CanDeleteCurrentEvent\(\)/);
 assert.match(u3,/if\(eventBlockers\(\)\.includes\('イベント条件の保存'\)\)return false/);
 assert.match(u3,/if\(!e3Conditions\(\)\)return false/);
 assert.match(u3,/function e7RefreshEventActions\(\)/);
 assert.match(u3,/#event-details'\)\.addEventListener\('input'/);
 assert.match(u3,/e7RefreshEventActions\(\);/);
 assert.match(u3,/if\(!e7CanDeleteCurrentEvent\(\)\)/);
 assert.match(u3,/if\(!e7CanDeleteCurrentEvent\(\)\|\|e3Selected\?\.weekStart/);
 assert.match(u3,/PokeE7EventDeletion\.snapshot\(localStorage,selected,\{requireSelected:true\}\)/);
 assert.match(u3,/action:'event-deleted'/);
 assert.match(parent,/event\.data\.action==='event-deleted'/);
 assert.doesNotMatch(parent,/resetDev|dev-reset/);
 assert.match(u3,/PokeE7EventDeletion\.remove\(localStorage,before\)/);
 assert.match(u3,/window\.__pokesleepE7ResetRevoked=true/);
 assert.doesNotMatch(u2,/PokeE7EventDeletion\.remove\(localStorage,before\)/);
 assert.match(u3,/旧形式の週一括初期化リンクは無効/);
 assert.match(u2,/旧形式の週一括初期化リンクは無効/);
 for(const f of [u2,u3,parent])assert.match(f,/e7-event-delete-v71\.js/);
 assert.match(sw,/'e7-event-delete-v71\.js'/);
 assert.match(sw,/const CACHE='pokesleep-strategy-root-v[0-9]+'/ );
 assert.match(parent,/<title>ポケスリ作戦室<\/title>/);
 for(const file of [u2,u3,parent]){
  for(const match of file.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g))
   assert.doesNotThrow(()=>new vm.Script(match[1]),'inline syntax error');
 }
});

test('E7 v78 Chromium: delete event without deleting another event in the same week',
 {timeout:180000},()=>{
 require('node:child_process').execFileSync('python3',
 [path.resolve(__dirname,'preview_browser_e7_v71.py')],
 {cwd:path.resolve(__dirname,'..'),stdio:'pipe',timeout:175000});
});

const skills=vm.runInNewContext(read('../f4/f4-c-real-storage-v112.js')+'\nPokeF4CRealStoreV112');
const weekStart='2026-11-16',eventId='manual:'+weekStart,owner={weekStart,eventId};
const selection={weekStart,id:eventId},actual=skills.key('actual-skills',weekStart,eventId);
const inventorySavedAt=weekStart+'T06:00:00+09:00';
const revisions={conditionRevision:'f4b-conditions',inventoryRevision:'e2:'+inventorySavedAt};
const timeline='pokesleep-strategy-u2-e2-v1:'+weekStart+':'+encodeURIComponent(eventId)+':timeline';
const actualContext={...owner,...revisions,status:'CONTEXT_READY',inventorySavedAt,
  clock:{phase:'DURING',asOf:weekStart+'T06:05:00+09:00',
   windows:[{startsAt:weekStart+'T04:00:00+09:00',endsAt:weekStart+'T07:30:00+09:00'}]}};
function actualBase(){
 return storage({...record(eventId,weekStart),...record('other',weekStart),...record('past'),
  [SELECTED]:JSON.stringify(selection),
  [timeline]:JSON.stringify({...owner,version:2,currentInventory:{
   savedAt:inventorySavedAt,revision:revisions.inventoryRevision,values:{とくせんリンゴ:60}}}),
  [skills.LEDGER]:'untouched'});
}
function actualStore(){
 const s=actualBase();
 assert.equal(skills.saveSkills(s,actualContext,{potExtra:17,tastyExtra:null},['potExtra']).status,'SAVED');
 assert.equal(JSON.parse(s.getItem(actual)).origins.potExtra.value,17);
 return s;
}
test('M29: saveSkills output participates in exact event deletion without conversion',()=>{
 const e=engine(),s=actualStore(),before=values(s);
 const snapshot=e.snapshot(s,selection,{requireSelected:true});
 assert.deepEqual(values(s),before);
 e.remove(s,snapshot);
 assert.deepEqual(values(s),{...record('other',weekStart),...record('past'),[skills.LEDGER]:'untouched'});
});
test('M29: historical actual skills, automatic observations and empty origins remain deletable',()=>{
 const e=engine(),legacy={...owner,...revisions,potExtra:0,tastyExtra:70};
 const current={...owner,version:3,conditionRevision:'older'};
 const r={at:inventorySavedAt,inventoryRevision:'old',value:0,auto:true};
 for(const data of [{...legacy,version:1},{...legacy,version:2,inventorySavedAt,potExtra:null},
  {...legacy,version:2,inventorySavedAt:null,tastyExtra:null},
  {...current,origins:{}},{...current,origins:{tastyExtra:r}},
  {...current,origins:{potExtra:{...r,legacy:true,value:200},tastyExtra:{...r,at:'2026-11-18T05:00:00Z'}}}]){
  const s=actualStore();
  s.setItem(actual,JSON.stringify(data));
  e.remove(s,e.snapshot(s,selection));
  assert.equal(s.getItem(actual),null);
 }
});
test('M29: invalid actual skills fail closed with a specific message',()=>{
 const e=engine(),s=actualStore(),data=JSON.parse(s.getItem(actual)),r=data.origins.potExtra;
 const invalid=[
  {...data,eventId:'other'},{...data,weekStart:WEEK},
  {...data,version:4},{...data,origins:undefined},{...data,origins:[]},
  {...owner,...revisions,version:1,potExtra:1},
  {...owner,...revisions,version:2,inventorySavedAt,potExtra:null,tastyExtra:71},
  ...[{value:-1},{value:201},{value:'17'},{auto:1},{at:'invalid'},{at:'2026-11-17T06:00'},{at:'2026-11-23T04:00:00+09:00'},
   {inventoryRevision:null}].map(change=>({...data,origins:{potExtra:{...r,...change}}}))
 ];
 for(const raw of ['{','null','[]',...invalid.map(v=>JSON.stringify(v))]){
  s.setItem(actual,raw);
  const before=values(s);
  assert.throws(()=>e.snapshot(s,selection),/準備スキルの実績データ.*削除を中止/);
  assert.deepEqual(values(s),before);
 }
});
test('M29: reject actual skill changes during confirmation and restore raw bytes after failure',()=>{
 const e=engine();
 for(const change of ['add','remove','edit']){
  const s=actualStore(),raw=s.getItem(actual);
  if(change==='add')s.removeItem(actual);
  const snap=e.snapshot(s,selection);
  if(change==='remove')s.removeItem(actual);
  else s.setItem(actual,change==='add'?raw:raw.replace('"value":17','"value":18'));
  const changed=values(s);
  assert.throws(()=>e.remove(s,snap),/変更/);
  assert.deepEqual(values(s),changed);
 }
 const s=actualStore(),before=values(s),remove=s.removeItem;
 s.removeItem=k=>{
  if(k===timeline)throw Error('inventory removal failed');
  remove(k);
 };
 assert.throws(()=>e.remove(s,e.snapshot(s,selection)),/元の保存内容を復元/);
 assert.deepEqual(values(s),before);
});

// One raw record per row: current manual input and ownership-safe deletion
// intentionally have different acceptance rules. Only the writer row calls saveSkills.
test('actual-skills contract: manual read, retained origins and deletion on the same bytes',()=>{
 const deletion=engine();
 const v1={...owner,...revisions,version:1,potExtra:0,tastyExtra:35};
 const v2={...v1,version:2,inventorySavedAt};
 const earlier=weekStart+'T05:50:00+09:00';
 const past={value:0,at:earlier,inventoryRevision:'previous',auto:false};
 const v3={...owner,version:3,conditionRevision:revisions.conditionRevision,origins:{potExtra:past}};
 const manual={value:17,at:inventorySavedAt,inventoryRevision:revisions.inventoryRevision,auto:false};
 const mixed={potExtra:{...manual,value:0,legacy:true},tastyExtra:{...manual,value:35,auto:true}};
 const cases=[
  // label, stored record (null = untouched writer output), manual pair, origins, deletable
  ['v1 initial zero',v1,[null,35],{},true],
  ['v2 explicit zero',v2,[0,35],{},true],
  ['v2 blank',{...v2,tastyExtra:null},[0,null],{},true],
  ['v2 stale time',{...v2,inventorySavedAt:earlier},[null,null],{},true],
  ['v2 stale revision',{...v2,inventoryRevision:'previous'},[null,null],{},true],
  ['current writer',null,[17,null],{potExtra:manual},true],
  ['v3 past observation',v3,[null,null],{potExtra:past},true],
  ['v3 legacy zero and automatic',{...v3,origins:mixed},[0,null],mixed,true],
  ['v3 previous conditions',{...v3,origins:{potExtra:manual},conditionRevision:'previous'},[null,null],{},true],
  ['unsupported version',{...v3,version:4},[null,null],{},false],
  ['wrong event',{...v2,eventId:'other'},[null,null],{},false]
 ];
 for(const [label,input,pair,origins,deletable] of cases){
  const s=input===null?actualStore():actualBase();
  if(input!==null)s.setItem(actual,JSON.stringify(input));
  const before=values(s);
  const {potExtra,tastyExtra}=skills.readSkills(s,actualContext);
  assert.deepEqual([potExtra,tastyExtra],pair,label+' readSkills');
  assert.deepEqual(structuredClone(skills.readSkillOrigins(s,actualContext)),origins,label+' origins');
  assert.deepEqual(values(s),before,label+' read changed storage');
  const snapshot=()=>deletion.snapshot(s,selection,{requireSelected:true});
  if(!deletable){
   assert.throws(snapshot,/準備スキルの実績データ/,label);
   assert.deepEqual(values(s),before,label+' rejected deletion');
   continue;
  }
  let target;
  assert.doesNotThrow(()=>{target=snapshot();},label+' snapshot');
  assert.deepEqual(values(s),before,label+' snapshot changed storage');
  assert.doesNotThrow(()=>deletion.remove(s,target),label+' remove');
  assert.deepEqual(values(s),{...record('other',weekStart),...record('past'),
   [skills.LEDGER]:'untouched'},label+' remaining storage');
 }
});

test('R5 deletion protects out-of-range actual skills and accepts v2 auto only',()=>{
 const e=engine(),id='朝 %/:',owner={weekStart:WEEK,id};
 const suffix=WEEK+':%E6%9C%9D%20%25%2F%3A',k='pokesleep-strategy-f4c-v112:actual-skills:'+suffix;
 const part='pokesleep-strategy-f5-v119:partial:'+suffix;
 for(const [key,max] of [['potExtra',200],['tastyExtra',70]])
  for(const version of [1,2])for(const v of [0,max,max+1,-1,1.5,null]){
   const raw={weekStart:WEEK,eventId:id,version,conditionRevision:'c',inventoryRevision:'i',
    inventorySavedAt:null,potExtra:0,tastyExtra:0,[key]:v};
   const s=storage({...record(id),[k]:JSON.stringify(raw),
    [part]:JSON.stringify({weekStart:WEEK,eventId:id,kind:'F5_PARTIAL_PLAN_V119'})});
   const before=values(s);
   if(v===0||v===max||version===2&&v===null){
    const targets=e.snapshot(s,owner).keys;
    assert(targets.includes(k)&&targets.includes(part));
   }else assert.throws(()=>e.snapshot(s,owner),/実績データ/);
   assert.deepEqual(values(s),before);
  }
});
