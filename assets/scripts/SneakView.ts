import { isPrefabNode, PrefabUI, uiChild, uiPart, placeRuntime, sizeRuntime } from './PrefabUI';
import { BlockInputEvents, EventTouch, Graphics, Label, Node, Sprite, UITransform, Vec3 } from 'cc';
import { paintSign } from './FarmBoard';
import { guardFrame, GuardArt } from './GuardArt';
import { coopTier } from './Growth';
import { skinKey } from './HarvestPass';
import { watchLabel } from './Manor';
import { paintDecorLayer, paintFestivalMemorial } from './ManorArt';
import { GATE, HEN, LIMIT, Sneak, TICK } from './Sneak';
import { Sfx } from './Sfx';
import { UIButton, uiButton, uiLabel } from './UIKit';
import { clamp, hexColor, rgba } from './Utils';
import { odds } from './Village';
import type { Plot } from './VillageAtlas';
import { GUARD_KEYS, VillageClient } from './VillageClient';

const cream='#fff1c6',gold='#ffdb77',mint='#85ffd5';
function label(n:Node,str:string,x:number,y:number,size:number,color=cream){
    const l=uiLabel(n,str,size,color,true);
    if (!isPrefabNode(l.node)) {
        l.lineHeight=size+6;
        l.enableOutline=true;l.outlineWidth=2;l.outlineColor=hexColor('#172535');
    }
    placeRuntime(l.node,x,y);
    return l;
}
function box(g:Graphics,x:number,y:number,w:number,h:number,c:string,r=12,alpha=1){
    g.fillColor=rgba(c,alpha);g.roundRect(x,y,w,h,r);g.fill();
}
function disc(g:Graphics,x:number,y:number,r:number,c:string,a:number,line=0){
    g.circle(x,y,r);
    if(line){g.lineWidth=line;g.strokeColor=rgba(c,a);g.stroke();}
    else {g.fillColor=rgba(c,a);g.fill();}
}
function sign(g:Graphics,x:number,y:number,w:number,h:number){
    box(g,x-3,y-5,w+6,h+8,'#241b1c',17);box(g,x,y,w,h,'#c8914c',14);
    box(g,x+2,y+2,w-4,h-4,'#543324');box(g,x+5,y+5,w-10,h-10,'#143342',9);
    for(const u of [x+13,x+w-13])disc(g,u,y+h/2,3,'#eab665',1);
}

export class SneakView {
    private root:Node;
    private photo:Sprite;private guard:Sprite;private ally:Sprite;private dog:Sprite;private house:Sprite;
    private lamp:Sprite;
    private film?:{trail:string;hint:string;paused:boolean;marks:{x:number;y:number;back:boolean}[]};
    private drill?: (won:boolean)=>string;
    private hen:Sprite;private runner:Sprite;private cargo:Sprite;
    private floor:Graphics;private fx:Graphics;
    private title:Label;private timer:Label;private alert:Label;private hint:Label;private goal:Label;
    private back:UIButton;
    private run:Sneak;private plot:Plot;private start?:number;
    private finger?:number;private aim={x:GATE,y:0};private facing=1;
    private settling=false;private done=false;private previous=-1;
    get open(){return this.root.active;}
    constructor(parent:Node,private client:VillageClient|null,private art:GuardArt,private leave:(result?:string)=>void){
        const n=this.root=PrefabUI.mount(parent,'Sneak',1280,720); n.name='NightRun';n.active=false;
        const bg=uiPart(n,'NightBackground',Graphics);box(bg,-640,-360,1280,720,'#162842',0);
        this.photo=art.sprite(n,'MoonlitYard',1280);sizeRuntime(this.photo.node,1280,720);
        this.floor=uiPart(n,'Estate',Graphics);
        this.house=art.sprite(n,'Henhouse',164);placeRuntime(this.house.node,489,95);
        this.fx=uiPart(n,'Searchlight',Graphics);
        const icon=(key:string,size:number,x=0,y=0)=>{
            const sp=art.sprite(n,key,size);art.show(sp,'yard/'+key);placeRuntime(sp.node,x,y);return sp;
        };
        this.lamp=icon('board_icon_lantern',70,0,241);
        this.ally=art.sprite(n,'Ally',75);this.guard=art.sprite(n,'Patrol',88);this.dog=icon('wolf',91);
        const collar=uiPart(this.dog.node,'WatchdogCollar',Graphics);
        collar.strokeColor=hexColor('#cb3526');collar.lineWidth=5;collar.moveTo(7,8);collar.lineTo(17,-5);collar.stroke();
        disc(collar,17,-6,4,gold,1);
        this.hen=icon('hen_common',76);this.runner=icon('chick_ink',82);
        const mask=uiPart(this.runner.node,'Bandit',Graphics);
        box(mask,-6,5,39,11,'#191622',5);disc(mask,23,10,4,'#fff0ac',1);disc(mask,24,10,2.6,'#211519',1);
        mask.fillColor=hexColor('#e74a2b');mask.moveTo(-1,0);mask.lineTo(-32,6);mask.lineTo(-26,-1);mask.lineTo(-33,-7);mask.close();mask.fill();
        box(mask,-3,-6,26,7,'#ff5f35',3);
        this.cargo=icon('hen_common',48);
        const frame=uiPart(n,'NightFrame',Graphics);
        sign(frame,-616,279,370,65);sign(frame,-228,279,453,65);sign(frame,243,279,372,65);
        sign(frame,-614,-343,1000,68);
        icon('card_steal',57,-566,312);
        this.title=label(n,'',-409,312,20);this.timer=label(n,'',-152,312,28,gold);
        this.goal=label(n,'',49,312,20);this.alert=label(n,'',323,312,18);
        this.hint=label(n,'',-114,-309,19);
        label(n,'出口',GATE,-78,22,mint);label(n,'鸡窝',HEN,-78,22,gold);
        const field=uiChild(n,'SneakField');
        field.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{
            if(this.film){
                if(this.done)this.restartFilm();
                else {
                    this.film.paused=!this.film.paused;
                    this.start=Date.now()-this.run.tick*TICK/2;
                    this.previous=-1;this.update();
                }
                return;
            }
            if(this.finger!==undefined||this.settling||this.done)return;
            if(this.start===undefined){
                const error=this.drill?'':this.client!.beginSneak(this.plot.yard);
                if(error){this.exit(error);return;}
                this.start=Date.now();this.back.updateText(this.drill?'退出演练':'撤退认赔');
            }
            this.finger=e.getID();this.move(e);
        });
        field.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>this.move(e));
        const release=(e:EventTouch)=>{if(this.finger===e.getID())this.finger=undefined;};
        field.on(Node.EventType.TOUCH_END,release);field.on(Node.EventType.TOUCH_CANCEL,release);
        this.back=uiButton(n,'SneakExit',207,62,'返回庄园','#8f482c',()=>{
            if(this.film)return this.exit();
            if(this.settling)return;
            if(this.done)this.exit(this.hint.string);
            else if(this.start===undefined)this.exit();
            else {this.update();if(!this.settling&&!this.done)void this.finish('!');}
        },paintSign);placeRuntime(this.back.node,510,-309);if (!isPrefabNode(this.back.label.node)) this.back.label.fontSize = 19;if (!isPrefabNode(this.back.label.node)) this.back.label.lineHeight = 25;
    }
    private meter:Graphics;
    private restartFilm(){
        const y=this.plot.yard;
        this.run=new Sneak(y.id,y.revision,y.trap,y.watch,!!y.aid);
        this.start=Date.now();this.previous=-1;this.done=false;this.facing=1;
        this.film!.paused=false;this.film!.marks=[];this.update();
    }
    show(plot:Plot,drill?:(won:boolean)=>string,film?:{trail:string;title:string;hint:string}){
        if(this.open)return;
        this.root.active=true;this.plot=plot;this.drill=drill;
        this.film=film?{trail:film.trail,hint:film.hint,paused:false,marks:[]}:undefined;
        const {yard,preview:p}=plot;
        this.start=this.finger=undefined;this.facing=1;this.previous=-1;
        this.settling=this.done=false;this.aim={x:GATE,y:0};
        this.run=new Sneak(yard.id,yard.revision,yard.trap,yard.watch,!!yard.aid);
        this.ally.node.active=!!yard.aid;
        if(yard.aid)this.art.show(this.ally,guardFrame(GUARD_KEYS[yard.aid.kind],yard.aid.level));
        this.lamp.node.setPosition(0,234*this.run.lampSide);
        this.art.show(this.photo,'weather/'+(p?.chapter?'chapter_'+p.chapter:'sunny'));
        this.art.show(this.house,skinKey(p?.skin||0,coopTier(plot.level)));
        const patrol=p?.guards[0];
        this.art.show(this.guard,guardFrame(GUARD_KEYS[patrol?.[0]||0],patrol?.[3]||1));
        const g=this.floor;g.clear();
        if(p?.decor)for(let i=0;i<3;i++)paintDecorLayer(g,p.decor,i,0,1);
        if(p?.memorial)paintFestivalMemorial(g,0,1,false);
        box(g,-640,-360,1280,720,'#081636',0,.64);
        g.lineWidth=2;g.strokeColor=rgba('#abddd8',.4);g.roundRect(-549,-237,1098,474,36);g.stroke();
        for(const x of [this.run.guardX,this.run.dogX])for(let y=-144;y<=144;y+=18)disc(g,x,y,2.5,'#ffd4a2',.64);
        this.title.string=`${yard.name}  ·  ${yard.aid?'援卫巡逻':yard.trap?'加强戒备':this.drill?'免费演练':'夜间巡逻'}`;
        this.back.updateText('免费返回');this.back.node.active=true;
        if(!this.meter)this.meter=uiPart(this.root,'Suspicion',Graphics);
        if(film){this.title.string=film.title;this.back.updateText('返回现场');this.start=Date.now();}
        this.update();
    }
    private exit(result?:string){this.root.active=false;this.leave(result);}
    private move(e:EventTouch){
        if(this.finger!==e.getID())return;
        // Advance the old destination before applying the input, including after a long frame.
        this.update();
        const p=e.getUILocation(),v=this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
        this.aim={x:clamp(v.x,-520,520),y:clamp(v.y,-208,208)};
    }
    private async finish(trail:string){
        this.settling=true;this.back.node.active=false;this.finger=undefined;
        this.goal.string=trail==='!'?'撤退':this.run.end==='alarm'?'警报响了！':this.run.end==='timeout'?'时间到':'抵达出口';
        if(this.run.end==='alarm'){Sfx.playTrapSnap();Sfx.playTone(860,.45,'triangle',.21,290);}
        this.hint.string='正在核对鸡栏…';
        const result=this.drill?this.drill(this.run.end==='escape'):await this.client!.finishSneak(trail);
        if(!this.root.isValid)return;
        this.settling=false;this.done=true;this.hint.string=result;
        if(result.startsWith('得手') || this.drill&&this.run.end==='escape')Sfx.playTreasure();
        this.back.node.active=true;this.back.updateText('返回庄园');
    }
    update(){
        if(!this.open||this.done||this.settling)return;
        const r=this.run,now=Date.now(),waiting=this.start===undefined;
        const film=this.film;
        const until=film ? (film.paused?r.tick:Math.min(film.trail.length,Math.floor((now-this.start!)*2/TICK))) : waiting?0:Math.min(LIMIT,Math.floor((now-this.start!)/TICK));
        if(this.previous===until && !(this.previous===0&&!waiting))return;
        this.previous=until;
        const was=r.carrying,warning=r.exposed,x=r.x;
        while(!r.end&&r.tick<until){
            if(!film)r.toward(this.aim.x,this.aim.y);
            else {
                r.step(film.trail.charCodeAt(r.tick)-97);
                if(r.tick%3===0)film.marks.push({x:r.x,y:r.y,back:r.carrying});
            }
        }
        if(x!==r.x)this.facing=Math.sign(r.x-x);
        if(!was&&r.carrying)Sfx.playEggLaid();
        if(!warning&&r.exposed)Sfx.playTone(510,.15,'triangle',.14,790);
        const seconds=(LIMIT-r.tick)*TICK/1000;
        this.timer.string=seconds.toFixed(1)+'s';this.timer.color=hexColor(seconds<=4?'#ff8767':gold);
        this.goal.string=r.carrying?'②  带鸡返回左侧出口':'①  去右侧鸡窝抱鸡';
        this.alert.string=`警戒  ${r.alert}%`;
        this.hint.string=waiting?`${watchLabel(r.plan)}   |   点地面出发，避开警戒圈和灯光   |   `+
            (this.drill?'不耗卡，不赔米':`耗 1 张卡，失手或撤退赔 ${odds(r.guarded).cost} 米`)
            :r.exposed?'快离开警戒区！警戒满格就会被抓':r.carrying?'抱到了！躲开巡逻和灯光，回到绿色出口':'绕过警戒圈和灯光，靠近母鸡自动抱起 · 停在安全区可降低警戒';
        this.hint.color=hexColor(r.exposed?'#ff9975':cream);
        if(film){
            this.done=!!r.end;
            this.timer.string=(r.tick*TICK/1000).toFixed(1)+'s';this.timer.color=hexColor(gold);
            this.goal.string=this.done?'带鸡逃离':(film.paused?'暂停':'2 倍速')+(r.carrying?' · 抱鸡撤离':' · 绕过巡逻');
            this.hint.string=this.done ? film.hint+'   |   点场地重看' : `${watchLabel(r.plan)}  |  青色去程 · 金色回程  |  `+
                (film.paused?'点场地继续':'点场地暂停');
            this.hint.color=hexColor(cream);
        }
        this.paint();
        if(!film&&r.end)void this.finish(r.trail);
    }
    private paint(){
        const r=this.run,p=r.patrol,g=this.fx,t=r.tick/20;
        g.clear();this.meter.clear();
        box(this.meter,390,302,195,20,'#081e2e',9);
        if(r.alert)box(this.meter,393,305,189*r.alert/100,14,r.alert>65?'#ff6249':'#ffbc57',5);
        for(let i=1;i<10;i++)box(this.meter,392+i*19,303,2,18,'#123345',0);
        for(const x of [GATE,HEN]){
            if(x===HEN&&r.carrying)continue;
            const c=x===GATE?mint:gold,size=x===GATE?54:48;
            disc(g,x,0,size,c,.2);disc(g,x,0,size,c,.94,3);
            if((x===GATE)===r.carrying){
                const y=58+Math.sin(t*5)*5;
                g.lineWidth=6;g.strokeColor=hexColor(c);g.moveTo(x-13,y+11);g.lineTo(x,y);g.lineTo(x+13,y+11);g.stroke();
                disc(g,x,0,size+7+Math.sin(t*4)*4,c,.55,2);
            }
        }
        for(const [x,y,size] of [[r.guardX,p.guard,p.radius],[r.dogX,p.dog,p.nose]]){
            disc(g,x,y,size,'#ff5634',.28);disc(g,x,y,size,'#ff8a6d',.96,3);
        }
        if(r.assisted){
            disc(g,108,p.ally,56,'#ff8b12',.34);disc(g,108,p.ally,56,'#ffbf59',1,3);
            this.ally.node.setPosition(108,p.ally);this.ally.node.angle=4*Math.sin(t*11);
        }
        for(const a of [1,.76,.42]){
            g.moveTo(0,r.lampSide*226);g.lineTo(p.beam-p.spread*a,-226*r.lampSide);g.lineTo(p.beam+p.spread*a,-226*r.lampSide);g.close();
            g.fillColor=rgba('#ffe68a',a===1?.32:.11);g.fill();
        }
        g.lineWidth=2;g.strokeColor=rgba('#ffec9c',.91);
        for(const s of [-1,1]){g.moveTo(0,r.lampSide*226);g.lineTo(p.beam+s*p.spread,-226*r.lampSide);g.stroke();}
        const dx=this.aim.x-r.x,dy=this.aim.y-r.y,length=Math.hypot(dx,dy);
        if(this.film){
            for(const m of this.film.marks){
                disc(g,m.x,m.y,5,'#102830',.85);
                disc(g,m.x,m.y,3.6,m.back?gold:mint,1);
            }
        }else if(length>10){
            for(let d=36;d<length;d+=22)disc(g,r.x+dx*d/length,r.y+dy*d/length,3,'#d1fffa',.8);
            disc(g,this.aim.x,this.aim.y,12,mint,.92,3);
        }
        if(r.exposed){
            const pulse=.6+.4*Math.sin(t*18);
            g.strokeColor=rgba('#ff4b36',pulse);g.lineWidth=5;g.roundRect(-549,-237,1098,474,36);g.stroke();
            disc(g,r.x,r.y,50+pulse*8,'#ff8158',pulse,3);
        }
        const bounce=Math.abs(Math.sin(t*10));
        this.guard.node.setPosition(r.guardX,p.guard+3*bounce);this.dog.node.setPosition(r.dogX,p.dog+3*bounce);
        this.guard.node.angle=4*Math.sin(11*t);this.dog.node.setScale(-1,1,1);
        this.hen.node.active=!r.carrying;this.hen.node.setPosition(HEN,3*Math.sin(6*t));
        const hop=length>6?6*bounce:0;
        this.runner.node.setPosition(r.x,r.y+hop);this.runner.node.setScale(this.facing,1,1);
        this.runner.node.angle=length>6?6*Math.sin(t*12):0;
        this.cargo.node.active=r.carrying;this.cargo.node.setPosition(r.x+22*this.facing,r.y-13+hop);
        disc(g,r.x,r.y,39,r.exposed?'#ff5030':mint,1,3);
        disc(g,r.x,r.y,43,r.exposed?'#ff5030':mint,.18);
    }
}
