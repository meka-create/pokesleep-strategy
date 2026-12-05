'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../e7-preview/e7-sw-v50.js'),'utf8');
const scope='https://example.org/pokesleep-strategy/e7-preview/';

function worker({cache,fetch}){
 const listeners={};
 vm.runInNewContext(source,{URL,Request,Response,fetch,
  caches:{open:async()=>cache},
  self:{registration:{scope},addEventListener:(type,fn)=>{listeners[type]=fn;},
   skipWaiting:async()=>{}}});
 return listeners;
}
function shellResponse(listeners){
 let output;
 listeners.fetch({request:new Request(scope+'?tab=prep'),
  respondWith(value){output=value;}});
 return output;
}
test('E7 recovers the online shell when the cached entry is missing',async()=>{
 const cache={match:async()=>undefined};
 const response=await shellResponse(worker({cache,fetch:async()=>new Response('new shell')}));
 assert.equal(await response.text(),'new shell');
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
 let requests;
 const cache={async addAll(entries){requests=entries;}};
 let install;
 worker({cache}).install({waitUntil(value){install=value;}});
 await install;
 assert(requests.some(request=>request.url===scope+'index.html'));
 assert(requests.every(request=>request.cache==='reload'));
});
