// node tools/test-cockfight.cjs [path to the Creator TypeScript module]
// 覆盖：3 天一开的周期判定 / 战绩存档校验 / 合成与折算 / 新手 4–7 波保底掉落 / 掉率与保底 / 跨周期结算 / 战斗收敛与技能。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.argv[2] || 'typescript');
const storage = new Map();
const modules = { cc: { sys: { localStorage: {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
} } } };
function load(key) {
    if (modules[key]) return modules[key];
    const file = path.join(__dirname, '../assets/scripts', key + '.ts');
    const source = fs.readFileSync(file, 'utf8');
    const result = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019,
    } });
    const obj = modules[key] = {};
    new Function('require', 'exports', result.outputText)(load, obj);
    return obj;
}
const C = load('./Cockfight');
const K = load('./CockKit');
const { Sim } = load('./Sim');

const DAY = 86400000;
const dayKey = t => Math.floor((t + 8 * 3600000) / DAY);
// 找一个开锣日：dayKey % 3 === 2（东八区）。
let OPEN = Date.now();
while (dayKey(OPEN) % 3 !== 2) OPEN += DAY;
const CLOSED = OPEN - DAY;
const NEXT = OPEN + 3 * DAY;
let checks = 0;
const ok = (v, msg) => { assert.ok(v, msg); checks++; };
const withRandom = (v, fn) => {
    const prev = Math.random;
    try { Math.random = () => v; return fn(); } finally { Math.random = prev; }
};

// 1. 周期判定与倒计时
ok(C.isOpenDay(OPEN) === true, '开锣日应开放');
ok(C.isOpenDay(CLOSED) === false, '前一日本该闭门');
ok(C.cycleStart(OPEN) === C.cycleStart(CLOSED), '同周期内 cycle 应一致');
ok(C.cycleStart(NEXT) > C.cycleStart(OPEN), '下一个周期 cycle 应更大');
ok(C.opensIn(OPEN) === 0, '开锣当天倒计时应为 0');
const soon = C.opensIn(CLOSED);
ok(soon > 0 && soon <= DAY, '闭门日距开锣应在一天以内: ' + soon);
ok(/开锣$/.test(C.countdown(soon)), '倒计时文案应带开锣: ' + C.countdown(soon));
ok(C.countdown(3 * DAY).includes('天'), '跨天倒计时应显示天数');

// 2. 战绩存档校验
const book = { cycle: C.cycleStart(OPEN), plays: 3, wins: 2, streak: 2, best: 4, last: 1 };
ok(C.validBook(book), '正常战绩应通过');
ok(!C.validBook({ ...book, plays: 6 }), '超过每轮 5 场应拒绝');
ok(!C.validBook({ ...book, wins: 4 }), '胜场不能多于场次');
ok(!C.validBook({ ...book, best: 1 }), '最高连胜不能低于当前连胜');
ok(!C.validBook({ ...book, last: 3 }), 'last 只能是 0/1/2');
ok(!C.validBook({ ...book, cycle: 1.5 }), 'cycle 必须是整数');
const rolled = C.rollBook(book, NEXT);
ok(rolled.plays === 0 && rolled.wins === 0 && rolled.streak === 0 && rolled.best === 4, '跨周期清场次、留最高连胜');
ok(C.rollBook(book, OPEN) === book, '同周期不该重置');

// 3. 合成、穿戴与四维加成
storage.clear();
const kit = K.emptyKit(OPEN);
kit.mats = [5, 2, 1];
ok(K.canCraft(kit, 0) && K.canCraft(kit, 1) && K.canCraft(kit, 2), '三种配方材料都够');
const crown = K.craft(kit, 2, 0);
ok(crown && crown.grade === 2, '应合出传说冠');
ok(kit.mats[0] === 5 && kit.mats[1] === 1 && kit.mats[2] === 0, '传说配方扣 1 爪骨 1 金羽');
ok(!K.canCraft(kit, 2), '金羽用完后不能再合传说');
ok(K.craft(kit, 2, 0) === null, '材料不足返回 null');
ok(K.equip(kit, crown.id), '装备应上身');
const bonus = K.kitBonus(kit);
ok(bonus[0] === 3 && bonus[3] === 8, '传说冠应给 斗志 +3 / 速度 +8，实际 ' + bonus.join(','));
K.unequip(kit, 0);
ok(K.kitBonus(kit).every(n => n === 0), '卸下后加成归零');

// 4. 技能：要金羽、不重复、最多两个
const skilled = K.emptyKit(OPEN);
skilled.mats = [0, 0, 3];
ok(K.learn(skilled, 0) && K.learn(skilled, 3), '应能学两个技能');
ok(!K.learn(skilled, 1), '第三个技能应被拒绝');
ok(!K.learn(skilled, 0), '重复学习应被拒绝');
ok(skilled.mats[2] === 1, '每学一个技能扣 1 金羽');
ok(!K.learn(K.emptyKit(OPEN), 2), '没有金羽不能学技能');

// 5. 折算与跨周期结算
kit.mats = [2, 1, 1];
const value = K.kitValue(kit);
ok(K.kitPayout(kit) === Math.round(value * .7), '折算应为 70%');
ok(value > 0 && K.kitPayout(kit) < value, '折算必须低于原值（防通胀）');
K.saveKit(kit);
ok(K.loadKit(OPEN).parts.length === kit.parts.length, '同周期读取应保留改装');
ok(K.settleWeek(OPEN) === 0, '同周期结算不该返还');
const payout = K.settleWeek(NEXT);
ok(payout === Math.round(value * .7), '跨周期结算应返还折算金币: ' + payout);
ok(K.loadKit(NEXT).parts.length === 0, '结算后改装应清空');
ok(K.peekKit().cycle === C.cycleStart(NEXT), '结算后应写入新周期的空档');

// 6. 掉落：4–7 波必出
storage.clear();
const sim = new Sim();
K.resetDropPace();
K.saveKit(K.emptyKit(OPEN));
const before = K.loadKit(OPEN).mats.slice();
for (let w = 1; w <= 3; w++) withRandom(1, () => K.dropFromWave(sim, w, 1));   // 随机必失败，检验只有钩子波会掉
ok(K.loadKit(OPEN).mats.join(',') === before.join(','), '第 1–3 波不该必掉');
for (let w = 4; w <= 7; w++) withRandom(1, () => K.dropFromWave(sim, w, 1));
const hooked = K.loadKit(OPEN).mats.slice();
ok(hooked[0] + hooked[1] + hooked[2] >= 4, '第 4–7 波应各掉一个，实际 ' + hooked.join('/'));
ok(hooked[0] <= K.MAT_CAP[0] && hooked[1] <= K.MAT_CAP[1] && hooked[2] <= K.MAT_CAP[2], '掉落不能超上限');

// 7. 掉率随等级与波次上升，且有上限
const low = K.dropChance(1, 4), high = K.dropChance(10, 4), late = K.dropChance(10, 30);
ok(low < high, '同波次下等级越高掉率越高');
ok(high < late, '同等级下波次越高掉率越高');
ok(K.dropChance(99, 99) <= .62, '掉率必须封顶');
ok(K.pityWaves(1) >= 9 && K.pityWaves(20) >= 3 && K.pityWaves(20) < K.pityWaves(1), '保底波数随等级缩短且不低于 3');

// 8. 等待保底：随机全失败时，超过 pityWaves 必补一个
storage.clear();
K.resetDropPace();
K.saveKit(K.emptyKit(OPEN));
const pity = K.pityWaves(1);
withRandom(1, () => {
    for (let w = 8; w <= 7 + pity - 1; w++) K.dropFromWave(sim, w, 1);
});
ok(K.loadKit(OPEN).mats[0] === 0, '未到保底波数不该掉');
withRandom(1, () => K.dropFromWave(sim, 7 + pity, 1));
ok(K.loadKit(OPEN).mats[0] === 1, '到保底波数应强制掉一个');

// 9. 封顶后不再变动
storage.clear();
K.resetDropPace();
const full = K.emptyKit(OPEN);
full.mats = K.MAT_CAP.slice();
K.saveKit(full);
const gold = sim.gold;
for (let w = 0; w < 30; w++) K.dropFromWave(sim, w, 1);
ok(K.loadKit(OPEN).mats.join(',') === K.MAT_CAP.join(','), '满仓后数量不变');
ok(sim.gold === gold, '满仓掉落不该产生金币');

// 10. 斗鸡战斗收敛
const me = C.fighter('我方', { power: 30, speed: 22, stamina: 26, spirit: 20 });
const foe = C.fighter('对手', { power: 28, speed: 24, stamina: 24, spirit: 18 });
for (let i = 0; i < 300; i++) {
    const d = C.createDuel(me, foe, []);
    let guard = 0;
    while (!d.over && guard++ < 200) C.exchange(d);
    if (!d.over) throw new Error('斗鸡未在 200 回合内结束，存在死循环');
    ok(d.over === 1 || d.over === 2, '胜负必须是 1 或 2');
    ok(d.a.hp >= 0 && d.b.hp >= 0, '血量不能为负');
    ok(d.lines.length > 0, '必须有战报');
}
// 同战力对局不应一边倒
{
    let win = 0;
    for (let i = 0; i < 400; i++) {
        const d = C.createDuel(C.fighter('a', { power: 24, speed: 20, stamina: 22, spirit: 16 }),
            C.fighter('b', { power: 24, speed: 20, stamina: 22, spirit: 16 }), []);
        while (!d.over) C.exchange(d);
        if (d.over === 1) win++;
    }
    ok(win > 120 && win < 280, '同战力胜率应接近五成，实际 ' + (win / 4).toFixed(1) + '%');
}

// 10b. Chicken individuality: the same kit and same opponent produce measurable trait differences.
{
    const base={id:901,type:'adult',breed:'common',age:0,raising:true,eggTimer:0,x:0,y:0,targetX:0,targetY:0,animTimer:0,peckTimer:0,facingLeft:false,love:0,history:{since:0,waves:0,bosses:0,best:0,eggs:0,chicks:0,saves:0}};
    const kitBonus=[2,0,0,0];
    const stats=trait=>C.statsOf({...base,trait},kitBonus);
    const profiles=[0,1,2].map(stats);
    ok(new Set(profiles.map(v=>C.might(v))).size===3,'三种性格必须有不同战力');
    const foeStats={power:11,speed:10,stamina:15,spirit:8};
    const wins=trait=>{
        let total=0;
        for(let i=0;i<240;i++){
            let state=1000+i*37+trait*997;
            const rnd=()=>((state=state*48271%2147483647)/2147483647);
            const d=C.createDuel(C.fighter('鸡',stats(trait)),C.fighter('对手',foeStats),[]);d.foeTactic=0;
            let guard=0;while(!d.over&&guard++<100)C.exchange(d,rnd);
            if(d.over===1)total++;
        }
        return total;
    };
    const results=[0,1,2].map(wins);
    ok(Math.max(...results)-Math.min(...results)>=8,'同装备不同性格应产生可测胜率差：'+results.join('/'));

    const shown=[0,1,2].map(trait=>{
        const d=C.createDuel(C.fighter('鸡',stats(trait),trait),C.fighter('对手',foeStats),[]);
        d.foeTactic=0; C.exchange(d,()=>.01);
        return d.lines.some(line=>line.kind==='trait' && line.text.includes(['速度 +4','耐力 +10','力量 +5'][trait]));
    });
    ok(shown.every(Boolean),'三种性格必须各有一次确定性战斗反馈');

    // 10c. Personality balance: each trait should own a different tactic, without a universal winner.
    const matrix=[0,1,2].map(tactic=>[0,1,2].map(trait=>{
        let total=0;
        for(let i=0;i<1000;i++){
            let state=1000+i*37+trait*997+tactic*331;
            const rnd=()=>((state=state*48271%2147483647)/2147483647);
            const d=C.createDuel(C.fighter('鸡',stats(trait),trait),C.fighter('对手',foeStats),[]);
            d.tactic=tactic; d.foeTactic=0;
            let guard=0; while(!d.over&&guard++<100) C.exchange(d,rnd);
            if(d.over===1) total++;
        }
        return total;
    }));
    const leaders=matrix.map(row=>row.indexOf(Math.max(...row)));
    const averages=[0,1,2].map(trait=>matrix.reduce((sum,row)=>sum+row[trait],0)/3);
    ok(new Set(leaders).size===3,'三种性格应分别在一种战术中占优：'+JSON.stringify(matrix));
    ok(matrix.every(row=>row.every(v=>v>=250)),'性格不能在任何战术下沦为必败解：'+JSON.stringify(matrix));
    ok(Math.max(...averages)-Math.min(...averages)<=80,'综合胜率不能出现唯一统治性格：'+averages.map(v=>v.toFixed(1)).join('/'));
    console.log('Personality balance: '+JSON.stringify(matrix)+' averages='+averages.map(v=>(v/10).toFixed(1)+'%').join('/'));
}
// 11. 技能实际生效：固定随机数，比较有无技能的同一击
const fixed = () => .5;
function firstHit(skills) {
    const a = C.fighter('我', { power: 20, speed: 40, stamina: 40, spirit: 10 });
    const b = C.fighter('敌', { power: 20, speed: 10, stamina: 40, spirit: 10 });
    const d = C.createDuel(a, b, skills);
    d.foeTactic = 0;        // 对手战术随机，不固定会让同一击的伤害每次不同
    C.exchange(d, fixed);   // 我方先手，只关心第一啄
    return b.max - b.hp;
}
const plain = firstHit([]);
ok(firstHit([0]) > plain, '猛啄应让开场第一击更重: ' + firstHit([0]) + ' > ' + plain);
ok(firstHit([1]) === plain, '铁壁是减伤，不该改第一击伤害');
ok(C.createDuel(me, foe, [0, 2]).skills.length === 2, '技能列表应带上两个技能');

// Force both strikes to land and compare incoming and outgoing damage separately.
for(const round of [2,3,6]){
    const exchange=skills=>{
        const stats={power:20,speed:20,stamina:40,spirit:10};
        const d=C.createDuel(C.fighter('我',stats),C.fighter('敌',stats),skills);
        d.foeTactic=0;d.round=round;C.exchange(d,fixed);
        return [d.a.max-d.a.hp,d.b.max-d.b.hp];
    };
    const [taken,given]=exchange([]),[shielded,dealt]=exchange([1]);
    ok(taken>0 && given===dealt && shielded===(round===2?taken:Math.round(taken*.6)),'铁壁仅在第3、6回合减少承伤');
}
// 12. 叫阵：每场 3 次
{
    const d = C.createDuel(me, C.fighter('木桩', { power: 1, speed: 1, stamina: 99, spirit: 1 }), []);
    ok(C.cheer(d) && C.cheer(d) && C.cheer(d), '应能叫阵三次');
    ok(!C.cheer(d), '第四次叫阵应失败');
}

// 13. 对手与奖励随进度走
ok(C.might(C.rival(20, 4, 4, .5).stats) > C.might(C.rival(1, 0, 0, .5).stats), '高等级高连胜的对手应更强');
ok(C.rewardGold(5) > C.rewardGold(1), '胜场越多奖励越高');

// Tournament: a reload cannot erase a reserved loss, or replay an already paid fight.
const A=load('./Atlas');
storage.clear();
let league=C.emptyBook(OPEN);
ok(!C.reserveBout(league,1,CLOSED),'闭门日不能扣场次');
const stale=league;
for(let id=1;id<=5;id++){
    const held=C.reserveBout(league,id,OPEN);
    ok(held&&C.loadBook(OPEN).plays===id&&C.loadBook(OPEN).last===2,'中断应保留弃权');
    ok(!C.reserveBout(stale,12,OPEN),'旧面板不能覆盖新战绩');
    league=C.settleBout(held,true);
    ok(league.wins===id&&league.peak===id,'连胜应计入本轮');
    ok(!C.settleBout(held,true),'同一场不能重复领奖');
    ok(!C.reserveBout(league,id,OPEN),'同一对手不能重复刷分');
}
ok(!C.reserveBout(league,6,OPEN),'每轮五场上限');
ok(A.myRank(A.tournament(league))===1,'满胜必须可登顶');
const fresh=C.loadBook(NEXT);
ok(fresh.best===5&&A.tournament(fresh)[0].score===30,'新赛季不能继承历史分数');
const defeat=C.reserveBout(fresh,1,NEXT);ok(!!C.settleBout(defeat,false)&&!C.settleBout(defeat,false),'负局奖励只结算一次');
const guess=C.challenger('甲',3,124,8,fresh);assert.deepEqual(guess,C.challenger('甲',3,124,8,fresh));
console.log(`test-cockfight: ${checks} checks passed`);