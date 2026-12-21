import { farmIcon } from './FarmIcons';
import { BlockInputEvents, Graphics, Label, Node } from 'cc';
import { board, paintSign } from './FarmBoard';
import { CONTRACTS, STREAK, claimDaily, refreshDaily, rewardText, streakPrize, focusTask, tomorrowPrizeText, canMakeup, rewardDay } from './Daily';
import { countdown, isOpenDay, opensIn } from './Cockfight';
import { FarmSave } from './FarmSave';
import { dayInPass, OPEN_DAY } from './HarvestPass';
import { GuardArt } from './GuardArt';
import { medallion, meter } from './MarketArt';
import { Sim } from './Sim';
import { onReveal, gameButton, gameLabel, uiNode, UIButton, UI, TypeSize, panelStyle } from './UIKit';
import { hexColor, rgba } from './Utils';
import type { VillageClient } from './VillageClient';

const { color: C, font: F, grid } = UI;
export class DailyView {
    private overlay: Node;
    private streak: Label;
    private login: UIButton;
    private makeup: UIButton;
    private receipt: Label;
    private focus: Label;
    private tiles: { ring: Node; day: Label }[] = [];
    private rows: { bar: Graphics; counter: Label; action: UIButton; state: Label }[] = [];
    private brief: Label[] = [];
    private briefHead: Label[] = [];
    private pending = false;
    private displayedDay = -1;
    private second = -1;
    private festivalClaim: UIButton;

    public get open() { return this.overlay.active; }

    constructor(parent: Node, private sim: Sim, private save: FarmSave, art: GuardArt,
        private blocked: () => boolean, private village: VillageClient) {
        this.overlay = uiNode('DailyOverlay', parent, 1280, 720);
        this.overlay.addComponent(BlockInputEvents);
        const shade = this.overlay.addComponent(Graphics);
        shade.fillColor = rgba(C.base, panelStyle().scrimAlpha); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = board(this.overlay, art, 'DailyBoard', 'oak', 0, 0, 1136, 672);
        const text = (parent: Node, value: string, x: number, y: number, size: TypeSize, color: string, bold = true) => {
            const label = gameLabel(parent, value, size, color, bold);
            label.node.setPosition(x, y);
            return label;
        };
        text(panel, '今日农场', -376, 272, F.title, C.text);
        this.streak = text(panel, '', 0, 272, F.body, C.sub);
        gameButton(panel, 'DailyClose', 168, '回农场', 'secondary', () => this.close(), paintSign)
            .node.setPosition(400, 272);

        const lines = uiNode('Ruling', panel).addComponent(Graphics);
        lines.strokeColor = rgba(C.rim, .8); lines.lineWidth = 3;
        lines.moveTo(-408, 168); lines.lineTo(408, 168); lines.stroke();
        STREAK.forEach((prize, i) => {
            const n = uiNode('DailyTile' + i, panel);
            n.setPosition((i - 3) * 17 * grid, 168);
            const ring = uiNode('Today', n);
            const g = ring.addComponent(Graphics);
            g.fillColor = hexColor(C.gold); g.circle(0, 0, 30); g.fill();
            medallion(n, 0, 0, 26, C.ink);
            art.show(art.sprite(n, 'Prize', 44), prize.icon);
            const day = text(n, '', 0, 40, F.note, C.gold);
            text(n, prize.note, 0, -40, F.note, C.text);
            onReveal(n, .8, .035 * i);
            this.tiles.push({ ring, day });
        });
        this.login = gameButton(panel, 'DailyLogin', 720, '', 'primary', () => this.claim('login'), paintSign);
        this.login.node.setPosition(-110, 80);
        this.makeup = gameButton(panel, 'DailyMakeup', 240, '补签 · 消耗 1 村庄印章', 'secondary', () => this.claim('makeup'), paintSign);
        this.makeup.node.setPosition(360, 80);
        this.makeup.node.active = false;
        this.receipt = text(panel, '', 0, 80, F.body, C.gold);
        this.focus = text(panel, '', -320, 32, F.body, C.gold);
        text(panel, '同时累计，按序领取', 368, 32, F.note, C.sub, false);

        CONTRACTS.forEach((c, i) => {
            const y = -16 - i * 56;
            lines.strokeColor = rgba(C.sub, .25); lines.lineWidth = 1;
            lines.moveTo(-480, y + 28); lines.lineTo(480, y + 28); lines.stroke();
            const row = uiNode('DailyRow' + i, panel, 960, 56);
            row.setPosition(0, y);
            if(c.key==='eggs') farmIcon(row,'egg',-448,0);
            else {
                const icon = art.sprite(row, 'Task', 48);
                icon.node.setPosition(-448, 0);
                art.show(icon, c.key==='waves'?'yard/board_icon_fortify':'yard/board_icon_barn');
            }
            text(row, c.name, -320, 0, F.body, C.text);
            text(row, c.note, -152, 0, F.note, C.sub, false);
            const bar = uiNode('Progress', row).addComponent(Graphics);
            bar.node.setPosition(0, 0);
            const counter = text(row, '', 96, 0, F.note, C.text);
            if(c.gold) farmIcon(row,'coin',184,0);
            text(row, c.gold ? `×${c.gold}` : rewardText(c), c.gold?232:216, 0, F.note, C.gold);
            const action = gameButton(row, 'DailyClaim' + i, 144, '领取', 'primary', () => this.claim(i), paintSign);
            action.node.setPosition(392, 0);
            const state = text(row, '', 392, 0, F.note, C.sub);
            this.rows.push({ bar, counter, action, state });
        });
        ['斗鸡擂台', '丰收赛季', '待反击脚印', '明日连签'].forEach((name, i) => {
            const x = (i - 1.5) * 240;
            const head = text(panel, name, x, -184, F.note, C.ink);
            this.briefHead.push(head);
            this.brief.push(text(panel, '', x, -216, F.note, C.ink));
        });
        this.festivalClaim = gameButton(panel, 'FestivalClaim', 176, '领取丰收节', 'primary', () => this.claimFestival(), paintSign);
        this.festivalClaim.node.setPosition(120, -248);
        this.festivalClaim.node.active = false;
        text(panel, '每天北京时间零点更新   ·   断签可补签一次', 0, 236, F.note, C.sub, false);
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

    private claimFestival() {
        this.focus.string = this.village.claimFestival();
        this.paint();
    }

    private claim(which: number | 'login' | 'makeup') {
        const message = claimDaily(this.sim, this.displayedDay, which, () => this.save.flush());
        if (this.displayedDay !== this.sim.daily.day) this.openPanel();
        else this.paint();
        if (which !== 'login' || !this.sim.daily.login) this.focus.string = message;
    }

    private paint() {
        const d = this.sim.daily;
        this.displayedDay = d.day;
        const today = (rewardDay(d) - 1) % STREAK.length;
        this.streak.string = d.login ? `连续 ${d.streak} 天   ·   累计 ${d.total} 天` : d.streak === 0
            ? '尚未签到 · 今天可领 ' + streakPrize(rewardDay(d)).note
            : `连续 ${d.streak} 天 · 今天可领 ${streakPrize(rewardDay(d)).note}`;
        this.tiles.forEach(({ ring, day }, i) => {
            ring.active = today === i;
            day.string = i === today ? '今天' : `第 ${i + 1} 天`;
            day.color = hexColor(today === i ? C.gold : C.sub);
        });
        const prize = streakPrize(rewardDay(d));
        this.login.node.active = !d.login;
        this.login.updateText(`领取今日登录礼   ·   ${prize.note}`);
        this.makeup.node.active = !d.login && canMakeup(d);

        this.receipt.node.active = !!d.login;
        this.receipt.string = `今日已领   ·   ${prize.note}已放入卡册`;
        const passDay = dayInPass(Math.max(OPEN_DAY, d.day)) + 1;
        const festival = this.village.festivalProgress();
        this.focus.string = !d.login ? '领完再守 5 波' : `今天先做 · ${focusTask(d, passDay, festival)}`;
        this.rows.forEach(({ bar, counter, action, state }, i) => {
            const c = CONTRACTS[i], have = Math.min(c.need, d[c.key]);
            meter(bar, have / c.need, 112, have === c.need ? C.success : C.gold);
            counter.string = `${have} / ${c.need}`;
            action.node.active = d.got === i && have === c.need;
            state.node.active = !action.node.active;
            state.string = i < d.got ? '已完成' : i === d.got && have === c.need ? '可领' : '进行中';
        });
        this.updateBrief(Date.now());
    }

    private updateBrief(now: number) {
        const d = this.sim.daily;
        const passDay = dayInPass(Math.max(OPEN_DAY, d.day)) + 1;
        this.brief[0].string = isOpenDay(now) ? (d.cock ? `今日已战 ${d.cock} 场` : '今日开锣')
            : countdown(Math.max(60000, opensIn(now)));
        this.brief[1].string = `第 ${passDay} / 28 天`;
        if (passDay === 7) {
            const festival = this.village.festivalProgress();
            this.briefHead[2].string = '村庄丰收节';
            this.brief[2].string = '个人 ' + Math.min(festival.goal, festival.mine) + ' / ' + festival.goal + '  ·  全村 ' + Math.min(festival.goal, festival.total) + ' / ' + festival.goal;
            this.festivalClaim.node.active = true;
            this.festivalClaim.updateText(festival.paid ? '已领取 +12 米' : festival.total >= festival.goal ? '领取 +12 米' : '查看进度');
            this.festivalClaim.updateBg(festival.paid ? '#645342' : festival.total >= festival.goal ? C.gold : '#645342');
        } else {
            this.festivalClaim.node.active = false;
            this.briefHead[2].string = '待反击脚印';
            this.brief[2].string = this.village.outdated
                ? (this.village.online ? '待同步' : '0 条') : `${this.village.mine.tracks?.length || 0} 条`;
        }
        this.brief[3].string = tomorrowPrizeText(d);
    }
}
