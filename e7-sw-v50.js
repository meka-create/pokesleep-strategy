/* App shell and versioned offline assets for the official project root. */
const CACHE='pokesleep-strategy-root-v197';
const IMAGE_FILES=Array.from({length:20},(_,i)=>
 'assets/ingredients/ingredient-'+String(i+1).padStart(2,'0')+'.png');
const APP_FILES=[
 'e7-stock-import.js','e7-stock-worker.js','e7-stock-features.json',
 'U2_Prep_Local_Ingredients_20261109_v50_E7.html',
 'U3_Strategy_UI_20261109_v50_E7.html',
 'U4_Box_Preview_20261109_v50_E7.html',
 'e7-select.css','e7-select.js','e7-feedback-v66.js','e7-feedback-v66.css','e7-event-delete-v71.js','e7-inventory-scope-v78.js',
 'e7-e1-core-v84.js','e7-footer-nav-v84.js','e7-f2-event-catalog-v1.js',
 '../src/master.js','../src/recipes.js','e7-master-v122.js','e7-recipes-v122.js','../f3/f3-prep-optimizer-v1.js','../f3/f3-stockpile-v120.js','../f3/f3-m3-event-v131.js','e7-prep-settings-v120.js','e7-f3-prep-goals-v88.js',
 '../f1/f1-b-legal-build-v2.js','../f1/f1-b-base-rates-v1.js',
 '../f1/f1-b-target-source-v1.json','../f1/f1-b-help-traits-v1.json',
 '../f3/f3-b-production-scenario-v1.js',
 '../f4/f4-chronological-core-v1.js','../f4/f4-f1b-roster-adapter-v1.js',
 '../f4/f4-b-game-week-v1.js','../f4/f4-collection-v197.js','../f4/f4-b-e7-readonly-v1.js',
 '../f4/f4-c-healer-policy-v100.js','../f4/f4-c-diverse-candidates-v125.js','../f4/f4-c-healer-search-v100.js',
 '../f1/f1-c-skill-values-v1.js','../f4/f4-c-cooking-skills-v102.js','../f4/f4-m1-lite-energy-v128.js',
  '../f4/f4-c-item-aware-rank-v101.js',
 '../f4/f4-c-stable-box-ids-v1.js','../f4/f4-c-auto-v112.js',
 '../f4/f4-c-real-storage-v112.js','../f5/f5-midweek-v119.js','../f4/f4-m2-meal-reserves-v129.js','../f4/f4-m2-pot-scenarios-v130.js','../f4/f4-m3-plan-alignment-v132.js','../f3/f3-m4-food-preference-v133.js','e7-f4c-integrated-v112.js','e7-proposal-worker.js',
 'e7-box-csv-v50.js','e7-ingredient-quantities-v79.js','e7-species-v59.js','e7-sprites-v59.js','e7-pokemon-detail-shared-v81.js','e7-pokemon-detail-shared-v81.css','e7-ingredient-size-v123.css','e7-m2-meal-reserves-v129.css','e7-box-individual-stats-v105.js','e7-box-detail-v60.js','e7-box-detail-v60.css','e7-unified-bridge-v51.js','icons/apple-touch-icon.png','icons/favicon-16.png','icons/favicon-32.png','icons/favicon.ico','icons/icon-192.png','icons/icon-512.png','icons/icon-header-96.png','icons/icon-maskable-192.png','icons/icon-maskable-512.png','e7-settings-v56.js','e7-settings-v56.css',
 'e7-icon-v50.svg',
 ...IMAGE_FILES
];
const FILES=['index.html','e7-manifest-v50.webmanifest',
 ...APP_FILES.map(file=>file.startsWith('../')?file.slice(3):'app/'+file)];
const allowed=new Set(FILES.map(x=>new URL(x,self.registration.scope).href));
// Internal to this release's cache. No network manifest or per-hit hashing.
const indexURL=new URL('index.html',self.registration.scope).href;
const proofURL=new URL('.installed-sha256',self.registration.scope).href;
async function digest(response){
 const hash=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll([...allowed].map(url=>new Request(url,{cache:'reload',redirect:'error'})));
  const hashes={};
  for(const url of allowed){
   const response=await cache.match(url);
   if(response?.status!==200||url===indexURL&&
     !(await response.clone().text()).includes('name="application-version" content="'+CACHE.split('-').pop()+'"'))
    throw Error('Incomplete release');
   hashes[url]=await digest(response);
  }
  await cache.put(proofURL,Response.json({release:CACHE,hashes}));
 })());
});
const repairs=new Map();
async function repair(cache,url){
 const proof=await (await cache.match(proofURL))?.json();
 if(proof?.release!==CACHE||!proof.hashes?.[url])return;
 async function verified(asset){
  const r=await fetch(asset,{cache:'no-store',redirect:'error'});
  if(r.status!==200||await digest(r.clone())!==proof.hashes[asset]){
   // Let the usual waiting worker take over only after existing tabs close.
   self.registration.update().catch(()=>{});
   return;
  }
  return r;
 }
 // Even identical version text is insufficient. Pin both the shell and
 // the requested bytes to the successful installation of this release.
 const shell=await verified(indexURL);
 if(!shell)return;
 const replacement=url===indexURL?shell:await verified(url);
 if(replacement&&!await cache.match(url))await cache.put(url,replacement);
}
async function recover(cache,url){
 if(!repairs.has(url)){
  repairs.set(url,repair(cache,url).finally(()=>repairs.delete(url)));
 }
 await repairs.get(url);
 return cache.match(url);
}
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('pokesleep-strategy-root-')&&key!==CACHE)
  .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const canonical=new URL(event.request.url);canonical.search='';canonical.hash='';
 // PWA start_url './' is a directory navigation, not '/index.html'.
 // Normalize it to the same precached shell; otherwise offline relaunch fails.
 if(canonical.href===self.registration.scope)
  canonical.href=new URL('index.html',self.registration.scope).href;
 if(!allowed.has(canonical.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE).catch(()=>null);
  // Serve the installed release as a unit while an update is waiting.
  // The browser activates the next worker after clients of this release close.
  const saved=cache&&await cache.match(canonical.href).catch(()=>null);
  if(saved)return saved;
  const restored=cache&&await recover(cache,canonical.href).catch(()=>null);
  return restored||new Response('通信を確認して再読込してください。復帰しない場合はすべての作戦室を閉じてから開き直してください。',
   {status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
 })());
});

self.addEventListener('message', event => {
 if(event.data?.type==='strategy-generation'){
  event.ports[0]?.postMessage('v197/2');
  return;
 }
 if (event.data?.type !== 'retire-legacy-cache' || !event.source?.url) return;
 const scope = new URL(self.registration.scope);
 const source = new URL(event.source.url);
 if (source.origin !== scope.origin ||
     (source.pathname !== scope.pathname && source.pathname !== scope.pathname + 'index.html')) return;
 const legacy = new URL('e7-preview/', scope);
 event.waitUntil((async () => {
  const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
  if (windows.some(client => {
   const url = new URL(client.url);
   return url.origin === legacy.origin && url.pathname.startsWith(legacy.pathname);
  })) return;
  const names = await caches.keys();
  await Promise.all(names.filter(name => /^pokesleep-strategy-e7-v[0-9]+-/.test(name))
   .map(name => caches.delete(name)));
 })());
});
