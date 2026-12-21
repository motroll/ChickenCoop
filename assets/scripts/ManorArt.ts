import { Graphics, Node } from 'cc';
import { design, FESTIVAL_DECOR, PLOTS, style } from './Manor';
import { uiNode } from './UIKit';
import { rgba, TAU } from './Utils';

// Roof, trim, foliage, young leaves, blossom, plaster, stone.
const swatches=[
    ['#bc4429','#ffb13f','#397744','#a2c943','#fff8dc','#ffdf97','#ab8569'],
    ['#345682','#81d8e9','#286157','#76ba99','#cc9afe','#f9dbaf','#7d879d'],
    ['#15596a','#ffd570','#12575d','#57a99b','#e6fcff','#d7e9e8','#7496aa'],
    ['#b84457','#ffaaa0','#aa445b','#ff94a1','#fff3df','#ffe2ba','#bd867e'],
    ['#8e3b1a','#ffd357','#ac4d19','#eda122','#ffcb32','#ffdf86','#b37942'],
];
export function paintPart(g:Graphics,id:number,x:number,y:number,s:number,t=0,night=0,snow=false,alpha=1) {
    const k=design(id),theme=style(id),[roof,trim,green,leaf,flower,wall,stone]=swatches[theme];
    const ink='#40241e',wood='#945031',cream='#fff4c5',cap=snow || theme===2?'#ebfbff':trim;
    const color=(c:string,a=1)=>rgba(c,a*alpha);
    const rect=(u:number,v:number,w:number,h:number,c:string)=>{g.fillColor=color(c);g.rect(x+s*u,y+s*v,w*s,h*s);g.fill();};
    const beam=(u:number,v:number,w:number,h:number,c:string)=>{rect(u-2,v-2,w+4,h+4,ink);rect(u,v,w,h,c);rect(u,v+h-2,w,2,cap);};
    const oval=(u:number,v:number,w:number,h:number,c:string,a=1)=>{g.fillColor=color(c,a);g.ellipse(x+s*u,y+s*v,w*s,h*s);g.fill();};
    const poly=(c:string,...p:number[])=>{g.fillColor=color(c);g.moveTo(x+s*p[0],y+s*p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(x+s*p[i],y+s*p[i+1]);g.close();g.fill();};
    const bloom=(u:number,v:number,r:number)=>{
        for(let j=0;j<5;j++)oval(u+Math.sin(j*TAU/5)*r*.66,v+Math.cos(j*TAU/5)*r*.66,r*.54,r*.5,flower);
        oval(u,v,r*.45,r*.45,'#eb7f21');
    };
    const glow=(u:number,v:number)=>{if(night>0)for(let j=1;j<=3;j++)oval(u,v,j*8,j*8,'#ffd459',night*(.18+.04*Math.sin(t*4+j)));};
    if (k<4) {
        oval(3,-4,58,18,ink,.23);oval(0,0,57,18,ink);oval(0,1,55,16,k===1 || k===2?stone:green);
        if(k===0) {
            for(let j=0;j<11;j++) {const u=-44+j*9,v=6*Math.sin(j*2.5);oval(u,v,10,7,leaf);bloom(u,v+3,4+j%3);}
        } else if(k===1) {
            for(let j=0;j<9;j++){const u=(j%5)*20-40+(j>4?10:0),v=j<5?-4:7;oval(u,v,9,5,ink);oval(u,v+1,8,4,j%2?wall:trim);}
        } else if(k===2) {
            oval(0,1,49,13,'#234d68');oval(0,0,47,11,snow?'#cdecf7':'#50bbc4');
            for(const u of [-30,24]) {oval(u,4,11,5,green);bloom(u+2,8,6);}
            const u=12*Math.sin(t*1.5);oval(u,-3,6,3,cream);oval(u+2,-3,3,2,roof);poly(roof,u-5,-3,u-10,1,u-10,-6);
        } else {
            oval(0,0,50,13,wood);
            for(let j=0;j<7;j++){const u=j*13-39,v=j%2?6:-3;oval(u,v,7,7,ink);oval(u,v,6,6,trim);oval(u-3,v+7,5,3,leaf);oval(u+3,v+6,5,3,green);}
        }
        return;
    }
    oval(3,-33, k===9?45:31,6,ink,.26);
    if(k===4 || k===7) {
        if(k===4){
            beam(-34,-32,68,43,wall);for(let j=-30;j<=30;j+=10)rect(j,-32,3,41,stone);
            beam(-15,-32,30,30,roof);for(const d of [-1,1])poly(cream,d*13,-30,d*13,-26,-d*13,-3,-d*13,-7);
            rect(-1,-32,2,30,ink);beam(19,10,8,23,stone);
        } else {
            for(const d of [-1,1])beam(d*25-3,-21,6,38,wood);
            rect(-1,-15,2,31,ink);beam(-8,-12,16,13,trim);
            oval(0,-25,33,10,ink);rect(-33,-24,66,14,ink);rect(-30,-25,60,14,stone);
            for(let i=-2;i<=2;i++)rect(i*12-3,-29,2,14,ink);
            oval(0,-12,35,10,ink);oval(0,-11,32,8,wall);oval(0,-10,26,5,'#366572');
        }
        poly(ink,-44,6,-29,29,0,43,29,29,44,6);poly(roof,-38,9,-27,26,0,39,27,26,38,9);
        for(const d of [-1,1])poly(cap,0,40,d*27,27,d*39,10,d*34,10,d*24,24,0,35);
        rect(-38,7,76,4,trim);beam(-6,15,12,10,night>.35?'#ffe987':wood);glow(0,20);
    } else if(k===5) {
        poly(ink,-28,-35,-15,24,15,24,28,-35);poly(wall,-24,-32,-12,23,12,23,24,-32);
        poly(ink,-24,19,0,44,24,19);poly(roof,-18,21,0,39,18,21);beam(-6,-32,12,17,wood);beam(-21,-10,42,4,roof);
        for(let j=0;j<4;j++) {
            const a=t*.93+.54+j*TAU/4,cs=Math.cos(a),sn=Math.sin(a);
            const blade=(c:string,...p:number[])=>poly(c,...p.map((n,i)=>i%2?10+sn*p[i-1]+cs*n:cs*n-sn*p[i+1]));
            blade(ink,0,-2,38,-2,38,10,12,5,12,2,0,2);blade(cream,14,0,36,0,36,7,14,4);blade(roof,28,0,31,0,31,6,28,5);
        }
        oval(0,10,7,7,ink);oval(0,10,4,4,trim);
    } else if(k===6) {
        beam(-5,-33,10,46,wood);poly(ink,0,-22,-29,4,-26,7,0,-10,25,7,27,3);
        for(const [u,v,r] of [[-19,6,20],[17,9,21],[0,24,22],[2,2,17]]) {
            oval(u,v,r+2,r+2,ink);oval(u,v,r,r,green);oval(u-1,v+5,r-2,r-6,leaf);oval(u-6,v+10,10,4,snow?'#eefaff':flower,.76);
        }
        for(const [u,v] of [[-24,6],[-7,19],[9,30],[23,7],[1,-4]]) {oval(u,v,5,5,ink);oval(u,v,4,4,theme===0?'#ff4921':trim);oval(u-1,v+1,1.5,1.5,cream);}
    } else if(k===8) {
        beam(-4,-32,8,59,wood);beam(-27,22,54,5,wood);beam(-10,-32,20,6,stone);
        for(const u of [-20,20]) {rect(u-1,13,2,9,ink);beam(u-8,-6,16,22,roof);rect(u-5,-4,10,17,night>.25?'#fff7a5':trim);rect(u-1,-15,3,8,roof);glow(u,5);}
    } else if(k===9) {
        for(const v of [-25,-8])beam(-45,v,90,7,wood);
        for(const u of [-36,0,36]){beam(u-5,-33,10,39,wall);rect(u-4,-18,8,4,roof);oval(u,-5,2,2,ink);}
        for(const u of [-25,23])bloom(u,-17,7);
    } else if(k===10) {
        beam(-3,-33,6,52,wood);beam(-33,0,66,5,wood);
        poly(ink,-15,9,15,9,23,-19,-23,-19);poly(roof,-12,7,12,7,19,-16,-19,-16);
        oval(0,14,17,16,ink);oval(0,14,15,14,wall);for(const u of [-6,6])oval(u,13,2,3,ink);
        poly('#e36a1e',-3,9,3,9,0,5);beam(-12,23,24,12,trim);beam(-23,20,46,4,trim);bloom(11,27,6);
    } else {
        beam(-4,-33,8,60,wood);beam(-30,-4,60,25,roof);beam(-23,-22,46,12,wall);
        for(const d of [-1,1])bloom(d*19,9,6);poly(trim,-7,9,0,2,8,9,4,15,0,12,-4,15);
    }
}

// Share layer offsets and sizes with remote visits so a miniature matches the saved layout.
export function paintDecorLayer(g:Graphics,decor:number[],l:number,clock:number,night=0,snow=false,scale=1,dx=0,dy=0) {
    PLOTS.forEach(([x,y],i)=>{
        const id=decor[i*3+l];if(!id)return;
        const beside=l===2 && design(id)!==9 && !!decor[i*3+1];
        const offset=l===0?-21:l===1?2:design(id)===9?-12:-7;
        paintPart(g,id,dx+(x+(beside?31:0))*scale,dy+(y+offset)*scale,(l===0?.84:l===1?.78:.55)*scale,clock,night,snow);
    });
}
// When every ornament slot is occupied, keep the festival keepsake visible in the same art language without replacing a player piece.
export function paintFestivalMemorial(g:Graphics,clock:number,night=0,snow=false,scale=1,dx=0,dy=0) {
    paintPart(g,FESTIVAL_DECOR,dx+350*scale,dy-120*scale,.55*scale,clock,night,snow);
}
export class ManorArt {
    private layers:Graphics[]=[];
    private lights:Graphics;
    private hasDecor=false;
    private lightKey='';
    installLights(parent:Node) {
        this.lights=uiNode('ManorLights',parent).addComponent(Graphics);
    }
    private cache=['','',''];
    constructor(parent:Node) {
        for(const key of ['Ground','Buildings','Ornaments']) this.layers.push(uiNode('Manor'+key,parent).addComponent(Graphics));
    }
    draw(decor:number[],clock:number,night:number,snow:boolean,memorial=false) {
        if(!decor.some(Boolean) && !memorial) {
            if(this.hasDecor) {
                for(const g of this.layers)g.clear();
                this.cache=['','',''];this.lights.node.active=false;this.hasDecor=false;
            }
            return;
        }
        this.hasDecor=true;
        const frame=Math.floor(clock*12);
        for(let l=0;l<3;l++) {
            const g=this.layers[l];let key=''+Number(snow),animated=false;
            for(let i=l;i<decor.length;i+=3) {
                const id=decor[i];key+=':'+id;
                if(l===2 && decor[i-1])key+='b';
                if(id && (design(id)===5 || design(id)===2 || night>0 && [4,7,8].includes(design(id))))animated=true;
            }
            if(animated) key+='@'+frame;
            if(this.cache[l]===key)continue;
            this.cache[l]=key;g.clear();
            paintDecorLayer(g,decor,l,clock,night,snow);
            if(l===2 && memorial)paintFestivalMemorial(g,clock,night,snow);
        }
        // Windows and lanterns shine through the night tint, underneath guards and paths.
        const g=this.lights;
        g.node.active=night>0;
        if(!night)return;
        const key=frame+':'+Math.round(night*60)+':'+decor.join(',');
        if(this.lightKey===key)return;
        this.lightKey=key;g.clear();
        const glow=(x:number,y:number)=>{
            for(const r of [21,14,8,4]) {
                g.fillColor=rgba(r===4?'#fffbd4':'#ffc34b',night*(r===4?.95:.14+.03*Math.sin(clock*4+x)));
                g.circle(x,y,r);g.fill();
            }
        };
        PLOTS.forEach(([x,y],i)=>{
            const building=decor[3*i+1],item=decor[3*i+2];
            if(design(building)===4 || design(building)===7)glow(x,y+18);
            if(design(item)===8) for(const dx of [-11,11])glow(x+(building?31:0)+dx,y-4);
        });
    }
}
