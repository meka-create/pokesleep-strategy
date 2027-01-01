'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../e7-sw-v50.js'),'utf8');
const scope='https://example.org/pokesleep-strategy/';

function worker({cache,fetch}){
 const listeners={};
 vm.runInNewContext(source,{URL,Request,Response,fetch,crypto:require('node:crypto').webcrypto,
  caches:{open:async()=>cache},
  self:{registration:{scope,update:async()=>{}},addEventListener:(type,fn)=>{listeners[type]=fn;},
   skipWaiting:async()=>{}}});
 return listeners;
}
function shellResponse(listeners){
 let output;
 listeners.fetch({request:new Request(scope+'?tab=prep'),
  respondWith(value){output=value;}});
 return output;
}
test('E7 refuses an unverified shell when the installation proof is unavailable',async()=>{
 const cache={match:async()=>undefined};
 const response=await shellResponse(worker({cache,fetch:async()=>new Response('new shell')}));
 assert.equal(response.status,503);
});
test('E7 serves one installed generation across network outages and deployment changes',async()=>{
 const cache={match:async url=>{
  assert.equal(url,scope+'index.html');
  return new Response('installed shell');
 }};
 for(const fetch of [async()=>{throw Error('offline');},async()=>new Response('',{status:503})]){
  const response=await shellResponse(worker({cache,fetch}));
  assert.equal(await response.text(),'installed shell');
 }
 const later=await shellResponse(worker({cache,fetch:async()=>new Response('new deployment')}));
 assert.equal(await later.text(),'installed shell');
 const missing=await shellResponse(worker({cache,fetch:async()=>new Response('',{status:404})}));
 assert.equal(await missing.text(),'installed shell');
});
test('install refreshes each precached URL even when the HTTP cache holds an older deployment',async()=>{
 const index=scope+'index.html',file=scope+'app/e7-proposal-worker.js';
 const shell='<meta name="application-version" content="v220">';
 let requests,install,content=shell;
 const data=new Map();
 const cache={
  async addAll(entries){
   requests=entries;
   for(const {url} of entries)data.set(url,new Response(url===index?shell:url));
  },
  async match(url){return data.get(url)?.clone();},
  async put(url,r){data.set(url,r);}
 };
 const fetch=async url=>new Response(url===index?content:url);
 const listeners=worker({cache,fetch});
 listeners.install({waitUntil(value){install=value;}});
 await install;
 assert(requests.some(request=>request.url===index));
 assert(requests.every(request=>request.cache==='reload'&&request.redirect==='error'));
 assert.equal(requests.length,93);
 for(const x of ['app/e7-alternative-meal.js','app/e7-stock-features.json','app/e7-stock-worker.js','f4/f4-b-game-week-v1.js'])
  assert(requests.some(r=>r.url===scope+x));
 for(const x of ['src/master.js','src/recipes.js','app/e7-icon-v50.svg','f3/f3-prep-optimizer-v1.js'])
  assert(!requests.some(r=>r.url===scope+x));
 const getWorker=()=>{
  let promise;
  listeners.fetch({request:new Request(file),respondWith(p){promise=p;}});
  return promise;
 };
 data.delete(index);
 content=shell+' '; // Same version, different bytes.
 assert.equal((await shellResponse(listeners)).status,503);
 assert(!data.has(index));
 assert.equal(await (await getWorker()).text(),file);
 content=shell;
 assert.equal(await (await shellResponse(listeners)).text(),shell);
 data.delete(file);
 content=shell.replace('220','221');
 assert.notEqual(content,shell);
 assert.equal((await getWorker()).status,503);
 assert(!data.has(file));
 content=shell;
 assert.equal(await (await getWorker()).text(),file);
 assert.equal(await data.get(file).text(),file);
});
