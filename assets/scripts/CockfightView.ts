import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { GuardArt } from './GuardArt';
import { meter } from './MarketArt';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { uiButton, uiLabel, uiNode, UIButton } from './UIKit';
import { rgba } from './Utils';
import {
    COCK_PLAYS, CockBook, Duel, Fighter, TACTICS, TACTIC_NOTE, cheer, countdown, createDuel, exchange,
    fighter, isOpenDay, loadBook, might, opensIn, rival, rewardGold, rollBook, saveBook, statsOf,
} from './Cockfight';
import {
    CockKit, GRADES, MATS, RECIPES, SKILLS, SLOTS, canCraft, craft, equip, kitBonus, kitPayout,
    learn, loadKit, saveKit, settleWeek, unequip,
} from './CockKit';

/**
 * 斗鸡擂台面板：左边是准备期（合成改装 / 学技能 / 看折算），右边是当天开打。
 * 战斗每 0.62 秒推一回合，玩家可以随时换战术、按叫阵。
 */
export class CockfightView {
    private overlay: Node;
    private state: Label;
    private mats: Label;
    private slots: UIButton[] = [];
    private skills: UIButton[] = [];
    private payout: Label;
    private mineName: Label;
    private foeName: Label;
    private mineArt: Sprite;
    private foeArt: Sprite;
    private mineBar: Graphics;
    private foeBar: Graphics;
    private log: Label[] = [];
    private tactics: UIButton[] = [];
    private start: UIButton;
    private shout: UIButton;
    private turn: Label;
    private kit: CockKit;
    private book: CockBook;
    private phase: 'prep' | 'fight' | 'done' = 'prep';
    private pick = 0;
    private duel: Duel | null = null;
    private foe: Fighter | null = null;
    private tick = 0;
    private craftBtns: UIButton[] = [];
    public get open() { return this.overlay.active; }

    constructor(parent: Node, dialogs: Node, private sim: Sim, private save: FarmSave,
        private art: GuardArt, private blocked: () => boolean) {
        this.kit = loadKit();
        this.book = loadBook();
        this.overlay = uiNode('CockOverlay', dialogs, 1280, 720);
        this.overlay.addComponent(BlockInputEvents);
        const shade = this.overlay.addComponent(Graphics);
        shade.fillColor = rgba('#091e23', .68); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = board(this.overlay, art, 'CockBoard', 'oak', 0, 0, 1000, 640);
        uiLabel(panel, '斗鸡擂台', 25, '#ffdf8c', true).node.setPosition(-370, 282);
        this.state = uiLabel(panel, '', 16, '#ffeec0', true); this.state.node.setPosition(150, 282);

        // 左：准备区
        this.mats = uiLabel(panel, '', 15, '#5a2f18', true); this.mats.node.setPosition(-262, 232);
        RECIPES.forEach((r, i) => {
            const b = uiButton(panel, 'CockCraft_' + i, 142, 38, GRADES[i] + ' · ' + r.text, '#31675a',
                () => this.craftAt(i), paintSign);
            b.node.setPosition(-396 + i * 150, 186); b.label.fontSize = 12;
            this.craftBtns.push(b);
        });
        SLOTS.forEach((name, i) => {
            const b = uiButton(panel, 'CockSlot_' + i, 452, 34, '', '#3d5c52', () => this.dropSlot(i), paintSign);
            b.node.setPosition(-262, 134 - i * 42); b.label.fontSize = 13;
            this.slots.push(b);
        });
        uiLabel(panel, '技能（每项消耗 1 金羽，最多 2 个）', 13, '#6b3b1f', true).node.setPosition(-262, -52);
        SKILLS.forEach((s, i) => {
            const b = uiButton(panel, 'CockSkill_' + i, 216, 34, `${s.name} · ${s.note}`, '#3d5c52',
                () => this.learnAt(i), paintSign);
            b.node.setPosition(-372 + (i % 2) * 224, -84 - Math.floor(i / 2) * 40);
            b.label.fontSize = 11;
            this.skills.push(b);
        });
        this.payout = uiLabel(panel, '', 13, '#6b3b1f'); this.payout.node.setPosition(-262, -186);

        // 右：对战区
        this.mineName = uiLabel(panel, '', 16, '#ffe9b0', true); this.mineName.node.setPosition(120, 240);
        this.foeName = uiLabel(panel, '', 16, '#ffe9b0', true); this.foeName.node.setPosition(360, 240);
        this.mineArt = art.sprite(panel, 'CockMine', 92); this.mineArt.node.setPosition(120, 180);
        this.foeArt = art.sprite(panel, 'CockFoe', 92); this.foeArt.node.setPosition(360, 180);
        this.mineBar = uiNode('CockMineHp', panel).addComponent(Graphics);
        this.mineBar.node.setPosition(120, 126);
        this.foeBar = uiNode('CockFoeHp', panel).addComponent(Graphics);
        this.foeBar.node.setPosition(360, 126);
        for (let i = 0; i < 3; i++) {
            const l = uiLabel(panel, '', 14, '#ffe7b4', true);
            l.node.setPosition(240, 78 - i * 24);
            this.log.push(l);
        }
        TACTICS.forEach((name, i) => {
            const b = uiButton(panel, 'CockTactic_' + i, 120, 36, name, '#3d5c52', () => this.setTactic(i), paintSign);
            b.node.setPosition(120 + i * 120, -20); b.label.fontSize = 13;
            this.tactics.push(b);
        });
        uiLabel(panel, TACTIC_NOTE.join('   /   '), 11, '#6b3b1f').node.setPosition(240, -48);
        this.start = uiButton(panel, 'CockStart', 268, 46, '开打', '#a55223', () => this.begin(), paintSign);
        this.start.node.setPosition(240, -92);
        this.shout = uiButton(panel, 'CockShout', 268, 38, '叫阵', '#8a4a1c', () => this.callOut(), paintSign);
        this.shout.node.setPosition(240, -140);
        this.turn = uiLabel(panel, '', 14, '#ffe9b0', true); this.turn.node.setPosition(240, -184);

        uiButton(panel, 'CockSwim', 120, 36, '换一只', '#3d5c52', () => this.swap(), paintSign)
            .node.setPosition(120, -232);
        uiButton(panel, 'CockClose', 206, 40, '回农场', '#276952', () => this.close(), paintSign)
            .node.setPosition(360, -232);
        this.overlay.active = false;
    }

    public openPanel(): void {
        if (this.blocked()) return;
        // 跨周期先结算上一轮的改装，再读这一轮的空档。
        const payout = settleWeek();
        if (payout > 0) {
            this.sim.gold += payout;
            this.sim.addFloatText(`斗鸡改装折算 +${payout}G`, -100, 118, '#ffe39a', 17);
            this.save.flush();
        }
        this.kit = loadKit();
        this.book = rollBook(this.book, Date.now());
        this.phase = 'prep';
        this.duel = null; this.foe = null; this.tick = 0;
        this.overlay.active = true;
        this.paint();
    }
    private close(): void {
        this.overlay.active = false;
        saveBook(this.book);
        saveKit(this.kit);
        Sfx.playButton();
    }
    private birds() {
        return this.sim.chickens.filter(c => c.type === 'adult').sort((a, b) => might(statsOf(b)) - might(statsOf(a)));
    }
    private current() {
        const list = this.birds();
        if (!list.length) return undefined;
        this.pick %= list.length;
        return list[this.pick];
    }
    private swap(): void {
        const list = this.birds();
        if (!list.length) return;
        this.pick = (this.pick + 1) % list.length;
        Sfx.playButton(); this.paint();
    }
    private craftAt(grade: number): void {
        if (this.blocked()) return;
        if (!canCraft(this.kit, grade)) { Sfx.playButton(); this.paint(); return; }
        const part = craft(this.kit, grade, Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3);
        if (part) {
            // 直接穿到对应槽，旧的留在包里等结算折算。
            equip(this.kit, part.id);
            saveKit(this.kit);
            Sfx.playGearDrop(part.grade);
            this.sim.addFloatText(`${GRADES[part.grade]}${SLOTS[part.slot]} 已上身`, -100, 88, '#ffd27a', 16);
        }
        this.paint();
    }
    private dropSlot(slot: number): void {
        unequip(this.kit, slot); saveKit(this.kit); Sfx.playButton(); this.paint();
    }
    private learnAt(skill: number): void {
        if (this.blocked()) return;
        if (learn(this.kit, skill)) { saveKit(this.kit); Sfx.playBuild(); }
        else Sfx.playButton();
        this.paint();
    }
    private setTactic(i: number): void {
        if (!this.duel || this.duel.over) return;
        this.duel.tactic = i as 0 | 1 | 2; Sfx.playButton(); this.paint();
    }
    private begin(): void {
        if (this.blocked() || this.phase === 'fight') return;
        if (!isOpenDay()) { this.sim.addFloatText('斗鸡只在开锣日进行', -100, 88, '#ff9a76', 16); this.paint(); return; }
        if (this.book.plays >= COCK_PLAYS) { this.paint(); return; }
        const bird = this.current();
        if (!bird) return;
        const stats = statsOf(bird, kitBonus(this.kit));
        this.duel = createDuel(fighter('我方', stats), rival(this.sim.farm.level, this.book.plays, this.book.streak), this.kit.skills);
        this.foe = this.duel.b;
        this.phase = 'fight';
        this.tick = 0;
        Sfx.playTriumph();
        this.paint();
    }
    private callOut(): void {
        if (this.phase !== 'fight' || !this.duel) return;
        if (cheer(this.duel)) { Sfx.playCombo(3); this.settleIfOver(); this.paint(); }
    }
    private settleIfOver(): void {
        if (!this.duel || !this.duel.over || this.phase !== 'fight') return;
        const win = this.duel.over === 1;
        this.book.plays++;
        this.book.last = win ? 1 : 2;
        if (win) {
            this.book.wins++;
            this.book.streak++;
            this.book.best = Math.max(this.book.best, this.book.streak);
        } else this.book.streak = 0;
        const gold = win ? rewardGold(this.book.wins) : 6;
        this.sim.gold += gold;
        const bird = this.current();
        if (bird && (bird.love || 0) < 100) bird.love = Math.min(100, (bird.love || 0) + 6);
        this.sim.addFloatText(`斗鸡${win ? '胜' : '负'} · +${gold}G`, -100, 118, win ? '#7ef0a1' : '#ff9a76', 17);
        saveBook(this.book);
        this.save.flush();
        Sfx.playSell();
        this.phase = 'done';
    }
    public update(dt: number): void {
        if (!this.open || this.phase !== 'fight' || !this.duel) return;
        if (this.duel.over) { this.settleIfOver(); this.paint(); return; }
        this.tick += dt;
        while (this.tick >= .62 && !this.duel.over) {
            this.tick -= .62;
            exchange(this.duel);
            Sfx.playWeaselHit();
        }
        this.settleIfOver();
        this.paint();
    }
    private paint(): void {
        const open = isOpenDay();
        const left = COCK_PLAYS - this.book.plays;
        this.state.string = open
            ? (left > 0 ? `开锣中 · 本轮还剩 ${left} 场` : `本轮 ${this.book.plays} 场已打完 · 下轮重开`)
            : `未开锣 · ${countdown(opensIn())}`;
        this.mats.string = MATS.map((m, i) => `${m} ${this.kit.mats[i]}`).join('   ·   ')
            + `      本轮 ${this.book.wins} 胜 ${this.book.plays - this.book.wins} 负 · 连胜 ${this.book.streak}`;
        RECIPES.forEach((r, i) => {
            const b = this.craftBtns[i];
            if (b) b.updateBg(canCraft(this.kit, i) ? '#31675a' : '#4a5b55');
        });
        SLOTS.forEach((name, i) => {
            const id = this.kit.slots[i];
            const part = id === null ? undefined : this.kit.parts.find(p => p.id === id);
            this.slots[i].updateText(part
                ? `${name} · ${GRADES[part.grade]}  已穿戴（点击卸下）`
                : `${name} · 空槽   合成后自动上身`);
            this.slots[i].updateBg(part ? '#277058' : '#43564f');
        });
        SKILLS.forEach((s, i) => {
            const on = this.kit.skills.includes(i);
            this.skills[i].updateBg(on ? '#277058' : '#43564f');
            this.skills[i].updateText(`${s.name} · ${on ? '已学' : s.note}`);
        });
        this.payout.string = `下轮结算：改装折算 ${kitPayout(this.kit)}G（返还 70%），装备与技能清空，材料下轮重攒`;
        const bird = this.current();
        const stats = bird ? statsOf(bird, kitBonus(this.kit)) : null;
        this.mineName.string = bird && stats ? `我方 · 战力 ${might(stats)}` : '我方 · 没有成年鸡';
        this.art.show(this.mineArt, bird ? 'yard/hen_' + bird.breed : 'yard/hen_common');
        if (this.duel) {
            this.foeName.string = `对手 · 战力 ${might(this.duel.b.stats)}`;
            this.art.show(this.foeArt, 'yard/hen_gold');
            meter(this.mineBar, this.duel.a.hp / this.duel.a.max, 200, '#5fd08a');
            meter(this.foeBar, this.duel.b.hp / this.duel.b.max, 200, '#e2705a');
            const lines = this.duel.lines.slice(-3).map(l => l.text);
            this.log.forEach((l, i) => { l.string = lines[i] || ''; });
        } else {
            this.foeName.string = bird && stats
                ? `对手 · 战力约 ${might(rival(this.sim.farm.level, this.book.plays, this.book.streak).stats)}`
                : '对手';
            this.art.show(this.foeArt, 'yard/hen_gold');
            meter(this.mineBar, 1, 200, '#5fd08a');
            meter(this.foeBar, 1, 200, '#e2705a');
            this.log.forEach(l => { l.string = ''; });
            this.log[0].string = bird ? '准备期：先攒材料合成装备，开锣日上阵' : '没有成年鸡，先去孵一只';
        }
        this.tactics.forEach((b, i) => b.updateBg(this.duel && this.duel.tactic === i ? '#b05220' : '#3d5c52'));
        const fighting = this.phase === 'fight' && !!this.duel && !this.duel.over;
        this.start.updateBg(open && left > 0 && !fighting ? '#a55223' : '#4a5b55');
        this.start.updateText(fighting ? '对战中' : this.phase === 'done' ? '再来一场' : '开打');
        this.shout.updateText(!this.duel ? '叫阵 · 开打后可用'
            : this.duel.cheers ? `叫阵 · 剩 ${this.duel.cheers} 次` : '叫阵 · 已用完');
        this.shout.updateBg(fighting && this.duel && this.duel.cheers > 0 ? '#8a4a1c' : '#4a5b55');
        this.turn.string = this.phase === 'fight' && this.duel
            ? `第 ${this.duel.round} 回合 · 对手打${TACTICS[this.duel.foeTactic]} · `
                + (this.duel.over ? (this.duel.over === 1 ? '我方胜' : '我方负') : '交手中')
            : this.phase === 'done' ? '本轮战绩已记录 · 下轮自动折算' : '';
    }
}

