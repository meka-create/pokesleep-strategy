'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'app',file),'utf8');
const script=read('e7-stock-worker.js'),ui=read('e7-stock-import.js');
const worker={self:{}};
vm.runInNewContext(script,worker);
const refs=Object.entries(JSON.parse(read('e7-stock-features.json')).digits)
 .map(([id,data])=>[id,Buffer.from(data,'base64')]);

// Hand-drawn 10x14 sevens, not sampled from the recognition references.
function pixels(text){
 const at=(x,y,c=1)=>{
  const orange=[255,170,32][c];
  if(x>=28&&x<242&&y===5)return orange;
  if(x<321||x>=460||y<60||y>=99)return 255;
  const i=Math.floor((x-391+6)/13+(text.length-1)/2);
  const col=x-(391+(i-(text.length-1)/2)*13)+5,row=y-73;
  if(row<0||row>=14)return orange;
  if(text[i]==='/'&&Math.abs(col-(8-row*.5))<=.8)return 255;
  if(text[i]==='7'&&col>=0&&col<10&&(row<2||Math.abs(col-(9-(row-1)*.5))<=1))return 235;
  return orange;
 };
 return {w:691,h:120,at,refs:{digits:refs}};
}
test('J: real tab, orange strip, slash, glyphs and rank on both sides',()=>{
 for(const text of ['7/7','7/77','77/777','777/777']){
  const bag=worker.header(pixels(text));
  assert.equal(bag.total+'/'+bag.capacity,text);
 }
 for(const text of ['77/7','7//7','777','/7','7/',''])assert.throws(()=>worker.header(pixels(text)),/total/);
});
test('J: rank boundaries, high confidence disagreement and rescue require both metrics',()=>{
 const run=(raw,n,abs='7')=>{
  const scores=[{id:'7',d:88,gap:5,...raw},{id:'7',d:45,gap:15,...n},{id:abs}];
  const host={self:{}};
  vm.runInNewContext(script,host);
  host.rank=(v,r,l1)=>{
   assert.deepEqual(Array.from(v),scores.length===3?[0,32,33,255]:[0,0,1,201]);
   assert.equal(!!l1,scores.length===1);
   return scores.shift();
  };
  return host.totalDigit(Uint8Array.of(0,32,33,255),[]);
 };
 assert.equal(run({},{d:88,gap:5},'2'),'7');
 assert.equal(run({d:88.01},{}),'7');
 assert.equal(run({gap:4.99},{}),'7');
 for(const args of [[{id:'2'},{}],[{},{id:'2'}],[{},{gap:4.99}],[{},{d:88.01}],
  [{gap:4.99},{gap:14.99}],[{d:89},{d:45.01}],[{d:89},{},'2']])
  assert.throws(()=>run(...args),/total/);
});
test('D: reject isolated, narrow, broken and misplaced footer evidence',()=>{
 const footer=(row,xOK=()=>true)=>worker.footerTop({top:10,w:691,h:1000,
  at:(x,y,c=1)=>row(y)&&xOK(x)?[255,170,32][c]:255});
 assert.equal(footer(y=>y>=890),890);
 for(const yes of [y=>y===890,y=>y>=890&&y<895,y=>y%3!==0,y=>y<600])assert.equal(footer(yes),null);
 assert.equal(footer(y=>y>=890,x=>x<400),null);
 assert.equal(footer(y=>y>=890,x=>x%68===32),null);
});
test('D: only full icon and complete name window qualify, even for a strong normal match',()=>{
 const card={x:139,y:500,name:{id:'milk',d:15,gap:11},image:{id:'milk',d:28,gap:11}};
 const state=(footer,top=350,change={})=>worker.cardState({w:691,top},{...card,...change},footer);
 assert.equal(state(574),'full');
 assert.equal(state(573),'normal');
 assert.equal(state(null),'normal');
 assert.equal(state(580,400),'normal');
 assert.equal(state(580,361),'normal');
 assert.equal(state(580,350,{x:109}),'normal');
 for(const image of [{id:'egg',d:10,gap:30},{id:'milk',d:29,gap:11},{id:'milk',d:28,gap:10}])
  assert.throws(()=>state(574,350,{image}),/icon/);
});
test('D: re-rank a visible word prefix only at a verified lower edge',()=>{
 const name={id:'milk',d:40,gap:15},image={id:'milk',d:12,gap:20};
 const names=[['milk',new Uint8Array(73*22).fill(60)],['egg',new Uint8Array(73*22).fill(140)]];
 const state=(end,ink,id='milk')=>worker.cardState({w:691,top:350,refs:{names},at:()=>255-ink},
  {x:139,y:500,name:{...name,id},image},end);
 assert.throws(()=>state(560,60,'egg'),/icon/);
 assert.equal(state(560,60),'edge');
 for(const args of [[559,60],[null,60],[574,60],[560,140],[560,0]])
  assert.throws(()=>state(...args),/name/);
});
const host={};
vm.runInNewContext(ui,host);
const frame=(state,count=8)=>({cards:[{id:'milk',count,state}],bag:{total:8,capacity:800}});
const combine=(...frames)=>Array.from(host.PokeStockImport.combine(frames,['milk','egg'],frames.length));
test('D: source in either order; no self, circular, clipped or contradictory confirmation',()=>{
 const a=frame('edge'),b=frame('full');
 for(const list of [[a,b],[b,a],[a,a,b,b]])assert.deepEqual(combine(...list),[8,0]);
 for(const list of [[a],[a,a],[frame('normal'),a]])assert.throws(()=>combine(...list),/下端/);
 assert.throws(()=>combine(a,frame('full',9)),/1枚目と2枚目/);
 assert.throws(()=>combine({cards:[...a.cards,...b.cards],bag:a.bag}),/item/);
});
test('D: reject missing states, impossible combinations and malformed records',()=>{
 const good=frame('full'),c=good.cards[0];
 for(const card of [{id:c.id,count:8},{...c,state:true},{...c,state:'unknown'},{...c,edge:true},
  {...c,count:Number.MAX_SAFE_INTEGER+1},{...c,id:'unknown'},null])
  assert.throws(()=>combine({...good,cards:[card]}),/item|card/);
 assert.throws(()=>combine({...good,bag:{total:8,capacity:Number.MAX_SAFE_INTEGER+1}}),/bag/);
 assert.throws(()=>host.PokeStockImport.combine([good],['milk'],2),/response/);
});
function binding(source=ui){
 const events={},nodes={},jobs=[],applied=[];
 const listener={addEventListener(k,f){events[k]=f;},querySelector(){return {focus(){}};}};
 for(const k of ['images','files','cancel','status'])nodes['#stock-'+k]={...listener,open:true,files:[{}]};
 const ctx={document:{querySelector:k=>nodes[k]},window:listener,setTimeout:()=>0,clearTimeout(){},
  Worker:class{postMessage(data){this.data=data;jobs.push(this);}terminate(){this.done=true;}}};
 vm.runInNewContext(source,ctx);
 ctx.PokeStockImport.bind({snapshot:()=>1,inputs:[{dataset:{key:'milk'},closest:()=>({querySelector:()=>({getAttribute:()=>''})})}],
  apply:v=>applied.push(v[0])});
 return {applied,start(n=1){nodes['#stock-files'].files=Array(n).fill({});events.change();return jobs.at(-1);},
  reply(data,n){const job=this.start(n);job.onmessage({data});assert(job.done);return nodes['#stock-status'].textContent;}};
}
test('E: malformed envelopes and indices fall back, indexed messages and success clear correctly',()=>{
 const b=binding(),results=[frame('full')];
 for(const obj of [null,{results},{protocol:1,results},{protocol:2,results,error:true},{protocol:2,results:[]},
  ...[0,2,1.5,'1',null].map(index=>({protocol:2,error:'food',index})),{protocol:2,error:'<b>',index:1}])
  assert.match(b.reply(obj),/選び直すか手入力/);
 for(const [error,word] of [['food','食材'],['total','合計数']])
  assert(b.reply({protocol:2,error,index:2},2).includes('2枚目の'+word));
 assert.match(b.reply({protocol:2,results:[frame('full'),frame('normal'),frame('full',5)]},3),/1枚目と3枚目/);
 assert.deepEqual(b.applied,[]);
 assert.equal(b.reply({protocol:2,results}),'');
 assert.deepEqual(b.applied,[8]);
});
test('Protocol: actual v207 and current bind/worker cannot accept mixed generations',async()=>{
 const old=file=>require('node:child_process').execFileSync('git',['show','08d57f7f6996d37291c74acb266f6b385ca07a9e:app/'+file],{cwd:root,encoding:'utf8'});
 for(const [client,service] of [[old('e7-stock-import.js'),script],[ui,old('e7-stock-worker.js')]]){
  const b=binding(client),job=b.start();
  const w={self:{postMessage:data=>job.onmessage({data})},createImageBitmap:()=>({width:1,height:1,close(){}})};
  vm.runInNewContext(service,w);
  w.references=()=>({});
  w.scan=()=>frame('edge');
  await w.self.onmessage({data:job.data});
  assert(job.done);
  assert.deepEqual(b.applied,[]);
 }
});

// Fixed blue-channel samples from synthetic bold numerals on orange.
// No font or screenshot needed at test time. The connected pair has no blank column.
const joined29=[24,'NIW91+Dh3c6LKR8fHx9KoNPg4dvAdh8freHh4eHh4eHgvT4fH2XN4eHh4eHh3ZkfreHh4eHh4eHh35kfSsfh4eHh4eHh4duAreDGcylcwuHh4cU8j9/h4c1qPq/g4eG7qqEpHx8faNXh4cxRtOHh3Y0fH0rJ4eHTHx8fHx8fUczh4cxRweHh24EfHx+04eHbHx8fHx8faNXh4chHweHh3YkfHx+t4eHbHx8fHx8fn+Dh4acfq+Hh4c1vH0e54eHhHx8fHx9u1OHh128fetvh4eHh4eHh4eHdHx8fH1bL4eHgph8fKa3g4eHh4eHh4eHbHx8fPr3h4eG9Ph8fHymU0eDg1JzB4eHWHx8+veDh4cFQHx8fHx8fHx8fH2PU4eHIH0q+4eHhwVAfHx8fHx8fHx8fKa3g4eGnVsTh4eC3Ph8fHx8fH6uyUClnuuDh4dNixuHh4eHh4eHh4eHBH63h4eHh4eHh3ZUfzOHh4eHh4eHh4eHBH63h4eHh4eHajR8fzOHh4eHh4eHh4eHBH6ba4eHdz59QHx8f'],seven=[11,'2+Hh4eHh4eHh4eHb4eHh4eHh4eHh4dvh4eHh4eHh4eHhHx8fHx8fbNTh4dofHx8fHx+n4eHhux8fHx8fY9Th4duBHx8fHx+m4OHhwzwfHx8fYtPh4dyKHx8fHx+f4OHhyUofHx8fVs/h4d+SHx8fHx+d4OHhz1YfHx8fUczh4eCdHx8fHx+S3+Hh02IfHx8fSsnh4eGnHx8fHx+S3+Hh1GwfHx8fSsfh4eGyHx8fHx+K3OHh2HMfHx8fHw=='],eight=[13,'Hx9KoNLe4eDVs1UfHx9u0+Hh4eHh4eHagh9RyuHh4eHh4eHh4dNigdvh4c9vH33V4eHdiZXh4eGtHx8freHh349/2+HhzWofH7Th4dRjSsfh4eHewZnV4d6ZHx951OHh4eHh4dR6Hx8fH4bb4eHh4eHhzmkfKavg4dW01eHh4eHPXI/e4d+SHzSP1eHh4J264eHbgR8fH4nd4eG+weHh3YkfHx+B2+Hhwa3h4eHRfSljwuHh4aV62uHh4eHh4eHh4dRpH5nd4eHh4eHh4daAHx8fZbTV4OHg06tVHx8='],faint7=[8,'vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8ICAgIFGuvLwgICAgh7u8tyAgIFGuvLyeICAgjLu8t2kgIFaxvLyeKCAgjLu8t2kgIFaxvLyeKCAgk7y8t2kgIF2yvLyeKCAgk7y8t2kgICC0vLyeKCAgIA=='];
function strip(...parts){
 const p=pixels(''),background=p.at;
 let x=339;
 const ink=new Map();
 for(const part of parts){
  if(part==='/'){
   for(let j=0;j<14;j++)for(let i=0;i<9;i++)
    if(Math.abs(i-(7-j*.5))<=.8)ink.set((73+j)*691+x+i,255);
   x+=10;
  }else{
   const [w,data]=part;
   Buffer.from(data,'base64').forEach((v,i)=>ink.set((70+Math.floor(i/w))*691+x+i%w,v));
   x+=w+1;
  }
 }
 p.at=(i,j,c=1)=>c===2?(ink.get(j*691+i)??background(i,j,c)):background(i,j,c);
 return p;
}
const numbers=refs.filter(([id])=>id!=='x');
function samples(p){
 return Array.from(worker.glyphs(p,337,69,108,23,true),q=>({
  width:q[2],v:worker.vec(p,q,10,14,'white')
 }));
}
test('Header: allow single glyphs through both shape limits, reject beyond either',()=>{
 for(const w of [17,18])assert.doesNotThrow(()=>worker.checkTotalShape(w,18));
 assert.throws(()=>worker.checkTotalShape(19,18),/total/);
 for(const w of [11,12])assert.doesNotThrow(()=>worker.checkTotalShape(w,10));
 assert.throws(()=>worker.checkTotalShape(13,10),/total/);
 const bag=worker.header(strip(seven,eight,'/',eight,eight));
 assert.equal(bag.total,78);
 assert.equal(bag.capacity,88);
});
for(const side of ['total','capacity'])test('Header: connected digits with rescued seven on '+side,()=>{
 const pair=[joined29,seven];
 const p=side==='total'?strip(...pair,'/',eight,eight):strip(seven,'/',...pair);
 const a=samples(p),i=side==='total'?0:2;
 assert.equal(a.length,side==='total'?5:4);
 assert.equal(a[i].width,24);
 // After normalization alone this region passes both reads as 3.
 assert.equal(worker.totalDigit(a[i].v,numbers),'3');
 const v=a[i+1].v;
 assert(worker.rank(v,numbers).gap<5);
 assert.equal(worker.totalDigit(v,numbers),'7');
 assert.throws(()=>worker.header(p),/total/);
});
test('J: reject a raw 2 conflicting with corrected 7 even when visible count is 2',async()=>{
 const p=strip(faint7,'/',eight),[{v}]=samples(p);
 const raw=worker.rank(v,numbers);
 assert(raw.id==='2'&&raw.d<=88&&raw.gap>=5);
 assert.equal(worker.rank(v.map(x=>Math.round(Math.max(0,x-32)*.9)),numbers).id,'7');
 const visible=frame('full',2);
 assert.deepEqual(combine({...visible,bag:{total:Number(raw.id),capacity:8}}),[2,0]);
 assert.throws(()=>worker.header(p),/total/);
 // Isolate file decoding and card extraction. Keep real header, protocol and bind.
 const b=binding(),job=b.start();
 const w={self:{postMessage:data=>job.onmessage({data})},createImageBitmap:()=>({width:691,height:120,close(){}})};
 vm.runInNewContext(script,w);
 w.references=()=>p.refs;
 w.scan=()=>({...visible,bag:w.header(p)});
 await w.self.onmessage({data:job.data});
 assert(job.done);
 assert.deepEqual(b.applied,[]);
});
