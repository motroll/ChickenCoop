import { PrefabUI, uiChild, uiPart } from './PrefabUI';
import { ManorArt } from './ManorArt';
import { FESTIVAL_DECOR } from './Manor';
import type { Layout } from './Manor';
import { isKing, kingHint, LAND_RADIUS, POUNCE_TIME, ROAR_RADIUS, withinMark, wolfSpots } from './BeastKings';
import { onPad, HEIGHT_BONUS, PAD_RADIUS } from './Trails';
import { openingMove, openingSpot } from './Rookie';
import { Landscapes } from './Landscapes';
import { flagStrength, flagUp, FLAG_RADIUS, hasVeil } from './NightWatch';
import { starHen } from './FarmLife';
import { flankingStorm, rangedGuard, FRONT, hazeRange, inFront, scoutHint, STRIKE_TIME } from './FieldTactics';
import { approach, briefing, tactic } from './Maneuvers';
import { forecastPack, highFlight, packPlan } from './WildPacks';
import { roadGap, BASE_HP, coverRange, protector, guardHP, placementGroup, RAID_RADIUS } from './Siege';
import { drawCrystal, guardPose, moveGuard, moveIntruder } from './ActorMotion';
import { CoopMotion } from './CoopMotion';
import { drawAwake } from './AwakeArt';
import { AWAKEN, warded } from './Awakening';
import { dressGuard, drawRelic } from './RelicArt';
import { GuardLayout, pedestal } from './GuardStyle';
import { skinKey } from './HarvestPass';
import { Sfx } from './Sfx';
/**
 * 鸡舍塔防游戏 - 世界视图渲染层
 * 负责绘制高清手绘农场背景、鸡舍、围栏、鸡群、蛋、敌人、防御塔、子弹弹道与爆炸粒子
 */

import { Graphics, Label, Node, Sprite, instantiate } from 'cc';
import { shadowPoint } from './Adventure';
import { partners, shielded, teamFor, TEAM_LEVEL, TEAMS, WALL_WIDTH, teammate } from './Teamwork';
import { BOND_RADIUS, bondFor, partner, ELITES } from './Seasons';
import type { Tower, TowerType } from './Types';
import { WINDUP } from './Adventure';
import { DOOR, indoors, plumage } from './Orchard';
import { pose } from './HenMotion';
import { FarmAir } from './FarmAir';
import { WeatherView } from './WeatherView';
import { GuardArt, guardFrame } from './GuardArt';
import { CONFIG } from './Config';
import { Sim, CRYSTAL_BURST } from './Sim';
import {
    drawChicken,
    drawChickenTrait,
    drawCoop,
    drawCoopHealth,
    drawEagle,
    drawEgg,
    drawWeasel,
} from './UIKit';
import { clamp, hexColor, rgba, roundRect, TAU } from './Utils';

export class WorldView {
    public root: Node;
    private garden: Landscapes;
    private air: FarmAir;
    private weatherView: WeatherView;
    public readonly art = new GuardArt();
    private house: Sprite;
    private houseGroup:Node;
    private building:CoopMotion;
    private twilight:Sprite;
    private windows:Sprite;
    private eaves:Graphics;
    private fallbackRoutes:Sim['region']['routes'];
    public readonly layout=new GuardLayout();
    private darkness=0;
    private clock=0;
    private arrival=new WeakMap<Sim['enemies'][number],number>();
    private scenery: Sprite[]=[];
    private flockLayer: Node;
    private intruderLayer: Node;
    private animals = new Map<number, Sprite>();
    private present = new Set<number>();
    private guardLayer: Node;
    private relicGfx:Graphics;
    private formationRevision=-1;
    private guardians = new Map<number, Node>();
    public dispose(): void {
        this.weatherView.dispose();
        this.art.dispose();
    }
    private bgGfx: Graphics;
    private trailGfx:Graphics;
    private trailRegion=-1;
    private routeGfx: Graphics;
    private depthGfx: Graphics;
    private occlusionGfx: Graphics;
    private flockGfx: Graphics;
    private baseGfx: Graphics;
    private mainGfx: Graphics;
    private fxGfx: Graphics;
    private textContainer: Node;

    // 当前选中的防御装备ID（用于高亮显示射程圈与底座外环）
    public pendingGuard:TowerType|null=null;
    public movingGuard:Tower|null=null;
    public placementPoint:{x:number;y:number}|null=null;
    public preview:Layout|null=null;
    public previewNight=false;
    private manorArt:ManorArt;
    private insideLabel:Label;
    private ghost: Sprite;
    private previewText: Label;
    private suggested: Label;
    private packText: Label;
    public selectedTowerId: number | null = null;

    // 兼容旧槽位ID接口
    public get selectedSlotId(): number | null {
        return this.selectedTowerId;
    }
    public set selectedSlotId(v: number | null) {
        this.selectedTowerId = v;
    }

    // 浮动文字对象池，避免每帧 removeAllChildren / uiLabel 产生垃圾回收与瞬时重排
    private floatTemplate: Node;
    private floatLabels: Label[] = [];

    constructor(parent: Node) {
        this.root = PrefabUI.mount(parent, 'World', 1280, 720);
        this.root.name = 'WorldView';

        const root = this.root;
        const graphics = (path: string) => uiPart(root, path, Graphics);
        this.bgGfx = graphics('BgLayer');
        this.scenery = ['Scenery_-510', 'Scenery_235'].map(name => uiPart(root, name, Sprite));
        this.trailGfx = graphics('Trails');
        this.garden = new Landscapes(root);
        this.manorArt = new ManorArt(root);
        this.twilight = uiPart(root, 'Moonshade', Sprite);
        this.routeGfx = graphics('Routes');
        this.air = new FarmAir(root);
        this.depthGfx = graphics('DepthShadows');
        this.houseGroup = uiChild(root, 'HousePivot');
        this.house = uiPart(this.houseGroup, 'CoopHouse', Sprite);
        this.windows = uiPart(this.houseGroup, 'Windows', Sprite);
        this.eaves = graphics('HousePivot/RoofSnow');
        this.flockLayer = uiChild(root, 'Flock');
        this.flockGfx = graphics('FlockInfo');
        this.baseGfx = graphics('GuardBases');
        this.guardLayer = uiChild(root, 'Guards');
        this.intruderLayer = uiChild(root, 'Intruders');
        this.occlusionGfx = graphics('ForegroundOcclusion');
        this.relicGfx = graphics('RelicEffects');
        this.mainGfx = graphics('MainLayer');
        this.weatherView = new WeatherView(uiChild(root, 'WeatherBack'), this.bgGfx.node, root);
        this.fxGfx = graphics('FxLayer');
        this.textContainer = uiChild(root, 'TextLayer');
        this.floatTemplate = uiChild(this.textContainer, 'FloatText');
        this.floatTemplate.active = false;
        this.building = new CoopMotion(uiChild(root, 'WorkSite'), this.textContainer);
        this.insideLabel = uiPart(root, 'Inside', Label);
        this.ghost = uiPart(root, 'PlacementGhost', Sprite);
        this.suggested = uiPart(root, 'Suggested', Label);
        this.previewText = uiPart(root, 'PlacementText', Label);
        this.packText = uiPart(root, 'PackReport/Message', Label);
    }

    /** Loading/error plate only. The weather and chapter illustrations supply the landscape. */
    public renderBg(routes=[CONFIG.PATH_LEFT,CONFIG.PATH_RIGHT]): void {
        const g=this.bgGfx;
        this.fallbackRoutes=routes;
        g.clear();g.fillColor=hexColor('#9bb26b');g.rect(-640,-360,1280,720);g.fill();
        g.strokeColor=hexColor('#ad804e');g.lineWidth=72;this.strokePaths(g,routes);
        g.strokeColor=hexColor('#e9c18b');g.lineWidth=65;this.strokePaths(g,routes);
    }

    /** 辅助绘制黄鼠狼地面行进路线 */
    private strokePaths(g: Graphics, routes = [CONFIG.PATH_LEFT, CONFIG.PATH_RIGHT]): void {
        for (const path of routes) {
            g.moveTo(path[0].x,path[0].y);
            for (const p of path.slice(1)) g.lineTo(p.x,p.y);
            g.stroke();
        }
    }

    // Separate static layer: rebuild only when the terrain changes, behind the night tint.
    private drawTrails(sim:Sim) {
        const {index,trails}=sim.region;
        if (index===this.trailRegion) return;
        this.trailRegion=index;
        const g=this.trailGfx;g.clear();
        const colors=[[],['#876945','#b99461','#e0b67f','#ffde9a'],['#437896','#71bdd6','#b2e7f6','#efffff'],
            ['#915026','#d0893d','#eeb863','#ffe6a3'],['#562b36','#da5130','#803c3b','#ffac4c'],['#69394c','#b87b54','#d79f6c','#ffedc8']][index];
        for (const {path,pad} of trails.forks) {
            const road=[path[1]];
            // Round the bend within the same 15-unit arrival tolerance used by ground animals.
            for (const i of [2,3]) {
                const a=path[i-1],b=path[i],c=path[i+1];
                for(let j=0;j<=4;j++) {
                    const t=j/4,u=.24*(1-t)**2,v=.24*t*t;
                    road.push({x:b.x+(a.x-b.x)*u+(c.x-b.x)*v,y:b.y+(a.y-b.y)*u+(c.y-b.y)*v});
                }
            }
            road.push(path[4]);
            for (const [i,width] of [50,46,39].entries()) {
                g.strokeColor=hexColor(colors[i]);g.lineWidth=width;
                this.strokePaths(g,[road]);
                for(const p of road.slice(1,-1)) {g.fillColor=hexColor(colors[i]);g.circle(p.x,p.y,width/2);g.fill();}
            }
            // Blend each junction into the baked main road, with an open mouth instead of an end cap.
            const sand=['','#c9a578','#d4e4e9','#c47a50','#7c5157','#e2bdac'][index];
            for (const end of [false,true]) {
                const a=end?road[road.length-1]:road[0],b=end?road[road.length-2]:road[1];
                for(let j=0;j<5;j++) {
                    const k=.062*j;
                    g.fillColor=rgba(sand,.96-.19*j);g.ellipse(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,26-j,20-j);g.fill();
                }
            }
            for (let i=1;i<road.length;i++) {
                const a=road[i-1],b=road[i],len=Math.hypot(b.x-a.x,b.y-a.y),u=(b.x-a.x)/len,v=(b.y-a.y)/len;
                for(let d=9,j=0;d<len-5;d+=14,j++) {
                    const x=a.x+u*d,y=a.y+v*d;
                    if(index===5) {
                        g.strokeColor=hexColor('#895645');g.lineWidth=2;
                        g.moveTo(x-v*19,y+u*19);g.lineTo(x+v*19,y-u*19);g.stroke();
                    }
                    for (const sign of [-1,1]) {
                        const h=sign*(21+Math.sin(j*7+i)*3);
                        g.fillColor=rgba(colors[(i+j)%2],.77);
                        g.rect(x-v*h-3,y+u*h-1,4+(i+j)%4,2+(i*j)%3);g.fill();
                    }
                    const off=13*Math.sin(2.4*j+i);
                    g.fillColor=rgba(j%2 ? colors[3] : colors[1],.75);
                    g.ellipse(x-v*off,y+u*off,index===2 ? 7 : 3.5,1.7);g.fill();
                    if (j%5===2) {
                        g.strokeColor=rgba(colors[3],.92);g.lineWidth=3;
                        g.moveTo(x-u*5-v*6,y-v*5+u*6);g.lineTo(x+u*3,y+v*3);
                        g.lineTo(x-u*5+v*6,y-v*5-u*6);g.stroke();
                    }
                }
            }
            const {x,y}=pad;
            g.fillColor=rgba('#31161e',.28);g.ellipse(x+5,y-11,43,32);g.fill();
            for (const [i,c] of ['#493033','#956545','#4d3632','#f5c060','#406351','#297057'].entries()) {
                const o=[-9,-6,0,0,0,3][i];
                g.fillColor=hexColor(c);g.ellipse(x,y+o,41-i*1.8,35-i*1.6);g.fill();
            }
            for (const dx of [-32,32]) for (const dy of [-12,12]) {g.fillColor=hexColor('#ffdfa0');g.circle(x+dx,y+dy,2);g.fill();}
            for (const dy of [0,12]) {
                g.strokeColor=hexColor('#ffeb95');g.lineWidth=5;
                g.moveTo(x-12,y-8+dy);g.lineTo(x,y+dy);g.lineTo(x+12,y-8+dy);g.stroke();
            }
        }
    }

    // Coordinates relative to the house centre, behind actors and their combat markers.
    private roofSnow(tier:number,skin:number,amount:number) {
        const g=this.eaves;
        g.clear();
        if (!amount || !this.house.spriteFrame || skin===1) return;
        const x=0, y=60;
        const ridge=(dx:number,dy:number,w:number,h=3)=>{
            g.fillColor=rgba('#effaff',amount);g.ellipse(x+dx,y+dy,w,h);g.fill();
        };
        if (skin || tier<4) {
            const top=!skin && tier===0?56:49;
            const span=skin===2?34:skin===3?38:56;
            ridge(0,top,span);ridge(-span*.55,top+1,span*.34,4);
            if (!skin && tier>=2) for (const sign of [-1,1]) ridge(sign*77,17,11);
        } else {
            for (const sign of [-1,1]) {
                if (tier===4) ridge(sign*70,35,20);
                else ridge(sign*70,53,23);
            }
            for (let i=-4;i<=4;i++) ridge(i*8,34-Math.abs(i)*6,6,3.6);
        }
    }

    private bookGrainVisible(sim: Sim): boolean {
        return sim.book.grain > 0;
    }

    /** A compact silhouette badge keeps mutations readable inside a crowded flock. */
    private drawMutationBadge(g: Graphics, c: {id:number; mutation?:string}, x:number, y:number, size:number): void {
        const key=c.mutation;
        if (!key) return;
        const colors:Record<string,string>={
            fortune:'#ffd45a', thunder:'#9fe9ff', frost:'#b8f7ff',
            fighter:'#ff8a62', phoenix:'#ff7848', king:'#e6a6ff',
        };
        const color=colors[key] || '#ffe08a';
        const pulse=.72+.28*Math.sin(this.clock*4+c.id);
        const scale=size/49, haloY=y+4;
        g.strokeColor=rgba(color,.18+.12*pulse);g.lineWidth=2;
        g.ellipse(x,haloY,19*scale,14*scale);g.stroke();
        const bx=x, by=y+31*scale, r=5.5*scale;
        g.strokeColor=rgba('#fff5cf',.9);g.fillColor=rgba(color,.9);g.lineWidth=1.5;
        if (key==='fortune') {
            g.circle(bx,by,r);g.fill();g.stroke();
            g.moveTo(bx-r*.45,by);g.lineTo(bx+r*.45,by);g.stroke();
            g.moveTo(bx,by-r*.45);g.lineTo(bx,by+r*.45);g.stroke();
        } else if (key==='thunder') {
            g.moveTo(bx-2*scale,by-r);g.lineTo(bx+2*scale,by-1*scale);
            g.lineTo(bx-1*scale,by-1*scale);g.lineTo(bx+2*scale,by+r);g.stroke();
        } else if (key==='frost') {
            g.moveTo(bx,by-r);g.lineTo(bx+r,by);g.lineTo(bx,by+r);g.lineTo(bx-r,by);g.close();g.fill();g.stroke();
        } else if (key==='fighter') {
            g.moveTo(bx-r,by-r*.45);g.lineTo(bx,by+r*.45);g.lineTo(bx+r,by-r*.45);g.stroke();
        } else if (key==='phoenix') {
            g.moveTo(bx,by+r);g.lineTo(bx-r*.7,by);g.lineTo(bx-r*.1,by+r*.18);
            g.lineTo(bx,by-r);g.lineTo(bx+r*.45,by+r*.12);g.close();g.fill();g.stroke();
        } else {
            g.moveTo(bx-r,by-r*.35);g.lineTo(bx-r*.45,by+r*.35);g.lineTo(bx,by-r*.05);
            g.lineTo(bx+r*.45,by+r*.35);g.lineTo(bx+r,by-r*.35);g.lineTo(bx,by+r*.55);g.close();g.fill();g.stroke();
        }
    }

    /** High-contrast rings keep hostile silhouettes readable over grass, roads and night tint. */
    private drawEnemyContour(g: Graphics, e: Sim['enemies'][number], renderY: number, size: number, isBoss: boolean, night: number): void {
        if (e.dig) return;
        const pulse=.5+.5*Math.sin(this.clock*5+e.id*.17);
        const color=isBoss?'#ffd15a':e.isAir?'#8de7ff':e.enraged?'#ff765d':e.affix?'#ffc86b':'#ffe0a1';
        const cx=e.x, cy=e.isAir?renderY+size*.18:renderY+size*.34;
        const rx=e.isAir?size*.42:size*.44, ry=e.isAir?size*.22:size*.16;
        // A dark keyline is deliberate: it survives the light grass and pale snow palettes.
        g.strokeColor=rgba('#211923',.82);g.lineWidth=isBoss?7:5;g.ellipse(cx,cy,rx+2,ry+2);g.stroke();
        g.strokeColor=rgba(color,(night>.35?.98:.72)+pulse*.1);g.lineWidth=isBoss?2.8:2;g.ellipse(cx,cy,rx,ry);g.stroke();
        if (isBoss || e.affix || e.enraged || e.assault) {
            g.strokeColor=rgba(color,.22+.25*pulse);g.lineWidth=2;
            g.ellipse(cx,cy,rx+7+pulse*4,ry+4+pulse*2);g.stroke();
        }
    }

    /** Three sparse chevrons tell the eye where an area warning will land without adding text. */
    private drawWarningChevrons(g: Graphics, x: number, y: number, r: number, color: string, phase=0): void {
        const pulse=.5+.5*Math.sin(this.clock*6+phase);
        for (let i=0;i<3;i++) {
            const a=this.clock*.22+phase+i*TAU/3, px=x+Math.cos(a)*(r*.78), py=y+Math.sin(a)*(r*.78);
            const ux=Math.cos(a), uy=Math.sin(a), vx=-uy, vy=ux, w=9+pulse*2, h=13;
            g.strokeColor=rgba('#201822',.94);g.lineWidth=6;
            g.moveTo(px-ux*h-vx*w,py-uy*h-vy*w);g.lineTo(px+ux*3,py+uy*3);g.lineTo(px-ux*h+vx*w,py-uy*h+vy*w);g.stroke();
            g.strokeColor=rgba(color,.95);g.lineWidth=2.5;
            g.moveTo(px-ux*h-vx*w,py-uy*h-vy*w);g.lineTo(px+ux*3,py+uy*3);g.lineTo(px-ux*h+vx*w,py-uy*h+vy*w);g.stroke();
        }
    }

    private animal(id: number, layer: Node, frame: string, x: number, y: number, size: number, left: boolean): boolean {
        this.present.add(id);
        let sprite = this.animals.get(id);
        if (!sprite) {
            sprite = this.art.sprite(layer, 'Animal_' + id, 56);
            this.animals.set(id, sprite);
        }
        const scale = size / 56;
        sprite.node.setScale(left ? -scale : scale, scale, 1);
        sprite.node.setPosition(Math.round(x), Math.round(y));
        return this.art.show(sprite, 'yard/' + frame);
    }

    private drawPlacement(sim: Sim) {
        const point=this.placementPoint, type=this.pendingGuard, moving=this.movingGuard;
        const move=openingMove(sim);
        const spot=moving && move?.guard===moving ? {...move,type:moving.type} : type && !moving ? openingSpot(sim) : undefined;
        if (!type && move) {
            const {x,y}=move.guard,ink=this.fxGfx;
            const radius=37+3*Math.sin(this.clock*4);
            ink.strokeColor=hexColor('#673721');ink.lineWidth=7;ink.ellipse(x,y-8,radius,15);ink.stroke();
            ink.strokeColor=hexColor('#ffdb65');ink.lineWidth=4;ink.ellipse(x,y-8,radius,15);ink.stroke();
        }
        this.suggested.node.active=false;
        if (spot && spot.type===type) {
            const {x,y}=spot, ink=this.fxGfx;
            const near=point && Math.abs(point.x-x)<185 && Math.abs(point.y-y)<105;
            const r=32+3*Math.sin(this.clock*4);
            ink.strokeColor=hexColor('#673721');ink.lineWidth=7;ink.ellipse(x,y,r,14);ink.stroke();
            ink.strokeColor=hexColor('#ffdb65');ink.lineWidth=4;ink.ellipse(x,y,r,14);ink.stroke();
            if (!near) {
                const dir=y<0?-1:1, h=y+dir*48+3*Math.sin(this.clock*4);
                ink.fillColor=hexColor('#54301d');roundRect(ink,x-61,h-16,122,32,9);ink.fill();
                ink.strokeColor=hexColor('#ffda6e');ink.lineWidth=2;roundRect(ink,x-61,h-16,122,32,9);ink.stroke();
                ink.fillColor=hexColor('#ffdb65');ink.moveTo(x-8,h-16*dir);ink.lineTo(x+8,h-16*dir);ink.lineTo(x,h-26*dir);ink.close();ink.fill();
                this.suggested.node.active=true;this.suggested.node.setPosition(x,h);this.suggested.string=spot.why;
            }
        }
        this.ghost.node.active=this.previewText.node.active=!!(point && type);
        if (!point || !type) return;
        const {x,y}=point, ground=this.routeGfx, g=this.fxGfx;
        const reason=moving ? sim.moveError(moving,x,y) : sim.placementError(x,y);
        const mate=partner(type);
        const linked=sim.towers.some(t=>t!==moving && t.type===mate && Math.hypot(t.x-x,t.y-y)<=BOND_RADIUS);
        const {group,hits}=placementGroup(sim.towers,point,moving);
        const trails=sim.region.trails, raised=onPad(trails,point);
        const gap=roadGap(trails.all,point),range=sim.rangeFor(moving || CONFIG.TOWERS[type],point);
        const rear=BASE_HP[type]<120, air=type==='slingshot';
        const far=air ? Math.hypot(x-CONFIG.COOP_POS.x,y-CONFIG.COOP_POS.y)>range : gap>range;
        const bull=type!=='bull' && protector(sim.towers,point,moving);
        const exposed=gap<80, danger=exposed && rear && !bull;
        const color=reason || danger ? '#ff654b' : far ? '#bec2c1' : hits>=3 || exposed ? '#ffae48' : '#79efbd';
        const risk=far ? (air?'未覆盖鸡舍':'未覆盖道路') : danger?'近路 · 易被压制':exposed?'近路 · 当心爪击':air?'对空覆盖鸡舍':'侧翼 · 覆盖道路';
        const role=raised?`高台 +${HEIGHT_BONUS}%${bull?' · 有保护':''}`:type==='bull'?`护卫圈 ${coverRange(moving)}`:bull?'铁牛保护':rear?'脆皮':'常规';
        this.ghost.node.setPosition(x,y+21);
        this.art.show(this.ghost,guardFrame(type,moving?.level || 1,moving?.alternate));
        this.ghost.color=rgba(reason?'#ff8470':'#ffffff',.73);
        if (!reason) {
            for (const {pad} of trails.forks) {
                ground.strokeColor=rgba('#ffe36b',.98);ground.lineWidth=3;
                ground.circle(pad.x,pad.y,PAD_RADIUS);ground.stroke();
            }
            ground.strokeColor=rgba('#214655',.7);ground.lineWidth=2;
            ground.circle(x,y,range);ground.stroke();
            this.drawCover(sim,point,type==='bull',moving);
            ground.fillColor=rgba(color,.15);ground.circle(x,y,RAID_RADIUS);ground.fill();
            ground.strokeColor=rgba(color,.96);ground.lineWidth=2;
            ground.circle(x,y,RAID_RADIUS);ground.stroke();
            g.strokeColor=hexColor('#ff9849');g.lineWidth=3;
            for (const t of group) if (t!==point) { g.ellipse(t.x,t.y-9,30,12);g.stroke(); }
        }
        g.strokeColor=hexColor(color);g.lineWidth=3;g.ellipse(x,y-8,30,12);g.stroke();
        const team=teamFor(type), mates=partners(sim,type,point,moving);
        const wall=shielded(sim,point,moving) && type!=='bull';
        const tactic=[mates.length?team.name+'生效':'',wall?'铁壁减伤 35%':''].filter(Boolean).join(' · ');
        const half=reason?16:tactic?35:25,hw=raised && bull || tactic.length>14?140:118;
        const cx=clamp(x,-626+hw,363-hw), cy=y>155 ? y-55 : y+68+half;
        g.fillColor=rgba('#37271f',.96);roundRect(g,cx-hw,cy-half,hw*2,half*2,8);g.fill();
        g.strokeColor=hexColor(color);g.lineWidth=2;roundRect(g,cx-hw,cy-half,hw*2,half*2,8);g.stroke();
        this.previewText.node.setPosition(cx,cy);
        this.previewText.string=reason || `${risk} · ${role}\n${linked ? '羁绊生效 · ' : tactic?'':'未配对 · '}${hits===1 ? '独立站位' : `附近最多 ${hits} 座同受袭`}${tactic?'\n'+tactic:''}`;
    }

    private drawTactics(s:Sim, type:Tower['type'], at:{x:number;y:number}|null, ignore?:Tower) {
        if (s.farm.level<TEAM_LEVEL) return;
        const g=this.routeGfx, team=teamFor(type);
        if (team && !at) {
            for (const t of s.towers) if (t!==ignore && !t.dazed && t.type===teammate(team,type)) {
                g.strokeColor=rgba(team.color,.82);g.lineWidth=2;g.circle(t.x,t.y,team.radius);g.stroke();
            }
        }
        if (!at || (this.pendingGuard && s.placementError(at.x,at.y,ignore))) return;
        const strip=(a:{x:number;y:number},b:Tower)=>{
            const d=Math.hypot(a.x-b.x,a.y-b.y);
            if (!d) return;
            const dx=(a.y-b.y)*WALL_WIDTH/d,dy=(b.x-a.x)*WALL_WIDTH/d;
            for (const fill of [true,false]) {
                g.moveTo(a.x+dx,a.y+dy);g.lineTo(b.x+dx,b.y+dy);
                g.lineTo(b.x-dx,b.y-dy);g.lineTo(a.x-dx,a.y-dy);g.close();
                if (fill) {g.fillColor=rgba('#168878',.28);g.fill();}
                else {g.strokeColor=rgba(TEAMS[0].color,.94);g.lineWidth=2;g.stroke();}
            }
        };
        if (type!=='bull') {
            const bulls=s.towers.filter(t=>t.type==='bull' && !t.dazed);
            for (const a of bulls) for (const b of bulls) if (a.id<b.id && Math.hypot(a.x-b.x,a.y-b.y)<=TEAMS[0].radius) strip(a,b);
        }
        for (const t of partners(s,type,at,ignore)) {
            if (type==='bull') strip(at,t);
            g.strokeColor=hexColor(team.color);g.lineWidth=3;
            g.ellipse(t.x,t.y-10,39,16);g.stroke();
        }
    }

    private drawCover(s:Sim,p:{x:number;y:number},isBull:boolean,t?:Tower) {
        const g=this.routeGfx;
        const link=(other:Tower)=>{
            for (const width of [6,3]) {
                g.strokeColor=rgba(width===6?'#155574':'#79efff',.95);g.lineWidth=width;
                g.moveTo(p.x,p.y-6);g.lineTo(other.x,other.y-6);g.stroke();
            }
            g.ellipse(other.x,other.y-7,27,10);g.stroke();
        };
        if (isBull) {
            if (t?.dazed) return;
            const r=coverRange(t);
            g.strokeColor=rgba('#52deff',.95);g.lineWidth=3;
            g.circle(p.x,p.y,r);g.stroke();
            for (const ally of s.towers) {
                if (ally.type==='bull') continue;
                const d=Math.hypot(ally.x-p.x,ally.y-p.y);
                if (d>r) continue;
                const other=protector(s.towers,ally,t);
                if (!other || d<Math.hypot(ally.x-other.x,ally.y-other.y)) link(ally);
            }
        } else {
            const bull=protector(s.towers,p,t);
            if (bull) link(bull);
        }
    }

    /** 每帧动态渲染世界实体与动画 */
    public render(sim: Sim, dt: number): void {
        // The campaign danger beat gets a restrained, deterministic camera jolt.
        const clutch = clamp(sim.nearDeathCueLife / 2.2, 0, 1);
        const shake = clutch > 0 ? clutch * 4.5 : 0;
        this.root.setPosition(shake ? Math.sin(sim.sceneTime * 48) * shake : 0, shake ? Math.cos(sim.sceneTime * 43) * shake * .65 : 0);
        this.drawTrails(sim);
        const weather=sim.weather.key;
        this.weatherView.update(weather, dt, sim.region.index, sim.season);
        if (this.bgGfx.node.active && this.fallbackRoutes!==sim.region.routes) this.renderBg(sim.region.routes);
        const snow=this.weatherView.snowCover;
        const target=sim.waveState==='prepare'?clamp(1-sim.waveTimer/5,0,1):1;
        this.clock+=dt;
        this.darkness+=clamp(target-this.darkness,-dt*1.3,dt*2.5);
        this.textContainer.active=!this.preview;
        const night=this.preview ? (this.previewNight?1:0) : this.darkness, lamp=sim.book.lamp>0;
        Sfx.ambience(weather, sim.season, night, dt, Math.min(1, sim.enemies.length / 12));
        const decor=(this.preview || sim.manor).decor;
        this.garden.draw(sim.farm,this.clock,night,snow>.12 || sim.season===3,sim.season===2,sim.journal.scene,sim.region.index,decor);
        const memorial=!decor.includes(FESTIVAL_DECOR) && sim.manor.owned.includes(FESTIVAL_DECOR);
        this.manorArt.draw(decor,this.clock,night,snow>.12 || sim.season===3,memorial);
        this.air.draw(this.clock,sim.weather.key,sim.region.index,night,sim.season);
        this.twilight.node.active=this.windows.node.active=night>0;
        this.twilight.color=rgba('#ffffff',night*(lamp?.66:1));
        const daylight=weather==='rain'?'#d8e6fc':weather==='snow'?'#edf7ff':'#ffffff';
        this.house.color=hexColor(night>.02?'#dcdff4':daylight);
        const actorTint=hexColor(night>.4?'#e9ecff':daylight);
        this.windows.color=rgba('#ffffff',night*(.96+.04*Math.sin(this.clock*5)));

        for (const pic of this.scenery) {
            pic.node.active=!!sim.journal.scene;
            if (pic.node.active) this.art.show(pic,'yard/scenery_'+sim.journal.scene);
        }
        let g = this.routeGfx;
        this.mainGfx.clear();
        this.flockGfx.clear();
        const base = this.baseGfx;
        base.clear();
        this.depthGfx.clear();
        this.occlusionGfx.clear();
        const fx = this.fxGfx;
        g.clear();
        fx.clear();
        this.relicGfx.clear();
        if (sim.spells.length || sim.towers.some(t=>t.volley)) drawAwake(this.relicGfx,sim);

        const home=CONFIG.COOP_POS;
        g.fillColor=rgba('#40271c',.12);g.ellipse(home.x+6,home.y-26,87,16);g.fill();
        if (sim.book.grain>0) {
            for (let i=0;i<17;i++) {
                g.fillColor=hexColor(i%2?'#d68533':'#ffe386');
                g.ellipse(-101+Math.sin(i*3.7)*16,-66+Math.sin(i*2.3)*6,2.5,1.7);g.fill();
            }
        }
        const signal=sim.packWarning;
        const plan=packPlan(sim.wave), report=plan && (plan!=='escort' || sim.journey.scout);
        const trails=sim.region.trails;
        const field=sim.field, front=field.front, hint=sim.arranging ? scoutHint(field) : '';
        const counter=sim.arranging ? (flankingStorm(sim.wave) && sim.towers.length>=10 && sim.towers.some(rangedGuard)?'风暴锁定远程主力 · 移防或喂 3 枚蛋减伤':kingHint(sim.wave)) : '';
        const alerting=front && !sim.regrouping && sim.waveState!=='over';
        const haze=field.haze>0 && sim.book.lamp<=0 && !sim.regrouping && sim.waveState!=='over';
        this.packText.node.parent.active=!this.preview && (!!alerting || haze || (sim.arranging && !this.pendingGuard && !!(report || trails.hint || hint || counter)));
        if (alerting) {
            const f=FRONT[front.key];
            const packed=sim.wave>=23 && !front.moved && sim.towers.filter(t=>inFront(field,t)).length>=5;
            this.packText.lineHeight=21;
            this.packText.string=`${flankingStorm(sim.wave)?'主力遇袭':f.name}  ·  ${(Math.ceil(front.left*10)/10).toFixed(1)} 秒后落下  ·  受损并眩晕\n`+
                (front.moved?'已紧急移防':this.movingGuard?'点圈外空地换位':'点圈内护卫 → 紧急移防')+
                (sim.book.lamp>0?'  ·  提灯压制冲锋':packed?(sim.book.lamp<0?'  ·  5 座受击起浓雾，移防或提灯':'  ·  5 座受击起浓雾，快移防'):sim.book.lamp<0?'  ·  3 座受击起雾，提灯可防':'  ·  灯油已尽，留意落点');
        } else if (haze) {
            this.packText.lineHeight=21;
            // Low mist stays below the actors and never covers the alarm or the shop.
            for (let i=0;i<15;i++) {
                const x=-556+(i%5)*196+31*Math.sin(this.clock*1.5+i),y=-105+116*Math.floor(i/5)+23*Math.cos(i*6.9+this.clock);
                g.fillColor=rgba('#d5e4ed',.18*Math.min(1,field.haze*2));
                g.ellipse(x,y,116,22);g.ellipse(x+19,y+15,63,18);g.fill();
            }
            this.packText.string=`${field.dense?'浓雾围场':'兽群趁雾冲锋'}  ·  射程上限 ${hazeRange(field)}  ·  ${field.haze.toFixed(1)} 秒\n`+
                (sim.book.lamp<0?'点左侧提灯驱雾，立即恢复射程':'灯油已尽  ·  等待浓雾散去');
        } else if (this.packText.node.parent.active) {
            const news=report ? forecastPack(sim) : trails.hint;
            const lines=[news,counter || briefing(sim),hint].filter(Boolean).join('\n').split('\n');
            this.packText.lineHeight=lines.length>=3 ? 16 : 21;
            this.packText.string=lines.length>3 ? [lines[0],counter || lines[1],hint].join('\n') : lines.join('\n');
        }
        if (alerting || (hint && (field.plan==='rear' || field.plan==='cluster'))) {
            const {x,y}=front || field, r=front?FRONT[front.key].range:RAID_RADIUS;
            const tint=front?FRONT[front.key].color:'#ff4428';
            const pulse=.5+.5*Math.sin(this.clock*6);
            g.fillColor=rgba('#b72619',.2+.06*Math.sin(this.clock*7));g.circle(x,y,r);g.fill();
            g.strokeColor=rgba('#211822',.96);g.lineWidth=11;g.circle(x,y,r+3);g.stroke();
            g.strokeColor=rgba(tint,.95);g.lineWidth=4;g.circle(x,y,r);g.stroke();
            g.strokeColor=rgba('#fff4c4',.28+.38*pulse);g.lineWidth=2;g.circle(x,y,r+8+pulse*4);g.stroke();
            if (front) {
                g.strokeColor=rgba('#392229',.96);g.lineWidth=8;g.arc(x,y,r-5,0,TAU*front.left/STRIKE_TIME,false);g.stroke();
                g.strokeColor=hexColor('#fff2b8');g.lineWidth=4;g.arc(x,y,r-5,0,TAU*front.left/STRIKE_TIME,false);g.stroke();
            }
            this.drawWarningChevrons(g,x,y,r,tint);
        } else if (hint && (field.plan==='left' || field.plan==='right')) {
            g.strokeColor=rgba('#ea4019',.5);g.lineWidth=18;
            this.strokePaths(g,[sim.region.routes[field.plan==='left'?0:1]]);
        }
        if (sim.routeWarningTimer > 0 || sim.rushCountdown > 0 || signal) {
            const routes=signal?.signal==='flank' ? [sim.region.routes[signal.lane==='left'?0:1]] : signal ? sim.region.routes : trails.all;
            const pulse = Math.sin((signal ? sim.spawnTimer : sim.rushCountdown || sim.waveTimer) * 7);
            g.strokeColor = rgba('#a83520', .29 + pulse * .07);
            g.lineWidth = 50;
            this.strokePaths(g,routes);
            g.strokeColor = rgba(signal ? '#f65421' : '#ffaf34', .4);
            g.lineWidth = 36;
            this.strokePaths(g,routes);
            for (const path of routes) {
                for (let i = 1; i < path.length; i++) {
                    const a = path[i - 1], b = path[i];
                    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
                    const u = dx / len, v = dy / len;
                    for (let d = 23; d < len; d += 58) {
                        const x = a.x + d * u, y = a.y + d * v;
                        // Dark under-strokes keep the route chevrons legible on pale roads and snow.
                        g.strokeColor = rgba('#241b22', .92); g.lineWidth = 9;
                        g.moveTo(x - u * 6 - v * 10, y - v * 6 + u * 10);
                        g.lineTo(x + u * 5, y + v * 5);
                        g.lineTo(x - u * 6 + v * 10, y - v * 6 - u * 10); g.stroke();
                        g.strokeColor = rgba('#fff2ad', .9); g.lineWidth = 4;
                        g.moveTo(x - u * 6 - v * 10, y - v * 6 + u * 10);
                        g.lineTo(x + u * 5, y + v * 5);
                        g.lineTo(x - u * 6 + v * 10, y - v * 6 - u * 10); g.stroke();
                    }
                }
            }
        }
        g = this.mainGfx;

        // Formation guides are only visible during placement or inspection.
        this.drawPlacement(sim);
        const selected=sim.towers.find(t=>t.id===this.selectedTowerId);
        if (selected && !this.pendingGuard) this.drawCover(sim,selected,selected.type==='bull',selected);
        const typeToLink=this.pendingGuard || selected?.type;
        if (typeToLink) {
            this.drawTactics(sim,typeToLink,this.pendingGuard?this.placementPoint:selected,this.pendingGuard?this.movingGuard:selected);
            const mate=partner(typeToLink), color=bondFor(typeToLink).color;
            for (const t of sim.towers) if (t.type===mate) {
                if (this.pendingGuard && !this.placementPoint) {
                    this.routeGfx.strokeColor=rgba(color,.78);this.routeGfx.lineWidth=2;
                    this.routeGfx.circle(t.x,t.y,BOND_RADIUS);this.routeGfx.stroke();
                }
                if (this.pendingGuard || (selected && Math.hypot(selected.x-t.x,selected.y-t.y)<=BOND_RADIUS)) {
                    base.strokeColor=hexColor(color);base.lineWidth=3;
                    base.ellipse(t.x,t.y-9,34,12);base.stroke();
                }
            }
        }
        // Reuse sprite nodes across frames. The simulation owns position and rank.
        this.layout.refresh(sim.towers);
        this.drawDepth(sim, this.depthGfx, night, daylight);
        const changed=this.formationRevision!==this.layout.revision;
        if (changed) for (const [id, node] of this.guardians) {
            if (!sim.towers.some(t => t.id === id && node.name === `Guard_${t.type}`)) {
                node.active = false;
                node.destroy();
                this.guardians.delete(id);
            }
        }
        for (let index=0;index<sim.towers.length;index++) {
            const tower=sim.towers[index];
            const { id, type, x, y, level } = tower;
            let node = this.guardians.get(id);
            if (!node) {
                node = this.art.create(this.guardLayer, type, 80, level);
                this.guardians.set(id, node);
            }
            // Resolve by component name here.  In Creator hot-reload, the
            // imported Sprite constructor can briefly be null while a guard
            // node is recycled; the string lookup keeps the render loop from
            // taking down the whole preview.
            const sprite=node.getComponent('cc.Sprite') as Sprite | null;
            if (!sprite) throw new Error(`[WorldView] 护卫节点 ${node.name} 缺少 Sprite 组件`);
            const slotSize=this.layout.size(index);
            const size=slotSize*(selected===tower?1.1:1);
            const folded=slotSize<=72 && selected!==tower && (type==='slingshot' || type==='frost');
            const pose=guardPose(tower,sim.sceneTime);
            const artKey=guardFrame(type,level,tower.alternate);
            this.art.showGuard(sprite,artKey,folded ? Math.min(2,pose) : pose);
            // 贴图请求偶发失败时不能让模型永久空白，交给 GuardArt 自己重试。
            if (!sprite.spriteFrame) this.art.rescue(sprite,artKey);
            sprite.color=sim.sceneTime-(sim.guardHits.get(tower) ?? -Infinity)<.16 ? hexColor('#ff987e') : actorTint;
            if (tower===this.movingGuard) sprite.color=rgba('#ffffff',.46);
            const cy=y+size*.4-10, r=Math.min(32,size*.36);
            pedestal(base,type,x,y-9,r,snow);
            moveGuard(node,g,tower,cy,size,sim.sceneTime);
            dressGuard(this.art,node,tower===this.movingGuard?undefined:tower,80,slotSize<=78);
            if (level>=5 && (selected===tower || tower.charge===100)) {
                const color=AWAKEN[type].color, full=tower.charge===100;
                const pulse=full?Math.sin(sim.sceneTime*5)*1.3:0;
                base.lineWidth=2.5;base.strokeColor=rgba(color,.85);
                if(full) {base.ellipse(x,y-9,r+4+pulse,13+pulse);base.stroke();}
                if(selected===tower) {
                    g.fillColor=hexColor('#302535');g.rect(x-19,y-25,38,5);g.fill();
                    if (tower.charge) {g.fillColor=hexColor(color);g.rect(x-18,y-24,36*tower.charge/100,3);g.fill();}
                }
            }
            if (sim.book.leader===tower.id) {
                const u=x-r*.82,v=y-10;
                g.fillColor=hexColor('#4a2922');g.circle(u,v,11);g.fill();
                g.fillColor=hexColor(sim.book.ordered?'#e4a856':'#ffe15f');
                g.moveTo(u-7,v+4);g.lineTo(u-3,v+1);g.lineTo(u,v+7);g.lineTo(u+3,v+1);
                g.lineTo(u+7,v+4);g.lineTo(u+5,v-5);g.lineTo(u-5,v-5);g.close();g.fill();
                if (sim.rallySeconds>0 && sim.book.ordered) {
                    base.strokeColor=rgba('#fff198',.7);base.lineWidth=2;
                    base.ellipse(x,y-9,r+5+2*Math.sin(sim.sceneTime*7),r*.49);base.stroke();
                }
            }
            if (sim.book.training?.type===type) {
                const mark=sim.book.training.job==='vanguard'?'#ff9340':'#69e6fa';
                const mx=x+r*.82, my=y-10;
                g.fillColor=hexColor('#4e281e');g.circle(mx,my,8);g.fill();
                g.fillColor=hexColor(mark);g.circle(mx,my,6);g.fill();
                g.strokeColor=hexColor('#482e2a');g.lineWidth=2;
                if (sim.book.training.job==='vanguard') {
                    g.moveTo(mx-3,my-2);g.lineTo(mx,my+2);g.lineTo(mx+3,my-2);
                } else {g.moveTo(mx-3,my);g.lineTo(mx+3,my);}
                g.stroke();
            }
            if (tower.wear || selected===tower) {
                const ratio=1-(tower.wear || 0)/guardHP(tower), top=y+size*.86-5;
                g.fillColor=hexColor('#482a21');
                roundRect(g,x-20,top,40,7,3);g.fill();
                g.fillColor=hexColor(ratio>.6?'#89df79':ratio>.3?'#ffcc50':'#ff5e4e');
                g.rect(x-18,top+2,Math.max(1,36*ratio),3);g.fill();
            }
            if (tower.dazed) {
                g.strokeColor=hexColor('#ffdf5f');g.lineWidth=2;
                g.ellipse(x,cy+size*.47,21,6);g.stroke();
                g.fillColor=hexColor('#fffcbb');
                for (let i=0;i<3;i++) {
                    const a=tower.dazed*6+i*TAU/3;
                    g.circle(x+21*Math.cos(a),cy+size*.47+6*Math.sin(a),4);g.fill();
                }
            }
            if (sim.rallySeconds > 0 || sim.journey.haste > 0) {
                g.fillColor = rgba('#ffc22e', .32);
                g.ellipse(x, y - 8, 32, 11); g.fill();
                g.strokeColor = hexColor('#fff194'); g.lineWidth = 3;
                g.ellipse(x, y - 8, 32, 11); g.stroke();
            }
            if (this.selectedTowerId === id) {
                g.strokeColor = rgba('#225f71', .8);
                g.lineWidth = 2;
                g.circle(x, y, sim.rangeFor(tower));
                g.stroke();
                g.strokeColor = hexColor('#fff28b');
                g.lineWidth = 3;
                g.circle(x,cy,size*.52);
                g.stroke();
            }
            for (let i = 0; i < level; i++) {
                const px = x + (i - (level - 1) / 2) * 8;
                g.fillColor = hexColor('#683a2c'); g.circle(px, y - 16, 3.8); g.fill();
                g.fillColor = hexColor(level>=5?'#c0faff':'#ffd04b'); g.circle(px, y - 16, 2.6); g.fill();
            }
        }

        if (changed) {
            this.formationRevision=this.layout.revision;
            // Back row first. Sorting the render nodes must never reorder the simulation or the gear menu.
            sim.towers.slice().sort((a,b)=>b.y-a.y).forEach((t,i)=>this.guardians.get(t.id)!.setSiblingIndex(i));
        }

        for (const cue of sim.relicCues) {
            // A shield moves with the guard when a ram knocks it away from the pedestal.
            const host=cue.guard && this.guardians.get(cue.guard.id);
            drawRelic(this.relicGfx,cue,host?.position);
        }

        // 2. 绘制鸡舍
        this.present.clear();
        const journey = sim.journey;
        if (journey.dog) {
            const t = sim.journey.bark, phase = Math.sin(sim.chickens[0]?.animTimer || 0);
            this.animal(-1,this.flockLayer,'pup',-105+phase*63,-58+(t>3.7?14:0),46,phase<0);
        }
        if (journey.stampede) {
            for (let i=0;i<12;i++) {
                const side = i%2, path = sim.region.routes[side];
                const step = Math.max(0, Math.min(4.99,(1.2-journey.stampede)*5-i*.08));
                const idx = 5-Math.floor(step), u=step%1;
                const a=path[idx], b=path[idx-1];
                this.animal(-2-i,this.intruderLayer,i%3?'hen_common':'hen_gold',a.x+(b.x-a.x)*u,
                    a.y+(b.y-a.y)*u+(i%3-1)*18,40,!side);
            }
        }
        const corn = journey.corn;
        if (corn.rounds) {
            fx.strokeColor=hexColor('#fff28e');fx.lineWidth=3;fx.circle(corn.x,corn.y,125);fx.stroke();
            for(let i=0;i<12;i++) {
                const x=corn.x+Math.sin(i*7)*96,y=corn.y+Math.cos(i*4)*59+corn.timer*210;
                fx.fillColor=hexColor('#c67521');fx.ellipse(x,y,5,8);fx.fill();
                fx.fillColor=hexColor('#ffe467');fx.ellipse(x,y+2,4,6);fx.fill();
            }
        }
        if (this.art.show(this.house, skinKey(this.preview?.skin ?? sim.pass.skin,sim.farm.tier))) {
            if (sim.coopHp<sim.coopMaxHp) drawCoopHealth(g, CONFIG.COOP_POS.x, CONFIG.COOP_POS.y, sim.coopHp, sim.coopMaxHp);
        } else drawCoop(g, CONFIG.COOP_POS.x, CONFIG.COOP_POS.y, sim.coopHp, sim.coopMaxHp, sim.farm.tier);

        this.roofSnow(sim.farm.tier,this.preview?.skin ?? sim.pass.skin,snow);
        this.building.draw(sim,this.houseGroup,snow);

        // 3. 绘制库存未入孵的散落鸡蛋
        g = this.flockGfx;
        const unincubatedEggs = sim.eggs.filter((e) => !e.incubating);
        for (let i = 0; i < Math.min(5, unincubatedEggs.length); i++) {
            const eggX = -125 + i * 12;
            const eggY = -23 - (i % 2) * 6;
            drawEgg(g, eggX, eggY, 0.72, unincubatedEggs[i].breed);
        }

        // Let sheltered chicks keep their growth timer and sprite, but don't stack them on the door.
        const inside=sim.chickens.filter(indoors).length;
        this.insideLabel.node.active=inside>0;
        if (inside) {
            this.insideLabel.string=`归窝 ×${inside}`;
            g.fillColor=rgba('#4d281a',.92);roundRect(g,DOOR.x-36,DOOR.y+19,72,24,8);g.fill();
        }
        for (const c of sim.chickens) {
            const cached=this.animals.get(c.id);
            if (indoors(c)) {
                if (cached) { this.present.add(c.id);cached.node.active=false; }
                continue;
            }
            if (cached) cached.node.active=true;
            const adult = c.type === 'adult';
            const isPecking = c.peckTimer > 0 && Math.sin(c.animTimer * 4) > .1;
            const frame = plumage(c,isPecking);
            const intent=sim.intents.get(c.id);
            const intentPulse=.5+.5*Math.sin(this.clock*6+c.id);
            if (intent==='guard' && sim.book.shield) {
                g.strokeColor=rgba('#a0ffde',.83); g.lineWidth=2;
                g.ellipse(c.x,c.y-10,21,6);g.stroke();
                // A soft second ring makes the active protector readable at a glance.
                g.strokeColor=rgba('#d8fff2',.18+.18*intentPulse); g.lineWidth=1.5;
                g.ellipse(c.x,c.y-10,27+intentPulse*3,9+intentPulse*2);g.stroke();
            } else if (intent==='flee') {
                // Short tail lines show which way a timid chicken is escaping.
                const dir=c.targetX<c.x?-1:1;
                g.strokeColor=rgba('#f0b429',.35+.25*intentPulse); g.lineWidth=1.5;
                for (let i=0;i<3;i++) {
                    const yy=c.y-12+i*7;
                    g.moveTo(c.x-dir*(15+i*5),yy);
                    g.lineTo(c.x-dir*(6+i*5),yy+(i-1)*2);
                    g.stroke();
                }
            } else if (intent==='eat' && this.bookGrainVisible(sim)) {
                // Moving gold crumbs connect the hungry chicken to the grain pile.
                const gx=-101,gy=-66,dx=gx-c.x,dy=gy-c.y;
                g.fillColor=rgba('#ffdc72',.55+.25*intentPulse);
                for (let i=1;i<=3;i++) {
                    const t=(i*.23+this.clock*.45)%1;
                    g.circle(c.x+dx*t,c.y+dy*t+Math.sin(this.clock*5+i)*3,2.2-i*.3);
                    g.fill();
                }
            }
            const bob = c.peckTimer > 0 ? 0 : Math.round(Math.abs(Math.sin(c.animTimer * 3)) * 2);
            const motion=sim.motions.get(c.id);
            const move=motion && pose(g,motion,c.x,c.y+6);
            const x=c.x+(move?.dx || 0), y=c.y+(move?.dy || 0);
            const left=motion?.key==='charge' ? (motion.tx<c.x)!==(motion.age>=motion.duration*.44)
                : motion?.key==='fighter' ? motion.tx<c.x : c.facingLeft;
            const walk=intent==='shelter' || intent==='follow';
            const hop=walk && Math.hypot(c.x-c.targetX,c.y-c.targetY)>6 ? Math.abs(Math.sin(c.animTimer*5+c.id))*(intent==='shelter'?6:3) : 0;
            const shrink=intent==='shelter' ? clamp(Math.hypot(x-DOOR.x,y-DOOR.y)/24,.32,1) : 1;
            const sprite = this.animal(c.id, this.flockLayer, frame, x, y + (adult ? 6 : 4) + bob+hop, adult ? 49 : 37*shrink, left);
            if (!sprite) {
                drawChicken(g, c.x, c.y, adult ? 1.0 : .7, adult, isPecking, c.facingLeft, c.breed, c.trait ?? -1);
            } else {
                drawChickenTrait(g,x,y+(adult?6:4)+bob+hop,adult?1:.7,adult,left,c.trait ?? -1);
            }

            this.drawMutationBadge(g,c,x,y+(adult?6:4)+bob+hop,adult?49:37);
            if (starHen(c)) {
                const sy=y+34+bob+hop+Math.sin(this.clock*4)*2;
                for(const k of [1.3,1]){
                    g.fillColor=hexColor(k>1?'#733a17':'#ffda52');
                    for(let j=0;j<10;j++){
                        const angle=j*Math.PI/5,r=(j%2?4:9)*k;
                        if(!j)g.moveTo(x,sy+r);else g.lineTo(x+r*Math.sin(angle),sy+r*Math.cos(angle));
                    }
                    g.close();g.fill();
                }
            } else if (c.love && (c.breeder || sim.chickens.length<=8) && sim.arranging) {
                const hx=x+16,hy=y+28+Math.sin(this.clock*3+c.id)*2;
                g.fillColor=hexColor(c.love>=50?'#ed4862':'#ff9770');
                g.circle(hx-2.5,hy,3.5);g.circle(hx+2.5,hy,3.5);g.fill();
                g.moveTo(hx-6,hy);g.lineTo(hx+6,hy);g.lineTo(hx,hy-7);g.close();g.fill();
            }
            const actor=this.animals.get(c.id)!;
            actor.color=actorTint;
            // Keep mutation gestures in charge. Chicks skip, adults lean into a peck.
            const nod=isPecking?Math.max(0,Math.sin(c.animTimer*8)):0;
            actor.node.angle=move?.angle ?? ((left?-1:1)*(nod*-9+Math.sin(c.animTimer*3+c.id)*(adult?1.2:3)));
            if (!motion && nod>0) {
                const k=(adult?49:37)/56;
                actor.node.setScale((left?-1:1)*k*(1+nod*.04),k*(1-nod*.08),1);
            }
            if (c.type === 'chick') {
                if (c.raising) {
                    const growPct = Math.min(1, c.age / CONFIG.GROW_BASE_TIME);
                    g.strokeColor = hexColor(sim.feedBoostTimer > 0 ? '#facc15' : '#4ade80', 0.9);
                    g.lineWidth = 2.5;
                    g.arc(c.x, c.y + 24, 7, 0, growPct * TAU, false);
                    g.stroke();
                } else {
                    g.strokeColor = rgba('#f59e0b', 0.85);
                    g.lineWidth = 1.5;
                    g.circle(c.x, c.y + 24, 5);
                    g.stroke();
                }
            }

            // 如果大鸡即将下蛋，头顶显示下蛋倒计时环
            if (c.type === 'adult' && !sim.nestFull && !motion) {
                const interval = sim.currentIncubator.eggInterval;
                const pct = c.eggTimer / interval;
                g.strokeColor = rgba('#78350f', 0.35);
                g.lineWidth = 2;
                g.circle(c.x, c.y + 36, 7);
                g.stroke();
                g.strokeColor = hexColor(pct > 0.8 ? '#facc15' : '#f59e0b', 0.9);
                g.lineWidth = 2.5;
                g.arc(c.x, c.y + 36, 7, 0, pct * TAU, false);
                g.stroke();
            }
        }

        // 飞行动作在滑翔、振翅、俯冲间切换，地面单位脚步与起伏同步。
        g = this.mainGfx;
        const hunt=sim.enemies.find(e=>e.assault && !e.dead);
        if (hunt) {
            // Short separate chevrons show the real approach without a beam across the field.
            const ink=tactic(hunt)[2], route=this.routeGfx;
            route.strokeColor=rgba(ink,.9);route.lineWidth=4;
            for (let i=1;i<=8;i++) {
                const t=i/9, a=approach(hunt,t), b=approach(hunt,t+.02);
                const angle=Math.atan2(b.y-a.y,b.x-a.x),dx=Math.cos(angle)*7,dy=Math.sin(angle)*7;
                if (Math.hypot(a.x-hunt.targetX,a.y-hunt.targetY)>Math.hypot(hunt.x-hunt.targetX,hunt.y-hunt.targetY)+8) continue;
                route.moveTo(a.x-dx-dy,a.y-dy+dx);route.lineTo(a.x,a.y);
                route.lineTo(a.x-dx+dy,a.y-dy-dx);route.stroke();
            }
            for (const p of sim.enemies) if (!p.dead && hunt.assault!.allies.includes(p.id)) {
                route.ellipse(p.x,p.y-14,24,8);route.stroke();
            }
        }
        for (const e of sim.enemies) {
            if (e.dead) continue;
            const king=isKing(e);
            const isBoss = king || e.kind === 'weasel_boss' || e.kind === 'eagle_boss';
            const distance = Math.hypot(e.x - CONFIG.COOP_POS.x, e.y - CONFIG.COOP_POS.y);
            const lift = e.assault && e.isAir ? Math.min(1,e.windup!/.95) : e.isAir ? clamp((distance - 45) / 200, 0, 1) : 0;
            const stride = Math.sin(e.wingTimer * (e.isAir ? 1.25 : 1.45));
            // Start when actually inside the field, including offscreen spawns at 10x.
            let entrance=0;
            if (isBoss && e.x>=-620 && e.x<=350 && Math.abs(e.y)<230) {
                if (!this.arrival.has(e)) this.arrival.set(e,this.clock);
                const progress=Math.min(1,(this.clock-this.arrival.get(e)!)/.62);
                entrance=Math.sin(progress*Math.PI)*(1-progress);
                if (progress<1) {
                    base.strokeColor=rgba(e.isAir?'#a5edff':'#ffd07a',.85*(1-progress));base.lineWidth=3;
                    base.ellipse(e.x,e.y-14,18+progress*55,5+progress*14);base.stroke();
                }
            }
            const jumping=e.role==='roar' && !!e.windup && e.windup<POUNCE_TIME;
            const leap=jumping?Math.sin(Math.PI*e.windup!/POUNCE_TIME):0;
            const renderY = e.y + leap*56 + entrance*(e.isAir?26:10) + (e.isAir ? lift * (14 + stride * 5) : Math.abs(stride) * 3);
            const middle = e.isAir ? '_glide' : '_stride';
            const glide = e.isAir && (!!e.assault || (distance < 160 && distance > 45));
            const transition = (e.isAir || e.kind.startsWith('weasel')) && Math.abs(stride) < .42;
            // 只有普通黄鼠狼做了受击/前扑两套姿势；其余敌人继续用原来的三帧
            const since = sim.sceneTime - (sim.lunges.get(e) ?? -Infinity);
            const hurt = e.hitFlashTimer > .12;
            let pose = e.kind + (glide || transition ? middle : stride > 0 ? '_up' : '');
            if (e.kind === 'weasel') {
                if (hurt) pose = 'weasel_hit';
                else if (since < .3) pose = 'weasel_lunge';
            }
            const size = isBoss ? (king?98:112)+entrance*24 : e.kind==='lion'?86 : e.kind==='tiger'?80 :
                e.affix?76 : e.kind==='wolf'?70 : e.isAir?72:62;
            // Draw before the sprite so the contour reads as a silhouette keyline, not a second HUD.
            this.drawEnemyContour(base,e,renderY,size,isBoss,night);
            if (!e.isAir && !e.dig) {
                base.fillColor=rgba('#43261e',.12);base.ellipse(e.x+4,e.y-size*.32,size*.32,size*.073);base.fill();
            }
            if (e.isAir) {
                base.fillColor = rgba('#472931', .25);
                base.ellipse(e.x, e.y - 17, 19 - 6 * lift, 5); base.fill();
                if (highFlight(sim,e)) {
                    const x=e.x+29,y=renderY+18;
                    for (const edge of [true,false]) {
                        g.strokeColor=hexColor(edge?'#313148':'#87f6ff');g.lineWidth=edge?5:2.5;
                        for (const h of [y,y+7]) {
                            g.moveTo(x-6,h);g.lineTo(x,h+4);g.lineTo(x+6,h);
                        }
                        g.stroke();
                    }
                }
            } else if (e.kind === 'lion') {
                this.routeGfx.strokeColor = rgba('#ffad21', .7);
                this.routeGfx.lineWidth = 3;
                this.routeGfx.circle(e.x, e.y, 120); this.routeGfx.stroke();
            } else if (e.sprint) {
                const back = Math.cos(e.angle) < 0 ? 1 : -1;
                g.strokeColor = rgba('#fff3be', .9); g.lineWidth = 3;
                for (let j = 0; j < 3; j++) {
                    g.moveTo(e.x + back * 26, e.y - j * 6); g.lineTo(e.x + back * (j === 1 ? 54 : 44), e.y - j * 6);
                }
                g.stroke();
            }
            if (king) {
                const x=e.x,y=renderY+size*.31;
                g.fillColor=hexColor('#ffbd27');g.strokeColor=hexColor('#682530');g.lineWidth=2;
                for (let pass=0;pass<2;pass++) {
                    g.moveTo(x-12,y);g.lineTo(x-16,y+14);g.lineTo(x-6,y+8);g.lineTo(x,y+18);
                    g.lineTo(x+6,y+8);g.lineTo(x+16,y+14);g.lineTo(x+12,y);g.close();
                    if (!pass) g.stroke(); else g.fill();
                }
                g.fillColor=hexColor('#b2203a');g.circle(x,y+6,3);g.fill();
            }
            if (e.affix) {
                const active=!e.spent && !(e.affix==='iron' && e.fractured);
                if (flagStrength(sim)) {
                    const up=flagUp(sim,e),x=e.x+21,y=renderY+size*.29;
                    if (up) {
                        base.strokeColor=hasVeil(sim)?rgba('#ff6f50',.9):rgba('#ffcc60',.52);base.lineWidth=2;
                        base.circle(e.x,e.y,FLAG_RADIUS);base.stroke();
                    }
                    const fly=up?Math.sin(this.clock*6+e.id)*2:-5;
                    g.strokeColor=hexColor('#462717');g.lineWidth=4;
                    g.moveTo(x,y);g.lineTo(x,y+28);g.stroke();
                    g.fillColor=hexColor(up?'#cd3922':'#637070');g.strokeColor=hexColor(up?'#ffe081':'#c2c7c7');g.lineWidth=1.8;
                    for (let pass=0;pass<2;pass++) {
                        g.moveTo(x,y+27);g.lineTo(x+24,y+26+fly);g.lineTo(x+17,y+19+fly);g.lineTo(x+24,y+12+fly);g.lineTo(x,y+11);g.close();
                        if (pass) g.stroke();else g.fill();
                    }
                }
                const crest=-200000-e.id;
                this.animal(crest,this.intruderLayer,'board_elite_'+e.affix,e.x-30,renderY+size*.42,26,false);
                this.animals.get(crest)!.color=rgba('#ffffff',active?1:.48);
                g.strokeColor=rgba(ELITES[e.affix].color,active?.95:.35);g.lineWidth=2.5;
                g.ellipse(e.x,e.y-13,24,7);g.stroke();
            }
            if (e.escort && e.affix && (sim.spawnQueue.some(q=>q.escort && q.role==='siege') || sim.enemies.some(p=>p.escort && p.windup && !p.dead))) {
                const broken=e.stunTimer || e.frozen || e.fractured;
                g.strokeColor=hexColor(broken?'#adbabc':'#ffda67');g.lineWidth=3;
                g.moveTo(e.x-14,renderY+26);g.lineTo(e.x,renderY+33);g.lineTo(e.x+14,renderY+26);g.stroke();
            }
            if (e.role==='treasure') {
                g.strokeColor=hexColor('#ffdf50');g.lineWidth=3;g.ellipse(e.x,e.y-13,28,8);g.stroke();
                this.animal(-100000-e.id,this.intruderLayer,'card_purse',e.x,renderY+16,26,false);
            }
            if (e.dig) {
                for (let i=0;i<8;i++) {
                    g.fillColor=hexColor(i%2?'#885236':'#c38349');
                    g.ellipse(e.x-20+i*6,renderY-7+Math.abs(Math.sin(e.dig*12+i))*8,6,5);g.fill();
                }
            } else if (!this.animal(e.id, this.intruderLayer, pose, e.x, renderY, size, Math.cos(e.angle) < 0)) {
                if (e.isAir) drawEagle(g, e.x, renderY, isBoss ? 1.5 : 1, e.angle, e.wingTimer, isBoss);
                else drawWeasel(g, e.x, renderY, isBoss ? 1.4 : 1, e.angle, isBoss, e.stunTimer > 0);
            }
            const visitor=this.animals.get(e.id);
            if (visitor && !e.dig) {
                moveIntruder(visitor.node,g,e,size,renderY,sim.sceneTime-(sim.lunges.get(e) ?? -Infinity),isBoss);
                const dim=lamp ? 0 : night*clamp((distance-300)/150,0,1);
                visitor.color=rgba(e.hitFlashTimer>.15?'#ffd1a5':e.enraged?'#ffb493':dim>.4?'#cedeef':daylight,1-.20*dim);
            }
            if (e.claw) {
                const t=sim.towers.find(t=>t.id===e.claw.id);
                if (t) {
                    g.strokeColor=hexColor('#ff5b31');g.lineWidth=3;
                    for (let i=-1;i<=1;i++) {
                        g.moveTo(t.x+5*i-6,t.y+4);g.lineTo(t.x+5*i+6,t.y+20);g.stroke();
                    }
                }
            }
            if (e.shadows) for (const side of [1,2] as const) if (e.shadows & side) {
                const {x,y}=shadowPoint(e,side), id=-2000000-2*e.id-side;
                this.animal(id,this.intruderLayer,pose,x,y,71,Math.cos(e.angle)<0);
                this.animals.get(id)!.color=rgba('#b3f6ff',.76);
                g.strokeColor=rgba('#91e9ff',.88);g.lineWidth=2;g.ellipse(x,y-20,24,7);g.stroke();
            }
            if (e.windup) {
                const pulse=.5+.5*Math.sin(this.clock*9);
                if (king && visitor) {
                    const dir=Math.cos(e.angle)<0?-1:1;
                    visitor.node.angle+=dir*(e.role==='roar' ? 9-21*leap : 7+6*pulse);
                    if (e.role==='leader') {
                        for (const [i,p] of wolfSpots(e).entries()) {
                            const color=lamp && i===1?'#98ffde':'#b5ebff';
                            g.fillColor=rgba('#233e54',.88);g.circle(p.x,p.y,16);g.fill();
                            g.strokeColor=rgba('#263e5c',.92);g.lineWidth=5;g.circle(p.x,p.y,16);g.stroke();
                            g.strokeColor=hexColor(color);g.lineWidth=2;g.circle(p.x,p.y,16);g.stroke();
                            g.fillColor=hexColor(color);g.ellipse(p.x,p.y-3,7,5);
                            for (let j=-1;j<=1;j++) g.ellipse(p.x+j*6,p.y+6-Math.abs(j)*2,2.2,3.2);
                            g.fill();
                            if (lamp && i===1) {g.lineWidth=4;g.moveTo(p.x-13,p.y-13);g.lineTo(p.x+13,p.y+13);g.stroke();}
                        }
                    } else if (e.markedGuards) {
                        const tiger=e.role==='roar',r=tiger?LAND_RADIUS:ROAR_RADIUS;
                        const x=e.targetX,y=e.targetY;
                        const active=sim.towers.some(t=>e.markedGuards!.includes(t.id) && withinMark(e,t) && (tiger || !protector(sim.towers,t)));
                        const color=active?(tiger?'#ff522e':'#ffc038'):'#77f5cb';
                        base.fillColor=rgba(color,.09+.07*pulse);base.circle(x,y,r);base.fill();
                        base.strokeColor=rgba('#58271a',.8);base.lineWidth=5;base.circle(x,y,r);base.stroke();
                        base.strokeColor=hexColor(color);base.lineWidth=3;base.circle(x,y,r);base.stroke();
                        if (tiger) {
                            for (let j=1;j<=7;j++) {
                                const p=j/8;
                                base.fillColor=rgba(color,.86);
                                base.circle(e.x+(x-e.x)*p,e.y+(y-e.y)*p+Math.sin(p*Math.PI)*56*(1-leap),2+j*.35);base.fill();
                            }
                        } else {
                            const p=1-e.windup/WINDUP;
                            for (let j=0;j<2;j++) {
                                const u=(p*2+j*.5)%1;
                                base.strokeColor=rgba(color,.9*(1-u));base.lineWidth=5-3*u;
                                base.circle(e.x+(x-e.x)*u,e.y+(y-e.y)*u,26+(r-26)*u);base.stroke();
                            }
                        }
                    }
                }
                if (e.markedGuards) {
                    for (const t of sim.towers) if (e.markedGuards.includes(t.id)) {
                        if (king && !withinMark(e,t)) continue;
                        if (e.role==='pack' && protector(sim.towers,t)) {
                            g.strokeColor=hexColor('#7cfbff');g.lineWidth=3;
                            g.moveTo(t.x-9,t.y-5);g.lineTo(t.x-2,t.y-11);g.lineTo(t.x+11,t.y+3);g.stroke();
                            continue;
                        }
                        const raid=e.role==='siege' || !!e.assault || e.role==='roar';
                        const marker=raid?'#ff402b':'#ffad55', pulse=.5+.5*Math.sin(this.clock*6+t.id);
                        g.strokeColor=rgba('#211822',.96);g.lineWidth=8;
                        g.ellipse(t.x,t.y-8,34+4*pulse,15+2*pulse);g.stroke();
                        g.strokeColor=rgba(marker,.96);g.lineWidth=3;
                        g.ellipse(t.x,t.y-8,31+4*pulse,12+2*pulse);g.stroke();
                        g.strokeColor=rgba('#fff3bf',.35+.35*pulse);g.lineWidth=2;
                        g.ellipse(t.x,t.y-8,37+5*pulse,17+3*pulse);g.stroke();
                        const height=this.layout.size(sim.towers.indexOf(t))*(this.selectedTowerId===t.id ? 1.1 : 1);
                        const tip=t.y+height*.86+9+3*Math.sin(this.clock*7);
                        g.fillColor=hexColor(raid?'#ff402b':'#ffad55');
                        g.moveTo(t.x-8,tip+11);g.lineTo(t.x+8,tip+11);g.lineTo(t.x,tip);g.close();g.fill();
                        g.strokeColor=hexColor('#ffedb6');g.lineWidth=1.5;
                        g.moveTo(t.x-8,tip+11);g.lineTo(t.x+8,tip+11);g.lineTo(t.x,tip);g.close();g.stroke();
                    }
                }
                g.strokeColor=hexColor('#902e20');g.lineWidth=7;g.circle(e.x,renderY,size*.55);g.stroke();
                g.strokeColor=hexColor('#ffcf48');g.lineWidth=4;
                g.arc(e.x,renderY,size*.55,0,TAU * e.windup/WINDUP,false);g.stroke();
            }
            if (e.frozen) {
                g.fillColor = rgba('#81e3ff', .38);
                g.strokeColor = hexColor('#bdfcff'); g.lineWidth = 2;
                roundRect(g, e.x - size * .34, renderY - 14, size * .68, size * .54, 5); g.fill();
                roundRect(g, e.x - size * .34, renderY - 14, size * .68, size * .54, 5); g.stroke();
            }
            if (e.burn) {
                g.fillColor = hexColor('#f45c24');
                g.moveTo(e.x - 6, renderY - 10); g.lineTo(e.x, renderY + 6); g.lineTo(e.x + 6, renderY - 10); g.close(); g.fill();
                g.fillColor = hexColor('#ffdc65'); g.circle(e.x, renderY - 7, 3); g.fill();
            }
            if (e.stunTimer > 0) {
                g.strokeColor = hexColor('#f8ce52'); g.lineWidth = 2;
                g.ellipse(e.x, renderY - 11, size * .32, 5); g.stroke();
            }
            // 感电：头顶一小道紫色电弧，提示这个目标正被全队增伤。
            if (e.shock > 0) {
                g.strokeColor = hexColor('#c9a2ff'); g.lineWidth = 2;
                g.moveTo(e.x - 7, renderY + 17); g.lineTo(e.x - 2, renderY + 23);
                g.lineTo(e.x + 3, renderY + 18); g.lineTo(e.x + 8, renderY + 24); g.stroke();
            }

            if (warded(sim,e)) {
                const x=e.x+size*.36,y=renderY-8;
                g.fillColor=hexColor('#442865');g.moveTo(x-9,y+8);g.lineTo(x+9,y+8);g.lineTo(x+8,y-3);g.lineTo(x,y-10);g.lineTo(x-8,y-3);g.close();g.fill();
                g.strokeColor=hexColor('#ddaaff');g.lineWidth=3;g.moveTo(x-5,y+4);g.lineTo(x,y-4);g.lineTo(x+5,y+4);g.stroke();
            }
            // 敌人血条
            const barW = isBoss ? 54 : e.affix ? 34 : 28;
            const barH = 4;
            const barY = renderY + size * .46 + (king?10:0);
            if (e.kind === 'tiger' || e.fractured || e.slowTimer > 0) {
                g.strokeColor = hexColor(e.fractured ? '#ff703e' : e.slowTimer > 0 ? '#6ceaff' : '#cfd9ec');
                g.lineWidth = 3;
                g.moveTo(e.x - barW / 2, barY - 3); g.lineTo(e.x + barW / 2, barY - 3); g.stroke();
            }
            g.fillColor = rgba('#000000', 0.65);
            roundRect(g, e.x - barW / 2 - 1, barY - 1, barW + 2, barH + 2, 2);
            g.fill();

            const hpPct = Math.max(0, e.hp / e.maxHp);
            g.fillColor = hexColor(hpPct > 0.4 ? '#ef4444' : '#b91c1c');
            roundRect(g, e.x - barW / 2, barY, barW * hpPct, barH, 2);
            g.fill();
        }

        sim.highlights.forEach((hit,i)=>{
            const {x,y,life,type}=hit;
            if (type==='loot') return; // GearFlight draws above the coin spray.
            if (type==='boss') {
                this.animal(-100-i,this.intruderLayer,hit.icon,x+32*(1-life),y+52*Math.sin(life*Math.PI),88*life,false);
                fx.strokeColor=rgba('#ffda5d',life);fx.lineWidth=4;fx.circle(x,y,9+(1-life)*66);fx.stroke();
            } else if (type==='clutch' && hit.icon==='lion') {
                const progress=clamp(1-life/1.25,0,1), ease=progress*progress*(3-2*progress);
                const sx=x,sy=y,tx=CONFIG.COOP_POS.x,ty=CONFIG.COOP_POS.y+18;
                const lx=sx+(tx-sx)*ease,ly=sy+(ty-sy)*ease+Math.sin(progress*Math.PI)*28;
                const id=-300000-i;
                this.animal(id,this.intruderLayer,'lion',lx,ly,88+18*progress,false);
                const lion=this.animals.get(id);
                if (lion) lion.color=rgba('#fff1b7',.88+.12*Math.sin(progress*Math.PI));
                if (progress>.68) {
                    const impact=clamp((progress-.68)/.32,0,1);
                    fx.strokeColor=rgba('#ffbd45',.9*(1-impact));fx.lineWidth=4;fx.circle(tx,ty,18+impact*54);fx.stroke();
                    fx.strokeColor=rgba('#6b3825',.8);fx.lineWidth=3;
                    fx.moveTo(tx-20,ty+8);fx.lineTo(tx-8,ty-9);fx.lineTo(tx+2,ty+3);fx.lineTo(tx+14,ty-12);fx.stroke();
                }
            } else {
                for(let k=0;k<24;k++) {
                    const a=k*2.4, r=46+(1.25-life)*100;
                    fx.fillColor=rgba(k%2?'#ffb435':'#fff89f',Math.min(1,life*2));
                    fx.rect(x+Math.cos(a)*r,y+Math.sin(a)*r*.64,5,9);fx.fill();
                }
            }
        });
        for (const [id, sprite] of this.animals) {
            if (!this.present.has(id)) {
                sprite.node.destroy();
                this.animals.delete(id);
            }
        }

        // 只画实际命中的短特效，目标离开或被击败时不再牵线。
        for (const {team,x,y,radius,born} of sim.teamCues) {
            const p=(sim.sceneTime-born)/.64, r=radius*(.68+.32*Math.min(1,p*3));
            fx.strokeColor=rgba(team.color,1-p*p);fx.lineWidth=3;
            if (team===TEAMS[0]) {
                fx.moveTo(x-r*.58,y+20);fx.lineTo(x+r*.58,y+20);fx.lineTo(x+r*.46,y-4);
                fx.lineTo(x,y-19);fx.lineTo(x-r*.46,y-4);fx.close();fx.stroke();
            } else if (team===TEAMS[1]) {
                fx.circle(x,y,r);fx.stroke();
                for (let i=0;i<6;i++) {
                    const a=i*TAU/6,dx=Math.cos(a)*r,dy=Math.sin(a)*r;
                    fx.moveTo(x+dx*.58,y+dy*.58);fx.lineTo(x+dx*.8-dy*.07,y+dy*.8+dx*.07);
                    fx.lineTo(x+dx,y+dy);fx.stroke();
                }
            } else if (team===TEAMS[2]) {
                for (let i=0;i<4;i++) {fx.arc(x,y,r,i*TAU/4+.38,i*TAU/4+1.19,false);fx.stroke();}
            } else for (const d of [-1,1]) {
                fx.moveTo(x+d*r,y+25);fx.lineTo(x+d*r*.4,y+16);fx.lineTo(x+d*r*.52,y+6);fx.lineTo(x,y);fx.stroke();
            }
        }
        for (const hit of sim.impacts) {
            const { x, y, kind, radius } = hit;
            const fade = hit.life / hit.duration, age = 1 - fade;
            if (kind==='popcorn' || kind==='stone') {
                // Stubby kernels for ground hits; cold, pointed glints for the owl's anti-air shots.
                const sky=kind==='stone', length=radius*(1-fade*fade);
                if (age<.45) {
                    fx.fillColor=rgba(sky?'#c9f5ff':'#fff2a6',1-age*2);
                    fx.circle(x,y,8*fade);fx.fill();
                }
                for (let i=0;i<5;i++) {
                    const angle=TAU*i/5+(sky ? .4 : 0), dx=Math.cos(angle),dy=Math.sin(angle);
                    const u=x+length*dx,v=y+length*dy-(sky?0:age*age*10);
                    if (sky) {
                        fx.fillColor=rgba('#abecff',fade);
                        fx.moveTo(u+dx*7,v+dy*7);fx.lineTo(u-dy*2,v+dx*2);
                        fx.lineTo(u-dx*6,v-dy*6);fx.lineTo(u+dy*2,v-dx*2);fx.close();fx.fill();
                    } else {
                        fx.fillColor=rgba('#ab501a',fade);fx.circle(u,v,3.8*fade);fx.fill();
                        fx.fillColor=rgba('#ffdf5c',fade);fx.circle(u,v+fade,3*fade);fx.fill();
                    }
                }
            } else if (kind === 'tesla') {
                const h = radius + 7;
                if (radius > 40) {
                    fx.fillColor = rgba('#55438a', fade);
                    fx.ellipse(x, y + h, 17, 7); fx.fill();
                    fx.circle(x - 3, y + h + 4, 9); fx.fill();
                }
                for (const width of [8, 4]) {
                    fx.strokeColor = rgba(width === 8 ? '#7534b0' : '#fff591', Math.min(1, fade * 1.7));
                    fx.lineWidth = width;
                    fx.moveTo(x + 4, y + h); fx.lineTo(x - 8, y + h * .56);
                    fx.lineTo(x + 6, y + h * .59); fx.lineTo(x, y + 3); fx.stroke();
                }
                fx.strokeColor = rgba('#ffe577', fade); fx.lineWidth = 3;
                fx.ellipse(x, y, 8 + age * 20, 4 + age * 8); fx.stroke();
            } else if (kind === 'fox') {
                const r = radius * (.55 + fade * .45);
                const cy = y + 7 + age * 22;
                fx.fillColor = rgba('#ff562f', fade);
                fx.moveTo(x, cy + r); fx.lineTo(x + r * .56, cy - 2);
                fx.lineTo(x, cy - r * .72); fx.lineTo(x - r * .56, cy - 2); fx.close(); fx.fill();
                fx.fillColor = rgba('#fffbb5', fade); fx.circle(x, cy - 2, r * .32); fx.fill();
            } else {
                const ice = kind === 'frost', r = radius * (.25 + .75 * age);
                fx.strokeColor = rgba(ice ? '#85f8ff' : '#ffad53', fade); fx.lineWidth = 4;
                fx.circle(x, y, r); fx.stroke();
                fx.lineWidth = 3;
                for (let i = 0; i < 6; i++) {
                    const dx = Math.cos(i * TAU / 6), dy = Math.sin(i * TAU / 6);
                    fx.moveTo(x + dx * r, y + dy * r);
                    fx.lineTo(x + dx * (r + 9), y + dy * (r + 9));
                }
                fx.stroke();
            }
        }


        for (const shot of sim.crystals) {
            if (!shot.size) {
                const i=sim.towers.indexOf(shot.source);
                shot.size=i<0?80:this.layout.size(i)*(selected===shot.source?1.1:1);
            }
            drawCrystal(fx,shot,CRYSTAL_BURST);
        }
        // 7. 绘制子弹弹道（爆米花、重铅弹）
        for (const b of sim.bullets) {
            const sky=b.type==='stone';
            const dx=b.targetX-b.x,dy=b.targetY-b.y,d=Math.hypot(dx,dy)||1;
            const trail=Math.min(sky?25:17,Math.hypot(b.x-b.startX,b.y-b.startY));
            const tx=b.x-dx/d*trail,ty=b.y-dy/d*trail;
            fx.fillColor=rgba(sky?'#a1e8ff':'#ffcb43',.76);
            fx.moveTo(tx,ty);fx.lineTo(b.x-4*dy/d,b.y+4*dx/d);
            fx.lineTo(b.x+4*dy/d,b.y-4*dx/d);fx.close();fx.fill();
            const r=sky?6.8:5.5;
            fx.fillColor=hexColor(sky?'#19334b':'#7c3513');fx.circle(b.x,b.y,r);fx.fill();
            fx.fillColor=hexColor(sky?'#7193a8':'#ffd340');fx.circle(b.x,b.y,r-1.5);fx.fill();
            fx.fillColor=hexColor(sky?'#dbfaff':'#fff5bb');fx.circle(b.x-1.5,b.y+1.6,2);fx.fill();
        }

        // 8. 绘制爆炸与击中火花粒子
        for (const p of sim.particles) {
            fx.fillColor = rgba(p.color, clamp(p.life / p.maxLife, 0, 1));
            fx.circle(p.x, p.y, p.r);
            fx.fill();
        }

        // 9. 更新浮字 Label (使用对象池复用，无GC顿挫)
        this.drawForeground(this.occlusionGfx, night, daylight, sim.nearDeathCueLife);
        this.renderFloatTexts(sim);
    }

    /** Shared light and shadow pass: one direction makes every vector actor sit in the field. */
    private drawDepth(sim:Sim, g:Graphics, night:number, daylight:string):void {
        const home=CONFIG.COOP_POS;
        const light=sim.weather.key==='snow' ? '#e9f7ff' : sim.weather.key==='rain' ? '#dceaff' : '#ffe5a8';
        const lightAlpha=(night>.15 ? .026 : .052);
        // Broad ground projection under the coop and a soft top-left key light.
        g.fillColor=rgba('#24151b',.16);g.ellipse(home.x+8,home.y-28,96,18);g.fill();
        if (sim.nearDeathTriggered) {
            g.strokeColor=rgba('#5a3024',.82);g.lineWidth=4;
            g.moveTo(home.x-22,home.y+12);g.lineTo(home.x-10,home.y-5);g.lineTo(home.x,home.y+6);g.lineTo(home.x+13,home.y-10);g.stroke();
            g.strokeColor=rgba('#f0b429',.55);g.lineWidth=2;g.moveTo(home.x-16,home.y+8);g.lineTo(home.x-8,home.y-1);g.lineTo(home.x+1,home.y+5);g.stroke();
        }
        g.fillColor=rgba(light,lightAlpha);g.ellipse(-390,232,520,270);g.fill();
        g.fillColor=rgba('#1a1720',night>.2?.075:.035);g.ellipse(430,-208,430,300);g.fill();
        for (let i=0;i<sim.towers.length;i++) {
            const t=sim.towers[i],r=this.layout.size(i)*.34;
            g.fillColor=rgba('#261820',.20);g.ellipse(t.x+5,t.y-13,r,Math.max(4,r*.19));g.fill();
            g.fillColor=rgba(light,.075);g.ellipse(t.x-4,t.y-16,r*.72,Math.max(2,r*.08));g.fill();
        }
        for (const c of sim.chickens) {
            if (indoors(c)) continue;
            const adult=c.type==='adult',r=adult?17:13;
            g.fillColor=rgba('#2b1a20',.18);g.ellipse(c.x+3,c.y-(adult?13:10),r,4);g.fill();
            g.fillColor=rgba(light,.065);g.ellipse(c.x-4,c.y-(adult?15:11),r*.62,2.5);g.fill();
        }
        for (const e of sim.enemies) {
            if (e.dead) continue;
            const d=Math.hypot(e.x-home.x,e.y-home.y),lift=e.isAir?clamp((d-45)/200,0,1):0;
            const width=e.isAir?15:18;
            g.fillColor=rgba('#241820',.16*(1-lift*.45));
            g.ellipse(e.x+4,e.y-(e.isAir?8:12)-lift*10,width,e.isAir?4:5);g.fill();
        }
    }

    /** A restrained foreground layer gives the bottom edge and corners physical depth. */
    private drawForeground(g:Graphics, night:number, daylight:string, nearDeathCueLife=0):void {
        g.fillColor=rgba('#0d2721',.075+night*.035);g.rect(-640,-360,1280,18);g.fill();
        g.fillColor=rgba('#10271f',.045+night*.025);g.rect(-640,342,1280,18);g.fill();
        // Repeating grass silhouettes stay below the HUD and break the straight screen edge.
        for (let i=0;i<18;i++) {
            const x=-630+i*74+Math.sin(i*2.7)*8,y=-326+(i%3)*5;
            g.fillColor=rgba(i%2?'#214e35':'#376846',.34);
            g.moveTo(x-20,y);g.lineTo(x-10,y+18);g.lineTo(x-4,y+1);g.lineTo(x+2,y+21);
            g.lineTo(x+10,y+2);g.lineTo(x+18,y+18);g.lineTo(x+23,y);g.close();g.fill();
        }
        // Four low-alpha panels approximate a vignette without a texture or shader.
        g.fillColor=rgba('#0b1f1b',.055+night*.035);
        g.rect(-640,-360,34,720);g.fill();g.rect(606,-360,34,720);g.fill();
        g.rect(-640,326,1280,34);g.fill();g.rect(-640,-360,1280,26);g.fill();
        g.fillColor=rgba(daylight,.018);g.ellipse(-410,250,270,120);g.fill();
        if (nearDeathCueLife > 0) {
            const pulse = .08 + .05 * Math.sin(this.clock * 18);
            g.fillColor = rgba('#ef4444', pulse * clamp(nearDeathCueLife / 2.2, 0, 1));
            g.rect(-640, -360, 1280, 720); g.fill();
            g.strokeColor = rgba('#ff6b61', .72 * clamp(nearDeathCueLife / 2.2, 0, 1));
            g.lineWidth = 7; g.rect(-630, -350, 1260, 700); g.stroke();
        }
    }

    /** 浮空文字平滑更新（带Label复用池，防止重复创建与文字堆叠闪烁） */
    private renderFloatTexts(sim: Sim): void {
        const texts = sim.floatingTexts.slice(-16);
        while (this.floatLabels.length < texts.length) {
            const copy = instantiate(this.floatTemplate);
            this.textContainer.addChild(copy);
            const lbl = uiPart(copy, '', Label);
            lbl.enableOutline=true;
            lbl.outlineColor=hexColor('#412329');
            lbl.outlineWidth=2;
            this.floatLabels.push(lbl);
        }

        for (let i = 0; i < this.floatLabels.length; i++) {
            const lbl = this.floatLabels[i];
            if (i < texts.length) {
                const ft = texts[i];
                lbl.node.active = true;
                lbl.string = ft.text;
                lbl.fontSize = ft.size;
                lbl.lineHeight = ft.size + 4;
                const damage=ft.text.startsWith('-'),critical=!!ft.critical;
                const age=1-clamp(ft.life/ft.maxLife,0,1);
                const pop=damage?Math.sin(Math.min(1,age*(critical?4.2:5))*Math.PI):0;
                const scale=1+(critical?.30:.18)*pop;
                lbl.node.setScale(scale,scale,1);
                lbl.node.setPosition(ft.x,ft.y+(critical?8:4)*pop);
                const alpha=clamp((1-age)*2.4,0,1);
                lbl.outlineWidth=critical?3:2;
                lbl.outlineColor=hexColor(critical?'#70430a':'#412329');
                lbl.color = rgba(critical?'#ffe27a':ft.color==='#ef4444'?'#ff8976':ft.color, alpha);
            } else {
                lbl.node.active = false;
            }
        }
    }
}
