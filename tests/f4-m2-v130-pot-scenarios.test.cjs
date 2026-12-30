'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
test('M2 v130: v198 shows the live pot estimate',()=>{
 const ui=read('app/e7-f4c-integrated-v112.js');
 const html=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 const sw=read('e7-sw-v50.js');
 assert.doesNotMatch(ui,/PokeM2PotScenarios|鍋拡張の参考/);
 assert.match(ui,/鍋容量の成立見込み/);
 assert.doesNotMatch(html+sw,/f4-m2-pot-scenarios/);
});
