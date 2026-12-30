'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function load(p){const env={module:{exports:{}},globalThis:{}};
 vm.runInNewContext(read(p),env,{filename:p,timeout:20000});
 return env.module.exports;}
const recipes=load('app/e7-recipes-v122.js');
const lite=load('f4/f4-m1-lite-energy-v128.js');
const cooking=load('f4/f4-c-cooking-skills-v102.js');
const chosen=recipes.find(r=>r.type==='curry');
test('M3: shared M1 recipe/cooking energy model under verified dish bonus',()=>{
 const first=cooking.initial({potExtra:0,tastyExtra:0});
 assert.equal(first.status,'STATE_READY');
 const normal=lite.cook(first,chosen,0,1,0,cooking);
 const event=lite.cook(first,chosen,0,1.5,0,cooking);
 assert.equal(normal.status,'COOKED');assert.equal(event.status,'COOKED');
 assert(event.energyExpected>normal.energyExpected);
 const f4=read('f4/f4-c-item-aware-rank-v101.js');
 const f5=read('f5/f5-midweek-v119.js');
 assert.match(f4,/deps\.m1Lite\.cook\(cooking,lv70ById\.get\(dish\.id\)/);
 assert.match(f5,/deps\.m1Lite\.cook\(state\.tasty,level70ById\.get\(dish\.id\)/);
 assert.match(f4,/input\.m1Event\.dish/);
 assert.match(f5,/fieldBonus,event\.dish,w\.day/);
});
test('M3: historical report remains outside v198',()=>{
 const strategy=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const ui=read('app/e7-f4c-integrated-v112.js');
 const sw=read('e7-sw-v50.js');
 assert.doesNotMatch(strategy,/f4-m3-plan-alignment-v132\.js/);
 assert.doesNotMatch(ui,/function mealAlignment\(visible,c\)/);
 assert.doesNotMatch(ui,/mealAlignment\(draft,data\)/);
 assert.doesNotMatch(ui,/mealAlignment\(plan,data\)/);
 assert.doesNotMatch(ui,/if\(mealAlignment\(draft,c\)\.status!=='ALIGNMENT_READY'\)/);
 assert.match(ui,/fingerprint!==dataFingerprint\(ctx\(\)\)/);
 assert.doesNotMatch(ui,/targetMeals:p\.allocatedMeals/);
 assert.doesNotMatch(sw,/'\.\.\/f4\/f4-m3-plan-alignment-v132\.js'/);
});
