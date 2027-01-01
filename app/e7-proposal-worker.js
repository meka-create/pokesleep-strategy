/* One isolated proposal per worker. No persistence, migration or adoption. */
'use strict';
importScripts(
 '../f1/f1-b-legal-build-v2.js','../f1/f1-b-base-rates-v1.js','../f1/f1-c-skill-values-v1.js',
 'e7-master-v122.js','e7-recipes-v122.js',
 '../f4/f4-chronological-core-v1.js','../f4/f4-f1b-roster-adapter-v1.js',
 '../f4/f4-b-game-week-v1.js','../f4/f4-collection-v197.js','../f4/f4-b-e7-readonly-v1.js',
 '../f4/f4-c-healer-policy-v100.js','../f4/f4-c-diverse-candidates-v125.js',
 '../f4/f4-c-healer-search-v100.js','../f4/f4-c-cooking-skills-v102.js',
 '../f4/f4-m1-lite-energy-v128.js','../f4/f4-c-item-aware-rank-v101.js',
 '../f4/f4-c-auto-v112.js','../f4/f4-c-real-storage-v112.js','../f5/f5-midweek-v119.js'
);
self.onmessageerror=()=>{throw Error('Unreadable proposal input');};
self.onmessage=({data})=>{
 const {id,context,options,models,previous,identity,plans}=data;
 const generation='v219/2';
 const reject=()=>self.postMessage({id,generation,result:{status:'BLOCKED',reason:'RELEASE_MISMATCH'}});
 if(data.generation!==generation||![self.PokeCollection,self.PokeF4CRealStoreV112,
  self.PokeF4CAutoV112,self.PokeF5MidweekV119,self.PokeM1LiteEnergyV128]
  .every(api=>api?.generation===generation))return reject();
 const deps={...models,
 weekClock:self.PokeF4BGameWeek,bridge:self.PokeF4BE7ReadOnly,
 roster:self.PokeF4F1RosterAdapter,legal:self.PokeF1LegalBuild,
 rates:self.PokeF1BaseRates,baseCore:self.PokeF4ChronologicalCore,
 healerSearch:self.PokeF4CHealerSearch,healerPolicy:self.PokeF4CHealerPolicy,
 itemRank:self.PokeF4CItemAwareRank,skillValues:self.PokeF1SkillValues,
 cookingSkills:self.PokeF4CCookingSkillState,m1Lite:self.PokeM1LiteEnergyV128,
 diversity:self.PokeF4CStrategyDiversityV125,independentStrategySearch:true,extraFoodRerank:true,
 master:self.PokeMaster,recipes:self.PokeRecipes};
 if(options?.individualWeek===true&&!self.PokeWeekComparison)
  importScripts('../f4/f4-energy-state.js','../f4/f4-week-comparison.js','../f4/f4-energy-anchor.js');
 const auto=self.PokeF4CAutoV112;
 const result=context.clock.phase==='BEFORE'?auto.propose(context,options,deps):
  self.PokeF5MidweekV119.reference(context,previous,identity,{
   ...deps,...options,auto,base:deps.baseCore,policy:deps.healerPolicy,
   store:self.PokeF4CRealStoreV112,initial:!previous,
   storage:{getItem:key=>{
    if(!plans.has(key))throw Error('Unexpected plan key');
    return plans.get(key);
   }}
  });
 if(result.status==='PROVISIONAL'&&result.generation!==generation)return reject();
 const selected=options?.individualWeek===true?self.PokeEnergyAnchor.finish(result,context,deps.master.ingredients):result;
 self.postMessage({id,generation,result:selected});
};
