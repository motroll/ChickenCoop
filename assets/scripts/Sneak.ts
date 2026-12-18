// Wire format v3: one direction per 50 ms, all geometry in integer design pixels.
// Keep in sync with village/sneak.go. A run can end only once.
export const TICK=50, LIMIT=300, GATE=-478, HEN=455;
export const END={escape:'成功撤离', alarm:'触发警报', timeout:'潜入超时', quit:'中途撤退'};
export type Outcome=keyof typeof END;
const vectors=[[11,0],[10,4],[8,8],[4,10],[0,11],[-4,10],[-8,8],[-10,4],[-11,0],[-10,-4],[-8,-8],[-4,-10],[0,-11],[4,-10],[8,-8],[10,-4],[0,0]];
function swing(t:number,half:number){return half-Math.abs(t%(half*2)-half)*2;}
const inside=(x:number,y:number,r:number)=>x*x+y*y<=r*r;
export class Sneak {
    x=GATE; y=0; tick=0; alert=0; carrying=false; exposed=false;
    trail=''; end?:Outcome;
    private phase:number;
    constructor(id:string,revision:number,readonly guarded:boolean,readonly plan=0,readonly assisted=false){
        this.phase=(id.charCodeAt(id.length-1)*13+revision%96)%96;
    }
    get lampSide(){return this.plan&1?-1:1;}
    get guardX(){return this.plan>>1===1?-282:-240;}
    get dogX(){return this.plan>>1===2?277:235;}
    get patrol(){
        const t=this.tick+this.phase,hard=this.guarded;
        return {ally:swing(t+13,40)*3, guard:swing(t,48)*3, dog:swing(t+21,36)*4, beam:swing(t+8,56)*4,
            radius:hard?98:84, nose:hard?88:74, spread:hard?138:106};
    }
    toward(x:number,y:number){
        const dx=x-this.x,dy=y-this.y;
        const dir=inside(dx,dy,6)?16:(Math.round(Math.atan2(dy,dx)*8/Math.PI)+16)%16;
        this.step(dir);
    }
    step(dir:number){
        if(this.end)return;
        const [dx,dy]=vectors[dir];this.tick++;this.trail+=String.fromCharCode(97+dir);
        this.x=Math.max(-520,Math.min(520,this.x+dx));this.y=Math.max(-208,Math.min(208,this.y+dy));
        const p=this.patrol,depth=226-this.lampSide*this.y;
        this.exposed=(this.assisted && inside(this.x-108,this.y-p.ally,56))
            || inside(this.x-this.guardX,this.y-p.guard,p.radius)||inside(this.x-this.dogX,this.y-p.dog,p.nose)
            || Math.abs(this.x*452-p.beam*depth)<=p.spread*depth;
        this.alert=Math.max(0,Math.min(100,this.alert+(this.exposed?(this.guarded?9:7):-3)));
        if(inside(this.x-HEN,this.y,48))this.carrying=true;
        if(this.alert>=100)this.end='alarm';
        else if(this.carrying&&inside(this.x-GATE,this.y,54))this.end='escape';
        else if(this.tick>=LIMIT)this.end='timeout';
    }
}
// Computer visitors have no recorded inputs. Reconstruct one legal example only when requested.
export function exampleTrail(id:string,revision:number,guarded:boolean,watch:number,assisted=false) {
    const lanes=[175,-175,205,-205,100,-100,0];
    for(const span of [300,350,370])for(const out of lanes)for(const back of lanes){
        const r=new Sneak(id,revision,guarded,watch,assisted);
        for(const [x,y] of [[-span,out],[span,out],[HEN,0],[span,back],[-span,back],[GATE,0]]){
            while(!r.end && Math.hypot(r.x-x,r.y-y)>6)r.toward(x,y);
            if(r.end)break;
        }
        if(r.end==='escape')return r.trail;
    }
}
// Compare the identical inputs, not a reroll. Prefer a one-piece counter if one exists.
export function counterPlan(id:string,revision:number,trap:boolean,trail:string,watch:number,assisted=false){
    const changes=(plan:number)=>Number((plan&1)!==(watch&1))+Number((plan>>1)!==(watch>>1));
    return [0,1,2,3,4,5].filter(p=>p!==watch).sort((a,b)=>changes(a)-changes(b))
        .find(p=>alarmsBeforeExit(id,revision,trap,trail,p,assisted));
}
function alarmsBeforeExit(id:string,revision:number,trap:boolean,trail:string,plan:number,assisted:boolean){
    const r=new Sneak(id,revision,trap,plan,assisted);
    for(const c of trail){r.step(c.charCodeAt(0)-97);if(r.end)break;}
    return r.end==='alarm';
}
export function replay(id:string,revision:number,guarded:boolean,trail:string,plan=0,assisted=false):Outcome|undefined {
    if(trail==='!')return 'quit';
    if(!/^[a-q]{1,300}$/.test(trail))return;
    const r=new Sneak(id,revision,guarded,plan,assisted);
    for(const c of trail){if(r.end)return;r.step(c.charCodeAt(0)-97);}
    return r.end;
}
