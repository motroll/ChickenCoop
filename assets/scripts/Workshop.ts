import type { Sim } from './Sim';
import type { Enemy, EnemyKind, Tower } from './Types';

export const TALENTS = {
    prolific: ['高产', '自己的产蛋速度 +30%'],
    fortune: ['招财', '自己的蛋售价 +50%，向上取整'],
    brave: ['勇敢', '附近 185 范围护卫伤害 +5%，最多 3 只'],
    mother: ['母爱', '全窝小鸡成长速度 +20%，不叠加'],
    lucky: ['幸运', '装备额外升一品概率 +8%，最多 3 只'],
    phoenix: ['凤凰血脉', '失守时恢复 35% 耐久，每局仅一次'],
};
export type Talent = keyof typeof TALENTS;
export function rollTalent(parent?: Talent): Talent {
    if (parent && Math.random() < .2) return parent;
    const n = Math.random();
    return n < .3 ? 'prolific' : n < .54 ? 'fortune' : n < .74 ? 'brave' : n < .89 ? 'mother' : n < .98 ? 'lucky' : 'phoenix';
}

// Equipment IDs are stable save keys: six grades per design, zero means empty.
export const GRADES = ['普通', '优秀', '稀有', '史诗', '传说', '神话'];
export const TINTS = ['#f5e6cf', '#95f597', '#83deff', '#e2b0ff', '#ffcc58', '#ff9885'];
export const SLOTS = ['徽章', '羽饰', '挂铃'];
const originalDesigns = [
    { name: '麦穗章', icon: 'wheat', slot: 0, stats: [5, 8, 12, 17, 23, 30] },
    { name: '追风羽', icon: 'feather', slot: 1, stats: [3, 5, 7, 9, 12, 15] },
    { name: '晨曦铃', icon: 'bell', slot: 2, stats: [4, 7, 10, 13, 17, 22] },
    { name: '狮王之心', icon: 'lion', slot: 0, stats: [5, 8, 12, 17, 23, 30] },
    { name: '赤隼羽', icon: 'falcon', slot: 1, stats: [3, 5, 7, 9, 12, 15] },
    { name: '战歌铃', icon: 'war', slot: 2, stats: [4, 7, 10, 13, 17, 22] },
    { name: '雪松章', icon: 'pine', slot: 0, stats: [5, 8, 12, 17, 23, 30] },
    { name: '冰鸾羽', icon: 'plume', slot: 1, stats: [3, 5, 7, 9, 12, 15] },
    { name: '霜花铃', icon: 'snow', slot: 2, stats: [4, 7, 10, 13, 17, 22] },
];
// Keep every earlier gear ID and the original trial prize rotation stable.
export const CORE_DESIGNS=originalDesigns.length;
export const CORE_SETS=CORE_DESIGNS/3;
const relics=[
    ['狼牙章','fang'],['逐月羽','moon'],['夜猎铃','howl'],
    ['虎爪章','claw'],['裂甲羽','blade'],['雷纹铃','thunder'],
    ['王冠章','crown'],['日耀羽','sun'],['金鬃铃','mane'],
];
export const DESIGNS=originalDesigns.concat(relics.map(([name,icon],i)=>({name,icon,slot:i%3,stats:originalDesigns[i%3].stats})));
export const SETS = [
    {name:'麦田守望', color:'#ffdb72', pair:'鸡舍 190 范围内，攻速 +6%', trio:'鼓舞期间伤害再提高 15%', source:'新手手记、普通掉落'},
    {name:'狮心猎手', color:'#ffac80', pair:'对首领、猛虎和狮子伤害 +6%', trio:'优先打蓄力目标 +18%，识破鹰影', source:'猛兽、首领掉落'},
    {name:'霜林回响', color:'#9ceaff', pair:'命中减速 12%，持续 0.6 秒', trio:'攻击已减速或冰冻的敌人伤害 +12%', source:'鹰群、首领掉落'},
    {name:'狼牙追猎',color:'#99f3eb',pair:'对半血以下目标增伤 12%',trio:'命中即终止冲刺或疾风',source:'狼王 · 第 8 波起'},
    {name:'破军裂甲',color:'#ffb178',pair:'对猛虎、铁甲增伤 10%',trio:'攻击蓄力目标无视减伤',source:'虎王 · 第 12 波起'},
    {name:'王者护阵',color:'#ffda70',pair:'自身受到的耐久伤害 −20%',trio:'自身眩晕恢复速度翻倍',source:'狮王 · 第 19 波起'},
];
export const GEAR = Array.from({length: DESIGNS.length * 6}, (_, i) => {
    const design = DESIGNS[Math.floor(i / 6)], grade = i % 6;
    const percent = design.stats[grade], crit = design.icon === 'lion' ? 4 + grade * 2 : 0;
    const stat = ['伤害', '范围', '攻速'][design.slot] + ` +${percent}%`;
    return { id: i + 1, set: Math.floor(i / 18), grade, ...design, percent, crit, stat,
        text: stat + (crit ? ` · 暴击 ${crit}%（双倍）· 击杀有 15% 概率震晕周围敌人 0.6 秒` : '') };
});
export function emptyBag(): number[] { return Array(GEAR.length + 1).fill(0); }
export function worn(t: Pick<Tower, 'gear'>, slot: number) { return GEAR[(t.gear?.[slot] || 0) - 1]; }
export function loot(kind: EnemyKind, first: boolean, lucky: number): number {
    const boss = kind === 'weasel_boss' || kind === 'eagle_boss';
    const lion = kind === 'lion';
    if (!first && !boss && !lion && Math.random() >= (kind === 'tiger' ? .15 : kind === 'wolf' ? .08 : .032)) return 0;
    let design = lion ? 3 : first ? 0 : Math.floor(Math.random() * 3);
    if (!first && !lion) {
        if (boss) design = (kind === 'eagle_boss' ? 6 : 3) + design;
        else if (kind === 'wolf' || kind === 'tiger') design += 3;
        else if (kind === 'eagle') design += 6;
    }
    const n = Math.random();
    const base = lion ? 2 : boss ? 1 : 0;
    const extra = n < .002 ? 3 : n < .035 ? 2 : n < .22 ? 1 : 0;
    const luck = lucky && Math.random() < .08 * Math.min(3, lucky) ? 1 : 0;
    return design * 6 + 1 + Math.min(5, base + extra + luck);
}

// A guard can only have one matching pair. Snapshot this on launch for delayed hits.
export const BONUSES=['watch','rally','hunt','focus','chill','echo','fang','pursuit','rend','breach','ward','majesty'] as const;
export type Bonus=typeof BONUSES[number];
export function bonus(t: Pick<Tower,'gear'>): Bonus | undefined {
    if (!t.gear) return;
    const a=worn(t,0)?.set, b=worn(t,1)?.set, c=worn(t,2)?.set;
    const set=a!==undefined && (a===b || a===c) ? a : b===c ? b : undefined;
    if (set!==undefined) return BONUSES[set*2+Number(a===b && b===c)];
}
export function elite(e:Enemy) {
    return !!e.affix || e.kind==='lion' || e.kind==='tiger' || e.kind.endsWith('_boss') || e.role==='leader';
}
export function pieces(t:Pick<Tower,'gear'>, set:number) {
    return t.gear?.filter(id=>GEAR[id-1]?.set===set).length || 0;
}
// Only fill empty slots, always from idle stock. A manual swap is never implied.
export function matchingGear(t:Pick<Tower,'gear'>, bag:number[], set:number) {
    return [0,1,2].map(slot=>{
        if (t.gear?.[slot]) return 0;
        for (let grade=5;grade>=0;grade--) {
            const id=1+set*18+slot*6+grade;
            if (bag[id]) return id;
        }
        return 0;
    }).filter(Boolean);
}
export function setLabel(t:Pick<Tower,'gear'>) {
    const effect=bonus(t);
    if (!effect) return '未成套';
    const i=BONUSES.indexOf(effect);
    return SETS[Math.floor(i/2)].name+' · '+(2+i%2)+' 件';
}

// Each species has an independent first kill and pity counter. A complete set may roll duplicates.
export const RELIC_LIMIT=3, RELIC_RATE=.4;
export function relicBook() {
    return Array.from({length:SETS.length-CORE_SETS},()=>({kills:0,misses:0,last:0}));
}
export function validRelics(book:ReturnType<typeof relicBook>) {
    return Array.isArray(book) && book.length===SETS.length-CORE_SETS && book.every((r,i)=>!!r &&
        Number.isSafeInteger(r.kills) && r.kills>=0 && Number.isInteger(r.misses) && r.misses>=0 && r.misses<RELIC_LIMIT &&
        Number.isInteger(r.last) && (r.kills===0 ? r.misses===0 && r.last===0 :
            r.misses<r.kills && GEAR[r.last-1]?.set===CORE_SETS+i && GEAR[r.last-1].grade>=2));
}
export function ownsDesign(s:Sim,design:number) {
    const start=design*6+1;
    return s.bag.slice(start,start+6).some(Boolean) || s.towers.some(t=>t.gear?.some(id=>id>=start && id<start+6));
}
export function relicDrop(s:Sim,e:Enemy,lucky:number) {
    const index=e.role==='leader' && e.kind==='wolf'?0:e.role==='roar' && e.kind==='tiger'?1:e.role==='pack' && e.kind==='lion'?2:-1;
    if (index<0) return;
    const row=s.watch.relics[index],first=!row.kills,guaranteed=row.misses===RELIC_LIMIT-1;
    row.kills++;
    if (!first && !guaranteed && Math.random()>=RELIC_RATE) {
        row.misses++;
        return {index,id:0,reason:`再击败 ${RELIC_LIMIT-row.misses} 次内必得`};
    }
    const all=[0,1,2].map(slot=>CORE_DESIGNS+index*3+slot);
    const missing=all.filter(i=>!ownsDesign(s,i)),pool=missing.length?missing:all;
    const design=pool[Math.floor(Math.random()*pool.length)];
    const roll=Math.random(),up=lucky && Math.random()<.08*Math.min(3,lucky)?1:0;
    const grade=Math.min(5,(roll<.01?5:roll<.08?4:roll<.35?3:2)+up);
    const id=design*6+grade+1;
    row.last=id;row.misses=0;s.bag[id]++;
    return {index,id,reason:first?'首猎必得':guaranteed?'保底入袋':missing.length?'新部位':'兽王掉落'};
}
