import { isPrefabNode, PrefabUI, placeRuntime, runtimeGraphics } from './PrefabUI';
import { CAPTAINS, FRIENDS, nickname, companion, reunionDue, promiseText } from './FarmLife';
import { packPlan } from './WildPacks';
import { VEIL_RANGE, regroupDelay, ELITE_BONUS, BOSS_BONUS, surgeBonus, SURGE_INTERVAL, gearPercent, canChoose, chooseTrial, ORE, PRICES, prize as trialPrize, refine, refineBlock, STATS, TACTICS, TRIALS } from './NightWatch';
import { TEAMS, TEAM_LEVEL, partners } from './Teamwork';
import { BONDS, BOND_RADIUS, paired } from './Seasons';
import { THEMES } from './HarvestPass';
import { chance, crossOf, lampDuration, lightLamp, LINES, pair, pairProblem, plumage, TRAITS } from './Orchard';
import { MUTANTS } from './Adventure';
import { BlockInputEvents, Graphics, Label, Node, Sprite, Vec3, tween } from 'cc';
import { CONFIG } from './Config';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { BREEDS, PERKS, PERK_KEYS, STYLES } from './Growth';
import { GuardArt, guardFrame } from './GuardArt';
import { Sim } from './Sim';
import { reveal, UIButton, uiButton as makeButton, uiLabel as makeLabel, uiNode as makeNode } from './UIKit';
import { hexColor, rgba } from './Utils';
import { dressGuard } from './RelicArt';
import { farmAccess, UNLOCK, lessonStage, LESSONS, LESSON_ORDER, lessonHint, nextLesson, openingSkillsLocked, prize, takePrize, ALL_LESSONS } from './Rookie';
import { NAV } from './Nav';
import { Sfx } from './Sfx';
import { CORE_DESIGNS, CORE_SETS, RELIC_LIMIT, RELIC_RATE, ownsDesign, DESIGNS, matchingGear, pieces, setLabel, SETS, GEAR, GRADES, SLOTS, TALENTS, TINTS, worn } from './Workshop';

const BAG_COLS=5, BAG_SIZE=BAG_COLS*3;
function gearSocket(g:Graphics,w:number,h:number,color:string,pressed:boolean) {
    const r=w/2, selected=color===amber;
    const slot=w===68;
    for (const [i,tint] of ['#261914',selected?'#ffe582':color,'#493024',pressed?'#592d1d':selected?'#58371e':'#17382f'].entries()) {
        g.fillColor=hexColor(tint);
        const a=r-[0,2,5,7][i];
        if(slot)g.circle(0,0,a);else g.roundRect(-a,-a,a*2,a*2,12-i*2);
        g.fill();
    }
    if(selected) {
        g.fillColor=hexColor('#fff6c1');g.moveTo(r-15,r-6);g.lineTo(r-9,r-9);g.lineTo(r-6,r-17);
        g.lineTo(r-3,r-9);g.lineTo(r+4,r-6);g.lineTo(r-3,r-3);g.lineTo(r-6,r+4);g.lineTo(r-9,r-3);g.close();g.fill();
    }
}
function bookmark(g:Graphics,w:number,h:number,c:string,pressed:boolean) {
    const x=w/2,y=h/2;
    for (const [i,tint] of ['#392217','#dfae60',pressed?'#602c20':c].entries()) {
        const a=x-i*2,b=y-i*2;
        g.fillColor=hexColor(tint);g.moveTo(-a,0);g.lineTo(-a+14,b);g.lineTo(a-14,b);g.lineTo(a,0);
        g.lineTo(a-14,-b);g.lineTo(-a+14,-b);g.close();g.fill();
    }
}
const jade = '#296754', blue = '#314f61', amber = '#9e4b21';
/** 每个页签一句话说清"这页要我干什么"，光看标题猜不出来。 */
const GUIDES = [
    '左边是护卫身上的三个槽，右边点一件装备 → 穿戴',
    '点一只鸡，看它的天赋、喜好和要不要留种',
    '第 7 波首次强化，第 9 波起每 3 波一次',
    '同一个护卫凑 2 件或 3 件，自动触发套装效果',
    '按顺序做手记，做完一步领一份奖励',
    '选两只成年鸡，下一枚蛋的血统由它们决定',
    '把搭档摆到 165 距离内，羁绊自动生效',
    '选一件装备，永久提升它的主属性',
];
const LOCKS = [
    '', '农场 Lv.3 开放', '农场 Lv.3 开放', '农场 Lv.3 开放', '', '农场 Lv.4 开放', '', '第 5 波开放星砂精炼',
];
/** 右侧按系统分组，顶部只显示当前组的分支。 */
const GROUPS: { name: string; pages: number[] }[] = [
    { name: '装备', pages: [0, 3, 7] },
    { name: '鸡群', pages: [1, 6] },
    { name: '繁育', pages: [5] },
    { name: '流派', pages: [2] },
    { name: '手记', pages: [4] },
];
const SUBS = ['护卫装备', '装备套装', '星砂精炼', '鸡群天赋', '护卫羁绊'];
function text(n: Node, str: string, x: number, y: number, size = 16, color = '#ffedbd') {
    const key = `Text_${Math.round(x * 10)}_${Math.round(y * 10)}_${size}`;
    const cursors = (text as any)._cursors || ((text as any)._cursors = new WeakMap<Node, Map<string, number>>());
    const map = cursors.get(n) || new Map<string, number>();
    const index = map.get(key) || 0;
    map.set(key, index + 1);
    cursors.set(n, map);
    const authored = n.children.filter(child => child.name === key)[index];
    const label = authored?.getComponent(Label) || makeLabel(n, str, size, color, true);
    label.string = str;
    if (!isPrefabNode(label.node)) {
        label.fontSize = size;
        label.lineHeight = size + 5;
        label.color = hexColor(color);
        label.isBold = true;
    }
    label.node.name = authored ? key : label.node.name;
    placeRuntime(label.node,x, y);
    return label;
}function button(n: Node, id: string, title: string, x: number, y: number, w: number, h: number, click: () => void, color = jade) {
    const btn = makeButton(n, id, w, h, title, color, click, paintSign);
    placeRuntime(btn.node,x, y);
    if (!isPrefabNode(btn.label.node)) { btn.label.fontSize = 16; btn.label.lineHeight = 21; }
    return btn;
}

/** Runtime-created decorative nodes do not necessarily carry a Graphics component.
 * Keep the drawing code safe while preserving authored prefab components when present. */
function graphics(node: Node): Graphics {
    return runtimeGraphics(node);
}

/** The clock stops while this board is open. Only user actions redraw the lists. */
export class WorkshopView {
    public inspect?:(page:number,id:number,back:()=>void)=>void;
    private lessonTarget:{page:number;id:number}|null=null;
    private lifeLesson() {
        const s=this.s;
        if (!this.inspect || !s.arranging || s.farm.level<FRIENDS) return;
        const c=companion(s);
        if (c && reunionDue(s)) return {page:0,id:c.id,title:`${nickname(c)}在等你`,detail:promiseText(s),icon:'yard/'+plumage(c)};
        if (s.farm.level>=CAPTAINS && !s.book.leader && !s.farm.service.some(Boolean) && s.towers.length && s.wave<=14) {
            const t=s.towers[0];
            return {page:2,id:t.id,title:'选出第一位队长',detail:'点这里任命 · 战斗中鼓舞可发动队长技能',icon:guardFrame(t.type,t.level,t.alternate)};
        }
        if (!c || s.album.days || s.book.cared || s.farm.bestLove>=30) return;
        const keep=c.type==='adult' && !c.breeder && c.love>=20;
        if (c.love>=20 && !keep) return;
        const title=keep?`带${nickname(c)}去下一局`:`陪陪${nickname(c)}  ·  亲密 ${c.love}/20`;
        const detail=keep?'点这里留作种鸡，重建保留它的名字和亲密度':`点这里陪伴 · 亲密到 20，${c.type==='adult'?'产蛋':'成长'}快 5%`;
        return {page:0,id:c.id,title,detail,icon:'yard/'+plumage(c)};
    }
    private inspectLife(page:number,id:number) {
        if(!this.inspect || !id || this.s.farm.level<(page===2?CAPTAINS:FRIENDS))return;
        this.setOpen(false);
        this.inspect(page,id,()=>{this.setOpen(true);this.refresh();});
    }
    /** 工坊开合只有一个入口：遮罩、侧边入口、顶栏亮度必须一起切，否则会漏掉某处。 */
    private setOpen(on: boolean) {
        if (on) {
            this.overlay.active = true;
            if (typeof (this.overlay as any).setScale === 'function') {
                this.overlay.setScale(.985, .985, 1);
                tween(this.overlay).to(.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            }
        } else if (typeof (this.overlay as any).setScale === 'function') {
            tween(this.overlay).to(.11, { scale: new Vec3(.985, .985, 1) }).call(() => {
                if (this.overlay.isValid) this.overlay.active = false;
            }).start();
        } else {
            this.overlay.active = false;
        }
        this.entry.node.active = !on;
        this.dimHud(on);
    }
    private watchEntry:UIButton;
    private forge:Node;
    private trials:Node;
    private onTrial=false;
    private design=0;
    private quote=-1;
    private trialWave=0;
    private pickedTrial=0;
    private designs:UIButton[]=[];
    private missions:{button:UIButton;effect:Label;reward:Label}[]=[];
    private watchSwitch:UIButton;
    private watchApply:UIButton;
    private balance:Label;
    private forecastPlan:Label;
    private medals:Label[]=[];
    private lamp:UIButton;
    private parents=[0,0];
    private choices:{pic:Sprite;desc:Label}[]=[];
    private varieties:{label:Label;pic:Sprite}[]=[];
    private forecast:Label;
    private clutch:Label;
    private breedBtn:UIButton;
    private entry: UIButton;
    private hint: UIButton;
    private guideIcon: Sprite;
    private hintKey='';
    private badge: UIButton;
    private teamPage=false;
    private bondSwitch:UIButton;
    private bonds: {name:Label;pair:Label;effect:Label;plus:Label;state:Label; guards:Sprite[]}[]=[];
    private royal=false;
    private relicOnly=false;
    private bagFilter:UIButton;
    private family:UIButton[]=[];
    private kits: { card:Node; source:Label; button:UIButton; items:Label[]; pics:Sprite[] }[]=[];
    private find:Node;
    private findArt:Sprite;
    private findTitle:Label;
    private findInfo:Label;
    private shown:Sim['relicNotice']=null;
    private lessons: {button:UIButton; desc:Label; icon:Sprite; name:Label}[]=[];
    private mute: UIButton;
    private owner: Label;
    private overlay: Node;
    private tab = 0;
    private guide: Label;
    private lessonDone:Label;
    private lessonRoad:Graphics;
    private emptyBag: Node;
    private bagTurns:UIButton[]=[];
    private groupIcons:Sprite[]=[];
    private groupTitle:Label;
    private statLine:Label;
    private tabs: UIButton[] = [];
    private subs: UIButton[] = [];
    private sheets: Node[] = [];
    private guard = 0;
    private portrait: Sprite;
    private score: Label;
    private gearPage: Label;
    private stats: Label;
    private slots: UIButton[] = [];
    private stock: UIButton[] = [];
    private icons: Sprite[] = [];
    private flock: { bird: Sprite; info: Label; effect: Label; lock: UIButton; keep: UIButton }[] = [];
    private builds: { title: Label; status: Label }[] = [];
    private nurtureFocusButtons: UIButton[] = [];
    private summary: Label;
    private page = 0;
    private pages = 1;
    private counter: Label;
    private prev: UIButton;
    private next: UIButton;
    private lastCount = -1;
    private picked = 0;
    private slot = -1;
    private note: Label;
    private wear: UIButton;
    private fuse: UIButton;
    public get open() { return this.overlay.active; }

    constructor(parent: Node, dialogs: Node, private s: Sim, private save: FarmSave,
        private art: GuardArt, private blocked: () => boolean, private hideHint:()=>boolean=()=>false,
        private dimHud: (on: boolean) => void = () => {}) {
        const shortcuts = parent.getChildByName('Shortcuts') || parent;
        this.lamp=button(shortcuts,'WatchLamp','',-505,-222,221,59,()=>{
            if (!this.blocked() && !this.hideHint() && !this.open && lightLamp(s)) {
                this.save.flush();this.update();Sfx.playBuild();
            }
        },amber);
        if (!isPrefabNode(this.lamp.label.node)) this.lamp.label.fontSize = 14; placeRuntime(this.lamp.label.node,16,0);
        const lantern=art.sprite(this.lamp.node,'WatchLantern',34);
        placeRuntime(lantern.node,-79,0);art.show(lantern,'yard/board_icon_lantern');
        this.watchEntry=button(shortcuts,'WatchEntry','',-119,-222,498,64,()=>{
            if (!canChoose(s) || this.blocked() || this.hideHint() || this.open) return;
            this.show();this.onTrial=true;this.switchTo(7);
        },amber);
        placeRuntime(this.watchEntry.label.node,18,0);
        const crest=art.sprite(this.watchEntry.node,'TrialCrest',43);
        placeRuntime(crest.node,-211,0);art.show(crest,'yard/gear_lion');
        this.hint=button(shortcuts,'StarterHint','',-119,-222,498,64,()=>{
            if (this.blocked() || this.hideHint() || this.open) return;
            if (this.lessonTarget && this.inspect) {
                const {page,id}=this.lessonTarget;
                if (s.arranging) this.inspect(page,id,()=>this.update());
                return;
            }
            const i=nextLesson(s), ready=!!(s.rookie.done & (1<<i)), hurt=s.coopHp<=s.coopMaxHp*.35 && s.gold>=CONFIG.REPAIR_PRICE;
            this.show();
            if (!hurt && !ready && i===1 && s.bag.some(Boolean)) return;
            this.switchTo(4);
        },jade);
        placeRuntime(this.hint.label.node,18,0);
        this.guideIcon=art.sprite(this.hint.node,'Coach',47);placeRuntime(this.guideIcon.node,-211,0);
        this.entry = button(shortcuts, 'WorkshopEntry', '工坊', 0, -310, 210, 56, () => this.show(), blue);
        placeRuntime(this.entry.label.node,16, 0);
        const stamp = art.sprite(this.entry.node, 'Badge', 40);
        placeRuntime(stamp.node,-75, 0); art.show(stamp, 'yard/board_icon_workshop');
        this.find=makeNode('RoyalFind',shortcuts,402,62);placeRuntime(this.find,-119,-222);
        paintSign(graphics(this.find),402,62,'#462e26',false);
        this.findArt=art.sprite(this.find,'RoyalGear',49);placeRuntime(this.findArt.node,-152,0);
        this.findTitle=text(this.find,'',22,11,17);
        this.findInfo=text(this.find,'',22,-11,14,'#fff2d0');
        this.overlay = PrefabUI.mount(dialogs, 'Workshop', 1280, 720);
        this.overlay.name = 'WorkshopOverlay';
        const scrim = this.overlay.getChildByName('Scrim');
        if (!scrim) throw new Error('[WorkshopView] 缺少 Scrim 节点');
        const g = graphics(scrim);
        g.clear(); g.fillColor = rgba('#091e23', .68); g.rect(-640, -360, 1280, 720); g.fill();
        const panel = board(this.overlay, art, 'WorkshopBoard', 'oak', -36, 0, 936, 640);
        this.groupTitle=text(panel,'护卫工坊',-314,270,23,'#ffdf95');
        const symbols=['board_route_workshop','hen_gold','board_icon_hatch','gear_lion','board_route_life'];
        GROUPS.forEach((group,i)=>{
            const btn=makeButton(this.overlay,'BookGroup_'+i,82,82,group.name,jade,()=>{
                this.onTrial=false;
                this.switchTo(i===1 && farmAccess(this.s)<UNLOCK.talents?6:group.pages[0]);
            },paintSign);
            btn.node.setPosition(i === 0 ? 441 : 454, 192 - i * 96);
            if (!isPrefabNode(btn.label.node)) btn.label.fontSize = 15; btn.label.node.setPosition(0, -20);
            const icon=art.sprite(btn.node,'Chapter',40);placeRuntime(icon.node,0,10);
            art.show(icon,'yard/'+symbols[i]);this.groupIcons.push(icon);this.tabs.push(btn);
        });
        const close=makeButton(panel,'CloseWorkshop',48,48,'×','#a24028',()=>this.setOpen(false),paintSign);
        placeRuntime(close.node,367,267);if (!isPrefabNode(close.label.node)) close.label.fontSize = 29;
        for(let i=0;i<3;i++) {
            const btn=makeButton(panel,'BookSub_'+i,143,45,'',jade,()=>this.pickSub(i),bookmark);
            if (!isPrefabNode(btn.label.node)) btn.label.fontSize = 17;this.subs.push(btn);
        }
        for (let i = 0; i < 8; i++) this.sheets.push(makeNode('Page_' + i, panel));
        // 一行"这页怎么用"，每个页签的入口动作不同，光看标题猜不出来
        this.guide = text(panel, '', 0, 195, 15, '#f3d8a2');
        const [gear, birds, styles, kits, lessons, hatchery, bonds] = this.sheets;
        const watch=this.sheets[7];
        this.forge=makeNode('Forge',watch);this.trials=makeNode('TrialBoard',watch);
        this.balance=text(watch,'',296,162,17,'#ffebbb');
        this.watchSwitch=button(watch,'WatchSwitch','',-216,-222,172,44,()=>{
            this.onTrial=!this.onTrial;this.switchTo(7);
        },blue);
        this.watchApply=button(watch,'WatchApply','',-8,-222,220,44,()=>this.applyWatch(),amber);
        ['常规装备','兽王专属'].forEach((name,i)=>{
            const btn=makeButton(panel,'Family_'+i,138,39,name,jade,()=>{
                if (this.royal===!!i) return;
                this.royal=!!i;this.design=i*CORE_DESIGNS;
                this.refresh();reveal(this.tab===3?kits:this.forge,.97);
            },bookmark);
            placeRuntime(btn.node,-322+i*143,169);if (!isPrefabNode(btn.label.node)) btn.label.fontSize = 16;this.family.push(btn);
        });
        DESIGNS.forEach((d,i)=>{
            const btn=button(this.forge,'Refine_'+i,'',(i%3-1)*264,99-Math.floor((i%CORE_DESIGNS)/3)*81,250,70,()=>{
                this.design=i;this.refresh();
            });
            const pic=art.sprite(btn.node,'ForgeIcon',49);placeRuntime(pic.node,-86,0);
            art.show(pic,'yard/gear_'+d.icon);btn.label.node.setPosition(24,0);
            if (!isPrefabNode(btn.label.node)) btn.label.fontSize = 15;this.designs.push(btn);
        });
        text(this.forge,'同款所有品质共享精炼 · 每级主属性 +1 个百分点 · 不消耗装备 · 重建保留',0,-122,15,'#b7f2df');
        this.forecastPlan=text(this.trials,'',0,114,15,'#ffdf8c');
        for(let i=0;i<6;i++) {
            const badge=makeNode('ChapterSeal_'+i,this.trials,83,32);placeRuntime(badge,-349+i*88,157);
            paintSign(graphics(badge),83,32,'#563823',false);
            this.medals.push(text(badge,'',0,0,14,'#ffde7c'));
        }
        TRIALS.forEach((name,i)=>{
            const y=54-i*74;
            const pic=art.sprite(this.trials,'TrialArt_'+i,49);placeRuntime(pic.node,-365,y);
            art.show(pic,'yard/'+['board_icon_nest','board_elite_iron','gear_lion'][i]);
            const btn=button(this.trials,'Trial_'+i,name,303,y,170,52,()=>{
                if (s.wave%5===0 && !canChoose(s)) return;
                this.pickedTrial=i;this.refresh();
            });
            this.missions.push({button:btn,effect:text(this.trials,'',-60,y+13,16),reward:text(this.trials,'',-60,y-13,15,'#a2efce')});
        });
        BONDS.forEach((b,i)=>{
            const y=111-i*69;
            const row=bonds.getChildByName('BondRow_'+i) || bonds;
            const guards=b.pair.map((type,j)=>{
                const slot='Partner_'+(j===0?'a':'b');
                const pic=art.sprite(row,row.getChildByName(slot)?slot:'Partner_'+type,62);placeRuntime(pic.node,-364+j*72,y);
                return pic;
            });
            this.bonds.push({guards,plus:text(row,'+',-328,y,18),name:text(row,'',-198,y+11,18),
                pair:text(row,'',-198,y-13,13),effect:text(row,'',80,y,15,'#f2efda'),state:text(row,'',331,y,15)});
        });
        this.bondSwitch=button(bonds,'TeamSwitch','查看战术配合',-178,-222,190,44,()=>{
            this.teamPage=!this.teamPage;this.refresh();
        },blue);
        for (const i of [0,1]) {
            const x=i?207:-207;
            const pic=art.sprite(hatchery,'Parent_'+i,77);placeRuntime(pic.node,x-75,104);
            this.choices.push({pic,desc:text(hatchery,'',x+32,104,16)});
            for (const dir of [-1,1]) button(hatchery,'Pick_'+i+'_'+dir,dir<0?'‹':'›',x+dir*163,104,47,46,()=>{
                const hens=this.adults();
                if (!hens.length) return;
                const j=hens.findIndex(c=>c.id===this.parents[i]);
                this.parents[i]=hens[(j+dir+hens.length)%hens.length].id;
                this.refresh();
            },blue);
        }
        text(hatchery,'×',0,104,26);
        this.forecast=text(hatchery,'',0,43,18,'#ffdd80');
        this.clutch=text(hatchery,'',0,12,15,'#cff3d9');
        LINES.forEach((line,i)=>{
            const x=(i-1)*268;
            const pic=art.sprite(hatchery,'Line_'+i,76); placeRuntime(pic.node,x-85,-69);
            this.art.show(pic,'yard/hen_'+line.key);
            this.varieties.push({pic,label:text(hatchery,'',x+35,-69,15)});
        });
        this.breedBtn=button(hatchery,'Pair','配对入孵',-182,-222,250,44,()=>{
            const [a,b]=this.selected();
            if (!pair(s,a,b)) return;
            this.commit();Sfx.playBuild();
        },amber);
        button(kits,'KitPrev','上一位',-342,123,108,39,()=>this.cycle(-1));
        button(kits,'KitNext','下一位',342,123,108,39,()=>this.cycle(1));
        this.owner=text(kits,'',0,123,16);
        SETS.forEach((set,i)=>{
            const x=(i%CORE_SETS-1)*271;
            const card=makeNode('Kit_'+i,kits);placeRuntime(card,x,0);
            const trim=graphics(card);
            trim.fillColor=rgba('#112f29',.76);trim.roundRect(-129,-137,258,238,16);trim.fill();
            trim.strokeColor=rgba(set.color,.64);trim.lineWidth=1.5;trim.roundRect(-126,-134,252,232,14);trim.stroke();
            trim.strokeColor=rgba(set.color,.4);trim.moveTo(-106,-8);trim.lineTo(106,-8);trim.stroke();
            text(card,set.name,0,80,20,set.color);
            const items:Label[]=[], pics:Sprite[]=[];
            for (let k=0;k<3;k++) {
                const px=(k-1)*76;
                const pic=art.sprite(card,'SetArt_'+i+'_'+k,48);placeRuntime(pic.node,px,39);
                art.show(pic,'yard/gear_'+DESIGNS[3*i+k].icon);
                pics.push(pic);
                items.push(text(card,'',px,6,13));
            }
            text(card,'两件 · '+set.pair,0,-24,13,'#f5e1b6');
            text(card,'三件 · '+set.trio,0,-45,13,'#c6f3da');
            const source=text(card,set.source,0,-72,14,'#bddccc');
            const btn=button(card,'FillKit_'+i,'',0,-109,206,39,()=>{
                const t=s.towers[this.guard]; if (!t) return;
                const ids=matchingGear(t,s.bag,i); if (!ids.length) return;
                for (const id of ids) s.equip(t,id);
                Sfx.playBuild();this.commit();reveal(card,.93);
            });
            this.kits.push({card,source,button:btn,items,pics});
        });
        this.lessonRoad=graphics(makeNode('Milestones',lessons));
        const journal=art.sprite(lessons,'TaskBook',144);art.show(journal,'yard/board_route_life');placeRuntime(journal.node,-282,33);
        const paper=makeNode('Paper',lessons); const task=graphics(paper);task.fillColor=hexColor('#ffebbd');
        task.roundRect(-169,-70,528,202,22);task.fill();
        const doneBox=lessons.getChildByName('LessonDoneBox') || lessons;
        this.lessonDone=text(doneBox,'全部手记已完成',95,33,24,'#693815');
        LESSONS.forEach((task,i)=>{
            const y=130-LESSON_ORDER.indexOf(i)*41;
            const row=lessons.getChildByName('LessonRow_'+i) || lessons;
            const pic=art.sprite(row,'LessonIcon_'+i,40); placeRuntime(pic.node,-374,y);
            art.show(pic,'yard/gear_'+GEAR[task.item-1].icon);
            const name=text(row,task.name,95,94,23,'#693815');
            const desc=text(row,'',95,47,16,'#6a4625');
            const btn=button(row,'Lesson_'+i,'',274,y,239,38,()=>{
                if (!takePrize(s,i)) return;
                this.commit();Sfx.playSell();
            });
            if (!isPrefabNode(btn.label.node)) btn.label.fontSize = 15;
            this.lessons.push({button:btn,desc,icon:pic,name});
        });
        this.mute=button(lessons,'MuteGuide','',-193,-222,203,44,()=>{
            s.rookie.muted=!s.rookie.muted;this.commit();
        },blue);
        // 试衣台：护卫站在中间、三个槽贴在人身上——原来三行横条只有文字，看不出"穿"了什么
        const stage=makeNode('FitStage',gear,334,334);placeRuntime(stage,-257,28);
        const sg=graphics(stage);sg.fillColor=hexColor('#c18c48');sg.roundRect(-169,-169,338,338,26);sg.fill();
        const backdrop=art.sprite(stage,'Woodshop',334);art.show(backdrop,'yard/board_forge');
        const guardName=makeNode('GuardName',stage); const bar=graphics(guardName);
        bar.fillColor=rgba('#261e18',.84);bar.roundRect(-120,101,240,62,18);bar.fill();
        button(stage,'PrevGuard','‹',-142,130,40,40,()=>this.cycle(-1),blue);
        button(stage,'NextGuard','›',142,130,40,40,()=>this.cycle(1),blue);
        this.stats=text(stage,'',0,143,18,'#fff1c2');
        this.score=text(stage,'',0,116,14,'#ffdb86');
        this.portrait=art.sprite(stage,'Portrait',150);placeRuntime(this.portrait.node,0,15);
        this.portrait.node.on(Node.EventType.TOUCH_END,()=>this.inspectLife(2,s.towers[this.guard]?.id));
        this.statLine=text(gear,'',-257,-126,14,'#fff1cb');
        const spots=[[-380,48],[-134,48],[-257,-67]];
        spots.forEach(([x,y],i)=>{
            const btn=makeButton(gear,'Slot_'+i,68,68,'','#ad8150',()=>{
                this.slot=i;this.picked=0;this.refresh();
            },gearSocket);
            placeRuntime(btn.node,x,y);this.slots.push(btn);this.addIcon(btn,0,42,4);
        });
        this.gearPage=text(gear,'',124,174,18,'#ffdb87');
        this.bagFilter=makeButton(gear,'BagFilter',139,40,'只看兽王',blue,()=>{
            this.relicOnly=!this.relicOnly;this.page=0;this.turn(0);
        },bookmark);
        placeRuntime(this.bagFilter.node,228,174);if (!isPrefabNode(this.bagFilter.label.node)) this.bagFilter.label.fontSize = 16;
        this.bagTurns.push(button(gear,'GearPrev','‹',332,174,36,36,()=>this.turn(-1),blue),
            button(gear,'GearNext','›',379,174,36,36,()=>this.turn(1),blue));
        const liningNode=makeNode('InventoryLining',gear); const lining=graphics(liningNode);
        lining.fillColor=rgba('#0c211d',.57);lining.roundRect(-65,-137,484,277,22);lining.fill();
        this.emptyBag=makeNode('EmptyBag',gear);
        const parcel=art.sprite(this.emptyBag,'Supply',124);art.show(parcel,'yard/board_route_errand');placeRuntime(parcel.node,177,36);
        text(this.emptyBag,'背包里还没有闲置装备',177,-50,19);
        text(this.emptyBag,'完成手记或击败首领，收集第一件装备',177,-83,15,'#c5e2ca');
        for(let i=0;i<BAG_SIZE;i++) {
            const btn=makeButton(gear,'Bag_'+i,78,78,'',blue,()=>{
                const item=this.inventory()[this.page*BAG_SIZE+i];
                if(item){this.picked=item.id;this.slot=-1;this.refresh();reveal(btn.node,.89);}
            },gearSocket);
            placeRuntime(btn.node,-9+(i%BAG_COLS)*93,90-Math.floor(i/BAG_COLS)*90);
            this.stock.push(btn);this.addIcon(btn,0,50,5);
        }
        this.wear = button(gear, 'Wear', '', -209, -222, 190, 44, () => this.change());
        this.fuse=makeButton(gear,'Fuse',184,44,'',amber,()=>this.merge(),bookmark);
        placeRuntime(this.fuse.node,0,-222);if (!isPrefabNode(this.fuse.label.node)) this.fuse.label.fontSize = 15;
        for (let i = 0; i < 5; i++) {
            const y = 126 - i * 49;
            const bird = art.sprite(birds, 'Bird_' + i, 44); placeRuntime(bird.node,-367, y);
            bird.node.on(Node.EventType.TOUCH_END,()=>this.inspectLife(0,s.chickens[this.page*5+i]?.id));
            const info = text(birds, '', -228, y, 15);
            const effect = text(birds, '', 47, y, 14, '#c6f3da');
            const lock = button(birds, 'Lock_' + i, '', 351, y, 85, 39, () => {
                const c = this.s.chickens[this.page * 5 + i];
                if (c && !c.breeder) { c.locked = !c.locked; this.commit(); }
            });
            const keep = button(birds, 'Keep_' + i, '', 257, y, 88, 39, () => {
                s.selectBreeder(s.chickens[this.page * 5 + i]); this.commit();
            });
            this.flock.push({bird, info, effect, lock, keep});
        }
        for (let i = 0; i < STYLES.length; i++) {
            const y = 125 - i * 40;
            const title = text(styles, '', -314, y, 17);
            const status = text(styles, '', 294, y, 15);
            text(styles, PERKS[STYLES[i]].detail.replace('\n', '，'), -19, y, 14, '#fff2cb');
            this.builds.push({title, status});
        }
        (['护卫伤害','护卫攻速'] as const).forEach((focus, i) => {
            const btn = button(styles, 'NurtureFocus_' + focus, focus, i ? 104 : -104, -124, 188, 38, () => {
                if (this.s.setNurtureFocus(i ? 'tempo' : 'damage')) {
                    this.commit(); Sfx.playBuild(); reveal(styles, .96);
                }
            }, i ? blue : amber);
            this.nurtureFocusButtons.push(btn);
        });
        this.summary = text(styles, '', -100, -222, 14, '#602f1a');
        this.prev = button(panel, 'BookPrev', '上一页', -200, -110, 112, 38, () => this.turn(-1), blue);
        this.next = button(panel, 'BookNext', '下一页', 200, -110, 112, 38, () => this.turn(1), blue);
        this.counter = text(panel, '', 0, -110, 15);
        this.note = text(panel, '', 0, -176, 15, '#602f1a');
        placeRuntime(makeButton(panel,'WorkshopBack',158,44,'‹  返回农场',blue,()=>this.setOpen(false),bookmark).node,218,-222);
        this.overlay.active = false; this.update();
    }
    private adults() {return this.s.chickens.filter(c=>c.type==='adult');}
    private selected() {return this.parents.map(id=>this.adults().find(c=>c.id===id));}
    private breeding() {
        const s=this.s,[a,b]=this.selected(),line=crossOf(a,b);
        this.choices.forEach(({pic,desc},i)=>{
            const c=i?b:a;
            pic.node.active=!!c;
            if (c) this.art.show(pic,'yard/'+plumage(c));
            desc.string=c ? `第 ${s.chickens.indexOf(c)+1} 只 · ${THEMES[c.edition]?.bird || BREEDS[c.breed].name}\n${TRAITS[c.trait]} · ${c.talent?TALENTS[c.talent][0]:'无天赋'}` : '缺少成年鸡';
        });
        this.forecast.string=line<0 ? '选择两种不同的成年鸡' : `${LINES[line].name}  ·  本次 ${chance(s,line)}%   /   第 ${5-s.book.misses[line]} 次内必出`;
        const eggs=s.eggs.filter(e=>e.cross!==undefined);
        this.clutch.string=`鲜蛋 ${s.eggs.filter(e=>!e.incubating).length}    空床 ${s.freeBeds}    配对孵化中 ${eggs.length}`+(eggs.length?`    最近出壳 ${Math.ceil(Math.min(...eggs.map(e=>(e.incTotalTime-e.incTimer)/s.growthRate)))} 秒`:'');
        this.varieties.forEach(({label},i)=>{
            const l=LINES[i],seen=!!(s.book.seen & (1<<i));
            label.color=hexColor(i===line?'#ffdd80':seen?'#a0ffb9':'#ebdfc3');
            label.string=`${l.name} · ${seen?'已发现':'未发现'}\n${['田园×金 / 彩×钻','田园×彩 / 金×钻','田园×钻 / 金×彩'][i]}\n${l.effect}`;
        });
        const problem=pairProblem(s,a,b);
        this.breedBtn.updateText(problem?'暂不能配对':'配对入孵 · 用 1 枚鲜蛋');
        this.breedBtn.updateBg(problem?'#505958':amber);
        this.note.string=problem || '使用最早的鲜蛋，双亲保留 · 连续 4 次未出，下次必出 · 隐藏鸡自动锁定，成年生效';
    }
    private addIcon(btn: UIButton, x: number, size: number, y = 0) {
        const icon = this.art.sprite(btn.node, 'ItemIcon', size);
        placeRuntime(icon.node,x, y); this.icons.push(icon);
    }
    public update() {
        const s=this.s, r=s.rookie;
        const stage=lessonStage(s), workshop=farmAccess(s)>=UNLOCK.workshop;
        const coachRow=stage<6 && !r.muted && !s.awaitingReward && !s.regrouping && s.waveState!=='over' && !this.hideHint() && !this.blocked();
        const skipBusy=coachRow && !s.album.days && !s.album.pending;
        const firstStepsBusy=coachRow && stage<=4 && !s.canRunErrand;
        const skillsBusy=NAV.drawer && s.wave>=5 && stage>=4 && !openingSkillsLocked(s) && !s.regrouping && !s.awaitingReward && s.waveState!=='over' && !this.hideHint() && !this.blocked();
        const leftBusy=!NAV.drawer || skipBusy || skillsBusy;
        const centerBusy=firstStepsBusy || skillsBusy
            || (NAV.drawer ? (s.waveState==='over' && s.canRunErrand) : (workshop || s.regrouping || s.canRunErrand || farmAccess(s)>=UNLOCK.village || (stage>=4 && !openingSkillsLocked(s))));
        this.lamp.node.setPosition(-505, leftBusy ? -222 : -304);
        const centerY=centerBusy ? -222 : -304;
        this.watchEntry.node.setPosition(-119, centerY);
        this.hint.node.setPosition(-119, centerY);
        this.find.setPosition(-119, centerY);
        this.entry.node.active=workshop && !this.open && !NAV.drawer;
        this.lamp.node.active=stage>=5 && (s.waveState==='spawning' || s.waveState==='fighting') && !s.regrouping && !this.blocked() && !this.open && !this.hideHint();
        if (this.lamp.node.active) {
            const b=s.book;
            const urgent=b.lamp<0 && !!s.field.front && s.field.front.left<=4;
            this.lamp.node.setScale(urgent ? 1+.045*Math.sin(s.sceneTime*10) : 1, urgent ? 1+.045*Math.sin(s.sceneTime*10) : 1, 1);
            this.lamp.updateBg(urgent ? '#f0b429' : amber);
            this.lamp.updateText(urgent
                ? `现在点提灯 · ${Math.ceil(s.field.front!.left)}秒\n可免本次受击`
                : b.lamp<0 ? `提灯 · 减速 35% / ${lampDuration(s)}秒\n${b.hurt?'每晚可用一次':'无伤不用灯，晨奖多 6G'}`
                : b.lamp>0 ? `灯火正盛 · ${Math.ceil(b.lamp)} 秒\n敌群减速 35%` : '灯油已尽 · 下晚补充');
        } else {
            this.lamp.node.setScale(1,1,1);
        }
        this.watchEntry.node.active=workshop && canChoose(s) && !this.open && !this.blocked() && !this.hideHint();
        if (this.watchEntry.node.active) {
            const b=s.watch, plan=b.plan ? TACTICS[b.plan][0] : '双首领';
            this.watchEntry.updateText(`第 ${s.wave} 波 · ${plan}   ›   ${b.trial?TRIALS[b.trial]:'选择试炼'}\n${b.trial?'守住得 '+trialPrize(s.wave,b.trial).text:'常规守夜也得星砂 · 点此查看额外挑战'}`);
        }
        const hurt=s.coopHp<=s.coopMaxHp*.35 && s.gold>=CONFIG.REPAIR_PRICE;
        const lesson=!r.muted && !hurt && stage>=6 ? this.lifeLesson() : undefined;
        this.lessonTarget=null;
        this.hint.node.active=workshop && !s.relicNotice && stage>=6 && !(s.arranging && (packPlan(s.wave) || s.field.plan)) && !s.field.front && !s.field.haze && !this.watchEntry.node.active && !r.muted && (!!lesson || r.claimed!==ALL_LESSONS) && !this.open && !this.blocked() && !this.hideHint()
            && !s.regrouping && !s.canRunErrand && s.waveState!=='over' && !s.enemies.some(e=>!e.dead && e.windup);
        if (this.hint.node.active && lesson) {
            this.lessonTarget=lesson;
            const key=lesson.title+' ›\n'+lesson.detail;
            if (key!==this.hintKey) {
                this.hintKey=key;this.hint.updateText(key);this.hint.updateBg(jade);
                this.art.show(this.guideIcon,lesson.icon);
            }
        } else if (this.hint.node.active) {
            const i=nextLesson(s), ready=!!(r.done & (1<<i));
            const hint=hurt ? `去「科技」点击修理鸡舍，花 ${CONFIG.REPAIR_PRICE}G 恢复 ${CONFIG.REPAIR_HP} 耐久` : ready ? `点击手记领取 ${prize(i)}` : lessonHint(s,i);
            if (hint!==this.hintKey) {
                this.hintKey=hint;
                this.hint.updateText(`${hurt?'鸡舍告急':'新手手记 · '+LESSONS[i].name}${!hurt && ready?' · 已完成':' ›'}\n${hint}`);
                this.hint.updateBg(hurt?'#98351e':ready?amber:jade);
                this.art.show(this.guideIcon,hurt?'yard/card_mend':ready?'yard/gear_'+GEAR[LESSONS[i].item-1].icon:'yard/chick_gold');
            }
        }
        const find=s.relicNotice;
        this.find.active=!!find && !this.open && !this.blocked() && !this.hideHint() && !this.hint.node.active
            && !this.watchEntry.node.active && !s.field.front && !s.field.haze && !s.regrouping && !s.canRunErrand && !(s.arranging && (packPlan(s.wave) || s.field.plan))
            && !s.enemies.some(e=>!e.dead && e.windup) && s.waveState!=='over';
        if (find && this.find.active && this.shown!==find) {
            this.shown=find;
            const set=SETS[CORE_SETS+find.index], item=GEAR[find.id-1];
            this.art.show(this.findArt,item?'yard/gear_'+item.icon:'yard/'+['wolf','tiger','lion'][find.index]);
            this.findTitle.string=item?`${GRADES[item.grade]} · ${item.name}    ${find.reason}`:set.name+' · 本次未掉落';
            this.findTitle.color=hexColor(item?TINTS[item.grade]:set.color);
            const n=[0,1,2].filter(k=>ownsDesign(s,CORE_DESIGNS+3*find.index+k)).length;
            this.findInfo.string=item?`${set.name}   ${n}/3  ·  ${n===3?'已集齐，去工坊穿戴':'已收入工坊背包'}`:`${find.reason}  ·  保底进度已保留`;
            reveal(this.find,.86);reveal(this.findArt.node,.55);
        }
        const n = this.s.bag.reduce((a, b) => a + b, 0);
        if (n === this.lastCount) return;
        this.lastCount = n;
        this.entry.updateText(n ? `工坊 · ${n} 件闲置` : '工坊 · 护卫装备');
    }
    public show(id?: number) {
        if (farmAccess(this.s)<UNLOCK.workshop || this.open || this.blocked()) return;
        this.guard = Math.max(0, this.s.towers.findIndex(t => t.id === id));
        this.relicOnly=false;this.setOpen(true); this.switchTo(0);
    }
    private inventory() { return GEAR.filter(item => this.s.bag[item.id] && (!this.relicOnly || item.set>=CORE_SETS)).sort((a,b) => b.grade - a.grade || a.id - b.id); }
    private switchTo(tab: number) {
        const access=farmAccess(this.s);
        const visible = access>=UNLOCK.talents ? [0,1,2,3,4] : [0,4];
        if (access>=UNLOCK.village) visible.push(5);
        visible.push(6);
        if (lessonStage(this.s)>=5) visible.push(7);
        if (access<UNLOCK.workshop) return;
        if (!visible.includes(tab)) {
            this.note.string=LOCKS[tab];
            return;
        }
        if (tab===7) {
            this.pickedTrial=this.s.watch.trial;
            this.trialWave=this.s.wave;
        }
        if (tab===5) {
            const hens=this.adults();
            this.parents=[hens[0]?.id,(hens.find(c=>c.breed!==hens[0].breed)||hens[1])?.id];
        }
        this.tab = tab; this.page = 0; this.slot = -1;
        this.picked = this.inventory()[0]?.id || 0;
        const gi = Math.max(0, GROUPS.findIndex(g => g.pages.includes(tab)));
        const group = GROUPS[gi];
        this.groupTitle.node.setPosition(gi<2?-314:0,270);
        this.groupTitle.string=['护卫工坊','鸡群与羁绊','定向繁育','流派图谱','农场手记'][gi];
        this.tabs.forEach((btn,i)=>{
            btn.node.active = true;
            btn.node.setPosition(i===gi?441:454,192-i*96);
            const open = GROUPS[i].pages.some(p => visible.includes(p));
            this.groupIcons[i].color=hexColor(open?'#ffffff':'#968a78');
            btn.updateBg(i===gi ? amber : open ? jade : '#4b4f47');
            btn.mark(i===gi);
        });
        // 单页组不显示重复的子页签
        const first = gi === 0 ? 0 : gi === 1 ? 3 : -1;
        const count = first < 0 ? 0 : group.pages.length;
        this.subs.forEach((btn,j)=>{
            btn.node.active = j < count;
            if (j < count) {
                btn.node.setPosition((j-(count-1)/2)*145+16,268);
                btn.updateText(SUBS[first+j]);
                const open = visible.includes(group.pages[j]);
                const activeSub = j===group.pages.indexOf(tab);
                btn.updateBg(activeSub ? amber : open ? '#3d5c4e' : '#4b4f47');
                btn.mark(activeSub);
            }
        });
        this.sheets.forEach((sheet,i)=>{ sheet.active = i===tab; });
        reveal(this.groupIcons[gi].node,.78);
        this.guide.node.active=tab!==0;
        this.guide.string = tab===7 && this.onTrial ? '选一场首领试炼，守住后领取星砂和装备' : GUIDES[tab];
        this.refresh();
    }
    /** 点子页签：换成这一组里的第 j 页。 */
    private pickSub(j: number) {
        const gi = GROUPS.findIndex(g => g.pages.includes(this.tab));
        const target = GROUPS[gi]?.pages[j];
        if (target !== undefined) { this.onTrial = false; this.switchTo(target); }
    }
    private turn(step: number) {
        this.page = (this.page + step + this.pages) % this.pages;
        this.picked = this.inventory()[this.page * BAG_SIZE]?.id || 0; this.slot = -1;
        this.refresh();
    }
    private cycle(step: number) {
        const count = this.s.towers.length;
        if (count) this.guard = (this.guard + step + count) % count;
        this.slot = -1; this.refresh();
    }
    private commit() {
        this.refresh(); this.update();
        const saved=this.save.flush();
        if (!saved) this.note.string = '本机存档失败，请检查剩余空间';
        return saved;
    }
    private change() {
        const t = this.s.towers[this.guard];
        if (!t) return;
        if (this.slot >= 0) {
            const id = t.gear?.[this.slot];
            if (!id || !this.s.takeOff(t, this.slot)) return;
            this.focus(id);
        } else {
            const item = GEAR[this.picked - 1];
            if (!item || !this.s.equip(t, item.id)) return;
            this.picked = 0; this.slot = item.slot;
            reveal(this.slots[item.slot].node,.8);reveal(this.portrait.node,.94);
        }
        this.commit();
    }
    private focus(id: number) {
        if (GEAR[id-1].set<CORE_SETS) this.relicOnly=false;
        this.slot = -1; this.picked = id;
        this.page = Math.floor(this.inventory().findIndex(item => item.id === id) / BAG_SIZE);
    }
    private merge() {
        if (!this.s.merge(this.picked)) return;
        this.focus(this.picked + 1); this.commit();
    }
    private applyWatch() {
        const s=this.s;
        if (this.tab!==7 || !this.open) return;
        if (this.onTrial) {
            if (!chooseTrial(s,this.trialWave,this.pickedTrial)) return;
            const saved=this.commit();Sfx.playButton();
            if (saved) {this.setOpen(false);}
            return;
        }
        if (this.quote<0 || !refine(s,this.design,this.quote)) return;
        const saved=this.commit();Sfx.playBuild();
        // Require an explicit new selection before another purchase, including a rapid double tap.
        this.quote=-1;this.watchApply.node.active=false;
        if (saved) this.note.string=`${DESIGNS[this.design].name} 精炼 +${s.watch.levels[this.design]} · 已生效，继续精炼请重新选择装备`;
    }
    private refreshWatch() {
        const s=this.s,b=s.watch;
        this.balance.string=this.onTrial?`星砂 ${b.ore}  ·  摘星 ${b.hunt.stars.reduce((a,v)=>a+v,0)}/18`:`${s.gold}G   ·   星砂 ${b.ore}   ·   试炼胜场 ${b.clears}`;
        this.subs[2].updateText(this.onTrial?'首领试炼':'星砂精炼');
        this.forge.active=!this.onTrial;this.trials.active=this.onTrial;
        this.watchSwitch.updateText(this.onTrial?'返回精炼台':'首领试炼  ›');
        if (this.onTrial) {
            const available=canChoose(s), wave=Math.ceil(s.wave/5)*5;
            const locked=wave===s.wave && !available;
            if (locked) this.pickedTrial=b.trial;
            this.medals.forEach((l,i)=>{
                const n=b.hunt.stars[i];l.string=`${(i+1)*5}  ${'★'.repeat(n)}${'☆'.repeat(3-n)}`;
                l.color=hexColor(n?'#ffdb6e':wave===(i+1)*5?'#fff4cf':'#cfb599');
            });
            this.guide.string=wave<=30?'六章摘星 · 精英通关 1 星  /  背水通关 2 星  /  背水首领波不点灯且鸡舍无伤 3 星':
                `悬赏 ${b.hunt.wins} 胜   ·   ${b.hunt.best?`最远第 ${b.hunt.best} 轮`:'尚未完成悬赏'}   ·   当前连胜 ${b.hunt.streak}   ·   最高连胜 ${b.hunt.longest}`;
            this.forecastPlan.string=locked ? `第 ${wave} 波 · ${TRIALS[b.trial]} 已锁定    ${b.plan?TACTICS[b.plan][1]:'守住后奖励自动入袋'}` : available && b.plan ? TACTICS[b.plan][1] : `第 ${wave} 波 · 双首领    ${available?'选择期间暂停计时，迎敌前可改选':'每 5 波准备时可选，守住后自动入袋'}`;
            this.missions.forEach(({button,effect,reward},i)=>{
                const p=trialPrize(wave,i), extra=`追加 ${p.count} 只精英`;
                effect.string=[wave>=10?'首领蓄力减伤 55% · 怒吼打断或破甲':'按原节奏守住鸡舍',extra+(regroupDelay(wave,1)<4.8?' · 批间休整缩短 25%':'')+` · 双首领生命 +${ELITE_BONUS}%`,extra+` · 批次间隔减半 · 双首领生命 +${BOSS_BONUS}%`][i];
                reward.string='守住奖励：'+p.text;
                button.updateText(TRIALS[i]+(wave===s.wave && i===b.trial?' · 当前':''));
                button.updateBg(this.pickedTrial===i?amber:blue);button.mark(this.pickedTrial===i);
            });
            const surge=surgeBonus(wave);
            this.note.string=surge && this.pickedTrial===2 ? `背水一战 · 非首领生命 +${surge}% · 首领出场前同批间隔缩短 ${Math.round(100*(1-SURGE_INTERVAL))}%` : available ? `第 ${wave} 波 · 已选「${TRIALS[this.pickedTrial]}」 · 确认后生效，失守不扣星砂` : locked ? `本波奖励：${trialPrize(wave,b.trial).text} · 下次可在第 ${wave+5} 波准备时改选` : `预览第 ${wave} 波 · 准备阶段点击农场下方的试炼牌选择难度`;
            if (wave>=10 && (this.pickedTrial || b.hunt.active)) {
                const cover=this.pickedTrial===2?40:25;
                this.forecastPlan.string=`精英举旗 · 周围敌人减伤 ${cover}%  ·  提灯、破甲或眩晕可压制军旗`;
                if (b.plan) this.note.string=surge && this.pickedTrial===2
                    ? `${TACTICS[b.plan][0]} · 非首领生命 +${surge}% · 首领前同批间隔缩短 ${Math.round(100*(1-SURGE_INTERVAL))}%`
                    : TACTICS[b.plan][1];
                if (this.pickedTrial===2 && wave>=25) this.forecastPlan.string=`军旗减伤 40% · 旗圈内仅 ${VEIL_RANGE} 内可锁敌 · 靠路布防，提灯或控旗可破`;
            }
            this.watchApply.node.active=available;
            this.watchApply.updateText('确认 · '+TRIALS[this.pickedTrial]);
        } else {
            this.designs.forEach((btn,i)=>{
                const d=DESIGNS[i], lv=b.levels[i];
                btn.node.active=(i>=CORE_DESIGNS)===this.royal;
                if (!btn.node.active) return;
                btn.updateText(`${d.name}  +${lv}\n${STATS[d.slot]} +${lv}%  ·  ${lv===PRICES.length?'满级':lv+'/'+PRICES.length}`);
                btn.updateBg(i===this.design?amber:lv?jade:blue);btn.mark(i===this.design);
            });
            const d=DESIGNS[this.design], lv=b.levels[this.design], block=refineBlock(s,this.design);
            this.quote=lv;this.watchApply.node.active=!block;
            this.watchApply.updateText('确认精炼 · '+d.name);
            const cost=lv<PRICES.length ? `花费 ${PRICES[lv]}G + ${ORE[lv]} 星砂` : '';
            this.note.string=block ? `${cost}    ${block}` : `${d.name} · ${STATS[d.slot]} +${lv}% → +${lv+1}%    ${cost}`;
        }
    }
    private refresh() {
        const s = this.s;
        const hasRelics=this.tab===0 && GEAR.some(item=>item.set>=CORE_SETS && s.bag[item.id]);
        if (this.tab===0 && !hasRelics) this.relicOnly=false;
        const stock=this.inventory();
        this.pages = Math.max(1, Math.ceil(this.tab === 0 ? stock.length / BAG_SIZE : s.chickens.length / 5));
        this.page = Math.max(0, Math.min(this.page, this.pages - 1));
        this.prev.node.active = this.next.node.active = this.tab === 1 && this.pages > 1;
        this.counter.node.active = this.tab === 1;
        const guard=s.towers[this.guard];
        this.counter.string = `${this.tab === 0 ? '闲置装备' : '鸡群'}   第 ${this.page + 1} / ${this.pages} 页`;
        const choosing=this.tab===3 || (this.tab===7 && !this.onTrial);
        this.family.forEach((b,i)=>{b.node.active=choosing;b.updateBg(this.royal===!!i?amber:blue);b.mark(this.royal===!!i);});
        if (choosing) {
            this.guide.node.setPosition(144,168);
            this.guide.string=this.tab===3 ? (this.royal?'首猎必掉 · 优先补缺 · 重建保留进度':'同一护卫穿戴两件生效，三件叠加') : '';
        } else this.guide.node.setPosition(0,195);
        this.note.fontSize=15;
        if (this.tab===7) this.refreshWatch();
        else if (this.tab===6) {
            this.bondSwitch.node.active=s.farm.level>=TEAM_LEVEL;
            if (!this.bondSwitch.node.active) this.teamPage=false;
            this.bondSwitch.updateText(this.teamPage?'返回基础羁绊':'查看战术配合');
            this.bonds.forEach(({guards,state,name,pair,effect,plus},i)=>{
                const b=this.teamPage?TEAMS[i]:BONDS[i];
                name.string=b.name;name.color=plus.color=hexColor(b.color);
                pair.string=b.pair.map(t=>CONFIG.TOWERS[t].name).join(' × ');
                effect.string=b.effect;
                const group=s.towers.filter(t=>b.pair.some(v=>v===t.type));
                const linked=group.filter(t=>this.teamPage?partners(s,t.type,t,t).length>0:paired(t,group));
                const missing:string[]=[];
                guards.forEach((pic,j)=>{
                    const type=b.pair[j], rank=j===1 && type===b.pair[0] && group.length<2?0:group.reduce((n,t)=>t.type===type?Math.max(n,t.level):n,0);
                    this.art.show(pic,guardFrame(type,rank,group.some(t=>t.type===type && t.level===rank && t.alternate)));
                    if (!rank) missing.push(CONFIG.TOWERS[type].name);
                    pic.color=hexColor(rank?'#ffffff':'#8a9d94');
                });
                state.string=linked.length?`激活 ${linked.length}/${group.length} 位`:!group.length?'尚未部署':missing.length?'缺'+missing[0]:this.teamPage && group.some(t=>t.dazed)?'护卫眩晕':'距离太远';
                state.color=hexColor(linked.length?'#8ff7be':'#ffcd81');
            });
            this.note.string=this.teamPage?`双牛、双鸮距离 ≤ ${TEAMS[0].radius}  ·  鸭羊、蛙兔距离 ≤ ${TEAMS[1].radius}  ·  眩晕时暂停配合，铁壁减伤不叠加`:`搭档相距 ${BOND_RADIUS} 以内自动激活 · 放置时会标出搭档范围 · 同一护卫的羁绊不叠加`;
        } else if (this.tab===5) this.breeding();
        else if (this.tab===4) {
            const r=s.rookie, cur=nextLesson(s);
            let claimed=0; for (let i=0;i<LESSONS.length;i++) if (r.claimed & (1<<i)) claimed++;
            if (this.lessonDone.node.parent?.name === 'LessonDoneBox') {
                this.lessonDone.node.parent.active = cur < 0;
                this.lessonDone.node.active = true;
            } else {
                this.lessonDone.node.active = cur < 0;
            }
            const line=this.lessonRoad;line.clear();
            const at=(i:number)=>(i-(LESSONS.length-1)/2)*94;
            line.strokeColor=hexColor('#957444');line.lineWidth=4;line.moveTo(at(0),-105);line.lineTo(at(LESSONS.length-1),-105);line.stroke();
            LESSON_ORDER.forEach((id,i)=>{
                line.fillColor=hexColor(id===cur?'#ffcb58':r.claimed&(1<<id)?'#77d296':'#9d9581');
                line.circle(at(i),-105,id===cur?11:7);line.fill();
            });
            this.lessons.forEach(({button,desc,icon,name},i)=>{
                const on=i===cur;
                if (button.node.parent?.name.startsWith('LessonRow_')) {
                    button.node.parent.active = on;
                    icon.node.active=name.node.active=desc.node.active=button.node.active=true;
                } else {
                    icon.node.active=name.node.active=desc.node.active=button.node.active=on;
                }
                if(!on) return;
                icon.node.setPosition(-68,-16);button.node.setPosition(111,-16);
                const done=!!(r.done & (1<<i)), paid=!!(r.claimed & (1<<i));
                desc.string=done ? LESSONS[i].hint : lessonHint(s,i);
                button.updateText(`${paid?'已领':done?'领取':'奖励'} · ${prize(i)}`);
                button.updateBg(paid?'#405651':done?amber:blue);
            });
            this.mute.updateText(r.muted?'开启农场提示':'收起农场提示');
            this.note.string=cur<0 ? `手记 ${claimed}/${LESSONS.length} · 全部完成，奖励已存入工坊`
                : `手记进度  ${claimed} / ${LESSONS.length}    ·    领取奖励后开启下一页`;
        } else if (this.tab===3) {
            this.owner.string=guard ? `${this.guard+1}/${s.towers.length}  ${CONFIG.TOWERS[guard.type].name} Lv.${guard.level}   ·   ${setLabel(guard)}` : '请先部署护卫';
            this.kits.forEach(({card,items,pics,button,source},i)=>{
                card.active=(i>=CORE_SETS)===this.royal;
                if (!card.active) return;
                const record=s.watch.relics[i-CORE_SETS];
                if (record) source.string=record.kills ? `${SETS[i].source.slice(0,2)} · 已猎 ${record.kills} 次 · ${RELIC_LIMIT-record.misses} 次内必得` : SETS[i].source+' · 首猎必得';
                const count=guard ? pieces(guard,i) : 0;
                const available=guard ? matchingGear(guard,s.bag,i).length : 0;
                items.forEach((l,k)=>{
                    const design=DESIGNS[3*i+k], on=guard && worn(guard,k)?.set===i;
                    const owned=ownsDesign(s,3*i+k);
                    l.string=on?'【'+design.name+'】':design.name;
                    l.color=hexColor(on?'#ffdd61':owned?'#a3f4d0':'#adbfba');
                    pics[k].color=hexColor(owned?'#ffffff':'#829994');
                });
                button.updateBg(count===3?amber:available?jade:blue);
                button.updateText(`${count}/3 · ${available?'补齐 '+available+' 个空槽':count===3?'全套生效':count===2?'两件生效':'暂无可补'}`);
            });
            this.note.string=this.royal?`专属掉率 ${RELIC_RATE*100}% · 连续 ${RELIC_LIMIT-1} 次未出，下次必得  |  亮色已拥有，金色已穿戴  ·  只补空槽`:'同一护卫凑齐两件即生效，三件效果叠加 · 只用背包最高品质补空槽，换装请到「装备 › 护卫装备」';
        } else if (this.tab === 1) {
            this.flock.forEach(({bird, info, effect, lock, keep}, i) => {
                const j = this.page * 5 + i, c = s.chickens[j];
                bird.node.active = info.node.active = effect.node.active = lock.node.active = keep.node.active = !!c;
                if (!c) return;
                const adult = c.type === 'adult', talent = c.talent && TALENTS[c.talent];
                this.art.show(bird,'yard/'+plumage(c));
                const identity = ['胆小 · 速度 +4','护雏 · 耐力 +10','贪吃 · 力量 +5'][c.trait] || '普通性格';
                const rescues = c.history?.saves || 0;
                const memory = rescues ? ` · 救援 ${rescues} 次` : '';
                const growth = adult ? '' : ` · 成长 ${this.s.chickGrowthPercent(c)}%`;
                info.string = `【${nickname(c)}】 ${identity}${memory}\n${THEMES[c.edition]?.bird || LINES[c.line]?.name || (c.mutation ? MUTANTS[c.mutation][0] : BREEDS[c.breed].name)} · ${adult ? '成年' : c.raising ? '饲养' : '幼雏'}${growth}`;
                effect.string = !talent ? '孵出的新鸡自带天赋' : c.talent === 'phoenix' && s.phoenixUsed ? '本局重生已使用' : talent[1];
                if (c.mutation) {
                    effect.string = MUTANTS[c.mutation][1] + (talent ? '\n' + talent[1] : '');
                    effect.fontSize = 13;
                } else effect.fontSize = 14;
                if(c.edition!==undefined) {
                    effect.string=(adult?'':'成年后：')+THEMES[c.edition].effect+'\n'+BREEDS[c.breed].name+'蛋'+(c.mutation?' · '+MUTANTS[c.mutation][0]:'');
                    effect.fontSize=13;
                }
                keep.node.active = adult;
                keep.updateText(c.breeder ? '取消留种' : '留种'); keep.updateBg(c.breeder ? amber : blue);
                lock.updateText(c.breeder ? '种鸡' : c.locked ? '已锁定' : '锁定'); lock.updateBg(c.locked ? amber : jade);
            });
            this.note.string = s.farm.level>=FRIENDS?'点鸡的头像查看亲密与喜好 · 陪伴小鸡会直接推进成长 · 重建只带走指定种鸡':'胆小避敌 · 护雏抵挡伤害 · 贪吃抢谷粒 · 重建保留 1 只种鸡';
        } else if (this.tab === 2) {
            const states = [s.weather.key === 'rain' ? '雨天 · 落雷' : '连闪 +2', '冻结后可碎冰', '燃烧可蔓延',
                `伤害 +${s.flockBonus}%`, `伤害 +${s.goldBonus}% · 利息 ${s.interest}G`, s.coopHp <= s.coopMaxHp * .35 ? '攻速 +40%' : '等待残血'];
            this.builds.forEach(({ title, status }, i) => {
                const key = STYLES[i], active = !!s.perks[key];
                title.string = PERKS[key].name;
                title.color = hexColor(active ? '#ffdc72' : '#c2d1c9');
                status.string = active ? states[i] : '尚未获得';
                status.color = hexColor(active ? '#9bffc3' : '#c2d1c9');
            });
            const base = PERK_KEYS.filter(k => !STYLES.includes(k) && s.perks[k]).map(k => `${PERKS[k].name} ×${s.perks[k]}`);
            const nursery = s.farm.path === 2;
            const focus = s.farm.nurtureFocus === 'tempo' ? '护卫攻速' : '护卫伤害';
            this.nurtureFocusButtons.forEach((btn, i) => {
                btn.node.active = nursery;
                const activeFocus = (i === 0) === (focus === '护卫伤害'); btn.updateBg(activeFocus ? amber : blue); btn.mark(activeFocus);
                btn.updateText(`${(i === 0 ? focus === '护卫伤害' : focus === '护卫攻速') ? '已选 · ' : ''}${i ? '护卫攻速' : '护卫伤害'}`);
            });
            const nurture = nursery
                ? `育雏构筑 · ${focus} +${focus === '护卫攻速' ? s.nurtureSpeedBonus : s.nurtureBonus}% · 成年鸡 ${s.chickens.filter(c => c.type === 'adult').length} 只`
                : '';
            this.note.string = [nurture, '第 7 波首选，第 9 波起每 3 波一次 · 重建后重选'].filter(Boolean).join('  ·  ');
            this.summary.string = base.length ? base.slice(0, 3).join('    ') + '\n' + base.slice(3).join('    ') : '本局还没有常规强化';
        } else {
            const t = s.towers[this.guard];
            this.portrait.node.active = !!t;
            if (t) this.art.show(this.portrait, guardFrame(t.type,t.level,t.alternate));
            dressGuard(this.art,this.portrait.node,t,150);
            this.stats.string=t?`${CONFIG.TOWERS[t.type].name}  Lv.${t.level}    ${this.guard+1}/${s.towers.length}`:'尚未部署护卫';
            this.statLine.string=t?`伤害 ${s.damageFor(t)}    范围 ${s.rangeFor(t)}    间隔 ${s.intervalFor(t).toFixed(2)} 秒`:'';
            this.bagFilter.node.active=hasRelics;
            this.bagFilter.updateBg(this.relicOnly?amber:blue);
            this.bagFilter.mark(this.relicOnly);
            this.bagFilter.updateText(this.relicOnly?'显示全部':'只看兽王');
            this.gearPage.node.setPosition(hasRelics?42:124,174);
            this.gearPage.fontSize=hasRelics?16:18;
            this.gearPage.string=`${this.relicOnly?'兽王专属':'装备背包'} · ${stock.reduce((n,v)=>n+s.bag[v.id],0)} 件`+(this.pages>1?`   ${this.page+1}/${this.pages}`:'');
            this.emptyBag.active=!stock.length;
            this.bagTurns.forEach(b=>b.node.active=this.pages>1);
            const stat=(item:typeof GEAR[number])=>{
                const total=gearPercent(s.watch,item.id);
                return total===item.percent ? item.stat : `${STATS[item.slot]} +${total}%（含精炼）`;
            };
            const equippedCount=t?.gear?.filter(Boolean).length || 0;
            this.score.string = t ? `穿戴 ${equippedCount}/3    ${setLabel(t)}` : '';
            [...this.slots, ...this.stock].forEach((btn, i) => {
                const equipped = i < 3;
                const item = equipped ? t && worn(t, i) : stock[this.page * BAG_SIZE + i - 3];
                const icon = this.icons[i];
                btn.node.active = equipped || !!item;
                icon.node.active = !!item;
                if (item) this.art.show(icon, 'yard/gear_' + item.icon);
                if (equipped) {
                    // 槽位牌：图标压在上半，槽名/品质压在下沿，空槽也要看得出这是哪个部位
                    btn.label.fontSize = item?12:15;
                    btn.label.node.setPosition(0,item?-19:0);
                    btn.label.color = hexColor(item ? TINTS[item.grade] : '#93aea6');
                    btn.updateText(item ? GRADES[item.grade] : SLOTS[i]);
                } else {
                    btn.label.fontSize = 13;
                    btn.label.node.setPosition(0,-23);
                    btn.label.color = hexColor(item ? TINTS[item.grade] : '#93aea6');
                    btn.updateText(item ? `${GRADES[item.grade]} ×${s.bag[item.id]}` : '');
                }
                const selected = equipped ? i === this.slot : item?.id === this.picked;
                btn.updateBg(selected?amber:item?TINTS[item.grade]:'#967447');
                btn.mark(selected);
            });
            const item = this.slot >= 0 ? t && worn(t, this.slot) : GEAR[this.picked - 1];
            const old = t && item && worn(t, item.slot);
            this.wear.node.active = !!t && !!item && (this.slot >= 0 || old?.id !== item.id);
            this.fuse.node.active = !!item && this.slot < 0 && item.grade < 5;
            const description=item?.text.replace(item.stat,stat(item));
            this.note.string = item ? `${SLOTS[item.slot]} · ${item.name}   ${description}` : this.slot >= 0 ? `从右侧选择一件${SLOTS[this.slot]}，再按「穿戴到当前护卫」` : farmAccess(s)<UNLOCK.talents ? `首领必掉装备 · 农场 Lv.${UNLOCK.talents} 开放装备套装` : s.farm.level>=CAPTAINS ? '点击护卫任命队长    ·    在「装备套装」可一键补齐空位' : '首领必掉装备 · 切到「装备套装」查看成套效果，或一键补齐空槽';
            if (item && t) {
                const candidate={gear:t.gear?.slice() || [0,0,0]};
                candidate.gear[item.slot]=this.slot>=0?0:item.id;
                this.note.string=`${GRADES[item.grade]} · ${item.name}    ${description}   |   ${this.slot>=0?'卸下':'穿戴'}后：${setLabel(candidate)}`;
                this.note.fontSize=this.note.string.length>48?13:15;
            }
            if (item && item.set>=CORE_SETS) this.note.string=SETS[item.set].name+'  ·  '+this.note.string;
            if (item) {
                this.wear.updateText(this.slot >= 0 ? '卸回背包' : old ? `替换${GRADES[old.grade]}${old.name}` : '穿戴到当前护卫');
                const enough = s.bag[item.id] >= 3;
                this.fuse.updateBg(enough ? amber : '#596362');
                this.fuse.updateText(enough ? `用 3 件合成${GRADES[item.grade + 1]}` : `合成需 3 件 · 现有 ${s.bag[item.id]}`);
            }

        }
    }
}
