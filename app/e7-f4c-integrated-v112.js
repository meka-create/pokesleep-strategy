/* F4-C v112: ONE E7 Plan UI. No extra proposal card, healer selectors
 * or consent check. Owns real proposal/review/adoption/sleep modal only.
 * Legacy demo plans are preserved in storage, but never presented as real.
 */
(function(root){'use strict';
const doc=root.document,q=id=>doc.getElementById(id);
const store=root.PokeF4CRealStoreV112,mid=root.PokeF5MidweekV119;
if(!store.guardUndoScreen(root))return;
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
let reviewed=null;
let data=null,bound=null,modelPromise=null,plan=null,sleep=null,draft=null;
let draftPlanRaw=null,draftFingerprint='',editFingerprint='';
let targetDay=0,reviewDay=0,sleepDay=0,editPicks=[],pending=false;
// Volatile view state only: game day and event ownership are not saved.
let dayOwner='',dayClockKey=null;
let activeProposal=null,proposalSequence=0,boxRecovering=false;
let readToken=0,owner='',lastKey='',error='',sleepBusy=false,detailVersion=0;
let eligibleIndices=new Set();
let sleepSession=null,sleepReadToken=0;
let collapsedRealEvent='';
let forecastOwner='',forecastExpanded=false;
let differences=[];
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
   c.inventoryRevision,c.inventorySavedAt,c.inventoryValues,c.conditionRevision,c.clock?.phase,
   c.clock.phase==='DURING'?store.skillMealPeriod(c.clock.asOf):null]):null;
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
  const inputs={};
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
   inputs[key]=input;
  }
  wrap.append(button,popup);q('e161-energy-toggle')?.before(wrap);
  const issue=doc.createElement('p');
  issue.setAttribute('role','alert');issue.hidden=true;
  issue.style.cssText='margin:4px 0 0;color:#ffb5b5;max-width:190px;white-space:normal';
  popup.append(issue);
  const field={wrap,button,popup,inputs,actualHint,scope:null,dirty:new Set(),issue};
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
   inputs[key].addEventListener('input',()=>{field.refused=false;field.dirty.add(key);});
   inputs[key].addEventListener('change',()=>{if(!popup.hidden&&!field.refused)commitSkills(field,[key]);});
  }
  doc.addEventListener('pointerdown',e=>{
   if(popup.hidden||wrap.contains(e.target))return;
   if(e.target.closest('#e3-next')){
    field.refused=!finishSkills(field);
    return;
   }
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
  field.actualHint.hidden=!actual;
  for(const [key,input] of Object.entries(field.inputs)){
   input.required=!actual;
   input.placeholder=actual?'自動':'';
   if(field.dirty.has(key))continue;
   input.value=values[key]===null?'':String(values[key]);
  }
 }
 const validSkillInput=input=>input.validity.valid&&
  (input.value===''?!input.required:/^\d+$/.test(input.value));
 function dismissSkills(field){
  if(field.popup.hidden)return;
  for(const key of field.dirty)if(!validSkillInput(field.inputs[key]))field.dirty.delete(key);
  if(!commitSkills(field,[...field.dirty]))return;
  closeSkills(field);
 }
 function commitSkills(field,keys){
  const c=ctx();
  if(field.wrap.hidden||!field.scope||field.scope!==skillScope(c)){
   showSkills(c,false);void synchronize(true);return false;
  }
  keys=keys.filter(k=>field.dirty.has(k));
  if(!keys.length)return !field.dirty.size;
  const saved=store.readSkills(localStorage,c),next={...saved};
  for(const key of keys){
   const input=field.inputs[key];
   if(!validSkillInput(input)){input.reportValidity();return false;}
   next[key]=input.value===''?null:input.valueAsNumber;
  }
  const changed=keys.filter(k=>saved[k]!==next[k]);
  const result=changed.length?store.saveSkills(localStorage,c,next,changed):{status:'SAVED'};
  const read=store.readSkills(localStorage,c);
  if(result.status!=='SAVED'||keys.some(k=>read[k]!==next[k])){
   const detail=mid.anchorIssue(c.clock,Date.parse(c.inventorySavedAt));
   field.issue.textContent='未保存。'+(result.reason==='PREP_SKILLS_INVENTORY_REQUIRED'?
    (detail?.inventoryIssue==='AGE_EXCEEDED'?'在庫保存から30分を超えました。':'現在の枠の在庫が必要です。')+
    '準備タブで現在庫を保存してください。':result.reason==='PREP_SKILLS_OBSERVATION_NEWER'?
    '新しい実績があります。在庫を確認してください。':'保存できません。保存容量と入力を確認してください。');
   field.issue.hidden=false;
   return false;
  }
  keys.forEach(k=>field.dirty.delete(k));
  if(!field.dirty.size)field.issue.hidden=true;
  fillSkills(field,c);
  if(!changed.length)return true;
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
  if(changed||!scope){
   closeSkills(field);field.dirty.clear();field.issue.hidden=true;field.refused=false;
  }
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
const ctx=(storage=localStorage)=>{
 const c=bridge.readContext(storage,deps,instant());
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
  ADOPTION_SPECIAL_TEAM_LIMIT:'新しい編成に特別なポケモンが複数います。編成を確認して再提案してください。',
  ADOPTION_TEAM_UNVERIFIED:'採用する編成を現在のボックスと照合できません。再提案してください。',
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
  F5_SKILL_HISTORY_CONFLICT:'保存済みの経過予測が、現在の計算による回収区間全体の予測を超えています。採用済みの作戦を保護するため、再提案を停止しました。次の回収時間帯に切り替わった後、現在庫を確認・保存して、もう一度再提案してください。',
  F5_MIXED_MEAL_DEPENDENCE:'変更前後の鍋拡張と料理チャンスの同時発動を正しく評価できません。次の回収後に現在庫と両方の実績を確認・保存して、再提案してください。',
  F5_SKILL_HISTORY_UNVERIFIED:'保存済みの経過予測と現在の計算条件・回収区間を照合できないため、再提案を停止しました。次の回収時間帯に切り替わった後、現在庫を確認・保存して、もう一度再提案してください。',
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
 const issue=deps.m1Lite.eventIssue(result);
 if(issue)return issue;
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
 const week=q('week-content'),primary=q('e3-primary'),button=q('e3-next'),body=q('week-plan-body');
 // Keep the existing live region and warning text. Only adopted re-proposal
 // errors belong immediately after the bottom action row.
 const below=Boolean(msg&&bad&&!week.hidden&&!primary.hidden&&!button.hidden&&
  !body.hidden&&['F4C_REPROPOSE','F5_REPROPOSE'].includes(button.dataset.action));
 if(below){
  if(primary.nextElementSibling!==warning)primary.after(warning);
 }else if(!week.hidden){
  if(body.previousElementSibling!==warning)body.before(warning);
 }else if(warning.parentElement===week)week.before(warning);
 warning.hidden=!msg;warning.textContent=msg||'';
 warning.dataset.error=String(bad);
}
function label(i,rows=data?.privateBoxRows){
 const row=rows?.[i];
 return row?(row.nickname||row.pokemon):'未設定';
}
function itemAt(i,rows=data?.privateBoxRows){return rows?.[i]||null;}
function historicalAvatar(item){
 if(!item)return textNode('span','個体情報なし','hint');
 const tile=textNode('div',undefined,'mon');
 const sprite=textNode('span',undefined,'avatar sprite-stage');
 sprite.style.setProperty('--tone',root.PokeE7PokemonDetail?.tone(item.pokemon)||'#8ca3b8');
 if(root.PokeSprite)sprite.innerHTML=root.PokeSprite.icon(item);
 else sprite.textContent=item.pokemon.slice(0,2);
 sprite.setAttribute('role','img');sprite.setAttribute('aria-label',item.pokemon);
 tile.append(textNode('span','Lv.'+item.level,'mon-level'),sprite,
  textNode('span',item.nickname||item.pokemon,'mon-name'));
 return tile;
}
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
const adviceRows=new WeakMap();
function drawSlots(parent,visible,day){
 parent.replaceChildren();if(!visible)return;
 const known=recipesMap(),rows=visible.slots.slice(1+day*4,5+day*4);
 // Compute from the selected plan only. No live inventory, future harvest,
 // user data or saved plan mutation is involved in reserve quantities.
 const reserve=visible.history?null:root.PokeM2MealReservesV129?.build(visible.slots,deps.recipes);
 for(const [offset,w] of rows.entries()){
  const section=textNode('section',undefined,'slot');section.dataset.slot=w.slot;
  const heading=textNode('div',undefined,'slot-head');
  heading.append(textNode('span',({
    morning:'07:30–12:00',noon:'12:00–18:00',
    evening:'18:00–0:00',sleep:'睡眠枠'
   })[w.slot]||w.slot,'slot-title'));section.append(heading);
  const lineup=textNode('div',undefined,'mini-roster');
  if(1+day*4+offset<=visible.protectedThrough){
   w.teamIndices.forEach((_,i)=>lineup.append(historicalAvatar(store.displayAt(visible.plan,1+day*4+offset,i,visible.displayRoot))));
  }else if(visible.history||visible.frozen){
   w.teamIds.forEach((_,i)=>lineup.append(historicalAvatar(store.displayAt(visible.plan,1+day*4+offset,i,visible.displayRoot))));
  }else for(const [i,index] of w.teamIndices.entries()){
   const snapshot=visible.protectedThrough!==undefined?null:store.displayAt(visible.plan,1+day*4+offset,i,visible.displayRoot),current=itemAt(index);
   const changed=snapshot&&Object.keys(snapshot).some(k=>snapshot[k]!==(current?.[k]??null));
   lineup.append(changed?historicalAvatar(snapshot):realAvatar(index));
  }
  section.append(lineup);
  if(w.slot!=='sleep'){
   const name=w.recipeId?(known.get(w.recipeId)||'未照合レシピ'):
    w.windowPhase==='PAST_FORECAST_ONLY'&&!w.teamIndices.length?'未評価':'料理なし';
   const notes=doc.createDocumentFragment();
   if(!visible.history&&w.potChance>0){
    const pct=Math.round(w.potChance*100);
    notes.append(textNode('p',w.potChance===1?'鍋拡張が必要。調理前にゲーム内の容量を確認してください。':
     '鍋容量の成立見込み '+(pct===0?'1%未満':pct===100?'99%超':pct+'%')+'。容量不足ならこの料理を見送る想定。','hint'));
   }
   // Past and active F5 windows are unobserved forecasts, not a safe
   // current meal decision. Display advisory reserves only for future
   // windows or a pre-event full-week proposal.
   // Optional capacity-only preview when the PREVIOUS collected party has
   // a verified Cooking Power-Up S individual. Never infer actual casts.
   if(!visible.history&&w.recipeId&&w.windowPhase!=='PAST_FORECAST_ONLY'&&
    w.windowPhase!=='ACTIVE_REMAINDER'&&
    root.PokeM2PotScenariosV130?.evaluate){
    const idx=1+day*4+offset;
    const prior=visible.slots[idx-1]?.teamIndices||[];
    const priorRows=visible.protectedThrough!==undefined&&idx-1<=visible.protectedThrough?
     prior.map(i=>reviewed.binding.rows[i]):visible.plan&&visible.protectedThrough===undefined?
      adviceRows.get(visible)?.[idx-1]??[]:prior.map(i=>data?.privateBoxRows?.[i]);
    const event=deps.m1Lite?.event?.(data,deps.master);
    const skill='Cooking Power-Up S',maxLevel=deps.skillValues?.maxLevel?.(skill);
    const levels=event?.status==='EVENT_READY'?priorRows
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
  parent.append(section);
 }
 root.PokeSprite?.enhance(parent);
}
function viewForDraft(){
 if(!draft||!bound)return null;
 const ids=draft.slots.map(w=>({...w,
  teamIndices:w.team.map(s=>Number(s.slice(1)))}));
 const prior=reviewed?.binding?.previous;
 return {slots:ids,plan:prior?.plan,displayRoot:prior?.displayRoot,protectedThrough:reviewed?.binding?.index};
}
function eventReferenceNote(keys,previous=false){
 if(!Array.isArray(keys)||!keys.length)return '';
 return (previous?'過去・活動中の予測に参考計算を含みます。':'参考計算。')+
  deps.m1Lite.omissionNames(keys)+'は未反映です。軽量計算で評価できないため、編成や予測エナジーに差が出ることがあります。';
}
function planningEventNote(c){
 if(c?.status!=='CONTEXT_READY')return '';
 const evaluated=deps.m1Lite.event(c,deps.master);
 return deps.m1Lite.eventIssue(evaluated)||eventReferenceNote(evaluated.unmodeled);
}
function drawEnergy(container,source){
 if(!container)return;
 container.replaceChildren();
 const partial=source?.stage==='F5_REMAINING_V119'||source?.kind==='F5_PARTIAL_PLAN_V119';
 const summary=mid.energySummary(source?.slots,source),full=summary.weekly;
 const values=full||(partial?summary.remaining:null);
 const labels=['きのみ期待エナジー','料理期待エナジー','スキル期待エナジー'];
 const keys=['berry','meal','skill'];
 const fmt=n=>Number.isFinite(n)&&n>=0?Math.round(n).toLocaleString('ja-JP'):'—';
 const whole=values?keys.map(k=>Math.round(values[k])):null;
 const hasLedger=source?.slots?.some(w=>w&&Object.hasOwn(w,'energyForecast'));
 const total=whole?whole.reduce((a,b)=>a+b,0):hasLedger?null:partial?source?.expectedRemainingEnergy:source?.expectedEnergy;
 const heading=textNode('div',undefined,'forecast-heading');
 heading.append(textNode('span',partial&&!full?'残期間予測総エナジー':'週間予測総エナジー'),
  textNode('b',fmt(total),'forecast-total'));
 container.append(heading);
 const prior=source?.priorEventOmissions?.filter(key=>!source.eventOmissions?.includes(key));
 for(const message of [eventReferenceNote(source?.eventOmissions),eventReferenceNote(prior,true)]){
  if(message)container.append(textNode('p',message,'forecast-warning'));
 }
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
 if(source?.ingredientMagnetUnpricedExpected>0)container.append(textNode('p',
  '食材ゲットSの一部は基礎データ未確認のため未評価','forecast-warning'));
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
 adopt.textContent=draft.eventOmissions?.length?'未反映の補正を了承して採用':'この作戦を採用';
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
  if(week.lastElementChild!==primary&&!(primary.nextElementSibling===warning&&week.lastElementChild===warning))week.append(primary);
 }else if(heading.nextElementSibling!==primary)heading.after(primary);
 // flash() places the existing live region after the action state is finalized.
 if(!visible&&warning.parentElement===week)week.before(warning);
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
 const stale=differences.length>0&&!plan.history;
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
  button.disabled=pending||!bound||Boolean(plan.frozen&&data?.clock?.phase==='DURING');
  const anchorProblem=data?.status==='CONTEXT_READY'&&data.clock.phase==='DURING'?
   mid.anchorIssue(data.clock,Date.parse(data.inventorySavedAt)):null;
  flash(error||(anchorProblem?refusalMessage(anchorProblem,'propose'):planningEventNote(data)),
   Boolean(error||anchorProblem));
 }else flash(error||eventReferenceNote(plan.plan.eventOmissions)||eventReferenceNote(plan.plan.priorEventOmissions,true),Boolean(error));
 q('current-state-title').textContent='週間編成';
 drawAdoptedDay();
 // No unverified weekly energy exposed as an authoritative figure.
 q('e4-result-energy').hidden=true;
 drawAdoptedEnergy();
}
async function frozenPlan(sel,clock,history=false){
 const c={weekStart:sel.weekStart,eventId:sel.id};
 const original=val(store.key('plan',c.weekStart,c.eventId));
 const partial=val(mid.key(c));
 let saved=partial??original;
 if(!saved||saved.weekStart!==c.weekStart||saved.eventId!==c.eventId)return null;
 const recipes=history&&Array.isArray(saved.slots)?saved.slots.flatMap(w=>
  /^[a-z][a-z0-9_]{0,79}$/.test(w?.recipeId||'')?[{id:w.recipeId}]:[]):deps.recipes;
 const invalid=partial?
  (partial.rootPlanRevision!==(original?.revision??null)||mid.shape(partial,clock,recipes)):
  store.planSourcesReason(original,clock,recipes);
 if(invalid)return null;
 if(history&&!Object.hasOwn(saved,'displayTeams')){
  const rows=val('pokesleep-strategy-e7-box-v1')?.items;
  const verified=rows?.length?store.historicalIdentity(await store.verifyExistingIdentities(localStorage,rows,deps)):null;
  saved={...saved,...store.displaySnapshot(saved.slots,verified)};
 }
 return {status:'ADOPTED',history,frozen:true,plan:saved,displayRoot:partial?original:null,
  slots:saved.slots.map(w=>({...w,teamIndices:[]}))};
}
const canonicalInput=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const boxBases=new WeakMap();
async function inputBasis(c,refs){
 const template=val(store.SLEEP_GLOBAL);
 if(refs&&!boxBases.has(refs))boxBases.set(refs,store.boxBasis(refs,deps.crypto,deps.rates));
 return {
  box:refs?await boxBases.get(refs):null,exclusions:refs?.exclusionKey,
  stock:canonicalInput(c.inventoryValues),
  inventoryAt:c.inventorySavedAt,
  event:canonicalInput([c.fields,c.savedBerrySetup??null]),
  player:canonicalInput([c.player?.pot,c.player?.bag,c.player?.bonuses?.[c.fields.field]]),
  fieldName:c.fields.field,
  mode:c.autoSleep,
  sleep:template?.teams??null,
  prepPot:c.preparationSkillBasis?.[1],
  prepTasty:c.preparationSkillBasis?.[2],
  pot:canonicalInput([c.openingPotExtra,c.actualSkillOrigins?.potExtra??null]),
  tasty:canonicalInput([c.openingTastyExtra,c.actualSkillOrigins?.tastyExtra??null]),
  preference:(()=>{
   if(!c.prepPreferenceRevision)return null;
   try{
    const p=JSON.parse(c.prepPreferenceRevision);
    return canonicalInput([p.categories,p.selectedRecipes,p.allocatedMeals]);
   }catch(_){return c.prepPreferenceRevision;}
  })()
 };
}
const futureDays=c=>deps.weekClock.editableSleepDays(c.clock);
const inputLabels={box:'ボックス',stock:'食材在庫',event:'イベント条件',player:'プレイヤー情報',
 mode:'睡眠編成モード',sleep:'睡眠編成',prepPot:'開始前の鍋拡張',prepTasty:'開始前の料理チャンス',
 pot:'鍋拡張',tasty:'料理チャンス',preference:'備蓄設定'};
const playerKey='pokesleep-strategy-e7-player-v1';
const raw=k=>localStorage.getItem(k);
function eventInputKeys(c){
 const suffix=c.weekStart+':'+encodeURIComponent(c.eventId);
 const preferences=prepKey(c),base='pokesleep-strategy-u3-e3-v1:'+suffix+':';
 return {settings:base+'plan',conditions:base+'conditions',preferences,
  stock:deps.scope.scopedKey(c.weekStart,c.eventId),prep:store.key('prep-skills',c.weekStart,c.eventId),
  actual:store.key('actual-skills',c.weekStart,c.eventId),undo:store.key('undo',c.weekStart,c.eventId)};
}
function undoWriter(c){
 const keys=eventInputKeys(c);
 const setting=val(keys.settings);
 const local={settings:{eventInfo:setting?.eventInfo,autoSleep:setting?.autoSleep},
  stock:raw(keys.stock)??JSON.stringify(deps.scope.read(localStorage,c.weekStart,c.eventId)),
  conditions:raw(keys.conditions),preferences:raw(keys.preferences),
  prep:raw(keys.prep),actual:raw(keys.actual),inventoryAt:c.inventorySavedAt};
 const shared={boxCaptured:false,sleep:raw(store.SLEEP_GLOBAL),player:raw(playerKey)};
 const undoBefore=raw(keys.undo),sharedBefore=raw(store.SHARED_UNDO);
 return revision=>{
  const owner={version:1,eventId:c.eventId,weekStart:c.weekStart,revision};
  const older=[];
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(key===keys.undo||!key?.startsWith(store.PREFIX+'undo:'))continue;
   const saved=val(key),clock=deps.weekClock.build(saved?.weekStart,c.clock.asOf);
   if(clock.phase==='ENDED')older.push([key,raw(key),null]);
  }
  return [...older,[keys.undo,undoBefore,JSON.stringify({...owner,...local,phase:c.clock.phase,at:c.clock.asOf})],
   [store.SHARED_UNDO,sharedBefore,JSON.stringify({...owner,...shared,blocked:[]})]];
 };
}
const withinWindow=(clock,first,second)=>clock.windows.some(w=>
 [first,second].every(at=>Date.parse(w.startsAt)<=at&&at<Date.parse(w.endsAt)));
function undoOffer(){
 const sel=selected();
 if(!sel||!plan?.plan?.revision||!differences.length||
  sel.id!==data?.eventId||sel.weekStart!==data?.weekStart)return null;
 const clock=deps.weekClock.build(sel.weekStart,instant()),keys=eventInputKeys(data);
 const base=val(keys.undo),shared=val(store.SHARED_UNDO);
 const revision=plan.plan.revision;
 const owns=x=>x?.version===1&&x.eventId===sel.id&&x.weekStart===sel.weekStart&&x.revision===revision;
 if(!owns(base))return {writes:[],labels:[],reasons:['採用時の復元用データがありません。現在の設定を確認して再提案してください。']};
 if(clock.phase!==base.phase||!['BEFORE','DURING'].includes(clock.phase))
  return {writes:[],labels:[],reasons:['イベントの進行段階が変わりました。現在の入力を確認して再提案してください。']};
 const writes=[],labels=[],reasons=[];
 const propose=(k,rows)=>{
  // Always bind both raw values when restoring a Box, including settings-only changes.
  const actual=rows.filter(([key,after])=>raw(key)!==after||
   key===store.LEDGER&&raw(sleepBoxKey)!==shared.box);
  if(!actual.length)return;
  labels.push(inputLabels[k]);writes.push(...actual.map(([key,after])=>[key,raw(key),after]));
 };
 const localStock=(()=>{try{return deps.scope.read(localStorage,sel.weekStart,sel.id)?.currentInventory;}catch(_){return null;}})();
 const now=Date.parse(clock.asOf),oldStock=Date.parse(base.inventoryAt);
 const dayAt=at=>Math.floor((at+5*3600000)/86400000); // 04:00 JST
 const observationsSafe=base.phase==='BEFORE'?dayAt(Date.parse(base.at))===dayAt(now):(
  Date.parse(localStock?.savedAt)===oldStock&&now-oldStock<=30*60000&&oldStock<=now&&
  withinWindow(clock,oldStock,now)&&withinWindow(clock,Date.parse(base.at),now));
 const allowedShared=k=>owns(shared)&&!shared.blocked.includes(k)&&(k!=='box'||shared.boxCaptured);
 const isDifferent=k=>differences.includes(k);
 const oldSleep=allowedShared('sleep')&&JSON.parse(shared.sleep);
 const currentSleep=val(store.SLEEP_GLOBAL);
 const newSleep=isDifferent('sleep')&&allowedShared('sleep')?
  (currentSleep?.teams??Array(7).fill(null)).map((ids,d)=>futureDays({clock}).includes(d)?
   oldSleep?.teams?.[d]??null:ids):null;
 if(isDifferent('box')){
  const oldIds=allowedShared('box')?new Set(JSON.parse(shared.ledger)?.ledger?.entries.map(e=>e.id)):null;
  const stillUsed=(newSleep??currentSleep?.teams??[]).flatMap(ids=>ids||[]);
  const currentIds=new Set(val(store.LEDGER)?.ledger?.entries.map(e=>e.id));
  if(oldIds&&stillUsed.every(id=>oldIds.has(id)||!currentIds.has(id)))
   propose('box',[[sleepBoxKey,shared.box],[store.LEDGER,shared.ledger]]);
  else reasons.push('他のイベントか現在の睡眠編成に影響するため、ボックスは復元できません。');
 }
 if(isDifferent('sleep')){
  if(newSleep)propose('sleep',[[store.SLEEP_GLOBAL,
   newSleep.some(Boolean)?JSON.stringify({version:1,kind:'GLOBAL_MANUAL_SLEEP_V126',teams:newSleep,revision}):null]]);
  else reasons.push('他のイベントで使う睡眠編成を保護するため、編成は復元できません。');
 }
 if(isDifferent('player')){
  const oldPlayer=allowedShared('player')?JSON.parse(shared.player):null,current=val(playerKey);
  const field=plan.plan.inputBasis?.fieldName;
  if(oldPlayer&&current&&field)propose('player',[[playerKey,JSON.stringify({...current,
   pot:oldPlayer.pot,bag:oldPlayer.bag,bonuses:{...current.bonuses,[field]:oldPlayer.bonuses?.[field]??null}})]]);
  else reasons.push('他のイベントで変更されたプレイヤー情報を保護しました。');
 }
 if(isDifferent('stock')){
  if(observationsSafe)propose('stock',[[keys.stock,base.stock]]);
  else reasons.push('在庫の保存時刻が変わったか鮮度を確認できません。準備タブで現在庫を確認してください。');
 }
 const setting=val(keys.settings);
 const resetEvent=isDifferent('event')&&Boolean(base.settings?.eventInfo&&setting);
 const resetMode=isDifferent('mode')&&typeof base.settings?.autoSleep==='boolean'&&Boolean(setting);
 if(resetEvent||resetMode){
  const settings={...setting,...(resetEvent?{eventInfo:base.settings.eventInfo}:{}),
   ...(resetMode?{autoSleep:base.settings.autoSleep}:{})};
  propose(resetEvent?'event':'mode',[[keys.settings,JSON.stringify(settings)],
   ...(resetEvent?[[keys.conditions,base.conditions]]:[])]);
  if(resetEvent&&resetMode)labels.push(inputLabels.mode);
 }
 if(isDifferent('preference'))propose('preference',[[keys.preferences,base.preferences]]);
 const planned=['prepPot','prepTasty'].filter(isDifferent);
 if(planned.length){
  const defaults=store.PREPARATION_SKILLS,previous=JSON.parse(base.prep);
  const current=val(keys.prep)??{version:1,weekStart:sel.weekStart,eventId:sel.id,...defaults};
  const restored={...current};
  for(const field of planned){
   const key=field==='prepPot'?'potExtra':'tastyExtra';
   restored[key]=previous?.[key]??defaults[key];
  }
  propose(planned[0],[[keys.prep,planned.length===2?base.prep:JSON.stringify(restored)]]);
  if(planned.length===2&&labels.includes(inputLabels[planned[0]]))labels.push(inputLabels[planned[1]]);
 }
 const actual=['pot','tasty'].filter(isDifferent);
 if(actual.length&&observationsSafe){
  const previous=JSON.parse(base.actual),current=val(keys.actual);
  if(actual.length===2){
   propose(actual[0],[[keys.actual,base.actual]]);
   if(labels.includes(inputLabels[actual[0]]))labels.push(inputLabels[actual[1]]);
  }else if((!current||current.version===3)&&(!previous||previous.version===3)&&
    (!current||!previous||current.conditionRevision===previous.conditionRevision)){
   const key=actual[0]==='pot'?'potExtra':'tastyExtra',origins={...current?.origins};
   if(previous?.origins?.[key])origins[key]=previous.origins[key];
   else delete origins[key];
   propose(actual[0],[[keys.actual,Object.keys(origins).length?JSON.stringify({...(current??previous),origins}):null]]);
  }else reasons.push('準備スキルの実績を項目ごとに照合できません。現在の値を確認してください。');
 }else if(actual.length)reasons.push('実績の観測時刻を保護しました。現在庫を確認し、準備スキルの値を入力してください。');
 return {writes,labels,reasons,guard:JSON.stringify([sel,revision,raw(keys.undo),raw(store.SHARED_UNDO),
  raw(mid.key(data)),raw(store.key('plan',data.weekStart,data.eventId)),localStock?.savedAt,clock.phase,dayAt(now),
  clock.windows.findIndex(w=>Date.parse(w.startsAt)<=now&&now<Date.parse(w.endsAt)),futureDays({clock}),differences])};
}
async function undoInputs(){
 try{
  await synchronize(true);
  const offer=undoOffer();
  if(!offer?.writes.length){
   root.PokeUI.toast(offer?.reasons.join('\n')||'復元できる項目がありません。',{error:true});return;
  }
  if(!(await root.PokeUI.confirm('復元対象\n'+offer.labels.join('\n')+
   (offer.reasons.length?'\n\n'+offer.reasons.join('\n'):''),
   {title:'変更を元に戻しますか？',okText:'元に戻す'})))return;
  await synchronize(true);
  await store.boxLock(async()=>{
   const isCurrent=()=>{
    const current=undoOffer();
    return current?.guard===offer.guard&&JSON.stringify(current.writes)===JSON.stringify(offer.writes);
   };
   if(!isCurrent())throw Error('UNDO_SCOPE_CHANGED');
   const {weekStart,eventId,revision}=plan.plan;
   await store.commitUndo(localStorage,{weekStart,eventId,revision},offer.writes,isCurrent);
  });
  closeSleepSession();
  root.__pokesleepE7ResetRevoked=true;
  location.reload();
 }catch(_){root.PokeUI.toast('保存内容または時間帯が変わったため復元できませんでした。変更を確認してやり直してください。',{error:true});}
}
function sameSkillAfterInventoryRevision(saved,live,anchor,originalRevision){
 try{
  const [manual,origin]=JSON.parse(saved);
  const [current,currentOrigin]=JSON.parse(live);
  // A verified origin at this exact anchor is already replayed by F5 at
  // the same instant. Only the strict editor binding lost its revision match.
  return current===null&&origin?.auto===false&&origin.legacy!==true&&
   origin.value===manual&&origin.inventoryRevision===originalRevision&&
   Date.parse(origin.at)===anchor&&canonicalInput(origin)===canonicalInput(currentOrigin);
 }catch(_){return false;}
}
function sameSkillAfterMealBoundary(saved,live,anchorValue){
 try{
  const [manual,origin]=JSON.parse(saved),[current,currentOrigin]=JSON.parse(live);
  return Number.isSafeInteger(manual)&&manual===anchorValue&&current===null&&
   canonicalInput(origin)===canonicalInput(currentOrigin);
 }catch(_){return false;}
}
function changedInputs(adopted,live,c){
 const saved=adopted.inputBasis;
 if(!saved)return [];
 const keys=['box','stock','event','player','mode','prepPot','prepTasty','preference'];
 const changes=keys.filter(k=>saved[k]!==live[k]);
 if(saved.exclusions!==live.exclusions&&!changes.includes('box'))changes.push('box');
 const anchor=Date.parse(live.inventoryAt),before=Date.parse(saved.inventoryAt);
 if(c.clock.phase==='DURING'&&anchor>before&&anchor>=Date.parse(c.clock.startsAt)&&
  anchor<=Date.parse(c.clock.asOf)&&anchor<Date.parse(c.clock.endsAt)&&
  c.inventoryRevision!==adopted.inventoryRevision&&!changes.includes('stock'))changes.push('stock');
 const sameStockAfterRevision=saved.phase==='DURING'&&Number.isFinite(anchor)&&anchor===before&&
  saved.stock===live.stock&&c.conditionRevision===adopted.conditionRevision&&
  c.inventoryRevision!==adopted.inventoryRevision;
 // A meal-boundary expiry is a read-only change in how the same observation
 // is displayed, not a user edit. Preserve the adopted input basis and dot.
 const sameStockAfterMeal=saved.phase==='DURING'&&c.clock.phase==='DURING'&&
  Number.isFinite(anchor)&&anchor===before&&saved.stock===live.stock&&
  c.conditionRevision===adopted.conditionRevision&&c.inventoryRevision===adopted.inventoryRevision&&
  store.skillMealPeriod(c.inventorySavedAt)!==store.skillMealPeriod(c.clock.asOf);
 const atAnchor=sameStockAfterMeal?store.readSkills(localStorage,{...c,clock:{...c.clock,asOf:c.inventorySavedAt}}):{};
 if(c.clock.phase==='DURING')for(const k of ['pot','tasty']){
  const before=saved.phase==='DURING'?saved[k]:canonicalInput([null,null]);
  if(before!==live[k]&&!(sameStockAfterRevision&&
   sameSkillAfterInventoryRevision(before,live[k],anchor,adopted.inventoryRevision))&&
   !(sameStockAfterMeal&&sameSkillAfterMealBoundary(before,live[k],atAnchor[k+'Extra'])))changes.push(k);
 }
 if(!live.mode&&futureDays(c).some(d=>canonicalInput(live.sleep?.[d]??null)!==
   canonicalInput(saved.sleep?.[d]??null)))changes.push('sleep');
 return changes;
}
function publishDifference(needed=differences.length>0&&!plan?.history,context=data){
 const footer=q('e6-footer-plan');
 if(footer){
  footer.dataset.reproposal=String(needed);
  footer.dataset.adoptedDifference='true';
  footer.dataset.eventId=context?.eventId??'';
  footer.dataset.weekStart=context?.weekStart??'';
  footer.setAttribute('aria-label',needed?'作戦（再提案が必要）':'作戦');
 }
 root.parent?.postMessage({protocol:'pokesleep-e7-v51',action:'adopted-difference',needed,
  weekStart:context?.weekStart,eventId:context?.eventId,documentUrl:location.href},location.origin);
}
function renderEffective(){
 const sel=selected(),button=q('e3-next'),card=q('e3-primary');
 publishDifference();
 q('e3-undo').hidden=!differences.length||Boolean(plan?.history);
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
 flash(error||planningEventNote(data),Boolean(error));
}
function dataFingerprint(c){
 return JSON.stringify([c?.status,c?.eventId,c?.weekStart,c?.prepPreferenceRevision,c?.conditionRevision,
  c?.inventoryRevision,c?.inventorySavedAt,c?.inventoryValues,c?.clock?.phase,c?.openingPotExtra,c?.openingTastyExtra,c?.actualSkillOrigins,c?.breakfastStatus,
  c?.preparationSkillBasis,c?.autoSleep,c?.fields,c?.player,c?.savedBerrySetup,c?.previousCarryRevision,
  c?.privateBoxRows,val(sleepBoxKey)?.excludedIds,localStorage.getItem(store.LEDGER),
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
 if(!storageReady())return;
 const id=++readToken,sel=selected();
 const clock=sel&&deps.weekClock.build(sel.weekStart,instant());
 if(clock?.phase==='ENDED'){
  const history=await frozenPlan(sel,clock,true);
  if(id!==readToken)return;
  data={eventId:sel.id,weekStart:sel.weekStart,clock};bound=null;sleep=null;
  owner=sel.weekStart+':'+sel.id;plan=history;differences=[];
  const missing=history?.plan.slots.some((slot,s)=>slot.teamIds.some((_,i)=>
   !store.displayAt(history.plan,s,i,history.displayRoot)));
  error=history?'採用時の予測を表示しています。'+(missing?'一部の個体は当時の情報を確認できません。':''):'';
  lastKey='';renderEffective();return;
 }
 const c=ctx();
 if(c.status!=='CONTEXT_READY'){
  const fallback=clock?.status==='TIMELINE_READY'?await frozenPlan(sel,clock):null;
  let changed=fallback?[c.reason==='BOX_INVALID'?'box':'unavailable']:[];
  // Losing the Box must not hide independently recoverable event inputs.
  if(fallback&&c.reason==='BOX_INVALID'&&fallback.plan.inputBasis){
   const previous=val(store.SHARED_UNDO);
   if(previous?.version===1&&previous.revision===fallback.plan.revision&&Array.isArray(previous.blocked)&&!previous.blocked.includes('box')&&previous.boxCaptured&&previous.eventId===sel.id&&previous.weekStart===sel.weekStart&&previous.box){
    const proxy={getItem:k=>k===sleepBoxKey?previous.box:raw(k)};
    const inputs=ctx(proxy);
    if(inputs.status==='CONTEXT_READY'){
     const live=await inputBasis(inputs,null);
     changed=[...new Set(['box',...changedInputs(fallback.plan,live,inputs)])];
    }
   }
  }
  if(id!==readToken)return;
  data=fallback?{...c,eventId:sel.id,weekStart:sel.weekStart,clock}:c;
  bound=null;plan=fallback;sleep=null;eligibleIndices=new Set();lastKey='';owner='';
  differences=changed;
  if(sel&&sel.id)error=c.message||'実ボックスの計算条件を確認してください。';
  renderEffective();return;
 }
 const key=dataFingerprint(c),newOwner=c.weekStart+':'+c.eventId;
 if(!force&&key===lastKey&&bound&&data?.status==='CONTEXT_READY'){
  data=c;renderEffective();return;
 }
 let fallback=null,verifiedChanges=null;
 try{
  // Storage notifications during a proposal must not reconcile another tab's ledger.
  const identify=activeProposal?store.verifyExistingIdentities:store.identities;
  const refs=bound&&bound.boxRaw===raw(sleepBoxKey)&&bound.ledgerRevision===raw(store.LEDGER)&&!raw(store.BOX_PENDING)?
   bound:await identify(localStorage,c.privateBoxRows,{identity:deps.identity,crypto:deps.crypto});
  if(id!==readToken)return;
  if(refs.status!=='IDENTITIES_READY'){
   const fallback=await frozenPlan(sel,clock);
   if(id!==readToken)return;
   data=c;owner=newOwner;plan=fallback;bound=null;sleep=null;eligibleIndices=new Set();
   differences=fallback?['box']:[];
   error='個体を照合できません。ボックスまたはバックアップを確認してください。';
   renderEffective();return;
  }
  fallback=await frozenPlan(sel,clock);
  const latestBasis=fallback?.plan.inputBasis||fallback?.plan.legacyBoxBasis?await inputBasis(c,refs):null;
  if(id!==readToken)return;
  if(fallback?.plan.inputBasis){
   verifiedChanges=changedInputs(fallback.plan,latestBasis,c);
   publishDifference(verifiedChanges.length>0,c);
  }
  const mods=await models();
  if(id!==readToken)return;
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
   const nights=activeProposal?store.readSleep(localStorage,c,refs):store.migrateSleep(localStorage,c,refs);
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
  if(adopted.status==='BLOCKED'&&fallback&&clock.phase==='DURING'&&
   ['SAVED_BOX_CHANGED_OR_AMBIGUOUS','F5_SAVED_BOX_CHANGED_OR_AMBIGUOUS'].includes(adopted.reason)){
   const info=await store.evidence(localStorage,fallback.plan,refs,deps);
   const verified=store.historicalIdentity(refs);
   if(info&&fallback.slots.every(w=>w.teamIds.every(id=>verified.byId.has(id)||info.removed.includes(id))))
    adopted={...fallback,status:'STALE_ADOPTED',frozen:false,revision:raw(partial.status==='EMPTY'?
     store.key('plan',c.weekStart,c.eventId):mid.key(c)),
     slots:fallback.slots.map(w=>({...w,teamIndices:w.teamIds.map(id=>refs.byId.get(id)??-1)}))};
  }
  // Advice is optional. Never substitute today's Box for a saved party
  // whose calculation inputs could not be authenticated.
  if(['ADOPTED','STALE_ADOPTED'].includes(adopted.status)&&
   adopted.plan.sourceCommit===mods.snapshot.upstream.commit){
   try{
    const info=await store.evidence(localStorage,adopted.plan,refs,deps);
    if(info)adviceRows.set(adopted,info.rows.map(team=>team.every(Boolean)?team.map(store.unpack):[]));
   }catch(_){/* Leave only the capacity advice unavailable. */}
  }
  if(id!==readToken)return;
  if(owner!==newOwner)draft=null;
  owner=newOwner;data=c;bound=refs;eligibleIndices=nextEligible;
  plan=['ADOPTED','STALE_ADOPTED'].includes(adopted.status)?adopted:fallback;
  differences=plan?.plan.inputBasis?verifiedChanges??[]:
   fallback&&fallback.plan.legacyBoxBasis&&fallback.plan.legacyBoxBasis!==latestBasis?.box?['box']:
   // v189 has no undo snapshot. A verified legacy plan with only a new
   // exclusion still needs reproposal, but no ability change was detected.
   fallback&&refs.exclusionKey?(['ADOPTED','STALE_ADOPTED'].includes(adopted.status)?['legacy']:['box']):
   adopted.status==='STALE_ADOPTED'?['legacy']:fallback&&adopted.status==='BLOCKED'?['box']:[];
  if(fallback&&adopted.status==='BLOCKED'&&!differences.length)differences=['unavailable'];
  sleep=nights.status==='SLEEP_READY'?nights.teams:Array.from({length:7},()=>null);
  error=adopted.status==='BLOCKED'?
   '採用済み作戦の個体を照合できません。開始後は採用済み個体をボックスに戻してください。':
   nights.status==='BLOCKED'?'睡眠編成の実個体照合に失敗しました。':
   !c.autoSleep&&nights.status==='SLEEP_READY'&&nights.teams.some(team=>
    team&&team.some(i=>!nextEligible.has(i)))?
    '手動の睡眠編成に計算対象外の個体がいます。作戦を提案するには、その個体を入れ替えるか睡眠編成を自動にしてください。':
   eligibility.status!=='READY'?'睡眠編成用の合法個体判定ができません：'+eligibility.reason:'';
  lastKey=dataFingerprint(c);renderEffective();
  return id===readToken;
 }catch(_){
  if(id!==readToken)return;
  fallback??=await frozenPlan(sel,clock);
  if(id!==readToken)return;
  data=c;bound=null;plan=fallback;eligibleIndices=new Set();error='計算原典またはボックス照合を確認できません。';
  differences=verifiedChanges??[];
  renderEffective();
 }
}
function refresh(){void synchronize();}
async function preflight(allowDuring=false){
 if(!storageReady()||!finishSkills(skillField))return null;
 const c=ctx();
 if(c.status!=='CONTEXT_READY'){error=c.message||c.reason;renderEffective();return null;}
 if(c.clock.phase!=='BEFORE'&&!(allowDuring&&c.clock.phase==='DURING')){
  error='現在の週ではこの操作を行えません。';renderEffective();return null;}
 // An interrupted synchronization must never authorize the previous binding.
 const ready=await synchronize(true);
 if(!storageReady()||!ready||!bound||data?.eventId!==c.eventId)return null;
 const now=ctx();
 if(bound.boxRaw!==raw(sleepBoxKey)||bound.ledgerRevision!==raw(store.LEDGER)||
  now.status!=='CONTEXT_READY'||dataFingerprint(now)!==dataFingerprint(c)){
  error=now.status!=='CONTEXT_READY'?(now.message||'保存条件を確認してください。'):'イベント・在庫・ボックスが変更されました。もう一度提案してください。';
  renderEffective();return null;
 }
 return c;
}
function showBusy(job){
 // Only the official same-origin plan frame may cover the shell's tab bar.
 const host=root.frameElement?.id==='view-plan'?root.parent.document:doc;
 const dialog=job.dialog=host.createElement('dialog');
 dialog.id='proposal-busy';
 dialog.setAttribute('aria-labelledby','proposal-title');
 dialog.setAttribute('aria-describedby','proposal-message');
 dialog.setAttribute('closedby','none');
 dialog.innerHTML='<i aria-hidden="true"></i><div role="status"><strong id="proposal-title">作戦を計算中…</strong>'+
  '<span id="proposal-message">計算が完了するまでお待ちください</span></div>';
 dialog.addEventListener('cancel',event=>event.preventDefault());
 host.body.append(dialog);
 dialog.showModal();
}
function releaseProposal(job){
 if(activeProposal!==job)return;
 activeProposal=null;
 job.worker?.terminate();
 job.dialog?.close();
 job.dialog?.remove();
 pending=false;
}
function invalidateProposal(){
 ++readToken;
 const job=activeProposal;
 if(job){
  job.abort?.();
  releaseProposal(job);
 }
 draft=null;draftFingerprint='';draftPlanRaw=null;
 q('review-adopt').disabled=true;
 if(q('review-dialog').open)q('review-dialog').close();
}
root.addEventListener('pagehide',invalidateProposal);
root.addEventListener('e7-plan-history-leave',()=>{
 if(!activeProposal&&!draft)return;
 invalidateProposal();
 renderEffective();
});
function storageReady(){
 // guardUndoScreen owns the recovery screen and remains false until reload,
 // including the interval after recoverUndo has removed its journal.
 if(!store.guardUndoScreen(root)){
  invalidateProposal();
  return false;
 }
 if(boxRecovering)return false;
 if(raw(store.BOX_PENDING)===null)return true;
 invalidateProposal();
 boxRecovering=true;
 bound=null;lastKey='';
 renderEffective();
 // A busy proposal uses read-only identities. Resume the normal locked BOX
 // recovery even when no subsequent storage event will arrive.
 void store.boxLock(async()=>store.recoverBox(localStorage,deps.identity)).then(()=>{
  boxRecovering=false;
  if(raw(store.BOX_PENDING)===null)return synchronize(true);
  throw Error('BOX_RECOVERY_INCOMPLETE');
 }).catch(()=>{
  boxRecovering=false;
  error='ボックスの同期を復旧できません。保存内容を確認してください。';
  renderEffective();
 });
 return false;
}
// Local pN aliases are calculation-only. Never rank or persist historical rows.
async function bindHistory(c,prior,refs){
 const p=prior.plan,anchor=Date.parse(c.inventorySavedAt);
 const index=c.clock.windows.findIndex(w=>Date.parse(w.endsAt)>anchor);
 const proof=await store.evidence(localStorage,p,refs,deps);
 if(!proof||index<0||p.sourceCommit!==(await models()).snapshot.upstream.commit)return null;
 const valid=store.historicalIdentity(refs);
 const rows=c.privateBoxRows.slice(),ids=refs.ids.slice(),excluded=new Set(refs.excludedIndices);
 const aliases=new Map();
 const refresh=p.inputBasis?.box!==(await inputBasis(c,refs)).box||
  p.inputBasis?.exclusions!==refs.exclusionKey;
 const slots=[];
 const start=Date.parse(p.prepForecastFrom??p.anchorAt??prior.slots[1].startsAt);
 const from=Math.min(...['potExtra','tastyExtra'].map((key,i)=>{
  if((i?c.openingTastyExtra:c.openingPotExtra)!=null)return anchor;
  const origin=c.actualSkillOrigins?.[key];
  return !origin?.legacy&&Date.parse(origin?.at)>=start?Date.parse(origin.at):start;
 }));
 for(const [i,w] of prior.slots.entries()){
  const teamIndices=[];
  if(i<=index){
   for(const [j,id] of w.teamIds.entries()){
    const live=valid.byId.get(id),packed=proof.rows[i][j];
    if(refs.byId.has(id)&&live===undefined)return null;
    if(i===index&&live===undefined&&!proof.removed.includes(id))return null;
    if(live===undefined&&packed&&refs.rows.some(row=>store.ability(row,deps.rates)===store.ability(store.unpack(packed),deps.rates)&&
      row.nickname===store.displayAt(p,i,j,prior.displayRoot)?.nickname))return null;
    if(!packed){
     if(i===index||i===index-1&&prior.slots[index].slot==='sleep'||
      Date.parse(w.endsAt)>from)return null;
     teamIndices.push(-1-j);continue;
    }
    const old=store.unpack(packed);
    if(live!==undefined&&store.ability(old,deps.rates)===store.ability(rows[live],deps.rates)){
     teamIndices.push(live);continue;
    }
    const token=JSON.stringify(packed);
    if(!aliases.has(token)){
     aliases.set(token,rows.length);excluded.add(rows.length);rows.push(old);ids.push(id);
    }
    teamIndices.push(aliases.get(token));
   }
  }else if(!refresh&&w.slot==='sleep'){
   for(const id of w.teamIds)teamIndices.push(refs.byId.get(id));
  }
  slots.push({...w,teamIndices});
 }
 return {proof,rows,ids,excluded,refresh,index,previous:{...prior,slots}};
}
async function prepareGeneration(c,refs,result,binding){
 const revision=crypto.randomUUID();
 const teams=result.slots.map((w,i)=>binding&&i<=binding.index?
  binding.previous.slots[i].teamIds:w.team.map(x=>refs.ids[Number(x.slice(1))]));
 const rows=teams.map((team,i)=>binding&&i<=binding.index?binding.proof.rows[i]:
  team.map(id=>store.pack(id,refs.rows[refs.byId.get(id)])));
 const p={weekStart:c.weekStart,eventId:c.eventId,revision,sourceCommit:result.sourceCommit,
  rootPlanRevision:JSON.parse(result.rootPlanRaw??'null')?.revision};
 const abilitySnapshot=await store.snapshot(p,teams,rows,JSON.parse(refs.ledgerRevision).salt,binding?.proof.removed.filter(id=>teams.some(t=>t.includes(id)))??[]);
 return {revision,abilitySnapshot,...(result.stage==='F5_REMAINING_V119'?{abilityHash:abilitySnapshot.hash}:{})};
}
async function runProposal(job,input){
 const data=await new Promise((resolve,reject)=>{
  const worker=job.worker=new Worker('e7-proposal-worker.js');
  job.abort=worker.onerror=worker.onmessageerror=()=>reject(Error('Proposal worker failed'));
  worker.onmessage=event=>{
   if(activeProposal===job)resolve(event.data);
  };
  worker.postMessage({id:job.id,...input});
 });
 // Validate inside the async chain so even malformed replies reach cleanup.
 const {id,result}=data||{},c=input.context;
 const anchor=Date.parse(c.inventorySavedAt);
 const anchorIndex=c.clock.windows.findIndex(w=>Date.parse(w.startsAt)<=anchor&&anchor<Date.parse(w.endsAt));
 const first=input.previous?input.previous.plan.firstAnchorIndex:input.plans?anchorIndex:undefined;
 const validMember=id=>typeof id==='string'&&/^p(?:0|[1-9]\d*)$/.test(id)&&
  Boolean(c.privateBoxRows[Number(id.slice(1))])&&Number(id.slice(1))<(input.identity?.ids.length??Infinity);
 if(id!==job.id)throw Error('Unexpected proposal id');
 if(result?.status==='BLOCKED'&&typeof result.reason==='string')return result;
 if(result?.status!=='PROVISIONAL'||result.stage!==(input.plans?'F5_REMAINING_V119':'F4_C_INTEGRATED_V112')||
    result.sourceCommit!==input.models.snapshot.upstream.commit||
    result.weekStart!==c.weekStart||result.eventId!==c.eventId||
    result.conditionRevision!==c.conditionRevision||result.inventoryRevision!==c.inventoryRevision||
    !validMember(result.selectedPrimary)||result.selectedPrimary===result.selectedSecondary||
    (result.selectedSecondary!==null&&!validMember(result.selectedSecondary))||
    !Array.isArray(result.slots)||result.slots.length!==29||
    !c.clock.windows.every((w,i)=>{
     const slot=result.slots[i];
     if(slot?.startsAt!==w.startsAt||slot.endsAt!==w.endsAt||!Array.isArray(slot.team))return false;
     // Only the unplanned prefix and the unknown prior-Sunday carry can be empty.
     if(Number.isInteger(first)&&i<first)return slot.team.length===0;
     if(input.previous&&i<=anchorIndex){
       return JSON.stringify(slot.team)===JSON.stringify(input.previous.slots[i].teamIndices.map(n=>'p'+n));
      }
      if(!slot.team.length)return i===0&&w.source==='PREVIOUS_WEEK_SLEEP'&&
      (input.plans?!input.previous?.slots[0].teamIndices.length:result.previousWeekCarryUnknown===true);
     return slot.team.length===5&&new Set(slot.team).size===5&&slot.team.every(validMember);
    }))throw Error('Invalid proposal');
 if(input.plans&&(result.rootPlanRaw!==input.plans.get(store.key('plan',c.weekStart,c.eventId))||
    result.expectedPartialRaw!==input.plans.get(mid.key(c))||result.inventorySavedAt!==c.inventorySavedAt||
    anchorIndex<0||result.anchorIndex!==anchorIndex||Date.parse(result.anchorAt)!==anchor||
    result.firstAnchorIndex!==first))throw Error('Invalid partial proposal');
 return result;
}
function proposalInputs(c){
 const keys=[sleepSelectedKey,sleepBoxKey,store.LEDGER,store.BOX_PENDING,store.UNDO_PENDING,store.SLEEP_GLOBAL,store.SHARED_UNDO,store.proofKey(c),
  playerKey,...Object.values(eventInputKeys(c)),store.key('plan',c.weekStart,c.eventId),
  store.key('sleep',c.weekStart,c.eventId),mid.key(c)];
 return new Map(keys.map(k=>[k,raw(k)]));
}
async function propose(){
 if(!storageReady()||pending)return;
 const job=activeProposal={id:++proposalSequence};
 pending=true;error='';draft=null;
 try{
  if(!finishSkills(skillField))return;
  showBusy(job);
  renderEffective();
  const start=ctx(),during=start.clock?.phase==='DURING';
  if(start.status!=='CONTEXT_READY'){error=start.message||start.reason;return;}
  const inputs=job.inputs=proposalInputs(start),fingerprint=dataFingerprint(start);
  const changed=()=>job.invalid||fingerprint!==dataFingerprint(ctx())||
   Array.from(inputs).some(([key,value])=>raw(key)!==value);
  const stale='イベント・在庫・ボックスなどの条件が変わりました。再提案してください。';
  // Give the top layer a paint opportunity before preflight and dispatch.
  await new Promise(resolve=>root.requestAnimationFrame(()=>root.requestAnimationFrame(resolve)));
  if(activeProposal!==job||!storageReady())return;
  if(changed()){error=stale;return;}
  const c=await preflight(during);
  if(activeProposal!==job||!storageReady())return;
  if(changed()){error=stale;return;}
  if(!c)return;
  const mods=await models();
  if(activeProposal!==job||!storageReady())return;
  if(changed()){error=stale;return;}
  const pref=prepPreference(c);
  if(pref.status==='BLOCKED'){error=pref.reason;return;}
  const options={manualNights:sleep,weeklyOptimization:true,prepPreference:pref.status==='READY'?pref:null};
  let result;
  if(!during){
   if(!c.autoSleep&&sleep?.some(team=>team?.some(i=>!eligibleIndices.has(i)))){
    error='手動の睡眠編成に計算対象外の個体がいます。該当する個体を入れ替えるか、睡眠編成を自動にしてください。';return;
   }
   result=await runProposal(job,{context:{...c,excludedIndices:bound.excludedIndices},
    options:{...options,previousWeekSleepIndices:null},models:mods});
  }else{
   const issue=mid.anchorIssue(c.clock,Date.parse(c.inventorySavedAt));
   if(issue){error=refusalMessage(issue,'propose');return;}
   const binding=plan?await bindHistory(c,plan,bound):null;
   if(plan&&!binding){
    error='採用時の能力を確認できません。回収後に現在庫を保存し、必要なら採用時のバックアップを確認してください。';return;
   }
   job.binding=binding;
   const live=plan&&plan.plan.conditionRevision!==c.conditionRevision?await inputBasis(c,bound):null;
   if(activeProposal!==job||!storageReady())return;
   if(changed()){error=stale;return;}
   const {status,ids,byId,excludedIndices}=bound;
   const plans=new Map([store.key('plan',c.weekStart,c.eventId),mid.key(c)].map(k=>[k,inputs.get(k)]));
   result=await runProposal(job,{context:{...c,...(live?{inputBasis:live}:{}),
    privateBoxRows:binding?.rows??c.privateBoxRows},options,models:mods,
    previous:binding?.previous??plan,identity:{status,ids,byId,excludedIndices:binding?.excluded??excludedIndices,
     generationIds:binding?.ids,refreshNights:binding?.refresh},plans});
  }
  if(activeProposal!==job||!storageReady())return;
  if(changed()){error=stale;return;}
  if(during){
   const issue=mid.anchorIssue(ctx().clock,Date.parse(c.inventorySavedAt));
   if(issue){error=refusalMessage(issue,'propose');return;}
   if(result.status!=='PROVISIONAL'){
    error=refusalMessage(result,'propose')+(bound.excludedIndices.size?' 「提案対象外」の設定も確認してください。':'');
    return;
   }
  }else{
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
    }[result.reason]||deps.m1Lite.eventIssue(result)||'今回の条件では自動提案できません。イベント条件・在庫・ボックスを確認してください。';
    error=reason+(bound.excludedIndices.size?' 「提案対象外」の設定も確認してください。':'');return;
   }
  }
  draftPlanRaw=localStorage.getItem(store.key('plan',c.weekStart,c.eventId));
  reviewed={inputs,binding:job.binding};draftFingerprint=fingerprint;draft=result;
  reviewDay=during?Math.max(0,result.slots[result.anchorIndex].day):0;
  drawReview();
  if(!storageReady())return;
  job.dialog.close();
  q('review-dialog').showModal();
 }catch(_){
  if(activeProposal!==job||!storageReady())return;
  draft=null;
  error='作戦を計算できませんでした。通信状態と保存内容を確認して、もう一度提案してください。';
 }finally{
  if(activeProposal===job){
   releaseProposal(job);
   renderEffective();
   if(!draft)q('e3-next').focus({preventScroll:true});
  }
 }
}
async function adopt(){
 if(!storageReady()||!draft||pending||!bound)return;
 const requested=draft;
 const current=()=>storageReady()&&draft===requested;
 pending=true;error='';reviewError();q('review-adopt').disabled=true;
 try{
  const partial=draft.stage==='F5_REMAINING_V119';
  let c=await preflight(partial);
  if(!current()||!c)return;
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
  if(!current()||latest.status!=='CONTEXT_READY'||latest.clock.phase!==(partial?'DURING':'BEFORE')||
   draftFingerprint!==dataFingerprint(latest)){
   error=latest.status!=='CONTEXT_READY'?(latest.message||'保存条件を確認してください。'):'提案後に保存内容が変わりました。作戦を再提案してください。';return;
  }
  const stable=()=>reviewed&&[...reviewed.inputs].every(([k,v])=>raw(k)===v);
  const generation=await prepareGeneration(latest,refs,requested,reviewed.binding);
  const adoptedBasis=await inputBasis(latest,refs);
  if(!current()||draftFingerprint!==dataFingerprint(ctx())){
   error='採用前に保存内容が変わりました。再提案してください。';return;
  }
  c={...latest,inputBasis:{...adoptedBasis,phase:latest.clock.phase},undoWrites:undoWriter(latest)};
  const adopted=await store.boxLock(()=>{
   const final=ctx();
   if(!current()||!stable()||final.status!=='CONTEXT_READY'||dataFingerprint(final)!==draftFingerprint)
    return {status:'BLOCKED',reason:'F5_PROPOSAL_CONTEXT_CHANGED'};
   c={...c,generation,binding:reviewed.binding,clock:final.clock,undoWrites:undoWriter(final),teamModel:{...deps,...mods}};
   return partial?mid.adopt(localStorage,c,draft,refs,
    mods.snapshot.upstream.commit,deps.recipes,c.clock,store,deps.master.ingredients):
    store.adopt(localStorage,c,draft,refs,
     mods.snapshot.upstream.commit,deps.recipes,c.clock,draftPlanRaw);
  });
  if(draft!==requested)return;
  if(adopted.status!=='ADOPTED'){error=refusalMessage(adopted,'adopt');return;}
  data=c;bound=refs;plan=adopted;draft=null;draftPlanRaw=null;forecastExpanded=false;
  differences=[];
  q('review-dialog').close();lastKey='';
  await synchronize(true);
  if(plan?.status==='ADOPTED')root.PokeUI?.toast(partial&&Number.isInteger(adopted.plan?.firstAnchorIndex)&&
   adopted.plan.firstAnchorIndex===adopted.plan.anchorIndex?'残期間の作戦を採用しました':partial?
   '現在庫を基準に残期間の作戦を更新しました':'作戦を採用しました');
 }catch(_){error='実個体作戦を安全に保存できませんでした。';}
 finally{pending=false;q('review-adopt').disabled=!draft;renderEffective();
  if(error){flash(error,true);reviewError(error);}}
}
// The sleep editor has its own fresh Box session, independent of planner readiness.
const sleepAuto=()=>q('auto-sleep')?.getAttribute('aria-pressed')==='true';
const sleepContext=()=>bridge.readSleepContext(localStorage,deps,instant());
const sleepSelectedKey='pokesleep-strategy-u3-e3-v1:selected';
const sleepBoxKey='pokesleep-strategy-e7-box-v1';
function sleepSignature(c){
 return JSON.stringify([c?.status,c?.weekStart,c?.eventId,c?.clock?.phase,
  sleepAuto(),localStorage.getItem(sleepSelectedKey),localStorage.getItem(sleepBoxKey),
  localStorage.getItem(store.LEDGER),localStorage.getItem(store.SLEEP_GLOBAL)]);
}
function sleepNotice(message){
 q('edit-error').textContent=message;root.PokeUI?.toast(message,{error:true});
}
function closeSleepSession(){
 ++sleepReadToken;sleepBusy=false;sleepSession=null;editPicks=[];editFingerprint='';
 q('sleep-manual').hidden=true;
 q('sleep-open').setAttribute('aria-expanded','false');
 for(const id of ['edit-dialog','pokemon-dialog'])if(q(id)?.open)q(id).close();
}
function sleepSnapshotCurrent(c=sleepContext()){
 return !!sleepSession&&!!sleepSession.refs&&c.status==='SLEEP_CONTEXT_READY'&&
  !q('sleep-manual').hidden&&!sleepAuto()&&sleepSession.signature===sleepSignature(c);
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
 nav('sleep-day-nav',sleepDay,d=>{sleepDay=d;drawSleep();},sleepWeek(s.c));
 const target=q('sleep-team-preview');target.replaceChildren();
 const chosen=s.teams?.[sleepDay];
 if(chosen)for(const i of chosen)target.append(realAvatar(i,s.c.privateBoxRows,()=>sleepSnapshotCurrent()));
 else target.append(textNode('p',s.problem||'この夜の睡眠編成は未設定です。','hint'));
 root.PokeSprite?.enhance(target);
 const c=sleepContext();
 const days=sleepSnapshotCurrent(c)?deps.weekClock.editableSleepDays(c.clock):[];
 q('sleep-change').disabled=!days.includes(sleepDay);
 q('sleep-copy').disabled=!days.some(d=>d!==sleepDay)||!chosen||chosen.length!==5;
}
async function openSleep(){
 if(!store.guardUndoScreen(root))return;
 if(sleepAuto()||!q('sleep-manual').hidden)return;
 closeSleepSession();
 const token=++sleepReadToken;sleepBusy=true;
 q('sleep-team-preview').replaceChildren(textNode('p','ボックスを確認中…','hint'));
 q('sleep-day-nav').replaceChildren();q('sleep-change').disabled=true;q('sleep-copy').disabled=true;
 q('sleep-manual').hidden=false;
 q('sleep-open').setAttribute('aria-expanded','true');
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
  if(token!==sleepReadToken||q('sleep-manual').hidden)return;
  if(raw!==localStorage.getItem(sleepBoxKey)||selection!==localStorage.getItem(sleepSelectedKey)||sleepAuto()){
   closeSleepSession();sleepNotice('ボックスまたはイベントが変更されました。開き直してください。');return;
  }
  if(refs.status!=='IDENTITIES_READY'){
   sleepSession={c,refs:null,teams:empty(),problem:'実個体を照合できません。ボックスを確認してください。'};
   drawSleep();return;
  }
  const nights=store.migrateSleep(localStorage,c,refs);
  const signature=sleepSignature(c);
  // Reading and removing saved picks never requires the model.
  const session={c,refs,eligible:null,signature,globalRaw:localStorage.getItem(store.SLEEP_GLOBAL),teams:nights.teams||empty(),
   legacyRepair:nights.reason==='LEGACY_SLEEP_MULTIPLE_EVENTS_AMBIGUOUS',
   problem:nights.status==='BLOCKED'?'保存済み睡眠編成を照合できません。個体を選び直してください。':''};
  sleepSession=session;sleepDay=deps.weekClock.editableSleepDays(sleepContext().clock)[0]??0;drawSleep();
  void models().then(mods=>{
   if(token!==sleepReadToken||sleepSession!==session||!sleepSnapshotCurrent())return;
   session.eligible=deps.roster.inspect(c.privateBoxRows,{...deps,...mods});
   if(!session.eligible)throw Error('SOURCE_UNAVAILABLE');
   if(q('edit-dialog').open)drawEditor();
  }).catch(()=>{
   if(sleepSession!==session)return;
   session.sourceError=true;
   if(q('edit-dialog').open)drawEditor();
  });
 }catch(_){
  if(token!==sleepReadToken||q('sleep-manual').hidden)return;
  sleepSession={c:{clock:{phase:'ENDED'}},refs:null,teams:[],problem:'ボックスを読み込めません。'};
  drawSleep();
 }finally{if(token===sleepReadToken)sleepBusy=false;}
}
function drawEditor(){
 const s=sleepSession;if(!s?.refs)return;
 const grid=q('pick-grid');grid.replaceChildren();
 q('select-count').textContent=editPicks.length+' / 5';
 const verified=s.eligible&&editPicks.every(i=>s.eligible.has(i));
 q('edit-error').textContent=s.sourceError?'計算原典を確認できません。編成を開き直してください。':
  !s.eligible?'計算原典を確認中です。':!verified?'計算対象外の個体を外してください。':'';
 q('edit-save').textContent='この夜を保存';
 const repair=s.legacyRepair&&futureDays(sleepContext()).length===7;
 q('edit-save').disabled=repair||!verified||editPicks.length!==5;
 q('sleep-repair').hidden=!repair;q('sleep-repair').disabled=!verified||editPicks.length!==5;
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
  choose.disabled=!on&&(editPicks.length>=5||!s.eligible?.has(i));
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
function saveNight(teams,fingerprint,changedDays,fullReplacement=false){
 const s=sleepSession,c=sleepContext();
 if(!sleepSnapshotCurrent(c)||fingerprint!==s?.signature){
  sleepNotice('編集中に保存内容が変わりました。睡眠編成を開き直してください。');return false;
 }
 const days=deps.weekClock.editableSleepDays(c.clock);
 if(!Array.isArray(changedDays)||!changedDays.length||changedDays.some(d=>!days.includes(d))){
  sleepNotice('睡眠枠が開始済みになりました。未開始の夜を選び直してください。');drawSleep();return false;
 }
 if(!s.eligible||changedDays.some(d=>!teams[d]?.every(i=>s.eligible.has(i)))){
  sleepNotice('計算できる個体を確認してから保存してください。');return false;
 }
 if(changedDays.some(d=>!deps.skillValues.legalSpecialTeam(teams[d].map(i=>s.eligible.get(i))))){
  sleepNotice('特別なポケモンは1匹までにしてください。');return false;
 }
 // A deliberate full replacement may repair an ambiguous legacy template.
 // Partial edits must preserve all untouched opaque stable IDs.
 if(fullReplacement&&days.length===7)changedDays=undefined;
 const saved=store.saveSleep(localStorage,c,s.refs,teams,{changedDays,expectedRaw:s.globalRaw});
 if(saved.status!=='SLEEP_SAVED'){
  sleepNotice('睡眠編成を保存できませんでした：'+saved.reason);return false;
 }
 const restored=store.readSleep(localStorage,c,s.refs);
 s.teams=restored.teams||teams;
 s.problem=restored.status==='BLOCKED'?'保存済み睡眠編成を照合できません。個体を選び直してください。':'';
 s.globalRaw=localStorage.getItem(store.SLEEP_GLOBAL);
 s.signature=sleepSignature(c);
 if(saved.unchanged)return true;
 draft=null;lastKey='';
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
async function repairSleep(){
 const session=sleepSession,picks=[...editPicks],c=sleepContext(),days=futureDays(c);
 if(!session?.legacyRepair||picks.length!==5||days.length!==7||!sleepSnapshotCurrent(c))return;
 if(!(await root.PokeUI.confirm('保存済みの旧編成を照合できないため、全7晩を選択した5匹で置き換えます。',
  {title:'全7晩の睡眠編成を置き換えますか？',okText:'置き換える'})))return;
 if(sleepSession!==session||!q('edit-dialog').open||canonicalInput(picks)!==canonicalInput(editPicks)||
  futureDays(sleepContext()).length!==7)return;
 if(saveNight(days.map(()=>picks),session.signature,days,true)){
  session.legacyRepair=false;q('edit-dialog').close();drawSleep();
  root.PokeUI.toast('全7晩の睡眠編成を保存しました');
 }
}
async function copyNights(){
 const c=sleepContext();
 if(!sleepSnapshotCurrent(c))return;
 const s=sleepSession,source=sleepDay,fingerprint=s.signature,current=s.teams?.[source];
 if(!current||current.length!==5)return;
 const allDays=futureDays(c),days=allDays.filter(d=>d!==source);
 if(!days.length)return;
 const slot=clock=>clock.windows?.findIndex(w=>Date.parse(w.startsAt)<=Date.parse(clock.asOf)&&
  Date.parse(clock.asOf)<Date.parse(w.endsAt));
 const names=days.map(d=>DAYS[d]+'曜').join('・');
 if(!(await root.PokeUI.confirm(DAYS[source]+'曜の5匹を'+names+'（'+days.length+
  '晩）にコピーします。コピー先の編成は上書きされます。',{title:'睡眠編成をコピー',okText:'コピーする'})))return;
 const latest=sleepContext();
 if(sleepSession!==s||!sleepSnapshotCurrent(latest)||source!==sleepDay||
  slot(latest.clock)!==slot(c.clock)||canonicalInput(futureDays(latest))!==canonicalInput(allDays)||
  canonicalInput(s.teams[source])!==canonicalInput(current)){
  sleepNotice('確認中に睡眠編成か時間帯が変わりました。コピー先を確認し直してください。');return;
 }
 if(days.every(d=>canonicalInput(s.teams[d])===canonicalInput(current)))return;
 const teams=s.teams.map((row,d)=>days.includes(d)?[...current]:row?[...row]:null);
 if(saveNight(teams,fingerprint,days,allDays.length===7)){drawSleep();root.PokeUI?.toast(days.length+'晩にコピーしました');}
}
const hijack=(id,fn,condition=()=>true)=>q(id)?.addEventListener('click',e=>{
 if(!condition())return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 void fn();
},true);
// Keep E7's approved event-selection and event-save clicks untouched.
hijack('e3-next',async()=>{
 if(skillField.refused){skillField.refused=false;return;}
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
hijack('e3-undo',undoInputs);
hijack('review-adopt',adopt);
hijack('review-close',()=>{draft=null;draftPlanRaw=null;q('review-dialog').close();});
hijack('review-cancel',()=>{draft=null;draftPlanRaw=null;q('review-dialog').close();});
// No blocked-planner fallback to the old demo or its save key.
hijack('sleep-open',()=>q('sleep-manual').hidden?openSleep():closeSleepSession());
hijack('sleep-change',beginEdit);
hijack('sleep-copy',copyNights);
hijack('edit-save',saveEdit);
const repairButton=textNode('button','全7晩を置き換える','btn secondary');
repairButton.type='button';repairButton.id='sleep-repair';repairButton.hidden=true;
q('edit-save').before(repairButton);repairButton.addEventListener('click',repairSleep);
root.addEventListener('e7-sleep-mode-saved',e=>{
 closeSleepSession();
 if(e.detail===false)void openSleep();
 refresh();
});
const realDrop=q('review-dialog');
if(realDrop)realDrop.addEventListener('close',()=>{
  reviewError();
 if(!plan||plan.status!=='ADOPTED'){draft=null;draftPlanRaw=null;}
});
doc.addEventListener('click',e=>{
 if(e.target?.closest?.('#event-save,#e7-cal-weeks,#e7-event-delete'))
  Promise.resolve().then(()=>{
   if(sleepSession&&!sleepSnapshotCurrent())closeSleepSession();
   synchronize(true);
  });
},false);
root.addEventListener('storage',e=>{
 // Use the notification as well as live values: another tab may already
 // have cleared the journal by the time this event is delivered.
 if(!e.key||e.key===store.UNDO_PENDING||e.key===store.BOX_PENDING)invalidateProposal();
 if(activeProposal?.inputs&&activeProposal.inputs.has(e.key))activeProposal.invalid=true;
 if(!storageReady())return;
 if(draft&&(!e.key||reviewed?.inputs.has(e.key))&&e.oldValue!==e.newValue)draftFingerprint='';
 if(!q('sleep-manual').hidden&&(!e.key||[sleepBoxKey,sleepSelectedKey,store.LEDGER,store.SLEEP_GLOBAL].includes(e.key))&&
  (!sleepBusy||e.key!==store.LEDGER)&&!sleepSnapshotCurrent()){
  closeSleepSession();sleepNotice('保存内容が変更されました。睡眠編成を開き直してください。');
 }
 refresh();
});
root.addEventListener('e7-calculation-input-saved',refresh);
// The shell already dispatches pageshow on plan-tab activation. The local
// minute check also covers standalone U3 and a continuously open PWA;
// visibility recovery covers Android timer throttling without a reload.
root.addEventListener('pageshow',()=>{refreshAdoptedDay();refresh();});
function refreshBoundary(){
 const picked=selected();
 if(picked?.id===data?.eventId&&picked?.weekStart===data?.weekStart&&data?.clock){
  const clock=deps.weekClock.build(picked.weekStart,instant());
  if(clock.phase!==data.clock.phase||canonicalInput(futureDays({clock}))!==canonicalInput(futureDays(data))){
   if(!q('sleep-manual').hidden)closeSleepSession();
   refresh();return;
  }
  if(clock.phase==='DURING'&&store.skillMealPeriod(clock.asOf)!==store.skillMealPeriod(data.clock.asOf)){
   refresh();return;
  }
 }
 refreshAdoptedDay();
}
doc.addEventListener('visibilitychange',()=>{
 if(doc.visibilityState==='visible')refreshBoundary();
});
root.setInterval(()=>{
 if(doc.visibilityState!=='hidden')refreshBoundary();
},60000);
root.PokeF4CIntegratedUI=Object.freeze({refresh,
 isProposing:()=>!!activeProposal,
 status:()=>({context:data?.status||'NONE',identityReady:!!bound,
  eligibleCount:eligibleIndices.size,problem:error||''}),
 isAdopted:(e)=>
 !!plan&&['ADOPTED','STALE_ADOPTED'].includes(plan.status)&&
 e?.weekStart===data?.weekStart&&e?.id===data?.eventId});
void synchronize(true);
})(window);
