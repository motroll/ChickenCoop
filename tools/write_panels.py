code = """/**
 * 鸡舍塔防游戏 - 底部三功能抽屉控制面板
 * 包含：鸡舍孵化中心、自由防御装备建造/升级/拆除、农场科技强化
 * 持久化视图设计，绝不每帧/每次切换销毁节点，杜绝 cameraPriority of null 异常
 */

import { Graphics, Label, Node, UITransform } from 'cc';
import { CONFIG } from './Config';
import { Sfx } from './Sfx';
import { Sim } from './Sim';
import { TowerDef, TowerType } from './Types';
import { UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { hexColor, rgba, roundRect } from './Utils';

export type PanelTab = 'poultry' | 'defense' | 'tech';

export class Panels {
    public root: Node;
    private bgGfx: Graphics;
    public sim: Sim;

    public activeTab: PanelTab = 'poultry';

    // 选项卡按钮
    private tabPoultryBtn: UIButton;
    private tabDefenseBtn: UIButton;
    private tabTechBtn: UIButton;

    // 内容容器与三大持久化子视图
    private contentContainer: Node;
    private poultryView: Node;
    private defenseView: Node;
    private techView: Node;

    // 1. 鸡舍与孵化视图组件
    private statusLabel!: Label;
    private incubatorLabel!: Label;
    private btnAutoHatch!: UIButton;

    // 2. 防御装备工坊视图组件
    private cardsContainer: Node;
    private buildTipLabel: Label;
    private defenseCardsMap = new Map<TowerType, { cg: Graphics; def: TowerDef; btn: UIButton }>();

    // 防御装备属性检视子视图（选中地上防御装备后展示）
    private inspectorContainer: Node;
    private inspectTitleLabel: Label;
    private inspectStatsLabel: Label;
    private btnUpgradeTower: UIButton;
    private btnDemolishTower: UIButton;

    // 当前选中的建造装备类型 (默认选择玉米机关枪)
    public activeBuildType: TowerType = 'popcorn';

    // 当前选中的已建防御装备ID
    public selectedTowerId: number | null = null;

    // 兼容旧接口
    public get selectedSlotId(): number | null {
        return this.selectedTowerId;
    }
    public set selectedSlotId(v: number | null) {
        this.selectedTowerId = v;
    }

    // 回调通知
    private callbacks: {
        onPlaceTower?: (x: number, y: number, type: TowerType) => void;
        onUpgradeTower?: (towerId: number) => void;
        onSellTower?: (towerId: number) => void;
        onBuildTower?: (slotId: number, type: TowerType) => void;
        onSellEggs?: () => void;
        onHatchEggs?: () => void;
        onSellChicks?: () => void;
        onSellAdult?: () => void;
        onUpgradeIncubator?: () => void;
        onToggleAutoHatch?: () => void;
        onTechCoopHp?: () => void;
        onTechRepair?: () => void;
        onTechFeed?: () => void;
        onDevEgg?: () => void;
    };

    constructor(parent: Node, sim: Sim, callbacks: Panels['callbacks']) {
        this.sim = sim;
        this.callbacks = callbacks;
        this.root = uiNode('Panels', parent, 1280, 180);
        this.root.setPosition(0, -265);

        const bgNode = uiNode('PanelsBg', this.root, 1280, 180);
        this.bgGfx = bgNode.addComponent(Graphics);
        this.drawBg();

        // 顶部切换标签栏
        const tabX = -460;
        const tabY = 72;
        this.tabPoultryBtn = uiButton(this.root, 'TabPoultry', 145, 32, '🐔 鸡蛋与孵化', '#10b981', () => {
            this.switchTab('poultry');
        });
        this.tabPoultryBtn.node.setPosition(tabX, tabY);

        this.tabDefenseBtn = uiButton(this.root, 'TabDefense', 145, 32, '🛡️ 防御装备工坊', '#334155', () => {
            this.switchTab('defense');
        });
        this.tabDefenseBtn.node.setPosition(tabX + 160, tabY);

        this.tabTechBtn = uiButton(this.root, 'TabTech', 145, 32, '⚡ 农场科技强化', '#334155', () => {
            this.switchTab('tech');
        });
        this.tabTechBtn.node.setPosition(tabX + 320, tabY);

        // 主内容挂载容器
        this.contentContainer = uiNode('ContentContainer', this.root, 1260, 140);
        this.contentContainer.setPosition(0, -12);

        // 创建三大持久化子视图
        this.poultryView = uiNode('PoultryView', this.contentContainer, 1260, 140);
        this.defenseView = uiNode('DefenseView', this.contentContainer, 1260, 140);
        this.techView = uiNode('TechView', this.contentContainer, 1260, 140);

        // 初始化三大子视图内部结构
        this.initPoultryView();
        const defViews = this.initDefenseView();
        this.cardsContainer = defViews.cardsContainer;
        this.buildTipLabel = defViews.buildTipLabel;
        this.inspectorContainer = defViews.inspectorContainer;
        this.inspectTitleLabel = defViews.inspectTitleLabel;
        this.inspectStatsLabel = defViews.inspectStatsLabel;
        this.btnUpgradeTower = defViews.btnUpgrade;
        this.btnDemolishTower = defViews.btnDemolish;

        this.initTechView();

        // 默认激活家禽标签页
        this.switchTab('poultry');
    }

    private drawBg(): void {
        const g = this.bgGfx;
        g.clear();
        g.fillColor = rgba('#0f172a', 0.95);
        roundRect(g, -630, -85, 1260, 170, 12);
        g.fill();

        g.strokeColor = rgba('#334155', 0.85);
        g.lineWidth = 1.5;
        roundRect(g, -630, -85, 1260, 170, 12);
        g.stroke();
    }

    /** 1. 初始化鸡舍与孵化子视图 */
    private initPoultryView(): void {
        const p = this.poultryView;

        this.statusLabel = uiLabel(p, '', 15, '#ffffff', true);
        this.statusLabel.node.getComponent(UITransform)?.setAnchorPoint(0, 0.5);
        this.statusLabel.node.setPosition(-580, 44);

        this.incubatorLabel = uiLabel(p, '', 13, '#38bdf8', true);
        this.incubatorLabel.node.getComponent(UITransform)?.setAnchorPoint(0, 0.5);
        this.incubatorLabel.node.setPosition(-580, 16);

        const btnY = -35;

        // 卖全部蛋
        uiButton(p, 'BtnSellEggs', 175, 42, '🥚 卖全部蛋 (+3G/个)', '#10b981', () => {
            this.callbacks.onSellEggs?.();
        }).node.setPosition(-450, btnY);

        // 放入孵化
        uiButton(p, 'BtnHatchEggs', 175, 42, '🐣 放入孵化 (120s)', '#3b82f6', () => {
            this.callbacks.onHatchEggs?.();
        }).node.setPosition(-260, btnY);

        // 卖小鸡
        uiButton(p, 'BtnSellChicks', 175, 42, '🐥 卖小鸡 (+12G/只)', '#f59e0b', () => {
            this.callbacks.onSellChicks?.();
        }).node.setPosition(-70, btnY);

        // 卖大鸡
        uiButton(p, 'BtnSellAdult', 175, 42, '🐓 卖大鸡 (+45G/只)', '#ea580c', () => {
            this.callbacks.onSellAdult?.();
        }).node.setPosition(120, btnY);

        // 升级孵化器
        uiButton(p, 'BtnUpgradeInc', 170, 42, '🏛️ 升级孵化器', '#8b5cf6', () => {
            this.callbacks.onUpgradeIncubator?.();
        }).node.setPosition(310, btnY);

        // 自动入孵
        this.btnAutoHatch = uiButton(p, 'BtnAutoHatch', 160, 42, '⚙️ 自动入孵: 关', '#475569', () => {
            this.callbacks.onToggleAutoHatch?.();
        });
        this.btnAutoHatch.node.setPosition(490, btnY);
    }

    /** 2. 初始化防御装备工坊视图 */
    private initDefenseView() {
        const d = this.defenseView;

        // --- A. 建造装备选择卡片容器 ---
        const cardsContainer = uiNode('CardsContainer', d, 1260, 140);

        const buildTipLabel = uiLabel(
            cardsContainer,
            '',
            15,
            '#fde047',
            true
        );
        buildTipLabel.node.getComponent(UITransform)?.setAnchorPoint(0, 0.5);
        buildTipLabel.node.setPosition(-580, 44);

        const towers: TowerType[] = ['trap', 'popcorn', 'slingshot', 'tesla', 'laser'];
        const startX = -430;
        const spacingX = 215;

        towers.forEach((t, i) => {
            const def = CONFIG.TOWERS[t];
            const card = uiNode(`Card_${t}`, cardsContainer, 200, 80);
            card.setPosition(startX + i * spacingX, -14);

            const cg = card.addComponent(Graphics);

            // 装备名
            uiLabel(card, def.name, 14, '#ffffff', true).node.setPosition(0, 24);

            // 价格与克制
            const targetText =
                def.canTargetAir && def.canTargetGround
                    ? '地空两用'
                    : def.canTargetAir
                    ? '对空克鹰'
                    : '对地扫荡';
            uiLabel(card, `💰 ${def.cost}G | ${targetText}`, 12, '#fbbf24', false).node.setPosition(0, 5);

            // 建造选择按钮
            const btn = uiButton(card, `Select_${t}`, 170, 26, `🔨 选择 (${def.cost}G)`, def.color, () => {
                this.activeBuildType = t;
                Sfx.playButton();
                this.updateDefenseCardsState();
            });
            btn.node.setPosition(0, -22);

            this.defenseCardsMap.set(t, { cg, def, btn });
        });

        // --- B. 装备属性检视子容器（点击农场已建防御塔后展示） ---
        const inspectorContainer = uiNode('InspectorContainer', d, 1260, 140);
        inspectorContainer.active = false;

        const inspBgNode = uiNode('InspBg', inspectorContainer, 1200, 96);
        const inspBgGfx = inspBgNode.addComponent(Graphics);
        inspBgGfx.fillColor = rgba('#1e293b', 0.95);
        roundRect(inspBgGfx, -600, -48, 1200, 96, 10);
        inspBgGfx.fill();
        inspBgGfx.strokeColor = hexColor('#38bdf8');
        inspBgGfx.lineWidth = 2;
        roundRect(inspBgGfx, -600, -48, 1200, 96, 10);
        inspBgGfx.stroke();

        const inspectTitleLabel = uiLabel(inspectorContainer, '', 16, '#ffffff', true);
        inspectTitleLabel.node.getComponent(UITransform)?.setAnchorPoint(0, 0.5);
        inspectTitleLabel.node.setPosition(-560, 22);

        const inspectStatsLabel = uiLabel(inspectorContainer, '', 13, '#cbd5e1', false);
        inspectStatsLabel.node.getComponent(UITransform)?.setAnchorPoint(0, 0.5);
        inspectStatsLabel.node.setPosition(-560, -8);

        const btnUpgrade = uiButton(
            inspectorContainer,
            'BtnUpgradeTower',
            220,
            42,
            '⬆️ 升级装备 (+30%属性)',
            '#3b82f6',
            () => {
                if (this.selectedTowerId !== null) {
                    this.callbacks.onUpgradeTower?.(this.selectedTowerId);
                    this.refreshInspector();
                }
            }
        );
        btnUpgrade.node.setPosition(100, 0);

        const btnDemolish = uiButton(
            inspectorContainer,
            'BtnDemolishTower',
            170,
            42,
            '🗑️ 拆除 (返还 70%)',
            '#ef4444',
            () => {
                if (this.selectedTowerId !== null) {
                    this.callbacks.onSellTower?.(this.selectedTowerId);
                }
            }
        );
        btnDemolish.node.setPosition(315, 0);

        const btnCloseInspect = uiButton(
            inspectorContainer,
            'BtnCloseInspect',
            130,
            42,
            '✖️ 返回建造',
            '#64748b',
            () => {
                this.selectTower(null);
            }
        );
        btnCloseInspect.node.setPosition(480, 0);

        return {
            cardsContainer,
            buildTipLabel,
            inspectorContainer,
            inspectTitleLabel,
            inspectStatsLabel,
            btnUpgrade,
            btnDemolish,
        };
    }

    /** 3. 初始化科技强化视图 */
    private initTechView(): void {
        const c = this.techView;

        const titleLbl = uiLabel(c, '🧬 农场科技与自动化保卫加固', 16, '#c084fc', true);
        titleLbl.node.getComponent(UITransform)?.setAnchorPoint(0, 0.5);
        titleLbl.node.setPosition(-580, 44);

        const btnY = -12;

        // 修理鸡舍
        uiButton(c, 'TechRepair', 240, 52, '🔨 修理鸡舍 (+150HP) 20G', '#3b82f6', () => {
            this.callbacks.onTechRepair?.();
        }).node.setPosition(-360, btnY);

        // 加固鸡舍
        uiButton(c, 'TechHp', 240, 52, '🛡️ 加固鸡舍 (+200上限) 45G', '#10b981', () => {
            this.callbacks.onTechCoopHp?.();
        }).node.setPosition(-100, btnY);

        // 优质饲料
        uiButton(c, 'TechFeed', 260, 52, '🌾 优质饲料 (产蛋/孵化+25%) 100G', '#f59e0b', () => {
            this.callbacks.onTechFeed?.();
        }).node.setPosition(170, btnY);

        // 极速催熟快速测试
        uiButton(c, 'TechDev', 150, 52, '⚡ 快速测试产蛋', '#8b5cf6', () => {
            this.callbacks.onDevEgg?.();
        }).node.setPosition(395, btnY);
    }

    /** 刷新防御选择卡片的高亮与按钮状态 */
    private updateDefenseCardsState(): void {
        const activeDef = CONFIG.TOWERS[this.activeBuildType];
        this.buildTipLabel.string = `👉 当前选中【${activeDef.name}】(${activeDef.cost}G) - 直接点击农场草地任意空地即可快速部署建造！`;

        this.defenseCardsMap.forEach((entry, t) => {
            const isSelected = this.activeBuildType === t;
            const cg = entry.cg;
            cg.clear();

            cg.fillColor = isSelected ? rgba('#1e3a8a', 0.88) : rgba('#1e293b', 0.88);
            roundRect(cg, -98, -38, 196, 76, 8);
            cg.fill();

            // 选中金光外环
            cg.strokeColor = isSelected ? hexColor('#fbbf24') : hexColor(entry.def.color, 0.45);
            cg.lineWidth = isSelected ? 2.5 : 1.2;
            roundRect(cg, -98, -38, 196, 76, 8);
            cg.stroke();

            if (isSelected) {
                entry.btn.updateText('✅ 已就绪 (点草地建造)');
                entry.btn.updateBg('#10b981');
            } else {
                entry.btn.updateText(`🔨 选择 (${entry.def.cost}G)`);
                entry.btn.updateBg(entry.def.color);
            }
        });
    }

    /** 刷新防御塔检视面板内容 */
    private refreshInspector(): void {
        if (this.selectedTowerId === null) return;
        const tower = this.sim.towers.find((t) => t.id === this.selectedTowerId);
        if (!tower) {
            this.selectTower(null);
            return;
        }

        const def = CONFIG.TOWERS[tower.type];
        const upgradeCost = Math.round(tower.cost * 0.7 * tower.level);
        const sellRefund = Math.round(tower.totalInvested * 0.7);
        const targetText =
            tower.canTargetAir && tower.canTargetGround
                ? '地空两用'
                : tower.canTargetAir
                ? '对空克鹰'
                : '对地扫荡';

        this.inspectTitleLabel.string = `🛡️ 已选中防御装备【${def.name} Lv.${tower.level}】 (坐标: ${Math.round(tower.x)}, ${Math.round(tower.y)})`;
        this.inspectStatsLabel.string = `💥 伤害: ${Math.round(tower.damage)}  |  🎯 射程: ${Math.round(tower.range)}  |  ⏱️ 射速: ${tower.fireRate.toFixed(2)}s  |  🏹 攻击目标: ${targetText}`;

        this.btnUpgradeTower.updateText(`⬆️ 升级装备 (+30%属性) ${upgradeCost}G`);
        this.btnDemolishTower.updateText(`🗑️ 拆除 (返还 ${sellRefund}G)`);
    }

    /** 切换标签栏 */
    public switchTab(tab: PanelTab): void {
        this.activeTab = tab;
        this.tabPoultryBtn.updateBg(tab === 'poultry' ? '#10b981' : '#334155');
        this.tabDefenseBtn.updateBg(tab === 'defense' ? '#3b82f6' : '#334155');
        this.tabTechBtn.updateBg(tab === 'tech' ? '#8b5cf6' : '#334155');

        this.poultryView.active = tab === 'poultry';
        this.defenseView.active = tab === 'defense';
        this.techView.active = tab === 'tech';

        if (tab === 'defense') {
            if (this.selectedTowerId !== null) {
                this.cardsContainer.active = false;
                this.inspectorContainer.active = true;
                this.refreshInspector();
            } else {
                this.cardsContainer.active = true;
                this.inspectorContainer.active = false;
                this.updateDefenseCardsState();
            }
        }
    }

    /** 选中农场地上某台防御装备 */
    public selectTower(towerId: number | null): void {
        this.selectedTowerId = towerId;
        if (towerId !== null) {
            this.switchTab('defense');
            this.cardsContainer.active = false;
            this.inspectorContainer.active = true;
            this.refreshInspector();
        } else {
            this.cardsContainer.active = true;
            this.inspectorContainer.active = false;
            this.updateDefenseCardsState();
        }
    }

    public selectSlot(slotId: number | null): void {
        this.selectTower(slotId);
    }

    /** 刷新内容区 UI 状态（绝不销毁节点，只更新数据与显隐） */
    public refreshTabUI(): void {
        if (this.activeTab === 'defense') {
            if (this.selectedTowerId !== null) {
                this.refreshInspector();
            } else {
                this.updateDefenseCardsState();
            }
        }
    }

    /** 每帧更新动态信息 */
    public update(sim: Sim): void {
        this.sim = sim;
        if (this.activeTab === 'poultry') {
            const adultCount = sim.chickens.filter((c) => c.type === 'adult').length;
            const chickCount = sim.chickens.filter((c) => c.type === 'chick').length;
            const unincEggs = sim.eggs.filter((e) => !e.incubating).length;
            const incEggs = sim.eggs.filter((e) => e.incubating).length;

            this.statusLabel.string = `🐓 大鸡: ${adultCount}只  |  🐥 小鸡: ${chickCount}只  |  🥚 库存蛋: ${unincEggs}个  |  🐣 孵化中: ${incEggs}/${sim.currentIncubator.capacity}个`;

            const nextInc = CONFIG.INCUBATORS[sim.incubatorLevel];
            const upgradeStr = nextInc ? `(下一级: ${nextInc.name} 需${nextInc.upgradeCost}G)` : '(已达最高级)';
            this.incubatorLabel.string = `🏛️ 孵化器: Lv${sim.incubatorLevel} [${sim.currentIncubator.name}] (产蛋: ${sim.currentIncubator.eggInterval}s / 孵化: ${sim.currentIncubator.hatchDuration}s) ${upgradeStr} | 自动入孵: ${sim.autoHatch ? '✅开' : '❌关'}`;

            this.btnAutoHatch.updateText(sim.autoHatch ? '⚙️ 自动入孵: ✅开' : '⚙️ 自动入孵: ❌关');
        } else if (this.activeTab === 'defense' && this.selectedTowerId !== null) {
            this.refreshInspector();
        }
    }
}
"""

with open('assets/scripts/Panels.ts', 'w', encoding='utf-8') as f:
    f.write(code)

print("Written Panels.ts successfully!")
