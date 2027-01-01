'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {root,member,model,first,near,legal}=require('./strategy-host.cjs');
const V=root.PokeF1SkillValues,E=root.PokeEnergyState;
test('Mew shared estimates stay scoped and stocks retain fractional eligible helps',()=>{
 const key='Dream Shard Magnet S (Random)';
 assert.deepEqual(Object.keys(legal.MEW_RATES).filter(k=>legal.MEW_RATES[k]===.04).sort(),
  [key,'Charge Strength M','Ingredient Magnet S','Tasty Chance S','Cooking Power-Up S','Extra Helpful S'].sort());
 assert.equal(legal.MEW_RATES.Metronome,null);
 assert.equal(legal.MEW_RATES.unknown,undefined);
 const n=44/(2+7/15),p=.04*1.18;
 const {mass,mean}=V.stockDistribution(n,p,2);
 const z=m=>(1-p)**m,o=m=>m*p*z(m-1),mix=f=>f(17)*(18-n)+f(18)*(n-17);
 near(mass[0],mix(z));near(mass[1],mix(o));near(mass[2],1-mix(z)-mix(o));near(mean,mass[1]+2*mass[2]);
 for(const a of [null,undefined,NaN,-1,1.01,Infinity])assert.throws(()=>V.stockDistribution(n,a,2),/INVALID_SKILL_STOCK/);
 assert.equal(V.skillValue(key,8).unit,'DREAM_SHARDS_EXPECTED');
});
test('Berry Juice uses only the verified party effect, per target and capped',()=>{
 const rows=['Shuckle','Raichu','Meganium','Primeape','Dragonite','Houndoom'].map(member);
 rows[2].nature='さみしがり';rows[3].nature='さみしがり';rows[3].mint=true;
 for(const [i,n] of [5,7,9,11,15,18].entries()){
  rows[0].skillLevel=i+1;
  const ps=[...model(rows).config.profiles.values()],a=ps[0];
  assert.equal(a.kind,'party');assert.equal(a.amount,n);assert(!a.unsupported);
  const state=Object.fromEntries(ps.map((p,j)=>[p.id,{points:[100,145,100,100,150,80][j]}]));
  const r=E.settle(a.kind,a.amount,a,ps.slice(0,5),state);
  assert.equal(r.length,5);assert.equal(new Set(r.map(x=>x.id)).size,5);
  [100+n,150,100+.88*n,100+n,150,80].forEach((x,j)=>near(state['p'+j].points,x));
  near(n-r[1].after+r[1].before,n-5);
 }
 for(const count of [0,1,2]){
  const {t}=first(rows,[0,1,2,3,4],{p0:count});
  assert.equal(t.events.length,count);assert.equal(t.energy.skill,0);
  for(const e of t.events)assert.equal(e.recipients.length,5);
 }
});
