'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const browser=vm.createContext({});
for(const file of ['f1/f1-b-legal-build-v2.js','f1/f1-b-base-rates-v1.js',
 'f1/f1-c-skill-values-v1.js','f4/f4-b-game-week-v1.js','f4/f4-collection-v197.js','app/e7-master-v122.js',
 'f4/f4-f1b-roster-adapter-v1.js','f4/f4-c-healer-policy-v100.js','f4/f4-c-auto-v112.js']){
 vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),browser,{filename:file});
}
const snapshot=require('../f1/f1-b-target-source-v1.json');
const deps={snapshot,traits:require('../f1/f1-b-help-traits-v1.json'),
 legal:browser.PokeF1LegalBuild,rates:browser.PokeF1BaseRates,master:browser.PokeMaster};
const mew={pokemon:'ミュウ',level:45,skillLevel:4,mainSkill:'ゆめのかけらゲットS（ランダム）',
 ing1:'ピュアなオイル',ing2:'とくせんエッグ',ing3:null,nature:'てれや',
 lv10:'きのみの数S',lv25:null,lv50:null,lv70:null,lv80:null};
test('shard Mew enters the real roster with item production and no direct energy skill',()=>{
 const items=[...Array.from({length:5},()=>({...mew})),
  {...mew,mainSkill:'オールマイティー'},{...mew,ing1:'とくせんリンゴ'},
  {...mew,mainSkill:'料理チャンスS'}];
 const result=browser.PokeF4F1RosterAdapter.adapt({items,camp:false,fieldBonus:0,favoriteTypes:[]},deps);
 assert.equal(result.status,'READY',result.reason);
 assert.deepEqual(Array.from(result.profiles,p=>p.id),['p0','p1','p2','p3','p4','p7']);
 const p=result.profiles[0],rate=p.ratesByTeammateBonus[0];
 assert.equal(p.skillCode,'Dream Shard Magnet S (Random)');
 assert.equal(p.selectedMainSkillLevel,4);
 assert.equal(rate.skillProbabilityPerEligibleHelp,null);
 assert(rate.berryEnergyPerHelp>0&&rate.ingredientCountsPerHelp.oil>0&&rate.ingredientCountsPerHelp.egg>0);
 assert.equal(browser.PokeF1SkillValues.skillValue(p.skillCode,4).unit,'DREAM_SHARDS_EXPECTED');
});
test('overnight direct-energy comparison uses the saved skill level and caps stocks',()=>{
 const skill=browser.PokeF1SkillValues;
 const candidates=Array.from({length:6},(_,i)=>({id:'p'+i,
  skillCode:'Charge Strength M',selectedMainSkillLevel:i<4?7:i===4?5:6,
  carryLimit:50,helpingBonus:false,skillSpecialty:'Skills',ratesByTeammateBonus:[{helpSeconds:3600,
   berryEnergyPerHelp:10,berryCountPerBerryHelp:1,berryItemsPerHelp:1,
   ingredientCountsPerHelp:{},skillProbabilityPerEligibleHelp:i===4?1:.5}]}));
 const helps=(200/.45+200/.52+50/.58)/60;
 assert(Math.abs(browser.PokeCollection.sleep(0,7.5)-helps)<1e-8);
 assert.equal(skill.windowStock(candidates[4],candidates[4].ratesByTeammateBonus[0],helps).mean,2);
 const selected=browser.PokeF4CAutoV112.selectNight(candidates,skill,7.5,0);
 assert(selected.includes(5)&&!selected.includes(4));
 candidates[4].selectedMainSkillLevel=7;
 assert(browser.PokeF4CAutoV112.selectNight(candidates,skill,7.5,0).includes(4));
});
test('planning distinguishes Alolan Vulpix and accepts legal Darkrai unlocks',()=>{
 const normal={...mew,pokemon:'ロコン',level:40,skillLevel:2,
  ing1:'ワカクサ大豆',ing2:'ワカクサコーン',ing3:'ほっこりポテト',
  mainSkill:'げんきエールS',lv25:'食材確率アップS',lv50:'スキル確率アップS',
  lv70:'おてつだいスピードS',lv80:'最大所持数アップS'};
 const alola={...normal,pokemon:'ロコン (アローラ)',mainSkill:'おてつだいサポートS'};
 const dark={...mew,pokemon:'ダークライ',level:62,skillLevel:5,
  mainSkill:'ナイトメア (エナジーチャージM)',ing1:'とくせんリンゴ',ing2:null,ing3:null};
 const items=[normal,alola,dark,mew,{...dark,ing2:'マメミート',ing3:'あまいミツ'},
  {...dark,ing3:'あまいミツ'},{...alola,mainSkill:normal.mainSkill}];
 const roster=browser.PokeF4F1RosterAdapter.adapt({items,camp:false,fieldBonus:0,favoriteTypes:[]},deps);
 assert.deepEqual(Array.from(roster.profiles,p=>p.id),['p0','p1','p2','p3','p4']);
 assert.deepEqual(Array.from(roster.profiles.slice(0,3),p=>p.pokemonType),['fire','ice','dark']);
 assert.equal(roster.profiles[1].skillCode,'Extra Helpful S');
 assert.equal(roster.profiles[2].skillCode,'Charge Strength M (Bad Dreams)');
 assert(roster.profiles[2].ratesByTeammateBonus[0].ingredientCountsPerHelp.apple>0);
 const select=pool=>browser.PokeF4CAutoV112.selectNight(pool,browser.PokeF1SkillValues);
 assert.equal(select(roster.profiles).length,0,'two ordinary members cannot fill the team');
 const ordinary=[roster.profiles[0],roster.profiles[1],...['p5','p6'].map(id=>({...roster.profiles[0],id}))];
 for(const i of [2,4])assert(select([...ordinary,roster.profiles[i]]).includes(i));
 const night=select([...ordinary,roster.profiles[2],roster.profiles[4]]);
 assert.equal(night.length,5);
 assert.equal(night.filter(i=>i===2||i===4).length,1);
 const policy=browser.PokeF4CHealerPolicy;
 const healers=['h1','h2'].map(id=>({...roster.profiles[0],id,healerRole:'TEAM_WIDE_HEALER'}));
 const options={profiles:[...roster.profiles,...healers],primaryHealerId:'h1',secondaryHealerId:'h2',sleepScore:100};
 assert.equal(policy.validate(options).reason,'FOUR_NON_HEALERS_REQUIRED');
 options.profiles.push({...roster.profiles[0],id:'p7'});
 const day=policy.validate(options);
 assert.equal(day.status,'POLICY_READY');
 for(const slot of ['morning','noon','evening']){
  const candidates=policy.candidateTeams(day,slot,day.fillerIds);
  assert(candidates.teams.length>0);
  assert(candidates.teams.every(team=>!team.includes('p2')&&!team.includes('p4')));
 }
});
test('night team prices the four allies, including saturation and stacked holders',()=>{
 const roster=Array.from({length:7},(_,i)=>({id:'p'+i,helpingBonus:i>=5,
  ratesByTeammateBonus:Array.from({length:5},(_,n)=>({helpSeconds:3600*(1-0.05*(n+Number(i>=5))),
   berryEnergyPerHelp:i>=5?900:1000,ingredientCountsPerHelp:{},berryItemsPerHelp:1,
   berryCountPerBerryHelp:1,skillProbabilityPerEligibleHelp:0}))}));
 const select=()=>Array.from(browser.PokeF4CAutoV112.selectNight(roster,null));
 assert.deepEqual(select().filter(i=>i>=5).sort(),[5,6]);
 for(const p of roster)p.ratesByTeammateBonus.fill(p.ratesByTeammateBonus[0]);
 assert(select().every(i=>i<5),'capped allies gain nothing from additional holders');
});

test('v153 added families: complete evolution path, all Alolan food choices and real roster rates',()=>{
 const legal=deps.legal,seen=new Set(snapshot.targets.map(t=>t.name));
 // Keep the original five families' end-to-end checks, including pinned Feraligatr.
 // M37 separately pins each partial lineage and both evolution fields to the source.
 for(const family of legal.ADDITIONAL_FAMILIES.slice(0,5)){
  if(family[0].pokedexId===381)assert.deepEqual(Array.from(family,t=>t.evolutionCount),[-1]);
  else assert(family.some(t=>t.evolutionCount===0));
  const stages=family.some(t=>t.pokedexId===158)?
   [...family,...deps.traits.traits.filter(t=>t.upstreamName==='Feraligatr')]:family;
  assert(stages.some(t=>t.evolutionLeft===0));
  for(const t of family){assert(!seen.has(t.name));seen.add(t.name);assert.equal(legal.additionalForm(t.name),t);}
 }
 const family=legal.ADDITIONAL_FAMILIES[0];
 assert.deepEqual(Array.from(family,t=>[t.pokedexId,t.type,t.specialty,t.evolutionCount,t.evolutionLeft,
  t.sourceProfile.frequency,t.sourceProfile.ingredientRate,t.sourceProfile.skillRate,t.sourceProfile.carryLimit]),
  [[37,'ice','Berries',0,1,5600,23,2.8,10],[38,'ice','Berries',1,0,2900,23.2,2.8,20]]);
 const d=snapshot.dictionaries,items=[],expected=[];
 for(const t of family)for(const second of ['soy','corn'])for(const third of ['soy','corn','potato']){
  const row={pokemon:t.name,level:60,skillLevel:4,mainSkill:'おてつだいサポートS',
   ing1:d.ingredients.soy,ing2:d.ingredients[second],ing3:d.ingredients[third],
   nature:'てれや',mint:false,ribbon:0,
   lv10:d.subskills['Berry Finding S'],lv25:d.subskills['Sleep EXP Bonus'],
   lv50:d.subskills['Research EXP Bonus'],lv70:d.subskills['Dream Shard Bonus'],
   lv80:d.subskills['Energy Recovery Bonus']};
  assert.equal(legal.auditBuild(row,snapshot).status,'SOURCE_COMPATIBLE');
  items.push(row);
  const p=t.sourceProfile,counts={};
  for(const [code,n] of [['soy',1],[second,2],[third,third==='soy'?4:3]])
   counts[code]=(counts[code]||0)+n*p.ingredientRate/100/3;
  expected.push({t,counts});
 }
 const roster=browser.PokeF4F1RosterAdapter.adapt({items,camp:false,fieldBonus:0,favoriteTypes:['ice']},deps);
 assert.equal(roster.status,'READY',roster.reason);
 assert.equal(roster.profiles.length,items.length);
 for(const [i,profile] of roster.profiles.entries()){
  const {t,counts}=expected[i],p=t.sourceProfile,rate=profile.ratesByTeammateBonus[0];
  assert.equal(profile.pokemonType,'ice');
  assert.equal(profile.skillCode,'Extra Helpful S');
  assert.equal(profile.selectedMainSkillLevel,4);
  assert.equal(rate.carryLimit,p.carryLimit+5*t.evolutionCount);
  assert(Math.abs(rate.helpSeconds-p.frequency*.882)<1e-8);
  assert(Math.abs(rate.skillProbabilityPerEligibleHelp-.028)<1e-8);
  assert.deepEqual(Object.keys(rate.ingredientCountsPerHelp).sort(),Object.keys(counts).sort());
  for(const [code,n] of Object.entries(counts))assert(Math.abs(rate.ingredientCountsPerHelp[code]-n)<1e-8);
 }
});
