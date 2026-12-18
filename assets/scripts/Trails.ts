import type { Arrival } from './WildPacks';
import type { Enemy } from './Types';

type Point={x:number;y:number};
export type Lane=Enemy['pathSide'];
export const HEIGHT_BONUS=16;
export const PAD_RADIUS=37;
// Branches share the entry and last two waypoints. Both telegraphs and movers use these points.
const layouts:[number,number,string,number][]=[
    [0,0,'',1], [-1,0,'林间小径',1], [0,1,'冰面滑道',1.28],
    [-1,1,'流沙浅滩',.78], [-1,-1,'熔岩热道',1.22], [1,-1,'顺风栈道',1.18],
];
export function buildTrails(index:number,roads:Point[][]) {
    const [left,right,name,speed]=layouts[index];
    const forks:{side:Lane;path:Point[];pad:Point}[]=[];
    [left,right].forEach((dir,side)=>{
        if (!dir) return;
        const main=roads[side], path=main.slice();
        path[2]={x:main[2].x,y:dir*107};path[3]={x:main[3].x,y:dir*126};
        const pad={x:(main[2].x+main[3].x)/2,y:-dir*124};
        forks.push({side:side?'right':'left',path,pad});
    });
    const direction=left && right?'两侧':left?'左路':'右路';
    const delta=Math.round((speed-1)*100);
    const hint=forks.length ? `${direction}${name}${delta ? ` · 地兽移速 ${delta>0?'+':''}${delta}%` : ''}  ｜  高台射程 +${HEIGHT_BONUS}%` : '';
    return {forks,speed,hint,all:roads.concat(forks.map(f=>f.path))};
}
type Trails=ReturnType<typeof buildTrails>;
export function onPad(trails:Trails,p:Point) {
    return trails.forks.some(({pad})=>(p.x-pad.x)**2+(p.y-pad.y)**2<=PAD_RADIUS**2);
}
export function forkFor(trails:Trails,lane:Lane) {return trails.forks.find(f=>f.side===lane);}
// Divert ordinary units, preserving scripted lanes, escorts, special roles and boss timing.
export function splitBatch(queue:Arrival[],start:number,trails:Trails) {
    if (!trails.forks.length) return;
    let count=0,next=0;
    for (let i=start;i<queue.length;i++) {
        const p=queue[i];
        if (p.kind==='wolf' && p.maneuver) continue; // Follow its pack mate, never a different fork.
        if (p.lane || p.role || p.affix || p.escort || p.kind.startsWith('eagle') || p.kind.endsWith('_boss')) continue;
        if (count++%3===1) p.fork=trails.forks[next++%trails.forks.length].side;
    }
}
