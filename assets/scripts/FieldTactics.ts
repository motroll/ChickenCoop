import type { Sim } from './Sim';
import type { Tower } from './Types';
import type { WeatherKey } from './Weather';
import { distSq } from './Utils';
import { clawHit, protector, RAID_RADIUS, roadGap } from './Siege';

export const RESCUE_TIME=8, STRIKE_TIME=4;
export const HAZE_TIME=2.5, HAZE_RANGE=230;
export const FRONT = {
    sunny:  {name:'烈日火雨',range:86, damage:90, stun:1.5, color:'#ff7738'},
    cloudy: {name:'卷云风暴',range:118,damage:48, stun:2.4, color:'#efb7ff'},
    rain:   {name:'落雷',    range:96, damage:72, stun:2.1, color:'#ffdc52'},
    snow:   {name:'寒潮',    range:104,damage:36, stun:3.5, color:'#78dfff'},
};
type Plan=''|'left'|'right'|'cluster'|'rear';
type Point={x:number;y:number};
export function fieldOrders() {
    return {rescue:0, haze:0, resolved:false, plan:'' as Plan, x:0,y:0,
        front:null as null | (Point & {key:WeatherKey;left:number;moved:boolean})};
}
type Orders=ReturnType<typeof fieldOrders>;
const scoutNight=(w:number)=>w>=6 && w<=30 && (w===6 || (w>=12 && w%5===2) || w%5===3);
export const stormNight=(w:number,hunt=false)=>w>=21 && (w<=30 || hunt) && (w%5===3 || w%5===0);
export function validOrders(o:Orders,w:number,preparing:boolean,hunt=false) {
    if (!o || typeof o.resolved!=='boolean' || !Number.isFinite(o.rescue) || o.rescue<0 || o.rescue>RESCUE_TIME
        || (o.rescue && (w!==1 || preparing || o.resolved)) || !['','left','right','cluster','rear'].includes(o.plan)
        || (o.plan && !scoutNight(w)) || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return false;
    if (!Number.isFinite(o.haze) || o.haze<0 || o.haze>HAZE_TIME
        || (o.haze && (preparing || !stormNight(w,hunt) || o.front))) return false;
    const a=o.front;
    return a===null || (!!a && stormNight(w,hunt) && !preparing && Number.isFinite(a.left) && a.left>0 && a.left<=STRIKE_TIME
        && Number.isFinite(a.x) && Number.isFinite(a.y) && typeof a.moved==='boolean'
        && typeof a.key==='string' && Object.prototype.hasOwnProperty.call(FRONT,a.key));
}
export function rescueChick(s:Sim) {
    if (s.wave!==1 || !s.field.rescue || s.regrouping || s.awaitingReward || s.waveState==='over') return false;
    s.field.rescue=0;s.field.resolved=true;s.gold+=10;
    s.addFloatText('送小鸡回家  +10G',-100,130,'#ffec86',20);
    return true;
}
export function earlyBounty(s:Sim,elite:boolean) {
    if (s.field.resolved || (s.waveState!=='fighting' && s.waveState!=='spawning')) return 0;
    if (s.wave===2 && s.combo===3 || s.wave===3 && elite) {
        s.field.resolved=true;
        const reward=s.wave===2 ? 8 : 12;
        s.addFloatText(`${s.wave===2?'首次三连击':'截住精英'} · 赏金含奖励 ${reward}G`,-100,130,'#ffec86',20);
        return reward;
    }
    return 0;
}
function densest(towers:Tower[],radius:number) {
    let best:Tower|undefined, size=0;
    for (const center of towers) {
        const n=towers.filter(t=>distSq(center,t)<=radius*radius).length;
        if (n>size || (n===size && best && center.level>best.level)) { best=center;size=n; }
    }
    return {best,size};
}
// Read actual firing arcs at dawn. Don't retarget when the player counters the report.
export function scoutField(s:Sim):Orders {
    const o=fieldOrders(), towers=s.towers;
    if (!scoutNight(s.wave) || towers.length<5) return o;
    const [l,r]=s.region.routes.map(path=>towers.reduce((sum,t)=>{
        if (!t.canTargetGround) return sum;
        const range=s.rangeFor(t), gap=roadGap([path],t);
        return sum+Math.max(0,1-gap/range)*(t.level+1);
    },0));
    const {best,size}=densest(towers,RAID_RADIUS);
    const rear=towers.filter(t=>['laser','slingshot','fox','tesla'].includes(t.type) && !protector(towers,t)
        && roadGap(s.region.trails.all,t)>75).sort((a,b)=>b.level-a.level)[0];
    if (Math.min(l,r)<Math.max(l,r)*.68) o.plan=l<r?'left':'right';
    else if (size>=4 && (!rear || s.wave%5!==2)) Object.assign(o,{plan:'cluster',x:best!.x,y:best!.y});
    else if (rear) Object.assign(o,{plan:'rear',x:rear.x,y:rear.y});
    return o;
}
export function scoutHint(o:Orders) {
    if (o.plan==='left' || o.plan==='right') return `敌探发现${o.plan==='left'?'左':'右'}路空当 · 增援红色路线`;
    if (o.plan==='cluster') return '钻地鼬盯上密集区 · 移出红圈可躲开';
    if (o.plan==='rear') return '钻地鼬盯上后排 · 移出红圈或用铁牛掩护';
    return '';
}
export function directRaid(s:Sim,start:number) {
    const side=s.field.plan;
    if (side!=='left' && side!=='right') return;
    let left=s.wave<10 ? 3 : 5;
    for (const p of s.spawnQueue.slice(start)) {
        if (p.role || p.fork || p.signal || p.lane || p.affix || p.maneuver || p.escort || p.rush
            || (p.kind!=='weasel' && p.kind!=='wolf')) continue;
        p.lane=side;
        if (!--left) break;
    }
}
// The front is a ground effect, independent of the two interruptible boss casts.
export function callFront(s:Sim) {
    if (!stormNight(s.wave,s.watch.hunt.active) || !s.towers.length) return;
    const key=s.weather.key, {best}=densest(s.towers,FRONT[key].range);
    s.field.front={key,x:best!.x,y:best!.y,left:STRIKE_TIME,moved:false};
}
export function inFront(o:Orders,t:Point) {
    return !!o.front && distSq(o.front,t)<=FRONT[o.front.key].range**2;
}
export function tickField(s:Sim,dt:number) {
    const o=s.field;
    if (o.haze) o.haze=s.book.lamp>0 ? 0 : Math.max(0,o.haze-dt);
    if (o.rescue) o.rescue=Math.max(0,o.rescue-dt);
    const a=o.front;
    if (!a || (a.left-=dt)>0) return;
    const f=FRONT[a.key];
    const targets=s.towers.filter(t=>inFront(o,t)).sort((t,u)=>distSq(t,a)-distSq(u,a)).slice(0,5);
    o.front=null;
    for (const t of targets) {
        if (!s.towers.includes(t)) continue;
        const guarded=t.type==='bull' || protector(s.towers,t);
        clawHit(s,t,f.damage);
        t.dazed=Math.max(t.dazed||0,guarded?f.stun*.5:f.stun);
    }
    // A packed formation opens a breach. The lamp prevents the surge even if it has just been lit.
    if (targets.length>=3 && s.book.lamp<=0) {
        o.haze=HAZE_TIME;
        for (const e of s.enemies) if (!e.dead) e.sprint=Math.max(e.sprint||0,2.5);
        s.addFloatText('兽群趁乱冲锋！',-100,120,'#ffad66',19);
    }
    s.spawnParticles(a.x,a.y,f.color,16);
    s.addFloatText(targets.length?`${f.name} · ${targets.length} 座受击`:'成功避开！',a.x,a.y+40,f.color,17);
}
