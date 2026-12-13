const seen=[]
const env4={module:{exports:{}},globalThis:{capture:(one,two)=>seen.push([one,two].map(x=>({pair:x.pair,score:x.score,energy:x.result.energyExpected,magnet:x.result.ingredientMagnetReferenceExpected,berry:x.result.berryEnergyExpected,meal:x.result.mealsExpected,skill:x.result.directSkillEnergyExpected}))) }}
vm.runInNewContext(fs.readFileSync(files.auto,'utf8').replace('const {strategyComparison}=win;', 'globalThis.capture(one,two);const {strategyComparison}=win;'),env4)
const output=[]
for(const autoSleep of [false,true])for(const [f,types] of [[field,undefined],['ワカクサ本島EX',['psychic','grass','fighting']]]){
 const start={...v177Context(cookingBox,PRE,{f,types,food:'salad',source:cookingBoost}),autoSleep}
 const p=env4.module.exports.propose(start,{weeklyOptimization:true,manualNights:nights},{...deps,extraFoodRerank:true,independentStrategySearch:true})
 assertProposal(p)
 const pair=seen.pop()
 for(const x of pair)assert(Math.abs(x.score-x.energy-x.magnet)<.002)
 console.log(f,autoSleep,p.selectedSecondary,pair.map(x=>x.score))
 output.push({f,autoSleep,pair,selected:[p.selectedPrimary,p.selectedSecondary],nights:p.slots.filter(w=>w.slot==='sleep').map(w=>w.team)})
}
save('f4scores',output)
