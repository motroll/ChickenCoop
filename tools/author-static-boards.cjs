const fs=require('fs'),path=require('path');const dir='assets/resources/prefabs/ui';
function prefabFiles(folder){return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>{const full=path.join(folder,entry.name);return entry.isDirectory()?prefabFiles(full):entry.name.endsWith('.prefab')?[full]:[]})}
const metas={};for(const f of fs.readdirSync('assets/resources/yard').filter(f=>f.endsWith('.png.meta'))){const m=JSON.parse(fs.readFileSync(path.join('assets/resources/yard',f)));const fr=Object.values(m.subMetas||{}).find(x=>x.importer==='sprite-frame');const match=f.match(/^board_(.*)\.png\.meta$/);if(fr&&match)metas[match[1]]=fr.uuid;}
const maps={AdventureBoard:'oak',BattleSkills:'battle_skills',EncounterBoard:'encounter',NoticeBoard:'oak',FarmBook:'ledger',FarmAccount:'ledger',RaidVista:'raid',ArenaBoard:'oak',RosterBook:'oak',Duel:'oak',AtlasBoard:'oak',Ladder:'oak',ErrandBoard:'oak',EstateBoard:'oak',ManorDecorationShelf:'stall',FarmJournal:'progress',PerkDraft:'draft',Homecoming:'homecoming',LegacyBoard:'oak',LifeBook:'oak',BossChest:'oak',WorkshopBoard:'oak'};
const spriteNamesToKeep=new Set(['Illustration','PassArt','TaskBook','Woodshop']);
const exact={PassArt:'pass_0',TaskBook:'route_life',Woodshop:'forge'};
for(const p of prefabFiles(dir)){const f=path.basename(p),d=JSON.parse(fs.readFileSync(p,'utf8'));const ref=r=>d[r.__id__];const nodeMap=new Map(d.map((x,i)=>[i,x]));let changed=false;
 for(const x of d){if(x?.__type__!=='cc.Node')continue;const sp=(x._components||[]).map(ref).find(c=>c?.__type__==='cc.Sprite');if(!sp)continue;let cur=x,anc=[];while(cur){anc.unshift(cur._name);cur=cur._parent?nodeMap.get(cur._parent.__id__):null}const parent=x._parent?nodeMap.get(x._parent.__id__):null;let key=null;
  if(exact[x._name]) key=exact[x._name];
  else if(x._name==='Illustration'&&parent&&maps[parent._name]) key=maps[parent._name];
  const mappedAncestor=anc.some(n=>maps[n]);
  if(mappedAncestor && !key && !anc.includes('ManorDecorationShelf')){if(sp._spriteFrame){sp._spriteFrame=null;changed=true;}}
  if(key&&metas[key]&&sp._spriteFrame?.__uuid__!==metas[key]){sp._spriteFrame={__uuid__:metas[key],__expectedType__:'cc.SpriteFrame'};sp._sizeMode=0;changed=true;console.log('authored',f,anc.join('/'),'<-',key)}
 }
 if(changed)fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n')
}
