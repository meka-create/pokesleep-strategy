'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const file=fs.readFileSync(path.join(__dirname,'../f3/f3-stockpile-v120.js'),'utf8');
const sandbox={module:{exports:{}},globalThis:{}};
vm.runInNewContext(file,sandbox,{filename:'f3-stockpile-v120.js'});
const Calc=sandbox.module.exports;
const shop=(type,id,energy,requirements)=>({type,id,name:id,baseStrength:energy,requirements});
const RECIPES=[
 shop('curry','c1',1000,{apple:60}),shop('curry','c2',900,{apple:50}),
 shop('curry','c3',800,{apple:40}),shop('curry','c4',700,{apple:30}),
 shop('curry','c5',600,{apple:20}),shop('curry','c6',500,{apple:10}),
 shop('salad','s1',1000,{milk:50}),shop('dessert','d1',1000,{cacao:40})
];
const base={recipes:RECIPES,bagCapacity:200,potCapacity:80,camp:false,
 currentStock:{},categories:['curry'],selectedRecipes:{curry:'c1'}};
test('prep keeps the strongest five and the existing weekday choices',()=>{
 const a=Calc.catalog(RECIPES,'curry',80,false);
 assert.equal(a.length,5);assert.deepEqual(Array.from(a,r=>r.id),['c1','c2','c3','c4','c5']);
 for(const camp of [false,true]){
  const options=Calc.catalog(RECIPES,'curry',30,camp);
  assert.equal(options[0].id,'c1');
  assert(options.some(r=>r.id==='c6'),'previously selectable small recipe');
  const prep=Calc.make({...base,potCapacity:30,camp,targetMeals:{curry:2}});
  assert.equal(prep.status,'PROVISIONAL');
  assert.equal(prep.goals.apple,120);
  assert.equal(Calc.make({...base,potCapacity:30,camp,bagCapacity:50}).reason,'NO_ROOM');
 }
 assert.equal(Calc.make({...base,selectedRecipes:{curry:'c6'}}).reason,'RECIPE_SELECTION_STALE');
});
test('automatic meal count uses full bag only without fraction or overflow',()=>{
 const r=Calc.make(base);
 assert.equal(r.status,'PROVISIONAL');assert.equal(r.counts.curry,3);
 assert.equal(r.goals.apple,180);assert.equal(r.capacity.used,180);
 assert.deepEqual(Array.from(Calc.mealOptions(base,'curry')),[1,2,3]);
 assert.equal(Calc.make({...base,targetMeals:{curry:4}}).reason,'NO_ROOM');
});
test('three chosen categories reserve at least one and never introduce fallback recipes',()=>{
 const a=Calc.make({...base,categories:['curry','salad','dessert'],
  selectedRecipes:{curry:'c1',salad:'s1',dessert:'d1'}});
 assert.equal(a.status,'PROVISIONAL');assert.equal(a.counts.curry,1);
 assert.equal(a.counts.salad,1);assert.equal(a.counts.dessert,1);
 assert.equal(a.capacity.used,150);assert.equal(a.goals.apple,60);
 assert.equal(a.goals.milk,50);assert.equal(a.goals.cacao,40);
 assert.equal(Object.keys(a.goals).filter(k=>a.goals[k]>0).length,3);
 assert.equal(Calc.make({...base,categories:['curry','salad','dessert'],
  selectedRecipes:{curry:'c1',salad:'s1',dessert:'d1'},
  targetMeals:{curry:2,salad:1,dessert:1}}).reason,'NO_ROOM');
});
test('v156: prep recipes, auto counts, manual options and goal capacity ignore saved stock',()=>{
 const reference=Calc.make(base);
 for(const currentStock of [{milk:190},{milk:200},{milk:300},{apple:110},{apple:200,milk:100}]){
  const r=Calc.make({...base,currentStock});
  assert.equal(r.status,'PROVISIONAL',r.reason);
  assert.deepEqual(r.counts,reference.counts);
  assert.deepEqual(r.goals,reference.goals);
  assert.deepEqual(r.limits,reference.limits);
  assert.deepEqual(Calc.mealOptions({...base,currentStock},'curry'),Calc.mealOptions(base,'curry'));
  assert.equal(r.capacity.used,180);assert.equal(r.capacity.free,20);
  assert.equal(r.capacity.starting,Object.values(currentStock).reduce((a,b)=>a+b,0));
  assert.equal(r.topups.apple,Math.max(0,180-(currentStock.apple||0)));
  assert.equal(Calc.make({...base,currentStock,targetMeals:{curry:4}}).reason,'NO_ROOM');
 }
 assert.equal(Calc.make({...base,currentStock:{milk:-1}}).reason,'STOCK');
});
test('time-aware deficit never borrows post-meal production',()=>{
 const p=Calc.requiredOpeningStock({
  meals:[{apple:10},{apple:10},{apple:10}],
  yields:[{apple:7},{apple:7},{apple:7}]});
 assert.equal(p.status,'PROVISIONAL');assert.equal(p.goals.apple,16);
 assert.equal(Calc.requiredOpeningStock({meals:[{apple:10}],yields:[]}).status,'BLOCKED');
});
test('v198 keeps preparation ownership and removes weekly preferences',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 const ui=read('app/U2_Prep_Local_Ingredients_20261109_v50_E7.html');
 assert.match(ui,/e7-prep-settings-v120\.js/);
 const card=ui.indexOf('id="e6-prep-category-card"');
 const food=ui.indexOf('class="grid goal-grid"');
 assert.ok(food>=0&&card>food,'prep selectors must stay below food cards');
 assert.match(ui,/f3-stockpile-v120\.js/);
 const selector=read('app/e7-prep-settings-v120.js');
 assert.match(selector,/mealOptions/);assert.match(selector,/allocatedMeals:result\.counts/);
 assert.match(selector,/prep-v121-summary/);
 assert.match(selector,/prep-v121-editing/);
 assert.match(selector,/preview/);
 assert.match(selector,/cancel\.addEventListener\('click',closeEditor\)/);
 assert.match(selector,/saveButton\.textContent=editing\?'料理・食数を保存':'料理・食数を変更'/);
 assert.doesNotMatch(ui,/e6-prep-save|data-prep-count|data-prep-type/);
 assert.match(selector,/if\(!root\.PokeF3PrepPrefsV120\|\|card\.inert\)return/);
 assert.equal((selector.match(/saveButton\.addEventListener\('click'/g)||[]).length,1);
 const goal=read('app/e7-f3-prep-goals-v88.js');
 assert.match(goal,/Opt\.make/);assert.doesNotMatch(goal,/Opt\.plan/);
 assert.match(goal,/pokesleep-prep-v121-preview/);
 assert.match(goal,/ctx\.draft\?\.selectedRecipes/);
 const del=read('app/e7-event-delete-v71.js');
 assert.match(del,/F3_STOCKPILE_PREF_V120/);
 const f4=read('f4/f4-c-auto-v112.js');
 assert.doesNotMatch(f4,/preferredMealCounts|prepPreference/);
 const f5=read('f5/f5-midweek-v119.js');
 assert.doesNotMatch(f5,/remainingBudget|prepPreference/);
 const store=read('f4/f4-c-real-storage-v112.js');
 assert.doesNotMatch(store,/prepPreferenceRevision/);
});
