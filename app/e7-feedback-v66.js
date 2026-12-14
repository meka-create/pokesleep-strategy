/* E7 v67 shared feedback UI. Ordinary toasts are 1px above the visible footer. */
(()=>{
'use strict';
if(window.PokeUI)return;
const pending=[];let active=null,dialog=null,toastNode=null,toastTimer=0;
const $=id=>document.getElementById(id);
function ensureDialog(){
 if(dialog)return dialog;
 if(!document.body)return null;
 dialog=document.createElement('dialog');
 dialog.id='e7-feedback-dialog';
 dialog.setAttribute('aria-labelledby','e7-feedback-title');
 dialog.setAttribute('aria-describedby','e7-feedback-message');
 dialog.innerHTML=[
  '<div class="e7-feedback-inner">',
  '<h2 id="e7-feedback-title"></h2>',
  '<p id="e7-feedback-message"></p>',
  '<section id="e7-feedback-details" aria-labelledby="e7-feedback-details-title" hidden>',
  '<h3 id="e7-feedback-details-title"></h3>',
  '<ul id="e7-feedback-details-list" tabindex="0" aria-labelledby="e7-feedback-details-title"></ul>',
  '</section>',
  '<div class="e7-feedback-actions">',
  '<button type="button" id="e7-feedback-cancel">キャンセル</button>',
  '<button type="button" id="e7-feedback-ok">確認</button>',
  '</div></div>'
 ].join('');
 document.body.append(dialog);
 $('e7-feedback-cancel').addEventListener('click',()=>settle(false));
 $('e7-feedback-ok').addEventListener('click',()=>settle(true));
 dialog.addEventListener('cancel',e=>{e.preventDefault();settle(false);});
 dialog.addEventListener('click',e=>{if(e.target===dialog)settle(false);});
 return dialog;
}
function settle(accepted){
 if(!active)return;
 const current=active;active=null;
 if(dialog?.open)dialog.close();
 try{current.opener?.focus({preventScroll:true});}catch{}
 current.resolve(Boolean(accepted));
 queueMicrotask(display);
}
function display(){
 if(active||!pending.length)return;
 const modal=ensureDialog();
 if(!modal){
  document.addEventListener('DOMContentLoaded',display,{once:true});
  return;
 }
 active=pending.shift();
 active.opener=document.activeElement;
 $('e7-feedback-title').textContent=active.options.title||
  (active.type==='confirm'?'確認':'お知らせ');
 $('e7-feedback-message').textContent=active.message;
 // Optional read-only detail rows; plain text only (CSV fields are untrusted).
 // Clear between all queued confirmations so other callers remain unchanged.
 const details=active.options.details,section=$('e7-feedback-details'),list=$('e7-feedback-details-list');
 section.hidden=true;list.replaceChildren();$('e7-feedback-details-title').textContent='';
 if(Array.isArray(details?.rows)&&details.rows.length){
  $('e7-feedback-details-title').textContent=String(details.title??'');
  for(const row of details.rows){
   const li=document.createElement('li'),title=document.createElement('strong');
   title.textContent=String(row.title??'');li.append(title);
   for(const line of row.lines??[]){
    const value=document.createElement('span');value.textContent=String(line);li.append(value);
   }
   list.append(li);
  }
  section.hidden=false;list.scrollTop=0;
 }
 const cancel=$('e7-feedback-cancel'),ok=$('e7-feedback-ok');
 cancel.hidden=active.type!=='confirm';
 cancel.textContent=active.options.cancelText||'キャンセル';
 ok.textContent=active.options.okText||(active.type==='confirm'?'続ける':'閉じる');
 ok.dataset.danger=String(active.options.danger===true);
 modal.dataset.kind=active.type;
 modal.showModal();
 // Cancel is the default focus on destructive actions; never default to "delete".
 if(active.type==='confirm')cancel.focus();
 else ok.focus();
}
function request(type,message,options={}){
 return new Promise(resolve=>{
  pending.push({type,message:String(message??''),options,resolve,opener:null});
  display();
 });
}
function confirm(message,options={}){return request('confirm',message,options);}
async function alert(message,options={}){await request('alert',message,options);}
function ensureToast(){
 if(toastNode)return toastNode;
 if(!document.body)return null;
 toastNode=document.createElement('div');
 toastNode.id='e7-feedback-toast';
 toastNode.setAttribute('aria-atomic','true');
 toastNode.hidden=true;
 document.body.append(toastNode);
 return toastNode;
}
// The shell reserves footer height outside each child iframe, so an embedded
// toast needs only a 1px bottom offset. Standalone U2/U3/U4 pages keep their
// own footer and must measure its actual top edge (including safe-area inset).
function toastFooterOffset(){
 try{
  if(window.parent!==window&&window.frameElement?.matches('iframe.view'))return 1;
 }catch(e){/* Cross-origin parent: inspect only the visible local footer. */}
 const footer=document.getElementById('tabbar')||document.getElementById('e6-footer');
 if(footer&&footer.getClientRects().length&&
    getComputedStyle(footer).visibility!=='hidden'){
  return Math.max(1,window.innerHeight-footer.getBoundingClientRect().top+1);
 }
 return 1;
}
function toast(message,{error=false,duration=3000}={}){
 const node=ensureToast();
 if(!node){
  document.addEventListener('DOMContentLoaded',()=>toast(message,{error,duration}),{once:true});
  return;
 }
 clearTimeout(toastTimer);
 // A top-layer dialog would otherwise conceal a body-level toast.
 const open=[...document.querySelectorAll('dialog[open]')];
 const host=open.at(-1)||document.body;
 if(node.parentElement!==host)host.append(node);
 // Preserve modal toast placement. For a normal toast use the nearest
 // actually visible footer edge, not an extra hard-coded 86px allowance.
 if(host.tagName==='DIALOG')node.style.removeProperty('--e7-toast-bottom');
 else node.style.setProperty('--e7-toast-bottom',toastFooterOffset()+'px');
 node.textContent=String(message??'');
 node.dataset.error=String(error===true);
 node.setAttribute('role',error?'alert':'status');
 node.setAttribute('aria-live',error?'assertive':'polite');
 node.hidden=!message;
 if(message)toastTimer=setTimeout(()=>{node.hidden=true;toastTimer=0;},Math.max(1000,duration));
}
window.PokeUI=Object.freeze({confirm,alert,toast});
})();