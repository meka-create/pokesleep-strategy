'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
test('v112 E7 uses ONLY existing proposal-review-adoption and sleep UI',()=>{
 const html=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const sw=read('e7-sw-v50.js');
 const viewer=read('app/e7-f4c-integrated-v112.js');
 for(const id of ['e3-primary','e3-next','review-dialog','review-adopt',
  'sleep-open','auto-sleep','sleep-manual','edit-dialog','week-content'])
  assert(html.includes('id="'+id+'"'));
 assert(!html.includes('id="f4c-real-card"'));
 assert(!html.includes('id="f4c-real-consent"'));
 assert(!html.includes('e7-f4c-baseline-v110.js'));
 assert(html.includes('e7-f4c-integrated-v112.js'));
 assert(html.includes('f4-c-auto-v112.js'));
 assert(html.includes('f4-c-real-storage-v112.js'));
 assert(html.includes("const nodes=[warning,week,sleep,conditions,calendar,intro]"));
 assert.match(html,/id="week-content"[^>]*>[\s\S]*?<div id="e3-primary" hidden>/);
 assert.doesNotMatch(html,/<section id="e3-primary"/);
 for(const p of ['../f4/f4-c-auto-v112.js','../f4/f4-c-real-storage-v112.js',
  'e7-f4c-integrated-v112.js'])assert(sw.includes("'"+p+"'"));
 assert.match(viewer,/hijack\('e3-next',async/);
 assert.match(viewer,/hijack\('review-adopt',adopt/);
 assert.match(viewer,/hijack\('sleep-open',\(\)=>/);
 assert.doesNotMatch(viewer,/localStorage\.setItem/);
 new vm.Script(viewer);
});
test('v112 real Box E7 Chromium: propose, adopt, restore without fake plan', {timeout:180000},t=>{
 const cp=require('node:child_process');
 const output=cp.execFileSync('python3',[path.resolve(__dirname,'preview_browser_f4c_v112.py')],{
  cwd:path.resolve(__dirname,'..'),stdio:'pipe',encoding:'utf8',timeout:175000});
 for(const line of output.split(/\r?\n/).filter(s=>/^(Maintenance 14 Chromium|Maintenance 12 stage 2|Maintenance 12-D bytes|G-I01|F-I0[12])/.test(s)))
  t.diagnostic(line);
});

test('M15-F removes routine forecast text without hiding numeric results or unpriced warning',()=>{
 const src=fs.readFileSync(path.resolve(__dirname,'../app/e7-f4c-integrated-v112.js'),'utf8');
 const body=src.slice(src.indexOf('function drawEnergy('),src.indexOf('function drawAdoptedEnergy('));
 assert.ok(body.startsWith('function drawEnergy('));
 assert.doesNotMatch(body,/食材ゲットS参考価値：|料理予測には余剰食材の追加投入分を含む場合があります。/);
 assert.match(body,/ingredientMagnetUnpricedExpected>0/);
 assert.match(body,/食材ゲットSの一部は基礎データ未確認のため未評価/);
 assert.match(body,/eventReferenceNote\(source\?\.eventOmissions\)/);
 assert.match(body,/mid\.energySummary\(source\?\.slots,source\)/);
 assert.match(body,/forecast-total/);
});
