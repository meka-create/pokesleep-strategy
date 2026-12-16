// Validate the entire worker response before allowing any form changes.
(function(root){
'use strict';
function combine(frames,keys,fileCount){
 const known=new Set(keys),seen=new Map();
 const integer=n=>Number.isSafeInteger(n)&&n>0;
 if(!Array.isArray(frames)||!frames.length||frames.length!==fileCount||
    known.size!==keys.length||!known.size)throw Error('response');
 let header=null;
 for(const {cards,bag} of frames){
  if(!Array.isArray(cards)||!cards.length||cards.length>known.size)throw Error('cards');
  if(bag!==null){
   if(!integer(bag.total)||!integer(bag.capacity)||bag.total>bag.capacity)throw Error('bag');
   if(header&&(bag.total!==header.total||bag.capacity!==header.capacity))throw Error('conflict');
   header=bag;
  }
  const inFrame=new Set();
  for(const {id,count} of cards){
   if(!known.has(id)||inFrame.has(id)||!integer(count)||count>999)throw Error('item');
   if(seen.has(id)&&seen.get(id)!==count)throw Error('conflict');
   inFrame.add(id);
   seen.set(id,count);
  }
 }
 const total=[...seen.values()].reduce((a,b)=>a+b,0);
 if(total>10000||(header?total!==header.total:seen.size!==known.size))throw Error('incomplete');
 return keys.map(id=>seen.get(id)??0);
}

function bind({inputs,snapshot,apply,prefix='stock-',state,validate}){
 const panel=document.querySelector('#'+prefix+'images');
 const picker=document.querySelector('#'+prefix+'files');
 const status=document.querySelector('#'+prefix+'status');
 const cancel=document.querySelector('#'+prefix+'cancel');
 const items=inputs.map(i=>({id:i.dataset.key,path:i.closest('.food').querySelector('img').getAttribute('src')}));
 const retry='食材を確認できません。バッグ全体を撮り直すか、手入力してください。';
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
     if(!data||data.error)throw Error('scan');
     const values=combine(data.frames,items.map(item=>item.id),files.length);
     if(validate&&!validate(values,data.frames))throw Error('capacity');
     stop();
     apply(values);
     panel.open=false;
     panel.querySelector('summary').focus({preventScroll:true});
    }catch{fail();}
   };
   cancel.hidden=false;
   status.textContent='読み取り中…';
   worker.postMessage({files,items});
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
