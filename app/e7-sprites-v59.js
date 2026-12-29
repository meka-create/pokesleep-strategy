(function spriteLibrary(root){
 'use strict';
 // Use verified local IDs; never guess special-form artwork from a national Pokédex number.
 const SPRITES='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
 const VARIANTS=new Map([
  ['ガーディ (ヒスイ)',10229],['ウインディ (ヒスイ)',10230],
  ['ストリンダー (ハイ)',849],['ストリンダー (ロー)',10184],
  ['ロコン (アローラ)',10103],['キュウコン (アローラ)',10104],['ウパー (パルデア)',10253],
  // PokeAPI: small, large, super forms; average uses base national dex sprite.
  ['バケッチャ (こだましゅ)',10027],['バケッチャ (ちゅうだましゅ)',710],
  ['バケッチャ (おおだましゅ)',10028],['バケッチャ (ギガだましゅ)',10029],
  ['パンプジン (こだましゅ)',10030],['パンプジン (ちゅうだましゅ)',711],
  ['パンプジン (おおだましゅ)',10031],['パンプジン (ギガだましゅ)',10032]
 ]);
 // Pokémon Sleep-only costumes have no dedicated PokéAPI art. Use the plain
 // species sprite exclusively for these verified costumes, never regional forms.
 const COSTUME_BASE=new Map([
  ['リオル (ホリデー)','リオル'],
  ['ピカチュウ (ホリデー)','ピカチュウ'],['ピカチュウ (ハロウィン)','ピカチュウ'],
  ['ピカチュウ (キャプテン)','ピカチュウ'],['イーブイ (ホリデー)','イーブイ'],
  ['イーブイ (ハロウィン)','イーブイ'],['タマザラシ (ホリデー)','タマザラシ']
 ]);
 const species=new Map((root.PokeMaster?.species||[]).map(p=>[p.name,p.id]));
 const CACHE='pokesleep-strategy-sprites-v1';
 const MAX_ACTIVE=3,GAP_MS=150,MAX_RETRIES=2;
 const loaded=new Map(),cachePending=new Map(),remoteJobs=new Map(),waiting=[];
 let active=0,lastStarted=0,timer=null;
 const observer=typeof root.IntersectionObserver==='function'
  ?new root.IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);enqueue(entry.target);}
   },{rootMargin:'220px 0px'}):null;
 const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function imageName(p){
  return String(p?.pokemon||'').normalize('NFKC').replace(/\s*\(/g,' (').trim();
 }
 function costume(p){
  const name=imageName(p);
  if(!COSTUME_BASE.has(name))return '';
  if(name.endsWith('(ハロウィン)'))return 'pumpkin';
  if(name==='タマザラシ (ホリデー)')return 'wreath';
  if(name.endsWith('(ホリデー)'))return 'hat';
  return name.endsWith('(キャプテン)')?'anchor':'';
 }
 function accessibleName(p){
  const label=p.nickname||p.pokemon;
  return p.nickname&&costume(p)&&!label.includes(p.pokemon)?label+'、'+p.pokemon:label;
 }
 function spriteUrl(p){
  const name=imageName(p);
  const id=name.includes('(')?(VARIANTS.get(name)||
    (COSTUME_BASE.has(name)?species.get(COSTUME_BASE.get(name)):undefined)):species.get(name);
  if(!Number.isInteger(id)||id<1)return '';
  return SPRITES+(p.shiny?'shiny/':'')+id+'.png';
 }
 function icon(p){
  const url=spriteUrl(p),fallback=safe(String(p?.pokemon||'?').slice(0,1));
  const mark=costume(p);
  return '<span class="poke-art'+(url?'':' is-fallback')+'"'+
    (mark?' data-costume="'+mark+'"':'')+'>'+
    (url?'<img data-sprite-url="'+url+'" alt="" decoding="async" referrerpolicy="no-referrer">':'')+
    '<span class="poke-art-fallback" aria-hidden="true">'+fallback+'</span></span>';
 }
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function retryDelay(response,attempt){
  const header=response?.headers?.get('Retry-After');
  let ms=NaN;
  if(header){const secs=Number(header);ms=Number.isFinite(secs)?secs*1000:Date.parse(header)-Date.now();}
  return Number.isFinite(ms)&&ms>=0?Math.min(60000,Math.max(1000,ms)):1000*2**attempt;
 }
 // CacheStorage survives app termination. Never put a local hit into the
 // remote rate-limiter, even when this frame's in-memory Blob map is empty.
 function validBlob(blob){return blob?.size>0&&blob.size<=2*1024*1024&&blob.type.startsWith('image/');}
 async function readCached(url){
  if(loaded.has(url))return loaded.get(url);
  if(cachePending.has(url))return cachePending.get(url);
  if(typeof root.caches==='undefined')return null;
  const job=(async()=>{
   try{
    const cache=await root.caches.open(CACHE),hit=await cache.match(url);
    if(!hit)return null;
    if(hit.ok){
     const blob=await hit.blob();
     if(validBlob(blob)){
      const value=URL.createObjectURL(blob);loaded.set(url,value);return value;
     }
    }
    await cache.delete(url);
   }catch{}
   return null;
  })().finally(()=>cachePending.delete(url));
  cachePending.set(url,job);return job;
 }
 async function loadRemote(url){
  if(loaded.has(url))return loaded.get(url);
  for(let attempt=0;attempt<=MAX_RETRIES;attempt++){
   try{
    const response=await fetch(url,{mode:'cors',cache:'force-cache'});
    if(response.ok){
     const type=response.headers?.get('Content-Type')||'';
     if(!type.toLowerCase().startsWith('image/'))return null;
     const blob=await response.blob();
     if(!validBlob(blob))return null;
     if(typeof root.caches!=='undefined')try{
      const cache=await root.caches.open(CACHE);
      await cache.put(url,new Response(blob,{status:200,headers:{'Content-Type':blob.type}}));
     }catch{}
     const value=URL.createObjectURL(blob);loaded.set(url,value);return value;
    }
    if(response.status===404||response.status===400||response.status===403)return null;
    if(response.status!==429&&response.status<500)return null;
    if(attempt===MAX_RETRIES)return null;
    await pause(retryDelay(response,attempt));
   }catch{
    if(attempt===MAX_RETRIES)return null;
    await pause(1000*2**attempt);
   }
  }
  return null;
 }
 function apply(img,url){
  if(!img.isConnected)return;
  if(!url){img.dataset.spriteState='failed';return;}
  img.onload=()=>img.closest('.poke-art')?.classList.add('is-loaded');
  img.onerror=()=>{img.closest('.poke-art')?.classList.remove('is-loaded');img.dataset.spriteState='failed';};
  img.src=url;img.dataset.spriteState='loaded';
 }
 function connected(job){return [...job.images].some(img=>img.isConnected);}
 function finish(job,value){
  remoteJobs.delete(job.url);
  for(const img of job.images)apply(img,value);
 }
 function pump(){
  if(timer||active>=MAX_ACTIVE)return;
  while(waiting.length&&!connected(waiting[0])){
   remoteJobs.delete(waiting.shift().url);
  }
  if(!waiting.length)return;
  const delay=Math.max(0,lastStarted+GAP_MS-Date.now());
  timer=setTimeout(()=>{
   timer=null;
   if(active>=MAX_ACTIVE){pump();return;}
   const job=waiting.shift();
   if(!job)return;
   if(!connected(job)){remoteJobs.delete(job.url);pump();return;}
   if(loaded.has(job.url)){finish(job,loaded.get(job.url));pump();return;}
   active++;lastStarted=Date.now();
   Promise.resolve().then(()=>loadRemote(job.url)).then(res=>finish(job,res),()=>finish(job,null)).finally(()=>{active--;pump();});
   pump();
  },delay);
 }
 function queueRemote(img){
  if(!img.isConnected)return;
  const url=img.dataset.spriteUrl;
  if(loaded.has(url)){apply(img,loaded.get(url));return;}
  img.dataset.spriteState='queued';
  const existing=remoteJobs.get(url);
  if(existing){existing.images.add(img);return;}
  const job={url,images:new Set([img])};
  remoteJobs.set(url,job);waiting.push(job);pump();
 }
 async function enqueue(img){
  if(!img?.isConnected||img.dataset.spriteState)return;
  img.dataset.spriteState='checking';
  const local=await readCached(img.dataset.spriteUrl);
  if(!img.isConnected){delete img.dataset.spriteState;return;}
  if(local){apply(img,local);return;}
  queueRemote(img);
 }
 function enhance(container){
  if(!container||typeof fetch!=='function'||typeof URL.createObjectURL!=='function')return;
  for(const img of container.querySelectorAll('img[data-sprite-url]')){
   if(img.dataset.spriteState)continue;
   const cached=loaded.get(img.dataset.spriteUrl);
   if(cached){apply(img,cached);continue;}
   if(observer)observer.observe(img);else enqueue(img);
  }
 }
 root.PokeSprite={icon,enhance,spriteUrl,accessibleName};
})(window);
