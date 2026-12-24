'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const host={};
for(const file of ['app/e7-alternative-meal.js','app/e7-stock-import.js','app/e7-master-v122.js',
 'app/e7-recipes-v122.js','f4/f4-chronological-core-v1.js','f4/f4-m1-lite-energy-v128.js',
 'f4/f4-m2-meal-reserves-v129.js']){
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),host,{filename:file});
}
const {mealIndex,number,best}=host.PokeAlternativeMeal;
const {FOOD:foods,build}=host.PokeM2MealReservesV129;
test('ALT uses JST meals independently of collection and ends at Sunday midnight',()=>{
 const week='2026-12-07',start=Date.parse(week+'T00:00:00+09:00');
 for(let d=0;d<7;d++)for(const [h,a,b] of [[0,d?d*4-1:null,d?d*4-1:null],
  [4,d?d*4-1:null,d*4+1],[7.5,d*4+1,d*4+1],[12,d*4+1,d*4+2],[18,d*4+2,d*4+3],
  [24,d*4+3,d===6?null:d*4+3]]){
  for(const ms of [-1,0,1])assert.equal(mealIndex(week,new Date(start+(d*24+h)*3600000+ms).toISOString()),ms<0?a:b);
 }
});
test('ALT incomplete input, zero and composite image completeness',()=>{
 for(const s of ['','1.','-1','1.5','1e3',' ','99999999999999999'])assert.equal(number(s),null);
 assert.equal(number('0'),0);
 const single=count=>host.PokeStockImport.combine([{bag:{total:count,capacity:1200},cards:[{id:'apple',state:'normal',count}]}],foods,1);
 assert.equal(single(999)[foods.indexOf('apple')],999);
 assert.throws(()=>single(1000));
 const frames=[{cards:foods.map(id=>({id,state:'normal',count:1})),bag:null}];
 const combine=()=>host.PokeStockImport.combine(frames,foods,frames.length);
 assert.equal(combine().length,20);
 frames[0].cards.pop();assert.throws(combine);
 frames[0].bag={total:19,capacity:800};assert.equal(combine()[19],0);
 frames.push({cards:[{id:foods[0],state:'normal',count:2}],bag:null});assert.throws(combine);
});
test('ALT suffix and winner vs direct enumeration, no double reservation or mutations',()=>{
 const raw=host.PokeRecipes,m1=host.PokeM1LiteEnergyV128,master=host.PokeMaster;
 const zero=Object.fromEntries(foods.map(k=>[k,0]));
 const stock=Object.freeze(Object.fromEntries(foods.map(k=>[k,40])));
 const c={foods,zero,capacity:800,current:'curry_18',category:'all',fb:50,dish:1.5,m1,
  policy:m1.extraFoodPolicy(foods,master.strength),raw:new Map(raw.map(r=>[r.id,r])),
  recipes:host.PokeF4ChronologicalCore.normalizeRecipes(raw),keep:{herb:41,apple:7}};
 const slots=[{day:-1,slot:'sleep',source:'PREVIOUS_WEEK_SLEEP',recipeId:null}];
 for(let day=0;day<7;day++)for(const slot of ['morning','noon','evening','sleep'])
  slots.push({day,slot,recipeId:slot==='sleep'?null:raw[slots.length].id});
 const suffix=build(slots,raw).afterByWindow;
 for(let i=0;i<29;i++)for(const k of foods){
  const n=slots.slice(i+1).reduce((s,x)=>s+(c.raw.get(x.recipeId)?.requirements[k]||0),0);
  assert.equal(suffix[i].find(x=>x.foodCode===k)?.count||0,n);
 }
 for(const category of ['all','curry','salad','dessert'])for(const pot of [6,7,57,69,138,309]){
  const rows=[];
  for(const r of raw){
   if(r.id===c.current||category!=='all'&&category!==r.type)continue;
   const spare=foods.map(k=>Math.max(0,40-(c.keep[k]||0))-(r.requirements[k]||0));
   let room=pot-Object.values(r.requirements).reduce((a,b)=>a+b,0);
   if(room<0||spare.some(n=>n<0))continue;
   const extra=foods.flatMap((k,i)=>Array(spare[i]).fill(master.strength[k])).sort((a,b)=>b-a)
    .slice(0,room).reduce((a,b)=>a+b,0);
   rows.push({id:r.id,value:Math.floor((r.strength70+extra)*2.25+1e-9)});
  }
  rows.sort((a,b)=>b.value-a.value||(a.id<b.id?-1:1));
  const win=best({...c,category},stock,pot);
  assert.equal(win?.id,rows[0]?.id);assert.equal(win?.energy,rows[0]?.value);
 }
 for(const n of [999,1000,1200,10000]){
  const large={...c,capacity:n};
  assert.equal(best(large,{...zero,apple:n},7).id,'apple_curry');
  assert.equal(best(large,{...zero,apple:n,milk:1},7),undefined);
  assert.equal(best({...large,keep:{apple:n-6}},{...zero,apple:n},7),null);
 }
 assert.equal(best({...c,capacity:10001},{...zero,apple:10001},7),undefined);
 const apple={...zero,apple:14};
 assert.equal(best(c,apple,7).id,'apple_curry');
 assert.equal(best(c,apple,6),null);
 assert.equal(best({...c,current:'apple_curry'},apple,7),null);
 const ties=['b','a'].map(id=>({...raw.find(r=>r.id==='apple_curry'),id}));
 assert.equal(best({...c,recipes:host.PokeF4ChronologicalCore.normalizeRecipes(ties),
  raw:new Map(ties.map(r=>[r.id,r]))},apple,7).id,'a');
});

test('v197 read compatibility ignores only the owned F3 tuple, preserving actual skill conditions',()=>{
 const env={};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../f4/f4-c-real-storage-v112.js'),'utf8'),env);
 const {samePlanningBasis}=env.PokeF4CRealStoreV112;
 const owner={weekStart:'2026-12-07',eventId:'manual:2026-12-07'};
 const legacy=JSON.stringify({...owner,kind:'F3_STOCKPILE_PREF_V120',version:1});
 for(const kind of ['ACTUAL_PREP_SKILLS','PREP_SKILLS']){
  const src=[{food:'curry'},{pot:57},null,true,null];
  const old=Object.freeze({...owner,planningBasis:JSON.stringify([...src,legacy,[kind,0,0]])});
  const current=JSON.stringify([...src,[kind,0,0]]);
  assert(samePlanningBasis(old,current));
  assert(!samePlanningBasis({...old,eventId:'other'},current));
  assert(!samePlanningBasis(old,JSON.stringify([...src,[kind,1,0]])));
  assert(!samePlanningBasis(old,current.replace('57','69')));
 }
});
