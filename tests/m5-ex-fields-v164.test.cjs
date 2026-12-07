'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

function load(file){
 const context={module:{exports:{}}};
 vm.runInNewContext(readFileSync(path.join(__dirname,'..',file),'utf8'),context,{filename:file});
 return context.module.exports;
}
const lite=load('f4/f4-m1-lite-energy-v128.js');
const skills=load('f1/f1-c-skill-values-v1.js');
const master=load('app/e7-master-v122.js');
const weekStart='2026-12-07';
const greengrass='ワカクサ本島EX',cyan='シアンの砂浜EX';
const types=['みず','エスパー','ひこう'];
function context(field,exEffect='skill',effects=null){
 const eventId=effects?'pokesleep-tool:super skill week part 4:'+weekStart:'manual:'+weekStart;
 const source=effects?{id:eventId,start:weekStart,upstreamRevision:'source-fixture',
  verifiedEffects:effects,verifiedTarget:{specialty:'Skills'},unknownEffects:false}:null;
 return {weekStart,eventId,fields:{field,source},savedBerrySetup:{types,exEffect}};
}
function individual(pokemonType,skillSpecialty='Skills'){
 const favorite=['water','psychic','flying'].includes(pokemonType);
 return {pokemonType,skillSpecialty,carryLimit:30,skillCode:'Berry Burst',
  berryEnergyPerItem:favorite?102:51,selectedMainSkillLevel:3,
  ratesByTeammateBonus:[{helpSeconds:3000,berryItemsPerHelp:.8,berryCountPerBerryHelp:1,
   berryEnergyPerHelp:.8*(favorite?102:51),ingredientProbabilityPerHelp:.2,
   ingredientCountsPerHelp:{apple:.1,egg:.5},ingredientRollsPerHelp:{apple:.1,egg:.1},
   skillProbabilityPerEligibleHelp:.04}]};
}
const close=(actual,expected)=>assert(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
function adjusted(field,effect,profiles,bonus=null){
 const event=lite.event(context(field,effect,bonus),master);
 assert.equal(event.status,'EVENT_READY',event.reason);
 const result=lite.withEvent(profiles,event,skills);
 assert.equal(result.status,'ROSTER_READY',result.reason);
 return result.profiles;
}
test('M5: ordinary field, both EX fields and all three berry roles use verified help intervals',()=>{
 const roster=['water','psychic','fire'].map(type=>individual(type));
 for(const [field,seconds,mainBag] of [
  ['シアンの砂浜',[3000,3000,3000],30],[greengrass,[2700,3000,3450],30],
  [cyan,[2400,3000,4050],35],
 ]){
  const result=adjusted(field,'skill',roster);
  const ex=field.endsWith('EX');
  result.forEach((p,i)=>close(p.ratesByTeammateBonus[0].helpSeconds,seconds[i]));
  assert.equal(result[0].carryLimit,mainBag);
  assert.equal(result[0].selectedMainSkillLevel,ex?4:3);
  assert.equal(result[1].selectedMainSkillLevel,3);
  assert.equal(result[2].selectedMainSkillLevel,3);
  for(const [i,p] of result.entries()){
   const r=p.ratesByTeammateBonus[0];
   close(r.skillProbabilityPerEligibleHelp,ex&&i<2?.05:.04);
   close(r.ingredientCountsPerHelp.egg*3600/r.helpSeconds,.5*3600/seconds[i]);
   close(r.berryItemsPerHelp*3600/r.helpSeconds,.8*3600/seconds[i]);
  }
 }
 // Rates from nature, active subskills, Helping Bonus and camp are already
 // combined in the pinned F1 rate. EX uses each available teammate-bonus row.
 const actor=individual('water');
 actor.ratesByTeammateBonus.push({...actor.ratesByTeammateBonus[0],helpSeconds:2275.35});
 const [boosted]=adjusted(cyan,'skill',[actor],{skillTrigger:1.5,skillLevel:3});
 close(boosted.ratesByTeammateBonus[1].helpSeconds,1820.28);
 close(boosted.ratesByTeammateBonus[1].skillProbabilityPerEligibleHelp,.06);
 assert.equal(boosted.selectedMainSkillLevel,6,'EX main +1 and event +3 are capped at Lv6');
 const [stacked]=adjusted(cyan,'skill',[{...actor,selectedMainSkillLevel:1}],{skillLevel:3});
 assert.equal(stacked.selectedMainSkillLevel,5,'Lv1+1+3');
});
test('M5: EX extra berries change units only, and extra food is allocated per active-slot roll',()=>{
 const actor=individual('water','Ingredients'),sub=individual('psychic'),other=individual('fire');
 const [mainBerry,subBerry,otherBerry]=adjusted(greengrass,'berry',[actor,sub,other]);
 assert.equal(mainBerry.berryEnergyPerItem,123); // ceil(51 × 2.4)
 assert.equal(subBerry.berryEnergyPerItem,123);
 assert.equal(otherBerry.berryEnergyPerItem,51);
 close(mainBerry.ratesByTeammateBonus[0].berryEnergyPerHelp,.8*123);
 assert.equal(mainBerry.ratesByTeammateBonus[0].berryItemsPerHelp,.8);
 // Lv4: 24 own berries and 3 per ally at their actual, separately adjusted units.
 assert.equal(skills.berryBurstEnergy(mainBerry,123+51+102+102),4086);
 const assist=adjusted(cyan,'ingredient',[actor,sub,other],{ingredient:1});
 const [mainRate,subRate,otherRate]=assist.map(p=>p.ratesByTeammateBonus[0]);
 close(mainRate.ingredientCountsPerHelp.apple,.25);
 close(mainRate.ingredientCountsPerHelp.egg,.65);
 close(subRate.ingredientCountsPerHelp.apple,.20); // same-kind event +1 never stacks
 close(subRate.ingredientCountsPerHelp.egg,.60);
 close(otherRate.ingredientCountsPerHelp.apple,.20); // matching event, non-favorite
});
test('M5: unconfirmed EX inputs fail closed and EX rules can reverse a team comparison',()=>{
 assert.equal(lite.event(context('未知EX'),master).reason,'EX_EVENT_CONDITIONS_UNVERIFIED');
 assert.equal(lite.event(context(cyan,''),master).reason,'EX_EVENT_CONDITIONS_UNVERIFIED');
 for(const invalid of [['くさ','エスパー','ひこう'],['みず','みず','ひこう']]){
  const c=context(cyan);c.savedBerrySetup.types=invalid;
  assert.equal(lite.event(c,master).reason,'EX_EVENT_CONDITIONS_UNVERIFIED');
 }
 const base=context(cyan,'berry',{unknown:2});
 assert.equal(lite.event(base,master).reason,'M1_EVENT_EFFECT_UNMODELED');
 const main=individual('water'),outside=individual('fire');
 function wins(field,rawFactor){
  const [fav,non]=adjusted(field,'skill',[main,outside]);
  return rawFactor/non.ratesByTeammateBonus[0].helpSeconds>1/fav.ratesByTeammateBonus[0].helpSeconds;
 }
 assert(wins(greengrass,1.4));
 assert(!wins(cyan,1.4));
 assert(wins(cyan,1.8),'an eligible non-favorite may still win after penalties');
});

test('C13-01: normal and both EX fields preserve the stronger same-kind bonus and roll safety',()=>{
 for(const field of ['シアンの砂浜',greengrass,cyan]){
  const actor=individual('water','Ingredients'),outside=individual('fire','Ingredients');
  for(const b of [0,1,2]){
   const c=context(field,'ingredient',{ingredient:b});
   c.fields.source.verifiedTarget={specialty:'Ingredients'};
   const ev=lite.event(c,master);
   const result=lite.withEvent([actor,outside],ev,skills);
   assert.equal(result.status,'ROSTER_READY',result.reason);
   for(const [i,p] of result.profiles.entries()){
    const extra=i===0&&field.endsWith('EX')?Math.max(1.5,b):b;
    const r=p.ratesByTeammateBonus[0];
    close(r.ingredientCountsPerHelp.apple,.1+.1*extra);
    close(r.ingredientCountsPerHelp.egg,.5+.1*extra);
    close(r.ingredientCountsPerHelp.apple+r.ingredientCountsPerHelp.egg,.6+.2*extra);
   }
  }
  const c=context(field,'ingredient',{ingredient:1});
  c.fields.source.verifiedTarget={specialty:'Ingredients'};
  const invalid={...actor,ratesByTeammateBonus:[{...actor.ratesByTeammateBonus[0],ingredientRollsPerHelp:{apple:.1,egg:.05}}]};
  assert.equal(lite.withEvent([invalid],lite.event(c,master),skills).reason,
   field.endsWith('EX')?'EX_INGREDIENT_ROLLS_UNVERIFIED':'M1_INGREDIENT_ROLLS_UNVERIFIED');
 }
});
