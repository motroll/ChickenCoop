import { covered } from './WildPacks';
import type { Enemy, Tower, TowerType } from './Types';
import { CONFIG } from './Config';
import type { Sim } from './Sim';
import { distSq } from './Utils';

// Wear is absolute damage. Upgrades add structural strength without wiping damage.
export const BASE_HP:Record<TowerType,number> = {
    bull:260, trap:180, popcorn:120, frost:120, tesla:105, slingshot:85, fox:90, laser:80,
};
export function guardHP(t: Tower): number { return BASE_HP[t.type] + 40 * (t.level - 1); }
export function coverRange(t?:Tower) { return t?.alternate ? (t.level===5 ? 165 : 145) : 115; }
export function protector(towers:Tower[], point:Point, moving?:Tower) {
    let best:Tower|undefined, gap=Infinity;
    for (const t of towers) {
        if (t===moving || t.type!=='bull' || t.dazed) continue;
        const d=distSq(t,point);
        if (d<=coverRange(t)**2 && d<gap) { best=t;gap=d; }
    }
    return best;
}
// Roads bend between waypoints. Lane drift and rounded corners make this a risk estimate.
export function roadGap(routes:Point[][],p:Point) {
    let best=Infinity;
    for(const route of routes) for(let i=1;i<route.length;i++) {
        const a=route[i-1],dx=route[i].x-a.x,dy=route[i].y-a.y;
        const k=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1)));
        best=Math.min(best,Math.hypot(p.x-a.x-k*dx,p.y-a.y-k*dy));
    }
    return best;
}
export function clawHit(s:Sim,t:Tower,damage:number) {
    const bull=t.type!=='bull' && protector(s.towers,t);
    if (bull) {
        const share=Math.min(guardHP(bull)-(bull.wear||0),Math.round(damage*(bull.alternate ? .85 : .60)));
        s.hitGuard(bull,share);
        damage-=share;
        s.addFloatText('挡爪',bull.x,bull.y+76,'#99edff',14);
    } else if (BASE_HP[t.type]<120) t.dazed=Math.max(t.dazed||0,.65);
    if (damage>0) s.hitGuard(t,damage);
}
export function repairPrice(t: Tower): number {
    return Math.ceil(t.totalInvested * .32 * (t.wear || 0) / guardHP(t));
}
export function salvage(t: Tower): number {
    return Math.max(0, Math.round(t.totalInvested * .7) - repairPrice(t));
}

export const RAID_RADIUS = 82;
export const RAID_TARGETS = 5;

export function hasRaid(wave: number): boolean {
    const phase = wave % 5;
    return wave === 6 || (wave >= 8 && (phase === 0 || phase === 2 || phase === 3));
}
// From the third chapter, a second burrower hits the formation during the last rush.
export function doubleRaid(wave:number) {
    return wave>=13 && (wave%5===3 || wave%5===0);
}
export function raidDamage(wave: number): number { return Math.min(110,36+2*wave); }

type Point = { x:number; y:number };
function nearby(a: Point,b: Point) { return distSq(a,b) <= RAID_RADIUS ** 2; }

// A neighbor can be the center too. Show the largest local group, not a guaranteed hit list.
export function placementGroup(towers: Tower[], point: Point, moving?: Tower) {
    const spots: Point[] = towers.filter(t => t !== moving);
    spots.push(point);
    let group: Point[] = [];
    for (const center of spots) {
        if (!nearby(point,center)) continue;
        const cluster = spots.filter(t => nearby(t,center));
        if (cluster.length > group.length) group = cluster;
    }
    return { group, hits: Math.min(group.length,RAID_TARGETS) };
}

// Pick the densest group just once at entry. A later placement cannot inherit a sold target's mark.
export function startRaid(s: Sim, e: Enemy, duration: number): void {
    if (!s.towers.length) return;
    // The scout marked a location, not a guard. Vacating it can waste the ambush.
    const plan=s.field.plan;
    if (plan==='cluster' || plan==='rear') {
        const point=s.field;
        const targets=s.towers.filter(t=>nearby(t,point)).sort((a,b)=>distSq(a,point)-distSq(b,point));
        if (!targets.length) {
            s.addFloatText('伏击落空！',point.x,point.y+40,'#acffcc',17);
            return;
        }
        e.markedGuards=targets.slice(0,RAID_TARGETS).map(t=>t.id);
        e.targetX=point.x;e.targetY=point.y;e.windup=e.dig=duration;
        return;
    }
    let count = 0, center = s.towers[0];
    for (const t of s.towers) {
        let size = 0;
        for (const other of s.towers) if (nearby(t, other)) size++;
        if (size > count || (size === count && distSq(t,e) < distSq(center,e))) {
            center = t; count = size;
        }
    }
    e.markedGuards = s.towers.filter(t => nearby(t,center))
        .sort((a,b) => distSq(a,center) - distSq(b,center)).slice(0,RAID_TARGETS).map(t => t.id);
    e.targetX = center.x; e.targetY = center.y;
    e.windup = e.dig = duration;
}

export function surface(s: Sim, e: Enemy): void {
    delete e.markedGuards;
    e.dig = e.windup = 0;
    e.targetX = CONFIG.COOP_POS.x; e.targetY = CONFIG.COOP_POS.y;
    // Resume from the nearest section of road, even after an interrupted tunnel.
    e.pathSide = e.x < e.targetX ? 'left' : 'right';
    const path = s.region.routes[e.pathSide === 'left' ? 0 : 1];
    e.pathIndex = 0;
    for (let i=1; i<path.length; i++) if (distSq(e,path[i]) < distSq(e,path[e.pathIndex])) e.pathIndex = i;
}

export function tunnel(s: Sim, e: Enemy, dt: number): void {
    const step = Math.min(1,dt/e.windup);
    e.angle = Math.atan2(e.targetY-e.y,e.targetX-e.x);
    e.x += (e.targetX-e.x)*step; e.y += (e.targetY-e.y)*step;
    e.dig = e.windup = Math.max(0,e.windup-dt);
    if (e.windup) return;
    const base = raidDamage(s.wave);
    const damage = covered(s,e) ? Math.round(base*1.25) : base;
    for (const id of e.markedGuards) {
        const t = s.towers.find(t => t.id === id);
        if (t) {
            if (!nearby(t,{x:e.targetX,y:e.targetY})) continue;
            if (s.field.plan==='rear') clawHit(s,t,damage);
            else s.hitGuard(t, damage);
            if (doubleRaid(s.wave)) t.dazed=Math.max(t.dazed||0,1.6);
        }
    }
    // Late raids punish a five-tower cluster with a readable coop shock. The damage is
    // positional: spreading the formation removes it, so this is a decision rather than a global HP tax.
    const dense = e.markedGuards.length >= 4;
    if (s.wave >= 20 && dense) {
        const shock = Math.min(96, Math.round(base * (covered(s,e) ? .8 : .7)));
        s.siegeShock(shock);
    }
    s.spawnParticles(e.x,e.y,'#da8d40',12);
    surface(s,e);
}

// Each beast can swipe once, not once per frame or per tower. Control breaks the tell.
export function swipe(s: Sim, e: Enemy, dt: number, controlled: boolean): boolean {
    if (e.swiped || (e.kind !== 'wolf' && e.kind !== 'tiger' && e.kind !== 'lion')) return false;
    if (e.claw) {
        const target = s.towers.find(t => t.id === e.claw.id);
        if (!controlled && target && distSq(e,target) <= 85*85) {
            e.angle = Math.atan2(target.y-e.y,target.x-e.x);
            e.claw.left -= dt;
            if (e.claw.left > 0) return true;
            s.lunges.set(e,s.sceneTime);
            clawHit(s,target, e.kind === 'wolf' ? 22 : e.kind === 'tiger' ? 44 : 54);
        }
        delete e.claw; e.swiped = true;
        return false;
    }
    if (controlled || e.windup || s.wave < 6 || distSq(e,CONFIG.COOP_POS) <= 45*45) return false;
    let nearest: Tower | undefined, best = e.kind === 'wolf' ? 52*52 : 68*68;
    for (const t of s.towers) {
        const d = distSq(e,t);
        if (d < best) { best = d; nearest = t; }
    }
    if (!nearest) return false;
    e.claw = {id:nearest.id,left:.3};
    return true;
}
