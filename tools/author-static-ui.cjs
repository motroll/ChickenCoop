const fs=require('fs'),path=require('path'),crypto=require('crypto');
const prefabDir='assets/resources/prefabs/ui';
const assetDir='assets/resources/yard';
function prefabFiles(folder){return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>{const full=path.join(folder,entry.name);return entry.isDirectory()?prefabFiles(full):entry.name.endsWith('.prefab')?[full]:[]})}
const wanted=['oak','album','battle_skills','battle_stores','battle_wave','consign','counter','draft','encounter','forge','homecoming','hunt','ledger','orders','pass_0','pass_1','pass_2','progress','quote','raid','stall','track','welcome','yard_0','yard_1','yard_2'];
function pngSize(file){const fallback=path.join('temp','art-preview-128-80','yard',path.basename(file));const b=fs.readFileSync(fallback);if(b.readUInt32BE(0)!==0x89504e47)throw new Error('not png '+fallback);return {w:b.readUInt32BE(16),h:b.readUInt32BE(20)}}
function ensureSpriteFrame(name){
 const p=path.join(assetDir,`board_${name}.png.meta`);if(!fs.existsSync(p))return null;
 const m=JSON.parse(fs.readFileSync(p,'utf8'));const frames=Object.values(m.subMetas||{}).filter(x=>x.importer==='sprite-frame');if(frames.length)return frames[0].uuid;
 const root=m.uuid, texture=Object.values(m.subMetas||{}).find(x=>x.importer==='texture');if(!texture)throw new Error(`no texture submeta: ${p}`);
 const {w,h}=pngSize(path.join(assetDir,`board_${name}.png`));
 const id='f9941';
 m.subMetas[id]={importer:'sprite-frame',uuid:`${root}@${id}`,displayName:`board_${name}`,id,name:'spriteFrame',userData:{trimType:'none',trimThreshold:1,rotated:false,offsetX:0,offsetY:0,trimX:0,trimY:0,width:w,height:h,rawWidth:w,rawHeight:h,borderTop:0,borderBottom:0,borderLeft:0,borderRight:0,packable:false,isUuid:true,imageUuidOrDatabaseUri:texture.uuid,atlasUuid:'',vertices:{rawPosition:[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],indexes:[0,1,2,2,1,3],uv:[0,h,w,h,0,0,w,0],nuv:[0,0,1,0,0,1,1,1],minPos:[-w/2,-h/2,0],maxPos:[w/2,h/2,0]},pixelsToUnit:100,pivotX:.5,pivotY:.5,meshType:0},ver:'1.0.12',imported:true,files:['.json'],subMetas:{}};
 m.userData={type:'sprite-frame',fixAlphaTransparencyArtifacts:true,hasAlpha:true,redirect:texture.uuid};
 fs.writeFileSync(p,JSON.stringify(m,null,2)+'\n');return `${root}@${id}`;
}
const frames=new Map();for(const name of wanted){const uuid=ensureSpriteFrame(name);if(uuid)frames.set(name,uuid)}
function removeNode(d,name){
 const root=d[0].data.__id__, rootNode=d[root];const targetId=(rootNode._children||[]).find(r=>d[r.__id__]?._name===name)?.__id__;if(targetId==null)return false;
 const remove=new Set([targetId]);const t=d[targetId];for(const r of (t._components||[])){remove.add(r.__id__);const c=d[r.__id__];if(c?.__prefab?.__id__!=null)remove.add(c.__prefab.__id__)}if(t._prefab?.__id__!=null)remove.add(t._prefab.__id__);
 const map=new Map();let next=0;for(let i=0;i<d.length;i++)if(!remove.has(i))map.set(i,next++);
 const walk=(v,parent,key)=>{
   if(Array.isArray(v)){for(let i=v.length-1;i>=0;i--){const x=v[i];if(x&&typeof x==='object'&&typeof x.__id__==='number'&&remove.has(x.__id__))v.splice(i,1);else walk(x,v,i)}}
   else if(v&&typeof v==='object'){for(const k of Object.keys(v)){const x=v[k];if(x&&typeof x==='object'&&typeof x.__id__==='number'){if(remove.has(x.__id__)){delete v[k];continue}x.__id__=map.get(x.__id__)}else walk(x,v,k)}}
 };
 const out=d.filter((_,i)=>!remove.has(i));for(const v of out)walk(v,null,null);fs.splice=undefined;
 // root child was removed by walk; serialize compacted array.
 d.length=0;out.forEach(v=>d.push(v));return true;
}
function refPath(d,node){const ref=r=>d[r.__id__];const names=[];let cur=node;while(cur){names.unshift(cur._name);cur=cur._parent?ref(cur._parent):null}return names.join('/')}
const mapByParent={
 'Adventure/AdventureBoard/Illustration':'oak','Adventure/BattleSkills/Illustration':'battle_skills','Adventure/EncounterBoard/Illustration':'encounter',
 'Album/NoticeBoard/Illustration':'oak','Album/FarmBook/Illustration':'ledger','Album/FarmAccount/Illustration':'ledger','Album/RaidVista/Illustration':'raid',
 'Arena/ArenaBoard/Illustration':'oak','Arena/RosterBook/Illustration':'oak','Arena/Duel/Illustration':'oak',
 'Atlas/AtlasBoard/Illustration':'oak','Atlas/Ladder/Illustration':'oak',
 'Errand/ErrandBoard/Illustration':'oak',
 'EstateBoardPanel/Illustration':'oak','Estate/ManorDecorationShelf/Illustration':'stall',
 'Growth/FarmJournal/Illustration':'progress','Growth/PerkDraft/Illustration':'draft','Growth/Homecoming/Illustration':'homecoming',
 'Legacy/LegacyBoard/Illustration':'oak','Life/LifeBook/Illustration':'oak','Report/BossChest/Illustration':'oak',
 'Workshop/WorkshopBoard/Illustration':'oak',
 'Pass/PassBoard/PassArt':'pass_0',
 'Workshop/Workshop/TaskBook':'route_life','Workshop/Workshop/Stage/Woodshop':'forge'
};
for(const p of prefabFiles(prefabDir)){const file=path.basename(p),d=JSON.parse(fs.readFileSync(p,'utf8'));if(removeNode(d,'__EditorPreview'))console.log('removed preview',file);const ref=r=>d[r.__id__];let changed=false;for(const item of d){if(item?.__type__!=='cc.Node')continue;const pathName=refPath(d,item);const key=mapByParent[pathName];if(!key||!frames.has(key))continue;const sprite=(item._components||[]).map(ref).find(c=>c?.__type__==='cc.Sprite');if(!sprite)continue;sprite._spriteFrame={__uuid__:frames.get(key),__expectedType__:'cc.SpriteFrame'};sprite._sizeMode=0;changed=true;console.log('authored',file,pathName,'<-',key)}if(changed||file!=='Node.prefab')fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n')}
console.log('frames',Object.fromEntries(frames));

