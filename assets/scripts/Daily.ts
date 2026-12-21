import { dayKey } from './Village';
import { Card, CARDS } from './Album';
import { OPEN_DAY, period } from './HarvestPass';
import type { Sim } from './Sim';

/**
 * 每日回流：连续登录的阶梯奖励 + 三件日常契约。
 * 计数按北京时间 dayKey 切换；连续天数只在真正领取登录礼时增长。
 */
export interface Daily {
    day: number;
    streak: number;
    best: number;
    total: number;
    login: number;
    seen: number;
    waves: number;
    eggs: number;
    social: number;
    cock: number;
    got: number;
    lastSign: number;     // 最近签到的北京时间日期，-1 表示尚未签到
    makeupSeason: number; // 上次使用补签的丰收赛季，-1 表示尚未用过
}

export const CONTRACTS = [
    { key: 'waves', need: 5, name: '守住 5 波', note: '主线或无尽', gold: 15, stamps: 0 },
    { key: 'eggs', need: 1, name: '孵出 1 只小鸡', note: '等鸡蛋出壳', gold: 10, stamps: 0 },
    { key: 'social', need: 1, name: '邻里互动 1 次', note: '去村庄点个赞', gold: 0, stamps: 1 },
] as const;

export function rewardText(c: typeof CONTRACTS[number]) {
    return c.gold ? `金币 ×${c.gold}` : `村庄印章 ×${c.stamps}`;
}

const card = (key: Card) => ({ key, note: CARDS[key].name, icon: 'yard/card_' + key });
export const STREAK = [card('mend'), card('rally'), card('purse'), card('trap'),
    card('steal'), card('frost'), card('golden')];

export function makeDaily(now = Date.now()): Daily {
    const day = dayKey(now);
    return { day, streak: 0, best: 0, total: 0, login: 0, seen: 0,
        waves: 0, eggs: 0, social: 0, cock: 0, got: 0,
        lastSign: -1, makeupSeason: -1 };
}

// 旧版在打开游戏时已计入当天。保留计数和待领卡片，领取时不再多加一天。
export function migrateDaily(d: Daily) {
    if (d.streak === 0 && d.login === 1) {
        d.streak = 1;
        d.best = Math.max(1, d.best);
        d.total = Math.max(1, d.total);
        d.lastSign = d.day;
    }
    if (d.lastSign === undefined) d.lastSign = d.streak > 0 ? d.day : -1;
    if (d.makeupSeason === undefined) d.makeupSeason = -1;
}

const season = (day: number) => period(Math.max(OPEN_DAY, day));
export function dailyNeedsAttention(d: Daily): boolean { return d.login === 0; }

export function canMakeup(d: Daily): boolean {
    return !d.login && d.streak > 0 && d.day - d.lastSign === 2 && d.makeupSeason < season(d.day);
}

export function validDaily(d: Daily): boolean {
    const n = (v: number, hi = 1e7) => Number.isSafeInteger(v) && v >= 0 && v <= hi;
    return !!d && [d.day, d.streak, d.best, d.total, d.login, d.seen, d.waves, d.eggs, d.social, d.cock].every(v => n(v))
        && (d.lastSign === -1 || n(d.lastSign, d.day))
        && (d.makeupSeason === -1 || n(d.makeupSeason, season(d.day)))
        && (!d.login || (d.lastSign === d.day && d.streak > 0))
        && (!d.streak || (d.lastSign >= 0 && (d.day - d.lastSign <= 1 || canMakeup(d))))
        && n(d.got, CONTRACTS.length) && d.best >= d.streak && d.total >= d.best
        && d.login <= 1 && d.seen <= 1
        && CONTRACTS.every((c, i) => i >= d.got || d[c.key] >= c.need);
}

/** 无论昨天是否打开过游戏，都从上次实际签到算起。 */
export function refreshDaily(s: Sim, now = Date.now()): boolean {
    const d = s.daily, day = dayKey(now);
    if (day <= d.day) return false;
    d.day = day;
    d.login = 0; d.seen = 0; d.waves = 0; d.eggs = 0; d.social = 0; d.cock = 0; d.got = 0;
    if (day - d.lastSign > 1 && !canMakeup(d)) d.streak = 0;
    return true;
}

export function streakPrize(streak: number) {
    return STREAK[(Math.max(1, streak) - 1) % STREAK.length];
}

// 待补签时可免费从首日领取，补签后再按续上的天数展示今日奖励。
export function rewardDay(d: Daily): number {
    if (d.lastSign === d.day) return d.streak;
    return canMakeup(d) ? 1 : d.streak + 1;
}

export function todayTask(d: Daily): string {
    if (!d.login) return `尚未签到 · 今天可领 ${streakPrize(rewardDay(d)).note}`;
    if (d.got >= CONTRACTS.length) return '今日三件事已完成 · 明天再来';
    const c = CONTRACTS[d.got];
    return `${c.name} · ${Math.min(c.need, d[c.key])}/${c.need}`;
}

export function focusTask(d: Daily, passDay: number, festival?: { total: number; goal: number; paid: boolean }): string {
    if (passDay === 7 && d.login && festival && festival.total >= festival.goal && !festival.paid) return '领取丰收节 +12 米';
    return todayTask(d);
}

export function tomorrowPrizeText(d: Daily): string {
    return `明日连签礼 · ${streakPrize(rewardDay(d) + 1).note}`;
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

export function claimDaily(s: Sim, displayedDay: number, which: number | 'login' | 'makeup', save: () => boolean): string {
    refreshDaily(s);
    const d = s.daily, a = s.album;
    if (d.day !== displayedDay || d.day !== dayKey(Date.now())) return '日期已变，请确认今日奖励';
    if (which === 'makeup') {
        if (!canMakeup(d)) return '当前无需补签';
        if (s.journal.stamps < 1) return '村庄印章不足';
        const before = { ...d };
        // 只补昨天的连续记录，不重发昨天的卡。今天的登录礼仍单独领取。
        s.journal.stamps--;
        d.makeupSeason = season(d.day);
        d.lastSign = d.day - 1;
        d.streak++; d.total++;
        d.best = Math.max(d.best, d.streak);
        if (save()) return `已补签 · 连续 ${d.streak} 天`;
        Object.assign(d, before);
        s.journal.stamps++;
    } else if (which === 'login') {
        if (d.login) return '今天的登录礼已经领过了';
        const before = { ...d };
        d.streak = rewardDay(d);
        if (d.lastSign !== d.day) d.total++;
        d.lastSign = d.day;
        d.best = Math.max(d.best, d.streak);
        d.login = 1;
        const { key, note } = streakPrize(d.streak);
        const newCard = !a.found.includes(key);
        a.bag[key]++; a.unread++;
        if (newCard) a.found.push(key);
        if (save()) return note + '已放入卡册';
        Object.assign(d, before);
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
