const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const h=vm.createContext({});
for(const f of ['f4/f4-b-game-week-v1.js','f1/f1-c-skill-values-v1.js','f4/f4-m1-lite-energy-v128.js','f4/f4-c-cooking-skills-v102.js','f4/f4-collection-v197.js'])
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),h);
const S=h.PokeF1SkillValues,K=h.PokeF4CCookingSkillState,M=h.PokeM1LiteEnergyV128;
const skip=['Charge Strength M (Bad Dreams)','Energizing Cheer S (Heal Pulse)','Berry Burst (Draco Meteor)','Berry Zone (Psystrike)'];
const close=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' vs '+y);
for(const skill of ['Skill Copy (Mimic)','Skill Copy (Transform)']){
 test(skill+' prices eligible seats at actor level, scoped to each team',()=>{
  const keys=[skill,'Charge Strength M','Charge Strength M','Charge Strength S','Charge Energy S','Metronome',skill,...skip];
  const profiles=new Map(keys.map((skillCode,i)=>['p'+i,{id:'p'+i,skillCode,selectedMainSkillLevel:i?1:7,
   carryLimit:30,berryEnergyPerItem:10,ratesByTeammateBonus:[{helpSeconds:3600,ingredientCountsPerHelp:{},berryItemsPerHelp:1,berryEnergyPerHelp:10,skillProbabilityPerEligibleHelp:i?null:.04}]}]));
  const step=h.PokeCollection.engine(profiles,S,M,K,800,{},50,0);
  for(const [ids,price] of [[[1,2,3,4],6348],[[1,4,5,7],3429],[[4,5,7,8],0],[[6,7,8,9],4818],[[7,8,9,10],4818],[[1,2,3,4],6348]]){
   const r=step([0,...ids].map(i=>'p'+i),{day:6,slot:'evening',hours:6},4,{},{},K.initial({potExtra:0,tastyExtra:0}),new Map([[0,1]]),[],{},null);
   const n=2/.45;
   close(r.skillEnergy,price*(1-.96**4*(1-(n-4)*.04)));
   assert.equal(r.detail.curve[0]?.[1][4]??0,price);
  }
 });
}

