'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('e7-preview/e7-sprites-v59.js','utf8');
const prefix='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
const png=()=>({ok:true,blob:async()=>new Blob(['png'],{type:'image/png'})});
async function settle(){for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));}
function fixture(initial=new Map(),fetcher){
 const hits=[],requests=[],timers=[],applied=[];let clock=1000,serial=0;
 const cache={match:async u=>{hits.push(u);return initial.get(u);},put:async(u,r)=>initial.set(u,r),delete:async u=>initial.delete(u)};
 const root={PokeMaster:{species:[]},caches:{open:async name=>{assert.equal(name,'pokesleep-strategy-sprites-v1');return cache;}}};
 const ctx={window:root,Date:{now:()=>clock},URL:{createObjectURL:()=>('blob:test-'+(++serial))},Response,
  setTimeout(fn,delay){const t={fn,at:clock+delay};timers.push(t);return t;},
  fetch:async u=>{requests.push({u,at:clock});return fetcher?fetcher(u):{...png(),headers:{get:()=> 'image/png'}};}
 };
 vm.runInNewContext(source,ctx);
 function img(u){let src='';return {dataset:{spriteUrl:u},isConnected:true,closest:()=>({classList:{add(){},remove(){}}}),get src(){return src;},set src(v){src=v;applied.push(v);this.onload?.();}};}
 function show(...imgs){root.PokeSprite.enhance({querySelectorAll:()=>imgs});}
 async function tick(){assert(timers.length);timers.sort((a,b)=>a.at-b.at);const t=timers.shift();clock=t.at;t.fn();await settle();}
 return {img,show,tick,timers,hits,requests,applied};
}
test('v158 cold JS context: persistent normal and shiny hits bypass every remote timer',async()=>{
 const urls=Array.from({length:20},(_,i)=>prefix+(i+1)+'.png');
 const shiny=prefix+'shiny/1.png',cache=new Map([...urls,shiny].map(u=>[u,png()]));
 const f=fixture(cache,()=>{throw Error('offline');});
 const imgs=[...urls.map(f.img),f.img(urls[0]),f.img(shiny)];
 f.show(...imgs);await settle();
 assert(imgs.every(i=>i.src.startsWith('blob:')));
 assert.equal(imgs[0].src,imgs[20].src);assert.notEqual(imgs[0].src,imgs[21].src);
 assert.equal(f.hits.length,21);assert.equal(f.requests.length,0);assert.equal(f.timers.length,0);
 const reopened=fixture(cache,()=>{throw Error('offline');});
 const again=reopened.img(urls[0]);reopened.show(again);await settle();
 assert(again.src.startsWith('blob:'));assert.equal(reopened.timers.length,0);
});
test('v158 mixed hits/misses: cache hits do not wait behind a remote job; duplicate misses use one network slot',async()=>{
 const a=prefix+'1.png',b=prefix+'2.png',c=prefix+'3.png';
 const f=fixture(new Map([[a,png()]]));
 const imgs=[f.img(b),f.img(c),f.img(b),f.img(a)];
 f.show(...imgs);await settle();
 assert(imgs[3].src.startsWith('blob:'));assert.equal(f.requests.length,0);
 assert.equal(f.timers.length,1);
 await f.tick();await f.tick();
 assert.equal(f.requests.length,2);assert.equal(f.requests[0].u,b);assert.equal(f.requests[1].u,c);
 assert(f.requests[1].at-f.requests[0].at>=150);
 assert(imgs.every(i=>i.src.startsWith('blob:')));assert.equal(imgs[0].src,imgs[2].src);
 assert.equal(f.timers.length,0);
});
test('v158 cache failure is not a hit; 404 keeps fallback and is not persisted',async()=>{
 const a=prefix+'1.png',cache=new Map([[a,{ok:false}]]);
 const f=fixture(cache,()=>({ok:false,status:404}));
 const i=f.img(a);f.show(i);await settle();await f.tick();
 assert.equal(i.dataset.spriteState,'failed');assert.equal(i.src,'');
 assert.equal(cache.has(a),false);assert.equal(f.requests.length,1);
});
test('v158 disconnected cached candidate is not fetched or applied',async()=>{
 const a=prefix+'1.png',f=fixture(new Map([[a,png()]]));const i=f.img(a);
 f.show(i);i.isConnected=false;await settle();
 assert.equal(i.src,'');assert.equal(f.requests.length,0);assert.equal(f.timers.length,0);
});
