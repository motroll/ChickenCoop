import type { Sim } from './Sim';
import { farmAccess, UNLOCK } from './Rookie';
import { dayKey } from './Village';

// Beijing calendar. A new week begins on Monday; a clock rollback never reopens a payout.
const week = (day:number) => Math.floor((day + 3) / 7);
export const SCENES = ['原木小院','向日葵圃','锦鲤荷塘','风车麦田','狼王纪念园'];
export const PRICES = [0,1,4,9,0];
// Permanent, non-consecutive return milestones. -1 means no companion has been cared for yet.
export const REUNIONS=[{gift:'印章 ×1',stamps:1,ore:0},{gift:'星砂 ×1',stamps:0,ore:1},{gift:'星砂 ×2',stamps:0,ore:2}];
export function journal(now = Date.now()) {
    return { day:dayKey(now), reunionDay:-1, reunions:0, kills:0, waves:0, hatch:0, casts:0, claimed:0, stamps:0,
        hunted:false, trophy:false, scene:0, eggs:0, proceeds:0 };
}
export type Journal = ReturnType<typeof journal>;
export function unlocked(j:Journal, i:number) {
    return Number.isInteger(i) && i>=0 && i<SCENES.length && (i===4 ? j.trophy : j.stamps>=PRICES[i]);
}
export function validJournal(j:Journal) {
    const count=(n:number)=>Number.isSafeInteger(n) && n>=0;
    return !!j && [j.day,j.kills,j.waves,j.hatch,j.casts,j.claimed,j.stamps,j.eggs,j.proceeds].every(count)
        && count(j.reunions) && j.reunions<=REUNIONS.length
        && ((j.reunionDay===-1 && !j.reunions) || (count(j.reunionDay) && j.reunionDay<=j.day && j.reunionDay>=j.reunions))
        && j.claimed<=7 && typeof j.hunted==='boolean' && typeof j.trophy==='boolean' && (!j.hunted || j.trophy)
        && unlocked(j,j.scene) && j.eggs<=96 && j.proceeds<=180;
}
export function refresh(j:Journal, now=Date.now()) {
    const today=dayKey(now);
    if (today<=j.day) return false;
    if (week(today)>week(j.day)) j.hunted=false;
    j.day=today; j.kills=j.waves=j.hatch=j.casts=j.claimed=0;
    return true;
}
export function orders(j:Journal) {
    const variant=j.day%3;
    return [
        {title:'巡守田埂',icon:'weasel',text:'击退来敌',value:j.kills,goal:10+variant*2,gold:12},
        {title:'孵化新星',icon:'chick_common',text:'孵出小鸡',value:j.hatch,goal:1+variant%2,gold:16},
        variant===1 ? {title:'守夜好手',icon:'card_rally',text:'使用主动技能',value:j.casts,goal:2,gold:20}
            : {title:'平安归巢',icon:'hen_gold',text:'守住波次',value:j.waves,goal:3+variant,gold:20},
    ];
}
export function payable(j:Journal) {
    return orders(j).filter((o,i)=>o.value>=o.goal && !(j.claimed & (1<<i))).length;
}
export function claim(s:Sim,i:number,displayDay:number) {
    const j=s.journal;
    refresh(j);
    if (farmAccess(s)<UNLOCK.village || s.waveState==='over' || displayDay!==j.day || !Number.isInteger(i)) return false;
    const o=orders(j)[i];
    if (!o || o.value<o.goal || (j.claimed & (1<<i))) return false;
    j.claimed|=1<<i; j.stamps++; s.gold+=o.gold;
    return true;
}
export function hunt(s:Sim) {
    const j=s.journal; refresh(j);
    if (j.hunted) return false;
    j.hunted=j.trophy=true; j.stamps+=2;
    s.bag[10]++;
    s.addFloatText('本周首猎 · 史诗追风羽 + 2 枚印章',-100,133,'#ffe67a',19);
    return true;
}

// The village buys a small batch every half hour. Never advance the simulation, hatch eggs or grant card time.
export function consign(s:Sim,elapsed:number) {
    const rounds=Math.min(16,Math.floor(elapsed / 1800000));
    if (!(rounds>0) || s.waveState==='over' || !s.freeBeds) return;
    const hens=s.chickens.filter(c=>c.type==='adult');
    if (!hens.length) return;
    const j=s.journal;
    const limit=Math.min(6,hens.length,1+s.incubatorLevel+Math.floor(s.farm.nestLevel/2));
    const values=hens.map(c=>s.eggPrice(c.breed,c.talent)).sort((a,b)=>b-a);
    for (let n=0;n<rounds*limit && j.eggs<96;n++) {
        const price=values[n%limit];
        if (j.proceeds+price>180) break;
        j.eggs++; j.proceeds+=price;
    }
}
export function collect(s:Sim) {
    const j=s.journal;
    if (farmAccess(s)<UNLOCK.village || !j.proceeds || s.waveState==='over') return false;
    s.gold+=j.proceeds; j.proceeds=j.eggs=0;
    return true;
}
