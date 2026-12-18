import sys
sys.stdout.reconfigure(encoding='utf-8')

worldview_code = '''/**
 * 鸡舍塔防游戏 - 世界视图渲染层
 * 负责绘制高清手绘农场背景、鸡舍、围栏、鸡群、蛋、敌人、防御塔、子弹弹道与爆炸粒子
 */

import { Color, Graphics, Label, Node, UITransform } from 'cc';
import { CONFIG } from './Config';
import { Sim } from './Sim';
import {
    drawChicken,
    drawCoop,
    drawEagle,
    drawEgg,
    drawTower,
    drawWeasel,
    uiLabel,
    uiNode,
} from './UIKit';
import { clamp, hexColor, rgba, roundRect, TAU } from './Utils';

export class WorldView {
    public root: Node;
    private bgGfx: Graphics;
    private mainGfx: Graphics;
    private fxGfx: Graphics;
    private textContainer: Node;

    // 当前选中的防御装备ID（用于高亮显示射程圈与底座外环）
    public selectedTowerId: number | null = null;

    // 兼容旧槽位ID接口
    public get selectedSlotId(): number | null {
        return this.selectedTowerId;
    }
    public set selectedSlotId(v: number | null) {
        this.selectedTowerId = v;
    }

    // 浮动文字对象池，避免每帧 removeAllChildren / uiLabel 产生垃圾回收与瞬时重排
    private floatLabels: Label[] = [];

    constructor(parent: Node) {
        this.root = uiNode('WorldView', parent, 1280, 720);

        // 分层：背景层、主体世界层、特效粒子层、文字层
        const bgNode = uiNode('BgLayer', this.root, 1280, 720);
        this.bgGfx = bgNode.addComponent(Graphics);

        const mainNode = uiNode('MainLayer', this.root, 1280, 720);
        this.mainGfx = mainNode.addComponent(Graphics);

        const fxNode = uiNode('FxLayer', this.root, 1280, 720);
        this.fxGfx = fxNode.addComponent(Graphics);

        this.textContainer = uiNode('TextLayer', this.root, 1280, 720);
    }

    /** 绘制高清14层手绘质感农场田园环境底图 */
    public renderBg(): void {
        const g = this.bgGfx;
        g.clear();

        // 1. 天空渐变层（从顶端高空碧蓝渐变至地平线晨曦暖金色）
        const skyTop = 360;
        const skyBottom = 120;
        const skyBands = 16;
        const bandH = (skyTop - skyBottom) / skyBands;

        const skyColors = [
            '#0284c7', '#0369a1', '#0284c7', '#0ea5e9',
            '#38bdf8', '#7dd3fc', '#93c5fd', '#bae6fd',
            '#c7d2fe', '#ddd6fe', '#fbcfe8', '#fed7aa',
            '#fed7aa', '#fef08a', '#fef9c3', '#fef08a',
        ];

        for (let i = 0; i < skyBands; i++) {
            const y = skyTop - (i + 1) * bandH;
            g.fillColor = hexColor(skyColors[i]);
            g.rect(-640, y, 1280, bandH + 1);
            g.fill();
        }

        // 2. 温暖晨曦旭日与多层光晕
        const sunX = 390;
        const sunY = 250;
        // 最外层温暖微光
        g.fillColor = rgba('#fef08a', 0.12);
        g.circle(sunX, sunY, 90);
        g.fill();
        // 中层柔光
        g.fillColor = rgba('#fde047', 0.25);
        g.circle(sunX, sunY, 60);
        g.fill();
        // 暖黄外日轮
        g.fillColor = rgba('#facc15', 0.7);
        g.circle(sunX, sunY, 35);
        g.fill();
        // 核心耀白
        g.fillColor = hexColor('#ffffff');
        g.circle(sunX, sunY, 22);
        g.fill();

        // 3. 柔和蓬松白云朵（带微灰蓝投影立体感）
        const drawCloud = (cx: number, cy: number, scale: number) => {
            const puffs = [
                { dx: 0, dy: 0, r: 24 * scale },
                { dx: -22 * scale, dy: -4 * scale, r: 18 * scale },
                { dx: 24 * scale, dy: -3 * scale, r: 19 * scale },
                { dx: -10 * scale, dy: 10 * scale, r: 17 * scale },
                { dx: 14 * scale, dy: 9 * scale, r: 16 * scale },
                { dx: -34 * scale, dy: -6 * scale, r: 12 * scale },
                { dx: 36 * scale, dy: -5 * scale, r: 13 * scale },
            ];
            // 云底浅灰蓝投影
            g.fillColor = rgba('#94a3b8', 0.4);
            for (const p of puffs) {
                g.circle(cx + p.dx, cy + p.dy - 3 * scale, p.r);
            }
            g.fill();

            // 云朵本体纯白
            g.fillColor = rgba('#ffffff', 0.95);
            for (const p of puffs) {
                g.circle(cx + p.dx, cy + p.dy, p.r);
            }
            g.fill();
        };

        drawCloud(-420, 240, 1.3);
        drawCloud(-120, 270, 1.1);
        drawCloud(170, 260, 1.25);
        drawCloud(510, 235, 0.9);

        // 4. 远景薄雾紫蓝远山脉
        g.fillColor = hexColor('#64748b', 0.65);
        g.moveTo(-640, 120);
        const mountainPts = [
            [-540, 165], [-440, 140], [-320, 185], [-200, 145],
            [-80, 195], [60, 150], [180, 190], [300, 148],
            [440, 175], [560, 140], [640, 160],
        ];
        for (const pt of mountainPts) {
            g.lineTo(pt[0], pt[1]);
        }
        g.lineTo(640, 110);
        g.lineTo(-640, 110);
        g.close();
        g.fill();

        // 5. 中景翠绿连绵山峦丘陵
        g.fillColor = hexColor('#3f6212', 0.85);
        g.moveTo(-640, 110);
        const hillPts = [
            [-500, 142], [-380, 120], [-240, 146], [-100, 125],
            [40, 148], [190, 126], [350, 145], [490, 122], [640, 138],
        ];
        for (const pt of hillPts) {
            g.lineTo(pt[0], pt[1]);
        }
        g.lineTo(640, 90);
        g.lineTo(-640, 90);
        g.close();
        g.fill();

        // 6. 远景小农庄红色谷仓与银色圆顶筒仓 (位于左侧山麓)
        const barnX = -410;
        const barnY = 120;
        // 谷仓主楼
        g.fillColor = hexColor('#b91c1c');
        g.rect(barnX - 25, barnY, 50, 26);
        g.fill();
        // 人字形红色大斜屋顶
        g.fillColor = hexColor('#991b1b');
        g.moveTo(barnX - 28, barnY + 26);
        g.lineTo(barnX, barnY + 44);
        g.lineTo(barnX + 28, barnY + 26);
        g.close();
        g.fill();
        // 白漆包边
        g.strokeColor = hexColor('#f8fafc');
        g.lineWidth = 1.5;
        g.moveTo(barnX - 28, barnY + 26);
        g.lineTo(barnX, barnY + 44);
        g.lineTo(barnX + 28, barnY + 26);
        g.stroke();
        // 谷仓白色大双开门与交叉支撑
        g.fillColor = hexColor('#ffffff');
        g.rect(barnX - 7, barnY, 14, 16);
        g.fill();
        // 右侧银色圆顶筒仓
        g.fillColor = hexColor('#94a3b8');
        roundRect(g, barnX + 28, barnY, 14, 35, 4);
        g.fill();
        g.fillColor = hexColor('#cbd5e1');
        g.ellipse(barnX + 35, barnY + 35, 7, 6);
        g.fill();

        // 远景大风车 (位于右侧山丘)
        const millX = 330;
        const millY = 125;
        // 塔身梯形
        g.fillColor = hexColor('#f8fafc');
        g.moveTo(millX - 10, millY);
        g.lineTo(millX - 6, millY + 36);
        g.lineTo(millX + 6, millY + 36);
        g.lineTo(millX + 10, millY);
        g.close();
        g.fill();
        // 棕色锥顶
        g.fillColor = hexColor('#78350f');
        g.moveTo(millX - 8, millY + 36);
        g.lineTo(millX, millY + 46);
        g.lineTo(millX + 8, millY + 36);
        g.close();
        g.fill();
        // 4支风车木桨叶
        g.strokeColor = hexColor('#451a03');
        g.lineWidth = 2;
        const bladeLen = 22;
        for (let a = 0.3; a < TAU; a += Math.PI / 2) {
            g.moveTo(millX, millY + 38);
            g.lineTo(millX + Math.cos(a) * bladeLen, millY + 38 + Math.sin(a) * bladeLen);
            g.stroke();
        }

        // 7. 远景小树林与果树灌木
        for (let tx = -600; tx <= 600; tx += 48) {
            if ((tx > -450 && tx < -370) || (tx > 300 && tx < 360)) continue; // 留出谷仓和风车视线
            const treeY = 112 + Math.sin(tx * 0.04) * 6;
            const treeR = 10 + (Math.abs(tx) % 6);
            g.fillColor = hexColor((tx % 96 === 0) ? '#166534' : '#15803d');
            g.circle(tx, treeY, treeR);
            g.fill();
        }

        // 8. 广阔平坦大草地（从阳光嫩草色自然过渡至丰美浓绿草地）
        const groundTop = 110;
        const groundBottom = -360;
        const groundBands = 12;
        const gBandH = (groundTop - groundBottom) / groundBands;
        const groundColors = [
            '#65a30d', '#558d0c', '#4d7c0f', '#44720d',
            '#3f6212', '#3a5b11', '#365314', '#314c12',
            '#2d4611', '#283e10', '#24380f', '#1f300c',
        ];
        for (let i = 0; i < groundBands; i++) {
            const y = groundTop - (i + 1) * gBandH;
            g.fillColor = hexColor(groundColors[i]);
            g.rect(-640, y, 1280, gBandH + 1);
            g.fill();
        }

        // 草地上柔和的阳光斑块点缀
        g.fillColor = rgba('#84cc16', 0.16);
        const sunSpots = [
            [-320, 40, 80, 24], [-120, 80, 110, 28], [160, 60, 95, 26], [380, 30, 85, 22],
            [-450, -80, 90, 24], [-220, -120, 100, 28], [240, -90, 95, 26], [480, -110, 80, 22],
        ];
        for (const spot of sunSpots) {
            g.ellipse(spot[0], spot[1], spot[2], spot[3]);
            g.fill();
        }

        // 9. 泥泞小径（黄鼠狼左右行进道路，多层立体压实沙砾路感）
        // 1) 外圈泥浆过渡
        g.strokeColor = rgba('#78350f', 0.22);
        g.lineWidth = 42;
        this.strokePaths(g);

        // 2) 湿润泥土主路
        g.strokeColor = rgba('#92400e', 0.55);
        g.lineWidth = 30;
        this.strokePaths(g);

        // 3) 压实沙砾中心道路
        g.strokeColor = rgba('#d97706', 0.75);
        g.lineWidth = 18;
        this.strokePaths(g);

        // 4) 浅黄行车辙印
        g.strokeColor = rgba('#fde047', 0.35);
        g.lineWidth = 6;
        this.strokePaths(g);

        // 10. 鸡舍庭院泥土平整活动场 (中央大椭圆干土地)
        g.fillColor = rgba('#b45309', 0.32);
        g.ellipse(0, -25, 220, 105);
        g.fill();

        g.fillColor = rgba('#d97706', 0.42);
        g.ellipse(0, -28, 160, 75);
        g.fill();

        g.fillColor = rgba('#fde047', 0.25);
        g.ellipse(0, -30, 100, 48);
        g.fill();

        // 散落金黄麦草簇
        g.strokeColor = rgba('#fef08a', 0.8);
        g.lineWidth = 1.8;
        const straws = [
            [-80, -20, 14, 0.4], [-60, -45, 12, -0.6], [-40, -15, 15, 0.8],
            [50, -20, 13, -0.5], [75, -40, 16, 0.3], [35, -55, 14, 0.9],
            [-95, -50, 12, 0.2], [90, -18, 15, -0.7], [0, -65, 13, 0.5],
        ];
        for (const st of straws) {
            const sx = st[0];
            const sy = st[1];
            const len = st[2];
            const a = st[3];
            g.moveTo(sx, sy);
            g.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
            g.stroke();
        }

        // 11. 农场原木围栏（立桩与横轨，保护庭院）
        // 左右两段围栏
        const drawFenceSection = (startX: number, endX: number) => {
            // 下方木横轨
            g.strokeColor = hexColor('#451a03');
            g.lineWidth = 4;
            g.moveTo(startX, -78);
            g.lineTo(endX, -78);
            g.stroke();

            // 上方木横轨
            g.strokeColor = hexColor('#78350f');
            g.lineWidth = 3.5;
            g.moveTo(startX, -68);
            g.lineTo(endX, -68);
            g.stroke();

            // 竖直原木木桩（带削尖桩尖与木纹）
            for (let x = startX; x <= endX; x += 32) {
                // 阴影
                g.strokeColor = rgba('#000000', 0.3);
                g.lineWidth = 6;
                g.moveTo(x + 2, -90);
                g.lineTo(x + 2, -60);
                g.stroke();

                // 木桩身
                g.strokeColor = hexColor('#92400e');
                g.lineWidth = 5;
                g.moveTo(x, -90);
                g.lineTo(x, -61);
                g.stroke();

                // 尖桩头
                g.fillColor = hexColor('#b45309');
                g.moveTo(x - 3, -61);
                g.lineTo(x, -55);
                g.lineTo(x + 3, -61);
                g.close();
                g.fill();
            }
        };

        drawFenceSection(-280, -45);
        drawFenceSection(45, 280);

        // 12. 草地野花点缀（小雏菊、红罂粟、金凤花、薰衣草小点）
        const flowers = [
            // 雏菊 (白瓣黄心)
            { x: -500, y: 10, color: '#ffffff', center: '#facc15' },
            { x: -460, y: -40, color: '#ffffff', center: '#facc15' },
            { x: -380, y: -110, color: '#ffffff', center: '#facc15' },
            { x: -180, y: -130, color: '#ffffff', center: '#facc15' },
            { x: 190, y: -125, color: '#ffffff', center: '#facc15' },
            { x: 390, y: -105, color: '#ffffff', center: '#facc15' },
            { x: 490, y: -30, color: '#ffffff', center: '#facc15' },
            { x: 530, y: 20, color: '#ffffff', center: '#facc15' },
            // 金凤花 (明黄)
            { x: -310, y: 70, color: '#fde047', center: '#ca8a04' },
            { x: -260, y: -140, color: '#fde047', center: '#ca8a04' },
            { x: 280, y: 80, color: '#fde047', center: '#ca8a04' },
            { x: 330, y: -135, color: '#fde047', center: '#ca8a04' },
            // 红花 (鲜艳红罂粟)
            { x: -430, y: 60, color: '#f87171', center: '#18181b' },
            { x: -140, y: 60, color: '#f87171', center: '#18181b' },
            { x: 140, y: 75, color: '#f87171', center: '#18181b' },
            { x: 440, y: 55, color: '#f87171', center: '#18181b' },
            // 紫色薰衣草簇
            { x: -220, y: 85, color: '#c084fc', center: '#7e22ce' },
            { x: 220, y: 95, color: '#c084fc', center: '#7e22ce' },
        ];

        for (const f of flowers) {
            g.fillColor = hexColor(f.color);
            g.circle(f.x - 2, f.y, 2.5);
            g.circle(f.x + 2, f.y, 2.5);
            g.circle(f.x, f.y - 2, 2.5);
            g.circle(f.x, f.y + 2, 2.5);
            g.fill();
            g.fillColor = hexColor(f.center);
            g.circle(f.x, f.y, 1.6);
            g.fill();
        }
    }

    /** 辅助绘制黄鼠狼地面行进路线 */
    private strokePaths(g: Graphics): void {
        // 左路
        g.moveTo(CONFIG.PATH_LEFT[0].x, CONFIG.PATH_LEFT[0].y);
        for (let i = 1; i < CONFIG.PATH_LEFT.length; i++) {
            g.lineTo(CONFIG.PATH_LEFT[i].x, CONFIG.PATH_LEFT[i].y);
        }
        g.stroke();

        // 右路
        g.moveTo(CONFIG.PATH_RIGHT[0].x, CONFIG.PATH_RIGHT[0].y);
        for (let i = 1; i < CONFIG.PATH_RIGHT.length; i++) {
            g.lineTo(CONFIG.PATH_RIGHT[i].x, CONFIG.PATH_RIGHT[i].y);
        }
        g.stroke();
    }

    /** 每帧动态渲染世界实体与动画 */
    public render(sim: Sim): void {
        const g = this.mainGfx;
        const fx = this.fxGfx;
        g.clear();
        fx.clear();

        // 1. 绘制自由部署在农场地面上的自动化防御装备（带高亮射程环）
        for (const tower of sim.towers) {
            const isSelected = tower.id === this.selectedTowerId;
            drawTower(g, tower, isSelected);
        }

        // 2. 绘制鸡舍
        drawCoop(g, CONFIG.COOP_POS.x, CONFIG.COOP_POS.y, sim.coopHp, sim.coopMaxHp);

        // 3. 绘制库存未入孵的散落鸡蛋
        const unincubatedEggs = sim.eggs.filter((e) => !e.incubating);
        for (let i = 0; i < Math.min(15, unincubatedEggs.length); i++) {
            const eggX = -70 + (i % 5) * 16;
            const eggY = -25 - Math.floor(i / 5) * 14;
            drawEgg(g, eggX, eggY, 0.9);
        }

        // 4. 绘制大鸡与小鸡
        for (const c of sim.chickens) {
            const isPecking = c.peckTimer > 0;
            drawChicken(g, c.x, c.y, c.type === 'adult' ? 1.0 : 0.7, c.type === 'adult', isPecking, c.facingLeft);

            // 如果大鸡即将下蛋，头顶显示下蛋倒计时环
            if (c.type === 'adult') {
                const interval = sim.currentIncubator.eggInterval / sim.feedBonus;
                const pct = c.eggTimer / interval;
                if (pct > 0.75) {
                    g.strokeColor = hexColor('#f59e0b', 0.8);
                    g.lineWidth = 2;
                    g.arc(c.x, c.y + 32, 7, 0, pct * TAU, false);
                    g.stroke();
                }
            }
        }

        // 5. 绘制敌人（黄鼠狼与老鹰）
        for (const e of sim.enemies) {
            if (e.dead) continue;
            const isBoss = e.kind === 'weasel_boss' || e.kind === 'eagle_boss';

            if (!e.isAir) {
                // 黄鼠狼 (地面行走害兽)
                drawWeasel(g, e.x, e.y, isBoss ? 1.4 : 1.0, e.angle, isBoss, e.stunTimer > 0);
            } else {
                // 老鹰 (空中猛禽俯冲振翅)
                drawEagle(g, e.x, e.y, isBoss ? 1.5 : 1.0, e.angle, e.wingTimer, isBoss);
            }

            // 敌人血条
            const barW = isBoss ? 42 : 26;
            const barH = 4;
            const barY = e.y + (e.isAir ? 26 : 22);
            g.fillColor = rgba('#000000', 0.65);
            roundRect(g, e.x - barW / 2 - 1, barY - 1, barW + 2, barH + 2, 2);
            g.fill();

            const hpPct = Math.max(0, e.hp / e.maxHp);
            g.fillColor = hexColor(hpPct > 0.4 ? '#ef4444' : '#b91c1c');
            roundRect(g, e.x - barW / 2, barY, barW * hpPct, barH, 2);
            g.fill();
        }

        // 6. 绘制激光射线 & 特斯拉电弧 (遍历所有部署在地面上的防御塔)
        for (const tower of sim.towers) {
            if (tower.targetEnemyId) {
                const target = sim.enemies.find((e) => e.id === tower.targetEnemyId);
                if (target && !target.dead) {
                    if (tower.type === 'laser') {
                        // 聚能激光红色灼热光束
                        fx.strokeColor = rgba('#f43f5e', 0.85);
                        fx.lineWidth = 4;
                        fx.moveTo(tower.x, tower.y);
                        fx.lineTo(target.x, target.y);
                        fx.stroke();

                        fx.strokeColor = hexColor('#ffffff');
                        fx.lineWidth = 1.5;
                        fx.moveTo(tower.x, tower.y);
                        fx.lineTo(target.x, target.y);
                        fx.stroke();
                    } else if (tower.type === 'tesla' && tower.cooldownTimer > tower.fireRate - 0.2) {
                        // 特斯拉放电瞬间折线电弧
                        fx.strokeColor = hexColor('#c084fc');
                        fx.lineWidth = 2.5;
                        fx.moveTo(tower.x, tower.y);
                        const midX = (tower.x + target.x) / 2 + (Math.random() - 0.5) * 30;
                        const midY = (tower.y + target.y) / 2 + (Math.random() - 0.5) * 30;
                        fx.lineTo(midX, midY);
                        fx.lineTo(target.x, target.y);
                        fx.stroke();
                    }
                }
            }
        }

        // 7. 绘制子弹弹道（爆米花、重铅弹）
        for (const b of sim.bullets) {
            if (b.type === 'popcorn') {
                // 金黄饱满爆米花弹
                fx.fillColor = hexColor('#fde047');
                fx.circle(b.x, b.y, 4.5);
                fx.fill();
                fx.strokeColor = hexColor('#ca8a04');
                fx.lineWidth = 1;
                fx.circle(b.x, b.y, 4.5);
                fx.stroke();
            } else if (b.type === 'stone') {
                // 防空重铅弹
                fx.fillColor = hexColor('#475569');
                fx.circle(b.x, b.y, 6);
                fx.fill();
                fx.strokeColor = hexColor('#94a3b8');
                fx.lineWidth = 1;
                fx.circle(b.x, b.y, 6);
                fx.stroke();
            }
        }

        // 8. 绘制爆炸与击中火花粒子
        for (const p of sim.particles) {
            fx.fillColor = rgba(p.color, clamp(p.life / p.maxLife, 0, 1));
            fx.circle(p.x, p.y, p.r);
            fx.fill();
        }

        // 9. 更新浮字 Label (使用对象池复用，无GC顿挫)
        this.renderFloatTexts(sim);
    }

    /** 浮空文字平滑更新（带Label复用池，防止重复创建与文字堆叠闪烁） */
    private renderFloatTexts(sim: Sim): void {
        const texts = sim.floatingTexts.slice(-16);
        while (this.floatLabels.length < texts.length) {
            const lbl = uiLabel(this.textContainer, '', 16, '#ffffff', true);
            this.floatLabels.push(lbl);
        }

        for (let i = 0; i < this.floatLabels.length; i++) {
            const lbl = this.floatLabels[i];
            if (i < texts.length) {
                const ft = texts[i];
                lbl.node.active = true;
                lbl.string = ft.text;
                lbl.fontSize = ft.size;
                lbl.lineHeight = ft.size + 4;
                lbl.node.setPosition(ft.x, ft.y);
                const alpha = clamp(ft.life / ft.maxLife, 0, 1);
                lbl.color = rgba(ft.color, alpha);
            } else {
                lbl.node.active = false;
            }
        }
    }
}
'''

with open("assets/scripts/WorldView.ts", "w", encoding="utf-8") as f:
    f.write(worldview_code)
print("WorldView.ts written successfully!")
