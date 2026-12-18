import sys
sys.stdout.reconfigure(encoding='utf-8')

game_code = '''/**
 * 鸡舍塔防游戏 - 主控制器组件 (Game Component)
 * 组装与驱动 Sim 模拟层、WorldView 表现层、Hud 与 Panels UI
 */

import {
    _decorator,
    Component,
    EventTouch,
    Input,
    input,
    Node,
    profiler,
    UITransform,
    Vec3,
} from 'cc';
import { CONFIG } from './Config';
import { Hud } from './Hud';
import { Panels } from './Panels';
import { Sfx } from './Sfx';
import { Sim } from './Sim';
import { TowerType } from './Types';
import { dist } from './Utils';
import { WorldView } from './WorldView';

const { ccclass } = _decorator;

@ccclass('Game')
export class Game extends Component {
    private sim!: Sim;
    private worldView!: WorldView;
    private hud!: Hud;
    private panels!: Panels;

    onLoad() {
        // 保证本节点拥有 UITransform，避免 pointerEventProcessor 排序时 trans 为 null
        let ut = this.node.getComponent(UITransform);
        if (!ut) {
            ut = this.node.addComponent(UITransform);
            ut.setContentSize(1280, 720);
            ut.setAnchorPoint(0.5, 0.5);
        }

        // 隐藏 Cocos 调试性能监控 HUD，避免遮挡底部操作面板
        profiler.hideStats();
    }

    start() {
        // 1. 初始化核心模拟器
        this.sim = new Sim();

        // 2. 初始化世界表现层
        this.worldView = new WorldView(this.node);
        this.worldView.renderBg();

        // 3. 初始化顶部 HUD
        this.hud = new Hud(this.node, {
            onNextWave: () => {
                this.sim.startNextWave();
            },
            onRestart: () => {
                this.sim.init();
                this.worldView.selectedTowerId = null;
                this.panels.selectTower(null);
                this.sim.addFloatText('鸡舍重建完成，重新开始！', 0, 50, '#22c55e', 22);
            },
            onSpeed: () => {
                const speeds = [1, 2, 5, 10];
                const currentIdx = speeds.indexOf(this.sim.timeScale);
                const nextSpeed = speeds[(currentIdx + 1) % speeds.length];
                this.sim.timeScale = nextSpeed;
            },
        });

        // 4. 初始化底部操作面板
        this.panels = new Panels(this.node, this.sim, {
            onPlaceTower: (x: number, y: number, type: TowerType) => {
                const ok = this.sim.placeTower(x, y, type);
                if (ok) {
                    this.panels.refreshTabUI();
                }
            },
            onUpgradeTower: (towerId: number) => {
                const ok = this.sim.upgradeTower(towerId);
                if (ok) {
                    this.panels.refreshTabUI();
                } else {
                    this.sim.addFloatText('升级金币不足或已满级!', 0, 50, '#ef4444', 18);
                }
            },
            onSellTower: (towerId: number) => {
                this.sim.sellTower(towerId);
                this.worldView.selectedTowerId = null;
                this.panels.selectTower(null);
            },
            onBuildTower: (slotId: number, type: TowerType) => {
                const ok = this.sim.placeTower(0, 0, type);
                if (ok) {
                    this.panels.refreshTabUI();
                }
            },
            onSellEggs: () => {
                this.sim.sellAllEggs();
            },
            onHatchEggs: () => {
                this.sim.hatchAllEggs();
            },
            onSellChicks: () => {
                this.sim.sellAllChicks();
            },
            onSellAdult: () => {
                const ok = this.sim.sellOneAdult();
                if (!ok) {
                    this.sim.addFloatText('至少保留一只大鸡保本产蛋!', 0, 50, '#f59e0b', 16);
                }
            },
            onUpgradeIncubator: () => {
                const ok = this.sim.upgradeIncubator();
                if (!ok) {
                    this.sim.addFloatText('升级金币不足或已达最高级!', 0, 50, '#ef4444', 18);
                }
            },
            onToggleAutoHatch: () => {
                this.sim.autoHatch = !this.sim.autoHatch;
                this.sim.addFloatText(
                    this.sim.autoHatch ? '已开启自动入孵' : '已关闭自动入孵',
                    0,
                    60,
                    '#60a5fa',
                    16
                );
            },
            onTechRepair: () => {
                if (this.sim.coopHp >= this.sim.coopMaxHp) {
                    this.sim.addFloatText('鸡舍完好无损，无需修理!', 0, 50, '#60a5fa', 16);
                    return;
                }
                if (this.sim.gold >= 20) {
                    this.sim.gold -= 20;
                    this.sim.coopHp = Math.min(this.sim.coopMaxHp, this.sim.coopHp + 150);
                    Sfx.playBuild();
                    this.sim.addFloatText('鸡舍修缮完成: +150HP!', 0, 80, '#22c55e', 18);
                } else {
                    this.sim.addFloatText('金币不足20G!', 0, 50, '#ef4444', 16);
                }
            },
            onTechCoopHp: () => {
                if (this.sim.gold >= 45) {
                    this.sim.gold -= 45;
                    this.sim.coopMaxHp += 200;
                    this.sim.coopHp += 200;
                    Sfx.playBuild();
                    this.sim.addFloatText('加固鸡舍: 生命值+200!', 0, 80, '#22c55e', 18);
                } else {
                    this.sim.addFloatText('金币不足45G!', 0, 50, '#ef4444', 16);
                }
            },
            onTechFeed: () => {
                if (this.sim.gold >= 100) {
                    this.sim.gold -= 100;
                    this.sim.feedBonus += 0.25;
                    Sfx.playSell();
                    this.sim.addFloatText('优质饲料: 速度提升25%!', 0, 80, '#fbbf24', 18);
                } else {
                    this.sim.addFloatText('金币不足100G!', 0, 50, '#ef4444', 16);
                }
            },
            onDevEgg: () => {
                // 极速催熟测试
                if (this.sim.chickens.length > 0) {
                    this.sim.layEgg(0, -20);
                }
            },
        });

        // 5. 监听全局屏幕触摸/鼠标点击（自由建造部署与选中已有装备）
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);

        // 6. 播放轻快乡村背景音乐
        Sfx.startBgm();
    }

    onDestroy() {
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        Sfx.stopBgm();
    }

    private onTouchStart(event: EventTouch) {
        const touchLoc = event.getUILocation();
        const nodeUiTrans = this.node.getComponent(UITransform);
        if (!nodeUiTrans) return;

        // 转换成局部世界坐标
        const localPos = nodeUiTrans.convertToNodeSpaceAR(new Vec3(touchLoc.x, touchLoc.y, 0));

        // 过滤顶部 HUD (y > 265) 与底部操作面板 (y < -170)
        if (localPos.y > 265 || localPos.y < -170) {
            return;
        }

        // 1. 首先检查是否点击了农场上已建好的防御装备 (半径 32px 命中测试)
        let clickedTowerId: number | null = null;
        for (const t of this.sim.towers) {
            if (dist({ x: localPos.x, y: localPos.y }, { x: t.x, y: t.y }) <= 32) {
                clickedTowerId = t.id;
                break;
            }
        }

        if (clickedTowerId !== null) {
            // 选中已有装备，在农场显现实时射程虚线圈，并在底部面板展开升级/拆除
            this.worldView.selectedTowerId = clickedTowerId;
            this.panels.selectTower(clickedTowerId);
            Sfx.playButton();
            return;
        }

        // 2. 点击了草地开阔空地
        if (this.panels.selectedTowerId !== null) {
            // 如果之前有选中的装备，点击草地空地则取消选中，返回建造模式
            this.worldView.selectedTowerId = null;
            this.panels.selectTower(null);
        } else if (this.panels.activeBuildType) {
            // 自由建造模式：直接在玩家点击的草地位置部署装备！
            const ok = this.sim.placeTower(localPos.x, localPos.y, this.panels.activeBuildType);
            if (ok) {
                this.panels.refreshTabUI();
            }
        }
    }

    update(dt: number) {
        // 限频与平滑
        const clampedDt = Math.min(dt, 0.1);

        // 驱动逻辑模拟
        this.sim.update(clampedDt);

        // 驱动世界渲染
        this.worldView.render(this.sim);

        // 驱动 HUD 与面板更新
        this.hud.update(this.sim);
        this.panels.update(this.sim);
    }
}
'''

with open("assets/scripts/Game.ts", "w", encoding="utf-8") as f:
    f.write(game_code)
print("Game.ts written successfully!")
