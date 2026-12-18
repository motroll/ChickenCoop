import { HenOutfit } from './HenOutfit';
import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { ArenaView } from './ArenaView';
import { VillageClient } from './VillageClient';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { noteCock } from './Daily';
import { GuardArt } from './GuardArt';
import { meter } from './MarketArt';
import { tournament, myRank, Plot } from './Atlas';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { uiButton, uiLabel, uiNode, UIButton } from './UIKit';
import { rgba } from './Utils';
import {
    COCK_PLAYS, CockBook, Duel, Fighter, TACTICS, TACTIC_NOTE, cheer, countdown, createDuel, exchange,
    fighter, isOpenDay, loadBook, might, opensIn, challenger, cycleStart, rewardGold, reserveBout, settleBout, statsOf,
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
    private live?:ArenaView;
    private state: Label;
    private mats: Label;
    private slots: UIButton[] = [];
    private skills: UIButton[] = [];
    private payout: Label;
    private mineName: Label;
    private foeName: Label;
    private mineArt: Sprite;
    private outfit: HenOutfit;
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
    public openLeague?:()=>void;
    private opponent:Plot;
    private foe:Fighter;
    private sparring=false;
    private feedback='';
    private drill:UIButton;
    private tacticNote:Label;
    private preferred:0|1|2=0;
    private minute=-1;
    private motion=0;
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
        this.mats = uiLabel(panel, '', 15, '#ffe8ac', true); this.mats.node.setPosition(-242, 211);
        RECIPES.forEach((r, i) => {
            const b = uiButton(panel, 'CockCraft_' + i, 142, 38, GRADES[i] + ' · ' + r.text, '#31675a',
                () => this.craftAt(i), paintSign);
            b.node.setPosition(-388 + i * 145, 172); b.label.fontSize = 13;
            this.craftBtns.push(b);
        });
        SLOTS.forEach((name, i) => {
            const b = uiButton(panel, 'CockSlot_' + i, 422, 34, '', '#3d5c52', () => this.dropSlot(i), paintSign);
            b.node.setPosition(-243, 128 - i * 42); b.label.fontSize = 15;
            this.slots.push(b);
        });
        uiLabel(panel, '技能（每项消耗 1 金羽，最多 2 个）', 15, '#ffe9b0', true).node.setPosition(-243, -47);
        SKILLS.forEach((s, i) => {
            const b = uiButton(panel, 'CockSkill_' + i, 207, 34, `${s.name} · ${s.note}`, '#3d5c52',
                () => this.learnAt(i), paintSign);
            b.node.setPosition(-350 + (i % 2) * 214, -84 - Math.floor(i / 2) * 40);
            b.label.fontSize = 13;
            this.skills.push(b);
        });
        this.payout = uiLabel(panel, '', 13, '#6b3b1f'); this.payout.node.setPosition(-231, -186);

        // 右：对战区
        this.mineName = uiLabel(panel, '', 16, '#ffe9b0', true); this.mineName.node.setPosition(120, 240);
        this.foeName = uiLabel(panel, '', 16, '#ffe9b0', true); this.foeName.node.setPosition(360, 240);
        this.mineArt = art.sprite(panel, 'CockMine', 92); this.mineArt.node.setPosition(120, 180);
        this.outfit = new HenOutfit(this.mineArt, 92);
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
        this.tacticNote=uiLabel(panel,'',14,'#fff1bf',true);this.tacticNote.node.setPosition(240,-50);
        this.start = uiButton(panel, 'CockStart', 213, 44, '开打', '#a55223', () => this.begin(false), paintSign);
        this.start.node.setPosition(126,-92);
        this.drill=uiButton(panel,'CockPractice',192,44,'免费切磋','#34627a',()=>this.begin(true),paintSign);
        this.drill.node.setPosition(341,-92);
        uiButton(panel,'CockMap',188,44,'电脑联赛','#975222',()=>{
            if(this.phase==='fight'||!this.openLeague)return;
            this.close();this.openLeague();
        },paintSign).node.setPosition(-355,-234);
        uiButton(panel,'CockLive',203,44,'真人擂台','#973321',()=>this.openLive(),paintSign).node.setPosition(-143,-234);
        this.shout = uiButton(panel, 'CockShout', 268, 38, '叫阵', '#8a4a1c', () => this.callOut(), paintSign);
        this.shout.node.setPosition(240, -140);
        this.turn = uiLabel(panel, '', 16, '#562b18', true); this.turn.node.setPosition(240, -184);

        uiButton(panel, 'CockSwim', 120, 36, '换一只', '#3d5c52', () => this.swap(), paintSign)
            .node.setPosition(120, -232);
        uiButton(panel, 'CockClose', 180, 40, '回农场', '#276952', () => this.close(), paintSign)
            .node.setPosition(360, -232);
        this.overlay.active = false;
    }

    public bindVillage(c:VillageClient){
        this.live=new ArenaView(this.overlay,this.art,c,()=>!!this.sim.album.pending);
    }
    public openLive(){
        if(!this.live||this.phase==='fight')return;
        if(!this.open)this.openPanel();
        if(!this.open)return;
        this.live.show(this.preferred);
    }
    public openPanel(id=0): void {
        if (this.blocked()) return;
        // 跨周期先结算上一轮的改装，再读这一轮的空档。
        const payout = settleWeek();
        if (payout > 0) {
            this.sim.gold += payout;
            this.sim.addFloatText(`斗鸡改装折算 +${payout}G`, -100, 118, '#ffe39a', 17);
            this.save.flush();
        }
        this.kit = loadKit();
        this.book=loadBook();this.feedback='';this.minute=Math.floor(Date.now()/60000);
        this.selectOpponent(id);
        this.phase = 'prep';
        this.duel = null; this.tick = 0;
        this.overlay.active = true;
        this.paint();
    }
    private selectOpponent(id:number){
        const all=tournament(this.book).filter(p=>!p.mine);
        this.opponent=all.find(p=>p.id===id)||all.find(p=>!this.book.faced?.includes(p.id))||all[0];
        this.foe=challenger(this.opponent.name,this.opponent.id,this.opponent.score,this.sim.farm.level,this.book);
    }
    private close(): void {
        if(this.phase==='fight'){
            if(!this.sparring){this.turn.string='正式赛进行中 · 请等本场结束';return;}
            this.phase='prep';this.duel=null;
        }
        this.overlay.active = false;
        this.motion=0;this.animate(0);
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
        if(this.phase==='fight')return;
        const list = this.birds();
        if (!list.length) return;
        this.pick = (this.pick + 1) % list.length;
        Sfx.playButton(); this.paint();
    }
    private craftAt(grade: number): void {
        if(this.blocked()||this.phase==='fight')return;
        if(!canCraft(this.kit,grade)){this.turn.string='材料不足 · 守住波次可掉落材料';return;}
        const part = craft(this.kit, grade, Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3);
        if (part) {
            // 直接穿到对应槽，旧的留在包里等结算折算。
            const current=this.kit.parts.find(p=>p.id===this.kit.slots[part.slot]);
            if(!current||part.grade>current.grade)equip(this.kit,part.id);
            saveKit(this.kit);
            Sfx.playGearDrop(part.grade);
            this.sim.addFloatText(`${GRADES[part.grade]}${SLOTS[part.slot]}${this.kit.slots[part.slot]===part.id?' 已上身':' 已入包'}`, -100, 88, '#ffd27a', 16);
        }
        this.paint();
    }
    private dropSlot(slot: number): void {
        if(this.phase==='fight')return;
        const options=this.kit.parts.filter(p=>p.slot===slot).sort((a,b)=>b.grade-a.grade);
        const next=options[options.findIndex(p=>p.id===this.kit.slots[slot])+1];
        if(next)equip(this.kit,next.id);else unequip(this.kit,slot);
        saveKit(this.kit);Sfx.playButton();this.paint();
    }
    private learnAt(skill: number): void {
        if(this.blocked()||this.phase==='fight')return;
        if (learn(this.kit, skill)) { saveKit(this.kit); Sfx.playBuild(); }
        else Sfx.playButton();
        this.paint();
    }
    private setTactic(i: number): void {
        this.preferred=i as 0|1|2;
        if(this.duel&&!this.duel.over)this.duel.tactic=this.preferred;
        Sfx.playButton();this.paint();
    }
    private begin(practice:boolean):void {
        if(this.blocked()||this.phase==='fight')return;
        if(this.book.cycle!==cycleStart()){this.openPanel();return;}
        const bird=this.current();if(!bird){this.turn.string='需要一只成年鸡';return;}
        if(!practice){
            if(!isOpenDay()||this.book.plays>=COCK_PLAYS||this.book.faced?.includes(this.opponent.id))return;
            const saved=reserveBout(this.book,this.opponent.id);
            if(!saved){this.turn.string='未能保存场次，未开战';return;}
            this.book=saved;
        }
        this.sparring=practice;this.feedback='';
        this.duel=createDuel(fighter('我方',statsOf(bird,kitBonus(this.kit))),this.foe,[...this.kit.skills]);
        this.duel.tactic=this.preferred;this.phase='fight';this.tick=0;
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
        this.phase='done';
        if(this.sparring){this.feedback=`切磋${win?'获胜':'落败'} · 不计场次，不发奖励`;return;}
        const done=settleBout(this.book,win);
        if(!done){this.feedback='战绩写入失败 · 请检查本机存储';return;}
        this.book=done;
        const rank=myRank(tournament(done));
        const gold=win?rewardGold(done.wins):6;
        this.feedback=`${win?'获胜':'惜败'}  +${gold}G · 亲密 +6 · ${done.plays===COCK_PLAYS?'收官':'当前'}第 ${rank} 名`;
        this.sim.gold += gold;
        const bird = this.current();
        const affection=bird?Math.min(6,100-(bird.love||0)):0;
        if(bird)bird.love=(bird.love||0)+affection;
        this.feedback=this.feedback.replace('亲密 +6',affection?`亲密 +${affection}`:'亲密已满');
        this.sim.addFloatText(`斗鸡${win ? '胜' : '负'} · +${gold}G`, -100, 118, win ? '#7ef0a1' : '#ff9a76', 17);
        noteCock(this.sim);
        if(!this.save.flush())this.feedback+=' · 农场未保存';
        Sfx.playSell();
        if(done.plays<COCK_PLAYS)this.selectOpponent(0);
    }
    public update(dt: number): void {
        if(!this.open)return;
        if(this.live?.open){this.live.update(dt);return;}
        if(this.motion>0)this.animate(dt);
        if(this.phase!=='fight'||!this.duel){
            if(this.book.cycle<cycleStart()){this.openPanel();return;}
            const minute=Math.floor(Date.now()/60000);
            if(minute!==this.minute){this.minute=minute;this.paint();}
            return;
        }
        if(this.tick+dt<.62){this.tick+=dt;return;}
        if (this.duel.over) { this.settleIfOver(); this.paint(); return; }
        this.tick += dt;
        while (this.tick >= .62 && !this.duel.over) {
            this.tick -= .62;
            exchange(this.duel);this.motion=.34;
            Sfx.playWeaselHit();
        }
        this.settleIfOver();
        this.paint();
    }
    private animate(dt:number){
        this.motion=Math.max(0,this.motion-dt);
        const lean=Math.sin(this.motion/.34*Math.PI);
        this.mineArt.node.setPosition(120+32*lean,180+lean*13);
        this.foeArt.node.setPosition(360-29*lean,180+lean*10);
        this.mineArt.node.angle=-lean*11;this.foeArt.node.angle=lean*11;
    }
    private paint(): void {
        const open = isOpenDay();
        const left = COCK_PLAYS - this.book.plays;
        const fighting=this.phase==='fight';
        this.state.string = fighting?(this.sparring?'免费切磋 · 不计战绩':'正式赛 · 中断按弃权计'):open
            ? (left > 0 ? `开锣中 · 本轮还剩 ${left} 场` : `本轮 ${this.book.plays} 场已打完 · 下轮重开`)
            : `未开锣 · ${countdown(opensIn())}`;
        this.mats.string = MATS.map((m, i) => `${m} ${this.kit.mats[i]}`).join('   ·   ')
            + `      本轮 ${this.book.wins} 胜 ${this.book.plays - this.book.wins - Number(fighting&&!this.sparring)} 负 · 连胜 ${this.book.streak}`;
        RECIPES.forEach((r, i) => {
            const b = this.craftBtns[i];
            if (b) b.updateBg(canCraft(this.kit, i) ? '#31675a' : '#4a5b55');
        });
        SLOTS.forEach((name, i) => {
            const id = this.kit.slots[i];
            const part = id === null ? undefined : this.kit.parts.find(p => p.id === id);
            this.slots[i].updateText(part
                ? `${name} · ${GRADES[part.grade]}  已穿戴 · 点击切换`
                : this.kit.parts.some(p=>p.slot===i)?`${name} · 点击重新穿戴`:`${name} · 空槽   合成后自动上身`);
            this.slots[i].updateBg(part ? '#277058' : '#43564f');
        });
        SKILLS.forEach((s, i) => {
            const on = this.kit.skills.includes(i);
            this.skills[i].updateBg(on ? '#277058' : '#43564f');
            this.skills[i].updateText(`${s.name} · ${on ? '已学' : s.note}`);
        });
        this.payout.string = `换季折算 ${kitPayout(this.kit)}G（70%）· 材料、装备和技能清空`;
        const bird = this.current();
        const stats = bird ? statsOf(bird, kitBonus(this.kit)) : null;
        this.mineName.string = bird && stats ? `我方 · 战力 ${might(stats)}` : '我方 · 没有成年鸡';
        this.art.show(this.mineArt, bird ? 'yard/hen_' + bird.breed : 'yard/hen_common');
        this.outfit.wear(this.kit.slots.map((id,i)=>{
            const p=this.kit.parts.find(v=>v.id===id && v.slot===i);
            return bird && p ? p.grade+1 : 0;
        }));
        this.foeArt.node.setScale(-1,1,1);
        if (this.duel) {
            this.foeName.string = `${this.duel.b.name} · ${might(this.duel.b.stats)}`;
            this.art.show(this.foeArt, 'yard/hen_gold');
            meter(this.mineBar, this.duel.a.hp / this.duel.a.max, 200, '#5fd08a');
            meter(this.foeBar, this.duel.b.hp / this.duel.b.max, 200, '#e2705a');
            const lines = this.duel.lines.slice(-3).map(l => l.text);
            this.log.forEach((l, i) => { l.string = lines[i] || ''; });
        } else {
            this.foeName.string = bird && stats
                ? `${this.foe.name} · ${might(this.foe.stats)}`
                : '对手';
            this.art.show(this.foeArt, 'yard/hen_gold');
            meter(this.mineBar, 1, 200, '#5fd08a');
            meter(this.foeBar, 1, 200, '#e2705a');
            this.log.forEach(l => { l.string = ''; });
            this.log[0].string = bird ? '正式赛每家限一次 · 中断按弃权计' : '没有成年鸡，先去孵一只';
        }
        this.tactics.forEach((b,i)=>b.updateBg(this.preferred===i?'#b05220':'#3d5c52'));
        this.tacticNote.string=TACTIC_NOTE[this.preferred];
        const played=this.book.faced?.includes(this.opponent.id);
        const ready=open&&left>0&&!played&&!fighting&&!!bird;
        this.start.updateBg(ready?'#a55223':'#4a5b55');
        this.start.updateText(fighting?'对战中':!open?'尚未开锣':!left?'本轮已收官':played?'本轮已交手':`挑战 · ${this.foe.name}`);
        this.drill.updateBg(fighting?'#4a5b55':'#34627a');
        this.shout.updateText(fighting?`叫阵 · 剩 ${this.duel!.cheers} 次`:'叫阵 · 开打后可用');
        this.shout.updateBg(fighting&&this.duel!.cheers>0?'#8a4a1c':'#4a5b55');
        this.turn.string=fighting?`第 ${this.duel!.round} 回合 · 对手打${TACTICS[this.duel!.foeTactic]}`:
            this.feedback||'切磋不限次 · 不发奖励';
    }
}
