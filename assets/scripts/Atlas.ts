import { dayKey } from './Village';

/**
 * 村庄地图：一个 2400×1500 的静态地形图，上面按坐标摆着全村庄园。
 * 现在庄园是本地生成的邻里（同一个种子，每次进都一样），等 Go 服务接上榜单后
 * 把 village() 换成真实数据即可，UI 层不用动。
 * 漫游权限只给本轮榜单第 1 名：其他人只能看庄园卡，不能进院子。
 */

export const MAP_W = 2400;
export const MAP_H = 1500;

export interface Plot {
    id: number;
    name: string;
    x: number;          // 地图坐标，原点在中心
    y: number;
    skin: number;       // 0 = 默认农舍，1..3 = 赛季主题（对应 HarvestPass.THEMES）
    tier: number;       // 农舍等级 1..3，决定贴图
    best: number;       // 斗鸡最高连胜
    score: number;      // 榜单分
    mine: boolean;
}

export interface PlayerPhoto {
    name: string;
    skin: number;
    tier: number;
    wins: number;
    best: number;
}

const NAMES = ['青禾庄园', '南塘农舍', '老槐院子', '石桥鸡窝', '柳湾小院', '麦坡人家',
    '雨山田庄', '北沟老宅', '柿子园', '野鸭塘', '油坊院', '铁匠铺子'];

/** 归一化坐标（0–1），挑的是地形图上的空地，避开河道和池塘。 */
const SPOTS: [number, number][] = [
    [.18, .28], [.38, .20], [.62, .17], [.83, .28],
    [.12, .53], [.31, .50], [.55, .44], [.78, .50],
    [.20, .77], [.42, .71], [.60, .80], [.86, .72],
];
const MINE_SPOT: [number, number] = [.47, .61];

/** 同一种子 = 同一张村庄，方便玩家记住"隔壁是谁"。 */
function seeded(seed: number) {
    let s = seed >>> 0;
    return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const toX = (u: number) => Math.round((u - .5) * MAP_W);
const toY = (v: number) => Math.round((.5 - v) * MAP_H);

/** 全村庄园：自己是固定的中心位，其余按种子生成。 */
export function village(me: PlayerPhoto, seed = 20261218): Plot[] {
    const rnd = seeded(seed);
    const plots: Plot[] = [{
        id: 0, name: me.name, x: toX(MINE_SPOT[0]), y: toY(MINE_SPOT[1]),
        skin: me.skin, tier: me.tier, best: me.best,
        score: scoreOf(me.wins, me.best), mine: true,
    }];
    SPOTS.forEach(([u, v], i) => {
        const skin = rnd() < .34 ? 1 + Math.floor(rnd() * 3) : 0;
        const tier = 1 + Math.floor(rnd() * 3);
        // Same five-bout scoring as the player. Leave an attainable path to the crown.
        const wins = i===0?4:1+Math.floor(rnd()*4);
        const best = i===0?4:Math.max(Math.ceil(wins/(6-wins)),1+Math.floor(rnd()*wins));
        plots.push({
            id: i + 1, name: NAMES[i], x: toX(u), y: toY(v), skin, tier, best,
            score: scoreOf(wins,best), mine: false,
        });
    });
    return plots;
}

export function tournament(book:{cycle:number;wins:number;streak:number;peak?:number},skin=0,tier=1){
    return village({name:'我的庄园',skin,tier,wins:book.wins,best:book.peak??book.streak},book.cycle);
}
export const scoreOf = (wins: number, best: number) => 30 + wins * 12 + best * 14;

/** 榜单：分数高的在前，同分按 id 稳定排序。 */
export function ranking(plots: Plot[]): Plot[] {
    return plots.slice().sort((a, b) => b.score - a.score || a.id - b.id);
}

export function myRank(plots: Plot[]): number {
    const list = ranking(plots);
    return list.findIndex(p => p.mine) + 1;
}

/** 只有本轮第一名可以进别家庄园。 */
export const canRoam = (rank: number) => rank === 1;

/** 距离某个地图点最近的庄园（点击选中用）。 */
export function nearest(plots: Plot[], x: number, y: number, maxDist = 90): Plot | undefined {
    let hit: Plot | undefined, best = maxDist;
    for (const p of plots) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < best) { best = d; hit = p; }
    }
    return hit;
}

/** 今天的村子是怎么排出来的——只用于展示"这是第几轮"。 */
export const roundNo = (now = Date.now()) => Math.floor(dayKey(now) / 3);