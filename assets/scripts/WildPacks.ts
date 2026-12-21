import type { Tower, Enemy, EnemyKind } from './Types';
import type { Sim } from './Sim';
import type { Affix } from './Seasons';
import { CONFIG } from './Config';
import { distSq } from './Utils';

type Lane=Enemy['pathSide'];
export interface Arrival {
    kind:EnemyKind; delay:number; rush?:boolean; role?:Enemy['role']; affix?:Affix;
    maneuver?:true; fork?:Lane; lane?:Lane; signal?:'flank'|'pincer'; escort?:boolean; clutch?:boolean;
}
// The last two groups overlap on late ambush nights. No extra units or loot.
export function highFlightWave(wave:number) {return wave>=18 && wave%5===3;}
export function highFlight(s:Sim,e:Enemy) {
    return e.kind==='eagle' && highFlightWave(s.wave) && !e.assault && !e.fractured && !e.stunTimer && !e.frozen
        && e.slowTimer<=0 && s.book.lamp<=0 && distSq(e,CONFIG.COOP_POS)>180**2;
}
export function packPlan(wave:number) {
    const phase=wave%5;
    // Story checkpoints deliberately reuse the three existing field tactics so
    // the late game changes its shape without adding another system or panel.
    // 20 = both roads at once, 25 = decoy then main lane, 30 = protected siege.
    if (wave===20) return 'pincer';
    if (wave===25) return 'flank';
    if (wave===30) return 'escort';
    if (wave>=9 && phase===4) return 'flank';
    if (wave>=12 && phase===2) return 'pincer';
    if (wave>=13 && phase===3) return 'escort';
    return '';
}
export function mainLane(wave:number):Lane { return Math.floor(wave/5)%2 ? 'right' : 'left'; }
export const laneName=(side:Lane)=>side==='left'?'左':'右';
const opposite=(side:Lane):Lane=>side==='left'?'right':'left';
export function packHint(wave:number) {
    const side=mainLane(wave);
    switch(packPlan(wave)) {
        case 'flank':return `声东击西  ·  ${laneName(opposite(side))}路佯攻，${laneName(side)}路突袭\n第二批才是主力，留鼓舞给红箭头`;
        case 'pincer':return '双路夹击  ·  第二批地兽结对出击\n两侧都要布防，拆台附近别堆成一团';
        case 'escort':return `精英护送  ·  ${laneName(side)}路精英掩护拆台鼬\n击倒、定身或破甲可解除额外伤害，怒吼可打断`;
        default:return '';
    }
}

// Keep each batch's duration, roster and rewards. Borrow the burst time from its own gaps.
function pairUp(group:Arrival[]) {
    for (let i=0;i+1<group.length;i+=2) {
        const first=group[i], second=group[i+1];
        const gap=.09;
        second.delay+=first.delay-gap;first.delay=gap;
    }
}
export function organize(q:Arrival[],wave:number,start:number) {
    const plan=packPlan(wave);
    if (!plan) return;
    const side=mainLane(wave), first:Arrival[]=[], second:Arrival[]=[];
    let batch=0;
    for (let i=start;i<q.length && batch<2;i++) {
        const p=q[i];
        if (p.kind!=='eagle' && p.kind!=='eagle_boss') (batch?second:first).push(p);
        if (p.delay===4.8) batch++;
    }
    if (!first.length || !second.length) return;
    if (plan==='flank') {
        first.slice(0,3).forEach(p=>p.lane=opposite(side));
        const main=second.slice(0,6);
        main.forEach(p=>p.lane=side);
        main[0].signal=plan;
        // Six close arrivals followed by a breather before the next group.
        let debt=0;
        for (const p of main.slice(0,-1)) { debt+=p.delay*.4;p.delay*=.6; }
        main[main.length-1].delay+=debt;
    } else if (plan==='pincer') {
        const pairs=second.slice(0,Math.min(8,second.length-second.length%2));
        if (!pairs.length) return;
        pairs[0].signal=plan;
        pairs.forEach((p,i)=>p.lane=i%2?opposite(side):side);
        pairUp(pairs);
    } else {
        const dig=first.find(p=>p.role==='siege');
        const lead=first.find(p=>p.kind==='weasel' && !p.role && !p.affix);
        const elite=q.slice(start).find(p=>p.affix && !p.role);
        if (!dig || !lead || !elite) return;
        // Send an existing elite first. Keep the original number and types of elites.
        const tail=first.slice(3).find(p=>p.kind==='weasel' && !p.role && (!p.affix || p===elite)) || lead;
        delete dig.role;
        dig.affix=elite.affix;delete elite.affix;
        tail.role='siege';
        dig.escort=tail.escort=true;
        dig.lane=tail.lane=side;
    }
}
export function covered(s:Sim,e:Enemy):boolean {
    return !!e.escort && e.role==='siege' && !!e.markedGuards && s.enemies.some(p=>p.escort && p.affix && !p.dead
        && p.pathSide===e.pathSide && !p.stunTimer && !p.frozen && !p.fractured);
}
export function validArrival(p:Arrival) {
    if (p.fork!==undefined && (p.lane || p.role || p.affix || p.kind.startsWith('eagle') || p.kind.endsWith('_boss') || !['left','right'].includes(p.fork))) return false;
    if (p.lane!==undefined && (!['left','right'].includes(p.lane) || p.kind.startsWith('eagle'))) return false;
    if (p.signal!==undefined && (!p.lane || !['flank','pincer'].includes(p.signal))) return false;
    return p.escort===undefined || (p.escort===true && !!p.lane && p.kind==='weasel' && (!!p.affix || p.role==='siege'));
}

// Snapshot the previous night's weak point, giving the player a full prep phase to respond.
export const EVOLUTIONS = {
    sky: {name:'疾风鹰', kind:'eagle', affix:'rush', hint:'补巡空鸮或提灯减速'},
    shell: {name:'铁甲狼', kind:'wolf', affix:'iron', hint:'用铁角牛或赤尾狐破甲'},
    mend: {name:'回春狼', kind:'wolf', affix:'heart', hint:'半血时冰冻或眩晕'},
} as const;
export type Evolution=keyof typeof EVOLUTIONS | '';
export function evolutionWave(w:number) { return w>=12 && (w%5===2 || w%5===4); }
export function evolve(w:number,towers:Tower[]):Evolution {
    if (!evolutionWave(w) || towers.length<8) return '';
    let air=0, pierce=0, control=0, total=0;
    for (const t of towers) {
        const weight=t.level+1;
        total+=weight;
        if (t.canTargetAir) air+=weight;
        if (t.type==='bull' || t.type==='fox') pierce+=weight;
        if (t.type==='trap' || t.type==='frost' || (t.type==='bull' && t.level>=3)) control+=weight;
    }
    if (air*3<total) return 'sky';
    if (pierce*10<total) return 'shell';
    if (control*5<total) return 'mend';
    return '';
}
export function evolutionSize(w:number) { return Math.min(6,2+Math.floor((w-12)/6)); }
export function evolveQueue(q:Arrival[],w:number,start:number,plan:Evolution) {
    if (!plan || !evolutionWave(w)) return;
    const variant=EVOLUTIONS[plan];
    const pool=q.slice(start).filter(p=>!p.affix && !p.role && !p.lane && !p.signal && !p.rush && p.kind==='weasel');
    const n=Math.min(pool.length,evolutionSize(w));
    for(let i=0;i<n;i++) {
        const p=pool[Math.floor((i+.5)*pool.length/n)];
        p.kind=variant.kind;p.affix=variant.affix;
    }
}
export function forecastPack(s:Sim) {
    const base=packHint(s.wave), plan=s.watch.evolution;
    if (!plan) return base;
    const v=EVOLUTIONS[plan];
    return base.split('\n')[0]+`\n额外进化 · ${v.name} ×${evolutionSize(s.wave)}　${v.hint}`;
}
