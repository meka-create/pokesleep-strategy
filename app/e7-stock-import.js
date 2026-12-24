// Validate the entire worker response before allowing any form changes.
(function(root){
'use strict';
const retry='画像を読み込めませんでした。選び直すか手入力してください。';
const shape=(obj,...keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
 Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
class ScanError extends Error {}
function response(data,count){
 if(data?.protocol!==2)throw Error('protocol');
 if(shape(data,'protocol','results'))return data.results;
 if(shape(data,'protocol','error','index')&&Number.isInteger(data.index)&&data.index>=1&&data.index<=count){
  const where=count>1?data.index+'枚目の':'';
  if(data.error==='total')throw new ScanError(where+'合計数が読めません。合計欄を撮り直してください。');
  if(data.error==='food')throw new ScanError(where+'食材が読み取れません。位置を変えて撮り直してください。');
 }
 throw Error('response');
}
function conflict(first,next){
 throw new ScanError(first+'枚目と'+next+'枚目の内容が異なります。同じ時点の画像を選択してください。');
}
function combine(frames,keys,fileCount){
 const known=new Set(keys),seen=new Map(),full=new Set(),edges=new Set();
 const integer=n=>Number.isSafeInteger(n)&&n>0;
 if(!Array.isArray(frames)||!frames.length||frames.length!==fileCount||
    known.size!==keys.length||!known.size)throw Error('response');
 let header=null,headerIndex,total=0;
 for(const [i,frame] of frames.entries()){
  if(!shape(frame,'cards','bag'))throw Error('frame');
  const {cards,bag}=frame;
  if(!Array.isArray(cards)||!cards.length||cards.length>known.size)throw Error('cards');
  if(bag!==null){
   if(!shape(bag,'total','capacity')||!integer(bag.total)||!integer(bag.capacity)||bag.total>bag.capacity)throw Error('bag');
   if(header&&(bag.total!==header.total||bag.capacity!==header.capacity))conflict(headerIndex,i+1);
   if(!header){header=bag;headerIndex=i+1;}
  }
  const inFrame=new Set();
  for(const card of cards){
   if(!shape(card,'id','count','state'))throw Error('card');
   const {id,count,state}=card;
   if(!known.has(id)||inFrame.has(id)||!integer(count)||count>999||
      !['normal','full','edge'].includes(state))throw Error('item');
   inFrame.add(id);
   const prior=seen.get(id);
   if(prior&&prior.count!==count)conflict(prior.index,i+1);
   if(!prior){seen.set(id,{count,index:i+1});total+=count;}
   if(state==='full')full.add(id);
   if(state==='edge')edges.add(id);
  }
 }
 // Per-frame uniqueness makes a full match necessarily a different frame.
 for(const id of edges)if(!full.has(id))throw new ScanError('下端の食材がすべて見える画像も一緒に選択してください。');
 if(total>10000)throw Error('range');
 if(header&&total!==header.total)throw new ScanError('合計が一致しません。同じ時点の食材一覧を最後まで選択してください。');
 if(!header&&seen.size!==known.size)throw new ScanError('バッグの合計数が見える画像も一緒に選択してください。');
 return keys.map(id=>seen.get(id)?.count??0);
}

function bind({inputs,snapshot,apply,prefix='stock-',state,validate}){
 const panel=document.querySelector('#'+prefix+'images');
 const picker=document.querySelector('#'+prefix+'files');
 const status=document.querySelector('#'+prefix+'status');
 const cancel=document.querySelector('#'+prefix+'cancel');
 const items=inputs.map(i=>({id:i.dataset.key,path:i.closest('.food').querySelector('img').getAttribute('src')}));
 let active=null;

 function stop(message='',failed=false){
  if(active){
   clearTimeout(active.timer);
   active.worker.terminate();
   active=null;
  }
  cancel.hidden=true;
  status.textContent=message;
  state?.(false,failed);
 }
 function start(files){
  stop();
  if(!files.length)return;
  try{
   const before=snapshot();
   state?.(true,false);
   const worker=new Worker('e7-stock-worker.js');
   const job={worker};
   active=job;
   const fail=()=>{if(active===job)stop(retry,true);};
   job.timer=setTimeout(fail,30000);
   worker.onerror=e=>{e.preventDefault();fail();};
   worker.onmessageerror=fail;
   worker.onmessage=({data})=>{
    if(active!==job)return;
    try{
     if(!panel.open||snapshot()!==before)return stop('入力や保存内容が変わったため、読み取りを中止しました。');
     const frames=response(data,files.length);
     const values=combine(frames,items.map(item=>item.id),files.length);
     if(validate&&!validate(values,frames))throw new ScanError('バッグ容量と設定を確認してください。');
     stop();
     apply(values);
     panel.open=false;
     panel.querySelector('summary').focus({preventScroll:true});
    }catch(e){
     if(e instanceof ScanError)stop(e.message,true);
     else fail();
    }
   };
   cancel.hidden=false;
   status.textContent='読み取り中…';
   worker.postMessage({protocol:2,files,items});
  }catch{stop(retry,true);}
 }
 picker.addEventListener('change',()=>{
  const files=Array.from(picker.files);
  picker.value='';
  start(files);
 });
 cancel.addEventListener('click',()=>stop());
 panel.addEventListener('toggle',()=>{if(!panel.open)stop();});
 window.addEventListener('pagehide',()=>stop());
 return stop;
}
root.PokeStockImport=Object.freeze({bind,combine});
})(globalThis);
