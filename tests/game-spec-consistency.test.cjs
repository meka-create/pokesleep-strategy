'use strict';
// Cross-check independent game data owners. Do not derive a new game's
// expected values from this test: see development/GAME_UPDATE_CHECKLIST.md.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const file=p=>path.join(root,p);
const read=p=>fs.readFileSync(file(p),'utf8');
const json=p=>JSON.parse(read(p));
const masterFile='app/e7-master-v122.js',recipeFile='app/e7-recipes-v122.js';
const u2='app/U2_Prep_Local_Ingredients_20261109_v50_E7.html';
const u3='app/U3_Strategy_UI_20261109_v50_E7.html';
const u4='app/U4_Box_Preview_20261109_v50_E7.html';
const store='f4/f4-c-real-storage-v112.js',settings='app/e7-settings-v56.js';
const roster='f4/f4-f1b-roster-adapter-v1.js',production='f3/f3-b-production-scenario-v1.js';
const legalFile='f1/f1-b-legal-build-v2.js',autoFile='f4/f4-c-auto-v112.js';
const m1File='f4/f4-m1-lite-energy-v128.js',catalog='app/e7-f2-event-catalog-v1.js';
const features='app/e7-stock-features.json',sw='e7-sw-v50.js';
// Load complete, known project modules in the same way as the unit tests.
// Extracted expressions and data are never executed.
function load(p,globalName){
 const context={module:{exports:{}},window:{}};
 vm.runInNewContext(read(p),context,{filename:p,timeout:10000});
 return globalName?context.window[globalName]:context.module.exports;
}
const master=load(masterFile),names=Object.values(master.ingredients),codes=Object.keys(master.ingredients);
const legal=load(legalFile),snapshot=json('f1/f1-b-target-source-v1.json');
function check(where,id,actual,expected){
 if(!Object.is(actual,expected))assert.fail(where+' ['+id+'] expected '+JSON.stringify(expected)+' actual '+JSON.stringify(actual));
}
function unique(where,items){
 const seen=new Set();
 for(const id of items){
  if(typeof id!=='string'||!id.trim())check(where,'name/id',id,'nonempty string');
  if(seen.has(id))check(where,id,'duplicate','unique');
  seen.add(id);
 }
}
function series(where,actual,expected){
 if(!Array.isArray(actual))check(where,'sequence',actual,'array');
 for(let i=0;i<Math.max(actual.length,expected.length);i++)
  check(where,(expected[i]??actual[i])+' @'+i,actual[i],expected[i]);
}
function members(where,actual,expected){
 unique(where,actual);
 const have=new Set(actual),want=new Set(expected);
 for(const id of want)check(where,id,have.has(id),true);
 for(const id of have)check(where,id,want.has(id),true);
}
function positive(where,id,value){
 if(!Number.isSafeInteger(value)||value<=0)check(where,id,value,'positive integer');
}
function one(p,key,re,source=read(p)){
 const matches=[...source.matchAll(re)];
 check('declaration '+p,key,matches.length,1);
 return matches[0][1];
}
function literals(p,key,body){
 if(!/^\s*'[^'\\]+'(?:\s*,\s*'[^'\\]+')*\s*,?\s*$/.test(body))
  check('literal list '+p,key,body,'quoted string list');
 return [...body.matchAll(/'([^']+)'/g)].map(m=>m[1]);
}
function list(p,key){
 const expression=one(p,key,new RegExp('\\b'+key+'\\s*=\\s*([^;]+);','g'));
 const body=/^\[([^\]]+)\]$/.exec(expression)??
  /^(?:new Set|Object\.freeze)\(\[([^\]]+)\]\)$/.exec(expression);
 if(!body)check('list '+p,key,expression,'array or Set');
 return literals(p,key,body[1]);
}
function feature(where,id,text,size){
 const bytes=Buffer.from(text??'','base64');
 check(where,id,bytes.length,size);
 check(where,id+' canonical base64',bytes.toString('base64')===text,true);
}
test('food codes, display order, recognition names and digits',()=>{
 unique('food '+masterFile,codes);
 unique('food names '+masterFile,names);
 // Retain evidence of repeated source keys that an object loader would collapse.
 const raw=one(masterFile,'ingredients',/"ingredients":\{([^{}]*)\}/g);
 series('food '+masterFile+' keys',[...raw.matchAll(/"([^"]+)"\s*:/g)].map(m=>m[1]),codes);
 members('strength '+masterFile,Object.keys(master.strength),codes);
 for(const id of codes)positive('strength '+masterFile,id,master.strength[id]);
 const stock='f3/f3-stockpile-v120.js',core='f4/f4-chronological-core-v1.js',
  reserve='f4/f4-m2-meal-reserves-v129.js',bridge='f4/f4-b-e7-readonly-v1.js';
 for(const [p,actual] of [[production,load(production).CODES],[stock,load(stock).FOODS],
  [bridge,list(bridge,'FOODS')],[core,load(core).FOOD],[roster,list(roster,'FOOD')],[reserve,load(reserve).FOOD]])
  series('food '+p,actual,codes);
 const e1='app/e7-e1-core-v84.js',detail='app/e7-pokemon-detail-shared-v81.js';
 series('food '+e1,load(e1,'PokeE7E1').INGREDIENT_NAMES,names);
 series('food '+detail,list(detail,'FOOD_NAMES'),names);
 const f=json(features),digits=[...'0123456789x'];
 members('recognition '+features,Object.keys(f.names),codes);
 members('digits '+features,Object.keys(f.digits),digits);
 for(const id of codes)feature(features,id,f.names[id],1606);
 for(const id of digits)feature(features,id,f.digits[id],140);
});

// Observe the real install request list with an in-memory cache. No fetch.
async function precache(){
 let install,pending,paths;
 const scope='https://local.invalid/',stop=new Error('list captured');
 const cache={addAll(requests){paths=Array.from(requests,r=>r.url.slice(scope.length));throw stop}};
 vm.runInNewContext(read(sw),{URL,Request,caches:{open:async()=>cache},
  self:{registration:{scope},addEventListener(type,fn){if(type==='install')install=fn}}},{filename:sw});
 install({waitUntil(p){pending=p}});
 await assert.rejects(pending,e=>e===stop);
 return paths;
}
function cells(kind){
 const grid=one(u2,kind,new RegExp('<div class="grid '+kind+'-grid">([\\s\\S]*?)</div><div class="row total">','g'));
 return grid.split(/(?=<(?:label|div) class="food[ "])/).slice(1).map((html,i)=>{
  const get=re=>one(u2,kind+' '+codes[i],re,html);
  const row={name:get(/<span class="name">([^<]+)<\/span>/g),image:get(/<img [^>]*src="([^"]+)"/g)};
  if(kind==='actual'){
   row.item=get(/data-item="([^"]+)"/g);
   row.key=get(/data-key="([^"]+)"/g);
  }
  return row;
 });
}
test('U2 goal and stock pairs, numbered PNGs and offline inclusion',async()=>{
 const goal=cells('goal'),actual=cells('actual'),assets=await precache();
 for(const [name,rows] of [['goal',goal],['actual',actual]])
  series('food '+u2+' '+name,rows.map(x=>x.name),names);
 const folder='app/assets/ingredients/',images=[];
 for(const [i,id] of codes.entries()){
  const image='assets/ingredients/ingredient-'+String(i+1).padStart(2,'0')+'.png';
  check(u2+' data-item',id,actual[i].item,id);
  check(u2+' data-key',id,actual[i].key,id);
  check(u2+' goal',id,goal[i].image,image);
  check(u2+' stock',id,actual[i].image,image);
  const p='app/'+image;images.push(p);
  check('image '+p,id,fs.existsSync(file(p)),true);
  check('PNG '+p,id,fs.readFileSync(file(p)).toString('hex',0,8),'89504e470d0a1a0a');
  check('precache '+sw,id+' '+p,assets.includes(p),true);
 }
 members('image '+folder,fs.readdirSync(file(folder)).filter(x=>x.endsWith('.png')).map(x=>folder+x),images);
 members('precache '+sw,assets.filter(x=>x.startsWith(folder)),images);
});

function recipes(rows){
 const where='recipe '+recipeFile;
 unique(where,rows.map(r=>r.id));unique(where+' names',rows.map(r=>r.name));
 for(const r of rows){
  const id=r.id;
  if(!['curry','salad','dessert'].includes(r.type))check(where,id,r.type,'known category');
  for(const key of ['baseStrength','strength70'])positive(where,id+' '+key,r[key]);
  const ingredients=Object.entries(r.requirements??{});
  if(!ingredients.length||Array.isArray(r.requirements))check(where,id,r.requirements,'ingredient map');
  for(const [code,n] of ingredients){
   check(where+' '+id,code,codes.includes(code),true);
   positive(where+' '+id,code,n);
  }
 }
}
test('every dish has a unique ID and name, category, usable values and known ingredients',()=>recipes(load(recipeFile)));

test('species, display quantities, fixed F1 sample and current forms',()=>{
 const simple='app/e7-species-v59.js',display='app/e7-ingredient-quantities-v79.js';
 const short=load(simple,'PokeMaster').species,counts=load(display);
 const byName=new Map(master.species.map(r=>[legal.norm(r.name),r]));
 const definitions=[...byName.keys()];
 unique(masterFile,master.species.map(r=>legal.norm(r.name)));
 members(simple,short.map(r=>legal.norm(r.name)),definitions);
 check(display,'speciesCount',counts.speciesCount,definitions.length);
 const traits=json('f1/f1-b-help-traits-v1.json').traits;
 check('F1 fixed source','targets',snapshot.targets.length,snapshot.initialInput.distinctSpeciesForms);
 members('F1 fixed help traits',traits.map(r=>r.name),snapshot.targets.map(r=>r.name));
 const forms=[...snapshot.targets,...legal.ADDITIONAL_FAMILIES.flat()];
 // Year aliases can share the same definition.
 members(legalFile,[...new Set(forms.map(r=>legal.speciesName(r.name)))],definitions);
 for(const [p,rows] of [[simple,short],[legalFile,forms]]){
  for(const r of rows){
   const name=p===simple?legal.norm(r.name):legal.speciesName(r.name),ref=byName.get(name);
   check('species '+p,name+' dex',p===simple?r.id:r.pokedexId,ref.id);
   check('species '+p,name+' type',r.type,ref.type);
  }
 }
 for(const [name,r] of byName){
  check(display,name,counts.hasSpecies(name),true);
  check(masterFile,name+' type '+r.type,Object.hasOwn(master.types,r.type),true);
  for(const item of r.ings){
   if(item===null)continue;
   if(item.name==='unknown'&&Object.hasOwn(legal.SPECIAL_FOODS,name))continue;
   check(masterFile,name+' food '+item.name,codes.includes(item.name),true);
  }
 }
 for(const [name,slots] of Object.entries(legal.SPECIAL_FOODS))
  for(const slot of slots)for(const id of Object.keys(slot))
   check(legalFile,name+' special '+id,codes.includes(id),true);
});
test('BOX columns and unlock keys, dictionaries vs legal choices',()=>{
 const columns=list(store,'FIELDS');
 unique(store,columns);
 check(store,'BOX columns',columns.length,18);
 for(const [p,k] of [[u4,'boxKeys'],['app/e7-box-csv-v50.js','fields'],[settings,'boxKeys']])
  series('BOX '+p,list(p,k),columns);
 const unlock=columns.filter(x=>/^lv\d+$/.test(x));
 for(const [p,k] of [['f1/f1-b-base-rates-v1.js','KEYS'],[legalFile,'SLOTS'],[production,'SLOTS']])
  series('unlock '+p,list(p,k),unlock);
 for(const key of ['ingredients','natures','subskills']){
  const dict=snapshot.dictionaries[key],expected=master[key];
  members('F1 '+key,Object.keys(dict),Object.keys(expected));
  for(const id of Object.keys(expected))check('F1 '+key,id,dict[id],expected[id]);
 }
 unique(legalFile,legal.SUBSKILL_KEYS);
 for(const id of legal.SUBSKILL_KEYS)check(legalFile,id,Object.hasOwn(master.subskills,id),true);
 // Skillful Help S is a later addition outside the original dictionary.
 for(const {name,skill,skillName} of master.species)
  check('main skill '+masterFile,name+' '+skill,skillName,
   skill==='Skillful Help S'?'おてつだいカバーS':snapshot.dictionaries.mainSkills[skill]);
});
test('direct energy membership only, preserving burst and effect-specific handling',()=>{
 const reference=list('f4/f4-collection-v197.js','directSkills');
 unique('direct skills',reference);
 const diverse='f4/f4-c-diverse-candidates-v125.js',mid='f5/f5-midweek-v119.js';
 members('direct '+diverse,list(diverse,'DIRECT'),reference);
 const auto=one(autoFile,'chargeValue',/function chargeValue\([^)]*\)\s*\{\s*if\(!\[([^\]]+)\]\.includes\(p\.skillCode\)/g);
 const remaining=one(mid,'burst',/if\(!burst&&!\[([^\]]+)\]\.includes\(own\?\.skillCode\)/g);
 for(const [p,body] of [[autoFile,auto],[mid,remaining]])members('direct '+p,literals(p,'direct',body),reference);
});
function fixed(p,key){
 const body=one(p,key,new RegExp('const '+key+'=Object\\.freeze\\(\\{([^{}]+)\\}\\);','g'));
 const rows=body.trim().split(/\],\s*/).map(row=>{
  const m=/^'([^']+)':\[([^\]]+)\]?$/.exec(row);
  if(!m)check(p,key,row,'field and type list');
  const values=literals(p,m[1],m[2]);
  unique(p+' '+m[1],values);check(p,m[1],values.length,3);
  for(const id of values)check(p,m[1]+' '+id,Object.hasOwn(master.types,id),true);
  return [m[1],values];
 });
 unique(p,rows.map(x=>x[0]));
 return new Map(rows);
}
test('type IDs and labels, area IDs, fixed favorites and Cyan EX main slot',()=>{
 const ids=Object.keys(master.types);
 for(const [p,k] of [[catalog,'TYPES'],[roster,'FAV'],[m1File,'TYPES']])
  members('type '+p,list(p,k),ids);
 members('berry '+masterFile,Object.keys(master.berry),ids);
 unique('type labels',Object.values(master.types));
 series('type '+u3,list(u3,'BERRY_TYPES'),Object.values(master.types));
 const areas=fixed(m1File,'FIELD_TYPES'),other=fixed(autoFile,'FIXED');
 check(m1File,'normal areas',areas.size,6);
 series(autoFile,[...other.keys()],[...areas.keys()]);
 const order=one(m1File,'AREA_FIELDS',/const AREA_FIELDS=\[([^\]]+)\];/g);
 const parts=order.split('...Object.keys(FIELD_TYPES)');
 check(m1File,'AREA_FIELDS expansion',parts.length,2);
 const areaIds=[...literals(m1File,'first',parts[0]),...areas.keys(),
  ...literals(m1File,'EX',parts[1].replace(/^,/,''))];
 unique(m1File,areaIds);check(m1File,'area IDs',areaIds.length,9);
 for(const p of [u4,settings])series('area '+p,list(p,'FIELDS'),areaIds);
 const auto=load(autoFile),lite=load(m1File);
 for(const [field,types] of areas){
  const ctx={weekStart:'2026-11-16',eventId:'manual:2026-11-16',fields:{field,source:null}};
  series(autoFile+' '+field,other.get(field),types);
  series('F4 '+field,auto.favorites(ctx,master),types);
  series('M1 '+field,lite.favoriteTypes(ctx,master),types);
 }
 series('Cyan '+m1File,areas.get('シアンの砂浜'),['water','fairy','flying']);
 for(const main of ['water','fairy','flying','fire']){
  const result=lite.exField({fields:{field:'シアンの砂浜EX'},
   savedBerrySetup:{types:[main,'grass','ice'],exEffect:'skill'}},master);
  check('EX '+m1File,main,result.reason??result.status,main==='fire'?'EX_EVENT_CONDITIONS_UNVERIFIED':'EX_READY');
 }
});
test('event multiplier and addition keys, including U3 multiplier rendering',()=>{
 const mult=list(catalog,'MULTIPLIERS'),add=list(catalog,'ADDITIONS');
 unique(catalog,[...mult,...add]);
 members('multiplier '+m1File,list(m1File,'MULTIPLIERS'),mult);
 members('addition '+m1File,list(m1File,'INTEGERS'),add);
 const display=one(u3,'multiplier',/value>0&&\[([^\]]+)\]\.includes\(key\)\?'×':'＋'/g);
 members('multiplier '+u3,literals(u3,'multiplier',display),mult);
});


test('negative controls identify the changed path and ID, not just a changed count',()=>{
 function rejected(where,id,operation){
  assert.throws(operation,e=>e.code==='ERR_ASSERTION'&&e.message.includes(where)&&
   e.message.includes(id)&&e.message.includes('expected')&&e.message.includes('actual'));
 }
 // Keep each control isolated, even when a real row elsewhere is damaged.
 const dish=structuredClone(load(recipeFile)[0]);
 rejected(recipeFile,dish.id,()=>recipes([dish,structuredClone(dish)]));
 const code=Object.keys(dish.requirements)[0];
 dish.requirements[code]=0;
 rejected(recipeFile,code,()=>recipes([dish]));
 dish.requirements={unknown:1};
 rejected(recipeFile,'unknown',()=>recipes([dish]));
 const ids=[...codes],where='food '+production;
 ids.pop();rejected(where,codes.at(-1),()=>series(where,ids,codes));
 ids.push('unknown');rejected(where,codes.at(-1),()=>series(where,ids,codes));
 rejected(where,codes[0],()=>series(where,[...codes].reverse(),codes));
 const f=json(features);
 delete f.names[codes[0]];
 rejected(features,codes[0],()=>members(features,Object.keys(f.names),codes));
 rejected(features,'x',()=>feature(features,'x',f.digits.x.slice(4),140));
 const multipliers=list(catalog,'MULTIPLIERS');
 rejected(m1File,multipliers[0],()=>members(m1File,['unknown',...multipliers.slice(1)],multipliers));
 rejected(u2,'goal',()=>one(u2,'goal',/goal:(\w+)/g,'goal:a goal:b'));
 rejected(u2,'goal',()=>one(u2,'goal',/goal:(\w+)/g,'missing'));
 rejected(u2,'goal',()=>literals(u2,'goal',"'a',expression()"));
});
