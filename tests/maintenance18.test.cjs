const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const oracle=require('./f13-oracle.cjs');
function load(file){
 const ctx={module:{exports:{}},TextEncoder,crypto:require('node:crypto').webcrypto};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);
 return ctx.module.exports;
}
const skills=load('f1/f1-c-skill-values-v1.js');
const mid=load('f5/f5-midweek-v119.js');
const store=load('f4/f4-c-real-storage-v112.js');
const close=(x,y)=>assert(Math.abs(x-y)<1e-12,x+' vs '+y);
test('18-C: 900 mixed intervals retain old stock, respect available room and preserve F13',()=>{
 let count=0;
 for(const x of [0,.3,1.2,4,6.9])for(const y of [0,.3,1.5,5,7.99])
 for(const p of [.1,.4,1])for(const q of [.1,.4,1])for(const c of [1,2])for(const d of [1,2]){
  const prior=skills.appendStock(undefined,x,p,c);
  const {mass,stock}=mid.mixedStock(prior,y,q,d,skills);
  const totals=[0,0,0],before=oracle(x,p,c).mass;
  let sum=0;
  for(let i=0;i<=c;i++){
   close(mass[i].reduce((a,b)=>a+b,0),before[i]);
   for(let j=0;j<=d;j++){
    const prob=mass[i][j];
    if(j>Math.max(0,d-i))assert.equal(prob,0);
    if(prob)totals[i+j]+=prob;
    sum+=prob*j;
   }
  }
  close(sum,stock.mean);
  if(c===d)skills.appendStock(prior,y,q,d).mass.forEach((v,i)=>close(v,totals[i]));
  count++;
 }
 assert.equal(count,900);
 const left=skills.appendStock(undefined,2,.5,2);
 for(const [cap,energy] of [[1,121.875],[2,168.75]]){
  const {stock}=mid.mixedStock(left,2,.25,cap,skills);
  close(left.mean*100+stock.mean*200,energy);
 }
});
test('18-C: snapshot binds owner, generation, source, revision and team positions',async()=>{
 const ids=Array.from({length:5},(_,i)=>'f4c_'+String(i).repeat(32));
 const teams=Array.from({length:29},()=>ids);
 const plan={revision:'r',weekStart:'2026-11-16',eventId:'test',sourceCommit:'a'.repeat(40),
  slots:teams.map(teamIds=>({teamIds}))};
 const rows=teams.map((team,i)=>team.map(id=>store.pack(id,{pokemon:'test',level:i>2?55:50,skillLevel:3})));
 const snap=await store.snapshot(plan,teams,rows,'salt');
 assert.equal(snap.entries.length,10);
 const restored=await store.decodeSnapshot(plan,snap,'salt');
 assert.equal(store.unpack(restored[2][0]).level,50);
 assert.equal(store.unpack(restored[3][0]).level,55);
 for(const field of ['weekStart','eventId','revision','sourceCommit','rootPlanRevision'])
  await assert.rejects(store.decodeSnapshot({...plan,[field]:'foreign'},snap,'salt'));
 await assert.rejects(store.decodeSnapshot(plan,snap,'other'));
 snap.refs[2][0]=snap.refs[3][0];
 await assert.rejects(store.decodeSnapshot(plan,snap,'salt'));
});
test('18-A/C: mobile edit, rejected write, legacy migration, deletion and repeated adoption',
 {timeout:150000},()=>require('node:child_process').execFileSync('python3',[path.join(__dirname,'maintenance18.py')],{timeout:140000}));
