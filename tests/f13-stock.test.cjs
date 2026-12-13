const oracle=require('./f13-oracle.cjs');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function load(file){
 const ctx={module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);
 return ctx.module.exports;
}
const values=load('f1/f1-c-skill-values-v1.js'),model=load('f4/f4-m1-lite-energy-v128.js');
const kernel=load('f4/f4-c-cooking-skills-v102.js');
const close=(x,y)=>assert(Math.abs(x-y)<=1e-12,x+' vs '+y);
test('F13 stock distribution vs independent sequential transitions',()=>{
 for(const cap of [1,2]){
  const last=new Map();
  for(const p of [0,1e-20,1e-9,.01,.05,.1,.33,.9,1-1e-12,1]){
   let previous=0;
   for(const n of [0,.01,.5,1,1.2,2,5.5,10,14.9999999999,16,100,1000]){
    const x=values.stockDistribution(n,p,cap),expected=oracle(n,p,cap);
    assert.equal(x.mass.length,cap+1);
    x.mass.forEach((v,i)=>{assert(v>=0);close(v,expected.mass[i]);});
    close(x.mass.reduce((a,b)=>a+b),1);
    close(x.mean,expected.mean);
    assert(x.mean>=0&&x.mean<=Math.min(n*p,cap)+1e-12);
    assert(x.mean>=previous-1e-12&&x.mean>=(last.get(n)??0)-1e-12);
    last.set(n,x.mean);previous=x.mean;
   }
  }
  close(values.stockDistribution(1e12,1e-13,cap).mass[0],.904837418035955);
  assert(values.stockDistribution(1,1e-25,cap).mean>0);
  close(values.stockDistribution(1e100,.3,cap).mean,cap);
 }
});
test('F13 split intervals, changed rate, unknown and invalid input',()=>{
 for(const k of [1,2]){
  const append=values.appendStock;
  let x;
  for(let i=0;i<100;i++)x=append(x,.055,.05,k);
  close(x.mean,oracle(5.5,.05,k).mean);
  const y=append(x,3,.7,k);
  oracle(5.5,.05,k,[.7,.7,.7]).mass.forEach((v,i)=>close(v,y.mass[i]));
  assert.equal(append(null,1,.1,k),null);
  for(const bad of [null,undefined,NaN,Infinity,-1,'1']){
   assert.throws(()=>values.stockDistribution(bad,.1,k));
   assert.throws(()=>values.stockDistribution(1,bad,k));
  }
 }
 assert(Math.abs(values.stockDistribution(2,1e-20,2).mass[2]/1e-40-1)<1e-12);
 assert.throws(()=>values.stockDistribution(1,1.01,2));
 assert.throws(()=>values.stockDistribution(1,.1,3));
 assert.throws(()=>values.combineStock(null,null,1));
});
test('F13 tap passes actual counts to pot, tasty, exclusive draws and support',()=>{
 const stock=values.stockDistribution(10,.1,2);
 close(stock.mean,.9152226308);
 close(values.stockDistribution(10,.1,1).mean,.6513215599);
 const pot=model.potCast(new Map([[0,1]]),7,stock,2);
 close(model.potProbability(pot,14,7,false,false),.6513215599);
 close(model.potProbability(pot,21,7,false,false),.2639010709);
 const tasty=model.expectedTastyCast(kernel.initial({potExtra:0,tastyExtra:0}),1,stock,2,values,kernel);
 close(tasty.tastyDistribution[4],.387420489);
 close(tasty.tastyDistribution[8],.2639010709);
 const actor={id:'p',carryLimit:10,skillSpecialty:'Skills',ingredientDrawPool:['a','b','c'],
  skillCode:'Ingredient Draw S',selectedMainSkillLevel:7};
 const rate={berryItemsPerHelp:1,ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:.1};
 const draw=n=>model.windowDraw(actor,rate,n,values);
 const batches=model.mergeHeldDraws([draw(4.5)],[draw(9)],['p']);
 close(batches[0].mean,.9152226308);
 const roll=room=>model.collectDraws([],batches,room);
 close(model.mealFoodChance({},{a:1},roll(36)),.387420489/3+.2639010709*5/9);
 close(model.mealFoodChance({},{a:1,b:1},roll(36)),.2639010709*2/9);
 close(model.mealFoodChance({},{a:1},roll(18)),.6513215599/3);
 close(model.mealFoodChance({},{a:1},roll(17)),0);
 close(values.teamHelpCastCount(actor,rate,100),.9152226308);
});

const actor={id:'p',carryLimit:10,skillSpecialty:'Skills',ingredientDrawPool:['a','b','c'],
 skillCode:'Ingredient Draw S',selectedMainSkillLevel:7};
const start=kernel.initial({potExtra:0,tastyExtra:0});
const taste=(x,k=2,state=start)=>model.expectedTastyCast(state,1,x,k,values,kernel);
test('I01 different-rate saturation survives all receivers',()=>{
 for(const [k,n,p,m,q] of [[1,50.75,.08,200,.2],[2,500,.06,10,.7]]){
  const x=values.appendStock(values.appendStock(undefined,n,p,k),m,q,k);
  assert(x.mean<=k);close(x.mean,k);
  assert.equal(taste(x,k).status,'STATE_READY');
  close(model.potCast(new Map([[0,1]]),7,x,k).get(k*7),1);
  const batch=model.forecastDraw({...actor,skillSpecialty:k===2?'Skills':'Berries'},x,values);
  assert.equal(model.collectDraws([],[batch],100).length,k);
 }
 for(const k of [1,2])for(const n of [1,1.75,50.75,500,1000])for(const m of [3,10,200,501])
  for(const p of [1e-16,.06,.08,.9,1])for(const q of [0,.1,.2,.7,.99]){
   const x=values.appendStock(values.appendStock(undefined,n,p,k),m,q,k);
   assert(x.mean>=0&&x.mean<=k);
   assert.equal(taste(x,k).status,'STATE_READY');
   close(x.mean,oracle(n,p,k,Array(m).fill(q)).mean);
  }
 assert.equal(taste({mass:[0,1+4e-13],mean:1+4e-13},1).status,'STATE_READY');
 assert.notEqual(taste(1+Number.EPSILON,1).status,'STATE_READY');
 assert.equal(taste(1).status,'STATE_READY');
 assert(taste(values.stockDistribution(1,1e-22,2)).tastyDistribution[4]>0);
});
test('I04 reject missing entries, invalid probabilities and inconsistent means',()=>{
 const prefix={mass:[1,0,0]};
 close(values.combineStock(prefix,prefix,2).mean,0);
 assert.equal(taste(prefix).status,'STATE_READY');
 const bad=[{mass:[1,0,0],mean:1},{mass:[1,0,0],mean:NaN},{mass:[1,0,0],mean:-1e-16},
  {mass:[0,0,1],mean:2+2e-12},{mass:[0,0,1+2e-12]},{mass:[.5,.5,2e-12]}];
 for(let i=0;i<3;i++){
  const mass=[0,0,0];mass[(i+1)%3]=1;delete mass[i];bad.push({mass});
  for(const v of [undefined,null,NaN,Infinity,-1e-15]){const copy=[...mass];copy[i]=v;bad.push({mass:copy});}
 }
 for(const x of bad){
  assert.throws(()=>values.combineStock(x,prefix,2));
  assert.notEqual(taste(x).status,'STATE_READY');
  assert.throws(()=>model.potCast(new Map([[0,1]]),7,x,2));
  assert.throws(()=>model.forecastDraw(actor,x,values));
  assert.throws(()=>model.collectDraws([],[{cap:2,stock:x,amount:1}],10));
 }
 for(let i=0;i<71;i++){
  const d=Array(71).fill(0);d[(i+1)%71]=1;delete d[i];
  const state={...start,tastyDistribution:d};
  assert(!kernel.stateOK(state));
  assert.notEqual(taste(1,2,state).status,'STATE_READY');
 }
 const d=[...start.tastyDistribution];d[0]-=5e-9;
 assert(kernel.stateOK({...start,tastyDistribution:d}));
 d[0]-=1e-8;assert(!kernel.stateOK({...start,tastyDistribution:d}));
});
test('I03 zero or unknown windows hold occupancy without taking draw slots',()=>{
 const draw=(n,p)=>model.windowDraw(actor,{berryItemsPerHelp:1,ingredientCountsPerHelp:{},
  skillProbabilityPerEligibleHelp:p},n,values);
 const join=(a,b)=>model.mergeHeldDraws(a,[b],['p']);
 const next=draw(5,.2);
 const full=join([draw(10,0)],next);
 assert.equal(full[0].stock.items,10);assert.equal(full[0].mean,0);
 assert.equal(join(join([draw(3,0)],draw(7,0)),next)[0].mean,0);
 close(join([draw(8,0)],next)[0].mean,.4);
 close(join([draw(0,0)],next)[0].mean,.93504);
 const unknown=join([draw(3,null)],next);
 assert.equal(unknown[0].stock,null);
 assert.equal(model.collectDraws([],unknown,90).length,0);
 const three=model.collectDraws([],[next,next],90);
 assert.equal(three.length,3);
 assert.deepEqual(model.collectDraws(three,full,90),three);
 assert.equal(model.mergeHeldDraws(full,[],[]).length,0);
 close(join([],next)[0].mean,.93504);
 close(join([next],draw(5,0))[0].mean,.93504);
});
