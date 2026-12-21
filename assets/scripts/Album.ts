import type { FarmCredit } from './FarmLedger';
import { validOrder } from './Arena';
import { watchPlan } from './Manor';
import { dayKey, Move, newDay, resolveMove, yard, Yard, Watchmate } from './Village';

export const CARDS = {
    steal: { name: '偷鸡卡', tag: '邻里', weight: 21, color: '#974735', tip: '15 秒潜入 · 失手赔米' },
    trap: { name: '逮贼卡', tag: '设防', weight: 18, color: '#315f83', tip: '扩大警戒区 · 赔米翻倍' },
    gift: { name: '拜访卡', tag: '互助', weight: 12, color: '#805337', tip: '送邻居 12 米 · 回礼 8 米' },
    purse: { name: '丰收卡', tag: '经营', weight: 13, color: '#80612b', tip: '本局立即获得 45 金币' },
    mend: { name: '巧匠卡', tag: '救急', weight: 14, color: '#226751', tip: '恢复 180 点鸡舍耐久' },
    frost: { name: '寒霜卡', tag: '控场', weight: 10, color: '#326582', tip: '当前敌人减速 60% · 8 秒' },
    rally: { name: '战鼓卡', tag: '反击', weight: 8, color: '#853e55', tip: '本波用完后再获一次鼓舞' },
    golden: { name: '金羽卡', tag: '珍稀', weight: 4, color: '#70528a', tip: '获得一只会产蛋的金鸡' },
};
export type Card = keyof typeof CARDS;
export const KEYS = Object.keys(CARDS) as Card[];
export const LIMIT = 8;
export const TITLES = ['篱笆新客', '田园熟客', '鸡舍管家', '金羽庄主', '邻里传奇'];
export function album(now: number) {
    const day = dayKey(now);
    const bots = ['麦穗家', '阿栗家', '风车家'].map((name, i) => yard('bot' + i, name, day));
    bots[1].trap = true;
    return { day, seconds: 0, next: 600, drops: 0, misses: 0, days: 0, fame: 0, used: 0, trial: 1,
        bag: { steal: 0, trap: 0, gift: 0, purse: 0, mend: 0, frost: 0, rally: 0, golden: 0 },
        found: [] as Card[], mine: yard('home', '我家', day), bots, visits: 0,
        credit:undefined as FarmCredit|undefined, drillWon:false, raidOre: 0, raidCards: 0, friends: [] as string[], pending: null as Move | null, token: '', unread: 0 };
}
export type Album = ReturnType<typeof album>;
// The existing farm badge should land on the actionable page when a theft is waiting.
// Page 2 already contains the footprint/revenge controls; this only changes the first tab.
export function albumLandingPage(a: Album): 0 | 2 {
    return a.mine.tracks?.length || a.mine.incidents?.length ? 2 : 0;
}
export function rank(a: Album): number { return Math.min(20, 1 + Math.floor(a.fame / 100)); }
export function title(a: Album): string { return TITLES[Math.floor(rank(a) / 5)]; }
export function spend(a: Album, key: Card) {
    a.bag[key]--; a.used++; a.fame += 4;
}
// 新手体验卡：首次开放村庄时自动到账 1 张，只能用在电脑庄园，用完不补、不随每日刷新恢复。
export function trialLeft(a: Album): number {
    const n = a.trial;
    if (n === undefined || n === null) return 1;
    return Number.isSafeInteger(n) && n > 0 ? 1 : 0;
}
export function useTrial(a: Album) {
    a.trial = Math.max(0, trialLeft(a) - 1); a.used++; a.fame += 4;
}
function draw(a: Album, random: () => number, social = false): Card {
    const pool: Card[] = social ? ['steal', 'trap'] : KEYS;
    let value = random() * pool.reduce((total, k) => total + CARDS[k].weight, 0);
    const key = pool.find(k => (value -= CARDS[k].weight) < 0) || pool[pool.length - 1];
    a.bag[key]++; a.drops++; a.unread++; a.misses = 0; a.fame += 5;
    if (!a.found.includes(key)) { a.found.push(key); a.fame += 10; }
    return key;
}
// 只使用前台实际经过的秒数；战斗倍速、重建和重新登录均不重置这个计时器。
export function tickAlbum(a: Album, seconds: number, now = Date.now(), random = Math.random, decor?:number[]): string {
    const today = dayKey(now);
    if (today > a.day) {
        a.day = today; a.seconds = 0; a.next = 600; a.drops = 0; a.misses = 0; a.visits = 0;
        [a.mine, ...a.bots].forEach(y => newDay(y, today));
        a.bots[1].trap = true;
    }
    a.seconds += seconds;
    const events: string[] = [];
    while (a.seconds + 1e-6 >= a.next && a.drops < LIMIT) {
        if (a.next === 600) {
            a.days++; a.fame += 10;
            events.push(CARDS[draw(a, random, true)].name, CARDS[draw(a, random)].name);
        } else if (a.misses === 2 || random() < .45) events.push(CARDS[draw(a, random)].name);
        else a.misses++;
        a.next += 120;
    }
    // 练习场来访在第 8、16、24 分钟，确保每天 10 分钟的玩家也能遇到一次来访；和真人鸡栏互不影响。
    while (a.visits < 3 && a.seconds >= 480 + 480 * a.visits) {
        const bot = a.bots[a.visits++];
        if(decor)a.mine.watch=watchPlan(decor);
        const result = resolveMove(bot, a.mine, { action: 'steal', target: a.mine.id, revision: a.mine.revision, seq: 0 }, random,Math.floor(now/1000));
        if (result.ok) events.push('练习场 · ' + a.mine.logs[0]);
    }
    return events.join('  ');
}
const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
function validAid(a?:Watchmate){
    return a===undefined || (!!a && typeof a.from==='string' && count(a.kind) && a.kind<8 && count(a.level) && a.level>=1 && a.level<=5);
}
function validYard(y: Yard) {
    return y && typeof y.name === 'string' && typeof y.id === 'string' && typeof y.trap === 'boolean'
        && validAid(y.aid) && [y.likes,y.stops,y.heists,y.harvest].every(v=>v===undefined||count(v))
        && (y.festivalPaid===undefined||typeof y.festivalPaid==='boolean')
        && [y.hens, y.rice, y.losses, y.revision, y.day].every(count) && y.hens >= 1
        && (y.incidents===undefined || (Array.isArray(y.incidents) && y.incidents.length<=2 && y.incidents.every(e=>
            e && validAid(e.aid) && typeof e.thief==='string' && count(e.at) && count(e.revision) && typeof e.trap==='boolean' && count(e.watch) && e.watch<6
            && (e.trail===undefined || (typeof e.trail==='string' && /^[a-q]{1,300}$/.test(e.trail))))))
        && (y.tracks === undefined || (Array.isArray(y.tracks) && y.tracks.length <= 2 && y.tracks.every(id => typeof id === 'string')))
        && [y.logs, y.visited].every(rows => Array.isArray(rows) && rows.every(k => typeof k === 'string'));
}
export function validAlbum(a: Album): boolean {
    return !!a && (a.drillWon===undefined || typeof a.drillWon==='boolean') && Array.isArray(a.friends) && a.friends.every(id => typeof id === 'string') && [a.raidOre, a.raidCards, a.day, a.next, a.drops, a.misses, a.days, a.fame, a.used, a.visits, a.unread].every(count)
        && a.next >= 600 && a.next <= 2880 && a.drops <= LIMIT && a.misses <= 2 && a.visits <= 3
        && Number.isFinite(a.seconds) && a.seconds >= 0 && a.bag && KEYS.every(k => count(a.bag[k]))
        && (a.trial === undefined || (Number.isSafeInteger(a.trial) && a.trial >= 0 && a.trial <= 1))
        && Array.isArray(a.found) && a.found.every(k => KEYS.includes(k)) && validYard(a.mine)
        && Array.isArray(a.bots) && a.bots.length === 3 && a.bots.every(validYard) && typeof a.token === 'string'
        && (a.credit===undefined || (!!a.credit && a.credit.token===a.token && count(a.credit.paid)
            && Array.isArray(a.credit.gear) && a.credit.gear.length===54 && a.credit.gear.every(count)
            && Array.isArray(a.credit.birds) && a.credit.birds.length===6 && a.credit.birds.every(count)))
        && (a.pending === null || (!!a.pending && count(a.pending.seq) && count(a.pending.revision)
            && (a.pending.hot===undefined || (a.pending.hot===true && a.pending.action==='revenge'))
            && (a.pending.trail===undefined || (a.pending.action==='steal' && typeof a.pending.trail==='string'
                && /^(?:!|[a-q]{1,300})$/.test(a.pending.trail)))
            && typeof a.pending.target==='string' && (a.pending.arena!==undefined
                ? a.pending.seq>0 && validOrder(a.pending.action,a.pending.arena)
                : ['farmGold','farmForge','farmHatch'].includes(a.pending.action)
                    ? a.pending.seq>0 && /^\d+$/.test(a.pending.target) && a.pending.revision>0
                    : ['steal','trap','gift','take','revenge','raid','like','aid'].includes(a.pending.action))));
}
