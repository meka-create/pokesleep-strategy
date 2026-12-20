// Independent v203 reference assets, never loaded by the installed site.
const root=require('node:path').resolve(__dirname,'..');
module.exports=file=>require('node:child_process').execFileSync('git',
 ['show','12023bf9e15f613ff1e2559efa5c17b93efeb667:'+file],{cwd:root,encoding:'utf8'});
