const fs=require('fs'),path=require('path'),{createRequire}=require('module')
const test=path.resolve('tests/f4-f5-v175-healer-priority.test.cjs')
const src=fs.readFileSync(test,'utf8').replaceAll('\r\n','\n')
const out=process.env.F13_OUT||__dirname
const save=(name,x)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(x,null,1)+'\n')
function run(body,auto=false){
 const req=n=>n==='node:test'?{test:(name,fn)=>{if(auto&&name.startsWith('H05-01'))fn()}}:createRequire(test)(n)
 new Function('require','__dirname','save',body)(req,path.dirname(test),save)
}
if(['auto','switch'].includes(process.argv[2])){
 run(src.replace('const start={...v177Context(cookingBox,PRE,settings),autoSleep:false','const start={...v177Context(cookingBox,PRE,settings),autoSleep:'+String(process.argv[2]==='auto'))
 .replace("assert.equal(proposal.selectedSecondary,null);\n  report.push", "assert(proposal.healerComparison.one && proposal.healerComparison.two);\n  report.push")
 .replace("stage:'F4',selected:proposal.selectedPrimary","stage:'F4',secondary:proposal.selectedSecondary,selected:proposal.selectedPrimary")
 .replace('if(control)live.conditionRevision','live.autoSleep=true;if(control)live.conditionRevision')
 .replace('const next=mid.reference(live,adopted','const before=JSON.stringify([live.inventoryValues,adopted]);const next=mid.reference(live,adopted')
 .replace('const [one,two]=trace.pop();',`assert.equal(before,JSON.stringify([live.inventoryValues,adopted]));
 for(const w of next.slots.slice(next.anchorIndex+1))if(w.slot!=='sleep'){
 assert.equal(w.team[4],next.selectedPrimary);
 if(w.slot==='morning'&&next.selectedSecondary)assert.equal(w.team[3],next.selectedSecondary)}
 const [one,two]=trace.pop();`)
 .replace('if(process.env.H05_REPORT)fs.writeFileSync(process.env.H05_REPORT,JSON.stringify(report,null,2)+\'\\n\');',"save(process.argv[2],report);"),true)
}else run(src+'\n'+fs.readFileSync(path.join(__dirname,process.argv[2]==='scores'?'scores.cjs':'fixed.cjs'),'utf8'))
