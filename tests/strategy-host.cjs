'use strict';
// Load entire product modules in a closed VM. No source extraction or network.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const J=JSON.stringify;
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const isolatedContext=require('./isolated-context.cjs');
function host(){
 const h=isolatedContext({structuredClone,performance,TextEncoder,TextDecoder,console,crypto:require('node:crypto').webcrypto});
 h.self=h.window=h;
 const load=p=>vm.runInContext(read(p),h,{filename:p});
 h.importScripts=(...xs)=>xs.forEach(x=>load(path.posix.join('app',x)));
 load('app/e7-proposal-worker.js');
 load('f4/f4-c-stable-box-ids-v1.js');
 for(const k of ['energy-state','week-comparison','energy-anchor'])load('f4/f4-'+k+'.js');
 return h;
}
const root=host();
const models={snapshot:JSON.parse(read('f1/f1-b-target-source-v1.json')),traits:JSON.parse(read('f1/f1-b-help-traits-v1.json'))};
const E=root.PokeEnergyState,V=root.PokeF1SkillValues,C=root.PokeCollection,M=root.PokeM1LiteEnergyV128,K=root.PokeF4CCookingSkillState;
const master=root.PokeMaster,legal=root.PokeF1LegalBuild,foods=Object.values(master.ingredients);
const week='2026-11-16',clock=root.PokeF4BGameWeek.build(week,'2026-11-15T12:01:00Z');
const near=(x,y)=>assert(Math.abs(x-y)<=1e-6,x+' vs '+y);
const equal=(a,b)=>assert.equal(J(a),J(b));
function member(species,i){
 const t=models.snapshot.targets.find(x=>x.upstreamName===species)||legal.additionalForm(species);
 assert(t,species);
 const s=t.sourceProfile,first=master.ingredients[s.ing1.name];
 return {nickname:'sample'+i,pokemon:t.name,level:60,skillLevel:6,ing1:first,ing2:master.ingredients[s.ing2?.name]??first,ing3:first,
  mainSkill:s.mainSkillJa,nature:'てれや',mint:false,lv10:'スキル確率アップM',lv25:'おてつだいスピードM',lv50:'おてつだいボーナス',
  lv70:'きのみの数S',lv80:'おてつだいスピードS',ribbon:0,shiny:false,favorite:''};
}
const regular=['Gardevoir','Sylveon','Latias','ラティオス','Dragonite','Leafeon','Primeape','Meganium','Darkrai','Houndoom','Raichu'];
function standard(n){
 const rows=Array.from({length:n},(_,i)=>member(regular[i]??['Primeape','Raichu','Meganium','Blastoise','Dragonite','Feraligatr','Vulpix'][i%7],i));
 rows[4].nature='さみしがり';rows[5].lv25='げんき回復ボーナス';rows[6].nature='おっとり';rows[6].mint=true;
 return rows;
}
const custom={
 single:['Ditto','トゲデマル','マイナン','ブラッキー'],
 mimic:['バリヤード','トゲデマル','マイナン','ブラッキー'],
 pair:['Togekiss','トゲデマル','マイナン','プラスル','Darkrai'],
 shade:['ブラッキー','トゲデマル','マイナン','Raichu'],
 assist:['ウインディ (ヒスイ)','トゲデマル','マイナン','プラスル','Darkrai'],
 heal:['ブラッキー','トゲデマル','マイナン','プラスル'],
 combo:['ヘラクロス','ムウマージ','ミミッキュ','トゲデマル'],
 zone:['ミュウツー','ブラッキー','トゲデマル','ミミッキュ'],
 luck:['ヤミカラス','マイナン','プラスル','ブラッキー'],
 alerts:['Ditto','バリヤード','Togekiss','Drifblim'],
 mask:['ブラッキー','トゲデマル','マイナン','プラスル','Shuckle'],
 cover:['ウインディ (ヒスイ)','トゲデマル','Shuckle','Darkrai'],
};
const box=k=>(k==='shade'?['Gardevoir','Shuckle',...custom[k]]:['Gardevoir','Sylveon',...custom[k]]).map(member);
function ctx(rows){
 return {weekStart:week,eventId:'manual:'+week,status:'CONTEXT_READY',clock,inventorySavedAt:'2026-11-15T21:00:00+09:00',inventoryRevision:'stock',conditionRevision:'base',
 fields:{field:'シアンの砂浜',food:'curry',camp:false,source:null},player:{pot:57,bag:600,bonuses:{'シアンの砂浜':50}},
 privateBoxRows:rows,hasSavedSleepSetting:true,autoSleep:true,previousCarryRevision:null,openingPotExtra:200,openingTastyExtra:70,
 inventoryValues:Object.fromEntries(foods.map(n=>[n,12]))};
}
function proposal(h,rows,night=null){
 let d;
 const c=ctx(rows);if(night)c.autoSleep=false;
 h.postMessage=x=>d=x.result;
 h.onmessage({data:structuredClone({generation:h.PokeF4CAutoV112.generation,id:9,context:c,options:{individualWeek:true,weeklyOptimization:true,manualNights:night&&Array.from({length:7},()=>night)},models})});
 const w=d?.individualWeek;
 if(!w)return {status:d?.status,reason:d?.reason};
 return {method:w.method,reason:w.reason,selected:w.selected,count:w.rows?.length??0,issues:w.issues,effects:w.effectCodes,energy:w.energy,slots:d.slots.map(s=>[s.team,s.recipeId])};
}
function model(rows,h=root){
 const deps={...models,legal:h.PokeF1LegalBuild,master:h.PokeMaster,baseCore:h.PokeF4ChronologicalCore,
 rates:h.PokeF1BaseRates,skillValues:h.PokeF1SkillValues,healerPolicy:h.PokeF4CHealerPolicy,
 m1Lite:h.PokeM1LiteEnergyV128,cookingSkills:h.PokeF4CCookingSkillState};
 const c=ctx(rows),profiles=h.PokeF4F1RosterAdapter.adapt({items:rows,camp:false,fieldBonus:50,favoriteTypes:['water','flying','fairy']},deps).profiles;
 assert.equal(profiles?.length,rows.length);
 const input={profiles,recipes:h.PokeRecipes,fieldBonus:50,camp:false,potCapacity:57,bagCapacity:600,m1Event:{dish:1},
  initialInventory:Object.fromEntries(Object.keys(master.ingredients).map(k=>[k,12])),
  openingPotExtra:0,openingTastyExtra:0,extraFoodStrength:master.strength};
 return {input,c,deps,config:h.PokeEnergyState.prepare(input,c,deps)};
}
const schedule=team=>clock.windows.map((w,i)=>({...w,team:i?team:[],recipeId:null}));
const ids=xs=>xs.map(i=>'p'+i);
const endTap=(i,j=0)=>Date.parse(clock.windows[i].collectionTimes[j]);
function first(rows,order,force={},pot=0,tasty=0,zone=0){
 const {config}=model(rows);
 config.input.openingPotExtra=pot;config.input.openingTastyExtra=tasty;
 for(const [key,p] of config.profiles){
  const count=force[key]??0;
  p.skillSpecialty=count===2?'Skills':'Berries';
  p.ratesByTeammateBonus=p.ratesByTeammateBonus.map(r=>({...r,skillProbabilityPerEligibleHelp:count?1:0}));
 }
 const team=ids(order).map(k=>config.profiles.get(k));
 assert(V.legalSpecialTeam(team));
 const env=E.schedule(config,schedule(ids(order)));
 const s=E.run(env,{end:endTap(0)});
 if(zone)s.zone=C.zoneSeed(zone);
 const t=E.run(env,{seed:0,start:s.at,state:s,end:endTap(1),trace:true});
 const snapshot={events:t.events,energy:t.energy,pot:t.pot,tasty:t.cooking.tastyDistribution.flatMap((v,i)=>v?[[i,v]]:[]),extra:t.last.extra,
  units:team.map(p=>p.berryEnergyPerItem),zone:t.zone?.mean};
 return {env,t,snapshot};
}
module.exports={host,root,models,master,legal,member,standard,week,box,ctx,proposal,model,schedule,ids,endTap,first,near,equal};
if(require.main===module){
 const report={};
 Object.assign(report,{small:standard(11),big:standard(70),foods,recipes:root.PokeRecipes,strength:master.strength,ingredients:master.ingredients},Object.fromEntries(Object.keys(custom).map(k=>[k,box(k)])));
 console.log(J(report));
}
