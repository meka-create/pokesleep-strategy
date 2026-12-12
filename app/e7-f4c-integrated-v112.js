/* F4-C v112: ONE E7 Plan UI. No extra proposal card, healer selectors
 * or consent check. Owns real proposal/review/adoption/sleep modal only.
 * Legacy demo plans are preserved in storage, but never presented as real.
 */
(function(root){'use strict';
const doc=root.document,q=id=>doc.getElementById(id);
const auto=root.PokeF4CAutoV112,store=root.PokeF4CRealStoreV112,mid=root.PokeF5MidweekV119;
const bridge=root.PokeF4BE7ReadOnly, DAYS=['月','火','水','木','金','土','日'];
const deps={scope:root.PokeE7InventoryScope,e1:root.PokeE7E1,
 weekClock:root.PokeF4BGameWeek,bridge,identity:root.PokeF4CStableBoxIDs,
 roster:root.PokeF4F1RosterAdapter,legal:root.PokeF1LegalBuild,
 rates:root.PokeF1BaseRates,baseCore:root.PokeF4ChronologicalCore,
 healerSearch:root.PokeF4CHealerSearch,healerPolicy:root.PokeF4CHealerPolicy,
 itemRank:root.PokeF4CItemAwareRank,skillValues:root.PokeF1SkillValues,
 cookingSkills:root.PokeF4CCookingSkillState,m1Lite:root.PokeM1LiteEnergyV128,
 diversity:root.PokeF4CStrategyDiversityV125,independentStrategySearch:true,extraFoodRerank:true,
 master:root.PokeMaster,recipes:root.PokeRecipes,crypto:root.crypto};
let data=null,bound=null,modelPromise=null,plan=null,sleep=null,draft=null;
let draftPlanRaw=null,draftFingerprint='',editFingerprint='';
let targetDay=0,reviewDay=0,sleepDay=0,editPicks=[],pending=false;
// Volatile view state only: game day and event ownership are not saved.
let dayOwner='',dayClockKey=null;
let readToken=0,owner='',lastKey='',error='',sleepBusy=false,detailVersion=0;
let eligibleIndices=new Set();
let sleepSession=null,sleepReadToken=0;
let collapsedRealEvent='';
let forecastOwner='',forecastExpanded=false;
const val=(storageKey)=>{try{return JSON.parse(localStorage.getItem(storageKey)||'null');}catch(_){return null;}};
const selected=()=>val('pokesleep-strategy-u3-e3-v1:selected');
 const skillField=buildSkillField();
 const breakfastControl=doc.createElement('div'),breakfastGroup=doc.createElement('div');
 const breakfastButtons=new Map();
 let breakfastScope=null,breakfastChoice='UNCOOKED';
 breakfastControl.id='f5-breakfast-control';
 breakfastControl.hidden=true;
 breakfastGroup.id='f5-breakfast-status';
 breakfastGroup.setAttribute('role','group');breakfastGroup.setAttribute('aria-label','月曜の朝食');
 breakfastControl.append('月曜の朝食',breakfastGroup);
 for(const [value,label] of [['UNCOOKED','未調理'],['COOKED','調理済']]){
  const button=doc.createElement('button');button.type='button';button.textContent=label;
  button.addEventListener('click',()=>{
   breakfastChoice=value;renderBreakfastButtons();
  });
  breakfastButtons.set(value,button);breakfastGroup.append(button);
 }
 q('e3-next')?.before(breakfastControl);
 function renderBreakfastButtons(){
  for(const [value,button] of breakfastButtons){
   button.setAttribute('aria-pressed',String(value===breakfastChoice));button.disabled=pending;
  }
 }
 function showBreakfast(c,visible){
  const scope=mid.canConfirmBreakfast(c?.clock,c?.inventorySavedAt)?skillScope(c):null;
  if(scope!==breakfastScope)breakfastChoice='UNCOOKED';
  breakfastScope=scope;breakfastControl.hidden=!visible||!scope;
  renderBreakfastButtons();
 }
 function skillScope(c){
  return c?.status==='CONTEXT_READY'&&['BEFORE','DURING'].includes(c.clock?.phase)?JSON.stringify([c.weekStart,c.eventId,
   c.inventoryRevision,c.inventorySavedAt,c.conditionRevision,c.clock?.phase]):null;
 }
 function buildSkillField(){
  const wrap=doc.createElement('div'),button=doc.createElement('button');
  const popup=doc.createElement('div');
  wrap.id='m5-pot-control';wrap.hidden=true;
  button.id='m5-prep-skills-open';button.type='button';button.className='forecast-toggle';
  button.setAttribute('aria-label','準備スキル');button.setAttribute('aria-expanded','false');
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 10-12h-7l1-8Z"/></svg>';
  button.setAttribute('aria-controls','m5-pot-popover');
  button.setAttribute('aria-haspopup','dialog');
  popup.id='m5-pot-popover';popup.hidden=true;popup.setAttribute('role','dialog');
  popup.setAttribute('aria-label','準備スキル');
  const inputs={},discardButtons={};
  const actualHint=doc.createElement('p');
  actualHint.textContent='在庫確定時点の値';
  actualHint.style.margin='0 0 3px';actualHint.style.fontSize='11px';
  popup.append(actualHint);
  for(const [key,labelText,max,suffix,id] of [
   ['potExtra','鍋拡張',200,'個','m5-current-pot-extra'],
   ['tastyExtra','料理チャンス',70,'%','m5-current-tasty-extra']
  ]){
   const label=doc.createElement('label'),title=doc.createElement('span');
   const amount=doc.createElement('span'),input=doc.createElement('input');
   const unit=doc.createElement('span');
   label.className='m5-pot-row';title.textContent=labelText;
   amount.className='m5-pot-amount';unit.textContent=suffix;
   input.type='number';input.min='0';input.max=String(max);input.step='1';input.required=true;
   input.id=id;input.inputMode='numeric';
   amount.append(input,unit);label.append(title,amount);popup.append(label);
   const discard=doc.createElement('button');
   discard.type='button';discard.textContent=labelText+'の実績を消去';discard.hidden=true;
   discard.style.fontSize='11px';
   popup.append(discard);discardButtons[key]=discard;
   inputs[key]=input;
  }
  wrap.append(button,popup);q('e161-energy-toggle')?.before(wrap);
  const field={wrap,button,popup,inputs,discardButtons,actualHint,scope:null};
  // Preserve the pointer gesture's close intent across input blur/change.
  // A stale edit can close the popup before the button's click is dispatched.
  let pointerWasOpen=false;
  button.addEventListener('pointerdown',()=>{pointerWasOpen=!popup.hidden;});
  button.addEventListener('pointercancel',()=>{pointerWasOpen=false;});
  button.addEventListener('click',e=>{
   const closing=!popup.hidden||(e.detail>0&&pointerWasOpen);
   pointerWasOpen=false;
   if(closing){dismissSkills(field);return;}
   const c=ctx();
   if(pending||wrap.hidden||!field.scope||field.scope!==skillScope(c)){
    showSkills(c,false);void synchronize(true);return;
   }
   fillSkills(field,c);
   popup.hidden=false;button.setAttribute('aria-expanded','true');
  });
  for(const key of Object.keys(inputs)){
   inputs[key].addEventListener('change',()=>{if(!popup.hidden)commitSkills(field,[key]);});
   discardButtons[key].addEventListener('click',()=>{
    const c=ctx();
    if(field.scope!==skillScope(c)||c.clock?.phase!=='DURING')return;
    const saved=store.readSkills(localStorage,c);
    if(store.saveSkills(localStorage,c,saved,[key],true).status!=='SAVED'){
     flash('実績を消去できませんでした。',true);return;
    }
    fillSkills(field,ctx());void synchronize(true);
   });
  }
  doc.addEventListener('pointerdown',e=>{
   if(popup.hidden||wrap.contains(e.target))return;
   if(e.target.closest('#e3-next'))finishSkills(field);
   else dismissSkills(field);
  });
  doc.addEventListener('keydown',e=>{
   if(popup.hidden)return;
   if(e.key==='Escape'||(e.key==='Enter'&&Object.values(inputs).includes(e.target))){
    e.preventDefault();
    if(e.key==='Escape'){dismissSkills(field);button.focus();}
    else if(finishSkills(field))button.focus();
   }
  });
  return field;
 }
 function closeSkills(field){
  field.popup.hidden=true;field.button.setAttribute('aria-expanded','false');
 }
 function fillSkills(field,c){
  const values=store.readSkills(localStorage,c);
  const actual=c.clock.phase==='DURING';
  const origins=actual?store.readSkillOrigins(localStorage,c):{};
  field.actualHint.hidden=!actual;
  for(const [key,input] of Object.entries(field.inputs)){
   input.required=!actual;
   input.placeholder=actual?'自動':'';
   input.value=values[key]===null?'':String(values[key]);
   field.discardButtons[key].hidden=!actual||!origins[key]&&values[key]===null;
  }
 }
 const validSkillInput=input=>input.validity.valid&&
  (input.value===''?!input.required:/^\d+$/.test(input.value));
 function dismissSkills(field){
  if(field.popup.hidden)return;
  commitSkills(field,Object.keys(field.inputs).filter(key=>validSkillInput(field.inputs[key])));
  closeSkills(field);
 }
 function commitSkills(field,keys){
  const c=ctx();
  if(field.wrap.hidden||!field.scope||field.scope!==skillScope(c)){
   showSkills(c,false);void synchronize(true);return false;
  }
  const saved=store.readSkills(localStorage,c),next={...saved};
  for(const key of keys){
   const input=field.inputs[key];
   if(!validSkillInput(input)){input.reportValidity();return false;}
   next[key]=input.value===''?null:input.valueAsNumber;
  }
  if(keys.every(key=>saved[key]===next[key]))return true;
  const result=store.saveSkills(localStorage,c,next,keys);
  if(result.status!=='SAVED'){
   fillSkills(field,c);flash(result.reason==='PREP_SKILLS_INVENTORY_REQUIRED'?
    '現在庫を確認・保存してから、準備スキルの実績を入力してください。':
    '準備スキルを保存できませんでした。',true);
   return false;
  }
  fillSkills(field,c);
  void synchronize(true);return true;
 }
 function finishSkills(field){
  if(field.popup.hidden)return true;
  if(!commitSkills(field,Object.keys(field.inputs)))return false;
  closeSkills(field);return true;
 }
 function showSkills(c,visible){
  const field=skillField;
  if(!field.wrap.isConnected)return;
  const scope=visible?skillScope(c):null,changed=field.scope!==scope;
  if(changed||!scope)closeSkills(field);
  field.scope=scope;field.wrap.hidden=!scope;
  field.button.disabled=pending;
  if(scope&&field.popup.hidden)fillSkills(field,c);
 }
 const prepKey=c=>'pokesleep-strategy-f3-v120:prep:'+c.weekStart+':'+encodeURIComponent(c.eventId);
 function prepPreference(c){
  const raw=localStorage.getItem(prepKey(c));
  if(!raw)return {status:'EMPTY'};
  try{
   const p=JSON.parse(raw),calc=root.PokeF3StockpileV120;
   const event=deps.m1Lite?.event(c,deps.master);
    const effectivePot=event?.status==='EVENT_READY'?
     Math.floor(c.player.pot*event.potSize+1e-9):null;
    if(!Number.isSafeInteger(effectivePot)||effectivePot<7||effectivePot>5000)
     return {status:'BLOCKED',reason:'イベント鍋倍率を確認できません。準備と作戦の条件を再確認してください。'};
    if(!calc||p?.kind!=='F3_STOCKPILE_PREF_V120'||p.version!==1||
    p.weekStart!==c.weekStart||p.eventId!==c.eventId||
    !Array.isArray(p.categories)||p.categories.length<1||p.categories.length>3||
    new Set(p.categories).size!==p.categories.length||!p.selectedRecipes||
    !p.allocatedMeals||p.categories.some(cat=>!calc.CATS.includes(cat)||
     // F3 may hedge all three cooking types before the event's meal is known.
     // Week-specific F4/F5 priorities are filtered separately below.
     !calc.catalog(deps.recipes,cat,effectivePot,c.fields.camp)
      .some(x=>x.id===p.selectedRecipes[cat])||
     !Number.isSafeInteger(p.allocatedMeals[cat])||
     p.allocatedMeals[cat]<1||p.allocatedMeals[cat]>21)||
    (c.fields.food==='all'&&
     p.categories.reduce((n,cat)=>n+p.allocatedMeals[cat],0)>21))
    return {status:'BLOCKED',reason:'備蓄レシピまたは食数が現在の条件と一致しません。準備タブで保存し直してください。'};
    // In BEFORE, F3 targets alone must fit bag capacity. Actual stock stays
    // independently validated by F4 preflight. The three saved
    // category dishes are alternatives if only one weekly food can be cooked.
    // A during-week snapshot is never confused with opening inventory.
    if(c.clock?.phase==='BEFORE'){
     const stock={};
     for(const code of calc.FOODS){
      const label=deps.master?.ingredients?.[code],n=c.inventoryValues?.[label];
      if(typeof label!=='string'||!Number.isSafeInteger(n)||n<0||n>10000)
       return {status:'BLOCKED',reason:'準備の現在庫を照合できません。準備タブで保存し直してください。'};
      stock[code]=n;
     }
     const checked=calc.make({recipes:deps.recipes,categories:p.categories,
      camp:c.fields.camp,potCapacity:effectivePot,bagCapacity:c.player.bag,
      preparationMode:c.fields.food==='all'?'ALL_MEALS':'ALTERNATIVE_WEEKLY_FOOD',
      currentStock:stock,selectedRecipes:p.selectedRecipes,targetMeals:p.allocatedMeals});
     if(checked.status!=='PROVISIONAL')
      return {status:'BLOCKED',reason:'準備の料理・食数が現在のバッグ容量に収まりません。準備タブで再設定してください。'};
    }
    // F3 bag occupancy above uses ALL saved categories. Only matching
    // event-week dishes participate in F4/F5 preferences, without edits.
    const projected=root.PokeM4PrepFoodPreferenceV133?.project({
     categories:p.categories,selectedRecipes:p.selectedRecipes,
     targetCounts:p.allocatedMeals,food:c.fields.food});
    if(projected?.status!=='READY')
     return {status:'BLOCKED',reason:'備蓄設定のカテゴリ・レシピ・食数を照合できません。'};
    return projected;
  }catch(_){return {status:'BLOCKED',reason:'備蓄設定の保存内容を確認してください。'};}
 }
const instant=()=>{
 const value=new URLSearchParams(location.search).get('previewNow');
 return value&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)?value+':00+09:00':new Date().toISOString();
};
const ctx=()=>{
 const c=bridge.readContext(localStorage,deps,instant());
 if(c.status!=='CONTEXT_READY')return c;
 // Keep any legacy record for backup, but do not READ it in the
 // lightweight planner: the 04:00-07:30 boundary is always unobserved.
 const opening=store.readSkills(localStorage,c);
 const prep=store.readSkills(localStorage,{...c,clock:{phase:'BEFORE'}});
 return {...c,previousCarryRevision:null,
  preparationSkillBasis:store.preparationSkillBasis(prep),
  openingPotExtra:opening.potExtra,
  openingTastyExtra:opening.tastyExtra,
  actualSkillOrigins:store.readSkillOrigins(localStorage,c),
  breakfastStatus:!breakfastControl.hidden&&breakfastScope===skillScope(c)?breakfastChoice:null,
  prepPreferenceRevision:localStorage.getItem(prepKey(c))||null};
};
const textNode=(tag,txt,cl)=>{
 const e=doc.createElement(tag);if(txt!==undefined)e.textContent=txt;
 if(cl)e.className=cl;return e;
};
function refusalMessage(result,action){
 const recovery='準備タブで現在庫を確認・保存してから、再提案してください。';
 const inventory={
  AGE_EXCEEDED:'食材在庫の保存から30分を超えています。'+recovery,
  WINDOW_CHANGED:'在庫保存後に時間帯が切り替わりました。'+recovery,
  TIMESTAMP_INVALID:'在庫の保存時刻が不正です。'+recovery,
  TIMESTAMP_FUTURE:'在庫の保存時刻が未来です。端末の日時を確認し、'+recovery,
  WEEK_MISMATCH:'在庫の保存時刻が対象イベントの週に含まれていません。'+recovery,
  CLOCK_INVALID_OR_OUTSIDE:'現在の時刻・イベント期間を確認してください。'
 };
 if(result.inventoryIssue&&Object.hasOwn(inventory,result.inventoryIssue))return inventory[result.inventoryIssue];
 const reasons={
  FRESH_MIDWEEK_INVENTORY_REQUIRED:'現在庫の保存時刻・対象週を確認できません。'+recovery,
  F5_INVENTORY_WINDOW_CHANGED:inventory.WINDOW_CHANGED,
  F5_INVENTORY_PREDATES_ADOPTION:'前回の採用より古い在庫です。'+recovery,
  F5_BREAKFAST_STOCK_RECONFIRM_REQUIRED:'採用済みの朝食分を在庫から差し引けません。'+recovery,
  F5_STOCK_INVALID:'食材在庫の内容を確認できません。'+recovery,
  F5_STOCK_OVER_CAPACITY:'食材在庫がバッグ容量を超えています。在庫とプレイヤー設定を確認してください。',
  F5_SPECIAL_TEAM_LIMIT:'睡眠編成の特別なポケモンを1匹までにしてください。',
  SLEEP_PARTIES_NOT_CONFIGURED:'睡眠編成の自動をONにするか、睡眠編成を設定してください。',
  F5_TWO_QUALIFIED_HEALERS_REQUIRED:'回復性能を満たす主・副ヒーラーが不足しています。スキルLvと発動期待値を確認してください。',
  F5_HEALER_PAIR_RECOVERY_INSUFFICIENT:'回復性能を満たす主・副ヒーラーが不足しています。スキルLvと発動期待値を確認してください。',
  F5_HEALER_ROSTER_INSUFFICIENT:'編成に必要な個体が不足しています。ボックスを確認してください。',
  F5_PLAYER_VALUES_REQUIRED:'プレイヤー設定の鍋・バッグ・フィールドボーナスを確認してください。',
  F5_BERRY_OR_EX_MODEL_UNVERIFIED:'好物きのみやEXの週替わり効果を確認してください。',
  F5_M2_EVENT_POT_UNVERIFIED:'イベントの鍋容量条件を確認してください。',
  F5_PREP_SKILL_INPUT_INVALID:'準備スキルの入力を確認してください。',
  F5_PROPOSAL_CONTEXT_CHANGED:'提案後に条件・在庫が変更されました。再提案してください。',
  F5_ADOPTION_CHANGED_SINCE_REVIEW:'提案後に採用済み作戦が変更されました。再提案してください。',
  F5_BOX_CHANGED_SINCE_REVIEW:'提案後にボックスが変更されました。再提案してください。',
  F5_CONCURRENT_PLAN_CHANGE:'提案後に作戦が変更されました。再提案してください。',
  F5_NO_REMAINING_WINDOWS:'対象イベントに提案できる残り時間がありません。',
  BOX_CHANGED_BEFORE_ADOPTION:'提案後にボックスが変更されました。再提案してください。',
  SAVED_PLAN_CHANGED_AFTER_REVIEW:'提案後に採用済み作戦が変更されました。再提案してください。',
  CONCURRENT_PLAN_EDIT:'提案後に作戦が変更されました。再提案してください。'
 };
 if(Object.hasOwn(reasons,result.reason))return reasons[result.reason];
 return action==='adopt'?'作戦を安全に採用できませんでした。保存条件を確認し、再提案してください。':
  '残期間の作戦を提案できませんでした。現在庫・ボックス・睡眠編成・イベント条件を確認してください。';
}
function reviewError(msg=''){
 const dialog=q('review-dialog'),old=q('review-refusal');
 if(!msg){old?.remove();return;}
 if(!dialog?.open)return;
 const node=old||textNode('p','','modal-error');
 node.id='review-refusal';node.setAttribute('role','alert');
 node.textContent=msg+' 提案画面を閉じてから操作してください。';
 if(!old)dialog.querySelector('.modal-footer').before(node);
}
function flash(msg,bad=false){
 const warning=q('e3-warning');if(!warning)return;
 warning.hidden=!msg;warning.textContent=msg||'';
 warning.dataset.error=String(bad);
}
function label(i,rows=data?.privateBoxRows){
 const row=rows?.[i];
 return row?(row.nickname||row.pokemon):'未設定';
}
function itemAt(i,rows=data?.privateBoxRows){return rows?.[i]||null;}
function realAvatar(i,rows=data?.privateBoxRows,canInspect=null){
 const item=itemAt(i,rows),tile=textNode('div',undefined,'mon');
 if(!item)return textNode('span','未設定','hint');
 tile.append(textNode('span','Lv.'+item.level,'mon-level'));
 const btn=textNode('button',undefined,'avatar avatar-tap sprite-stage');
 btn.type='button';btn.style.setProperty('--tone',
  root.PokeE7PokemonDetail?.tone(item.pokemon)||'#8ca3b8');
 if(root.PokeSprite)btn.innerHTML=root.PokeSprite.icon(item);
 else btn.textContent=item.pokemon.slice(0,2);
 btn.setAttribute('aria-label',(item.nickname||item.pokemon)+'のステータス');
 btn.addEventListener('click',()=>{
  if(canInspect&&!canInspect()){sleepNotice('ボックスが変更されました。開き直してください。');return;}
  showDetail(item);
 });
 tile.append(btn,textNode('span',label(i,rows),'mon-name'));return tile;
}
function patchDetailStats(version,stats){
 const dialog=q('pokemon-dialog');
 if(version!==detailVersion||!dialog?.open)return;
 for(const label of q('pokemon-base-rows')?.querySelectorAll('.iv-key')||[]){
  const value=label.nextElementSibling;if(!value)continue;
  if(label.textContent==='おてつだい時間：')value.textContent=stats.helpTime;
  if(label.textContent==='最大所持数：')value.textContent=stats.carry;
 }
}
function showDetail(item){
 if(!item||!root.PokeE7PokemonDetail)return;
 const version=++detailVersion;
 const foods=[item.ing1,item.ing2,item.ing3].map((name,i)=>({
  name,count:root.PokeE7IngredientQuantities?.get(item.pokemon,name,i+1)??null
 }));
 root.PokeE7PokemonDetail.render('plan',{
  pokemon:item.pokemon,nickname:item.nickname||item.pokemon,level:item.level,
  nature:item.nature,mint:item.mint,mainSkill:item.mainSkill,
  skillLevel:item.skillLevel,ingredients:foods,
  subskills:[item.lv10,item.lv25,item.lv50,item.lv70,item.lv80],
  ribbon:item.ribbon,favorite:item.favorite,helpTime:'算出中…',carry:'算出中…'
 },node=>{node.innerHTML=root.PokeSprite?.icon(item)||item.pokemon.slice(0,2);});
 root.PokeSprite?.enhance(q('pokemon-dialog'));
 q('pokemon-dialog').showModal();
 Promise.resolve().then(()=>root.PokeE7BoxStats?.calculate?.(item)||
  {helpTime:'原典未確認',carry:'原典未確認'}).then(stats=>
  patchDetailStats(version,stats)).catch(()=>patchDetailStats(version,
  {helpTime:'原典未確認',carry:'原典未確認'}));
}
function dateOf(day,week=data?.weekStart){
 const date=new Date((week||'2026-11-09')+'T12:00:00Z');
 date.setUTCDate(date.getUTCDate()+day);
 return (date.getUTCMonth()+1)+'/'+date.getUTCDate();
}
function nav(id,index,cb,week){
 const rootNode=q(id);rootNode.replaceChildren();
 for(let d=0;d<7;d++){
  const btn=textNode('button',undefined,'daybtn');
  btn.type='button';btn.role='tab';btn.tabIndex=d===index?0:-1;
  btn.setAttribute('aria-selected',String(d===index));
  btn.setAttribute('aria-label',DAYS[d]+'曜日');
  btn.append(textNode('span',DAYS[d]),textNode('span',dateOf(d,week),'daydate'));
  btn.addEventListener('click',()=>cb(d));rootNode.append(btn);
 }
}
function recipesMap(){return new Map(deps.recipes.map(r=>[r.id,r.name]));}

function mealAlignment(visible,c){
 const model=root.PokeM3PlanAlignmentV132;
 if(!visible?.slots||c?.status!=='CONTEXT_READY'||!model?.report)
  return {status:'BLOCKED',reason:'M3_CONTEXT_MISSING'};
 const event=deps.m1Lite?.event?.(c,deps.master),pref=prepPreference(c);
 if(event?.status!=='EVENT_READY'||pref.status==='BLOCKED')
  return {status:'BLOCKED',reason:event?.reason||'M3_PREP_CHANGED'};
 const stock=c.clock.phase==='BEFORE'?Object.fromEntries(model.FOOD.map(code=>[
  code,c.inventoryValues?.[deps.master?.ingredients?.[code]]??0])):null;
 const owned=visible.plan||visible;
 const report=model.report({weekStart:c.weekStart,eventId:c.eventId,
  planOwner:{weekStart:owned.weekStart,eventId:owned.eventId},
  slots:visible.slots,recipes:deps.recipes,
  preference:pref.status==='READY'&&Object.keys(pref.selectedRecipes).length?pref:null,
  bagCapacity:c.player?.bag,
  effectivePot:Math.floor(c.player?.pot*event.potSize+1e-9),
  camp:c.fields.camp,phase:c.clock.phase,currentStock:stock});
 return report.status==='ALIGNMENT_READY'&&pref.status==='READY'?
  {...report,excludedPrepCategories:pref.excludedCategories,
   preparedCategories:pref.allCategories,eventFood:pref.eventFood}:report;
}
function mealAlignmentMessage(r){
 if(r?.status!=='ALIGNMENT_READY')
  return '料理と準備目標を照合できません。条件・在庫を確認してください';
 const parts=[];
 if(r.excludedPrepCategories?.length){
  const names={curry:'カレー',salad:'サラダ',dessert:'デザート'};
  parts.push('備蓄'+r.preparedCategories.length+'カテゴリは保持。'+
   'イベント週は'+names[r.eventFood]+'のため、'+
   r.excludedPrepCategories.map(cat=>names[cat]).join('・')+
   'の備蓄は週間料理の優先指定に含めません');
 }
 if(r.preferenceStatus==='READY'){
  if(r.match==='EXACT')parts.push('準備指定の料理・食数に一致（'+r.matched+'食）');
  else parts.push('準備指定'+r.target+'食のうち一致'+r.matched+
   '食／不足'+r.missing+'食／対象外・追加'+r.outside+
   '食。生産見込みによる備蓄目標控除は料理・食数の一致時のみ');
  if(!r.bagCompatible)parts.push('準備目標は現在のバッグ容量を超過');
 }
 if(r.emptyMeals>0)parts.push('21食中'+r.emptyMeals+'食は料理未計画');
 if(r.pastForecastWindows>0)parts.push('過去の料理は採用時の予測であり実績未確認');
 return parts.join('。');
}
function drawSlots(parent,visible,day){
 parent.replaceChildren();if(!visible)return;
 const known=recipesMap(),rows=visible.slots.slice(1+day*4,5+day*4);
 // Compute from the selected plan only. No live inventory, future harvest,
 // user data or saved plan mutation is involved in reserve quantities.
 const reserve=root.PokeM2MealReservesV129?.build(visible.slots,deps.recipes);
 for(const [offset,w] of rows.entries()){
  const section=textNode('section',undefined,'slot');section.dataset.slot=w.slot;
  const heading=textNode('div',undefined,'slot-head');
  heading.append(textNode('span',({
    morning:'07:30–12:00',noon:'12:00–18:00',
    evening:'18:00–0:00',sleep:'睡眠枠'
   })[w.slot]||w.slot,'slot-title'));section.append(heading);
  const lineup=textNode('div',undefined,'mini-roster');
  for(const i of w.teamIndices)lineup.append(realAvatar(i));
  section.append(lineup);
  if(w.slot!=='sleep'){
   const name=w.recipeId?(known.get(w.recipeId)||'未照合レシピ'):
    w.windowPhase==='PAST_FORECAST_ONLY'&&!w.teamIndices.length?'未評価':'料理なし';
   const notes=doc.createDocumentFragment();
   if(w.potChance>0){
    const pct=Math.round(w.potChance*100);
    notes.append(textNode('p',w.potChance===1?'鍋拡張が必要。調理前にゲーム内の容量を確認してください。':
     '鍋容量の成立見込み '+(pct===0?'1%未満':pct===100?'99%超':pct+'%')+'。容量不足ならこの料理を見送る想定。','hint'));
   }
   // Past and active F5 windows are unobserved forecasts, not a safe
   // current meal decision. Display advisory reserves only for future
   // windows or a pre-event full-week proposal.
   // Optional capacity-only preview when the PREVIOUS collected party has
   // a verified Cooking Power-Up S individual. Never infer actual casts.
   if(w.recipeId&&w.windowPhase!=='PAST_FORECAST_ONLY'&&
    w.windowPhase!=='ACTIVE_REMAINDER'&&
    root.PokeM2PotScenariosV130?.evaluate){
    const idx=1+day*4+offset;
    const prior=visible.slots[idx-1]?.teamIndices||[];
    const event=deps.m1Lite?.event?.(data,deps.master);
    const skill='Cooking Power-Up S',maxLevel=deps.skillValues?.maxLevel?.(skill);
    const levels=event?.status==='EVENT_READY'?prior.map(i=>data?.privateBoxRows?.[i])
     .filter(row=>row?.mainSkill==='料理パワーアップS'&&
      Number.isSafeInteger(row.skillLevel)&&row.skillLevel>=1&&row.skillLevel<=maxLevel)
     .map(row=>{
      const source=deps.master.species?.find(p=>p.name===row.pokemon);
      if(source?.skill!==skill)return 0;
      const extra=deps.m1Lite.skillLevelBonus({
       pokemonType:source.type,skillSpecialty:source.specialty
      },event);
      return Math.min(maxLevel,row.skillLevel+extra);
     }):[];
    const skillLevel=Math.max(0,...levels);
    if(skillLevel>0&&
     Number.isSafeInteger(data?.player?.pot)&&
     typeof data?.fields?.camp==='boolean'){
     const result=root.PokeM2PotScenariosV130.evaluate({
      basePot:data.player.pot,skillLevel,
      day:w.day,camp:data.fields.camp,
      eventPotMultiplier:event.potSize,
      foodMode:data.fields.food,recipes:deps.recipes
     },{cookingSkills:deps.cookingSkills,skillValues:deps.skillValues});
     if(result.status==='SCENARIOS_READY'&&result.changed){
      const capacities=result.rows.map(x=>x.casts+'回 '+x.capacity).join(' / ');
      const unlocked=result.rows.slice(1).flatMap(x=>x.unlocked.slice(0,1)
       .map(y=>x.casts+'回で「'+y.name+'」が容量上可能'));
      notes.append(textNode('p','鍋拡張の参考（料理パワーアップS Lv.'+
       skillLevel+'・発動した場合のみ）：'+capacities+
       (unlocked.length?'。'+unlocked.join('／'):'')+
       '。必要食材・実際の発動は未確認。','hint'));
     }
    }
   }
   if(w.windowPhase!=='PAST_FORECAST_ONLY'&&
     w.windowPhase!=='ACTIVE_REMAINDER'){
     const after=reserve?.status==='RESERVES_READY'?
     reserve.afterByWindow[1+day*4+offset]:null;
    if(!after){
      if(w.recipeId||visible.slots.slice(2+day*4+offset).some(s=>s.recipeId))
       notes.append(textNode('p','未来の料理用の最低残数を確認できません',
      'm2-reserve-warning'));
    }else if(after.length){
     const master=root.PokeMaster?.ingredients||{};
     const icons=root.PokeE7PokemonDetail?.ingredientIcons||{};
     const mapped=after.map(x=>({name:master[x.foodCode],
      count:x.count,url:icons[master[x.foodCode]]}));
     if(mapped.some(x=>!x.name||!x.url)){
      notes.append(textNode('p','未来の料理用の食材アイコンを照合できません',
       'm2-reserve-warning'));
     }else{
      const group=textNode('div',undefined,'m2-reserve');
      group.append(textNode('span',w.recipeId?'最低残す（この料理の後）':'最低残す（この枠の終了時）',
       'm2-reserve-title'));
      const grid=textNode('div',undefined,'m2-reserve-items');
      for(const x of mapped){
       const item=textNode('span',undefined,'m2-reserve-item');
       item.setAttribute('role','img');
       item.setAttribute('aria-label',x.name+'を最低'+x.count+'個残す');
       item.title=x.name+'：最低'+x.count+'個';
       const img=doc.createElement('img');img.src=x.url;
       img.alt='';img.loading='lazy';img.decoding='async';
       item.append(img,textNode('span','×'+x.count,'m2-reserve-count'));
       grid.append(item);
      }
      group.append(grid);notes.append(group);
     }
    }
   }
   if(notes.childElementCount){
    const details=textNode('details',undefined,'meal-details');
    details.append(textNode('summary',name,'meal'),notes);
    section.append(details);
   }else section.append(textNode('div',name,'meal'));
  }
  if(w.windowPhase==='PAST_FORECAST_ONLY')section.append(textNode('p',
   w.teamIndices.length?'以前に採用した予測（実績は未確認・再計算対象外）':'初回提案前のため未評価','hint'));
  if(w.windowPhase==='ACTIVE_REMAINDER')section.append(textNode('p',
   '現在の時間枠：在庫確定後の残り時間だけ試算','hint'));
  parent.append(section);
 }
 root.PokeSprite?.enhance(parent);
}
function viewForDraft(){
 if(!draft||!bound)return null;
 const ids=draft.slots.map(w=>({...w,
  teamIndices:w.team.map(s=>Number(s.slice(1)))}));
 return {slots:ids};
}
function drawEnergy(container,source){
 if(!container)return;
 container.replaceChildren();
 const partial=source?.stage==='F5_REMAINING_V119'||source?.kind==='F5_PARTIAL_PLAN_V119';
 const summary=mid.energySummary(source?.slots),full=summary.weekly;
 const values=full||(partial?summary.remaining:null);
 const labels=['きのみ期待エナジー','料理期待エナジー','スキル期待エナジー'];
 const keys=['berry','meal','skill'];
 const fmt=n=>Number.isFinite(n)&&n>=0?Math.round(n).toLocaleString('ja-JP'):'—';
 const whole=values?keys.map(k=>Math.round(values[k])):null;
 const total=whole?whole.reduce((a,b)=>a+b,0):partial?source?.expectedRemainingEnergy:source?.expectedEnergy;
 const heading=textNode('div',undefined,'forecast-heading');
 heading.append(textNode('span',partial&&!full?'残期間予測総エナジー':'週間予測総エナジー'),
  textNode('b',fmt(total),'forecast-total'));
 container.append(heading);
 if(whole&&total>0){
  const bar=textNode('div',undefined,'forecast-bar');bar.setAttribute('aria-hidden','true');
  for(let i=0;i<3;i++){
   const part=textNode('span',undefined,'forecast-kind-'+keys[i]);part.style.flexGrow=String(whole[i]);bar.append(part);
  }
  container.append(bar);
 }
 for(let i=0;i<3;i++){
  const row=textNode('div',undefined,'forecast-row');
  row.append(textNode('span',labels[i],'forecast-label forecast-kind-'+keys[i]),textNode('b',whole?fmt(whole[i]):'—'));container.append(row);
 }
 if(source?.ingredientMagnetReferenceExpected>0)container.append(textNode('p',
  '食材ゲットS参考価値：'+fmt(source.ingredientMagnetReferenceExpected)+'（編成比較のみ・予測エナジーに含まない）','forecast-warning'));
 if(source?.ingredientMagnetUnpricedExpected>0)container.append(textNode('p',
  '食材ゲットSの一部は基礎データ未確認のため未評価','forecast-warning'));
 if(values?.meal>0)container.append(textNode('p','料理予測には余剰食材の追加投入分を含む場合があります。','forecast-warning'));
 container.hidden=false;
}
// View-only state: no persistence or planner mutation. Retain expansion on
// weekday changes, but reset for a new event, new adoption or page load.
function drawAdoptedEnergy(){
 const panel=q('e159-adopted-energy'),toggle=q('e161-energy-toggle');
 if(!panel||!toggle)return;
 const ready=['ADOPTED','STALE_ADOPTED'].includes(plan?.status);
 if(!ready||forecastOwner!==owner){forecastOwner=ready?owner:'';forecastExpanded=false;}
 toggle.hidden=q('week-content').hidden;
 toggle.disabled=!ready;
 toggle.setAttribute('aria-expanded',String(ready&&forecastExpanded));
 toggle.setAttribute('aria-label',ready&&forecastExpanded?'予測エナジーを非表示':'予測エナジーを表示');
 if(ready&&forecastExpanded)drawEnergy(panel,plan.plan);
 else{panel.hidden=true;panel.replaceChildren();}
}
function drawReview(){
 if(!draft)return;
 const note=q('review-dialog')?.querySelector('.review-note');
 drawEnergy(note,draft);
 const alignment=mealAlignment(draft,data);
 if(note&&alignment.status!=='ALIGNMENT_READY')
  note.append(textNode('p',mealAlignmentMessage(alignment),'forecast-warning'));
 if(note&&draft.officialEffectsExcluded)
  note.append(textNode('p','未確認のイベント効果あり','forecast-warning'));
 if(note&&draft.slots.some(slot=>slot.slot==='sleep'&&
  slot.team.some(id=>itemAt(Number(id.slice(1)))?.pokemon==='ダークライ')))
  note.append(textNode('p','ダークライのげんき低下は未評価','forecast-warning'));
 const unmodeled={'フワライド':'たくわえる','メタモン':'へんしん','トゲキッス':'ゆびをふる'};
 const present=new Set(draft.slots.flatMap(slot=>slot.team.map(id=>
  unmodeled[itemAt(Number(id.slice(1)))?.pokemon])).filter(Boolean));
 if(note&&present.size)note.append(textNode('p',[...present].join('・')+'は予測に未反映','forecast-warning'));
 const adopt=q('review-adopt');
 adopt.disabled=alignment.status!=='ALIGNMENT_READY';
  adopt.textContent='この作戦を採用';
 nav('review-day-nav',reviewDay,day=>{reviewDay=day;drawReview();});
 drawSlots(q('review-slots'),viewForDraft(),reviewDay);
}
// Move the same primary control, not a duplicate. Keep necessary warnings
// available even outside a hidden weekly card without an extra card.
function placeWeekControls(visible,adopted){
 const week=q('week-content'),primary=q('e3-primary'),warning=q('e3-warning');
 const body=q('week-plan-body'),heading=week.querySelector('.section-head');
 week.hidden=!visible;body.hidden=!adopted;
 if(adopted){
  if(week.lastElementChild!==primary)week.append(primary);
 }else if(heading.nextElementSibling!==primary)heading.after(primary);
 if(visible){
  if(body.previousElementSibling!==warning)body.before(warning);
 }else if(warning.parentElement===week)week.before(warning);
}
// Reuse the shared F4-B JST game-week clock and the existing diagnostic
// instant. Its start is 04:00, independent of the 00:00 sleep-slot boundary.
// A different event or game day selects today once, not on every redraw.
function syncTargetDay(sel=selected()){
 if(!sel||!deps.weekClock.validWeek(sel.weekStart)){
  dayOwner='';dayClockKey=null;return false;
 }
 const clock=deps.weekClock.build(sel.weekStart,instant());
 if(clock.status!=='TIMELINE_READY')return false;
 const day=clock.phase==='DURING'?
  Math.floor((Date.parse(clock.asOf)-Date.parse(clock.startsAt))/86400000):null;
 const key=day!==null?day:clock.phase==='BEFORE'?'BEFORE':'OUTSIDE';
 const scope=JSON.stringify([sel.weekStart,sel.id]);
 if(dayOwner===scope&&dayClockKey===key)return false;
 dayOwner=scope;dayClockKey=key;
 // An ended/unrelated week is history, not the current weekday.
 const next=day!==null?day:key==='BEFORE'?0:targetDay;
 if(targetDay===next)return false;
 targetDay=next;return true;
}
function drawAdoptedDay(){
 q('day-label').textContent=DAYS[targetDay]+'曜日';
 q('day-date').textContent=dateOf(targetDay);
 nav('day-nav',targetDay,day=>{syncTargetDay();targetDay=day;drawAdoptedDay();});
 drawSlots(q('slots'),plan,targetDay);
}
// Date-only updates must not run synchronize(), adopt, write storage,
// refresh notifications or dismiss a modal/unsaved preparation skill edit.
function refreshAdoptedDay(){
 const sel=selected();
 if(!sel||sel.weekStart!==data?.weekStart||sel.id!==data?.eventId||
    !['ADOPTED','STALE_ADOPTED'].includes(plan?.status))return;
 if(syncTargetDay(sel))drawAdoptedDay();
}
function drawAdopted(){
 if(!['ADOPTED','STALE_ADOPTED'].includes(plan?.status))return;
 const stale=plan.status==='STALE_ADOPTED';
 // Real adoption is the sole rendered source. Preserve E7's compact
 // collapsed-event card; do not reopen it on every legacy render.
 const main=doc.querySelector('main'),details=q('event-details');
 if(main)main.dataset.hasProposed='true';
 if(details&&collapsedRealEvent!==owner){details.open=false;collapsedRealEvent=owner;}
 placeWeekControls(true,true);
 const stockLink=q('e3-update-stock');
 if(stockLink)stockLink.hidden=data?.clock?.phase!=='DURING';
 const button=q('e3-next'),card=q('e3-primary');
 const showSkillControl=Boolean(bound&&skillScope(data));
 card.hidden=!stale;button.hidden=!stale;
 showBreakfast(data,false);
 showSkills(data,showSkillControl);
 if(stale){
  button.textContent='作戦を再提案';
  button.dataset.action=data?.clock?.phase==='DURING'?'F5_REPROPOSE':'F4C_REPROPOSE';
  button.disabled=data?.clock?.phase==='ENDED'||pending||!bound;
  flash(error||(data?.clock?.phase==='DURING'?
   '準備で在庫を更新してから、残り期間の作戦を再提案してください。':
   ''),Boolean(error));
 }else flash(error,Boolean(error));
 const footer=q('e6-footer-plan');
 if(footer)footer.dataset.reproposal=String(stale);
 q('current-state-title').textContent='週間編成';
 drawAdoptedDay();
 // No unverified weekly energy exposed as an authoritative figure.
 q('e4-result-energy').hidden=true;
 drawAdoptedEnergy();
}
function renderEffective(){
 const sel=selected(),button=q('e3-next'),card=q('e3-primary');
 syncTargetDay(sel);
 if(!sel||!data||sel.weekStart!==data.weekStart||sel.id!==data.eventId){
  placeWeekControls(false,false);card.hidden=true;button.hidden=true;
  showBreakfast(data,false);showSkills(data,false);drawAdoptedEnergy();
  flash(sel&&data?.status==='BLOCKED'?(data.message||error):'',true);
  return;
 }
 if(['ADOPTED','STALE_ADOPTED'].includes(plan?.status)){
  drawAdopted();return;
 }
 const can=data.status==='CONTEXT_READY'&&
  ['BEFORE','DURING'].includes(data.clock.phase)&&!!bound;
 // Never bypass E7 condition validation when the player has unsaved edits.
 const setup=['SELECT_EVENT','SET_EVENT','SET_INVENTORY'].includes(button.dataset.action);
 const visible=can&&!setup;
 placeWeekControls(visible,false);
 card.hidden=!visible;button.hidden=!visible;
 showBreakfast(data,visible);showSkills(data,visible);drawAdoptedEnergy();
 if(!visible){
  if(data.clock?.phase==='ENDED')flash('');
  else if(error)flash(error,true);
  else if(!setup)flash('イベント条件・在庫・ボックス・プレイヤー設定を確認してください。',true);
  else flash('');
  return;
 }
 q('current-state-title').textContent='週間編成';
 button.textContent=data.clock.phase==='DURING'?'残期間の作戦を提案':'作戦を提案';
 button.dataset.action='F4C_PROPOSE';
 button.disabled=pending;
 if(error)flash(error,true);
 else flash('');
}
function dataFingerprint(c){
 return JSON.stringify([c?.status,c?.eventId,c?.weekStart,c?.prepPreferenceRevision,c?.conditionRevision,
  c?.inventoryRevision,c?.clock?.phase,c?.openingPotExtra,c?.openingTastyExtra,c?.actualSkillOrigins,c?.breakfastStatus,
  c?.preparationSkillBasis,c?.autoSleep,c?.fields,c?.player,c?.savedBerrySetup,c?.previousCarryRevision,
  c?.privateBoxRows,localStorage.getItem(store.LEDGER),
  c?.autoSleep?null:localStorage.getItem(store.SLEEP_GLOBAL),
  localStorage.getItem(c?.eventId?store.key('plan',c.weekStart,c.eventId):'invalid'),
  localStorage.getItem(c?.eventId?store.key('sleep',c.weekStart,c.eventId):'invalid'),
  localStorage.getItem(c?.eventId?mid.key(c):'invalid')]);
}
async function models(){
 if(!modelPromise)modelPromise=Promise.all([
  '../f1/f1-b-target-source-v1.json','../f1/f1-b-help-traits-v1.json'
 ].map(async url=>{
  const res=await fetch(url,{cache:'no-store'});
  if(!res.ok)throw Error('固定原典の読込に失敗しました');return res.json();
 })).then(([snapshot,traits])=>({snapshot,traits})).catch(e=>{modelPromise=null;throw e;});
 return modelPromise;
}
async function synchronize(force=false){
 const id=++readToken,c=ctx(),sel=selected();
 if(c.status!=='CONTEXT_READY'){
  if(id!==readToken)return;
  data=c;bound=null;plan=null;sleep=null;eligibleIndices=new Set();lastKey='';owner='';
  if(sel&&sel.id)error=c.message||'実ボックスの計算条件を確認してください。';
  renderEffective();return;
 }
 const key=dataFingerprint(c),newOwner=c.weekStart+':'+c.eventId;
 if(!force&&key===lastKey&&bound&&data?.status==='CONTEXT_READY'){
  data=c;renderEffective();return;
 }
 try{
  const mods=await models();
  const refs=await store.identities(localStorage,c.privateBoxRows,{
   identity:deps.identity,crypto:deps.crypto
  });
  if(id!==readToken)return;
  if(refs.status!=='IDENTITIES_READY'){
   data=c;owner=newOwner;plan=null;bound=null;sleep=null;eligibleIndices=new Set();error=refs.reason;
   renderEffective();return;
  }
  // A stable Box ID proves identity, NOT F1 legality or numerical support.
   // Use the exact F1-B adapter used by the proposal engine.
   const eligibility=deps.roster.adapt({items:c.privateBoxRows,
    camp:c.fields.camp,fieldBonus:c.player?.bonuses?.[c.fields.field],
    favoriteTypes:[]},{snapshot:mods.snapshot,traits:mods.traits,
    legal:deps.legal,rates:deps.rates,master:deps.master});
   const nextEligible=new Set(eligibility.status==='READY'?
    eligibility.profiles.map(p=>Number(p.id.slice(1))):[]);
   let adopted=store.readPlan(localStorage,c,refs,mods.snapshot.upstream.commit,
   deps.recipes,c.clock);
  const partial=mid.read(localStorage,c,refs,mods.snapshot.upstream.commit,
    deps.recipes,c.clock,store);
   if(['ADOPTED','STALE_ADOPTED','BLOCKED'].includes(partial.status))adopted=partial;
   // One-time restore of verified legacy event-owned 7-night settings.
   // The saved manual template itself is independent of the event/week.
   const nights=store.migrateSleep(localStorage,c,refs);
  // Explicit manual night changes invalidate a formerly adopted plan.
  if(['ADOPTED','STALE_ADOPTED'].includes(adopted.status)&&!c.autoSleep){
   const saved=nights.status==='SLEEP_READY'?nights.teams:null;
   const futureDays=deps.weekClock.editableSleepDays(c.clock);
   if(futureDays.length&&(!saved||adopted.slots.some(w=>w.slot==='sleep'&&futureDays.includes(w.day)&&w.teamIndices.length>0&&
    w.windowPhase!=='PAST_FORECAST_ONLY'&&w.windowPhase!=='ACTIVE_REMAINDER'&&
    (!saved[w.day]||w.teamIndices.join('|')!==saved[w.day].join('|')))))
    adopted={...adopted,status:'STALE_ADOPTED',reason:'MANUAL_SLEEP_CHANGED'};
  }
  // If an older saved plan used a known prior-Sunday lineup, do not
  // claim it was computed under the now-unknown carry policy.
  if(['ADOPTED','STALE_ADOPTED'].includes(adopted.status)&&
   adopted.plan?.previousWeekCarryUnknown!==true)
   adopted={...adopted,status:'STALE_ADOPTED',reason:'PREVIOUS_SUNDAY_INPUT_RETIRED'};
  if(id!==readToken)return;
  if(owner!==newOwner)draft=null;
  owner=newOwner;data=c;bound=refs;eligibleIndices=nextEligible;
  plan=['ADOPTED','STALE_ADOPTED'].includes(adopted.status)?adopted:null;
  sleep=nights.status==='SLEEP_READY'?nights.teams:Array.from({length:7},()=>null);
  error=adopted.status==='BLOCKED'?
   '採用済み作戦は保存条件またはボックスが変更されたため保護しました。再提案が必要です。':
   nights.status==='BLOCKED'?'睡眠編成の実個体照合に失敗しました。':
   !c.autoSleep&&nights.status==='SLEEP_READY'&&nights.teams.some(team=>
    team&&team.some(i=>!nextEligible.has(i)))?
    '手動の睡眠編成に計算対象外の個体がいます。作戦を提案するには、その個体を入れ替えるか睡眠編成を自動にしてください。':
   eligibility.status!=='READY'?'睡眠編成用の合法個体判定ができません：'+eligibility.reason:'';
  lastKey=dataFingerprint(c);renderEffective();
 }catch(_){
  if(id!==readToken)return;
  data=c;bound=null;plan=null;eligibleIndices=new Set();error='計算原典またはボックス照合を確認できません。';
  renderEffective();
 }
}
function refresh(){void synchronize();}
async function preflight(allowDuring=false){
 if(!finishSkills(skillField))return null;
 const c=ctx();
 if(c.status!=='CONTEXT_READY'){error=c.message||c.reason;renderEffective();return null;}
 if(c.clock.phase!=='BEFORE'&&!(allowDuring&&c.clock.phase==='DURING')){
  error='現在の週ではこの操作を行えません。';renderEffective();return null;}
 await synchronize(true);
 if(!bound||data?.eventId!==c.eventId)return null;
 const now=ctx();
 if(now.status!=='CONTEXT_READY'||dataFingerprint(now)!==dataFingerprint(c)){
  error=now.status!=='CONTEXT_READY'?(now.message||'保存条件を確認してください。'):'イベント・在庫・ボックスが変更されました。もう一度提案してください。';
  renderEffective();return null;
 }
 return c;
}
async function propose(){
 if(ctx()?.clock?.phase==='DURING')return proposeDuring();
 if(pending)return;
 pending=true;error='';renderEffective();
 try{
  const c=await preflight();
  if(!c)return;
  const original=dataFingerprint(c),mods=await models();
  if(original!==dataFingerprint(ctx())){error='保存内容が変更されました。';return;}
  const pref=prepPreference(c);
  if(pref.status==='BLOCKED'){error=pref.reason;return;}
  if(!c.autoSleep&&sleep?.some(team=>team?.some(i=>!eligibleIndices.has(i)))){
   error='手動の睡眠編成に計算対象外の個体がいます。該当する個体を入れ替えるか、睡眠編成を自動にしてください。';return;
  }
  const o={manualNights:sleep,previousWeekSleepIndices:null,
   weeklyOptimization:true,prepPreference:pref.status==='READY'?pref:null};
  const result=auto.propose(c,o,{...deps,...mods});
  if(result.status!=='PROVISIONAL'){
   const reason={
    EX_EVENT_CONDITIONS_UNVERIFIED:'EXの好物きのみ3種と週替わり効果を確認してください。',
    EVENT_FAVORITE_BERRIES_UNKNOWN:'好みのきのみが未確定です。イベント条件を確認してください。',
    SPECIAL_TEAM_LIMIT:'睡眠編成の特別なポケモンを1匹までにしてください。',
    SLEEP_PARTIES_NOT_CONFIGURED:'睡眠編成の自動をONにするか、既存の睡眠編成で7晩を設定してください。',
    TWO_VERIFIED_HEALERS_MISSING:'ボックスに対象の全体回復ヒーラーが2匹必要です。',
    TWO_QUALIFIED_HEALERS_REQUIRED:'スキルLvや回復期待値が足りる全体回復ヒーラーを2匹以上用意してください。弱い個体は自動採用しません。',
    HEALER_PAIR_RECOVERY_INSUFFICIENT:'主・副ヒーラーの回復期待値が不足しています。スキルLvや個体構成を確認してください。',
    FOUR_NON_HEALERS_MISSING:'ボックスにヒーラー以外の個体が4匹必要です。',
    PLAYER_VALUES_UNCONFIRMED:'プレイヤー情報の鍋・バッグ・フィールドボーナスを確認してください。'
   }[result.reason]||('今回の条件では自動提案できません：'+result.reason);
   error=reason;return;
  }
  // Capture the saved plan when the review actually begins.
  draftPlanRaw=localStorage.getItem(store.key('plan',c.weekStart,c.eventId));
  draftFingerprint=original;draft=result;reviewDay=0;drawReview();q('review-dialog').showModal();
 }catch(_){error='実個体の計算に失敗しました。ボックス・在庫・設定を確認してください。';}
 finally{pending=false;renderEffective();}
}
async function proposeDuring(){
 if(pending)return;
 pending=true;error='';renderEffective();
 try{
  const c=await preflight(true);
  if(!c||c.clock.phase!=='DURING')return;
  const fingerprint=dataFingerprint(c),mods=await models();
   if(fingerprint!==dataFingerprint(ctx())){
    error='イベント・在庫・ボックスが変更されました。再提案してください。';return;
   }
   const pref=prepPreference(c);
   if(pref.status==='BLOCKED'){error=pref.reason;return;}
   const result=mid.reference(c,plan,bound,{...deps,...mods,
   auto,base:deps.baseCore,policy:deps.healerPolicy,store,storage:localStorage,
   initial:!plan,weeklyOptimization:true,manualNights:sleep,prepPreference:pref.status==='READY'?pref:null});
  if(result.status!=='PROVISIONAL'){
   error=refusalMessage(result,'propose');
   return;
  }
  draftFingerprint=fingerprint;draft=result;draftPlanRaw=null;
  reviewDay=Math.max(0,result.slots[result.anchorIndex].day);
  drawReview();q('review-dialog').showModal();
 }catch(_){error='残期間の再計算に失敗しました。現在庫・実個体・保存状態を確認してください。';}
 finally{pending=false;renderEffective();}
}
async function adopt(){
 if(!draft||pending||!bound)return;
 pending=true;error='';reviewError();q('review-adopt').disabled=true;
 try{
  const partial=draft.stage==='F5_REMAINING_V119';
  let c=await preflight(partial);
  if(!c)return;
   if(mealAlignment(draft,c).status!=='ALIGNMENT_READY'){
    error='料理と準備目標の条件が変更されました。作戦を再提案してください。';return;
   }
   if(c.weekStart!==draft.weekStart||c.eventId!==draft.eventId||
   c.conditionRevision!==draft.conditionRevision||
   c.inventoryRevision!==draft.inventoryRevision)
   {error='提案後に条件・在庫が更新されました。再提案してください。';return;}
  const mods=await models();
  const refs=bound;
  const latest=ctx();
  if(!draft||latest.status!=='CONTEXT_READY'||latest.clock.phase!==(partial?'DURING':'BEFORE')||
   draftFingerprint!==dataFingerprint(latest)){
   error=latest.status!=='CONTEXT_READY'?(latest.message||'保存条件を確認してください。'):'提案後に保存内容が変わりました。作戦を再提案してください。';return;
  }
  c=latest;
  const adopted=partial?mid.adopt(localStorage,c,draft,refs,
   mods.snapshot.upstream.commit,deps.recipes,c.clock,store,deps.master.ingredients):
   store.adopt(localStorage,c,draft,refs,
    mods.snapshot.upstream.commit,deps.recipes,c.clock,draftPlanRaw);
  if(adopted.status!=='ADOPTED'){error=refusalMessage(adopted,'adopt');return;}
  data=c;bound=refs;plan=adopted;draft=null;draftPlanRaw=null;forecastExpanded=false;
  q('review-dialog').close();lastKey='';
  await synchronize(true);
  if(plan?.status==='ADOPTED')root.PokeUI?.toast(partial&&Number.isInteger(adopted.plan?.firstAnchorIndex)&&
   adopted.plan.firstAnchorIndex===adopted.plan.anchorIndex?'残期間の作戦を採用しました':partial?
   '現在庫を基準に残期間の作戦を更新しました':'作戦を採用しました');
 }catch(_){error='実個体作戦を安全に保存できませんでした。';}
 finally{pending=false;q('review-adopt').disabled=false;renderEffective();
  if(error){flash(error,true);reviewError(error);}}
}
// The sleep editor has its own fresh Box session, independent of planner readiness.
const sleepAuto=()=>q('auto-sleep')?.getAttribute('aria-checked')==='true';
const sleepContext=()=>bridge.readSleepContext(localStorage,deps,instant());
const sleepSelectedKey='pokesleep-strategy-u3-e3-v1:selected';
const sleepBoxKey='pokesleep-strategy-e7-box-v1';
function sleepSignature(c){
 return JSON.stringify([c?.status,c?.weekStart,c?.eventId,c?.clock?.phase,
  sleepAuto(),localStorage.getItem(sleepSelectedKey),localStorage.getItem(sleepBoxKey),
  localStorage.getItem(store.LEDGER),localStorage.getItem(store.SLEEP_GLOBAL)]);
}
function sleepNotice(message){
 q('edit-error').textContent=message;root.PokeUI?.toast(message,true);
}
function closeSleepSession(){
 ++sleepReadToken;sleepBusy=false;sleepSession=null;editPicks=[];editFingerprint='';
 for(const id of ['edit-dialog','sleep-dialog'])if(q(id)?.open)q(id).close();
}
function sleepSnapshotCurrent(c=sleepContext()){
 return !!sleepSession&&!!sleepSession.refs&&c.status==='SLEEP_CONTEXT_READY'&&
  !sleepAuto()&&sleepSession.signature===sleepSignature(c);
}
function sleepCurrent(){
 const c=sleepContext();
 return sleepSnapshotCurrent(c)&&deps.weekClock.editableSleepDays(c.clock).includes(sleepDay);
}
function sleepWeek(c){
 if(c.weekStart)return c.weekStart;
 const now=new Date(Date.parse(instant())+9*3600000);
 now.setUTCDate(now.getUTCDate()+(8-now.getUTCDay())%7);
 return now.toISOString().slice(0,10);
}
function drawSleep(){
 const s=sleepSession;if(!s)return;
 q('sleep-title').textContent='睡眠編成';
 nav('sleep-day-nav',sleepDay,d=>{sleepDay=d;drawSleep();},sleepWeek(s.c));
 const target=q('sleep-team-preview');target.replaceChildren();
 const chosen=s.teams?.[sleepDay];
 if(chosen)for(const i of chosen)target.append(realAvatar(i,s.c.privateBoxRows,()=>sleepSnapshotCurrent()));
 else target.append(textNode('p',s.problem||'この夜の睡眠編成は未設定です。','hint'));
 root.PokeSprite?.enhance(target);
 const c=sleepContext();
 const days=sleepSnapshotCurrent(c)?deps.weekClock.editableSleepDays(c.clock):[];
 q('sleep-change').disabled=!days.includes(sleepDay);
 q('sleep-copy').disabled=!days.length||!chosen;
 q('sleep-copy').textContent=days.length>0&&days.length<7?
  'この5匹を未開始の'+days.length+'晩に設定':'この5匹を全7晩に設定';
}
async function openSleep(){
 if(sleepAuto()||sleepBusy)return;
 closeSleepSession();
 const token=++sleepReadToken;sleepBusy=true;
 q('sleep-team-preview').replaceChildren(textNode('p','ボックスを確認中…','hint'));
 q('sleep-day-nav').replaceChildren();q('sleep-change').disabled=true;q('sleep-copy').disabled=true;
 q('sleep-dialog').showModal();
 try{
  const c=sleepContext();
  if(c.status!=='SLEEP_CONTEXT_READY'){
   sleepSession={c:{clock:{phase:'ENDED'}},refs:null,teams:[],problem:c.message||'ボックスを確認できません。'};
   drawSleep();return;
  }
  const empty=()=>Array.from({length:7},()=>null);
  if(!c.privateBoxRows.length){
   sleepSession={c,refs:null,teams:empty(),problem:'ボックスにポケモンが登録されていません。'};
   drawSleep();return;
  }
  const raw=localStorage.getItem(sleepBoxKey),selection=localStorage.getItem(sleepSelectedKey);
  const refs=await store.identities(localStorage,c.privateBoxRows,{identity:deps.identity,crypto:deps.crypto});
  if(token!==sleepReadToken||!q('sleep-dialog').open)return;
  if(raw!==localStorage.getItem(sleepBoxKey)||selection!==localStorage.getItem(sleepSelectedKey)||sleepAuto()){
   closeSleepSession();sleepNotice('ボックスまたはイベントが変更されました。開き直してください。');return;
  }
  if(refs.status!=='IDENTITIES_READY'){
   sleepSession={c,refs:null,teams:empty(),problem:'実個体を照合できません。ボックスを確認してください。'};
   drawSleep();return;
  }
  const nights=store.migrateSleep(localStorage,c,refs);
  const signature=sleepSignature(c);
  // Fixed original-data fetch is OPTIONAL for sleep display/editing. A slow
  // or offline calculation model may delay advisory badges, never the Box.
  const session={c,refs,eligible:null,signature,globalRaw:localStorage.getItem(store.SLEEP_GLOBAL),teams:nights.teams||empty(),
   problem:nights.status==='BLOCKED'?'保存済み睡眠編成を照合できません。個体を選び直してください。':''};
  sleepSession=session;sleepDay=deps.weekClock.editableSleepDays(sleepContext().clock)[0]??0;drawSleep();
  void models().then(mods=>{
   if(token!==sleepReadToken||sleepSession!==session||!sleepSnapshotCurrent())return;
   const result=deps.roster.adapt({items:c.privateBoxRows,camp:false,fieldBonus:0,favoriteTypes:[]},
    {snapshot:mods.snapshot,traits:mods.traits,legal:deps.legal,rates:deps.rates,master:deps.master});
   if(result.status!=='READY')return;
   session.eligible=new Set(result.profiles.map(p=>Number(p.id.slice(1))));
   if(q('edit-dialog').open)for(const button of q('pick-grid').querySelectorAll('.pick-select')){
    const meta=button.querySelector('.pick-meta');
    if(meta&&!session.eligible.has(Number(button.dataset.id))&&!meta.querySelector('.sleep-ineligible'))
     meta.append(textNode('span','作戦計算対象外','hint sleep-ineligible'));
   }
  }).catch(()=>{});
 }catch(_){
  if(token!==sleepReadToken||!q('sleep-dialog').open)return;
  sleepSession={c:{clock:{phase:'ENDED'}},refs:null,teams:[],problem:'ボックスを読み込めません。'};
  drawSleep();
 }finally{if(token===sleepReadToken)sleepBusy=false;}
}
function drawEditor(){
 const s=sleepSession;if(!s?.refs)return;
 const grid=q('pick-grid');grid.replaceChildren();
 q('select-count').textContent=editPicks.length+' / 5';
 q('edit-save').disabled=editPicks.length!==5;
 q('edit-save').textContent='この夜を保存';
 const sorted=s.c.privateBoxRows.map((item,index)=>({item,index}))
  .sort((a,b)=>b.item.level-a.item.level||a.index-b.index);
 for(const {item,index:i} of sorted){
  const on=editPicks.includes(i),entry=textNode('div',undefined,'pick');
  entry.dataset.selected=String(on);
  const pic=textNode('button',undefined,'pick-status sprite-stage');
  pic.type='button';pic.setAttribute('aria-label',label(i,s.c.privateBoxRows)+'の個体詳細');
  pic.innerHTML=root.PokeSprite?.icon(item)||item.pokemon.slice(0,1);
  pic.addEventListener('click',()=>{if(sleepCurrent())showDetail(item);else sleepNotice('ボックスが変更されました。開き直してください。');});
  const choose=textNode('button',undefined,'pick-select');
  choose.type='button';choose.dataset.id=String(i);
  choose.setAttribute('aria-pressed',String(on));
  choose.setAttribute('aria-label',label(i,s.c.privateBoxRows)+(on?'を選択解除':'を選択'));
  choose.disabled=!on&&editPicks.length>=5;
  const meta=textNode('span',undefined,'pick-meta');
  meta.append(textNode('span','Lv.'+item.level,'pick-level'),
   textNode('span',label(i,s.c.privateBoxRows),'pick-name'));
  if(s.eligible&&!s.eligible.has(i))meta.append(textNode('span','作戦計算対象外','hint sleep-ineligible'));
  choose.append(meta,textNode('span',on?'✓':'','selected-check'));
  choose.addEventListener('click',()=>{
   if(!sleepCurrent()){sleepNotice('ボックスが変更されました。開き直してください。');return;}
   editPicks=on?editPicks.filter(v=>v!==i):[...editPicks,i];
   drawEditor();
  });
  entry.append(pic,choose);grid.append(entry);
 }
 root.PokeSprite?.enhance(grid);
}
function beginEdit(){
 if(!sleepCurrent()){sleepNotice('睡眠編成を開き直してください。');return;}
 editFingerprint=sleepSession.signature;
 editPicks=sleepSession.teams?.[sleepDay]?[...sleepSession.teams[sleepDay]]:[];
 q('edit-error').textContent='';
 q('edit-title').textContent=DAYS[sleepDay]+'曜日 · 睡眠編成';
 drawEditor();q('edit-dialog').showModal();
}
function saveNight(teams,fingerprint,changedDays){
 const s=sleepSession,c=sleepContext();
 if(!sleepSnapshotCurrent(c)||fingerprint!==s?.signature){
  sleepNotice('編集中に保存内容が変わりました。睡眠編成を開き直してください。');return false;
 }
 const days=deps.weekClock.editableSleepDays(c.clock);
 if(!Array.isArray(changedDays)||!changedDays.length||changedDays.some(d=>!days.includes(d))){
  sleepNotice('睡眠枠が開始済みになりました。未開始の夜を選び直してください。');drawSleep();return false;
 }
 // A deliberate full replacement may repair an ambiguous legacy template.
 // Partial edits must preserve all untouched opaque stable IDs.
 if(changedDays.length===7)changedDays=undefined;
 const saved=store.saveSleep(localStorage,c,s.refs,teams,{changedDays,expectedRaw:s.globalRaw});
 if(saved.status!=='SLEEP_SAVED'){
  sleepNotice('睡眠編成を保存できませんでした：'+saved.reason);return false;
 }
 const restored=store.readSleep(localStorage,c,s.refs);
 s.teams=restored.teams||teams;
 s.problem=restored.status==='BLOCKED'?'保存済み睡眠編成を照合できません。個体を選び直してください。':'';
 s.globalRaw=localStorage.getItem(store.SLEEP_GLOBAL);
 s.signature=sleepSignature(c);draft=null;lastKey='';
 void synchronize(true);return true;
}
function saveEdit(){
 if(!sleepSession||editPicks.length!==5||new Set(editPicks).size!==5)return;
 const teams=sleepSession.teams.map(x=>x?[...x]:null);
 teams[sleepDay]=[...editPicks];
 if(saveNight(teams,editFingerprint,[sleepDay])){
  q('edit-dialog').close();drawSleep();root.PokeUI?.toast('睡眠編成を保存しました');
 }
}
async function copyNights(){
 const c=sleepContext();
 if(!sleepSnapshotCurrent(c))return;
 const s=sleepSession,fingerprint=s.signature,current=s.teams?.[sleepDay];if(!current)return;
 const days=deps.weekClock.editableSleepDays(c.clock);
 if(!days.length)return;
 const shouldCopy=days.some(d=>JSON.stringify(s.teams[d])!==JSON.stringify(current));
 if(shouldCopy&&!(await root.PokeUI.confirm(
  'この5匹を未開始の'+days.length+'晩すべてに設定しますか？',{
   title:'睡眠編成を一括設定',okText:'設定する'})))return;
 if(sleepSession!==s)return;
 const teams=s.teams.map((row,d)=>days.includes(d)?[...current]:row?[...row]:null);
 if(saveNight(teams,fingerprint,days)){drawSleep();root.PokeUI?.toast(days.length+'晩に設定しました');}
}
const hijack=(id,fn,condition=()=>true)=>q(id)?.addEventListener('click',e=>{
 if(!condition())return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 void fn();
},true);
// Keep E7's approved event-selection and event-save clicks untouched.
hijack('e3-next',async()=>{
 const action=q('e3-next')?.dataset.action;
 if(['F4C_PROPOSE','F4C_REPROPOSE','F5_REPROPOSE'].includes(action)&&
    data?.status==='CONTEXT_READY')return propose();
 // A selected event with missing Box/player/inventory must NEVER silently
 // fall back to the illustrative E7 mock proposal.
 error=data?.message||data?.reason||
  '実ボックスとイベント条件を登録してから作戦を提案してください。';
 flash(error,true);
},()=>['F4C_PROPOSE','F4C_REPROPOSE','F5_REPROPOSE','PROPOSE','REPROPOSE','RESUME_DRAFT']
 .includes(q('e3-next')?.dataset.action));
q('e161-energy-toggle')?.addEventListener('click',()=>{
 const sel=selected();
 if(!['ADOPTED','STALE_ADOPTED'].includes(plan?.status)||!sel||
    sel.weekStart!==data?.weekStart||sel.id!==data?.eventId)return;
 forecastExpanded=!forecastExpanded;drawAdoptedEnergy();
});
hijack('generate',propose);
hijack('review-adopt',adopt);
hijack('review-close',()=>{draft=null;draftPlanRaw=null;q('review-dialog').close();});
hijack('review-cancel',()=>{draft=null;draftPlanRaw=null;q('review-dialog').close();});
// No blocked-planner fallback to the old demo or its save key.
hijack('sleep-open',openSleep);
hijack('sleep-change',beginEdit);
hijack('sleep-copy',copyNights);
hijack('edit-save',saveEdit);
q('sleep-dialog')?.addEventListener('close',()=>{
 if(!q('sleep-dialog').open){++sleepReadToken;sleepBusy=false;sleepSession=null;editPicks=[];editFingerprint='';}
});
const realDrop=q('review-dialog');
if(realDrop)realDrop.addEventListener('close',()=>{
  reviewError();
 if(!plan||plan.status!=='ADOPTED'){draft=null;draftPlanRaw=null;}
});
doc.addEventListener('click',e=>{
 if(e.target?.closest?.('#event-save,#e7-cal-weeks,#auto-sleep,#e7-event-delete'))
  Promise.resolve().then(()=>synchronize(true));
},false);
root.addEventListener('storage',e=>{
 if(q('sleep-dialog')?.open&&(!e.key||[sleepBoxKey,sleepSelectedKey,store.LEDGER,store.SLEEP_GLOBAL].includes(e.key))){
  closeSleepSession();sleepNotice('保存内容が変更されました。睡眠編成を開き直してください。');
 }
 refresh();
});
// The shell already dispatches pageshow on plan-tab activation. The local
// minute check also covers standalone U3 and a continuously open PWA;
// visibility recovery covers Android timer throttling without a reload.
root.addEventListener('pageshow',()=>{refreshAdoptedDay();refresh();});
doc.addEventListener('visibilitychange',()=>{
 if(doc.visibilityState==='visible')refreshAdoptedDay();
});
root.setInterval(()=>{
 if(doc.visibilityState!=='hidden')refreshAdoptedDay();
},60000);
root.PokeF4CIntegratedUI=Object.freeze({refresh,
 status:()=>({context:data?.status||'NONE',identityReady:!!bound,
  eligibleCount:eligibleIndices.size,problem:error||''}),
 isAdopted:(e)=>
 !!plan&&['ADOPTED','STALE_ADOPTED'].includes(plan.status)&&
 e?.weekStart===data?.weekStart&&e?.id===data?.eventId});
void synchronize(true);
})(window);
