import type { Sim } from './Sim';
import type { Farm } from './Growth';
import type { Chicken, Tower, TowerType } from './Types';
import { refresh, REUNIONS } from './Journal';
import { CONFIG } from './Config';
import { distSq } from './Utils';

export const FRIENDS=3, VILLAGE=5, CAPTAINS=8;
export const CARE=['轻轻摸头','陪它巡窝','撒把小米'];
export const WISHES=['听见脚步就躲，需要你安抚','总在数小鸡，想一起巡窝','盯着你的口袋，馋小米了'];
const sounds='小阿团圆花麦米豆糖栗云雪桃杏铃星';
const tails='黄白果糕酥宝芽球朵糖仔梨桃团乐豆';
export const NAMES=sounds.length*tails.length;
export function nickname(c:Chicken) {
    return nameAt(c.callSign);
}
export function nameAt(k:number) {
    return sounds[Math.floor(k/tails.length)]+tails[k%tails.length];
}
export function newHistory(day:number):Chicken['history'] {
    return {since:day,waves:0,bosses:0,best:0,eggs:0,chicks:0,saves:0};
}
export const RESPONSES=['报信','护窝','藏粮'];
export function starHen(c:Chicken){
    return c.type==='adult' && !!c.breeder && c.love>=50 && c.history.waves>=5;
}
export function responseText(c:Chicken) {
    const close=c.love===100;
    return [`报信 · 补 ${close?12:8} 能量`,`护窝 · 挡 ${close?36:24} 伤害`,`藏粮 · 找回 ${close?15:10} 金币`][c.trait];
}
// One shared trigger per wave, including across saves and breeder changes.
export function answer(s:Sim,amount:number) {
    if (s.book.answered || !amount) return amount;
    const c=s.chickens.find(starHen);
    if (!c) return amount;
    const close=c.love===100;
    s.book.answered=true;
    c.history.saves++;
    s.reports.current.helper=c.callSign;
    s.reports.current.assists++;
    const energy=Math.min(100-s.journey.energy,close?12:8), block=Math.min(amount,close?36:24), gold=close?15:10;
    if (c.trait===0) s.journey.energy+=energy;
    if (c.trait===1) amount-=block;
    if (c.trait===2) s.gold+=gold;
    s.welcome(c);
    const result=[energy ? `能量 +${energy}` : '能量已满',`挡下 ${block}`,`捡回 ${gold}G`][c.trait];
    s.addFloatText(`${nickname(c)} · ${result}`,c.x,c.y+94,'#ffe493',16);
    return amount;
}
export function nextName(c:Chicken,flock:Chicken[]) {
    const used=new Set(flock.filter(v=>v!==c).map(v=>v.callSign));
    let key=c.callSign===undefined ? (c.id%NAMES)*53%NAMES : (c.callSign+37)%NAMES;
    for(let n=0;n<NAMES && used.has(key);n++) key=(key+1)%NAMES;
    return key;
}
export function affection(c:Chicken) {return c.love>=100 ? 15 : c.love>=50 ? 10 : c.love>=20 ? 5 : 0;}
export function care(s:Sim,c:Chicken,choice:number) {
    if (!c || s.farm.level<FRIENDS || !s.arranging || s.book.cared || !s.chickens.includes(c) || c.love>=100
        || !Number.isInteger(choice) || choice<0 || choice>=CARE.length) return 0;
    const gain=Math.min(100-c.love,c.trait===choice?10:4);
    refresh(s.journal);
    if (s.journal.reunionDay<0) s.journal.reunionDay=s.journal.day;
    s.book.cared=true;c.love+=gain;c.locked=true;
    // Caring for a chick is a direct growth decision, not only a future affection bonus.
    if (c.type==='chick') c.age += gain * 2;
    s.farm.bestLove=Math.max(s.farm.bestLove,c.love);
    return gain;
}

// The promise belongs to the flock: a rebuild, sale or lost bird cannot invalidate it.
export function companion(s:Sim):Chicken|undefined {
    let best:Chicken|undefined;
    for (const c of s.chickens) {
        if (c.breeder) return c;
        if (!best || c.love>best.love || (c.love===best.love && c.type==='adult' && best.type!=='adult')) best=c;
    }
    return best;
}
export function reunionDue(s:Sim) {
    const j=s.journal;
    return s.farm.level>=FRIENDS && j.reunionDay>=0 && j.day>j.reunionDay && j.reunions<REUNIONS.length;
}
export function promiseText(s:Sim) {
    const j=s.journal, gift=REUNIONS[j.reunions];
    if (!gift) return '三次归巢已完成  ·  星砂可在工坊精炼装备';
    if (j.reunionDay<0) return '首次陪伴，约好明天一起守家';
    return `归巢 ${j.reunions}/${REUNIONS.length}  ·  ${reunionDue(s)?'今天':'明天'}守住一波得${gift.gift}，不必连续`;
}
function reunite(s:Sim) {
    if (!reunionDue(s)) return;
    const c=companion(s);if (!c) return;
    const j=s.journal, gift=REUNIONS[j.reunions];
    j.reunionDay=j.day;j.reunions++;
    j.stamps+=gift.stamps;s.watch.ore+=gift.ore;
    const gain=Math.min(100-c.love,10);
    c.love+=gain;s.farm.bestLove=Math.max(s.farm.bestLove,c.love);
    s.addFloatText(`${nickname(c)}迎你回家 · ${gift.gift}${gain?' · 亲密 +'+gain:''}`,-100,195,'#ffdc85',18);
}

// Save order must remain stable across config changes and village versions.
export const HEROES:TowerType[]=['popcorn','slingshot','trap','tesla','laser','frost','bull','fox'];
export const RANKS=[0,5,15,35,65];
export const MAX_SERVICE=RANKS[RANKS.length-1];
export const ORDERS:Record<TowerType,[string,string,(rank:number)=>string]>={
    popcorn:['金穗','抢修',r=>`为损耗最高的 3 位护卫各恢复 ${10+5*r} 耐久`],
    slingshot:['夜瞳','截风',r=>`最多 6 只飞禽减速 50%，持续 ${(1.5+.5*r).toFixed(1)} 秒`],
    trap:['青藤','缠足',r=>`定住最多 4 只普通地兽，持续 ${(.6+.2*r).toFixed(1)} 秒`],
    tesla:['云团','蓄能',r=>`立即补充 ${5+2*r} 点技能能量，最多 100 点`],
    laser:['星芒','急令',r=>`最靠近队长的 ${2+r} 位护卫立即结束攻击冷却`],
    frost:['霜翎','霜降',r=>`冻结最多 3 只非首领敌人 ${(.4+.2*r).toFixed(1)} 秒，优先回春`],
    bull:['铁山','裂甲',r=>`最多 4 只地兽破甲 ${2+r} 秒，优先铁甲`],
    fox:['火尾','守巢',r=>`为鸡舍恢复 ${20+12*r} 耐久，不超过上限`],
};
export function captain(s:Sim) {return s.book.leader ? s.towers.find(t=>t.id===s.book.leader) : undefined;}
export function appoint(s:Sim,t:Tower|null) {
    if (s.farm.level<CAPTAINS || !s.arranging || (t!==null && !s.towers.includes(t))) return false;
    s.book.leader=t?.id || 0;return true;
}
export function service(f:Farm,type:TowerType) {return f.service[HEROES.indexOf(type)];}
export function rankOf(f:Farm,type:TowerType) {return RANKS.filter(x=>service(f,type)>=x).length;}
export function validLife(level:number,best:number,xp:number[]) {
    return Number.isInteger(best) && best>=0 && best<=100 && (level>=FRIENDS || !best)
        && Array.isArray(xp) && xp.length===HEROES.length && xp.every(n=>Number.isInteger(n) && n>=0 && n<=MAX_SERVICE && (level>=CAPTAINS || !n));
}
export function command(s:Sim) {
    const t=captain(s);
    if ((s.waveState!=='spawning' && s.waveState!=='fighting') || !t || s.book.ordered || t.dazed>0 || s.farm.level<CAPTAINS) return;
    const rank=rankOf(s.farm,t.type), home=CONFIG.COOP_POS;
    const targets=s.enemies.filter(e=>!e.dead && !e.dig);
    const first=(affix:string)=>targets.sort((a,b)=>Number(b.affix===affix)-Number(a.affix===affix) || distSq(a,home)-distSq(b,home));
    const normal=()=>first('heart').filter(e=>!e.kind.endsWith('_boss') && !e.windup);
    switch(t.type) {
        case 'popcorn':
            for(const g of s.towers.filter(g=>g.wear).sort((a,b)=>b.wear-a.wear).slice(0,3)) g.wear=Math.max(0,g.wear-10-5*rank);
            break;
        case 'slingshot':
            for(const e of first('rush').filter(e=>e.isAir).slice(0,6)) {
                e.slowFactor=e.slowTimer>0?Math.min(.5,e.slowFactor):.5;
                e.slowTimer=Math.max(e.slowTimer,1.5+.5*rank);
            }
            break;
        case 'trap':for(const e of normal().filter(e=>!e.isAir).slice(0,4)) e.stunTimer=Math.max(e.stunTimer,.6+.2*rank);break;
        case 'tesla':s.journey.energy=Math.min(100,s.journey.energy+5+2*rank);break;
        case 'laser':
            for(const g of s.towers.filter(g=>g.cooldownTimer>0 && !g.dazed).sort((a,b)=>distSq(a,t)-distSq(b,t)).slice(0,2+rank)) g.cooldownTimer=0;
            break;
        case 'frost':for(const e of normal().slice(0,3)) e.frozen=Math.max(e.frozen || 0,.4+.2*rank);break;
        case 'bull':for(const e of first('iron').filter(e=>!e.isAir).slice(0,4)) e.fractured=Math.max(e.fractured || 0,2+rank);break;
        case 'fox':s.coopHp=Math.min(s.coopMaxHp,s.coopHp+20+12*rank);break;
    }
    s.book.ordered=true;
    s.addFloatText(ORDERS[t.type][0]+' · '+ORDERS[t.type][1],t.x,t.y+75,'#ffdd78',18);
}

export const LANDMARKS=[
    {score:8,name:'苹果园',gift:'每晨多收 1G'},
    {score:22,name:'锦鲤塘',gift:'首领波后恢复 5 能量'},
    {score:40,name:'谷仓',gift:'首领波后多收 12G'},
    {score:65,name:'风车坊',gift:'首领波全队修复 10'},
    {score:90,name:'长明灯',gift:'每 10 波多得 1 星砂'},
];
export function prosperity(f:Farm) {
    if (f.level<VILLAGE) return 0;
    return Math.min(100,2*(f.level-1)+2*(f.nestLevel-1)+2*(f.incubatorLevel-1)+4*(f.nursery+f.pasture)
        +Math.floor(f.bestLove/10)+Math.min(10,Math.floor(Math.max(...f.service)/5)));
}
export function district(f:Farm) {const p=prosperity(f);return LANDMARKS.filter(l=>p>=l.score).length;}
export function homecoming(s:Sim,wave:number) {
    for (const c of s.chickens) {
        const h=c.history;
        h.waves++;h.best=Math.max(h.best,wave);
        if (wave%5===0) h.bosses++;
        if (c.breeder && c.love>=50 && h.waves===5)
            s.addFloatText(`${nickname(c)}学会了${RESPONSES[c.trait]}`,c.x,c.y+60,'#ffda85',17);
    }
    reunite(s);
    const t=captain(s),f=s.farm,boss=wave%5===0;
    if (t && f.level>=CAPTAINS) {
        const before=rankOf(f,t.type), index=HEROES.indexOf(t.type);
        const bond=boss && s.chickens.some(c=>c.breeder && c.love>=50);
        f.service[index]=Math.min(MAX_SERVICE,f.service[index]+(boss?3:1)+(bond?1:0));
        if (rankOf(f,t.type)>before) s.addFloatText(`${ORDERS[t.type][0]}晋升 · ${before+1} 阶`,t.x,t.y+63,'#ffe07a',17);
    }
    s.book.ordered=s.book.cared=false;
    const stage=district(f);
    if (boss && stage>=2) s.journey.energy=Math.min(100,s.journey.energy+5);
    if (boss && stage>=4) for(const g of s.towers) if (g.wear) g.wear=Math.max(0,g.wear-10);
    if (stage>=5 && wave%10===0) {s.watch.ore++;s.addFloatText('长明灯 · 星砂 +1',-100,99,'#ffd37e',16);}
    return (stage>=1?1:0)+(boss && stage>=3?12:0);
}
