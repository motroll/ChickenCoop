import type { Sim } from './Sim';
import type { Farm } from './Growth';
import type { Mutation } from './Adventure';
import type { TowerType } from './Types';
import { CONFIG } from './Config';

export const PROJECTS = {
    nursery: {name:'育雏房', levels:[6,14,22], prices:[180,480,980]},
    pasture: {name:'牧场', levels:[10,18,26], prices:[320,760,1460]},
};
export type Project = keyof typeof PROJECTS;
export const SPECIALTY = 9, MASTERY = 21;
export const RECIPES: {key:Mutation; level:number; cost:number; eggs:number}[] = [
    {key:'fortune',level:12,cost:320,eggs:3}, {key:'frost',level:12,cost:320,eggs:3},
    {key:'thunder',level:16,cost:480,eggs:4}, {key:'fighter',level:16,cost:480,eggs:4},
    {key:'phoenix',level:24,cost:1200,eggs:6}, {key:'king',level:30,cost:2000,eggs:8},
];
export const GUARDS = Object.keys(CONFIG.TOWERS) as TowerType[];
export type Job = 'vanguard'|'warden';
export const JOBS = {vanguard:'先锋', warden:'守备'};
export type Training = {type:TowerType; job:Job};
export function validTraining(p:Training, level:number) {
    return !!p && level>=SPECIALTY && GUARDS.includes(p.type) && (p.job==='vanguard' || p.job==='warden');
}
export function validProject(key:Project, rank:number, level:number) {
    return rank===0 || (Number.isInteger(rank) && rank>0 && PROJECTS[key].levels[rank-1]<=level);
}
export function validEstate(f:Farm) {
    return validProject('nursery',f.nursery,f.level) && validProject('pasture',f.pasture,f.level);
}
export function upgrade(s:Sim,key:Project,quotedRank:number) {
    if (!s.arranging || (key!=='nursery' && key!=='pasture')) return false;
    const rank=s.farm[key], spec=PROJECTS[key];
    if (quotedRank!==rank || !validProject(key,rank+1,s.farm.level) || s.gold<spec.prices[rank]) return false;
    const from=s.nestCapacity;
    s.gold-=spec.prices[rank];s.farm[key]++;
    if (key==='pasture') s.construction={start:s.sceneTime,from,to:s.nestCapacity,tier:s.farm.tier};
    return true;
}
// Only one species carries the pennant. Changing it never rewrites tower base stats.
export function train(s:Sim,p:Training|null) {
    if (!s.arranging || s.farm.level<SPECIALTY || (p!==null && !validTraining(p,s.farm.level))) return false;
    s.book.training=p ? {...p} : null;
    return true;
}
export function power(level:number) { return level>=MASTERY ? 22 : 15; }
export function armor(level:number) { return level>=MASTERY ? 35 : 25; }
export function recipeBlock(s:Sim,index:number) {
    const r=RECIPES[index];
    if (!Number.isInteger(index) || !r) return '请选择鸡种';
    if (s.farm.level<r.level) return `农场 Lv.${r.level} 开放`;
    if (!s.arranging) return '备战时可培育';
    if (s.eggs.some(e=>e.pedigree===r.key)) return '正在培育这只鸡';
    if (s.chickens.some(c=>c.mutation===r.key)) return '鸡群中已有该品种';
    if (!s.freeBeds) return s.noBedHint;
    if (s.eggs.filter(e=>e.incubating).length>=s.currentIncubator.capacity) return '孵化器已满';
    if (s.commonEggs.length<r.eggs) return `还差 ${r.eggs-s.commonEggs.length} 枚普通蛋`;
    if (s.gold<r.cost) return `还差 ${r.cost-s.gold}G`;
    return '';
}
export function breedRare(s:Sim,index:number) {
    if (recipeBlock(s,index)) return false;
    const r=RECIPES[index], [egg,...materials]=s.commonEggs.slice(0,r.eggs);
    s.gold-=r.cost;
    s.eggs=s.eggs.filter(e=>!materials.includes(e));
    egg.pedigree=r.key;egg.incubating=true;egg.incTimer=0;egg.incTotalTime=s.currentIncubator.hatchDuration;
    s.rookie.done|=1;
    return true;
}
