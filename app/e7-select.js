window.PokeSelect=(()=>{
'use strict';
const customMenus=new Map();let openSelect=null;
const GAP=4,EDGE=4,MAX_HEIGHT=242;
let frame=0,observer=null;
function viewport(){
 const v=window.visualViewport;
 const left=v?.offsetLeft||0,top=v?.offsetTop||0;
 const right=left+(v?.width||document.documentElement.clientWidth);
 let bottom=top+(v?.height||window.innerHeight);
 // Direct U2/U3 preview has its own fixed footer; the unified shell
 // instead limits the child viewport and hides that footer.
 const footer=document.getElementById('e6-footer');
 if(footer?.getClientRects().length&&getComputedStyle(footer).position==='fixed'){
  const r=footer.getBoundingClientRect();
  if(r.top>top&&r.bottom>=bottom-1)bottom=Math.min(bottom,r.top);
 }
 return {left,top,right,bottom};
}
function triggerVisible(item){
 const b=item.button;
 return b.isConnected&&item.menu.isConnected&&b.getClientRects().length&&
  (!b.checkVisibility||b.checkVisibility({contentVisibilityAuto:true,visibilityProperty:true}))&&
  !b.closest('details:not([open])');
}
function placeMenu(item){
 if(!triggerVisible(item)){
  closeSelect(item);return false;
 }
 const b=item.button.getBoundingClientRect(),v=viewport();
 if(b.bottom<=v.top||b.top>=v.bottom||b.right<=v.left||b.left>=v.right){
  closeSelect(item);return false;
 }
 const width=Math.min(b.width,v.right-v.left-2*EDGE);
 if(width<=0){closeSelect(item);return false;}
 const m=item.menu;
 m.style.width=width+'px';
 m.style.left=Math.max(v.left+EDGE,Math.min(b.left,v.right-EDGE-width))+'px';
 const above=Math.max(0,b.top-GAP-v.top-EDGE);
 const below=Math.max(0,v.bottom-EDGE-b.bottom-GAP);
 const desired=Math.min(MAX_HEIGHT,m.scrollHeight+m.offsetHeight-m.clientHeight);
 const up=below<desired&&above>below;
 const height=Math.floor(Math.min(MAX_HEIGHT,up?above:below));
 if(height<=0){closeSelect(item);return false;}
 m.classList.toggle('up',up);
 m.style.maxHeight=height+'px';
 m.style.top=up?'auto':(b.bottom+GAP)+'px';
 m.style.bottom=up?(window.innerHeight-b.top+GAP)+'px':'auto';
 return true;
}
function schedulePlace(){
 if(!openSelect||frame)return;
 frame=requestAnimationFrame(()=>{
  frame=0;if(openSelect)placeMenu(openSelect);
 });
}
function observeOpen(item){
 if(typeof ResizeObserver!=='function')return;
 observer=new ResizeObserver(schedulePlace);
 for(let node=item.button;node;node=node.parentElement)observer.observe(node);
}
function stopObserving(){
 observer?.disconnect();observer=null;
 if(frame){cancelAnimationFrame(frame);frame=0;}
}
function refreshSelect(id){const item=customMenus.get(id);if(!item)return;
 const {native,button,menu}=item;
 if(!native.isConnected){closeSelect(item);customMenus.delete(id);return;}
 button.disabled=native.disabled;
 if(native.disabled&&openSelect===item)closeSelect(item);
 // A single-select may intentionally have no selection (e.g. identity
 // review). Never present its first candidate as already selected.
 menu.textContent='';const index=native.selectedIndex;
 button.textContent=native.options[index]?.textContent||'選択';item.active=Math.max(0,index);
 if(native.id.startsWith('e6-berry-')){
  button.dataset.berryType=native.value;
  if(native.disabled)button.setAttribute('aria-description',button.textContent+'。イベントの確定きのみ');
  else button.removeAttribute('aria-description');
 }
 [...native.options].forEach((opt,i)=>{
  const entry=document.createElement('button');entry.type='button';entry.className='custom-opt';entry.role='option';
  entry.id=id+'-option-'+i;entry.textContent=opt.textContent;entry.dataset.index=String(i);
  if(native.id.startsWith('e6-berry-'))entry.dataset.berryType=opt.value;
  entry.setAttribute('aria-selected',String(i===index));entry.tabIndex=-1;
  entry.addEventListener('pointermove',ev=>{if(ev.pointerType==='mouse'){item.active=i;highlightOptions(item,false);}});
  entry.addEventListener('click',()=>chooseOption(item,i));menu.append(entry);
 });
 if(openSelect===item&&!placeMenu(item))return;
 highlightOptions(item);
}
function highlightOptions(item,reveal=true){
 [...item.menu.children].forEach((el,i)=>el.classList.toggle('active',i===item.active));
 const target=item.menu.children[item.active];
 if(target&&!item.menu.hidden){
  item.button.setAttribute('aria-activedescendant',target.id);
  // scrollIntoView can scroll the parent card/page too. Reveal only
  // within the listbox, and never move the list on a touch gesture.
  if(reveal){
   const m=item.menu,r=m.getBoundingClientRect(),t=target.getBoundingClientRect();
   const top=r.top+m.clientTop,bottom=top+m.clientHeight;
   if(t.top<top)m.scrollTop+=t.top-top;
   else if(t.bottom>bottom)m.scrollTop+=t.bottom-bottom;
  }
 }
}
function closeSelect(item,focus=false){
 if(!item)return;
 if(item.menu.hasAttribute('popover')&&item.menu.matches(':popover-open'))item.menu.hidePopover();
 item.menu.hidden=true;item.button.setAttribute('aria-expanded','false');
 item.button.removeAttribute('aria-activedescendant');
 if(openSelect===item){openSelect=null;stopObserving();}
 if(focus&&item.button.isConnected)item.button.focus({preventScroll:true});
}
function openDropdown(item){
 if(openSelect)closeSelect(openSelect);
 refreshSelect(item.native.id);
 if(!item.button.isConnected||item.native.disabled)return;
 item.menu.hidden=false;
 item.menu.style.maxHeight=MAX_HEIGHT+'px';
 // The top layer bypasses overflow clipping and ancestor stacking
 // contexts without reparenting (berry colors and prep styles stay local).
 // Older browsers use fixed positioning with the same viewport bounds.
 if(item.menu.hasAttribute('popover'))item.menu.showPopover();
 openSelect=item;item.button.setAttribute('aria-expanded','true');
 if(!placeMenu(item))return;
 observeOpen(item);highlightOptions(item);
}
function chooseOption(item,i){const opt=item.native.options[i];if(!opt||item.native.disabled)return;
 // Close before change handlers can remove/rebuild a preparation row.
 closeSelect(item);
 item.native.value=opt.value;item.native.dispatchEvent(new Event('change',{bubbles:true}));
 customMenus.get(item.native.id)?.button.focus({preventScroll:true});refreshSelect(item.native.id);
}
function buildSelect(id,label){const native=document.getElementById(id);native.hidden=true;native.tabIndex=-1;
 const wrapper=document.createElement('div');wrapper.className='custom-select';
 const button=document.createElement('button');button.type='button';button.className='custom-trigger';button.role='combobox';
 button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');button.setAttribute('aria-label',label);
 const menu=document.createElement('div');menu.className='custom-menu';menu.role='listbox';menu.hidden=true;menu.id=id+'-listbox';button.setAttribute('aria-controls',menu.id);
 const previous=customMenus.get(id);if(previous)closeSelect(previous);
 if(typeof menu.showPopover==='function'&&typeof menu.hidePopover==='function')menu.setAttribute('popover','manual');
 const item={native,button,menu,active:0};customMenus.set(id,item);native.after(wrapper);wrapper.append(button,menu);refreshSelect(id);
 button.addEventListener('click',()=>{if(openSelect===item)closeSelect(item);else openDropdown(item);});
 button.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&openSelect===item){ev.preventDefault();closeSelect(item,true);return;}
  if(ev.key==='Tab'&&openSelect===item){closeSelect(item);return;}
  if(['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(ev.key)){
   ev.preventDefault();if(openSelect!==item){openDropdown(item);if(ev.key==='Enter'||ev.key===' ')return;}
   const count=item.native.options.length;if(!count)return;
   if(ev.key==='Home')item.active=0;else if(ev.key==='End')item.active=count-1;
   else if(ev.key==='ArrowDown')item.active=(item.active+1)%count;
   else if(ev.key==='ArrowUp')item.active=(item.active+count-1)%count;
   else{chooseOption(item,item.active);return;}
   highlightOptions(item);
  }
 });
 native.addEventListener('change',()=>refreshSelect(id));
}
document.addEventListener('pointerdown',event=>{if(openSelect&&!openSelect.button.parentNode.contains(event.target))closeSelect(openSelect);});
window.addEventListener('resize',schedulePlace);
window.visualViewport?.addEventListener('resize',schedulePlace);
window.visualViewport?.addEventListener('scroll',schedulePlace);
document.addEventListener('scroll',event=>{
 if(openSelect&&!openSelect.menu.contains(event.target))schedulePlace();
},true);
document.addEventListener('toggle',()=>{
 if(openSelect&&!triggerVisible(openSelect))closeSelect(openSelect);
 else schedulePlace();
},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)closeSelect(openSelect);});
window.addEventListener('pagehide',()=>closeSelect(openSelect));
new MutationObserver(()=>{
 // A redraw or collapsed details may detach/hide the current trigger.
 if(openSelect&&!triggerVisible(openSelect))closeSelect(openSelect);
 else if(openSelect)schedulePlace();
}).observe(document.documentElement,{childList:true,subtree:true});
return {buildSelect,refreshSelect,closeSelect,customMenus};
})();
