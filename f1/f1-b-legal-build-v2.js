/* F1-B v2: conservative species/form build legality, NOT an energy calculator.
 * Only uses pinned public species profiles; never stores user rows.
 * SPECIAL rules independently corroborated against wikiwiki.jp/poke_sleep (2026-11-13).
 * Never silently convert a special form into a regular species.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.PokeF1LegalBuild=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const PIN=Object.freeze({
  schema:'pokesleep-strategy.f1-b-target-source-v1',
  commit:'663bf018f69633d2d7d108b5f833d97874b74c41',
  blob:'f45d24b214c03cdf592783207a883d9f573676d2',
  rowCount:69,formCount:66
 });
 const SUBSKILL_KEYS=Object.freeze([
  'Berry Finding S','Dream Shard Bonus','Energy Recovery Bonus','Helping Bonus',
  'Research EXP Bonus','Sleep EXP Bonus','Skill Level Up M',
  'Skill Level Up S','Inventory Up L','Inventory Up M',
  'Helping Speed M','Ingredient Finder M','Skill Trigger M',
  'Inventory Up S','Helping Speed S','Ingredient Finder S','Skill Trigger S'
 ]);
 const MEW_SKILL_KEYS=Object.freeze([
  'Metronome','Charge Strength S (Random)','Charge Strength M',
  'Dream Shard Magnet S (Random)','Ingredient Magnet S','Energizing Cheer S',
  'Charge Energy S','Energy for Everyone S','Tasty Chance S',
  'Cooking Power-Up S','Extra Helpful S','Berry Burst'
 ]);
 // getMewSkillRate @ 072c27ba. Estimates per eligible help. Null means
 // production only. Missing keys have no approved proposal path.
 const MEW_RATES=Object.freeze({
  // Shared estimate from getMewSkillRate (91a8afe0), six choices including shards (db3b2eec, PokemonStrength.ts:308-323).
  'Charge Strength M':.04,'Ingredient Magnet S':.04,'Tasty Chance S':.04,
  'Cooking Power-Up S':.04,'Extra Helpful S':.04,'Metronome':null,
  'Charge Strength S (Random)':.064,'Charge Energy S':.064,
  'Energizing Cheer S':.0439,'Energy for Everyone S':.0337,
  'Berry Burst':.0284,'Dream Shard Magnet S (Random)':.04
 });
 function mewSelection(value,dict){
  const label=norm(value).replace(/\s/g,'');
  if(!label)return;
  const matches=MEW_SKILL_KEYS.filter(key=>norm(dict.mainSkills[key]).replace(/\s/g,'')===label);
  if(matches.length===1)return matches[0];
 }
 const SPECIAL_FOODS=Object.freeze({
  'ミュウ':Object.freeze([
   Object.freeze({leek:2,egg:2,herb:2,sausage:2,oil:2,soy:2,avocado:2}),
   Object.freeze({leek:3,egg:4,herb:4,sausage:4,oil:4,soy:5,avocado:3}),
   Object.freeze({leek:4,egg:6,herb:5,sausage:7,oil:6,soy:7,avocado:4,tail:2})
  ]),
  'ダークライ':Object.freeze([
   Object.freeze({sausage:2,apple:2,herb:2,milk:2,honey:2,soy:2,corn:2,coffee:2}),
   Object.freeze({sausage:4,apple:5,herb:3,milk:4,honey:4,soy:4,corn:3,coffee:3}),
   Object.freeze({sausage:6,apple:7,herb:5,milk:6,honey:6,soy:6,corn:4,coffee:4})
  ])
 });
 const SLOTS=Object.freeze(['lv10','lv25','lv50','lv70','lv80']);
 const norm=s=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
 // Lookup only. Keep CSV, saved rows, identity digests and non-species dictionaries intact.
 const costumes=new Map([
  "ガーディ (ヒスイ)","ウインディ (ヒスイ)","リオル (ホリデー)","ストリンダー (ハイ)","ストリンダー (ロー)",
  'ピカチュウ (ホリデー)','ピカチュウ (ハロウィン)','ピカチュウ (キャプテン)',
  'イーブイ (ホリデー)','イーブイ (ハロウィン)','タマザラシ (ホリデー)'
 ].map(name=>[name.replace(' (','('),name]));
 function speciesName(value){
  const key=norm(value);
  return costumes.get(key)||key;
 }
 // Nature decides the evolution, never override an explicitly caught form.
 const amped=new Set('Hardy Docile Quirky Lax Impish Hasty Naive Jolly Brave Naughty Adamant Sassy Rash'.split(' '));
 function evolutionVariant(nature,dictionary){
  const key=Object.keys(dictionary).find(k=>norm(dictionary[k])===norm(nature));
  return key?(amped.has(key)?'Amped':'Low Key'):null;
 }
 const empty=v=>v===null||v===undefined||norm(v)===''||norm(v)==='-';
 const error=(code)=>Object.assign(new Error('F1-B source snapshot validation failed: '+code),{code});
 const freezeArray=a=>Object.freeze(a.slice());
 // Keep the initial 66-form audit frozen; group additional forms by lineage.
 const alolaFoods=Object.freeze({
  ing1:Object.freeze({name:'soy',c1:1,c2:2,c3:4}),
  ing2:Object.freeze({name:'corn',c2:2,c3:3}),
  ing3:Object.freeze({name:'potato',c3:3})});
 const alolaFox=(name,upstreamName,pokedexId,evolutionCount,evolutionLeft,frequency,ingredientRate,carryLimit)=>
  Object.freeze({name,upstreamName,pokedexId,type:'ice',specialty:'Berries',
   evolutionCount,evolutionLeft,sourceProfile:Object.freeze({frequency,ingredientRate,
    skillRate:2.8,carryLimit,mainSkill:'Extra Helpful S',mainSkillJa:'おてつだいサポートS',
    ...alolaFoods})});
 // M36: nitoyon/pokesleep-tool @ b5ef00fdb1a04dfc30dc9a810b9673d915e0008b
 // pokemon.json da9ddc011454caa960232109f841f7d38de6768c. Feraligatr is already pinned.
 function family(type,specialty,mainSkill,mainSkillJa,foods,rows){
  const ingredients=Object.fromEntries(foods.map((food,i)=>['ing'+(i+1),Object.freeze(food)]));
  return Object.freeze(rows.map(([name,upstreamName,pokedexId,evolutionCount,evolutionLeft,
   frequency,ingredientRate,skillRate,carryLimit])=>Object.freeze({
    name,upstreamName,pokedexId,type,specialty,evolutionCount,evolutionLeft,
    sourceProfile:Object.freeze({frequency,ingredientRate,skillRate,carryLimit,mainSkill,mainSkillJa,...ingredients})
   })));
 }
 const ADDITIONAL_FAMILIES=Object.freeze([Object.freeze([
  alolaFox('ロコン (アローラ)','Vulpix (Alola)',37,0,1,5600,23,10),
  alolaFox('キュウコン (アローラ)','Ninetales (Alola)',38,1,0,2900,23.2,20)
 ]),
 family('ice','Skills','Energy for Everyone S','げんきオールS',[
  {name:'coffee',c1:1,c2:2,c3:4},{name:'nuts',c2:3,c3:5},{name:'honey',c3:5}
 ],[
  ['ユキハミ','Snom',872,0,1,5800,15.4,4.6,8],
  ['モスノウ','Frosmoth',873,1,0,3100,17.6,5.1,16]
 ]),
 family('fire','Skills','Extra Helpful S','おてつだいサポートS',[
  {name:'herb',c1:1,c2:2,c3:4},{name:'sausage',c2:3,c3:5},{name:'milk',c3:5}
 ],[
  ['ガーディ','Growlithe',58,0,1,4300,13.8,5,8],
  ['ウインディ','Arcanine',59,1,0,2500,13.6,4.9,16]
 ]),
 family('water','Berries','Charge Strength S (Random)','エナジーチャージS (ランダム)',[
  {name:'sausage',c1:1,c2:2,c3:4},{name:'oil',c2:2,c3:3}
 ],[
  ['ワニノコ','Totodile',158,0,2,4500,25.3,5.2,11],
  ['アリゲイツ','Croconaw',159,1,1,3400,25.3,5.2,15]
 ]),
 family('dragon','Skills','Berry Burst (Draco Meteor)','りゅうせいぐん (きのみバースト)',[
  {name:'tomato',c1:1,c2:2,c3:4},{name:'egg',c2:2,c3:3},{name:'milk',c3:4}
 ],[
  ['ラティオス','Latios',381,-1,0,2800,19.8,3,19]
 ]),
 // M37: nitoyon/pokesleep-tool b5ef00fdb1a04dfc30dc9a810b9673d915e0008b (MIT)
 // pokemon.json da9ddc011454caa960232109f841f7d38de6768c, ja/pokemons eaa451bc, ja/skills 137f826c.
 // Group by ancestor and form. A branch may be pinned separately or outside scope.
 // 1
 family("grass","Ingredients","Ingredient Magnet S","食材ゲットS",[{"name":"honey","c1":2,"c2":5,"c3":7},{"name":"tomato","c2":4,"c3":7},{"name":"potato","c3":6}],[
   ["フシギダネ","Bulbasaur",1,0,2,4400,25.7,1.9,11],
   ["フシギソウ","Ivysaur",2,1,1,3300,25.5,1.9,14]
 ]),
 // 4
 family("fire","Ingredients","Ingredient Magnet S","食材ゲットS",[{"name":"sausage","c1":2,"c2":5,"c3":7},{"name":"ginger","c2":4,"c3":7},{"name":"herb","c3":6}],[
   ["ヒトカゲ","Charmander",4,0,2,3500,20.1,1.1,12],
   ["リザード","Charmeleon",5,1,1,3000,22.7,1.6,15]
 ]),
 // 7
 family("water","Ingredients","Ingredient Magnet S","食材ゲットS",[{"name":"milk","c1":2,"c2":5,"c3":7},{"name":"cacao","c2":3,"c3":5},{"name":"sausage","c3":7}],[
   ["ゼニガメ","Squirtle",7,0,2,4500,27.1,2,10],
   ["カメール","Wartortle",8,1,1,3400,27.1,2,14]
 ]),
 // 10
 family("bug","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"honey","c1":1,"c2":2,"c3":4},{"name":"tomato","c2":2,"c3":3},{"name":"soy","c3":4}],[
   ["キャタピー","Caterpie",10,0,2,4400,17.9,0.8,11],
   ["トランセル","Metapod",11,1,1,4200,20.8,1.8,13]
 ]),
 // 19
 family("normal","Berries","Charge Energy S","げんきチャージS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"soy","c2":2,"c3":3},{"name":"sausage","c3":3}],[
   ["コラッタ","Rattata",19,0,1,4900,23.7,3,10]
 ]),
 // 23
 family("poison","Berries","Charge Energy S","げんきチャージS",[{"name":"sausage","c1":1,"c2":2,"c3":4},{"name":"egg","c2":2,"c3":3},{"name":"herb","c3":3}],[
   ["アーボ","Ekans",23,0,1,5000,23.5,3.3,10],
   ["アーボック","Arbok",24,1,0,3400,26.4,5.7,14]
 ]),
 // 172
 family("electric","Berries","Charge Strength S","エナジーチャージS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":2,"c3":3},{"name":"egg","c3":3}],[
   ["ピカチュウ","Pikachu",25,1,1,2700,20.7,2.1,17],
   ["ピチュー","Pichu",172,0,2,4300,21,2.3,10]
 ]),
 // 25 Captain
 family("electric","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":2,"c3":3},{"name":"egg","c3":3}],[
   ["ピカチュウ (キャプテン)","Pikachu (Captain)",25,-1,0,2500,17.5,1.8,21]
 ]),
 // 27
 family("ground","Skills","Ingredient Draw S","食材セレクトS",[{"name":"pumpkin","c1":1,"c2":2,"c3":4},{"name":"corn","c2":4,"c3":6},{"name":"potato","c3":7}],[
   ["サンド","Sandshrew",27,0,1,5300,10.0,4.6,11]
 ]),
 // 174
 family("fairy","Skills","Energy for Everyone S","げんきオールS",[{"name":"honey","c1":1,"c2":2,"c3":4},{"name":"oil","c2":2,"c3":3},{"name":"cacao","c3":2}],[
   ["プリン","Jigglypuff",39,1,1,3900,18.2,4.3,9],
   ["プクリン","Wigglytuff",40,2,0,2750,19.1,4,22],
   ["ププリン","Igglybuff",174,0,2,5200,17,3.8,8]
 ]),
 // 50
 family("ground","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"tomato","c1":2,"c2":5,"c3":7},{"name":"leek","c2":3,"c3":4},{"name":"soy","c3":8}],[
   ["ディグダ","Diglett",50,0,1,4300,19.2,2.1,10]
 ]),
 // 54
 family("water","Skills","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"cacao","c1":1,"c2":2,"c3":4},{"name":"apple","c2":4,"c3":6},{"name":"sausage","c3":5}],[
   ["コダック","Psyduck",54,0,1,5400,13.6,12.6,8],
   ["ゴルダック","Golduck",55,1,0,3400,16.2,12.5,14]
 ]),
 // 56
 family("fighting","Berries","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"sausage","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":1,"c3":2},{"name":"honey","c3":4}],[
   ["マンキー","Mankey",56,0,1,4200,19.7,2.2,12]
 ]),
 // 69
 family("grass","Ingredients","Charge Energy S","げんきチャージS",[{"name":"tomato","c1":2,"c2":5,"c3":7},{"name":"potato","c2":4,"c3":6},{"name":"leek","c3":4}],[
   ["マダツボミ","Bellsprout",69,0,2,5200,23.3,3.9,8],
   ["ウツドン","Weepinbell",70,1,1,3800,23.5,4,12]
 ]),
 // 74
 family("rock","Ingredients","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"soy","c1":2,"c2":5,"c3":7},{"name":"potato","c2":4,"c3":6},{"name":"mushroom","c3":4}],[
   ["イシツブテ","Geodude",74,0,2,5700,28.1,5.2,9],
   ["ゴローン","Graveler",75,1,1,4000,27.2,4.8,12]
 ]),
 // 79
 family("water","Skills","Energizing Cheer S","げんきエールS",[{"name":"cacao","c1":1,"c2":2,"c3":4},{"name":"tail","c2":1,"c3":2},{"name":"tomato","c3":5}],[
   ["ヤドン","Slowpoke",79,0,1,5700,15.1,7.8,9],
   ["ヤドラン","Slowbro",80,1,0,3800,19.7,8,16],
   ["ヤドキング","Slowking",199,1,0,3400,16.6,8.7,17]
 ]),
 // 81
 family("steel","Skills","Cooking Power-Up S","料理パワーアップS",[{"name":"oil","c1":1,"c2":2,"c3":4},{"name":"herb","c2":2,"c3":3}],[
   ["コイル","Magnemite",81,0,2,5800,18.2,6.4,8],
   ["レアコイル","Magneton",82,1,1,4000,18.2,6.3,11]
 ]),
 // 83
 family("flying","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"leek","c1":2,"c2":5,"c3":7},{"name":"sausage","c2":8,"c3":13},{"name":"ginger","c3":12}],[
   ["カモネギ","Farfetch'd",83,-1,0,3000,16,4.3,18]
 ]),
 // 84
 family("flying","Berries","Charge Energy S","げんきチャージS",[{"name":"soy","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["ドードー","Doduo",84,0,1,3800,18.4,2,13],
   ["ドードリオ","Dodrio",85,1,0,2300,18.4,2,21]
 ]),
 // 92
 family("ghost","Ingredients","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"herb","c1":2,"c2":5,"c3":7},{"name":"mushroom","c2":4,"c3":6},{"name":"oil","c3":8}],[
   ["ゴース","Gastly",92,0,2,3800,14.4,1.5,10],
   ["ゴースト","Haunter",93,1,1,3000,15.7,2.2,14]
 ]),
 // 95
 Object.freeze([
  ...family("rock","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"tomato","c1":1,"c2":2,"c3":4},{"name":"sausage","c2":2,"c3":4},{"name":"potato","c3":3}],[
   ["イワーク","Onix",95,0,1,3100,13.2,2.3,22]
 ]),
  ...family("steel","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"tomato","c1":1,"c2":2,"c3":4},{"name":"sausage","c2":2,"c3":4},{"name":"potato","c3":3}],[
   ["ハガネール","Steelix",208,1,0,3000,15.4,3.2,25]
 ])
 ]),
 // 104
 family("ground","Berries","Charge Energy S","げんきチャージS",[{"name":"ginger","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":2,"c3":3}],[
   ["カラカラ","Cubone",104,0,1,4800,22.3,4.4,10],
   ["ガラガラ","Marowak",105,1,0,3300,22.5,4.5,15]
 ]),
 // 440
 family("normal","Ingredients","Energy for Everyone S","げんきオールS",[{"name":"egg","c1":2,"c2":5,"c3":7},{"name":"potato","c2":4,"c3":7},{"name":"honey","c3":8}],[
   ["ラッキー","Chansey",113,1,1,3300,23.6,2.3,15],
   ["ハピナス","Blissey",242,2,0,3100,23.8,2.3,21],
   ["ピンプク","Happiny",440,0,2,5400,21,1.3,7]
 ]),
 // 127
 family("bug","Ingredients","Charge Strength M","エナジーチャージM",[{"name":"honey","c1":2,"c2":5,"c3":7},{"name":"apple","c2":5,"c3":8},{"name":"sausage","c3":7}],[
   ["カイロス","Pinsir",127,-1,0,2400,21.6,3.1,24]
 ]),
 // 133
 Object.freeze([
  ...family("normal","Skills","Ingredient Magnet S","食材ゲットS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["イーブイ","Eevee",133,0,1,3700,19.2,5.5,12]
 ]),
  ...family("water","Skills","Ingredient Magnet S","食材ゲットS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["シャワーズ","Vaporeon",134,1,0,3100,21.2,6.1,13]
 ]),
  ...family("electric","Skills","Extra Helpful S","おてつだいサポートS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["サンダース","Jolteon",135,1,0,2200,15.1,3.9,17]
 ]),
  ...family("fire","Skills","Cooking Power-Up S","料理パワーアップS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["ブースター","Flareon",136,1,0,2700,18.5,5.2,14]
 ])
 ]),
 // 147
 family("dragon","Ingredients","Charge Energy S","げんきチャージS",[{"name":"herb","c1":2,"c2":5,"c3":7},{"name":"corn","c2":4,"c3":7},{"name":"oil","c3":8}],[
   ["ミニリュウ","Dratini",147,0,2,5000,25,2,9],
   ["ハクリュー","Dragonair",148,1,1,3800,26.2,2.5,12]
 ]),
 // 152
 family("grass","Berries","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"cacao","c1":1,"c2":2,"c3":4},{"name":"honey","c2":3,"c3":5},{"name":"leek","c3":3}],[
   ["チコリータ","Chikorita",152,0,2,4400,16.9,3.9,12],
   ["ベイリーフ","Bayleef",153,1,1,3300,16.8,3.8,17]
 ]),
 // 155
 family("fire","Berries","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"ginger","c1":1,"c2":2,"c3":4},{"name":"herb","c2":2,"c3":3},{"name":"oil","c3":3}],[
   ["マグマラシ","Quilava",156,1,1,3000,21.1,4.1,18]
 ]),
 // 177
 family("psychic","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"egg","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":2,"c3":3},{"name":"apple","c3":5}],[
   ["ネイティ","Natu",177,0,1,4500,18.5,1.6,11],
   ["ネイティオ","Xatu",178,1,0,2500,19.1,2.5,19]
 ]),
 // 179
 family("electric","Skills","Charge Strength M","エナジーチャージM",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"egg","c2":3,"c3":4}],[
   ["メリープ","Mareep",179,0,2,4600,12.8,4.7,9],
   ["モココ","Flaaffy",180,1,1,3300,12.7,4.6,11]
 ]),
 // 438
 family("rock","Skills","Charge Strength M","エナジーチャージM",[{"name":"tomato","c1":1,"c2":2,"c3":4},{"name":"soy","c2":2,"c3":4},{"name":"mushroom","c3":2}],[
   ["ウソッキー","Sudowoodo",185,1,0,4000,21.7,7.2,16],
   ["ウソハチ","Bonsly",438,0,1,6300,18.9,6.1,8]
 ]),
 // 194
 family("water","Ingredients","Charge Energy S","げんきチャージS",[{"name":"mushroom","c1":2,"c2":5,"c3":7},{"name":"potato","c2":6,"c3":10},{"name":"sausage","c3":12}],[
   ["ウパー","Wooper",194,0,1,5900,20.1,3.8,10],
   ["ヌオー","Quagsire",195,1,0,3400,19,3.2,16]
 ]),
 // 194 Paldea
 family("poison","Ingredients","Charge Energy S","げんきチャージS",[{"name":"cacao","c1":2,"c2":5,"c3":7},{"name":"coffee","c2":4,"c3":7},{"name":"potato","c3":9}],[
   ["ウパー (パルデア)","Wooper (Paldea)",194,0,1,6400,20.9,5.6,9]
 ]),
 // 200
 family("ghost","Skills","Cooking Power-Up S","料理パワーアップS",[{"name":"potato","c1":1,"c2":2,"c3":4},{"name":"coffee","c2":2,"c3":3},{"name":"tomato","c3":4}],[
   ["ムウマ","Misdreavus",200,0,1,2800,15,4.7,13]
 ]),
 // 360
 family("psychic","Skills","Energizing Cheer S","げんきエールS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":1,"c3":2},{"name":"oil","c3":3}],[
   ["ソーナンス","Wobbuffet",202,1,0,3500,21.1,8.2,16],
   ["ソーナノ","Wynaut",360,0,1,5800,21.3,6.9,7]
 ]),
 // 215
 family("dark","Berries","Tasty Chance S","料理チャンスS",[{"name":"sausage","c1":1,"c2":2,"c3":4},{"name":"egg","c2":2,"c3":3},{"name":"soy","c3":4}],[
   ["ニューラ","Sneasel",215,0,1,3200,25.5,1.9,17],
   ["マニューラ","Weavile",461,1,0,2700,25.1,1.8,21]
 ]),
 // 228
 family("dark","Berries","Charge Strength M","エナジーチャージM",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":3,"c3":4},{"name":"leek","c3":3}],[
   ["デルビル","Houndour",228,0,1,4900,20.1,3.7,10]
 ]),
 // 246
 family("rock","Ingredients","Charge Energy S","げんきチャージS",[{"name":"ginger","c1":2,"c2":5,"c3":7},{"name":"soy","c2":5,"c3":8},{"name":"sausage","c3":8}],[
   ["ヨーギラス","Larvitar",246,0,2,4800,23.8,4.1,9],
   ["サナギラス","Pupitar",247,1,1,3600,24.7,4.5,13]
 ]),
 // 252
 family("grass","Skills","Berry Burst","きのみバースト",[{"name":"egg","c1":1,"c2":2,"c3":4},{"name":"coffee","c2":2,"c3":3},{"name":"leek","c3":2}],[
   ["キモリ","Treecko",252,0,2,4500,17.2,3.5,8],
   ["ジュプトル","Grovyle",253,1,1,3300,15,3.5,11]
 ]),
 // 255
 Object.freeze([
  ...family("fire","Berries","Charge Energy S","げんきチャージS",[{"name":"mushroom","c1":1,"c2":2,"c3":4},{"name":"soy","c2":4,"c3":6},{"name":"oil","c3":5}],[
   ["アチャモ","Torchic",255,0,2,4300,16,4.4,12]
 ]),
  ...family("fighting","Berries","Charge Energy S","げんきチャージS",[{"name":"mushroom","c1":1,"c2":2,"c3":4},{"name":"soy","c2":4,"c3":6},{"name":"oil","c3":5}],[
   ["ワカシャモ","Combusken",256,1,1,3400,17,5.2,16]
 ])
 ]),
 // 258
 family("ground","Berries","Tasty Chance S","料理チャンスS",[{"name":"corn","c1":1,"c2":2,"c3":4},{"name":"milk","c2":3,"c3":5},{"name":"mushroom","c3":3}],[
   ["ヌマクロー","Marshtomp",259,1,1,3500,16.8,2.8,16]
 ]),
 // 280
 Object.freeze([
  ...family("psychic","Skills","Energy for Everyone S","げんきオールS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"corn","c2":1,"c3":2},{"name":"leek","c3":2}],[
   ["ラルトス","Ralts",280,0,2,4800,14.5,4.3,9],
   ["キルリア","Kirlia",281,1,1,3500,14.6,4.3,13]
 ]),
  ...family("fighting","Skills","Extra Helpful S","おてつだいサポートS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"corn","c2":1,"c3":2},{"name":"leek","c3":2}],[
   ["エルレイド","Gallade",475,2,0,2400,14.7,5.4,19]
 ])
 ]),
 // 287
 family("normal","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"tomato","c1":1,"c2":2,"c3":4},{"name":"honey","c2":2,"c3":4},{"name":"apple","c3":4}],[
   ["ナマケロ","Slakoth",287,0,2,4900,21.6,1.9,7],
   ["ヤルキモノ","Vigoroth",288,1,1,3200,20.4,1.5,9],
   ["ケッキング","Slaking",289,2,0,3600,33.9,6.7,16]
 ]),
 // 302
 family("dark","Skills","Dream Shard Magnet S (Random)","ゆめのかけらゲットS (ランダム)",[{"name":"oil","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":2,"c3":3},{"name":"cacao","c3":3}],[
   ["ヤミラミ","Sableye",302,-1,0,3600,18.8,6.8,16]
 ]),
 // 304
 family("steel","Ingredients","Charge Energy S","げんきチャージS",[{"name":"sausage","c1":2,"c2":5,"c3":7},{"name":"coffee","c2":3,"c3":5},{"name":"soy","c3":7}],[
   ["ココドラ","Aron",304,0,2,5700,27.3,4.6,10],
   ["コドラ","Lairon",305,1,1,4200,27.7,4.8,13]
 ]),
 // 316
 family("poison","Skills","Dream Shard Magnet S (Random)","ゆめのかけらゲットS (ランダム)",[{"name":"soy","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":1,"c3":2},{"name":"honey","c3":4}],[
   ["ゴクリン","Gulpin",316,0,1,5900,21.4,6.3,8]
 ]),
 // 328
 family("ground","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"avocado","c1":2,"c2":5,"c3":7},{"name":"herb","c2":6,"c3":9},{"name":"soy","c3":12}],[
   ["ナックラー","Trapinch",328,0,2,5000,15.2,3.1,8],
   ["ビブラーバ","Vibrava",329,1,1,3700,15.5,3.4,12]
 ]),
 // 333
 family("flying","Berries","Charge Energy S","げんきチャージS",[{"name":"egg","c1":1,"c2":2,"c3":4},{"name":"soy","c2":3,"c3":4},{"name":"apple","c3":5}],[
   ["チルット","Swablu",333,0,1,4200,17.7,3.2,12]
 ]),
 // 353
 family("ghost","Berries","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"oil","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":2,"c3":4},{"name":"mushroom","c3":3}],[
   ["カゲボウズ","Shuppet",353,0,1,3900,17.1,2.6,11]
 ]),
 // 359
 family("dark","Ingredients","Charge Strength M","エナジーチャージM",[{"name":"cacao","c1":2,"c2":5,"c3":7},{"name":"apple","c2":8,"c3":12},{"name":"mushroom","c3":7}],[
   ["アブソル","Absol",359,-1,0,2950,17.8,3.8,21]
 ]),
 // 363
 family("ice","Berries","Ingredient Magnet S","食材ゲットS",[{"name":"oil","c1":1,"c2":2,"c3":4},{"name":"sausage","c2":3,"c3":4},{"name":"ginger","c3":4}],[
   ["タマザラシ","Spheal",363,0,2,5600,22.4,2.3,9],
   ["トドグラー","Sealeo",364,1,1,4000,22.1,2.1,13]
 ]),
 // 371
 family("dragon","Berries","Cooking Power-Up S","料理パワーアップS",[{"name":"potato","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":3,"c3":4},{"name":"sausage","c3":4}],[
   ["コモルー","Shelgon",372,1,1,3800,20.6,2.7,14]
 ]),
 // 387
 Object.freeze([
  ...family("grass","Skills","Energy for Everyone S","げんきオールS",[{"name":"mushroom","c1":1,"c2":2,"c3":4},{"name":"potato","c2":3,"c3":5},{"name":"ginger","c3":6}],[
   ["ナエトル","Turtwig",387,0,2,4500,13.2,4.1,12],
   ["ハヤシガメ","Grotle",388,1,1,3700,15,4.6,14]
 ]),
  ...family("ground","Skills","Energy for Everyone S","げんきオールS",[{"name":"mushroom","c1":1,"c2":2,"c3":4},{"name":"potato","c2":3,"c3":5},{"name":"ginger","c3":6}],[
   ["ドダイトス","Torterra",389,2,0,2900,15.6,4.8,17]
 ])
 ]),
 // 390
 Object.freeze([
  ...family("fire","Skills","Berry Burst","きのみバースト",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":3,"c3":4},{"name":"coffee","c3":3}],[
   ["ヒコザル","Chimchar",390,0,2,4100,11.4,3.3,10]
 ]),
  ...family("fighting","Skills","Berry Burst","きのみバースト",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":3,"c3":4},{"name":"coffee","c3":3}],[
   ["モウカザル","Monferno",391,1,1,3100,11.4,3.3,14],
   ["ゴウカザル","Infernape",392,2,0,2400,10.6,3.3,18]
 ])
 ]),
 // 393
 Object.freeze([
  ...family("water","Berries","Extra Helpful S","おてつだいサポートS",[{"name":"egg","c1":1,"c2":2,"c3":4},{"name":"leek","c2":1,"c3":2},{"name":"honey","c3":4}],[
   ["ポッチャマ","Piplup",393,0,2,4500,15.9,2.6,11],
   ["ポッタイシ","Prinplup",394,1,1,3700,16.3,3.5,15]
 ]),
  ...family("steel","Berries","Extra Helpful S","おてつだいサポートS",[{"name":"egg","c1":1,"c2":2,"c3":4},{"name":"leek","c2":1,"c3":2},{"name":"honey","c3":4}],[
   ["エンペルト","Empoleon",395,2,0,3200,16.8,3.8,18]
 ])
 ]),
 // 403
 family("electric","Ingredients","Cooking Power-Up S","料理パワーアップS",[{"name":"tomato","c1":2,"c2":5,"c3":7},{"name":"oil","c2":4,"c3":7},{"name":"coffee","c3":5}],[
   ["コリンク","Shinx",403,0,2,4400,18.1,1.8,11],
   ["ルクシオ","Luxio",404,1,1,3200,18.2,1.8,16]
 ]),
 // 453
 family("poison","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"oil","c1":2,"c2":5,"c3":7},{"name":"sausage","c2":5,"c3":8}],[
   ["グレッグル","Croagunk",453,0,1,5600,22.8,4.2,10]
 ]),
 // 459
 family("ice","Ingredients","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"tomato","c1":2,"c2":5,"c3":7},{"name":"egg","c2":4,"c3":7},{"name":"mushroom","c3":5}],[
   ["ユキカブリ","Snover",459,0,1,5600,25.1,4.4,10]
 ]),
 // 517
 family("psychic","Berries","Dream Shard Magnet S (Random)","ゆめのかけらゲットS (ランダム)",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"honey","c2":2,"c3":3},{"name":"coffee","c3":2}],[
   ["ムンナ","Munna",517,0,1,5700,19.7,4.3,12],
   ["ムシャーナ","Musharna",518,1,0,2800,18.8,4.1,24]
 ]),
 // 546
 family("fairy","Ingredients","Charge Energy S","げんきチャージS",[{"name":"nuts","c1":2,"c2":5,"c3":7},{"name":"avocado","c2":3,"c3":5},{"name":"tomato","c3":7}],[
   ["モンメン","Cottonee",546,0,1,4600,20,3.5,10],
   ["エルフーン","Whimsicott",547,1,0,2400,19.9,3.8,17]
 ]),
 // 557
 family("bug","Skills","Ingredient Draw S","食材セレクトS",[{"name":"avocado","c1":1,"c2":2,"c3":4},{"name":"potato","c2":3,"c3":5},{"name":"oil","c3":5}],[
   ["イシズマイ","Dwebble",557,0,1,4300,17.5,5.4,8],
   ["イワパレス","Crustle",558,1,0,3200,23.9,6.4,17]
 ]),
 // 590
 family("poison","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"mushroom","c1":2,"c2":5,"c3":7},{"name":"egg","c2":7,"c3":10},{"name":"tomato","c3":11}],[
   ["タマゲタケ","Foongus",590,0,1,5700,17.4,3.5,12],
   ["モロバレル","Amoonguss",591,1,0,3500,20.4,4.7,14]
 ]),
 // 627
 family("flying","Skills","Berry Burst","きのみバースト",[{"name":"sausage","c1":1,"c2":2,"c3":4},{"name":"corn","c2":2,"c3":3},{"name":"coffee","c3":2}],[
   ["ワシボン","Rufflet",627,0,1,3800,12.5,3.1,10],
   ["ウォーグル","Braviary",628,1,0,2400,12.1,3.5,18]
 ]),
 // 696
 family("rock","Berries","Cooking Power-Up S","料理パワーアップS",[{"name":"sausage","c1":1,"c2":2,"c3":4},{"name":"apple","c2":3,"c3":4},{"name":"potato","c3":3}],[
   ["チゴラス","Tyrunt",696,0,1,5200,20.3,2.4,11],
   ["ガチゴラス","Tyrantrum",697,1,0,2800,17.8,2.9,23]
 ]),
 // 701
 family("flying","Skills","Ingredient Draw S","食材セレクトS",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":3,"c3":4},{"name":"sausage","c3":5}],[
   ["ルチャブル","Hawlucha",701,-1,0,2400,19.2,5.2,21]
 ]),
 // 710 Small
 family("ghost","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"pumpkin","c1":2,"c2":5,"c3":7},{"name":"soy","c2":11,"c3":18},{"name":"potato","c3":15}],[
   ["バケッチャ (こだましゅ)","Pumpkaboo (Small)",710,0,1,5300,12,4.9,7],
   ["パンプジン (こだましゅ)","Gourgeist (Small)",711,1,0,3100,13,4.9,10]
 ]),
 // 710 Medium
 family("ghost","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"pumpkin","c1":2,"c2":5,"c3":7},{"name":"soy","c2":11,"c3":18},{"name":"potato","c3":15}],[
   ["バケッチャ (ちゅうだましゅ)","Pumpkaboo (Medium)",710,0,1,5400,12,4.9,11],
   ["パンプジン (ちゅうだましゅ)","Gourgeist (Medium)",711,1,0,3200,13,4.9,14]
 ]),
 // 710 Large
 family("ghost","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"pumpkin","c1":2,"c2":5,"c3":7},{"name":"soy","c2":11,"c3":18},{"name":"potato","c3":15}],[
   ["バケッチャ (おおだましゅ)","Pumpkaboo (Large)",710,0,1,5500,12,4.9,15],
   ["パンプジン (おおだましゅ)","Gourgeist (Large)",711,1,0,3300,13,4.9,19]
 ]),
 // 710 Jumbo
 family("ghost","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"pumpkin","c1":2,"c2":5,"c3":7},{"name":"soy","c2":11,"c3":18},{"name":"potato","c3":15}],[
   ["バケッチャ (ギガだましゅ)","Pumpkaboo (Jumbo)",710,0,1,5600,12,4.9,21]
 ]),
 // 714
 family("dragon","Skills","Charge Strength M","エナジーチャージM",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"leek","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["オンバット","Noibat",714,0,1,5100,19.8,4.8,7]
 ]),
 // 736
 family("bug","Ingredients","Charge Strength S","エナジーチャージS",[{"name":"coffee","c1":2,"c2":5,"c3":7},{"name":"mushroom","c2":4,"c3":7},{"name":"honey","c3":11}],[
   ["アゴジムシ","Grubbin",736,0,2,4600,15.5,2.9,11],
   ["デンヂムシ","Charjabug",737,1,1,3300,15.4,2.8,15]
 ]),
 // 742
 family("fairy","Ingredients","Ingredient Draw S","食材セレクトS",[{"name":"honey","c1":2,"c2":5,"c3":7},{"name":"oil","c2":4,"c3":6},{"name":"corn","c3":5}],[
   ["アブリー","Cutiefly",742,0,1,4500,19.9,1.9,9],
   ["アブリボン","Ribombee",743,1,0,2300,19.4,2.5,19]
 ]),
 // 759
 family("fighting","Ingredients","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"corn","c1":2,"c2":5,"c3":7},{"name":"sausage","c2":6,"c3":10},{"name":"egg","c3":9}],[
   ["ヌイコグマ","Stufful",759,0,1,4100,22.5,1.1,13]
 ]),
 // 780
 family("dragon","Ingredients","Tasty Chance S","料理チャンスS",[{"name":"soy","c1":2,"c2":5,"c3":7},{"name":"avocado","c2":3,"c3":4},{"name":"sausage","c3":7}],[
   ["ジジーロン","Drampa",780,-1,0,3500,29.4,4.6,25]
 ]),
 // 845
 family("flying","Ingredients","Tasty Chance S","料理チャンスS",[{"name":"oil","c1":2,"c2":5,"c3":7},{"name":"potato","c2":4,"c3":7},{"name":"egg","c3":8}],[
   ["ウッウ","Cramorant",845,-1,0,2700,16.5,3.9,19]
 ]),
 // 848
 family("poison","Skills","Ingredient Magnet S","食材ゲットS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"apple","c2":2,"c3":4},{"name":"leek","c3":2}],[
   ["エレズン","Toxel",848,0,1,5600,20.9,4.8,6]
 ]),
 // 906
 family("grass","Ingredients","Cooking Power-Up S","料理パワーアップS",[{"name":"potato","c1":2,"c2":5,"c3":7},{"name":"milk","c2":6,"c3":9},{"name":"ginger","c3":8}],[
   ["ニャオハ","Sprigatito",906,0,2,4600,20.8,2.3,10],
   ["ニャローテ","Floragato",907,1,1,3500,20.9,2.3,14]
 ]),
 // 909
 Object.freeze([
  ...family("fire","Ingredients","Charge Energy S","げんきチャージS",[{"name":"apple","c1":2,"c2":5,"c3":7},{"name":"sausage","c2":4,"c3":6},{"name":"herb","c3":5}],[
   ["ホゲータ","Fuecoco",909,0,2,4200,25.4,5.3,11],
   ["アチゲータ","Crocalor",910,1,1,3100,24.7,5,16]
 ]),
  ...family("ghost","Ingredients","Charge Energy S","げんきチャージS",[{"name":"apple","c1":2,"c2":5,"c3":7},{"name":"sausage","c2":4,"c3":6},{"name":"herb","c3":5}],[
   ["ラウドボーン","Skeledirge",911,2,0,2700,26.8,6.2,19]
 ])
 ]),
 // 912
 Object.freeze([
  ...family("water","Ingredients","Charge Strength M","エナジーチャージM",[{"name":"soy","c1":2,"c2":5,"c3":7},{"name":"leek","c2":2,"c3":4},{"name":"oil","c3":6}],[
   ["クワッス","Quaxly",912,0,2,4800,26.1,2.8,10],
   ["ウェルカモ","Quaxwell",913,1,1,3600,25.9,2.7,14]
 ]),
  ...family("fighting","Ingredients","Charge Strength M","エナジーチャージM",[{"name":"soy","c1":2,"c2":5,"c3":7},{"name":"leek","c2":2,"c3":4},{"name":"oil","c3":6}],[
   ["ウェーニバル","Quaquaval",914,2,0,2600,23.2,2.4,19]
 ])
 ]),
 // 921
 family("electric","Skills","Energy for Everyone S","げんきオールS",[{"name":"cacao","c1":1,"c2":2,"c3":4},{"name":"milk","c2":3,"c3":6},{"name":"egg","c3":5}],[
   ["パモ","Pawmi",921,0,2,4600,11.1,3.6,9],
   ["パモット","Pawmo",922,1,1,3300,10.9,3.6,12]
 ]),
 // 957
 family("fairy","Berries","Charge Strength M","エナジーチャージM",[{"name":"tomato","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":2,"c3":3},{"name":"potato","c3":3}],[
   ["カヌチャン","Tinkatink",957,0,2,4500,20.2,1.6,12],
   ["ナカヌチャン","Tinkatuff",958,1,1,3300,18.6,1.8,16],
   ["デカヌチャン","Tinkaton",959,2,0,2400,18.5,2,20]
 ]),
 // 974
 family("ice","Ingredients","Charge Energy S","げんきチャージS",[{"name":"potato","c1":2,"c2":5,"c3":7},{"name":"sausage","c2":5,"c3":9},{"name":"pumpkin","c3":4}],[
   ["アルクジラ","Cetoddle",974,0,1,5100,22.3,4.2,12],
   ["ハルクジラ","Cetitan",975,1,0,2800,20.9,4.2,25]
 ]),
 // M38: nitoyon/pokesleep-tool b5ef00fdb1a04dfc30dc9a810b9673d915e0008b (MIT)
 // pokemon.json da9ddc01, ja/pokemons eaa451bc, ja/skills 137f826c.
 // 25 and 133: Halloween2 differs from Halloween only in name, form and arrival.
 // Same exported name and stats per species. Never infer year or collapse Box rows.
 // 25 Holiday
 family("electric","Skills","Dream Shard Magnet S","ゆめのかけらゲットS",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":2,"c3":3},{"name":"egg","c3":3}],[
   ["ピカチュウ (ホリデー)","Pikachu (Holiday)",25,-1,0,2500,13.1,4.2,20]
 ]),
 // 52
 family("normal","Skills","Dream Shard Magnet S","ゆめのかけらゲットS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"sausage","c2":2,"c3":3}],[
   ["ニャース","Meowth",52,0,1,4400,16.3,4.2,9],
   ["ペルシアン","Persian",53,1,0,2800,16.9,4.4,12]
 ]),
 // 133 Holiday
 family("normal","Berries","Dream Shard Magnet S","ゆめのかけらゲットS",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["イーブイ (ホリデー)","Eevee (Holiday)",133,-1,0,3100,15.6,3.2,20]
 ]),
 // 447
 family("fighting","Skills","Dream Shard Magnet S","ゆめのかけらゲットS",[{"name":"oil","c1":1,"c2":2,"c3":4},{"name":"potato","c2":2,"c3":4},{"name":"egg","c3":4}],[
   ["リオル","Riolu",447,0,1,4200,12.6,3.8,9]
 ]),
 // 173
 family("fairy","Berries","Metronome","ゆびをふる",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"honey","c2":2,"c3":3},{"name":"soy","c3":3}],[
   ["ピィ","Cleffa",173,0,2,5600,16.4,3.4,10],
   ["ピッピ","Clefairy",35,1,1,4000,16.8,3.6,16],
   ["ピクシー","Clefable",36,2,0,2800,16.8,4,24]
 ]),
 // 175
 family("fairy","Skills","Metronome","ゆびをふる",[{"name":"egg","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":2,"c3":4},{"name":"cacao","c3":3}],[
   ["トゲピー","Togepi",175,0,2,4800,15.1,4.9,8],
   ["トゲチック","Togetic",176,1,1,3800,16.3,5.6,10]
 ]),
 // 439
 family("psychic","Ingredients","Skill Copy (Mimic)","ものまね (スキルコピー)",[{"name":"tomato","c1":2,"c2":5,"c3":7},{"name":"potato","c2":4,"c3":6},{"name":"leek","c3":4}],[
   ["マネネ","Mime Jr.",439,0,1,4300,20.1,3.2,10],
   ["バリヤード","Mr. Mime",122,1,0,2800,21.6,3.9,17]
 ]),
 // 425
 family("ghost","Skills","Charge Strength S (Stockpile)","たくわえる (エナジーチャージS)",[{"name":"corn","c1":1,"c2":2,"c3":4},{"name":"oil","c2":3,"c3":4},{"name":"potato","c3":4}],[
   ["フワンテ","Drifloon",425,0,1,4800,13.7,7.1,9]
 ]),
 // 25 Halloween
 family("electric","Berries","Charge Strength S (Random)","エナジーチャージS (ランダム)",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"ginger","c2":2,"c3":3},{"name":"egg","c3":3}],[
   ["ピカチュウ (ハロウィン)","Pikachu (Halloween)",25,-1,0,2500,21.8,2.8,18]
 ]),
 // 133 Halloween
 family("normal","Skills","Ingredient Magnet S","食材ゲットS",[{"name":"pumpkin","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":4,"c3":6},{"name":"milk","c3":9}],[
   ["イーブイ (ハロウィン)","Eevee (Halloween)",133,-1,0,3200,12,4.6,18]
 ]),
 // M39-C1: nitoyon/pokesleep-tool @ b5ef00fd, pokemon.json da9ddc01 (MIT).
 family("rock","Skills","Skillful Help S","おてつだいカバーS",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":2,"c3":3},{"name":"ginger","c3":4}],[
   ["ガーディ (ヒスイ)","Growlithe (Hisui)",58,0,1,4400,14.1,4.9,9]
 ]),
 family("rock","Skills","Skillful Help S","おてつだいカバーS",[{"name":"herb","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":2,"c3":3},{"name":"ginger","c3":4}],[
   ["ウインディ (ヒスイ)","Arcanine (Hisui)",59,1,0,2600,13.9,5.1,17]
 ]),
 family("dark","Skills","Charge Energy S (Moonlight)","つきのひかり (げんきチャージS)",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":1,"c3":2},{"name":"sausage","c3":3}],[
   ["ブラッキー","Umbreon",197,1,0,3200,21.9,10.1,14]
 ]),
 family("dark","Skills","Ingredient Draw S (Super Luck)","きょううん (食材セレクトS)",[{"name":"coffee","c1":1,"c2":2,"c3":4},{"name":"soy","c2":3,"c3":6},{"name":"herb","c3":4}],[
   ["ヤミカラス","Murkrow",198,0,1,3600,14.1,6.2,13]
 ]),
 family("steel","Ingredients","Ingredient Draw S (Hyper Cutter)","かいりきバサミ (食材セレクトS)",[{"name":"oil","c1":2,"c2":5,"c3":7},{"name":"corn","c2":4,"c3":6},{"name":"tomato","c3":8}],[
   ["クチート","Mawile",303,-1,0,3200,20.4,3.8,17]
 ]),
 family("electric","Skills","Ingredient Magnet S (Plus)","プラス (食材ゲットS)",[{"name":"coffee","c1":1,"c2":2,"c3":4},{"name":"leek","c2":2,"c3":3},{"name":"milk","c3":6}],[
   ["プラスル","Plusle",311,-1,0,2400,10.3,4.9,16]
 ]),
 family("electric","Skills","Cooking Power-Up S (Minus)","マイナス (料理パワーアップS)",[{"name":"honey","c1":1,"c2":2,"c3":4},{"name":"egg","c2":2,"c3":3},{"name":"milk","c3":4}],[
   ["マイナン","Minun",312,-1,0,2400,17.4,4.9,16]
 ]),
 family("dark","Skills","Ingredient Draw S (Super Luck)","きょううん (食材セレクトS)",[{"name":"coffee","c1":1,"c2":2,"c3":4},{"name":"soy","c2":3,"c3":6},{"name":"herb","c3":4}],[
   ["ドンカラス","Honchkrow",430,1,0,3200,14.3,6.7,18]
 ]),
 family("fighting","Skills","Skillful Help S","おてつだいカバーS",[{"name":"nuts","c1":1,"c2":2,"c3":4},{"name":"potato","c2":2,"c3":3},{"name":"egg","c3":4}],[
   ["リオル (ホリデー)","Riolu (Holiday)",447,-1,0,2900,25.8,4.5,18]
 ]),
 family("fighting","Skills","Dream Shard Magnet S (Aura Sphere)","はどうだん (ゆめのかけらゲットS)",[{"name":"oil","c1":1,"c2":2,"c3":4},{"name":"potato","c2":2,"c3":4},{"name":"egg","c3":4}],[
   ["ルカリオ","Lucario",448,1,0,2600,15,5.1,14]
 ]),
 family("psychic","Skills","Energy for Everyone S (Lunar Blessing)","みかづきのいのり (げんきオールS)",[{"name":"ginger","c1":1,"c2":2,"c3":4},{"name":"cacao","c2":2,"c3":3},{"name":"tomato","c3":4}],[
   ["クレセリア","Cresselia",488,-1,0,2300,23.9,4.1,22]
 ]),
 family("steel","Skills","Energizing Cheer S (Nuzzle)","ほっぺすりすり (げんきエールS)",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"avocado","c2":1,"c3":2},{"name":"cacao","c3":2}],[
   ["トゲデマル","Togedemaru",777,-1,0,2700,16.9,5.5,18]
 ]),
 family("poison","Skills","Ingredient Magnet S (Plus)","プラス (食材ゲットS)",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"apple","c2":2,"c3":4},{"name":"leek","c3":2}],[
   ["ストリンダー (ハイ)","Toxtricity (Amped)",849,1,0,3100,23.9,6.4,18]
 ]),
 family("poison","Skills","Cooking Power-Up S (Minus)","マイナス (料理パワーアップS)",[{"name":"milk","c1":1,"c2":2,"c3":4},{"name":"apple","c2":2,"c3":4},{"name":"leek","c3":2}],[
   ["ストリンダー (ロー)","Toxtricity (Low Key)",849,1,0,3100,23.9,6.4,18]
 ]),
 // M39-C2: nitoyon/pokesleep-tool b5ef00fd, pokemon.json da9ddc01 (MIT).
 family("psychic","Skills","Berry Zone (Psystrike)","サイコブレイク (きのみゾーン)",[{"name":"soy","c1":1,"c2":2,"c3":4},{"name":"corn","c2":2,"c3":3},{"name":"potato","c3":3}],[
   ["ミュウツー","Mewtwo",150,-1,0,2300,16,2.9,24]
 ]),
 family("bug","Skills","Cooking Assist S (Bulk Up)","ビルドアップ (料理アシストS)",[{"name":"honey","c1":1,"c2":2,"c3":4},{"name":"mushroom","c2":1,"c3":2},{"name":"sausage","c3":4}],[
   ["ヘラクロス","Heracross",214,-1,0,2300,15.8,4.7,20]
 ]),
 family("ghost","Skills","Cooking Advance S (Mystical Fire)","マジカルフレイム (料理アドバンスS)",[{"name":"potato","c1":1,"c2":2,"c3":4},{"name":"coffee","c2":2,"c3":3},{"name":"tomato","c3":4}],[
   ["ムウマージ","Mismagius",429,1,0,2400,14.2,3.6,17]
 ]),
 family("ghost","Skills","Berry Burst (Disguise)","ばけのかわ (きのみバースト)",[{"name":"apple","c1":1,"c2":2,"c3":4},{"name":"coffee","c2":1,"c3":2},{"name":"mushroom","c3":2}],[
   ["ミミッキュ","Mimikyu",778,-1,0,2500,15.3,3.5,19]
 ])
 ]);
 // Private, built once per realm. Keep validating every snapshot against it.
 const additionalByName=new Map();
 for(const family of ADDITIONAL_FAMILIES)for(const form of family){
  const key=speciesName(form.name);
  if(!key||additionalByName.has(key))throw error('ADDITIONAL_FORM_NAME');
  additionalByName.set(key,form);
 }
 function additionalForm(name){
  const key=speciesName(name);
  return additionalByName.get(key)||null;
 }
 // Generated from f1-b-target-source-v1.json targets (name, sourceProfile.mainSkill).
 // Synchronous startup and backup validation run before the proposal JSON load.
 const pinnedSkills=new Map();
 for(const [code,names] of [
  ["Berry Burst",["ジュカイン"]],
  ["Charge Energy S",["ウツボット","カイリュー","チルタリス","ドオー","バシャーモ","バンギラス","ボスゴドラ","ラッタ"]],
  ["Charge Strength M",["エーフィ","オンバーン","デンリュウ","ヘルガー"]],
  ["Charge Strength M (Bad Dreams)",["ダークライ"]],
  ["Charge Strength S",["クワガノン","ダグトリオ","ドクロッグ","パンプジン (ギガだましゅ)","フライゴン","ライチュウ"]],
  ["Charge Strength S (Random)",["オーダイル","オコリザル","キテルグマ","ゲンガー","ゴローニャ","ジュペッタ","バクフーン","ヒノアラシ","メガニウム","ユキノオー"]],
  ["Charge Strength S (Stockpile)",["フワライド"]],
  ["Cooking Power-Up S",["グレイシア","ジバコイル","タツベイ","ボーマンダ","マスカーニャ","レントラー"]],
  ["Dream Shard Magnet S (Random)",["マルノーム"]],
  ["Energizing Cheer S",["キュウコン","キュワワー","リーフィア","ロコン"]],
  ["Energizing Cheer S (Heal Pulse)",["ラティアス"]],
  ["Energy for Everyone S",["サーナイト","ニンフィア","パーモット"]],
  ["Energy for Everyone S (Berry Juice)",["ツボツボ"]],
  ["Extra Helpful S",["ミカルゲ"]],
  ["Helper Boost",["エンテイ","スイクン","ライコウ"]],
  ["Ingredient Draw S",["サンドパン"]],
  ["Ingredient Magnet S",["カメックス","ガルーラ","トドゼルガ","バタフリー","フシギバナ","リザードン"]],
  ["Ingredient Magnet S (Present)",["デリバード"]],
  ["Metronome",["トゲキッス"]],
  ["Skill Copy (Transform)",["メタモン"]],
  ["Tasty Chance S",["タマザラシ (ホリデー)","デデンネ","ミズゴロウ","ラグラージ"]],
  ["Versatile",["ミュウ"]],
 ])for(const name of names)pinnedSkills.set(speciesName(name),code);
 function formSkill(name){
  const key=speciesName(name);
  return pinnedSkills.get(key)??additionalByName.get(key)?.sourceProfile.mainSkill;
 }
 function validateSource(snapshot){
  if(snapshot?.schema!==PIN.schema||
   snapshot?.status!=='SOURCE_MAPPED_CALCULATION_BLOCKED'||
   snapshot?.initialInput?.rowCount!==PIN.rowCount||
   snapshot?.initialInput?.distinctSpeciesForms!==PIN.formCount||
   snapshot?.upstream?.commit!==PIN.commit||
   snapshot?.upstream?.pokemonJson?.gitBlob!==PIN.blob||
   snapshot?.constraints?.energyCalculation!=='NOT_IMPLEMENTED'||
   snapshot?.constraints?.individualConfigurations!=='ALL_LEGAL_BUILDS_OF_SELECTED_SPECIES_FORMS'||
   !Array.isArray(snapshot?.targets)||snapshot.targets.length!==PIN.formCount)
   throw error('PROVENANCE');
  const dict=snapshot.dictionaries;
  if(!dict?.ingredients||!dict?.natures||!dict?.subskills||!dict?.mainSkills)
   throw error('DICTIONARIES');
  if(SUBSKILL_KEYS.some(k=>!norm(dict.subskills[k]))||
     MEW_SKILL_KEYS.some(k=>!norm(dict.mainSkills[k])))
   throw error('LEGAL_RULE_DICTIONARY_DRIFT');
  // Reject ambiguous lookup keys, including collisions with the added families.
  for(const table of [dict.natures,dict.subskills,dict.ingredients,dict.mainSkills]){
   const keys=Object.values(table).map(norm);
   if(new Set(keys).size!==keys.length)throw error('DICTIONARIES');
  }
  const byName=new Map(),bySource=new Set();
  for(const target of snapshot.targets){
   const n=speciesName(target?.name),p=target?.sourceProfile;
   if(!n||byName.has(n)||additionalByName.has(n)||!norm(target?.upstreamName)||
      bySource.has(target.upstreamName)||!Number.isInteger(target?.pokedexId)||
      target.pokedexId<=0||target.status!=='SOURCE_MAPPED_CALCULATION_BLOCKED'||
      !p||!Number.isFinite(p.frequency)||p.frequency<=0||
      !Number.isFinite(p.ingredientRate)||!Number.isFinite(p.skillRate)||
      !norm(p.mainSkillJa)||!p.ing1)
    throw error('TARGET_PROFILE');
   byName.set(n,target);bySource.add(target.upstreamName);
  }
  if(byName.get('ミュウ')?.upstreamName!=='Mew'||
     byName.get('ダークライ')?.upstreamName!=='Darkrai')
   throw error('SPECIAL_IDENTITY');
  return byName;
 }
 function normalFood(t,slot,food,dict){
  const profile=t.sourceProfile,refs=[profile.ing1,profile.ing2,profile.ing3].slice(0,slot);
  let unknown=false;
  const allowed=[];
  for(const ref of refs){
   if(!ref)continue;
   if(ref.name==='unknown'){unknown=true;continue;}
   const count=ref['c'+slot];
   if(typeof count!=='number'||count<=0)continue;
   const jp=dict.ingredients[ref.name];
   if(!norm(jp))return 'SOURCE_UNKNOWN';
   allowed.push(norm(jp));
  }
  if(allowed.includes(food))return 'SOURCE_MATCH';
  return unknown?'SOURCE_UNKNOWN':'INVALID_FOOD';
 }
 function specialFood(t,slot,food,dict){
  const pool=SPECIAL_FOODS[t.name][slot-1];
  for(const key of Object.keys(pool)){
   if(norm(dict.ingredients[key])===food&&pool[key]>0)return 'SOURCE_MATCH';
  }
  return 'INVALID_FOOD';
 }
 // Returned reports contain only species identity, statuses and reason codes.
 // No nickname, custom individual stats, level, foods or subs are echoed.
 function auditBuild(row,snapshot){
  const targets=validateSource(snapshot);
  if(!row||typeof row!=='object'||Array.isArray(row))throw error('INDIVIDUAL');
  const name=speciesName(row.pokemon),t=targets.get(name)||additionalForm(name);
  if(!t)return Object.freeze({speciesForm:name||null,inScope:false,
   status:'OUTSIDE_SCOPE',reasons:freezeArray(['OUTSIDE_F1_SCOPE']),calculation:'BLOCKED'});
  const dict=snapshot.dictionaries,foods=[],subs=[],reasons=[];
  const special=Object.prototype.hasOwnProperty.call(SPECIAL_FOODS,name);
  const add=(field,code)=>{if(code!=='SOURCE_MATCH')reasons.push(field+':'+code);};
  for(let i=1;i<=3;i++){
   const value=norm(row['ing'+i]);
   let code;
   if(empty(row['ing'+i])){
    code=i===1||(!special&&i===2)?'INPUT_MISSING':'UNSET_SLOT';
   }else code=special?specialFood(t,i,value,dict):normalFood(t,i,value,dict);
   foods.push(code);add('ing'+i,code);
  }
  // Mew initially has first two ingredient slots. Darkrai may unlock slots 2/3.
  if(name==='ミュウ'&&foods[1]==='UNSET_SLOT'){
   foods[1]='INPUT_MISSING';add('ing2','INPUT_MISSING');
  }
  if(special&&foods[2]!=='UNSET_SLOT'&&foods[1]==='UNSET_SLOT'){
   foods[2]='INVALID_UNLOCK_ORDER';add('ing3','INVALID_UNLOCK_ORDER');
  }
  const knownNatures=new Set(Object.values(dict.natures).map(norm));
  const nature=knownNatures.has(norm(row.nature))?'SOURCE_MATCH':'INVALID_NATURE';
  add('nature',nature);
  // Keep the explicit form for direct catches. Flag a conflicting evolution
  // path for review without modifying the original nature or saved individual.
  const evolutionMismatch=t.pokedexId===849&&nature==='SOURCE_MATCH'&&
    t.upstreamName!=='Toxtricity ('+evolutionVariant(row.nature,dict.natures)+')';
  if(evolutionMismatch)add('nature','DIRECT_CATCH_ORIGIN_UNVERIFIED');
  const allowedSubs=new Set(SUBSKILL_KEYS.map(key=>norm(dict.subskills[key])));
  const observed=new Set();
  for(let i=0;i<SLOTS.length;i++){
   const key=SLOTS[i],value=norm(row[key]);
   let code='SOURCE_MATCH';
   if(empty(row[key]))code='UNSET_SLOT';
   else if(!allowedSubs.has(value))code='INVALID_SUBSKILL';
   else if(observed.has(value))code='DUPLICATE_SUBSKILL';
   if(code==='SOURCE_MATCH')observed.add(value);
   subs.push(code);add(key,code);
  }
  if(special){
   for(let i=1;i<subs.length;i++){
    if(subs[i]!=='UNSET_SLOT'&&subs[i-1]==='UNSET_SLOT'){
     subs[i]='INVALID_UNLOCK_ORDER';add(SLOTS[i],'INVALID_UNLOCK_ORDER');
    }
   }
  }
  const skillName=norm(row.mainSkill);
  let mainSkill='SOURCE_MATCH';
  if(!skillName)mainSkill='INPUT_MISSING';
  else if(name==='ミュウ'){
   // The base name "Versatile" is a mechanic, not the selected effect.
   // A generic S label is ambiguous with S(random) in exported versions.
   if(mewSelection(skillName,dict))mainSkill='SPECIAL_EFFECT_UNMODELED';
   else if(skillName===norm(t.sourceProfile.mainSkillJa)||
           skillName===norm(dict.mainSkills['Charge Strength S']))
    mainSkill='SPECIAL_EFFECT_AMBIGUOUS';
   else mainSkill='INVALID_MEW_SKILL';
  }else if(skillName!==norm(t.sourceProfile.mainSkillJa))mainSkill='INVALID_MAIN_SKILL';
  add('mainSkill',mainSkill);
  const hasInvalid=[...foods,nature,...subs,mainSkill].some(c=>c.startsWith('INVALID')||c==='DUPLICATE_SUBSKILL');
  const needsReview=special||[...foods,...subs,mainSkill].some(c=>
   c==='SOURCE_UNKNOWN'||c==='UNSET_SLOT'||c==='INPUT_MISSING'||c.startsWith('SPECIAL_'));
  const status=hasInvalid?'INVALID':needsReview?'REVIEW_REQUIRED':'SOURCE_COMPATIBLE';
  return Object.freeze({
   speciesForm:name,inScope:true,status,
   ...(evolutionMismatch?{evolutionMismatch:true}:{}),
   checks:Object.freeze({ingredients:freezeArray(foods),nature,
    subskills:freezeArray(subs),mainSkill}),
   reasons:freezeArray(reasons),
   // Even SOURCE_COMPATIBLE is NOT an exhaustive legal-build certification.
   // Numeric energy, recipe, bag and main-skill-level rules are F1-C gates.
   calculation:'BLOCKED',energyModel:'NOT_VERIFIED',
   userRowsRetained:false
  });
 }
 function auditRoster(parsed,snapshot){
  const targets=validateSource(snapshot);
  if(parsed?.ok!==true||!Array.isArray(parsed.items)||parsed.items.length!==PIN.rowCount||
     (Array.isArray(parsed.errors)&&parsed.errors.length))
   throw error('CSV_COUNT_OR_PARSE');
  const reports=parsed.items.map(row=>auditBuild(row,snapshot));
  const names=new Set(reports.map(r=>r.speciesForm));
  if(names.size!==PIN.formCount||[...names].some(n=>!targets.has(n)))
   throw error('TARGET_SET');
  const summary={SOURCE_COMPATIBLE:0,REVIEW_REQUIRED:0,INVALID:0,OUTSIDE_SCOPE:0};
  for(const r of reports)summary[r.status]++;
  return Object.freeze({
   individualCount:PIN.rowCount,speciesFormCount:PIN.formCount,
   sourceCompatible:summary.SOURCE_COMPATIBLE,
   reviewRequired:summary.REVIEW_REQUIRED,invalid:summary.INVALID,
   calculation:'BLOCKED',userRowsRetained:false
  });
 }
 return Object.freeze({PIN,norm,speciesName,SUBSKILL_KEYS,MEW_SKILL_KEYS,MEW_RATES,mewSelection,SPECIAL_FOODS,
  ADDITIONAL_FAMILIES,evolutionVariant,additionalForm,formSkill,validateSource,auditBuild,auditRoster});
});
