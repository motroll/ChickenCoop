import { UI, styleLabel, gameButton, gameLabel, ACTION } from './UIKit';
import { access as manorAccess } from './Manor';
import { GearFlight } from './GearFlight';
import { AWAKEN, castAwake, RECOVERY, RESIST_WAVE } from './Awakening';
import { ink, medallion, meter, ribbon } from './MarketArt';
import { skinKey } from './HarvestPass';
import { onPad } from './Trails';
import { JOBS } from './Estate';
import { farmAccess, firstVillageHint, growthStageUnlocked, growthUpgradeComplete, openingDefenseOnly, openingGrowthLocked, openingSkillsLocked, rookieTowerLock, SIMPLE_TOWERS, UNLOCK, lessonStage, airCover, openingMove, openingSpot, xpToLevel } from './Rookie';
import { BASE_HP, coverRange, protector, guardHP, repairPrice, salvage } from './Siege';
import { partners, teamFor, teammate, TEAM_LEVEL, shielded } from './Teamwork';
import { bondFor, BOND_RADIUS, paired, partner } from './Seasons';
import { ALTERNATE, MASTERY_SKILL, EVOLUTION } from './Growth';
import { BlockInputEvents, Graphics, Label, Node, Sprite, UITransform, Vec3, tween } from 'cc';
import { CONFIG } from './Config';
import { dailyDrawerState, drawerEntriesFor, MenuKey, NAV, nextDrawerUnlock } from './Nav';
import { dailyNeedsAttention, readyCount, todayTask } from './Daily';
import { GuardArt, guardFrame } from './GuardArt';
import { Sfx } from './Sfx';
import { Sim } from './Sim';
import { Tower, TowerType } from './Types';
import { onReveal, reveal, UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { isPrefabNode, PrefabUI, uiChild, uiPart, placeRuntime, runtimeGraphics } from './PrefabUI';
import { hexColor, rgba, roundRect } from './Utils';
import { board, paintSign } from './FarmBoard';
import { countdown, isOpenDay, opensIn } from './Cockfight';

export type PanelTab = 'poultry' | 'defense' | 'tech' | 'farm';
interface Offer {
    title: string;
    detail: string;
    price?: number;
    mealWave?: number;
    eggCost?: number;
    blocked?: string;
    guard?: TowerType;
    batch?: {
        limit: number;
        unit: string;
        effect: (count: number) => string;
        stock?: ReturnType<Sim['saleStock']>;
    };
    action: (count: number) => void;
}
const TYPES: TowerType[] = ['trap', 'popcorn', 'slingshot', 'tesla', 'laser', 'frost', 'bull', 'fox'];
const GOODS = {
    SellEggs: 'board_market_eggs', Hatch: 'board_market_hatch', SellChicks: 'chick_common', Raise: 'board_market_raise',
    SellAdult: 'hen_common', Feed: 'board_market_feed', Incubator: 'board_market_incubator', Auto: 'board_market_auto',
    Repair: 'board_market_repair', Fortify: 'board_market_fortify', TechFeed: 'board_market_feed', ExpandNest: 'board_market_expand',
} as const;


// Top row of the farm drawer and the pitch between rows; both match the
// authored Menu_* slots in Panels.prefab so the panel stays editable there.
const DRAWER_TOP = 184;

function sign(n: Node, id: string, w: number, h: number, title: string, color: string, click: () => void) {
    return uiButton(n, id, w, h, title, color, click, paintSign);
}

function text(parent: Node, value: string, x: number, y: number, size = 14, color = '#fff3d6', bold = false, left = false): Label {
    // Static copy is authored as uniquely named Label nodes in Panels.prefab.
    // The coordinate key keeps dynamic values bound to the same editable node.
    const key = `Text_${Math.round(x * 10)}_${Math.round(y * 10)}_${size}`;
    const authored = parent.getChildByName(key);
    const label = authored?.getComponent(Label) || uiLabel(parent, value, size, color, bold);
    label.string = value;
    // Labels that exist in a screen prefab are fully editable in Cocos.  Do
    // not put their position, size, font or color back from runtime code.
    // Newly-created labels still receive the old defaults below.
    if (!authored) {
        label.fontSize = size;
        label.lineHeight = size + 4;
        label.color = hexColor(color);
        label.isBold = bold;
        if (left) {
            label.node.getComponent(UITransform)!.setAnchorPoint(0, .5);
            label.horizontalAlign = Label.HorizontalAlign.LEFT;
        }
        placeRuntime(label.node,x, y);
    }
    return label;
}

/** Hover only inspects. A click runs a free action or opens its quote. */
export class Panels {
    public readonly root: Node;
    public activeTab: PanelTab = 'poultry';
    public selectedTowerId: number | null = null;
    private buildType: TowerType | null = null;
    private moveButton: UIButton;
    private backButton: UIButton;
    private teamRepair: UIButton;
    public moving: Tower | null = null;
    private hovered?: Node;
    private savedTip: {title: string; detail: string; error: boolean};
    private pending: { offer: Offer; read: () => Offer; count: number } | null = null;
    private picker: Node;
    private amount: Label;
    private steps: {button: UIButton; x: number; compactX?: number; next: (n: number, max: number) => number}[] = [];
    private tabs = new Map<PanelTab, UIButton>();
    /** Original prefab slots are retained so visible tabs can be re-centered as a group. */
    private authoredTabs = new Set<PanelTab>();
    private tabSlots = new Map<PanelTab, { x: number; y: number }>();
    private views = new Map<PanelTab, Node>();
    private rows = new Map<TowerType, { button: UIButton; price: Label }>();
    private tags=new Map<string,UIButton>();
    private activeTag?:UIButton;
    private highlight(key?:string) {
        const next=key && this.tags.get(key);
        if (next===this.activeTag) return;
        this.activeTag?.mark(false);
        this.activeTag=next;
        next?.mark(true);
    }
    private tipTitle: Label;
    private tipBody: Label;
    private cancelBuild: UIButton;
    private dialog: Node;
    private question: Label;
    private balance: Label;
    private instructions: Label;
    private welcome: Node;
    private finger: Node;
    private step: Label;
    private skip: UIButton;
    private guardNote: Label;
    private gearButton: UIButton;
    private awaken:UIButton;
    private mode:UIButton;
    private chargeBar:Graphics;
    private chargeKey='';
    private stage=0;
    private access=0;
    private openingPhase=-1;
    private panelLayoutKey='';
    private shelves:Node[];
    private stockArt=new Map<string,Node>();
    private gearFlight:GearFlight;
    private screen: Node;
    private receipt:Node;
    private receiptValue:Label;
    private receiptCoin:Node;
    private paidAt=0;
    private status: Label;
    private timers: Label;
    private feedBtn: UIButton;
    private meal: UIButton;
    private quoteTitle: Label;
    private confirm: UIButton;
    private eggSale: UIButton;
    private auto: UIButton;
    private incubator: UIButton;
    private expansion: UIButton;
    private nestInfo: Label;
    public openGear?: (id: number) => void;
    /** 农场抽屉：一个入口收拢图鉴/工坊/跑腿/冒险/手记/赛季，按等级逐项开放。 */
    public openMenu?: (key: MenuKey) => void;
    public openManor?:()=>void;
    /** 清空存档（含农场等级与全部元进度），由 Game 提供实现。 */
    public onWipe?: () => void;
    private wipeButton?: UIButton;
    private wipeArmed = 0;
    private menuStates = new Map<MenuKey, Label>();
    private menuGate = new Map<MenuKey, () => { open: boolean; state: string }>();
    private destinations = new Map<MenuKey, Sprite>();
    private locks = new Map<MenuKey, Node>();
    private loginDot: Node;
    private freshTags = new Map<MenuKey, Node>();
    private freshOpen = new Set<MenuKey>();
    private menuWasOpen = new Map<MenuKey, boolean>();
    private drawerRows = new Map<MenuKey, Node>();    /** 固定布局由 Panels.prefab 管理，运行时只负责显隐和文案。 */
    private drawerOrder: MenuKey[] = [];
    private drawerSpecs: [MenuKey,string][] = [];
    private drawerView?: Node;
    private farmDropdown?: UIButton;
    private farmDropdownOpen = false;
    private hpValue:Label;
    private farmHP:Graphics;
    private techHouse:Sprite;
    private lastHP='';
    private counters:Label[]=[];
    private quotePic:Sprite;
    private inspector: Node;
    private inspectTitle: Label;
    private ranks: {pic:Sprite; tag:Label; level:number}[] = [];
    private inspectStats: Label;
    private paths:UIButton[]=[];
    private pathNote:Label;
    private nextPath=false;
    private upgrade: UIButton;
    private sell: UIButton;
    private repairGuard: UIButton;
    private costs = new Map<Label, () => number>();
    private guardPage = 0;
    private guardPages: UIButton[] = [];
    private prevLevel = -1;
    private prevCount = -1;
    private prevGold = -1;
    private prevIncubator = -1;
    public get modalOpen(): boolean { return this.pending !== null; }
    public get pendingGuard() { return this.buildType; }
    public get placing(): boolean { return this.buildType !== null; }

    constructor(parent: Node, private sim: Sim, private art: GuardArt, dialogs = parent) {
        this.screen = PrefabUI.mount(parent, 'Panels');
        this.root = uiChild(this.screen, 'PanelFrame');
        const titles: Record<PanelTab, string> = { poultry: '养鸡', defense: '护卫', tech: '科技', farm: '农场' };
        (Object.keys(titles) as PanelTab[]).forEach((key) => {
            if (this.root.getChildByName(`Tab_${key}`)) this.authoredTabs.add(key);
            const tab = uiButton(this.root, `Tab_${key}`, 56, UI.height.compact, titles[key], ACTION.info, () => this.switchTab(key),ribbon);
            this.tabSlots.set(key, { x: tab.node.position.x, y: tab.node.position.y });
            // Tabs are the chrome of the panel, not part of any page body.  The
            // farm page has an authored 242x560 Sprite and is created after the
            // tabs in the prefab, so normal sibling ordering lets that Sprite
            // cover the tab strip.  Keep the tab strip explicitly above all
            // page content; this also makes later prefab edits safe.
            this.tabs.set(key, tab);
            // View_* 的尺寸属于页面布局，统一以 Panels.prefab 为准。
            // 这里不能再把旧的运行时尺寸写回去，否则在 Cocos 中调整 prefab
            // 后，实例化时又会被代码覆盖，表现为切换页面尺寸不一致。
            const view = uiNode(`View_${key}`, this.root);
            this.views.set(key, view);
        });
        this.loginDot = uiNode('LoginDot', this.tabs.get('farm')!.node);
        placeRuntime(this.loginDot,22, 18);
        const dot = this.loginDot.getComponent(Graphics) || (this.loginDot.getComponent(Sprite) ? null : this.loginDot.addComponent(Graphics));
        if (dot) {
            dot.clear();
            dot.fillColor = hexColor(UI.color.text); dot.circle(0, 0, 8); dot.fill();
            dot.fillColor = hexColor(UI.color.danger); dot.circle(0, 0, 6.5); dot.fill();
        }
        this.createGuards(this.views.get('defense')!);
        this.createFarm(this.views.get('poultry')!);
        this.createTech(this.views.get('tech')!);
        this.createDrawer(this.views.get('farm')!);
        this.createInspector();
        // The prefab interleaves Tab_x and View_x nodes.  Cocos UI ordering is
        // sibling based for these Sprite batches, so explicitly move the tab
        // strip to the end after all page content has been mounted.  This is
        // more reliable than zIndex alone and prevents View_farm's panel skin
        // from tinting or covering the tabs.
        for (const key of ['poultry', 'defense', 'tech', 'farm'] as PanelTab[]) {
            this.tabs.get(key)!.node.setSiblingIndex(this.root.children.length - 1);
        }
        this.welcome=uiNode('FirstSteps',this.screen,576,64);
        if (!this.welcome.getComponent(Sprite)) paintSign(this.welcome.getComponent(Graphics) || this.welcome.addComponent(Graphics),576,64,UI.color.green,false);
        const coach=art.sprite(this.welcome,'Coach',46);
        placeRuntime(coach.node,-248,0);art.show(coach,'yard/chick_gold');
        this.step=text(this.welcome,'',24,0,UI.font.body);
        placeRuntime(this.step.node,24,0);
        this.finger=uiNode('TutorialHand',this.root);
        const hand = this.finger.getComponent(Graphics) || this.finger.addComponent(Graphics);
        hand.clear();
        hand.fillColor=hexColor(UI.color.gold);hand.strokeColor=hexColor(UI.color.ink);hand.lineWidth=3;
        hand.moveTo(-20,-10);
        for(const [x,y] of [[-20,6],[-12,11],[-4,11],[12,24],[17,20],[7,7],[14,5],[15,-2],[9,-13],[-4,-18]])hand.lineTo(x,y);
        hand.close();hand.fill();hand.stroke();
        this.skip=gameButton(this.screen,'SkipIntro',144,'跳过教学','info',()=>{
            this.sim.rookie.guided=false;
            this.sim.rookie.muted=true;
            this.update();
        },paintSign);
        placeRuntime(this.skip.node,-472,-304);
        // Keep a visible gap between the skip button and the coach strip.  The
        // prefab used several competing hard-coded positions for FirstSteps.
        const skipT=this.skip.node.getComponent(UITransform)!;
        const tipT=this.welcome.getComponent(UITransform)!;
        this.welcome.setPosition(
            this.skip.node.position.x+skipT.contentSize.width/2+14+tipT.contentSize.width/2,
            this.skip.node.position.y
        );
        this.guardNote=text(this.views.get('defense')!,'',0,-89,14,'#ffdfa1');
        styleLabel(this.guardNote,UI.font.note,UI.color.sub);
        this.teamRepair = sign(this.screen,'RepairFormation',216,56,'',ACTION.secondary,()=>{
            if (this.modalOpen || this.placing || !this.sim.arranging) return;
            const before=this.sim.gold;
            const quote = this.sim.repairQuote();
            if (quote.cost > this.sim.gold) {
                this.sim.addFloatText(`还差 ${quote.cost-this.sim.gold}G，可单独抢修`,235,-190,'#ffce88',15);
            } else if (this.sim.repairFormation()) {
                this.paid(before);this.update();
            }
        });
        placeRuntime(this.teamRepair.node,253,-222);
        placeRuntime(this.teamRepair.label.node,16,0);
        const kit = art.sprite(this.teamRepair.node,'RepairKit',34);
        placeRuntime(kit.node,-79,0); art.show(kit,'yard/board_icon_repair');
        const tip = uiNode('Tips', this.root, 222, 116); placeRuntime(tip, 0, -226);
        this.tipTitle = text(tip, '', 0, 41, 15, '#713519', true);
        this.tipBody = text(tip, '', 0, -18, 14, '#542e23');
        this.tipBody.lineHeight = 19;
        this.cancelBuild = sign(tip, 'CancelPlacement', 136, 32, '取消放置', ACTION.info, () => this.selectTower(this.moving?.id ?? null));
        placeRuntime(this.cancelBuild.node, 0, -37);
        // A pooled receipt under the gold counter, away from clickable merchandise and the combo line.
        this.receipt=uiNode('TradeReceipt',this.screen,112,29);
        // TradeReceipt is a runtime toast.  Use the shared graphics helper so an
        // authored Sprite cannot block the receipt face from being drawn.
        const face = runtimeGraphics(this.receipt);
        if (face) {
            face.clear();
            face.fillColor=hexColor('#422718');face.roundRect(-56,-14,112,28,13);face.fill();
            face.strokeColor=hexColor('#f0ba62');face.lineWidth=1.5;face.roundRect(-55,-13,110,26,12);face.stroke();
        }
        this.receiptCoin = uiChild(this.receipt, 'Market_coin');
        this.receiptValue=text(this.receipt,'',10,0,16,'#ffdf85',true);
        this.receipt.active=false;
        this.gearFlight=new GearFlight(parent,art);
        this.createDialog(this.screen);
        this.switchTab('poultry');
        this.update();
    }

    private paid(previous:number) {
        const delta=this.sim.gold-previous;
        if (!delta) return;
        this.paidAt=Date.now();
        this.receiptValue.string=`${delta>0?'+':'−'}${Math.abs(delta)}G`;
        this.receiptValue.color=hexColor(delta>0?'#b4ff9b':'#ffdb89');
        this.receiptValue.fontSize=Math.abs(delta)>=10000?13:16;
        this.receipt.active=true;
        this.animateReceipt();
        reveal(this.receipt,.86);
    }

    private animateReceipt() {
        if (!this.receipt.active) return;
        const age=(Date.now()-this.paidAt)/1000;
        if (age>=1.1) {this.receipt.active=false;return;}
        const jump=Math.sin(Math.min(1,age/.36)*Math.PI);
        this.receiptCoin.setPosition(-39,5*jump);
        this.receiptCoin.angle=18*jump;
        this.receipt.setPosition(-535,253+4*jump);
    }

    private show(title: string, detail: string, error = false): void {
        this.hovered = undefined;
        this.savedTip = {title, detail, error};
        this.paintTip(title, detail, error);
    }

    private paintTip(title: string, detail: string, error = false): void {
        this.tipTitle.string = title;
        this.tipTitle.fontSize=title.length>11?12:title.length>8?13:title.length>6?14:15;
        this.tipTitle.color = hexColor(error ? '#ae271d' : '#713519');
        this.tipBody.string = detail;
        // 行数多的时候自动收一档字号，别顶到下面的取消按钮
        this.tipBody.fontSize = this.placing || detail.length > 34 ? 13 : 14;
        const farm=this.activeTab==='farm';
        this.tipTitle.node.parent.active=!farm;
        if(farm && error)this.sim.addFloatText(detail,180,-160,UI.color.gold,UI.font.note);
        this.tipTitle.node.setPosition(0,41);
        this.tipBody.lineHeight=farm||this.placing?18:19;
        this.tipBody.node.setPosition(0, farm?-33:this.placing ? 1 : -18);
        this.cancelBuild.node.active = this.placing;
    }

    private check(offer: Offer): boolean {
        const cost = offer.price ?? 0;
        if (cost > this.sim.gold) {
            this.show(`金币不足，还差 ${cost - this.sim.gold}G`, `${offer.title} · ${cost}G\n当前余额 ${this.sim.gold}G`, true);
            return false;
        }
        if (offer.blocked || this.sim.waveState === 'over') {
            this.show(offer.title, offer.blocked || '本局已结束，请重新开始', true);
            return false;
        }
        return true;
    }

    private offerButton(parent: Node, key: string, w: number, h: number, color: string,
                        read: () => Offer, paint = paintSign): UIButton {
        const button = uiButton(parent, key, w, h, '', color, () => this.tap(key, read, parent === this.inspector), paint);
        button.node.on(Node.EventType.MOUSE_ENTER, () => {
            if (this.modalOpen || this.placing || !button.node.active) return;
            const offer = read();
            this.hovered = button.node;
            this.highlight(key);
            const icon=this.stockArt.get(key);
            if (icon) reveal(icon,.89);
            this.paintTip(offer.title, offer.detail);
        });
        button.node.on(Node.EventType.MOUSE_LEAVE, () => {
            if (this.hovered !== button.node) return;
            this.hovered = undefined;
            this.highlight();
            const { title, detail, error } = this.savedTip;
            this.paintTip(title, detail, error);
        });
        return button;
    }

    private tap(key: string, read: () => Offer, direct: boolean): void {
        if (this.modalOpen) return;
        this.moving = null;
        this.buildType = null;
        const offer = read();
        this.highlight(key);
        this.refreshRows();
        Sfx.playButton();
        if (!this.check(offer)) return;
        if (direct || (!offer.batch && !offer.price && offer.eggCost === undefined)) {
            const before=this.sim.gold;
            offer.action(1);
            this.paid(before);
            if (direct && this.selectedTowerId !== null) this.showBond();
            this.update();
            return;
        }
        this.pending = { offer, read, count: 1 };
        this.picker.active = !!offer.batch;
        this.art.show(this.quotePic,offer.guard?guardFrame(offer.guard,1):'yard/'+(GOODS[key as keyof typeof GOODS] || 'board_icon_eggs'));
        this.instructions.color=hexColor('#683b22');
        if (offer.batch) {
            this.quoteTitle.string = offer.title;
            this.confirm.updateText(offer.batch.stock ? '确认卖出' : '确认购买');
            this.changeCount(1);
        } else if (offer.eggCost !== undefined) {
            this.quoteTitle.string = '蛋餐助阵';
            this.confirm.updateText('确认开餐');
            this.question.string = `第 ${offer.mealWave} 波 · ${offer.eggCost} 枚普通蛋`;
            this.balance.string = `普通蛋  ${this.sim.mealEggs}  →  ${this.sim.mealEggs - offer.eggCost}`;
            this.instructions.string = '本波护卫基础伤害 +10%，与喂蛋取高值。';
        } else {
            this.quoteTitle.string = offer.title;
            this.confirm.updateText('确认购买');
            this.question.string = `花费  ${offer.price} G`;
            this.balance.string = `当前 ${this.sim.gold}G     购买后 ${this.sim.gold - offer.price}G`;
            this.instructions.string = offer.guard ? '确认后点选农场空地，放置成功才扣款。' : key==='ExpandNest' ? `鸡位  ${this.sim.nestCapacity} → ${this.sim.nextNest?.capacity}  ·  重建保留` : offer.detail.split('\n')[0];
        }
        this.dialog.active = true;
    }

    private closeDialog(): void {
        this.pending = null;
        this.dialog.active = false;
        this.picker.active = false;

    }

    private changeCount(value: number): void {
        const order = this.pending;
        if (!order?.offer.batch) return;
        const {limit, unit, effect, stock} = order.offer.batch;
        const n = order.count = Math.max(1, Math.min(limit, value));
        const compact = limit <= 10;
        this.amount.node.setPosition(compact ? -42 : -63, 0);
        this.amount.string = limit === 1 ? `可选 1 ${unit}` : `${n} / ${limit}`;
        this.amount.fontSize = this.amount.string.length > 9 ? 13 : this.amount.string.length > 7 ? 14 : 17;
        if (limit === 1) this.amount.node.setPosition(0,0);
        for (const {button, next, x, compactX} of this.steps) {
            button.node.active = limit > 1 && (!compact || compactX !== undefined);
            if (!button.node.active) continue;
            button.node.setPosition(compact ? compactX : x,0);
            const target = next(n,limit);
            const enabled = target !== n && target >= 1 && target <= limit;
            button.updateBg(enabled ? ACTION.secondary : ACTION.info);
            button.label.color = hexColor(enabled ? '#fff7dc' : '#d1c0aa');
        }
        const change = stock ? stock.totals[n] : -n * order.offer.price;
        this.question.string = stock ? `卖出 ${n} ${unit} · 收入 ${change}G` : `${order.offer.price}G × ${n} ${unit} · 共 ${-change}G`;
        this.balance.string = `金币 ${this.sim.gold}G  →  ${this.sim.gold + change}G`;
        this.instructions.string = effect(n);
        this.instructions.color = hexColor(stock && n > stock.ordinary ? '#aa301f' : '#683b22');
    }

    private buy(): void {
        const order = this.pending;
        if (!order) return;
        this.closeDialog();
        const current = order.read();
        const {count, offer} = order;
        if (!this.check(current)) return;
        if (offer.batch) {
            const a = offer.batch, b = current.batch;
            // Do not substitute a different hen or egg if the inventory changed.
            if (!b || count > b.limit || a.effect(count) !== b.effect(count) ||
                a.stock?.totals[count] !== b.stock?.totals[count] ||
                a.stock?.ids.slice(0,count).some((id,i) => id !== b.stock?.ids[i])) {
                this.show('数量或库存已变化', '请重新选择数量', true);
                return;
            }
        }
        if (current.title !== offer.title || current.price !== offer.price || current.mealWave !== offer.mealWave || current.eggCost !== offer.eggCost) {
            this.show('商品已变化', '请重新选择', true);
            return;
        }
        const before=this.sim.gold;
        current.action(count);
        this.paid(before);
        this.update();
    }

    private createDialog(parent: Node): void {
        this.dialog = uiNode('ConfirmPurchase', parent, 1280, 720);
        if (!this.dialog.getComponent(BlockInputEvents)) this.dialog.addComponent(BlockInputEvents);
        const g = this.dialog.getComponent(Graphics) || (this.dialog.getComponent(Sprite) ? null : this.dialog.addComponent(Graphics));
        if (g) {
            g.clear();
            g.fillColor = rgba('#061924', .61);
            g.rect(-640, -360, 1280, 720); g.fill();
        }
        // 弹窗投影：三层渐深的圆角矩形模拟软阴影，让报价单从面板上浮起来
        const shade = uiNode('QuoteShadow', this.dialog, 520, 352);
        const sg = shade.getComponent(Graphics) || (shade.getComponent(Sprite) ? null : shade.addComponent(Graphics));
        if (sg) {
            sg.clear();
            for (let i = 0; i < 3; i++) {
                sg.fillColor = rgba('#04120c', .12 + i * .1);
                roundRect(sg, -246 + i * 3, -172 + i * 2 - 6, 492 - i * 6, 324 - i * 4, 22 - i * 3);
                sg.fill();
            }
        }
        const sheet = board(this.dialog, this.art, 'Quote', 'quote', 0, 0, 492, 324, 'deep');
        this.quoteTitle = text(sheet, '', 0, 134, 21, '#ffe39b', true);
        medallion(sheet,-144,55,43,'#ffde97');
        this.quotePic=this.art.sprite(sheet,'Product',74);placeRuntime(this.quotePic.node,-144,56);
        onReveal(this.quotePic.node,.8,.04);
        this.question = text(sheet, '', 45, 72, 20, '#ffdf83', true);
        this.balance = text(sheet, '', 45, 40, 16, '#d9f5d1');
        const slip=uiNode('OrderSlip',sheet);
        const slipGraphics=slip.getComponent(Graphics) || (slip.getComponent(Sprite) ? null : slip.addComponent(Graphics));
        if (slipGraphics) {
            slipGraphics.clear();
            slipGraphics.fillColor=hexColor('#ffe8b7');roundRect(slipGraphics,-209,-72,418,44,9);slipGraphics.fill();
        }
        // 隐藏批量购买的效果提示条，保留数量、金额和确认操作。
        slip.active=false;
        this.instructions = text(sheet, '', 0, -50, 14, '#683b22',true);
        this.instructions.node.active=false;
        this.picker = uiNode('Quantity', sheet, 400, 42);
        placeRuntime(this.picker,0, -4);
        this.amount = text(this.picker, '', -63, 0, 17, '#ffde91', true);
        const step = (id: string, x: number, width: number, label: string, next: (n: number, limit: number) => number, compactX?: number) => {
            const button = sign(this.picker, id, width, 38, label, ACTION.secondary, () => {
                const order = this.pending;
                if (!order?.offer.batch) return;
                const limit = order.offer.batch.limit, value = next(order.count,limit);
                if (value >= 1 && value <= limit) this.changeCount(value);
            });
            this.steps.push({button,next,x,compactX});
        };
        step('MinusTen', -173, 49, '−10', n => Math.max(1,n-10));
        step('MinusOne', -125, 42, '−', n => n-1, -108);
        step('PlusOne', 0, 42, '+', n => n+1, 24);
        step('PlusTen', 49, 49, '+10', (n,max) => Math.min(max,n+10));
        step('SetTen', 105, 54, '选 10', () => 10);
        step('SetMax', 167, 60, '最大', (_,max) => max, 99);
        placeRuntime(sign(sheet, 'Cancel', 156, 42, '取消', ACTION.info, () => this.closeDialog()).node,-90, -109);
        this.confirm = sign(sheet, 'Confirm', 156, 42, '确认购买', ACTION.secondary, () => this.buy());
        placeRuntime(this.confirm.node,90, -109);
        this.dialog.active = false;
    }

    private createGuards(view: Node): void {
        this.guardPages = ['基础护卫', '进阶护卫'].map((title, index) => {
            const tab = sign(view, 'GuardPage_' + index, 108, 34, title, ACTION.info, () => {
                this.guardPage = index;
                this.switchTab('defense');
            });
            return tab;
        });
        TYPES.forEach(type => {
            const def = CONFIG.TOWERS[type];
            const button = this.offerButton(view, `Card_${type}`, 222, 64, ACTION.secondary, () => {
                const price = this.sim.guardCost(type);
                const openingLock = rookieTowerLock(this.sim,type);
                const locked = !!openingLock || this.sim.farm.level < (def.unlock || 1);
                const full = this.sim.towers.length >= CONFIG.GUARD_LIMIT;
                const hint = full ? "已满编，可升级或拆除护卫" : openingLock || (locked ? `农场 ${def.unlock} 级解锁 · ${price}G` : `${Number(this.sim.intervalFor(def).toFixed(2))} 秒/次 · 第 4 只起 +25%`);
                return {
                    title: def.name, price: locked || full ? undefined : price, guard: type, blocked: locked || full ? hint : '',
                    detail: `${type==='bull'?'破甲 · 替近邻挡 60% 爪伤':def.desc}\n伤害 ${this.sim.damageFor(def)} · 范围 ${this.sim.rangeFor(def)} · 耐久 ${BASE_HP[type]}\n${hint}`,
                    action: () => {
                        this.buildType = type;
                        const spot=openingSpot(this.sim);
                        const tip=spot?.type===type?'点金色标记，或自选空地':`靠近${CONFIG.TOWERS[partner(type)].name} · 距离 ≤ ${BOND_RADIUS}`;
                        this.show(`待放置 · ${def.name}`, `${tip}\n放置成功扣 ${price}G`);
                    },
                };
            }, ink);
            this.tags.set(`Card_${type}`,button);
            this.stockArt.set(button.node.name, uiChild(button.node, 'Guard_' + type));
            button.updateText(def.name);
            const price = uiPart(button.node, 'Market_price/Price', Label);
            this.rows.set(type, { button, price });
        });
    }

    private refreshRows(): void {
        const stage=lessonStage(this.sim);
        this.guardPages.forEach(b=>b.node.active=stage>=4);
        this.guardPages.forEach((b, i) => {
            const active = i === this.guardPage;
            b.updateBg(active ? ACTION.primary : ACTION.info);
            // 预制体按钮的底色不能在运行时改，页签选中态靠描边和金色文字表达。
            b.label.color = hexColor(active ? UI.color.gold : UI.color.text);
            b.mark(active);
        });
        if (stage<4) this.guardPage=0;
        this.prevLevel = this.sim.farm.level;
        if (this.prevCount !== this.sim.towers.length && this.savedTip?.title === `护卫 ${this.prevCount}/${CONFIG.GUARD_LIMIT}`) {
            this.savedTip.title = `护卫 ${this.sim.towers.length}/${CONFIG.GUARD_LIMIT}`;
            if (!this.hovered) this.tipTitle.string = this.savedTip.title;
        }
        this.prevCount = this.sim.towers.length;
        this.rows.forEach(({ button, price }, type) => {
            const def = CONFIG.TOWERS[type];
            // Shelf position is independent of farm level: the wave 3 guide needs Tesla on page 1.
            const index=TYPES.indexOf(type);
            button.node.active = Math.floor(index/5) === this.guardPage && (openingGrowthLocked(this.sim) ? SIMPLE_TOWERS.includes(type) : stage>=3 || index<stage+2);
            const openingLock = rookieTowerLock(this.sim,type);
            const locked = !!openingLock || this.sim.farm.level < (def.unlock || 1);
            const cost = this.sim.guardCost(type);
            price.string = this.prevCount >= CONFIG.GUARD_LIMIT ? '满编' : locked ? `${def.unlock}级解锁` : `${cost}G`;
            price.color = hexColor(locked || this.prevCount>=CONFIG.GUARD_LIMIT ? '#674932' : this.sim.gold >= cost ? '#653211' : '#b72b20');
        });
        this.costs.forEach((cost, label) => {
            label.color=hexColor(this.sim.gold<cost()?'#b72b20':'#653211');
        });
        this.prevGold = this.sim.gold;
        this.prevIncubator = this.sim.incubatorLevel;
    }

    public place(x: number, y: number): void {
        if (!this.buildType || this.activeTab !== 'defense' || this.modalOpen) return;
        if (this.moving) {
            const t = this.moving;
            if (this.sim.moveGuard(t,x,y)) this.selectTower(t.id);
            else if (!this.sim.canMove(t) || !this.sim.towers.includes(t)) this.switchTab('defense');
            else this.show('换个位置',this.sim.moveError(t,x,y) + '\n原位保留，点空地移防',true);
            return;
        }
        const before=this.sim.gold;
        const def = CONFIG.TOWERS[this.buildType];
        const cost = this.sim.guardCost(this.buildType);
        if (this.sim.towers.length >= CONFIG.GUARD_LIMIT) {
            this.switchTab('defense');
            this.show('已满编', '请先拆除护卫腾出位置', true);
        } else if (this.sim.gold < cost || this.sim.waveState === 'over') {
            this.switchTab('defense');
            this.show('无法放置', '金币不足或本局已结束', true);
        } else if (this.sim.placeTower(x, y, this.buildType)) {
            this.paid(before);
            this.switchTab('defense');
            const t=this.sim.towers[this.sim.towers.length-1];
            const active=paired(t,this.sim.towers);
            const tactic=partners(this.sim,t.type,t,t).length?teamFor(t.type).name:'';
            this.show(tactic?`配合生效 · ${tactic}`:active?`羁绊激活 · ${bondFor(t.type).name}`:`${def.name}已上岗`, `花费 ${cost}G  ·  余额 ${this.sim.gold}G\n${active?'点击护卫查看羁绊效果':'点击场上护卫可升级或拆除'}`);
        } else {
            this.show('这里不能放置', '请换一块空地，尚未扣款', true);
        }
    }

    private item(view: Node, key: keyof typeof GOODS, label: string, read: () => Offer): UIButton {
        const card = uiChild(view, key);
        const { width, height } = uiPart(card, '', UITransform).contentSize;
        const button = this.offerButton(view, key, width, height, ACTION.secondary, read, ink);
        this.tags.set(key, button);
        const goods = uiChild(card, 'Goods');
        this.stockArt.set(key, goods);
        this.art.show(goods.getComponent(Sprite)!, 'yard/' + GOODS[key]);
        if (key === 'Repair' || key === 'Fortify') {
            uiPart(card, 'Effect', Label).string = key === 'Repair'
                ? `耐久 +${CONFIG.REPAIR_HP}` : `上限 +${CONFIG.FORTIFY_HP}`;
        }
        const price = uiPart(button.node, 'Market_price/Price', Label);
        if (key === 'ExpandNest') this.costs.set(price, () => this.sim.nextNest?.price ?? 0);
        else if (key === 'Incubator') this.costs.set(price, () => CONFIG.INCUBATORS[this.sim.incubatorLevel]?.upgradeCost ?? 0);
        else if (key === 'Feed' || key === 'TechFeed') this.costs.set(price, () => CONFIG.FEED_PRICE);
        else if (key === 'Repair') this.costs.set(price, () => CONFIG.REPAIR_PRICE);
        else if (key === 'Fortify') this.costs.set(price, () => this.sim.fortified ? 0 : CONFIG.FORTIFY_PRICE);
        let last = '';
        button.updateText = (value: string) => {
            if (last === value) return;
            last = value;
            const [title, cost] = value.split('\n');
            button.label.string = title; price.string = cost || '';
        };
        button.updateText(label);
        return button;
    }

    private feed(): Offer {
        const s = this.sim;
        return {
            title: '成长饲料', price: CONFIG.FEED_PRICE, detail: '饲养中的小鸡成长速度翻倍\n每份持续 60 秒，可叠加时间',
            blocked: s.chickens.some(c => c.type === 'chick' && c.raising) ? '' : '请先选择「饲养小鸡」',
            batch: { limit: Math.floor(s.gold / CONFIG.FEED_PRICE), unit: '份', effect: n => `成长速度翻倍 · 加速时间增加 ${n} 分钟` },
            action: n => { if (s.buyGrowthFeed(n)) this.show('已投喂', `成长加速时间增加 ${n} 分钟`); },
        };
    }

    private sale(kind: 'egg' | 'chick' | 'adult'): Offer {
        const s = this.sim, stock = s.saleStock(kind);
        const egg = kind === 'egg', chick = kind === 'chick';
        const title = egg ? '卖鸡蛋' : chick ? '卖小鸡' : '卖大鸡';
        const unit = egg ? '枚' : '只', limit = stock.ids.length;
        const rule = egg ? '保留入孵中的蛋' : chick ? '保留锁定和饲养中的小鸡' : '保留锁定大鸡，至少留一只';
        const effect = (n: number) => n > stock.ordinary
            ? `含 ${n-stock.ordinary} ${unit}${egg ? '特殊蛋' : '稀有鸡'} · ${rule}` : `普通${egg ? '蛋' : '鸡'}优先 · ${rule}`;
        const market = egg && s.eggSales > 12 ? `本局已卖 ${s.eggSales} 枚 · 当前蛋价 ${Math.round(s.eggMarketMultiplier * 100)}%\n` : '';
        return {
            title, detail: `可卖 ${limit} ${unit} · 共 ${stock.totals[limit]}G\n${market}${rule}\n${egg && s.farm.path===1 ? '丰收传承：每卖 1 枚蛋额外 +1 能量\n' : ''}点击选择数量，普通${egg ? '蛋' : '鸡'}优先`,
            blocked: limit ? '' : `暂无可卖的${title.slice(1)}\n${rule}`,
            batch: { limit, unit, effect, stock },
            action: n => {
                const gold = s.sellBatch(kind,n);
                if (gold) this.show(title, `卖出 ${n} ${unit}${title.slice(1)} · +${gold}G`);
            },
        };
    }

    private createFarm(view: Node): void {
        const s = this.sim;
        this.status = text(view, '', 0, 211, 14, '#ffda84', true);
        for (let i = 0; i < 4; i++) {
            this.counters.push(uiPart(view, 'Text_' + (-720 + 540 * i) + '_1850_14', Label));
        }
        this.timers = text(view, '', 0, 161, 13, '#d3ecdc');
        this.meal = this.offerButton(view, 'Meal', 222, 36, ACTION.primary, () => ({
            title: '蛋餐助阵', mealWave: s.wave, eggCost: s.mealCost, blocked: s.mealBlock,
            detail: `本波全体护卫基础伤害 +10%\n可用普通蛋 ${s.mealEggs} 枚 · 用 ${s.mealCost} 枚\n保留入孵、配对、招财和凤凰蛋`,
            action: () => { if (s.serveMeal()) this.show('蛋餐已上桌', '本波全体护卫基础伤害 +10%\n下一波可再做'); },
        }));
        this.shelves = view.children.filter(node => node.name === 'Market_shelf');
        this.eggSale = this.item(view, 'SellEggs', '', () => this.sale('egg'));
        this.item(view, 'Hatch', '孵化鸡蛋\n能量+3', () => ({
            title: '孵化鸡蛋', blocked: !s.freeBeds ? s.noBedHint : '',
            detail: !s.freeBeds ? s.noBedHint : `鸡窝剩余 ${s.freeBeds} 个空位\n每枚需 ${Math.ceil(s.currentIncubator.hatchDuration / s.growthRate)} 秒\n每只出壳 +3 能量，最多 100`,
            action: () => this.show('孵化鸡蛋', `${s.hatchAllEggs()} 枚鸡蛋入孵\n每只出壳 +3 能量`),
        }));
        this.item(view, 'SellChicks', `卖小鸡\n${CONFIG.CHICK_PRICE}G/只`, () => this.sale('chick'));
        this.item(view, 'Raise', '饲养小鸡\n免费', () => ({
            title: '饲养小鸡', detail: `将待售小鸡全部转入饲养\n自然长大需要 ${Math.ceil(CONFIG.GROW_BASE_TIME / s.naturalChickRate)} 秒`,
            action: () => this.show('饲养小鸡', `新加入饲养 ${s.startRaisingAllChicks()} 只`),
        }));
        this.item(view, 'SellAdult', `卖大鸡\n${CONFIG.ADULT_PRICE}G/只`, () => this.sale('adult'));
        this.item(view, 'Feed', `成长饲料\n${CONFIG.FEED_PRICE}G`, () => this.feed());
        this.incubator = this.item(view, 'Incubator', '', () => {
            const next = CONFIG.INCUBATORS[s.incubatorLevel];
            return { title: '升级孵化器', price: next?.upgradeCost,
                detail: next ? `${next.name} · ${next.capacity} 个位置\n产蛋 ${next.eggInterval} 秒 · 孵化 ${next.hatchDuration} 秒\n重建鸡舍保留等级` : '已达最高级 · 重建保留',
                blocked: next ? '' : '已达最高级',
                action: () => { if (s.upgradeIncubator()) this.show('升级成功', s.currentIncubator.name); },
            };
        });
        this.auto = this.item(view, 'Auto', '', () => ({
            title: '自动入孵', detail: '开启后，新产的蛋自动进入空位\n再次点击可关闭',
            action: () => { if (farmAccess(s)<UNLOCK.workshop) return; s.autoHatch = !s.autoHatch; this.show('自动入孵', s.autoHatch ? '已开启' : '已关闭'); },
        }));
    }

    private feedGuard(): Offer {
        const s = this.sim;
        const t = s.towers.find(t => t.id === this.selectedTowerId);
        const fed = t?.fed || 0;
        const room = CONFIG.EGG_FEED_MAX - fed;
        const stock = s.commonEggs.length;
        const step = Math.round(CONFIG.EGG_FEED_STEP * 100);
        if (!t) return { title: '喂蛋强化', detail: '先选中场上的一位护卫', blocked: '未选中护卫', action: () => {} };
        if (room <= 0) return {
            title: '蛋液已满',
            detail: `${CONFIG.EGG_FEED_MAX} 枚蛋液已灌满\n这位护卫本局伤害 +${CONFIG.EGG_FEED_MAX * step}%\n拆除护卫不退蛋`,
            blocked: '已灌满', action: () => {},
        };
        const amount = Math.min(room,stock);
        const blocked = !stock ? '没有可用普通蛋，已入孵的蛋会保留' : s.awaitingReward || s.regrouping ? '请先回到农场' : '';
        return {
            title: '喂蛋强化', blocked,
            detail: `每枚 +${step}% 伤害 · 本局有效\n点击喂 ${amount} 枚 · 库存 ${stock} 枚\n与蛋餐取高值，拆除不返蛋`,
            action: () => { s.feedEggs(t); },
        };
    }

    private createTech(view: Node): void {
        const s = this.sim;
        // Card chrome and layout are authored in Panels.prefab.  Do not
        // recreate a deleted frame with Graphics or reset a designer's
        // position/size here; that made the editor and the running game
        // disagree after every reload.
        this.techHouse = uiPart(view, 'TechHouse', Sprite);
        this.hpValue = uiPart(view, 'DurabilityValue', Label);
        this.farmHP = uiPart(view, 'Durability', Graphics);
        this.nestInfo = uiPart(view, 'NestInfo', Label);
        this.item(view, 'Repair', `修理鸡舍\n${CONFIG.REPAIR_PRICE}G`, () => this.repairCoopOffer());
        this.item(view, 'Fortify', '', () => ({
            title: '加固鸡舍', price: s.fortified ? undefined : CONFIG.FORTIFY_PRICE,
            detail: s.fortified ? '本局加固已满，重建后重置' :
                `每次耐久和上限各增加 ${CONFIG.FORTIFY_HP} 点\n本局已加固 ${s.fortifications}/${CONFIG.FORTIFY_LIMIT} 次\n重建后重置`,
            blocked: s.fortified ? '本局加固已满，重建后重置' : '',
            batch: { limit: s.fortifyLimit, unit: '次', effect: n => `耐久和上限各 +${n*CONFIG.FORTIFY_HP} · 本局加固 ${s.fortifications+n}/${CONFIG.FORTIFY_LIMIT} 次` },
            action: n => { if (s.fortify(n)) this.show('加固完成', `加固 ${n} 次 · 耐久 ${s.coopHp}/${s.coopMaxHp}`); },
        }));
        this.item(view, 'TechFeed', `成长饲料\n${CONFIG.FEED_PRICE}G`, () => this.feed());
        this.expansion = this.item(view, 'ExpandNest', '', () => {
            const next = s.nextNest;
            return { title: '扩建鸡窝', price: next?.price,
                detail: next ? `容量 ${s.nestCapacity} → ${next.capacity} 只 · 永久保留\n大鸡小鸡都占位，满窝暂停产蛋\n点击确认扩建` : '鸡窝已满级，卖鸡可腾出位置',
                blocked: next ? '' : '鸡窝已满级',
                action: () => { if (s.expandNest()) this.show('扩建完成', `鸡窝可养 ${s.nestCapacity} 只鸡\n重建鸡舍也会保留`); },
            };
        });
    }

    private createInspector(): void {
        const view = this.inspector = uiNode('Inspector', this.root, 234, 440);
        for (const level of [1,3,5]) {
            const x=(level-3)*36;
            const pic=this.art.sprite(view,'Rank_'+level,61);
            placeRuntime(pic.node,x,185);
            this.ranks.push({pic,level,tag:text(view,`Lv.${level}`,x,147,13,'#ffda84',true)});
        }
        this.pathNote=text(view,'',0,208,14,'#ffe2a1',true);
        for (const alt of [false,true]) {
            const btn=this.offerButton(view,alt?'BranchB':'BranchA',105,48,ACTION.secondary,()=>{
                const t=this.sim.towers.find(t=>t.id===this.selectedTowerId);
                if (!t) return {title:'进化路线',detail:'护卫已离场',blocked:'护卫已离场',action:()=>{}};
                const path=(alt?ALTERNATE:EVOLUTION)[t.type];
                const tip=alt ? `终阶：${MASTERY_SKILL[t.type]}` : '保留原路线，终阶提升基础属性';
                return {title:path.name,detail:`${path.skill}\n${tip}`,blocked:t.level>=3 && !this.sim.arranging?'仅备战时可切换路线':'',
                    action:()=>{if (t.level===2) this.nextPath=alt; else this.sim.specialize(t,alt);}};
            });
            placeRuntime(btn.node,alt?56:-56,166);if (!isPrefabNode(btn.label.node)) btn.label.fontSize=14;
            this.paths.push(btn);
        }
        this.inspectTitle = text(view, '', 0, 119, 18, '#ffda84', true);
        this.inspectStats = text(view, '', 0, 65, 13);
        this.inspectStats.lineHeight = 19;
        this.upgrade = this.offerButton(view, 'Upgrade', 216, 39, ACTION.secondary, () => {
            const id = this.selectedTowerId;
            const t = this.sim.towers.find(t => t.id === id);
            const full = !t || t.level >= this.sim.guardCap;
            const limit = this.sim.guardCapUnlock ? `农场 Lv.${this.sim.guardCapUnlock} 开放 Lv.${this.sim.guardCap + 1}` : '护卫已满级';
            return { title: '升级护卫', price: full ? undefined : this.sim.towerUpgradeCost(t),
                detail: full ? limit : t.level >= 3 ? '伤害提高 30%，范围提高 6%\n攻击间隔缩短 6%，最低 0.08 秒' : t.level === 2 ? `进化为${(this.nextPath?ALTERNATE:EVOLUTION)[t.type].name}\n${(this.nextPath?ALTERNATE:EVOLUTION)[t.type].skill}` : '伤害提高 35%，范围提高 15%\n攻击间隔缩短，最低 0.08 秒',
                blocked: full ? limit : '',
                action: () => { this.sim.upgradeTower(id,this.nextPath); },
            };
        });
        placeRuntime(this.upgrade.node,0, 1);
        const chosen=()=>this.sim.towers.find(t=>t.id===this.selectedTowerId && t.level>=5);
        this.awaken=sign(view,'Awaken',146,41,'',ACTION.info,()=>{
            const t=chosen();if (!t || this.modalOpen) return;
            const why=castAwake(this.sim,t);
            if (why) this.show(AWAKEN[t.type].name,why+'\n'+AWAKEN[t.type].hint,true);
            else this.show(AWAKEN[t.type].name,'觉醒已释放 · 全队间隔 '+RECOVERY+' 秒');
            this.update();
        });
        placeRuntime(this.awaken.node,-36,1);placeRuntime(this.awaken.label.node,0,3);
        if (!isPrefabNode(this.awaken.label.node)) this.awaken.label.fontSize=14;
        const chargeNode = uiNode('Charge', this.awaken.node);
        this.chargeBar = chargeNode.getComponent(Graphics) || chargeNode.addComponent(Graphics);
        this.mode=sign(view,'AwakeMode',65,41,'自动',ACTION.secondary,()=>{
            const t=chosen();if (!t || this.modalOpen) return;
            t.manual=!t.manual;
            this.show(t.manual?'手动觉醒':'自动觉醒',t.manual?'蓄满后点技能释放，能量跨波保留':'敌群、强敌或鸡舍告急时施放');this.update();
        });
        placeRuntime(this.mode.node,76,1);if (!isPrefabNode(this.mode.label.node)) this.mode.label.fontSize=14;
        this.awaken.node.on(Node.EventType.MOUSE_ENTER,()=>{
            const t=chosen();if (!t || this.modalOpen) return;
            this.hovered=this.awaken.node;
            const hint=this.sim.wave>=RESIST_WAVE?'紫盾减伤 55% · 提灯或破甲破解':'攻击和受击蓄能，满后点按释放';
            this.paintTip(AWAKEN[t.type].name,AWAKEN[t.type].hint+'\n'+hint+'\n全队间隔 '+RECOVERY+' 秒');
        });
        this.awaken.node.on(Node.EventType.MOUSE_LEAVE,()=>{
            if (this.hovered!==this.awaken.node) return;
            this.hovered=undefined;this.paintTip(this.savedTip.title,this.savedTip.detail,this.savedTip.error);
        });
        this.sell = this.offerButton(view, 'SellGuard', 104, 39, ACTION.primary, () => {
            const id = this.selectedTowerId;
            const t = this.sim.towers.find(t => t.id === id);
            return { title: '拆除护卫', blocked: t ? '' : '护卫已离场',
                detail: '返还总投入的 70% 减去修理费\n穿戴装备全部退回工坊',
                action: () => { this.sim.sellTower(id); this.selectTower(null); },
            };
        });
        placeRuntime(this.sell.node,-56, -87);
        this.repairGuard = this.offerButton(view, 'RepairGuard', 104, 39, ACTION.secondary, () => {
            const t = this.sim.towers.find(t => t.id === this.selectedTowerId);
            return { title: '抢修护卫', price: t ? repairPrice(t) : undefined,
                blocked: t?.wear ? '' : '耐久已满',
                detail: `${t?.wear ? `修复 ${t.wear} 点耐久` : '耐久已满'}\n失守退回装备，不返金币`,
                action: () => { if (t) this.sim.repairGuard(t); },
            };
        });
        placeRuntime(this.repairGuard.node,56, -87);
        this.feedBtn = this.offerButton(view, 'FeedGuard', 216, 40, ACTION.primary, () => this.feedGuard());
        placeRuntime(this.feedBtn.node,0, -43);
        this.gearButton=sign(view, 'GearShortcut', 68, 39, '装备', ACTION.info, () => {
            if (this.selectedTowerId !== null) this.openGear?.(this.selectedTowerId);
        });
        placeRuntime(this.gearButton.node,-74,-131);
        this.moveButton = sign(view,'MoveGuard',68,39,'移防',ACTION.secondary,()=>{
            const t = this.sim.towers.find(t => t.id === this.selectedTowerId);
            if (t) this.beginMove(t);
        });
        placeRuntime(this.moveButton.node,0,-131);
        this.backButton = sign(view, 'Back', 68, 39, '返回', ACTION.info, () => this.selectTower(null));
        placeRuntime(this.backButton.node, 74, -131);
    }

    private repairCoopOffer(): Offer {
        const s = this.sim;
        return {
            title: '修理鸡舍', price: CONFIG.REPAIR_PRICE, detail: `每次恢复 ${CONFIG.REPAIR_HP} 点鸡舍耐久
不会超过当前上限`,
            blocked: s.coopHp >= s.coopMaxHp ? '鸡舍完好，无需修理' : '',
            batch: { limit: s.repairLimit, unit: '次', effect: n => `耐久 ${s.coopHp} → ${Math.min(s.coopHp + n*CONFIG.REPAIR_HP, s.coopMaxHp)} / ${s.coopMaxHp}` },
            action: n => { if (s.repairCoop(n)) this.show('修理完成', `鸡舍耐久 ${s.coopHp}/${s.coopMaxHp}`); },
        };
    }

    /** 场景点击鸡舍后的统一入口：切到科技页并打开修理报价。 */
    public focusCoop(): void {
        this.switchTab('tech');
        this.tap('Repair', () => this.repairCoopOffer(), false);
    }
    public switchTab(tab: PanelTab): void {
        this.closeDialog();
        const changed = this.activeTab !== tab;
        this.activeTab = tab;
        this.selectedTowerId = null;
        this.moving = null;
        this.buildType = null;
        this.cancelBuild.updateText('取消放置');
        this.highlight();
        this.inspector.active = false;
        this.tabs.forEach((b, key) => {
            // The active tab needs a clear material contrast against the farm
            // panel; using the same green as the page made all four tabs look
            // disabled in the farm drawer.
            b.updateBg(tab === key ? ACTION.primary : ACTION.info);
            b.label.color = hexColor(tab === key ? UI.color.gold : UI.color.text);
            b.mark(tab === key);
        });
        this.views.forEach((v, key) => {
            const active = tab === key;
            if (typeof (v as any).setScale !== 'function') {
                v.active = active;
                return;
            }
            if (!active) {
                v.active = false;
                v.setScale(1, 1, 1);
                return;
            }
            v.active = true;
            if (!changed) {
                v.setScale(1, 1, 1);
                return;
            }
            v.setScale(.985, .985, 1);
            tween(v).to(.15, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        });
        this.refreshRows();
        if (tab === 'defense') this.show(`护卫 ${this.sim.towers.length}/${CONFIG.GUARD_LIMIT}`, lessonStage(this.sim)<3 ? '点选护卫，确认价格\n再点路边的空地放置' : '第 6 波起，扎堆易被拆台\n怒吼可打断，点护卫可抢修');
        else if (tab==='farm') this.show(`农场 Lv.${this.sim.farm.level}`,`最高守住 ${this.sim.farm.bestWave} 波\n累计孵化 ${this.sim.farm.hatched} 只`);
        else if (tab==='tech') this.show('鸡舍养护','修理恢复耐久，扩建增加鸡位\n鸡窝容量重建后保留');
        else this.show('今日集市','卖蛋换金币，孵蛋添小鸡');
    }

    public beginMove(t:Tower) {
        if (!this.sim.canMove(t)) return;
        this.switchTab('defense');
        this.moving=t;this.buildType=t.type;
        this.cancelBuild.updateText('取消移防');
        this.show(`移防 · ${CONFIG.TOWERS[t.type].name}`, this.sim.arranging?'点空地免费移防，保留装备\n开战后自动取消':'点预警圈外的空地\n本次仅可移防一座');
    }

    public selectTower(id: number | null): void {
        this.switchTab(id === null ? this.activeTab : 'defense');
        if (id === null) return;
        this.nextPath=false;
        this.selectedTowerId = id;
        this.views.get('defense')!.active = false;
        this.inspector.active = true;
        this.showBond();
        this.update();
    }

    private bondTip?: typeof this.savedTip;
    private showBond(): void {
        const t=this.sim.towers.find(v=>v.id===this.selectedTowerId);
        if (t) {
            const link=bondFor(t.type), mate=CONFIG.TOWERS[partner(t.type)].name;
            const team=teamFor(t.type);
            if (team && this.sim.farm.level>=TEAM_LEVEL) {
                const active=partners(this.sim,t.type,t,t).length>0;
                const wall=t.type!=='bull' && shielded(this.sim,t);
                const title=`${team.name} · ${active?'已激活':t.dazed?'眩晕中':'未激活'}`;
                const detail=`${CONFIG.TOWERS[teammate(team,t.type)].name} ≤ ${team.radius}${wall?' · 铁壁保护':''}\n${link.name} · ${paired(t,this.sim.towers)?'已激活':mate+' ≤ '+BOND_RADIUS}`;
                if (this.savedTip.title!==title || this.savedTip.detail!==detail) this.show(title,detail);
                this.bondTip=this.savedTip;
                return;
            }
            this.show(`${link.name} · ${paired(t,this.sim.towers)?'已激活':'未激活'}`,
                `搭档 ${mate} · 距离 ≤ ${BOND_RADIUS}\n${link.effect.replace('精英、首领及虎狮','强敌')}`);
        }
    }

    /** 农场抽屉：把外围系统收成一张清单，未开放的直接写出解锁等级。 */
    private createDrawer(view: Node): void {
        const stops: [MenuKey,string][] = [['daily','签到'],['album','图鉴'],['workshop','工坊'],['errand','出门跑腿'],
            ['adventure','冒险契约'],['life','农场手记'],['season','赛季手册'],['cock','斗鸡擂台'],
            ['atlas','村庄地图']];
        this.drawerView=view;
        // 农场页和其它页保持同样的 464 高度。内容较多时只展开下拉列表，
        // 不再把所有入口硬塞到面板底部。
        const drawerBg = uiNode('DrawerHierarchy', view);
        const drawerSize = drawerBg.getComponent(UITransform)?.contentSize;
        const drawerWidth = drawerSize?.width ?? 238;
        const drawerHeight = drawerSize?.height ?? 414;
        // The old runtime underlay covered the empty part of the farm page and
        // made the editor layout look different from the game.  The frame is
        // authored by PanelFrame; DrawerHierarchy is only kept as a layout
        // anchor for old scenes and must not paint another panel.
        drawerBg.active = false;
        const drawerGraphic = drawerBg.getComponent(Graphics) || (drawerBg.getComponent(Sprite) ? null : drawerBg.addComponent(Graphics));
        if (drawerGraphic) {
            drawerGraphic.clear();
            drawerGraphic.fillColor = rgba(UI.color.deep, .78); roundRect(drawerGraphic, -drawerWidth / 2, -drawerHeight / 2, drawerWidth, drawerHeight, 14); drawerGraphic.fill();
            drawerGraphic.strokeColor = rgba(UI.color.rim, .28); drawerGraphic.lineWidth = 1.2; roundRect(drawerGraphic, -drawerWidth / 2 + 1, -drawerHeight / 2 + 1, drawerWidth - 2, drawerHeight - 2, 13); drawerGraphic.stroke();
        }
        const drawerLineNode = uiNode('DrawerFooterLine', view);
        drawerLineNode.active = false;
        const drawerLine = drawerLineNode.getComponent(Graphics) || (drawerLineNode.getComponent(Sprite) ? null : drawerLineNode.addComponent(Graphics));
        if (drawerLine) {
            drawerLine.clear();
            drawerLine.strokeColor = rgba(UI.color.rim, .42); drawerLine.lineWidth = 1;
            drawerLine.moveTo(-102, 184); drawerLine.lineTo(102, 184); drawerLine.stroke();
        }
        const drawerTitle = view.getChildByName('Text_-1020_-2290_12')?.getComponent(Label);
        if (drawerTitle) {
            // "庄园与存档" is the caption of the paper footer band that holds
            // 布置 / 清档.  It is authored in Panels.prefab (text, size and
            // position are editable there), so keep it visible instead of
            // leaving the cream band blank.
            drawerTitle.node.active = true;
        }
        this.drawerSpecs=stops;
        this.drawerOrder = stops.map(([key])=>key);
        this.farmDropdown = gameButton(view, 'Menu_more', 232, '更多功能', 'info', () => {
            if (this.modalOpen || this.placing) return;
            this.farmDropdownOpen = !this.farmDropdownOpen;
            this.refreshFarm();
        }, paintSign);
        this.farmDropdown.node.active = false;
        const allowed=new Set(drawerEntriesFor(this.sim));
        stops.forEach(([key,name],i)=>{ if (allowed.has(key)) this.createDrawerRow(view,key,name,i); });
        this.menuGate.set('album', () => ({ open: true, state: `已收录 ${this.sim.album.found.length} / 8` }));
        this.menuGate.set('daily', () => {
            const d = this.sim.daily;
            return { open: true, state: todayTask(d) };
        });
        this.menuGate.set('workshop', () => {
            const a = farmAccess(this.sim), upgraded=growthUpgradeComplete(this.sim);
            return { open: growthStageUnlocked(this.sim) && !openingGrowthLocked(this.sim), state: openingGrowthLocked(this.sim) ? "先堆塔 · 3分钟后开放养成" : !upgraded ? "先升级一座护卫" : a >= UNLOCK.workshop ? "装备与育种" : this.lockedNote(UNLOCK.workshop) };
        });
        this.menuGate.set('errand', () => {
            const s = this.sim;
            return { open: true, state: s.regrouping ? '整备中 · 继续守卫' : s.canRunErrand ? '可出发' : '守波中' };
        });
        this.menuGate.set('adventure', () => {
            const ok = lessonStage(this.sim) >= 4 && !openingSkillsLocked(this.sim);
            return { open: ok, state: openingSkillsLocked(this.sim) ? "5分钟后开放技能" : ok ? `契约 · 技能 ${this.sim.journey.energy}` : "守住第 3 波后开放" };
        });
        this.menuGate.set('life', () => {
            const a = farmAccess(this.sim);
            return { open: a >= UNLOCK.talents, state: a >= UNLOCK.talents ? '鸡群与天赋' : this.lockedNote(UNLOCK.talents) };
        });
        this.menuGate.set('season', () => {
            const a = farmAccess(this.sim);
            return { open: a >= UNLOCK.season, state: a >= UNLOCK.season ? '赛季与奖励' : this.lockedNote(UNLOCK.season) };
        });
        this.menuGate.set('cock', () => {
            const a = farmAccess(this.sim);
            const state = isOpenDay() ? '今日开锣' : countdown(opensIn());
            return { open: a >= UNLOCK.cock, state: a >= UNLOCK.cock ? state : this.lockedNote(UNLOCK.cock) };
        });
        this.menuGate.set('atlas', () => {
            const early=firstVillageHint(this.sim);
            return { open: true, state: early ? '首访村庄 · 点击查看' : this.sim.album.drillWon?'参观 · 偷鸡 · 擂台榜':'免费潜入 · 首胜印章' };
        });

        // 清档：抽屉最下面一行，两段确认。不做成常驻大按钮，避免战斗中误点。
        const authoredManor = !!view.getChildByName('Menu_manor');
        const manor=gameButton(view,'Menu_manor',112,'布置','secondary',()=>{
            if (this.modalOpen || this.placing) return;
            const reason=manorAccess(this.sim);
            if(reason) this.show('布置庄园',reason,true);
            else this.openManor?.();
        },paintSign);
        if (!authoredManor) manor.node.setPosition(-56,-198);
        const authoredWipe = !!view.getChildByName('Menu_wipe');
        const wipe=gameButton(view,'Menu_wipe',104,'清档','info',()=>{
            if (this.modalOpen || this.placing) return;
            if (Date.now() < this.wipeArmed) {
                this.wipeArmed=0;wipe.updateText('清档');wipe.updateBg(ACTION.info);
                this.onWipe?.();
            } else {
                this.wipeArmed=Date.now()+4000;
                wipe.updateText('确认？');
                this.sim.addFloatText('再次点击将清空本机存档',152,-152,UI.color.danger,UI.font.body);
                wipe.updateBg(ACTION.primary);
                wipe.label.color=hexColor(UI.color.text);
            }
        },paintSign);
        if (!authoredWipe) wipe.node.setPosition(64,-198);
        wipe.label.color=hexColor(UI.color.sub);
        this.wipeButton=wipe;
        this.farmDropdown.node.setSiblingIndex(view.children.length - 1);
    }

    private createDrawerRow(view:Node,key:MenuKey,name:string,i:number): void {
        if (this.drawerRows.has(key)) return;
        const authored = !!view.getChildByName(`Menu_${key}`);
        const b=gameButton(view,`Menu_${key}`,232,name,'secondary',()=>{
            if (this.modalOpen || this.placing) return;
            const gate=this.menuGate.get(key)!();
            if (gate.open) { this.clearFresh(key); this.openMenu?.(key); }
            else this.show(`${name} · 未开放`,gate.state,true);
        },paintSign);
        if (!authored) {
            b.node.setPosition(0,192-i*UI.height.compact);
            b.label.node.setPosition(-16,0);
        }
        const icon=this.art.sprite(b.node,'Destination',40);
        placeRuntime(icon.node,-88,0);
        this.art.show(icon,key==='daily'?'yard/board_icon_orders':key==='cock'?'yard/gear_feather':key==='atlas'?'yard/board_icon_barn':'yard/board_route_'+key);
        onReveal(icon.node,.82,.023*i);
        this.drawerRows.set(key,b.node);
        this.destinations.set(key,icon);
        const lock=uiNode('Lock',b.node);placeRuntime(lock,-72,-8);
        const g=lock.getComponent(Graphics) || (lock.getComponent(Sprite) ? null : lock.addComponent(Graphics));
        if (g) {
            g.clear();
            g.fillColor=hexColor(UI.color.gold);
            g.roundRect(-8,-8,16,12,3);g.fill();g.strokeColor=hexColor(UI.color.gold);g.lineWidth=3;
            g.moveTo(-4,4);g.lineTo(-4,10);g.lineTo(4,10);g.lineTo(4,4);g.stroke();
        }
        this.locks.set(key,lock);
        const tag=uiNode('NewTag',b.node);placeRuntime(tag,-72,12);
        const dot=tag.getComponent(Graphics) || (tag.getComponent(Sprite) ? null : tag.addComponent(Graphics));
        if (dot) {
            dot.clear();
            dot.fillColor=hexColor(UI.color.danger);dot.circle(0,0,7);dot.fill();
        }
        this.freshTags.set(key,tag);
        const state=text(b.node,'',72,0,UI.font.note,UI.color.gold,true);
        this.menuStates.set(key,state);
        if (!authored) b.node.getComponent(UITransform)?.setContentSize(232, 42);
    }

    private ensureDrawerRows(): void {
        if (!this.drawerView) return;
        const allowed=new Set(drawerEntriesFor(this.sim));
        this.drawerSpecs.forEach(([key,name],i)=>{
            if (allowed.has(key)) this.createDrawerRow(this.drawerView!,key,name,i);
        });
    }

    /** 抽屉底部的清档确认：4 秒内不点第二下就自己收回。 */
    private resetWipe(): void {
        if (!this.wipeArmed || Date.now() <= this.wipeArmed) return;
        this.wipeArmed=0;
        this.wipeButton?.updateText('清档');
        this.wipeButton?.updateBg(ACTION.info);
        this.wipeButton.label.color=hexColor(UI.color.sub);
    }

    /** 未开放的行写出"到哪个等级、还差多少经验"，等级不再是看不见的门。 */
    private lockedNote(level: number): string {
        return `Lv.${level} 开 · 差${xpToLevel(this.sim, level)}经验`;
    }

    private clearFresh(key: MenuKey): void {
        this.freshOpen.delete(key);
        this.freshTags.get(key)?.active && (this.freshTags.get(key)!.active = false);
    }

    /** Keep the visible right-panel tabs centered when a tab is temporarily hidden. */
    private centerPanelTabs(): void {
        const order: PanelTab[] = ['poultry', 'defense', 'tech', 'farm'];
        const visible = order.filter(key => this.tabs.get(key)?.node.active);
        if (!visible.length) return;
        const slot = (key: PanelTab) => this.tabSlots.get(key) ?? { x: (order.indexOf(key) - 1.5) * 59, y: 248 };
        // Preserve the editor-authored spacing and baseline, then translate the
        // whole visible group so its first/last slot midpoint lands on x=0.
        const center = (slot(visible[0]).x + slot(visible[visible.length - 1]).x) / 2;
        visible.forEach(key => {
            const base = slot(key);
            this.tabs.get(key)!.node.setPosition(base.x - center, base.y);
        });
    }
    private refreshFarm(): void {
        this.ensureDrawerRows();
        const gates=new Map<MenuKey,{open:boolean;state:string}>();
        this.menuGate.forEach((gate,key)=>gates.set(key,gate()));
        const next=nextDrawerUnlock(key=>gates.get(key)?.open===true);
        const allowed=new Set(drawerEntriesFor(this.sim));
        const visibleKeys: MenuKey[] = [];
        this.drawerOrder.forEach(key=>{
            if (!allowed.has(key) || !this.drawerRows.has(key)) return;
            const g=gates.get(key);
            if (!g) return;
            if (g.open || key===next) visibleKeys.push(key);
        });
        const primaryLimit = 4;
        const hasOverflow = visibleKeys.length > primaryLimit;
        if (!hasOverflow) this.farmDropdownOpen = false;
        const shownKeys = this.farmDropdownOpen ? visibleKeys : visibleKeys.slice(0, primaryLimit);
        let slot=0;
        this.drawerOrder.forEach(key=>{
            if (!this.drawerRows.has(key)) return;
            if (!allowed.has(key)) {
                this.drawerRows.get(key)!.active = false;
                return;
            }
            const g=gates.get(key);
            if (!g) {
                this.drawerRows.get(key)!.active = false;
                return;
            }
            const visible=(g.open || key===next) && shownKeys.includes(key);
            const row=this.drawerRows.get(key)!;
            row.active=visible;
            if (visible) {
                // Compact stack from the top of the drawer.  The prefab used to
                // spread nine rows over the whole panel, so unlocking only three
                // left holes between them.  Rows now pack with a fixed pitch and
                // the empty space stays at the bottom, under the footer caption.
                // Drawer rows are a runtime stack: unlocked entries must be
                // repacked even when their nodes came from Panels.prefab.
                row.setPosition(0, DRAWER_TOP - slot*UI.height.compact);
                slot++;
            }
            const state=this.menuStates.get(key)!,icon=this.destinations.get(key)!;
            // 由锁变开的那一刻打一次 NEW，玩家点过就不再多嘴。
            const was=this.menuWasOpen.get(key);
            this.menuWasOpen.set(key,g.open);
            if (g.open && was===false) this.freshOpen.add(key);
            const villageFirst = key==='atlas' && firstVillageHint(this.sim);
            this.freshTags.get(key)!.active=key==='daily' ? dailyNeedsAttention(this.sim.daily) : this.freshOpen.has(key) || villageFirst;
            this.locks.get(key)!.active=!g.open;
            const note = !g.open ? (g.state.split(' ')[0].startsWith('Lv.') ? g.state.split(' ')[0] : '3波')
                : key==='daily' ? dailyDrawerState(readyCount(this.sim.daily),this.sim.daily.got)
                : key==='album' ? `${this.sim.album.found.length}/8`
                : key==='cock' && isOpenDay() ? '开锣'
                : key==='errand' && this.sim.canRunErrand ? '可去' : '›';
            if(state.string===note)return;
            state.string=note;
            state.color=hexColor(g.open?UI.color.gold:UI.color.sub);
            icon.color=hexColor(g.open?UI.color.text:UI.color.muted);
        });
        if (this.farmDropdown) {
            this.farmDropdown.node.active = hasOverflow;
            placeRuntime(this.farmDropdown.node,0, DRAWER_TOP - slot*UI.height.compact);
            this.farmDropdown.updateText(this.farmDropdownOpen ? '收起功能' : `更多功能 · ${visibleKeys.length-primaryLimit}`);
            this.farmDropdown.updateBg(this.farmDropdownOpen ? ACTION.primary : ACTION.info);
            this.farmDropdown.mark(this.farmDropdownOpen);
            this.farmDropdown.label.color = hexColor(UI.color.text);
        }
        const showFooter = !this.farmDropdownOpen;
        this.wipeButton?.node && (this.wipeButton.node.active = showFooter);
        const manor = this.drawerView?.getChildByName('Menu_manor');
        if (manor) manor.active = showFooter;
    }

    private guide() {
        const s=this.sim, stage=lessonStage(s), access=farmAccess(s);
        const openingPhase=openingGrowthLocked(s)?0:1;
        const growthLocked=openingGrowthLocked(s), small=access<UNLOCK.workshop;
        const first=stage===1 && small, openingOnly=growthLocked || small;
        const firstDefenseOnly=openingDefenseOnly(s);
        const techReady=!s.rookie.first || s.coopHp<s.coopMaxHp || s.wave>=4;
        // Keep the coach synchronized with the quick-cast belt: before the belt is visible,
        // never mention 鼓舞 and keep the coach on the skip-teaching row.
        const skillsVisible=s.wave>=5 && stage>=4 && !openingSkillsLocked(s);
        // The 农场 tab is only an entrance to unlocked farm systems. Do not
        // show an empty tab while the drawer has no available feature yet.
        const farmReady=drawerEntriesFor(s).length>0;
        // The tech tab can become available from damage or wave progression
        // without changing the farm level. Keep the tab strip and the active
        // view synchronized with that state as well.
        const panelLayoutKey=`${firstDefenseOnly}|${techReady}|${openingOnly}|${farmReady}`;
        if (stage!==this.stage || access!==this.access || openingPhase!==this.openingPhase || panelLayoutKey!==this.panelLayoutKey) {
            this.access=access;
            this.stage=stage;
            this.openingPhase=openingPhase;
            this.panelLayoutKey=panelLayoutKey;
            this.tabs.get('tech')!.node.active=!firstDefenseOnly && techReady && !openingOnly;
            this.tabs.get('farm')!.node.active=!firstDefenseOnly && farmReady;
            this.tabs.get('poultry')!.node.active=!firstDefenseOnly;
            if (!this.tabs.get(this.activeTab)?.node.active) {
                const fallback=(['poultry','defense','farm','tech'] as PanelTab[]).find(key=>this.tabs.get(key)?.node.active);
                if (fallback) this.switchTab(fallback);
            }
            // Do not leave a gap where the hidden 科技 tab used to be. The
            // remaining 3 tabs must be re-centered as a group.
            this.centerPanelTabs();
            this.gearButton.node.active=!openingOnly;
            this.feedBtn.node.active=!openingOnly && !first;
            this.repairGuard.node.active=stage>=5;
            this.meal.node.active=!openingOnly;
            for (const k of ['SellChicks','SellAdult','Feed']) this.tags.get(k)!.node.active=!first;
            this.incubator.node.active=this.auto.node.active=!openingOnly;
            this.shelves.forEach((node,i)=>{
                node.active=i<(first?2:openingOnly?3:4);
            });
            // 防空提示已移除，避免在护卫面板中插入额外的浮动文字。
            this.guardNote.node.active=false;
            this.guardNote.string='';
            this.refreshRows();
        }
        const show=stage<6 && !s.rookie.muted && !this.placing && !this.modalOpen && !s.awaitingReward && !s.regrouping && s.waveState!=='over';
        this.skip.node.active=show && !s.album.days && !s.album.pending;
        this.welcome.active=show && stage<=4 && !s.canRunErrand;
        this.finger.active=false;
        if (!this.welcome.active) return;
        const move=openingMove(s),spot=move?undefined:openingSpot(s);
        // The coach may be resumed after the player last visited the other
        // guard shelf page. Open the page that actually contains the coached
        // card before calculating the highlight/text; otherwise it can say
        // “选雷云羊” while the card is still on the hidden page.
        if (spot) {
            const page=Math.floor(TYPES.indexOf(spot.type)/5);
            if (page>=0 && this.guardPage!==page) {
                this.guardPage=page;
                this.refreshRows();
            }
        }
        const raise=stage===1 && !(s.rookie.done&1) && this.activeTab==='poultry';
        const target=raise?'Raise':spot && this.activeTab==='defense'?'Card_'+spot.type:undefined;
        if (s.arranging) {
            this.highlight(target);
            const tag=this.tags.get(target)?.node;
            if(tag && tag.active){
                this.finger.active=true;
                const point = uiPart(this.root, '', UITransform).convertToNodeSpaceAR(tag.worldPosition);
                const half = uiPart(tag, '', UITransform).contentSize.width * tag.scale.x / 2;
                this.finger.setPosition(point.x - half, point.y - 16);
            }
        }
        if (skillsVisible && s.waveState!=='prepare' && s.canRally) this.step.string='点顶部「鼓舞」，全队增伤 5 秒';
        else if (stage===1 && s.waveState!=='prepare') this.step.string='留 45G，下一波需要防空';
        else if (move) this.step.string=this.selectedTowerId===move.guard.id?'点「移防」，移到金色标记处':`点金圈里的${CONFIG.TOWERS[move.guard.type].name}，准备移防`;
        else if (raise) this.step.string='点右侧「饲养小鸡」';
        else if (spot) this.step.string=`在「护卫」选${CONFIG.TOWERS[spot.type].name}，放到金圈处`;
        else if (stage===1) this.step.string='点「迎敌」，提前开战多拿 10G';
        else if (s.wave<stage) this.step.string='点右上角等级查看成长奖励';
        else if (stage===2 && airCover(s)>=2) this.step.string=this.feedBtn.node.active?'点护卫，喂蛋提高伤害':s.waveState==='prepare'?'防线已稳，点「迎敌」继续守夜':'守住这一波，继续攒金币布防';
        else if (stage===2 && s.gold<s.guardCost('slingshot')) this.step.string='去「养鸡」卖蛋，攒 45G 补巡空鸮';
        else if (stage===4 && this.rows.get('tesla')?.button.node.active && !rookieTowerLock(s,'tesla') && s.farm.level >= (CONFIG.TOWERS.tesla.unlock || 1) && s.arranging && s.towers.some(t=>t.type==='tesla' && t.level===1 && s.gold>=s.towerUpgradeCost(t))) this.step.string='点雷云羊升级，准备迎战首领';
        else if (stage===3) this.step.string=growthStageUnlocked(s)?'去工坊给护卫穿装备':access<UNLOCK.workshop?'守住这波，选择一次强化':s.waveState==='prepare'?'升级或补齐护卫，点「迎敌」继续':'守住这波，继续积累成长等级';
        else if (stage===4) this.step.string=skillsVisible?'留 30 能量，用怒吼打断首领':s.waveState==='prepare'?'升级护卫并补齐防线，准备迎战首领':s.canRally && s.wave>=3?'敌人聚拢时点顶部「鼓舞」增伤':'守住这波并多攒金币，第 5 波将迎战首领';
        else this.step.string='到「护卫」补巡空鸮';
    }

    public update(): void {
        this.loginDot.active = this.drawerRows.has('daily') && dailyNeedsAttention(this.sim.daily);
        this.gearFlight.update(this.sim.highlights);
        this.animateReceipt();
        this.guide();
        this.resetWipe();
        const s = this.sim;
        if (this.moving && (!s.canMove(this.moving) || !s.towers.includes(this.moving))) this.switchTab('defense');
        const service = s.arranging && !this.placing && !this.modalOpen ? s.repairQuote() : null;
        const rightBusy = this.welcome.active
            || (s.wave >= (NAV.drawer ? 5 : 0) && lessonStage(s) >= 4 && !openingSkillsLocked(s) && !s.regrouping && !s.awaitingReward && s.waveState !== 'over');
        this.teamRepair.node.setPosition(253, rightBusy ? -222 : -304);
        this.teamRepair.node.active = !!service?.count;
        if (service?.count) {
            const short = service.cost > s.gold;
            this.teamRepair.label.color = hexColor(short ? '#ffca8c' : '#ffffff');
            this.teamRepair.updateText(`整修 ${service.count} 座 · ${service.cost}G\n${short ? `还差 ${service.cost-s.gold}G` : '一次修满全部护卫'}`);
        }
        if (s.waveState === 'over' && (this.placing || this.modalOpen)) this.switchTab(this.activeTab);
        if (this.prevGold !== s.gold || this.prevLevel !== s.farm.level || this.prevCount !== s.towers.length || this.prevIncubator !== s.incubatorLevel) this.refreshRows();
        if (this.activeTab === 'farm') this.refreshFarm();
        if (this.activeTab === 'tech') {
            const life=`耐久 ${s.coopHp}/${s.coopMaxHp}`;
            this.art.show(this.techHouse,skinKey(s.pass.skin,s.farm.tier));
            if(this.lastHP!==life){
                this.lastHP=this.hpValue.string=life;
                meter(this.farmHP,s.coopHp/s.coopMaxHp,uiPart(this.farmHP.node, '', UITransform).contentSize.width,s.coopHp/s.coopMaxHp<.35?'#f9774e':'#84d78d');
            }
            this.nestInfo.string=`鸡位 ${s.chickens.length}/${s.nestCapacity}  ${s.nestFull?'停产':'空 '+s.freeBeds}`;
            this.tags.get('Fortify')?.updateText(`加固 ${s.fortifications}/${CONFIG.FORTIFY_LIMIT}\n${s.fortified ? '已满' : CONFIG.FORTIFY_PRICE + 'G'}`);
            this.expansion.updateText(s.nextNest ? `扩建至${s.nextNest.capacity}只\n${s.nextNest.price}G` : '鸡窝扩建\n满级');
        } else if (this.activeTab === 'poultry') {
            const adults = s.chickens.filter(c => c.type === 'adult');
            const chicks = s.chickens.filter(c => c.type === 'chick');
            const eggs = s.eggs.filter(e => e.incubating);
            const next = CONFIG.INCUBATORS[s.incubatorLevel];
            const eta = (times: number[]) => times.length ? `${Math.max(0, Math.ceil(Math.min(...times)))}秒` : '—';
            this.meal.updateText(s.journey.meal ? '已开餐 · 本波伤害 +10%' : `蛋餐助阵 · ${s.mealCost} 蛋换伤害 +10%`);
            this.eggSale.updateText(`卖蛋\n${s.eggIncome}G`);
            // Keep the poultry header action-oriented: capacity and available beds
            // matter more than repeating the separate adult/chick counters below.
            this.status.string = `鸡位 ${s.chickens.length}/${s.nestCapacity} · 蛋 ${s.eggs.length}/${s.eggStorageCapacity} · 空位 ${s.freeBeds}${s.farm.path===1 ? ' · 卖蛋+1能量' : ''}`;
            [adults.length,chicks.length,s.eggs.length-eggs.length,eggs.length].forEach((n,i)=>this.counters[i].string=String(n));
            this.status.color = hexColor(s.nestFull ? '#ffac78' : '#ffda84');
            const boost = s.feedBoostTimer > 0 ? `加速${Math.ceil(s.feedBoostTimer)}秒` : '';
            const production = adults.length ? `下枚蛋 ${eta(adults.map(a => (s.currentIncubator.eggInterval - a.eggTimer) / s.eggRate(a)))}` : '';
            const incubation = eggs.length ? `孵化 ${eta(eggs.map(e => (e.incTotalTime - e.incTimer) / s.growthRate))}` : '';
            const progress = s.eggStorageFull ? '蛋仓已满 · 卖蛋、入孵或喂蛋'
                : s.nestFull ? (s.nextNest ? '满窝停产 · 卖鸡或扩建' : '满窝停产 · 卖鸡后恢复')
                : [production, incubation, boost].filter(Boolean).join(' · ') || '等待鸡蛋';
            this.timers.string = progress;
            this.auto.updateText(`自动入孵\n${s.autoHatch ? '开启' : '关闭'}`);
            this.incubator.updateText(`孵化器 Lv.${s.incubatorLevel}\n${next ? `升级 ${next.upgradeCost}G` : '满级'}`);
        } else if (this.selectedTowerId !== null) {
            const t = s.towers.find(t => t.id === this.selectedTowerId);
            if (!t) { this.selectTower(null); return; }
            if (this.bondTip===this.savedTip && !this.hovered) this.showBond();
            const def = CONFIG.TOWERS[t.type];
            const alt=t.level===2?this.nextPath:!!t.alternate;
            const evolution=t.level>=2 ? (alt?ALTERNATE:EVOLUTION)[t.type] : null;
            this.pathNote.node.active=t.level>=2;
            this.pathNote.string=t.level===2?'先选路线，再点进化':s.arranging?'备战 · 可免费切换路线':'战斗中 · 路线已锁定';
            this.paths.forEach((b,i)=>{
                b.node.active=t.level>=2;
                if (!b.node.active) return;
                const on=alt===!!i,label=(on?'◆ ':'')+(i?ALTERNATE:EVOLUTION)[t.type].name;
                if (b.label.string!==label) {b.updateText(label);b.updateBg(on?ACTION.primary:ACTION.secondary);}
                b.label.color = hexColor(on ? UI.color.gold : UI.color.text);
                b.mark(on);
            });
            for (const {pic,tag,level} of this.ranks) {
                pic.node.active=tag.node.active=t.level<2;
                if (t.level>=2) continue;
                const current=t.level>=level && t.level<level+2;
                this.art.show(pic,guardFrame(t.type,level));
                pic.color=hexColor(current?'#ffffff':'#a8b5ab');
                tag.color=hexColor(current?'#ffda66':'#b7cec2');
                tag.string=current?`◆ ${level}级`:`${level}级`;
            }
            const mobile=s.canMove(t);
            this.moveButton.updateText(s.arranging ? '移防' : mobile ? '紧急移防' : '备战移防');
            this.moveButton.label.fontSize = s.arranging ? 14 : 12;
            this.moveButton.label.color = hexColor(mobile ? '#fff7dc' : '#b6c5ba');
            const job=s.book.training?.type===t.type ? JOBS[s.book.training.job]+'·' : '';
            this.inspectTitle.string = `${job}${t.level===2?def.name:evolution?.name || def.name} · Lv.${t.level}`;
            this.inspectTitle.fontSize=job ? 14 : 16;
            const skill=t.level>=5 && alt ? MASTERY_SKILL[t.type] : evolution?.skill || def.desc;
            const shield=t.type==='bull'?`${coverRange(t)} 内挡${alt?85:60}%`:protector(s.towers,t)?'铁牛保护':'';
            this.inspectStats.fontSize=skill.length>15 || t.level===2 || t.type==='bull'?12:13;
            this.inspectStats.string = `${t.level===2?'预览 · ':''}${skill}\n伤害 ${s.damageFor(t)}  ·  ${onPad(s.region.trails,t)?'高台射程':'范围'} ${s.rangeFor(t)}\n攻击间隔 ${s.intervalFor(t).toFixed(2)} 秒\n耐久 ${guardHP(t)-(t.wear||0)} / ${guardHP(t)}${shield?' · '+shield:''}`;
            const fed = t.fed || 0;
            const stock = s.commonEggs.length;
            this.feedBtn.updateText(fed >= CONFIG.EGG_FEED_MAX ? `蛋液已满 · 伤害 +${CONFIG.EGG_FEED_MAX * Math.round(CONFIG.EGG_FEED_STEP * 100)}%`
                : stock ? `喂 ${Math.min(stock,CONFIG.EGG_FEED_MAX-fed)} 枚蛋 · 强化 ${fed}/${CONFIG.EGG_FEED_MAX}`
                    : `喂蛋强化 ${fed}/${CONFIG.EGG_FEED_MAX} · 暂无普通蛋`);
            this.feedBtn.label.fontSize=14;
            this.upgrade.updateText(t.level >= s.guardCap ? (s.guardCapUnlock ? `农场 Lv.${s.guardCapUnlock} 开放 Lv.${s.guardCap + 1}` : '已进化 · 满级') : `${t.level === 2 ? '进化为'+evolution.name : t.level === 4 ? '觉醒准备' : t.level >= 5 ? '强化护卫' : '升级护卫'} · ${s.towerUpgradeCost(t)}G`);
            this.upgrade.label.fontSize=t.level===2?14:16;
            this.upgrade.node.active=t.level < s.guardCap;
            this.awaken.node.active=this.mode.node.active=t.level>=5;
            if (t.level>=5) {
                const ability=AWAKEN[t.type],amount=Math.floor(t.charge||0),busy=s.towers.find(p=>p.volley)?.volley;
                const status=busy?`${(RECOVERY-busy.elapsed).toFixed(1)}s`:t.dazed?'眩晕':amount===100?'释放':amount+'%';
                const title=ability.name+' '+status,mode=t.manual?'手动':'自动';
                const key=t.type+title+amount;
                if (this.chargeKey!==key) {
                    this.chargeKey=key;
                    this.awaken.updateText(title);this.awaken.updateBg(status==='释放'?ACTION.primary:ACTION.info);
                    this.awaken.mark(status==='释放');
                    const g=this.chargeBar;g.clear();g.fillColor=hexColor('#231e2e');g.rect(-57,-13,114,4);g.fill();
                    if (amount) {g.fillColor=hexColor(ability.color);g.rect(-57,-13,1.14*amount,4);g.fill();}
                }
                if (this.mode.label.string!==mode) {this.mode.updateText(mode);this.mode.updateBg(t.manual?ACTION.primary:ACTION.secondary);}
                this.mode.mark(!!t.manual);
            }
            this.sell.updateText(`拆除 +${salvage(t)}G`);
            this.repairGuard.updateText(t.wear ? `抢修 ${repairPrice(t)}G` : '耐久已满');
            this.sell.label.fontSize = this.repairGuard.label.fontSize = 14;
            const rows: { nodes: Node[]; xs: number[][] }[] = [
                { nodes: [this.upgrade.node], xs: [[0]] },
                { nodes: [this.awaken.node, this.mode.node], xs: [[0], [-36, 76]] },
                { nodes: [this.feedBtn.node], xs: [[0]] },
                { nodes: [this.sell.node, this.repairGuard.node], xs: [[0], [-56, 56]] },
                { nodes: [this.gearButton.node, this.moveButton.node, this.backButton.node], xs: [[0], [-40, 40], [-74, 0, 74]] },
            ];
            const visibleRows = rows.filter(r => r.nodes.some(n => n.active));
            const ys = visibleRows.length > 4 ? [6, -33, -72, -110, -148] : [1, -43, -87, -131];
            visibleRows.forEach((row, i) => {
                const active = row.nodes.filter(n => n.active);
                const xs = row.xs[active.length - 1] || [0];
                const y = ys[i] ?? -148;
                active.forEach((n, j) => n.setPosition(xs[j] ?? 0, y));
            });
        }
    }
}
