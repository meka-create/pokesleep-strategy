'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {host,root,models,master,legal,member,standard,week,box,ctx,proposal,model,schedule,ids,endTap,first,near,equal}=require('./strategy-host.cjs');
const E=root.PokeEnergyState,V=root.PokeF1SkillValues,C=root.PokeCollection,M=root.PokeM1LiteEnergyV128,K=root.PokeF4CCookingSkillState;
const J=JSON.stringify,clock=ctx([]).clock;
const crypto=require('node:crypto'),P=JSON.parse;
const v=V,engine=E,report={};
const fixture=(n=11)=>{const x=ctx(standard(n));delete x.openingPotExtra;delete x.openingTastyExtra;return x};
const nights=Array.from({length:7},()=>[8,9,4,5,0]);
function worker(h,c,on=true,opts={}){
 const request=structuredClone({generation:h.PokeF4CAutoV112.generation,context:c,options:{weeklyOptimization:true,...(on?{individualWeek:true}:{}),...opts},models,id:37});
 let result;h.postMessage=x=>{assert.equal(x.id,37);result=structuredClone(x.result)};
 const then=performance.now();h.onmessage({data:request});
 return {result,ms:performance.now()-then};
}
const deps={...models,roster:root.PokeF4F1RosterAdapter,rates:root.PokeF1BaseRates,legal,master,
 skillValues:v,baseCore:root.PokeF4ChronologicalCore,m1Lite:root.PokeM1LiteEnergyV128,
 cookingSkills:root.PokeF4CCookingSkillState,identity:root.PokeF4CStableBoxIDs,crypto:crypto.webcrypto};
const hash=x=>crypto.createHash('sha256').update(J(x)).digest('hex');
const signature=p=>hash([p.selectedPrimary,p.selectedSecondary,p.slots,p.expectedEnergy,p.individualWeek?.energy,p.individualWeek?.selected,p.individualWeek?.rows]);
const D={...deps,weekClock:root.PokeF4BGameWeek,recipes:root.PokeRecipes};
const store=root.PokeF4CRealStoreV112;
async function adoptionCheck(p,c){
 const box='pokesleep-strategy-e7-box-v1',map=new Map([[box,J({version:1,items:c.privateBoxRows})]]);
 const memory={getItem:k=>map.get(k)??null,setItem:(k,x)=>map.set(k,x),removeItem:k=>map.delete(k),key:i=>[...map.keys()][i],get length(){return map.size}};
 const refs=await store.identities(memory,c.privateBoxRows,D);assert.equal(refs.status,'IDENTITIES_READY');
 const made=store.createRecord(c,p,refs);assert.equal(made.status,'PLAN_READY',made.reason);
 const reason=store.planSourcesReason(made.plan,c.clock,D.recipes);
 assert(!reason,reason);
 const issue=store.adoptionTeamIssue({...c,teamModel:D},refs,made.plan.slots,1,memory,false,made.plan);
 assert(!issue,issue);
 return {shape:made.status,slots:made.plan.slots.length,roleIssue:issue,sourceIssue:reason};
}
module.exports={root,models,legal,master,member,week,clock,worker,fixture,nights,engine,v,hash,signature,deps,D,adoptionCheck,near};
