const fs=require('fs'),path=require('path');
const root='assets/resources/prefabs/ui';
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const full=path.join(dir,entry.name);return entry.isDirectory()?files(full):entry.name.endsWith('.prefab')?[full]:[];});}
for(const full of files(root)){
  const a=JSON.parse(fs.readFileSync(full)); const ids=new Set(a.map((_,i)=>i)); let ok=true;
  for(const item of a){for(const key of ['_prefab','__prefab']){const ref=item[key]; if(ref&&typeof ref.__id__==='number'&&!ids.has(ref.__id__))ok=false;} for(const refKey of ['_parent','node','root','asset']){const ref=item[refKey]; if(ref&&typeof ref.__id__==='number'&&!ids.has(ref.__id__))ok=false;}}
  console.log(path.relative(root,full),ok?'refs-ok':'refs-bad');
}
