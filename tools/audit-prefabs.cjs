const fs=require('node:fs');
const path=require('node:path');
const base='E:/AIGame/ChickenCoop/assets/resources/prefabs/ui';
const files=fs.readdirSync(base).filter(n=>n.endsWith('.prefab')).map(n=>path.join(base,n));
const issues=[];
const summaries=[];
for(const file of files){
 const d=JSON.parse(fs.readFileSync(file,'utf8'));const name=path.basename(file,'.prefab');let nodes=0,labels=0,sprites=0,buttons=0;
 const seen=new Set();
 const walk=(i,parentPath,anc)=>{
  const n=d[i];if(!n||n.__type__!=='cc.Node')return;nodes++;
  const p=parentPath?parentPath+'/'+n._name:n._name;const key=p;
  if(seen.has(key))issues.push({prefab:name,type:'duplicate-path',path:p});else seen.add(key);
  const comps=(n._components||[]).map(r=>d[r.__id__]).filter(Boolean);
  const t=comps.find(c=>c.__type__==='cc.UITransform');
  if(!t&&comps.some(c=>['cc.Sprite','cc.Label','cc.Graphics','cc.Button','cc.Mask'].includes(c.__type__)))issues.push({prefab:name,type:'missing-uitransform',path:p});
  if(t&&(!Number.isFinite(t._contentSize?.width)||!Number.isFinite(t._contentSize?.height)||t._contentSize.width<0||t._contentSize.height<0))issues.push({prefab:name,type:'invalid-size',path:p,size:t._contentSize});
  for(const c of comps){
   if(c.__type__==='cc.Label'){labels++;if(!n._active&&c._string&&c._string!=='操作'&&c._string!=='—')issues.push({prefab:name,type:'hidden-label',path:p,text:c._string});}
   if(c.__type__==='cc.Sprite'){sprites++;if(c._enabled&&!c._spriteFrame)issues.push({prefab:name,type:'enabled-sprite-no-frame',path:p});}
   if(c.__type__==='cc.Button'){buttons++;if(!comps.some(x=>x.__type__==='cc.UITransform'))issues.push({prefab:name,type:'button-no-transform',path:p});}
  }
  const duplicate=(n._children||[]).map(r=>d[r.__id__]?._name).filter((v,k,a)=>a.indexOf(v)!==k);
  if(duplicate.length)issues.push({prefab:name,type:'duplicate-sibling',path:p,names:[...new Set(duplicate)]});
  for(const r of n._children||[])walk(r.__id__,p,anc.concat(n._name));
 };
 walk(1,'',[]);summaries.push({prefab:name,nodes,labels,sprites,buttons});
}
fs.writeFileSync('E:/AIGame/ChickenCoop/outputs/prefab-audit.json',JSON.stringify({issues,summaries},null,2),'utf8');
console.log(JSON.stringify({prefabs:files.length,issues:issues.length,summaries},null,2));
