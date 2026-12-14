/* F3 v88: event-scoped, read-only goals for the existing U2 prep card.
 * The only writers remain the existing category Save and inventory Save controls.
 * A goal calculation is never mistaken for a confirmed event-week plan.
 */
(function(){
'use strict';
const q=s=>document.querySelector(s);
const Opt=window.PokeF3StockpileV120,Prefs=window.PokeF3PrepPrefsV120,Scope=window.PokeE7InventoryScope,E1=window.PokeE7E1;
const goalCells=[...document.querySelectorAll('#goal-panel .goal-grid .food')];
const stockCells=[...document.querySelectorAll('#inventory-panel .actual-grid .food')];
const total=q('#goal-panel .row.total strong');
const goalCard=q('#goal-panel>.card:first-child');
if(!Opt||!Prefs||!Scope||!E1||!Array.isArray(window.PokeRecipes)||
 goalCells.length!==20||stockCells.length!==20||!total||!goalCard)return;
const status=document.createElement('p');status.id='f3-prep-status';
status.className='f3-status';status.setAttribute('role','status');
goalCard.append(status);
const productionDetails=document.createElement('details');
productionDetails.id='f3-b-production';
const productionSummary=document.createElement('summary');
productionSummary.textContent='食材別のおすすめポケモン';
const productionBody=document.createElement('div');
productionBody.id='f3-b-production-content';
productionDetails.append(productionSummary,productionBody);goalCard.append(productionDetails);
let sourcePromise=null,renderToken=0,lastRequestedToken=0,currentScenario=null;
// F4 preflight audit: the optional F3-B reference is deliberately lazy.
// Loading an unexpanded secondary section must not parse a private box or
// fetch the pinned source catalog on every preparation-tab navigation.
function requestOpenScenario(){
 if(!productionDetails.open||!currentScenario)return;
 const {ctx,base,token}=currentScenario;
 if(lastRequestedToken===token)return;
 lastRequestedToken=token;
 void refreshProduction(ctx,base,token);
}
productionDetails.addEventListener('toggle',requestOpenScenario);
function sourceModels(){
 if(!sourcePromise)sourcePromise=Promise.all(
  ['../f1/f1-b-target-source-v1.json','../f1/f1-b-help-traits-v1.json']
   .map(async u=>{const res=await fetch(u,{cache:'no-store'});
    if(!res.ok)throw Error('SOURCE_UNAVAILABLE');return res.json();}))
  .then(([snapshot,traits])=>({snapshot,traits,
   legal:window.PokeF1LegalBuild,rates:window.PokeF1BaseRates}))
  .catch(e=>{sourcePromise=null;throw e;});
 return sourcePromise;
}
function showRecommendations(source,items){
 productionBody.replaceChildren();
 if(source.status!=='PROVISIONAL'){
  productionBody.textContent=source.message;
  return;
 }
 for(const cell of stockCells){
  const indices=source.byIngredient[cell.dataset.item];
  if(!indices||!cell.classList.contains('needed'))continue;
  const row=document.createElement('div');row.className='ingredient-picks';
  row.dataset.ingredient=cell.dataset.item;
  const name=cell.querySelector('.name').textContent.trim();
  const icon=document.createElement('img');icon.src=cell.querySelector('.pic').src;
  icon.alt=name;icon.title=name;
  const choices=document.createElement('span');
  choices.textContent=indices.map(i=>{
   const item=items[i];
   return (item.nickname||item.pokemon)+' Lv.'+item.level;
  }).join(' ／ ')||'該当する個体なし';
  row.append(icon,choices);productionBody.append(row);
 }
}
async function refreshProduction(ctx,base,token){
 const bridge=window.PokeF3ProductionScenario;
 if(!bridge){productionDetails.hidden=true;return;}
 let box,boxRevision,excludedIndices,verifiedLedger;
 try{
  const raw=localStorage.getItem('pokesleep-strategy-e7-box-v1');
  boxRevision=raw;
  if(!raw){productionBody.textContent='ボックスにポケモンを登録してください。';return;}
  box=JSON.parse(raw);
  if(box?.version!==1||!Array.isArray(box.items))throw Error('BOX_SCHEMA');
  if(window.PokeF4CRealStoreV112.hasExclusions(box)){
   productionBody.textContent='ボックスを照合中…';
   const refs=await window.PokeF4CRealStoreV112.verifyExistingIdentities(localStorage,box.items,{
    identity:window.PokeF4CStableBoxIDs,crypto:window.crypto});
   if(token!==renderToken)return;
   if(refs.status!=='IDENTITIES_READY'||refs.boxRaw!==raw){
    productionBody.textContent='ボックスの個体IDと提案対象外の設定を照合できません。';return;
   }
   excludedIndices=refs.excludedIndices;
   verifiedLedger=refs.ledgerRevision;
  }
  if(!box.items.length){productionBody.textContent='ボックスにポケモンを登録してください。';return;}
 }catch(_){
  if(token!==renderToken)return;
  productionDetails.hidden=false;productionBody.textContent='ボックス情報と提案対象外の設定を確認してください。';return;
 }
 productionDetails.hidden=false;productionBody.textContent='候補を計算中…';
 try{
  const deps=await sourceModels();
  if(token!==renderToken)return;
  if(localStorage.getItem('pokesleep-strategy-e7-box-v1')!==boxRevision||
   verifiedLedger!==undefined&&localStorage.getItem(window.PokeF4CRealStoreV112.LEDGER)!==verifiedLedger){
   lastRequestedToken=0;
   productionBody.textContent='ボックスが変更されました。候補を開き直してください。';return;
  }
  let result;
  if(ctx.event.ex||ctx.event.official){
   const lite=window.PokeM1LiteEnergyV128,master=window.PokeMaster,event=ctx.event;
   const roster=window.PokeF4F1RosterAdapter.adapt({items:box.items,camp:ctx.camp,
    fieldBonus:0,favoriteTypes:event.favoriteTypes,forIngredientRecommendations:true},{...deps,master});
   const adjusted=roster.status==='READY'?
    lite.withEvent(window.PokeF4F1RosterAdapter.automatic(roster.profiles,excludedIndices),
     event,window.PokeF1SkillValues):roster;
   if(adjusted.status!=='ROSTER_READY'){
    productionBody.textContent='イベント条件で食材生産候補を照合できません。';return;
   }
   const byIngredient={};
   for(const [food,needed] of Object.entries(base.demand)){
    if(!needed)continue;
    byIngredient[food]=adjusted.profiles.map(p=>{
     const rate=p.ratesByTeammateBonus[0];
     return {index:Number(p.id.slice(1)),yield:(rate.ingredientCountsPerHelp[food]||0)/rate.helpSeconds};
    }).filter(p=>p.yield>0).sort((a,b)=>b.yield-a.yield||a.index-b.index)
     .slice(0,3).map(p=>p.index);
   }
   result={status:'PROVISIONAL',byIngredient};
  }else result=bridge.recommend({items:box.items,excludedIndices,camp:ctx.camp,
   targetIngredients:base.demand},deps);
  if(token!==renderToken)return;
  showRecommendations(result,box.items);
 }catch(_){
  if(token===renderToken){
   lastRequestedToken=0;
   productionBody.textContent='計算原典を読み込めません。オフラインの場合は保存済みの準備目標を利用してください。';
  }
 }
}
const codes=new Map(stockCells.map(cell=>[
 cell.querySelector('.name')?.textContent?.trim(),cell.dataset.item]));
function resolveSelection(){
 const url=new URLSearchParams(location.search),fromUrl=url.get('eventStart'),eventId=url.get('eventId');
 let selected=null;
 try{selected=JSON.parse(localStorage.getItem('pokesleep-strategy-u3-e3-v1:selected')||'null');}
 catch(e){}
 const week=fromUrl||selected?.weekStart;
 const id=eventId||(selected?.weekStart===week?selected.id:null);
 if(!Scope.validWeek(week)||!Scope.validEventId(id))
  throw Error('作戦タブでイベントを選択してください。');
 return {week,id};
}
function readContext(){
 const {week,id}=resolveSelection(),suffix=week+':'+encodeURIComponent(id);
 const draft=Prefs.preview?.();
 const raw=localStorage.getItem('pokesleep-strategy-u2-e6-prep-v1:'+suffix);
 if(!raw&&!draft)throw Error('備蓄する料理カテゴリを選んで保存してください。');
 const own=raw?JSON.parse(raw):null;
 if(raw&&(own?.version!==1||own.weekStart!==week||own.eventId!==id||
  !own.prep||own.prep.count!==own.prep.categories?.length||
  ![1,2,3].includes(own.prep.count)))throw Error('備蓄カテゴリの保存内容を確認してください。');
 const chosenCategories=draft?.input.categories||own?.prep.categories||[];
 if(!chosenCategories.length)throw Error('備蓄する料理カテゴリを選択してください。');
 const ledgerRaw=localStorage.getItem('pokesleep-strategy-u3-e3-v1:'+suffix+':conditions');
 if(!ledgerRaw)throw Error('作戦タブでイベント条件を保存してください。');
 const ledger=E1.validateConditionLedger(JSON.parse(ledgerRaw));
 if(ledger.weekStart!==week||ledger.eventId!==id||
  !['CONFIRMED','MISSING'].includes(ledger.confirmed?.status))
  throw Error('イベント条件を保存してください。');
 const fields=ledger.confirmed.fields;
 if(!['','curry','salad','dessert','all'].includes(fields.food)||
  typeof fields.camp!=='boolean')
  throw Error('イベントの料理・チケット条件を確認してください。');
 // The three F3 categories may be prepared before the weekly cooking type
 // is confirmed. A later single-category event does not cancel this hedge.
 // F4/F5 project only the eligible category; F3 retains all saved targets.
 const playerRaw=localStorage.getItem('pokesleep-strategy-e7-player-v1');
 const player=playerRaw?JSON.parse(playerRaw):null;
 if(player&&player.version!==1)throw Error('プレイヤー情報を確認してください。');
 const lite=window.PokeM1LiteEnergyV128;
 const verified=window.PokeF3M3EventV131?.resolveSaved({
  weekStart:week,eventId:id,fields,missingFields:ledger.confirmed.missingFields,potCapacity:player?.pot,
  planRaw:localStorage.getItem('pokesleep-strategy-u3-e3-v1:'+suffix+':plan')},lite,window.PokeMaster);
 if(!['EVENT_READY','PREP_PENDING'].includes(verified?.status))
  throw Error(lite?.eventIssue(verified)||'作戦タブのイベント条件とプレイヤー設定の鍋容量を確認してください。');
 // Inventory is optional for the independent preparation target. Keep an
 // unreadable record intact; never treat it as observed zero inventory.
 let current=null;
 try{
  const stockRaw=Scope.read(localStorage,week,id);
  const stock=stockRaw?E1.validateInventoryTimeline(stockRaw,week):null;
  const values=stock?.currentInventory?.values||stock?.startInventory?.values||{};
  const quantities={};
  for(const [name,code] of codes){
   const n=values[name]??0;
   if(!Number.isSafeInteger(n)||n<0||n>10000)throw Error('食材在庫の数値を確認してください。');
   quantities[code]=n;
  }
  current=quantities;
 }catch(_){}
 return {week,id,field:fields.field,fields,revision:ledger.confirmed.revision,
  categories:chosenCategories,foodUnconfirmed:!fields.food,draft:draft?.input||null,
  preparationMode:fields.food==='all'?'ALL_MEALS':'ALTERNATIVE_WEEKLY_FOOD',
  camp:fields.camp,pot:verified.effectivePot,bag:player?.bag,current,
  pending:verified.status==='PREP_PENDING',event:verified.event,eventPotMultiplier:verified.event?.potSize,
  preference:Prefs.read(week,id)};
}
function badge(cell,count){
 const media=cell.querySelector('.food-media');
 let el=media.querySelector('.target-chip');
 if(count<=0){el?.remove();return;}
 if(!el){el=document.createElement('span');el.className='target-chip';media.append(el);}
 el.replaceChildren();
 el.setAttribute('aria-label','目標 '+count+'個');
 const word=document.createElement('span');word.className='target-word';word.textContent='目標';
 const number=document.createElement('b');number.textContent=String(count);
 const unit=document.createElement('small');unit.textContent='個';
 el.append(word,number,unit);
}
function drawGoals(goals){
 let sum=0;
 for(let i=0;i<goalCells.length;i++){
  const cell=goalCells[i],stock=stockCells[i];
  const name=cell.querySelector('.name')?.textContent?.trim();
  const code=codes.get(name),count=code?(goals[code]||0):0;
  sum+=count;
  cell.classList.toggle('needed',count>0);cell.classList.toggle('not-needed',count<=0);
  stock.classList.toggle('needed',count>0);stock.classList.toggle('not-needed',count<=0);
  const val=cell.querySelector('.goal-value');val.replaceChildren();
  if(count>0){
   const b=document.createElement('b');b.textContent=String(count);
   const unit=document.createElement('small');unit.textContent='個';
   val.append(b,unit);
  }else{
   const dash=document.createElement('span');dash.className='dash';dash.textContent='―';val.append(dash);
  }
  badge(stock,count);
 }
 total.textContent=sum.toLocaleString('ja-JP')+'個';
}
// Keep the existing summary's label/layout. Its number always describes
// the same recipe-based target displayed in the ingredient grid.
function syncFreeCapacity(goals,bag){
 const free=q('#prep-v121-summary .prep-v121-capacity strong');
 if(free&&Number.isSafeInteger(bag)){
  const used=Object.values(goals).reduce((n,v)=>n+v,0);
  free.textContent=(bag-used).toLocaleString('ja-JP')+' / '+bag.toLocaleString('ja-JP')+'個';
 }
}
function render(){
 const token=++renderToken;
 if(window.PokeF4CRealStoreV112&&!window.PokeF4CRealStoreV112.guardUndoScreen(window))return;
 try{
  const ctx=readContext();
  const pref=ctx.preference;
  const aligned=pref&&pref.categories.length===ctx.categories.length&&
   ctx.categories.every(c=>pref.categories.includes(c));
  const result=Opt.make({recipes:window.PokeRecipes,categories:ctx.categories,
   camp:ctx.camp,bagCapacity:ctx.bag,potCapacity:ctx.pot,
   preparationMode:ctx.preparationMode,
   currentStock:ctx.current,
   selectedRecipes:ctx.draft?.selectedRecipes||(aligned?pref.selectedRecipes:undefined),
   targetMeals:ctx.draft?.targetMeals||(aligned?(pref.allocatedMeals??pref.targetMeals):undefined)});
  if(result.status!=='PROVISIONAL')throw Error(result.message);
  drawGoals(result.goals);
  syncFreeCapacity(result.goals,ctx.bag);
  const caveat=ctx.pending||ctx.event.unmodeled.length>0;
  const baseNote=ctx.draft?'未保存の目標プレビュー':ctx.foodUnconfirmed?'料理未確定の備蓄目安':'';
  const reference=ctx.pending?'きのみ・EX効果未確定のため、備蓄目標は参考値です。':
   caveat?'参考の備蓄目安。'+window.PokeM1LiteEnergyV128.omissionNames(ctx.event.unmodeled)+
   'は未反映です。':'';
  status.textContent=[baseNote,reference].filter(Boolean).join('。');
  status.dataset.state='ready';
  currentScenario=caveat?null:{ctx,base:result,token};
  productionDetails.hidden=caveat;
  if(productionDetails.open&&!caveat)requestOpenScenario();
  else productionBody.replaceChildren();
 }catch(error){
  drawGoals({});
  status.textContent=error.message||'備蓄目標を算出できません。';
  status.dataset.state='blocked';
  currentScenario=null;
  productionDetails.hidden=true;productionBody.replaceChildren();
 }
}
const rerender=()=>queueMicrotask(render);
 window.addEventListener('pokesleep-prep-v120-saved',rerender);
 window.addEventListener('pokesleep-prep-v121-preview',rerender);
q('#e6-prep-save')?.addEventListener('click',rerender);
q('#save-inventory')?.addEventListener('click',rerender);
// Only preparation inputs drive goals; adopted-plan changes do not.
window.addEventListener('storage',e=>{
 if(e.key===null||e.key?.startsWith('pokesleep-strategy-u2-e6-prep-v1:')||
  e.key?.startsWith('pokesleep-strategy-f4c-v112:prep-skills:')||
  e.key?.startsWith('pokesleep-strategy-u2-e2-v1:')||
  e.key?.startsWith('pokesleep-strategy-u3-e3-v1:')||
  e.key==='pokesleep-strategy-e7-player-v1'||
  e.key==='pokesleep-strategy-e7-box-v1')render();
});
window.addEventListener('pageshow',e=>{if(e.persisted)render();});
render();
})();
