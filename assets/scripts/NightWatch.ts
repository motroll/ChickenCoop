import { EVOLUTIONS, Evolution, evolutionWave } from './WildPacks';
import type { Sim } from './Sim';
import type { Enemy, Tower } from './Types';
import { CONFIG } from './Config';
import { CORE_DESIGNS, DESIGNS, GEAR, GRADES, relicBook, validRelics, ownsDesign } from './Workshop';
import { distSq } from './Utils';

// Index by design, not by the inventory stack or the currently equipped copy.
export const PRICES = [300, 750, 1600, 3200, 6400];
export const ORE = [1, 2, 3, 5, 8];
export const STATS = ['伤害', '范围', '攻速'];
export const BOSS_BONUS=150, ELITE_BONUS=15;
export const SURGE_INTERVAL=.94;
// Keep the first two boss lessons intact, then tighten the rest between groups by tier.
export function regroupDelay(wave:number,trial:number) {
    return trial===2 ? 2.4 : trial===1 && wave>=15 ? 3.6 : 4.8;
}
export function surgeBonus(wave:number) {return wave<25 ? 0 : wave===25 ? 55 : 70;}
// The first and fourth nights leave room to repair and earn. Only compress active batches.
export function assaultInterval(w:number) {
    const phase=w%5, rise=Math.min(1,(w-5)/20);
    if (w<7 || phase===1 || phase===4) return 1;
    if (phase===2) return .88;
    return phase===3 ? .8-.24*rise : .85-.30*rise;
}
export function assaultHealth(w:number,boss:boolean) {
    const phase=w%5,rise=Math.min(1,(w-5)/20);
    if (w<7 || phase===1) return 1;
    if (phase===4) return 1.06;
    if (phase===2) return 1.13;
    if (w===8) return 1.06; // First pack leader: leave room for an early hatchery.
    if (phase===3) return 1.16+.24*rise;
    // The last chapter should compete with rank-five guards, even in a full formation.
    const final=Math.min(1,Math.max(0,(w-25)/5));
    return boss ? 1.25+.25*rise+.33*final : 1.13+.17*rise+.23*final;
}
export const TRIALS = ['常规守夜', '精英围猎', '背水一战'];
export const TACTICS = {
    spread: ['鹰王压阵', '密集布防引来两只疾风鹰。鹰王风压最多击晕 5 位，分散站位或怒吼打断。'],
    wing: ['疾风绕后', '单一阵容引来三只疾风鹰。补巡空鸮或雷云羊，提灯减速可破疾风。'],
    armor: ['铁甲冲阵', '单一阵容引来三只铁甲鼬。普通伤害减免 35%，铁角牛破甲或赤尾狐穿透。'],
};
type Tactic = keyof typeof TACTICS | '';
// One five-night bounty at a time. Only the result and chapter medals survive a rebuild.
export function huntBook() {
    return {active:false, stars:[0,0,0,0,0,0], wins:0, best:0, streak:0, longest:0, last:0};
}
type Hunt=ReturnType<typeof huntBook>;
export const HUNT_PAY=3, GOAL_PAY=2, FLAG_RADIUS=155;
export function huntGoal(round:number) {
    return ['鸡舍无伤','护卫零阵亡','打断 3 次蓄力'][(round-1)%3];
}
export function goalMet(s:Sim) {
    const v=s.reports.current;
    if (v.partial || v.from!==s.wave-(s.wave-1)%5) return false;
    switch ((s.circuit-1)%3) {
        case 0:return !v.loss.some(Boolean);
        case 1:return v.fallen===0;
        default:return v.interrupts>=3;
    }
}
export function huntStatus(s:Sim) {
    const v=s.reports.current;
    return s.circuit%3===0 ? `打断 ${Math.min(3,v.interrupts)}/3` : goalMet(s)?huntGoal(s.circuit):'加赏未达成';
}
function validHunt(h:Hunt,wave:number) {
    const count=(n:number)=>Number.isSafeInteger(n) && n>=0;
    return !!h && typeof h.active==='boolean' && (!h.active || wave>30)
        && Array.isArray(h.stars) && h.stars.length===6 && h.stars.every(v=>count(v) && v<=3)
        && [h.wins,h.best,h.streak,h.longest].every(count) && h.streak<=h.longest && h.longest<=h.wins
        && h.longest<=h.best && (!!h.wins===!!h.best) && (!h.streak || h.active || !!h.last)
        && (h.last===0 || ([HUNT_PAY,HUNT_PAY+GOAL_PAY].includes(h.last) && !h.active && wave>=36 && wave%5===1 && h.streak>0));
}
// Called before the five-wave report rolls over. Healing never removes a recorded breach.
export function finishHunt(s:Sim) {
    const b=s.watch,h=b.hunt;
    h.last=0;
    if (s.wave%5) return;
    if (s.wave<=30 && b.trial) {
        const i=s.wave/5-1;
        const stars=b.trial===1 ? 1 : (s.book.hurt || s.book.lamp!==-1) ? 2 : 3;
        h.stars[i]=Math.max(stars,h.stars[i]);
    }
    if (!h.active) return;
    h.last=HUNT_PAY+(goalMet(s)?GOAL_PAY:0);
    b.ore+=h.last;h.active=false;h.wins++;h.streak++;
    h.best=Math.max(h.best,s.circuit);h.longest=Math.max(h.longest,h.streak);
}
// The flag protects nearby regular enemies and bosses, never itself or another flag.
export function flagStrength(s:Sim) {
    if (s.wave>=10 && s.watch.trial) return s.watch.trial===2 ? 40 : 25;
    return s.watch.hunt.active && s.wave%5!==1 ? 25 : 0;
}
export function flagUp(s:Sim,e:Enemy) {
    return !!e.affix && !e.dead && !e.frozen && !e.stunTimer && !e.fractured && s.book.lamp<=0;
}
export const VEIL_RANGE=175;
export function hasVeil(s:Sim) {
    return s.watch.trial===2 && s.wave>=25 && s.book.lamp<=0;
}
export function flagCover(s:Sim,e:Enemy) {
    const strength=flagStrength(s);
    return strength && !e.affix && s.enemies.some(f=>flagUp(s,f) && distSq(e,f)<=FLAG_RADIUS**2) ? strength : 0;
}
// Promote existing arrivals, without disturbing named roles, ambushes, side paths or boss gaps.
export function orderHunt(s:Sim,start:number) {
    if (!s.watch.hunt.active || s.wave%5===1) return;
    const pool=s.spawnQueue.slice(start).filter(p=>!p.role && !p.affix && !p.signal && !p.maneuver && !p.fork && !p.lane
        && !p.escort && !p.rush && (p.kind==='weasel' || p.kind==='eagle' || p.kind==='wolf'));
    const n=Math.min(pool.length, (s.wave%5 || 5) + Math.min(3,s.circuit-1));
    for(let i=0;i<n;i++) {
        const p=pool[Math.floor((i+.5)*pool.length/n)];
        p.affix=p.kind==='eagle'?'rush':i%2?'heart':'iron';
    }
}
export function watchBook() {
    return { relics:relicBook(), hunt:huntBook(), levels: DESIGNS.map(()=>0), ore: 0, clears: 0, trial: 0, plan: '' as Tactic, evolution: '' as Evolution, last: -1 };
}
export type WatchBook = ReturnType<typeof watchBook>;
export function validWatch(b:WatchBook, wave:number) {
    const count=(n:number)=>Number.isSafeInteger(n) && n>=0;
    return !!b && validRelics(b.relics) && validHunt(b.hunt,wave) && count(b.ore) && count(b.clears) && count(b.trial) && b.trial<TRIALS.length
        && (b.last===-1 || (count(b.last) && b.last<TRIALS.length && wave>5 && wave%5===1))
        && (b.evolution==='' || (evolutionWave(wave) && typeof b.evolution==='string' && Object.prototype.hasOwnProperty.call(EVOLUTIONS,b.evolution)))
        && (b.plan==='' || (typeof b.plan==='string' && wave>=15 && Object.prototype.hasOwnProperty.call(TACTICS,b.plan)))
        && ((!b.trial && !b.plan) || wave%5===0)
        && Array.isArray(b.levels) && b.levels.length===DESIGNS.length && b.levels.every(n=>count(n) && n<=PRICES.length);
}
export function refineBlock(s:Sim, design:number):string {
    if (!Number.isInteger(design) || !DESIGNS[design]) return '请选择一款装备';
    if (s.waveState==='over' || s.regrouping || s.awaitingReward) return '请先完成结算或返回农场';
    const level=s.watch.levels[design];
    if (level>=PRICES.length) return '这款装备已精炼满级';
    if (!ownsDesign(s,design)) return '先获得任意品质的'+DESIGNS[design].name;
    if (s.watch.ore<ORE[level]) return `还缺 ${ORE[level]-s.watch.ore} 枚星砂，守住首领波可得`;
    if (s.gold<PRICES[level]) return `还缺 ${PRICES[level]-s.gold}G`;
    return '';
}
export function refine(s:Sim, design:number, quotedLevel:number) {
    if (refineBlock(s,design) || s.watch.levels[design]!==quotedLevel) return false;
    s.gold-=PRICES[quotedLevel];s.watch.ore-=ORE[quotedLevel];s.watch.levels[design]++;
    return true;
}
export function gearPercent(b:WatchBook, id:number|undefined) {
    return id ? GEAR[id-1].percent + b.levels[Math.floor((id-1)/6)] : 0;
}
// Lock the forecast at dawn. Spreading out before the cast can still reduce the actual target count.
function cluster(towers:Tower[]) {
    let best:Tower[]=[];
    for (const center of towers) {
        const group=towers.filter(t=>distSq(t,center)<=125*125);
        if (group.length>best.length) best=group;
    }
    return best;
}
export function formation(wave:number, towers:Tower[]):Tactic {
    if (wave<15 || wave%5 || towers.length<5) return '';
    const counts=new Map<Tower['type'],number>();
    for (const t of towers) {
        const n=(counts.get(t.type)||0)+1;counts.set(t.type,n);
        if (n>=towers.length*.6) return !CONFIG.TOWERS[t.type].canTargetAir || t.type==='fox' ? 'wing' : 'armor';
    }
    return cluster(towers).length>=5 ? 'spread' : '';
}
export function pressureTargets(s:Sim, bird:{x:number;y:number}) {
    const dense=s.watch.plan==='spread' ? cluster(s.towers) : [];
    const group=dense.length>=5 ? dense : s.towers.slice();
    return group.sort((a,b)=>distSq(a,bird)-distSq(b,bird)).slice(0,dense.length>=5 ? 5 : 2).map(t=>t.id);
}
export function canChoose(s:Sim) {
    return s.wave%5===0 && s.waveState==='prepare' && !s.regrouping && !s.awaitingReward && s.waveTimer>1.2;
}
export function chooseTrial(s:Sim, wave:number, tier:number) {
    if (!canChoose(s) || s.wave!==wave || !Number.isInteger(tier) || !TRIALS[tier]) return false;
    s.watch.trial=tier;
    return true;
}
export function prize(wave:number, tier:number) {
    const ore=[1,2,4][tier], count=tier ? Math.min(6,1+wave/5) : 0;
    const design=(wave/5-1+(tier===2?3:0))%CORE_DESIGNS;
    const item=tier ? GEAR[design*6+tier+1+Number(wave>=25)] : undefined;
    const text=`星砂 ×${ore}`+(item?` · ${GRADES[item.grade]}${item.name}`:'');
    return {ore,count,item,text};
}
export function finishWatch(s:Sim) {
    const b=s.watch;b.last=-1;
    if (s.wave%5) return;
    const p=prize(s.wave,b.trial);
    b.ore+=p.ore;
    if (p.item) {s.bag[p.item.id]++;b.clears++;}
    b.last=b.trial;b.trial=0;b.plan='';
}
/** Spread escorts through existing batches. Do not change the gap between the two bosses. */
export function addEscorts(s:Sim) {
    const {trial,plan}=s.watch, q=s.spawnQueue;
    const extra:Sim['spawnQueue']=[];
    const n=prize(s.wave,trial).count;
    for (let i=0;i<n;i++) extra.push(i%2 ? {kind:'eagle',affix:'rush',delay:.36} : {kind:'wolf',affix:'iron',delay:.36});
    // Reserve existing pairs for the boss entrance. Share the original delay so the gap
    // between the kings is unchanged, including on a reload in the middle of a pair.
    if (s.wave>=15 && trial) {
        const paired=extra.splice(0,trial*2);
        for (const p of paired) {
            const i=q.findIndex(v=>v.kind===(p.kind==='wolf'?'weasel_boss':'eagle_boss'));
            if (i<0) { extra.push(p);continue; }
            q[i].delay*=.5;
            p.delay=q[i].delay;
            if (p.kind==='wolf') p.lane=q[i].lane=s.wave%10?'left':'right';
            q.splice(i+1,0,p);
        }
    }
    if (plan) for (let i=0;i<(plan==='spread'?2:3);i++) extra.push(plan==='armor' ?
        {kind:'weasel',affix:'iron',delay:.36} : {kind:'eagle',affix:'rush',delay:.36});
    const end=q.findIndex(e=>e.kind==='weasel_boss');
    for (let i=extra.length-1;i>=0;i--) q.splice(Math.floor(end*(i+1)/(extra.length+1)),0,extra[i]);
    if (trial) {
        // Keep the dual-boss telegraph intact; compress only the preceding escorts.
        let finale=false;
        for (const e of q) {
            if (e.kind==='weasel_boss') finale=true;
            if (e.delay===4.8) e.delay=regroupDelay(s.wave,trial);
            else if (trial===2 && !finale && surgeBonus(s.wave)) e.delay*=SURGE_INTERVAL;
        }
    }
}
