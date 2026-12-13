const sv=deps.skillValues
const normal=['サーナイト','エーフィ','ジュカイン','カメックス','フワライド']
const all=[...deps.snapshot.targets,...deps.legal.ADDITIONAL_FAMILIES.flat()]
save('catalog',all.map(t=>({name:t.name,en:t.upstreamName,role:t.specialty,cap:['Skills','All'].includes(t.specialty)?2:1,code:t.sourceProfile.mainSkill,rate:t.sourceProfile.skillRate,max:sv.maxLevel(t.sourceProfile.mainSkill)})))
save('hinput',{cookingBox,nights,flatStock,cookingBoost})
const cases=[
 ['S',field,undefined,false,['サーナイト','エーフィ','デンリュウ','ライチュウ','ヘルガー']],
 ['N',field,undefined,false,normal],
 ['E','ワカクサ本島EX',['psychic','grass','fighting'],true,normal],
 ['C','シアンの砂浜EX',['water','fairy','flying'],true,['サーナイト','ミカルゲ','スイクン','サンドパン','カメックス']],
 ['P',field,undefined,true,['サーナイト','ラティアス','デデンネ','ジバコイル','フシギバナ']],
 ['M',field,undefined,true,['サーナイト',mewRow(4),'トゲキッス','メタモン','フワライド']]
]
for(const [name,f,types,on,members] of cases){
 if(process.argv[2]==='simple'&&name!=='S')continue
 const items=members.map(x=>typeof x==='string'?row(x,50,6,'Hardy',['Sleep EXP Bonus','Research EXP Bonus','Dream Shard Bonus','Inventory Up S','Inventory Up M']):x)
 const setup={f,types,stock:context(items).inventoryValues,source:on?v177Event({skillTrigger:1.8}):null}
 const ctx=v177Context(items,PRE,setup)
 const event=deps.m1Lite.event(ctx,deps.master)
 const ps=deps.m1Lite.withEvent([...profiles(items,false,types).values()],event,sv).profiles
 let seed,dd
 const ref=v177Context([...soloHealers,...fillers],PRE,setup)
 deps.auto.propose(ref,{weeklyOptimization:true},{...deps,extraFoodRerank:true,independentStrategySearch:true,itemRank:{rank:(i,x)=>{seed=i;dd=x;return deps.itemRank.rank(i,x)}}})
 assert(seed)
 const input={...seed,profiles:ps,primaryHealerId:'p0',secondaryHealerId:null,independentStrategySearch:true}
 const slots=ctx.clock.windows.map(w=>({...w,team:w.source==='PREVIOUS_WEEK_SLEEP'?[]:['p1','p2','p3','p4','p0'],recipeId:w.slot==='sleep'?null:'white_stew'}))
 const adapter={...dd,search:{plan:()=>({status:'PROVISIONAL',slotCount:29,finalists:[{strategy:'cooking',slots}],weeklyEnergyCertified:false,writesSavedData:false})}}
 const actual=deps.itemRank.rank(input,adapter)
 assert.equal(actual.status,'PROVISIONAL',actual.reason)
 const env={module:{exports:{}},globalThis:{}}
 const code=fs.readFileSync(files.itemRank,'utf8').replace('let prior=[]','const trace=[];let prior=[]')
 .replace('const active=h.skillStock?.mean;', 'const active=h.skillStock?.mean;trace.push({id,active,mass:h.skillStock?.mass,incoming,factor,sameWeek});')
 .replace('const newItems=total*accepted;', 'const newItems=total*accepted;trace.push({id,n,accepted,berryItems,food:sum(itemCounts),slot:w.slot});')
 .replace('slotCount:29,slots:windows','trace,slotCount:29,slots:windows')
 vm.runInNewContext(code,env)
 const {trace,...copy}=env.module.exports.rank(input,adapter)
 assert.equal(JSON.stringify(copy),JSON.stringify(actual))
 const data=ps.map((p,i)=>{
 const rows=trace.filter(t=>t.id===p.id)
 const sum=fn=>rows.reduce((n,t)=>n+(fn(t)||0),0)
 return {id:p.id,rate:p.ratesByTeammateBonus[0],carry:p.carryLimit,cap:['Skills','All'].includes(p.skillSpecialty)?2:1,level:p.selectedMainSkillLevel,code:p.skillCode,
 helps:sum(t=>t.n),eligible:sum(t=>t.n*t.accepted),berriesInPocket:sum(t=>t.berryItems*t.accepted),foodInPocket:sum(t=>t.food*t.accepted),foodToBag:sum(t=>t.incoming*t.factor),casts:sum(t=>t.active),mass:rows.filter(t=>t.mass).map(t=>t.mass)}
 })
 close(data.reduce((s,x)=>s+x.casts,0).toFixed(3)*1,actual.skillActivationsExpected)
 save(name,{items,f,types:types||favorite,event,initialInventory:input.initialInventory,healer:deps.auto.assessHealer(ps[0],sv),solo:deps.auto.soloHealerCandidates(ps,sv),data,actual})
 console.log(name,actual.energyExpected,actual.mealsExpected,actual.directSkillEnergyExpected,actual.individualCarryOverflowWindows)
}
if(process.argv[2]==='simple')return
const box=[soloHealers[0],...normal.slice(1).map(x=>row(x,50,6))]
const config={source:v177Event({skillTrigger:1.8}),stock:context(box).inventoryValues}
const four=full(v177Context(box,PRE,config),true,{extraFoodRerank:true}).result
const five=remaining({...v177Context(box,'2026-12-07T07:30:00+09:00',config),autoSleep:true},null,undefined,true,{extraFoodRerank:true})
for(const x of [four,five]){assertProposal(x);console.log(x.selectedPrimary,x.selectedSecondary,deps.mid.energySummary(x.slots).weekly)}
save('routes',{box,config,plans:[four,five].map(p=>({primary:p.selectedPrimary,secondary:p.selectedSecondary,magnet:p.ingredientMagnetReferenceExpected,slots:p.slots,weekly:deps.mid.energySummary(p.slots).weekly}))})
const hs=[]
for(const [f,types] of [[field,undefined],['ワカクサ本島EX',['psychic','grass','fighting']]]){
 const ctx=v177Context(cookingBox,MID,{f,types,food:'salad',source:cookingBoost})
 const ps=deps.m1Lite.withEvent([...profiles(cookingBox,false,types).values()],deps.m1Lite.event(ctx,deps.master),sv).profiles
 for(const p of ps.slice(0,2)){
 const rate=p.ratesByTeammateBonus[0],heal=deps.auto.assessHealer(p,sv)
 const segments=[4.5,6,6].map(h=>sv.windowStock(p,rate,h*3600/(.45*rate.helpSeconds)))
 hs.push({f,id:p.id,rate,carry:p.carryLimit,heal,hourly:heal.expectedDaily/24,segments,fullManualDayCasts:segments[0].mean+segments[1].mean})
 }
}
save('heal',hs)
const terminal=[...profiles(box).values()].map(p=>{
 const r=p.ratesByTeammateBonus[0],qty=r.berryItemsPerHelp+Object.values(r.ingredientCountsPerHelp).reduce((s,x)=>s+x,0)
 return Math.min(p.carryLimit/qty,(6/.45+4)*3600/r.helpSeconds)*r.berryEnergyPerHelp
})
save('terminal',terminal)
console.log(terminal.reduce((s,x)=>s+x,0),hs.map(x=>[x.hourly,x.fullManualDayCasts]))
