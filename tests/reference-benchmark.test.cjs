'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');
function load(relative){
 const box={module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',relative),'utf8'),box);
 return box.module.exports;
}
const master=load('app/e7-master-v122.js');
const engine=load('f4/f4-f1b-roster-adapter-v1.js');
const clock=load('f4/f4-b-game-week-v1.js');
const collection=load('f4/f4-collection-v197.js');
const REF_BERRY_BASE={
 normal:28,fire:27,water:31,electric:25,grass:30,ice:32,fighting:27,
 poison:32,ground:29,flying:24,psychic:26,bug:24,rock:30,ghost:26,
 dragon:35,dark:31,steel:33,fairy:26
};
// Independent formula copied from nitoyon/pokesleep-tool src/util/Berry.ts.
// This benchmark must NOT use the simulator's own rounding or berry lookup.
function oracleBerry(type,level,areaBonus,favorite){
 if(level===0)return 0;
 const v=REF_BERRY_BASE[type];
 const basic=Math.max(v+level-1,Math.round((1.025**(level-1))*v));
 return Math.ceil(Math.ceil(basic*(1+areaBonus/100))*(favorite?2:1));
}
test('independent pokesleep-tool Berry.ts oracle on types, levels, areas and favorite multipliers',()=>{
 let compared=0;
 for(const type of Object.keys(REF_BERRY_BASE)){
  for(const level of [1,2,10,25,50,60,75,100]){
   for(const bonus of [0,25,50,75,100]){
    for(const favorite of [false,true]){
     assert.equal(engine.berryUnit(type,level,favorite?[type]:[],bonus,master),
      oracleBerry(type,level,bonus,favorite),
      'berry mismatch type='+type+' lv='+level+' area='+bonus+' favorite='+favorite);
     compared++;
    }
   }
  }
 }
 assert.equal(compared,1440);
});

test('Independent minute sum across sleep tiers, wake reset and the final uncollected night',()=>{
 const week=clock.build('2026-11-16','2026-11-15T12:00:00+09:00');
 assert.equal(week.windows.length,29);
 assert.equal(week.startsAt,'2026-11-15T19:00:00.000Z');
 assert.equal(week.endsAt,'2026-11-22T19:00:00.000Z');
 assert.equal(week.windows[0].source,'PREVIOUS_WEEK_SLEEP');
 assert.equal(week.windows[28].source,'FINAL_NIGHT_TRUNCATED');
 let actual=0,expected=0;
 for(let i=1;i<29;i++){
  const w=week.windows[i],night=i%4===0;
  assert.equal(w.slot,['sleep','morning','noon','evening'][i%4]);
  const minutes=i===28?240:[450,270,360,360][i%4];
  assert.equal(w.hours*60,minutes);
  if(i===28){assert.equal(w.collectionTimes.length,0);continue;}
  for(let m=0;m<minutes;m++){
   const health=night?100-Math.floor(m/10):100;
   const seconds=60/(health>80?.45:health>60?.52:.58);
   expected+=seconds;
   if(night&&[199,200,399,400].includes(m))
    assert(Math.abs(collection.sleep(m/60,(m+1)/60)*3600-seconds)<1e-8);
  }
  actual+=collection.duration(w,0,w.hours)*3600;
  if(w.slot==='morning')assert.equal(collection.duration(w,0,.45),1);
 }
 // Summation over 9,630 positive terms. Bound from double precision.
 assert(Math.abs(actual-expected)<expected*Number.EPSILON*9630);
});
test('Meal edges and exact-start night protection on a JST week',()=>{
 const at=iso=>clock.build('2026-11-16',iso);
 for(const [t,before,after] of [['12:00',1,2],['18:00',2,3]]){
  const tick=Date.parse('2026-11-16T'+t+':00+09:00');
  const prev=at(new Date(tick-1).toISOString()),now=at(new Date(tick).toISOString());
  assert.equal(prev.windows[before].state,'ACTIVE');
  assert.equal(now.windows[before].state,'PAST');
  assert.equal(now.windows[after].elapsedHours,0);
  assert.equal(at(new Date(tick+1).toISOString()).windows[after].state,'ACTIVE');
 }
 assert.equal(clock.editableSleepDays(at('2026-11-16T23:59:59.999+09:00'))[0],0);
 assert.equal(clock.editableSleepDays(at('2026-11-17T00:00:00+09:00'))[0],1);
});
