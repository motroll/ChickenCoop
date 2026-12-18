import type { Chicken } from './Types';
import type { CockKit } from './CockKit';
import type { Breed } from './Growth';

export type ArenaAction='arenaPost'|'arenaFight'|'arenaReturn';
export interface ArenaEntry {
    callSign:number; breed:Breed; talent?:Chicken['talent']; mutation?:Chicken['mutation'];
    love:number; waves:number; bosses:number; gear:number[]; skills:number[]; tactic:number;
}
export interface ArenaOrder {day:number;own:number;attack:number;entry?:ArenaEntry;}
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
    self?:{revision:number;entry:ArenaEntry;fought?:string[];returned?:string[];claims?:string[];reports?:ArenaReport[]};
}
export function arenaEntry(bird:Chicken,kit:CockKit,tactic:number):ArenaEntry|undefined {
    if(!bird||bird.type!=='adult')return;
    return {callSign:bird.callSign??0,breed:bird.breed,talent:bird.talent,mutation:bird.mutation,love:bird.love||0,
        waves:Math.min(125,bird.history?.waves||0),bosses:Math.min(10,bird.history?.bosses||0),
        gear:kit.slots.map((id,i)=>{
            const p=kit.parts.find(x=>x.id===id&&x.slot===i);
            return p?p.grade+1:0;
        }),skills:kit.skills.slice(),tactic};
}
const bounded=(n:number,max:number)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
export function validOrder(action:string,o?:ArenaOrder){
    if(!o||!bounded(o.day,100000000)||!bounded(o.own,Number.MAX_SAFE_INTEGER)||!bounded(o.attack,2))return false;
    const e=o.entry;
    if(action!=='arenaPost')return (action==='arenaFight'||action==='arenaReturn')&&!e;
    return !!e&&bounded(e.callSign,255)&&['common','gold','rainbow','diamond'].includes(e.breed)&&bounded(e.love,100)&&bounded(e.waves,125)
        &&bounded(e.bosses,10)&&bounded(e.tactic,2)&&Array.isArray(e.gear)&&e.gear.length===4&&e.gear.every(n=>bounded(n,3))
        &&Array.isArray(e.skills)&&e.skills.length<=2&&new Set(e.skills).size===e.skills.length&&e.skills.every(n=>bounded(n,3))
        &&(!e.talent||['brave','prolific','mother','fortune','phoenix','lucky'].includes(e.talent))
        &&(!e.mutation||['king','fighter','fortune','phoenix','thunder','frost'].includes(e.mutation));
}
export function arenaBlock(board:ArenaBoard,id:string,revenge:boolean){
    const a=board.self;
    if(!a)return '请先发布自己的防守阵容';
    if(!board.remaining)return '今日挑战次数已用完';
    if(revenge)return !a.claims?.includes(id)?'没有复仇机会':a.returned?.includes(id)?'今天已复仇，明天再战':'';
    return a.fought?.includes(id)?'今天已经挑战过这家庄园':'';
}
