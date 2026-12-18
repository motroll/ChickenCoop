import { Graphics } from 'cc';
import type { Mutation } from './Adventure';
import { rgba, TAU } from './Utils';

// All offsets are visual only. The same poses run in the yard and in the paused field guide.
export interface Motion { key:Mutation|'bond'|'charge'; age:number; tx:number; ty:number; duration:number; }
export function pose(g:Graphics, m:Motion, x:number, y:number, mini=false) {
    const t=Math.min(1,m.age/m.duration), pulse=Math.sin(t*Math.PI), a=Math.min(1,(1-t)*4);
    const r=mini ? .66 : 1;
    const dot=(px:number,py:number,size:number,color:string)=>{
        g.fillColor=rgba(color,a);g.circle(px,py,size*r);g.fill();
    };
    const line=(points:number[],tint:string,width:number)=>{
        g.strokeColor=rgba(tint,a);g.lineWidth=width*r;g.moveTo(points[0],points[1]);
        for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);g.stroke();
    };
    let dx=0,dy=0,angle=0;
    switch(m.key) {
        case 'charge': {
            const outward=t<.44, u=outward?t/.44:(1-t)/.56;
            const reach=u*u*(3-2*u),dir=(m.tx<x?-1:1)*(outward?1:-1);
            dx=(m.tx-x)*reach;dy=(m.ty-y)*reach+Math.sin(u*Math.PI)*20;
            angle=-dir*Math.sin(u*Math.PI)*17;
            for(const i of [-1,0,1]) {
                const px=x+dx-dir*12,py=y+dy+i*6;
                line([px,py,px-dir*(i?12:22)*pulse,py-3],'#ffdf8b',3);
            }
            break;
        }
        case 'bond': {
            const dir=m.tx<x?-1:1;
            dx=dir*Math.min(16,Math.abs(m.tx-x))*pulse;
            dy=12*Math.abs(Math.sin(t*TAU))*(1-t);angle=dir*9*Math.sin(t*TAU);
            const u=x+dx,v=y+23+29*t;
            dot(u-3,v,4,'#ff7595');dot(u+3,v,4,'#ff7595');
            g.moveTo(u-7,v);g.lineTo(u+7,v);g.lineTo(u,v-8);g.close();g.fill();
            break;
        }
        case 'fortune':
            dy=10*pulse*r;angle=Math.sin(t*TAU)*10;
            for (let i=-1;i<=1;i++) {
                const u=x+i*(16+18*t)*r,v=y+(17+pulse*25-Math.abs(i)*10)*r;
                dot(u,v,7,'#954522');dot(u,v,5.5,'#ffbf30');dot(u-1,v+1,2.5,'#fff8bd');
            }
            break;
        case 'thunder': {
            dy=14*pulse*r;angle=-12*pulse;
            const u=m.tx,v=m.ty,h=mini?39:89;
            const bolt=[u+8*r,v+h,u-10*r,v+h*.51,u+6*r,v+h*.56,u-3*r,v+4];
            line(bolt,'#3481dd',8);line(bolt,'#e4ffff',3);
            for (const d of [-1,1]) line([x+d*16*r,y+10,x+d*28*r,y+25*r,x+d*24*r,y+13*r,x+d*37*r,y+18*r],'#9befff',3);
            break;
        }
        case 'frost': {
            dy=6*pulse*r;
            const rad=(18+42*t)*r;
            g.strokeColor=rgba('#9beaff',a*.73);g.lineWidth=2;g.ellipse(x,y-10,rad,rad*.48);g.stroke();
            for(let i=0;i<6;i++) {
                const b=i*TAU/6+t,u=x+Math.cos(b)*rad,v=y-10+Math.sin(b)*rad*.48;
                line([u,v+7*r,u+4*r,v,u,v-7*r,u-4*r,v,u,v+7*r],'#cbfcff',2);
            }
            break;
        }
        case 'fighter': {
            const direction=m.tx<x?-1:1;
            dx=direction*Math.min(Math.abs(m.tx-x),mini?14:44)*pulse;
            dy=(mini?7:14)*pulse;angle=-direction*20*pulse;
            for(let i=-1;i<=1;i++) {
                const u=x+dx-direction*12*r,v=y+dy+i*7*r;
                line([u,v,u-direction*(i===0?32:21)*r,v-3],'#ffda76',3);
            }
            if (t>.23 && t<.76) for(let i=0;i<5;i++) {
                const b=i*TAU/5,u=Math.cos(b)*r,v=Math.sin(b)*r;
                line([m.tx+u*9,m.ty+v*9,m.tx+u*19,m.ty+v*19],'#fff0ab',3);
            }
            break;
        }
        case 'phoenix':
            dy=32*pulse*r;
            for(const side of [-1,1]) for(let i=0;i<5;i++) {
                const w=(59-7*i)*r*pulse,h=(41-10*i)*r*pulse;
                line([x+side*8*r,y+dy-5,x+side*w*.56,y+dy+h*.35-6,x+side*w,y+dy+h],i%2?'#ffbe3c':'#ff703e',7-i*.65);
                dot(x+side*w,y+dy+h,3,'#fff5b0');
            }
            break;
        case 'king':
            dy=8*pulse*r;angle=Math.sin(t*TAU)*9;
            for(let i=0;i<7;i++) {
                const b=(i+1)*Math.PI/8,rad=(26+15*pulse)*r;
                const u=x+Math.cos(b)*rad,v=y+Math.sin(b)*rad;
                const tint=['#ff6b64','#ffa039','#ffdf56','#87ea91','#5ce1f4','#91a7ff','#eba4ff'][i];
                line([u-4*r,v,u+4*r,v],tint,3);line([u,v-5*r,u,v+5*r],tint,3);
            }
            break;
    }
    return {dx,dy,angle};
}
