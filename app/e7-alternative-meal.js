/* Read-only alternative meals. No storage or planner calls. */
(function(root){
'use strict';
function mealIndex(week,now){
 const hours=(Date.parse(now)-Date.parse(week+'T04:00:00+09:00'))/3600000;
 if(!(hours>=0&&hours<164))return null;
 const h=hours%24;
 return 1+4*Math.floor(hours/24)+(h<8?0:h<14?1:2);
}
function number(s){
 if(!/^[0-9]+$/.test(s)||!Number.isSafeInteger(+s))return null;
 return +s;
}
function best(c,stock,pot){
 const {foods,keep,recipes,category,current,m1,fb,dish,policy}=c;
 if(!current||!Number.isSafeInteger(pot)||pot<=0||
    foods.some(k=>!Number.isSafeInteger(stock[k])||stock[k]<0||stock[k]>10000)||
    foods.reduce((n,k)=>n+stock[k],0)>c.capacity)return;
 const free=Object.fromEntries(foods.map(k=>[k,Math.max(0,stock[k]-(keep[k]||0))]));
 let winner=null;
 for(const r of recipes){
  if(r.id===current||category!=='all'&&category!==r.type||r.size>pot||
    foods.some(k=>r.requirements[k]>free[k]))continue;
  const extra=policy.consume({...free},c.zero,r,new Map([[0,1]]),pot,false,false);
  const raw=c.raw.get(r.id),energy=m1.recipeEnergy(raw,fb,dish,extra).base;
  if(!winner||energy>winner.energy||energy===winner.energy&&r.id<winner.id)
   winner={id:r.id,name:raw.name,requirements:raw.requirements,energy};
 }
 return winner;
}
function create(deps,live){
 const doc=root.document,el=id=>doc.getElementById('alt-'+id);
 const dialog=el('dialog'),pot=el('pot'),grid=el('grid'),result=el('name');
 const foods=root.PokeM2MealReservesV129.FOOD;
 const icon=k=>{
  const img=doc.createElement('img');
  img.alt=deps.master.ingredients[k];
  img.src=root.PokeE7PokemonDetail.ingredientIcons[img.alt];
  return img;
 };
 let session=null,stop,scanning=false,inputs;
 function showFood(node,counts){
  node.replaceChildren();
  for(const k of foods)if(counts[k]){
   const item=doc.createElement('span');
   item.append(icon(k),'×'+counts[k]);node.append(item);
  }
 }
 function clear(){
  session=null;stop?.();
  if(dialog.open)dialog.close();
  if(inputs)for(const i of inputs)i.value='';
  pot.value='';el('keep').replaceChildren();el('total').textContent='';
  el('required').replaceChildren();result.textContent='';
 }
 function check(){
  if(!session)return false;
  if(session.key!==live()){clear();return false;}
  return true;
 }
 function calculate(){
  if(!dialog.open||!check())return;
  const values=inputs.map(i=>number(i.value)),size=number(pot.value);
  const ready=!values.includes(null),sum=values.reduce((n,x)=>n+x,0);
  el('total').textContent='現在庫合計　'+(ready?sum+'個':'—');
  result.textContent='';el('required').replaceChildren();
  if(scanning)return;
  if(inputs.some((i,n)=>i.value!==''&&(values[n]===null||values[n]>10000))){
   result.textContent='食材数は0〜10,000の整数で入力してください';return;
  }
  if(pot.value!==''&&!size){result.textContent='鍋容量は1以上の整数で入力してください';return;}
  if(session.pending?.size){
   el('total').textContent+='　画像または全食材を再入力してください（残り'+session.pending.size+'欄）';
   return;
  }
  if(!ready||!size)return;
  if(sum>session.capacity){result.textContent='食材バッグの容量を超えています';return;}
  const winner=best(session,Object.fromEntries(foods.map((k,i)=>[k,values[i]])),size);
  if(winner===undefined)return;
  if(!winner){
   result.textContent='代替料理がありません';
   el('required').textContent='今後の料理に必要な食材を確保すると、現在作れる料理がありません。';
   return;
  }
  result.textContent=winner.name;
  showFood(el('required'),winner.requirements);
 }
 function init(){
  inputs=foods.map(k=>{
   const label=doc.createElement('label'),i=doc.createElement('input'),img=icon(k);
   label.className='food';i.dataset.key=k;i.inputMode='numeric';
   i.setAttribute('aria-label',img.alt);i.autocomplete='off';
   label.append(img,i);grid.append(label);return i;
  });
  stop=root.PokeStockImport.bind({inputs,prefix:'alt-',snapshot:()=>check()&&dialog.open?session.key:null,
   state:(busy,failed)=>{
    scanning=busy;
    // Only a failed read invalidates the retained inventory. Closing the
    // panel, cancelling or clearing the message cannot acknowledge it.
    if(failed&&session)session.pending=new Map(inputs.map(i=>[i,i.value]));
    calculate();
   },
   validate:(values,frames)=>values.reduce((a,b)=>a+b,0)<=session.capacity&&
    frames.every(f=>!f.bag||f.bag.capacity===session.capacity),
   apply:values=>{inputs.forEach((i,n)=>i.value=values[n]);session.pending=null;calculate();}});
  for(const i of [...inputs,pot]){
   const edited=e=>{
    const pending=session?.pending;
    if(e.isTrusted&&pending?.has(i)&&!e.isComposing&&pending.get(i)!==i.value){
     const value=number(i.value);
     if(value!==null&&value<=10000)pending.delete(i);
     else pending.set(i,i.value);
    }
    stop(); // cancel stale scans and recompute through the state callback
    if(e.isComposing){result.textContent='';el('required').replaceChildren();}
   };
   i.addEventListener('input',edited);
   i.addEventListener('compositionend',edited);
   i.addEventListener('focus',()=>i.scrollIntoView({block:'center'}));
  }
  const reveal=()=>{
   const active=doc.activeElement;
   if(dialog.open&&active?.inputMode==='numeric'&&dialog.contains(active))
    active.scrollIntoView({block:'center'});
  };
  root.addEventListener('resize',reveal);
  root.visualViewport?.addEventListener('resize',reveal);
  el('close').onclick=()=>{stop();dialog.close();};
  dialog.addEventListener('cancel',()=>stop());
  dialog.addEventListener('close',()=>{if(!dialog.open)stop();});
 }
 function open(key,c,visible,index,after){
  if(!key||key!==live())return;
  if(!inputs)init();
  if(session?.key!==key){
   clear();
   const m1=deps.m1Lite,event=m1.event(c,deps.master);
   if(event.status!=='EVENT_READY')return;
   const base=Math.floor(c.player.pot*event.potSize+1e-9);
   pot.value=m1.potLimit(base,index>=25,c.fields.camp);
   const keep=Object.fromEntries(after.map(x=>[x.foodCode,x.count]));
   session={key,foods,keep,capacity:c.player.bag,m1,fb:c.player.bonuses[c.fields.field],dish:event.dish,
    recipes:deps.baseCore.normalizeRecipes(deps.recipes),raw:new Map(deps.recipes.map(r=>[r.id,r])),
    current:visible.slots[index].recipeId,category:c.fields.food,
    zero:Object.fromEntries(foods.map(k=>[k,0])),policy:m1.extraFoodPolicy(foods,deps.master.strength)};
   showFood(el('keep'),keep);if(!after.length)el('keep').textContent='なし';
  }
  dialog.showModal();dialog.scrollTop=0;calculate();
 }
 return {open,check,clear};
}
root.PokeAlternativeMeal=Object.freeze({mealIndex,number,best,create});
})(globalThis);
