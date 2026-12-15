'use strict';
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const host={};
for(const p of ['f1/f1-c-skill-values-v1.js','f4/f4-b-game-week-v1.js','f4/f4-collection-v197.js']){
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'),host,{filename:p});
}
module.exports=host;

// Synthetic Monday receipt. Give isolated storage tests a complete ledger.
host.seedForecast=(slots,amount=0)=>{
 for(const [i,w] of slots.entries()){
  const ends=i===0||i===28?[]:w.slot==='morning'?[2.5,4.5]:w.slot==='noon'?[3,6]:w.slot==='evening'?[2,4,6]:[7.5];
  const zero=()=>({berry:0,skill:0,meal:0});
  w.energyForecast={version:1,from:w.startsAt,before:zero(),instant:zero(),
   spread:{...zero(),berry:i===1?amount:0},knots:[],curve:[],grants:[],effects:[],
   taps:ends.map((end,j)=>[end,i===1&&!j?amount:0,0,0,0])};
 }
 host.PokeCollection.seal(slots);
};
