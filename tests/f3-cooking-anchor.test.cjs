'use strict';
// The real page, Worker, ledger and replay share only synthetic inputs.
// The control keeps all twelve states alive without serializing checkpoints.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {root,ctx,model,box,near,equal,master}=require('./strategy-host.cjs');
const E=root.PokeEnergyState,C=root.PokeCollection,V=root.PokeF1SkillValues,clock=ctx([]).clock;
function continuous(checks){
 const report={};
 for(const key of ['combo','zone','rolling']){
  const steps=checks[key].steps,{config}=model(box(key==='rolling'?'zone':key));
  config.input.openingPotExtra=200;config.input.openingTastyExtra=70;
  const table=step=>E.schedule(config,step.stored.map(([slot,team,recipeId],i)=>({...clock.windows[i],team,recipeId})));
  let series=Array(12).fill(null);
  const list=report[key]=[];
  for(let i=1;i<steps.length;i++){
   const current=steps[i],previous=steps[i-1],env=table(previous),at=current.forecast.at;
   const check={id:current.id,at,sums:[0,0,0],members:0,maxDelta:0,zone:[],miss:[]};
   const eq=(a,b)=>{near(a,b);check.maxDelta=Math.max(check.maxDelta,Math.abs(a-b))};
   series=series.map((state,seed)=>{
    // Continuous run without encoding a checkpoint. Match only inventory and actual inputs.
    const start=state?.at,inventory=state?{values:previous.forecast.bag,savedAt:start,now:start}:undefined;
    const s=E.run(env,{state,start,end:at,seed,inventory});
    if(current.req.zone&&i===1)s.zone=C.zoneSeed(current.req.zone.value);
    const [pot,tasty,actors]=current.states[seed];
    eq(s.pot,pot);eq(s.tap,current.forecast.tap);
    s.cooking.tastyDistribution.forEach((n,k)=>eq(n,tasty.find(x=>x[0]===k)?.[1]??0));
    eq(s.zone?.mean??0,current.zones[seed][0]?.mean??0);
    check.zone.push(s.zone?.mean??0);
    for(const [id,points,ms,helps,held,run,miss,value] of actors){
     const m=s.members[id];eq(m.points,points);eq(m.ms,ms);eq(m.helps,helps);eq(m.run,run);
     eq(m.miss??1,miss??1);eq(m.priceSum??0,value??0);
     if(env.profiles.get(id).skillCode===V.DISGUISE)check.miss.push(m.miss??1);
     equal(s.held[id]??null,held);check.members++;
    }
    assert.equal(actors.length,Object.keys(s.members).length);
    ['berry','meal','skill'].forEach((k,j)=>check.sums[j]+=s.energy[k]/12);
    return s;
   });
   ['berry','meal','skill'].forEach((k,j)=>eq(check.sums[j],current.forecast.before[k]));
   assert.equal(check.miss.length,12);
   list.push(check);
  }
 }
 return report;
}
function checkMeals(checks){
 const [b1,b2]=checks.B.steps, [old,c1]=checks.C.steps;
 assert.equal(b1.req.breakfastStatus,'UNCOOKED');
 assert.equal(b1.stored[1][2],'curry_07');
 const used=b1.record.breakfastUse.used;
 equal(used,b2.record.breakfastUse.used);
 assert.equal(Object.values(used).reduce((x,y)=>x+y),129);
 const base=root.PokeRecipes.find(r=>r.id==='curry_07');
 let extra=0;
 for(const [k,label] of Object.entries(master.ingredients)){
  const n=used[label]??0;
  assert.equal(12-n,b2.forecast.bag[k]);
  const add=n-(base.requirements[k]??0);
  assert(add>=0);extra+=add*master.strength[k];
 }
 const value=(base.strength70+extra)*1.5;
 near(Math.floor(value)*.4+Math.floor(value*2)*.6,76730.2);
 near(b2.forecast.before.meal,76730.2);near(b1.forecast.before.meal,0);
 near(b2.forecast.energy.meal,717996.882849);
 assert.equal(b2.states.length,12);
 for(const state of b2.states)equal(state,[0,[[0,.6],[50,.4]],[]]);
 equal(b1.req.actualSkillOrigins,b2.req.actualSkillOrigins);
 assert(!old.recordKeys.includes('individualForecast'));
 equal(c1.record.openingSeed,[200,70]);
 // C0 has only the slot ledger. C1 retains its elapsed part for display.
 for(const [key,n] of Object.entries({berry:378503.49701465404,meal:274265.365299,skill:223913.80179852332}))
  near(c1.forecast.before[key],n);
 assert.equal(Object.values(c1.forecast.energy).reduce((s,v)=>s+Math.round(v),0),1670491);
 equal(c1.screen.nums,[2547173,1120362,760243,666568]);
 near(c1.forecast.energy.meal,485977.508333);
 for(const a of [b1,b2,c1]){
  const expected=a===c1?[0,0]:[100,50];
  equal(a.record.anchorEffects.inputs,expected);
  equal(a.record.anchorEffects.pot,[[0,1]]);
  for(const [i,k] of ['potExtra','tastyExtra'].entries()){
   const v=a.req.actualSkillOrigins[k];
   assert(!v.auto);assert.equal(v.value,expected[i]);assert.equal(v.at,a.req.inventorySavedAt);
  }
 }
}
function validate(checks){
 for(const [k,values] of Object.entries({
  A:[2542080,2578257,2527764,2527764],B:[2521095,2544195],C:[2587018,2547173],
  zone:[2005763,2035511,2063702,2063702],alerts:[1383147,2104927,1610253]})){
  equal(checks[k].steps.map(s=>s.screen.nums[0]),values);
 }
 const [opening,a,b,c]=checks.A.steps;
 equal(a.forecast.before,b.forecast.before);equal(b.states,c.states);equal(b.stored,c.stored);
 equal(opening.stored,checks.warn.steps[0].stored);
 equal(opening.forecast.energy,checks.warn.steps[0].forecast.energy);
 assert.equal(b.states.length,12);
 for(const [k,period] of [['A','週間'],['B','作戦期間'],['C','週間']]){
  for(const [i,s] of checks[k].steps.entries()){
   if(s.id==='C0')continue;
   assert.equal(s.forecast.period,period);
   assert.equal(s.forecast.at,s.id==='A0'?Date.parse(clock.startsAt):Date.parse(s.req.inventorySavedAt));
   if(!i)continue;
   const prev=checks[k].steps[i-1],index=s.record.anchorIndex;
   equal(prev.stored.slice(0,index+1),s.stored.slice(0,index+1));
   if(s.id!=='C1')assert.equal(s.forecast.parent,prev.record.revision);
  }
 }
 for(const [i,state] of b.states.entries())for(const id of a.stored[10][1]){
  const prior=a.states[i][2].find(x=>x[0]===id),now=state[2].find(x=>x[0]===id);
  assert.equal(now[1],prior[1]-3);assert(now[3]>prior[3]);assert.equal(now[2],prior[2]);
 }
 assert.equal(b.meals.filter(m=>m.none===12).length,3);
 assert(b.meals.some(m=>m.food>0));
 checkMeals(checks);
 const z=checks.zone.steps,r=checks.rolling.steps;
 assert.equal(z[1].req.zone.value,0);assert.equal(r[1].req.zone,null);
 equal(z[1].forecast.before,r[1].forecast.before);equal(z[2].states,z[3].states);equal(z[2].zones,z[3].zones);
 const report=continuous(checks);
 assert.equal(Math.max(...report.rolling[0].zone),240);
 assert.equal(Object.values(report).flat().reduce((s,x)=>s+x.members,0),504);
 return report;
}
if(require.main===module&&process.argv[2]==='--verify'){
 const checks=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
 console.log(JSON.stringify(validate(checks)));
}else{
 test('Browser week, first meal, explicit zero, adoption, history, messages and twelve-series continuity',()=>{
  const groups=['A','B','C','warn','zone','rolling','combo','alerts','event','race','offline','saved'];
  const out=execFileSync('python3',['-B','tests/strategy_browser.py',...groups],
   {cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8',maxBuffer:2400000});
  const logs=out.trim().split(/\r?\n/).map(x=>JSON.parse(x));
  equal(logs.map(x=>x.mode),groups);
  validate(Object.fromEntries(logs.map(x=>[x.mode,x])));
 });
}
