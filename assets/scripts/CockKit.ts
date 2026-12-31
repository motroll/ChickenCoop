import { sys } from 'cc';
import type { Sim } from './Sim';
import { cycleStart } from './Cockfight';
import { farmAccess, UNLOCK } from './Rookie';

/**
 * 斗鸡改装：两次开锣之间的准备期里，用塔防掉落的材料给鸡做装备、学技能。
 * 结算时全部改装折算成金币返还 70%，装备本身清空，新周期重新攒。
 * 掉落按时间走：开局 2–3 分钟先给一个钩子，之后随机掉，等级越高越快，并且有等待保底与品类保底。
 */

export const KIT_KEY = 'coop-cock-kit-v2';
export const MATS = ['羽毛', '爪骨', '金羽'];
export const MAT_CAP = [12, 6, 3];
export const RETURN = [6, 12, 30];
export const SLOTS = ['冠', '爪', '甲', '靴'];
export const GRADES = ['普通', '精良', '传说'];
export const SKILLS = [
    { name: '猛啄', note: '开场第一击 ×1.8' },
    { name: '铁壁', note: '每 3 回合受伤 -40%' },
    { name: '挑衅', note: '对手命中 -10%' },
    { name: '浴血', note: '血量低于 30% 时伤害 +40%' },
];
/** 合成表：材料下标组合。 */
export const RECIPES = [
    { grade: 0, cost: [2, 0, 0], text: '2 羽毛' },
    { grade: 1, cost: [1, 1, 0], text: '1 羽毛 + 1 爪骨' },
    { grade: 2, cost: [0, 1, 1], text: '1 爪骨 + 1 金羽' },
];
/** 每件装备提供的四维加成，按品质放大。 */
const BASE: Record<number, [number, number, number, number]> = {
    0: [1, 0, 0, 3],   // 冠：斗志为主
    1: [4, 0, 0, 0],   // 爪：力量
    2: [0, 0, 5, 0],   // 甲：耐力
    3: [0, 3, 0, 0],   // 靴：速度
};
const MULT = [1, 1.7, 2.8];

export interface Part { id: number; slot: 0 | 1 | 2 | 3; grade: 0 | 1 | 2 }
export interface CockKit {
    cycle: number;
    mats: [number, number, number];
    parts: Part[];
    slots: (number | null)[];   // 4 个槽，存 Part.id
    skills: number[];           // 已学技能下标，最多 2 个
    next: number;               // 下一个 Part.id
}

const int = (n: unknown) => Number.isSafeInteger(n);
const cap = (n: number, max: number) => Math.min(max, Math.max(0, n));

export function emptyKit(now = Date.now()): CockKit {
    return { cycle: cycleStart(now), mats: [0, 0, 0], parts: [], slots: [null, null, null, null], skills: [], next: 1 };
}
export function validKit(k: Partial<CockKit> | null): k is CockKit {
    if (!k || !int(k.cycle) || !Array.isArray(k.mats) || k.mats.length !== 3) return false;
    if (!k.mats.every((n, i) => int(n) && (n as number) >= 0 && (n as number) <= MAT_CAP[i])) return false;
    if (!Array.isArray(k.parts) || !Array.isArray(k.slots) || k.slots.length !== 4 || !Array.isArray(k.skills)) return false;
    if (!k.skills.every(s => int(s) && (s as number) >= 0 && (s as number) < SKILLS.length) || new Set(k.skills).size !== k.skills.length || k.skills.length > 2) return false;
    const ids = new Set<number>();
    for (const p of k.parts) {
        if (!p || !int(p.id) || ![0, 1, 2, 3].includes(p.slot) || ![0, 1, 2].includes(p.grade) || ids.has(p.id)) return false;
        ids.add(p.id);
    }
    return k.slots.every(s => s === null || ids.has(s)) && int(k.next) && (k.next as number) > 0;
}
export function loadKit(now = Date.now()): CockKit {
    try {
        const raw = sys.localStorage.getItem(KIT_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<CockKit>;
            if (validKit(parsed)) return rollKit(parsed, now);
        }
    } catch { /* 坏档按空档处理 */ }
    return emptyKit(now);
}
export function saveKit(k: CockKit): void {
    try { sys.localStorage.setItem(KIT_KEY, JSON.stringify(k)); } catch { /* 只影响续玩 */ }
}
export function clearKit(): void {
    try { sys.localStorage.removeItem(KIT_KEY); } catch { /* 同上 */ }
}
/** 跨周期自动折算：新周期从空改装开始，返还金币由调用方结算。 */
export function rollKit(k: CockKit, now = Date.now()): CockKit {
    return k.cycle === cycleStart(now) ? k : emptyKit(now);
}
/** 读原始存档，不做跨周重置——结算需要先看到上一周的持有量。 */
export function peekKit(): CockKit | null {
    try {
        const raw = sys.localStorage.getItem(KIT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CockKit>;
        return validKit(parsed) ? parsed : null;
    } catch { return null; }
}
/** 周期切换时把上一个周期的改装折算成金币并清空，返回应返还的金币（无需返还返回 0）。 */
export function settleWeek(now = Date.now()): number {
    const old = peekKit();
    if (!old || old.cycle === cycleStart(now)) return 0;
    const payout = kitPayout(old);
    saveKit(emptyKit(now));
    return payout;
}
/** 折算金币：材料 + 成品 + 技能都计入，返还 70%。 */
export function kitValue(k: CockKit): number {
    const mats = k.mats[0] * RETURN[0] + k.mats[1] * RETURN[1] + k.mats[2] * RETURN[2];
    return mats + k.parts.length * 10 + k.skills.length * 15;
}
export const kitPayout = (k: CockKit) => Math.round(kitValue(k) * .7);

export function canCraft(k: CockKit, grade: number): boolean {
    const recipe = RECIPES[grade];
    return !!recipe && recipe.cost.every((n, i) => k.mats[i] >= n);
}
/** 合成随机部位的装备。材料不够返回 null。 */
export function craft(k: CockKit, grade: number, slot: 0 | 1 | 2 | 3): Part | null {
    if (!canCraft(k, grade) || !int(grade)) return null;
    const recipe = RECIPES[grade];
    recipe.cost.forEach((n, i) => { k.mats[i] = cap(k.mats[i] - n, MAT_CAP[i]); });
    const part: Part = { id: k.next++, slot, grade: grade as 0 | 1 | 2 };
    k.parts.push(part);
    return part;
}
export function equip(k: CockKit, id: number): boolean {
    const part = k.parts.find(p => p.id === id);
    if (!part) return false;
    k.slots[part.slot] = id;
    return true;
}
export function unequip(k: CockKit, slot: number): void {
    if (slot >= 0 && slot < k.slots.length) k.slots[slot] = null;
}
export function learn(k: CockKit, skill: number): boolean {
    if (!int(skill) || skill < 0 || skill >= SKILLS.length || k.skills.includes(skill) || k.skills.length >= 2) return false;
    if (k.mats[2] < 1) return false;
    k.mats[2]--;
    k.skills.push(skill);
    return true;
}
/** 装备带来的四维加成。 */
export function kitBonus(k: CockKit): [number, number, number, number] {
    const total: [number, number, number, number] = [0, 0, 0, 0];
    for (const id of k.slots) {
        const part = id === null ? undefined : k.parts.find(p => p.id === id);
        if (!part) continue;
        const base = BASE[part.slot];
        for (let i = 0; i < 4; i++) total[i] += Math.round(base[i] * MULT[part.grade]);
    }
    return total;
}
/**
 * 掉落节奏（按波次）：
 * - 第 4–7 波必出，先把玩法亮给新手看，四波刚好够合一件普通装备；
 * - 之后按「等级 + 波次」算概率，波次越高、等级越高掉得越勤；
 * - 连续多少波没掉就强制补一个（pityWaves），品类也有保底，避免脸黑永远合不出传说。
 */
const pace = { dryWaves: 0, dry: [0, 0, 0] as [number, number, number] };

/** 新手钩子：第 4 波开始，连续四波必掉。 */
export const HOOK_WAVES = [4, 7];
/** 等待保底：连续这么多波没掉就强制给一个，等级越高越短。 */
export const pityWaves = (level: number) => Math.max(3, 9 - Math.floor(level / 2));

/** 常规掉率：等级每级 +2%，波次每波 +0.8%，封顶 62%。 */
export function dropChance(level: number, wave: number): number {
    return Math.min(.62, .18 + level * .02 + wave * .008);
}

function pickMat(level: number, mats: [number, number, number]): number {
    const dry = pace.dry, full = mats.map((n, i) => n >= MAT_CAP[i]);
    if (!full[0] && !full[1] && dry[0] >= 4) return 1;
    if (level >= 5 && !full[2] && dry[0] + dry[1] >= 6) return 2;
    const r = Math.random();
    const want = level >= 5 && r < .10 ? 2 : r < .46 ? 1 : 0;
    if (!full[want]) return want;
    for (const m of [0, 1, 2]) if (!full[m]) return m;
    return -1;
}

/** 过波结算时调一次：先结算跨周期折算，再按波次发材料。 */
export function dropFromWave(sim: Sim, wave: number, level = sim.farm.level): void {
    // 跨周期时先把上个周期的改装折算给玩家，避免"没开面板就白扔"。
    const modal = sim.journey.event >= 0 || !!sim.journey.settlement || (wave >= 30 && wave % 5 === 0);
    const due = settleWeek();
    if (due > 0) {
        sim.gold += due;
        sim.addFloatText(`斗鸡改装折算 +${due}G`, modal ? 100 : -100, modal ? 228 : 118, '#ffe39a', 16);
    }
    const k = loadKit();
    if (k.mats.every((n, i) => n >= MAT_CAP[i])) { pace.dryWaves = 0; return; }

    const hook = wave >= HOOK_WAVES[0] && wave <= HOOK_WAVES[1];
    const pity = pace.dryWaves + 1 >= pityWaves(level);
    if (!hook && !pity && Math.random() >= dropChance(level, wave)) {
        pace.dryWaves++;
        return;
    }
    const mat = pickMat(level, k.mats);
    if (mat < 0) return;
    k.mats[mat] = cap(k.mats[mat] + 1, MAT_CAP[mat]);
    saveKit(k);
    pace.dryWaves = 0;
    for (let i = 0; i < 3; i++) pace.dry[i] = i === mat ? 0 : pace.dry[i] + 1;
    if (hook) {
        const tip = farmAccess(sim) < UNLOCK.cock
            ? `掉了一枚${MATS[mat]} · 农场 Lv.${UNLOCK.cock} 开放斗鸡改装`
            : `掉了一枚${MATS[mat]} · 农场抽屉里能改装斗鸡`;
        sim.addFloatText(tip, modal ? -360 : -100, modal ? 228 : 140, '#ffd27a', 16);
    } else {
        sim.addFloatText(`斗鸡材料 · ${MATS[mat]} ${k.mats[mat]}/${MAT_CAP[mat]}`, modal ? -360 : -100, modal ? 228 : 132, '#ffd27a', 15);
    }
}
/** 只给测试用：把掉落节奏重置到开局状态。 */
export function resetDropPace(): void {
    pace.dryWaves = 0; pace.dry = [0, 0, 0];
}