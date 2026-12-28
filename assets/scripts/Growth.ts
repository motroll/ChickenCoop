import { HEROES } from './FarmLife';
import { CONFIG } from './Config';
import { TowerType } from './Types';

export const BREEDS = {
    common: { name: '田园鸡', price: CONFIG.EGG_PRICE, color: '#fff8e7', wing: '#9f8060' },
    gold: { name: '金鸡', price: 8, color: '#ffda47', wing: '#ed8b24' },
    rainbow: { name: '彩虹鸡', price: 15, color: '#ff91c6', wing: '#9257e8' },
    diamond: { name: '钻石鸡', price: 30, color: '#89faff', wing: '#3188d2' },
};
export type Breed = keyof typeof BREEDS;
export const BREED_KEYS = Object.keys(BREEDS) as Breed[];
export const EVOLUTION: Record<TowerType, { name: string; skill: string }> = {
    trap: { name: '荆棘蛙王', skill: '同时定住周围地面敌人 2 秒' },
    popcorn: { name: '黄金玉米仔', skill: '每次额外攻击一名地面敌人' },
    slingshot: { name: '苍穹神鸮', skill: '命中后令飞行敌人减速 45%' },
    tesla: { name: '风暴雷云羊', skill: '闪电可跳到附近四名敌人' },
    frost: { name: '冰湖霜羽', skill: '冰霜扩大，减速提高到 50%' },
    bull: { name: '撼地铁牛', skill: '破甲延长至 5 秒并短暂眩晕' },
    fox: { name: '九尾灵狐', skill: '狐火散射至第二名敌人' },
    laser: { name: '星辉晶光兔', skill: '对生命不足一半的目标伤害翻倍' },
};
// A branch replaces the original Lv.3 skill. Lv.5 strengthens its defining effect.
export const ALTERNATE:typeof EVOLUTION = {
    trap:{name:'锁喉蛙',skill:'单体定身 3.5 秒并破甲'},
    popcorn:{name:'连发玉米',skill:'单发速射，攻速 +55%'},
    slingshot:{name:'穿云鸮',skill:'射程 +20%，伤害 +35%'},
    tesla:{name:'震雷羊',skill:'三段雷击，首目标短眩'},
    frost:{name:'凝霜鸭',skill:'小范围短冻，解冻后有抗性'},
    bull:{name:'盾卫铁牛',skill:'145 内替友军挡 85% 爪伤'},
    fox:{name:'追魂狐',skill:'追猎残血，半血下增伤 85%'},
    laser:{name:'破晓晶兔',skill:'射程 +20%，半血以上增伤 55%'},
};
export const MASTERY_SKILL:Record<TowerType,string> = {
    trap:'单体定身 4 秒并破甲', popcorn:'单发速射，攻速 +75%',slingshot:'射程 +20%，伤害 +55%',
    tesla:'三段雷击，首目标眩晕 0.6 秒',frost:'小范围冻结 0.8 秒',bull:'165 内替友军挡 85% 爪伤',
    fox:'追猎残血，半血下增伤 95%',laser:'射程 +20%，半血以上增伤 60%',
};
export const PERKS = {
    storm: { name: '雷暴 · 连闪', detail: '雷云羊多跳 2 个目标\n雨天 20% 追加落雷', category: '雷暴' },
    glacier: { name: '冰封 · 碎冰', detail: '霜羽鸭冻结 0.65 秒\n铁角牛碎冰伤害翻倍', category: '冰封' },
    wildfire: { name: '狐火 · 燎原', detail: '赤尾狐点燃目标 3 秒\n倒下时火焰传给近敌', category: '狐火' },
    flock: { name: '养鸡 · 众志', detail: '前 6 只成年鸡每只 +2% 伤害，之后每只 +1%\n全队最多 +18%', category: '养鸡' },
    savings: { name: '财富 · 生息', detail: '波末 5% 利息，最多 25G\n每 50G 伤害 +2%，最多 20%', category: '财富' },
    lastStand: { name: '绝境 · 背水', detail: '鸡舍耐久不高于 35% 时\n全队攻击速度 +40%', category: '绝境' },
    power: { name: '齐心协力', detail: '所有护卫伤害 +15%', category: '护卫' },
    range: { name: '瞭望高台', detail: '所有护卫范围 +10%', category: '护卫' },
    harvest: { name: '丰收季节', detail: '每枚蛋的售价 +3G', category: '经营' },
    warmth: { name: '温暖草窝', detail: '孵化与成长速度 +25%', category: '经营' },
    repair: { name: '匠人巧手', detail: '每波结束恢复 100 耐久', category: '鸡舍' },
    bounty: { name: '丰厚赏金', detail: '击退每名敌人多得 2G', category: '经营' },
};
export type Perk = keyof typeof PERKS;
export const PERK_KEYS = Object.keys(PERKS) as Perk[];
export const COOPS = [
    { level: 1, name: '茅草鸡窝' }, { level: 3, name: '花园鸡舍' },
    { level: 6, name: '双翼庄园' }, { level: 10, name: '皇冠庄园' },
    { level: 15, name: '石墙堡垒' }, { level: 20, name: '金羽城堡' },
];
export const coopTier = (level: number) => COOPS.filter(c => level >= c.level).length - 1;
export const MAX_LEVEL = 30;
export function xpFor(level: number): number { return 50 + (level - 1) * 15; }

export const LEGACY_COST=900;
export const PATHS=['未传承','丰收','育雏','修缮'];
export function validLegacy(level:number,best:number,xp:number,generation:number,path:number) {
    return [xp,generation,path].every(n=>Number.isSafeInteger(n) && n>=0) && path<PATHS.length
        && (level===MAX_LEVEL || xp===0) && generation<=Math.floor(xp/LEGACY_COST)
        && (generation===0 ? path===0 : path>0 && best>=30);
}
/** Kept when the coop is rebuilt; perks, chests and combat state belong to a run. */
export class Farm {
    bestLove = 0;
    service = HEROES.map(()=>0);
    legacyXP = 0;
    generation = 0;
    path = 0;
    /** Nursery build focus. Old saves default to the original damage route. */
    nurtureFocus: 'damage' | 'tempo' = 'damage';
    get reputation() { return this.legacyXP-this.generation*LEGACY_COST; }
    boost(path:number,generation=this.generation) {
        if (!path || !generation) return 0;
        const rank=Math.min(3,generation);
        return path===3 ? rank*15 : 4+rank*4;
    }
    get benefit() { return this.boost(this.path); }
    nursery = 0;
    pasture = 0;
    nestLevel = 1;
    incubatorLevel = 1;
    level = 1;
    xp = 0;
    bestWave = 0;
    hatched = 0;
    bosses = 0;
    discovered: Breed[] = ['common'];
    get tier(): number { return coopTier(this.level); }
    get hpBonus(): number { return (this.level - 1) * 30; }
    get goldBonus(): number { return (this.level - 1) * 5; }
    add(xp: number): number {
        const old = this.level;
        this.xp += xp;
        while (this.level < MAX_LEVEL && this.xp >= xpFor(this.level)) {
            this.xp -= xpFor(this.level);
            this.level++;
        }
        if (this.level === MAX_LEVEL) {
            this.legacyXP=Math.min(Number.MAX_SAFE_INTEGER,this.legacyXP+this.xp);
            this.xp=0;
        }
        return this.level - old;
    }
}

export function rollBreed(hatches: number, parent: Breed): Breed {
    // The first clutch is guaranteed a special chick. Rare eggs also improve the odds.
    const n = Math.random();
    if (n < .02) return 'diamond';
    if (n < .08) return 'rainbow';
    if (n < .23 || hatches === 0) return 'gold';
    if (parent !== 'common' && n < .43) return parent;
    return 'common';
}

export const STYLES: Perk[] = ['storm', 'glacier', 'wildfire', 'flock', 'savings', 'lastStand'];
export function rollPerks(owned: Partial<Record<Perk, number>> = {}, guards: TowerType[] = []): Perk[] {
    // Offer a usable new build alongside a repeatable perk and a wildcard.
    const needs: Partial<Record<Perk, TowerType>> = { storm: 'tesla', glacier: 'frost', wildfire: 'fox' };
    const pool = PERK_KEYS.filter(k => !STYLES.includes(k) || (!owned[k] && (!needs[k] || guards.includes(needs[k]!))));
    const result: Perk[] = [];
    const pick = (options: Perk[]) => {
        if (!options.length) return;
        const key = options[Math.floor(Math.random() * options.length)];
        result.push(key);
        pool.splice(pool.indexOf(key), 1);
    };
    pick(pool.filter(k => STYLES.includes(k)));
    pick(pool.filter(k => !STYLES.includes(k)));
    while (result.length < 3) pick(pool);
    return result;
}
