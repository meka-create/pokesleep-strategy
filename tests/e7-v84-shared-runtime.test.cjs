'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.resolve(__dirname,'../app');
const read=name=>fs.readFileSync(path.join(ROOT,name),'utf8');
const CORE=read('e7-e1-core-v84.js');
const files={
 prep:read('U2_Prep_Local_Ingredients_20261109_v50_E7.html'),
 plan:read('U3_Strategy_UI_20261109_v50_E7.html'),
 box:read('U4_Box_Preview_20261109_v50_E7.html')
};
function loadCore(){
 const env={window:{}};vm.runInNewContext(CORE,env,{filename:'e7-e1-core-v84.js'});
 return env.window.PokeE7E1;
}
test('E7 v84 exports the superset of former U2/U3 E1 functions with unchanged game-day boundaries',()=>{
 const e=loadCore();
 for(const name of ['INGREDIENT_NAMES','validWeekStart','phaseForEvent','newInventoryTimeline',
  'validateInventoryTimeline','applyInventorySave','previewLegacyU2V3',
  'getPrimaryViewState','newConditionLedger','validateConditionLedger','stageConditionEdits',
  'confirmEventConditions','conditionViewFromLedger'])assert(name in e,name);
 assert.equal(e.INGREDIENT_NAMES.length,20);
 assert.equal(e.validWeekStart('2026-11-16'),true);
 assert.equal(e.validWeekStart('2026-11-17'),false);
 const ev={id:'manual:2026-11-16',weekStart:'2026-11-16'};
 assert.equal(e.phaseForEvent(null,'2026-11-16T04:00:00+09:00'),'UNSELECTED');
 assert.equal(e.phaseForEvent(ev,'2026-11-16T03:59:59+09:00'),'BEFORE');
 assert.equal(e.phaseForEvent(ev,'2026-11-16T04:00:00+09:00'),'DURING');
 assert.equal(e.phaseForEvent(ev,'2026-11-23T03:59:59+09:00'),'DURING');
 assert.equal(e.phaseForEvent(ev,'2026-11-23T04:00:00+09:00'),'ENDED');
 assert.equal(e.getPrimaryViewState({nowISO:'2026-11-16T04:00:00+09:00'}).primaryAction,'SELECT_EVENT');
 const led=e.newConditionLedger(ev);
 assert.equal(led.confirmed,null);
 assert.throws(()=>e.confirmEventConditions(led,{userConfirmed:true}),/explicitly save|User must/);
});
test('E7 v84 shared inventory is fail-closed for stale saves and keeps the preparation baseline',()=>{
 const e=loadCore(),week='2026-11-16';
 const values=Object.fromEntries(e.INGREDIENT_NAMES.map(n=>[n,0]));
 values['とくせんリンゴ']=27;
 const init=e.newInventoryTimeline(week);
 const prep=e.applyInventorySave(init,{savedAt:'2026-11-15T21:00:00+09:00',values,revision:'r1'});
 assert.equal(prep.preparationLatest.values['とくせんリンゴ'],27);
 assert.equal(prep.startInventory.values['とくせんリンゴ'],27);
 assert.throws(()=>e.applyInventorySave(prep,{
  savedAt:'2026-11-15T19:00:00+09:00',values,revision:'r0'
 }),/Stale inventory/);
 const next=e.applyInventorySave(prep,{savedAt:'2026-11-17T09:00:00+09:00',
  values:{...values,'とくせんリンゴ':13},revision:'r2'});
 assert.equal(next.currentInventory.values['とくせんリンゴ'],13);
 assert.equal(next.startInventory.values['とくせんリンゴ'],27);
 assert.throws(()=>e.applyInventorySave(next,{savedAt:'2026-11-17T09:00:00+09:00',
  values:{...values,'とくせんリンゴ':40},revision:'r3'}),/Conflicting inventory/);
});
test('E7 v84 only the intended pages load canonical E1 and all 3 defer navigation to the shell',()=>{
 for(const mode of ['prep','plan','box']){
  const html=files[mode];
  assert.doesNotMatch(html,/e7-footer-nav|PokeE7FooterNav|e6-footer/);
  assert.doesNotMatch(html,/function refreshReproposalDot\(/);
  assert.doesNotMatch(html,/function watchPacket\(/);
  assert.doesNotMatch(html,/function goto\(which\)/);
  if(mode!=='box'){
   assert.match(html,/<script src="e7-e1-core-v84\.js"><\/script>/);
   assert.match(html,/const E1=window\.PokeE7E1;/);
   assert.doesNotMatch(html,/const E1=\(\(\)=>\{/);
   assert(html.indexOf('e7-e1-core-v84.js')<html.indexOf('const E1=window.PokeE7E1'));
  }else assert.doesNotMatch(html,/e7-e1-core-v84\.js/);
 }
 const sw=read('../e7-sw-v50.js');
 assert.match(sw,/'e7-e1-core-v84\.js'/);
 assert.doesNotMatch(sw,/e7-footer-nav/);
 assert.match(sw,/const CACHE='pokesleep-strategy-root-v[0-9]+'/);
 new vm.Script(CORE);
});
function navigate(mode,search,embedded=false){
 const href='https://example.org/project/app/view.html'+search;
 let target=null,inert=false;
 const window={},document={documentElement:{},write:t=>{inert=t==='<template>';}};
 const location={...new URL(href),href,search,protocol:'https:',replace:url=>{
  assert(inert);target=new URL(url);
 }};
 vm.runInNewContext(files[mode].match(/<script id="shell-entry">([\s\S]*?)<\/script>/)[1],
  {URL,URLSearchParams,location,window,document,top:embedded?{}:window});
 return target;
}
test('E7 direct navigation preserves the project path, tab and preparation owner',()=>{
 for(const mode of Object.keys(files)){
  assert.equal(navigate(mode,'',true),null);
  const url=navigate(mode,'?eventStart=2026-11-16&eventId=a%3Ab&tab=inventory');
  assert.equal(url.pathname,'/project/');
  assert.equal(url.searchParams.get('tab'),mode);
  if(mode==='prep'){
   assert.equal(url.searchParams.get('inventory'),'1');
   assert.equal(url.searchParams.get('eventStart'),'2026-11-16');
   assert.equal(url.searchParams.get('eventId'),'a:b');
  }
 }
});
test('E7 direct URLs cannot transfer private state or claim a document generation',()=>{
 const url=navigate('prep','?watch=1&stock=1&inventory=1&e7Doc=1&eventId=A&eventId=B');
 for(const key of ['watch','stock','inventory','e7Doc'])assert(!url.searchParams.has(key));
 assert.equal(url.searchParams.get('invalid'),'1');
});
