'use strict';
/* M4 v133 regression: preparing three possible dish types must not block
 * a week whose cooking type later becomes exactly one of those types.
 * This test uses public recipes only; no user box or saved inventory.
 */
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function load(rel){
 const ctx={module:{exports:{}},globalThis:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',rel),'utf8'),
  ctx,{filename:rel,timeout:15000});
 return ctx.module.exports;
}
const stockpile=load('f3/f3-stockpile-v120.js');
const recipes=load('app/e7-recipes-v122.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const cats=['curry','salad','dessert'];
const chosen=Object.fromEntries(cats.map(cat=>[
 cat,stockpile.catalog(recipes,cat,57,false).at(-1)?.id]));
assert(Object.values(chosen).every(Boolean),'81-recipe catalog must support all types');
function all(){
 return {categories:[...cats],selectedRecipes:{...chosen},
  targetCounts:{curry:1,salad:2,dessert:1},food:'all'};
}
test('M4 v133: all 3 saved F3 categories remain valid for prep, with no saved target mutation',()=>{
 const src=all();
 const before=JSON.stringify(src);
 const prep=stockpile.make({
  recipes,categories:src.categories,selectedRecipes:src.selectedRecipes,
  targetMeals:src.targetCounts,potCapacity:57,bagCapacity:5000,camp:false,
  currentStock:{}});
 assert.equal(prep.status,'PROVISIONAL',prep.reason);
 assert.equal(JSON.stringify(src),before,'saved 3-category target must never be overwritten');
});
test('M4 v133: preferences belong to preparation only',()=>{
 const f3=read('app/e7-f3-prep-goals-v88.js');
 const ui=read('app/e7-f4c-integrated-v112.js');
 const f4=read('f4/f4-c-auto-v112.js');
 const f5=read('f5/f5-midweek-v119.js');
 const html=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const sw=read('e7-sw-v50.js');
 assert.doesNotMatch(f3,/chosenCategories\.some\(c=>c!==fields\.food\)/);
 assert.doesNotMatch(ui,/c\.fields\.food!=='all'&&c\.fields\.food!==cat/);
 assert.doesNotMatch(ui+f4+f5,/prepPreference|PokeM4PrepFoodPreference|excludedPrepCategories/);
 assert.doesNotMatch(html+sw,/f3-m4-food-preference/);
});
