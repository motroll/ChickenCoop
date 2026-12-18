import type { Sim } from './Sim';
import { farmAccess, UNLOCK } from './Rookie';
import { dayKey } from './Village';
import { GEAR } from './Workshop';

// A shared calendar, independent of battle speed and the four in-run seasons.
const DAY = 86400000;
export const OPEN_DAY = Date.UTC(2026,11,16) / DAY;
export const THEMES = [
    {name:'雪松灯会',bird:'雪绒鸡',house:'雪松灯屋',effect:'自身产蛋速度 +25%',gear:47},
    {name:'桃溪花朝',bird:'桃羽鸡',house:'桃溪花舍',effect:'全窝幼鸡成长 +10%',gear:17},
    {name:'金穗丰年',bird:'麦穗鸡',house:'风车谷仓',effect:'每波晨奖 +3G',gear:23},
];
export const RANKS = ['见习','青铜','白银','黄金','翡翠','王冠'];
export const GOALS = [30,180,380,660,1000];
export const TASKS = [
    {name:'击退来敌',daily:12,weekly:4},
    {name:'守住波次',daily:1,weekly:12},
    {name:'小鸡出壳',daily:1,weekly:8},
];
export const DAILY_POINTS = [10,10,15];
export const WEEK_POINTS = 50;
export const period = (day:number) => Math.floor((day-OPEN_DAY)/28);
export const themeOf = (day:number) => period(day)%THEMES.length;
export const dayInPass = (day:number) => (day-OPEN_DAY)%28;
export const rankOf = (points:number) => GOALS.filter(v=>points>=v).length;
export const skinKey = (n:number, tier:number) => n ? 'yard/lodge_'+(n-1) : 'yard/house_'+tier;
export function passDate(day:number) {
    const d=new Date(day*DAY);
    return `${d.getUTCMonth()+1}月${d.getUTCDate()}日`;
}
export function makePass(now=Date.now()) {
    return {day:Math.max(OPEN_DAY,dayKey(now)),daily:[0,0,0],weekly:[0,0,0],points:0,claimed:0,
        birds:0,houses:0,skin:0,best:0,previous:0,champions:0};
}
export type Pass=ReturnType<typeof makePass>;
export function validPass(p:Pass) {
    const count=(n:number)=>Number.isSafeInteger(n) && n>=0;
    if (!p || ![p.day,p.points,p.claimed,p.birds,p.houses,p.skin,p.best,p.previous,p.champions].every(count)
        || p.day<OPEN_DAY || p.day>100000000 || p.points>1580 || p.claimed>rankOf(p.points)
        || p.birds>7 || p.houses>7 || p.skin>3 || (p.skin && !(p.houses & (1<<(p.skin-1))))
        || p.previous>p.best || p.best>1580 || p.points>p.best) return false;
    return Array.isArray(p.daily) && Array.isArray(p.weekly) && p.daily.length===3 && p.weekly.length===3
        && TASKS.every((t,i)=>count(p.daily[i]) && count(p.weekly[i]) && p.daily[i]<=t.daily
            && p.weekly[i]<=t.weekly && (!i || p.daily[i]<=p.weekly[i]));
}
export function prizes(theme:number,p:Pass) {
    const t=THEMES[theme];
    const bird=p.claimed<2 && (p.birds & (1<<theme)) ? '已藏鸡种 · 金羽卡 ×1' : t.bird+' · 永久培育';
    const house=p.claimed<4 && (p.houses & (1<<theme)) ? '已藏外观 · 传说'+GEAR[t.gear-1].name : t.house+' · 附同主题布置';
    return ['村庄印章 ×2',bird,'传说'+GEAR[t.gear-1].name,house,'神话'+GEAR[t.gear].name+' · 冠军纪念'];
}
function pay(s:Sim) {
    const p=s.pass, theme=themeOf(p.day), mask=1<<theme;
    const rewards=prizes(theme,p), gifts:string[]=[];
    while(p.claimed<rankOf(p.points)) {
        const step=p.claimed++;
        gifts.push(rewards[step]);
        switch(step) {
            case 0:s.journal.stamps+=2;break;
            case 1:
                if(p.birds & mask) {
                    s.album.bag.golden++;s.album.unread++;
                    if(!s.album.found.includes('golden'))s.album.found.push('golden');
                }
                p.birds|=mask;break;
            case 2:s.bag[THEMES[theme].gear]++;break;
            case 3:
                if(p.houses & mask)s.bag[THEMES[theme].gear]++;
                p.houses|=mask;break;
            case 4:s.bag[THEMES[theme].gear+1]++;p.champions++;break;
        }
    }
    return gifts;
}
export function refreshPass(s:Sim,now=Date.now()) {
    const p=s.pass, day=dayKey(now);
    if(day<=p.day)return false;
    if(period(day)!==period(p.day)) {
        pay(s); // Settle the old theme before advancing, even after a long absence.
        p.previous=p.points;
        p.points=p.claimed=0;
    }
    if(Math.floor((day-OPEN_DAY)/7)!==Math.floor((p.day-OPEN_DAY)/7))p.weekly.fill(0);
    p.daily.fill(0);p.day=day;
    return true;
}
export function collectPass(s:Sim,shown:number) {
    refreshPass(s);
    return farmAccess(s)>=UNLOCK.season && period(s.pass.day)===shown ? pay(s) : [];
}
export function advancePass(s:Sim,i:0|1|2,boss=false) {
    refreshPass(s);
    const p=s.pass,t=TASKS[i];
    const before=p.points;
    if(p.daily[i]<t.daily && ++p.daily[i]===t.daily)p.points+=DAILY_POINTS[i];
    if((i!==0 || boss) && p.weekly[i]<t.weekly && ++p.weekly[i]===t.weekly)p.points+=WEEK_POINTS;
    if(before===p.points)return;
    p.best=Math.max(p.best,p.points);
    // Bank points from day one without advertising a menu that is still hidden.
    if (farmAccess(s)<UNLOCK.season) return;
    const r=rankOf(p.points);
    s.addFloatText(`赛季 +${p.points-before} 分 · ${r>rankOf(before)?'晋升'+RANKS[r]:i===0 && p.points-before>=WEEK_POINTS?'击退首领':t.name}`,-100,163,'#ffde86',17);
}
export function hatchProblem(s:Sim,i:number) {
    if (farmAccess(s)<UNLOCK.season) return `农场 Lv.${UNLOCK.season} 开放赛季手册`;
    if (!Number.isInteger(i) || !THEMES[i] || !(s.pass.birds & (1<<i))) return '尚未解锁培育资格';
    if (s.waveState==='over' || s.regrouping || s.awaitingReward) return '请先完成整备或结算';
    if (s.eggs.some(e=>e.edition===i))return '限定鸡正在孵化';
    if (s.chickens.some(c=>c.edition===i))return '每种限定鸡同时只能养一只';
    if (!s.freeBeds)return s.noBedHint;
    if(s.eggs.filter(e=>e.incubating).length>=s.currentIncubator.capacity)return '孵化器已满';
    return s.commonEggs.length?'':'需要 1 枚未入孵的普通蛋';
}
export function hatchEdition(s:Sim,i:number) {
    if(hatchProblem(s,i))return false;
    const e=s.commonEggs[0];
    e.edition=i;e.incubating=true;e.incTimer=0;e.incTotalTime=s.currentIncubator.hatchDuration;
    s.rookie.done|=1;
    return true;
}
