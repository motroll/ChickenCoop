import type { Graphics } from 'cc';
import type { Sim } from './Sim';
import { AWAKEN, roadPoints } from './Awakening';
import { rgba, TAU } from './Utils';

// Fields live in simulation time. Each impact gets a short unscaled tail for high-speed play.
export function drawAwake(g:Graphics,s:Sim) {
    const line=(color:string,a:number,w:number,...p:number[])=>{
        g.lineWidth=w;g.strokeColor=rgba(color,a);g.moveTo(p[0],p[1]);
        for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.stroke();
    };
    for(const t of s.towers) {
        const v=t.volley;if (!v) continue;
        const {x,y,elapsed}=v;
        if (t.type==='fox' && elapsed<2.45) {
            for(const [i,p] of roadPoints(s,v).entries()) {
                const h=19+6*Math.sin(elapsed*12+i*4);
                g.fillColor=rgba('#ff4c29',.28);g.ellipse(p.x,p.y,31,11);g.fill();
                for(const k of [1,.57]) {
                    g.fillColor=rgba(k===1?'#d8421e':'#ffdb54',.88);
                    g.moveTo(p.x-11*k,p.y);g.lineTo(p.x-9*k,p.y+h*k);g.lineTo(p.x-4*k,p.y+9*k);
                    g.lineTo(p.x+6*k,p.y+h*1.45*k);g.lineTo(p.x+10*k,p.y+4*k);g.lineTo(p.x,p.y-4);g.close();g.fill();
                }
            }
        }
        if(t.type==='tesla' && elapsed<1.95) {
            for(let j=0;j<5;j++) {
                g.fillColor=rgba(j%2?'#61437f':'#8766a5',.86);
                g.ellipse(x+(j-2)*16,y+66+Math.sin(j*4+elapsed*5)*5,23,12+j%2*5);g.fill();
            }
        }
    }
    for(const fx of s.spells) {
        const {type,tx:x,ty:y}=fx,p=fx.age/.5,fade=1-p,d=AWAKEN[type],color=fx.blocked?'#cb94ff':d.color;
        if(type==='slingshot'||type==='laser'||type==='popcorn') {
            const q=Math.min(1,p*2.25);
            for(let i=0;i<(type==='popcorn'?7:1);i++) {
                const a=i*2.4,b=i?1:0,dx=x+Math.cos(a)*52*b,dy=y+Math.sin(a)*30*b;
                const u=fx.x+(dx-fx.x)*q,v=fx.y+(dy-fx.y)*q+q*(1-q)*(type==='popcorn'?260+i*17:115);
                if (q<1) {
                    line(color,.8,4,u,v,u+(fx.x-dx)*.065,v+(fx.y-dy)*.065+6);
                    g.fillColor=rgba(color,.95);g.circle(u,v,i?5:8);g.fill();
                    g.fillColor=rgba('#fff8d8',1);g.circle(u-1,v+1,i?2.6:4);g.fill();
                } else {
                    g.strokeColor=rgba(color,fade*1.6);g.lineWidth=3;g.circle(dx,dy,(p-.42)*38);g.stroke();
                }
            }
            continue;
        }
        const r=d.radius*(1-fade**3);
        g.strokeColor=rgba(color,fade*.88);g.lineWidth=3;g.ellipse(x,y,r,r*.54);g.stroke();
        if (type==='tesla') {
            for(const offset of [-33,0,33]) for (const w of [7,2])
                line(w===7?'#854bd2':'#fffeda',fade,w,x+offset,y+64,x+offset-11,y+33,x+offset+4,y+38,x+offset-5,y);
        } else for(let i=0;i<9;i++) {
            const a=TAU*i/9,dx=Math.cos(a),dy=Math.sin(a)*.54,u=x+dx*r,v=y+dy*r;
            if (type==='bull') {
                for (const w of [6,2]) line(w===6?'#63322a':color,fade,w,x+dx*10,y+dy*10,x+dx*r*.5-8,y+dy*r*.5+6,u,v);
            } else if(type==='trap') {
                line('#345127',fade,6,u,v,u+dx*5,v+16,u-dx*11,v+31);
                line(color,fade,2.8,u,v,u+dx*5,v+16,u-dx*11,v+31);line(color,fade,3,u,v+9,u-8,v+14);
            } else {
                const h=type==='frost'?22:13;
                g.fillColor=rgba(color,fade);g.moveTo(u-6,v);g.lineTo(u+dx*6,v+h);g.lineTo(u+5,v);g.lineTo(u,v-5);g.close();g.fill();
                line('#fff8d6',fade,2,u,v,u+dx*4,v+h*.7);
            }
        }
    }
}
