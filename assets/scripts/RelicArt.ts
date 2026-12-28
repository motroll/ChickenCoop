import { Graphics, Node, Sprite } from 'cc';
import type { GuardArt } from './GuardArt';
import type { Tower, TowerType } from './Types';
import { RELIC_DURATION, RelicCue } from './Sim';
import { bonus } from './Workshop';
import { uiNode } from './UIKit';
import { rgba, TAU } from './Utils';

// Local coordinates in the 80px pose frame. Keep eyes, weapon and the rank pips clear.
const shoulders:Record<TowerType,[number,number]>={
    trap:[-19,-9], popcorn:[-17,-9], slingshot:[-16,-9], tesla:[-19,-6],
    laser:[-14,-8], frost:[-16,-6], bull:[-20,-5], fox:[-13,-9],
};
const regalia={
    pursuit:{pin:'fang',cloth:'#086775',trim:'#71ffff'},
    breach:{pin:'claw',cloth:'#9e2429',trim:'#ffab36'},
    majesty:{pin:'crown',cloth:'#663786',trim:'#ffde57'},
};
const pins=new WeakMap<Node,{cloth:Graphics; medal:Sprite; style?:keyof typeof regalia; compact?:boolean}>();
function polygon(g:Graphics,color:string,alpha:number,...xy:number[]) {
    g.fillColor=rgba(color,alpha);g.moveTo(xy[0],xy[1]);
    for (let i=2;i<xy.length;i+=2) g.lineTo(xy[i],xy[i+1]);
    g.close();g.fill();
}
// A child follows the actor's actual facing, recoil, squash and knockback, including alternate poses.
export function dressGuard(art:GuardArt,host:Node,t:Tower|undefined,size:number,compact=false) {
    const kit=t && bonus(t);
    let badge=pins.get(host);
    if (!t || (kit!=='pursuit' && kit!=='breach' && kit!=='majesty')) {
        if (badge) badge.cloth.node.active=false;
        return;
    }
    if (!badge) {
        const clothNode=uiNode('RelicSash',host);
        const cloth=clothNode.getComponent(Graphics) || clothNode.addComponent(Graphics);
        badge={cloth,medal:art.sprite(cloth.node,'RelicPin',23)};
        pins.set(host,badge);
    }
    const {cloth,medal}=badge, [x,y]=shoulders[t.type], scale=size/80;
    cloth.node.active=true;
    cloth.node.setPosition((x+(compact?5:0))*scale,y*scale);
    const k=scale*(compact?.78:1);cloth.node.setScale(k,k,1);
    if (badge.style===kit && badge.compact===compact) return;
    badge.style=kit;badge.compact=compact;
    const {pin,trim,cloth:color}=regalia[kit];
    art.show(medal,'yard/gear_'+pin);
    cloth.clear();
    if (!compact) {
        polygon(cloth,'#362338',1,4,5,-9,6,-22,1,-17,-3,-21,-11,-10,-10,-1,-6);
        polygon(cloth,color,1,1,3,-9,4,-18,1,-14,-3,-17,-9,-10,-8,0,-4);
        polygon(cloth,trim,1,-7,4,-18,1,-15,0,-7,2);
        polygon(cloth,trim,1,-7,-4,-16,-7,-17,-9,-8,-7);
    }
    cloth.fillColor=rgba('#362338',1);cloth.circle(0,0,10);cloth.fill();
    cloth.fillColor=rgba(trim,1);cloth.circle(0,0,8.5);cloth.fill();
}

function spark(g:Graphics,x:number,y:number,r:number,a:number) {
    polygon(g,'#fffac7',a,x-r,y,x-r*.23,y+r*.23,x,y+r*1.4,x+r*.23,y+r*.23,
        x+r,y,x+r*.23,y-r*.23,x,y-r*1.4,x-r*.23,y-r*.23);
}
export function drawRelic(g:Graphics,c:RelicCue,anchor?:{x:number;y:number}) {
    const {x,y}=anchor || c, {strong}=c, p=c.age/RELIC_DURATION, fade=Math.min(1,(1-p)*1.65);
    const open=1-(1-Math.min(1,p*3))**3;
    if (c.kind==='fang') {
        // Sweep three tapered claws in sequence, then let their tips evaporate.
        for (let i=-1;i<=1;i++) {
            const sweep=Math.min(1,p*4.6+.15-(i+1)*.14);
            if (sweep<=0) continue;
            const u=x+i*9,v=y-i*3, r=(strong?25:19)*(i===0?1:.83);
            const tail=r*(1-Math.max(0,p-.52)*3.4),tip=r*(2*sweep-1);
            const ax=u+tail*.63,ay=v+tail,bx=u-tip*.63,by=v-tip;
            const mx=(ax+bx)*.5+3,my=(ay+by)*.5;
            polygon(g,'#0a485f',fade,ax,ay,mx+3,my+1,bx,by,mx-5,my-3);
            polygon(g,'#34f0db',fade,ax,ay,mx+1,my,bx,by,mx-3,my-2);
            polygon(g,'#e0ffff',fade,ax,ay,mx+1,my,bx,by,mx-1,my-1);
            if (strong && p<.5) spark(g,bx,by,4,fade);
        }
    } else if (c.kind==='rend') {
        // Two halves of a buckler split along a notch; brass-edged splinters fly out and fall.
        const split=(strong?17:12)*open+7*p, h=15*(1-p*.65), v=y+4-11*p*p;
        for (const d of [-1,1]) {
            const u=x+split*d;
            polygon(g,'#282442',fade,u,v+h,u+d*12,v+h*.7,u+d*10,v-h*.36,u-d*2,v-h,
                u+d*2,v-h*.12,u-d*2,v+h*.17);
            polygon(g,'#ffcf58',fade,u+d*2,v+h-2,u+d*10,v+h*.64,u+d*8,v-h*.31,u+d*2,v-h*.55,u+d*5,v,u+d,v+h*.22);
            polygon(g,'#853833',fade,u+d*4,v+h*.62,u+d*8,v+h*.45,u+d*7,v-h*.21,u+d*5,v-h*.29);
        }
        const n=strong?8:5;
        for(let i=0;i<n;i++) {
            const a=i*TAU/n+.3,dx=Math.cos(a),dy=Math.sin(a),r=8+(i%3+3)*9*(1-(1-p)**2);
            const u=x+dx*r,v=y+dy*r*.75+9*p-23*p*p;
            polygon(g,'#952d19',fade,u+dx*6,v+dy*6,u+dy*4,v-dx*4,u-dx*4,v-dy*4,u-dy*3,v+dx*3);
            polygon(g,'#ffdc6a',fade,u+dx*5,v+dy*5,u+dy*3,v-dx*3,u-dx*3,v-dy*3);
        }
        if (p<.55) {
            const glow=fade*(1-p/.55);
            polygon(g,'#ff742d',glow,x+9,y+21,x+2,y+2,x+8,y+3,x-10,y-22,x-3,y-3,x-9,y-4);
            polygon(g,'#fffacf',glow,x+8,y+20,x,y,x+5,y+1,x-9,y-21,x-1,y,x-6,y-1);
            spark(g,x,y,(strong?14:9)*(1-p),fade);
        }
    } else {
        const r=(strong?34:29)*(.68+.32*open+.07*p),v=y+4*p;
        // Translucent shield, leaving the face legible. No continuous aura or camera impulse.
        for (let pass=0;pass<3;pass++) {
            g.moveTo(x,v+r);g.lineTo(x+r*.93,v+r*.6);g.lineTo(x+r*.82,v-r*.28);
            g.lineTo(x+r*.5,v-r*.7);g.lineTo(x,v-r);g.lineTo(x-r*.5,v-r*.7);
            g.lineTo(x-r*.82,v-r*.28);g.lineTo(x-r*.93,v+r*.6);g.close();
            if (!pass) {g.fillColor=rgba('#ffcb38',.16*fade);g.fill();}
            else {g.lineWidth=pass===1?5:2.5;g.strokeColor=rgba(pass===1?'#b55b20':'#fff79a',fade);g.stroke();}
        }
        for(const d of [-1,1]) {
            spark(g,x+d*r*.88,v+r*(.55-p*.76),strong?6:4,fade);
            if (strong) spark(g,x+d*r*.49,v-r*.68,4,fade);
        }
    }
}
