import { Graphics, Sprite, Tween, UIOpacity, Vec3, tween } from 'cc';
import { uiNode } from './UIKit';
import { uiChild, uiPart } from './PrefabUI';
import { hexColor } from './Utils';
import type { Breed } from './Growth';
import type { Mutation } from './Adventure';

// Three metal palettes are shared by the arena, roster and cockfight preview.
export const METALS = [
    { face:'#c6976a', shade:'#895238', edge:'#ffdfaa', gem:'#70b076' },
    { face:'#93cbe0', shade:'#47678d', edge:'#f1fcff', gem:'#306dc6' },
    { face:'#ffbd43', shade:'#ba5a20', edge:'#fff5a6', gem:'#dc352d' },
] as const;

export type OutfitSlot = 'crown' | 'talons' | 'cuirass' | 'boots';
export interface HenOutfitProfile {
    crown: { x:number; y:number; scale:number };
    talons: { x:number; y:number; scale:number };
    cuirass: { x:number; y:number; scale:number };
    boots: { x:number; y:number; scale:number };
}

const p = (x:number, y:number, scale:number):HenOutfitProfile['crown'] => ({x,y,scale});
// UIKit's four body paints keep the same silhouette, but their head/torso/feet
// centers differ by a few design pixels. Keeping the correction here prevents
// every panel from inventing its own equipment offsets.
const BREED_PROFILES:Record<Breed,HenOutfitProfile> = {
    common:  { crown:p(0, 2, 1),   talons:p(0, -2, 1), cuirass:p(0, -1, 1), boots:p(0, -1, 1) },
    gold:    { crown:p(1, 1, .98), talons:p(1, -2, .98), cuirass:p(0, -1, .98), boots:p(0, -1, .98) },
    rainbow: { crown:p(-1, 2, 1.02), talons:p(-1, -1, 1.02), cuirass:p(0, 0, 1.02), boots:p(-1, 0, 1.02) },
    diamond: { crown:p(0, 3, 1),   talons:p(0, -1, 1), cuirass:p(0, 1, 1), boots:p(0, 0, 1) },
};
const MUTATION_ADJUST:Partial<Record<Mutation,Partial<Record<OutfitSlot,Partial<{x:number;y:number;scale:number}>>>>> = {
    fortune:{crown:{y:1}, cuirass:{y:-1}},
    thunder:{crown:{x:1}, boots:{x:1}},
    frost:{crown:{y:1}, cuirass:{y:1}},
    fighter:{talons:{x:1}, boots:{y:-1}},
    phoenix:{crown:{y:1,scale:.98}, cuirass:{y:-1,scale:.98}},
    king:{crown:{y:2,scale:1.04}, cuirass:{y:1,scale:1.04}, boots:{scale:1.04}},
};

function cloneProfile(base:HenOutfitProfile):HenOutfitProfile {
    return {
        crown:{...base.crown}, talons:{...base.talons},
        cuirass:{...base.cuirass}, boots:{...base.boots},
    };
}
export function outfitProfile(breed:Breed='common', mutation?:Mutation):HenOutfitProfile {
    const result=cloneProfile(BREED_PROFILES[breed]||BREED_PROFILES.common);
    const adjust=MUTATION_ADJUST[mutation||''];
    if (adjust) for (const slot of Object.keys(adjust) as OutfitSlot[]) {
        const v=adjust[slot]; if (!v) continue;
        result[slot].x+=v.x||0; result[slot].y+=v.y||0;
        if (v.scale) result[slot].scale*=v.scale;
    }
    return result;
}
export function outfitChangedSlots(previous:number[], next:number[]):number[] {
    return [0,1,2,3].filter(i=>(previous[i]||0)!==(next[i]||0));
}

export class HenOutfit {
    private layers:Graphics[]=[];
    private shines:Graphics[]=[];
    private opacity:UIOpacity[]=[];
    private motions:Array<Tween<any>|undefined>=[];
    private grades=[0,0,0,0];
    private profile=outfitProfile();
    private mounted=false;
    constructor(private body:Sprite, private size:number, private authored=false) {
        // Boots sit behind talons and the overlapping breastplate.
        for (const slot of [3,2,1,0]) {
            const name = ['Headpiece','Talons','Cuirass','Boots'][slot];
            if (authored) {
                const part = uiChild(body.node, name);
                this.layers[slot] = uiPart(part, '', Graphics);
                this.opacity[slot] = uiPart(part, '', UIOpacity);
                this.shines[slot] = uiPart(part, 'EquipShine', Graphics);
                part.active = false;
                continue;
            }
            const n=uiNode(name,body.node);
            const g=n.getComponent(Graphics) || n.addComponent(Graphics);
            this.layers[slot]=g; this.opacity[slot]=n.getComponent(UIOpacity) || n.addComponent(UIOpacity); n.active=false;
            const shine=uiNode('EquipShine',n); this.shines[slot]=shine.getComponent(Graphics) || shine.addComponent(Graphics);
        }
    }
    // Arena: 1..3. Workshop callers translate their 0-based grades here.
    // The first render is intentionally silent; only a real equipment change
    // gets the 0.11s snap-in and one restrained highlight.
    wear(grades:number[], breed:Breed='common', mutation?:Mutation) {
        const next=[0,1,2,3].map(i=>grades[i]||0);
        const nextProfile=outfitProfile(breed,mutation);
        const changed=outfitChangedSlots(this.grades,next);
        const profileChanged=JSON.stringify(this.profile)!==JSON.stringify(nextProfile);
        if (!changed.length && !profileChanged) return;
        this.profile=nextProfile;
        const animate=this.mounted && (changed.length>0 || profileChanged);
        for (let slot=0;slot<4;slot++) {
            const was=this.grades[slot]>0, now=next[slot]>0;
            if (next[slot]!==this.grades[slot] || profileChanged) {
                this.grades[slot]=next[slot];
                if (now) this.render(slot,next[slot],animate);
                else if (was) this.remove(slot,animate);
            }
        }
        this.mounted=true;
    }
    private render(slot:number,grade:number,animate:boolean) {
        const g=this.layers[slot],n=g.node,profile=this.profile[['crown','talons','cuirass','boots'][slot] as OutfitSlot];
        g.clear(); n.active=true; this.paint(g,slot,grade);
        n.setPosition(profile.x,profile.y);n.setScale(profile.scale,profile.scale,1);this.opacity[slot].opacity=255;
        this.motions[slot]?.stop();
        if (!animate) return;
        n.setScale(profile.scale*.86,profile.scale*.86,1); n.setPosition(profile.x,profile.y+8); this.opacity[slot].opacity=0;
        const motion=tween(n).to(.11,{position:new Vec3(profile.x,profile.y,0),scale:new Vec3(profile.scale,profile.scale,1)},{easing:'backOut'});
        motion.start(); this.motions[slot]=motion;
        tween(this.opacity[slot]).to(.06,{opacity:255}).start();
        this.highlight(slot);
    }
    private remove(slot:number,animate:boolean) {
        const n=this.layers[slot].node;this.motions[slot]?.stop();
        if (!animate) { n.active=false; return; }
        const opacity=this.opacity[slot];
        const motion=tween(n).to(.09,{scale:new Vec3(.84,.84,1)},{easing:'quadIn'}).call(()=>{if(n.isValid)n.active=false;});
        motion.start();this.motions[slot]=motion;
        tween(opacity).to(.09,{opacity:0}).start();
    }
    private highlight(slot:number) {
        const g=this.shines[slot],k=this.size/200;g.clear();g.lineWidth=2.2*k;g.strokeColor=hexColor('#fff4b0');
        const x=(slot===0?132:slot===2?128:slot===1?70:92)-100;
        const y=100-(slot===0?27:slot===2?104:slot===1?104:151);
        if (slot===0) g.circle(x*k,y*k,24*k);
        else if (slot===2) { g.ellipse(x*k,y*k,30*k,22*k); }
        else { g.ellipse(x*k,y*k,18*k,9*k); }
        const op=this.authored ? uiPart(g.node, '', UIOpacity) : g.node.addComponent(UIOpacity);op.opacity=0;
        tween(op).to(.045,{opacity:190}).to(.13,{opacity:0}).call(()=>{if(!this.authored && op.isValid)op.destroy();}).start();
    }
    private paint(g:Graphics,slot:number,grade:number){
        const m=METALS[grade-1],k=this.size/200,ink='#482619',leather='#783e26';
        const path=(fill:string,points:number[],line=3)=>{
            const trace=()=>{for(let i=0;i<points.length;i+=2){const x=(points[i]-100)*k,y=(100-points[i+1])*k;if(i)g.lineTo(x,y);else g.moveTo(x,y);}g.close();};
            trace();g.fillColor=hexColor(fill);g.fill();if(line){trace();g.strokeColor=hexColor(ink);g.lineWidth=line*k;g.stroke();}
        };
        const stud=(x:number,y:number,r=3)=>{g.fillColor=hexColor(ink);g.circle((x-100)*k,(100-y)*k,r*k);g.fill();g.fillColor=hexColor(m.edge);g.circle((x-100)*k,(100-y)*k,(r-1)*k);g.fill();};
        if(slot===0){
            path(m.shade,[108,34,101,15,117,21,130,4,144,20,161,11,157,34,125,38,116,54,107,51]);
            path(m.face,[106,20,119,26,130,10,143,25,157,16,154,32,110,35],1.5);
            path(m.edge,[109,31,156,27,158,33,110,38],2);path(m.gem,[124,26,131,17,138,25,132,34],2);stud(114,43);
        } else if(slot===2){
            path(leather,[82,78,96,67,109,79,145,85,150,102,131,129,95,130,79,104]);
            path(m.shade,[96,89,127,96,153,85,156,115,138,140,108,134,94,117]);
            path(m.face,[95,85,126,91,153,81,156,104,138,128,109,123,96,109]);
            path(m.edge,[96,85,126,91,153,81,152,89,126,99,96,92],1.5);path(m.gem,[123,109,133,99,142,108,134,120],2);stud(105,104);stud(148,98);
        } else if(slot===1){
            path(leather,[52,96,69,85,90,98,94,116,73,131,55,120]);
            path(m.face,[46,90,65,82,89,94,85,113,68,119,49,109]);
            path(m.edge,[49,92,65,86,84,95,82,99,65,92,50,98],0);
            for(let i=0;i<3;i++){const x=53+i*12,y=105+(i===1?5:0);path(m.edge,[x,y,x+9,y+4,x+10,y+15,x+3,y+25,x+3,y+13,x-2,y+9],2.5);}stud(66,99,4);
        } else {
            // Slim leg cuff + rounded toe, instead of two blocky rectangles.
            for(const [x,y,dir] of [[108,151,1],[75,158,-1]] as [number,number,number][]) {
                path(leather,[x-5,y-2,x+4,y-3,x+5,y+7,x+14*dir,y+9,x+13*dir,y+17,x-7,y+16]);
                g.fillColor=hexColor(m.face);g.ellipse((x+5*dir-100)*k,(100-(y+13))*k,11*k,6*k);g.fill();
                g.strokeColor=hexColor(ink);g.lineWidth=2*k;g.ellipse((x+5*dir-100)*k,(100-(y+13))*k,11*k,6*k);g.stroke();
                g.strokeColor=hexColor(m.edge);g.lineWidth=1.4*k;g.moveTo((x-3-100)*k,(100-(y+3))*k);g.lineTo((x+2-100)*k,(100-(y+3))*k);g.stroke();stud(x+2*dir,y+8,2.4);
            }
        }
    }
}
