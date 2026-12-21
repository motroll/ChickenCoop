import { sys } from 'cc';
import type { Chicken } from './Types';
import { dayKey } from './Village';

/**
 * 斗鸡：每 3 天开一次锣的限时玩法。
 * 规则核心是"育种成果的定期体检"——同一套鸡，品种、天赋、变异、亲密度直接换算成战力，
 * 玩家在开锣日用 5 场比试验证自己这一段养得好不好。
 */

const DAY = 86400000;
export const COCK_KEY = 'coop-cock-v2';
export const COCK_PLAYS = 5;
export const COCK_CHEERS = 3;
/** 每 3 天一开锣：周期内第 3 天（dayKey % 3 === 2）整天可打。 */
export const CYCLE_DAYS = 3;
export const cycleOf = (now = Date.now()) => Math.floor(dayKey(now) / CYCLE_DAYS);
export const isOpenDay = (now = Date.now()) => dayKey(now) % CYCLE_DAYS === CYCLE_DAYS - 1;
export const cycleStart = (now = Date.now()) => cycleOf(now) * CYCLE_DAYS;

/** 距下一次开锣 00:00 还有多少毫秒；当天返回 0。 */
export function opensIn(now = Date.now()): number {
    if (isOpenDay(now)) return 0;
    const ahead = CYCLE_DAYS - 1 - dayKey(now) % CYCLE_DAYS;
    return (dayKey(now) + ahead) * DAY - 8 * 3600000 - now;
}
export function countdown(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 60000));
    const d = Math.floor(total / 1440), h = Math.floor(total % 1440 / 60), m = total % 60;
    return d ? `${d} 天 ${h} 小时后开锣` : h ? `${h} 小时 ${m} 分后开锣` : `${m} 分钟后开锣`;
}

export interface CockBook {
    cycle: number;
    plays: number;
    wins: number;
    streak: number;
    best: number;
    peak?:number; // 本轮最长连胜，历史纪录不参与本轮排名
    faced?:number[];
    pendingStreak?:number;
    last: number;   // 0 未打，1 最近一场胜，2 最近一场负
}
const int = (n: unknown) => Number.isSafeInteger(n);

export function validBook(b: Partial<CockBook> | null): b is CockBook {
    return !!b && int(b.cycle) && [b.plays, b.wins, b.streak, b.best, b.last].every(int)
        && (b.plays as number) >= 0 && (b.plays as number) <= COCK_PLAYS
        && (b.wins as number) >= 0 && (b.wins as number) <= (b.plays as number)
        && (b.pendingStreak===undefined || (int(b.pendingStreak)&&b.pendingStreak>=0&&b.pendingStreak<=b.wins!))
        && (b.peak===undefined || (int(b.peak)&&b.peak>=b.streak!&&b.peak<=b.wins!))
        && (b.faced===undefined || (Array.isArray(b.faced)&&b.faced.length<=b.plays!&&new Set(b.faced).size===b.faced.length
            && b.faced.every(id=>int(id)&&id>=1&&id<=12)))
        && (b.streak as number)<=b.wins! && (b.streak as number) >= 0 && (b.best as number) >= (b.streak as number)
        && (b.last as number) >= 0 && (b.last as number) <= 2;
}
export function emptyBook(now = Date.now()): CockBook {
    return { cycle: cycleStart(now), plays: 0, wins: 0, streak: 0, best: 0, last: 0 };
}
/** 跨周期自动重置：场次、连胜清空，历史最高连胜保留。 */
export function rollBook(b: CockBook, now = Date.now()): CockBook {
    const cycle = cycleStart(now);
    return b.cycle >= cycle ? b : { ...emptyBook(now),best:b.best };
}
export function loadBook(now = Date.now()): CockBook {
    try {
        const raw = sys.localStorage.getItem(COCK_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<CockBook>;
            if (validBook(parsed)) return rollBook(parsed, now);
        }
    } catch { /* 坏档按新档处理，不阻断玩法 */ }
    return emptyBook(now);
}
export function saveBook(b: CockBook): boolean {
    try { sys.localStorage.setItem(COCK_KEY, JSON.stringify(b));return true; } catch { return false; }
}
export function clearBook(): void {
    try { sys.localStorage.removeItem(COCK_KEY); } catch { /* 同上 */ }
}

// Reserve before the first exchange. Closing the process counts as a forfeit, never a free reroll.
export function reserveBout(book:CockBook,id:number,now=Date.now()):CockBook|undefined {
    if(!isOpenDay(now)||book.cycle!==cycleStart(now)||book.plays>=COCK_PLAYS||book.faced?.includes(id))return;
    const latest=loadBook(now);
    if(latest.cycle!==book.cycle||latest.plays!==book.plays||latest.wins!==book.wins||latest.streak!==book.streak)return;
    const next={...book,pendingStreak:book.streak,peak:book.peak??book.streak,plays:book.plays+1,streak:0,last:2,faced:[...(book.faced||[]),id]};
    if(validBook(next)&&saveBook(next))return next;
}
export function settleBout(reserved:CockBook,win:boolean){
    const current=loadBook((reserved.cycle+1)*DAY);
    if(current.pendingStreak===undefined||current.cycle!==reserved.cycle||current.plays!==reserved.plays
        ||current.faced?.slice(-1)[0]!==reserved.faced?.slice(-1)[0])return;
    const next={...current};delete next.pendingStreak;
    if(win){
        next.wins++;next.last=1;next.streak=current.pendingStreak+1;
        next.peak=Math.max(next.peak||0,next.streak);next.best=Math.max(next.best,next.streak);
    }
    if(!validBook(next)||!saveBook(next))return;
    return next;
}
export interface CockStats { power: number; speed: number; stamina: number; spirit: number }
const RANK: Record<string, number> = { common: 0, gold: 1, rainbow: 2, diamond: 3 };

/** 一只鸡的斗性来自品种、天赋、变异、战绩和亲密度，全部是已有的养成结果。 */
export function statsOf(c: Chicken, bonus?: [number, number, number, number]): CockStats {
    const b = RANK[c.breed] ?? 0;
    let power = 8 + b * 4, speed = 8 + b * 3, stamina = 10 + b * 4, spirit = 8 + b * 3;
    switch (c.talent) {
        case 'brave': power += 5; break;
        case 'prolific': stamina += 4; break;
        case 'fortune': spirit += 3; break;
        case 'mother': stamina += 3; spirit += 1; break;
        case 'lucky': spirit += 4; break;
        case 'phoenix': stamina += 5; spirit += 2; break;
        default: break;
    }
    // Chicken personality is a real cockfight bias, so two otherwise identical hens do not perform the same.
    switch (c.trait) {
        case 0: speed += 4; break;   // 胆小：先手与闪避
        case 1: stamina += 10; break; // 护雏：更能扛
        case 2: power += 5; break;   // 贪吃：啄击更重
    }
    switch (c.mutation) {
        case 'fighter': power += 8; break;
        case 'thunder': power += 4; speed += 3; break;
        case 'frost': speed += 5; break;
        case 'king': power += 6; stamina += 5; spirit += 5; break;
        case 'phoenix': stamina += 8; break;
        case 'fortune': spirit += 4; break;
        default: break;
    }
    const h = c.history;
    if (h) {
        power += Math.min(5, Math.floor((h.bosses || 0) / 2));
        spirit += Math.min(5, Math.floor((h.waves || 0) / 25));
    }
    const love = c.love || 0;
    spirit += love >= 100 ? 4 : love >= 50 ? 2 : 0;
    if (bonus) {
        power += bonus[0];
        speed += bonus[1];
        stamina += bonus[2];
        spirit += bonus[3];
    }
    return { power, speed, stamina, spirit };
}
/** 面板上展示的总战力，只用于排序和对手匹配。 */
export const might = (s: CockStats) => Math.round(s.power * 2 + s.speed * 1.5 + s.stamina * 1.2 + s.spirit * 1.3);

export interface Fighter { name: string; stats: CockStats; hp: number; max: number; trait?: number }
export type Tactic = 0 | 1 | 2;
export const TACTICS = ['猛攻', '稳守', '游斗'];
export const TACTIC_NOTE = ['伤害 +28%，命中 -8%', '受到伤害 -25%，自身伤害 -14%', '闪避 +12%'];

export function fighter(name: string, s: CockStats, trait?: number): Fighter {
    const max = Math.round(48 + s.stamina * 6);
    return { name, stats: s, hp: max, max, trait };
}

export interface LogLine { side: 0 | 1; text: string; kind: 'hit' | 'crit' | 'miss' | 'cheer' | 'trait' | 'end' }
export interface Duel {
    a: Fighter; b: Fighter;
    round: number;
    over: 0 | 1 | 2;   // 0 进行中，1 玩家胜，2 对手胜
    cheers: number;
    tactic: Tactic;
    foeTactic: Tactic; // 对手每场随机一个战术，避免固定套路被吃死
    skills: number[];  // 我方已学技能（CockKit.SKILLS 下标）
    lines: LogLine[];
    traitNotes: [boolean, boolean];
}

export function createDuel(a: Fighter, b: Fighter, skills: number[] = []): Duel {
    // 同一个 Fighter 对象可能被连着复用，开场必须回满血，否则第二场会被当成已倒下。
    a.hp = a.max;
    b.hp = b.max;
    return {
        a, b, round: 1, over: 0, cheers: COCK_CHEERS, tactic: 0,
        foeTactic: Math.floor(Math.random() * 3) as Tactic, skills, lines: [], traitNotes: [false, false],
    };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function hitChance(me: CockStats, foe: CockStats): number {
    return clamp(.74 + (me.speed - foe.speed) * .024, .48, .95);
}
export function rollDamage(me: CockStats, rnd: () => number): { dmg: number; crit: boolean } {
    const crit = rnd() < clamp(.05 + me.spirit * .012, .05, .34);
    const dmg = Math.round(me.power * 1.45 * (.86 + rnd() * .28) * (crit ? 1.8 : 1));
    return { dmg, crit };
}

function strike(d: Duel, side: 0 | 1, rnd: () => number): void {
    const me = side ? d.b : d.a, foe = side ? d.a : d.b;
    if (d.over || me.hp <= 0 || foe.hp <= 0) return;
    if (!d.traitNotes[side] && me.trait !== undefined && me.trait >= 0 && me.trait <= 2) {
        const cue = ['抢先闪身 · 速度 +4', '护住鸡群 · 耐力 +10', '贪吃蓄力 · 力量 +5'][me.trait];
        d.lines.push({ side, text: `${me.name} ${cue}`, kind: 'trait' });
        d.traitNotes[side] = true;
    }
    const mine = side === 0 ? d.tactic : d.foeTactic;
    const theirs = side === 0 ? d.foeTactic : d.tactic;
    // 猛攻降命中、游斗降对手命中，稳守的减伤在下面按"防守方"结算。
    let chance = hitChance(me.stats, foe.stats) - (mine === 0 ? .08 : 0) - (theirs === 2 ? .12 : 0);
    // 我方「挑衅」：对手命中率下降。
    if (side === 1 && d.skills.includes(2)) chance -= .10;
    if (rnd() > chance) {
        d.lines.push({ side, text: `${me.name} 扑空`, kind: 'miss' });
        return;
    }
    const rolled = rollDamage(me.stats, rnd);
    let dmg = rolled.dmg;
    if (mine === 0) dmg = Math.round(dmg * 1.28);
    if (mine === 1) dmg = Math.round(dmg * .86);
    if (theirs === 1) dmg = Math.round(dmg * .75);
    if (side === 0) {
        // 「猛啄」开场加成、「浴血」残血爆发。
        if (d.skills.includes(0) && d.round === 1) dmg = Math.round(dmg * 1.8);
        if (d.skills.includes(3) && d.a.hp <= d.a.max * .3) dmg = Math.round(dmg * 1.4);
    } else if (d.skills.includes(1) && d.round % 3 === 0) {
        // 「铁壁」只减自己挨的打，不能顺手削弱自己的输出。
        dmg = Math.round(dmg * .6);
    }
    foe.hp = Math.max(0, foe.hp - dmg);
    d.lines.push({ side, text: `${me.name} ${rolled.crit ? '重啄' : '啄中'} ${dmg}`, kind: rolled.crit ? 'crit' : 'hit' });
    if (foe.hp <= 0) {
        d.over = side === 0 ? 1 : 2;
        d.lines.push({ side, text: `${foe.name} 落败`, kind: 'end' });
    }
}

/** 一回合：速度快的先啄，双方各一次。 */
export function exchange(d: Duel, rnd: () => number = Math.random): void {
    if (d.over) return;
    const first: 0 | 1 = d.b.stats.speed > d.a.stats.speed ? 1 : 0;
    strike(d, first, rnd);
    if (!d.over) strike(d, first ? 0 : 1, rnd);
    d.round++;
}

/** 叫阵：一次必中的额外重击，每场 3 次。 */
export function cheer(d: Duel, rnd: () => number = Math.random): boolean {
    if (d.over || d.cheers <= 0) return false;
    d.cheers--;
    const rolled = rollDamage(d.a.stats, rnd);
    const dmg = Math.round(rolled.dmg * 1.5);
    d.b.hp = Math.max(0, d.b.hp - dmg);
    d.lines.push({ side: 0, text: `叫阵 · ${dmg}${rolled.crit ? ' 暴击' : ''}`, kind: 'cheer' });
    if (d.b.hp <= 0) {
        d.over = 1;
        d.lines.push({ side: 0, text: `${d.b.name} 落败`, kind: 'end' });
    }
    return true;
}

const RIVALS = ['邻村黑冠', '集市铁爪', '渡口赤羽', '山道独眼', '县城霸王'];

/** 对手按玩家已有战力匹配，连胜越高对手越硬，但始终打得动。 */
export function rival(level: number, plays: number, streak: number, seed = Math.random()): Fighter {
    const base = 9 + level * .8 + plays * 1.7 + Math.min(4, streak) * 1.1;
    let state = Math.floor(seed * 2147483647) || 7;
    const rnd = () => ((state = (state * 48271) % 2147483647) / 2147483647);
    const jitter = (n: number) => Math.max(4, Math.round(n * (.9 + rnd() * .24)));
    const name = RIVALS[Math.min(RIVALS.length - 1, plays)];
    return fighter(name, {
        power: jitter(base), speed: jitter(base * .82),
        stamina: jitter(base * .95), spirit: jitter(base * .7),
    });
}
export function challenger(name:string,id:number,score:number,level:number,book:CockBook): Fighter {
    // Stable for a given opponent and bout; preview and fight use the same draw.
    const seed=((book.cycle*131+id*701+book.plays*1433)%10007)/10007;
    const foe=rival(level,book.plays,book.streak,seed);
    const scale=.86+(score-30)/530;
    for(const k of ['power','speed','stamina','spirit'] as const)foe.stats[k]=Math.round(foe.stats[k]*scale);
    return fighter(name,foe.stats);
}
export const rewardGold = (wins: number) => 24 + wins * 8;