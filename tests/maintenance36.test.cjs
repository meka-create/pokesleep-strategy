'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const snapshot=JSON.parse(read('f1/f1-b-target-source-v1.json'));
const traits=JSON.parse(read('f1/f1-b-help-traits-v1.json'));
const host={Uint8Array,TextEncoder,crypto,structuredClone};
host.window=host.self=host;
host.fetch=async url=>({ok:true,json:async()=>url.includes('traits')?traits:snapshot});
host.importScripts=(...files)=>files.forEach(f=>vm.runInNewContext(read('app/'+f),host,{filename:f}));
host.importScripts('e7-species-v59.js','e7-sprites-v59.js','e7-proposal-worker.js',
 'e7-box-individual-stats-v105.js','e7-ingredient-quantities-v79.js','e7-box-csv-v50.js',
 '../f3/f3-b-production-scenario-v1.js','../f4/f4-c-stable-box-ids-v1.js');
const {PokeF1LegalBuild:legal,PokeF1BaseRates:rates,PokeF4F1RosterAdapter:roster,PokeMaster:master,
 PokeF1SkillValues:skills,PokeF4CRealStoreV112:store,PokeF4CAutoV112:auto,PokeF5MidweekV119:mid}=host;
const deps={snapshot,traits,legal,rates,roster,master,skillValues:skills,
 recipes:host.PokeRecipes,m1Lite:host.PokeM1LiteEnergyV128};
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b);
const profile=row=>roster.inspect([row],deps).get(0);
// nitoyon/pokesleep-tool b5ef00fd, pokemon.json da9ddc01 and MainSkill.ts 353259ba
const families=[
 ['ice',32,'Skills','Energy for Everyone S','げんきオールS',6,['coffee','nuts','honey']],
 ['fire',27,'Skills','Extra Helpful S','おてつだいサポートS',7,['herb','sausage','milk']],
 ['water',31,'Berries','Charge Strength S (Random)','エナジーチャージS (ランダム)',7,['sausage','oil']]
];
const cases=[
 ['ユキハミ','Snom',872,0,1,5800,.154,.046,8],
 ['モスノウ','Frosmoth',873,1,0,3100,.176,.051,16],
 ['ガーディ','Growlithe',58,0,1,4300,.138,.05,8],
 ['ウインディ','Arcanine',59,1,0,2500,.136,.049,16],
 ['ワニノコ','Totodile',158,0,2,4500,.253,.052,11],
 ['アリゲイツ','Croconaw',159,1,1,3400,.253,.052,15]
];
const jp=k=>snapshot.dictionaries.ingredients[k];
const rows=cases.map(([pokemon],i)=>{
 const [,,,,mainSkill,skillLevel,[a,b,c]]=families[i>>1];
 return {nickname:null,pokemon,level:60,skillLevel,ing1:jp(a),ing2:jp(b),ing3:jp(c||b),mainSkill,
  nature:'てれや',mint:false,lv10:'睡眠EXPボーナス',lv25:'リサーチEXPボーナス',lv50:'ゆめのかけらボーナス',
  lv70:'おてつだいスピードS',lv80:'きのみの数S',ribbon:0,shiny:null,favorite:null};
});
for(const [i,[name,en,id,evo,left,sec,ing,proc,carry]] of cases.entries()){
 test('M36 '+en+' form, rates, all food builds, F3, detail and limits',async()=>{
  const row=rows[i],t=legal.additionalForm(name),s=t.sourceProfile;
  const [type,base,specialty,code,ja,cap,foods]=families[i>>1];
  const [a,b,c]=foods;
  const m=master.species.find(x=>x.name===name);
  assert.deepEqual([t.upstreamName,t.pokedexId,t.type,t.specialty,t.evolutionCount,t.evolutionLeft,
   s.frequency,s.ingredientRate,s.skillRate,s.carryLimit,s.mainSkill,s.mainSkillJa],
   [en,id,type,specialty,evo,left,sec,Math.round(ing*1000)/10,Math.round(proc*1000)/10,carry,code,ja]);
  assert.deepEqual([m.english,m.id,m.type,m.skillName,m.frequency,m.carryLimit],[en,id,type,ja,sec,carry]);
  for(const shiny of [false,true])assert(host.PokeSprite.spriteUrl({...row,shiny}).endsWith(
   '/pokemon/'+(shiny?'shiny/':'')+id+'.png'));
  for(const sep of [',','\t']){
   const parsed=host.E7BoxCsv.parseBox(Object.keys(row).join(sep)+'\n'+Object.values(row).join(sep));
   assert(parsed.ok,parsed.errors?.join());
   assert.deepEqual(profile(parsed.items[0]),profile(row));
  }
  const limit=carry+5*evo;
  const shown=await host.PokeE7BoxStats.calculate(row);
  assert.equal(shown.carry,String(limit));
  const fallback=await host.PokeE7BoxStats.calculate({...row,ribbon:null});
  assert.equal(fallback.carry,limit+'（種族基礎）');
  assert.equal(fallback.state,'SPECIES_BASE_ONLY');
  for(const second of [a,b])for(const third of foods){
   const counts=[1,second===a?2:c?3:2,third===a?4:c?5:3];
   const codes=[a,second,third];
   codes.forEach((k,j)=>assert.equal(host.PokeE7IngredientQuantities.get(name,jp(k),j+1),counts[j]));
   for(const level of [29,30,59,60]){
    const item={...row,level,ing2:jp(second),ing3:jp(third)};
    assert.equal(legal.auditBuild(item,snapshot).status,'SOURCE_COMPATIBLE');
    const rate=rates.evaluate(item,snapshot,traits);
    assert.equal(rate.status,'BASE_RATES_AVAILABLE');
    const p=profile(item),r=p.ratesByTeammateBonus[0];
    assert.equal(p.speciesId,id);
    assert.equal(p.skillCode,code);
    assert.equal(p.carryLimit,limit);
    near(r.helpSeconds,sec*(501-level)/500);
    near(r.ingredientProbabilityPerHelp,ing);
    near(r.skillProbabilityPerEligibleHelp,proc);
    const n=1+Number(level>=30)+Number(level>=60);
    for(const k of foods){
     const slots=codes.slice(0,n);
     const qty=slots.reduce((v,x,j)=>v+(x===k?counts[j]:0),0);
     near(r.ingredientCountsPerHelp[k]||0,qty*ing/n);
     near(r.ingredientRollsPerHelp[k]||0,slots.filter(x=>x===k).length*ing/n);
    }
    const unit=Math.max(base+level-1,Math.round(base*1.025**(level-1)));
    near(r.berryEnergyPerHelp,unit*(1-ing)*(c?1:2));
   }
  }
  const p=profile(row);
  near(skills.stockDistribution(2,proc,c?2:1).mean,c?2*proc:2*proc-proc*proc);
  const active={...row,nature:'しんちょう',lv10:'スキル確率アップM'};
  for(const mint of [true,false])near(profile({...active,mint}).skillProbabilityPerEligibleHelp,
   Math.floor(proc*1.36*(mint?1:1.2)*1e4+1e-8)/1e4);
  assert.equal(skills.maxLevel(code),cap);
  for(const patch of [{skillLevel:cap+1},{mainSkill:'スキル不明'},{ing1:jp(b)},{ing3:'とくせんエッグ'},
   {mint:true},{lv25:row.lv10},{pokemon:name+' (ヒスイ)'}])assert.equal(profile({...row,...patch}),undefined);
  const rec=host.PokeF3ProductionScenario.recommend({items:[row],camp:false,targetIngredients:{[b]:1}},deps);
  assert.deepEqual([...rec.byIngredient[b]],[0]);
  if(type==='ice'){
   const q=auto.assessHealer(p,skills);
   near(q.expectedDaily,192000/(sec*.882)*proc*18);
   assert(q.qualified);
   assert.equal(auto.assessHealer(profile({...row,skillLevel:5}),skills).qualified,id===873);
   const low=auto.assessHealer(profile({...row,skillLevel:4}),skills);
   assert(!low.legacy&&!low.primary);
   assert.equal(low.secondary,id===873);
  }
 });
}
test('M36 fixed skill values and extra production once including actor',()=>{
 const team=rows.slice(0,5).map(profile);
 for(const [i,n] of [5,7,9,11,15,18].entries())assert.equal(skills.skillValue(families[0][3],i+1).value,n);
 for(const [i,[lo,hi]] of [[200,800],[285,1138],[393,1570],[542,2166],[748,2992],[1033,4132],[1606,6424]].entries()){
  let total=0;
  for(let j=0;j<=150;j++)total+=Math.ceil((lo*150+(hi-lo)*j)/150);
  near(skills.skillValue(families[2][3],i+1).value,total/151);
  const actor={...team[2],selectedMainSkillLevel:i+1};
  const extra=skills.teamHelpYield(team,[{actor,count:1}]);
  const each=(6+i)/5;
  near(extra.berry,each*team.reduce((v,p)=>v+p.ratesByTeammateBonus[0].berryEnergyPerHelp,0));
  near(extra.food.herb,each*(.138+.136)/3);
  near(extra.food.nuts,each*(.154+.176));
 }
 const g=profile({...rows[5],pokemon:'オーダイル'});
 assert.equal(g.speciesId,160);
 assert.equal(g.carryLimit,29);
 near(g.ratesByTeammateBonus[0].helpSeconds,2800*.882);
 near(g.skillProbabilityPerEligibleHelp,.055);
});

test('M36 controlled six-member proposals, adoption and stable-ID reload',async()=>{
 const box='pokesleep-strategy-e7-box-v1',weekStart='2026-12-07',eventId='manual:'+weekStart;
 const field='ワカクサ本島',commit=snapshot.upstream.commit;
 const idDeps={identity:host.PokeF4CStableBoxIDs,crypto};
 for(const autoSleep of [true,false]){
  const items=rows;
  const raw=JSON.stringify({version:1,items}),map=new Map([[box,raw]]);
  const memory=data=>({get length(){return data.size;},key:i=>[...data.keys()][i],
   getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)});
  const storage=memory(map);
  const identity=await store.identities(storage,items,idDeps);
  assert.equal(identity.status,'IDENTITIES_READY');
  const ctx=t=>({status:'CONTEXT_READY',weekStart,eventId,clock:host.PokeF4BGameWeek.build(weekStart,t),
   fields:{field,source:null,camp:false,food:'curry'},savedBerrySetup:{types:['fire','water','ice'],exEffect:null},
   player:{bag:800,pot:57,bonuses:{[field]:50}},inventorySavedAt:t,
   inventoryValues:Object.fromEntries(Object.values(master.ingredients).map(k=>[k,0])),
   privateBoxRows:items,autoSleep,conditionRevision:'c',inventoryRevision:t});
  const pre=ctx('2026-12-06T17:00:00+09:00'),now=ctx('2026-12-09T13:35:00+09:00');
  const manualNights=Array.from({length:7},()=>[0,1,2,3,4]);
  if(!autoSleep){
   assert.equal(store.saveSleep(storage,pre,identity,manualNights).status,'SLEEP_SAVED');
   assert.deepEqual(structuredClone(store.readSleep(storage,pre,identity).teams),manualNights);
  }
  function run(context,previous){
   const options={weeklyOptimization:true,...(autoSleep?{}:{manualNights})};
   const plans=new Map([store.key('plan',weekStart,eventId),mid.key(context)].map(k=>[k,storage.getItem(k)]));
   let result;
   host.postMessage=reply=>{result=reply.result;};
   host.onmessage({data:structuredClone({id:1,generation:host.PokeCollection.generation,
    context,previous,identity,plans,options,models:{snapshot,traits}})});
   assert.equal(result.status,'PROVISIONAL',result.reason);
   const active=result.slots.slice(result.anchorIndex??1);
   const nights=active.filter(w=>w.slot==='sleep');
   assert(nights.length);
   if(!autoSleep)for(const w of nights)assert.deepEqual([...w.team],manualNights[w.day].map(i=>'p'+i));
   assert.deepEqual([...new Set(active.flatMap(w=>w.team))].sort(),['p0','p1','p2','p3','p4','p5']);
   assert(active.some(w=>w.energyForecast?.taps.some(t=>t[3]>0&&t[4]>0)));
   return result;
  }
  const first=run(now);
  assert(first.expectedRemainingEnergy>0);
  const initialStore=memory(new Map(map));
  const initial=mid.adopt(initialStore,{...now,teamModel:deps},first,identity,commit,deps.recipes,now.clock,store);
  assert.equal(initial.status,'ADOPTED',initial.reason);
  const reopened=mid.read(initialStore,now,identity,commit,deps.recipes,now.clock,store);
  assert.equal(reopened.plan.expectedRemainingEnergy,first.expectedRemainingEnergy);
  const week=run(pre);
  assert(week.candidatePairsChecked>0&&week.healerRecoveryProxyPoints>0);
  assert(week.expectedEnergy>0);
  const taken=store.adopt(storage,{...pre,teamModel:deps},week,identity,commit,deps.recipes,pre.clock,null);
  assert.equal(taken.status,'ADOPTED',taken.reason);
  const restored=await store.verifyExistingIdentities(storage,JSON.parse(storage.getItem(box)).items,idDeps);
  assert.deepEqual(restored.ids,identity.ids);
  const loaded=store.readPlan(storage,now,restored,commit,deps.recipes,now.clock);
  assert.equal(loaded.status,'STALE_ADOPTED',loaded.reason);
  assert.equal(loaded.plan.expectedEnergy,week.expectedEnergy);
  const draft=run(now,loaded);
  for(let i=0;i<=draft.anchorIndex;i++)assert.deepEqual([...draft.slots[i].team],
   Array.from(loaded.slots[i].teamIndices,j=>'p'+j));
  const saved=mid.adopt(storage,{...now,teamModel:deps},draft,restored,commit,deps.recipes,now.clock,store);
  assert.equal(saved.status,'ADOPTED',saved.reason);
  const next=mid.read(storage,now,restored,commit,deps.recipes,now.clock,store);
  assert.equal(next.status,'ADOPTED',next.reason);
  assert.equal(next.plan.expectedRemainingEnergy,draft.expectedRemainingEnergy);
  assert.equal(storage.getItem(box),raw);
 }
});

const twins=[
 {...rows[0],pokemon:'ラティアス',mainSkill:'いやしのはどう (げんきエールS)',ing1:jp('tomato'),ing2:jp('pumpkin'),ing3:jp('mushroom')},
 {...rows[0],pokemon:'ラティオス',mainSkill:'りゅうせいぐん (きのみバースト)',ing1:jp('tomato'),ing2:jp('egg'),ing3:jp('milk')}
];
test('M36-C Latias and Latios data, release boundaries and unsupported labels',async()=>{
 const additional=legal.ADDITIONAL_FAMILIES.flat();
 assert.deepEqual(Array.from(additional.slice(0,9),x=>x.upstreamName),[
  'Vulpix (Alola)','Ninetales (Alola)','Snom','Frosmoth','Growlithe','Arcanine','Totodile','Croconaw','Latios']);
 assert.equal(new Set([...snapshot.targets,...additional.slice(0,9)].map(x=>x.name)).size,75);
 assert.equal(new Set([...snapshot.targets,...additional].map(x=>x.name)).size,258);
 for(const [i,x] of twins.entries()){
  const p=profile(x),m=master.species.find(t=>t.name===x.pokemon);
  assert(p&&p.specialTeamMember&&p.speciesId===380+i&&!p.healerRole);
  assert.equal(m.id,p.speciesId);assert.equal(m.skillName,x.mainSkill);
  assert.equal(skills.maxLevel(p.skillCode),6);
  for(const shiny of [true,false])assert(host.PokeSprite.spriteUrl({...x,shiny}).endsWith(
   '/pokemon/'+(shiny?'shiny/':'')+p.speciesId+'.png'));
  for(const sep of [',','\t']){
   const parsed=host.E7BoxCsv.parseBox(Object.keys(x).join(sep)+'\n'+Object.values(x).join(sep));
   assert(parsed.ok);assert.deepEqual(profile(parsed.items[0]),p);
  }
  for(const bad of [{skillLevel:0},{skillLevel:7},{mainSkill:twins[1-i].mainSkill},{ing1:jp('milk')}])
   assert(!profile({...x,...bad}));
  assert.equal((await host.PokeE7BoxStats.calculate(x)).carry,'19');
  assert.equal((await host.PokeE7BoxStats.calculate({...x,ribbon:null})).carry,'19（種族基礎）');
  const a=i?'egg':'pumpkin',b=i?'milk':'mushroom';
  for(const second of ['tomato',a])for(const third of ['tomato',a,b]){
   const choices=['tomato',second,third],q=[1,second==='tomato'?2:i?2:1,third==='tomato'?4:i?third===a?3:4:2];
   choices.forEach((k,j)=>assert.equal(host.PokeE7IngredientQuantities.get(x.pokemon,jp(k),j+1),q[j]));
   for(const level of [29,30,59,60]){
    const u=profile({...x,level,ing2:jp(second),ing3:jp(third)}),r=u.ratesByTeammateBonus[0];
    const n=1+(level>=30)+(level>=60);
    near(r.helpSeconds,2800*(501-level)/500);near(r.skillProbabilityPerEligibleHelp,i?.03:.049);
    for(const k of ['tomato',a,b])near(r.ingredientCountsPerHelp[k]||0,
     choices.slice(0,n).reduce((s,v,j)=>s+(v===k?q[j]:0),0)*(i?.198:.114)/n);
   }
  }
  const rec=host.PokeF3ProductionScenario.recommend({items:[x],camp:false,targetIngredients:{[b]:1}},deps);
  assert.deepEqual([...rec.byIngredient[b]],[0]);
 }
 const trained={...twins[1],nature:'しんちょう',lv10:'スキル確率アップM',lv50:'スキル確率アップS',lv70:'最大所持数アップS'};
 for(const [level,rate,limit] of [[48,.0489,19],[50,.0554,19],[70,.0554,25]]){
  const p=profile({...trained,level});near(p.skillProbabilityPerEligibleHelp,rate);assert.equal(p.carryLimit,limit);
 }
 const other=await host.PokeE7BoxStats.calculate({pokemon:'未登録種'});
 assert.deepEqual([other.state,other.helpTime,other.carry],['OUT_OF_SCOPE','計算未対応','計算未対応']);
});
test('M36-C Draco Meteor all 54 contexts, each ally price, no duplicated bonuses',()=>{
 const expected=[
  [12,14,18,18,20,16,20,20,22],[21,24,29,30,33,28,33,34,37],
  [29,29,35,37,41,35,41,43,47],[38,39,42,45,49,47,50,53,57],
  [43,44,48,49,53,53,57,58,62],[48,50,55,55,58,60,65,65,68]
 ];
 const each=['11122','11122','12233','12344','23455','34455'];
 const actor=profile(twins[1]);
 for(let l=1;l<=6;l++)for(let d=1;d<=5;d++)for(let paired=0;paired<=Number(d>=2);paired++){
  const own={...actor,selectedMainSkillLevel:l,berryEnergyPerItem:35};
  const team=[own,...Array.from({length:4},(_,i)=>({id:'a'+i,speciesId:i===0&&paired?380:100+i,
   pokemonType:i<d-1?'dragon':'water',berryEnergyPerItem:i<d-1?35:28}))];
  const count=expected[l-1][d-1+4*paired],n=Number(each[l-1][d-1]),units=(d-1)*35+(5-d)*28;
  assert.equal(skills.berryBurstEnergy(own,units,team.reverse()),count*35+n*units);
  assert.equal(skills.berryBurstEnergy(own,units+9,team),count*35+n*(units+9));
 }
 const team=[actor,{speciesId:380,pokemonType:'dragon'},{},{},{}];
 for(const [unit,other,energy] of [[39,31,2868],[78,31,5364],[94,31,6388]])
  assert.equal(skills.berryBurstEnergy({...actor,berryEnergyPerItem:unit},unit+3*other,team),energy);
 team[1]={speciesId:149,pokemonType:'dragon'};team[2]={...team[1]};
 assert.equal(skills.berryBurstEnergy({...actor,berryEnergyPerItem:35},126,team),2254);
 near(skills.stockDistribution(2,.03,2).mean*2576,154.56);
});
test('M36-C Heal Pulse each level, paired production and special legality',()=>{
 const [a,b]=twins.map((x,i)=>({...profile(x),id:'t'+i}));
 const others=[80,100,120,140].map((berryEnergyPerHelp,i)=>({id:'a'+i,
  ratesByTeammateBonus:[{berryEnergyPerHelp,berryItemsPerHelp:1,ingredientCountsPerHelp:{egg:(i+1)/10}}]}));
 const pair=[a,{...b,ratesByTeammateBonus:others[0].ratesByTeammateBonus},...others.slice(1)];
 for(let l=1;l<=6;l++){
  const actor={...a,selectedMainSkillLevel:l};
  assert.equal(skills.skillValue(a.skillCode,l).value,[6,8,10,13,17,22][l-1]);
  for(const [team,h] of [[[actor,...others],[1,2,2,3,4,4][l-1]],[[actor,...pair.slice(1)],[2,3,4,5,6,7][l-1]]]){
   const extra=skills.teamHelpYield(team,[{actor,count:1}]);
   near(extra.berry,220*h);near(extra.food.egg,h/2);
  }
 }
 for(const x of [a,b])assert(!skills.legalSpecialTeam([x,{...x,id:'dup'}]));
 for(const speciesId of [151,243,244,245,491]){
  const p={specialTeamMember:true,speciesId};
  assert(!skills.legalSpecialTeam([b,p]));assert(!skills.legalSpecialTeam([a,b,p]));
 }
 assert(skills.legalSpecialTeam(pair)&&skills.legalSpecialTeam(pair.reverse()));
});
test('M36-C bounded links keep singles and replace at most two free seats',()=>{
 const members=[...twins,...twins,...twins,...rows].map((x,i)=>({...profile(x),id:'p'+i}));
 const links=skills.linkPairs(members);
 assert.equal(links.length,2);
 assert(!links.flat().some(id=>['p4','p5'].includes(id)));
 assert.equal(skills.linkPairs(members.filter(p=>p.speciesId!==380)).length,0);
 const made=skills.linkTeams(['a','b','c','s','h'],3,links,()=>true,t=>Number(t.includes('c')));
 assert.equal(made.length,2);assert(made.every(t=>t.slice(2).join()==='c,s,h'));
 const saved=skills.linkTeams(['p0','b','c','s','h'],3,[['p0','p1']],()=>true,()=>1);
 assert.equal(saved[0].join(),'p0,p1,c,s,h');
});

test('M36-C collection before transfer, sole stock, overflow and meal ledger',()=>{
 const model=host.PokeCollection;
 const members=[...twins,...rows.slice(2,6)].map((x,i)=>({...profile(x),id:'s'+i}));
 for(const [i,p] of members.entries()){
  p.berryEnergyPerItem=i<2?35:28;
  p.carryLimit=99;
  p.ratesByTeammateBonus=[{helpSeconds:8000,berryItemsPerHelp:1,berryCountPerBerryHelp:1,
   berryEnergyPerHelp:60+i*20,ingredientCountsPerHelp:{egg:i/10},
   skillProbabilityPerEligibleHelp:i<2?1:0}];
 }
 const indices=[0,1,2,3,4],byId=new Map(members.map(p=>[p.id,p]));
 const run=(ids,capacity,from=5)=>{
  const log=model.ledger();
  const step=model.engine(byId,skills,deps.m1Lite,null,capacity,{},0,null);
  const result=step(ids.map(i=>'s'+i),{slot:'evening',hours:6,day:6},from,{}, {},{},new Map(),[],{},log);
  model.balance(log,{},result.stock,result.held);
  return {result,log};
 };
 const {result,log}=run(indices,100);
 near(result.skillEnergy,2576);near(result.berry,500+1540);
 near(log.extra.egg,3.5);near(result.stock.egg,4.5);
 near(log.casts,2);
 for(const room of [0,1]){
  const z=run(indices,1+room);
  near(z.result.stock.egg,1+room);near(z.log.overflow,3.5-room);
 }
 near(run(indices,100,4).result.skillEnergy,5152);
 near(run([5,1,2,3,4],100).result.skillEnergy,2016);
 near(run([0,5,2,3,4],100).result.skillEnergy,0);
 near(result.skillEnergy,2576);
 assert.equal(model.pieces({slot:'sleep',hours:7.5,source:'FINAL_NIGHT_TRUNCATED'}).length,0);
});
test('M36-C paired five survive F4, F5 active continuity, manual conflicts and bound adoption',async()=>{
 const items=[...rows.slice(0,4),...twins,{...twins[1],level:48}];
 const field='ワカクサ本島',weekStart='2026-12-07',eventId='manual:'+weekStart;
 const raw=JSON.stringify({version:1,items}),box='pokesleep-strategy-e7-box-v1',map=new Map([[box,raw]]);
 const storage={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,
  setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const identity=await store.identities(storage,items,{identity:host.PokeF4CStableBoxIDs,crypto});
 const context=t=>({status:'CONTEXT_READY',weekStart,eventId,clock:host.PokeF4BGameWeek.build(weekStart,t),
  fields:{field,source:null,camp:false,food:'curry'},savedBerrySetup:{types:['ice','fire','dragon'],exEffect:null},
  player:{bag:800,pot:57,bonuses:{[field]:50}},inventorySavedAt:t,inventoryValues:Object.fromEntries(
   Object.values(master.ingredients).map(k=>[k,0])),privateBoxRows:items,autoSleep:true,
   conditionRevision:'c',inventoryRevision:t});
 const pre=context('2026-12-06T17:00:00+09:00'),now=context('2026-12-09T13:35:00+09:00');
 const run=(context,previous,options={weeklyOptimization:true})=>{
  let got;
  const plans=new Map([store.key('plan',weekStart,eventId),mid.key(context)].map(k=>[k,storage.getItem(k)]));
  host.postMessage=r=>got=r.result;
  host.onmessage({data:structuredClone({id:1,generation:host.PokeCollection.generation,
   context,previous,identity,plans,options,models:{snapshot,traits}})});
  return got;
 };
 const preManual={...pre,autoSleep:false};
 const manual=team=>({weeklyOptimization:true,manualNights:Array.from({length:7},()=>team)});
 assert.equal(run(preManual,null,manual([0,1,2,5,6])).reason,'SPECIAL_TEAM_LIMIT');
 const active=run(preManual,null,manual([0,1,2,4,5]));
 assert.equal(active.status,'PROVISIONAL',active.reason);
 const week=run(pre);
 assert.equal(week.status,'PROVISIONAL',week.reason);
 assert.equal(week.slots.length,29);
 const paired=w=>w.team.includes('p4')&&w.team.includes('p5');
 assert(week.slots.some(w=>paired(w)&&w.slot!=='sleep'));
 assert(week.slots.some(w=>paired(w)&&w.slot==='sleep'));
 for(const w of week.slots.slice(1))assert(!(w.team.includes('p5')&&w.team.includes('p6')));
 const issue=ids=>store.adoptionTeamIssue({...pre,teamModel:deps},identity,
  [{teamIds:ids.map(i=>identity.ids[i])}],0,storage);
 assert.equal(issue([0,1,2,4,5]),null);
 assert.equal(issue([0,1,2,5,6]),'ADOPTION_SPECIAL_TEAM_LIMIT');
 assert(issue([0,1,2,5,5]));
 const commit=snapshot.upstream.commit;
 const first=run(now);
 const saved=store.adopt(storage,{...pre,teamModel:deps},week,identity,commit,deps.recipes,pre.clock,null);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 const old=store.readPlan(storage,now,identity,commit,deps.recipes,now.clock);
 for(const prior of [null,old]){
  const partial=prior?run(now,prior):first;
  assert.equal(partial.status,'PROVISIONAL',partial.reason);
  const at=partial.anchorIndex;
  assert.equal(partial.slots[at].energyForecast.taps.length,2);
  if(prior){
   assert.deepEqual([...partial.slots[at].team],Array.from(old.slots[at].teamIndices,i=>'p'+i));
   const adopted=mid.adopt(storage,{...now,teamModel:deps},partial,identity,commit,deps.recipes,now.clock,store);
   assert.equal(adopted.status,'ADOPTED',adopted.reason);
   assert.equal(mid.read(storage,now,identity,commit,deps.recipes,now.clock,store).status,'ADOPTED');
  }
 }
 assert.equal(storage.getItem(box),raw);
});



test('M36-C night rescue with only three ordinary members and no forced pair',()=>{
 const ps=[...twins,...twins,...rows.slice(2,5)].map((x,i)=>({...profile(x),id:'p'+i}));
 const pick=members=>Array.from(auto.selectNight(members,skills));
 const rescued=pick(ps);
 assert.equal(rescued.length,5);
 assert.equal(rescued.filter(i=>i<4).length,2);
 assert(skills.legalSpecialTeam(rescued.map(i=>ps[i])));
 const ordinary=Array.from({length:5},(_,i)=>({...ps[4],id:'p'+(4+i),
  ratesByTeammateBonus:ps[4].ratesByTeammateBonus.map(r=>({...r,berryEnergyPerHelp:10000}))}));
 const weak=ps.slice(0,2).map(p=>({...p,ratesByTeammateBonus:p.ratesByTeammateBonus.map(
  r=>({...r,skillProbabilityPerEligibleHelp:0}))}));
 assert(pick([...ordinary,...weak]).every(i=>i>=4));
 assert.deepEqual(pick(ordinary),pick([...ordinary,...weak]));
});
