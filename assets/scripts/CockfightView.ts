import { PrefabUI, uiChild, uiClick, uiPart } from './PrefabUI';
import { HenOutfit } from './HenOutfit';
import { Graphics, Label, Node, Sprite, Vec3, UITransform } from 'cc';
import { ArenaView } from './ArenaView';
import { VillageClient } from './VillageClient';
import { FarmSave } from './FarmSave';
import { noteCock } from './Daily';
import { nickname } from './FarmLife';
import { TRAITS } from './Orchard';
import { GuardArt } from './GuardArt';
import { tournament, myRank, Plot } from './Atlas';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { UI, shortText } from './UIKit';
import { hexColor, rgba } from './Utils';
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
const {color:C} = UI;
const QUALITY_EDGE = ['#ffdfaa', '#c2ebff', '#ffd34f'];

function bindAction(parent: Node, path: string, click: () => void) {
    const node = uiClick(parent, path, click);
    return { node, label: uiPart(node, 'Label', Label), skin: uiPart(node, '', Sprite) };
}
type Action = ReturnType<typeof bindAction>;

export class CockfightView {
    private overlay: Node;
    private prepareBoard: Node;
    private battleBoard: Node;
    private live?:ArenaView;
    private title: Label;
    private state: Label;
    private mats: Label[]=[];
    private results:Label;
    private slots: Action[] = [];
    private skills: Action[] = [];
    private payout: Label;
    private mineName: Label;
    private foeName: Label;
    private mineArt: Sprite;
    private outfit: HenOutfit;
    private foeArt: Sprite;
    private mineBar: Sprite;
    private foeBar: Sprite;
    private mineOrigin: Vec3;
    private foeOrigin: Vec3;
    private skins: Record<'primary' | 'selected' | 'idle', Sprite['spriteFrame']>;
    private arenaFx: Graphics;
    private clashLabel: Label;
    private motionSide: 0|1 = 0;
    private motionKind: 'hit'|'crit'|'miss' = 'hit';
    private log: Label[] = [];
    private tactics: Action[] = [];
    private start: Action;
    private shout: Action;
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
    private drill:Action;
    private tacticNote:Label;
    private preferred:0|1|2=0;
    private minute=-1;
    private motion=0;
    private tick = 0;
    private craftBtns: Action[] = [];
    public get open() { return this.overlay.active; }

    constructor(parent: Node, dialogs: Node, private sim: Sim, private save: FarmSave,
        private art: GuardArt, private blocked: () => boolean) {
        this.kit = loadKit();
        this.book = loadBook();
        this.overlay = PrefabUI.mount(dialogs, 'Cockfight');
        this.overlay.name = 'CockOverlay';
        this.overlay.active = false;
        this.prepareBoard = uiChild(this.overlay, 'CockPrepareBoard');
        this.battleBoard = uiChild(this.overlay, 'CockBattleBoard');
        this.title = uiPart(this.overlay, 'Title', Label);
        this.state = uiPart(this.overlay, 'State', Label);
        const materials = uiChild(this.prepareBoard, 'CockMaterials');
        this.mats = MATS.map((_, i) => uiPart(materials, `Stock${i}`, Label));
        this.craftBtns = RECIPES.map((_, i) => bindAction(materials, `CockCraft_${i}`, () => this.craftAt(i)));
        this.slots = SLOTS.map((_, i) => bindAction(this.prepareBoard, `CockSlots/CockSlot_${i}`, () => this.dropSlot(i)));
        this.skills = SKILLS.map((_, i) => bindAction(this.prepareBoard, `CockSkills/CockSkill_${i}`, () => this.learnAt(i)));

        const arena = uiChild(this.battleBoard, 'CockArenaCard');
        this.mineName = uiPart(arena, 'MineName', Label);
        this.foeName = uiPart(arena, 'FoeName', Label);
        const stage = uiChild(arena, 'CockArenaStage');
        this.mineArt = uiPart(stage, 'CockMine', Sprite);
        this.foeArt = uiPart(stage, 'CockFoe', Sprite);
        this.mineOrigin = this.mineArt.node.position.clone();
        this.foeOrigin = this.foeArt.node.position.clone();
        this.outfit = new HenOutfit(this.mineArt, uiPart(this.mineArt.node, '', UITransform).contentSize.width, true);
        this.arenaFx = uiPart(stage, 'CockArenaFx', Graphics);
        this.clashLabel = uiPart(stage, 'Clash', Label);
        this.mineBar = uiPart(arena, 'MineHealth/Fill', Sprite);
        this.foeBar = uiPart(arena, 'FoeHealth/Fill', Sprite);
        this.results = uiPart(arena, 'Results', Label);
        this.log = [0,1,2].map(i => uiPart(arena, `Log${i}`, Label));

        const prepareActions = uiChild(this.prepareBoard, 'CockActions');
        const battleActions = uiChild(this.battleBoard, 'CockActions');
        this.tactics = TACTICS.map((_, i) => bindAction(battleActions, `CockTactic_${i}`, () => this.setTactic(i)));
        this.tacticNote = uiPart(battleActions, 'TacticNote', Label);
        this.start = bindAction(prepareActions, 'CockStart', () => this.begin(false));
        this.drill = bindAction(prepareActions, 'CockPractice', () => this.begin(true));
        this.shout = bindAction(battleActions, 'CockShout', () => this.callOut());
        const footer = uiChild(this.overlay, 'CockShortcuts');
        this.turn = uiPart(footer, 'Turn', Label);
        this.payout = uiPart(footer, 'Payout', Label);
        uiClick(footer, 'CockMap', () => {
            if (this.phase === 'fight' || !this.openLeague) return;
            this.close(); this.openLeague();
        });
        uiClick(footer, 'CockLive', () => this.openLive());
        uiClick(footer, 'CockSwim', () => this.swap());
        uiClick(footer, 'CockClose', () => this.close());
        this.skins = {
            primary: this.start.skin.spriteFrame,
            selected: uiPart(footer, 'CockClose', Sprite).spriteFrame,
            idle: this.drill.skin.spriteFrame,
        };
        this.showPrepare();
    }

    private showPrepare(): void {
        this.title.string = '斗鸡备战室';
        this.prepareBoard.active = true;
        this.battleBoard.active = false;
        this.tactics.forEach(action => action.node.active = false);
        this.tacticNote.node.active = false;
        this.shout.node.active = false;
    }

    private showBattle(): void {
        this.title.string = '斗鸡擂台';
        this.prepareBoard.active = false;
        this.battleBoard.active = true;
        this.tactics.forEach(action => action.node.active = true);
        this.tacticNote.node.active = true;
    }

    private drawFightFx(): void {
        const g=this.arenaFx;
        g.clear();
        if(this.motion<=0){this.clashLabel.string='';return;}
        const progress=1-this.motion/.42;
        const fade=Math.min(1,progress/.2,(1-progress)/.24);
        const color=this.motionKind==='crit'?'#ffd34f':this.motionKind==='miss'?'#b9d8d0':'#fff0a8';
        const dir=this.motionSide===0?1:-1;
        g.strokeColor=rgba(color,fade);g.lineWidth=this.motionKind==='crit'?5:3;
        const hitX=dir*25;
        for(let i=0;i<3;i++){
            const y=14-i*13, spread=16+i*7;
            g.moveTo(hitX-dir*spread,y+9);g.lineTo(hitX+dir*spread,y-9);g.stroke();
        }
        g.strokeColor=rgba('#dffcff',fade*.85);g.lineWidth=2;
        g.circle(0,2,12+progress*28);g.stroke();
        g.fillColor=rgba('#e8c47c',fade*.55);
        g.circle(-24,-53,5+progress*5);g.circle(18,-49,4+progress*4);g.fill();
        this.clashLabel.string=this.motionKind==='crit'?'重啄！':this.motionKind==='miss'?'扑空':'啄中';
        this.clashLabel.color=hexColor(color);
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
        this.showPrepare();
        this.paint();
        this.overlay.active = true;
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
        this.showPrepare();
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
        if(part)this.turn.string=`${GRADES[grade]}${SLOTS[part.slot]} · ${this.kit.slots[part.slot]===part.id?'已穿戴':'已入包'}`;
    }
    private dropSlot(slot: number): void {
        if(this.phase==='fight')return;
        const options=this.kit.parts.filter(p=>p.slot===slot).sort((a,b)=>b.grade-a.grade);
        const next=options[options.findIndex(p=>p.id===this.kit.slots[slot])+1];
        if(next)equip(this.kit,next.id);else unequip(this.kit,slot);
        saveKit(this.kit);Sfx.playButton();this.paint();
        this.turn.string=next?`已换上${GRADES[next.grade]}${SLOTS[slot]}`:options.length?'已卸下，点部位可重新穿戴':'尚未合成该部位';
    }
    private learnAt(skill: number): void {
        if(this.blocked()||this.phase==='fight')return;
        const known=this.kit.skills.includes(skill);
        const learned=learn(this.kit,skill);
        if(learned){saveKit(this.kit);Sfx.playBuild();}else Sfx.playButton();
        this.paint();
        const reason=known?'已学':learned?'学会了':this.kit.skills.length>=2?'已学满':'缺少金羽';
        this.turn.string=`${reason} · ${SKILLS[skill].name}：${SKILLS[skill].note}`;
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
        this.duel=createDuel(fighter('我方',statsOf(bird,kitBonus(this.kit)),bird.trait),this.foe,[...this.kit.skills]);
        this.duel.tactic=this.preferred;this.phase='fight';this.tick=0;
        Sfx.playTriumph();
        this.showBattle();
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
            const before=this.duel.lines.length;
            exchange(this.duel);
            const events=this.duel.lines.slice(before);
            const action=events.slice().reverse().find(line=>line.kind==='hit'||line.kind==='crit'||line.kind==='miss');
            this.motionSide=(action?.side ?? events[0]?.side ?? 0) as 0|1;
            this.motionKind=action?.kind==='crit'?'crit':action?.kind==='miss'?'miss':'hit';
            this.motion=.42;
            Sfx.playWeaselHit();
        }
        this.settleIfOver();
        this.paint();
    }
    private animate(dt:number){
        this.motion=Math.max(0,this.motion-dt);
        const pulse=Math.sin((1-this.motion/.42)*Math.PI);
        const mineLunge=this.motionSide===0?48*pulse:10*pulse;
        const foeLunge=this.motionSide===1?48*pulse:10*pulse;
        this.mineArt.node.setPosition(this.mineOrigin.x+mineLunge,this.mineOrigin.y+pulse*9);
        this.foeArt.node.setPosition(this.foeOrigin.x-foeLunge,this.foeOrigin.y+pulse*9);
        this.mineArt.node.angle=this.motionSide===0?-pulse*18:pulse*7;
        this.foeArt.node.angle=this.motionSide===1?pulse*18:-pulse*7;
        this.drawFightFx();
    }
    private paint(): void {
        const open = isOpenDay();
        const left = COCK_PLAYS - this.book.plays;
        const fighting=this.phase==='fight';
        this.drawFightFx();
        this.state.string = fighting?(this.sparring?'免费切磋 · 不计战绩':'正式赛 · 中断按弃权计'):open
            ? (left > 0 ? `开锣中 · 本轮还剩 ${left} 场` : `本轮 ${this.book.plays} 场已打完 · 下轮重开`)
            : `未开锣 · ${countdown(opensIn())}`;
        this.mats.forEach((label,i)=>label.string=`${MATS[i]} ×${this.kit.mats[i]}`);
        this.results.node.active = !this.duel;
        this.log[0].node.active = !!this.duel;
        this.results.string=this.duel?'':`本轮 ${this.book.wins} 胜 ${this.book.plays-this.book.wins} 负 · 连胜 ${this.book.streak}`;
        this.craftBtns.forEach((b,i)=>{
            const available=canCraft(this.kit,i);
            b.skin.spriteFrame = available ? this.skins.primary : this.skins.idle;
            b.label.color = hexColor(available ? C.text : QUALITY_EDGE[i]);
        });
        SLOTS.forEach((name,i)=>{
            const part=this.kit.parts.find(p=>p.id===this.kit.slots[i]);
            this.slots[i].label.color = hexColor(part ? QUALITY_EDGE[part.grade] : C.text);
            const state=part?'切换':this.kit.parts.some(p=>p.slot===i)?'穿上':'空槽';
            this.slots[i].label.string = `${part ? GRADES[part.grade] : ''}${name} · ${state}`;
            this.slots[i].skin.spriteFrame = part ? this.skins.selected : this.skins.idle;
        });
        this.skills.forEach((b,i)=>{
            const on=this.kit.skills.includes(i);
            b.skin.spriteFrame = on ? this.skins.selected : this.skins.idle;
            const effect=['首击×1.8','每3轮−40%','命中−10%','残血+40%'][i];
            b.label.string = SKILLS[i].name+' '+(on?'已学':effect);
        });
        this.payout.string=`本轮折算 ${kitPayout(this.kit)}G`;
        const bird = this.current();
        const stats = bird ? statsOf(bird, kitBonus(this.kit)) : null;
        this.mineName.string = bird && stats ? `${nickname(bird)} · ${TRAITS[bird.trait ?? -1] || '普通性格'} · 战力 ${might(stats)}` : '我方 · 没有成年鸡';
        this.art.show(this.mineArt, bird ? 'yard/hen_' + bird.breed : 'yard/hen_common');
        this.outfit.wear(this.kit.slots.map((id,i)=>{
            const p=this.kit.parts.find(v=>v.id===id && v.slot===i);
            return bird && p ? p.grade+1 : 0;
        }), bird?.breed, bird?.mutation);
        if (this.duel) {
            this.foeName.string = `${this.duel.b.name} · ${might(this.duel.b.stats)}`;
            this.mineBar.fillRange = Math.max(0, this.duel.a.hp / this.duel.a.max);
            this.foeBar.fillRange = Math.max(0, this.duel.b.hp / this.duel.b.max);
            const lines = this.duel.lines.slice(-3);
            this.log.forEach((l, i) => {
                const line = lines[i];
                l.string = line?.text || '';
                l.color = hexColor(line?.kind === 'trait' ? '#f0b429' : '#e8dcc0');
            });
        } else {
            this.foeName.string = bird && stats
                ? `${this.foe.name} · ${might(this.foe.stats)}`
                : '对手';
            this.mineBar.fillRange = 1;
            this.foeBar.fillRange = 1;
            this.log.forEach(l => { l.string = ''; l.color = hexColor('#e8dcc0'); });
            this.log[1].string = bird ? '正式赛每家限一次 · 中断按弃权计' : '没有成年鸡，先去孵一只';
        }
        this.tactics.forEach((b,i) => b.skin.spriteFrame = this.preferred === i ? this.skins.selected : this.skins.idle);
        this.tacticNote.string=TACTIC_NOTE[this.preferred];
        const played=this.book.faced?.includes(this.opponent.id);
        const ready=open&&left>0&&!played&&!fighting&&!!bird;
        this.start.node.active=this.drill.node.active=!fighting;
        this.shout.node.active=fighting;
        this.start.skin.spriteFrame = ready ? this.skins.primary : this.skins.idle;
        this.start.label.string = fighting?'对战中':!open?'尚未开锣':!left?'本轮已收官':played?'本轮已交手':`挑战 · ${shortText(this.foe.name,6)}`;

        this.shout.label.string = fighting?`叫阵 · 剩 ${this.duel!.cheers} 次`:'叫阵 · 开打后可用';
        this.shout.skin.spriteFrame = fighting && this.duel!.cheers > 0 ? this.skins.primary : this.skins.selected;
        this.turn.string=fighting?`第 ${this.duel!.round} 回合 · 对手打${TACTICS[this.duel!.foeTactic]}`:
            this.feedback||'切磋不限次 · 不发奖励';
    }
}
