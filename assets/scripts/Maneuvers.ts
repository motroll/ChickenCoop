import type { Enemy, Tower } from './Types';
import { Arrival, highFlightWave } from './WildPacks';
import type { Sim } from './Sim';
import { CONFIG } from './Config';
import { BASE_HP, clawHit, guardHP, protector, roadGap } from './Siege';
import { forkFor, onPad } from './Trails';
import { clamp, distSq } from './Utils';

const tactics = {
    wolf:  ['狼群绕后','铁牛护住远程护卫','#ff7952'],
    eagle: ['飞鹰俯冲','高台旁布置巡空鸮','#61e3ff'],
    tiger: ['猛虎冲阵','错开站位，铁牛挡冲锋','#ffb52c'],
    lion:  ['狮王集火','先控狮王，清掉随从可减伤','#ff7051'],
} as const;
type Hunter=keyof typeof tactics;
export function hunter(w:number):Hunter | undefined {
    if (w<7 || w%5===1) return;
    if (w===7 || w%5===4) return 'wolf';
    if (w===8 || w%5===2) return (w-1)%30<5?'wolf':'eagle';
    return w===10 || w%5===3 ? 'tiger' : 'lion';
}
export function tactic(e:Enemy) { return tactics[e.kind as Hunter]; }
export function briefing(s:Sim) {
    if (highFlightWave(s.wave)) return '猛虎冲阵 · 高飞鹰减伤，巡空鸮直击或提灯压低';
    const kind=hunter(s.wave);
    if (!kind || (kind==='eagle' && !s.region.trails.forks.length)) return '';
    const [name,hint]=tactics[kind];
    return `${name} · ${hint}`;
}
// Reserve existing enemies after the lane signals are known. Do not change batch spacing.
export function planManeuver(queue:Arrival[],start:number,w:number) {
    const kind=hunter(w);
    if (!kind) return;
    const pool=queue.slice(start).filter(p=>p.kind===kind && !p.role && !p.affix && !p.escort && !p.signal);
    const slot=pool[Math.floor((pool.length-1)*.45)];
    // Pair two existing wolves in the same batch, without moving a scripted slot.
    if (kind==='wolf') {
        for (const wolf of pool) {
            const i=queue.indexOf(wolf);
            for (let j=i-1;j>=start && queue[j].delay<3;j--) {
                const mate=queue[j];
                if (mate.kind!=='wolf' || mate.affix || mate.role || mate.signal) continue;
                const next=queue[j+1];
                if (next!==wolf && (next.kind!=='weasel' || next.role || next.affix || next.escort || next.signal)) break;
                const a=mate.fork || mate.lane,b=next.fork || next.lane;
                if (b && b!==a) break;
                wolf.kind=next.kind;next.kind='wolf';next.maneuver=true;
                return;
            }
        }
    }
    if (slot) slot.maneuver=true;
}
export function highTarget(s:Sim,e:Enemy) {
    return s.towers.filter(t=>onPad(s.region.trails,t)).sort((a,b)=>distSq(a,e)-distSq(b,e))[0];
}
function select(s:Sim,e:Enemy) {
    if (e.isAir) return highTarget(s,e);
    let pick:Tower|undefined, best=-Infinity;
    for (const t of s.towers) {
        const gap=Math.sqrt(distSq(e,t));
        if (gap>330 || (t.x-e.x)*(e.pathSide==='left'?1:-1)<-52) continue;
        let score=-gap;
        if (e.kind==='wolf') {
            if (BASE_HP[t.type]>=120) continue;
            score+=Math.min(110,roadGap(s.region.trails.all,t))*1.6 - (protector(s.towers,t)?210:0);
        } else if (e.kind==='tiger') {
            if (roadGap(s.region.trails.all,t)>88) continue;
            score+=t.type==='bull'?40:0;
        } else {
            score+=150*(t.wear||0)/guardHP(t) + (t.type==='bull'?0:55);
        }
        if (score>best) { best=score;pick=t; }
    }
    return pick;
}
// Lock a narrow corridor, in travel order. A bull stops the charge behind its own position.
function line(s:Sim,e:Enemy,t:Tower) {
    const angle=Math.atan2(t.y-e.y,t.x-e.x),dx=Math.cos(angle),dy=Math.sin(angle);
    const along=(p:Tower)=>(p.x-e.x)*dx+(p.y-e.y)*dy;
    const targets=s.towers.filter(p=>along(p)>=0 && along(p)<=along(t)+125 &&
        Math.abs((p.x-e.x)*dy-(p.y-e.y)*dx)<=33).sort((a,b)=>along(a)-along(b)).slice(0,3);
    const stop=targets.findIndex(p=>p.type==='bull');
    return stop<0 ? targets : targets.slice(0,stop+1);
}
function begin(s:Sim,e:Enemy,duration:number) {
    if (distSq(e,CONFIG.COOP_POS)<85**2 || e.atkTimer>0 || e.claw || e.swiped) {
        delete e.maneuver;
        return;
    }
    // The lion leads a batch. Let the first escorts enter before calling the charge.
    if (e.kind==='lion' && e.pathIndex<2) return;
    if (e.isAir && (e.x< -570 || e.x>305 || e.y< -202 || e.y>188)) return;
    const t=select(s,e);
    if (!t || distSq(t,e)>350**2 || s.enemies.some(p=>!p.dead && p.windup)) return;
    const targets=e.kind==='tiger'?line(s,e,t):[t];
    if (!targets.length) return;
    const max=e.kind==='wolf'?1:0;
    const allies=max?s.enemies.filter(p=>p!==e && !p.dead && !p.role && !p.affix && !p.isAir && !p.swiped && !p.claw
        && !p.stunTimer && !p.frozen && p.kind==='wolf'
        && distSq(p,e)<225**2 && distSq(t,p)<395**2).sort((a,b)=>distSq(a,e)-distSq(b,e)).slice(0,max):[];
    delete e.maneuver;
    e.assault={x:e.x,y:e.y,allies:allies.map(p=>p.id)};
    for (const p of allies) p.swiped=true;
    e.markedGuards=targets.map(p=>p.id);
    const last=targets[targets.length-1];
    e.targetX=last.x;e.targetY=last.y;e.windup=duration;
    e.angle=Math.atan2(last.y-e.y,last.x-e.x);
    if (!e.isAir) e.swiped=true;
}
// A sortie rejoins its own road ahead of the departure point, never the other lane.
function rejoin(s:Sim,e:Enemy) {
    if (e.isAir) return;
    const branch=e.fork && forkFor(s.region.trails,e.pathSide);
    const path=branch?branch.path:s.region.routes[e.pathSide==='left'?0:1];
    let best=Infinity;
    for (let i=e.pathIndex;i<path.length;i++) {
        const d=distSq(e,path[i]);
        if (d<best) { best=d;e.pathIndex=i; }
    }
}
export function endAssault(s:Sim,e:Enemy) {
    if (!e.assault) return;
    for (const p of s.enemies) if (e.assault.allies.includes(p.id)) rejoin(s,p);
    rejoin(s,e);
    delete e.interceptedBy;delete e.assault;delete e.markedGuards;e.windup=0;
    e.targetX=CONFIG.COOP_POS.x;e.targetY=CONFIG.COOP_POS.y;
}
// Curve around the flank, bank into a dive, or charge straight ahead. Shared with the preview.
export function approach(e:Enemy,progress:number) {
    const start=e.assault!, dx=e.targetX-start.x,dy=e.targetY-start.y;
    const bend=e.kind==='wolf'?(e.targetY<0?-1:1)*94:e.isAir?48:0;
    const y=start.y+dy*progress;
    return {x:start.x+dx*progress, y:y+Math.sin(progress*Math.PI)*clamp(bend,-220-y,220-y)};
}
function follow(p:Enemy,e:Enemy,index:number,dt:number) {
    const dx=e.targetX-p.x, dy=e.targetY-p.y+(index-1)*26;
    const distance=Math.hypot(dx,dy);
    if (distance<26) return;
    p.angle=Math.atan2(dy,dx);
    const speed=195*(p.slowTimer>0?p.slowFactor:1);
    const step=Math.min((distance-25)/distance,dt*speed/distance);
    p.x+=dx*step;p.y+=dy*step;
    p.slowTimer=Math.max(0,p.slowTimer-dt);
}
function impact(s:Sim,e:Enemy,targets:Tower[]) {
    const helpers=s.enemies.filter(p=>e.assault!.allies.includes(p.id) && !p.dead && !p.stunTimer && !p.frozen && distSq(e,p)<80**2);
    for (const p of helpers) s.lunges.set(p,s.sceneTime);
    s.lunges.set(e,s.sceneTime);
    for (const t of targets) {
        if (e.kind==='tiger') {
            const braced=t.type==='bull';
            s.hitGuard(t,braced?26:48);
            if (!braced) {
                t.shove={angle:e.angle,left:.58};t.dazed=Math.max(t.dazed||0,1.3);
            } else s.addFloatText('铁牛挡住冲锋',t.x,t.y+73,'#94edff',15);
        } else {
            const damage=e.isAir?52:e.kind==='wolf'?36+helpers.length*16:46+helpers.length*18;
            clawHit(s,t,damage);
            if (e.isAir) t.dazed=Math.max(t.dazed||0,1.1);
        }
        s.spawnParticles(t.x,t.y,tactic(e)[2],7);
    }
}
export function maneuverStep(s:Sim,e:Enemy,leader:Enemy|undefined,controlled:boolean,dt:number,duration:number) {
    if (leader?.assault && !leader.dead) {
        // Reinforcements can answer during the opening half of the roar, never at impact.
        if (leader.kind==='lion' && leader.windup!>duration*.5 && leader.assault.allies.length<3
            && !controlled && !e.swiped && !e.claw && !e.affix && !e.role && (e.kind==='wolf' || e.kind==='weasel')
            && !leader.assault.allies.includes(e.id) && distSq(e,leader)<230**2
            && Math.hypot(e.x-leader.targetX,e.y-leader.targetY)<leader.windup!*195+25) {
            leader.assault.allies.push(e.id);
            if (e.kind==='wolf') e.swiped=true;
        }
        const i=leader.assault.allies.indexOf(e.id);
        if (i>=0) {
            if (controlled) { leader.assault.allies.splice(i,1);rejoin(s,e); }
            else follow(e,leader,i,dt);
            return true;
        }
    }
    if (e.maneuver && !controlled) begin(s,e,duration);
    if (!e.assault) return false;
    const targets=s.towers.filter(t=>e.markedGuards!.includes(t.id));
    if (controlled || !targets.length || (e.kind==='tiger' && e.fractured)) {
        if (targets.length) s.reports.current.interrupts++;
        if (targets.length) s.addFloatText('破招',e.x,e.y+42,'#a9f4ff',16);
        endAssault(s,e);return true;
    }
    e.windup=Math.max(0,e.windup!-dt);
    const fraction=1-e.windup/duration;
    const run=e.kind==='tiger'?.34:e.kind==='wolf'?.87:.69;
    const progress=clamp(1-(1-fraction)/run,0,1);
    const pos=approach(e,e.isAir?progress*progress:progress);
    if (progress>0) e.angle=Math.atan2(pos.y-e.y,pos.x-e.x);
    e.x=pos.x;e.y=pos.y;
    if (!e.windup) { impact(s,e,targets);endAssault(s,e); }
    return true;
}
