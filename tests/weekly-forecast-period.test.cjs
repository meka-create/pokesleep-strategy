'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {root,week,near}=require('./strategy-host.cjs');
const {seedForecast}=require('./collection-host.cjs');
const mid=root.PokeF5MidweekV119,store=root.PokeF4CRealStoreV112;
const energy=(berry=0,meal=0,skill=0)=>({berry,meal,skill});
function plan(active=3,first=1){
 const slots=root.PokeF4BGameWeek.build(week,'2026-11-15T12:01:00Z').windows.map((w,i)=>({...w,team:[],
  windowPhase:i<active?'PAST_FORECAST_ONLY':i===active?'ACTIVE_REMAINDER':'FUTURE_FORECAST'}));
 seedForecast(slots,10.49);
 for(const w of slots.slice(0,first))delete w.energyForecast;
 const p={weekStart:week,eventId:'test',stage:'F5_REMAINING_V119',slots,anchorIndex:active,anchorAt:slots[active].startsAt};
 if(first){
  p.firstAnchorIndex=first;
  slots[first].energyForecast.before=null;
  slots[first].energyForecast.knownBefore=energy(1,2,3);
 }
 slots[2].energyForecast.instant.meal=17;
 root.PokeCollection.seal(slots.slice(first));
 const at=Date.parse(p.anchorAt);
 p.individualForecast={v:1,method:'individual-week-v1',at,origin:at,before:energy(),period:'残期間',effects:[],energy:energy(5.49,6,7)};
 return p;
}
function show(p){
 const x=p.individualForecast;
 delete x.check;
 x.check=store.forecastKey(p,x);
 assert.ok(store.selectedForecast(p));
 return mid.displayEnergy(p);
}
test('Individual remainder retains the verified prefix only up to origin',()=>{
 const p=plan(),x=p.individualForecast;
 const d=show(p);
 assert.equal(d.period,'作戦期間');
 near(d.values.berry,16.98);assert.equal(d.values.meal,25);assert.equal(d.values.skill,10);
 x.origin=Date.parse(p.slots[2].startsAt);x.before=energy(30,31,32);
 const partial=show(p);
 near(partial.values.berry,46.98);assert.equal(partial.values.meal,39);assert.equal(partial.values.skill,42);
 x.period='作戦期間';
 near(show(p).values.berry,35.49);
 assert.equal(show(plan(28,0)).period,'週間');
 const start=plan(0,0);start.firstAnchorIndex=0;
 assert.equal(show(start).period,'週間');
});
test('No bridge across missing, overlapping, foreign or unverified forecasts',()=>{
 for(const breakRow of [p=>delete p.slots[2].energyForecast,p=>p.slots[1].energyForecast.spread.berry++,
  p=>p.slots[2]=p.slots[1],p=>p.slots[2].startsAt=p.slots[1].startsAt,p=>p.slots[2].energyForecast.before=null,
  p=>p.slots[2].windowPhase='FUTURE_FORECAST']){
  const p=plan();breakRow(p);
  assert.equal(show(p).period,'残期間');
 }
 for(const key of ['weekStart','eventId']){
  const p=plan();show(p);p[key]+='other';
  assert.equal(store.selectedForecast(p),null);
 }
});
test('Reset carries only the delta after the selected checkpoint, including collection boundaries',()=>{
 const p=plan(1,0),x=p.individualForecast;
 x.period='週間';x.origin=Date.parse(p.slots[0].startsAt);x.before=energy(100,200,300);
 const tap=Date.parse(p.slots[1].collectionTimes[0]);
 for(const ms of [-1,0,1]){
  const a=mid.forecastHistory(p,x,tap+ms);
  near(a.before.berry,100+10.49*Math.min(1,1+ms/9000000));assert.equal(a.before.meal,200);
 }
 const end=Date.parse(p.slots[28].endsAt);
 assert.equal(mid.forecastHistory(p,x,end),null);
 near(mid.forecastHistory(p,x,end-1).before.berry,110.49);
 assert.equal(mid.forecastHistory(p,x,end-1).before.meal,217);
});
test('Early meal ownership survives a second reset without replaying a settled dish',()=>{
 const p=plan(4),x=p.individualForecast,morning=p.slots[5].energyForecast;
 morning.instant.meal=40;
 root.PokeCollection.seal([p.slots[5]]);
 const first=mid.forecastHistory(p,x,x.at,{transition:true,day:1});
 assert.equal(first.before.meal,59);
 p.earlyDays=2;morning.before.meal=40;morning.instant.meal=0;
 root.PokeCollection.seal([p.slots[5]]);
 assert.equal(mid.forecastHistory(p,null,x.at).before.meal,59);
 const next=mid.forecastHistory(p,{...x,...first},Date.parse(p.slots[5].startsAt));
 assert.equal(next.before.meal,59);
 assert.equal(next.origin,first.origin);
});
