import { isPrefabNode, placeRuntime, runtimeGraphics, sizeRuntime, PrefabUI } from './PrefabUI';
import { validLayout, watchLabel } from './Manor';
import { paintDecorLayer, paintFestivalMemorial } from './ManorArt';
import { counterPlan, exampleTrail, replay } from './Sneak';
import { SneakView } from './SneakView';
import { plots } from './VillageAtlas';
import { VillageMap } from './VillageMap';
import { visitGarden } from './Landscapes';
import { LANDMARKS, VILLAGE } from './FarmLife';
import { firstReport, recordFirst, lessonStage } from './Rookie';
import { NAV } from './Nav';
import { SCENES } from './Journal';
import { CHAPTERS } from './Adventure';
import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { albumLandingPage, Card, CARDS, KEYS, LIMIT, rank, title, trialLeft } from './Album';
import { FarmSave } from './FarmSave';
import { GuardArt, guardFrame } from './GuardArt';
import { Sim } from './Sim';
import { rankOf, RANKS, skinKey, THEMES } from './HarvestPass';
import { COOPS, coopTier } from './Growth';
import { FarmAction, Social, Neighbor, odds } from './Village';
import { GUARD_KEYS, Standing, VillageClient } from './VillageClient';
import { reveal, UIButton, uiButton as makeButton, uiLabel as makeLabel, uiNode as makeNode } from './UIKit';
import { hexColor, rgba } from './Utils';
import { board, paintSign, shortcut } from './FarmBoard';

function text(n: Node, value: string, x: number, y: number, size = 16, color = '#fff3d9', bold = false) {
    const key = `Label_${Math.round(x * 10)}_${Math.round(y * 10)}_${size}`;
    const cursors = (text as any)._cursors || ((text as any)._cursors = new WeakMap<Node, Map<string, number>>());
    const map = cursors.get(n) || new Map<string, number>();
    const index = map.get(key) || 0;
    map.set(key, index + 1); cursors.set(n, map);
    const authored = n.children.filter(child => child.name === key)[index];
    const l = authored?.getComponent(Label) || makeLabel(n, value, size, color, bold);
    l.string = value;
    if (!isPrefabNode(l.node)) {
        l.fontSize = size; l.color = hexColor(color); l.isBold = bold;
        l.lineHeight = size + 7;
    }
    placeRuntime(l.node, x, y);
    return l;
}
function button(n: Node, id: string, value: string, x: number, y: number, w: number, fn: () => void, color = '#237657', h = 40) {
    const b = makeButton(n, id, w, h, value, color, fn, paintSign); placeRuntime(b.node, x, y); return b;
}const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + ('0' + Math.floor(seconds % 60)).slice(-2);
const cream = '#fff1c4', gold = '#ffdf8c';

export class AlbumView {
    private badge: UIButton;
    private overlay: Node;
    private pages: Node[] = [];
    private tabs: UIButton[] = [];
    private header: Label;
    private note: Label;
    private status: Label;
    private confirm: UIButton;
    private counts: Label[] = [];
    private cards: UIButton[] = [];
    private selectedCard: Card | null = null;
    private neighbors: Node[] = [];
    private steals: UIButton[] = [];
    private names: Label[] = [];
    private actions: UIButton[];
    private bells: Node[] = [];
    private details: Label[] = [];
    private connection: UIButton;
    private nextPage: UIButton;
    private report: Label;
    private timeline=false;
    private timelineButton:UIButton;
    private milestones: Label;
    public readonly client: VillageClient;
    private map: VillageMap;
    private sneak?:SneakView;
    private boardNode: Node;
    public openArenaMap?:()=>void;
    public openMap() {
        if(this.client.busy || (!this.open && this.blocked()))return;
        recordFirst(this.s,0,true);
        this.action=null;this.confirm.node.active=false;
        this.overlay.active=true;
        if (typeof (this.overlay as any).setScale === 'function') reveal(this.overlay, .985);
        this.boardNode.active=false;this.map.show(true);
    }
    private last = '';
    private alive = true;
    private action: (() => void) | null = null;
    public get open() { return this.overlay.active; }
    /** Drawer entrance: same path as the yard badge. */
    public openAt(page = 0) {
        if (this.client.busy) return;
        this.s.album.unread = 0;
        this.overlay.active = true;
        if (typeof (this.overlay as any).setScale === 'function') reveal(this.overlay, .985);
        this.show(page);
    }
    public dispose() { this.alive = false; }
    constructor(parent: Node, private s: Sim, private save: FarmSave, private art: GuardArt, private blocked: () => boolean, dialogs = parent) {
        this.client = new VillageClient(s, save);
        const shortcuts = parent.getChildByName('Shortcuts') || parent;
        this.badge = shortcut(shortcuts, art, 'album', 'AlbumBadge', -498, -310, 264, 64, () => {
            if (this.open || this.blocked()) return;
            s.album.unread = 0;
            this.overlay.active = true;
            if (typeof (this.overlay as any).setScale === 'function') reveal(this.overlay, .985);
            this.show(albumLandingPage(s.album));
        });
        placeRuntime(this.badge.label.node,21, 0);
        this.badge.node.active = !NAV.drawer;
        const mask = this.overlay = PrefabUI.mount(dialogs, 'Album', 1280, 720);
        mask.name = 'AlbumOverlay';
        // Album.prefab stays visible when opened directly in Cocos Creator so
        // designers can edit the real layout. Hide the mounted instance before
        // any runtime painting to avoid a first-frame modal flash in the farm.
        mask.active = false;
        mask.getComponent(BlockInputEvents)!;
        const shade = runtimeGraphics(mask);
        shade.fillColor = rgba('#071b20', .7); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = this.boardNode = board(mask, art, 'NoticeBoard', 'oak', 0, 0, 936, 640);
        const pageNames = ['AlbumSkillPage', 'AlbumVillagePage', 'AlbumFarmBookPage', 'AlbumRankingPage', 'AlbumRaidPage', 'AlbumFarmAccountPage'];
        ['技能卡册', '村庄地图', '成长足迹', '农场榜', '世界首领', '农场账本'].forEach((name, i) => {
            this.tabs.push(button(panel, 'AlbumTab_' + i, name, -383 + i * 98, 253, 95, () => i===1?this.openMap():this.show(i)));
            this.pages.push(makeNode(pageNames[i], panel));
        });
        this.header = text(panel, '', 230, 253, 13, gold, true);
        button(panel, 'AlbumBack', '返回农场', 366, 253, 114, () => this.close(), '#536761');
        this.note = text(panel, '', 0, 194, 16, cream);
        KEYS.forEach((key, i) => {
            const def = CARDS[key];
            const b = button(this.pages[0], 'Skill_' + key, def.name, (i % 4 - 1.5) * 215, i < 4 ? 98 : -54, 200,
                () => this.select(key), def.color, 137);
            this.cards.push(b);
            placeRuntime(b.label.node,26, 33); if (!isPrefabNode(b.label.node)) b.label.fontSize = 20; if (!isPrefabNode(b.label.node)) b.label.lineHeight = 24;
            const icon = makeNode('Portrait', b.node); placeRuntime(icon,-58, 31);
            const g = icon.getComponent(Graphics) || icon.addComponent(Graphics); g.fillColor = rgba('#ffefc0', .18); g.circle(0, 0, 29); g.fill();
            art.show(art.sprite(icon, 'CardArt_' + key, 56), 'yard/card_' + key);
            text(b.node, def.tip, 0, -14, 14);
            this.counts.push(text(b.node, '', 0, -50, 14, gold, true));
        });
        this.createVillage(this.pages[1], art);
        this.buildRanking(this.pages[3]);
        this.buildRaid(this.pages[4]);
        this.buildAccount(this.pages[5]);
        const book = board(this.pages[2], art, 'FarmBook', 'ledger', 0, 21, 848, 292);
        this.milestones = text(book, '', -210, 0, 16, '#522d21');
        this.timelineButton=button(book,'FirstReport','首局足迹',-210,-93,153,()=>{
            this.timeline=!this.timeline;this.historyText();
        },'#34627a');
        this.report = text(book, '', 210, 0, 15, '#522d21');
        for (let i = 0; i < 2; i++) this.tracks.push(button(book, 'Revenge_'+i, '', 115+i*190, -93, 184,
            () => this.quote('revenge', this.client.pursuit[i]), '#973f24'));
        const tray = makeNode('Letter', panel, 848, 124); placeRuntime(tray,0, -202);
        this.status = text(tray, '', 0, 20, 15, '#522d21');
        this.confirm = button(tray, 'PlayCard', '', 0, -20, 236, () => {
            const go = this.action; this.action = null; this.confirm.node.active = false;
            if (go && !this.client.busy) go();
        }, '#b36125');
        this.map=new VillageMap(mask,s,this.client,art,(action,other)=>this.quote(action,other),
            ()=>void this.sync(),()=>this.show(1),()=>this.close(),()=>{
                this.close();this.openArenaMap?.();
            },()=>this.practice(),y=>this.playback(y));
        this.update();
    }
    private tracks: UIButton[] = [];
    private metric: 'best'|'value'|'power'|'score'|'prosperity' = 'best';
    private metrics: UIButton[] = [];
    private rankRows: UIButton[] = [];
    private filter!: UIButton;
    private follow!: UIButton;
    private prevFarm!: UIButton;
    private nextFarm!: UIButton;
    private photo!: Sprite;
    private visitingGarden:Graphics;
    private house!: Sprite;
    private guards: Sprite[] = [];
    private caption!: Label;
    private offset = 0;
    private favorites = false;
    private visiting: Sprite[]=[];
    private viewing?: Standing;
    private money:Label;
    private seasonInfo:Label;
    private accountSync:UIButton;
    private accountButtons:UIButton[]=[];
    private buildAccount(n:Node){
        const book=board(n,this.art,'FarmAccount','ledger',0,58,844,202);
        this.money=text(book,'',-209,0,17,'#522d21',true);
        this.seasonInfo=text(book,'',209,0,16,'#522d21');
        // 在线时与三个农场操作并排；离线/待核对时是唯一主操作，运行时居中。
        this.accountSync=button(n,'AccountSync','同步收蛋',-313,-95,195,()=>void this.account(), '#a44b28',49);
        (['farmGold','farmForge','farmHatch'] as const).forEach((action,i)=>{
            this.accountButtons.push(button(n,action,['调入本局 · 45G','锻造装备 · 60G','变异孵化 · 90G'][i],
                -104+i*209,-95,195,()=>void this.account(action),['#986024','#774675','#276751'][i],49));
        });
    }
    private async account(action?:FarmAction){
        if(this.client.busy)return;
        this.message('正在核对农场账本…');
        const result=await (action?this.client.farm(action):this.client.connect(0,true));
        if(!this.alive || !this.open || !this.pages[5].active)return;
        this.paintAccount();
        if(result)this.message(result);
    }
    private paintAccount(){
        const live=this.client.online,l=live?.account,pending=this.s.album.pending;
        const hasActions=!!l && !pending;
        this.accountSync.updateText(pending?'重连核对':l?'同步收蛋':'连接农场');
        // 唯一的连接操作不再贴在左侧；在线操作出现后恢复编辑器里的并排布局。
        this.accountSync.node.setPosition(hasActions ? -313 : 0, -95);
        this.accountButtons.forEach(b=>b.node.active=hasActions);
        this.note.string=l?'线上农场  ·  '+live!.mine.name+'    ｜    同步时自动卖蛋，最多补收 8 小时':'离线照常守夜、孵化和锻造，旧存档全部保留';
        this.money.string=l?`农场金币   ${l.gold} G\n每 2 分钟 +${6+Math.min(4,l.hatch)} G   ·   累计产出 ${l.produced} G\n锻造 ${l.forge} 件   ·   变异 ${l.hatch} 只\n再孵 ${12-l.pity} 次必得七彩鸡王`
            :'首次连接领取 120 G 启动金\n线上金币可以调入当前战局\n锻造装备入背包，变异鸡入鸡窝';
        this.seasonInfo.string=l?`S${l.season}   ${RANKS[live!.tier!]}   ·   ${l.points} 分\n今日首笔收蛋、锻造、孵化各 15 分\n首次讨伐 +10   ·   真人对战 +5\n黄金、王冠各送一件赛季装备`
            :'线上赛季单独计分\n本地收藏和积分留在单机手册\n断网期间仍按农场时间产蛋';
        this.message(pending?'上次操作还未确认，请重连核对。':l?'调入的金币仅限本局使用。锻造必出传说或神话装备。\n每只线上变异鸡提高卖蛋收益，最多加 4 G。':live?'当前村庄暂不支持农场账本。':'连接后开始计时。本地战斗收益不计入线上排名。');
    }
    private buildRanking(n:Node) {
        (['best','value','power','score','prosperity'] as const).forEach((key,i) => {
            this.metrics.push(button(n,'Metric_'+key,['最高波次','鸡群价值','守卫战力','赛季积分','农场繁荣'][i],-362+102*i,190,99,()=>{
                this.offset=0;this.metric=key;this.paintRank();
            }));
        });
        this.filter = button(n,'FilterRank','全村',-340,128,136,()=>{this.offset=0;this.favorites=!this.favorites;this.paintRank();});
        for (let i=0;i<4;i++) this.rankRows.push(button(n,'Visit_'+i,'',-265,71-i*51,276,()=>this.paintRank(i),'#276751',44));
        this.prevFarm = button(n,'RankPrev','上页',-228,128,72,()=>{this.offset=Math.max(0,this.offset-4);this.paintRank();},'#38577b');
        this.nextFarm = button(n,'RankNext','下页',-148,128,72,()=>{this.offset+=4;this.paintRank();},'#38577b');
        this.photo=this.art.sprite(n,'FarmPhoto',476);placeRuntime(this.photo.node,152,4);
        sizeRuntime(this.photo.node,476,252);
        for (const x of [-510,235]) {
            const pic=this.art.sprite(n,'VisitScene_'+x,66);placeRuntime(pic.node,152+x*.372,-57);
            sizeRuntime(pic.node,66,44);this.visiting.push(pic);
        }
        const visitGarden = makeNode('VisitGarden', n, 476, 252);
        this.visitingGarden = visitGarden.getComponent(Graphics) || visitGarden.addComponent(Graphics);
        placeRuntime(this.visitingGarden.node,152,4);
        this.house=this.art.sprite(n,'VisitHouse',75);placeRuntime(this.house.node,115,11);
        for(let i=0;i<24;i++) this.guards.push(this.art.sprite(n,'VisitGuard_'+i,28));
        this.caption=text(n,'',162,148,15,cream,true);
        this.follow=button(n,'FollowFarm','加为好友',125,-222,180,()=>{
            const v=this.viewing; if (!v || v.id===this.client.mine.id) return;
            const ids=this.s.album.friends, i=ids.indexOf(v.id);
            if (i<0) ids.push(v.id); else ids.splice(i,1);
            this.save.flush();this.paintRank();
        });
        button(n,'SyncRank','连接并刷新',-116,-222,200,()=>void this.syncRank(),'#365370');
    }
    private async syncRank() {
        if(this.client.busy) return;
        this.status.string='正在同步…';
        const result=await this.client.connect();
        if(!this.alive) return;
        this.paintRank();this.status.string=this.client.online && !this.client.online.ranking ? '当前服务版本没有排行榜，请启动新版 Go 邻里服务' : result;
    }
    private ranked() {
        const ids=this.s.album.friends;
        return (this.client.online?.ranking || []).filter(row => !this.favorites || ids.includes(row.id) || row.id===this.client.mine.id)
            .sort((a,b)=>(b[this.metric]||0)-(a[this.metric]||0) || (this.metric==='score'||this.metric==='value'?0:b.level-a.level) || a.id.localeCompare(b.id));
    }
    private paintRank(index=0) {
        const rows=this.ranked();
        this.offset=Math.min(this.offset,Math.max(0,Math.floor((rows.length-1)/4)*4));
        this.filter.updateText(this.favorites?'好友榜 · 切换':'全村榜 · 切换');
        this.prevFarm.node.active=this.offset>0;this.nextFarm.node.active=this.offset+4<rows.length;
        this.metrics[4].node.active=this.s.farm.level>=VILLAGE;
        this.metrics.forEach((b,i)=>{const on=this.metric===['best','value','power','score','prosperity'][i];b.updateBg(on?'#a75221':'#38577b');b.mark(on);});
        placeRuntime(this.note.node,261,190);
        this.note.string=rows.length ? `${rows.length} 家 · ${(this.metric==='score'||this.metric==='value') && this.client.online?.account?'线上账本':'本机成绩'} · 点名字参观` : '连接真人鸡栏后，可参观同村农场';
        this.rankRows.forEach((b,i)=>{
            const k=this.offset+i, row=rows[k];b.node.active=!!row;
            if(!row)return;
            b.label.fontSize=15;
            const score=row[this.metric];
            b.updateText(`${k+1}   ${row.name}${row.id===this.client.mine.id?'（我）':''}   ${score===undefined?'待同步':score+(this.metric==='best'?' 波':' 分')}`);
            b.updateBg(i===index?'#a75221':'#266353');b.mark(i===index);
        });
        const row=this.viewing=rows[this.offset+index];
        this.visitingGarden.node.active=this.photo.node.active=this.house.node.active=!!row;
        this.follow.node.active=!!row && row.id!==this.client.mine.id;
        this.visiting.forEach(pic=>pic.node.active=false);
        this.guards.forEach(pic=>pic.node.active=false);
        this.caption.string='';this.message('同步最高波数、鸡群数量、院景和前 24 位护卫站位，加入村庄排行。');
        placeRuntime(this.status.node,0,25);
        if(!row) return;
        const p=row.preview;
        const scene=Number.isInteger(p.scene) && SCENES[p.scene!] ? p.scene! : 0;
        if (scene) for (const pic of this.visiting) {pic.node.active=true;this.art.show(pic,'yard/scenery_'+scene);}
        if(p.decor && validLayout(p.decor) && (p.decor.some(Boolean) || p.memorial)) {
            this.visitingGarden.clear();
            for(let l=0;l<3;l++)paintDecorLayer(this.visitingGarden,p.decor,l,0,0,false,.365);
            if(p.memorial)paintFestivalMemorial(this.visitingGarden,0,0,false,.365);
        } else visitGarden(this.visitingGarden,row.prosperity || 0,p.chapter,scene);
        const tier=coopTier(row.level), skin=p.skin||0;
        this.caption.string=`${row.name} · ${CHAPTERS[p.chapter].name} · ${THEMES[skin-1]?.house || COOPS[tier].name} Lv.${row.level}`;
        this.follow.updateText(this.s.album.friends.includes(row.id)?'取消好友':'加为好友');
        this.art.show(this.photo,'weather/'+(p.chapter?'chapter_'+p.chapter:'sunny'));
        this.art.show(this.house,skinKey(skin,tier));
        p.guards.slice(0,24).forEach(([type,x,y,level],i)=>{
            const pic=this.guards[i]; pic.node.active=true;pic.node.setPosition(152+x*.372,9+y*.35);
            pic.node.setScale(level>=3?1.2:1,level>=3?1.2:1,1);this.art.show(pic,guardFrame(GUARD_KEYS[type],level));
        });
        this.status.string=this.metric==='prosperity' ? row.prosperity===undefined ? '连接新版邻里服务后可查看繁荣榜' : `繁荣 ${row.prosperity}/100  ·  ${LANDMARKS.filter(l=>row.prosperity>=l.score).map(l=>l.name).join('、') || '农场 Lv.5 开放建设'}`
            : this.metric==='score' ? this.client.online?.account?`第 ${this.client.online.account.season} 赛季 · ${RANKS[rankOf(row.score||0)]} · 仅计线上积分，换季重新计分`:'旧版村庄展示分 · 未核验'
            : this.metric==='best' ? `鸡窝 Lv.${row.nest} · ${p.birds} 只鸡 · ${SCENES[scene]} · 好友仅本机收藏`
            : this.metric==='value' ? this.client.online?.account?`线上鸡群 ${p.birds} 只 · 起始两只田园鸡，每只 10 分，孵出变异鸡每只增加 60 分`:'旧版村庄展示分 · 未核验'
            : `上阵 ${p.guards.length} 位 · 按前 24 位护卫的基础造价计分，每升一级增加基础分的 50%`;
    }
    private raidBoss: Sprite;
    private raidBar: Graphics;
    private raidRunner: Sprite;
    private raidHit: Label;
    private strikeStart: number | null = null;
    private raidTitle: Label;
    private raidHealth: Label;
    private raidLeaders: Label;
    private raidReward: Label;
    private raidSync: UIButton;
    private squads: UIButton[]=[];
    private teamNames=['突击','巡空','牵制'];
    private buildRaid(n: Node) {
        const scene=board(n,this.art,'RaidVista','raid',-196,66,432,202);
        this.raidBoss=this.art.sprite(scene,'RaidBoss',126);
        placeRuntime(this.raidBoss.node,0,5);
        this.raidRunner=this.art.sprite(scene,'Raider',68);
        this.raidHit=text(scene,'',108,14,22,'#fff5b1',true);
        this.raidRunner.node.active=this.raidHit.node.active=false;
        this.raidTitle=text(scene,'',0,76,18,cream,true);
        const raidHealth=makeNode('RaidHealth',scene); this.raidBar=runtimeGraphics(raidHealth);
        this.raidHealth=text(scene,'',0,-73,15,'#fff9df',true);
        this.raidLeaders=text(n,'',210,104,16,cream,true);
        this.raidReward=text(n,'',210,12,15,gold);
        this.raidSync=button(n,'RaidSync','连接真人鸡栏',210,-43,208,()=>void this.syncRaid(),'#356b86');
        this.teamNames.forEach((name,i)=>{
            const b=button(n,'RaidTeam_'+i,'',(i-1)*278,-99,265,()=>this.chooseTeam(i),'#237657',51);
            b.label.fontSize=15;
            this.squads.push(b);
        });
    }
    private paintRaid() {
        const w=this.client.online?.weekly, kind=w?.kind || 0;
        this.raidSync.updateText(this.s.album.pending?'重连并确认结果':w?'刷新全村战况':'连接真人鸡栏');
        this.art.show(this.raidBoss,'yard/'+['lion','eagle_boss','tiger'][kind]);
        const g=this.raidBar;g.clear();
        g.fillColor=hexColor('#47261c');g.roundRect(-188,-86,376,26,9);g.fill();
        this.squads.forEach((b,i)=>{
            b.node.active=!!w;
            if(!w)return;
            b.updateBg(!w.left || !w.hits[i]?'#56615b':i===w.weak?'#a04825':'#237657');
            const boost=w.boosts?.[i] || 0;
            const tactic=i===w.weak?'弱点':boost?['连击','夹击','追击'][kind]:'';
            b.updateText(`${this.teamNames[i]}队${w.hits[i] && tactic?' · '+tactic+(boost?' +'+boost+'%':''):''}   ${w.hits[i]?w.hits[i]+' 伤害':'未布阵'}`);
        });
        if (!w) {
            this.note.string='全村合力守护农场   ·   每周一北京时间零点轮换';
            this.raidTitle.string='村庄召集令';this.raidHealth.string='等待同步战况';
            this.raidLeaders.string='召集农场里的护卫\n与同村玩家合力击退首领';
            this.raidReward.string='每日 3 次 · 贡献满 300 送 1 只鸡';
            this.message(this.client.online?'需要新版 Go 邻里服务，连接后刷新战况。':'连接真人鸡栏，查看本周首领与全村贡献榜。\n每次出战按伤害奖励米，全村首次击退首领，参战者再得 1 只鸡。');return;
        }
        const hp=w.health-w.total%w.health;
        const width=370*hp/w.health;
        g.fillColor=hexColor('#a83c22');g.roundRect(-185,-83,width,20,Math.min(7,width/2));g.fill();
        this.raidHealth.string=`剩余 ${hp} / ${w.health}`;
        this.raidTitle.string=['赤鬃狮王','风暴鹰王','霜牙猛虎'][kind]+'   ·   第 '+(1+Math.floor(w.total/w.health))+' 轮';
        this.note.string=`今日还可出战 ${w.left}/3 次    ·    我的贡献 ${w.damage}    ·    全村伤害 ${w.total}    ·    周一零点换首领`;
        this.raidLeaders.string='全村贡献榜   ·   '+w.leaders.length+' 家参战\n'+(w.leaders.slice(0,3).map((r,i)=>`${i+1}    ${r.name}${r.id===this.client.mine.id?'（我）':''}    ${r.damage}`).join('\n')||'等待第一支小队');
        this.raidReward.string=`个人 ${w.damage>=300?'已领 1 鸡':w.damage+'/300'}    ·    首胜 ${w.total>=w.health?(w.damage?'已领 1 鸡':'参战即领'):w.total+'/'+w.health}`;
        if (w.boosts) {
            const tactic=['同队连击 +40%','换队夹击 +25%','击中弱点后，下次打非弱点 +60%'][kind];
            this.note.string=`今日 ${w.left}/3 次  ·  贡献 ${w.damage}  ·  全村 ${w.total}  ｜  弱点 +50%  ·  ${tactic}（不叠加）`;
            this.raidReward.string+=`\n${w.damage>=600?'已得星砂':'600 送星砂'}   ·   ${w.damage>=1200?'已得金羽卡':'1200 送金羽卡'}`;
        }
        const rule=w.base?'村庄统一派队，每日轮换战力，与本机护卫等级无关。':'选择已布阵的小队出战。';
        this.message(rule+'每次出战后弱点轮换，周一重置贡献。\n每 20 伤害得 1 米，个人贡献达 300 和全村首次击退各得 1 只鸡，自动送到鸡栏。');
    }
    private chooseTeam(i:number) {
        const w=this.client.online?.weekly;
        if(!w || this.client.busy) return;
        if(this.s.album.pending) return this.message('请重连并确认上次结果');
        if(!w.left) return this.message('今日已出战 3 次，北京时间零点恢复。');
        const team=['玉米仔、铁角牛、赤尾狐','巡空鸮、雷云羊、晶光兔','藤蔓蛙、霜羽鸭'][i];
        if(!w.hits[i]) return this.message(`先在主农场布置${team}中的任一护卫，再刷新战况。`);
        const source=w.base?`村庄${this.teamNames[i]}队 · 基础 ${w.base[i]} · 加成 ${w.boosts?.[i]||0}%`:team;
        this.message(`${source}   ·   预计造成 ${w.hits[i]} 伤害，获得 ${Math.floor(w.hits[i]/20)} 米。`,
            '派出'+this.teamNames[i]+'队',()=>void this.syncRaid(i));
    }
    private async syncRaid(team?:number) {
        if(this.client.busy)return;
        this.message(team===undefined?'正在同步战况…':'护卫出战中…');
        const before=this.client.online?.weekly;
        const result=await (team===undefined?this.client.connect():this.client.raid(team));
        if(!this.alive)return;
        this.show(4);
        const after=this.client.online?.weekly;
        if (team!==undefined && before && after && before.day===after.day && after.damage>before.damage) {
            const group=[['popcorn','bull','fox'],['slingshot','tesla','laser'],['trap','frost']][team];
            const guard=this.s.towers.slice(0,24).find(t=>group.includes(t.type));
            if (before.base || guard) {
                const frame=before.base?guardFrame((['bull','slingshot','frost'] as const)[team],3):guardFrame(guard!.type,guard!.level,guard!.alternate);
                this.art.show(this.raidRunner,frame);
                this.raidHit.string='−'+(after.damage-before.damage);
                this.strikeStart=Date.now();
            }
        }
        if(this.client.online?.weekly || !this.client.online) this.message(result);
    }
    private createVillage(n: Node, art: GuardArt) {
        for (let i = 0; i < 3; i++) {
            const p = board(n, art, 'Neighbor_' + i, 'yard_' + i, (i - 1) * 282, 58, 268, 216);
            this.neighbors.push(p);
            this.names.push(text(p, '', 0, 19, 18, '#fff1bd', true));
            const bell = art.sprite(p, 'DoorBell', 46);
            placeRuntime(bell.node,96, 70);
            art.show(bell, 'yard/card_trap');
            this.bells.push(bell.node);
            this.details.push(text(p, '', 0, -22, 15, '#543021'));
            this.steals.push(button(p, 'Steal_' + i, '偷鸡', -99, -71, 60, () => this.quote('steal', this.client.neighbors[i]), '#a34429'));
            button(p, 'Like_' + i, '点赞', -33, -71, 60, () => this.quote('like', this.client.neighbors[i]), '#39745a');
            button(p, 'Aid_' + i, '援卫', 33, -71, 60, () => this.quote('aid', this.client.neighbors[i]), '#356b86');
            button(p, 'Gift_' + i, '送礼', 99, -71, 60, () => this.quote('gift', this.client.neighbors[i]));
        }
        this.connection = button(n, 'ConnectVillage', '', 0, -94, 174, () => void this.sync(), '#356b86');
        const practice = button(n, 'PracticeYard', '电脑练习场', 0, -94, 142, () => {
            if (!this.client.busy) { this.client.online = null; this.show(1); }
        }, '#4d645b');
        const guard = button(n, 'GuardYard', '布置逮贼卡', 0, -94, 144, () => this.quote('trap'));
        const take = button(n, 'TakeHen', '接鸡回家', 0, -94, 132, () => this.quote('take'));
        this.nextPage = button(n, 'NextNeighbors', '换一批', 0, -94, 138, () => void this.sync((this.client.online?.page || 0) + 1), '#356b86');
        this.actions = [this.connection, practice, guard, take, this.nextPage];
    }
    private layoutActions(paged: boolean) {
        this.nextPage.node.active = paged;
        const step = paged ? 168 : 192;
        this.actions.forEach((b, i) => placeRuntime(b.node, (i - (paged ? 2 : 1.5)) * step, -94));
    }
    private message(value: string, buttonText = '', fn?: () => void) {
        if(this.map.open)return this.map.message(value,buttonText,fn);
        this.status.string = value;
        this.status.fontSize = value.length > 62 ? 13 : value.length > 42 ? 14 : 15;
        this.status.lineHeight = this.status.fontSize + 6;
        this.status.node.setPosition(0, fn ? 24 : 0);
        this.confirm.node.active = !!fn;
        this.confirm.updateText(buttonText);
        this.action = fn || null;
    }
    private select(key: Card) {
        const a = this.s.album, def = CARDS[key];
        this.selectedCard = key;
        this.cards.forEach((b, i) => {
            b.updateBg(CARDS[KEYS[i]].color);
            b.mark(KEYS[i] === key);
        });
        const social = key === 'steal' || key === 'trap' || key === 'gift';
        const info = def.name + ' · ' + def.tip + '    常规掉落 ' + def.weight + '%    持有 ' + a.bag[key] + ' 张';
        if (social) return this.message(info, '前往村庄地图', () => this.openMap());
        if (!a.bag[key]) return this.message(info + '\n每天玩满 10 分钟后有机会获得');
        this.message(info, '使用 1 张' + def.name, () => {
            const error = this.s.playCard(key);
            if (error) this.message(error); else this.close();
        });
    }
    private get night(){
        if(!this.sneak)this.sneak=new SneakView(this.overlay,this.client,this.art,result=>{
            if(!this.alive)return;
            if(this.map.open)this.map.show();else this.show(1);
            if(result)this.message(result);
        });
        return this.sneak;
    }
    private playback(thief:Neighbor){
        const c=this.client, event=c.mine.incidents?.find(e=>e.thief===thief.id);
        if(!event||c.busy||this.sneak?.open)return;
        const {revision,trap,watch}=event,id=c.mine.id;
        const trail=event.trail || (!c.online ? exampleTrail(id,revision,trap,watch,!!event.aid) : undefined);
        if(!trail || replay(id,revision,trap,trail,watch,!!event.aid)!=='escape')return this.message('这次没有可用的路线记录');
        const counter=counterPlan(id,revision,trap,trail,watch,!!event.aid);
        const hint=counter===undefined?'同一起点下，这条路线能绕过全部 6 种布防':`同一起点换防：${watchLabel(counter)} 可拦截这条路线`;
        // Reproduce the original patrol. Don't dress it with today's potentially different layout.
        this.night.show({x:0,y:0,level:this.s.farm.level,yard:{...c.mine,revision,trap,watch,aid:event.aid}},undefined,
            {trail,hint,title:`${thief.name} · ${event.trail?'路线回放':'电脑推演'}`});
    }
    private practice(){
        if(this.client.busy||this.sneak?.open)return;
        const a=this.s.album;
        recordFirst(this.s,0,true,true);
        this.night.show({x:0,y:0,level:1,yard:{id:'bot0',name:'教练小院',hens:3,losses:0,revision:0,trap:false},
            preview:{chapter:0,guards:[[1,0,0,1]],birds:3}},won=>{
            if(!won)return '练习未通过 · 试着沿上方绕过护卫，抱鸡后再绕回来';
            if(a.drillWon)return '演练成功 · 现在可以用偷鸡卡挑战邻居了';
            a.drillWon=true;this.s.journal.stamps++;
            if(!this.save.flush()){
                a.drillWon=false;this.s.journal.stamps--;return '本机存档失败，首胜奖励保留，请重新挑战';
            }
            return '演练首胜！村庄印章 +1 · 可用于解锁小院景观';
        });
    }
    private quote(action: Social, other?: Neighbor) {
        if (this.client.busy) return;
        const why = this.client.why(action, other);
        if (why) return this.message(why);
        if(action==='like')return void this.sync(0,action,other);
        if(action==='aid')return this.message(`支援${other!.name}到零点 · 每天限一家，期间不能偷这家鸡，主战护卫照常出战`,
            '免费派出援卫',()=>void this.sync(0,action,other));
        const hot=action==='revenge' && !!other && this.client.fresh(other.id)>0;
        const risk = odds(!!other?.trap, action === 'revenge',hot);
        const trial = action === 'steal' && !!other && !this.s.album.bag.steal && !this.client.online && trialLeft(this.s.album) > 0;
        const info = action === 'trap' ? '下次被偷时扩大警戒区，更快触发警报。对方失手可得 16 米。'
            : action === 'take' ? '将鸡栏中的一只田园鸡接到本局产蛋。重建只保留选定的种鸡。'
            : action === 'gift' ? `给${other!.name}送 12 米，你获得 8 米回礼。`
            : action === 'revenge' ? `${hot?'趁热追捕':'追踪反击'} · ${other!.name} · 胜率 ${risk.chance}% · 失手赔 ${risk.cost} 米，不耗卡，只能追一次`
            : trial ? `潜入${other!.name} · 15 秒内抱鸡返回。出发耗唯一的体验卡，失手赔 ${risk.cost} 米。`
            : `潜入${other!.name} · 15 秒内抱鸡返回。出发耗 1 张卡，失手赔 ${risk.cost} 米。`;
        if(action==='steal'&&other){
            this.message(info,trial?'查看体验路线':'查看潜入路线',()=>{
                const plot=plots(this.s,this.client).find(p=>p.yard.id===other.id);
                if(!plot||plot.yard.revision!==other.revision)return this.message('邻居状态有变化，请重新确认');
                this.night.show(plot);
            });
            return;
        }
        this.message(info, action === 'take' ? '确认接回' : action === 'revenge' ? '确认反击' : '使用 1 张' + CARDS[action].name,
            () => {
                if(hot && !this.client.fresh(other!.id))return this.quote(action,other);
                void this.sync(0,action,other,hot);
            });
    }
    private async sync(page = 0, action?: Social, other?: Neighbor, hot=false) {
        if (this.client.busy) return;
        this.message('正在同步鸡栏…');
        const result = await (action ? this.client.play(action, other,hot) : this.client.connect(page));
        if(this.alive && this.map.open) {
            this.map.show();
            if(action==='like'&&other&&this.client.mine.visited.includes('like:'+other.id))this.map.celebrateLike();
            this.map.message(result);return;
        }
        if (this.alive) { this.show(action === 'revenge' ? 2 : 1); this.message(this.client.online ? result + '\n真人鸡栏 · ' + this.client.mine.name + '    刷新可查看最新来访' : result); }
    }
    private historyText(){
        const a=this.s.album;
        this.timelineButton.updateText(this.timeline?'查看声望':'首局足迹');
        this.milestones.node.setPosition(-210,24);
        this.milestones.fontSize=this.timeline?14:16;
        this.milestones.string=this.timeline?firstReport(this.s):`声望 Lv.${rank(a)}  ·  ${title(a)}\n\n${rank(a) === 20 ? '已达最高等级' : '距升级还差 ' + (100 - a.fame % 100) + ' 声望'}\n重建加成：${rank(a)-1} 金币 · ${(rank(a)-1)*5} 耐久\n每日满 10 分钟 +10   ·   获卡 +5\n首次收集额外 +10   ·   用卡 +4\n每级永久增加 1 开局金币和 5 耐久`;
    }
    private show(page: number) {
        if (this.client.busy) return;
        this.map.hide();this.boardNode.active=true;
        this.pages.forEach((n, i) => { n.active = i === page; this.tabs[i].updateBg(i === page ? '#227a59' : '#6b3926'); this.tabs[i].mark(i === page); });
        const a = this.s.album, me = this.client.mine, live = this.client.online;
        this.header.string = `声望 Lv.${rank(a)}`;
        this.note.node.setPosition(0,194);
        this.tabs[2].updateText(this.client.pursuit.length ? '足迹反击' : '成长足迹');
        if (page === 3) { this.paintRank(); return; }
        if (page === 4) { this.paintRaid(); return; }
        if (page === 5) { this.paintAccount(); return; }
        if (page === 0) {
            const time = a.drops === LIMIT ? '今日已集齐' : a.drops === 0 ? '距首抽 ' + clock(Math.ceil(a.next - a.seconds)) : '下次判定 ' + clock(Math.ceil(a.next - a.seconds));
            this.note.string = `今日已玩 ${clock(a.seconds)}     ${time}     已获 ${a.drops}/${LIMIT} 张     图鉴 ${a.found.length}/8`;
            this.counts.forEach((l, i) => {
                const k = KEYS[i]; this.cards[i].updateBg(CARDS[k].color);
                this.cards[i].mark(this.selectedCard === k);
                l.string = CARDS[k].tag + '   ·   ' + (a.found.includes(k) ? '持有 × ' + a.bag[k] : '未收集');
            });
            this.message('每天玩满 10 分钟抽 2 张，至少 1 张偷鸡卡或逮贼卡。点卡片查看用法。\n之后每 2 分钟有 45% 概率得卡，连续 2 次落空后必得。北京时间零点刷新，卡片保留。');
        } else if (page === 1) {
            const rows = this.client.neighbors;
            this.note.string = `${live ? '真人 · ' + me.name : '练习场 · 电脑邻居'}    ${me.hens} 只鸡   ${me.rice} 米   ${me.trap ? '已设防' : me.aid?'援卫驻防':'未设防'}     偷鸡 ×${a.bag.steal}   逮贼 ×${a.bag.trap}   送礼 ×${a.bag.gift}` + (!live && trialLeft(a) ? '   体验 ×1' : '');
            this.neighbors.forEach((panel, i) => {
                const y = rows[i]; panel.active = !!y;
                if (!y) return;
                const btn = this.steals[i];
                if (btn) btn.updateText(a.bag.steal || live || !trialLeft(a) ? '偷鸡' : '体验偷鸡');
                const risk = odds(y.trap);
                this.names[i].string = y.name;
                this.bells[i].active = y.trap;
                const state = y.aid?.from===me.id?'我正在驻防':y.hens < 2 || y.losses >= 2 ? '保护中' : me.visited.includes(y.id) ? '今日已偷过' : `潜入 15 秒 · 失手赔 ${risk.cost} 米`;
                this.details[i].color = hexColor(y.trap ? '#942e1d' : '#543021');
                this.details[i].string = `${y.hens} 只鸡   ·   ${y.trap ? '已设防' : y.aid?'援卫驻防':'未设防'}   ·   赞 ${y.likes || 0}\n${state}`;
            });
            this.connection.updateText(a.pending ? '重连并确认结果' : live ? '刷新真人鸡栏' : '连接真人鸡栏');
            this.layoutActions(!!live && live.pages > 1);
            this.message(a.pending ? '上一次操作尚未确认，请重连真人鸡栏。' :
                ((!live && !a.bag.steal && trialLeft(a)) ? '体验卡限电脑庄园一次，失手赔米。想先练习，可到村庄地图点「免费潜入」。\n' : '') +
                (live ? '刷新同步农场等级、鸡窝、图鉴和守关记录，查看最新来访。' : '电脑邻居在第 12、20、28 分钟来访。连接同步成长与布阵，加入村庄榜。邻居卡可直接点赞、援卫或送礼。') +
                '\n每家每天限偷 1 次，每天最多被偷 2 只，最后 1 只受保护。主农场的鸡不会被偷。');
        } else {
            this.note.string = `累计活跃 ${a.days} 天    ·    已用 ${a.used} 张卡    ·    图鉴 ${a.found.length}/8    ·    总声望 ${a.fame}`;
            this.historyText();
            const targets=this.client.pursuit;
            this.tracks.forEach((b,i)=>{
                b.node.active=!!targets[i];
                if (targets[i]) {
                    b.node.setPosition(targets.length===1 ? 210 : 115+i*190,-93);
                    b.updateText('反击 · '+targets[i].name);
                }
            });
            this.report.node.setPosition(210,targets.length?29:0);
            this.report.string = (live ? '真人鸡栏' : '电脑练习场') + ' · 最近足迹\n\n' + (me.logs.slice(0, targets.length?5:8).map(t=>t.length>23?t.slice(0,22)+'…':t).join('\n') || '暂时没有来访记录');
            if (targets.length) return this.message('村庄地图点「追脚印」查看现场。前 30 分钟胜率额外 +15%，北京时间零点清除脚印。\n反击不消耗偷鸡卡，不留下新脚印。最后一只鸡和每日损失上限仍受保护。');
            this.message('每 100 声望升一级，达到 5、10、15、20 级解锁新称号。\n重建保留卡册、声望和邻里鸡栏。每日鸡栏补充 10 米，少于 5 只鸡时再补 1 只。');
        }
    }
    private close() {
        if (this.client.busy) return;
        this.map.hide();this.overlay.active = false; this.save.flush(); this.update();
    }
    public update() {
        if(this.sneak?.open){this.sneak.update();return;}
        if(this.open && (this.client.refreshPractice() || this.client.expireTracks())) {
            if(this.map.open)this.map.show();
            else if(this.pages[2].active)this.show(2);
            this.message(this.client.online?'已跨日，请同步全村':'新的一天 · 点赞、驻防和脚印已重置');
        }
        this.map.update();
        // 图鉴入口已经在农场抽屉里，左下角的旧木牌不再重复挂一块空板子。
        this.badge.node.parent.active = !NAV.drawer && (lessonStage(this.s)>=6 || !!this.s.album.days || !!this.s.album.pending);
        if (this.strikeStart!==null) {
            const t=Math.max(0,Date.now()-this.strikeStart)/1000;
            const active=this.open && this.pages[4].active && t<1.05;
            const jump=Math.sin(Math.PI*Math.min(t/.64,1));
            this.raidRunner.node.active=active && t<.64;
            this.raidHit.node.active=active && t>.27;
            this.raidRunner.node.setPosition(-164+106*jump,-16+17*jump);
            this.raidHit.node.setPosition(108,4+36*t);
            this.raidBoss.node.setPosition(active && t>.27 && t<.48?12:0,5);
            if(!active)this.strikeStart=null;
        }
        const a = this.s.album;
        const count = KEYS.reduce((n, k) => n + a.bag[k], 0);
        const tracks=this.client.mine.tracks?.length || 0;
        const hint = tracks ? `可反击 ${tracks} 次` : a.unread ? '新卡 +' + a.unread : a.drops ? '持有 ' + count + ' 张' : '首抽 ' + clock(Math.ceil(a.next - a.seconds));
        const value = '卡册与邻里   ·   ' + hint;
        if (this.last !== value) {
            this.last = value; this.badge.updateText(value); this.badge.label.color = hexColor(tracks || a.unread ? '#ffca4d' : '#ffefbc');
        }
    }
}
