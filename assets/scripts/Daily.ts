import { dayKey } from './Village';
import { Card, CARDS } from './Album';
import type { Sim } from './Sim';

/**
 * 每日回流：连续登录的阶梯奖励 + 三件日常契约。
 * 这里只放数据与结算，界面在 DailyView。所有计数按 dayKey 零点切换。
 */
export interface Daily {
    day: number;
    streak: number;
    best: number;
    total: number;
    login: number;   // 今日登录礼是否已领
    seen: number;    // 今日是否已看过面板
    waves: number;
    eggs: number;
    social: number;
    cock: number;
    got: number;     // 今日已领的契约条数，按顺序 0..3
}

export const CONTRACTS = [
    { key: 'waves', need: 5, name: '守住 5 波', note: '主线或无尽', gold: 15, stamps: 0 },
    { key: 'eggs', need: 1, name: '孵出 1 只小鸡', note: '等鸡蛋出壳', gold: 10, stamps: 0 },
    { key: 'social', need: 1, name: '邻里互动 1 次', note: '去村庄点个赞', gold: 0, stamps: 1 },
] as const;

export function rewardText(c: typeof CONTRACTS[number]) {
    return c.gold ? `金币 ×${c.gold}` : `村庄印章 ×${c.stamps}`;
}

// 登录只发可存放的道具，避免直接改变开场金币、跳过新手等待。
const card = (key: Card) => ({ key, note: CARDS[key].name, icon: 'yard/card_' + key });
export const STREAK = [card('mend'), card('rally'), card('purse'), card('trap'),
    card('steal'), card('frost'), card('golden')];

export function makeDaily(now = Date.now()): Daily {
    return { day: dayKey(now), streak: 1, best: 1, total: 1, login: 0, seen: 0,
        waves: 0, eggs: 0, social: 0, cock: 0, got: 0 };
}

export function validDaily(d: Daily): boolean {
    const n = (v: number, hi = 1e7) => Number.isSafeInteger(v) && v >= 0 && v <= hi;
    return !!d && [d.day, d.streak, d.best, d.total, d.login, d.seen, d.waves, d.eggs, d.social, d.cock].every(v => n(v))
        && n(d.got, CONTRACTS.length) && d.streak >= 1 && d.best >= d.streak && d.total >= d.best
        && d.login <= 1 && d.seen <= 1
        && CONTRACTS.every((c, i) => i >= d.got || d[c.key] >= c.need);
}

/** 跨天时结算：连续则续上，断了只回落到第 1 天，不清空已有奖励。 */
export function refreshDaily(s: Sim, now = Date.now()): boolean {
    const d = s.daily, day = dayKey(now);
    if (day <= d.day) return false;
    const gap = day - d.day;
    d.streak = gap === 1 ? d.streak + 1 : 1;
    d.best = Math.max(d.best, d.streak);
    d.total++;
    d.day = day;
    d.login = 0; d.seen = 0; d.waves = 0; d.eggs = 0; d.social = 0; d.cock = 0; d.got = 0;
    return true;
}

export function streakPrize(streak: number) {
    return STREAK[(Math.max(1, streak) - 1) % STREAK.length];
}

// The Today panel deliberately points at one next action instead of listing every system.
// It is derived entirely from the existing login and ordered contract state.
export function todayTask(d: Daily): string {
    if (!d.login) return `先领连签礼 · ${streakPrize(d.streak).note}`;
    if (d.got >= CONTRACTS.length) return '今日三件事已完成 · 明天再来';
    const c = CONTRACTS[d.got];
    return `${c.name} · ${Math.min(c.need, d[c.key])}/${c.need}`;
}

export function focusTask(d: Daily, passDay: number, festival?: { total: number; goal: number; paid: boolean }): string {
    if (passDay === 7 && d.login && festival && festival.total >= festival.goal && !festival.paid) return '领取丰收节 +12 米';
    return todayTask(d);
}

export function tomorrowPrizeText(d: Daily): string {
    return `明日连签礼 · ${streakPrize(d.streak + 1).note}`;
}

export function readyCount(d: Daily): number {
    let i = d.got;
    while (i < CONTRACTS.length && d[CONTRACTS[i].key] >= CONTRACTS[i].need) i++;
    return i - d.got + (d.login ? 0 : 1);
}

export function noteWave(s: Sim) { refreshDaily(s); s.daily.waves++; }
export function noteEgg(s: Sim) { refreshDaily(s); s.daily.eggs++; }
export function noteSocial(s: Sim) { refreshDaily(s); s.daily.social = 1; }
export function noteCock(s: Sim) { refreshDaily(s); s.daily.cock++; }

// 只回滚本次领取触及的数据，保留同时发生的跨日刷新和战斗状态。
export function claimDaily(s: Sim, displayedDay: number, which: number | 'login', save: () => boolean): string {
    refreshDaily(s);
    const d = s.daily, a = s.album;
    if (d.day !== displayedDay || d.day !== dayKey(Date.now())) return '日期已变，请确认今日奖励';
    if (which === 'login') {
        if (d.login) return '今天的登录礼已经领过了';
        const { key, note } = streakPrize(d.streak);
        const newCard = !a.found.includes(key);
        d.login = 1;
        a.bag[key]++; a.unread++;
        if (newCard) a.found.push(key);
        if (save()) return note + '已放入卡册';
        d.login = 0;
        a.bag[key]--; a.unread--;
        if (newCard) a.found.pop();
    } else {
        if (d.got === CONTRACTS.length) return '今日契约已经领完';
        if (which !== d.got) return '请按顺序领取';
        const c = CONTRACTS[which];
        if (d[c.key] < c.need) return `还没完成：${c.name}`;
        d.got++;
        s.gold += c.gold;
        s.journal.stamps += c.stamps;
        if (save()) return '已领 ' + rewardText(c);
        d.got--;
        s.gold -= c.gold;
        s.journal.stamps -= c.stamps;
    }
    return '未能保存，请重试';
}
