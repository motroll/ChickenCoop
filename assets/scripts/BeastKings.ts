import type { Enemy, Tower } from './Types';
import type { Sim } from './Sim';
import { BASE_HP, clawHit, protector, roadGap } from './Siege';
import { CONFIG } from './Config';
import { distSq } from './Utils';

export const POUNCE_TIME=.48, LAND_RADIUS=49, ROAR_RADIUS=132;
export function isKing(e:Enemy) {
    return e.role==='leader' || e.role==='roar' || e.role==='pack';
}
const KINGS=[
    {first:8,kind:'wolf',role:'leader',name:'狼王召援',tip:'冰冻止嚎，提灯驱散一狼'},
    {first:12,kind:'tiger',role:'roar',name:'虎王飞扑',tip:'破甲打断，点红圈护卫可移防'},
    {first:19,kind:'lion',role:'pack',name:'狮王震慑',tip:'铁牛护阵，点亮提灯破吼'},
] as const;
export function kingFor(w:number) {
    return KINGS.find(k=>w>=k.first && (w-k.first)%5===0);
}
export function kingHint(w:number) {
    const king=kingFor(w);
    return king?`${king.name} · ${king.tip}`:'';
}
export function withinMark(e:Enemy,p:{x:number;y:number}) {
    const r=e.role==='roar'?LAND_RADIUS:ROAR_RADIUS;
    return (e.targetX-p.x)**2+(e.targetY-p.y)**2<=r*r;
}
export function threatenedByTiger(s:Sim,t:Tower) {
    return s.enemies.find(e=>!e.dead && e.role==='roar' && e.windup && e.markedGuards?.[0]===t.id && withinMark(e,t));
}
export function wolfSpots(e:Enemy) {
    const dx=Math.cos(e.angle),dy=Math.sin(e.angle);
    return [-1,1].map(side=>({x:e.x-63*dx-side*38*dy,y:e.y-63*dy+side*38*dx}));
}
// Snapshot both the location and guard IDs. Moving or selling a target never transfers its mark.
function lock(s:Sim,e:Enemy) {
    const tiger=e.role==='roar';
    const guards=s.towers.filter(t=>distSq(t,e)<=(tiger?345:300)**2);
    let target:Tower|undefined, best=-Infinity;
    for (const t of guards) {
        const gap=Math.sqrt(distSq(t,e));
        // A guard standing on the launch spot pins the tiger. Otherwise it hunts exposed ranged guards.
        const score=tiger ? (gap<=LAND_RADIUS?500:0)+(BASE_HP[t.type]<120?170:0)+Math.min(120,roadGap(s.region.trails.all,t))
            -(protector(s.towers,t)?110:0)-gap*.55
            : Math.min(3,guards.filter(p=>distSq(t,p)<=ROAR_RADIUS**2).length)*100-gap*.3;
        if (score>best) {best=score;target=t;}
    }
    if (!target && (tiger || distSq(e,CONFIG.COOP_POS)>295**2)) return false;
    e.targetX=target?.x??e.x;e.targetY=target?.y??e.y;
    const center={x:e.targetX,y:e.targetY};
    e.markedGuards=guards.filter(t=>withinMark(e,t)).sort((a,b)=>distSq(a,center)-distSq(b,center))
        .slice(0,tiger?1:3).map(t=>t.id);
    e.angle=Math.atan2(e.targetY-e.y,e.targetX-e.x);
    delete e.claw;e.swiped=true;
    return true;
}
export function clearMark(e:Enemy) {
    delete e.markedGuards;e.targetX=CONFIG.COOP_POS.x;e.targetY=CONFIG.COOP_POS.y;
}
function pounce(s:Sim,e:Enemy) {
    const t=s.towers.find(t=>e.markedGuards![0]===t.id && withinMark(e,t));
    if (!t) s.addFloatText('飞扑落空！',e.x,e.y+50,'#a1ffcf',18);
    else {
        const braced=protector(s.towers,t);
        clawHit(s,t,48);
        if (!braced) t.dazed=Math.max(t.dazed||0,1.6);
        s.addFloatText(braced?'铁牛护住后排':'飞扑 · 震晕',t.x,t.y+54,braced?'#96efff':'#ffb663',16);
    }
    s.spawnParticles(e.x,e.y,'#ffae52',12);
}
function roar(s:Sim,e:Enemy) {
    let count=0;
    for (const t of s.towers) if (e.markedGuards!.includes(t.id) && withinMark(e,t)) {
        if (protector(s.towers,t)) {s.addFloatText('铁牛护阵',t.x,t.y+48,'#9ae6ff',15);continue;}
        t.dazed=Math.max(t.dazed||0,1.45);count++;
    }
    for (const a of s.enemies) if (a!==e && !a.dead && distSq(e,a)<=165**2) a.sprint=Math.max(a.sprint||0,1.5);
    s.spawnParticles(e.targetX,e.targetY,'#ffd364',14);
    s.addFloatText(count?`狮吼 · 震慑 ${count} 座`:'狮吼 · 群兽加速',e.targetX,e.targetY+54,'#ffc364',17);
}
export function kingAction(s:Sim,e:Enemy,dt:number,duration:number) {
    const wolf=e.role==='leader',tiger=e.role==='roar';
    if (!e.prepared) {
        // Keep the first wolf lesson intact. Later kings sound the warning before entering the kill zone.
        if (e.claw || (wolf && s.wave===8 ? distSq(e,CONFIG.COOP_POS)>295**2 : e.x< -543 || e.x>315)) return false;
        if (!wolf && !lock(s,e)) return false;
        e.prepared=true;e.windup=duration;
    }
    if (!e.windup) return false;
    // An older save may be halfway through the original roar, with no target yet.
    if (!wolf && !e.markedGuards && !lock(s,e)) {e.windup=0;return false;}
    if ((tiger && e.fractured) || (wolf && e.frozen) || (e.role==='pack' && s.book.lamp>0)) {
        s.reports.current.interrupts++;e.windup=0;clearMark(e);
        s.addFloatText(tiger?'破甲截扑':wolf?'冰封止嚎':'提灯破吼',e.x,e.y+48,'#a3f6ff',17);
        return true;
    }
    e.windup=Math.max(0,e.windup-dt);
    if (tiger && e.windup<POUNCE_TIME) {
        const fraction=1-e.windup/Math.min(POUNCE_TIME,e.windup+dt);
        e.x+=(e.targetX-e.x)*fraction;e.y+=(e.targetY-e.y)*fraction;
    }
    if (!e.windup) {
        s.lunges.set(e,s.sceneTime);
        if (wolf) s.summonPack(e);
        else if (tiger) pounce(s,e);
        else roar(s,e);
        clearMark(e);
    }
    return true;
}
