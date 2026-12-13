// Independent per-help Markov transitions. The last trial occurs with
// probability equal to the fractional part of the exposure.
function oracle(n,p,cap=2,more=[]){
 const mass=Array(cap+1).fill(0);
 mass[0]=1;
 function step(prob){
  for(let i=cap;i>0;i--)mass[i]=mass[i]*(i===cap?1:1-prob)+mass[i-1]*prob;
  mass[0]*=1-prob;
 }
 for(let i=0;i<Math.floor(n);i++)step(p);
 step((n%1)*p);
 more.forEach(step);
 return {mass,mean:mass.reduce((sum,v,i)=>sum+v*i,0)};
}
module.exports=oracle;
