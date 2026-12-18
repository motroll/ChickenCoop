import { clamp } from './Utils';
import type { Enemy } from './Types';
import { isKing } from './BeastKings';
import { elite } from './Workshop';

export interface CoinBurst {
    x:number; y:number; age:number; count:number; seed:number;
}
export const POCKET={x:-597,y:312};
export const tossTime=(i:number)=>.25+.035*(i%4);
export const flightTime=(i:number)=>tossTime(i)+.37+.012*i;
// A receipt survives sprite culling. Same-frame drops of the same size share a clock.
interface Receipt { count:number; amount:number; paid:number; drops:number; age:number; }
const landingTimes = [4,10,22].map(count=>Array.from({length:count},(_,i)=>flightTime(i)).sort((a,b)=>a-b));
const landings = (count:number)=>landingTimes[count===4?0:count===10?1:2];
// Only a presentation ledger. The simulation has already paid the entire reward.
export class CoinRain {
    bursts:CoinBurst[]=[];
    labels:{x:number;y:number;amount:number;age:number}[]=[];
    shown=-1;
    pulse=0;
    jackpot=0;
    banner=0;
    private previous=-1;
    private fresh=0;
    private fraction=0;
    private fast=false;
    private receipts:Receipt[]=[];
    private chain=0;
    private drops=0;
    private big=false;
    private celebrated=false;
    private directPrize=false;
    caption='';
    private quiet=0;
    private seed=0;
    drop(e:Enemy,amount:number) {
        if (amount<=0) return;
        const count=e.kind.endsWith('_boss') || isKing(e) || amount>=1000 ? 22 : elite(e) || e.role==='treasure' || amount>=100 ? 10 : 4;
        this.scatter(e.x,e.y,amount,count);
    }
    chest(amount:number) {
        this.scatter(-100,76,amount,22);
    }
    private scatter(px:number,py:number,amount:number,count:number) {
        const x=clamp(px,-599,332),y=clamp(py,-164,162);
        const batch=this.receipts.find(r=>r.age===0 && r.count===count);
        if (batch) { batch.amount+=amount; batch.drops++; }
        else this.receipts.push({count,amount,paid:0,drops:1,age:0});
        this.fresh+=amount;
        // Preserve the big shower when multiple units die in the same simulation step.
        let room=66-this.bursts.reduce((n,b)=>n+b.count,0);
        while (room<count && count>4) {
            const i=this.bursts.findIndex(b=>b.count<count);
            if (i<0) break;
            const [old]=this.bursts.splice(i,1);room+=old.count;
        }
        if (room>=count) this.bursts.push({x,y,count,age:0,seed:++this.seed});
        const nearby=this.labels.find(l=>l.age<.28 && Math.abs(l.x-x)<95 && Math.abs(l.y-y)<60);
        if (nearby) nearby.amount+=amount;
        else {
            if (this.labels.length>=8) {
                let smallest=0;
                this.labels.forEach((l,i)=>{if (l.amount<this.labels[smallest].amount) smallest=i;});
                if (this.labels[smallest].amount>amount) return;
                this.labels.splice(smallest,1);
            }
            this.labels.push({x,y,amount,age:0});
        }
    }
    // Called once per displayed frame, never at simulation speed. Return sound tier.
    advance(dt:number,balance:number) {
        this.pulse=Math.max(0,this.pulse-dt);this.banner=Math.max(0,this.banner-dt);
        this.quiet+=dt;
        if (this.quiet>1.65) {
            this.chain=this.drops=0;
            this.big=this.celebrated=false;
        }
        const other=this.previous<0?0:balance-this.previous-this.fresh;
        this.previous=balance;this.fresh=0;
        // Purchases must immediately reconcile the visible wallet, even mid-flight.
        if (other<0) {
            this.receipts.length=0;
            this.shown=balance;this.fraction=0;this.fast=false;
        }
        for(let i=this.labels.length-1;i>=0;i--) if ((this.labels[i].age+=dt)>=.94) this.labels.splice(i,1);
        for (let i=this.bursts.length-1;i>=0;i--) {
            const b=this.bursts[i];
            if ((b.age+=dt)>=landings(b.count)[b.count-1]) this.bursts.splice(i,1);
        }
        let pending=0,receipt=0,tone=0;
        for (let i=this.receipts.length-1;i>=0;i--) {
            const r=this.receipts[i],times=landings(r.count);
            r.age+=dt;
            let n=0;
            while (n<r.count && r.age>=times[n]) n++;
            const paid=Math.ceil(r.amount*n/r.count);
            if (paid>r.paid) {
                if (!r.paid) this.drops+=r.drops;
                if (r.count===22) this.big=true;
                tone=Math.max(tone,r.count===22?3:r.count===10?2:1);
                receipt+=paid-r.paid;r.paid=paid;
            }
            pending+=r.amount-paid;
            if (n===r.count) this.receipts.splice(i,1);
        }
        const target=Math.max(0,balance-pending);
        if (this.shown<0) this.shown=Math.max(0,target-receipt);
        if (receipt) {
            this.chain+=receipt;this.quiet=0;
            // Keep counting through the last coin, even after passing 1,000 mid-flight.
            const jackpot=this.chain>=1000;
            if (jackpot && !this.celebrated) { this.celebrated=true;tone=4; }
            if ((this.drops>=3 || this.big || this.chain>=100) && (!this.directPrize || !this.banner || jackpot)) {
                this.directPrize=false;
                this.caption=jackpot?'金币大爆':this.drops>=3?`连收 ×${this.drops}`:'金币入袋';
                this.jackpot=this.chain;
                this.banner=1.22;
            }
        }
        if (other>=1000) {
            this.caption='金币大爆';this.directPrize=true;
            this.jackpot=other;this.banner=1.22;tone=4;
        }
        if ((receipt || other>0) && this.pulse<.10) this.pulse=.25;
        const gap=target-this.shown;
        if (gap>0) {
            if (gap>100) this.fast=true;
            this.fraction+=this.fast ? Math.max(dt*240,gap*(1-Math.exp(-9*dt))) : dt*60;
            const step=Math.min(gap,Math.floor(this.fraction));
            this.shown+=step;this.fraction-=step;
        }
        if (this.shown>=target) {
            this.shown=target;this.fraction=0;this.fast=false;
        }
        return tone;
    }
}
