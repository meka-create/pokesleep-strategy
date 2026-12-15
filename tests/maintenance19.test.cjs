'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const oracle=require('./f13-oracle.cjs');
const {PokeCollection:C,PokeF4BGameWeek:clock,PokeF1SkillValues:values}=require('./collection-host.cjs');
const timeline=clock.build('2026-11-16','2026-11-16T04:00:00+09:00');
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,a+' vs '+b);
const team=['a','b','c','d','e'];
test('56 taps include midnight and exclude both Monday 04:00 boundaries',()=>{
 const {windows:w,collections:t}=timeline;
 assert.equal(t.length,56);
 assert.equal(w.length,29);
 assert.equal(w.filter(v=>v.day>=0).length,28);
 assert.equal(w.filter(v=>v.slot!=='sleep').length,21);
 assert.equal(w.filter(v=>v.day>=0&&v.slot==='sleep').length,7);
 assert.equal(w.reduce((n,v)=>n+v.hours,0),168);
 const start=Date.parse(w[1].startsAt);
 for(let d=0;d<7;d++)for(const [i,offset] of [0,2.5,4.5,7.5,10.5,12.5,14.5,16.5].entries())
  assert.equal(Date.parse(t[8*d+i])-start,(d*24+offset)*3600000);
 const hours=w.map(v=>C.pieces(v).reduce((s,[a,b])=>s+b-a,0));
 assert.equal(hours[0]+hours[28],0);
 assert.equal(hours[27],6);
 assert.equal(hours.reduce((a,b)=>a+b,0),160.5);
 near(C.sleep(0,7.5),15.2544454269);
 near(C.sleep(0,200/60),200/27);
 near(C.sleep(200/60,400/60),200/31.2);
 near(C.sleep(400/60,7.5),50/34.8);
});
test('ordinary pickup is proportional across owners and types, including zero space',()=>{
 for(const space of [0,3,12,13]){
  const h={a:{apple:6,pear:2},b:{pear:4}},bag={oil:10},x=Math.min(1,space/12);
  near(C.collect(bag,h,team,10+space),12*x);
  near(bag.apple||0,6*x);near(bag.pear||0,6*x);
  near(h.a?.apple||0,6*(1-x));near(h.b?.pear||0,4*(1-x));
 }
});
test('sell exactly enough for the limiting ingredient, cook, recollect, then switch and conserve',()=>{
 const bag={oil:8,milk:2},h={a:{apple:2},b:{pear:6}},log=C.ledger();
 const begin={...bag,apple:2,pear:6};
 C.collect(bag,h,team,10,{apple:1,milk:2,oil:4},{milk:1,oil:5},log.sold,{apple:1});
 assert.deepEqual({...log.sold},{oil:4});
 near(bag.apple,1);near(bag.pear,3);
 log.eaten={apple:1,milk:2};C.add(bag,log.eaten,-1);
 C.post(bag,h,team,10,{oil:4,pear:6,apple:1},{},log);
 near(h.a.apple,.25);near(h.b.pear,.75);
 C.depart(h,['b'],log.loss);C.depart(h,team,log.loss);
 assert(!h.a);near(log.loss.apple,.25);near(h.b.pear,.75);
 C.balance(log,begin,bag,h);
 assert.throws(()=>C.balance(log,begin,bag,{...h,a:{apple:.25}}),/BALANCE/);
});
test('no pre-meal sale for satisfied, infeasible or protected ingredients, lowest unused first',()=>{
 for(const required of [{milk:1},{apple:4},{apple:2}]){
  const sold={},bag={oil:3,milk:7},held={a:{apple:3}};
  C.collect(bag,held,team,10,{milk:7,oil:2,...required,apple:4},{},sold,required);
  assert.deepEqual(sold,{});
 }
 const sold={};
 C.collect({milk:3,oil:4,pear:3},{a:{apple:4}},team,10,{milk:1},{milk:1,oil:3,pear:2},sold);
 assert.deepEqual(sold,{pear:3,oil:1});
});
test('B branches once under pressure, preserves later demand and excludes normal candidates',()=>{
 const recipes=[1,2].map(n=>({id:'r'+n,type:'curry',baseStrength:n,size:2,requirements:{apple:2}}));
 const pick=(held,normal=[],future={},q=1)=>C.rescue({oil:10,apple:0},held,team,10,{},recipes,normal,()=>q,future,{});
 const held={a:{apple:3}};
 assert.equal(pick(held).recipe.id,'r2');
 assert.equal(pick(held,[recipes[1]]).recipe.id,'r1');
 assert.equal(pick(held,recipes),null);
 assert.equal(pick({}),null);assert.equal(pick(held,[],{},0),null);
 assert.equal(pick(held,[],{oil:9}),null);
 assert.equal(held.a.apple,3);
 const slots=recipes.map(r=>({recipeId:r.id})),map=new Map(recipes.map(r=>[r.id,r]));
 assert.equal(C.reserves(['apple'],slots.concat(slots),map)[0].apple,6);
});
function run(profiles,window,held={},from=0){
 const log=C.ledger(),map=new Map(profiles.map(p=>[p.id,p]));
 const step=C.engine(map,values,{},null,10,{},0);
 const z=step([...map.keys()],window,from,{oil:10},held,null,null,[],{oil:10},log);
 const row={...window,energyForecast:{version:1,...z.detail,from:new Date(Date.parse(window.startsAt)+from*3600000).toISOString(),
  instant:{berry:0,skill:0,meal:0},spread:{berry:z.berry,skill:z.skillEnergy,meal:0},before:null}};
 C.seal([row]);assert(C.valid(row));
 return {row,log,z,at:hours=>C.elapsed(row,Date.parse(window.startsAt)+hours*3600000)};
}
test('starting pocket limits ordinary food, stock draws and full-pocket onset separately',()=>{
 const p={id:'a',carryLimit:5,skillCode:'Charge Strength S',selectedMainSkillLevel:1,berryEnergyPerItem:10,
  ratesByTeammateBonus:[{helpSeconds:3600,ingredientCountsPerHelp:{apple:1},berryItemsPerHelp:1,
   berryCountPerBerryHelp:3,berryEnergyPerHelp:10,skillProbabilityPerEligibleHelp:.2}]};
 for(const cap of [1,2]){
  const {row,at,z,log}=run([{...p,skillSpecialty:cap===2?'Skills':'Berries'}],timeline.windows[1],{a:{apple:1}});
  near(at(.45).berry,10);near(at(.9).berry,20);near(at(1.35).berry,50);
  near(log.made.apple,3);near(z.held.a.apple,4);
  near(row.energyForecast.taps[0][1],20);
  const casts=(n)=>{const m=oracle(n,.2).mass;return m[1]+cap*m[2];};
  near(log.casts,casts(2)+casts(1),1e-12);
  near(at(.45).skill,casts(1)*values.skillValue(p.skillCode,1,{fieldBonusPercent:0}).value);
  near(at(4.5).berry,z.berry);near(at(4.5).skill,z.skillEnergy);
  const e=row.energyForecast;
  e.curve[0][1][1]+=.01;C.seal([row]);assert(!C.valid(row));
 }
});
test('19B2-I02 two extra-help actors saturate per recipient, including intermediate instants',()=>{
 const members=team.map((id,i)=>({id,carryLimit:1e6,skillSpecialty:'Skills',skillCode:i<2?'Extra Helpful S':null,
  selectedMainSkillLevel:1,berryEnergyPerItem:2,ratesByTeammateBonus:[{helpSeconds:3600,
   berryEnergyPerHelp:600,berryCountPerBerryHelp:300,berryItemsPerHelp:300,ingredientCountsPerHelp:{},
   skillProbabilityPerEligibleHelp:i===0?.6:i===1?.3:0}]}));
 const {row,at}=run(members,timeline.windows[1]);
 assert.equal(row.energyForecast.grants[0][1].length,14);
 for(const hours of [.045,.45,.9,1.8,2.49,2.5]){
  const n=hours/.45;
  const extra=Math.min(999,300*6/5*(oracle(n,.6).mean+oracle(n,.3).mean));
  near(at(hours).berry,5*(n*600+2*extra));
 }
 near(row.energyForecast.taps[0][4],9990);
});
