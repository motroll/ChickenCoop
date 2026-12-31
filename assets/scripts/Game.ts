import { ManorView } from './ManorView';
import { threatenedByTiger } from './BeastKings';
import { indoors } from './Orchard';
import { FRIENDS } from './FarmLife';
import { firstRun, recordFirst, waitingForFirstMove } from './Rookie';
import { AdventureView } from './AdventureView';
import { WorkshopView } from './WorkshopView';
/**
 * 鸡舍塔防游戏 - 主控制器组件 (Game Component)
 * 组装与驱动 Sim 模拟层、WorldView 表现层、Hud 和 Panels UI
 */

import {
    _decorator,
    game, Game as CCGame,
    Component,
    EventTouch,
    EventMouse,
    Input,
    input,
    Node,
    profiler,
    UITransform,
    Vec3,
    tween,
    view,
} from 'cc';
import { ErrandView } from './ErrandView';
import { CockfightView } from './CockfightView';
import { AtlasView } from './AtlasView';
import { DailyView } from './DailyView';
import { AlbumView } from './AlbumView';
import { GrowthView } from './GrowthView';
import { FarmSave } from './FarmSave';
import { Hud } from './Hud';
import { LoginIdentity, LoginView } from './LoginView';
import { Panels } from './Panels';
import { Sfx } from './Sfx';
import { Sim } from './Sim';
import { reveal, uiNode } from './UIKit';
import { WorldView } from './WorldView';
import { CONFIG } from './Config';
import { PrefabUI } from './PrefabUI';

const { ccclass } = _decorator;

@ccclass('Game')
export class Game extends Component {
    private sim!: Sim;
    private manor?:ManorView;
    private worldView!: WorldView;
    private hud!: Hud;
    private panels!: Panels;
    private loginView: LoginView | null = null;
    private growth!: GrowthView;
    private album!: AlbumView;
    private adventure!: AdventureView;
    private workshop!: WorkshopView;
    private errand!: ErrandView;
    private cockfight?: CockfightView;
    private atlas?: AtlasView;
    private daily?: DailyView;
    private layoutW = -1;
    private layoutH = -1;
    private hidden = false;
    private hide() { this.hidden = true; Sfx.setHidden(true); this.save?.suspend(); }
    private resume() { this.save?.resume(); Sfx.setHidden(false); this.hidden = false; }
    private save!: FarmSave;
    private gameStarted = false;
    private modalSeen = new WeakSet<Node>();
    private modalClosing = new WeakSet<Node>();

    onLoad() {
        // 保证本节点拥�?UITransform，避�?pointerEventProcessor 排序�?trans �?null
        let ut = this.node.getComponent(UITransform);
        if (!ut) {
            ut = this.node.addComponent(UITransform);
            ut.setContentSize(1280, 720);
            ut.setAnchorPoint(0.5, 0.5);
        }

        // 隐藏 Cocos 调试性能监控 HUD，避免遮挡底部操作面�?
        profiler.hideStats();
    }

    async start() {
        // 页面先完成预制体载入，再创建登录页和游戏页；页面脚本不再拼装根节点。
        try {
            await PrefabUI.preload();
        } catch (err) {
            console.error('[PrefabUI] UI 预制体载入失败', err);
            return;
        }
        Sfx.attach(this.node);
        game.on(CCGame.EVENT_HIDE, this.hide, this);
        game.on(CCGame.EVENT_SHOW, this.resume, this);
        this.loginView = new LoginView(this.node, (identity) => this.enterGame(identity));
        this.layoutResponsiveLayers();
    }

    private enterGame(identity: LoginIdentity) {
        if (this.gameStarted) return;
        this.gameStarted = true;
        this.loginView?.destroy();
        this.loginView = null;

        // 1. 初始化核心模拟器
        this.sim = new Sim();
        this.save = new FarmSave(this.sim, identity.mode);
        const resumed = this.save.load();
        if (!resumed) {
            this.sim.rookie.first=firstRun();
            this.sim.rookie.guided = true;
            this.sim.rookie.accessFloor = 1;
        }

        // 2. 初始化世界表现层
        this.worldView = new WorldView(this.node);
        this.worldView.renderBg(this.sim.region.routes);

        // 3. 初始化顶�?HUD
        const restart = (inherited=false) => {
            if (!inherited) {
                const restarted = this.sim.waveState === 'over'
                    ? this.sim.restartAfterDefeat()
                    : (this.sim.init(), true);
                if (!restarted) return;
                this.save.flush();
            }
            this.worldView.selectedTowerId = null;
            this.panels.selectTower(null);
            this.sim.addFloatText(inherited ? `传承成功 · �?${this.sim.farm.generation+1} 代` : '鸡舍重建完成，重新开始！', 0, 50, '#22c55e', 22);
        };
        this.hud = new Hud(this.node, this.worldView.art, {
            onRally: () => {
                if (!this.growth.open && !this.panels.modalOpen) this.sim.rally();
            },
            onNextWave: () => {
                this.sim.startNextWave();
            },
            onRestart: restart,
            onResume: () => { if (this.sim.regrouping) this.errand.launch(); },
            onSpeed: () => {
                const speeds = [1, 2, 5, 10];
                const currentIdx = speeds.indexOf(this.sim.timeScale);
                const nextSpeed = speeds[(currentIdx + 1) % speeds.length];
                this.sim.timeScale = nextSpeed;
            },
        });

        // 主场景快捷入口统一挂在一个可编辑 Prefab 中，页面只负责更新状态和回调。
        PrefabUI.mount(this.node, 'Shortcuts').name = 'Shortcuts';

        // 4. 商城与场景共用同一组护卫资源�?
        // Attach the shared modal layer last, above both HUD shortcuts.
        // Modal views share one scene-owned layer.  Keeping this container
        // unattached made every dialog/panel live in an orphan hierarchy: the
        // editor prefab could contain the real artwork, but the running game
        // either showed nothing or left a stale overlay from another mount.
        const dialogs = uiNode('FarmDialogs', this.node, 1280, 720);
        this.panels = new Panels(this.node, this.sim, this.worldView.art, dialogs);
        this.panels.onWipe = () => {
            this.save.wipe();
            this.worldView.selectedTowerId = null;
            this.panels.selectTower(null);
            this.worldView.renderBg(this.sim.region.routes);
            this.sim.addFloatText('存档已清�?· 农场回到 Lv.1', 0, 50, '#fbbf24', 22);
        };
        this.growth = new GrowthView(this.node, this.sim, this.save, resumed && !!this.sim.daily.seen, this.worldView.art, dialogs, restart);
        // Growth is a modal sheet, never a persistent child of the farm scene.
        // Force the boot state closed so a resumed save cannot leave an empty panel.
        this.growth.hide();

        this.album = new AlbumView(this.node, this.sim, this.save, this.worldView.art,
            () => this.growth.open || this.panels.modalOpen || this.sim.awaitingReward, dialogs);
        this.errand = new ErrandView(this.node, dialogs, this.sim, this.save, this.worldView.art,
            () => this.growth.open || this.panels.modalOpen || this.album.open || this.sim.awaitingReward);
        this.workshop = new WorkshopView(this.node, dialogs, this.sim, this.save, this.worldView.art,
            () => this.growth.open || this.panels.modalOpen || this.album.open || this.errand.open || this.sim.awaitingReward,
            () => !!this.adventure?.open || this.panels.placing,
            on => this.hud.dim(on));
        this.workshop.inspect=(page,id,back)=>this.growth.openLife(page,id,back);
        this.panels.openGear = id => this.workshop.show(id);
        this.adventure = new AdventureView(this.node, dialogs, this.sim, this.save, this.worldView.art,
            () => this.growth.open || this.panels.modalOpen || this.album.open || this.errand.open || this.workshop.open);
        this.cockfight = new CockfightView(this.node, dialogs, this.sim, this.save, this.worldView.art,
            () => this.growth.open || this.panels.modalOpen || this.album.open || this.errand.open || this.workshop.open);
        this.atlas = new AtlasView(this.node, dialogs, this.sim, this.save, this.worldView.art,
            () => this.growth.open || this.panels.modalOpen || this.album.open || this.errand.open
                || this.workshop.open || this.cockfight.open || this.adventure.open);
        this.daily = new DailyView(dialogs, this.sim, this.save,
            () => this.growth.open || this.panels.modalOpen || this.album.open || this.errand.open
                || this.workshop.open || this.cockfight.open || this.adventure.open || this.atlas.open
                || this.panels.placing || !!this.manor?.open || this.sim.awaitingReward
                || this.sim.regrouping || this.sim.waveState === 'over', this.album.client);
        // 农场抽屉：底栏不再并排摆六个入口，统一从这里进�?
        this.panels.openMenu = key => {
            if (key === 'album') this.album.openAt(0);
            else if (key === 'workshop') this.workshop.show();
            else if (key === 'errand') this.errand.launch();
            else if (key === 'adventure') this.adventure.openTab(0);
            else if (key === 'life') this.growth.openLife(0);
            else if (key === 'season') this.adventure.openTab(6);
            else if (key === 'cock') this.cockfight?.openPanel();
            else if (key === 'atlas') this.album.openMap();
            else if (key === 'daily') this.daily?.openPanel();
        };
        this.growth.bindVillage(()=>this.album.openMap());
        // 村庄地图关闭时会走缩放动画，期间 overlay 仍保持 active。
        // 擂台必须等地图真正关闭后再打开，否则会被 album.open 的互斥检查拦掉。
        this.album.openArenaMap=()=>{
            let attempts=0;
            const open=()=>{
                if(!this.album.open){this.atlas?.openPanel();return;}
                if(++attempts<20)setTimeout(open,30);
            };
            open();
        };
        this.cockfight.bindVillage(this.album.client);
        this.atlas.openLive=()=>this.cockfight?.openLive();
        this.atlas.challenge=id=>this.cockfight?.openPanel(id);
        this.atlas.backToVillage=()=>this.album.openMap();
        this.cockfight.openLeague=()=>this.atlas?.openPanel();
        this.adventure.openAccount=()=>this.album.openAt(5);
        this.manor=new ManorView(dialogs,this.sim,this.worldView,this.save);
        this.panels.openManor=()=>{
            if (this.growth.open || this.album.open || this.adventure.open || this.workshop.open || this.errand.open || this.cockfight?.open) return;
            this.worldView.selectedTowerId=null;
            this.manor!.show();
        };
        dialogs.setSiblingIndex(this.node.children.length - 1);
        this.bindModalMotion(dialogs);
        // 最终启动保险：所有子视图完成挂载后，成长页仍保持关闭，避免空面板残留。
        this.growth.hide();

        // 5. 监听全局屏幕触摸/鼠标点击（自由建造部署与选中已有装备�?
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.MOUSE_MOVE, this.onPointerMove, this);

        // 6. 播放轻快乡村背景音乐
        Sfx.startBgm();
        if (typeof location !== 'undefined' && location.search.includes('atlas')) this.atlas?.openPanel();
        if (resumed) this.sim.addFloatText(`欢迎回来，${identity.nickname}`, 0, 110, '#e6c98b', 20);
        // 签到是角落入口里的茶点，不在首屏自动弹窗；入口由 Panels 按成长阶段创建�?
    }

    onDestroy() {
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.MOUSE_MOVE, this.onPointerMove, this);
        game.off(CCGame.EVENT_HIDE, this.hide, this);
        game.off(CCGame.EVENT_SHOW, this.resume, this);
        if (this.save) {
            this.album?.dispose();
            this.save.flush();
        }
        this.loginView?.destroy();
        this.worldView?.dispose();
        Sfx.stopBgm();
    }

    /** Keep every shared modal on the same 0.94 �?1 backOut entrance and 0.12s close. */
    private bindModalMotion(container:Node):void {
        for (const node of container.children) {
            node.on(Node.EventType.ACTIVE_IN_HIERARCHY_CHANGED, () => {
                if (this.modalClosing.has(node)) return;
                if (node.active && node.activeInHierarchy) {
                    this.modalSeen.add(node);
                    reveal(node,.94);
                    return;
                }
                if (!node.active && this.modalSeen.has(node) && node.isValid) {
                    this.modalClosing.add(node);
                    node.active=true;
                    tween(node).to(.12,{scale:new Vec3(.94,.94,1)},{easing:'quadIn'}).call(() => {
                        if (node.isValid) { node.setScale(1,1,1);node.active=false; }
                        this.modalClosing.delete(node);
                    }).start();
                }
            }, this);
        }
    }

    /** Fit the shared design space once. World, HUD, touch conversion and modal
     * layers must use the same transform, even while PrefabUI is loading. */
    private layoutResponsiveLayers() {
        const { width, height } = view.getVisibleSize();
        if (width <= 0 || height <= 0 || (width === this.layoutW && height === this.layoutH)) return;
        this.layoutW = width;
        this.layoutH = height;
        const portrait = width < height;
        const scale = Math.min(Math.max(width, height) / 1280, Math.min(width, height) / 720);
        this.node.angle = portrait ? 90 : 0;
        this.node.setScale(scale, scale, 1);
    }

    private onPointerMove(event: EventMouse) {
        if (this.daily?.open || !this.panels.placing) return;
        const p = event.getUILocation();
        const pos = this.node.getComponent(UITransform)?.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
        this.worldView.placementPoint = pos && pos.x <= 375 && pos.y >= -170 && pos.y <= 265
            && !this.adventure?.hitsAlarm(pos.x,pos.y) ? pos : null;
    }

    private onTouchStart(event: EventTouch) {
        if(this.daily?.open || this.manor?.open || this.cockfight?.open || this.atlas?.open) return;
        if (this.adventure?.open || this.workshop?.open || this.errand?.open || this.album?.open || this.growth?.open || this.panels.modalOpen || this.sim.waveState === 'over') return;
        const touchLoc = event.getUILocation();
        const nodeUiTrans = this.node.getComponent(UITransform);
        if (!nodeUiTrans) return;

        // 转换成局部世界坐�?
        const localPos = nodeUiTrans.convertToNodeSpaceAR(new Vec3(touchLoc.x, touchLoc.y, 0));

        // 过滤顶部 HUD、地面边界，以及右侧 3x3 商城侧边�?
        if (this.adventure?.hitsAlarm(localPos.x,localPos.y) || localPos.y > 265 || localPos.y < -170 || localPos.x > 375) {
            return;
        }

        if (this.panels.placing) {
            const moving = this.panels.moving;
            this.panels.place(localPos.x, localPos.y);
            if (moving && !this.panels.placing && this.panels.selectedTowerId === moving.id) this.save.flush();
            return;
        }

        const clickedTowerId = this.worldView.layout.pick(this.sim.towers, localPos.x, localPos.y);

        if (clickedTowerId !== null) {
            // 选中已有装备，在农场显现实时射程虚线圈，并在底部面板展开升级/拆除
            this.worldView.selectedTowerId = clickedTowerId;
            const guard=this.sim.towers.find(t=>t.id===clickedTowerId);
            if (guard && threatenedByTiger(this.sim,guard) && this.sim.canMove(guard)) this.panels.beginMove(guard);
            else this.panels.selectTower(clickedTowerId);
            Sfx.playButton();
            return;
        }

        // 鸡舍是一个可交互建筑：点击建筑本体直接进入科技页的修理鸡舍�?
        // 命中范围略小于整张立绘，避免把鸡舍旁边的空地误判成建筑�?
        // 鸡群检测保持在前面，避免鸡和鸡舍视觉范围重叠时丢失鸡的点击�?
        const coopDx = localPos.x - CONFIG.COOP_POS.x;
        const coopDy = localPos.y - (CONFIG.COOP_POS.y + 18);
        const clickedCoop = (coopDx * coopDx) / (104 * 104) + (coopDy * coopDy) / (82 * 82) <= 1;

        if (this.sim.arranging && this.sim.farm.level>=FRIENDS && this.panels.selectedTowerId===null) {
            let closest=Infinity, bird=0;
            for(const c of this.sim.chickens) {
                if (indoors(c)) continue;
                const d=(localPos.x-c.x)**2+(localPos.y-c.y-5)**2;
                if(d<closest && d<=(c.type==='adult'?21:16)**2) {closest=d;bird=c.id;}
            }
            if(bird) {this.growth.openLife(0,bird);return;}
        }

        if (clickedCoop) {
            this.panels.focusCoop();
            Sfx.playButton();
            return;
        }
        // 2. 点击了草地开阔空�?
        if (this.panels.selectedTowerId !== null) {
            // 如果之前有选中的装备，点击草地空地则取消选中，返回建造模�?
            this.worldView.selectedTowerId = null;
            this.panels.selectTower(null);
        }
    }

    update(dt: number) {
        if (this.hidden) return;
        this.layoutResponsiveLayers();
        if (!this.gameStarted) { this.loginView?.update(Math.min(dt,.1)); return; }
        // 限频与平�?
        const clampedDt = Math.min(dt, 0.1);
        this.daily?.update();
        if (!this.daily?.open) recordFirst(this.sim,dt);
        if(this.manor?.open) {
            this.manor.update();
            this.worldView.render(this.sim,clampedDt);
            return;
        }

        // 驱动逻辑模拟
        if (!waitingForFirstMove(this.sim) && !this.panels.modalOpen && !this.growth.open && !this.album.open && !this.errand.open && !this.workshop?.open && !this.adventure?.open && !this.cockfight?.open && !this.atlas?.open && !this.daily?.open) {
            if (this.sim.playClock(Math.min(dt, .5))) this.save.flush();
            this.sim.update(clampedDt, this.panels.placing);
        }
        this.errand.update(clampedDt);
        this.album.update();
        this.workshop?.update();
        this.save.tick(clampedDt);
        this.growth.update(clampedDt);
        this.adventure?.update(clampedDt, this.panels.placing);
        this.cockfight?.update(clampedDt);
        this.atlas?.update();
        this.worldView.selectedTowerId = this.panels.selectedTowerId;
        this.worldView.pendingGuard = this.panels.pendingGuard;
        this.worldView.movingGuard = this.panels.moving;
        if (!this.panels.placing || this.adventure?.open || this.workshop?.open || this.errand.open || this.album.open || this.growth.open || this.cockfight?.open || this.atlas?.open || this.daily?.open) {
            this.worldView.placementPoint = null;
        }

        // 驱动世界渲染
        this.worldView.render(this.sim, clampedDt);

        // 驱动 HUD 与面板更�?
        this.hud.update(this.sim, this.panels.placing, clampedDt);
        this.panels.update();
    }
}



