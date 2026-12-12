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
