import { BlockInputEvents, EventTouch, Graphics, Label, Mask, Node, Sprite, UITransform, Vec3 } from 'cc';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { GuardArt } from './GuardArt';
import { skinKey } from './HarvestPass';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { uiButton, uiLabel, uiNode, UIButton } from './UIKit';
import { hexColor, rgba, roundRect } from './Utils';
import { Plot, MAP_H, MAP_W, canRoam, myRank, nearest, ranking, roundNo, village } from './Atlas';
import { loadBook } from './Cockfight';

/**
 * 大地图面板：一张 2400×1500 的村庄地形图，全村庄园都在这张图上。
 * 拖拽平移、按钮缩放；点庄园看卡片；只有本轮榜单第 1 名能进别人院子（漫游）。
 */
const WIN_W = 1120, WIN_H = 500;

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
    private myLabel: Label;
    private roam: Node;
    private roamTitle: Label;
    private roamText: Label;
    private roamHouse!: Sprite;
    private roamYard: Node;
    public get open() { return this.overlay.active; }

    constructor(parent: Node, dialogs: Node, private sim: Sim, private save: FarmSave,
        private art: GuardArt, private blocked: () => boolean) {
        this.overlay = uiNode('AtlasOverlay', dialogs, 1280, 720);
        this.overlay.addComponent(BlockInputEvents);
        const shade = this.overlay.addComponent(Graphics);
        shade.fillColor = rgba('#091e23', .72); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = board(this.overlay, art, 'AtlasBoard', 'oak', 0, 0, 1220, 676);

        uiLabel(panel, '村庄地图', 25, '#ffdf8c', true).node.setPosition(-520, 300);
        this.myLabel = uiLabel(panel, '', 15, '#ffeec0', true); this.myLabel.node.setPosition(-520, 266);
        uiLabel(panel, `第 ${roundNo()} 轮 · 拖拽移动地图，点庄园看卡片`, 13, '#e7c795')
            .node.setPosition(-330, 266);

        // 地图窗口：Graphics 画底 + Mask 裁掉溢出的地形。
        const win = uiNode('MapWindow', panel, WIN_W, WIN_H);
        win.setPosition(0, 16);
        const wg = win.addComponent(Graphics);
        wg.fillColor = hexColor('#2d4238'); wg.rect(-WIN_W / 2, -WIN_H / 2, WIN_W, WIN_H); wg.fill();
        const mask = win.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;
        this.pan = uiNode('Pan', win, MAP_W, MAP_H);

        const terrain = uiNode('Terrain', this.pan, MAP_W, MAP_H);
        const sprite = terrain.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.art.show(sprite, 'yard/map_village');
        // 地图压一层暖色，免得和木框抢对比。
        const tone = this.pan.addComponent(Graphics);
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
        uiButton(panel, 'AtlasClose', 176, 42, '回农场', '#276952', () => this.close(), paintSign)
            .node.setPosition(-470, -306);
        uiButton(panel, 'AtlasHome', 176, 42, '定位我的庄园', '#3d5c52', () => this.centerOn(true), paintSign)
            .node.setPosition(-270, -306);
        uiButton(panel, 'AtlasOut', 74, 42, '缩小', '#3d5c52', () => this.zoomBy(-.1), paintSign)
            .node.setPosition(320, -306);
        uiButton(panel, 'AtlasIn', 74, 42, '放大', '#3d5c52', () => this.zoomBy(.1), paintSign)
            .node.setPosition(404, -306);
        uiButton(panel, 'AtlasTop', 176, 42, '看榜单', '#8a5a20', () => this.showBoard(), paintSign)
            .node.setPosition(520, -306);

        // 右侧庄园卡
        this.card = uiNode('AtlasCard', panel, 360, 236);
        this.card.setPosition(400, -60);
        const cg = this.card.addComponent(Graphics);
        cg.fillColor = rgba('#f6e7c4', .97); roundRect(cg, -180, -118, 360, 236, 12); cg.fill();
        cg.strokeColor = hexColor('#8a5a2c'); cg.lineWidth = 3; roundRect(cg, -180, -118, 360, 236, 12); cg.stroke();
        this.pickName = uiLabel(this.card, '', 19, '#4a2413', true); this.pickName.node.setPosition(-152, 92);
        this.pickRank = uiLabel(this.card, '', 14, '#8a5a20', true); this.pickRank.node.setPosition(96, 92);
        this.pickInfo = uiLabel(this.card, '', 13, '#5a3320', false); this.pickInfo.node.setPosition(-152, 44);
        this.pickInfo.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.pickInfo.node.getComponent(UITransform)!.setContentSize(300, 84);
        this.enter = uiButton(this.card, 'AtlasEnter', 300, 44, '进入庄园', '#a55223', () => this.enterPlot(), paintSign);
        this.enter.node.setPosition(0, -78);
        this.card.active = false;

        // 漫游：以鸡的视角进别人院子
        this.roam = uiNode('AtlasRoam', this.overlay, 1280, 720);
        this.roam.setPosition(0, 0);
        const rs = this.roam.addComponent(Graphics);
        rs.fillColor = hexColor('#14261f'); rs.rect(-640, -360, 1280, 720); rs.fill();
        this.roamYard = uiNode('RoamYard', this.roam, 1280, 520);
        this.roamHouse = art.sprite(this.roamYard, 'RoamHouse', 300);
        this.roamHouse.node.setPosition(-60, 40);
        for (let i = 0; i < 5; i++) {
            const hen = art.sprite(this.roamYard, 'RoamHen' + i, 62);
            hen.node.setPosition(-300 + i * 130 + (i % 2) * 18, -118 + (i % 3) * 12);
        }
        const vg = this.roam.addComponent(Graphics);
        for (let i = 0; i < 7; i++) {
            vg.fillColor = rgba('#000000', .10);
            vg.rect(-640, 360 - 22 - i * 22, 1280, 22); vg.fill();
            vg.rect(-640, -360 + i * 22, 1280, 22); vg.fill();
            vg.rect(-640 + i * 26, -360 + 154, 26, 412); vg.fill();
            vg.rect(640 - 26 - i * 26, -360 + 154, 26, 412); vg.fill();
        }
        this.roamTitle = uiLabel(this.roam, '', 22, '#ffe9b0', true); this.roamTitle.node.setPosition(0, 300);
        this.roamText = uiLabel(this.roam, '', 15, '#f3ddb4'); this.roamText.node.setPosition(0, -236);
        uiButton(this.roam, 'RoamBack', 176, 42, '离开院子', '#276952', () => this.leaveRoam(), paintSign)
            .node.setPosition(-110, -300);
        uiButton(this.roam, 'RoamPeck', 176, 42, '四处啄啄', '#8a5a20', () => this.peck(), paintSign)
            .node.setPosition(110, -300);
        this.roam.active = false;
        this.overlay.active = false;
    }

    public openPanel(): void {
        if (this.blocked()) return;
        const book = loadBook();
        this.plots = village({
            name: '我的庄园', skin: this.sim.pass.skin, tier: this.sim.farm.tier,
            wins: book.wins, best: book.best,
        });
        this.buildMarks();
        this.picked = undefined;
        this.card.active = false;
        this.roam.active = false;
        this.overlay.active = true;
        this.zoom = .5;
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
            const g = node.addComponent(Graphics);
            // 排名前三挂金边，自己的庄园挂绿边。
            const edge = p.mine ? '#2f7d5c' : order.indexOf(p) < 3 ? '#d9a13c' : '#6b4a2a';
            g.fillColor = rgba('#f7ead0', .92); roundRect(g, -86, -44, 172, 92, 9); g.fill();
            g.strokeColor = hexColor(edge); g.lineWidth = p.mine ? 4 : 2.4;
            roundRect(g, -86, -44, 172, 92, 9); g.stroke();
            const house = this.art.sprite(node, 'House' + p.id, 86);
            house.node.setPosition(0, 34);
            this.art.show(house, skinKey(p.skin, p.tier));
            const rank = order.indexOf(p) + 1;
            const name = uiLabel(node, p.name, 13, p.mine ? '#1f5b43' : '#4a2413', true);
            name.node.setPosition(0, -22);
            const badge = uiLabel(node, `第 ${rank}`, 11, rank <= 3 ? '#a55223' : '#7b5a3c', true);
            badge.node.setPosition(0, -40);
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
        const theme = p.skin ? `主题皮肤 ${p.skin}` : '默认农舍';
        this.pickInfo.string = `${theme} · 农舍 Lv.${p.tier}\n斗鸡最高连胜 ${p.best}\n榜单分 ${p.score}`;
        if (p.mine) {
            this.enter.updateText('这是我的庄园');
            this.enter.updateBg('#3d5c52');
        } else if (rank1) {
            this.enter.updateText('以鸡的视角进入');
            this.enter.updateBg('#a55223');
        } else {
            this.enter.updateText(rank === 1 ? '本轮榜首先行' : `需要第 1 名才能进（我在第 ${myRank(this.plots)} 名）`);
            this.enter.updateBg('#4a5b55');
        }
        Sfx.playButton();
    }
    private enterPlot(): void {
        const p = this.picked;
        if (!p || p.mine) { this.close(); return; }
        const rank1 = canRoam(myRank(this.plots));
        if (!rank1) {
            this.sim.addFloatText('只有本轮榜一能进别人院子', -100, 60, '#ff9a76', 16);
            Sfx.playButton();
            return;
        }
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
    /** 榜单：前三单独标出来，其余折叠成一行。 */
    private showBoard(): void {
        const list = ranking(this.plots);
        const rank = myRank(this.plots);
        const top = list.slice(0, 3).map((p, i) => `${i + 1}. ${p.name} ${p.score}`).join('   ');
        this.myLabel.string = `我在第 ${rank} 名 · 榜首 ${list[0].name} · ${top}`;
        this.sim.addFloatText(`我在第 ${rank} 名`, -100, 60, rank === 1 ? '#7ef0a1' : '#ffd27a', 17);
        Sfx.playCombo(3);
    }
    private paint(): void {
        const rank = myRank(this.plots);
        const roam = canRoam(rank);
        this.myLabel.string = `我在第 ${rank} 名 · ${roam ? '榜首先行，可进他人庄园' : '只有榜一能进别人院子'}`;
    }
}