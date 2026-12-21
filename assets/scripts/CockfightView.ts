import { farmIcon, MATERIAL_ICONS, PART_ICONS, qualityFrame, SKILL_ICONS } from './FarmIcons';
import { HenOutfit } from './HenOutfit';
import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { ArenaView } from './ArenaView';
import { VillageClient } from './VillageClient';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { noteCock } from './Daily';
import { nickname } from './FarmLife';
import { TRAITS } from './Orchard';
import { GuardArt } from './GuardArt';
import { meter } from './MarketArt';
import { tournament, myRank, Plot } from './Atlas';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { gameButton, gameLabel, uiNode, UIButton, UI, ACTION, shortText } from './UIKit';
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
const {font:F,color:C}=UI;
const QUALITY_EDGE=['#d9c1a0','#74d68b','#d7a7ff'] as const;
function paintQualityTag(g:Graphics,w:number,h:number,color:string,pressed:boolean){
    g.clear();
    const inset=pressed?3:2;
    g.fillColor=rgba('#0b241d',.94);g.roundRect(-w/2+inset,-h/2+inset,w-inset*2,h-inset*2,12);g.fill();
    g.lineWidth=2;g.strokeColor=hexColor(color);g.roundRect(-w/2+inset,-h/2+inset,w-inset*2,h-inset*2,12);g.stroke();
    g.lineWidth=1;g.strokeColor=rgba('#fff2b8',.38);g.roundRect(-w/2+inset+3,-h/2+inset+3,w-inset*2-6,h-inset*2-6,9);g.stroke();
}
export class CockfightView {
    private overlay: Node;
    private live?:ArenaView;
    private state: Label;
    private mats: Label[]=[];
    private frames:((grade:number)=>void)[]=[];
    private results:Label;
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
        const panel = board(this.overlay, art, 'CockBoard', 'oak', 0, 0, 1200, 680);
        gameLabel(panel,'斗鸡备战室',F.title).node.setPosition(-376,272);
        this.state=gameLabel(panel,'',F.body,C.sub);this.state.node.setPosition(248,272);
        MATS.forEach((name,i)=>{
            const x=-456+176*i;
            farmIcon(panel,MATERIAL_ICONS[i],x-48,200);
            const label=gameLabel(panel,'',F.note);label.node.setPosition(x+16,200);this.mats.push(label);
        });
        RECIPES.forEach((r,i)=>{
            const edge=QUALITY_EDGE[i]||QUALITY_EDGE[0];
            const b=gameButton(panel,'CockCraft_'+i,136,GRADES[i],'info',()=>this.craftAt(i),
                (g,w,h,_color,pressed)=>paintQualityTag(g,w,h,edge,pressed),true);
            b.node.setPosition(-432+136*i,136);b.label.node.setPosition(-40,0);
            const needed=r.cost.reduce<number[]>((a,v,k)=>a.concat(Array(v).fill(k)),[]);
            needed.forEach((k,j)=>farmIcon(b.node,MATERIAL_ICONS[k],4+36*j,0));
            this.craftBtns.push(b);
        });
        SLOTS.forEach((name,i)=>{
            const b=gameButton(panel,'CockSlot_'+i,256,'','secondary',()=>this.dropSlot(i),paintSign);
            b.node.setPosition(-416+i%2*264,72-Math.floor(i/2)*56);b.label.node.setPosition(24,0);
            farmIcon(b.node,PART_ICONS[i],-88,0);this.frames.push(qualityFrame(b.node,-88,0));
            this.slots.push(b);
        });
        gameLabel(panel,'每招消耗 1 金羽 · 最多学两招',F.note,C.sub).node.setPosition(-280,-32);
        SKILLS.forEach((skill,i)=>{
            const b=gameButton(panel,'CockSkill_'+i,256,skill.name,'secondary',()=>this.learnAt(i),paintSign);
            b.node.setPosition(-416+i%2*264,-80-Math.floor(i/2)*56);b.label.node.setPosition(20,0);
            farmIcon(b.node,SKILL_ICONS[i],-96,0);this.skills.push(b);
        });
        farmIcon(panel,'coin',-432,-192);
        this.payout=gameLabel(panel,'',F.note,C.gold);this.payout.node.setPosition(-392,-192);
        farmIcon(panel,'armor',-248,-192);gameLabel(panel,'装备',F.note,C.sub).node.setPosition(-212,-192);
        farmIcon(panel,'feather',-96,-192);gameLabel(panel,'材料',F.note,C.sub).node.setPosition(-60,-192);
        farmIcon(panel,'shout',72,-192);gameLabel(panel,'技能',F.note,C.sub).node.setPosition(108,-192);
        this.mineName=gameLabel(panel,'',F.note);this.mineName.node.setPosition(136,208);
        this.foeName=gameLabel(panel,'',F.note);this.foeName.node.setPosition(408,208);
        this.mineArt=art.sprite(panel,'CockMine',112);this.mineArt.node.setPosition(136,136);
        this.outfit=new HenOutfit(this.mineArt,112);
        this.foeArt=art.sprite(panel,'CockFoe',112);this.foeArt.node.setPosition(408,136);
        this.mineBar=uiNode('CockMineHp',panel).addComponent(Graphics);this.mineBar.node.setPosition(136,72);
        this.foeBar=uiNode('CockFoeHp',panel).addComponent(Graphics);this.foeBar.node.setPosition(408,72);
        this.results=gameLabel(panel,'',F.note,C.sub);this.results.node.setPosition(272,40);
        for(let i=0;i<3;i++){
            const l=gameLabel(panel,'',F.note,C.sub);l.node.setPosition(272,40-i*24);this.log.push(l);
        }
        TACTICS.forEach((name,i)=>{
            const b=gameButton(panel,'CockTactic_'+i,160,name,'info',()=>this.setTactic(i),paintSign);
            b.node.setPosition(104+i*168,-48);this.tactics.push(b);
        });
        this.tacticNote=gameLabel(panel,'',F.note,C.sub);this.tacticNote.node.setPosition(272,-88);
        this.start=gameButton(panel,'CockStart',248,'开打','primary',()=>this.begin(false),paintSign);
        this.start.node.setPosition(144,-136);
        this.drill=gameButton(panel,'CockPractice',232,'免费切磋','info',()=>this.begin(true),paintSign);
        this.drill.node.setPosition(400,-136);
        gameButton(panel,'CockMap',224,'电脑联赛','info',()=>{
            if(this.phase==='fight'||!this.openLeague)return;
            this.close();this.openLeague();
        },paintSign).node.setPosition(-392,-248);
        gameButton(panel,'CockLive',224,'真人擂台','info',()=>this.openLive(),paintSign).node.setPosition(-152,-248);
        this.shout=gameButton(panel,'CockShout',320,'叫阵','primary',()=>this.callOut(),paintSign);
        this.shout.node.setPosition(272,-136);this.shout.label.node.setPosition(16,0);
        farmIcon(this.shout.node,'shout',-120,0);
        this.turn=gameLabel(panel,'',F.note,C.ink);this.turn.node.setPosition(272,-192);
        gameButton(panel,'CockSwim',176,'换一只','info',()=>this.swap(),paintSign).node.setPosition(144,-248);
        gameButton(panel,'CockClose',192,'回农场','secondary',()=>this.close(),paintSign).node.setPosition(408,-248);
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
        this.mineArt.node.setPosition(136+32*lean,136+lean*13);
        this.foeArt.node.setPosition(408-29*lean,136+lean*10);
        this.mineArt.node.angle=-lean*11;this.foeArt.node.angle=lean*11;
    }
    private paint(): void {
        const open = isOpenDay();
        const left = COCK_PLAYS - this.book.plays;
        const fighting=this.phase==='fight';
        this.state.string = fighting?(this.sparring?'免费切磋 · 不计战绩':'正式赛 · 中断按弃权计'):open
            ? (left > 0 ? `开锣中 · 本轮还剩 ${left} 场` : `本轮 ${this.book.plays} 场已打完 · 下轮重开`)
            : `未开锣 · ${countdown(opensIn())}`;
        this.mats.forEach((label,i)=>label.string=`${MATS[i]} ×${this.kit.mats[i]}`);
        this.results.string=this.duel?'':`本轮 ${this.book.wins} 胜 ${this.book.plays-this.book.wins} 负 · 连胜 ${this.book.streak}`;
        this.craftBtns.forEach((b,i)=>{
            const available=canCraft(this.kit,i);
            b.updateBg(available?ACTION.primary:ACTION.info);
            b.label.color=hexColor(available?C.text:C.muted);
        });
        SLOTS.forEach((name,i)=>{
            const part=this.kit.parts.find(p=>p.id===this.kit.slots[i]);
            this.frames[i](part?part.grade+1:0);
            const state=part?'切换':this.kit.parts.some(p=>p.slot===i)?'穿上':'空槽';
            this.slots[i].updateText(`${name} · ${state}`);
            this.slots[i].updateBg(part?ACTION.secondary:ACTION.info);
        });
        this.skills.forEach((b,i)=>{
            const on=this.kit.skills.includes(i);
            b.updateBg(on?ACTION.secondary:ACTION.info);
            const effect=['首击×1.8','每3轮−40%','命中−10%','残血+40%'][i];
            b.updateText(SKILLS[i].name+' '+(on?'已学':effect));
        });
        this.payout.string=`${kitPayout(this.kit)}G`;
        const bird = this.current();
        const stats = bird ? statsOf(bird, kitBonus(this.kit)) : null;
        this.mineName.string = bird && stats ? `${nickname(bird)} · ${TRAITS[bird.trait ?? -1] || '普通性格'} · 战力 ${might(stats)}` : '我方 · 没有成年鸡';
        this.art.show(this.mineArt, bird ? 'yard/hen_' + bird.breed : 'yard/hen_common');
        this.outfit.wear(this.kit.slots.map((id,i)=>{
            const p=this.kit.parts.find(v=>v.id===id && v.slot===i);
            return bird && p ? p.grade+1 : 0;
        }), bird?.breed, bird?.mutation);
        this.foeArt.node.setScale(-1,1,1);
        if (this.duel) {
            this.foeName.string = `${this.duel.b.name} · ${might(this.duel.b.stats)}`;
            this.art.show(this.foeArt, 'yard/hen_gold');
            meter(this.mineBar, this.duel.a.hp / this.duel.a.max, 200, '#5fd08a');
            meter(this.foeBar, this.duel.b.hp / this.duel.b.max, 200, '#e2705a');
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
            this.art.show(this.foeArt, 'yard/hen_gold');
            meter(this.mineBar, 1, 200, '#5fd08a');
            meter(this.foeBar, 1, 200, '#e2705a');
            this.log.forEach(l => { l.string = ''; l.color = hexColor('#e8dcc0'); });
            this.log[1].string = bird ? '正式赛每家限一次 · 中断按弃权计' : '没有成年鸡，先去孵一只';
        }
        this.tactics.forEach((b,i)=>b.updateBg(this.preferred===i?ACTION.secondary:ACTION.info));
        this.tacticNote.string=TACTIC_NOTE[this.preferred];
        const played=this.book.faced?.includes(this.opponent.id);
        const ready=open&&left>0&&!played&&!fighting&&!!bird;
        this.start.node.active=this.drill.node.active=!fighting;
        this.shout.node.active=fighting;
        this.start.updateBg(ready?ACTION.primary:ACTION.info);
        this.start.updateText(fighting?'对战中':!open?'尚未开锣':!left?'本轮已收官':played?'本轮已交手':`挑战 · ${shortText(this.foe.name,6)}`);

        this.shout.updateText(fighting?`叫阵 · 剩 ${this.duel!.cheers} 次`:'叫阵 · 开打后可用');
        this.shout.updateBg(fighting&&this.duel!.cheers>0?ACTION.primary:ACTION.secondary);
        this.turn.string=fighting?`第 ${this.duel!.round} 回合 · 对手打${TACTICS[this.duel!.foeTactic]}`:
            this.feedback||'切磋不限次 · 不发奖励';
    }
}
