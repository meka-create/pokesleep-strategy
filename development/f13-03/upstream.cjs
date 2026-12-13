const path=require('path'),fs=require('fs'),assert=require('assert/strict')
const out=path.resolve(process.env.F13_OUT||__dirname)
const root=process.argv[2], ts=require(path.resolve(root,'../node_modules/typescript'))
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const get=f=>require(path.resolve(root,'src',f))
const mons=get('data/pokemon.json'),cat=require(path.join(out,'catalog.json'))
const names=get('i18n/ja/skills.json').skills
const s=get('util/MainSkill')
const newer=require(path.resolve(root,'../latest/pokemon.json'))
console.log(newer.filter(p=>!mons.some(q=>q.name===p.name)).map(x=>x.name))
for(const c of cat){
 const p=mons.find(p=>p.name===c.en)
 assert(p,c.en)
 assert.equal(names[c.code].name,require('../../f1/f1-b-target-source-v1.json').dictionaries.mainSkills[c.code])
 assert.deepEqual([p.specialty,p.skill,p.skillRate,s.getMaxSkillLevel(p.skill)],[c.role,c.code,c.rate,c.max],c.en)
 assert.deepEqual(p,newer.find(x=>x.name===c.en))
}
const Iv=get('util/PokemonIv').default,Strength=get('util/PokemonStrength')
const Nature=get('util/Nature').default
const Sub=get('util/SubSkill').default,List=get('util/SubSkillList').default
const subSkills=new List({lv10:new Sub('Sleep EXP Bonus'),lv25:new Sub('Research EXP Bonus'),lv50:new Sub('Dream Shard Bonus')})
const param=Strength.createStrengthParameter({period:168,fieldBonus:50,fieldIndex:4,pityProc:false,recipeLevel:70})
const results=require(path.join(out,'N.json')).items.map(r=>{
 const pokemonName=cat.find(c=>c.name===r.pokemon).en
 const iv=new Iv({pokemonName,subSkills,nature:new Nature('Hardy'),level:50,skillLevel:6,ingredient:'AAA'})
 const result=new Strength.default(iv,param).calculate()
 return {pokemonName,iv,result}
})
fs.writeFileSync(path.join(out,'upstream.json'),JSON.stringify({param,results},null,1))
console.log(results.map(x=>[x.pokemonName,x.result.skillCount,x.result.skillValuePerTrigger]))
