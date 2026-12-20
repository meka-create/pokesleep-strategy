'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
test('M27 removed public previews, artwork, private footer and sample plans stay absent',()=>{
 // Empty checkout directories can remain locally after deleting all tracked files.
 for(const dir of ['f1d-preview','f4b-preview']){
  const folder=path.join(root,dir);
  if(fs.existsSync(folder))assert.deepEqual(fs.readdirSync(folder),[],dir);
 }
 for(const file of ['app/e7-icon-v50.svg','app/e7-header-temp-v69.png',
  'app/e7-footer-nav-v84.js','app/e7-f4c-baseline-v110.js','app/e7-unified-bridge-v50.js'])
  assert(!fs.existsSync(path.join(root,file)),file);
 assert.doesNotMatch(fs.readFileSync(path.join(root,'app/e7-select.js'),'utf8'),/e6-footer/);
 for(const name of fs.readdirSync(path.join(root,'app')).filter(n=>/^U[234]_.*html$/.test(n))){
  const html=fs.readFileSync(path.join(root,'app',name),'utf8');
  assert.doesNotMatch(html,/e6-footer|ui-toast|player-title|player-save|e6-prep-save|mock-tag|MOCK_STATUS|BASE_SLEEP|showProposal|demoOffset|renderSlots|showPokemon|resume-draft|e3-update-stock/);
  const entry=html.indexOf('id="shell-entry"');
  assert(entry>0&&entry<html.indexOf('localStorage'));
 }
});
test('M27 normal shell, direct owner, missing bridge, failed preparation and rollback',()=>{
 require('node:child_process').execFileSync('python3',[path.join(__dirname,'maintenance27.py')],
  {cwd:root,timeout:60000,stdio:'pipe'});
});
