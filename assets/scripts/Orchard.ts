import type { Training } from './Estate';
import type { Chicken, Egg } from './Types';
import type { Sim } from './Sim';
import { nickname } from './FarmLife';
import { farmAccess, UNLOCK } from './Rookie';
import { BREED_KEYS } from './Growth';
import { CONFIG } from './Config';
import { clamp, distSq } from './Utils';

export const TRAITS = ['胆小','护雏','贪吃'];
export const LINES = [
    { key:'reed', name:'芦花鸡', effect:'自身产蛋快 15%' },
    { key:'ink', name:'乌骨鸡', effect:'提灯延长 1 秒' },
    { key:'pearl', name:'珍珠鸡', effect:'晨奖多 3G' },
];
export function flockBook() {
    return { countered:false, answered:false, leader:0, ordered:false, cared:false, training:null as Training|null, seen:0, misses:[0,0,0], lamp:-1, hurt:false, shield:true, grain:0 };
}
export type FlockBook = ReturnType<typeof flockBook>;
export function validBook(b:FlockBook, birds:Chicken[], eggs:Egg[]) {
    const index=(n:number,max=2)=>Number.isInteger(n) && n>=0 && n<=max;
    return b && index(b.seen,7) && Array.isArray(b.misses) && b.misses.length===3 && b.misses.every(n=>index(n,4))
        && (b.lamp===-1 || (Number.isFinite(b.lamp) && b.lamp>=0 && b.lamp<=6))
        && Number.isFinite(b.grain) && b.grain>=0 && b.grain<=6 && typeof b.countered==='boolean' && typeof b.answered==='boolean' && typeof b.hurt==='boolean' && typeof b.shield==='boolean'
        && birds.every(c=>index(c.trait) && (c.line===undefined || index(c.line)))
        && eggs.every(e=>e.cross===undefined || (e.incubating && index(e.cross) && typeof e.rare==='boolean'));
}
export function plumage(c:Chicken,low=false) {
    if (c.edition!==undefined) return (c.type==='adult'?'rare_':'rare_chick_')+'festival_'+c.edition+(low?'_low':'');
    if (c.line===undefined && c.mutation) return (c.type==='adult'?'rare_':'rare_chick_')+c.mutation+(low?'_low':'');
    return (c.type==='adult'?'hen_':'chick_')+(LINES[c.line]?.key || c.breed)+(low?'_low':'');
}
export function crossOf(a?:Chicken,b?:Chicken) {
    if (!a || !b || a.breed===b.breed) return -1;
    // Opposite pairs share a variety. The four base breeds retain their market value.
    return (BREED_KEYS.indexOf(a.breed)^BREED_KEYS.indexOf(b.breed))-1;
}
export function chance(s:Sim,line:number) { return s.book.misses[line]===4 ? 100 : 20; }
export function pairProblem(s:Sim,a?:Chicken,b?:Chicken) {
    if (farmAccess(s)<UNLOCK.village) return `农场 Lv.${UNLOCK.village} 开放血统繁育`;
    if (s.waveState!=='prepare' || s.awaitingReward) return '白天整备时可配对';
    if (!a || !b || !s.chickens.includes(a) || !s.chickens.includes(b) || a.type!=='adult' || b.type!=='adult' || crossOf(a,b)<0)
        return '需两种不同的成年鸡，先孵蛋再饲养，首次出壳必为特殊品种';
    if (!s.freeBeds) return s.noBedHint;
    if (s.eggs.filter(e=>e.incubating).length>=s.currentIncubator.capacity) return '孵化器已满';
    if (!s.eggs.some(e=>!e.incubating)) return '需要一枚未入孵的鸡蛋';
    return '';
}
export function pair(s:Sim,a:Chicken,b:Chicken) {
    if (pairProblem(s,a,b)) return false;
    const egg=s.eggs.find(e=>!e.incubating)!;
    const line=crossOf(a,b);
    egg.cross=line; egg.rare=Math.random()*100<chance(s,line);
    s.book.misses[line]=egg.rare ? 0 : s.book.misses[line]+1;
    const parent=Math.random()<.5?a:b;
    egg.parentTalent=parent.talent;egg.breed=parent.breed;
    egg.incubating=true;egg.incTimer=0;egg.incTotalTime=s.currentIncubator.hatchDuration;
    s.rookie.done|=1;
    return true;
}
export function hasLine(s:Sim,line:number) { return s.chickens.some(c=>c.type==='adult' && c.line===line); }
export function lampDuration(s:Sim) { return 4+(hasLine(s,1)?1:0)+(s.season===3?1:0); }
export function lightLamp(s:Sim) {
    if (s.book.lamp!==-1 || s.regrouping || s.awaitingReward || (s.waveState!=='spawning' && s.waveState!=='fighting')) return false;
    s.book.lamp=lampDuration(s);
    s.addFloatText('提灯巡夜 · 敌群减速 35%',-100,179,'#ffda78',18);return true;
}
export function dawn(s:Sim) {
    const b=s.book, saved=!b.hurt && b.lamp===-1;
    const pay=2+(saved?6:0)+(hasLine(s,2)?3:0);
    b.lamp=-1;b.answered=false;b.hurt=false;b.shield=true;
    return {pay,saved};
}

// Refresh intentions at 5 Hz. Walking and animation still run on every physics step.
export type Intent='flee'|'guard'|'eat'|'follow'|'shelter';
export const DOOR={x:CONFIG.COOP_POS.x,y:-6};
export function indoors(c:Chicken) {
    return c.type==='chick' && !!c.shelter && distSq(c,DOOR)<6*6;
}
export function caretaker(c:Chicken,hens:Chicken[]) {
    return hens.find(h=>h.id===c.motherId) || hens[c.id%hens.length];
}
export function instincts(s:Sim,intents:Map<number,Intent>) {
    const yard=s.yardBounds;
    const chicks=s.chickens.filter(c=>c.type==='chick');
    const hens=s.chickens.filter(c=>c.type==='adult');
    const flock=new Map<number,number>();
    const alarm=chicks.length && s.enemies.some(e=>!e.dead && !e.dig && distSq(e,DOOR)<170*170);
    for (const c of s.chickens) {
        let x:number,y:number,mode:Intent;
        if (c.type==='chick') {
            const danger=alarm || s.enemies.some(e=>!e.dead && !e.dig && distSq(c,e)<105*105);
            const wasSheltered=!!c.shelter;
            const startle=danger && !c.shelter && c.trait===0 && distSq(c,DOOR)>16*16;
            if (danger) {
                c.shelter=1.1;
                if (!wasSheltered && c.trait===0) s.traitCue(c, `${nickname(c)} · 胆小报信`, '#f0b429');
            }
            if (c.shelter && !startle) {
                c.targetX=DOOR.x;c.targetY=DOOR.y;c.peckTimer=0;
                intents.set(c.id,'shelter');continue;
            }
            if (!danger && hens.length && !(c.trait===2 && s.book.grain>0 && c.raising)) {
                const mom=caretaker(c,hens),slot=flock.get(mom.id)||0;
                flock.set(mom.id,slot+1);
                const row=Math.floor(slot/2),side=slot%2 ? 1 : -1;
                const tx=mom.x+(mom.facingLeft?1:-1)*(27+row*20),ty=mom.y+side*(12+row*5);
                // A large brood fans out into rows instead of stacking at the fence.
                const width=yard.maxX-yard.minX,columns=Math.max(1,Math.floor(width/30));
                const flank=tx<yard.minX || tx>yard.maxX ? 2*mom.x-tx : tx;
                c.targetX=row<4 ? flank : yard.minX+((slot%columns)+.5)*width/columns;
                c.targetY=row<4 ? clamp(ty,yard.minY,yard.maxY) : Math.min(yard.maxY,yard.minY+10+Math.floor(slot/columns)*16);
                if (distSq(c,{x:c.targetX,y:c.targetY})>12*12) c.peckTimer=0;
                intents.set(c.id,'follow');continue;
            }
        }
        if (c.trait===2 && s.book.grain>0 && (c.type==='adult' || c.raising)) {
            x=-101;y=-66;mode='eat';
        } else if (c.trait===0 || (c.trait===1 && c.type==='adult' && chicks.length)) {
            let threat=null,d=155*155;
            for (const e of s.enemies) {
                if (e.dead || e.dig) continue;
                const dd=distSq(c,e);
                if (dd<d) {d=dd;threat=e;}
            }
            if (!threat) continue;
            if (c.trait===0) {
                x=c.x+(c.x>=threat.x?95:-95);y=c.y+(c.y>=threat.y?47:-47);mode='flee';
            } else {
                const chick=chicks.reduce((n,k)=>distSq(k,threat)<distSq(n,threat)?k:n);
                if (distSq(chick,threat)>170*170) continue;
                const t=Math.min(.65,26/Math.max(1,Math.sqrt(distSq(chick,threat))));
                x=chick.x+(threat.x-chick.x)*t;y=chick.y+(threat.y-chick.y)*t;mode='guard';
            }
        } else continue;
        c.targetX=clamp(x,yard.minX,yard.maxX);c.targetY=clamp(y,yard.minY,yard.maxY);
        c.peckTimer=0;intents.set(c.id,mode);
    }
}
