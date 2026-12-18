import { Graphics, Sprite } from 'cc';
import { uiNode } from './UIKit';
import { hexColor } from './Utils';

// All four hen paintings share a 200-unit silhouette. Attach to the sprite so
// lunges, mirrors and turns move every equipped piece with the body.
export const METALS = [
    { face:'#c6976a', shade:'#895238', edge:'#ffdfaa', gem:'#70b076' },
    { face:'#93cbe0', shade:'#47678d', edge:'#f1fcff', gem:'#306dc6' },
    { face:'#ffbd43', shade:'#ba5a20', edge:'#fff5a6', gem:'#dc352d' },
] as const;

export class HenOutfit {
    private layers:Graphics[];
    private grades=[0,0,0,0];
    constructor(body:Sprite, private size:number) {
        // Paint boots behind the claw and the overlapping breastplate.
        this.layers=[];
        for (const slot of [3,2,1,0]) {
            const n=uiNode(['Headpiece','Talons','Cuirass','Boots'][slot],body.node);
            this.layers[slot]=n.addComponent(Graphics);n.active=false;
        }
    }
    // Arena: 1..3. Local workshop callers translate their 0-based grades here.
    wear(grades:number[]) {
        this.layers.forEach((g,slot)=>{
            const grade=grades[slot]||0;
            if(this.grades[slot]===grade)return;
            this.grades[slot]=grade;
            g.clear();g.node.active=!!METALS[grade-1];
            if(g.node.active)this.paint(g,slot,grade);
        });
    }
    private paint(g:Graphics,slot:number,grade:number){
        const m=METALS[grade-1],k=this.size/200,ink='#482619',leather='#783e26';
        const path=(fill:string,points:number[],line=3)=>{
            const trace=()=>{
                for(let i=0;i<points.length;i+=2){
                    const x=(points[i]-100)*k,y=(100-points[i+1])*k;
                    if(i)g.lineTo(x,y);else g.moveTo(x,y);
                }
                g.close();
            };
            trace();g.fillColor=hexColor(fill);g.fill();
            if(line){trace();g.strokeColor=hexColor(ink);g.lineWidth=line*k;g.stroke();}
        };
        const stud=(x:number,y:number,r=3)=>{
            g.fillColor=hexColor(ink);g.circle((x-100)*k,(100-y)*k,r*k);g.fill();
            g.fillColor=hexColor(m.edge);g.circle((x-100)*k,(100-y)*k,(r-1)*k);g.fill();
        };
        if(slot===0){
            path(m.shade,[108,34,101,15,117,21,130,4,144,20,161,11,157,34,125,38,116,54,107,51]);
            path(m.face,[106,20,119,26,130,10,143,25,157,16,154,32,110,35],1.5);
            path(m.edge,[109,31,156,27,158,33,110,38],2);
            path(m.gem,[124,26,131,17,138,25,132,34],2);
            stud(114,43);
        } else if(slot===2){
            path(leather,[82,78,96,67,109,79,145,85,150,102,131,129,95,130,79,104]);
            path(m.shade,[96,89,127,96,153,85,156,115,138,140,108,134,94,117]);
            path(m.face,[95,85,126,91,153,81,156,104,138,128,109,123,96,109]);
            path(m.edge,[96,85,126,91,153,81,152,89,126,99,96,92],1.5);
            path(m.gem,[123,109,133,99,142,108,134,120],2);
            stud(105,104);stud(148,98);
        } else if(slot===1){
            path(leather,[52,96,69,85,90,98,94,116,73,131,55,120]);
            path(m.face,[46,90,65,82,89,94,85,113,68,119,49,109]);
            path(m.edge,[49,92,65,86,84,95,82,99,65,92,50,98],0);
            for(let i=0;i<3;i++){
                const x=53+i*12,y=105+(i===1?5:0);
                path(m.edge,[x,y,x+9,y+4,x+10,y+15,x+3,y+25,x+3,y+13,x-2,y+9],2.5);
            }
            stud(66,99,4);
        } else {
            for(const [x,y] of [[108,151],[75,158]]){
                path(m.shade,[x-8,y,x+7,y-1,x+10,y+11,x+24,y+9,x+31,y+15,x+30,y+22,x-6,y+25]);
                path(m.face,[x-8,y+1,x+8,y,x+9,y+14,x+24,y+12,x+28,y+17,x-5,y+20],2);
                path(m.edge,[x-9,y,x+8,y-2,x+9,y+4,x-9,y+6],1.5);
                stud(x+2,y+11);
            }
        }
    }
}
