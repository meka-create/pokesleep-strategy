const fs=require('fs'),assert=require('assert/strict')
const out=require('path').resolve(process.env.F13_OUT||__dirname)
const get=n=>require(out+'/'+n+'.json')
const close=(a,b,t=1e-6)=>assert(Math.abs(a-b)<t,a+' != '+b)
const sum=a=>a.reduce((s,n)=>s+n,0)
const rewards={1:[600,1020,1500,2040,2640,3300,4020,4920,6480,8880,12120],6:[3099,5268,7747,10536,13635,17044,20763,25412,33469,45865,62600],7:[4502,7653,11255,15307,19809,24761,30163,36916,48621,66629,90940],old:[4502,7653,11255,15307,19809,24761,30163,36916,46370,59876,82386]}
function model(level,m,q){
 const R=rewards[level].slice(0,m+1),z=R.map(()=>0),rate=i=>i===m?1:q
 const weights=R.map((_,i)=>(1-q)**i)
 const steady=sum(weights.map((w,i)=>w*rate(i)*R[i]))/sum(weights)
 function evalMass(dist,start=0,leave=false){
 let d=z.slice(),energy=0;d[start]=1
 for(const mass of dist){
 close(sum(mass),1)
 const next=z.slice()
 mass.forEach((weight,k)=>{
 let state=d.slice()
 for(let j=0;j<k;j++){
 const v=z.slice()
 state.forEach((p,i)=>{v[0]+=p*rate(i);energy+=weight*p*rate(i)*R[i];if(i<m)v[i+1]+=p*(1-q)})
 state=v
 }
 state.forEach((p,i)=>next[i]+=weight*p)
 })
 close(sum(next),1)
 if(!leave)d=next
 }
 return energy
 }
 const seq=n=>Array(n).fill([0,1])
 const byN=Object.fromEntries([1,2,3,5,10,20,1000].map(n=>[n,evalMass(seq(n))/n]))
 close(evalMass([[0,0,1]]),byN[2]*2)
 const dist=get('N').data[4].mass
 const unknown=R.map((_,i)=>evalMass(dist,i))
 return {level,m,q,steady,byN,zero:unknown[0],unknownRange:[Math.min(...unknown),Math.max(...unknown)],resetEachTap:evalMass(dist,0,true),oneTap:evalMass(dist.slice(0,1)),uncollected:evalMass([])}
}
const models=[1,6,7,'old'].flatMap(l=>[[10,.25],[9,.25],[10,.2],[10,.3]].map(([m,q])=>model(l,m,q)))
close(models[8].steady,4948.0431,.0001);close(models[9].steady,4659.177,.0001)
const up=get('upstream').results
const n=get('N'),baseline=n.data.map((p,i)=>{
 const x=up[i].result
 close(p.rate.helpSeconds,x.baseFreq);close(p.carry,x.carryLimit);close(p.rate.skillProbabilityPerEligibleHelp,x.skillRate)
 return [up[i].pokemonName,p.helps,x.total.all,p.casts,x.skillCount]
})
for(const key of 'NECPMS'){
 const {actual:a,data}=get(key)
 close(a.berryEnergyExpected+a.mealsExpected+a.directSkillEnergyExpected,a.energyExpected,.002)
 close(sum(data.map(p=>p.helps)),sum(a.slots.map(w=>w.helpsExpected)),.016)
 for(const p of data)assert(p.mass.length===20&&p.mass.every(d=>d.length===p.cap+1))
}
const ledger=p=>['berry','meal','skill'].map(k=>sum(p.slots.map(w=>(w.energyForecast?.instant[k]||0)+(w.energyForecast?.spread[k]||0))))
const [a,b]=get('routes').plans
assert.deepEqual(a.slots.slice(1).map(w=>w.team),b.slots.slice(1).map(w=>w.team))
const ledgers=[ledger(a),ledger(b)]
close(ledgers[1][0]-ledgers[0][0],sum(get('terminal')))
for(let i of [1,2])close(ledgers[1][i],ledgers[0][i])
close(a.magnet,b.magnet)
assert.deepEqual(get('current'),get('stage4'))
const checks={}
for(const run of ['base','current','auto','switch','stage4']){
 checks[run]=get(run).filter(x=>x.stage==='F5').map(x=>{
 const {one,two}=x
 for(const c of [one,two].filter(Boolean)){
 close(sum(Object.values(c.energy))+c.magnet,c.score)
 for(const w of c.windows.filter(w=>w.phase==='FUTURE_FORECAST')){
 assert.equal(w.team[4],c.primary)
 if(c.secondary&&w.slot==='morning')assert.equal(w.team[3],c.secondary)
 if(!c.secondary)assert(c.eligibleBonusCounts.includes(w.bonus))
 }
 }
 return {at:x.at,f:x.f,selected:x.selected,soloLead:one?one.score-two.score:null}
 })
}
const comparison={models,baseline,ledgers,checks}
fs.writeFileSync(out+'/analysis.json',JSON.stringify(comparison,null,1))
console.log(models[4],models[8],n.data[4].casts*3327.75)
for(const key of ['N','E']){
 const {data,actual}=get(key)
 const charge=key==='E'?10287:6819
 const burst=30*304+5*(262+262+156+131)
 close(data[1].casts*charge+data[2].casts*burst,actual.directSkillEnergyExpected,.00051)
 close(data[3].casts*143.15*21,actual.ingredientMagnetReferenceExpected,.00051)
}
const simple=get('S')
close(sum(simple.data.map((p,i)=>p.casts*[0,6819,6819,3099,6819][i])),simple.actual.directSkillEnergyExpected,.00051)
const external=require('./optimizer.json')
for(const [key,x] of Object.entries(external.cases)){
 close(sum(Object.values(x.proposalParts)),x.proposal,1.01)
 close(x.fixed-get(key).actual.energyExpected,x.fixedGap,.001)
}
for(const r of get('f4scores')){
 const rec=get(r.autoSleep?'auto':'current')[r.f.includes('EX')?10:0]
 assert.equal(r.selected[1],rec.secondary??null)
 close(r.pair[0].energy,rec.comparison.one.energy)
 close(r.pair[1].energy,rec.comparison.two.energy)
 assert.equal(r.selected[1]===null,r.pair[0].score>r.pair[1].score)
}

const pick=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x[k]]))
const fixed={}
for(const name of 'NECPMS'){
 const {items,data,actual}=get(name)
 fixed[name]={
  members:items.map((r,i)=>({species:r.pokemon,helpSeconds:data[i].rate.helpSeconds,
   probability:data[i].rate.skillProbabilityPerEligibleHelp,
   ...pick(data[i],['carry','cap','helps','eligible','berriesInPocket','foodToBag','casts'])})),
  totals:pick(actual,['berryEnergyExpected','directSkillEnergyExpected','mealsExpected','criticalEnergyExpected',
   'energyExpected','ingredientMagnetReferenceExpected','skillActivationsExpected','individualCarryOverflowWindows'])
 }
}
const reference={fixed,baseline,ledgers,terminal:get('terminal'),healerScores:get('f4scores').map(({nights,...r})=>r),
 midweek:Object.fromEntries(['base','current','auto','switch'].map(n=>[n,checks[n].map(x=>[x.at,x.f,x.selected,x.soloLead])])),
 drifblim:models.map(x=>pick(x,['level','m','q','steady','zero','resetEachTap','unknownRange']))}
const normalized=JSON.parse(JSON.stringify(reference,(_,v)=>typeof v==='number'?Number(v.toFixed(5)):v))
fs.writeFileSync(out+'/audit-output.json',JSON.stringify(normalized,null,1)+'\n')
assert.deepEqual(normalized,require('./reference.json'))
console.log('F13-03 audit matched')
