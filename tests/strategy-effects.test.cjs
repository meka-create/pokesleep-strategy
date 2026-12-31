'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {host,root,models,master,legal,member,standard,week,box,ctx,proposal,model,schedule,ids,endTap,first,near,equal}=require('./strategy-host.cjs');
const E=root.PokeEnergyState,V=root.PokeF1SkillValues,C=root.PokeCollection,M=root.PokeM1LiteEnergyV128,K=root.PokeF4CCookingSkillState;
const J=JSON.stringify,clock=ctx([]).clock;
test('Recovery tables, recipient draws, mint and independent food intervals',()=>{
 const report={};
 const codes=[V.MOON,V.NUZZLE,V.MINUS],expected=[[12,16,21,27,34,43],[9,12,16,20,27,35],[8,10,13,17,23,30,35]];
 report.tables=codes.map((c,i)=>expected[i].map((n,j)=>{
  const e=V.skillValue(c,j+1);assert.equal(V.recoveryPoints(c,j+1,e),n);
  if(i===2)assert.equal(e.value,[5,7,9,12,16,20,24][j]);return [n,e.value];
 }));
 const team=Array.from({length:5},(_,i)=>({id:'p'+i,trait:{recovery:i===0?.88:1},skillCode:i?null:V.MINUS}));
 function settle(k,b,values=[50,50,50,50,50],n=43){
  const members=Object.fromEntries(team.map((p,i)=>[p.id,{points:values[i]}]));
  const calls=[];const rows=E.settle(k,n,team[0],team,members,x=>{calls.push(x);return b[x]});
  return {rows,calls};
 }
 const yes=settle('moon',[0,0,0,.499999]),no=settle('moon',[0,0,0,.5]);
 equal(yes.calls,[3,1,2]);assert.equal(no.rows.length,1);
 near(yes.rows[1].after,50+86*.88);near(no.rows[0].after,50+43*.88);
 const cap=settle('moon',[0,0,0,0],[149,149,149,149,149]);assert.equal(cap.rows[1].after,150);
 const biased=settle('nuzzle',[0,.649999,.99],[80,75,75,90,100],35);
 assert.equal(biased.rows[0].id,'p2');assert.equal(settle('nuzzle',[0,.65,.99],[80,75,75,90,100],35).rows[0].id,'p4');
 const partners=[];
 for(const c of [null,'Ingredient Magnet S (Plus)',V.MINUS]){
  team[1].skillCode=c;team[2].skillCode=c===V.MINUS?V.MINUS:null;
  partners.push(settle('minus',[0,.9,.1],undefined,35).rows.length);
 }
 equal(partners,[0,1,1]);report.target={yes,no,cap,biased,partners};
 const mother=standard(11)[4],trait=mint=>E.traits({...mother,mint},{...models,legal});
 equal(trait(null),trait(false));equal(trait(undefined),trait(false));near(trait(false).recovery,.88);near(trait(true).recovery,1);assert.equal(trait(0),null);
 const wake=E.fresh();wake.points=0;E.wake(wake,trait(null),0);near(wake.points,88);report.mint=[trait(null),trait(false),trait(true),wake.points];
 const draw=(code,n,partner=false)=>{
  const p={id:'p0',ingredientDrawPool:['a','b','c','d'].slice(0,n),skillCode:code,skillSpecialty:'Skills',speciesId:311,selectedMainSkillLevel:6};
  return M.forecastDraw(p,1,V,[p,{id:'p1',skillCode:partner?V.MINUS:null},{},{},{}]);
 };
 const luck=draw('Ingredient Draw S (Super Luck)',4);
 const edges=[.215,.43,.645,.86].map((x,i)=>{
  const row=[-1e-9,0,1e-9].map(d=>E.drawFood(luck,x+d)??null);
  equal(row,[luck.pool[i],luck.pool[i+1]??null,luck.pool[i+1]??null]);return row;
 });
 const bins={};for(let i=0;i<1000;i++){const k=E.drawFood(luck,(i+.5)/1000)??'empty';bins[k]=(bins[k]||0)+1;}
 equal(Object.values(bins),[215,215,215,215,140]);near(.112+.028+.215*4,1);
 const others=[draw('Ingredient Draw S',3),draw('Ingredient Draw S (Hyper Cutter)',4),draw('Ingredient Magnet S (Plus)',1,true)];
 equal(others.map(d=>E.drawFood(d,.9999)),['c','d','a']);near(others[1].double,.1668);
 const bag=V.takeTeamHelpFood({a:9},{a:luck.amount},10);
 near(bag.inventory.a,10);near(bag.overflow,luck.amount-1);
 report.draw={luck,edges,bins,others,bag};
 near(luck.amount*4*luck.probability,13.76);
});
test('One cast per compound effect, field pricing and overnight drain',()=>{
 const report={};
 const h=box('heal'),g=box('combo'),z=box('zone');
 const bare=first(h,[0,1,2,3,4],{p4:1}),paired=first(h,[0,2,3,4,5],{p4:1},200);
 assert.equal(bare.t.pot,20);assert.equal(bare.t.events[0].recipients.length,0);
 assert.equal(paired.t.pot,200);assert.equal(paired.t.events[0].recipients.length,1);
 report.minus=[bare.snapshot,paired.snapshot];
 const a=first(g,[0,2,3,4,5],{p2:1,p3:1,p4:2,p5:1}),p=a.snapshot;
 equal(p.tasty,[[8,1]]);assert.equal(p.pot,27);near(Object.values(p.extra).reduce((u,v)=>u+v,0),21);
 const [u,b,f,m,n]=p.units,v=21*m+5*(u+b+f+n);
 near(p.energy.skill,2*v+2*v*.335775);
 near(a.t.members.p4.miss,.815**2);
 report.combo={...p,burstUnit:v};
 const full=first(g,[0,2,3,4,5],{p2:1,p3:1},198,69);
 assert.equal(full.t.pot,200);equal(full.snapshot.tasty,[[70,1]]);
 const pay=E.meal(a.env,a.t,2,'apple_curry');assert.equal(pay,'cooked');
 assert.equal(a.t.pot,0);near(a.t.cooking.tastyDistribution[0],.18);near(a.t.cooking.tastyDistribution[8],.82);
 report.cook={full:full.snapshot,status:pay,after:a.t.cooking.tastyDistribution,pot:a.t.pot};
 const active=first(z,[0,1,2,3,4],{p2:1}),base=first(z,[0,1,2,3,4]),high=first(z,[0,1,2,3,4],{p2:2},0,0,230);
 near(active.t.energy.skill,10911);near(active.t.energy.berry,base.t.energy.berry);
 assert.equal(active.t.zone.mean,20);assert.equal(high.t.zone.mean,240);
 const actor=active.env.profiles.get('p2');
 const price=C.zonePrice(actor,50,active.t.zone);assert.equal(price,Math.ceil(Math.ceil(actor.magoBase*1.5*1.02)*actor.magoMultiplier));
 const next=x=>E.run(x.env,{start:x.t.at,end:endTap(1,1),state:x.t,trace:true});
 const diff=next(active).energy.berry-next(base).energy.berry;assert(diff>0);
 report.zone={price,base:actor.magoBase,mult:actor.magoMultiplier,active:active.snapshot,prior:base.snapshot,high:high.snapshot,followingDiff:diff};
 const l=first(standard(11),[0,1,2,3,4],{p2:1,p3:1});
 assert.equal(l.t.events[0].helps,7);assert.equal(l.t.events[0].recipients.length,2);
 const dr=first(standard(11),[0,1,2,4,5],{p0:1,p4:1,p5:1});
 equal(dr.t.events.map(x=>x.recipients.length),[5,1,1]);
 const nightTeam=ids([0,4,7,8,9]);const {config}=model(standard(11));
 const night=E.schedule(config,schedule(ids([0,1,2,3,4])).map(w=>w.slot==='sleep'&&w.team.length?{...w,team:nightTeam}:w));
 const sleep=E.run(night,{seed:0,trace:true});
 const drain=sleep.events.find(x=>x.id==='p8');assert(drain);assert(drain.recipients.every(x=>x.after===Math.max(0,x.before-12)));assert(!drain.recipients.some(x=>x.id==='p9'||x.id==='p8'));
 report.main={link:l.snapshot,normal:dr.snapshot,drain};
});
test('Compare only the affected time range and require critical contrasts',()=>{
 // Policy-valid fixed menus with no substitutions needed. A frozen
 // prefix may contain a contextual profile that the new engine cannot price.
 function boundary(h,which){
  const rows=['Gardevoir','Sylveon','Raichu','Meganium','Houndoom','Blastoise','Ditto'].map(member);
  if(which==='link')rows.push(member('Latias',7),member('ラティオス',8));
  const {input,c,deps}=model(rows,h);
  if(which==='link')c.privateBoxRows[7].nature='不明';
  const slots=clock.windows.map((w,i)=>({...w,team:!i?[]:ids(w.slot==='morning'?[2,3,4,1,0]:[2,3,4,5,0]),recipeId:null}));
  const at=endTap(1,1),anchor={at,tap:3,period:'残期間',bag:input.initialInventory};
  const entry=ss=>({pair:['p0','p1'],result:{slots:ss}});
  if(which==='past'||which==='needed')slots[1].team[0]='p6';
  if(which==='current')slots[3].team[0]='p6';
  const alt=structuredClone(slots);alt[3].team[0]='p6';
  c.autoSleep=false;input.nightTeams=Array.from({length:7},()=>ids([2,3,4,5,0]));
  const period={skipBefore:2,editFrom:3,anchor};
  if(which==='needed'){
   const cfg=h.PokeEnergyState.prepare(input,c,deps);
   h.PokeEnergyState.schedule({...cfg,replayEnd:at},slots);
  }
  const {forecast:w}=h.PokeWeekComparison.choose({input,ctx:c,deps,period,win:entry(slots),group:which==='other'?[entry(alt)]:[],
    replay:()=>null,rank:()=>null});
  return {method:w.method,reason:w.reason,count:w.rows.length,issues:w.issues,effects:w.effectCodes,energy:w.energy};
 }
 const check=k=>boundary(root,k);
 equal(check('past'),check('roster'));
 assert.equal(check('past').reason,'NO_ALTERNATIVE');
 assert.throws(()=>check('needed'),/UNSUPPORTED_INPUT:p6/);
 assert.throws(()=>check('current'),/CURRENT_UNSUPPORTED/);
 assert.throws(()=>check('link'),/LINK_CONTRAST_INCOMPLETE/);
 assert(check('other').issues.some(x=>x.label==='healers'&&x.reason==='UNSUPPORTED_INPUT'));
});
for(const [k,expected] of Object.entries({heal:1538820,luck:1463140,combo:2097440,zone:2005763})){
 test('Weekly selection and twelve independent series '+k,()=>{
  const report={},rows=box(k);
  const chosen=proposal(root,rows);
  assert.equal(chosen.method,'individual-week-v1');
  const slots=chosen.slots.map(([team,recipeId],i)=>({...clock.windows[i],team,recipeId}));
  const {config}=model(rows);
  config.input.openingPotExtra=200;config.input.openingTastyExtra=70;
  const env=E.schedule(config,slots);
  const run=()=>Array.from({length:12},(_,seed)=>E.run(env,{seed,trace:true}));
  const observed=run(),events=observed.flatMap(r=>r.events);
  const amounts=xs=>['berry','meal','skill'].map(k=>xs.reduce((v,r)=>v+r.energy[k],0)/12);
  const summary=report[k]={energy:amounts(observed),actual:chosen.energy,evidence:{},selected:chosen.selected};
  for(const p of config.profiles.values()){
   const matches=events.filter(x=>x.id===p.id);
   if(!matches.length)continue;
   const hit=matches.find(e=>e.recipients.length&&e.recipients.some(r=>r.after>r.before))??matches[0];
   const record=summary.evidence[p.id]={code:p.skillCode,count:matches.length,example:hit};
   if(['moon','minus','nuzzle'].includes(p.kind)){
    const amount=p.amount;p.amount=0;
    const control=run();p.amount=amount;
    record.withoutRecovery=amounts(control);
    record.berryDelta=summary.energy[0]-record.withoutRecovery[0];
   }
  }

  summary.energy.forEach((n,i)=>near(n,chosen.energy[['berry','meal','skill'][i]]));
  assert.equal(summary.energy.reduce((n,x)=>n+Math.round(x),0),expected);
  for(const id of ['p2','p3','p4','p5'])assert(summary.evidence[id]?.count>0);
  if(k==='heal')for(const id of ['p2','p3','p4'])assert(summary.evidence[id].berryDelta>0);
  if(process.env.STRATEGY_DETAILS)console.log(J({k,...summary,series:observed.map(x=>x.energy)}));
 });
}
test('Disguise survives swaps and Mago value is settled at observation time',()=>{
 const report={};
 // Boundary probe: keep the same disguise actor through a slot on the bench.
 const {config}=model(box('combo'));
 for(const p of config.profiles.values())p.ratesByTeammateBonus=p.ratesByTeammateBonus.map(r=>({...r,skillProbabilityPerEligibleHelp:p.id==='p4'?1:0}));
 const team=ids([0,2,3,4,5]),slots=schedule(team);
 slots[2].team=ids([0,1,2,3,5]);
 const env=E.schedule(config,slots);
 const s=E.run(env,{end:endTap(3),trace:true});
 const events=s.events.filter(e=>e.id==='p4');
 assert(events.some(x=>x.at===endTap(3))&&events.some(x=>x.at<=endTap(1,1)));
 events.forEach((e,i)=>near(e.miss,.815**(i+1)));
 report.swap=events.map(e=>[e.at,e.miss]);
 // At a stock observation, the continuing Magos keep their accumulated prices.
 const z=first(box('zone'),[0,1,2,3,4],{p2:1});
 const t=z.t.at,cut=t+1800000,p=z.env.profiles.get('p2');
 const partial=E.run(z.env,{start:t,state:z.t,end:cut});
 const m=partial.members.p2,prior=m.priceSum;
 near(prior,m.helps*C.zonePrice(p,50,partial.zone));
 partial.zone=C.zoneSeed(0);
 const rest=E.run(z.env,{start:cut,state:partial,end:cut+1800000});
 near(rest.members.p2.priceSum,prior+(rest.members.p2.helps-m.helps)*p.berryEnergyPerItem);
 report.price={prior,unitAfter:p.berryEnergyPerItem,total:rest.members.p2.priceSum,helps:rest.members.p2.helps};
});
