'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const snapshot=JSON.parse(read('f1/f1-b-target-source-v1.json'));
const traits=JSON.parse(read('f1/f1-b-help-traits-v1.json'));
function boot(){
 const h={Uint8Array,TextEncoder,crypto,structuredClone};
 h.window=h.self=h;
 h.fetch=async url=>({ok:true,json:async()=>url.includes('traits')?traits:snapshot});
 h.importScripts=(...files)=>files.forEach(f=>vm.runInNewContext(read('app/'+f),h,{filename:f}));
 h.importScripts('e7-species-v59.js','e7-sprites-v59.js','e7-proposal-worker.js',
  'e7-box-individual-stats-v105.js','e7-ingredient-quantities-v79.js','e7-box-csv-v50.js',
  '../f3/f3-b-production-scenario-v1.js','../f4/f4-c-stable-box-ids-v1.js');
 return h;
}
const host=boot();
const {PokeF1LegalBuild:legal,PokeF1BaseRates:rates,PokeF4F1RosterAdapter:roster,
 PokeMaster:master,PokeF1SkillValues:skills}=host;
const deps={snapshot,traits,legal,rates,roster,master,skillValues:skills,recipes:host.PokeRecipes,
 m1Lite:host.PokeM1LiteEnergyV128};
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b);
test('M37 raw price, invalid prices and recipe independence',()=>{
 assert.equal(skills.averageIngredientEnergy(master),143.15);
 for(const b of [null,false,'50',NaN,Infinity,-5,1,50.5,105,{}])
  assert.equal(skills.averageIngredientEnergy(master,b),null);
 assert.equal(skills.averageIngredientEnergy({...master,strength:{}},50),null);
 for(const strength70 of [1,50000])for(const [b,expected] of [[0,143.15],[50,214.725],[60,229.04],[100,286.3]])
  near(skills.averageIngredientEnergy({...master,recipes:[{strength70}]},b),expected);
});
for(const [skillCode,amounts] of [['Ingredient Magnet S',[6,8,11,14,17,21,24]],
 ['Ingredient Magnet S (Present)',[4,6,8,10,12,15,17]]]){
 test('M37 one field multiplier across levels and stock for '+skillCode,()=>{
  for(const [i,q] of amounts.entries())for(const b of [0,5,50,60,100])for(const n of [0,.5,1,2]){
   const p={skillCode,selectedMainSkillLevel:i+1};
   near(skills.ingredientMagnetReference(p,n,skills.averageIngredientEnergy(master,b)),2863*q*n*(100+b)/2000);
   assert.equal(skills.ingredientMagnetReference(p,n,null),null);
  }
 });
}

test('M37 empty or duplicate normalized additions fail before publication',()=>{
 const source=read('f1/f1-b-legal-build-v2.js');
 for(const bad of ['　','  ロコン （アローラ）  ']){
  const scope={};
  assert.throws(()=>vm.runInNewContext(source.replace("alolaFox('キュウコン (アローラ)'","alolaFox('"+bad+"'"),scope),
   {code:'ADDITIONAL_FORM_NAME'});
  assert.equal(scope.PokeF1LegalBuild,undefined);
 }
});
test('M37 collision and provenance checks still apply after successful lookups',()=>{
 const source=structuredClone(snapshot);
 assert.equal(legal.validateSource(source).size,66);
 source.targets[0].name=' ロコン （アローラ） ';
 assert.throws(()=>legal.validateSource(source),{code:'TARGET_PROFILE'});
 source.upstream.pokemonJson.gitBlob='0'.repeat(40);
 assert.throws(()=>legal.validateSource(source),{code:'PROVENANCE'});
});
test('M37 each worker owns one private index and immutable definitions',()=>{
 const second=boot().PokeF1LegalBuild;
 for(const api of [legal,second]){
  assert(!Object.values(api).some(x=>Object.prototype.toString.call(x)==='[object Map]'));
  for(const f of api.ADDITIONAL_FAMILIES){
   assert(Object.isFrozen(f));
   for(const t of f){
    assert(Object.isFrozen(t)&&Object.isFrozen(t.sourceProfile));
    assert.equal(api.additionalForm(' '+t.name+' '),t);
   }
  }
  for(const bad of [null,'','未登録','ロコン(アローラ)','ピカチュウ (ハロウィン)'])
   assert.equal(api.additionalForm(bad),null);
 }
 assert.notEqual(second.additionalForm('ラティオス'),legal.additionalForm('ラティオス'));
});
