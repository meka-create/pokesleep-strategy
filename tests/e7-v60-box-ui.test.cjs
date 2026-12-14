'use strict';
const {test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'app');
const read=n=>fs.readFileSync(path.join(dir,n),'utf8');
test('E7 v60 only known costumes reuse ordinary art; regional variants retain special IDs',()=>{
 const species=read('e7-species-v59.js'),sprites=read('e7-sprites-v59.js');
 const detail=read('e7-box-detail-v60.js'),style=read('e7-pokemon-detail-shared-v81.css');
 const shared=read('e7-pokemon-detail-shared-v81.js');
 assert.match(species,/"name":"タマザラシ \(ホリデー\)","id":363,"type":"ice"/);
 assert.match(sprites,/COSTUME_BASE=new Map/);
 assert.match(sprites,/\['タマザラシ \(ホリデー\)','タマザラシ'\]/);
 assert.match(sprites,/VARIANTS.get\(name\)/);
 assert.match(shared,/const COLORS=/);
 assert.match(shared,/const NATURE_EFFECTS=new Map/);
 assert.match(shared,/const ingredientIcons=/);
 assert.match(shared,/badge.className='iv-skill '/);
 assert.match(detail,/detail\.render\('box'/);
 assert.match(detail,/root\.PokeSprite\.enhance/);
 assert.match(style,/\.iv-nature-row/);
 assert.match(style,/\.iv-main/);
 assert.match(style,/\.iv-subskills/);
 for(const text of [species,sprites,shared,detail])new vm.Script(text);
 const context={window:{},Map,Set,Object,Number,Array,JSON,String};context.window.window=context.window;
 vm.runInNewContext(species,context);
 vm.runInNewContext(sprites,context);
 const url=(name)=>context.window.PokeSprite.spriteUrl({pokemon:name,shiny:false});
 assert.ok(url('タマザラシ（ホリデー）').endsWith('/363.png'));
 assert.ok(url('タマザラシ (ホリデー)').endsWith('/363.png'));
 assert.ok(url('ロコン（アローラ）').endsWith('/10103.png'));
 assert.equal(url('タマザラシ（未知）'),'');
});
test('E7 v60 / M15-C collapsed registration and separate bottom Box deletion',()=>{
 const box=read('U4_Box_Preview_20261109_v50_E7.html');
 const sec=box.slice(box.indexOf('<section class="card" id="box-registration"'),box.indexOf('<section class="card" aria-labelledby="box-title">'));
 assert.match(sec,/<details id="e7-import-panel"><summary id="box-import-title">CSV・TSVから登録<\/summary>/);
 assert.match(sec,/id="box-sync"[^>]*>ボックスを同期<\/button>/);
 assert.match(sec,/id="box-commit"[^>]*>追加登録<\/button>/);
 assert.doesNotMatch(sec,/id="box-clear"/);
 const listing=box.slice(box.indexOf('<section class="card" aria-labelledby="box-title">'),box.indexOf('</main>'));
 assert.ok(listing.indexOf('id="box-more"')<listing.indexOf('id="box-clear"'));
 assert.match(listing,/<div class="box-clear-actions">[\s\S]*?id="box-clear"/);
 assert.match(box,/#box-sync,#e7-import-panel \.import-actions #box-commit\{flex:1 1 0;min-width:0\}/);
 assert.doesNotMatch(sec,/\bopen\b/);
 assert.match(box,/icon\.style\.setProperty\('--tone',E7BoxDetail\.tone\(item\)\)/);
 assert.match(box,/E7BoxDetail\.render\(item\)/);
 assert.match(read('../e7-sw-v50.js'),/const CACHE='pokesleep-strategy-root-v[0-9]+'/ );
 assert.match(read('../e7-sw-v50.js'),/'e7-box-detail-v60\.js','e7-box-detail-v60\.css'/);
 assert.match(read('../index.html'),/<title>ポケスリ作戦室<\/title>/);
});
test('E7 v60 actual Chromium: compact import, colored tiles, detail and special form', {timeout:120000},()=>{
 require('node:child_process').execFileSync('python3',[path.join(__dirname,'preview_browser_e7_v60.py')],{cwd:root,timeout:115000,stdio:'pipe'});
});

test('M15-C: final sync includes all resolved updates; optional shared details remain text-only',()=>{
 const box=read('U4_Box_Preview_20261109_v50_E7.html'),feedback=read('e7-feedback-v66.js');
 assert.match(box,/id="box-sync-title">同一個体か確認/);
 assert.match(box,/decisions\.flatMap\(\(d,i\)=>d\.kind==='update'/);
 assert.match(box,/syncDiff\(source\.items\[i\],old\[d\.index\]\)/);
 assert.match(box,/details:updates\.length\?/);
 assert.match(feedback,/section\.hidden=true;list\.replaceChildren\(\)/);
 assert.match(feedback,/title\.textContent=String\(row\.title/);
 assert.match(feedback,/value\.textContent=String\(line\)/);
});

test('M15-C: identity review reuses shared select and requires explicit candidate when ambiguous',()=>{
 const box=read('U4_Box_Preview_20261109_v50_E7.html'),select=read('e7-select.js');
 assert.match(box,/PokeSelect\.buildSelect\('box-sync-candidates','更新する登録済み個体'\)/);
 assert.match(box,/if\(candidates.length>1\)list.selectedIndex=-1/);
 assert.match(box,/PokeSelect\.refreshSelect\(list.id\)/);
 assert.match(box,/candidates\.includes\(pick\)/);
 assert.match(box,/d.candidates.filter\(j=>!used.has\(j\)\)/);
 assert.match(select,/const index=native.selectedIndex/);
 assert.match(select,/i===index/);
});
