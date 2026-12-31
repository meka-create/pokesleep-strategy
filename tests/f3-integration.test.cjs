'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {root,models,legal,master,member,week,clock,worker,fixture,nights,engine,v,hash,signature,deps,D,adoptionCheck,near}=require('./strategy-week.cjs');
const J=JSON.stringify,P=JSON.parse;
test('Worker selection, permutation, twins, partial intervals and constrained alternatives',async()=>{
 const report={},plans=[];
 const api=root.PokeWeekComparison;
 let captured;
 root.PokeWeekComparison={...api,choose:a=>{captured=a;return api.choose(a)}};
 const forms=['neither','pulse','meteor','linked'];
 const checks=[];
 for(const offset of [0,-1,1,2]){
  const ctx=fixture(),map=i=>offset<0?10-i:i+offset;
  if(offset<0)ctx.privateBoxRows.reverse();
  if(offset>0){
   ctx.privateBoxRows.unshift(...Array.from({length:offset},(_,i)=>member('Primeape',100+i)));
   ctx.excludedIndices=new Set(Array.from({length:offset},(_,i)=>i));
  }
  const out=worker(root,ctx).result,x=out.individualWeek;
  assert.equal(x?.method,'individual-week-v1',J([out.reason,x?.reason]));
  const ids=Array.from({length:11},(_,i)=>'p'+map(i));
  const norm=o=>P(J(o).replace(/"p\d+"/g,t=>'"p'+ids.indexOf(P(t))+'"'));
  const input={...captured.input,profiles:captured.input.profiles.map(p=>({...p,id:ids[+p.id.slice(1)]}))};
  const config=engine.prepare(input,ctx,D);
  if(!offset)plans.push(out.slots.map(w=>[w.team,w.recipeId]));
  const fixed=plans.map(list=>{
   const env=engine.schedule(config,list.map(([team,recipeId],i)=>({...clock.windows[i],recipeId,team:team.map(id=>ids[+id.slice(1)])})));
   const runs=Array.from({length:12},(_,seed)=>engine.run(env,{seed,trace:true}));
   const energy=Object.fromEntries(['berry','meal','skill'].map(k=>[k,runs.reduce((n,r)=>n+r.energy[k],0)/12]));
   return {energy,total:Object.values(energy).reduce((a,b)=>a+b),digest:hash(norm(runs)),example:norm(runs[0].events.slice(0,2))};
  });
  const result=norm({roles:[out.selectedPrimary,out.selectedSecondary],slots:out.slots,reason:x.reason,selected:x.selected,rows:x.rows});
  const own=engine.schedule(config,out.slots);
  const recalc=Array.from({length:12},(_,seed)=>engine.run(own,{seed}));
  for(const k in x.energy)near(recalc.reduce((a,r)=>a+r.energy[k],0)/12,x.energy[k]);
  assert.equal(result.slots.length,29);
  for(const label of forms)assert(x.rows.some(r=>r.labels.includes(label)));
  checks.push({offset,ids,fixed,decision:result.reason,selected:x.selected,hash:hash(result),check:await adoptionCheck(out,ctx)});
  if(!offset){
   report.result=result;
   const cut=Date.parse('2026-11-16T10:10:00+09:00'),a=engine.run(own,{seed:4,trace:true});
   const before=engine.run(own,{seed:4,end:cut,trace:true}),again=engine.run(own,{seed:4,start:cut,end:cut,state:before,trace:true});
   assert.equal(J(before),J(again));
   const after=engine.run(own,{seed:4,start:cut,state:again,trace:true});
   for(const key of ['energy','bag','held','sold','members','taps','events','meals','casts']){
    const equal=(a,b)=>{if(typeof a==='number')near(a,b);else if(a&&typeof a==='object'){
     assert.equal(J(Object.keys(a)),J(Object.keys(b)));for(const k in a)equal(a[k],b[k]);
    }else assert.equal(a,b)};
    equal(a[key],after[key]);
   }
   report.split4={cut,taps:a.tap,energy:a.energy,after:after.energy,full:a.members,split:after.members};
  }
 }
 report.A=checks;
 for(const x of checks){assert.equal(x.hash,checks[0].hash);assert.equal(J(x.fixed),J(checks[0].fixed))}
 const small=fixture(7),seven=worker(root,small).result;
 const sx=seven.individualWeek;assert.equal(sx?.method,'individual-week-v1',J([seven.reason,sx]));
 assert(sx.issues.some(x=>x.label==='neither'&&x.reason==='INSUFFICIENT_FILLERS'&&x.count===14),J(sx.issues));
 for(const label of forms.slice(1))assert(sx.rows.some(x=>x.labels.includes(label)));
 report.seven={issues:sx.issues,rows:sx.rows.map(x=>[x.labels,x.total,x.decision]),check:await adoptionCheck(seven,small)};
 const twin=fixture();twin.privateBoxRows.push(member('Primeape',11),{...twin.privateBoxRows[6]});
 const tp=deps.roster.adapt({items:twin.privateBoxRows,camp:false,fieldBonus:50,favoriteTypes:[]},deps).profiles;
 const streams=engine.prepare({...captured.input,profiles:tp},twin,deps).profiles;
 report.twins=[6,11,12].map(i=>streams.get('p'+i).stream);
 assert.equal(new Set(report.twins).size,3);
 report.B=[];
 for(const points of [100.36,100.84,100,80,0,150,81.1])for(const ms of [0,12345]){
  const a={...engine.fresh(),points,ms},b={...a};
  engine.advance(a,1200000,true,1234);
  for(let i=0;i<2;i++)engine.advance(b,600000,true,1234);
  for(const k in a)near(a[k],b[k]);assert.equal(a.high,points>=100&&points<101?600000-ms:points===150?1200000:0);
  report.B.push([points,ms,a.high,b.high]);
 }
 const f=fixture();f.autoSleep=false;f.excludedIndices=new Set([10]);f.privateBoxRows[0].skillLevel=4;
 const manual=worker(root,f,true,{manualNights:nights}).result;
 assert.equal(manual.individualWeek?.method,'individual-week-v1');
 const old=worker(root,f,false,{manualNights:nights}).result;
 const control=worker(require('./strategy-host.cjs').host(),f,false,{manualNights:nights}).result;
 assert.equal(hash(old),hash(control));
 report.manual={old:await adoptionCheck(old,f),new:await adoptionCheck(manual,f),oldHash:hash(old),order:nights[0],roles:[manual.selectedPrimary,manual.selectedSecondary]};
 for(const w of manual.slots.slice(1))if(w.slot==='sleep')assert.equal(w.team.join(),'p8,p9,p4,p5,p0');

 const missing=fixture();missing.privateBoxRows[0].mint=null;delete missing.privateBoxRows[1].mint;
 assert.equal(signature(worker(root,missing).result),signature(worker(root,fixture()).result));
 assert.equal(require('./strategy-host.cjs').proposal(root,require('./strategy-host.cjs').box('alerts')).reason,'CURRENT_UNSUPPORTED');
});
