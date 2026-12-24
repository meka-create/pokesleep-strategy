// One dedicated worker per selection. Only bundled references are fetched.
'use strict'
const range=n=>Array.from({length:n},(_,i)=>i)
function surface(w=691,h=1536){
 let c=new OffscreenCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true})
 g.fillStyle='white';g.fillRect(0,0,w,h);return g
}
function pixels(im,w=691,h=Math.round(im.height*w/im.width),bg='white'){
 let g=surface(w,h);g.fillStyle=bg;g.fillRect(0,0,w,h);g.drawImage(im,0,0,w,h)
 let d=g.getImageData(0,0,w,h).data
 return {w,h,d,at:(x,y,c=1)=>d[(y*w+x)*4+c]??255}
}
function runs(start,end,yes){
 let out=[],a=null
 for(let i=start;i<=end;i++){
  if(i<end&&yes(i)){a??=i}else if(a!==null){out.push([a,i]);a=null}
 }return out
}
function glyphs(p,x,y,w,h,white=false,cutoff=151){
 const ink=(i,j)=>white?p.at(i,j,2)>177:p.at(i,j)<cutoff
 const cols=runs(x,x+w,i=>range(h).some(k=>ink(i,y+k)))
 return cols.map(([l,r])=>{
  let rows=runs(y,y+h,j=>range(r-l).some(k=>ink(l+k,j)))
  return [l,rows[0][0],r-l,rows.at(-1)[1]-rows[0][0]]
 })
}
function badges(p){
 let list=[]
 // Four lanes in this viewport profile. Scan vertically, no item/row index.
 for(let x=139+(p.dx||0);x+30<p.w;x+=160){
  let rows=runs(0,p.h,y=>{for(let i=x-26;i<x+26;i++)if(p.at(i,y)<151)return true;return false})
  for(let [t,b] of rows){
   if(b-t<10||b-t>17)continue
   let y=Math.floor((t+b)/2),boxes=glyphs(p,x-26,t,52,b-t)
   if(boxes.length<1||boxes[0][0]<=x-26||boxes.at(-1)[0]+boxes.at(-1)[2]>=x+26)continue
   if(Math.abs(boxes[0][0]+boxes.at(-1)[0]+boxes.at(-1)[2]-2*x)>6)continue
   list.push({x,y,boxes})
  }
 }
 return list.sort((a,b)=>Math.abs(a.y-b.y)<4?a.x-b.x:a.y-b.y)
}
// Area sampling keeps the name, badge and colour descriptors independent of decoding size.
function vec(p,[x,y,w,h],W,H,type){
 let v=[]
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  let sum=[0,0,0]
  for(let u=0;u<3;u++)for(let t=0;t<3;t++){
   let X=x+Math.floor((i+(u+.5)/3)*w/W),Y=y+Math.floor((j+(t+.5)/3)*h/H)
   for(let c=0;c<(type==='rgb'?3:1);c++){
    sum[c]+=type==='rgb'?p.at(X,Y,c):type==='white'?p.at(X,Y,2):255-p.at(X,Y)
   }
  }
  for(let c=0;c<(type==='rgb'?3:1);c++)v.push(Math.round(sum[c]/9))
 }
 return Uint8Array.from(v)
}
const digit=(p,q,white)=>vec(p,q,10,14,white?'white':'ink')
const word=(p,{x,y},dy=0)=>vec(p,[x-109,y+30+dy,146,43],73,22)
const icon=(p,x,y,size)=>vec(p,[x-Math.floor(size/2),y-Math.floor(size/2),size,size],16,16,'rgb')
function rank(v,refs,abs=false){
 let scores={}
 for(let [key,r] of refs){
  let d=0
  for(let i=0;i<v.length;i++){let e=v[i]-r[i];d+=abs?Math.abs(e):e*e}
  d=abs?d/v.length:Math.sqrt(d/v.length)
  scores[key]=Math.min(scores[key]??Infinity,d)
 }
 let [[id,d],[,next]]=Object.entries(scores).sort((a,b)=>a[1]-b[1])
 return {id,d:+d.toFixed(2),gap:+(next-d).toFixed(2)}
}
function matchName(p,x,y,refs,length){
 return [-1,0,1].flatMap(dx=>[-1,0,1].map(dy=>
  rank(word(p,{x:x+dx,y},dy).subarray(0,length),refs))).sort((a,b)=>a.d-b.d)[0]
}
function inspect(p,z,R){
 let {x,y,boxes}=z
 let name=matchName(p,x,y,R.names)
 let image=rank(icon(p,x-37,y-51,90),R.icons)
 let numbers=boxes.map(q=>rank(digit(p,q),R.digits))
 // Retry only the glyph boundary. Both metrics must still agree on the original class.
 if(numbers.some(n=>n.d>54)){
  let t=Math.min(...boxes.map(q=>q[1])),b=Math.max(...boxes.map(q=>q[1]+q[3]))
  for(let cutoff of [165,180,135]){
   let other=glyphs(p,x-26,t-1,52,b-t+2,false,cutoff)
   if(other.length!==boxes.length)continue
   for(let i=0;i<other.length;i++){
    let q=other[i],orig=boxes[i],n=numbers[i]
    if(n.d<=54||n.gap<10||q.some((a,k)=>Math.abs(a-orig[k])>1))continue
    let w=digit(p,q),m=rank(w,R.digits)
    if(m.id===n.id&&m.d<=54&&m.gap>=10&&rank(w,R.digits,true).id===n.id)numbers[i]={...m,cutoff,initial:n.d}
   }
  }
 }
 let alt=boxes.map(q=>rank(digit(p,q),R.digits,true).id).join('')
 return {x,y,name,image,numbers,alt,raw:numbers.map(k=>k.id).join('')}
}
function totalDigit(v,refs){
 const raw=rank(v,refs)
 // Match white-on-orange ink to the contrast of the badge references.
 const corrected=v.map(a=>Math.round(Math.max(0,a-32)*.9))
 const n=rank(corrected,refs)
 if(raw.id!==n.id||n.d>88||n.gap<5)throw Error('total')
 if((raw.d>88||raw.gap<5)&&(n.d>45||n.gap<15||rank(corrected,refs,true).id!==n.id))throw Error('total')
 return n.id
}
// At 691px screen width, reject joined columns before resampling erases their span.
function checkTotalShape(w,h){
 if(w>18||w>1.2*h)throw Error('total')
}
// The tab underline gives the scroll origin. Both sides of a visible total are mandatory.
function header(p){
 let line,bar=[]
 for(let y=0;y<p.h;y++){
  let orange=i=>p.at(i,y,0)>232&&p.at(i,y,2)<120&&p.at(i,y)>120&&p.at(i,y)<220
  if(!line){
   let s=runs(0,Math.min(p.w,320),orange).find(([l,r])=>r-l>=205&&r-l<=220)
   if(s)line={x:s[0],y}
  }else if(y>line.y+30&&y<line.y+500){
   let center=line.x+363
   if(orange(center-57)&&orange(center+57)&&orange(center-47)&&orange(center+47))bar.push(y)
  }
 }
 if(!line)throw Error('tab')
 p.dx=line.x-28;p.top=line.y
 if(!bar.length)return null
 let y=Math.round((bar[0]+bar.at(-1))/2),x=line.x+363
 let boxes=glyphs(p,x-54,y-11,108,23,true)
 const refs=p.refs.digits.filter(([id])=>id!=='x')
 let raw=boxes.map(q=>{
  let [l,t,w,h]=q
  if(w<10&&h>=13&&p.at(l+1,t+2,2)<130&&p.at(l+w-2,t+h-3,2)<130&&p.at(l+1,t+h-2,2)>135&&p.at(l+w-2,t+2,2)>135)return 'x'
  checkTotalShape(w,h)
  return totalDigit(digit(p,q,true),refs)
 }).join('')
 if(!/^[1-9]\d*x[1-9]\d*$/.test(raw))throw Error('total')
 p.body=y+100
 let [total,capacity]=raw.split('x').map(Number)
 if(total>capacity)throw Error('total')
 return {total,capacity}
}
// A single orange scanline is not enough to establish the scroll boundary.
function footerTop(p){
 const orange=(x,y)=>p.at(x,y,0)>230&&p.at(x,y,2)<130&&p.at(x,y)>135
 let streak=0
 for(let j=Math.max(p.top+60,Math.floor(p.h*.7));j<p.h;j++){
  let hits=0
  for(let i=32;i<p.w;i+=68)if(orange(i,j)&&orange(i-12,j)&&orange(i+12,j))hits++
  streak=hits>=8?streak+1:0
  if(streak===6)return j-5
 }
 return null
}
function cardState(p,c,footer){
 const {x,y,name,image}=c
 const visible=y-p.top>105
 const goodIcon=image.d<29&&image.gap>10
 if((visible&&!goodIcon)||(goodIcon&&image.id!==name.id))throw Error('icon')
 // Leave 44px below the tab line for the fixed header (icon starts at y-96).
 // Include +/-1 name alignment, the badge search and the full 90px icon.
 const inside=x-110>=0&&x+38<=p.w&&y>=p.top+140&&footer!==null
 if(name.d<26&&name.gap>10)return inside&&y+74<=footer?'full':'normal'
 if(!inside||y+74<=footer)throw Error('name')
 // Exclude the footer shadow and the alignment margin from the 43px window.
 const rows=Math.floor((footer-y-36)*22/43)
 if(rows<12)throw Error('name')
 const length=rows*73
 const refs=p.refs.names.map(([id,v])=>[id,v.subarray(0,length)])
 const partial=matchName(p,x,y,refs,length)
 if(partial.id!==image.id||partial.d>=26||partial.gap<=10)throw Error('name')
 return 'edge'
}
function scan(im,R){
 let p=pixels(im),cards=[]
 p.refs=R
 const bag=header(p)
 const footer=footerTop(p)
 for(let z of badges(p)){
  if(z.y<p.top+16)continue
  let c=inspect(p,z,R),{numbers,raw,alt}=c
  const id=c.name.id
  let boxes=z.boxes
  if(boxes.slice(1).some(([l,t,w,h],i)=>h<10||w>12||l-boxes[i][0]-boxes[i][2]>6))throw Error('spacing')
  if(!/^x[1-9]\d{0,2}$/.test(raw)||raw!==alt||numbers.some(n=>n.d>54||n.gap<10))throw Error('digit')
  if(cards.some(k=>k.id===id))throw Error('repeat in frame')
  cards.push({x:z.x,y:z.y,id,raw,state:cardState(p,c,footer)})
 }
 // Independently look for unpaired dark neutral labels within the scroll area.
 let end=footer??p.h,begin=p.body??p.top+12
 // Detect the sort marker by colour continuity.
 for(let j=p.top+12;j<Math.min(p.h,(cards[0]?.y??p.top)-100);j++){
  let i=43+p.dx
  if(p.at(i,j,0)<95&&p.at(i,j)>145&&p.at(i,j,2)<155&&p.at(i,j+8,0)<95&&p.at(i,j+8)>145&&p.at(i,j+8,2)<155){
   begin=j+12
  }
 }
 for(let x=139+p.dx;x+30<p.w;x+=160){
  let lane=cards.filter(c=>c.x===x)
  for(let j=begin;j<end;j++){
   if(lane.some(c=>j>=c.y+27&&j<=c.y+77))continue
   let gray=0
   for(let i=x-107;i<x+36;i++){
    let m=p.at(i,j)
    if(m<132&&Math.abs(p.at(i,j,0)-m)<15&&Math.abs(p.at(i,j,2)-m)<15)gray++
   }
   if(gray>=24)throw Error('orphan label '+x+' '+j+' '+gray)
  }
 }
 if(!cards.length)throw Error('no cards')
 return {cards:cards.map(({id,raw,state})=>({id,state,count:Number(raw.slice(1))})),bag}
}

async function asset(path){
 const response=await fetch(path,{mode:'same-origin'})
 if(!response.ok)throw Error('reference')
 return response
}

async function references(items){
 const features=await (await asset('e7-stock-features.json')).json()
 const unpack=(group,size)=>Object.entries(group).map(([key,encoded])=>{
  const value=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
  if(value.length!==size)throw Error('feature')
  return [key,value]
 })
 const names=unpack(features.names,73*22),digits=unpack(features.digits,10*14),icons=[]
 if(items.length!==names.length||digits.length!==11)throw Error('master')
 const g=surface(150,150)
 for(const {id,path} of items){
  if(!Object.hasOwn(features.names,id)||!/^assets\/ingredients\/[\w-]+\.png$/.test(path))throw Error('item')
  const im=await createImageBitmap(await (await asset(path)).blob())
  try{
   // Match the translucent icon on its in-game background at several scales.
   for(const size of [78,88,98,108,118,128]){
    g.fillStyle='#fffae1'
    g.fillRect(0,0,150,150)
    g.drawImage(im,75-size/2,75-size/2,size,size)
    icons.push([id,icon(pixels(g.canvas,150),75,75,90)])
   }
  }finally{im.close()}
 }
 return {names,digits,icons}
}

// Protocol 2 has a distinct success envelope. Legacy clients cannot consume edge cards.
self.onmessage=async ({data})=>{
 const fail=(error,index)=>self.postMessage({protocol:2,error,index})
 try{
  if(data?.protocol!==2)return fail('load',null)
  const {items,files}=data
  const refs=await references(items),results=[]
  for(const file of files){
   const bitmap=await createImageBitmap(file)
   try{
    if(bitmap.height>bitmap.width*6||bitmap.width*bitmap.height>32000000)return fail('load',null)
    results.push(scan(bitmap,refs))
   }catch(e){
    return fail(e.message==='total'?'total':'food',results.length+1)
   }finally{bitmap.close()}
  }
  self.postMessage({protocol:2,results})
 }catch{
  fail('load',null)
 }
}
