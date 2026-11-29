window.PokeSelect=(()=>{
'use strict';
const customMenus=new Map();let openSelect=null;
function refreshSelect(id){const item=customMenus.get(id);if(!item)return;
 const {native,button,menu}=item;menu.textContent='';const index=Math.max(0,native.selectedIndex);
 button.textContent=native.options[index]?.textContent||'選択';item.active=index;
 if(native.id.startsWith('e6-berry-'))button.dataset.berryType=native.value;
 [...native.options].forEach((opt,i)=>{
  const entry=document.createElement('button');entry.type='button';entry.className='custom-opt';entry.role='option';
  entry.id=id+'-option-'+i;entry.textContent=opt.textContent;entry.dataset.index=String(i);
  if(native.id.startsWith('e6-berry-'))entry.dataset.berryType=opt.value;
  entry.setAttribute('aria-selected',String(i===index));entry.tabIndex=-1;
  entry.addEventListener('pointermove',()=>{item.active=i;highlightOptions(item);});
  entry.addEventListener('click',()=>chooseOption(item,i));menu.append(entry);
 });highlightOptions(item);
}
function highlightOptions(item){[...item.menu.children].forEach((el,i)=>el.classList.toggle('active',i===item.active));
 const target=item.menu.children[item.active];if(target){item.button.setAttribute('aria-activedescendant',target.id);
  if(!item.menu.hidden)target.scrollIntoView({block:'nearest'});}}
function closeSelect(item,focus=false){if(!item)return;item.menu.hidden=true;item.button.setAttribute('aria-expanded','false');
 item.button.removeAttribute('aria-activedescendant');if(openSelect===item)openSelect=null;if(focus)item.button.focus();}
function openDropdown(item){if(openSelect&&openSelect!==item)closeSelect(openSelect);
 refreshSelect(item.native.id);const b=item.button.getBoundingClientRect();
 const remaining=window.innerHeight-b.bottom,itemTop=b.top;
 item.menu.classList.toggle('up',remaining<220&&itemTop>remaining);
 item.menu.hidden=false;item.button.setAttribute('aria-expanded','true');openSelect=item;
 highlightOptions(item);
}
function chooseOption(item,i){const opt=item.native.options[i];if(!opt)return;
 item.native.value=opt.value;item.native.dispatchEvent(new Event('change',{bubbles:true}));
 closeSelect(item);customMenus.get(item.native.id)?.button.focus();refreshSelect(item.native.id);
}
function buildSelect(id,label){const native=document.getElementById(id);native.hidden=true;native.tabIndex=-1;
 const wrapper=document.createElement('div');wrapper.className='custom-select';
 const button=document.createElement('button');button.type='button';button.className='custom-trigger';button.role='combobox';
 button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');button.setAttribute('aria-label',label);
 const menu=document.createElement('div');menu.className='custom-menu';menu.role='listbox';menu.hidden=true;menu.id=id+'-listbox';button.setAttribute('aria-controls',menu.id);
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
return {buildSelect,refreshSelect,closeSelect,customMenus};
})();
