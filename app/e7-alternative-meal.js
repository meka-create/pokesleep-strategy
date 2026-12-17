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
  const invalid=values.some(v=>v===null||v>10000),sum=values.reduce((n,x)=>n+x,0);
  el('total').textContent=invalid||sum>session.capacity?'—':sum.toLocaleString('ja-JP')+'個';
  el('required').replaceChildren();
  const show=(text,state='error')=>{result.dataset.state=state;result.textContent=text;};
  if(scanning)return show('画像を読み取り中です。','waiting');
  if(invalid)return show('食材数は0〜10,000の整数で入力してください。');
  if(sum>session.capacity)return show('食材バッグの容量を超えています。');
  if(!size)return show('鍋容量は1以上の整数で入力してください。');
  if(session.failed)return show('画像を読み取れませんでした。再選択するか、手入力してください。');
  if(!session.started)return show('食材在庫を入力すると、代替料理を提案します。','waiting');
  const winner=best(session,Object.fromEntries(foods.map((k,i)=>[k,values[i]])),size);
  if(!winner)return show('現在の条件で作れる代替料理はありません。','none');
  show(winner.name,'recipe');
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
    if(failed&&session)session.failed=inputs.map(i=>number(i.value));
    calculate();
   },
   validate:(values,frames)=>values.reduce((a,b)=>a+b,0)<=session.capacity&&
    frames.every(f=>!f.bag||f.bag.capacity===session.capacity),
   apply:values=>{inputs.forEach((i,n)=>i.value=values[n]);session.failed=null;session.started=true;calculate();}});
  for(const i of [...inputs,pot]){
   const edited=e=>{
    if(session&&i!==pot&&e.isTrusted&&!e.isComposing){
     const value=number(i.value);
     if(value!==null&&value<=10000){
      session.started=true;
      if(session.failed&&value!==session.failed[inputs.indexOf(i)]&&
         inputs.reduce((sum,input)=>sum+(number(input.value)??0),0)<=session.capacity)session.failed=null;
     }
    }
    stop(); // cancel stale scans and recompute through the state callback
    if(e.isComposing){result.textContent='';el('required').replaceChildren();}
   };
   i.addEventListener('input',edited);
   i.addEventListener('compositionend',edited);
   i.addEventListener('focus',()=>{i.select();i.scrollIntoView({block:'center'});});
   if(i!==pot)i.addEventListener('blur',()=>{
    if(i.value===''&&session){i.value='0';calculate();}
   });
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
   for(const i of inputs)i.value='0';
   el('images').open=false;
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
