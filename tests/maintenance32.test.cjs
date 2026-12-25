'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function model(file){
 const env={module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..','f4',file+'.js'),'utf8'),env);
 return env.module.exports;
}
const auto=model('f4-c-auto-v112'),policy=model('f4-c-healer-policy-v100');
const m1Lite=model('f4-m1-lite-energy-v128');
const has=(rows,i,id)=>Number(rows[i].team.includes(id));
function scenario(solo=false){
 const automatic=Array.from({length:11},(_,i)=>({
  source:'F1_B_PINNED_66_SPECIES',id:'p'+i,healerRole:i<3?'TEAM_WIDE_HEALER':null,
  selectedMainSkillLevel:6,skillCode:i<3?'Energy for Everyone S':null,
  helpingBonus:i===3,eventAddsSkillChance:true,sleepOnly:i===10,
  ratesByTeammateBonus:Array(5).fill({helpSeconds:1800,skillProbabilityPerEligibleHelp:.1,
   berryEnergyPerHelp:i===10?5000:i})
 }));
 const profiles=new Map(automatic.map(p=>[p.id,p]));
 const slots=['noon','morning','noon','evening','sleep'].map((slot,i)=>({
  slot,team:['p3','p4','p5',slot==='morning'&&!solo?'p1':'p6','p0'],
  recipeId:i===3?'meal':null,foodChance:.8,potChance:.9,
  energyForecast:{spread:{berry:i,skill:0},instant:{meal:i===3?80:0}}
 }));
 return {path:{energy:100,slots},pair:['p0',solo?null:'p1'],pairs:[['p0','p2'],['p2','p1']],
  solo:solo?{ids:['p0',null],eligibleBonusCounts:[1],hourlyRecovery:[0,8]}:null,
  profiles,automatic,windows:slots,initial:true,hoursFor:()=>6,fieldBonus:0,policy,m1Lite,
  skillValues:{skillValue:()=>({status:'BASE_VALUE_ONLY',unit:'TEAM_ENERGY_POINTS_EACH',value:18})},
  cookingSkills:{initial:()=>({})},
  step:team=>({berry:team.reduce((s,id)=>s+Number(id.slice(1)),0),skillEnergy:0}),
  replay:rows=>({slots:rows,energy:100+10*has(rows,1,'p2')+5*has(rows,1,'p9')+
   3*has(rows,2,'p8')+2*has(rows,3,'p7')*has(rows,3,'p9')})};
}
test('M32 G reuses the winner, C edits at most one filler per window, T combines members',()=>{
 const input=scenario(),before=JSON.stringify(input.path);
 const result=auto.improve(input),s=result.path.slots;
 assert.equal(result.path.energy,120);
 assert.deepEqual([...result.pair],['p0','p2']);
 assert.equal(s[1].team[3],'p2');
 assert.equal(s[1].team.filter(id=>!input.path.slots[1].team.includes(id)).length,2);
 assert.equal(s[2].team.filter(id=>!input.path.slots[2].team.includes(id)).length,1);
 assert(s[3].team.includes('p7')&&s[3].team.includes('p9'));
 assert.deepEqual(s[0],input.path.slots[0]);
 assert.deepEqual(s[4],input.path.slots[4]);
 assert(s.every(w=>w.team[4]==='p0'&&!w.team.includes('p10')&&new Set(w.team).size===5));
 assert.equal(JSON.stringify(input.path),before);
 assert.equal(JSON.stringify(auto.improve(input).path),JSON.stringify(result.path));
});
test('M32 missing, tied, rounding-only, proxy-only and weaker candidates retain S0',()=>{
 const x=scenario();
 for(const energy of [99,100,100.0000001,100.0001,NaN,null]){
  assert.equal(auto.improve({...x,replay:slots=>energy===null?null:
   {energy,slots,magnetReference:1e6}}),null);
 }
});
test('M32 reject any dropped recipe, food or pot odds, and retroactive dinner changes',()=>{
 const x=scenario();
 for(const delta of [{recipeId:null},{foodChance:.79},{potChance:.89}]){
  const replay=slots=>({energy:200,slots:slots.map((s,i)=>i===3?{...s,...delta}:s)});
  assert.equal(auto.improve({...x,replay}),null);
 }
 const replay=slots=>has(slots,3,'p9')?{energy:300,slots:slots.map((s,i)=>i===3?
  {...s,energyForecast:{instant:{meal:81}}}:s)}:null;
 assert.equal(auto.improve({...x,replay}),null);
});
test('M32 solo has four morning fillers, protects the required bonus holder and skips G',()=>{
 const x=scenario(true),calls=[];
 const result=auto.improve({...x,replay:slots=>{
  calls.push(slots);
  return x.replay(slots);
 }});
 assert.equal(result.path.energy,110);
 assert(calls.length>0&&calls.every(rows=>rows.every(w=>w.team.includes('p3')&&
  w.team.at(-1)==='p0'&&!w.team.includes('p2'))));
});
test('M32 no future daylight and no valid replacement keep the original plan',()=>{
 const x=scenario();
 assert.equal(auto.improve({...x,windows:x.windows.slice(3),path:{energy:100,slots:x.windows.slice(3)}}),null);
 assert.equal(auto.improve({...x,automatic:x.automatic.slice(0,7),pairs:[]}),null);
});
test('M36-C extra night needs an actual gain without a dropped meal',()=>{
 const x=scenario(),linkedNights=new Map([[1,['p10','p9','p5','p6','p0']]]);
 const slots=x.path.slots.map((s,i)=>({...s,day:i===4?1:0}));
 for(const [gain,drop] of [[0,false],[-1,false],[5,true],[5,false]]){
  const change=auto.improve({...x,path:{...x.path,slots},linkedNights,replay:rows=>{
   if(!has(rows,4,'p10'))return null;
   return {energy:100+gain,slots:drop?rows.map((w,i)=>i===3?{...w,recipeId:null}:w):rows};
  }});
  if(gain>0&&!drop)assert.deepEqual([...change.path.slots[4].team],linkedNights.get(1));
  else assert.equal(change,null);
 }
});
