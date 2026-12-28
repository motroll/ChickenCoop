import { Label, Node, Sprite } from 'cc';
import { PrefabUI, uiChild, uiClick, uiPart } from './PrefabUI';
import { CONTRACTS, dailyContracts, STREAK, claimDaily, refreshDaily, rewardText, canMakeup, rewardDay, dailyNeedsAttention } from './Daily';
import { countdown, isOpenDay, opensIn } from './Cockfight';
import type { FarmSave } from './FarmSave';
import { dayInPass, OPEN_DAY } from './HarvestPass';
import type { Sim } from './Sim';
import { onReveal } from './UIKit';
import { dayKey } from './Village';
import type { VillageClient } from './VillageClient';

function bindTile(section: Node, i: number) {
    const tile = uiChild(section, `DailyTile${i}`);
    const dot = uiChild(tile, 'ReadyDot');
    onReveal(dot, .62, .02 * i);
    return { dot, ring: uiChild(tile, 'Today'), stamp: uiChild(tile, 'ClaimedStamp') };
}

function bindRow(section: Node, i: number, claim: () => void) {
    const row = uiChild(section, `DailyRow${i}`);
    const action = uiClick(row, `DailyClaim${i}`, claim);
    onReveal(uiChild(action, 'ReadyDot'), .72, .03 * i);
    const icon = uiPart(row, 'Icon', Sprite);
    // Preserve the authored icon before the first rotation changes the visible slots.
    return {
        icon, original: icon.spriteFrame, action, claimed: uiChild(row, 'Claimed'),
        title: uiPart(row, 'Name', Label), note: uiPart(row, 'Note', Label),
        reward: uiPart(row, 'Reward', Label), counter: uiPart(row, 'Counter', Label),
        bar: uiPart(row, 'Track/Progress', Sprite),
    };
}

export class DailyView {
    private overlay: Node;
    private clock: Label;
    private notice: Node;
    private message: Label;
    private noticeUntil = 0;
    private login: Node;
    private makeup: Node;
    private signed: Node;
    private tiles: ReturnType<typeof bindTile>[];
    private rows: ReturnType<typeof bindRow>[];
    private brief: Label[];
    private tracks: Node;
    private festival: Node;
    private progress: Label;
    private festivalClaim: Node;
    private festivalCaption: Label;
    private pending = false;
    private displayedDay = -1;
    private second = -1;

    public get open() { return this.overlay.active; }

    constructor(parent: Node, private sim: Sim, private save: FarmSave,
        private blocked: () => boolean, private village: VillageClient) {
        this.overlay = PrefabUI.mount(parent, 'Daily');
        this.overlay.name = 'DailyOverlay';
        this.overlay.active = false;
        const board = uiChild(this.overlay, 'Board');
        this.clock = uiPart(board, 'Countdown', Label);
        this.notice = uiChild(board, 'Notice');
        this.message = uiPart(this.notice, 'Message', Label);
        uiClick(board, 'DailyClose', () => {
            this.overlay.active = false;
            this.save.flush();
        });
        const checkin = uiChild(board, 'CheckinSection');
        this.tiles = STREAK.map((_, i) => bindTile(checkin, i));
        this.login = uiClick(checkin, 'DailyLogin', () => this.claim('login'));
        this.signed = uiChild(checkin, 'Signed');
        this.makeup = uiChild(checkin, 'MakeupActions');
        uiClick(this.makeup, 'Login', () => this.claim('login'));
        uiClick(this.makeup, 'Makeup', () => this.claim('makeup'));
        const tasks = uiChild(board, 'TaskSection');
        this.rows = CONTRACTS.map((_, i) => bindRow(tasks, i, () => this.claim(i)));
        const summary = uiChild(board, 'SummarySection');
        this.brief = [0, 1, 2].map(i => uiPart(summary, `Brief${i}/Value`, Label));
        this.tracks = uiChild(summary, 'Brief2');
        this.festival = uiChild(summary, 'Festival');
        this.progress = uiPart(this.festival, 'Progress', Label);
        this.festivalClaim = uiClick(this.festival, 'FestivalClaim', () => {
            if (dayKey(Date.now()) !== this.displayedDay) { this.openPanel(); return; }
            this.showNotice(this.village.claimFestival());
            this.paint(Date.now());
        });
        this.festivalCaption = uiPart(this.festivalClaim, 'Label', Label);
    }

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
                else this.paint(now);
            }
        }
        if (this.pending && !this.open && !this.blocked()) this.openPanel();
    }

    public openPanel() {
        if (this.blocked()) return;
        const now = Date.now();
        refreshDaily(this.sim, now);
        this.pending = false;
        this.noticeUntil = 0;
        this.sim.daily.seen = 1;
        this.save.flush();
        this.paint(now);
        this.overlay.active = true;
    }

    private showNotice(message: string) {
        this.message.string = message;
        this.noticeUntil = Date.now() + 2500;
    }

    private claim(which: number | 'login' | 'makeup') {
        const message = claimDaily(this.sim, this.displayedDay, which, () => this.save.flush());
        const d = this.sim.daily;
        if (this.displayedDay !== d.day) this.openPanel();
        if (which === 'makeup' || (which === 'login' ? !d.login : d.got <= which)) this.showNotice(message);
        else this.noticeUntil = 0;
        this.paint(Date.now());
    }

    private paint(now: number) {
        const d = this.sim.daily;
        this.displayedDay = d.day;
        const left = Math.ceil(((dayKey(now) + 1) * 86400000 - 8 * 3600000 - now) / 1000);
        const time = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60];
        this.clock.string = `刷新倒计时 ${time.map(n => String(n).padStart(2, '0')).join(':')}`;
        this.notice.active = now < this.noticeUntil;
        this.clock.node.active = !this.notice.active;

        const today = (Math.max(1, rewardDay(d)) - 1) % STREAK.length;
        const attention = dailyNeedsAttention(d);
        this.tiles.forEach(({ ring, dot, stamp }, i) => {
            ring.active = dot.active = attention && i === today;
            stamp.active = i < today || (i === today && !attention);
        });
        // Older saves can have today's streak recorded but still be owed the card.
        this.makeup.active = canMakeup(d);
        this.login.active = !d.login && !this.makeup.active;
        this.signed.active = !!d.login;

        const contracts = dailyContracts(d);
        this.rows.forEach((row, i) => {
            const c = contracts[i], have = Math.min(c.need, d[c.key]);
            row.icon.spriteFrame = this.rows[CONTRACTS.indexOf(c)].original;
            row.title.string = c.name;
            row.note.string = c.note;
            row.reward.string = rewardText(c);
            row.bar.fillRange = have / c.need;
            row.counter.string = `${have} / ${c.need}`;
            row.action.active = d.got === i && have === c.need;
            row.claimed.active = d.got > i;
        });

        const passDay = dayInPass(Math.max(OPEN_DAY, d.day)) + 1;
        this.brief[0].string = isOpenDay(now) ? (d.cock ? `今日已战 ${d.cock} 场` : '今日开锣')
            : countdown(Math.max(60000, opensIn(now)));
        this.brief[1].string = `第 ${passDay} / 28 天`;
        this.festival.active = passDay === 7;
        this.tracks.active = !this.festival.active;
        if (this.festival.active) {
            const f = this.village.festivalProgress();
            this.progress.string = `个人 ${Math.min(f.goal, f.mine)} / ${f.goal} · 全村 ${Math.min(f.goal, f.total)} / ${f.goal}`;
            this.festivalClaim.active = !f.paid;
            this.festivalCaption.string = f.total >= f.goal ? '领取 +12 米' : '查看进度';
        } else {
            this.brief[2].string = this.village.outdated
                ? (this.village.online ? '待同步' : '0 条') : `${this.village.mine.tracks?.length || 0} 条`;
        }
    }
}
