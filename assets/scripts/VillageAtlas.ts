import { practiceLayout, validLayout, watchPlan } from './Manor';
import type { Sim } from './Sim';
import { blocked, Neighbor } from './Village';
import type { Standing, VillageClient } from './VillageClient';

export interface Plot {
    x:number; y:number; yard:Neighbor; level:number; preview?:Standing['preview'];
}
// Grow outwards in square rings. Farm numbers (not ranks or the local page) fix each address.
export function address(slot:number) {
    let x=0,y=0,left=slot;
    for(let span=1;left>0;span++) {
        const sign=span%2?1:-1,dx=Math.min(left,span);
        x+=sign*dx;left-=dx;
        const dy=Math.min(left,span);y-=sign*dy;left-=dy;
    }
    return {x:x*300,y:y*240};
}
export function plots(s:Sim,c:VillageClient):Plot[] {
    const rows=new Map((c.online?.ranking || []).map(r=>[r.id,r]));
    const all=[c.mine,...c.atlas.filter(y=>y.id!==c.mine.id)];
    const used=new Set<number>();
    const slots=all.map(y=>{
        const n=c.online?Number(y.id)-1001:y.id==='home'?0:Number(y.id.slice(3))+1;
        if(!Number.isInteger(n)||n<0||n>999||used.has(n))return -1;
        used.add(n);return n;
    });
    return all.map((yard,i)=>{
        let slot=slots[i];if(slot<0){slot=0;while(used.has(slot))slot++;used.add(slot);}
        const row=rows.get(yard.id);
        let level=row?.level || 1, preview:Standing['preview']|undefined=row?.preview;
        if(!i) {
            level=s.farm.level;
            preview=c.postcard();
            if(!c.online)yard={...yard,watch:watchPlan(s.manor.decor)};
        } else if(!c.online) {
            level=slot*4+1;
            const layout=practiceLayout(s,slot);
            preview={chapter:[0,0,2,5][slot]||0,skin:slot,decor:layout.decor,birds:yard.hens,guards:[[slot,100,50,3],[0,-306,45,2]]};
        }
        if(preview?.decor&&!validLayout(preview.decor))preview={...preview,decor:undefined};
        return {...address(slot),yard,level,preview};
    });
}
export function mapState(c:VillageClient,y:Neighbor) {
    const me=c.mine;
    if(y.id===me.id)return '我家';
    if(y.hens<=1 || y.losses>=2)return '保护中';
    if(me.tracks?.includes(y.id))return '可反击';
    if(me.visited.includes(y.id))return '已去过';
    return y.trap?'已设防':'未设防';
}
export function nextPlot(rows:Plot[],id:string,test:(p:Plot)=>boolean) {
    const start=rows.findIndex(p=>p.yard.id===id);
    for(let j=1;j<=rows.length;j++) {
        const p=rows[(start+j)%rows.length];if(test(p))return p;
    }
}
export function opportunity(c:VillageClient,p:Plot) {
    return !blocked(c.mine,'steal',p.yard);
}
