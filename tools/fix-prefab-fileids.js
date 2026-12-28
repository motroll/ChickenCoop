const fs=require('fs'),path=require('path'),crypto=require('crypto'); const root='assets/resources/prefabs/ui';
for(const file of fs.readdirSync(root).filter(f=>f.endsWith('.prefab'))){
 const full=path.join(root,file); const data=JSON.parse(fs.readFileSync(full,'utf8')); const name=file.slice(0,-6); const digest=crypto.createHash('md5').update(`ChickenCoop:UI:${name}:root`).digest('base64').replace(/=+$/,'');
 const info=data.find(x=>x.__type__==='cc.PrefabInfo'); if(info) info.fileId=digest;
 fs.writeFileSync(full,JSON.stringify(data,null,2)+'\n');
}
