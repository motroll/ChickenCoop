const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const assets = path.join(root,'assets');
const dir = path.join(assets,'resources/prefabs/ui');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const source = file => fs.readFileSync(path.join(assets,'scripts',file+'.ts'),'utf8');
function prefabFiles(folder){
    return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>{
        const full=path.join(folder,entry.name);
        return entry.isDirectory()?prefabFiles(full):entry.name.endsWith('.prefab')?[full]:[];
    });
}
const allPrefabFiles = prefabFiles(dir);
const prefabPath = name => allPrefabFiles.find(file => path.basename(file,'.prefab')===name);
const nodeNames = file => new Set(read(prefabPath(file)).filter(item => item?.__type__ === 'cc.Node').map(item => item._name));
// Split prefab assets keep their asset name as the root name.  The runtime
// mounts them under a functional alias (BattleSkills/FarmBook/etc.), but the
// alias is not the prefab hierarchy's identity and must not make the audit
// reject otherwise valid, editable prefabs.
const splitRoot = Object.fromEntries(['AdventureBattleSkills','AlbumFarmBook','AlbumFarmAccount','AlbumRaidVista','ArenaRosterBook','ArenaDuel','GrowthPerkDraft','GrowthHomecoming','EstateBoardPanel','PanelsQuote','PanelsEncounterBoard'].map(name => [name, name]));
const bound = ['Login','Daily','Coin','World','Board','Hud','Cockfight','Panels','Growth','Workshop','Album','Shortcuts','Errand','Atlas','Estate','Arena','Adventure','Life','Report','Pass','Legacy','Sneak','VillageMap'];
const frames = new Set();
for (const file of fs.readdirSync(assets,{recursive:true})) {
    if (!/\.(png|jpe?g|webp)\.meta$/i.test(file)) continue;
    const {subMetas} = read(path.join(assets,file));
    for (const entry of Object.values(subMetas || {})) {
        if (entry.importer === 'sprite-frame') frames.add(entry.uuid);
    }
}
const prefabs = allPrefabFiles.map(file=>path.basename(file));
const uuids = new Set();
const required = ['Login','World','Hud','Panels','Daily','Growth','Album','Shortcuts','Adventure','Workshop','Errand','Cockfight','Atlas','Arena','VillageMap','Estate','Life','Report','Legacy','Sneak','Pass','Coin','Board','Node'];
for (const name of required) assert.ok(prefabs.includes(name+'.prefab'),`missing ${name}`);
const daily = new Map();
function bounds(node,transform){
    const {x,y}=node._lpos, {width,height}=transform._contentSize, a=transform._anchorPoint;
    const x1=-width*a.x,x2=width+x1,y1=-height*a.y,y2=height+y1;
    const angle=(node._euler?.z||0)*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle);
    const xs=[],ys=[];
    for(const u of [x1,x2])for(const v of [y1,y2]){
        const dx=u*node._lscale.x,dy=v*node._lscale.y;
        xs.push(x+dx*c-dy*s);ys.push(y+dx*s+dy*c);
    }
    return {left:Math.min(...xs),right:Math.max(...xs),top:Math.max(...ys),bottom:Math.min(...ys),x1,x2,y1,y2};
}
function audit(full){
    const file=path.basename(full),data=read(full),name=file.slice(0,-7);
    const ref=r=>data[r?.__id__],top=ref(data[0].data),uuid=read(full+'.meta').uuid;
    assert.equal(data[0]._name,name,file);assert.equal(top._name,splitRoot[name] || name,file);
    assert.ok(uuid&&!uuids.has(uuid),`duplicate asset UUID: ${file}`);uuids.add(uuid);
    assert.ok(!fs.existsSync(path.join(assets,'prefabs/ui',file)),`duplicate editor copy: ${file}`);
    const seen=new Set(),parts=new Set(),ids=new Set();
    function info(r,type,label){
        const item=ref(r);assert.equal(item?.__type__,type,label);
        assert.ok(item.fileId&&!ids.has(item.fileId),`missing/duplicate fileId ${label}`);ids.add(item.fileId);
        return item;
    }
    function visit(n,parent,label,outer){
        assert.equal(n?.__type__,'cc.Node',label);
        assert.ok(!seen.has(n),`duplicate child ${label}`);seen.add(n);
        assert.ok(ref(n._parent)===parent,`wrong parent ${label}`);
        const meta=info(n._prefab,'cc.PrefabInfo',label);
        assert.ok(ref(meta.root)===top&&ref(meta.asset)===data[0],`wrong prefab root ${label}`);
        const components=n._components.map(ref);
        for(const part of components){
            assert.ok(part&&ref(part.node)===n&&!parts.has(part),`wrong component owner ${label}`);
            parts.add(part);info(part.__prefab,'cc.CompPrefabInfo',label);
            if(part._spriteFrame)assert.ok(frames.has(part._spriteFrame.__uuid__),`not a SpriteFrame: ${label}`);
            if(part.__type__==='cc.Button')assert.ok(ref(part._target)===n,`button target ${label}`);
        }
        const tr=components.find(c=>c.__type__==='cc.UITransform');assert.ok(tr,label);
        const box=bounds(n,tr);
        if(bound.includes(name)){
            assert.notEqual(n._name,'__EditorPreview',label);
            if(outer && !(name==='Atlas' && ['Pan','Terrain','MapTint'].includes(n._name))){
                const gap=Math.min(box.left-outer.x1,outer.x2-box.right,box.bottom-outer.y1,outer.y2-box.top);
                assert.ok(gap>=-.001,`out of parent: ${label} (${gap}px)`);
                if(n._name==='ReadyDot')assert.ok(gap>=4,`dot inset: ${label}`);
                if(/^DailyClaim\d+$/.test(n._name))assert.ok(gap>=4,`button inset: ${label}`);
            }
            if(name==='Daily')daily.set(label,box);
        }
        for(const child of n._children.map(ref))visit(child,n,label+'/'+child?._name,box);
    }
    visit(top,undefined,name);
    assert.equal(seen.size,data.filter(n=>n.__type__==='cc.Node').length,`unreachable nodes: ${name}`);
    assert.equal(parts.size,data.filter(n=>n.node?.__id__!=null).length,`orphan component: ${name}`);
    if(bound.includes(name))console.log(`${name}: ${seen.size} nodes, ${parts.size} components`);
}
for(const file of allPrefabFiles)audit(file);
const box=key=>daily.get('Daily/Board/'+key);
const check=box('CheckinSection'),tasks=box('TaskSection'),summary=box('SummarySection');
assert.ok(check.bottom-tasks.top>=4&&tasks.bottom-summary.top>=8,'Daily: sections touch');
assert.ok(check.top<=232&&tasks.bottom>=-156,'Daily: green panel clearance');
assert.ok(summary.top<=-168&&summary.bottom>=-294,'Daily: summary outside yellow strip');
for(let i=0;i<4;i++){
    const row=box('TaskSection/DailyRow'+i);
    const prev=box('TaskSection/'+(i?'DailyRow'+(i-1):'Title'));
    assert.ok(prev.bottom-row.top>=2,`Daily: row ${i} touches previous row`);
}
for(let i=0;i<7;i++){
    const tile=box('CheckinSection/DailyTile'+i);
    assert.ok(check.y2-tile.top>=3 && tile.bottom-check.y1>=3,`Daily: tile ${i} inset`);
    if(i)assert.ok(tile.left-box('CheckinSection/DailyTile'+(i-1)).right>=2,'Daily: tile spacing');
}
for(const name of bound){
    const view=source(name==='Board'?'FarmBoard':name==='Hud'?'Hud':name==='Panels'?'Panels':name==='Shortcuts'?'Game':name==='Estate'?'ManorView':name==='VillageMap'?'VillageMap':name+'View');
    assert.ok(view.includes(`'${name}'`)&&view.includes('PrefabUI.mount('),name);
    if(name==='Panels') {
        assert.match(view,/this\.screen\s*=\s*PrefabUI\.mount\(parent, 'Panels'/);
        assert.match(view,/uiChild\(this\.screen, 'PanelFrame'\)/);
        const panel=read(path.join(dir,'Panels.prefab'));
        const names=new Set(panel.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['PanelFrame','View_poultry','View_defense','View_tech','View_farm','ConfirmPurchase','SellEggs','Repair','Menu_daily']) assert.ok(names.has(requiredName),`Panels missing authored node ${requiredName}`);
        // Split board prefabs keep their asset names as roots and are renamed
        // to Quote/EncounterBoard only when mounted.  Validate the actual
        // authored content instead of requiring the runtime alias in the file.
        for (const prefab of ['PanelsQuote', 'PanelsEncounterBoard']) {
            const names = nodeNames(prefab);
            assert.ok(names.has('Illustration') && names.has('PanelTopGlow'), `${prefab} missing authored board content`);
        }
        continue;
    }
    if(name==='Shortcuts') {
        assert.match(source('Game'),/PrefabUI\.mount\(this\.node, 'Shortcuts'/);
        const shortcuts=read(path.join(dir,'Shortcuts.prefab'));
        const names=new Set(shortcuts.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['FarmLevelSign','FarmLevel','Experience','VillageLocatorSign','VillageLocator','VillageIcon','AlbumBadgeSign','AlbumBadge','WatchLamp','WatchEntry','StarterHint','WorkshopEntry','RoyalFind']) assert.ok(names.has(requiredName),`Shortcuts missing authored node ${requiredName}`);
        continue;
    }
    if(name==='Errand') {
        assert.match(view,/PrefabUI\.mount\(dialogs, 'Errand'/);
        const errand=read(path.join(dir,'Errand.prefab'));
        const names=new Set(errand.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','ErrandBoard','Parcel_0','Parcel_7','ErrandBack']) assert.ok(names.has(requiredName),`Errand missing authored node ${requiredName}`);
        continue;
    }
    if(name==='Atlas') {
        assert.match(view,/PrefabUI\.mount\(dialogs, 'Atlas'/);
        const atlas=read(path.join(dir,'Atlas.prefab'));
        const names=new Set(atlas.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','AtlasBoard','MapWindow','MapGround','Pan','Terrain','MapTint','AtlasCard','AtlasRoam','RoamYard','ArenaRank','Ladder']) assert.ok(names.has(requiredName),`Atlas missing authored node ${requiredName}`);
        continue;
    }
    if(name==='Estate') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'Estate'/);
        const estate=read(path.join(dir,'Estate.prefab'));
        const names=new Set(estate.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['ManorDecorationShelf','ManorInteractionSurface','ManorPlotGuides','ManorHeaderCrest','Manor_House','Manor_GroundLayerTab','Manor_Save','ManorTitle','ManorDefenseInfo','ManorBalance','ManorThemeTitle','ManorThemeCard0Preview','ManorThemeCard3Preview','ManorDragPreview']) assert.ok(names.has(requiredName),`Estate missing authored node ${requiredName}`);
        continue;
    }   if(name==='Album') {
        assert.match(view,/PrefabUI\.mount\(dialogs, 'Album'/);
        const album=read(path.join(dir,'Album.prefab'));
        const names=new Set(album.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','NoticeBoard','AlbumSkillPage','AlbumFarmAccountPage','AlbumTab_0','AlbumTab_5','AlbumBack','Skill_steal','Portrait','Neighbor_0','ConnectVillage','VisitGarden','VisitGuard_23']) assert.ok(names.has(requiredName),`Album missing authored node ${requiredName}`);
        for (const [prefab, required] of [['AlbumFarmBook', ['FirstReport']], ['AlbumFarmAccount', ['Label_-2090_0_17']], ['AlbumRaidVista', ['RaidBoss','Raider']]]) for (const requiredName of required) assert.ok(nodeNames(prefab).has(requiredName), `${prefab} missing authored node ${requiredName}`);
        // Album still creates variable card rows and village markers at runtime;
        // fixed chrome is authored in Album.prefab, while those data-driven
        // elements intentionally remain dynamic.
        continue;
    }    if(name==='Workshop') {
        assert.match(view,/PrefabUI\.mount\(dialogs, 'Workshop'/);
        const workshop=read(path.join(dir,'Workshop.prefab'));
        const names=new Set(workshop.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','WorkshopBoard','CloseWorkshop','BookGroup_0','BookGroup_4','Page_0','Page_7','Forge','TrialBoard','Family_0','Family_1','WatchSwitch','WatchApply','Partner_a','Parent_0','Line_0','Kit_0','Milestones','Paper','FitStage','GuardName','InventoryLining','EmptyBag','Bag_14','Bird_4','Lock_4','Keep_4','NurtureFocus_护卫伤害','NurtureFocus_护卫攻速','WorkshopBack']) assert.ok(names.has(requiredName),`Workshop missing authored node ${requiredName}`);
        assert.doesNotMatch(view,/\b(?:uiNode|uiLabel|uiButton|gameLabel|gameButton|addComponent|new Node)\s*\(/,name);
        continue;
    }    if(name==='Report') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'Report'/);
        const report=read(path.join(dir,'Report.prefab'));
        const names=new Set(report.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','BossChest','ReportInk','DamageBars','ClaimChest','SwitchReport','ShareReport','ShareCard','CardBars','CardCopy','CardBack']) assert.ok(names.has(requiredName),`Report missing authored node ${requiredName}`);
        continue;
    }    if(name==='Pass') {
        assert.match(view,/PrefabUI\.mount\(n,\s*'Pass'/);
        const pass=read(path.join(dir,'Pass.prefab'));
        const names=new Set(pass.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['PassBoard','PassArt','track','Tier_0','Tier_6','RankProgress','PassJobs','PassHatch','PassDress','PassCollect']) assert.ok(names.has(requiredName),`Pass missing authored node ${requiredName}`);
        continue;
    }    if(name==='Legacy') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'Legacy'/);
        const legacy=read(path.join(dir,'Legacy.prefab'));
        const names=new Set(legacy.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','LegacyBoard','Path_1','Path_2','Path_3','LegacyBack','LegacyConfirm']) assert.ok(names.has(requiredName),`Legacy missing authored node ${requiredName}`);
        continue;
    }    if(name==='Sneak') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'Sneak'/);
        const sneak=read(path.join(dir,'Sneak.prefab'));
        const names=new Set(sneak.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','MoonlitYard','Estate','Searchlight','NightFrame','SneakField','Suspicion','WatchdogCollar','Bandit']) assert.ok(names.has(requiredName),`Sneak missing authored node ${requiredName}`);
        continue;
    }    if(name==='VillageMap') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'VillageMap'/);
        const village=read(path.join(dir,'VillageMap.prefab'));
        const names=new Set(village.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','Valley','MapField','VisitManor','MapChrome','CompassBar','FestivalHall','HarvestMeter','Map_Connect','Map_Confirm']) assert.ok(names.has(requiredName),`VillageMap missing authored node ${requiredName}`);
        continue;
    }    if(name==='Life') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'Life'/);
        const life=read(path.join(dir,'Life.prefab'));
        const names=new Set(life.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','LifeBook','LifeTab_0','LifePage_0','LifePage_2','LifePortrait_0','HenHearts','Care_0','LifeBack']) assert.ok(names.has(requiredName),`Life missing authored node ${requiredName}`);
        continue;
    }    if(name==='Adventure') {
        assert.match(view,/PrefabUI\.mount\(parent, id === 'AdventureMenu' \? 'Adventure'/);
        const adventure=read(path.join(dir,'Adventure.prefab'));
        const names=new Set(adventure.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','AdventureBoard','Guide_0','Guide_6','GuidePage_0','GuidePage_6','Ability_0','Cast_0','Chapter_0','Species_0','PityMeter','BirdDemo','orders','hunt','consign','YardPreview_0','Season_0','Crest_iron']) assert.ok(names.has(requiredName),`Adventure missing authored node ${requiredName}`);
        continue;
    }    if(name==='Arena') {
        assert.match(view,/PrefabUI\.mount\(parent,\s*'Arena'/);
        const arena=read(path.join(dir,'Arena.prefab'));
        const names=new Set(arena.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','ArenaBoard','Promotion','MyContender','ArenaRoster','ArenaFilm']) assert.ok(names.has(requiredName),`Arena missing authored node ${requiredName}`);
        for (const [prefab, required] of [['ArenaRosterBook', ['SelectedHen','ArenaEquip']], ['ArenaDuel', ['Contender0','Contender1','Life0','Life1','ArenaSkip','ArenaReturn']]]) for (const requiredName of required) assert.ok(nodeNames(prefab).has(requiredName), `${prefab} missing authored node ${requiredName}`);
        continue;
    }    if(name==='Growth') {
        assert.match(view,/PrefabUI\.mount\(dialogs, 'Growth'/);
        const growth=read(path.join(dir,'Growth.prefab'));
        const names=new Set(growth.filter(item=>item.__type__==='cc.Node').map(item=>item._name));
        for(const requiredName of ['Scrim','FarmJournal','OpenLife','ProgressMeter']) assert.ok(names.has(requiredName),`Growth missing authored node ${requiredName}`);
        for (const [prefab, required] of [['GrowthPerkDraft', ['Pick_0','Pick_1','Pick_2']], ['GrowthHomecoming', ['FinalReport','ToggleHunt','ContinueRun']]]) for (const requiredName of required) assert.ok(nodeNames(prefab).has(requiredName), `${prefab} missing authored node ${requiredName}`);
        continue;
    }
    const body=name==='Board'?view.split('export function paintSign')[0]:view;
    assert.doesNotMatch(body,/\b(?:uiNode|uiLabel|uiButton|gameLabel|gameButton|addComponent|new Node)\s*\(/,name);
}
// Keep checks for the not-yet-migrated drawer during the transition.
const panels=source('Panels');
assert.match(panels,/uiNode\('DrawerHierarchy', view\)/);
assert.match(panels,/drawerBg\.active\s*=\s*false/);
assert.doesNotMatch(panels,/鸡舍状态|维护与扩建/);
assert.match(panels,/DrawerHierarchy/);
assert.match(source('UIKit'),/PrefabUI\.mount\(parent, 'Node'/);
for(const view of ['GrowthView','AlbumView','AdventureView','WorkshopView','ErrandView','AtlasView','ArenaView','VillageMap','ManorView','SneakView'])assert.match(source(view),/PrefabUI\.mount/);
console.log(`${prefabs.length} prefab hierarchies verified; ${bound.length} bound layouts; Daily gaps ${check.bottom-tasks.top}px / ${tasks.bottom-summary.top}px`);









