'use strict';
// Independent E7 pre-F1 release guard: source-code checks, not a substitute
// for Android user acceptance or F1's later real-game model validation.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const exists=p=>fs.existsSync(path.join(root,p));
const html=[
 'index.html',
 'app/U2_Prep_Local_Ingredients_20261109_v50_E7.html',
 'app/U3_Strategy_UI_20261109_v50_E7.html',
 'app/U4_Box_Preview_20261109_v50_E7.html'
];
test('E7 publishing has a single deployment owner; preflight is read-only',()=>{
 const wf=read('.github/workflows/publish-app.yml');
 assert.match(wf,/^name: Verify F6 publication inputs/m);
 assert.match(wf,/^permissions:\s*\n\s+contents:\s+read/m);
 assert.doesNotMatch(wf,/actions\/(?:upload-pages-artifact|deploy-pages|configure-pages)@/);
 assert.doesNotMatch(wf,/^\s+(?:pages|id-token):\s+write/m);
 assert.doesNotMatch(wf,/^\s+(?:cp\s+-R\s+app|mkdir\s+-p\s+_site)/m);
 assert.match(wf,/node --test tests\/e7-pre-f1-publish-guard\.test\.cjs/);
 assert.match(read('.github/workflows/ci.yml'),/npm run check/);
 assert(!exists('.github/workflows/check.yml'),'duplicate full-regression workflow must not return');
 assert.match(read('.github/workflows/ci.yml'),/node scripts\/ci-scope\.mjs/);
 assert.match(read('.github/workflows/ci.yml'),/if: steps\.scope\.outputs\.mode == 'full'\s+run: npm run check/);
 for(const workflow of ['.github/workflows/ci.yml']){
  const source=read(workflow);
  assert.match(source,/python -m playwright install chromium/);
  assert.doesNotMatch(source,/playwright install --with-deps/);
 }
});
test('E7 offline installation precaches every local script, stylesheet and image',async()=>{
 const sw=read('e7-sw-v50.js');
 const icon='app/icons/icon-header-96.png';
 assert.match(sw,/new URL\(x,self\.registration\.scope\)/);
 assert.doesNotMatch(sw,/skipWaiting/);
 // Exercise the actual install and activation handlers, including a missing asset.
 const listeners={},scope='https://example.org/pokesleep-strategy/';
 let urls,proof,claims=0,missing=false;
 const cache={
  addAll:async requests=>{urls=requests.map(r=>r.url);},
  match:async url=>missing&&url===scope+icon?undefined:new Response(
   url===scope+'index.html'?read('index.html'):url),
  put:async (url,response)=>{proof=[url,await response.json()];}
 };
 require('node:vm').runInNewContext(sw,{URL,Request,Response,crypto:require('node:crypto').webcrypto,
  caches:{open:async()=>cache,keys:async()=>[]},
  self:{registration:{scope},clients:{claim:()=>claims++},addEventListener:(k,v)=>listeners[k]=v}});
 function invoke(type){
  let done;
  listeners[type]({waitUntil:p=>{done=p;}});
  return done;
 }
 await invoke('install');
 assert.equal(claims,0);
 assert.equal(urls.length,93);
 assert.equal(proof[0],scope+'.installed-sha256');
 assert.deepEqual(Object.keys(proof[1].hashes).sort(),[...urls].sort());
 await invoke('activate');
 assert.equal(claims,1);
 missing=true;proof=null;
 await assert.rejects(invoke('install'),/Incomplete release/);
 assert.equal(proof,null);
 assert.match(sw,/icons\/icon-header-96\.png/);
 assert.ok(sw.includes("'e7-inventory-scope-v78.js'"));
 const vm=require('node:vm');
 const files=new Set(vm.runInNewContext(sw.split('const allowed=')[0]+';FILES'));
 assert.deepEqual([...files].map(f=>scope+f).sort(),[...urls].sort());
 for(const f of html){
  assert(exists(f),f);
  assert(files.has(f),'not precached: '+f);
  const assets=[...read(f).matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)=["']([^"'#]+)["']/g)]
   .map(m=>m[1]).filter(u=>!/^https?:|^data:|^\//i.test(u));
  for(const u of assets){
   const asset=path.posix.normalize(path.posix.join(path.posix.dirname(f),u.split('?')[0]));
   assert(exists(asset),'not present: '+f+' -> '+asset);
   assert(files.has(asset),'not precached: '+f+' -> '+asset);
  }
 }
 for(let i=1;i<=20;i++)assert(files.has('app/assets/ingredients/ingredient-'+String(i).padStart(2,'0')+'.png'));
 assert(files.has(icon));
});
test('E7 shows one selected event across three tabs, not a Box-only subtitle',()=>{
 const bridge=read('app/e7-unified-bridge-v51.js');
 const plan=read('app/U3_Strategy_UI_20261109_v50_E7.html');
 assert.match(bridge,/const isEventTab=\/\^U\[234\]_\//);
 assert.match(bridge,/const result=plan\?\.__e7CurrentEventHeader\?\.\(\)/);
 assert.match(bridge,/caption\.textContent=name\|\|'for Pokémon Sleep'/);
 assert.match(bridge,/calendar\.toggleAttribute\('hidden',!name\)/);
 assert.match(plan,/window\.__e7CurrentEventHeader=\(\)=>/);
 assert.match(bridge,/icon\.src='icons\/icon-header-96\.png'/);
 const manifest=JSON.parse(read('e7-manifest-v50.webmanifest'));
 assert.equal(manifest.icons[0].src,'app/icons/icon-192.png');
});
test('E7 confirms destructive actions with custom UI, not native browser dialogs',()=>{
 for(const file of html.concat('app/e7-settings-v56.js')){
  const s=read(file);
  const native=/(?<![\w.])(?:window\.)?(?:alert|confirm|prompt)\s*\(/g;
  const matches=[...s.matchAll(native)].filter(m=>!s.slice(Math.max(0,m.index-10),m.index).includes('PokeUI.'));
  assert.equal(matches.length,0,'native dialog remains in '+file);
 }
 const feedback=read('app/e7-feedback-v66.js');
 assert.match(feedback,/function confirm\(message,options=\{\}\)/);
 assert.match(feedback,/if\(active\.type==='confirm'\)cancel\.focus\(\)/);
 assert.match(read('app/e7-feedback-v66.css'),/bottom:var\(--e7-toast-bottom,1px\)/);
});

test('v157: entire precache manifest and installed-app icons exist, not only direct HTML imports',()=>{
 const vm=require('node:vm'),source=read('e7-sw-v50.js');
 const sandbox={URL,self:{registration:{scope:'https://example.test/app/'},addEventListener(){}}};
 vm.runInNewContext(source+';globalThis.auditFiles=FILES;',sandbox,{filename:'e7-sw-v50.js'});
 const files=Array.from(sandbox.auditFiles);
 assert.equal(new Set(files).size,files.length,'duplicate precache paths');
 assert(files.length===93,'do not silently drop the supported offline files');
 for(const id of ['energy-state','week-comparison','energy-anchor'])
  assert(files.includes('f4/f4-'+id+'.js'),'missing individual forecast asset '+id);
 for(const rel of files){
  const file=path.resolve(root,rel);
  assert(file.startsWith(root+path.sep),'asset outside repository: '+rel);
  assert(fs.statSync(file).isFile()&&fs.statSync(file).size>0,'missing or empty: '+rel);
 }
 const manifest=JSON.parse(read('e7-manifest-v50.webmanifest'));
 // Match the service worker's cache key: versioned manifest icon URLs
 // deliberately carry query strings, but must resolve to a precached file.
 const scope='https://example.test/app/';
 const cacheKey=rel=>{
  const url=new URL(rel,scope);url.search='';url.hash='';return url.href;
 };
 const precached=new Set(files.map(cacheKey));
 for(const icon of manifest.icons)
  assert(precached.has(cacheKey(icon.src)),'manifest icon not precached: '+icon.src);
 for(let i=1;i<=20;i++)assert(files.includes('app/assets/ingredients/ingredient-'+String(i).padStart(2,'0')+'.png'));
});
