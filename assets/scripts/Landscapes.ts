import { PLOTS } from './Manor';
import { Graphics,Node } from 'cc';
import { district, LANDMARKS } from './FarmLife';
import type { Farm } from './Growth';
import { uiNode } from './UIKit';
import { hexColor,rgba } from './Utils';

// Shared by the field and the illustrated guide. Keep paths and hit areas in world space unchanged.
const INK='#492a26',wood='#975036',cream='#fff0b6',light='#ffd476',tile='#bc4b30';
export function paintLandmark(g:Graphics,i:number,x:number,y:number,s:number,t:number,night:number,snow:boolean,autumn=false) {
    const rect=(u:number,v:number,w:number,h:number,c:string)=>{
        g.fillColor=hexColor(c);g.rect(x+s*u,y+s*v,w*s,h*s);g.fill();
    };
    const oval=(u:number,v:number,w:number,h:number,c:string,a=1)=>{
        g.fillColor=rgba(c,a);g.ellipse(x+s*u,y+s*v,w*s,h*s);g.fill();
    };
    const poly=(c:string,...p:number[])=>{
        g.fillColor=hexColor(c);g.moveTo(x+s*p[0],y+s*p[1]);
        for(let j=2;j<p.length;j+=2)g.lineTo(x+s*p[j],y+s*p[j+1]);
        g.close();g.fill();
    };
    const beam=(u:number,v:number,w:number,h:number,c:string)=>{
        rect(u-2,v-2,w+4,h+4,INK);rect(u,v,w,h,c);rect(u,v+h-2,w,2,light);
    };
    const glow=(u:number,v:number)=>{
        for(let j=1;j<=3;j++)oval(u,v,8*j,8*j,'#ffb536',night*(.18+.04*Math.sin(t*4+j)));
    };
    oval(4,-37,i===1?61:44,7,'#3d221e',.23);
    if(i===0) {
        beam(-6,-34,12,49,wood);rect(-5,-34,4,47,'#dc8d4d');
        poly(INK,-4,-23,-29,0,-24,4,1,-12,24,9,27,4,4,-22);
        for(const [u,v,r] of [[-22,7,21],[19,8,23],[-1,24,25],[0,4,21]]) {
            oval(u,v,r+2,r+2,INK);oval(u,v,r,r,autumn?'#a44823':'#316439');
            oval(u-2,v+5,r-2,r-5,autumn?'#ed9130':'#70a738');
            oval(u-7,v+10,r*.49,6,snow?'#e3f8ff':autumn?'#ffbf46':'#b6d749');
        }
        for(const [u,v] of [[-28,4],[-11,19],[10,30],[24,5],[3,-4]]) {
            rect(u,v+3,2,5,INK);oval(u,v,6,6,INK);oval(u,v,4.5,4.5,'#ec4931');rect(u-2,v+1,2,2,cream);
        }
        for(let k=0;k<3;k++)oval(-13+k*11,-34,8,4,snow?'#ebfaff':'#84a343');
        return;
    }
    if(i===1) {
        oval(0,-9,65,31,INK);oval(0,-8,62,28,'#b28a58');oval(0,-7,55,23,'#27657c');
        oval(0,-10,51,19,snow?'#aaebec':'#43afb0');
        for(const [u,v,r] of [[-47,9,9],[-21,16,7],[44,9,9],[58,-12,7],[-38,-29,8],[28,-31,6]]) {
            oval(u,v,r+2,6,INK);oval(u,v+1,r,5,'#96775e');oval(u-1,v+3,r-2,3,snow?'#f1fbff':'#e8cfa2');
        }
        for (const [u,v] of [[-32,1],[31,-17],[18,5]]) {
            oval(u,v,10,4,'#377349');oval(u,v+2,9,3,'#92c84f');
            oval(u-2,v+6,4,3,'#f48b8d');oval(u+2,v+6,4,3,'#ffd0bd');
        }
        const u=16*Math.sin(t*1.3),v=-11+4*Math.cos(t*2);
        oval(u,v,9,4,cream);oval(u+3,v,4,4,'#ee7439');poly('#ed763a',u-7,v,u-14,v+4,u-14,v-4);
        rect(-43,-13,14,2,'#cdffff');rect(5,-22,13,2,'#ccffff');return;
    }
    if(i===2) {
        beam(-44,-34,88,46,'#ae402c');
        for(let k=-40;k<42;k+=8) rect(k,-33,3,42,'#d85e39');
        poly(INK,-54,6,-33,34,0,47,33,34,54,6);
        poly(tile,-47,8,-29,30,0,42,29,30,47,8);
        for(const k of [-1,1]) {
            poly(snow?'#e9f9ff':cream,0,45,32*k,32,52*k,7,46*k,6,29*k,27,0,39);
            rect(k*40-2,-33,4,41,cream);
        }
        beam(-8,17,16,12,night>.3?light:'#4c5053');rect(-1,17,2,12,wood);
        rect(-44,4,88,4,cream);beam(-20,-34,40,34,'#793b2a');
        for(const k of [-1,1]) {
            rect(k*19-2,-34,4,34,cream);poly(cream,18*k,-32,18*k,-27,-18*k,-1,-18*k,-6);
        }
        rect(-2,-34,4,34,cream);rect(-22,-2,44,4,cream);glow(0,22);return;
    }
    if(i===3) {
        poly(INK,-27,-38,-16,25,16,25,27,-38);poly('#d29c62',-23,-35,-13,25,13,25,23,-35);
        poly('#ffe0a3',-21,-34,-12,23,3,23,9,-34);
        poly(INK,-26,17,0,45,26,17);poly(snow?'#dcf4ff':tile,-19,20,0,40,19,20);
        beam(-7,-35,14,18,wood);beam(-23,-10,46,4,'#a25933');
        for (let j=0;j<4;j++) {
            const a=t*.72+.51+j*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a);
            const blade=(color:string,...p:number[])=>poly(color,...p.map((n,k)=>k%2 ? 13+sn*p[k-1]+cs*n : cs*n-sn*p[k+1]));
            blade(INK,0,-2,40,-2,40,10,14,6,14,2,0,2);
            blade(cream,16,0,38,0,38,7,16,4);blade(wood,0,-.8,39,-.8,39,.8,0,.8);
            blade('#ce7041',32,0,34,0,34,7,32,6);
        }
        oval(0,13,7,7,INK);oval(0,13,4,4,light);return;
    }
    beam(-6,-36,12,65,wood);beam(-12,-36,24,7,'#8e5633');beam(-32,25,64,5,'#c47334');
    for(const k of [-1,1]) {
        const u=k*24;
        rect(u-1,15,2,10,INK);beam(u-9,-8,18,23,'#cf5024');rect(u-6,-7,12,21,night>.2?'#fff9a1':'#ffb842');
        rect(u-11,12,22,4,INK);rect(u-10,-9,20,4,INK);rect(u-2,-18,4,9,'#dc592c');glow(u,4);
    }
    if(snow)rect(-33,30,66,4,'#effcff');
}
// The orchard plate already has a mill and a pond. Animate its mill yard and water instead of doubling their silhouettes.
function orchard(g:Graphics,i:number,t:number,snow:boolean,scale=1) {
    const oval=(x:number,y:number,w:number,h:number,c:string)=>{g.fillColor=hexColor(c);g.ellipse(x*scale,y*scale,w*scale,h*scale);g.fill();};
    const bar=(x:number,y:number,w:number,h:number,c:string)=>{g.fillColor=hexColor(c);g.rect(x*scale,y*scale,w*scale,h*scale);g.fill();};
    if (i===1) {
        if (snow) {
            g.strokeColor=rgba('#c2e9f7',.86);g.lineWidth=4*scale;g.ellipse(177*scale,-242*scale,43*scale,14*scale);g.stroke();
            oval(177,-242,42,13,'#538997');
        }
        for (const d of [-1,1]) {
            const a=t*.86+d*1.48, u=177+(snow?20:36)*Math.sin(a),v=-242+(snow?6:10)*Math.cos(a);
            const dir=Math.cos(a)>0?1:-1;
            oval(u,v,10,4,cream);oval(u+dir*4,v,5,4,'#ff7d32');oval(u-dir*3,v,2,3,'#ef5322');
            oval(u-11*dir,v+1.6*Math.sin(a*5),4,3,'#ff9b49');oval(u+dir*7,v+1,1.3,1.3,INK);
            bar(u-13,v+5,10,1,'#bdf4f3');
        }
        return;
    }
    const x=i===0?-536:-451,y=i===0?145:116;
    oval(x,y-1,33,5,'#865932');
    if (i===0) {
        for(let k=0;k<9;k++) {
            const u=x-21+(k%5)*10+(k>4?5:0),v=y+19+(k>4?8:0);
            oval(u,v,6,6,INK);oval(u,v,5,5,k%3?'#ee4a29':'#ffb437');oval(u-2,v+2,1.5,1.5,cream);
            oval(u+3,v+6,3,1.8,'#68a841');
        }
        bar(x-26,y,52,19,INK);bar(x-24,y+3,48,6,wood);bar(x-24,y+11,48,6,'#ce8040');
        for(const k of [-22,18]) {bar(x+k,y+1,5,17,light);bar(x+k+1,y+13,2,2,INK);}
        if (snow)bar(x-27,y+18,54,3,'#e9fbff');
    } else {
        for (let j=0;j<2;j++) {
            const u=x+j*24,v=y-j*2;
            oval(u,v+12,15,16,INK);oval(u,v+12,13,14,'#d8a35d');oval(u-2,v+12,10,13,'#f3d68b');
            bar(u-6,v+23,12,7,INK);bar(u-4,v+26,8,4,cream);bar(u-2,v+6,3,11,wood);
            for (let z=0;z<3;z++)oval(u+(z%2?2:-2),v+10+z*3,3,2,wood);
        }
        const a=t*1.4;
        for(let j=0;j<5;j++) {
            const p=(j*.2+t*.38)%1;
            g.fillColor=rgba('#fff6ca',(.5+.2*Math.cos(a))*Math.sin(p*Math.PI));
            g.ellipse((x+6+30*p+4*Math.cos(a+j))*scale,(y+32+p*38)*scale,(3+p*7)*scale,(2+p*6)*scale);g.fill();
        }
    }
}
const spots=[[-526,185,1.12],[151,180,.88],[263,188,1.07],[-365,190,1.15],[-250,168,.86],[55,168,.86]];
function feature(g:Graphics,i:number,region:number,scene:number,clock:number,night:number,snow:boolean,autumn:boolean,k=1) {
    const [x,y,scale]=spots[i];
    if (region===0 && (i===0 || i===3 || (i===1 && !scene))) orchard(g,i,clock,snow,k);
    else paintLandmark(g,Math.min(i,4),x*k,y*k,scale*k,clock,night,snow,autumn);
}
export function visitGarden(g:Graphics,score:number,region:number,scene:number) {
    g.clear();
    for (let i=0;i<spots.length;i++) if (score>=LANDMARKS[Math.min(i,4)].score)
        feature(g,i,region,scene,0,0,region===2,false,.35);
}
export class Landscapes {
    private art:Graphics[]=[];
    private lights:Graphics;
    private last='';
    private frame=-1;
    constructor(parent:Node) {
        spots.forEach((_,i)=>this.art.push(uiNode('Garden_'+i,parent,1280,720).addComponent(Graphics)));
    }
    installLights(parent:Node) {this.lights=uiNode('LanternGlow',parent,1280,720).addComponent(Graphics);}
    draw(f:Farm,clock:number,night:number,snow:boolean,autumn:boolean,scene:number,region:number,decor:number[]=[]) {
        // A player placement replaces only the nearby automatic landmark.
        const hidden=spots.map(([x,y])=>PLOTS.some(([u,v],j)=>Math.abs(x-u)<95 && Math.abs(y-v)<80 &&
            !!(decor[j*3] || decor[j*3+1] || decor[j*3+2])));
        const stage=district(f),frame=Math.floor(clock*12),key=[stage,snow,autumn,Math.round(night*8),scene,region,hidden.join('')].join(':');
        if (key===this.last && this.frame===frame)return;
        const light=this.lights;light.clear();
        if (night>.02 && stage>=5) for(const [x,y,s] of spots.slice(4)) for(const side of [-1,1]) {
            if (hidden[x<0?4:5]) continue;
            const u=x+24*s*side,v=y+4*s;
            for(let j=1;j<=4;j++) {
                light.fillColor=rgba('#ffad32',night*(.17+.03*Math.sin(clock*4+j)));
                light.ellipse(u,v,j*8,j*8);light.fill();
            }
            light.fillColor=rgba('#fff9a4',night);light.rect(u-5,v-8,10,16);light.fill();
        }
        this.art.forEach((g,i)=>{
            if (key===this.last && (i===0 || (i===2 && !night) || (i>=4 && !night)))return;
            g.node.active=!hidden[i] && stage>Math.min(i,4);
            if(!g.node.active)return;
            g.clear();feature(g,i,region,scene,clock,night,snow,autumn);
        });
        this.last=key;this.frame=frame;
    }
}
