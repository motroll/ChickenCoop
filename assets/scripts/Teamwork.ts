import type { Sim } from './Sim';
import type { Enemy, Tower, TowerType } from './Types';
import { CONFIG } from './Config';
import { distSq } from './Utils';
import { nickname } from './FarmLife';
import { endAssault } from './Maneuvers';

export const TEAM_LEVEL=3;
export const WALL_WIDTH=45;
export const TEAMS = [
    {pair:['bull','bull'],name:'铁壁防线',radius:230,color:'#60e2c3',effect:'两牛及防线内的护卫减伤 35%'},
    {pair:['frost','tesla'],name:'冰雷连锁',radius:165,color:'#78eaff',effect:'雷击引爆霜印，冻结时威力翻倍，每 3 秒一次'},
    {pair:['trap','laser'],name:'猎杀阵型',radius:165,color:'#ffac78',effect:'兔优先追击被蛙定身的敌人，增伤 25%'},
    {pair:['slingshot','slingshot'],name:'空中禁区',radius:230,color:'#ffda77',effect:'识破鹰王分影，合击同一只鹰打断俯冲'},
] as const;
export type Team=typeof TEAMS[number];
type Point={x:number;y:number};
export function teamFor(type:TowerType) { return TEAMS.find(b=>b.pair[0]===type || b.pair[1]===type); }
export function teammate(b:Team,type:TowerType) { return b.pair[0]===type?b.pair[1]:b.pair[0]; }
export function partners(s:Sim,type:TowerType,at:Point,exclude?:Tower) {
    const team=teamFor(type);
    if (!team || s.farm.level<TEAM_LEVEL || exclude?.dazed) return [];
    const mate=teammate(team,type);
    return s.towers.filter(p=>p!==exclude && !p.dazed && p.type===mate && distSq(p,at)<=team.radius**2);
}
// A strip, not two circles. Crossing several strips does not multiply protection.
export function insideWall(a:Point,b:Point,p:Point) {
    const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
    const dot=(p.x-a.x)*dx+(p.y-a.y)*dy;
    return length>0 && dot>=0 && dot<=length && ((p.x-a.x)*dy-(p.y-a.y)*dx)**2<=WALL_WIDTH**2*length;
}
export function shielded(s:Sim,p:Point,exclude?:Tower) {
    if (s.farm.level<TEAM_LEVEL) return false;
    const bulls=s.towers.filter(t=>t!==exclude && t.type==='bull' && !t.dazed);
    for (let i=0;i<bulls.length;i++) for (let j=0;j<i;j++) {
        const a=bulls[i],b=bulls[j];
        if (distSq(a,b)<=TEAMS[0].radius**2 && insideWall(a,b,p)) return true;
    }
    return false;
}
export function primed(s:Sim,t:Tower,id?:number) {
    if (!id || t.dazed || s.farm.level<TEAM_LEVEL) return false;
    const team=teamFor(t.type);
    if (!team) return false;
    const mate=teammate(team,t.type);
    return s.towers.some(o=>o!==t && o.id===id && o.type===mate && !o.dazed && distSq(t,o)<=team.radius**2);
}
export function intercept(s:Sim,e:Enemy,id:number) {
    if (e.kind!=='eagle' || !e.assault || s.farm.level<TEAM_LEVEL) return;
    const owl=s.towers.find(t=>t.id===id && t.type==='slingshot' && !t.dazed);
    if (!owl) return;
    // Shots from a distant third owl must not displace a valid first hit.
    const hits=e.interceptedBy || (e.interceptedBy=[]);
    if (!hits.some(other=>primed(s,owl,other))) {
        if (!hits.includes(id)) hits.push(id);
        return;
    }
    s.reports.current.interrupts++;
    endAssault(s,e);
    e.stunTimer=Math.max(e.stunTimer,.85);
    s.teamCue(TEAMS[3],e,44);
}
export function discharge(s:Sim,t:Tower,e:Enemy,damage:number) {
    if (t.surgeWait || !primed(s,t,e.rime?.id)) return;
    t.surgeWait=3;
    const power=Math.round(damage*(e.frozen?1.1:.55));
    s.teamCue(TEAMS[1],e,95);
    for (const v of s.enemies) if (!v.dead && !v.dig && distSq(v,e)<=95**2) {
        delete v.rime;
        s.applyDamage(v,power,false,false,'tesla');
    }
}
export function flockLeader(s:Sim) {
    return s.chickens.filter(c=>c.type==='adult' && c.love>=20)
        .sort((a,b)=>b.love-a.love || Number(!!b.breeder)-Number(!!a.breeder) || a.id-b.id)[0];
}
export function counterattack(s:Sim) {
    if (s.book.countered || s.farm.level<TEAM_LEVEL || s.coopHp<=0 || s.coopHp*4>s.coopMaxHp) return;
    const lead=flockLeader(s);
    if (!lead) return;
    const home=CONFIG.COOP_POS;
    const victims=s.enemies.filter(e=>!e.dead && !e.dig && distSq(e,home)<=210**2)
        .sort((a,b)=>distSq(a,home)-distSq(b,home));
    if (!victims.length) return;
    s.book.countered=true;
    s.reports.current.rescuer=lead.callSign;
    lead.history.counters=(lead.history.counters || 0)+1;
    const flock=[lead,...s.chickens.filter(c=>c!==lead && c.type==='adult')].slice(0,6);
    flock.forEach((c,i)=>{
        const target=victims[i%victims.length];
        s.motions.set(c.id,{key:'charge',age:0,tx:target.x+(i%3-1)*14,ty:target.y,duration:.82+i*.064});
    });
    s.addFloatText(`${nickname(lead)}带队 · 绝地反击`,home.x,home.y+125,'#ffe78a',21);
    const power=Math.round((85+14*s.wave)*(1+flock.length*.1+lead.love/200));
    for (const e of victims) {
        e.stunTimer=Math.max(e.stunTimer,1.2);
        s.applyDamage(e,power);
    }
}
