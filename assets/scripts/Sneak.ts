// Wire format v2: one direction per 50 ms, all geometry in integer design pixels.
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
    constructor(id:string,revision:number,readonly guarded:boolean,readonly plan=0){
        this.phase=(id.charCodeAt(id.length-1)*13+revision%96)%96;
    }
    get lampSide(){return this.plan&1?-1:1;}
    get guardX(){return this.plan>>1===1?-282:-240;}
    get dogX(){return this.plan>>1===2?277:235;}
    get patrol(){
        const t=this.tick+this.phase,hard=this.guarded;
        return {guard:swing(t,48)*3, dog:swing(t+21,36)*4, beam:swing(t+8,56)*4,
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
        this.exposed=inside(this.x-this.guardX,this.y-p.guard,p.radius)||inside(this.x-this.dogX,this.y-p.dog,p.nose)
            || Math.abs(this.x*452-p.beam*depth)<=p.spread*depth;
        this.alert=Math.max(0,Math.min(100,this.alert+(this.exposed?(this.guarded?9:7):-3)));
        if(inside(this.x-HEN,this.y,48))this.carrying=true;
        if(this.alert>=100)this.end='alarm';
        else if(this.carrying&&inside(this.x-GATE,this.y,54))this.end='escape';
        else if(this.tick>=LIMIT)this.end='timeout';
    }
}
export function replay(id:string,revision:number,guarded:boolean,trail:string,plan=0):Outcome|undefined {
    if(trail==='!')return 'quit';
    if(!/^[a-q]{1,300}$/.test(trail))return;
    const r=new Sneak(id,revision,guarded,plan);
    for(const c of trail){if(r.end)return;r.step(c.charCodeAt(0)-97);}
    return r.end;
}
