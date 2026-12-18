import { Graphics, Node } from 'cc';
import { uiNode } from './UIKit';
import { hexColor, rgba } from './Utils';
import type { WeatherKey } from './Weather';

// World-space accents follow the real clock. Never consume the simulation's random stream.
const BOUGHS = [[-607,134],[-508,164],[-465,198],[292,158],[351,108],[-577,-135],[-502,-214],[27,-227],[320,-164]];
const POND = [[100,-245],[202,-253],[245,-221],[132,-227],[269,-246],[165,-261],[211,-228]];
const FLIGHTS = [[-467,110],[-245,-148],[130,144]];
export class FarmAir {
    private g: Graphics;
    private next = 0;
    constructor(root: Node) {
        this.g=uiNode('FarmAir',root,1280,720).addComponent(Graphics);
    }
    draw(t:number, weather:WeatherKey, region:number, night:number, season=1) {
        if (t<this.next) return;
        this.next=t+1/30;
        const g=this.g, rain=weather==='rain', snow=weather==='snow';
        const shade=1-night*.78;
        const breeze=(rain?1.7:1)*(.72+.28*Math.sin(t*.97));
        g.clear();
        if (!region && !snow && season!==3) {
            // Anchors belong to the orchard plates. The snowy pond is frozen.
            BOUGHS.forEach(([x,y],i)=>{
                const tilt=4*breeze*Math.sin(t*2.2+i*.9);
                const u=x+tilt+3,v=y-16+Math.sin(t*1.5+i)*2;
                g.strokeColor=rgba('#423b25',.72*shade);g.lineWidth=1.8;
                g.moveTo(x,y);g.lineTo(u,v);g.stroke();
                for (let j=0;j<3;j++) {
                    const a=u-j*tilt*.26,b=v+j*5,dx=(j%2?-10:10)+tilt;
                    g.fillColor=rgba(season===2?(j===1?'#b24721':'#ea932c'):j===1?'#506831':'#809641',(rain ? .48 : .83)*shade);
                    g.moveTo(a,b);g.lineTo(a+dx*.4,b+2);g.lineTo(a+dx,b-4);g.lineTo(a+dx*.45,b-5);g.close();g.fill();
                    g.strokeColor=rgba('#e7d880',.46*shade);g.lineWidth=1;g.moveTo(a,b);g.lineTo(a+dx*.67,b-2);g.stroke();
                }
            });
            POND.forEach(([x,y],i)=>{
                if (!rain && i>2) return;
                const p=(t*(rain?1.13:.46)+i*.37)%1;
                const r=3+p*(rain?12:23);
                g.strokeColor=rgba('#e3ffff',.68*shade*Math.sin(Math.PI*p));g.lineWidth=1.4;
                g.ellipse(x,y,r,r*.24);g.stroke();
                if (p>.35) {g.ellipse(x,y,r*.55,r*.13);g.stroke();}
            });
        }
        // Brick stack behind the left roof slope, with a broken trail of steam.
        g.fillColor=hexColor('#573629');g.rect(-148,84,14,24);g.rect(-150,104,18,6);g.fill();
        g.fillColor=hexColor('#c47a4e');g.rect(-146,89,9,14);g.rect(-148,106,14,2);g.fill();
        for (let i=0;i<6;i++) {
            const p=(t*.33+i/6)%1, r=3+p*9;
            g.fillColor=rgba('#fff3d9',(snow ? .52 : .38)*(1-p));
            g.ellipse(-141-p*(24*breeze+7*Math.sin(t*2-p*5)),111+p*58,r,r*.78);g.fill();
        }
        if (snow) return;
        if (season===3) {
            for (let i=0;i<14;i++) {
                const a=Math.max(0,Math.sin(t*1.7+3.4*i))**8;
                if (a<.04) continue;
                const x=-590+(i*247)%929,y=(i%2?173:-181)+29*Math.cos(i*4);
                g.fillColor=rgba('#e9ffff',a*.85*shade);
                g.ellipse(x,y,4*a,1);g.ellipse(x,y,1,5*a);g.fill();
            }
            return;
        }
        if (season!==1) for (let i=0;i<19;i++) {
            const f=(t*(.095+(i%4)*.013)+i*.371)%1;
            const x=-628+(i*317)%908+f*80*breeze+14*Math.sin(i+f*21), y=217-f*492;
            const a=shade*Math.sin(f*Math.PI)*.9;
            g.fillColor=rgba(season===0?(i%2?'#ffe8e4':'#ffb0b6'):(i%2?'#ffba39':'#e96322'),a);
            const u=4*Math.sin(t*3+i);
            g.moveTo(x-4,y-u);g.lineTo(x+1,y+3);g.lineTo(x+4,y+u);g.lineTo(x-1,y-3);g.close();g.fill();
        }
        if (rain || region===4 || season===2) return;
        if (night<1) FLIGHTS.forEach(([x,y],i)=>{
            const a=x+34*Math.sin(t*1.13+2*i),b=y+10*Math.sin(t*2+i)+3*Math.sin(t*5+i);
            const wing=1.3+4.8*Math.abs(Math.sin(13*t+i));
            for (const k of [-1,1]) {
                g.fillColor=rgba('#643b29',1-night);g.ellipse(a+k*wing*.65,b+2,wing*.72,4.2);g.fill();
                g.fillColor=rgba(i===1?'#ffe290':'#fff5cb',1-night);g.ellipse(a+k*wing*.65,b+2,wing*.57,3.2);g.ellipse(a+k*wing*.51,b-2,wing*.44,2.1);g.fill();
            }
        });
        if (night>0) for (let i=0;i<16;i++) {
            const x=-574+(i*167)%896+14*Math.sin(t*.9+i), y=(i%2?-197:164)+28*Math.cos(i*3+t*.66);
            const alpha=night*(.53+.44*Math.sin(t*2.4+i*3.7));
            g.fillColor=rgba('#fff456',alpha*.22);g.circle(x,y,5);g.fill();
            g.fillColor=rgba('#fffbae',alpha);g.circle(x,y,1.8);g.fill();
        }
    }
}
