'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {root,models,legal,master,member,week,clock,worker,fixture,nights,engine,v,hash,signature,deps,D,adoptionCheck,near}=require('./strategy-week.cjs');
const J=JSON.stringify,P=JSON.parse;
test('F4 energy, sleep, meals, storage, risks and recovery ablation',async()=>{
const report={};
const c=fixture(),demo=worker(root,c).result;
const adapted=c=>deps.roster.adapt({items:c.privateBoxRows,camp:false,fieldBonus:50,favoriteTypes:demo.favoriteTypes??[]},deps);
const short=p=>[p.status,p.reason,p.individualWeek?.method,p.individualWeek?.reason,p.individualWeek?.rows?.map(x=>[x.labels,x.total,x.decision]),p.individualWeek?.issues];
assert.equal(demo.individualWeek?.method,'individual-week-v1',J(short(demo)));
const forms=['neither','pulse','meteor','linked'];
for(const label of forms)assert(demo.individualWeek.rows.some(r=>r.labels.includes(label)));
const ids=s=>s.slots.map(w=>[w.team,w.recipeId]);
const V=engine.effects;
const current=worker(root,c,false).result;
report.entry={defaultHash:hash(current),normal:short(demo),week:demo.individualWeek,selected:ids(demo)};
assert.equal(demo.individualWeek.energy.meal,demo.individualWeek.rows[demo.individualWeek.selected].energy.meal);
const C=root.PokeCollection;
const f=fixture();f.autoSleep=false;f.excludedIndices=new Set([10]);f.privateBoxRows[0].skillLevel=4;
const observed=[];
const api=root.PokeWeekComparison;
root.PokeWeekComparison={...api,choose:args=>{observed.push(args);return api.choose(args)}};
const manual=worker(root,f,true,{manualNights:nights}).result;
assert.equal(manual.individualWeek?.method,'individual-week-v1',J(short(manual)));
for(const w of manual.slots.slice(1)){
 if(w.slot==='sleep')assert.equal(w.team.join(),'p8,p9,p4,p5,p0');
 else{
  assert(!w.team.includes('p8')&&!w.team.includes('p10'));
  assert.equal(w.team[4],manual.selectedPrimary);
  if(w.slot==='morning')assert.equal(w.team[3],manual.selectedSecondary);
 }
}
report.manual={selection:short(manual),order:nights[0],plan:ids(manual),roles:[manual.selectedPrimary,manual.selectedSecondary],
 checked:await adoptionCheck(manual,f),automatic:await adoptionCheck(demo,c)};
const {input}=observed[0],conf=engine.prepare(input,f,D),profiles=conf.profiles,at=i=>profiles.get('p'+i);
const trait=i=>at(i).trait;
near(trait(4).recovery,.88);near(trait(6).recovery,1);assert(trait(5).bonus);
const a=engine.fresh(),b=engine.fresh();
const minutes=(x,n)=>engine.advance(x,n*60000,true,3600);
minutes(a,200);minutes(b,70.5);minutes(b,129.5);
near(a.helps,200/60/.45);near(a.helps,b.helps);assert.equal(a.points,80);assert.equal(b.points,80);
minutes(b,10);near(b.helps-a.helps,10/60/.52);near(b.low,600000);
minutes(b,2000);assert.equal(b.points,0);engine.wake(b,trait(4),0);near(b.points,88);
b.points=0;engine.wake(b,trait(4),1);near(b.points,100);
b.points=0;engine.wake(b,trait(5),1);near(b.points,105);
b.points=130;engine.wake(b,trait(5),1);near(b.points,130);
const group=[2,3,4,5,0].map(at),state=Object.fromEntries(group.map(p=>[p.id,{points:70}]));
const fixed=(kind,actor,team,random=()=>0)=>engine.settle(kind,actor.amount,actor,team,state,random);
const pair=fixed('pulse',at(2),group,()=>.91);
assert.equal(new Set(pair.map(x=>x.id)).size,2);
for(const p of pair)near(p.after-p.before,22);
const linked=v.teamHelpQuantity(at(2),group),alone=v.teamHelpQuantity(at(2),[at(6),...group.filter(p=>p.id!=='p3')]);
assert.equal(alone,4);assert.equal(linked,7);
const recipients=pair.map(p=>p.id),stock={actor:at(2),count:1,recipients};
const yields=v.teamHelpYield(group,[stock]);
const expected=recipients.reduce((e,id)=>e+profiles.get(id).ratesByTeammateBonus[group.filter(p=>p.helpingBonus&&p.id!==id).length].berryEnergyPerHelp*7,0);
near(yields.berry,expected);
for(const p of pair)state[p.id].points=148;
const capped=fixed('pulse',at(2),group,()=>.91);assert(capped.every(p=>p.after===150));near(v.teamHelpYield(group,[stock]).berry,expected);
const meteor=team=>v.berryBurstEnergy(at(3),team.filter(p=>p.id!=='p3').reduce((s,p)=>s+p.berryEnergyPerItem,0),team);
const meteorPair=meteor(group),meteorSolo=meteor([at(6),...group.slice(1)]);assert(meteorPair>0&&meteorSolo>0);
const normal=[1,4,5,6,0].map(at);
for(const p of normal)state[p.id]={points:50};
const all=fixed('party',at(1),normal);assert.equal(all.length,5);
for(const p of all)near(p.after-p.before,p.id==='p4'?18*.88:18);
const charge=fixed('self',at(4),normal);assert.equal(charge.length,1);near(charge[0].after-charge[0].before,43*.88);
const cheer=fixed('cheer',at(5),normal);assert.equal(cheer.length,1);near(cheer[0].after-cheer[0].before,44);
const night=[8,9,4,5,0].map(at);for(const p of night)state[p.id]={points:p.id==='p5'?6:80};
const drain=fixed('drain',at(8),night);assert.equal(drain.length,3);assert.equal(state.p4.points,68);assert.equal(state.p5.points,0);assert.equal(state.p9.points,80);
near(at(8).effect.value,20457);
const cappedStock=v.windowStock(at(8),at(8).ratesByTeammateBonus[0],1000);
assert(cappedStock.items<=at(8).carryLimit+1e-6);assert.equal(cappedStock.cap,2);
near(v.stockDistribution(500,1,1).mean,1);near(v.stockDistribution(500,1,2).mean,2);
const over=[];v.teamHelpYield(group,[{...stock,count:2000}],over);
const maxBerry=group.reduce((n,p,i)=>n+over[i][1]*Math.min(1,999/(over[i][0]||1)),0);
near(v.teamHelpYield(group,[{...stock,count:2000}]).berry,maxBerry);
report.units={traits:[trait(4),trait(5),trait(6)],at200:a,weekTaps:clock.collections.length,alone,linked,pair,capped,yields,expected,meteorPair,meteorSolo,all,charge,cheer,drain,direct:at(8).effect.value,cappedStock,maxBerry};
// Natural trace: every observation is measured on the frozen result from the Worker.
const env=engine.schedule(conf,manual.slots);
const run=(options={})=>engine.run(env,{seed:3,...options});
// Track uncollected departures and overflow separately from sales.
const lost={},excess={},held={},sum=x=>Object.values(x).reduce((n,x)=>n+x,0);
const full=engine.run({...env,collection:{...C,depart:(pending,team)=>C.depart(pending,team,lost)},
 values:{...v,takeTeamHelpFood:(bag,food,cap)=>{
  const n=sum(food),room=Math.max(0,cap-sum(bag));
  if(n>room)C.add(excess,food,1-room/n);
  return v.takeTeamHelpFood(bag,food,cap);
 }}},{seed:3,trace:true});
for(const x of Object.values(full.held))C.add(held,x);
near(sum(excess),full.overflow);
assert.equal(full.tap,56);assert.equal(full.taps.length,56);
assert.equal(full.taps[0].team.length,0);assert.equal(full.taps.at(-1).iso,clock.evaluationEndsAt);
assert.equal(full.meals.length,21);
const split=Date.parse(clock.windows[2].startsAt)+77*60000+17321;
const part=run({end:split}),resumed=run({start:split,state:part});
const repeated=run({start:split,state:part,end:split});
assert.equal(repeated.tap,part.tap);assert.equal(J(repeated.energy),J(part.energy));
for(const k of Object.keys(full.energy))near(full.energy[k],resumed.energy[k]);
for(const k of env.foods)near(full.bag[k],resumed.bag[k]);
for(const [id,s] of Object.entries(full.members))for(const k in s)near(s[k],resumed.members[id][k]);
const freshBag=Object.fromEntries(env.foods.map(k=>[k,0]));
const observedStock={savedAt:split,now:split+60000,values:freshBag};
const reset=run({start:split,state:part,inventory:observedStock,end:split});
assert.equal(J(reset.bag),J(freshBag));assert.equal(J(reset.energy),J(part.energy));
const future=run({start:split,state:part,inventory:observedStock});
assert.notEqual(hash(future.energy),hash(full.energy));
assert.throws(()=>run({start:split,state:part,inventory:{...observedStock,now:split+1800001}}),/STALE/);
assert.throws(()=>engine.schedule(conf,manual.slots.map((w,i)=>i===1?{...w,recipeId:'missing'}:w)),/INVALID/);
const totals=o=>Object.values(o).reduce((s,n)=>s+n,0);
const eaten={},sold={},produced={},extra={};
for(const row of full.taps){
 if(row.consumed)C.add(eaten,row.consumed);
 C.add(sold,row.sale);
 if(row.food)C.add(produced,row.food);
 if(row.extra)C.add(extra,row.extra);
 if(row.result&&row.result!=='cooked'){assert.equal(row.meal,0);near(totals(row.consumed),0)}
}
const balance=env.foods.map(k=>[k,env.input.initialInventory[k],produced[k]||0,extra[k]||0,eaten[k]||0,sold[k]||0,full.bag[k]]);
report.split={split,startEnergy:part.energy,uncollected:part.members,full:full.energy,resumed:resumed.energy,future:future.energy,emptyAtAnchor:reset.bag,
 members:full.members,atWeekEnd:full.at,taps:full.tap,meals:full.meals,casts:full.casts,events:full.events.filter((ev,i,a)=>a.findIndex(x=>x.code===ev.code)===i),receipts:full.taps.slice(0,10),balance,overflow:full.overflow};
const dish=[...env.recipes.values()].find(r=>Object.values(r.requirements).filter(n=>n>0).length>=2&&r.size<=57);
const food=Object.keys(dish.requirements).find(k=>dish.requirements[k]>0);
const outcomes=[];
for(const why of ['cooked','food','pot','none']){
 const inventory={...dish.requirements};
 if(why==='food')inventory[food]-=.001;
 const state={energy:{meal:0},bag:{...inventory},pot:0,cooking:env.kernel.initial({potExtra:0,tastyExtra:0})};
 const outcome=engine.meal({...env,input:{...input,potCapacity:why==='pot'?dish.size-1:dish.size}},state,1,why==='none'?null:dish.id);
 assert.equal(outcome,why);
 if(why==='cooked'){near(totals(state.bag),0);assert(state.energy.meal>0)}
 else{assert.equal(J(inventory),J(state.bag));assert.equal(state.energy.meal,0)}
 outcomes.push({why,inventory,recipe:dish.id,size:dish.size,after:state.bag,energy:state.energy});
}
report.meal=outcomes;
// Matched ablations: vary only recovery/drain amplitude, not the direct effect or helps.
for(const [k,initial,made,add,used,sale,left] of balance)near(initial+made+add-used-sale,left+(held[k]??0)+(lost[k]??0)+(excess[k]??0));
const skim=w=>w.map(x=>({team:x.team,recipeId:x.recipeId,slot:x.slot,day:x.day,startsAt:x.startsAt,endsAt:x.endsAt}));
const matched=(slots,context=conf)=>{
 const schedule=engine.schedule(context,slots),per=[];
 for(let seed=0;seed<12;seed++){
  const a=api.measure(schedule,{seed});
  per.push({total:a.total,energy:a.energy,low:a.low,casts:a.casts});
 }
 return {mean:per.reduce((n,r)=>n+r.total,0)/per.length,per};
};
const baseCompare=matched(manual.slots);
near(baseCompare.mean,manual.individualWeek.total);
report.isolation={base:baseCompare};
for(const kind of ['pulse','party','self','cheer','drain']){
 const reduced=new Map([...profiles].map(([id,p])=>[id,p.kind===kind?{...p,amount:0}:p]));
 const off=matched(manual.slots,{...conf,profiles:reduced});
 report.isolation[kind]={off,delta:baseCompare.mean-off.mean};
}
const swap=(actor,prior)=>manual.slots.map((w,i)=>!i||w.slot==='sleep'?w:{...w,team:w.team.map(id=>id===prior?actor:id)});
for(const [actor,kind] of [['p4','self'],['p5','cheer']]){
 const slots=swap(actor,'p3'),p=profiles.get(actor);
 const on=matched(slots),off=matched(slots,{...conf,profiles:new Map(profiles).set(actor,{...p,amount:0})});
 report.isolation[kind+'Day']={actor,prior:'p3',on:on.mean,off:off.mean,delta:on.mean-off.mean};
 assert(Math.abs(on.mean-off.mean)>1e-6);
}
const end0=engine.run(env,{seed:3,end:Date.parse(clock.windows[4].startsAt)});
const overnight=engine.run(env,{seed:3,end:Date.parse(clock.windows[4].startsAt)+3600000});
assert(end0.members.p2.points===overnight.members.p2.points);
const effects=report.isolation;
assert(effects.party.delta&&effects.pulse.delta);
assert(full.events.some(e=>e.code===V.DREAM&&e.direct===20457));
const mono=fixture();mono.privateBoxRows[1]=member('Primeape',1);mono.eventId='pokesleep-tool:synthetic:'+week;
mono.fields.source={id:mono.eventId,start:week,upstreamRevision:'fixture',verifiedTarget:{type:['psychic']},verifiedEffects:{skillTrigger:2}};
const solo=worker(root,mono).result;
report.solo=short(solo);
if(solo.status==='PROVISIONAL'){
 const input=observed.at(-1).input;
 const eventRates=input.profiles.map(p=>[p.id,adapted(mono).profiles.find(u=>u.id===p.id).ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp,p.ratesByTeammateBonus[0].skillProbabilityPerEligibleHelp]);
 near(eventRates[0][2],2*eventRates[0][1]);near(eventRates[2][2],eventRates[2][1]);
 assert.equal(solo.selectedSecondary,null);
 report.single={eventRates,roles:[solo.selectedPrimary,solo.selectedSecondary],checked:await adoptionCheck(solo,mono)};
}
const benchOnly=fixture();benchOnly.privateBoxRows.push(member('Togekiss',11));benchOnly.excludedIndices=new Set([11]);
const excluded=worker(root,benchOnly).result;
assert.equal(excluded.individualWeek?.method,'individual-week-v1');
report.excluded=short(excluded);
for(const field of [null,undefined]){
 const missing=fixture();
 for(const i of [0,1])if(field===null)missing.privateBoxRows[i].mint=null;else delete missing.privateBoxRows[i].mint;
 const out=worker(root,missing).result;
 assert.equal(out.individualWeek.method,'individual-week-v1');
 assert.equal(signature(out),signature(demo));
}
const unsupported=fixture();
unsupported.privateBoxRows[0]=member('Shuckle',0);
unsupported.privateBoxRows[1]=member('Shuckle',1);
const fallback=worker(root,unsupported).result;
assert.equal(fallback.individualWeek?.method,'individual-week-v1');
assert(fallback.individualWeek.effectCodes.includes('party'));
unsupported.privateBoxRows[2]=member('Ditto',2);
unsupported.autoSleep=false;
assert.equal(worker(root,unsupported,true,{manualNights:Array.from({length:7},()=>[2,3,4,5,0])}).result.individualWeek?.reason,'CURRENT_UNSUPPORTED');
const more=fixture();more.privateBoxRows.push(...Array.from({length:4},(_,i)=>member('Gardevoir',11+i)));
const many=worker(root,more,true,{weeklyOptimization:true}).result;
report.limit=short(many);
assert(many.individualWeek.rows.length>0);
});
