/* F3 v121: compact, event-owned recipe selector in the EXISTING U2 lower card.
 * Keep the upper 19 ingredient cards and both top tab anchors bit-for-bit intact.
 * Editing only previews; persistence is explicit and atomic for both keys.
 */
(function(root){
 'use strict';
 if(root.__e7ScreenPending||!root.PokeF4CRealStoreV112?.guardUndoScreen(root))return;
 const calc=root.PokeF3StockpileV120,card=document.getElementById('e6-prep-category-card');
 if(!calc||!card)return;
 const q=s=>document.querySelector(s),types=calc.CATS,allRecipes=root.PokeRecipes;
 const selectedKey='pokesleep-strategy-u3-e3-v1:selected';
 const qs=new URLSearchParams(location.search);
 let selected=null;
 try{selected=JSON.parse(localStorage.getItem(selectedKey)||'null');}catch(_){}
 const week=qs.get('eventStart')||selected?.weekStart;
 const id=qs.get('eventId')||(selected?.weekStart===week?selected?.id:null);
 const goodWeek=/^\d{4}-\d{2}-\d{2}$/.test(week||'')&&
  new Date(week+'T12:00:00Z').getUTCDay()===1;
 const valid=goodWeek&&typeof id==='string'&&id.length>0&&id.length<=160;
 const key=(w,e)=>'pokesleep-strategy-f3-v120:prep:'+w+':'+encodeURIComponent(e);
 const oldKey=valid?'pokesleep-strategy-u2-e6-prep-v1:'+week+':'+encodeURIComponent(id):null;
 const newKey=valid?key(week,id):null;
 const saveButton=q('#prep-save'),message=q('#prep-message');
 const countGroup=card.querySelector('.e6-prep-count');
 const typeGroup=q('#e6-prep-types');
 const title=card.querySelector('.card-heading');
 if(!saveButton||!countGroup||!typeGroup||!title)return;
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const cats=v=>Array.isArray(v)&&v.length>=1&&v.length<=3&&
  new Set(v).size===v.length&&v.every(c=>types.includes(c));
 const servings=n=>Number.isSafeInteger(n)&&n>=1&&n<=21;
 function validSettings(r){
  // Allocation and timestamps were not required by earlier readers.
  // Never judge an old recipe by today's pot, camp or top-five ranking.
  return cats(r.categories)&&object(r.selectedRecipes)&&object(r.targetMeals)&&
   (r.allocatedMeals===undefined||object(r.allocatedMeals))&&
   r.categories.every(c=>{
    const recipe=r.selectedRecipes[c],target=r.targetMeals[c];
    return typeof recipe==='string'&&allRecipes.some(x=>x.id===recipe&&x.type===c)&&
     (target==='auto'||servings(target))&&
     (r.allocatedMeals===undefined||servings(r.allocatedMeals[c]));
   });
 }
 function inspect(raw,legacy,w,e){
  if(raw===null)return {state:'absent'};
  let r;
  try{r=JSON.parse(raw);}catch(_){return {state:'unknown'};}
  if(!object(r)||r.version!==1||
   (legacy?r.kind!==undefined:r.kind!=='F3_STOCKPILE_PREF_V120'))return {state:'unknown'};
  if(r.weekStart!==w||r.eventId!==e)return {state:'foreign'};
  if(!legacy&&!Array.isArray(allRecipes))return {state:'unavailable'};
  const ok=legacy?object(r.prep)&&cats(r.prep.categories)&&
   r.prep.count===r.prep.categories.length:validSettings(r);
  return ok?{state:'valid',record:r}:{state:'damaged'};
 }
 function read(w,e){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(w||'')||typeof e!=='string'||!e)return null;
  return inspect(localStorage.getItem(key(w,e)),false,w,e).record??null;
 }
 function oldCategories(){
  if(!valid)return [];
  try{
   const r=inspect(localStorage.getItem(oldKey),true,week,id).record;
   return r?types.filter(c=>r.prep.categories.includes(c)):[];
  }catch(_){return [];}
 }
 const messages={
  damaged:'保存済みの料理設定を正しく読み込めません。設定を選び、保存時に再設定を確認してください。',
  unknown:'料理設定の形式を確認できないため上書きできません。アプリの更新と保存内容を確認してください。',
  foreign:'料理設定の対象が一致しません。作戦タブでイベントを確認してください。',
  unavailable:'料理設定を読み取れません。保存領域を確認して再読み込みしてください。'
 };
 function settingsPair(w=week,e=id){
  if(w!==week||e!==id)return {issue:'foreign'};
  try{
   const oldRaw=localStorage.getItem(oldKey),newRaw=localStorage.getItem(newKey);
   const states=[inspect(oldRaw,true,week,id).state,inspect(newRaw,false,week,id).state];
   const issue=['unavailable','unknown','foreign','damaged'].find(s=>states.includes(s));
   return {oldRaw,newRaw,issue};
  }catch(_){return {issue:'unavailable'};}
 }
 function cfg(){
  try{
   const raw=localStorage.getItem('pokesleep-strategy-e7-player-v1');
   const player=raw?JSON.parse(raw):null;
   const suffix=week+':'+encodeURIComponent(id);
   const prefix='pokesleep-strategy-u3-e3-v1:'+suffix+':';
   if(player?.version!==1)return {};
   const c=root.PokeE7E1.validateConditionLedger(JSON.parse(localStorage.getItem(prefix+'conditions')));
   const fields=c?.weekStart===week&&c.eventId===id?c.confirmed?.fields:null;
   if(!['','curry','salad','dessert','all'].includes(fields?.food)||typeof fields.camp!=='boolean')
    return {eventBlocked:'イベントの料理・チケット条件を確認してください。'};
   const lite=root.PokeM1LiteEnergyV128;
   const verified=root.PokeF3M3EventV131?.resolveSaved({
    weekStart:week,eventId:id,fields,missingFields:c.confirmed.missingFields,
    potCapacity:player?.pot,planRaw:localStorage.getItem(prefix+'plan')
   },lite,root.PokeMaster);
   return {potCapacity:['EVENT_READY','PREP_PENDING'].includes(verified?.status)?verified.effectivePot:null,
    bagCapacity:player?.bag,camp:fields?.camp,
    // One fixed weekly food = mutually exclusive alternative food cases.
    preparationMode:fields?.food==='all'?'ALL_MEALS':'ALTERNATIVE_WEEKLY_FOOD',
    eventBlocked:verified?.status==='BLOCKED'?
     lite?.eventIssue(verified)||'作戦タブのイベント条件とプレイヤー設定の鍋容量を確認してください。':null};
  }catch(_){return {eventBlocked:'イベント条件とプレイヤー設定を確認してください。'};}
 }
 function categories(){
  const count=Number(q('[data-stock-count][aria-pressed="true"]')?.dataset.stockCount||0);
  if(count===3)return [...types];
  const active=types.filter(c=>q('[data-stock-type="'+c+'"]')?.getAttribute('aria-pressed')==='true');
  return active.length===count?active:[];
 }
 const summary=document.createElement('div');summary.id='prep-v121-summary';
 summary.setAttribute('aria-live','polite');
 title.after(summary);
 const section=document.createElement('div');section.id='f3-v120-controls';
 section.setAttribute('aria-label','レシピと目標食数');
 const notice=document.createElement('p');notice.id='f3-v120-warning';
 notice.setAttribute('role','status');section.append(notice);
 typeGroup.after(section);
 const actions=document.createElement('div');actions.id='prep-v121-actions';
 const cancel=document.createElement('button');cancel.type='button';
 cancel.id='prep-v121-cancel';cancel.className='btn secondary';cancel.textContent='キャンセル';
 saveButton.before(actions);actions.append(cancel,saveButton);
 const style=document.createElement('style');style.id='prep-v121-style';
 style.textContent=
  '#e6-prep-category-card:not(.prep-v121-editing) .e6-prep-count,'+
  '#e6-prep-category-card:not(.prep-v121-editing) .e6-prep-types,'+
  '#e6-prep-category-card:not(.prep-v121-editing) #f3-v120-controls{display:none!important}'+
  '#prep-v121-summary{margin-top:7px;display:grid;gap:5px;font-size:12px;line-height:1.4}'+
  '.prep-v121-summary-row{display:grid;grid-template-columns:54px minmax(0,1fr) auto;align-items:center;gap:5px}'+
  '.prep-v121-summary-row span:nth-child(2){min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.prep-v121-summary-row strong{color:var(--gold);font-size:12px;font-variant-numeric:tabular-nums}'+
  '.prep-v121-summary-type{color:var(--muted);font-size:11px}'+
  '.prep-v121-capacity{display:flex;justify-content:space-between;align-items:center;gap:7px;padding-top:6px;margin-top:4px;border-top:1px solid var(--line);font-size:11px}'+
  '.prep-v121-capacity strong{color:var(--gold);font-variant-numeric:tabular-nums}'+
  '#f3-prep-status:empty{display:none}'+
  '#f3-b-production>summary{cursor:pointer;font-weight:700;font-size:12px}'+
  '.ingredient-picks{display:grid;grid-template-columns:30px minmax(0,1fr);gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}'+
  '.ingredient-picks img{width:30px;height:30px;object-fit:contain}'+
  '#f3-v120-controls{display:grid;gap:4px;margin-top:9px}'+
  '.prep-v121-row{display:grid;grid-template-columns:54px minmax(0,1fr) 98px;gap:6px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)}'+
  '.prep-v121-row:last-child{border-bottom:0}'+
  '.prep-v121-row .custom-select{--text:var(--ink)}'+
  '.prep-v121-row .custom-trigger{min-height:40px;padding:5px 7px;font:inherit;font-size:12px;overflow-wrap:anywhere}'+
  '.prep-v121-row .custom-opt{padding:7px;font-size:12px}'+
  '#f3-v120-warning{font-size:11px;color:#e3c48b;margin:2px 0;line-height:1.45}'+
  '#f3-v120-warning:empty{display:none}'+
  '#prep-v121-actions{display:flex;gap:7px;margin-top:9px}'+
  '#prep-v121-actions .btn{flex:1;min-width:0;width:auto;margin:0}'+
  '#prep-v121-cancel[hidden]{display:none!important}'+
  '#e6-prep-category-card.prep-v121-editing #prep-v121-summary .prep-v121-summary-row{display:none}'+
  '@media(max-width:350px){.prep-v121-row{grid-template-columns:44px minmax(0,1fr) 85px;gap:4px}.prep-v121-row .custom-trigger{font-size:11px;padding:4px}.prep-v121-summary-row{grid-template-columns:44px minmax(0,1fr) auto}}';
 document.head.append(style);
 const label={curry:'カレー',salad:'サラダ',dessert:'デザート'};
 let saved=null;
 try{if(valid)saved=read(week,id);}catch(_){}
 let recipes={},meals={},editing=false,needsReview=false,warning='';
 // One editor is opened automatically only when the event lacks a saved category.
 editing=valid&&oldCategories().length===0;
 function resetDraft(){
  saved=valid?read(week,id):null;
  recipes={...(saved?.selectedRecipes||{})};
  meals={...(saved?.targetMeals||{})};
  needsReview=false;warning='';
 }
 try{resetDraft();}catch(_){saved=null;recipes={};meals={};warning='保存データの形式を確認してください。';}
 // One editor owns selection, preview and the atomic two-key save.
 let count=0,chosen=[];
 function reflect(){
  for(const b of countGroup.querySelectorAll('[data-stock-count]')){
   b.setAttribute('aria-pressed',String(Number(b.dataset.stockCount)===count));b.disabled=!valid;
  }
  typeGroup.hidden=count===0||count===3;
  for(const b of typeGroup.querySelectorAll('[data-stock-type]')){
   const active=chosen.includes(b.dataset.stockType);
   b.setAttribute('aria-pressed',String(active||count===3));
   b.disabled=!valid||count===3||(!active&&chosen.length>=count);
  }
 }
 function restoreButtons(){
  chosen=oldCategories();count=chosen.length;reflect();
 }
 restoreButtons();
 function recipeOptions(type,settings){
  const ranked=calc.catalog(allRecipes,type,settings.potCapacity,settings.camp);
  // Keep a previously saved smaller dish available when editing its plan.
  return ranked.filter((r,index)=>index<5||r.id===saved?.selectedRecipes?.[type]);
 }
 function build(){
  const cats=categories(),conf=cfg();
  const chosen={},wanted={};
  for(const c of cats){
   const top=recipeOptions(c,conf);
   if(top.length)chosen[c]=recipes[c]||top[0].id;
   wanted[c]=meals[c]??'auto';
  }
  return {categories:cats,...conf,recipes:allRecipes,
   selectedRecipes:chosen,targetMeals:wanted};
 }
 function calculate(input){
   if(input.eventBlocked)return {status:'BLOCKED',message:input.eventBlocked};
   return calc.make(input);
 }
 function savedResult(){
  const cats=oldCategories();
  if(!cats.length)return null;
  const setting=cfg();
   if(setting.eventBlocked)return {status:'BLOCKED',message:setting.eventBlocked};
   return calc.make({recipes:allRecipes,categories:cats,...setting,
   selectedRecipes:saved?.selectedRecipes,
   targetMeals:saved?.allocatedMeals??saved?.targetMeals});
 }
 function preview(){if(!editing||!valid)return null;const input=build();
  let result;return {input,get result(){return result??=calculate(input);}};}
 function line(parent,cls,text){
  const el=document.createElement('span');el.className=cls||'';
  el.textContent=text;parent.append(el);return el;
 }
 function drawSummary(result){
  summary.replaceChildren();
  if(!valid){line(summary,'prep-v121-hint','作戦でイベントを選択してください。');return;}
  if(!result){line(summary,'prep-v121-hint','備蓄する料理を設定してください。');return;}
  if(result.status!=='PROVISIONAL'){
   line(summary,'prep-v121-hint',result.message||'料理の設定を確認してください。');
   return;
  }
  for(const cat of result.categories){
   const row=document.createElement('div');row.className='prep-v121-summary-row';
   line(row,'prep-v121-summary-type',label[cat.type]);
   line(row,'',cat.name);
   const strong=document.createElement('strong');strong.textContent=cat.count+'食';row.append(strong);
   summary.append(row);
  }
  const bottom=document.createElement('div');bottom.className='prep-v121-capacity';
  line(bottom,'',editing?'備蓄後の空き・未保存プレビュー':'備蓄後の空き');
  const free=document.createElement('strong');
  free.textContent=result.capacity.free.toLocaleString('ja-JP')+' / '+
   result.capacity.bag.toLocaleString('ja-JP')+'個';
  bottom.append(free);summary.append(bottom);
 }
 function broadcast(){root.dispatchEvent(new Event('pokesleep-prep-v121-preview'));}
 function draw(){
  card.classList.toggle('prep-v121-editing',editing);
  cancel.hidden=!editing||oldCategories().length===0;
  saveButton.textContent=editing?'料理・食数を保存':'料理・食数を変更';
  saveButton.disabled=!valid;
  message.textContent='';
  section.querySelectorAll('.prep-v121-row').forEach(n=>n.remove());
  const p=editing?preview():null;
  const result=p?p.result:savedResult();
  drawSummary(result);
  const issue=valid&&settingsPair().issue;
  if(issue)line(summary,'prep-v121-hint',messages[issue]);
  notice.textContent=warning;
  if(!editing){broadcast();return;}
  if(!p?.input.categories.length){
   notice.textContent=warning||'カテゴリ数と料理カテゴリを選択してください。';
   broadcast();return;
  }
  for(const type of p.input.categories){
   const top=recipeOptions(type,p.input);
   const row=document.createElement('div');row.className='prep-v121-row';
   line(row,'prep-v121-summary-type',label[type]);
   const recipeSelect=document.createElement('select');
   recipeSelect.setAttribute('aria-label',label[type]+'のレシピ');
   if(top.length&&!top.some(r=>r.id===p.input.selectedRecipes[type])){
    const stale=document.createElement('option');
    stale.value=p.input.selectedRecipes[type];stale.disabled=true;
    stale.textContent='保存した料理を再確認してください';recipeSelect.append(stale);
   }
   for(const r of top){
    const o=document.createElement('option');o.value=r.id;
    o.textContent=r.name+'（'+r.baseStrength.toLocaleString('ja-JP')+'）';
    recipeSelect.append(o);
   }
   recipeSelect.value=p.input.selectedRecipes[type]||'';
   recipeSelect.addEventListener('change',()=>{
    recipes[type]=recipeSelect.value;warning='';needsReview=false;
    const next=build(),count=meals[type];
    if(count!=='auto'&&count!==undefined&&
     !calc.mealOptions(next,type).includes(count)){
     meals[type]='auto';
     warning='新しい料理では以前の食数が容量を超えるため、自動に変更しました。';
    }
    draw();
   });
   recipeSelect.id='prep-recipe-'+type;
   const mealSelect=document.createElement('select');
   mealSelect.setAttribute('aria-label',label[type]+'の目標食数');
   const allowed=calc.mealOptions(p.input,type);
   const auto=document.createElement('option');auto.value='auto';
   const autoCount=result.status==='PROVISIONAL'?result.counts[type]:null;
   auto.textContent='自動'+(autoCount?'（'+autoCount+'食）':'');
   mealSelect.append(auto);
   for(const n of allowed){
    const o=document.createElement('option');o.value=String(n);o.textContent=n+'食';
    mealSelect.append(o);
   }
   const chosen=p.input.targetMeals[type];
   if(chosen!=='auto'&&result.reason==='RECIPE_SELECTION_STALE'){
    const previous=document.createElement('option');previous.value=String(chosen);
    previous.textContent=chosen+'食';previous.disabled=true;mealSelect.append(previous);
    mealSelect.value=String(chosen);
   }else if(chosen!=='auto'&&!allowed.includes(chosen)){
    meals[type]='auto';needsReview=true;
    warning='他の料理・バッグ容量の変更で、食数が容量を超えました。食数を再確認してください。';
    mealSelect.value='auto';
   }else mealSelect.value=String(chosen);
   mealSelect.addEventListener('change',()=>{
    meals[type]=mealSelect.value==='auto'?'auto':Number(mealSelect.value);
    needsReview=false;warning='';draw();
   });
   mealSelect.id='prep-meal-'+type;
   row.append(recipeSelect,mealSelect);section.append(row);
   for(const select of [recipeSelect,mealSelect])PokeSelect.buildSelect(select.id,select.getAttribute('aria-label'));
  }
  notice.textContent=warning;
  broadcast();
 }
 function openEditor(){
  try{resetDraft();}catch(_){warning='保存データを読み込めません。';}
  restoreButtons();
  editing=true;
  draw();
 }
 function closeEditor(){
  editing=false;needsReview=false;warning='';
  try{resetDraft();}catch(_){warning='保存データを読み込めません。';}
  draw();
 }
 card.addEventListener('click',e=>{
  const b=e.target.closest('[data-stock-count],[data-stock-type]');
  if(!b||!editing||!valid||b.disabled)return;
  if(b.dataset.stockCount){
   count=Number(b.dataset.stockCount);chosen=[];
  }else{
   const name=b.dataset.stockType;
   if(chosen.includes(name))chosen=chosen.filter(c=>c!==name);
   else if(chosen.length<count)chosen.push(name);
  }
  reflect();warning='';needsReview=false;draw();
 });
 cancel.addEventListener('click',closeEditor);
 let confirming=false,revision=0;
 root.addEventListener('pagehide',()=>{revision++;});
 root.addEventListener('message',event=>{
  if(!confirming||event.source!==root.parent||event.origin!==location.origin||
     event.data?.protocol!=='pokesleep-e7-v51'||event.data.action!=='dismiss-menu')return;
  revision++;
  if(q('#e7-feedback-title')?.textContent==='料理設定の再設定')q('#e7-feedback-cancel')?.click();
 });
 const conditions=valid?'pokesleep-strategy-u3-e3-v1:'+week+':'+encodeURIComponent(id)+':conditions':null;
 function available(){
  return root.__e7InventoryAvailable?.()&&typeof root.PokeF4CRealStoreV112?.guardUndoScreen==='function';
 }
 function ownsSelection(){
  if(root.__e7ScreenPending||root.__e7ScreenFailed||root.document.documentElement.inert)return false;
  if(root.__pokesleepE7ResetRevoked||!card.isConnected||card.closest('[inert],[hidden]'))return false;
  if(root.parent===root)return true;
  if(root.frameElement?.hidden||root.frameElement?.inert)return false;
  try{
   const owner=JSON.parse(localStorage.getItem(selectedKey));
   return owner?.weekStart===week&&owner.id===id;
  }catch(_){return false;}
 }
 function warn(text){
  warning=text;
  if(editing)notice.textContent=text;
  else summary.textContent=text;
 }
 function sameDraft(a,b){
  // Exclude the shared recipe catalogue from the confirmation snapshot.
  const {recipes:catalogA,...left}=a,{recipes:catalogB,...right}=b;
  return catalogA===catalogB&&JSON.stringify(left)===JSON.stringify(right);
 }
 function writePair(prior,oldRecord,newRecord){
  let wroteOld=false;
  try{
   localStorage.setItem(oldKey,JSON.stringify(oldRecord));
   wroteOld=true;
   localStorage.setItem(newKey,JSON.stringify(newRecord));
   return true;
  }catch(_){
   // setItem is atomic for one key. Do not rewrite the failing key.
   try{
    if(wroteOld){
     if(localStorage.getItem(oldKey)!==JSON.stringify(oldRecord))throw Error('changed');
     if(prior.oldRaw===null)localStorage.removeItem(oldKey);
     else localStorage.setItem(oldKey,prior.oldRaw);
    }
    if(localStorage.getItem(oldKey)!==prior.oldRaw||
       localStorage.getItem(newKey)!==prior.newRaw)throw Error('rollback');
   }catch(_){
    warn('保存に失敗し、元の料理設定への復旧を確認できません。再読み込みして保存内容を確認してください。');
    return false;
   }
   warn('保存できませんでした。既存のデータは保護しています。');
   return false;
  }
 }
 saveButton.addEventListener('click',async()=>{
  if(!root.PokeF3PrepPrefsV120||card.inert)return;
  if(!valid||confirming)return;
  const changed='保存内容またはイベントの選択が変わりました。準備を開き直してください。';
  if(!ownsSelection()){warn(changed);return;}
  try{
   if(!available()){warn(messages.unavailable);return;}
   if(!root.PokeF4CRealStoreV112.guardUndoScreen(root))return;
  }catch(_){warn(messages.unavailable);return;}
  if(!editing){openEditor();return;}
  const prior=settingsPair();
  if(prior.issue&&prior.issue!=='damaged'){warn(messages[prior.issue]);return;}
  const input=build(),result=calculate(input);
  if(result.status!=='PROVISIONAL'||needsReview){
   warning=needsReview?'目標食数を確認してください。':
    result.message||'料理・食数の設定を確認してください。';
   draw();return;
  }
  if(prior.issue==='damaged'){
   const token=revision;
   let ledger;
   try{ledger=localStorage.getItem(conditions);}catch(_){warn(messages.unavailable);return;}
   if(!ledger||!root.PokeUI?.confirm){warn(changed);return;}
   confirming=true;
   try{
    if(!await root.PokeUI.confirm('保存済みの料理設定を正しく読み込めません。'+
     'このイベントの料理・食数の設定を、入力した内容で置き換えますか？在庫や採用済み作戦は変更されません。',
     {title:'料理設定の再設定',okText:'再設定する',danger:true}))return;
   }finally{confirming=false;}
   if(!editing||revision!==token||!ownsSelection()){warn(changed);return;}
   try{
    if(!available()){warn(messages.unavailable);return;}
    if(!root.PokeF4CRealStoreV112.guardUndoScreen(root))return;
    const now=settingsPair();
    if(now.issue==='unavailable'){warn(messages.unavailable);return;}
    if(now.issue!=='damaged'||now.oldRaw!==prior.oldRaw||now.newRaw!==prior.newRaw||
       localStorage.getItem(conditions)!==ledger||!sameDraft(build(),input)){
     warn(changed);return;
    }
   }catch(_){warn(messages.unavailable);return;}
  }
  const stamp=new Date().toISOString();
  const oldRecord={version:1,weekStart:week,eventId:id,
   prep:{count:input.categories.length,categories:input.categories},savedAt:stamp};
  const newRecord={kind:'F3_STOCKPILE_PREF_V120',version:1,weekStart:week,eventId:id,
   categories:input.categories,selectedRecipes:result.selectedRecipes,
   targetMeals:result.targetMeals,allocatedMeals:result.counts,savedAt:stamp};
  if(!ownsSelection()||!available()){warn(messages.unavailable);return;}
  if(!writePair(prior,oldRecord,newRecord))return;
  saved=newRecord;editing=false;needsReview=false;warning='';
  draw();root.PokeUI.toast('料理・食数を保存しました');
  root.dispatchEvent(new Event('pokesleep-prep-v120-saved'));
 });
 const refresh=()=>draw();
 root.addEventListener('storage',e=>{
  if(!e.key||[oldKey,newKey,selectedKey,conditions,root.PokeF4CRealStoreV112?.UNDO_PENDING].includes(e.key))revision++;
  if(e.key===oldKey||e.key===newKey||
   e.key==='pokesleep-strategy-e7-player-v1'||e.key?.startsWith('pokesleep-strategy-u2-e2-v1:')){
   if(e.key===oldKey||e.key===newKey){
    try{resetDraft();}catch(_){warning='保存内容を確認してください。';}
    editing=false;
   }
   draw();
  }
 });
 q('#save-inventory')?.addEventListener('click',()=>queueMicrotask(draw));
 draw();
 root.PokeF3PrepPrefsV120=Object.freeze({key,read,settingsPair,build,categories,refresh,preview,
  isEditing:()=>editing});
 card.inert=false;
})(window);
