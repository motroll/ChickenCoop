import { Graphics, Label, Node, Vec3 } from 'cc';
import { ACTION_TIME } from './Config';
import { COOPS } from './Growth';
import type { Sim } from './Sim';
import { uiPart } from './PrefabUI';
import { clamp, hexColor, rgba, roundRect, TAU } from './Utils';

const ink='#4c2b1e';

// One permanent layer for the six extra bays, one temporary layer for the carpenter.
export class CoopMotion {
    private bays:Graphics;
    private action:Graphics;
    private title:Label;
    private lastLevel=-1;
    private lastSnow=-1;
    private titleOrigin: Vec3;
    private baseScale: Vec3;
    constructor(parent:Node,foreground:Node) {
        this.bays = uiPart(parent, 'NestBays', Graphics);
        this.action = uiPart(parent, 'Carpenter', Graphics);
        this.title = uiPart(foreground, 'Construction', Label);
        this.titleOrigin = this.title.node.position.clone();
        this.title.enableOutline=true;this.title.outlineWidth=2;this.title.outlineColor=hexColor(ink);
    }
    private nest(side:number,count:number,snow:number) {
        if (!count) return;
        const g=this.bays,x=side*62,w=13+count*7;
        const plank=(y:number,h:number,width:number,c:string)=>{
            g.fillColor=hexColor(c);roundRect(g,x-width/2,y,width,h,3);g.fill();
        };
        g.fillColor=rgba(ink,.17);g.ellipse(x+3,-3,w*.6,4);g.fill();
        plank(-2,24,w+6,ink);plank(0,20,w+2,'#ae5d31');plank(4,14,w-2,'#5c301e');
        for(let j=0;j<count;j++) {
            const u=x+(j-(count-1)*.5)*8;
            g.fillColor=hexColor('#ffebbc');g.ellipse(u,9,3.6,5.4);g.fill();
        }
        plank(1,5,w+2,'#efad44');plank(16,7,w+10,ink);plank(18,4,w+6,'#409084');
        if (snow) {g.fillColor=rgba('#f1fbff',snow);g.ellipse(x,23,w*.54,2.5);g.fill();}
        for (const dir of [-1,1]) {g.fillColor=hexColor('#ffdb79');g.circle(x+dir*(w/2-2),3,1.5);g.fill();}
    }
    draw(s:Sim,house:Node,snow:number) {
        const build=s.construction, age=build?s.sceneTime-build.start:Infinity;
        const reveal=ACTION_TIME.reveal;
        const expanding=!!build && build.from!==build.to;
        const level=s.farm.nestLevel-Number(expanding && age<reveal);
        const frost=Math.round(snow*10)/10;
        if (level!==this.lastLevel || frost!==this.lastSnow) {
            this.bays.clear();this.lastLevel=level;this.lastSnow=frost;
            this.nest(-1,Math.floor(level/2),frost);this.nest(1,Math.floor((level-1)/2),frost);
        }
        const elapsed=s.sceneTime-s.coopStruck, hit=clamp(1-elapsed/.3,0,1);
        const settle=age>=reveal && age<reveal+.47 ? Math.sin((age-reveal)*TAU/.47)*(1-(age-reveal)/.47) : 0;
        // All three layers (art, windows and snow) pivot together at the doorstep.
        const press=.036*hit-.085*settle;
        const base = this.baseScale ?? (this.baseScale = house.scale.clone());
        house.setScale(base.x * (1+press*.55), base.y * (1-press), base.z);
        const g=this.action;
        g.clear();this.title.node.active=false;
        if (hit>0) {
            g.strokeColor=rgba('#ff9b63',hit*.9);g.lineWidth=3;
            g.ellipse(0,-21,78+14*(1-hit),16+4*(1-hit));g.stroke();
            for (let i=0;i<6;i++) {
                const d=i%2?1:-1, x=d*(60+(1-hit)*(24+i*3));
                g.fillColor=rgba(i%3?'#ffcc74':'#a25b2a',hit);
                g.ellipse(x,8+i*6+Math.sin(hit*Math.PI)*12,3,2);g.fill();
            }
        }
        if (!build) return;
        const side=s.farm.nestLevel%2?1:-1;
        const x=expanding?side*62:0, y=expanding?2:66;
        if (age<reveal) {
            this.assemble(x,y,age);
        } else {
            const p=clamp((age-reveal)/.8,0,1);
            if (p<1) for (let i=0;i<12;i++) {
                const angle=i*2.4, u=x+Math.cos(angle)*(15+32*p);
                const v=y+Math.sin(angle)*(12+18*p)+48*p-28*p*p;
                g.fillColor=rgba(i%2?'#ffcf50':'#ffffd5',1-p);g.ellipse(u,v,2.6,3.8);g.fill();
            }
            const fade=clamp((ACTION_TIME.complete-age)/.24,0,1);
            this.title.node.active=true;
            this.title.string=expanding?`鸡窝扩建  ${build.from} → ${build.to} 只`:`${COOPS[build.tier].name} · 落成`;
            this.title.node.setPosition(this.titleOrigin.x, this.titleOrigin.y+10*p);
            this.title.color=rgba('#fff3b5',fade);
        }
    }
    private assemble(x:number,y:number,t:number) {
        const g=this.action;
        // Timber arrives in two beats; the hammer head lands on the right-hand nail.
        for(let i=0;i<2;i++) {
            const lift=clamp(1-(t-.10*i)/.18,0,1);
            if (lift===1) continue;
            const b=y-13+i*10+lift*lift*36;
            g.fillColor=hexColor(ink);roundRect(g,x-24,b,48,12,3);g.fill();
            g.fillColor=hexColor(i?'#ffd587':'#d58c45');roundRect(g,x-22,b+2,44,8,2);g.fill();
            for (const d of [-1,1]) {g.fillColor=hexColor(ink);g.circle(x+17*d,b+6,1.6);g.fill();}
        }
        const strike=t<.45 ? ACTION_TIME.firstTap : ACTION_TIME.lastTap, beat=Math.min(1,Math.abs(t-strike)/.155);
        const a=.14+beat*1.24, u=Math.cos(a),v=Math.sin(a);
        const px=x-10, py=y+18;
        const line=(p:number,q:number,r:number,s:number,width:number,c:string)=>{
            g.strokeColor=hexColor(c);g.lineWidth=width;
            g.moveTo(px+p*u-q*v,py+p*v+q*u);g.lineTo(px+r*u-s*v,py+r*v+s*u);g.stroke();
        };
        line(0,0,25,0,9,ink);line(0,0,25,0,5,'#f9b948');
        line(26,-9,26,9,14,ink);line(26,-9,26,9,10,'#8398a0');line(24,6,28,6,3,'#f8f0d3');
        const burst=(t-strike)/.14;
        if (burst>=0 && burst<1) {
            g.strokeColor=rgba('#ffef95',1-burst);g.lineWidth=3;
            for (let i=0;i<4;i++) {
                const a=i*1.04, d=8+burst*18;
                g.moveTo(x+17+Math.cos(a)*d,y+10+Math.sin(a)*d);
                g.lineTo(x+17+Math.cos(a)*(d+7),y+10+Math.sin(a)*(d+7));g.stroke();
            }
        }
    }
}
