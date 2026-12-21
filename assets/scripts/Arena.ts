import type { Chicken } from './Types';
import type { Breed } from './Growth';

export type ArenaAction='arenaPost'|'arenaFight'|'arenaReturn';
export interface ArenaEntry {
    callSign:number; breed:Breed; talent?:Chicken['talent']; mutation?:Chicken['mutation']; trait?:0|1|2;
    love:number; waves:number; bosses:number; gear:number[]; skills:number[]; tactic:number;
}
export interface ArenaBird extends Omit<ArenaEntry,'gear'|'skills'|'tactic'> {id:string;}
export interface ArenaInventory {
    training:number;birds:ArenaBird[];parts:{id:string;grade:number}[];skills:number[];
}
export interface ArenaPick {bird:string;parts:string[];skills:number[];}
export interface ArenaOrder {
    day:number;own:number;attack:number;actor?:string;training?:number;pick?:ArenaPick;
    entry?:ArenaEntry; // v1 pending saves only; never submit an offline snapshot.
}
export interface ArenaReport {
    rival:string; at:number; home:boolean; return:boolean; won:boolean; gain:number;
    names:[number,number]; breeds:[Breed,Breed]; tactics:[number,number]; frames:[number,number][];
}
export interface ArenaRow {
    id:string; name:string; breed:Breed; power:number; points:number; wins:number;
    revision:number; tier:string; next:number; champion?:number;
}
export interface ArenaBoard {
    season:number; ends:number; remaining:number; rows:ArenaRow[];
    inventory?:ArenaInventory;
    self?:{pick:ArenaPick;training:number;revision:number;entry:ArenaEntry;fought?:string[];returned?:string[];claims?:string[];reports?:ArenaReport[]};
}
// Upgrade equipped slots when the server grants better gear; preserve empty slots.
export function preparePick(inv:ArenaInventory,previous?:ArenaPick):ArenaPick {
    const bird=inv.birds.find(v=>v.id===previous?.bird)||inv.birds[0];
    return {bird:bird.id,parts:inv.parts.map((p,i)=>previous?.parts[i]===''?'':p.id),
        skills:previous?previous.skills.filter(id=>inv.skills.includes(id)):inv.skills.slice(0,2)};
}
const bounded=(n:number,max:number)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
export function validOrder(action:string,o?:ArenaOrder){
    if(!o||!bounded(o.day,100000000)||!bounded(o.own,Number.MAX_SAFE_INTEGER)||!bounded(o.attack,2))return false;
    if(o.actor!==undefined){
        if(typeof o.actor!=='string'||!/^\d{4,12}$/.test(o.actor)||o.entry!==undefined||!bounded(o.training,40))return false;
        const p=o.pick;
        if(action!=='arenaPost')return (action==='arenaFight'||action==='arenaReturn')&&p===undefined&&o.training===0;
        return !!p&&typeof p.bird==='string'&&p.bird.startsWith(o.actor+'/b')&&Array.isArray(p.parts)&&p.parts.length===4
            &&p.parts.every((v,i)=>typeof v==='string'&&(v===''||v.startsWith(o.actor+'/p'+i+'/')))
            &&Array.isArray(p.skills)&&p.skills.length<=2&&new Set(p.skills).size===p.skills.length&&p.skills.every(n=>bounded(n,3));
    }
    if(o.pick!==undefined||o.training!==undefined)return false;
    const e=o.entry;
    if(action!=='arenaPost')return (action==='arenaFight'||action==='arenaReturn')&&!e;
    return !!e&&bounded(e.callSign,255)&&['common','gold','rainbow','diamond'].includes(e.breed)&&bounded(e.love,100)&&bounded(e.waves,125)
        &&bounded(e.bosses,10)&&bounded(e.tactic,2)&&Array.isArray(e.gear)&&e.gear.length===4&&e.gear.every(n=>bounded(n,3))
        &&Array.isArray(e.skills)&&e.skills.length<=2&&new Set(e.skills).size===e.skills.length&&e.skills.every(n=>bounded(n,3))
        &&(!e.talent||['brave','prolific','mother','fortune','phoenix','lucky'].includes(e.talent))
        &&(!e.mutation||['king','fighter','fortune','phoenix','thunder','frost'].includes(e.mutation))
        &&(e.trait===undefined||bounded(e.trait,2));
}
export function arenaBlock(board:ArenaBoard,id:string,revenge:boolean){
    const a=board.self;
    if(!a)return '请先发布自己的防守阵容';
    if(!board.remaining)return '今日挑战次数已用完';
    if(revenge)return !a.claims?.includes(id)?'没有复仇机会':a.returned?.includes(id)?'今天已复仇，明天再战':'';
    return a.fought?.includes(id)?'今天已经挑战过这家庄园':'';
}
