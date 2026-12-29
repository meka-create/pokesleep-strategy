'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const h={};
for(const f of ['f1/f1-c-skill-values-v1.js','f4/f4-b-game-week-v1.js','f4/f4-m1-lite-energy-v128.js',
 'f4/f4-collection-v197.js','f4/f4-c-auto-v112.js']){
 const text=fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
 // Inspect the private shortlist without changing the published API.
 vm.runInNewContext(text.replace('favorites,propose,rankingScore','improvementPool,favorites,propose,rankingScore'),h);
}
const S=h.PokeF1SkillValues,M=h.PokeM1LiteEnergyV128,C=h.PokeCollection;
test('S3 B02 excludes only incompatible specials, before each bounded lane',()=>{
 const pp=new Map();
 for(const [i,dex] of [150,380,381,488,380,381,1,2,3,4,5,6].entries()){
  pp.set(i,{speciesId:dex,specialTeamMember:i<6,helpingBonus:i%2===0,skillCode:i%2?'Tasty Chance S':'',selectedMainSkillLevel:1,
   ratesByTeammateBonus:[{helpSeconds:1,berryEnergyPerHelp:Math.floor((12-i)/2),skillProbabilityPerEligibleHelp:.1}]});
 }
 const ids=[...pp.keys()],pool=h.PokeF4CAutoV112.improvementPool(ids,pp,S,0);
 for(const team of [[6,7,8,9,10],[6,7,8,9,3],[1,7,8,9,10],[2,7,8,9,10],[1,2,7,8,9],[6,7,8,3,10]]){
  for(const omit of team){
   const kept=team.filter(i=>i!==omit&&i<6);
   const legal=ids.filter(i=>i>=6||!kept.length||kept.length===1&&pp.get(i).speciesId+pp.get(kept[0]).speciesId===761);
   const terminal=[...new Set([...legal.slice(0,4),...legal.filter(i=>i%2===0).slice(0,3)])];
   const day=[...new Set([...terminal,...legal.filter(i=>i%2).slice(0,2)])];
   const got=pool(team,omit);
   assert.deepEqual([...got.day],day);assert.deepEqual([...got.terminal],terminal);
   assert.equal(pool(team,omit),got);
  }
 }
 assert(pool([3],3).day.includes(0));assert(!pool([3]).day.includes(0));
});
for(const code of ['Ingredient Magnet S','Ingredient Magnet S (Present)','Ingredient Magnet S (Plus)',S.BULK,'Charge Strength S']){
 test('S3 terminal window and partial collection '+code,()=>{
  const team=['p0','p1','p2','p3','p4'],profiles=new Map(team.map((id,i)=>[id,{id,skillCode:i?'':code,
   selectedMainSkillLevel:1,berryEnergyPerItem:10,carryLimit:100,
   ratesByTeammateBonus:[{helpSeconds:8000,berryItemsPerHelp:1,berryEnergyPerHelp:10,ingredientCountsPerHelp:{milk:1},skillProbabilityPerEligibleHelp:i?0:1}]}]));
  const step=C.engine(profiles,S,M,null,800,{milk:100},0,100);
  const run=(day,slot,from)=>step(team,{slot,day,hours:6},from,{milk:3},{},{tastyDistribution:[1,...Array(70).fill(0)]},new Map([[0,1]]),[],{},null);
  for(const from of [0,2,3.25,5.99]){
   const sat=run(5,'evening',from),sun=run(6,'evening',from);
   assert.equal(sun.magnetReference,0);
   assert.equal(sat.magnetReference>0,code!=='Charge Strength S');
   for(const k of ['stock','held','berry','skillEnergy','helps','draws','tasty','detail'])assert.deepEqual(sun[k],sat[k]);
   assert.equal(run(0,'evening',from).magnetReference,sat.magnetReference);
  }
  assert.equal(run(6,'noon',0).magnetReference>0,code!=='Charge Strength S');
 });
}
