import type { Tower, TowerType } from './Types';
import { Graphics } from 'cc';
import { rgba, distSq } from './Utils';

// The same enamel is used on the field and on the corresponding shop card.
const enamel: Record<TowerType, string> = {
    trap:'#8dcc52', popcorn:'#ffba3c', slingshot:'#65bafb', tesla:'#bd92ff',
    laser:'#ffde71', frost:'#7ceade', bull:'#f58940', fox:'#ff6752',
};

export function pedestal(g:Graphics, type:TowerType, x:number, y:number, r:number, snow=0) {
    const disc=(dx:number,dy:number,w:number,h:number,color:string,alpha=1)=>{
        g.fillColor=rgba(color,alpha);g.ellipse(x+dx,y+dy,w,h);g.fill();
    };
    disc(4,-5,r+3,10,'#382126',.12);
    disc(0,-2,r,10,'#46291f');
    disc(0,-2,r-2,8,'#a76238');
    disc(0,1,r,9,'#46291f');
    disc(0,1,r-2,7,enamel[type]);
    // A wider enamel rim stays legible below the feet, including on the shop shelf.
    disc(0,-3,r-3,6,enamel[type]);
    disc(0,1,r-6,4,'#65412b');
    if (snow>0) {
        disc(-r+7,4,7,2.6,'#effaff',snow);
        disc(r-6,3,5,2,'#effaff',snow);
    }
}

// Tower coordinates are fixed between placement/removal. Rebuild distances only when the formation changes.
export class GuardLayout {
    private slots: Array<{tower:Tower; x:number; y:number; cap:number}>=[];
    public revision=0;
    refresh(towers:Tower[]) {
        if (this.slots.length===towers.length && this.slots.every(({tower,x,y},i)=>
            tower===towers[i] && x===tower.x && y===tower.y)) return;
        this.slots=towers.map(tower=>{
            let gap=Infinity;
            for (const t of towers) if (t!==tower) gap=Math.min(gap,distSq(tower,t));
            const cap=gap<44*44 ? 68 : gap<56*56 ? 72 : gap<66*66 ? 78 : gap<78*78 ? 84 : 88;
            return {tower,x:tower.x,y:tower.y,cap};
        });
        this.revision++;
    }
    size(i:number) {
        const {cap,tower}=this.slots[i];
        return Math.min(cap, tower.level>=5 ? 88 : tower.level>=3 ? 86 : 84);
    }
    pick(towers:Tower[], x:number, y:number):number|null {
        this.refresh(towers);
        let best=Infinity, id:number|null=null;
        for (let i=0;i<this.slots.length;i++) {
            const t=towers[i], size=this.size(i), dx=x-t.x, dy=y-t.y;
            const center=dy-(size*.4-10);
            // Use physical distance for overlap ties, so a larger neighbor cannot steal the tap.
            const face=(dx/(size*.46))**2+(center/(size*.51))**2<=1;
            const foot=(dx/(size*.39))**2+((dy+9)/13)**2<=1;
            const d=Math.min(face?dx*dx+center*center:Infinity,foot?dx*dx+(dy+9)**2:Infinity);
            if (d<best) {best=d;id=t.id;}
        }
        return id;
    }
}
