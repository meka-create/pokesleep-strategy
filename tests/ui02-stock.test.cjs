'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const ctx={};
vm.runInNewContext(read('app/e7-stock-import.js'),ctx);
const keys=['milk','egg','oil'];
const combine=(...frames)=>Array.from(ctx.PokeStockImport.combine(frames,keys,frames.length));
const frame=(counts,total,capacity=90)=>({
 cards:Object.entries(counts).map(([id,count])=>({id,state:'normal',count})),
 bag:total===undefined?null:{total,capacity}
});

test('UI02: equal overlap is idempotent and order invariant, including zero fill',()=>{
 const a=frame({milk:7},12),b=frame({egg:5,milk:7});
 assert.deepEqual(combine(a,b,a),[7,5,0]);
 assert.deepEqual(combine(b,a),[7,5,0]);
 assert.deepEqual(combine(b,frame({oil:2})),[7,5,2]);
 assert.throws(()=>combine(a));
 assert.throws(()=>combine(b));
});
test('UI02: totals alone cannot resolve disagreements or unsupported cards',()=>{
 const a=frame({milk:7,egg:5},12);
 for(const b of [frame({milk:5,egg:7}),frame({milk:7},13),frame({milk:7},12,91),
  frame({unknown:1}),frame({}),frame({milk:0}),frame({egg:5},12,11),
  {cards:[...a.cards,...a.cards],bag:null},null]){
  assert.throws(()=>combine(a,b));
  assert.throws(()=>combine(b,a));
 }
 for(const n of [0,-2,1.2,NaN,Infinity,'2',1000])assert.throws(()=>combine(frame({milk:n},n)));
 assert.throws(()=>ctx.PokeStockImport.combine([a],keys,2));
});
test('UI02: offline assets and descriptors match the inventory keys',()=>{
 const list=vm.runInNewContext(read('e7-sw-v50.js').split('const allowed=')[0]+'\nFILES');
 for(const file of ['import.js','worker.js','features.json'])assert.ok(list.includes('app/e7-stock-'+file));
 const refs=JSON.parse(read('app/e7-stock-features.json'));
 const html=read('app/U2_Prep_Local_Ingredients_20261109_v50_E7.html');
 const items=[...html.matchAll(/data-item="([^"]+)".*?src="([^"]+)".*?data-key="([^"]+)"/g)];
 assert.deepEqual(items.map(m=>m[1]).sort(),Object.keys(refs.names).sort());
 for(const [,id,src,key] of items){
  assert.equal(id,key);
  assert.ok(list.includes('app/'+src));
  assert.equal(Buffer.from(refs.names[id],'base64').length,73*22);
 }
 assert.equal(Object.keys(refs.digits).sort().join(''),'0123456789x');
 for(const d of Object.values(refs.digits))assert.equal(Buffer.from(d,'base64').length,140);
});
