'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const snapshot=JSON.parse(read('f1/f1-b-target-source-v1.json'));
const traits=JSON.parse(read('f1/f1-b-help-traits-v1.json'));
function boot(){
 const h={Uint8Array,TextEncoder,crypto,structuredClone};
 h.window=h.self=h;
 h.fetch=async url=>({ok:true,json:async()=>url.includes('traits')?traits:snapshot});
 h.importScripts=(...files)=>files.forEach(f=>vm.runInNewContext(read('app/'+f),h,{filename:f}));
 h.importScripts('e7-species-v59.js','e7-sprites-v59.js','e7-proposal-worker.js',
  'e7-box-individual-stats-v105.js','e7-ingredient-quantities-v79.js','e7-box-csv-v50.js',
  '../f3/f3-b-production-scenario-v1.js','../f4/f4-c-stable-box-ids-v1.js');
 return h;
}
const host=boot();
const {PokeF1LegalBuild:legal,PokeF1BaseRates:rates,PokeF4F1RosterAdapter:roster,
 PokeMaster:master,PokeF1SkillValues:skills}=host;
const deps={snapshot,traits,legal,rates,roster,master,skillValues:skills,recipes:host.PokeRecipes,
 m1Lite:host.PokeM1LiteEnergyV128};
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b);
const profile=item=>roster.inspect([item],deps).get(0);
const jp=k=>snapshot.dictionaries.ingredients[k];
function row(t,level=60){
 const p=t.sourceProfile,first=jp(p.ing1.name);
 return {nickname:null,pokemon:t.name,level,skillLevel:skills.maxLevel(p.mainSkill),
  ing1:first,ing2:first,ing3:first,mainSkill:p.mainSkillJa,nature:'てれや',mint:false,
  lv10:'睡眠EXPボーナス',lv25:'リサーチEXPボーナス',lv50:'ゆめのかけらボーナス',
  lv70:'おてつだいスピードS',lv80:'きのみの数S',ribbon:0,shiny:null,favorite:null};
}

function context(items,time='2026-12-06T17:00:00+09:00',bonus=50){
 const weekStart='2026-12-07',field='ワカクサ本島';
 return {status:'CONTEXT_READY',weekStart,eventId:'manual:'+weekStart,
  clock:host.PokeF4BGameWeek.build(weekStart,time),fields:{field,source:null,camp:false,food:'curry'},
  savedBerrySetup:{types:['fire','water','ice'],exEffect:null},
  player:{bag:800,pot:57,bonuses:{[field]:bonus}},inventorySavedAt:time,
  inventoryValues:Object.fromEntries(Object.values(master.ingredients).map(k=>[k,0])),
  privateBoxRows:items,autoSleep:true,conditionRevision:'c',inventoryRevision:time};
}
function worker(h,ctx,identity,previous,plans=new Map()){
 let result;
 h.postMessage=reply=>{result=reply.result;};
 h.onmessage({data:structuredClone({id:1,generation:h.PokeCollection.generation,
  context:ctx,previous,identity,plans,options:{weeklyOptimization:true,...(ctx.autoSleep?{}:{manualNights:ctx.manualNights})},models:{snapshot,traits}})});
 return result;
}
const form=name=>legal.additionalForm(name)||snapshot.targets.find(t=>t.name===name);
const auto=host.PokeF4CAutoV112,m=deps.m1Lite,policy=host.PokeF4CHealerPolicy;
function trained(name,sl,level=60){
 const base=row(form(name),level);
 const high=level>=60?{lv10:'おてつだいスピードM',lv25:'スキル確率アップM',lv50:'スキル確率アップS'}:{};
 return {...base,...high,skillLevel:sl??base.skillLevel,...(name.includes('ハイ')?{nature:'がんばりや'}:{})};
}

// M39-C1. Independent inputs from MainSkill.ts and pokemon.json @ b5ef00fd.
const forms=legal.ADDITIONAL_FAMILIES.slice(97,111).flat();
const ids=[58,59,197,198,303,311,312,430,447,448,488,777,849,849];
const art=[10229,10230,197,198,303,311,312,430,447,448,488,777,849,10184];
const caps=[7,7,6,7,7,7,7,7,7,8,6,6,7,7];
test('M39 immutable 14 additions, identity, CSV/TSV, F1 and F3',async()=>{
 assert.deepEqual(Array.from(forms,t=>t.pokedexId),ids);
 for(const [i,t] of forms.entries()){
  const x=trained(t.name),p=profile(x),k=t.sourceProfile.mainSkill;
  assert.equal(skills.maxLevel(k),caps[i]);
  assert.equal(rates.skillMax(k),caps[i]);
  assert.equal(p.skillCode,k);
  assert.equal(p.speciesId,ids[i]);
  assert.equal(!!p.specialTeamMember,i===10);
  assert.equal(host.PokeCollection.screen(skills,p,p.ratesByTeammateBonus[0],'morning').parts[0].cap,i===4?1:2);
  assert.equal((await host.PokeE7BoxStats.calculate(x)).state,'F1_VERIFIED_FORMULA');
  for(const sep of [',','\t']){
   const parsed=host.E7BoxCsv.parseBox(Object.keys(x).join(sep)+'\n'+Object.values(x).join(sep));
   assert(parsed.ok,t.name);
   assert.deepEqual(profile(parsed.items[0]),p);
  }
  for(const shiny of [false,true]){
   const icon=host.PokeSprite.spriteUrl({...x,shiny});
   assert(icon.endsWith('/pokemon/'+(shiny?'shiny/':'')+art[i]+'.png'));
  }
  const food=t.sourceProfile.ing1.name;
  assert.equal(host.PokeF3ProductionScenario.recommend({items:[x],camp:false,targetIngredients:{[food]:1}},deps).byIngredient[food][0],0);
  assert(!profile({...x,skillLevel:caps[i]+1}));
  assert(!profile({...x,mainSkill:'未登録'}));
  assert(!profile({...x,ing1:jp(t.sourceProfile.ing2.name)}));
  assert.equal(legal.speciesName(x.pokemon.replace(' (','（').replace(')','）')),t.name);
  const m=master.species.find(o=>o.name===x.pokemon);
  const list=[1,2,3].map(n=>m.ings.filter(x=>x&&x['c'+n]>0));
  for(const a of list[0])for(const b of list[1])for(const c of list[2]){
   const v=profile({...row(t),ing1:jp(a.name),ing2:jp(b.name),ing3:jp(c.name)});
   assert.equal(v.carryLimit,m.carryLimit+Math.max(0,m.evolutionCount)*5);
   const r=v.ratesByTeammateBonus[0];
   near(r.helpSeconds,m.frequency*.882);
   near(r.skillProbabilityPerEligibleHelp,m.skillRate/100);
   for(const key of new Set([a.name,b.name,c.name]))near(r.ingredientCountsPerHelp[key],
    [a,b,c].reduce((sum,f,i)=>sum+(f.name===key?f['c'+(i+1)]:0),0)*m.ingRate/300);
  }
 }
 assert.match(host.PokeSprite.icon(trained('リオル (ホリデー)')),/data-costume="hat"/);
 assert.doesNotMatch(host.PokeSprite.icon(trained('リオル')),/data-costume="hat"/);
});
test('M39 25 original natures, explicit Toxtricity catches and non-neutral mint',()=>{
 const natures=snapshot.dictionaries.natures;
 const low='Bashful Serious Relaxed Bold Timid Lonely Gentle Calm Careful Mild Quiet Modest'.split(' ');
 assert.equal(Object.keys(natures).length,25);
 for(const [en,nature] of Object.entries(natures)){
  const isLow=low.includes(en);
  assert.equal(legal.evolutionVariant(nature,natures),isLow?'Low Key':'Amped');
  for(const i of [12,13])for(const mint of [false,true]){
   const x={...row(forms[i]),nature,mint};
   assert.equal(!!legal.auditBuild(x,snapshot).evolutionMismatch,isLow!==(i===13));
   if(!mint||!['Hardy','Docile','Serious','Bashful','Quirky'].includes(en))
    assert.equal(profile(x).skillCode,forms[i].sourceProfile.mainSkill);
  }
 }
});
const members=names=>names.map((n,i)=>({...profile(trained(n)),id:'p'+i,berryEnergyPerItem:100+i*10}));
test('M39 Lunar Blessing, 30 cells, four distinct prices, absent actor and special teams',()=>{
 const party=members(['クレセリア','サーナイト','エーフィ','ムウマ','バリヤード']);
 const table=['5/1 7/1 9/1 12/1 14/2','9/1 12/1 15/1 16/2 19/3','13/1 17/1 18/2 20/3 24/4',
  '17/1 19/2 25/2 28/3 29/5','21/1 24/2 27/3 28/5 30/7','25/1 29/2 30/4 31/6 32/9'];
 for(let level=1;level<=6;level++)for(let d=1;d<=5;d++){
  const team=party.map((p,i)=>({...p,pokemonType:i<d?'psychic':'fire',selectedMainSkillLevel:level}));
  const [x,y]=table[level-1].split(' ')[d-1].split('/').map(Number);
  near(skills.berryBurstEnergy(team[0],500,team),100*x+500*y);
  if(d===2)near(skills.berryBurstEnergy(team[0],500,[...team.slice(0,4),{...team[1],id:'p4'}]),100*x+500*y);
  near(skills.berryBurstEnergy({...team[0],id:'p9'},500,team),0);
 }
 for(const speciesId of [150,151,243,380,381,488,491])
  assert(!skills.legalSpecialTeam([party[0],{id:'p6',speciesId,specialTeamMember:true}]));
});
test('M39 independent grant union, capped stock and no recursive valuation',()=>{
 const t=members(['デデンネ','トゲデマル','マイナン','ブラッキー','クチート']);
 Object.assign(t[0],{skillCode:'Berry Burst',selectedMainSkillLevel:1,skillProbabilityPerEligibleHelp:.05,berryEnergyPerItem:864});
 // 11*864+496 = 10000
 t[1].berryEnergyPerItem=106;
 const grant={k:7,mass:[0,1,0]},score=(...grants)=>skills.bonusReference(t,grants,0,null);
 near(score(),0);near(score(grant),603.3254078125);near(score(grant,grant),1170.2506608538);
 near(score({k:7,mass:[0,0,1]}),score(grant,grant));
 t[0].bonusHeld=true;near(score(grant),0);
 t[0].bonusHeld=false;t[0].skillBlocked=true;near(score(grant),0);
 t[0].skillBlocked=false;t[0].skillProbabilityPerEligibleHelp=0;near(score(grant),0);
 t[0].skillProbabilityPerEligibleHelp=1;near(score(grant),2000);
 assert.equal(skills.trials(t[1]),7);
});
test('M39 exclusive ingredient lottery, whole lots, same cast Plus and bag contention',()=>{
 const party=members(['プラスル','ストリンダー (ハイ)','マイナン','クチート','ヤミカラス']);
 function batch(p,mass,team=party){return m.forecastDraw(p,{mass,cap:mass.length-1},skills,team);}
 function chance(draw,room,need){return m.mealFoodChance({},need,m.collectDraws([],[draw],room));}
 const luck=batch(party[4],[0,1,0]),cut=batch(party[3],[0,1]);
 near(chance(luck,36,{coffee:18}),.215);
 near(chance(luck,36,{coffee:19}),0);
 near(chance(luck,36,{coffee:1,soy:1}),0);
 for(const [n,expected] of [[18,.25],[19,.0417],[36,.0417],[37,0]])near(chance(cut,36,{oil:n}),expected);
 near(chance(cut,18,{oil:18}),.25);near(chance(cut,18,{oil:19}),0);
 const p=party[0],extra=batch(p,[.5,.5,0]);
 assert.equal(batch(p,[0,1,0],[p,...members(['エレズン','クチート','ブラッキー','ルカリオ'])]),null);
 assert.equal(extra.amount,12);assert.equal(batch(party[1],[0,1,0]).amount,14);
 near(chance(extra,30,{coffee:6}),.5);near(chance(extra,24,{coffee:6}),0);
 const two=batch(p,[.2,.5,.3]);
 near(chance(two,60,{coffee:13}),.3);near(chance(two,30,{coffee:13}),0);
 const both=m.collectDraws([],[extra,batch(party[1],[0,1,0])],30);
 near(m.mealFoodChance({},{milk:1,coffee:1},both),0);
});
test('M39 Aura Sphere, Cover and Minus, no shard or random food in energy',()=>{
 const p=members(['ルカリオ','ガーディ (ヒスイ)','マイナン','プラスル','ブラッキー']);
 near(skills.skillValue(p[0].skillCode,8,{fieldBonusPercent:50}).value,3063);
 for(let i=1;i<=7;i++){
  near(skills.teamHelpQuantity({...p[1],selectedMainSkillLevel:i},p),[3,3,4,4,5,6,7][i-1]);
  near(skills.skillValue(p[2].skillCode,i).value,[5,7,9,12,16,20,24][i-1]);
 }
 near(skills.ingredientMagnetReference(p[3],1,skills.averageIngredientEnergy(master,50)),3865.05);
 assert.equal(skills.skillValue(p[4].skillCode,6).value,null);
});
const boost=(x,k)=>({...x,ratesByTeammateBonus:x.ratesByTeammateBonus.map(r=>({...r,
 skillProbabilityPerEligibleHelp:r.skillProbabilityPerEligibleHelp*k}))});
test('M39 B2-I01 shared clock, ordinary eligibility and G0-only solo',()=>{
 const x=profile(trained('クレセリア')),n=profile(trained('クレセリア',6,30));
 for(const [p,both,am,later] of [[n,false,7.4,19.68],[boost(n,1.5),true,10.95,29.01],[x,true,13.72,36.22],
  [boost(x,1.25),true,16.79,44.15],[boost(x,1.5),true,19.66,51.5],[boost(x,2),true,24.81,64.43]]){
  const q=auto.assessHealer(p,skills);
  assert.equal(q.primary,both);assert(q.secondary);
  assert(Math.abs(q.clock.morning-am)<.011&&Math.abs(q.clock.later-later)<.011);
 }
 const s=profile(trained('ニンフィア',5)),other=profile(trained('サーナイト',4));
 const list=[s,boost(x,1.25),other].map((p,i)=>({...p,id:'p'+i}));
 const map=new Map(auto.prepareHealers(list,skills).map(p=>[p.id,p]));
 const a=auto.healerPairQuality(['p0','p2'],map,skills),b=auto.healerPairQuality(['p1','p2'],map,skills);
 near(a.primary.expectedDaily/2,44.9794635160);near(b.primary.expectedDaily/2,47.7441173942);
 near(a.primary.clock.later,43.2238660806);near(b.primary.clock.later,44.1453682062);
 assert(a.qualified&&b.qualified&&b.recoveryPriority>a.recoveryPriority);
 assert(a.primary.legacy&&!b.primary.legacy);
 assert.equal(auto.soloHealerCandidates([{...boost(x,2),eventAddsSkillChance:true}],skills).length,0);
 for(const n of ['ラティアス','トゲデマル','ブラッキー','マイナン','ストリンダー (ロー)'])
  assert(!auto.assessHealer(boost(profile(trained(n)),2),skills).qualified);
});

test('M39 only legal pair, dual-role general reuse after breakfast, manual nights and F5',async()=>{
 const items=['ガーディ (ヒスイ)','ヤミカラス','トゲデマル','クレセリア','サーナイト']
  .map((v,i)=>trained(v,6,i===3?30:60));
 const h=boot(),store=h.PokeF4CRealStoreV112,mid=h.PokeF5MidweekV119;
 const key='pokesleep-strategy-e7-box-v1',raw=JSON.stringify({version:1,items});
 const map=new Map([[key,raw]]);
 const storage={get length(){return map.size;},key:i=>[...map.keys()][i],
  getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const identity=await store.identities(storage,items,{identity:h.PokeF4CStableBoxIDs,crypto});
 const manualNights=Array.from({length:7},()=>[3,2,1,0,4]);
 const pre={...context(items),autoSleep:false,manualNights};
 assert.equal(store.saveSleep(storage,pre,identity,manualNights).status,'SLEEP_SAVED');
 const w=worker(h,pre,identity);
 assert.equal(w.status,'PROVISIONAL',w.reason);
 assert.equal(w.selectedPrimary,'p4');assert.equal(w.selectedSecondary,'p3');
 for(const slot of w.slots.slice(1)){
  assert.equal(new Set(slot.team).size,5);
  assert(slot.team.includes('p3'));
  if(slot.slot==='sleep')assert.deepEqual(Array.from(slot.team),['p3','p2','p1','p0','p4']);
  if(slot.slot==='morning')assert.equal(slot.team[3],'p3');
  assert.equal(slot.team[4],'p4');
 }
 const commit=snapshot.upstream.commit;
 const res=store.adopt(storage,{...pre,teamModel:deps},w,identity,commit,deps.recipes,pre.clock,null);
 assert.equal(res.status,'ADOPTED',res.reason);
 const now={...context(items,'2026-12-09T13:35:00+09:00'),autoSleep:false,manualNights};
 const prior=store.readPlan(storage,now,identity,commit,deps.recipes,now.clock);
 const plans=new Map([store.key('plan',now.weekStart,now.eventId),mid.key(now)].map(k=>[k,storage.getItem(k)]));
 const next=worker(h,now,identity,prior,plans);
 assert.equal(next.status,'PROVISIONAL',next.reason);
 const adopted=mid.adopt(storage,{...now,teamModel:deps},next,identity,commit,deps.recipes,now.clock,store);
 assert.equal(adopted.status,'ADOPTED',adopted.reason);
 assert.equal(map.get(key),raw);
});

test('M39 R1 one exact 151-roll mean per unchanged level and field bonus',()=>{
 let calls=0;
 const math=Object.create(Math);
 math.ceil=x=>{calls++;return Math.ceil(x);};
 const realm={Math:math};
 vm.runInNewContext(read('f1/f1-c-skill-values-v1.js'),realm);
 const api=realm.PokeF1SkillValues;
 for(const fb of [0,50,12.5,100,50])for(let sl=1;sl<=7;sl++){
  const [lo,hi]=api.RANDOM_CHARGE[sl-1];
  const expected=Array.from({length:151},(_,i)=>Math.ceil(
   ((150-i)*lo+i*hi)*(100+fb)/15000)).reduce((x,y)=>x+y)/151;
  const before=calls;
  for(let n=0;n<3;n++)assert.equal(api.randomStrength(sl,fb),expected);
  assert.equal(calls-before,151);
 }
});
test('M39 R1 keep productive day and night paths when reference food displaces a producer',()=>{
 const h=boot();
 const rows=['サーナイト','モスノウ','エーフィ','ゲンガー','フシギバナ','バクフーン','ストリンダー (ハイ)']
  .map((name,i)=>({...trained(name,i<2?6:null,30),nickname:'m'+i}));
 const identity={status:'IDENTITIES_READY',excludedIndices:new Set(),ids:rows.map((_,i)=>'trial'+i)};
 for(const time of [undefined,'2026-12-09T13:35:00+09:00']){
  const ctx=context(rows,time);
  const plans=new Map([h.PokeF4CRealStoreV112.key('plan',ctx.weekStart,ctx.eventId),
   h.PokeF5MidweekV119.key(ctx)].map(k=>[k,null]));
  const w=worker(h,ctx,identity,null,plans);
  assert.equal(w.status,'PROVISIONAL',w.reason);
  assert((w.expectedEnergy??w.expectedRemainingEnergy)>=(time?745715.992:1147462.089));
  assert(w.slots.filter(z=>z.recipeId||z.cookedRecipeId).length>=(time?13:20));
  assert(w.ingredientMagnetReferenceExpected>0);
  assert.equal(w.selectedPrimary,'p0');
  assert.equal(w.selectedSecondary,'p1');
 }
});

// R2: isolate the decision after the initial searches. Use independent
// point totals and probabilities, not expected results from rankingScore.
function compareC4({am=21,late=33,baseAM=20,baseLate=35,low=.1,early=.4,
 energy=103,score=206,E=100,Q=200,h=4.5,j=12,zero=.5,cast=5,second=5,
 extraDay=false,solo=false,legacyOnly=false,more=[],reverse=false,count=2}={}){
 const map=new Map();
 function path(id,a,l,e,q,priority,first,other,prob,pm){
  const pair=[id+'P',id+'S'];
  pair.forEach((k,i)=>{
   const morning=a/2;
   const remaining=[[morning,i?0:l,[[1,h]],[[2,j]]]];
   if(extraDay)remaining.unshift([0,100,[],[[6,1]]]);
   map.set(k,legacyOnly?{}:{recovery:{remaining,healPerCast:i?other:first,
    clock:{lowLater:pm,lowMorning:i ? .8:prob},morningZero:i ? .8:zero}});
  });
  return {pair,result:{energyExpected:e},score:q,recoveryPriority:priority};
 }
 const I=path('i',baseAM,baseLate,E,Q,60,18,18,.2,.1);
 const X=path('x',am,late,energy,score,55,cast,second,early,low);
 const group=[I,X].slice(0,count);
 for(const [id,p,points] of more)group.push(path(id,21,33,points,points*2,56,5,5,.3,p));
 if(reverse)group.reverse();
 const cmp=(a,b)=>b.score-a.score||a.pair[0].localeCompare(b.pair[0]);
 return auto.selectHealerAlternative(group,solo?[I]:[],map,x=>x,cmp);
}
test('M39 R2 inclusive unrounded recovery floors, retention, caps and both energy gates',()=>{
 for(const [field,limit,params,upper] of [
  ['am',13.5,{late:36}],['late',24,{am:25.5,baseLate:30}],
  ['am',16.5,{}],['late',34,{baseAM:27,baseLate:33,am:17}],
  ['late',32,{baseLate:40}],['energy',103,{}],['score',206,{}],
  ['low',Math.exp(-1),{},true],['early',Math.exp(-.75)/.8,{},true],
  ['zero',Math.exp(-.75)/.8,{h:2},true],['cast',5,{h:2}],['second',5,{h:2}]
 ]){
  for(const d of [-1e-7,0,1e-7])assert.equal(
   !!compareC4({...params,[field]:limit+d}),upper?d<=0:d>=0,field+' '+d);
 }
 // Neither two morning healers nor an overflowing partial day can
 // compensate for a deficit in a different period.
 assert(compareC4({am:100,late:30,baseAM:27,baseLate:36}));
 assert(compareC4({am:100,late:24,baseAM:27,baseLate:30,extraDay:true}));
 // The incumbent's two morning means share one 27 point cap.
 assert(compareC4({baseAM:100,baseLate:35,am:20,late:33}));
 assert(!compareC4({baseAM:100,baseLate:35,am:19,late:33}));
 assert(!compareC4({extraDay:true,am:14,late:31}));
 for(const v of [0,-1,NaN,Infinity]){
  assert(!compareC4({Q:v}));assert(!compareC4({E:v}));
  assert(!compareC4({energy:v}));assert(!compareC4({score:v}));
 }
 for(const p of [-1,NaN,Infinity,1.01,null]){
  assert(!compareC4({early:p}));assert(!compareC4({low:p}));
  assert(!compareC4({zero:p,h:2}));
 }
});
test('M39 R2 preserve single/legacy paths and allow only safe G replays without another 3% hurdle',()=>{
 for(const opts of [{count:0},{count:1},{solo:true},{legacyOnly:true},{h:0},{h:2,j:11},
  {h:2,cast:4,zero:0},{h:2,second:4,zero:0}])assert(!compareC4(opts));
 assert(compareC4({h:2,extraDay:true}));
 assert(compareC4({h:2,zero:0}));
 assert(!compareC4({h:2,zero:.7}));
 assert(compareC4({baseAM:22,baseLate:38,am:20,late:31}));
 assert(!compareC4({baseAM:22,baseLate:38.001,am:20,late:31}));
 for(const d of [-1e-7,0,1e-7]){
  const q={qualified:true,primary:true,secondary:true,clock:{morning:10,later:34.75+d}};
  const map=new Map(['a','b'].map(id=>[id,{recovery:q}]));
  assert.equal(auto.healerPairQuality(['a','b'],map,skills).recoveryPriority,d<0?54.7:54.8);
 }
 assert(compareC4({h:4.5,cast:4,zero:1}));
 for(const reverse of [true,false]){
  const x=compareC4({reverse,more:[['a',.1,103],['b',.8,110],['g',.2,101]]});
  assert.equal(x.winner.pair[0],'aP');
  assert.deepEqual(Array.from(x.pairs,y=>y[0]).sort(),['aP','gP','iP','xP']);
 }
});
test('M39 R2 use original ties only for the incumbent, full scores for alternatives',()=>{
 const map=new Map();
 const paths=['a','b','c'].map((id,i)=>{
  map.set(id,{recovery:{clock:{morning:11,later:34,lowLater:.1,lowMorning:.2},remaining:null}});
  return {primary:id,secondary:['b','c','a'][i],winner:{energy:[150,100,105][i]},
   score:[150,100,105][i],original:[90,110,80][i],recoveryPriority:i<2?56:55};
 });
 map.get('a').recovery.clock.lowLater=.9;
 const cmp=(x,y)=>y.score-x.score;
 const decide=()=>auto.selectHealerAlternative(paths,[],map,x=>({score:x.original}),cmp);
 assert.equal(decide().winner.primary,'c');
 const data=map.get('c').recovery;
 // Missing metrics on a challenger cannot override the incumbent.
 const clock=data.clock;
 data.clock=null;
 assert.equal(decide(),null);
 data.clock=clock;
 paths[2].score=102.999999;
 assert.equal(decide(),null);
});
test('M39 R2 actual Worker, weekly, event and final partial morning retain all six initial searches',()=>{
 const h=boot();
 for(const [time,event,main,sub,minimum] of [
  [undefined,false,1,6,1769700],['09T13:35',true,1,7,1319300],
  ['13T07:31',false,1,0,180070],['13T11:30',false,6,0,103740]
 ]){
  const names=['サーナイト','モスノウ','エーフィ','ゲンガー','フシギバナ','バクフーン',
   ...(event?['ストリンダー (ハイ)']:[]),'クレセリア','ラティアス','ラティオス'];
  const rows=names.map((name,i)=>({...trained(name,i<2?6:null,i>=6?60:30),nickname:'m'+i}));
  const ctx=context(rows,time&&'2026-12-'+time+':00+09:00');
  if(event){
   ctx.eventId='pokesleep-tool:synthetic_skill:2026-12-07';
   ctx.fields.source={id:ctx.eventId,start:ctx.weekStart,upstreamRevision:'synthetic-test',
    verifiedTarget:{specialty:'Skills'},verifiedEffects:{skillLevel:1,skillTrigger:1.5}};
  }
  const identity={status:'IDENTITIES_READY',excludedIndices:new Set(),ids:rows.map((_,i)=>'trial'+i)};
  const plans=new Map([h.PokeF4CRealStoreV112.key('plan',ctx.weekStart,ctx.eventId),
   h.PokeF5MidweekV119.key(ctx)].map(k=>[k,null]));
  const w=worker(h,ctx,identity,null,plans);
  assert.equal(w.status,'PROVISIONAL',w.reason);
  assert.equal(w.selectedPrimary,'p'+main);assert.equal(w.selectedSecondary,'p'+sub);
  assert.equal(w.candidatePairsChecked,6);
  assert((w.expectedEnergy??w.expectedRemainingEnergy)>=minimum);
  for(const z of w.slots.filter(z=>z.team.length)){
   const c=event?7:6;
   assert.equal(new Set(z.team).size,5);
   if(z.team.includes('p'+c))assert(!z.team.some(id=>Number(id.slice(1))>c));
   if(z.slot!=='sleep')assert.equal(z.team[4],'p'+main);
   if(z.slot==='morning')assert.equal(z.team[3],'p'+sub);
  }
 }
});

test('M39 C2 four resolved forms, source bounds, roster, F3, CSV and skill tables',async()=>{
 for(const [name,id,hz,carry,rate,prob,values] of [
  ['ミュウツー',150,2300,24,16,2.9,[1408,2002,2762,3813,5264,7274]],
  ['ヘラクロス',214,2300,20,15.8,4.7,[6,8,11,14,17,21,24]],
  ['ムウマージ',429,2400,22,14.2,3.6,[7,10,12,17,22,27,31]],
  ['ミミッキュ',778,2500,19,15.3,3.5,[8,10,15,17,19,21]]
 ]){
  const x=trained(name),p=profile(x),t=form(name).sourceProfile;
  assert.deepEqual([p.speciesId,t.frequency,p.carryLimit,t.ingredientRate,t.skillRate],[id,hz,carry,rate,prob]);
  assert.equal(!!p.specialTeamMember,id===150);
  assert.equal((await host.PokeE7BoxStats.calculate(x)).state,'F1_VERIFIED_FORMULA');
  for(const sep of [',','\t']){
   const parsed=host.E7BoxCsv.parseBox(Object.keys(x).join(sep)+'\n'+Object.values(x).join(sep));
   assert(parsed.ok);assert.deepEqual(profile(parsed.items[0]),p);
  }
  const food=t.ing1.name;
  assert.equal(host.PokeF3ProductionScenario.recommend({items:[x],camp:false,targetIngredients:{[food]:1}},deps).byIngredient[food][0],0);
  assert.equal(skills.maxLevel(p.skillCode),values.length);
  assert(!profile({...x,skillLevel:values.length+1}));
  assert(!profile({...x,ing1:jp(t.ing2.name)}));
  for(const [i,value] of values.entries()){
   assert.equal(skills.skillValue(p.skillCode,i+1).value,value);
   if(id===150)assert.equal(skills.zoneStep(i+1),[6,8,10,12,16,20][i]);
   if(values.length===7)assert.equal(skills.compoundPoints(i+1),[1,2,2,3,3,4,5][i]);
  }
 }
});
test('M39 C2 pre-tap Mago integer pricing, mixed spacing, saturation and capped Disguise',()=>{
 const c=host.PokeCollection,p={magoBase:112,magoMultiplier:2,berryEnergyPerItem:336};
 for(const exact of [false,true]){
  const z=c.advanceZone(null,20,{mean:.01,mass:[.99,.01,0]},exact);
  near(200*(c.zonePrice(p,50,z)-336),16);
  const first=c.advanceZone(c.zoneSeed(65),6,{mean:1,mass:[0,1,0]},exact);
  const next=c.advanceZone(first,20,{mean:2,mass:[0,0,1]},exact);
  near(next.mean,111);near(first.mean,71);
  near(c.advanceZone(c.zoneSeed(239),6,{mean:1,mass:[0,1,0]},exact).mean,240);
 }
 const x=c.disguise({mass:[0,1,0]},1,1),y=c.disguise({mass:[0,1,0]},x.S,1);
 near(x.extra,.37);near(x.extra+y.extra,.67155);
 near(c.disguise({mass:[0,0,1]},1,1).S,.664225);
 near(c.disguise({mass:[0,0,1]},0,1).extra,0);
 near(c.disguise(c.exposure([2,.5,2,2],.5),1,1).extra/2,.0925);
});
test('M39 C2 same draw drives both cooking effects, round trip before meal',()=>{
 const kernel=host.PokeF4CCookingSkillState,zero=kernel.initial({potExtra:0,tastyExtra:0});
 const {potOdds,tasty}=m.grant(new Map([[0,1]]),zero,31,5,{cap:2,mass:[.5,.5,0]});
 const pot=m.restoreLink(new Map(potOdds),tasty,JSON.parse(JSON.stringify(m.packLink(potOdds))));
 const next=m.conditionalMeal(pot,88,57,0,false,1,t=>kernel.cook(t,{baseEnergy:10000,successEnergy:20000,day:0,useCritical:true}));
 near(next.meal,5750);near(next.tasty.tastyDistribution[5],.425);
 near(m.spendPot(pot,88,57,false,false,.5).get(0),1);
 near(m.grant(pot,tasty,0,1,{cap:2,mass:[0,0,1]}).tasty.tastyDistribution[7],.5);
});
test('M39 C2 zone confirmations reject stale writers and ambiguous values',()=>{
 const store=host.PokeF4CRealStoreV112,c=context([],'2026-12-09T13:35:00+09:00');
 const map=new Map(),db={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 for(const x of ['','-0','1.00','+1','1e1','24.1','NaN','Infinity',' 0'])assert.equal(store.parseZone(x),null);
 for(const x of ['0','0.0','0.1','6.4','23.9','24','24.0'])assert.equal(store.parseZone(x),Math.round(Number(x)*10));
 const v=store.saveZone(db,c,'0',null).zone;
 assert.equal(v.value,0);
 assert.equal(store.saveZone(db,c,'24',null).status,'BLOCKED');
 assert.equal(store.saveZone(db,{...c,inventorySavedAt:'2026-12-09T13:04:59+09:00'},'1',v.revision).status,'BLOCKED');
 assert.equal(store.readZone(db,c).value,0);
 assert.equal(store.saveZone(db,c,'',v.revision,true).zone.value,null);
});

// D2-I01/I03/I04 share one real adopted chain. Never recalculate the
// expected 04:00 values with the production stock or skill functions.
test('M39 D2 sleep before reset, frozen casts and exact observation at the partial anchor',async()=>{
 const c=host.PokeCollection,s=host.PokeF4CRealStoreV112,f=host.PokeF5MidweekV119;
 const items=['サーナイト','モスノウ','エーフィ','ゲンガー','フシギバナ','バクフーン',
  'ミュウツー','ヘラクロス','ムウマージ','ミミッキュ'].map((name,i)=>({
   ...trained(name,i<2?6:null,i<6?30:60),nickname:(i<6?'m':'s')+i}));
 const box='pokesleep-strategy-e7-box-v1',map=new Map([[box,JSON.stringify({version:1,items})]]);
 const db={get length(){return map.size;},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,
  setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const identity=await s.identities(db,items,{identity:host.PokeF4CStableBoxIDs,crypto});
 function setup(time){
  const x=context(items,time);
  x.savedBerrySetup.types=['psychic','bug','ghost'];
  x.autoSleep=false;x.manualNights=Array.from({length:7},()=>[6,7,8,9,1]);
  return x;
 }
 const commit=snapshot.upstream.commit,week=setup(),ctx=setup('2026-12-08T04:00:00+09:00');
 const draft=worker(host,week,identity,null);
 const save=s.adopt(db,{...week,teamModel:deps},draft,identity,commit,deps.recipes,week.clock,null);
 assert.equal(save.status,'ADOPTED',save.reason);
 const prior=s.readPlan(db,ctx,identity,commit,deps.recipes,ctx.clock);
 const root=prior.plan,night=root.slots[4],id=night.teamIds[3];
 assert(c.validPlan(root));
 near(night.energyForecast.preReset[0],.5058211630894652);
 near(c.elapsed(night,Date.parse(ctx.inventorySavedAt)).skill,19871.94166057116);
 near(c.elapsed(night,Date.parse(night.endsAt)).skill,night.energyForecast.spread.skill);
 for(const mutate of [
  e=>{e.timeline.shift();e.prices.shift();},
  e=>e.effects[0].pop(),
  e=>e.effects[0].push([...e.effects[0][2].slice(0,4),0,1]),
  e=>e.effects[0].push([...e.effects[0][2].slice(0,4),999,1]),
  e=>e.effects[0][2][1]=1,
  e=>e.preReset[0]=1,
  e=>delete e.sources
 ]){
  const p=structuredClone(root);mutate(p.slots[4].energyForecast);
  c.seal(p.slots);p.collectionCheck=c.planCheck(p);
  assert.equal(c.validPlan(p),false);
 }
 const stripped=structuredClone(root);
 for(const {energyForecast:e} of stripped.slots)
  for(let i=e.timeline?.length-1;i>=0;i--)if(e.timeline[i][2]===150){e.timeline.splice(i,1);e.prices.splice(i,1);}
 c.seal(stripped.slots);stripped.collectionCheck=c.planCheck(stripped);
 assert.equal(c.validPlan(stripped),false);
 const downgrade=structuredClone(root);
 const e=downgrade.slots[4].energyForecast;
 for(const key of ['actors','timeline','prices','preReset','sources','bonus'])delete e[key];
 e.version=1;e.effects=[];
 // Removing the extensions must never make a C2 slot a valid legacy slot.
 c.seal(downgrade.slots);downgrade.collectionCheck=c.planCheck(downgrade);
 assert.equal(c.validPlan(downgrade),false);
 ctx.zone=s.saveZone(db,ctx,'6.5',null).zone;
 const plans=new Map([s.key('plan',ctx.weekStart,ctx.eventId),f.key(ctx)].map(k=>[k,db.getItem(k)]));
 const next=worker(host,ctx,identity,prior,plans);
 assert.equal(next.status,'PROVISIONAL',next.reason);
 const saved=f.adopt(db,{...ctx,teamModel:deps},next,identity,commit,deps.recipes,ctx.clock,s);
 assert.equal(saved.status,'ADOPTED',saved.reason);
 const p=f.read(db,ctx,identity,commit,deps.recipes,ctx.clock,s).plan;
 assert(c.validPlan(p,root));
 near(p.anchorEffects.flow.miss[id],.4354343683720658);
 near(p.slots[4].energyForecast.before.skill,19871.94166057116);
 assert.equal(p.anchorEffects.flow.zone.mean,65);
 for(const zone of [c.zoneSeed(64),c.zoneSeed(240),{start:64,step:2,mean:65,mass:[[64,.5],[66,.5]]},null]){
  const q=structuredClone(p);
  if(zone)q.anchorEffects.flow.zone=zone;
  else{
   const basis=JSON.parse(q.planningBasis);
   basis.find(x=>x?.[0]==='MAGO1')[1].value=64;
   q.planningBasis=JSON.stringify(basis);
  }
  q.collectionCheck=c.planCheck(q);
  assert.equal(c.validPlan(q,root),false);
 }
});

test('M39 D2 undo restores the exact observation or absence and refuses stale edits',()=>{
 const s=host.PokeF4CRealStoreV112,old=context([],'2026-12-09T10:00:00+09:00'),
  now=context([],'2026-12-09T12:10:00+09:00');
 for(const value of [null,'0','6.5','24','']){
  const map=new Map(),db={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const prior=value===null?null:s.saveZone(db,old,value,null,value==='').zone;
  const raw=db.getItem(s.zoneKey(now));
  const change=()=>s.saveZone(db,now,'12',prior?.revision??null);
  const r=change();
  assert.equal(r.undo({...now,eventId:'other'}).status,'BLOCKED');
  assert.equal(r.undo(now).status,'SAVED');
  assert.equal(db.getItem(s.zoneKey(now)),raw);
  assert.equal(r.undo(now).status,'BLOCKED');
  const later=change(),newest=s.saveZone(db,now,'13',later.zone.revision);
  assert.equal(later.undo(now).status,'BLOCKED');
  assert.equal(s.readZone(db,now).revision,newest.zone.revision);
 }
});

test('M39 D2-R1 frozen source seats include pinned forms in both plan and backup validation',async()=>{
 const c=host.PokeCollection,s=host.PokeF4CRealStoreV112;
 const defs=[...snapshot.targets,...legal.ADDITIONAL_FAMILIES.flat()];
 assert.equal(defs.length,258);
 for(const d of defs)assert.equal(legal.formSkill(d.name),d.sourceProfile.mainSkill,d.name);
 assert.equal(legal.formSkill('unknown'),undefined);
 const items=['サーナイト','モスノウ','エーフィ','ゲンガー','フシギバナ','バクフーン',
  'ミュウツー','デデンネ','ムウマージ','ゲンガー'].map((name,i)=>({
   ...trained(name,i<2?6:null,i<6?30:60),nickname:'mix'+i}));
 const box='pokesleep-strategy-e7-box-v1',map=new Map([[box,JSON.stringify({version:1,items})]]);
 const db={get length(){return map.size;},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,
  setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const identity=await s.identities(db,items,{identity:host.PokeF4CStableBoxIDs,crypto});
 const x=context(items),commit=snapshot.upstream.commit;
 x.savedBerrySetup.types=['psychic','bug','ghost'];
 x.autoSleep=false;x.manualNights=Array.from({length:7},()=>[6,7,9,8,1]);
 const draft=worker(host,x,identity,null);
 const save=s.adopt(db,{...x,teamModel:deps},draft,identity,commit,deps.recipes,x.clock,null);
 assert.equal(save.status,'ADOPTED',save.reason);
 const key=s.key('plan',x.weekStart,x.eventId),root=JSON.parse(map.get(key));
 assert.equal(root.displayTeams[4].map(n=>root.displayIndividuals[n].pokemon).join(),
  'ミュウツー,デデンネ,ゲンガー,ムウマージ,モスノウ');
 assert.equal(root.slots[4].energyForecast.sources[1][1],'Tasty Chance S');
 assert(c.validPlan(root));
 assert.equal(s.checkedPlans([{key,value:map.get(key)}],true).size,0);
 for(const change of [
  e=>e.sources[1][0]=2,
  e=>{e.sources.splice(1,1);e.effects[0].splice(1,1);},
  e=>{const r=e.sources[2];e.sources.splice(2,0,[2,'Tasty Chance S',6,...r.slice(3)]);
   e.effects[0].splice(2,0,[...e.effects[0][2].slice(0,4),0,6]);},
  e=>e.effects[0].splice(1,1)
 ]){
  const p=structuredClone(root);
  change(p.slots[4].energyForecast);
  c.seal(p.slots);p.collectionCheck=c.planCheck(p);
  assert.equal(c.validPlan(p),false);
  assert.throws(()=>s.checkedPlans([{key,value:JSON.stringify(p)}],true));
 }
 assert.equal(s.readPlan(db,x,identity,commit,deps.recipes,x.clock).status,'ADOPTED');
});
