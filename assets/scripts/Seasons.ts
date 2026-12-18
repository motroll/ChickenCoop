import type { Enemy, Tower, TowerType } from './Types';
import { distSq } from './Utils';

export const SEASONS = [
    {name:'春', effect:'小鸡成长 +12%', color:'#ffbdae'},
    {name:'夏', effect:'鼓舞时获得 5 能量', color:'#aee47e'},
    {name:'秋', effect:'守住后多得 6G', color:'#ffbe63'},
    {name:'冬', effect:'提灯延长 1 秒', color:'#a9eaff'},
];
export const BOND_RADIUS=165;
export const BONDS: {pair:[TowerType,TowerType];name:string;effect:string;color:string}[] = [
    {pair:['popcorn','trap'],name:'田埂伏击',effect:'玉米对眩晕目标增伤 35%',color:'#ffce70'},
    {pair:['slingshot','tesla'],name:'雷翼巡防',effect:'雷云羊与巡空鸮对空增伤 12%',color:'#a5daff'},
    {pair:['frost','bull'],name:'踏霜破阵',effect:'铁角牛对减速目标增伤 15%',color:'#81f3d5'},
    {pair:['laser','fox'],name:'星火追猎',effect:'兔狐对半血以下精英、首领及虎狮增伤 10%',color:'#ffad8b'},
];
export function bondFor(type:TowerType) {return BONDS.find(b=>b.pair.includes(type))!;}
export function partner(type:TowerType) {
    const [a,b]=bondFor(type).pair;return type===a?b:a;
}
export function paired(t:Tower, towers:Tower[]) {
    const mate=partner(t.type);
    return towers.some(o=>o.type===mate && distSq(o,t)<=BOND_RADIUS*BOND_RADIUS);
}

export const ELITES = {
    iron:{name:'铁甲',effect:'普通伤害减免 35%',counter:'铁角牛破甲或赤尾狐穿透',color:'#a5d7ff'},
    rush:{name:'疾风',effect:'移动加快 32%',counter:'减速或眩晕可永久破除',color:'#78f6c6'},
    heart:{name:'回春',effect:'半血时回复 22% 生命一次',counter:'眩晕或冰冻时越过半血可阻止',color:'#ff9b98'},
};
export type Affix=keyof typeof ELITES;
export function isAffix(key:unknown):key is Affix {
    return typeof key==='string' && Object.prototype.hasOwnProperty.call(ELITES,key);
}
// Roll at dawn so the player can plan before the wave. Loading never rerolls the scout.
export function scout(wave:number):Affix|'' {
    const phase=wave%5;
    if (phase!==3 && !(wave>=7 && phase===2) && !(wave>=14 && phase===4)) return '';
    return (Object.keys(ELITES) as Affix[])[Math.floor(Math.random()*3)];
}
export function promote(e:Enemy,affix:Affix) {
    e.affix=affix;
    e.hp=e.maxHp=Math.round(e.maxHp*1.38);
    e.goldReward+=8;
}
