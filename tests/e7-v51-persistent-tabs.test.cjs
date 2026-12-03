'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const base=path.resolve(__dirname,'../e7-preview');
const read=name=>fs.readFileSync(path.join(base,name),'utf8');
const names=['U2_Prep_Local_Ingredients_20261109_v50_E7.html',
 'U3_Strategy_UI_20261109_v50_E7.html',
 'U4_Box_Preview_20261109_v50_E7.html'];
// v160 reviews U3 forecast style and disclosure; retain approved prep and Box pins.
const auditedSHA=['bf2980981e488aac524c687ece604e3610776198', '7ab7c9f5291118e9819c459cf87f2e43d952be89', '0ddb97205289026c1d719c3094fcdebff2651d42'];
const gitBlobSHA=text=>{
 const bytes=Buffer.from(text,'utf8');
 return crypto.createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0','utf8')).update(bytes).digest('hex');
};
test('E7 v53 midterm preserves production root and records F1–F6 as separate gates',()=>{
 const root=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
 assert.equal(gitBlobSHA(root),'65d5dc64dc757d24875418bd815983f73f6a9cd0',
  'Do not silently deploy E7 mock UI over the approved production root');
 const roadmap=fs.readFileSync(path.resolve(__dirname,'../development/ROADMAP_CURRENT.md'),'utf8');
 assert.match(roadmap,/E7 v53/);
 assert.match(roadmap,/F1–F6/);
 assert.match(roadmap,/実ゲーム精度/);
});
test('E7 v51 architecture: one persistent frame per tab, one common footer',()=>{
 const html=read('index.html');
 assert.equal((html.match(/class="view"/g)||[]).length,3);
 assert.equal((html.match(/id="tab-(?:plan|prep|box)"/g)||[]).length,3);
 assert.equal((html.match(/id="tabbar"/g)||[]).length,1);
 assert.match(html,/function activate\(tab/);
 assert.match(html,/function stampFor\(tab\)/);
 assert.doesNotMatch(html,/setDevClock|resetDev|devOpen|dev-clock|dev-reset/);
 assert.match(html,/new URLSearchParams\(location\.search\)\.get\('previewNow'\)/);
 assert.match(html,/searchParams\.set\('previewNow',p\)/);
 assert.match(html,/grid-template-columns:repeat\(3,1fr\)/);
 for(const x of ['tab-plan','tab-prep','tab-box'])assert.ok(html.includes('id="'+x+'"'));
 assert.match(html,/tab==='box'\?'global-box-v1':stamp\(\)/);
 assert.match(html,/views\[t\]\.hidden=!active/);
 assert.match(html,/if\(!s\.requested\)begin\(tab\)/);
 assert.match(html,/else if\(s\.ready\&\&\(s\.hard\|\|s\.stamp!==next\)\)reload\(tab\)/);
 assert.match(html,/views\[tab\]\.contentWindow\.location\.replace\(urlFor\(tab\)\)/);
 assert.match(html,/requestIdleCallback/);
 assert.match(html,/window\.addEventListener\('popstate'/);
 assert.match(html,/window\.addEventListener\('storage'/);
 assert.match(html,/document\.documentElement\.dataset\.activeTab=tab/);
 assert.doesNotMatch(html,/frame\.src=buildUrl\(tab\)/);
 for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
});
test('E7 v120 pins reviewed prep imports, integrated F4-C U3 and accepted Box',()=>{
 for(let i=0;i<names.length;i++){
  const s=read(names[i]);
  assert.ok(s.includes('<script src="e7-unified-bridge-v51.js"></script>'));
  assert.equal(gitBlobSHA(s),auditedSHA[i],'Unreviewed change to E7 protected UI: '+names[i]);
  for(const m of s.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g))
   new vm.Script(m[1]);
 }
 const prep=read(names[0]);
 assert.match(prep,/id="e7-v94-landscape-food-grid"/);
 assert.match(prep,/id="e7-v95-inventory-target-badge"/);
 assert.match(prep,/\.goal-grid \+ \.row\.total,\.actual-grid \+ \.row\.total\{margin-top:10px;padding-top:12px\}/);
 assert.match(prep,/\.actual-grid \.food\.needed \.food-media\{/);
 assert.match(prep,/aspect-ratio:5 \/ 4/);
 assert.match(prep,/id="e7-v80-square-food-grid"/);
 const strategy=read(names[1]),box=read(names[2]);
 assert.match(strategy,/__pokesleepE7ResetRevoked/);
 assert.match(strategy,/hasEnteredConditions/);
 assert.match(strategy,/restoredUnmodified/);
 assert.match(box,/const boxOptionalText=/);
 assert.match(box,/function validBox\(v\)/);
});
test('E7 v51 bridge navigates only trusted internal child pages; hides duplicated footer',()=>{
 const s=read('e7-unified-bridge-v51.js');
 assert.match(s,/if\(window\.parent===window\)return/);
 assert.match(s,/#e6-footer\{display:none!important\}/);
 assert.doesNotMatch(s,/e6-dev|data-e6-stage|devOpen|dev-clock|dev-reset/);
 assert.match(s,/event\.preventDefault\(\);event\.stopImmediatePropagation\(\)/);
 assert.match(s,/window\.parent\.postMessage\(\{protocol:'pokesleep-e7-v51'/);
 assert.match(s,/window\.addEventListener\('message'/);
 assert.match(s,/e\.origin!==location\.origin\|\|e\.source!==window\.parent/);
 assert.match(s,/new MutationObserver/);
 assert.match(s,/window\.dispatchEvent\(new Event\('pageshow'\)\)/);
 new vm.Script(s);
});
test('E7 v51 manifest uses a persistent app ID with start URL at fast shell',()=>{
 const m=JSON.parse(read('e7-manifest-v50.webmanifest'));
 assert.equal(m.start_url,'./');
 assert.equal(m.scope,'./');
 assert.equal(m.display,'standalone');
 assert.equal(m.id,'./U5_Integrated_20261109_v50_E7.html');
 assert.equal(m.name,'作戦室','Android installed app display name');
 assert.equal(m.short_name,'作戦室','Android home-screen label');
 assert.equal(m.icons.filter(x=>x.purpose==='maskable').length,2);
});
test('E7 v51 preview cache updates online and supports offline, independent of production root',()=>{
 const sw=read('e7-sw-v50.js');
 assert.match(sw,/pokesleep-strategy-e7-v84-shared-e1-footer/);
 assert.match(sw,/'index\.html'/);
 assert.match(sw,/'e7-unified-bridge-v51\.js'/);
 assert.match(sw,/fetch\(event\.request,\{cache:'no-store'\}\)/);
 assert.match(sw,/cache\.match\(canonical\.href\)\|\|Response\.error\(\)/);
 assert.doesNotMatch(sw,/scope:\s*'\/'/);
 new vm.Script(sw);
 const redirect=read('U5_Integrated_20261109_v50_E7.html');
 assert.match(redirect,/location\.replace\('\.\/'\+location\.search\+location\.hash\)/);
});

test('v155 normal event deletion revokes stale plan frames and old reset links remain non-destructive',()=>{
 const html=read('index.html'),plan=read(names[1]),prep=read(names[0]);
 const begin=plan.indexOf("$('#e7-event-delete').addEventListener('click'");
 const end=plan.indexOf("$('#e7-cal-prev')",begin);
 assert.ok(begin>0&&end>begin);
 const deletion=plan.slice(begin,end);
 assert.match(deletion,/PokeE7EventDeletion\.snapshot\(localStorage,selected/);
 assert.match(deletion,/PokeE7EventDeletion\.remove\(localStorage,before\)/);
 assert.ok(deletion.indexOf('window.__pokesleepE7ResetRevoked=true')<deletion.indexOf("action:'event-deleted'"));
 assert.match(html,/event\.data\.action==='event-deleted'/);
 assert.match(html,/state\[id\]\.hard=true/);
 assert.match(html,/activate\('plan',\{fromHistory:true\}\)/);
 assert.match(plan,/if\(window\.__pokesleepE7ResetRevoked\)return false/);
 assert.match(plan,/window\.addEventListener\('beforeunload',storeState\)/);
 for(const s of [plan,prep]){
  assert.doesNotMatch(s,/id="e6-dev"|data-e6-stage|id="e6-reset"|id="e6-dev-behavior"|id="e6-dev-css"/);
  const legacy=s.match(/<script id="e6-dev-reset-bootstrap">([\s\S]*?)<\/script>/)[1];
  assert.match(legacy,/旧形式の週一括初期化リンクは無効/);
  assert.doesNotMatch(legacy,/localStorage\.|PokeE7EventDeletion\.remove/);
 }
 assert.match(prep,/Date\.parse\(instant\)<start&&Date\.parse\(prev\.currentInventory\?\.savedAt/);
});

test('E7 v54 images: 40 placements reuse 20 real external PNGs; no embedded base64',()=>{
 const prep=read(names[0]);
 const entries=[...prep.matchAll(/<img class="pic" src="(assets\/ingredients\/ingredient-\d{2}\.png)" alt="" draggable="false" loading="lazy" decoding="async">/g)];
 assert.equal(entries.length,40,'Both ingredient grids must contain 20 icons');
 const unique=[...new Set(entries.map(x=>x[1]))];
 assert.equal(unique.length,20,'The same icon asset should be reused across both grids');
 assert.doesNotMatch(prep,/data:image\/png;base64,/);
 for(let i=1;i<=20;i++){
  const name='assets/ingredients/ingredient-'+String(i).padStart(2,'0')+'.png';
  assert.ok(unique.includes(name),'Missing icon in source: '+name);
  const png=fs.readFileSync(path.join(base,name));
  assert.ok(png.length>100&&png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),
   'Damaged PNG: '+name);
 }
});
test('E7 v54 first paint: child DOM-ready handshake is generation-guarded and load remains fallback',()=>{
 const shell=read('index.html'),bridge=read('e7-unified-bridge-v51.js'),sw=read('e7-sw-v50.js');
 assert.match(shell,/function finishReady\(tab,href,via\)/);
 assert.match(shell,/interactive-ready/);
 assert.match(shell,/target\.searchParams\.get\('e7Doc'\)!==String\(s\.loads\)/);
 assert.match(shell,/url\.searchParams\.set\('e7Doc',String\(state\[tab\]\.loads\)\)/);
 assert.match(shell,/document\.documentElement\.dataset\.e7ReadyVia=via/);
 assert.match(bridge,/addEventListener\('DOMContentLoaded',announceInteractive/);
 assert.match(bridge,/action:'interactive-ready'/);
 assert.match(sw,/\.\.\.IMAGE_FILES/);
 assert.match(sw,/if\(imageUrls\.has\(canonical\.href\)\|\|sharedRuntimeUrls\.has\(canonical\.href\)\)/);
 assert.match(sw,/const sharedRuntimeUrls=new Set/);
 assert.match(sw,/canonical\.href===self\.registration\.scope/);
 assert.match(sw,/canonical\.href=new URL\('index\.html',self\.registration\.scope\)\.href/);
 assert.match(sw,/cache\.match\(canonical\.href\)/);
});
