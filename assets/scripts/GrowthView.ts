import { PrefabUI, uiChild, uiPart } from './PrefabUI';
import { styleLabel, UI } from './UIKit';
import { runInsight } from './BattleReport';
import { ReportView } from './ReportView';
import { LifeView } from './LifeView';
import { FRIENDS, reunionDue, promiseText, nickname } from './FarmLife';
import { LegacyView } from './LegacyView';
import { EstateView } from './EstateView';
import { PROJECTS } from './Estate';
import { nextUnlock, socialStageUnlocked } from './Rookie';
import { skinKey, THEMES } from './HarvestPass';
import { Button, Graphics, Label, Node, Sprite, UITransform } from 'cc';
import { CHAPTERS, STORY_WAVES, CLEAR_GOLD, CLEAR_XP, circuitPrize, chapter, circuit } from './Adventure';
import { BREEDS, BREED_KEYS, COOPS, LEGACY_COST, MAX_LEVEL, PATHS, PERKS, PERK_KEYS, xpFor } from './Growth';
import { prize, huntGoal, HUNT_PAY, GOAL_PAY } from './NightWatch';
import { FarmSave } from './FarmSave';
import { board, paintSign, shortcut } from './FarmBoard';
import { GuardArt } from './GuardArt';
import { CHEST_GOLD, CHEST_XP, Sim } from './Sim';
import { Sfx } from './Sfx';
import { onReveal, UIButton, uiNode } from './UIKit';
import { meter } from './MarketArt';
import { hexColor, rgba, roundRect } from './Utils';

const EMBLEMS: Record<keyof typeof PERKS,string> = {
    storm:'guards/tesla', glacier:'guards/frost', wildfire:'guards/fox', flock:'yard/hen_gold',
    savings:'yard/card_purse', lastStand:'yard/house_4', power:'yard/gear_lion', range:'guards/slingshot',
    harvest:'yard/board_icon_eggs', warmth:'yard/board_icon_nest', repair:'yard/board_icon_repair', bounty:'yard/card_golden',
};
function pennant(g: Graphics, w: number, h: number, color: string, pressed: boolean) {
    for (const [i,tint] of ['#362018','#edb963','#653921',pressed?'#433325':color].entries()) {
        const x=w/2-i*2, y=h/2-i*2;
        g.fillColor=hexColor(tint);
        g.moveTo(-x,y); g.lineTo(x,y); g.lineTo(x,-y+24); g.lineTo(0,-y);
        g.lineTo(-x,-y+24); g.close(); g.fill();
    }
    g.strokeColor=rgba('#ffeab4',.52); g.lineWidth=1.5;
    for (const side of [-1,1]) {
        g.moveTo(side*(w/2-13),h/2-13); g.lineTo(side*42,h/2-13);
        g.moveTo(side*58,-55); g.lineTo(side*25,-55);
    }
    g.stroke();
}
function fixedLabel(root: Node, path: string, size = 16, color = '#fff5dc', bold = false): Label {
    const l = uiPart(root, path, Label);
    l.fontSize = size;
    l.lineHeight = size + 8;
    l.color = hexColor(color);
    l.isBold = bold;
    return l;
}
function fixedButton(root: Node, path: string, onClick: () => void): UIButton {
    const button = uiPart(root, path, Button);
    const node = button.node;
    const label = uiPart(node, 'Label', Label);
    const bg = node.getComponent(Graphics);
    const skin = node.getComponent(Sprite);
    if (!bg && !skin) throw new Error(`[Growth] ${node.name} 缺少按钮底图 Graphics/Sprite`);
    node.on(Button.EventType.CLICK, onClick);
    return {
        node, label, bg,
        updateText: (text: string) => { label.string = text; },
        updateBg: (color: string) => { if (skin) skin.color = hexColor(color); },
    };
}
function paintSeal(parent: Node, x: number, y: number, r: number, color: string): Graphics {
    const node = uiChild(parent, 'Seal');
    node.setPosition(x, y);
    const g = uiPart(parent, 'Seal', Graphics);
    g.clear();
    for (const [i, tint] of ['#4d2a1b', '#ffd372', '#834a25', color].entries()) {
        g.fillColor = hexColor(tint);
        g.circle(0, -(i ? 0 : 2), r - [0, 2, 4, 5][i]);
        g.fill();
    }
    return g;
}
/** The profile and rewards share one input blocker, above the world and shop. */
export class GrowthView {
    private badge: UIButton;
    private villageLocator?: UIButton;
    private villageOpen?:()=>void;
    private shell: Node;
    private shortcuts: Node;
    private bar: Graphics;
    private lastProgress = '';
    private overlay: Node;
    private profile: Node;
    private profileTitle: Label;
    private house: Sprite;
    private summary: Label;
    private history: Label;
    private benefit: Label;
    private birds: Label[] = [];
    private active: Label;
    private footer: Label;
    private back: UIButton;
    private estate?: EstateView;
    private life?: LifeView;
    private diary:UIButton;
    private legacy?: LegacyView;
    private inherit: UIButton;
    private build: UIButton;
    private report:ReportView;
    private reportBack:Node|null=null;
    private reportButton:UIButton;
    private finalReport:UIButton;
    private previous=false;
    private settlement: Node;
    private mural: Sprite;
    private headline: Label;
    private record: Label;
    private spoils: Label;
    private payout: Label;
    private awardIcon: Sprite;
    private runBadge: Label;
    private nextRule: Label;
    private travel: Label;
    private advance: UIButton;
    private bounty:UIButton;
    private trophies:Label;
    private accepted=false;
    private rebuild: UIButton;
    private confirming = false;
    private receiptNote: Label;
    private draft: Node;
    private draftTitle: Label;
    private cards: UIButton[] = [];
    private details: Label[] = [];
    private emblems: Sprite[] = [];
    private nextHouse: Sprite;
    private progressMeter: Graphics;
    public get open(): boolean { return this.overlay.active; }
    /** Keep the growth sheet closed during boot; it opens only from FarmLevel. */
    public hide(): void {
        this.overlay.active = false;
        this.profile.active = false;
        this.draft.active = false;
        this.settlement.active = false;
        this.report.node.active = false;
        if (this.life) this.life.node.active = false;
    }

    constructor(parent: Node, private s: Sim, private save: FarmSave, resumed: boolean, private art: GuardArt, dialogs = parent, private restart = (inherited=false) => { if (!inherited) s.init(); }) {
        this.shell=parent;
        this.shortcuts=parent.getChildByName('Shortcuts') || parent;
        // FarmLevel is a level/experience entry, so use the level plaque rather
        // than the battle-rank trophy plaque.  The latter made the shortcut
        // look like a separate ranking widget and did not match the HUD frame.
        this.badge = shortcut(this.shortcuts, art, 'level', 'FarmLevel', 480, 312, 208, 80, () => this.showProfile(false));
        this.badge.label.node.setPosition(28, 8);
        styleLabel(this.badge.label,UI.font.note);
        const experience = uiNode('Experience', this.badge.node, 158, 8);
        this.bar = experience.getComponent(Graphics) || experience.addComponent(Graphics);
        this.bar.node.setPosition(24, 0);
        this.overlay = PrefabUI.mount(dialogs, 'Growth', 1280, 720);
        this.overlay.name = 'GrowthOverlay';
        const scrim = uiChild(this.overlay, 'Scrim');
        const shade = uiPart(scrim, '', Graphics);
        shade.clear(); shade.fillColor = rgba('#091e23', .68); shade.rect(-640, -360, 1280, 720); shade.fill();
        this.profile = board(this.overlay, art, 'FarmJournal', 'progress', 0, 0, 784, 640);
        this.profileTitle = fixedLabel(this.profile, 'Label', 24, '#ffdf8c', true);
        this.diary=fixedButton(this.profile,'OpenLife',()=>this.openLife(0));
        this.diary.node.setPosition(249,255);
        this.house = uiPart(this.profile, 'CurrentCoop', Sprite);
        this.house.node.setPosition(-277, 157);
        const preview = uiChild(this.profile, 'NextCoop');
        paintSeal(preview,0,0,45,'#2b5b4a');
        this.nextHouse = uiPart(preview, 'Preview', Sprite);
        this.nextHouse.node.setPosition(0,0);
        this.progressMeter = uiPart(this.profile, 'ProgressMeter', Graphics);
        this.progressMeter.node.setPosition(0,174);
        this.summary = fixedLabel(this.profile, 'Label_1', 16, '#502b20', true);
        this.benefit = fixedLabel(this.profile,'Label_2',14,'#62341e');
        this.history = fixedLabel(this.profile, 'Label_3', 15, '#80401d', true);
        const inks = ['#593629', '#8a460c', '#962449', '#145678'];
        BREED_KEYS.forEach((breed, i) => {
            const node = uiChild(this.profile, 'Breed_' + breed);
            const hen = uiPart(node, 'Portrait', Sprite);
            hen.node.setPosition(0, 28);
            art.show(hen, 'yard/hen_' + breed);
            this.birds.push(fixedLabel(node, 'Label', 15, inks[i], true));
        });
        this.active = fixedLabel(this.profile, 'Label_4', 16, '#ffe6a6');
        this.footer = fixedLabel(this.profile, 'Label_5', 14, '#583321');
        this.back = fixedButton(this.profile, 'ResumeFarm', () => this.close());
        this.back.node.setPosition(0, -244);
        this.build=fixedButton(this.profile,'OpenEstate',()=>{
            if (s.farm.level<PROJECTS.nursery.levels[0]) return;
            if (!this.estate) this.estate=new EstateView(this.overlay,s,this.save,art,()=>{
                this.estate!.node.active=false;
                this.overlay.active=false;
                this.showProfile(false);
            });
            this.profile.active=false;
            this.estate.open();
        });
        this.inherit=fixedButton(this.profile,'OpenLegacy',()=>{
            if (s.farm.level!==MAX_LEVEL) return;
            if (!this.legacy) this.legacy=new LegacyView(this.overlay,s,this.save,art,()=>{
                this.legacy!.node.active=false;
                this.overlay.active=false;
                this.showProfile(false);
            },()=>{this.restart(true);this.close();});
            this.profile.active=false;
            this.legacy.open();
        });
        this.inherit.node.setPosition(0,-244);

        this.report=new ReportView(this.overlay,art,()=>{
            if (this.reportBack) this.show(this.reportBack);
            else if (s.openChests()) this.close();
        },()=>this.showReport(this.reportBack,!this.previous));
        this.reportButton=fixedButton(this.profile,'OpenReport',()=>{
            const last=s.waveState==='prepare' && s.wave%5===1 && !!s.reports.previous;
            this.showReport(this.profile,last);
        });
        this.reportButton.node.setPosition(-249,255);

        this.draft = board(this.overlay, art, 'PerkDraft', 'draft', 0, 0, 816, 478);
        this.draftTitle = fixedLabel(this.draft, 'Label', 24, '#ffda83', true);
        fixedLabel(this.draft, 'Label_1', 16, '#cae7d8');
        for (let i = 0; i < 3; i++) {
            const node = uiChild(this.draft, `Pick_${i}`);
            const button = fixedButton(this.draft, `Pick_${i}`, () => {
                if (s.choose(s.choices[i])) this.close();
            });
            button.node.setPosition((i - 1) * 244, -54);
            paintSeal(node,0,60,42,'#ffdf98');
            const icon=uiPart(node,'Emblem',Sprite); icon.node.setPosition(0,60);
            onReveal(button.node,.9,i*.045);
            button.label.fontSize = 21; button.label.lineHeight = 28; button.label.node.setPosition(0, 28);
            this.cards.push(button);
            this.details.push(fixedLabel(node, 'Label_1', 14));
            fixedLabel(node, 'Label_2', 16, '#ffe19e', true).node.setPosition(0,-56);
            this.emblems.push(icon);
        }
        const page = this.settlement = board(this.overlay, art, 'Homecoming', 'oak', 0, 0, 936, 640);
        this.finalReport=fixedButton(page,'FinalReport',()=>this.showReport(page,true));
        this.finalReport.node.setPosition(325,269);
        this.headline = fixedLabel(page, 'Label', 24, '#ffe496', true);
        this.runBadge=fixedLabel(page,'Label_1',18,'#fff1b5',true);this.runBadge.node.setPosition(-300,269);
        const trophy=uiPart(page,'PrizeCup',Sprite);
        art.show(trophy,'yard/board_route_season');onReveal(trophy.node,.62,.085);
        const mural = this.mural = uiPart(page,'Sunrise',Sprite);
        mural.node.getComponent(UITransform)!.setContentSize(808,154);
        mural.node.setPosition(0,131);
        const ribbon=uiChild(page,'HuntRecord');
        const ribbonGraphics = ribbon.getComponent(Graphics) || ribbon.addComponent(Graphics);
        paintSign(ribbonGraphics,536,38,'#235548',false);
        this.trophies=fixedLabel(ribbon,'Label',16,'#ffedaa',true);
        onReveal(ribbon,.84,.12);
        this.record = fixedLabel(page, 'Label_2', 17, '#fff1c7', true);
        const slip=uiChild(page,'loot');
        const pic=uiPart(slip,'Picture',Sprite); pic.getComponent(UITransform)!.setContentSize(820,74);
        art.show(pic,'yard/board_loot');
        paintSeal(slip,-360,0,29,'#ffdd97');
        this.awardIcon=uiPart(slip,'Award',Sprite);this.awardIcon.node.setPosition(-360,0);
        onReveal(this.awardIcon.node,.65,.14);
        this.payout=fixedLabel(slip,'Label',18,'#833614',true);this.payout.node.setPosition(-195,0);
        const divider=uiPart(slip,'Divider',Graphics);
        divider.clear(); divider.fillColor=rgba('#975228',.45); divider.rect(-41,-21,2,42); divider.fill();
        this.spoils=fixedLabel(slip,'Label_1',16,'#60311d',true);this.spoils.node.setPosition(171,0);
        this.travel = fixedLabel(page, 'Label_3', 19, '#ffdf8c', true);
        this.nextRule = fixedLabel(page, 'Label_4', 16, '#fff4d9');
        this.bounty=fixedButton(page,'ToggleHunt',()=>{
            if (!s.journey.settlement || this.confirming) return;
            this.accepted=!this.accepted;this.previewNext(false);
        });
        this.bounty.node.setPosition(299,-105);this.bounty.label.fontSize=16;this.bounty.label.lineHeight=21;
        this.rebuild = fixedButton(page, 'RebuildRun', () => {
            if (!s.journey.settlement) return;
            if (!this.confirming) { this.previewNext(true); return; }
            this.restart(); this.close();
        });
        this.advance = fixedButton(page, 'ContinueRun', () => {
            if (this.confirming) { this.previewNext(false); return; }
            if (s.continueJourney(this.accepted)) this.close();
        });
        this.advance.label.fontSize=this.rebuild.label.fontSize=16;
        this.receiptNote=fixedLabel(page,'Label_5',15,'#62331e',true);
        this.overlay.active = false;
        this.update();
        // Returning to the farm must not reopen the growth sheet over the main scene.
        // The shortcut remains the only entry point; this also prevents an empty
        // authored panel from looking like a stuck modal after a resumed save.
    }

    private previewNext(confirming:boolean) {
        const s=this.s, rule=s.contract!;
        this.confirming=confirming;
        // A fast double tap on the first button cannot confirm a reset.
        this.rebuild.node.setPosition(confirming?136:-136,-239);
        this.advance.node.setPosition(confirming?-128:128,-239);
        this.rebuild.updateText(confirming?'确认重开':'从头再来');
        const action=this.accepted?'带悬赏出发':s.circuit===1?'进入无尽':'继续守夜';
        const continueText=!this.accepted && s.watch.hunt.streak?'常规继续 · 结束连胜':`${action} · 第 ${s.wave} 波`;
        this.advance.updateText(confirming?'取消，返回结算':continueText);
        const breeder=s.chickens.find(c=>c.breeder && c.type==='adult');
        // Rebuilding returns worn pieces to the bag before replacing the guard lineup.
        const gear=s.towers.reduce((n,t)=>n+(t.gear?.filter(Boolean).length||0),s.bag.reduce((n,count)=>n+count,0));
        const keep=`重开保留：农场 Lv.${s.farm.level} · 鸡窝 ${s.nestCapacity} 位 · 孵化器 Lv.${s.incubatorLevel} · 装备 ${gear} 件 · ${breeder?'种鸡「'+nickname(breeder)+'」':'未留种'}`;
        const next=s.farm.level===MAX_LEVEL ? `传承声望 ${s.farm.reputation}/${LEGACY_COST}，备战时到「成长」查看`
            : `守住第 ${s.wave+4} 波得史诗${circuitPrize(s.circuit).name}，每 5 波换规则`;
        const choice=confirming?'重开清空本局金币、阵容、强化和加固，图鉴与孵化保底保留。':`继续守夜保留阵容和强化 · ${next}`;
        this.receiptNote.color=hexColor(confirming?'#912b16':'#62331e');
        this.receiptNote.string=`${choice}\n${keep}`;
        this.bounty.node.active=!confirming;
        this.bounty.updateText(this.accepted?'已接悬赏 · 可取消\n本轮额外挑战':`加接五波悬赏\n额外星砂 +${HUNT_PAY}～${HUNT_PAY+GOAL_PAY}`);
        this.bounty.updateBg(this.accepted?'#9c411f':'#295472');
        this.travel.node.setPosition(confirming?0:-100,-89);this.nextRule.node.setPosition(confirming?0:-100,-119);
        this.travel.string=`无尽 ${s.circuit} · ${s.region.name} · ${rule.name}   ${rule.benefit} / ${rule.cost}`;
        this.travel.fontSize=this.travel.string.length>30?15:17;
        this.nextRule.string=confirming?'重开会结束本次连胜，历史纪录保留':this.accepted
            ? `次夜起有护旗精英 · 第 3、5 夜有风暴 · ${huntGoal(s.circuit)}再得 ${GOAL_PAY} 星砂`
            : `默认常规 · 悬赏守满五波 +${HUNT_PAY} 星砂，${huntGoal(s.circuit)}再 +${GOAL_PAY}`;
    }
    private showReport(back:Node|null,previous:boolean) {
        const s=this.s,book=s.reports;
        this.reportBack=back;
        this.previous=previous && !!book.previous;
        const v=this.previous?book.previous!:book.current;
        const missing=!back && previous && !book.previous;
        const end=missing?s.wave-1:this.previous?book.current.from-1:Math.max(v.from,s.wave-(s.waveState==='prepare'?1:0));
        const hasCurrent=s.waveState!=='prepare' || s.wave>book.current.from;
        const canToggle=back===this.profile && !!book.previous && hasCurrent;
        const caption=!this.previous && s.waveState==='over'?'失守复盘':this.previous?'守夜战报':'本段战况';
        let receipt='';
        if (!back) {
            receipt=`首领宝箱 ×${s.chests}  ·  ${s.chestGold}G  ·  ${s.chestXP} 经验`;
            if (s.watch.last>=0 && s.wave%5===1) receipt+='    已入袋：'+prize(s.wave-1,s.watch.last).text;
            if (s.farmRouteReceipt) receipt += `\n${s.farmRouteReceipt}`;
        }
        const stars=end<=STORY_WAVES && end%5===0 && this.previous ? s.watch.hunt.stars[end/5-1] : 0;
        const title=stars ? `${caption} · 本章最佳 ${'★'.repeat(stars)}` : caption;
        this.report.display(v,end,title,receipt,canToggle,this.previous,s.farm.level,missing);
        this.show(this.report.node);
    }
    private showSettlement() {
        this.finalReport.node.active=!!this.s.reports.previous;
        const s=this.s, receipt=s.journey.settlement!, wave=s.wave-1;
        const story=wave===STORY_WAVES;
        this.headline.string=story?'六章通关 · 小鸡都回家了':`无尽第 ${circuit(wave)} 轮守住了 · ${chapter(wave).name}`;
        this.runBadge.string=`第 ${wave} 波`;
        const h=s.watch.hunt;
        this.accepted=false;
        const medals=`六章摘星 ${h.stars.reduce((a,b)=>a+b,0)}/18`;
        this.trophies.string=h.best
            ? `${medals}  ·  悬赏 ${h.wins} 胜  ·  连胜 ${h.streak} / 最佳 ${h.longest}  ·  最远第 ${h.best} 轮`
            : `${medals}    ·    首次悬赏待挑战，守满五波记录首胜`;
        this.trophies.fontSize=this.trophies.string.length>48?14:16;
        const best=wave>receipt.previousBest?'刷新纪录':`最高 ${s.farm.bestWave} 波`;
        this.record.string=(receipt.chests?`首领宝箱 ×${receipt.chests}   ·   `:'')+`${best}   ·   鸡舍 ${Math.ceil(s.coopHp)}/${s.coopMaxHp}   ·   鸡群 ${s.chickens.length} 只   ·   护卫 ${s.towers.length} 位`;
        this.record.string += `\n${runInsight(s.reports.previous || s.reports.current)}`;
        if (s.farmRouteReceipt) this.record.string += `\n${s.farmRouteReceipt}`;
        const finalChapter=CHAPTERS[CHAPTERS.length-1];
        const reward=story ? (receipt.first ? `首通 · ${finalChapter.prize}` : '') : `史诗${circuitPrize(circuit(wave)).name}`;
        const gold=(story?CLEAR_GOLD:0)+receipt.chests*CHEST_GOLD, xp=(story?CLEAR_XP:0)+receipt.chests*CHEST_XP;
        this.payout.string=gold || xp ? `奖励  +${gold}G  ·  +${xp} 经验` : '守夜奖励已入袋';
        const trial=s.watch.last>=0?prize(wave,s.watch.last).text:'';
        const bonus=h.last?` · 悬赏 +${h.last} 星砂${h.last>HUNT_PAY?'（加赏达成）':''}`:'';
        const earned=[reward+bonus,trial].filter(Boolean);
        this.spoils.string=earned.join('\n') || '主线已通关 · 首通奖励已领取';
        this.art.show(this.awardIcon,story ? receipt.first?'yard/gear_lion':'yard/card_purse':
            'yard/gear_'+circuitPrize(circuit(wave)).icon);
        this.previewNext(false);
        this.art.show(this.mural,'yard/board_homecoming');
        this.show(this.settlement);
        this.save.flush();
    }
    private show(node: Node): void {
        this.settlement.active = node === this.settlement;
        this.profile.active = node === this.profile;
        this.report.node.active = node === this.report.node;
        this.draft.active = node === this.draft;
        this.overlay.active = true;
    }
    private close(): void {
        Sfx.playButton();
        this.overlay.active = false;
        this.save.flush();
        this.update();
    }
    public openLife(page:number,id=0,back?:()=>void) {
        if(this.s.farm.level<FRIENDS || (this.open && !this.profile.active))return;
        const profile=this.open;
        if (!this.life) this.life=new LifeView(this.overlay,this.s,this.save,this.art);
        this.show(this.life.node);
        this.life.open(page,id,()=>{
            this.overlay.active=false;
            if (profile) this.showProfile(false);else back?.();
        });
    }
    private showProfile(resumed: boolean): void {
        if (this.open) return;
        const s = this.s, f = s.farm;
        this.reportButton.node.active=!!s.reports.previous || s.wave>s.reports.current.from || s.waveState!=='prepare';
        this.diary.node.active=f.level>=FRIENDS;
        this.diary.updateText(reunionDue(s)?'归巢之约  ›':'农场手记  ›');
        this.profileTitle.node.setPosition(this.diary.node.active?-18:0,255);
        this.art.show(this.house, skinKey(s.pass.skin,f.tier));
        const next = COOPS[f.tier + 1];
        const xp = f.level === MAX_LEVEL ? '已满级' : `经验 ${f.xp} / ${xpFor(f.level)}`;
        this.profileTitle.string = `${resumed ? '上次进度' : '农场成长'} · ${THEMES[s.pass.skin-1]?.house || COOPS[f.tier].name}  Lv.${f.level}`;
        this.nextHouse.node.parent!.active=!!next;
        if (next) {
            this.art.show(this.nextHouse,'yard/house_'+(f.tier+1));
        }
        const full=f.level===MAX_LEVEL;
        meter(this.progressMeter,full?f.reputation/LEGACY_COST:f.xp/xpFor(f.level),350,'#61c583');
        this.summary.string=full?`第 ${f.generation+1} 代  ·  ${PATHS[f.path]}  ·  声望 ${f.reputation} / ${LEGACY_COST}`:
            `${xp}    ·    ${next ? `Lv.${next.level} 解锁${next.name}` : '已解锁全部基础鸡舍'}`;
        this.benefit.string=full?'满级经验等额转为声望，传承后仍为 Lv.30':'升级 +30 耐久、开局 +5G    ·    重建保留鸡窝与孵化器';
        this.history.string = `最高守住 ${f.bestWave} 波     孵化 ${f.hatched} 只     击退 ${f.bosses} 位首领`;
        BREED_KEYS.forEach((k, i) => {
            const count = s.chickens.filter(c => c.breed === k).length;
            this.birds[i].string = `${BREEDS[k].name} · ${f.discovered.includes(k) ? count + ' 只' : '未发现'}\n基础蛋价 ${s.eggPrice(k)}G`;
        });
        const perks = PERK_KEYS.filter(k => s.perks[k]).map(k => `${PERKS[k].name} ×${s.perks[k]}`);
        this.active.string = `第 ${s.wave} 波 · 本局强化${perks.length > 6 ? '（全部见工坊）' : ''}\n` + (perks.length ? [perks.slice(0, 3), perks.slice(3, 6)].filter(row => row.length).map(row => row.join('    ')).join('\n') : '第 7 波首次三选一，第 9 波起每 3 波一次');
        const goal=nextUnlock(s);
        let remaining = -f.xp;
        if (goal) for (let lv=f.level;lv<goal.level;lv++) remaining+=xpFor(lv);
        const outlook=goal ? `再获 ${remaining} 经验升至 Lv.${goal.level} · 开放${goal.name}`
            : `鸡窝 ${s.chickens.length}/${s.nestCapacity} 只 · 科技可永久扩建    仅剩 1 只鸡时可去集市配货`;
        this.footer.string = `${outlook}\n${this.save.status}  ·  ${s.waveState === 'over' ? (s.canRunErrand ? '失守后可接支线自救' : '鸡舍已失守，返回后可重建') : '查看期间战斗暂停'}`;
        const canBuild=f.level>=PROJECTS.nursery.levels[0];
        this.build.node.active=canBuild;
        const max=f.level===MAX_LEVEL;
        this.inherit.node.active=max;
        this.build.node.setPosition(max?-226:-121,-244);
        this.back.node.setPosition(max?226:canBuild?121:0,-244);
        if (max) this.footer.string=`${s.legacyBlock || '可传承 · 选择下一代的经营方向'}    ·    ${this.save.status}`;
        if (reunionDue(s) && s.waveState!=='over' && s.chickens.length) this.history.string=promiseText(s);
        this.back.updateText(resumed && s.waveState !== 'over' ? '继续守护' : '返回农场');
        this.show(this.profile);
    }
    /** The village shortcut is created only after the social stage is unlocked. */
    public bindVillage(open:()=>void): void {
        this.villageOpen=open;
        this.ensureVillageLocator();
    }
    private ensureVillageLocator(): void {
        if (this.villageLocator || !this.villageOpen || !socialStageUnlocked(this.s)) return;
        this.villageLocator=shortcut(this.shortcuts,this.art,'atlas','VillageLocator',604,312,52,80,this.villageOpen);
        this.villageLocator.label.string='村庄\n自家';
        this.villageLocator.label.fontSize=14;
        this.villageLocator.label.lineHeight=17;
        this.villageLocator.label.node.setPosition(0,-17);
        const icon=this.art.sprite(this.villageLocator.node,'VillageIcon',30);
        icon.node.setPosition(0,17);
        this.art.show(icon,'yard/board_icon_barn');
    }
    private refreshVillageLocator(): void {
        this.ensureVillageLocator();
        if (this.villageLocator) this.villageLocator.node.active=socialStageUnlocked(this.s);
    }

    public update(dt=0): void {
        this.refreshVillageLocator();
        if (this.open) this.life?.update(dt);
        const s = this.s, f = s.farm;
        const progress = `${f.level}:${f.xp}:${f.reputation}:${this.save.status}`;
        if (progress !== this.lastProgress) {
            this.lastProgress = progress;
            const goal = xpFor(f.level);
            const status = this.save.status.includes('失败') || this.save.status.includes('不可用')
                ? this.save.status : f.level === MAX_LEVEL ? `声望 ${f.reputation}` : `${f.xp}/${goal} 经验`;
            this.badge.updateText(status===this.save.status ? status : `Lv.${f.level}  ${status.replace(' 经验','')}`);
            const g = this.bar;
            g.clear(); g.fillColor = hexColor('#102d27'); roundRect(g, -79, -15, 158, 7, 2); g.fill();
            const ratio = f.level === MAX_LEVEL ? Math.min(1,f.reputation/LEGACY_COST) : f.xp / goal;
            if (ratio > 0) {
                g.fillColor = hexColor('#ffd261'); roundRect(g, -79, -15, 158 * ratio, 7, 2); g.fill();
            }
        }
        if (this.open) return;
        if (s.journey.settlement) {
            this.showSettlement();
        } else if (s.chestReady) {
            this.showReport(null,s.waveState==='prepare' && s.wave%5===1);
        } else if (s.choices.length) {
            this.draftTitle.string = `第 ${s.wave - 1} 波守住了 · 三选一`;
            s.choices.forEach((key, i) => {
                this.art.show(this.emblems[i],EMBLEMS[key]);
                this.cards[i].updateText(PERKS[key].name);
                this.details[i].string = PERKS[key].detail;
            });
            this.show(this.draft);
        }
    }
}
