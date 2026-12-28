import { Affix, isAffix } from './Seasons';
import { lessonStage, openingMutationLocked, openingSkillsLocked } from './Rookie';
import { endAssault, tactic } from './Maneuvers';
import { isKing, kingAction, clearMark } from './BeastKings';
import { surface } from './Siege';
import { pressureTargets } from './NightWatch';
import type { Sim } from './Sim';
import type { Chicken, Enemy } from './Types';
import { CONFIG } from './Config';
import { GEAR, GRADES } from './Workshop';
import { distSq } from './Utils';
import { buildTrails } from './Trails';
import { WEATHER } from './Weather';

// Waypoints are shared by chapter art, warning chevrons and ground movement.
export const CHAPTERS = [
    {name:'田园农场', sky:[0,1,2,3], left:[-20,-30,50,10,-60,0], right:[-20,-30,50,10,-60,0], trait:'双路入侵 · 双首领守关', prize:'麦穗章'},
    {name:'迷雾森林', sky:[1,2,1,0], left:[0,20,73,0,-44,0], right:[-40,-55,-10,60,0,0], trait:'雾雨交替 · 狼群加速', prize:'追风羽'},
    {name:'冰雪山谷', sky:[3,1,3,3], left:[-60,-80,-25,54,20,0], right:[26,50,30,-50,-70,0], trait:'长雪季 · 猛虎耐寒', prize:'晨曦铃'},
    {name:'荒漠牧场', sky:[0,0,1,0], left:[34,55,30,-48,-68,0], right:[28,42,-38,-74,0,0], trait:'晴热干燥 · 狮群强壮', prize:'史诗麦穗章'},
    {name:'火山峡谷', sky:[1,0,2,0], left:[-40,-65,20,66,-14,0], right:[-40,-60,20,66,-14,0], trait:'火山灰 · 地兽攻击增强', prize:'史诗晨曦铃'},
    {name:'天空牧场', sky:[0,2,3,1], left:[10,30,-20,-74,-30,0], right:[-70,-84,-50,32,46,0], trait:'高空风场 · 鹰群加速', prize:'传说狮王之心'},
].map((c, i) => ({...c, index:i, routes:[CONFIG.PATH_LEFT.map((p,j) => ({x:p.x,y:c.left[j]})),
    CONFIG.PATH_RIGHT.map((p,j) => ({x:p.x,y:c.right[j]}))], reward:[2,9,15,4,16,23][i]})).map(c=>({...c,trails:buildTrails(c.index,c.routes)}));
export const STORY_WAVES = CHAPTERS.length * 5;
export function chapter(wave: number) { return CHAPTERS[Math.floor((wave - 1) / 5) % CHAPTERS.length]; }
export function circuit(wave:number) { return Math.max(0, Math.ceil((wave-STORY_WAVES)/5)); }
// Terrain and contracts rotate independently. A reload never changes the rules.
const CONTRACTS = [
    {key:'market', name:'丰收集市', benefit:'卖蛋价格翻倍', cost:'非首领生命 +15%'},
    {key:'sky', name:'逆风巡林', benefit:'对空伤害 +20%', cost:'飞禽移速 +12%'},
    {key:'rush', name:'长夜急行', benefit:'击败非首领多得 1 能量', cost:'地兽移速 +10%'},
    {key:'bounty', name:'悬赏猎场', benefit:'击败非首领多得 3G', cost:'非首领攻击 +20%'},
] as const;
export function contract(wave:number) {
    const n=circuit(wave);
    return n ? CONTRACTS[(n-1)%CONTRACTS.length] : null;
}
export function circuitPrize(n:number) { return GEAR[3 + ((n-1)%9)*6]; }
export const CLEAR_GOLD=120, CLEAR_XP=80;
export const MUTATION_LIMIT=50, KING_LIMIT=120;
// Per ordinary hatch, before either guarantee. Golden eggs use the same relative weights.
export const MUTATION_RATE=[.005,.003,.003,.002,.0005,.0025];
const TOTAL_RATE=MUTATION_RATE.reduce((sum,n)=>sum+n,0);
export interface Settlement { previousBest:number; first:boolean; chests:number; }

export const MUTANTS = {
    fortune: ['财神鸡','每 30 秒获得 8G'], thunder: ['雷神鸡','雨天每 4 秒落雷'], frost: ['冰晶鸡','减速附近敌人 22%'],
    fighter: ['战斗鸡','每 3 秒出击一次'], phoenix: ['凤凰鸡','每局独立重生一次，恢复 50%'], king: ['七彩鸡王','全窝产蛋、成长速度 +35%'],
};
export type Mutation = keyof typeof MUTANTS;
export const MUTATION_KEYS = Object.keys(MUTANTS) as Mutation[];
// Order is persisted as journey.event. Prices and payouts feed both buttons and settlement.
export const EVENTS = [
    {name:'神秘金蛋', icon:'board_icon_hatch', story:'草窝里的金蛋正在发光。\n孵出的小鸡会自动锁定。',
        accept:'孵化金蛋', leave:'出售金蛋', cost:0, payout:35},
    {name:'流浪小狗', icon:'pup', story:'小狗想留下来帮你守夜。\n本局每 4 秒扑咬一次靠近鸡舍的敌人。',
        accept:'收养小狗', leave:'帮它找家', cost:35, payout:10},
    {name:'狐狸商人', icon:'market_crate', story:'买下后放入工坊背包。',
        accept:'买下装备', leave:'谢绝商人', cost:0, payout:0},
    {name:'超级丰收', icon:'board_icon_feed', story:'接下来 30 秒，产蛋速度变为 3 倍。\n鸡窝或蛋仓满时会停产。',
        accept:'开仓丰收', leave:'换成金币', cost:0, payout:25},
    {name:'狼群夜袭', icon:'wolf', story:'下波会多来 3 匹狼。\n守住可得 75G 和一件稀有装备。',
        accept:'接受挑战', leave:'绕路避开', cost:0, payout:0},
    {name:'神秘宝箱', icon:'market_crate', story:'开箱有 65% 概率得到一件稀有装备，\n否则下波会多来 3 匹狼。',
        accept:'打开宝箱', leave:'拆作木料', cost:0, payout:15},
    {name:'迷路的母鸡', icon:'hen_gold', story:'它在篱笆旁徘徊，找不到回家的路。\n救助后必带「幸运」或「凤凰血脉」。',
        accept:'救助安家', leave:'送回村里', cost:20, payout:10},
];
export function eventOffer(s: Sim) {
    const a=s.journey, event=EVENTS[a.event];
    const price=a.event===2 ? a.price : event.cost;
    const needsBed=a.event===0 || a.event===6;
    const blocked=needsBed && !s.freeBeds ? (s.nestFull ? '鸡窝已满' : '空位已留给孵化中的小鸡')
        : s.gold<price ? `还差 ${price-s.gold}G` : '';
    return {event,price,blocked};
}
export const SKILLS = [
    ['鸡王怒吼','震退近敌，打断突袭、拆台和首领蓄力','hen_gold'], ['万鸡奔腾','鸡群冲向两路，重创地兽','chick_common'],
    ['紧急召集','全员攻速 +60%，持续 6 秒','card_rally'], ['天降玉米','点选区域，连续落下 5 轮玉米','board_icon_feed'],
    ['偷天换日','随机改为另一种天气 30 秒','card_frost'],
];
export const SKILL_COOLDOWN = 3;
export const COST = [30,60,45,45,20];
export function journey() {
    return { energy: 20, cooldown: 0, haste: 0, sky: -1, skyTime: 0, harvest: 0, dog: false, bark: 0,
        phoenix: false, event: -1, previous: -1, due: 1, offer: 0, price: 0, raid: 0, challenge: false,
        corn: { x:0, y:0, rounds:0, timer:0 }, stampede:0, missed:0, kingMisses:0, settlement:null as Settlement | null, seen: [] as Mutation[], claimed:0, fangs:0, quills:0, meal:false, scout:'' as Affix|'' };
}
export type Journey = ReturnType<typeof journey>;
export function validJourney(a: Journey): boolean {
    const within = (v: number, max: number, min=0) => Number.isSafeInteger(v) && v >= min && v <= max;
    const time = (v: number, max: number) => Number.isFinite(v) && v >= 0 && v <= max;
    return !!a && !!a.corn && [a.dog,a.phoenix,a.challenge].every(v => typeof v === 'boolean')
        && within(a.energy,100) && within(a.sky,3,-1) && within(a.event,6,-1) && within(a.previous,6,-1)
        && within(a.due,Number.MAX_SAFE_INTEGER,1) && within(a.price,200) && within(a.offer,18)
        && (a.event !== 2 || (a.offer > 0 && a.price > 0)) && within(a.raid,3) && within(a.missed,MUTATION_LIMIT-1)
        && within(a.kingMisses,KING_LIMIT-1)
        && (a.settlement===null || (!!a.settlement && typeof a.settlement.first==='boolean'
            && within(a.settlement.previousBest,Number.MAX_SAFE_INTEGER) && within(a.settlement.chests,Number.MAX_SAFE_INTEGER)))
        && typeof a.meal==='boolean' && (a.scout==='' || isAffix(a.scout)) && within(a.fangs,Number.MAX_SAFE_INTEGER) && within(a.quills,Number.MAX_SAFE_INTEGER)
        && within(a.claimed,63) && Array.isArray(a.seen) && a.seen.every(k => MUTATION_KEYS.includes(k))
        && new Set(a.seen).size === a.seen.length && time(a.stampede,1.2) && time(a.cooldown,SKILL_COOLDOWN) && time(a.haste,6)
        && time(a.skyTime,30) && time(a.bark,4) && time(a.harvest,30) && within(a.corn.rounds,5)
        && time(a.corn.timer,1) && time(Math.abs(a.corn.x),640) && time(Math.abs(a.corn.y),360);
}
export function forecast(s: Sim, seconds: number) {
    const a = s.journey;
    return WEATHER[a.skyTime > 0 && a.sky >= 0 ? a.sky : s.region.sky[Math.floor(seconds / 45) % 4]];
}
export function mutationLimit(a: Journey): number {
    return a.seen.length ? MUTATION_LIMIT : 2;
}
function mutationChance(a: Journey, golden: boolean): number {
    return a.missed >= mutationLimit(a) - 1 ? 1 : golden ? .2 : TOTAL_RATE;
}
/** 图鉴按下一枚普通蛋预告，鸡王保底优先于通用变异保底。 */
export function nextMutationRate(a: Journey, key: Mutation): number {
    if (a.kingMisses >= KING_LIMIT - 1) return key === 'king' ? 1 : 0;
    return mutationChance(a, false) * (MUTATION_RATE[MUTATION_KEYS.indexOf(key)] / TOTAL_RATE);
}
export function mutate(s: Sim, c: Chicken, golden=false) {
    const a = s.journey;
    // The first session keeps breeding readable: early eggs remain ordinary,
    // while their pity still counts so the first post-opening hatch can pay off.
    if (openingMutationLocked(s)) {
        a.missed = Math.min(mutationLimit(a) - 1, a.missed + 1);
        return;
    }
    let key: Mutation = 'king';
    if (++a.kingMisses < KING_LIMIT) {
        // 头两窝必须出一次变异：纯塔防的观感要靠这一下打破，不能等保底。
        const chance = mutationChance(a, golden);
        if (chance < 1 && Math.random() >= chance) { a.missed++; return; }
        let roll = Math.random()*TOTAL_RATE;
        const i = MUTATION_RATE.findIndex(v => (roll -= v) < 0);
        key = MUTATION_KEYS[i < 0 ? 0 : i];
    }
    if (key==='king') a.kingMisses=0;
    a.missed=0;
    revealMutation(s,c,key);
}
// Targeted hatches use the same album and animation, but leave natural pity intact.
export function revealMutation(s:Sim,c:Chicken,key:Mutation) {
    const a=s.journey;
    c.mutation = key; c.locked = true;
    if (!a.seen.includes(key)) a.seen.push(key);
    const reveal = { key, life:3.2 };
    if (s.reveal) s.revealQueue.push(reveal); else s.reveal = reveal;
    s.spawnParticles(c.x,c.y,'#ffc752',24);
}
export function afterWave(s: Sim, wave: number) {
    const a = s.journey;
    a.corn.rounds = a.haste = a.stampede = 0;
    if (a.challenge) {
        a.challenge = false; s.gold += 75; s.bag[3 + 6 * Math.floor(Math.random()*3)]++;
        s.addFloatText('夜袭守住！+75G · 稀有装备', -100, 138, '#ffeb8a', 19);
    }
    const zone = chapter(wave);
    if (wave <= STORY_WAVES && wave % 5 === 0 && !(a.claimed & (1 << zone.index))) {
        a.claimed |= 1 << zone.index; s.bag[zone.reward]++;
        s.addFloatText(`${zone.name}首通 · ${zone.prize}`, -100, 178, '#ffdf83', 19);
    }
    if (lessonStage(s)<4 || wave < a.due || wave % 3 === 0 || wave % 5 === 0) return;
    const pool = EVENTS.map((_,i) => i).filter(i => i !== a.previous && !(a.dog && i === 1) && (wave >= 4 || i !== 4));
    a.event = a.previous = pool[Math.floor(Math.random()*pool.length)];
    a.due = wave + 2 + Math.floor(Math.random()*3);
    if (a.event === 2) {
        a.offer = 2 + 6 * Math.floor(Math.random()*3) + Math.floor(Math.random()*3);
        a.price = 20 * GEAR[a.offer-1].grade + 15 + Math.floor(Math.random()*25);
    }
}
export function resolveEvent(s: Sim, accept: boolean): string {
    const a = s.journey, id = a.event;
    if (id < 0 || s.waveState !== 'prepare') return '奇遇已经结束';
    const {event,price,blocked}=eventOffer(s);
    let message = '';
    if (!accept) {
        const gold = event.payout; s.gold += gold;
        if (gold) message = `+${gold}G`;
    } else {
        if (blocked) return blocked;
        s.gold -= price;
        switch (id) {
            case 0: {
                const chick = s.addChicken('chick',0,-20,'gold')!;
                chick.talent = 'fortune'; chick.locked = true; s.farm.hatched++;
                if (!s.farm.discovered.includes('gold')) s.farm.discovered.push('gold');
                mutate(s,chick,true); message = '金蛋破壳 · 已锁定，记得饲养'; break;
            }
            case 1: a.dog = true; message = '小狗加入巡逻'; break;
            case 2: s.bag[a.offer]++; message = GEAR[a.offer-1].name + ' 已入袋'; break;
            case 3: a.harvest = 30; message = '丰收 · 产蛋 ×3'; break;
            case 4: a.raid = 3; a.challenge = true; message = '下波狼群夜袭'; break;
            case 5: {
                if (Math.random() < .65) {
                    const item = GEAR[2 + Math.floor(Math.random()*3)*6]; s.bag[item.id]++; message = GRADES[item.grade] + item.name + ' 已入袋';
                } else { a.raid = 3; message = '惊动狼群 · 下波多 3 匹狼'; }
                break;
            }
            case 6: {
                const hen = s.addChicken('adult')!; hen.talent = Math.random() < .12 ? 'phoenix' : 'lucky'; hen.locked = true;
                message = (hen.talent === 'phoenix' ? '凤凰血脉' : '幸运') + '母鸡已安家'; break;
            }
        }
    }
    a.event = -1;
    if (message) s.addFloatText(message,-100,145,'#ffde74',19);
    return '';
}
export function skillError(s: Sim, i: number): string {
    const a = s.journey;
    if (openingSkillsLocked(s)) return "5分钟后开放技能";
    if (!SKILLS[i] || s.awaitingReward || s.regrouping || (s.waveState !== 'spawning' && s.waveState !== 'fighting')) return '迎敌后可用';
    if (a.cooldown > 0) return `冷却 ${Math.ceil(a.cooldown)} 秒`;
    if (a.energy < COST[i]) return `还需 ${COST[i]-a.energy} 能量`;
    if (i === 2 && a.haste > 0) return '召集生效中';
    if (i === 0 && !s.enemies.some(e => !e.dead && (e.windup || distSq(e,CONFIG.COOP_POS) <= 260*260))) return '等敌人靠近或蓄力';
    if (i === 1 && !s.enemies.some(e => !e.dead && !e.isAir)) return '没有地面目标';
    return '';
}
export function cast(s: Sim, i: number, point?: {x:number;y:number}) {
    if (skillError(s,i)) return false;
    const a = s.journey;
    if (i === 3 && (!point || !(point.x >= -640 && point.x <= 375 && point.y >= -255 && point.y <= 265))) return false;
    s.journal.casts++;
    a.energy -= COST[i]; a.cooldown = SKILL_COOLDOWN;
    if (i === 0) {
        for (const e of s.enemies) {
            if (e.dead || (!e.windup && distSq(e,CONFIG.COOP_POS) > 260*260)) continue;
            if (e.windup) s.reports.current.interrupts++;
            delete e.shadows;
            if (e.assault) endAssault(s,e);
            else if (e.role==='siege' && e.windup) surface(s,e);
            else if (isKing(e)) clearMark(e);
            else delete e.markedGuards;
            e.windup = 0; e.stunTimer = Math.max(e.stunTimer,1.35);
            e.knockbackVx = -Math.cos(e.angle)*275; e.knockbackVy = -Math.sin(e.angle)*275;
            s.spawnParticles(e.x,e.y,'#ffdfa5',5);
        }
    } else if (i === 1) a.stampede = 1.2;
    else if (i === 2) a.haste = 6;
    else if (i === 3) a.corn = {x:point!.x,y:point!.y,rounds:5,timer:0};
    else { a.sky = (WEATHER.indexOf(s.weather) + 1 + Math.floor(Math.random()*3)) % 4; a.skyTime = 30; }
    s.addFloatText(SKILLS[i][0] + (i === 4 ? ' · ' + s.weather.name : ''),-100,148,'#ffea99',20);
    return true;
}
export const WINDUP = 2.4;
// Stable bag IDs, one epic for every three trophies of the same species.
export const TROPHIES = [
    {name:'鼬王牙', item:GEAR[22-1]},
    {name:'鹰王翎', item:GEAR[46-1]},
];
// Roar removes the cast and its protection. Fracture and piercing hits bypass it.
export function castArmor(wave:number,e:Enemy) {
    return wave>=10 && e.windup && !e.fractured && e.kind.endsWith('_boss') ? 55 : 0;
}
// These are visual lures, never enemies. They cannot block wave completion or award loot.
export function shadowPoint(e:Enemy,side:1|2) {
    const dir=side===1?-1:1;
    return {x:e.x+dir*85,y:e.y+(e.y>35?-1:1)*(46+8*Math.sin(e.wingTimer*.6+dir))};
}
export function bossSkill(e: Enemy) {
    if (e.shadows) return '鹰王分影 · 双鸮识破';
    if (e.assault) return tactic(e)[0]+(e.kind==='lion'?` · 随从${e.assault.allies.length}`:'');
    if (e.role==='siege') return '黄鼠狼钻地拆台';
    if (e.role==='leader') return '狼王召援';
    if (e.role==='roar') return '虎王飞扑';
    if (e.role==='pack') return '狮王震慑';
    if (e.secondCast) return e.isAir ? '鹰王风压 · 震晕护卫' : '鼬王回春 · 回血12%';
    return e.isAir ? '鹰王俯冲' : '兽群突进';
}

// Each species has its own permanent collection. Every third drop goes straight to the bag.
export function bossDrop(s: Sim, e: Enemy) {
    const count = e.isAir ? ++s.journey.quills : ++s.journey.fangs;
    if (count%3!==0) return 0;
    const id=TROPHIES[e.isAir?1:0].item.id;
    s.bag[id]++;
    return id;
}

export function bossAction(s: Sim, e: Enemy, dt: number) {
    if (isKing(e)) return kingAction(s,e,dt,WINDUP);
    if (e.kind !== 'weasel_boss' && e.kind !== 'eagle_boss') return false;
    const range = 295;
    // Burst damage at long range can trigger phase two before the boss reaches the gate.
    if (s.wave>=25 && e.kind.endsWith('_boss') && e.enraged) e.prepared=true;
    if (!e.prepared && distSq(e, CONFIG.COOP_POS) < range*range) {
        e.prepared = true; e.windup = WINDUP;
        if (s.wave>=10 && e.kind==='eagle_boss') e.shadows=3;
    } else if (e.kind.endsWith('_boss') && e.enraged && e.prepared && !e.windup && !e.secondCast) {
        // Crossing half HP during the opening cast must not replace it. In phase two
        // the boss keeps moving and attacking, so the warning is not a free stun.
        e.secondCast = true; e.windup = WINDUP;
        if (e.isAir) {
            e.markedGuards = pressureTargets(s,e);
        }
    }
    if (!e.windup) return false;
    e.windup = Math.max(0,e.windup - dt);
    if (e.windup === 0) {
        delete e.shadows;
        if (e.secondCast && e.isAir) {
            for (const t of s.towers) if (e.markedGuards?.includes(t.id)) {
                t.dazed = Math.max(t.dazed || 0,1.8);
                s.addFloatText('风压 · 眩晕',t.x,t.y+50,'#ffb563',15);
            }
            delete e.markedGuards;
        } else if (e.secondCast) {
            const heal = Math.min(e.maxHp-e.hp,Math.round(e.maxHp*.12));
            e.hp += heal;
            s.addFloatText(`回春 +${heal}`,e.x,e.y+47,'#b5ff8e',18);
        } else if (e.isAir) {
            e.sprint = 1.7; s.addFloatText('鹰王俯冲！',e.x,e.y+44,'#ffb563',18);
        } else {
            for (const ally of s.enemies) if (!ally.dead && !ally.isAir && distSq(e,ally) <= 195*195) ally.sprint = 2.5;
            s.addFloatText('兽群突进！',e.x,e.y+44,'#ffb563',18);
        }
    }
    return !e.secondCast;
}
function strike(s: Sim, origin: {x:number;y:number}, range: number, strength: number, air: boolean, bird?:Chicken) {
    let target: Enemy | undefined, nearest = range*range;
    for (const e of s.enemies) {
        if (e.dead || (!air && e.isAir)) continue;
        const gap = distSq(origin,e);
        if (gap < nearest) { nearest = gap; target = e; }
    }
    if (!target) return false;
    if (bird) s.gesture(bird,target);
    s.spawnParticles(target.x, target.y, air ? '#9ff8ff' : '#ffc451', 7);
    s.applyDamage(target, Math.round(strength * (1 + s.wave*.15)));
    return true;
}
export function tickAdventure(s: Sim, dt: number) {
    const a = s.journey;
    a.cooldown = Math.max(0,a.cooldown-dt); a.haste = Math.max(0,a.haste-dt);
    a.skyTime = Math.max(0,a.skyTime-dt); a.harvest = Math.max(0,a.harvest-dt);
    if (a.dog) {
        a.bark = Math.max(0,a.bark-dt);
        if (!a.bark && strike(s,CONFIG.COOP_POS,215,105,false)) a.bark = 4;
    }
    for (const c of s.chickens) {
        if (!c.mutation || c.type !== 'adult') continue;
        c.powerTimer = Math.max(0,(c.powerTimer || 0)-dt);
        if (c.powerTimer) continue;
        switch (c.mutation) {
            case 'fortune':
                if (c.paidOnce) { s.gesture(c); s.gold += 8; s.addFloatText('+8G',c.x,c.y+30,'#ffea76',16); }
                c.paidOnce = true; c.powerTimer = 30; break;
            case 'thunder': if (s.weather.key === 'rain' && strike(s,c,1100,180,true,c)) c.powerTimer = 4; break;
            case 'fighter': if (strike(s,c,245,90,false,c)) c.powerTimer = 3; break;
            case 'frost':
                for (const e of s.enemies) if (!e.dead && distSq(c,e) <= 175*175 && (e.slowTimer <= 0 || e.slowFactor >= .78)) {
                    s.gesture(c);
                    e.slowTimer = .55; e.slowFactor = .78;
                }
                c.powerTimer = .3; break;
        }
    }
    if (a.stampede > 0) {
        const old = a.stampede; a.stampede = Math.max(0,old-dt);
        if (old > .6 && a.stampede <= .6) {
            const n = Math.min(12,s.chickens.filter(c => c.type === 'adult').length);
            for (const e of s.enemies) if (!e.dead && !e.isAir) s.applyDamage(e, (100 + s.wave*20) + n*22);
        }
    }
    const p = a.corn;
    if (p.rounds && (p.timer -= dt) <= 0) {
        p.rounds--; p.timer += .38;
        s.spawnParticles(p.x,p.y,'#ffce48',10);
        for (const e of s.enemies) if (!e.dead && distSq(e,p) <= 125*125) s.applyDamage(e,50+9*s.wave);
    }
}
