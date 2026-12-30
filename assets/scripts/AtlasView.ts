import { PrefabUI, uiChild, uiPart, placeRuntime, runtimeGraphics, sizeRuntime } from './PrefabUI';
import { BlockInputEvents, EventTouch, Graphics, Label, Mask, Node, Sprite, UITransform, Vec3 } from 'cc';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { GuardArt } from './GuardArt';
import { skinKey } from './HarvestPass';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { uiButton, uiLabel, uiNode, UIButton } from './UIKit';
import { hexColor, rgba, roundRect } from './Utils';
import { Plot, MAP_H, MAP_W, canRoam, myRank, nearest, ranking, tournament } from './Atlas';
import { farmAccess, UNLOCK } from './Rookie';
import { COCK_PLAYS, countdown, cycleStart, isOpenDay, loadBook, opensIn } from './Cockfight';

/**
 * 大地图面板：一张 2400×1500 的村庄地形图，全村庄园都在这张图上。
 * 拖拽平移、按钮缩放；点庄园看卡片；只有本轮榜单第 1 名能进别人院子（漫游）。
 */
const WIN_W = 1120, WIN_H = 478;

export class AtlasView {
    private overlay: Node;
    private pan: Node;
    private plots: Plot[] = [];
    private marks = new Map<number, Node>();
    private camX = 0; private camY = 0; private zoom = .5;
    private drag?: { x: number; y: number; moved: number };
    private picked?: Plot;
    private pickName: Label;
    private pickInfo: Label;
    private pickRank: Label;
    private enter: UIButton;
    private card: Node;
    public challenge?:(id:number)=>void;
    public openLive?:()=>void;
    public backToVillage?:()=>void;
    private challengeBtn:UIButton;
    private schedule:Label;
    private cycle=0;
    private minute=-1;
    private ladder:Node;
    private names:UIButton[]=[];
    private ordered:Plot[]=[];
    private myLabel: Label;
    private roam: Node;
    private roamTitle: Label;
    private roamText: Label;
    private roamHouse!: Sprite;
    private roamYard: Node;
    public get open() { return this.overlay.active; }

    constructor(parent: Node, dialogs: Node, private sim: Sim, private save: FarmSave,
        private art: GuardArt, private blocked: () => boolean) {
        this.overlay = PrefabUI.mount(dialogs, 'Atlas', 1280, 720);
        this.overlay.name = 'AtlasOverlay';
        this.overlay.addComponent(BlockInputEvents);
        const shade = uiPart(uiChild(this.overlay, 'Scrim'), '', Graphics);
        shade.clear(); shade.fillColor = rgba('#091e23', .72); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = board(this.overlay, art, 'AtlasBoard', 'oak', 0, 0, 1220, 676);

        const atlasTitle = uiLabel(panel,'擂台赛区 · 电脑联赛',23,'#ffdf8c',true); placeRuntime(atlasTitle.node,-418,294);
        this.myLabel=uiLabel(panel,'',17,'#fff1ca',true);placeRuntime(this.myLabel.node,4,294);
        this.schedule=uiLabel(panel,'',16,'#ffe599',true);placeRuntime(this.schedule.node,393,294);

        // 地图窗口：Graphics 画底 + Mask 裁掉溢出的地形。
        const win = uiNode('MapWindow', panel, WIN_W, WIN_H);
        placeRuntime(win,0, 0);
        const wg = uiPart(uiChild(win, 'MapGround'), '', Graphics);
        wg.fillColor = hexColor('#2d4238'); wg.rect(-WIN_W / 2, -WIN_H / 2, WIN_W, WIN_H); wg.fill();
        const mask = win.getComponent(Mask) || win.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;
        this.pan = uiNode('Pan', win, MAP_W, MAP_H);

        const terrain = uiChild(this.pan, 'Terrain');
        const sprite = uiPart(terrain, '', Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.art.show(sprite, 'yard/map_village');
        // 地图压一层暖色，免得和木框抢对比。
        const tone = uiPart(uiChild(this.pan, 'MapTint'), '', Graphics);
        tone.fillColor = rgba('#f0d9a8', .16); tone.rect(-MAP_W / 2, -MAP_H / 2, MAP_W, MAP_H); tone.fill();

        win.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            const d = e.getUIDelta();
            this.drag = { x: d.x, y: d.y, moved: 0 };
        });
        win.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (!this.drag) return;
            const d = e.getUIDelta();
            this.drag.moved += Math.abs(d.x) + Math.abs(d.y);
            this.camX -= d.x / this.zoom;
            this.camY -= d.y / this.zoom;
            this.applyCam();
        });
        win.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            const moved = this.drag?.moved ?? 0;
            this.drag = undefined;
            if (moved > 12) return;
            const loc = e.getUILocation();
            const p = win.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
            const hit = nearest(this.plots, this.camX + p.x / this.zoom, this.camY + p.y / this.zoom, 96);
            if (hit) this.pick(hit);
        });
        win.on(Node.EventType.TOUCH_CANCEL, () => { this.drag = undefined; });

        // 底部工具条
        const atlasClose = uiButton(panel,'AtlasClose',140,44,'回村庄','#276952',()=>{this.close();this.backToVillage?.();},paintSign); placeRuntime(atlasClose.node,-481,-291);
        const atlasHome = uiButton(panel,'AtlasHome',143,44,'我的庄园','#3d5c52',()=>{this.centerOn(true);this.pick(this.plots[0]);},paintSign); placeRuntime(atlasHome.node,-328,-291);
        const atlasTop = uiButton(panel,'AtlasTop',164,44,'本轮积分榜','#8a5a20',()=>this.showBoard(),paintSign); placeRuntime(atlasTop.node,-163,-291);
        const atlasMatch = uiButton(panel,'AtlasMatch',118,46,'备战室','#276952',()=>this.go(0),paintSign); placeRuntime(atlasMatch.node,-11,-291);
        const atlasLive = uiButton(panel,'AtlasLive',133,46,'真人擂台','#9a4224',()=>{
            if(farmAccess(this.sim)<UNLOCK.cock){this.schedule.string=`农场 Lv.${UNLOCK.cock} 开放对战`;return;}
            if(this.openLive){this.close();this.openLive();}
        },paintSign); placeRuntime(atlasLive.node,121,-291);
        const atlasOut = uiButton(panel,'AtlasOut',78,44,'缩小','#3d5c52',()=>this.zoomBy(-.1),paintSign); placeRuntime(atlasOut.node,236,-291);
        const atlasIn = uiButton(panel,'AtlasIn',78,44,'放大','#3d5c52',()=>this.zoomBy(.1),paintSign); placeRuntime(atlasIn.node,322,-291);
        const atlasExit = uiButton(panel,'AtlasExit',158,44,'回农场','#276952',()=>this.close(),paintSign); placeRuntime(atlasExit.node,460,-291);

        // 右侧庄园卡
        this.card = uiNode('AtlasCard', panel, 360, 236);
        placeRuntime(this.card,369, -48);
        const cg = runtimeGraphics(this.card);
        cg.clear();
        cg.fillColor = rgba('#f6e7c4', .97); roundRect(cg, -180, -118, 360, 236, 12); cg.fill();
        cg.strokeColor = hexColor('#8a5a2c'); cg.lineWidth = 3; roundRect(cg, -180, -118, 360, 236, 12); cg.stroke();
        this.card.addComponent(BlockInputEvents);
        this.pickName=uiLabel(this.card,'',20,'#4a2413',true);placeRuntime(this.pickName.node,-85,86);
        this.pickRank=uiLabel(this.card,'',17,'#8a5a20',true);placeRuntime(this.pickRank.node,39,85);
        const atlasDismiss = uiButton(this.card,'AtlasDismiss',72,34,'收起','#764626',()=>this.card.active=false,paintSign); placeRuntime(atlasDismiss.node,125,85);
        this.pickInfo=uiLabel(this.card,'',16,'#5a3320',true);placeRuntime(this.pickInfo.node,0,37);
        this.challengeBtn=uiButton(this.card,'AtlasChallenge',300,44,'挑战','#a55223',()=>this.go(this.picked?.id||0),paintSign);
        placeRuntime(this.challengeBtn.node,0,-21);
        this.enter=uiButton(this.card,'AtlasEnter',300,42,'冠军巡游','#276952',()=>this.enterPlot(),paintSign);
        placeRuntime(this.enter.node,0,-73);
        this.card.active = false;

        // 漫游：以鸡的视角进别人院子
        this.roam = uiNode('AtlasRoam', this.overlay, 1280, 720);
        this.roam.addComponent(BlockInputEvents);
        const rs = runtimeGraphics(this.roam);
        rs.clear();
        rs.fillColor = hexColor('#14261f'); rs.rect(-640, -360, 1280, 720); rs.fill();
        const meadow=art.sprite(this.roam,'Meadow',1280);sizeRuntime(meadow.node,1280,720);art.show(meadow,'weather/sunny');
        this.roamYard = uiNode('RoamYard', this.roam, 1280, 520);
        this.roamHouse = art.sprite(this.roamYard, 'RoamHouse', 300);
        placeRuntime(this.roamHouse.node,-60, 40);
        for (let i = 0; i < 5; i++) {
            const hen = art.sprite(this.roamYard, 'RoamHen' + i, 62);
            placeRuntime(hen.node,-300 + i * 130 + (i % 2) * 18, -118 + (i % 3) * 12);
        }
        const vg = uiPart(uiChild(this.roam, 'Vignette'), '', Graphics);
        for (let i = 0; i < 7; i++) {
            vg.fillColor = rgba('#000000', .10);
            vg.rect(-640, 360 - 22 - i * 22, 1280, 22); vg.fill();
            vg.rect(-640, -360 + i * 22, 1280, 22); vg.fill();
            vg.rect(-640 + i * 26, -360 + 154, 26, 412); vg.fill();
            vg.rect(640 - 26 - i * 26, -360 + 154, 26, 412); vg.fill();
        }
        this.roamTitle = uiLabel(this.roam, '', 22, '#ffe9b0', true); placeRuntime(this.roamTitle.node,0, 300);
        this.roamText = uiLabel(this.roam, '', 15, '#f3ddb4'); placeRuntime(this.roamText.node,0, -236);
        const roamBack = uiButton(this.roam, 'RoamBack', 176, 42, '离开院子', '#276952', () => this.leaveRoam(), paintSign);
        placeRuntime(roamBack.node,-110, -300);
        const roamPeck = uiButton(this.roam, 'RoamPeck', 176, 42, '四处啄啄', '#8a5a20', () => this.peck(), paintSign);
        placeRuntime(roamPeck.node,110, -300);
        this.roam.active = false;
        const list=this.ladder=uiNode('ArenaRank',this.overlay,1280,720);list.active=false;list.addComponent(BlockInputEvents);
        const tint=runtimeGraphics(list);
        tint.clear();tint.fillColor=rgba('#091e23',.78);tint.rect(-640,-360,1280,720);tint.fill();
        const page=board(list,art,'Ladder','oak',0,0,840,624);
        const ladderTitle=uiLabel(page,'本轮积分榜  ·  电脑联赛',24,'#ffe7a5',true);placeRuntime(ladderTitle.node,0,258);
        const ladderInfo=uiLabel(page,'起始 30 分   ·   每胜 +12   ·   本轮最长连胜每场 +14',17,'#fff0c7',true);placeRuntime(ladderInfo.node,0,216);
        for(let i=0;i<13;i++){
            const b=uiButton(page,'Ladder'+i,340,45,'','#386352',()=>{
                const row=this.ordered[i];list.active=false;this.pick(row);this.centerOn(false);
            },paintSign);
            placeRuntime(b.node,i<7?-182:182,159-(i%7)*56);this.names.push(b);
        }
        const ladderClose=uiButton(page,'LadderClose',200,42,'返回赛区','#754220',()=>list.active=false,paintSign);placeRuntime(ladderClose.node,182,-177);
        const ladderHint=uiLabel(page,'点名字定位庄园  ·  本轮第一名解锁冠军巡游',16,'#552813',true);placeRuntime(ladderHint.node,0,-249);
        this.overlay.active = false;
    }

    public openPanel(): void {
        if (this.blocked()) return;
        const book = loadBook();
        this.cycle=book.cycle;this.ladder.active=false;
        this.plots=tournament(book,this.sim.pass.skin,this.sim.farm.tier);
        this.ordered=ranking(this.plots);
        this.buildMarks();
        this.picked = undefined;
        this.card.active = false;
        this.roam.active = false;
        this.overlay.active = true;
        this.zoom = .75;
        this.centerOn(true);
        this.paint();
    }
    private close(): void {
        if (this.roam.active) { this.leaveRoam(); return; }
        this.overlay.active = false;
        this.save.flush();
        Sfx.playButton();
    }
    private buildMarks(): void {
        for (const node of this.marks.values()) node.destroy();
        this.marks.clear();
        const order = ranking(this.plots);
        for (const p of this.plots) {
            const node = uiNode('Plot_' + p.id, this.pan, 190, 150);
            node.setPosition(p.x, p.y);
            const g = node.getComponent(Graphics) || (node.getComponent(Sprite) ? null : node.addComponent(Graphics));
            if (!g) continue;
            g.clear();
            // 排名前三挂金边，自己的庄园挂绿边。
            const edge = p.mine ? '#2f7d5c' : order.indexOf(p) < 3 ? '#d9a13c' : '#6b4a2a';
            g.fillColor = rgba('#f7ead0', .92); roundRect(g, -86, -44, 172, 92, 9); g.fill();
            g.strokeColor = hexColor(edge); g.lineWidth = p.mine ? 4 : 2.4;
            roundRect(g, -86, -44, 172, 92, 9); g.stroke();
            const house = this.art.sprite(node, 'House' + p.id, 86);
            house.node.setPosition(0, 34);
            this.art.show(house, skinKey(p.skin, p.tier));
            const rank = order.indexOf(p) + 1;
            const name = uiLabel(node, p.name, 18, p.mine ? '#1f5b43' : '#4a2413', true);
            name.node.setPosition(0, -12);
            const badge = uiLabel(node, `第 ${rank} 名`, 15, rank <= 3 ? '#a55223' : '#7b5a3c', true);
            badge.node.setPosition(0, -32);
            if (p.mine) uiLabel(node, '我的庄园', 10, '#2f7d5c', true).node.setPosition(0, 70);
            this.marks.set(p.id, node);
        }
    }
    private applyCam(): void {
        const minZoom = Math.max(WIN_W / MAP_W, WIN_H / MAP_H);
        this.zoom = Math.max(minZoom, Math.min(1.1, this.zoom));
        const halfW = WIN_W / 2 / this.zoom, halfH = WIN_H / 2 / this.zoom;
        this.camX = Math.max(-MAP_W / 2 + halfW, Math.min(MAP_W / 2 - halfW, this.camX));
        this.camY = Math.max(-MAP_H / 2 + halfH, Math.min(MAP_H / 2 - halfH, this.camY));
        this.pan.setScale(this.zoom, this.zoom, 1);
        this.pan.setPosition(-this.camX * this.zoom, -this.camY * this.zoom);
    }
    private zoomBy(d: number): void {
        this.zoom += d; this.applyCam(); Sfx.playButton();
    }
    private centerOn(mine: boolean): void {
        const target = mine ? this.plots.find(p => p.mine) : this.picked;
        if (target) { this.camX = target.x; this.camY = target.y; }
        this.applyCam();
    }
    private rankOf(p: Plot): number {
        return ranking(this.plots).indexOf(p) + 1;
    }
    private pick(p: Plot): void {
        this.picked = p;
        this.card.active = true;
        const rank = this.rankOf(p);
        const rank1 = canRoam(myRank(this.plots));
        this.pickName.string = p.name;
        this.pickRank.string = `第 ${rank} 名`;
        const book=loadBook(),used=book.faced?.includes(p.id);
        this.pickInfo.string=`本轮最长连胜 ${p.best} 场   ·   积分 ${p.score}`;
        this.challengeBtn.updateText(p.mine?'我的备战室':used?'已交手 · 免费切磋':isOpenDay()&&book.plays<COCK_PLAYS?'挑战这家庄园':'前去切磋 · 免费');
        this.enter.updateText(p.mine?'查看积分榜':rank1?'冠军巡游 · 进院子':'看榜单 · 榜首可巡游');
        this.enter.updateBg(rank1&&!p.mine?'#a55223':'#35645a');
        Sfx.playButton();
    }
    private go(id:number){
        if(farmAccess(this.sim)<UNLOCK.cock){this.schedule.string=`农场 Lv.${UNLOCK.cock} 开放对战`;return;}
        if(!this.challenge)return;
        this.close();this.challenge(id);
    }
    private enterPlot(): void {
        const p=this.picked;
        if(!p||p.mine||!canRoam(myRank(this.plots)))return this.showBoard();
        this.startRoam(p);
    }
    private startRoam(p: Plot): void {
        this.roamTitle.string = `以鸡的视角 · ${p.name}`;
        this.roamText.string = '篱笆外的鸡群都扭头看你——这家的鸡窝比自己家干净。';
        this.art.show(this.roamHouse, skinKey(p.skin, p.tier));
        const hens = ['common', 'gold', 'rainbow', 'diamond', 'pearl'];
        this.roamYard.children.forEach((child, i) => {
            const s = child.getComponent(Sprite);
            if (s && i > 0) this.art.show(s, 'yard/hen_' + hens[(p.id + i) % hens.length]);
        });
        this.roam.active = true;
        Sfx.playTriumph();
    }
    private peck(): void {
        const lines = ['你啄了一口地上的谷粒，主人没发现。',
            '院子角落有个没见过的水槽，做工不错。',
            '你在别人家门口打了一声鸣，里面传出拍翅膀的声音。',
            '这家的围栏比自家高半头，跳不过去。'];
        this.roamText.string = lines[Math.floor(Math.random() * lines.length)];
        this.roamYard.setPosition((Math.random() - .5) * 160, 0);
        Sfx.playWeaselHit();
    }
    private leaveRoam(): void {
        this.roam.active = false;
        this.roamYard.setPosition(0, 0);
        Sfx.playButton();
    }
    private showBoard(){
        this.ladder.active=true;
        this.ordered.forEach((p,i)=>{
            this.names[i].updateText(`${i+1}    ${p.name}    ${p.score} 分`);
            this.names[i].updateBg(p.mine?'#276c86':i<3?'#98511c':'#36614c');
        });
    }
    public update(){
        if(!this.open||this.minute===Math.floor(Date.now()/60000))return;
        if(this.cycle<cycleStart())this.openPanel();else this.paint();
    }
    private paint(){
        this.minute=Math.floor(Date.now()/60000);
        const rank=myRank(this.plots),book=loadBook();
        this.myLabel.string=`第 ${rank} 名  ·  ${this.plots[0].score} 分  ·  ${book.wins} 胜 ${book.plays-book.wins} 负`;
        this.schedule.string=farmAccess(this.sim)<UNLOCK.cock?`农场 Lv.${UNLOCK.cock} 开放对战`:isOpenDay()?`开锣日 · 还剩 ${COCK_PLAYS-book.plays} 场`:countdown(opensIn());
    }
}
