import { BlockInputEvents, Graphics, Label, Node } from 'cc';
import { board, paintSign } from './FarmBoard';
import { CONTRACTS, STREAK, claimDaily, refreshDaily, rewardText, streakPrize } from './Daily';
import { countdown, isOpenDay, opensIn } from './Cockfight';
import { FarmSave } from './FarmSave';
import { dayInPass, OPEN_DAY } from './HarvestPass';
import { GuardArt } from './GuardArt';
import { medallion, meter } from './MarketArt';
import { Sim } from './Sim';
import { onReveal, uiButton, uiLabel, uiNode, UIButton } from './UIKit';
import { hexColor, rgba } from './Utils';
import type { VillageClient } from './VillageClient';

export class DailyView {
    private overlay: Node;
    private streak: Label;
    private login: UIButton;
    private receipt: Label;
    private focus: Label;
    private tiles: { ring: Node; day: Label }[] = [];
    private rows: { bar: Graphics; counter: Label; action: UIButton; state: Label }[] = [];
    private brief: Label[] = [];
    private pending = false;
    private displayedDay = -1;
    private second = -1;

    public get open() { return this.overlay.active; }

    constructor(parent: Node, private sim: Sim, private save: FarmSave, art: GuardArt,
        private blocked: () => boolean, private village: VillageClient) {
        this.overlay = uiNode('DailyOverlay', parent, 1280, 720);
        this.overlay.addComponent(BlockInputEvents);
        const shade = this.overlay.addComponent(Graphics);
        shade.fillColor = rgba('#091e23', .68); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = board(this.overlay, art, 'DailyBoard', 'oak', 0, 0, 936, 640);
        const text = (parent: Node, value: string, x: number, y: number, size: number, color: string, bold = true) => {
            const label = uiLabel(parent, value, size, color, bold);
            label.node.setPosition(x, y);
            return label;
        };
        text(panel, '今日农场', -324, 255, 27, '#ffe3a0');
        this.streak = text(panel, '', 0, 254, 18, '#fff1bd');
        uiButton(panel, 'DailyClose', 148, 44, '回农场', '#276952', () => this.close(), paintSign)
            .node.setPosition(323, 254);

        const lines = uiNode('Ruling', panel).addComponent(Graphics);
        lines.strokeColor = rgba('#efc878', .65); lines.lineWidth = 3;
        lines.moveTo(-336, 161); lines.lineTo(336, 161); lines.stroke();
        STREAK.forEach((prize, i) => {
            const n = uiNode('DailyTile' + i, panel);
            n.setPosition((i - 3) * 112, 161);
            const ring = uiNode('Today', n);
            const g = ring.addComponent(Graphics);
            g.fillColor = hexColor('#ffce56'); g.circle(0, 0, 30); g.fill();
            medallion(n, 0, 0, 26, '#6c3d27');
            art.show(art.sprite(n, 'Prize', 44), prize.icon);
            const day = text(n, '', 0, 39, 14, '#ffe799');
            text(n, prize.note, 0, -39, 15, '#ffefc5');
            onReveal(n, .8, .035 * i);
            this.tiles.push({ ring, day });
        });
        this.login = uiButton(panel, 'DailyLogin', 758, 44, '', '#b15523', () => this.claim('login'), paintSign);
        this.login.node.setPosition(0, 83);
        this.login.label.fontSize = 17;
        this.receipt = text(panel, '', 0, 83, 18, '#ffe599');
        this.focus = text(panel, '', -274, 39, 17, '#ffda80');
        text(panel, '进度可同时累计，奖励依次领取', 227, 39, 14, '#cfddba', false);
        const icons = ['board_icon_fortify', 'board_icon_hatch', 'board_icon_barn'];
        CONTRACTS.forEach((c, i) => {
            const y = -i * 52;
            lines.strokeColor = rgba('#ffdf9f', .25); lines.lineWidth = 1;
            lines.moveTo(-389, y + 25); lines.lineTo(389, y + 25); lines.stroke();
            const row = uiNode('DailyRow' + i, panel, 780, 50);
            row.setPosition(0, y);
            const icon = art.sprite(row, 'Task', 41);
            icon.node.setPosition(-362, 0);
            art.show(icon, 'yard/' + icons[i]);
            text(row, c.name, -267, 9, 17, '#ffefca');
            text(row, c.note, -267, -10, 14, '#ccdbb9', false);
            const bar = uiNode('Progress', row).addComponent(Graphics);
            bar.node.setPosition(-100, 0);
            const counter = text(row, '', 14, 0, 16, '#ffeec2');
            text(row, rewardText(c), 151, 0, 16, '#ffd378');
            const action = uiButton(row, 'DailyClaim' + i, 132, 41, '领取', '#aa5023', () => this.claim(i), paintSign);
            action.node.setPosition(316, 0);
            const state = text(row, '', 316, 0, 16, '#cee0bc');
            this.rows.push({ bar, counter, action, state });
        });
        ['斗鸡擂台', '丰收赛季', '待反击脚印', '明日连签'].forEach((name, i) => {
            const x = (i - 1.5) * 195;
            text(panel, name, x, -174, 15, '#8e4a22');
            this.brief.push(text(panel, '', x, -200, 16, '#502b1a'));
        });
        text(panel, '北京时间零点刷新   ·   断签从第 1 天重新开始', 0, -238, 14, '#774521', false);
        this.overlay.active = false;
    }

    // 只在登录或回到前台时请求自动弹窗；优先让玩家完成战报、选卡或重建。
    public openIfNew() {
        refreshDaily(this.sim);
        this.pending = !this.sim.daily.seen;
        this.update();
    }

    public update() {
        const now = Date.now(), second = Math.floor(now / 1000);
        if (this.second !== second) {
            this.second = second;
            refreshDaily(this.sim, now);
            if (this.open) {
                if (this.displayedDay !== this.sim.daily.day) this.openPanel();
                else this.updateBrief(now);
            }
        }
        if (this.pending && !this.open && !this.blocked()) this.openPanel();
    }

    public openPanel() {
        if (this.blocked()) return;
        refreshDaily(this.sim);
        this.pending = false;
        this.sim.daily.seen = 1;
        this.overlay.active = true;
        this.save.flush();
        this.paint();
    }

    private close() {
        this.overlay.active = false;
        this.save.flush();
    }

    private claim(which: number | 'login') {
        const message = claimDaily(this.sim, this.displayedDay, which, () => this.save.flush());
        if (this.displayedDay !== this.sim.daily.day) this.openPanel();
        else this.paint();
        if (which !== 'login' || !this.sim.daily.login) this.focus.string = message;
    }

    private paint() {
        const d = this.sim.daily;
        this.displayedDay = d.day;
        const today = (d.streak - 1) % STREAK.length;
        this.streak.string = `连续 ${d.streak} 天   ·   累计 ${d.total} 天`;
        this.tiles.forEach(({ ring, day }, i) => {
            ring.active = today === i;
            day.string = i === today ? '今天' : `第 ${i + 1} 天`;
            day.color = hexColor(today === i ? '#ffda65' : '#c9dbbf');
        });
        const prize = streakPrize(d.streak);
        this.login.node.active = !d.login;
        this.login.updateText(`领取今日登录礼   ·   ${prize.note}`);
        this.receipt.node.active = !!d.login;
        this.receipt.string = `今日已领   ·   ${prize.note}已放入卡册`;
        this.focus.string = d.got === CONTRACTS.length ? '今日契约已全部完成' : `今日契约   ·   已领 ${d.got} / ${CONTRACTS.length}`;
        this.rows.forEach(({ bar, counter, action, state }, i) => {
            const c = CONTRACTS[i], have = Math.min(c.need, d[c.key]);
            meter(bar, have / c.need, 142, have === c.need ? '#8bdb8e' : '#f6bb58');
            counter.string = `${have} / ${c.need}`;
            action.node.active = d.got === i && have === c.need;
            state.node.active = !action.node.active;
            state.string = i < d.got ? '已领取' : have === c.need ? '先领前一项' : '进行中';
        });
        this.updateBrief(Date.now());
    }

    private updateBrief(now: number) {
        const d = this.sim.daily;
        this.brief[0].string = isOpenDay(now) ? (d.cock ? `今日已战 ${d.cock} 场` : '今日开锣')
            : countdown(Math.max(60000, opensIn(now)));
        this.brief[1].string = `第 ${dayInPass(Math.max(OPEN_DAY, d.day)) + 1} / 28 天`;
        this.brief[2].string = this.village.outdated
            ? (this.village.online ? '待同步' : '0 条') : `${this.village.mine.tracks?.length || 0} 条`;
        this.brief[3].string = streakPrize(d.streak + 1).note;
    }
}
