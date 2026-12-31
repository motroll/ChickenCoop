import { isPrefabNode, PrefabUI, placeRuntime, runtimeGraphics, sizeRuntime } from './PrefabUI';
import { rescueChick } from './FieldTactics';
import { dailyNeedsAttention } from './Daily';
import { EVOLUTIONS } from './WildPacks';
import { covered } from './WildPacks';
import { farmAccess, openingMutationLocked, openingSkillsLocked, UNLOCK, lessonStage } from './Rookie';
import { NAV } from './Nav';
import { BlockInputEvents, EventTouch, Graphics, Label, Node, Sprite, UITransform, Vec3 } from 'cc';
import { PassView } from './PassView';
import { rankOf, refreshPass } from './HarvestPass';
import { ELITES, SEASONS, Affix } from './Seasons';
import { pose } from './HenMotion';
import { claim, collect, orders, payable, PRICES, refresh, SCENES, unlocked } from './Journal';
import { Sfx } from './Sfx';
import { doubleRaid } from './Siege';
import { isKing, withinMark } from './BeastKings';
import { castArmor, KING_LIMIT, mutationLimit, nextMutationRate, STORY_WAVES, circuitPrize, circuit, contract, bossSkill, cast, TROPHIES, CHAPTERS, COST, SKILL_COOLDOWN, eventOffer, MUTANTS, MUTATION_KEYS, resolveEvent, skillError, SKILLS } from './Adventure';
import { insert, medallion, meter, ribbon, ticket } from './MarketArt';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { GuardArt } from './GuardArt';
import { Sim } from './Sim';
import { onReveal, reveal, UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { hexColor, rgba } from './Utils';
import { GEAR, GRADES } from './Workshop';

function label(parent: Node, value: string, x: number, y: number, size=16, color='#ffeec1') {
    const l = uiLabel(parent,value,size,color,true);
    if (!isPrefabNode(l.node)) l.lineHeight = size+6;
    placeRuntime(l.node,x,y);
    return l;
}
function btn(n: Node, key: string, value: string, x: number, y: number, w: number, h: number, action: () => void, color='#276751') {
    const b = uiButton(n,key,w,h,value,color,action,paintSign); placeRuntime(b.node,x,y);
    if (!isPrefabNode(b.label.node)) { b.label.fontSize = 16; b.label.lineHeight = 21; }
    return b;
}
function mask(parent: Node, id: string, opacity=.68) {
    const n = PrefabUI.mount(parent, id === 'AdventureMenu' ? 'Adventure' : 'Node', 1280, 720); n.name = id;
    const modalLayer = n.getChildByPath('ModalLayer');
    if (modalLayer) modalLayer.active = true;
    const hudLayer = n.getChildByPath('AdventureHUDLayer');
    if (hudLayer) hudLayer.active = false;
    // Modal layers must be opt-in. Prefab roots are authored active so they can
    // be previewed in the editor, but an instantiated layer must stay hidden
    // until its entry point explicitly opens it.
    n.active = false;
    if (!n.getComponent(BlockInputEvents)) n.addComponent(BlockInputEvents);
    const scrim = n.getChildByPath('ModalLayer/Scrim') || n.getChildByName('Scrim');
    const g = scrim?.getComponent(Graphics) || n.getComponent(Graphics) || ((scrim?.getComponent(Sprite) || n.getComponent(Sprite)) ? null : n.addComponent(Graphics));
    if (g) { g.clear(); g.fillColor = rgba('#101e27',opacity); g.rect(-640,-360,1280,720);g.fill(); }
    n.active = false; return n;
}
// The artwork has different amounts of transparent padding below its feet.
const encounterArt = [
    {seal:'board_icon_hatch',    y:-33, effect:''},
    {seal:'board_icon_barn',     y:-29, effect:''},
    {seal:'board_route_workshop',y:-28, effect:''},
    {seal:'board_icon_eggs',     y:-45, effect:'产蛋 ×3'},
    {seal:'board_elite_iron',    y:-46, effect:'多 3 匹狼'},
    {seal:'board_route_season',  y:-40, effect:'65% 得装备'},
    {seal:'board_icon_nest',     y:-33, effect:''},
];
// One touch target includes the seal, action and result; the price is not a separate button.
function choice(parent:Node, art:GuardArt, id:string, y:number, click:()=>void) {
    const button=uiButton(parent,id,352,55,'','#21684e',click,(g,w,h,color,pressed)=>{
        for (const [i,c] of ['#472410','#d99444','#ffdf90',color].entries()) {
            const x=w/2-1.5*i, v=h/2-1.5*i, t=pressed?-1:1;
            g.fillColor=hexColor(c);
            g.moveTo(-x+28,v+t);g.lineTo(x-17,v+t);g.lineTo(x,t);
            g.lineTo(x-17,-v+t);g.lineTo(-x+28,-v+t);g.close();g.fill();
        }
        g.fillColor=rgba('#20150f',.45);g.roundRect(27,-16,125,32,16);g.fill();
    });
    placeRuntime(button.node,167,y);
    medallion(button.node,-146,0,29,'#ffdf98');
    const seal=art.sprite(button.node,'ChoiceIcon',42);placeRuntime(seal.node,-146,0);
    if (!isPrefabNode(button.label.node)) { button.label.fontSize=19;button.label.lineHeight=26; }
    placeRuntime(button.label.node,-45,0);
    const result=label(button.node,'',90,0,16,'#ffe499');
    return {button,result,seal};
}
function birdRow(i:number) { return 113-76*Math.floor(i/2); }
export class AdventureView {
    private progress: {label:Label; meter:Graphics}[]=[];
    private entry: UIButton;
    private daily: UIButton;
    private dailyBadge: Node;
    public openAccount?:()=>void;
    private passView: PassView;
    private tasks: {icon:Sprite;title:Label;desc:Label;bar:Graphics;reward:Label;button:UIButton}[]=[];
    private orderCount: Label;
    private handbookTitle: Label;
    private back: UIButton;
    private scenery: UIButton[]=[];
    private receipt: UIButton;
    private weekly: Label;
    private receiptText: Label;
    private tab=0;
    private displayDay=-1;
    private lastDaily='';
    private crack: Graphics;
    private combo: Label;
    private meter: Graphics;
    private menu: Node;
    /** Main-scene adventure overlay.  The modal board is a separate instance;
     * this instance owns the editable HUD slots shown above the farm. */
    private hudRoot: Node;
    private hudLayer: Node;
    private pages: Node[] = [];
    private tabs: UIButton[] = [];
    private skills: UIButton[] = [];
    private belt: Node;
    private charge: Label;
    private chargeBar: Graphics;
    private beltHint: Label;
    private hintTime = 0;
    private hintSkill = 0;
    private lastCharge = -1;
    private badges: {shade:Graphics; count:Label; cost:Label; title:Label; state:number}[] = [];
    private fieldNotes: Label[]=[];
    private calendar: Label[]=[];
    private maps: Label[] = [];
    private birds: Label[] = [];
    private actors: Sprite[]=[];
    private demo: Graphics;
    private trial=-1;
    private age=0;
    private note: Label;
    private info: Label;
    private encounter: Node;
    private title: Label;
    private story: Label;
    private hint: Label;
    private portrait: Sprite;
    private accept: ReturnType<typeof choice>;
    private leave: ReturnType<typeof choice>;
    private balance: Label;
    private aim: Node;
    private aimRing: Graphics;
    private warning: Label;
    private rescue:UIButton;
    private lost:Sprite;
    private bounty:Label;
    private alarm: Node;
    private bosses: {node:Node; hp:Graphics; title:Label; id:number; age:number; drops:number; receipt:number}[]=[];
    private banner: Node;
    private special: Sprite;
    private caption: Label;
    private last = '';
    public hitsAlarm(x:number,y:number) {
        return (this.alarm.active && Math.abs(x+100)<=233 && Math.abs(y-205)<=23)
            || (this.rescue.node.active && Math.abs(x+479)<=113 && Math.abs(y-140)<=32);
    }
    public get open() { return this.menu.active || this.encounter.active || this.aim.active; }
    /** Drawer entrance, same guard as the yard button. */
    public openTab(tab: number) {
        if (this.open || this.blocked()) return;
        this.menu.active = true;
        if (typeof (this.menu as any).setScale === 'function') reveal(this.menu, .985);
        this.show(tab);
    }
    constructor(parent: Node, dialogs: Node, private s: Sim, private save: FarmSave, private art: GuardArt, private blocked: () => boolean) {
        // Keep the adventure HUD in a real prefab instance.  Previously these
        // slots were created directly under the scene root, so editing the
        // matching nodes in Adventure.prefab had no effect in the running game.
        this.hudRoot = PrefabUI.mount(parent, 'Adventure', 1280, 720);
        this.hudRoot.name = 'AdventureHUD';
        this.hudLayer = this.hudRoot.getChildByPath('AdventureHUDLayer') || this.hudRoot;
        const hudModal = this.hudRoot.getChildByPath('ModalLayer');
        const hudScrim = this.hudRoot.getChildByPath('ModalLayer/Scrim') || this.hudRoot.getChildByName('Scrim');
        const hudBoard = this.hudRoot.getChildByPath('ModalLayer/AdventureBoard') || this.hudRoot.getChildByName('AdventureBoard');
        if (hudModal) hudModal.active = false;
        if (hudScrim) hudScrim.active = false;
        if (hudBoard) hudBoard.active = false;

        this.entry = btn(parent,'AdventureEntry','',243,-310,238,58,() => {
            if (this.open || this.blocked()) return;
            this.menu.active = true;
            if (typeof (this.menu as any).setScale === 'function') reveal(this.menu, .985);
            this.show(0);
        },'#794029');
        this.daily=btn(parent,'DailyEntry','村庄委托',-244,-310,228,58,()=>{
            if (this.open || this.blocked() || s.awaitingReward) return;
            this.menu.active=true;
            if (typeof (this.menu as any).setScale === 'function') reveal(this.menu, .985);
            this.show(farmAccess(s)>=UNLOCK.season && rankOf(s.pass.points)>s.pass.claimed?6:3);
        });
        const letter=art.sprite(this.daily.node,'Envelope',35);
        placeRuntime(letter.node,-83,0);art.show(letter,'yard/board_icon_orders');
        placeRuntime(this.daily.label.node,16,0);
        this.dailyBadge = uiNode('DailyBadge', this.daily.node, 22, 22);
        placeRuntime(this.dailyBadge,95, 20);
        const badge = this.dailyBadge.getComponent(Graphics) || (this.dailyBadge.getComponent(Sprite) ? null : this.dailyBadge.addComponent(Graphics));
        if (badge) {
            badge.clear();
            badge.fillColor = hexColor('#ef4444'); badge.circle(0, 0, 10); badge.fill();
            badge.fillColor = hexColor('#fffdf5'); badge.circle(-3, 3, 2.5); badge.fill();
        }
        this.belt = board(this.hudLayer,art,'BattleSkills','battle_skills',-116,-307,622,98);
        this.belt.active=false;
        onReveal(this.belt,.97);
        const guide=uiButton(this.belt,'SkillGuide',108,66,'','#214a39',()=>this.openTab(0),()=>{});
        placeRuntime(guide.node,-234,-2);
        this.charge=label(guide.node,'',0,17,16,'#a9ffe2');
        const battleEnergyNode = uiNode('BattleEnergy', guide.node);
        this.chargeBar = runtimeGraphics(battleEnergyNode);
        this.beltHint=label(guide.node,'',0,-18,12,'#ffdc8c');
        SKILLS.forEach(([name],i)=>{
            const b=uiButton(this.belt,'QuickCast_'+i,86,86,'','#214a39',()=>{
                if (!this.belt.active || this.open || this.blocked()) return;
                this.use(i);
            },(g,w,h,color,down)=>{
                if (down) {g.fillColor=rgba('#fff5a9',.4);g.circle(0,10,29);g.fill();}
            });
            placeRuntime(b.node,-118+i*90,5);
            const shadeNode = uiNode('SkillShade', b.node);
            const shade = runtimeGraphics(shadeNode);
            placeRuntime(shade.node,0,10);
            const count=label(b.node,'',0,10,20,'#fff5d6');
            const tagNode = uiNode('EnergyCost', b.node);
            const tag = tagNode.getComponent(Graphics) || (tagNode.getComponent(Sprite) ? null : tagNode.addComponent(Graphics));
            if (tag) {
                tag.clear();
                tag.fillColor=hexColor('#c89749');tag.roundRect(11,-19,29,20,9);tag.fill();
                tag.fillColor=hexColor('#11352f');tag.roundRect(12,-18,27,18,8);tag.fill();
            }
            const cost=label(b.node,String(COST[i]),25,-9,13);
            this.badges.push({shade,count,cost,title:label(b.node,name,0,-30,14),state:-1});
        });
        this.combo=label(parent,'',-529,226,21,'#ffed93');
        placeRuntime(this.entry.label.node,0,6);
        const entryMeterNode = uiNode('Energy', this.entry.node);
        this.meter = runtimeGraphics(entryMeterNode);
        for (const air of [false,true]) {
            const node=uiNode(air?'EagleBar':'WeaselBar',this.hudLayer,230,35);
            if (!node.getComponent(Sprite)) paintSign(node.getComponent(Graphics) || node.addComponent(Graphics),230,35,air?'#304364':'#6d3829',false);
            const icon=art.sprite(node,'BossPortrait',34);placeRuntime(icon.node,-91,1);
            art.show(icon,air?'yard/eagle_boss':'yard/weasel_boss');
            const hpNode = uiNode('BossLife', node);
            const hp = runtimeGraphics(hpNode);
            this.bosses.push({node,hp,title:label(node,'',15,6,13),id:-1,age:0,drops:-1,receipt:0});
            node.active=false;
        }
        const react=btn(this.hudLayer,'BossCall','',-100,205,466,46,()=>{
            if (this.open || this.blocked() || !s.enemies.some(e=>!e.dead && e.windup)) return;
            if (cast(s,0)) {
                s.addFloatText('成功打断！',-100,195,'#fff6a3',22);
                Sfx.playCombo(5); this.save.flush();
            }
        },'#98351e');
        this.rescue=btn(this.hudLayer,'RescueChick','',-479,140,226,64,()=>{
            if (this.open || this.blocked() || !rescueChick(s)) return;
            this.rescue.node.active=false;
            Sfx.playCombo(3);this.save.flush();
        },'#23634c');
        placeRuntime(this.rescue.label.node,27,0);
        this.lost=art.sprite(this.rescue.node,'LostBird',59);
        art.show(this.lost,'yard/chick_common');
        this.rescue.node.active=false;
        const order=uiNode('FirstBounty',this.hudLayer,360,41);placeRuntime(order,-112,224);
        if (!order.getComponent(Sprite)) paintSign(order.getComponent(Graphics) || order.addComponent(Graphics),360,41,'#73401f',false);
        this.bounty=label(order,'',0,0,16,'#ffedaa');order.active=false;
        this.alarm=react.node; this.warning=react.label;
        this.banner = uiNode('RareReveal',this.hudLayer,432,76); placeRuntime(this.banner,-100,191);
        if (!this.banner.getComponent(Sprite)) paintSign(this.banner.getComponent(Graphics) || this.banner.addComponent(Graphics),432,76,'#623f67',false);
        const crackNode = uiNode('HatchSpark', this.banner);
        this.crack = runtimeGraphics(crackNode);
        this.special = art.sprite(this.banner,'RareHen',74); placeRuntime(this.special.node,-166,0);
        const authoredCaption = this.banner.getChildByName('RareRevealCaption')?.getComponent(Label);
        this.caption = authoredCaption || label(this.banner,'',34,0,16); this.banner.active = false;
        this.menu = mask(dialogs,'AdventureMenu');
        const p = board(this.menu,art,'AdventureBoard','oak',0,0,936,640);
        this.handbookTitle=label(p,'守夜手册',-187,272,25,'#ffe3a0');
        this.info = label(p,'',148,271,16);
        ['主动技能','远行地图','变异图鉴','村庄委托','我的小院','四季敌情','赛季手册'].forEach((v,i) => {
            const tab=uiButton(p,'Guide_'+i,110,47,v,'#276751',()=>this.show(i),ribbon);
            if (!isPrefabNode(tab.label.node)) tab.label.fontSize = 16;placeRuntime(tab.label.node,0,2);this.tabs.push(tab);
            this.pages.push(uiNode('GuidePage_'+i,p));
        });
        const field=this.pages[5];
        SEASONS.forEach((v,i)=>{
            const x=(i-1.5)*196;
            const pic=art.sprite(field,'Season_'+i,154);placeRuntime(pic.node,x,109);
            sizeRuntime(pic.node,154,77);
            art.show(pic,'weather/'+['spring','sunny','autumn','snow'][i]);
            this.calendar.push(label(field,'',x,49,16,v.color));
            label(field,v.effect,x,24,14,'#fff0ca');
        });
        (Object.keys(ELITES) as Affix[]).forEach((key,i)=>{
            const y=-15-i*49, spec=ELITES[key];
            const pic=art.sprite(field,'Crest_'+key,39);placeRuntime(pic.node,-368,y);
            art.show(pic,'yard/board_elite_'+key);
            this.fieldNotes.push(label(field,'',-277,y,16,spec.color));
            label(field,spec.effect,-66,y,15);
            label(field,spec.counter,225,y,15,'#baf7cc');
        });
        SKILLS.forEach(([name,detail,icon],i) => {
            const y = 121-i*54;
            const pic = art.sprite(this.pages[0],'Ability_'+i,47); placeRuntime(pic.node,-360,y); art.show(pic,'yard/'+icon);
            label(this.pages[0],name+' · '+COST[i],-252,y,16);label(this.pages[0],detail,-20,y,15,'#c7f3d9');
            this.skills.push(btn(this.pages[0],'Cast_'+i,'',282,y,210,44,() => this.use(i)));
        });
        for (let i=0;i<6;i++) {
            const x = i%2 === 0 ? -202 : 202, y=102-93*Math.floor(i/2);
            const map = art.sprite(this.pages[1],'Chapter_'+i,110);placeRuntime(map.node,x-133,y);
            sizeRuntime(map.node,110,62);
            art.show(map,'weather/'+(i ? 'chapter_'+i : 'sunny'));
            this.maps.push(label(this.pages[1],'',x+57,y,14));
            const bird = art.sprite(this.pages[2],'Species_'+i,65);placeRuntime(bird.node,x-140,birdRow(i));
            art.show(bird,'yard/rare_'+MUTATION_KEYS[i]);
            this.actors.push(bird);
            bird.node.on(Node.EventType.TOUCH_END,()=>{
                this.trial=i; this.age=0;
            });
            this.birds.push(label(this.pages[2],'',x+37,birdRow(i),15));
        }
        const pityMeters = this.pages[2].children.filter(c => c.name === 'PityMeter');
        [-202, 202].forEach((x, idx) => {
            const meterNode = pityMeters[idx] || uiNode('PityMeter', this.pages[2], 350, 13);
            sizeRuntime(meterNode,350,13);
            const meter = runtimeGraphics(meterNode);
            placeRuntime(meter.node,x,-122);
            this.progress.push({label:label(this.pages[2],'',x,-96,16),meter});
        });
        const demoNode = uiNode('BirdDemo', this.pages[2]);
        this.demo = runtimeGraphics(demoNode);
        const ordersPage=this.pages[3];
        const sheet=insert(ordersPage,art,'orders',-167,5,498,292);
        label(sheet,'今日委托',-166,119,20,'#763a1d');
        this.orderCount=label(sheet,'',126,119,15,'#755026');
        const orderBars = sheet.children.filter(c => c.name === 'OrderProgress');
        for(let i=0;i<3;i++) {
            const y=57-i*79;
            medallion(sheet,-202,y,29,'#fad590');
            const icon=art.sprite(sheet,'OrderIcon_'+i,45);placeRuntime(icon.node,-202,y);
            const title=label(sheet,'',-108,y+13,17,'#59301c');
            const desc=label(sheet,'',-108,y-12,14,'#725032');
            const barNode = orderBars[i] || uiNode('OrderProgress', sheet);
            const bar = barNode.getComponent(Graphics) || barNode.addComponent(Graphics);placeRuntime(bar.node,40,y-11);
            const reward=label(sheet,'',40,y+12,15,'#914416');
            const button=uiButton(sheet,'Claim_'+i,110,42,'','#236451',()=>{
                if (!claim(s,i,this.displayDay)) { this.show(3);return; }
                Sfx.playSell();const saved=this.save.flush();this.show(3);reveal(button.node,1.26);
                this.note.string=saved ? `已领取 ${orders(s.journal)[i].gold}G 和 1 枚印章` : '本机未能保存，请检查存储空间';
            },(g,w,h,c,pressed)=>{
                if(c==='#526466')return;
                if(c!=='#406755') { ticket(g,w,h,c,pressed);return; }
                g.strokeColor=hexColor(c);g.lineWidth=2;
                g.roundRect(-42,-16,84,32,7);g.stroke();
                g.lineWidth=1;g.roundRect(-38,-12,76,24,4);g.stroke();
            });
            placeRuntime(button.node,169,y);if (!isPrefabNode(button.label.node)) button.label.fontSize = 15;
            this.tasks.push({icon,title,desc,bar,reward,button});
        }
        const hunt=insert(ordersPage,art,'hunt',257,81,318,139,'#213849');
        const wolf=art.sprite(hunt,'WeeklyWolf',104);placeRuntime(wolf.node,-102,0);art.show(wolf,'yard/wolf');
        onReveal(wolf.node,.9,.05);
        label(hunt,'本周首猎',51,41,18,'#ffda83');
        this.weekly=label(hunt,'',51,4,14);
        label(hunt,'史诗追风羽  +  2 印章',51,-41,15,'#ffdb75');
        const shop=insert(ordersPage,art,'consign',257,-70,318,139,'#493023');
        const cart=art.sprite(shop,'Cart',98);placeRuntime(cart.node,-102,0);art.show(cart,'yard/board_route_errand');
        label(shop,'离线代售',51,44,18,'#ffdd9a');
        this.receiptText=label(shop,'',51,11,14);
        this.receipt=btn(shop,'CollectEggs','',51,-31,157,40,()=>{
            const proceeds=s.journal.proceeds;
            if(!collect(s)){this.show(3);return;}
            Sfx.playSell();const saved=this.save.flush();this.show(3);reveal(cart.node,.8);
            this.note.string=saved?`代售货款 +${proceeds}G，已入账`:'本机未能保存，请检查存储空间';
        });
        SCENES.forEach((name,i)=>{
            const n=this.pages[4], x=(i-2)*158;
            const pic=art.sprite(n,'YardPreview_'+i,144);placeRuntime(pic.node,x,65);
            if (i) sizeRuntime(pic.node,144,96);
            art.show(pic,'yard/'+(i?'scenery_'+i:'house_0'));
            label(n,name,x,-8,17);
            this.scenery.push(btn(n,'Scene_'+i,'',x,-61,148,44,()=>{
                if (unlocked(s.journal,i)) { s.journal.scene=i; this.save.flush(); this.show(4); }
            }));
        });
        label(this.pages[4],'完成委托累积印章，解锁后可随时切换 · 不消耗印章',0,-117,15,'#bff1cf');
        this.note = label(p,'',0,-178,15,'#62301e');
        this.passView=new PassView(this.pages[6],s,this.save,art,this.info,this.note,()=>{
            if(this.openAccount){this.menu.active=false;this.openAccount();}
        });
        this.back=btn(p,'GuideBack','返回农场',0,-222,196,43,()=>this.menu.active=false);
        this.encounter = mask(dialogs,'Encounter');
        // Center the modal in the playfield to the left of the 252px sidebar.
        // At x=0 its right edge slides underneath PanelFrame.
        const event = board(this.encounter,art,'EncounterBoard','encounter',-132.5,0,820,432);
        placeRuntime(event,-132.5,0);
        label(event,'田间奇遇',0,181,26,'#ffe79e');
        this.portrait=art.sprite(event,'StoryIcon',144);
        onReveal(this.portrait.node,.84,.045);
        this.title=label(event,'',167,95,25,'#703116');
        this.story=label(event,'',167,48,17,'#60341f');this.story.lineHeight=26;
        this.accept=choice(event,art,'AcceptEvent',-13,()=>this.choose(true));
        this.leave=choice(event,art,'LeaveEvent',-79,()=>this.choose(false));
        this.balance=label(event,'',-202,-157,16,'#ffe5a4');
        this.hint=label(event,'',167,-157,15,'#f3e8bb');
        this.aim = mask(dialogs,'AimCorn',.13);
        const area = uiNode('CornField',this.aim,1015,520); placeRuntime(area,-132.5,5);
        const aimNode = uiNode('CornRadius', this.aim);
        this.aimRing = runtimeGraphics(aimNode);
        const point = (event: EventTouch) => {
            const p = event.getUILocation();
            return this.aim.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
        };
        const preview = (event: EventTouch) => {
            const v = point(event); const g = this.aimRing; g.clear(); g.fillColor = rgba('#fff29c',.24);
            g.circle(v.x,v.y,125); g.fill(); g.strokeColor = hexColor('#fff091'); g.lineWidth=3; g.circle(v.x,v.y,125); g.stroke();
        };
        area.on(Node.EventType.TOUCH_START,preview); area.on(Node.EventType.TOUCH_MOVE,preview);
        area.on(Node.EventType.TOUCH_CANCEL,()=>this.aimRing.clear());
        area.on(Node.EventType.TOUCH_END,(event: EventTouch)=> {
            if (this.aim.active && cast(s,3,point(event))) { this.aim.active=false; this.save.flush(); }
            this.aimRing.clear();
        });
        btn(this.aim,'CancelAim','按住预览，松手落下玉米    ·    点此取消',-100,-309,430,56,()=>this.aim.active=false,'#994624');
        this.update(0);
    }
    private show(tab: number) {
        const s=this.s, a=s.journey;
        const access=farmAccess(s);
        const visible=access>=UNLOCK.village ? [0,1,2,3,4,5] : [0,1,5];
        if (access>=UNLOCK.season) visible.push(6);
        if (!visible.includes(tab)) return;
        this.tabs.forEach((b,i)=>{
            b.node.active=visible.includes(i);
            placeRuntime(b.node,(visible.indexOf(i)-(visible.length-1)/2)*116,186);
        });
        this.handbookTitle.string=tab===3?'村庄委托':tab===6?'赛季手册':'守夜手册';
        this.tab=tab;
        this.trial=-1;this.demo.clear();
        this.actors.forEach((bird,i)=>{
            bird.node.setPosition(i%2?62:-342,birdRow(i));bird.node.angle=0;
        });
        const j=s.journal; refresh(j); this.displayDay=j.day;
        this.pages.forEach((p,i)=>{p.active = i===tab;this.tabs[i].updateBg(i===tab?'#a75324':'#276751');this.tabs[i].mark(i===tab);});
        this.info.string = `${s.region.name}   ·   能量 ${a.energy}/100`;
        this.note.string = [ '技能名旁为能量消耗 · 击败小怪 +2，首领 +16 · 共用 3 秒冷却 · 选招时暂停',
            `每 5 波双首领  ·  ${TROPHIES[0].name} ${a.fangs%3}/3 换史诗${TROPHIES[0].item.name}  ·  ${TROPHIES[1].name} ${a.quills%3}/3 换史诗${TROPHIES[1].item.name}  ·  集齐自动入袋`,
            '每次出壳都计数 · 普通变异不重置鸡王进度 · 重建保留进度 · 点鸡试演，成年生效' ][tab] || '';
        this.note.fontSize = this.note.string.length > 58 ? 13 : 15;
        this.note.lineHeight = this.note.fontSize + 6;
        if (tab===2) {
            this.info.string=`已发现 ${a.seen.length}/6   ·   累计出壳 ${s.farm.hatched} 只`;
            this.progress.forEach(({label,meter:g},i)=>{
                const max=i?KING_LIMIT:mutationLimit(a),value=i?a.kingMisses:Math.min(max-1,a.missed);
                const remaining=!i && a.kingMisses===KING_LIMIT-1 ? 1 : max-value;
                const tint=i?'#ffcf68':'#9fe8c9';
                label.string=`${i?'七彩鸡王':a.seen.length?'任意变异':'首次变异'}  ${value}/${max}   ·   ${remaining===1?'下枚必出':`保底还差 ${remaining} 枚`}`;
                label.color=hexColor(tint);
                g.clear();g.fillColor=hexColor('#c89c54');g.roundRect(-176,-7,352,14,6);g.fill();
                g.fillColor=hexColor('#162d26');g.roundRect(-175,-6,350,12,5);g.fill();
                const width=346*value/max;
                if (width>0) { g.fillColor=hexColor(tint);g.roundRect(-173,-4,width,8,Math.min(4,width/2));g.fill(); }
                g.fillColor=rgba('#112620',.55);
                for (let n=1;n<10;n++)g.rect(-173+34.6*n,-4,1.5,8);
                g.fill();
            });
        }
        if (tab===1 && s.contract) {
            const rule=s.contract;
            this.info.string=`无尽第 ${s.circuit} 轮   ·   ${rule.name}`;
            this.note.string=`${rule.benefit}  /  ${rule.cost}    ·    守住第 ${STORY_WAVES+s.circuit*5} 波奖励史诗${circuitPrize(s.circuit).name}`;
        }
        if (tab>=3) this.info.string=`印章 ${j.stamps} 枚   ·   金币 ${s.gold}G`;
        placeRuntime(this.back.node,tab===6?-150:0,-230);
        if(tab===6)this.passView.paint();
        if (tab===5) {
            const variant=s.watch.evolution && EVOLUTIONS[s.watch.evolution];
            this.info.string=`第 ${s.wave} 波 · ${SEASONS[s.season].name}季 · ${a.scout?ELITES[a.scout].name+'精英':'无随机精英'}${variant?'  +  '+variant.name:''}`;
            this.calendar.forEach((l,i)=>l.string=(s.season===i?'◆ 当前 · ':'')+SEASONS[i].name+'季');
            (Object.keys(ELITES) as Affix[]).forEach((key,i)=>{
                this.fieldNotes[i].string=ELITES[key].name+(a.scout===key || (variant && variant.affix===key)?' · 本波':'');
            });
            this.note.string=variant ? `${variant.name} · ${variant.hint}。备战换阵不会改变本波敌情。` : '第 7 波起增援必有精英，14 波起整备也有精英或进化兽 · 精英额外掉落 8G 和 4 能量';
        }
        if (tab===3) {
            this.note.string='委托每天 0 点刷新（北京时间）   ·   离线每半小时代售一次，最多 8 小时';
            const tasks=orders(j), over=s.waveState==='over';
            this.orderCount.string=`今日已领 ${tasks.filter((_,i)=>j.claimed & (1<<i)).length} / ${tasks.length} 单`;
            tasks.forEach((o,i)=>{
                const t=this.tasks[i], done=!!(j.claimed & (1<<i)), ready=o.value>=o.goal;
                this.art.show(t.icon,'yard/'+o.icon);
                t.title.string=o.title;
                t.desc.string=`${o.text} ${Math.min(o.goal,o.value)}/${o.goal}`;
                t.reward.string=`${o.gold}G + 1 印章`;
                meter(t.bar,o.value/o.goal,107,ready?'#76ce81':'#ffb841');
                t.button.updateBg(done?'#406755':ready && !over?'#ad4b21':'#526466');
                t.button.label.color=hexColor(done?'#296449':ready && !over?'#fff8d9':'#71593e');
                t.button.updateText(done?'已领取':!ready?'进行中':over?'重建后领取':'领取');
            });
            this.weekly.string=j.hunted?'已领取本周奖励\n周一重新开放':'击败本周首只狼王\n第 8 波起每 5 波出现';
            this.receiptText.string=j.proceeds?`已售 ${j.eggs} 枚蛋`:
                !s.freeBeds?'鸡窝无空位，暂停产蛋':'每批至多 6 枚 · 上限 180G';
            this.receipt.updateText(j.proceeds ? over?'重建后领取':`收款 +${j.proceeds}G`:'暂无货款');
            this.receipt.updateBg(j.proceeds && !over?'#a54b21':'#485963');
        }
        if (tab===4) {
            this.note.string=`当前院景 · ${SCENES[j.scene]}    |    在邻里排行同步后，好友参观时也能看到`;
            this.scenery.forEach((b,i)=>{
                const ready=unlocked(j,i);
                b.updateText(i===j.scene?'已布置':ready?'布置':i===4?'击败狼王':`${j.stamps} / ${PRICES[i]} 印章`);
                b.updateBg(i===j.scene?'#9e441c':ready?'#236450':'#485963');b.mark(i===j.scene);
            });
        }
        if (tab===0) this.skills.forEach((b,i)=>{
            const error = skillError(s,i);
            b.updateText(error || (i===3?'选择落点':'立即释放')); b.label.fontSize=error?14:16;
            b.updateBg(error?'#4c6262':'#a44a22');
        });
        if (tab===1) this.maps.forEach((l,i)=>{
            const c=CHAPTERS[i], active = s.region.index===i;
            const start=i*5+1 + STORY_WAVES*Math.floor((s.wave-1)/STORY_WAVES);
            const current=contract(start);
            const status = active ? '当前' : current ? (s.wave>start+4?'已守住':'待挑战') : s.farm.bestWave >= i*5 ? '已抵达' : '未到达';
            const detail = current ? `${current.name} · 史诗${circuitPrize(circuit(start)).name}\n${current.benefit} / ${current.cost}`
                : `${c.trait}\n${a.claimed & (1<<i) ? '已领' : '首通'} · ${c.prize}`;
            l.fontSize=current?13:14;
            l.string = `${start}–${start+4} 波 · ${c.name} · ${status}\n${detail}`;
            l.color=hexColor(active?'#ffda66':'#e0ebd9');
        });
        if (tab===2) this.birds.forEach((l,i)=>{
            const k=MUTATION_KEYS[i], seen=a.seen.includes(k);
            const rate = openingMutationLocked(s) ? '10分钟后开放' : `下枚普通蛋 ${+(100*nextMutationRate(a,k)).toFixed(3)}%`;
            l.string = `${MUTANTS[k][0]} · ${seen?'已发现':'未发现'}\n${MUTANTS[k][1]}\n${rate}`;
            l.color=hexColor(seen?'#ffda66':'#e0ebd9');
        });
    }
    // Quick casts share the handbook's validation, targeting and save path. This strip never pauses play.
    private updateBelt(dt:number, placing:boolean) {
        const s=this.s, a=s.journey;
        this.belt.active=NAV.drawer && s.wave>=5 && lessonStage(s)>=4 && !openingSkillsLocked(s) && !placing && !this.open && !this.blocked()
            && !s.regrouping && !s.awaitingReward && s.waveState!=='over';
        if (!this.belt.active) {this.hintTime=0;return;}
        if (this.lastCharge!==a.energy) {
            this.lastCharge=a.energy;
            this.charge.string=`能量 ${a.energy}`;
            meter(this.chargeBar,a.energy/100,96,'#58d8ad');
            for (let i=0;i<this.badges.length;i++) {
                this.badges[i].cost.color=hexColor(a.energy>=COST[i]?'#96ffdc':'#ff967b');
            }
        }
        this.hintTime=Math.max(0,this.hintTime-dt);
        const error=this.hintTime>0 ? skillError(s,this.hintSkill) : '';
        if (!error) this.hintTime=0;
        this.beltHint.string=error || (s.waveState==='prepare'?'迎敌后可用':'技能手册 ›');
        // One shared cooldown. Redraw only on a sector boundary or when availability changes.
        const steps=60, remaining=Math.ceil(a.cooldown*steps/SKILL_COOLDOWN);
        this.badges.forEach((badge,i)=>{
            const state=remaining || (skillError(s,i) ? -2 : 0);
            if (badge.state===state) return;
            const ready=state===0, g=badge.shade;
            if (ready && badge.state>0) reveal(badge.title.node,.87);
            badge.state=state;
            badge.title.color=hexColor(ready?'#fff0ba':'#c4d1c3');
            badge.count.string=remaining?String(Math.ceil(a.cooldown)):'';
            g.clear();
            if (!ready) {g.fillColor=rgba('#091721',remaining ? .22 : .47);g.circle(0,0,31);g.fill();}
            if (remaining) {
                g.fillColor=rgba('#08151c',.67);g.moveTo(0,0);
                for(let n=0;n<=remaining;n++) {
                    const a=n*Math.PI*2/steps; g.lineTo(-29*Math.sin(a),29*Math.cos(a));
                }
                g.close();g.fill();
                g.fillColor=rgba('#0b1923',.78);g.circle(0,0,13);g.fill();
            } else if (ready) {
                g.strokeColor=hexColor('#ffeb89');g.lineWidth=2;g.circle(0,0,30);g.stroke();
            }
        });
    }
    private use(i:number) {
        const error=skillError(this.s,i);
        if (error && !this.menu.active) {
            this.hintSkill=i; this.beltHint.string=error; this.hintTime=1.6; return;
        }
        this.hintTime=0;
        if (error) { this.note.string=`${SKILLS[i][0]} · 消耗 ${COST[i]} 能量 · ${error}`;return; }
        if (i===3) { this.aimRing.clear();this.aim.active=true;this.menu.active=false;return; }
        if (cast(this.s,i)) { this.menu.active=false; this.save.flush(); }
    }
    private choose(yes:boolean) {
        if (!this.encounter.active || this.s.journey.event<0) return;
        const error=resolveEvent(this.s,yes);
        if (error) { this.hint.string=this.blockHint(error);return; }
        this.encounter.active=false;this.save.flush();
    }
    private blockHint(error:string) {
        return `${error}，可选「${this.leave.button.label.string}」`;
    }
    private presentEvent() {
        const s=this.s, a=s.journey, {event,price,blocked}=eventOffer(s);
        const sale=a.event===2 ? GEAR[a.offer-1] : null;
        this.title.string=event.name;
        this.story.string=sale ? `${GRADES[sale.grade]} · ${sale.name}    ${sale.stat}\n${event.story}` : event.story;
        this.art.show(this.portrait,'yard/'+(sale?'gear_'+sale.icon:event.icon));
        const egg=openingMutationLocked(s)?'10分钟后开放变异':a.kingMisses===KING_LIMIT-1?'必出七彩鸡王':a.missed>=mutationLimit(a)-1?'必出变异':'20% 变异';
        const art=encounterArt[a.event];
        this.portrait.node.setPosition(-202,art.y);
        this.portrait.color=hexColor(a.event===0?'#ffcf4b':'#ffffff');
        this.art.show(this.accept.seal,'yard/'+art.seal);
        this.art.show(this.leave.seal,'yard/'+(event.payout?'card_purse':'board_route_errand'));
        this.accept.button.updateText(event.accept);
        this.accept.button.updateBg(blocked?'#726958':'#21684e');
        this.accept.seal.color=hexColor(blocked?'#aca394':'#ffffff');
        this.accept.result.string=price?`−${price}G`:a.event===0?egg:art.effect;
        this.leave.button.updateText(event.leave);
        this.leave.button.updateBg('#38546b');
        this.leave.result.string=event.payout?`+${event.payout}G`:a.event===4?'正常迎敌':'保留金币';
        this.balance.string=`金币 ${s.gold}G     ·     鸡窝空位 ${s.freeBeds}`;
        this.hint.string=blocked ? this.blockHint(blocked) : '战斗已暂停，选好后继续';
        this.hint.color=hexColor(blocked?'#ffcf86':'#f3e8bb');
        this.encounter.active=true;this.save.flush();
    }
    public update(dt:number, placing=false) {
        const s=this.s, a=s.journey;
        if (this.menu.active && this.tab===2 && this.trial>=0) {
            const i=this.trial, x=i%2?62:-342, y=birdRow(i);
            this.demo.clear();
            this.actors.forEach((pic,k)=>{
                pic.node.setPosition(k%2?62:-342,birdRow(k));pic.node.angle=0;
            });
            const age=this.age+=dt;
            if (age>=1.2) this.trial=-1;
            else {
                const p=pose(this.demo,{key:MUTATION_KEYS[i],tx:x+40,ty:y,age,duration:1.2},x,y,true);
                this.actors[i].node.setPosition(x+p.dx,y+p.dy);this.actors[i].node.angle=p.angle;
            }
        }
        const j=s.journal;
        refresh(j);
        this.entry.node.active=lessonStage(s)>=4 && !openingSkillsLocked(s) && !NAV.drawer;
        const access=farmAccess(s), season=access>=UNLOCK.season;
        this.daily.node.active=access>=UNLOCK.village && !s.canRunErrand && !s.regrouping && !NAV.drawer;
        this.dailyBadge.active=this.daily.node.active && dailyNeedsAttention(s.daily);
        if(refreshPass(s))this.save.flush();
        const due=season ? rankOf(s.pass.points)-s.pass.claimed : 0;
        const markDaily=[access,s.pass.day,s.pass.points,s.pass.claimed,j.kills,j.hatch,j.casts,j.waves,j.claimed,j.proceeds,j.stamps,j.day,s.daily.login,s.daily.streak,s.daily.lastSign,s.daily.makeupSeason].join(':');
        if (markDaily!==this.lastDaily) {
            this.lastDaily=markDaily;
            // Claims repaint their own page. A second repaint would immediately erase the receipt.
            const receiptPage=this.tab===3 || this.tab===6;
            if (this.menu.active && this.tab>=3 && (!receiptPage || this.displayDay!==j.day)) this.show(this.tab);
            this.tabs[6].updateText(due?'赛季可领':'赛季手册');
            const ready=payable(j);
            this.daily.updateText(due?`赛季 · 可领 ${due} 档`:j.proceeds?`委托 · 代售 +${j.proceeds}G`:ready?`村庄委托 · 可领 ${ready}`:`${season?'委托与赛季':'村庄委托'} · ${j.stamps} 印章`);
            this.daily.label.fontSize=this.daily.label.string.length>12?13:15;
            this.daily.updateBg(due || ready || j.proceeds?'#9f461e':'#20614e');
        }
        const playing=!s.regrouping && !s.awaitingReward && !placing && !this.open && !this.blocked()
            && (s.waveState==='spawning' || s.waveState==='fighting');
        this.rescue.node.active=playing && s.field.rescue>0;
        if (this.rescue.node.active) {
            this.rescue.updateText(`点救迷路的小鸡\n${Math.ceil(s.field.rescue)} 秒  ·  +10G`);
            this.lost.node.setPosition(-78,Math.abs(Math.sin(s.field.rescue*5))*6);
        }
        this.bounty.node.parent.active=playing && !s.field.resolved && !s.reveal && (s.wave===2 || (s.wave===3 && !!a.scout));
        if (this.bounty.node.parent.active) this.bounty.string=s.wave===2
            ? `连击  ${s.combo} / 3    ·    集火快速击退敌人   +8G`
            : `拦住${a.scout?ELITES[a.scout].name:''}精英  ·  别让它伤到鸡舍   +12G`;
        this.combo.node.active=s.combo>=3 && !this.open && !this.blocked();
        if (this.combo.node.active) {
            this.combo.string=`${s.combo} 连击`;
            this.combo.color=hexColor(s.combo>=10?'#ffb945':'#ffef92');
            this.combo.node.setPosition(-532,221+Math.max(0,s.comboTime-1.42)*19);
        }
        // A stale authored root can briefly become active before its dynamic
        // event content is filled. Never leave that blank board over the farm.
        if (this.encounter.active && !this.title.string) this.encounter.active = false;
        if (!this.open && a.event>=0 && !this.blocked()) this.presentEvent();
        this.updateBelt(dt, placing);
        this.bosses.forEach((bar,i)=>{
            const e=s.enemies.find(v=>!v.dead && v.kind===(i?'eagle_boss':'weasel_boss'));
            // Keep the receipt readable at 10x, even when damage numbers fill the float pool.
            const drops=i?a.quills:a.fangs;
            if (bar.drops>=0 && drops>bar.drops) bar.receipt=2.8;
            bar.drops=drops;
            bar.node.active=(!!e || bar.receipt>0) && !this.open && !this.blocked() && !s.regrouping && s.waveState!=='over';
            if (!e) {
                bar.id=-1;
                if (!bar.node.active) return;
                bar.receipt=Math.max(0,bar.receipt-dt);
                bar.node.setPosition(-100+(i?118:-118),249);
                bar.hp.clear();bar.title.node.setPosition(15,0);
                const trophy=TROPHIES[i];
                bar.title.string=drops%3?`宝箱 +1  ·  ${trophy.name} ${drops%3}/3`:`宝箱 +1  ·  史诗${trophy.item.name}`;
                return;
            }
            bar.receipt=0;bar.title.node.setPosition(15,6);
            if (bar.id!==e.id) { bar.id=e.id; bar.age=0; }
            bar.age+=dt;
            const slide=Math.pow(Math.max(0,1-bar.age/.45),3);
            bar.node.setPosition(-100+(i?1:-1)*(118+slide*112),249);
            const ratio=Math.max(0,e.hp/e.maxHp);
            const armor=castArmor(s.wave,e);
            const stage=armor?`减伤${armor}%`:e.windup?(e.secondCast?'狂暴蓄力':'蓄力'):e.enraged?'狂暴':bar.age<1.1?'来袭':'进攻';
            bar.title.string=`${i?'鹰王':'黄鼠狼王'}  ·  ${stage}   ${Math.ceil(ratio*100)}%`;
            const g=bar.hp;g.clear();
            g.fillColor=hexColor('#2c1921');g.rect(-71,-10,170,6);g.fill();
            g.fillColor=hexColor(e.enraged?'#ff6045':i?'#8fe2ff':'#ffbd53');
            g.rect(-70,-9,168*ratio,4);g.fill();
            g.fillColor=hexColor('#fff1bd');g.rect(13,-11,2,8);g.fill();
        });
        let boss:Sim['enemies'][number] | undefined;
        for (const e of s.enemies) if (!e.dead && e.windup && (!boss || e.windup<boss.windup!)) boss=e;
        this.alarm.active=!!boss && !s.regrouping && s.waveState!=='over';
        if (boss && isKing(boss)) {
            this.warning.fontSize=15;
            const left=(Math.ceil(boss.windup!*10)/10).toFixed(1);
            const action=skillError(s,0) || '点此怒吼 −30';
            const threatened=s.towers.some(t=>boss!.markedGuards?.includes(t.id) && withinMark(boss!,t));
            const response=boss.role==='leader' ? s.book.lamp>=boss.windup!?'灯光驱狼':s.book.lamp<0?'提灯减一狼':'冰冻止嚎'
                : boss.role==='roar' ? threatened?(placing?'点圈外空地':'点护卫移防'):'已避开' : s.book.lamp<0?'提灯破吼':'铁牛护阵';
            this.warning.string=`${bossSkill(boss)} ${left}s  ·  ${response}  |  ${action}`;
        } else if (boss) {
            this.warning.fontSize=16;
            this.warning.string=`${covered(s,boss) ? '护送拆台 +25%' : boss.role==='siege' && doubleRaid(s.wave) ? '拆台并震晕护卫' : bossSkill(boss)} ${(Math.ceil(boss.windup!*10)/10).toFixed(1)} 秒    |    ${skillError(s,0) || '点击怒吼打断  −30 能量'}`;
        }
        const mark=`${s.circuit}:${s.region.index}:${a.energy}:${Math.ceil(a.cooldown)}:${Math.ceil(a.harvest)}:${!!boss}:${a.raid}`;
        if (this.last!==mark) {
            this.last=mark;
            const title = boss ? '怒吼打断' : a.raid ? '狼群将至' : a.harvest ? `丰收 ${Math.ceil(a.harvest)}s` : s.contract ? `无尽${s.circuit} · ${s.contract.name}` : s.region.name;
            this.entry.label.fontSize=s.circuit?14:16;
            this.entry.updateText(`${title} · 技能 ${a.energy}`);
            this.entry.updateBg(boss?'#a33722':'#794029');
            const g=this.meter;g.clear();g.fillColor=hexColor('#361e1a');g.rect(-97,-17,194,7);g.fill();
            if(a.energy) {g.fillColor=hexColor('#6af0c3');g.rect(-96,-16,1.92*a.energy,5);g.fill();}
        }
        const r=s.reveal;this.banner.active=!!r && !boss && !this.open && !this.blocked();
        if (r && this.banner.active) {
            const g=this.crack, age=3.2-r.life, x=-166+Math.sin(age*43)*3;
            g.clear(); this.special.node.active=age>=.72;
            if (age<.72) {
                this.caption.string='蛋壳在发光……';
                g.fillColor=hexColor('#ffcb49');g.ellipse(x,0,21,28);g.fill();
                g.fillColor=hexColor('#fff6c1');g.ellipse(x-3,3,16,23);g.fill();
                if (age>.24) {
                    g.lineWidth=3;g.strokeColor=hexColor('#943f25');g.moveTo(x-18,6);g.lineTo(x-5,-3);g.lineTo(x,6);
                    if (age>.45) {g.lineTo(x+6,-5);g.lineTo(x+18,3);}g.stroke();
                }
                if (age+dt>=.72) Sfx.playTreasure();
            } else {
                this.art.show(this.special,'yard/rare_chick_'+r.key);
                this.caption.string=`变异破壳 · ${MUTANTS[r.key][0]} · 已锁定\n${MUTANTS[r.key][1]}`;
                const burst=Math.min(1,(age-.72)*2);
                this.special.node.setPosition(-166,Math.sin(burst*Math.PI)*18);
                g.fillColor=rgba('#ffdf66',1-burst);
                for(let i=0;i<12;i++) {const d=22+burst*36;g.circle(-166+Math.sin(i*2.62)*d,Math.cos(i*2.62)*d,3);g.fill();}
            }
            if ((r.life-=dt)<=0) s.reveal=s.revealQueue.shift() || null;
        }
    }
}
