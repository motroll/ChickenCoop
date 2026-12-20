const { load } = require('./test-workshop.cjs');
const assert = require('node:assert/strict');
const Village = load('./Village');
const { OPEN_DAY } = load('./HarvestPass');

const SAMPLES = Number(process.argv[2] || 10000);
const DAY_SECONDS = 86400;
const actionChance = [0.65, 0.75, 0.85];

function random(seed) {
    let state = seed >>> 0;
    return () => {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function run(seed) {
    const next = random(seed);
    const me = Village.yard('me', '我', OPEN_DAY);
    const bots = [1, 2, 3].map(i => Village.yard('bot' + i, '邻居' + i, OPEN_DAY));
    let interactions = 0;
    let waves = 0;
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const day = OPEN_DAY + dayOffset;
        if (dayOffset) {
            Village.newDay(me, day);
            bots.forEach(bot => Village.newDay(bot, day));
        }
        const todayWaves = 3 + Math.floor(next() * 3);
        waves += todayWaves;
        if (next() >= actionChance[todayWaves - 3]) continue;
        const roll = next();
        const action = roll < 0.70 ? 'like' : roll < 0.90 ? 'gift' : 'aid';
        const bot = bots[Math.floor(next() * bots.length)];
        const helper = action === 'aid' ? { from: me.id, kind: 1, level: 2 } : undefined;
        const result = Village.resolveMove(me, bot, {
            action, target: bot.id, revision: bot.revision, seq: dayOffset + 1,
        }, next, day * DAY_SECONDS, helper);
        assert.equal(result.ok, true, result.text);
        interactions++;
    }
    return { harvest: me.harvest || 0, interactions, waves };
}

const distribution = {};
let passed6 = 0, passed5 = 0, totalInteractions = 0, totalWaves = 0;
for (let i = 0; i < SAMPLES; i++) {
    const row = run(0xC0010000 + i * 7919);
    distribution[row.harvest] = (distribution[row.harvest] || 0) + 1;
    totalInteractions += row.interactions;
    totalWaves += row.waves;
    if (row.harvest >= 6) passed6++;
    if (row.harvest >= Village.FESTIVAL_GOAL) passed5++;
}
const report = {
    samples: SAMPLES,
    seasonDays: '1-7',
    session: '每天 10 分钟；每天 3-5 波；每天最多一次邻里互动',
    waves: { average: +(totalWaves / SAMPLES).toFixed(2) },
    interactions: { average: +(totalInteractions / SAMPLES).toFixed(2) },
    distribution,
    oldGoal6: { count: passed6, rate: +(passed6 / SAMPLES).toFixed(4) },
    goal: Village.FESTIVAL_GOAL,
    newGoal: { count: passed5, rate: +(passed5 / SAMPLES).toFixed(4) },
};
console.log(JSON.stringify(report, null, 2));
assert.ok(report.newGoal.rate >= 0.60, '新目标达成率应至少 60%');
