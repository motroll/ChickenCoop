import type { Sim } from './Sim';
import { MUTATION_KEYS, revealMutation } from './Adventure';
import { GEAR, GRADES } from './Workshop';
import { rankOf } from './HarvestPass';

// The local watermark and all delivered items are written in the same farm save.
// It never travels to the server and conveys no ownership in online play.
export interface FarmCredit { token:string; paid:number; gear:number[]; birds:number[]; }
export interface FarmLedger {
    version:number; gold:number; produced:number; paid:number; gear:number[]; birds:number[];
    forge:number; hatch:number; pity:number; day:number; daily:number; season:number; points:number; prizes:number;
}
const count=(n:number)=>Number.isSafeInteger(n) && n>=0 && n<=1000000000;
const total=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
export function validLedger(l:FarmLedger,tier?:number){
    return l.version===1 && [l.gold,l.produced,l.paid,l.forge,l.hatch,l.pity,l.day,l.daily,l.season,l.points,l.prizes].every(count)
        && l.points<=1580 && rankOf(l.points)===tier && l.daily<=31 && l.pity<12 && l.gold<=999999 && l.paid%45===0
        && l.gold+l.paid+60*l.forge+90*l.hatch===120+l.produced
        && Array.isArray(l.gear) && l.gear.length===54 && l.gear.every((n,i)=>count(n) && (!n || GEAR[i]?.grade>=4))
        && total(l.gear)===l.forge+l.prizes && Array.isArray(l.birds) && l.birds.length===MUTATION_KEYS.length
        && l.birds.every(count) && total(l.birds)===l.hatch;
}
export function deliver(s:Sim,l:FarmLedger):string {
    const a=s.album;
    if(!a.credit || a.credit.token!==a.token)
        a.credit={token:a.token,paid:0,gear:l.gear.map(()=>0),birds:l.birds.map(()=>0)};
    const c=a.credit, messages:string[]=[];
    if(l.paid>c.paid){s.gold+=l.paid-c.paid;c.paid=l.paid;}
    l.gear.forEach((n,i)=>{
        const delta=n-c.gear[i];
        if(delta<=0)return;
        s.bag[i+1]+=delta;c.gear[i]=n;
        messages.push(`${GRADES[GEAR[i].grade]}${GEAR[i].name} ×${delta}`);
    });
    let waiting=0;
    l.birds.forEach((n,i)=>{
        while(c.birds[i]<n && s.freeBeds>0){
            const bird=s.addChicken('adult');if(!bird)break;
            revealMutation(s,bird,MUTATION_KEYS[i]);c.birds[i]++;
        }
        waiting+=Math.max(0,n-c.birds[i]);
    });
    if(waiting)messages.push(`${waiting} 只待接回，腾出空位后同步`);
    return messages.length>3?'多件装备已入袋 · '+messages.pop():messages.join(' · ');
}
