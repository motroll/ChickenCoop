import { Graphics, Label, Node, Sprite } from 'cc';
import type { GuardArt } from './GuardArt';
import type { GearCue, Sim } from './Sim';
import { Sfx } from './Sfx';
import { uiLabel, uiNode } from './UIKit';
import { clamp, rgba, TAU } from './Utils';
import { GEAR, GRADES } from './Workshop';

const BAG={x:598.5,y:249}; // On the awning immediately above the Farm tab.
const STOW=.20, FLY=.45;
const colors=[
    ['#47a5ff','#a5f6ff'], ['#a05aff','#efc0ff'], ['#ff8c15','#ffe478'], ['#fc3340','#ffb092'],
];
function polygon(g:Graphics,c:string,a:number,...p:number[]) {
    g.fillColor=rgba(c,a);g.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2) g.lineTo(p[i],p[i+1]);
    g.close();g.fill();
}
function gleam(g:Graphics,x:number,y:number,r:number,a:number) {
    const k=r*.24;
    polygon(g,'#fff9ce',a,x-r,y,x-k,y+k,x,y+r*1.4,x+k,y+k,x+r,y,x+k,y-k,x,y-r*1.4,x-k,y-k);
}
function satchel(g:Graphics) {
    const box=(x:number,y:number,w:number,h:number,r:number,c:string)=>{
        g.fillColor=rgba(c,1);g.roundRect(x,y,w,h,r);g.fill();
    };
    box(-10,7,20,13,5,'#45231a');box(-6,9,12,7,3,'#ffca68');
    box(-21,-17,42,32,8,'#38202a');box(-18,-14,36,27,6,'#a94820');
    box(-15,-10,30,16,4,'#d58036');box(-20,0,40,14,5,'#532219');
    box(-18,3,36,10,4,'#f7a23e');box(-16,10,32,3,1,'#ffdb83');
    box(-6,-11,12,17,2,'#642d1e');box(-4,-6,8,9,2,'#ffe380');
    box(-2,-4,4,4,1,'#6e3927');
}

// The panel owns the sprites so the flight can cross the edge of the world and reach the bag.
export class GearFlight {
    private layer:Node;
    private fx:Graphics;
    private bag:Node;
    private pool:{pic:Sprite;tag:Label;key?:string}[]=[];
    private played=new WeakSet<GearCue>();
    private landed=new WeakSet<GearCue>();
    constructor(parent:Node,private art:GuardArt) {
        this.layer=uiNode('GearFlight',parent);
        this.fx=this.layer.getComponent(Graphics) || this.layer.addComponent(Graphics);
        this.bag=uiNode('GearSatchel',this.layer);
        satchel(this.bag.getComponent(Graphics) || this.bag.addComponent(Graphics));
        this.layer.active=false;
    }
    update(hits:Sim['highlights']) {
        if (!hits.some(h=>h.type==='loot')) {this.layer.active=false;return;}
        this.layer.active=true;
        const g=this.fx;g.clear();
        let used=0,bounce=0,show=0;
        for(const h of hits) {
            if (h.type!=='loot' || h.life>h.duration) continue;
            const gear=GEAR[h.id-1], [hue,light]=colors[gear.grade-2];
            const age=h.duration-h.life;
            const flight=clamp(1-(h.life-STOW)/FLY,0,1);
            show=Math.max(show,clamp(Math.min((age-.32)*6,h.life*10),0,1));
            if (h.life<=STOW) {
                if (!this.landed.has(h)) {this.landed.add(h);Sfx.playStow();}
                const p=1-h.life/STOW;
                bounce=Math.max(bounce,Math.sin(p*Math.PI));
                for(let i=0;i<7;i++) {
                    const a=TAU*i/7,r=18+p*19;
                    gleam(g,BAG.x+r*Math.cos(a),BAG.y+r*.69*Math.sin(a),4*(1-p),1-p);
                }
                continue;
            }
            if (!this.played.has(h)) {this.played.add(h);Sfx.playGearDrop(gear.grade);}
            if (!this.pool[used]) {
                const pic=this.art.sprite(this.layer,'PrizeGear',49);
                const tag=uiLabel(this.layer,'',16,'#ffffff',true);
                tag.enableOutline=true;tag.outlineWidth=3;
                this.pool.push({pic,tag});
            }
            const slot=this.pool[used++],{pic,tag}=slot;
            const key='yard/'+h.icon;
            if (slot.key!==key) {pic.spriteFrame=null;slot.key=key;this.art.show(pic,key);}
            pic.node.active=true;
            const jump=Math.min(1,age/.39),t=1-(1-jump)**3;
            const x=h.x+(h.spotX-h.x)*t,y=h.y+(h.spotY-h.y)*t;
            const v=y+9+54*t+36*4*jump*(1-jump)+3*Math.sin(age*9);
            const alpha=Math.min(1,age*8,Math.max(0,1-flight*4));
            if (alpha>0) this.beam(g,h,age,alpha,hue,light,gear.grade);
            const start=h.spotY+63+3*Math.sin((h.duration-STOW-FLY)*9);
            // Reach the awning before crossing the shop, even for a drop on the far right.
            const edge=(379-h.spotX)/(BAG.x-h.spotX);
            const at=(u:number)=>{
                const rise=Math.min(1,u/Math.max(.55,edge));
                return {x:h.spotX+(BAG.x-h.spotX)*(u**2),y:BAG.y-(BAG.y-start)*(1-rise)**2};
            };
            const u=flight*flight*(3-2*flight),pos=flight?at(u):{x,y:v};
            if (flight) for (let j=1;j<=7;j++) {
                const p=at(Math.max(0,u-j*.019));
                g.fillColor=rgba(j%2?light:hue,(8-j)*.085);g.circle(p.x,p.y,(8-j)*1.35);g.fill();
            }
            const scale=(.48+.52*t+.2*Math.sin(jump*Math.PI))*(1-.78*u);
            pic.node.setPosition(pos.x,pos.y);pic.node.setScale(scale,scale,1);
            pic.node.angle=-34*(1-jump)+6*Math.sin(age*7)+flight*64;
            tag.node.active=age>.22 && alpha>.02;
            if (tag.node.active) {
                const a=Math.min(alpha,(age-.22)*7);
                tag.string=GRADES[gear.grade]+' · '+gear.name+(h.copies>1?' ×'+h.copies:'');
                tag.color=rgba(light,a);tag.outlineColor=rgba('#33151e',a);
                tag.node.setPosition(h.spotX,h.spotY+15+5*a);
            }
        }
        for (let i=used;i<this.pool.length;i++) {
            this.pool[i].pic.node.active=false;this.pool[i].tag.node.active=false;
        }
        this.bag.active=show>0;
        this.bag.setPosition(BAG.x,BAG.y+3*bounce);
        this.bag.setScale(show*(1+.24*bounce),show*(1-.12*bounce),1);
    }
    private beam(g:Graphics,h:GearCue,age:number,a:number,hue:string,light:string,grade:number) {
        const {spotX:x,spotY:y}=h;
        const height=(grade===5?126:108)*Math.min(1,age*7),w=grade===5?36:29;
        g.fillColor=rgba(hue,.27*a);g.ellipse(x,y,w+5,10);g.fill();
        g.lineWidth=2.5;g.strokeColor=rgba(light,.94*a);g.ellipse(x,y,w,8);g.stroke();
        for(let i=0;i<3;i++) {
            const r=w*(1-i*.34),tip=y+height*(1-.10*i);
            polygon(g,i===2?light:hue,a*(.20+.095*i),x-r*.56,y,x-r,tip-8,x,tip,x+r,tip-8,x+r*.56,y);
            for (const d of [-1,1]) {
                const dx=d*r*.72;
                polygon(g,light,a*.46,x+dx*.65,y,x+dx-1.2,tip-10,x+dx+1.2,tip-10);
            }
        }
        const n=grade===5?10:6;
        for(let i=0;i<n;i++) {
            const k=(age*.82+i*.381)%1,side=i%2?1:-1;
            gleam(g,x+side*(16+i%4*5+k*9),y+height*k,2.5+i%3,Math.sin(k*Math.PI)*a);
        }
        if (grade===5) for(const d of [-1,1]) {
            polygon(g,'#871f2e',.9*a,x+d*15,y+56,x+d*51,y+89,x+d*42,y+67,x+d*53,y+72,x+d*28,y+47);
            polygon(g,light,.97*a,x+d*17,y+55,x+d*47,y+84,x+d*39,y+65,x+d*48,y+68,x+d*28,y+50);
            polygon(g,'#fff3be',a,x+d*18,y+56,x+d*47,y+84,x+d*36,y+68);
        }
    }
}
