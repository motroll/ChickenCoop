// node tools/first-ten-minutes.cjs [Creator TypeScript path]
// Local-only first-session timeline. It writes no save or network data.
const fs = require('node:fs');
const { Sim, FarmSave, load, assert } = require('./test-workshop.cjs');
const { prepare } = require('./bench-campaign.cjs');
const { VillageClient } = load('./VillageClient');
const { FIRST_SOCIAL_WAVE, FIRST_MUTATION_SECONDS, FIRST_SOCIAL_SECONDS, firstRun } = load('./Rookie');
const { drawerEntriesFor } = load('./Nav');
const { tickAlbum } = load('./Album');
const { OPEN_DAY } = load('./HarvestPass');

const DAY = 86400000;
const realNow = Date.now;
const realRandom = Math.random;
const stamp = OPEN_DAY * DAY + 12 * 3600000;
const timeline = new Map([
    ['第一次看到签到入口', null],
    ['第一次孵出小鸡', null],
    ['第一次出现变异鸡', null],
    ['第一次偷鸡成功', null],
    ['第一次被偷', null],
    ['第一次三选一强化', null],
    ['第一次濒死', null],
]);
function minute(seconds) { return `${(seconds / 60).toFixed(1)} 分钟`; }
function mark(name, seconds, detail='') {
    if (timeline.get(name) !== null) return;
    timeline.set(name, { seconds, detail });
    console.log(`${minute(seconds)}  ${name}${detail ? ` · ${detail}` : ''}`);
}
function resultLine(name, value, fallback='未发生') {
    const hit = timeline.get(name);
    console.log(`${name}：${hit ? `${minute(hit.seconds)}${hit.detail ? ` · ${hit.detail}` : ''}` : fallback}`);
}
const systems = new Map([['塔防', { seconds: 0, detail: '开始下一波 · 放塔 · 升塔' }]]);
function markSystem(name, seconds, detail='') {
    if (systems.has(name)) return;
    systems.set(name, { seconds, detail });
    console.log(`${minute(seconds)}  系统首次出现：${name}${detail ? ` · ${detail}` : ''}`);
}
function inspectSystems(s, elapsed) {
    if (elapsed < 120) return;
    const entries=drawerEntriesFor(s);
    if (entries.includes('workshop')) markSystem('养成',elapsed,'工坊与孵化');
    if (entries.includes('adventure') || entries.includes('life')) markSystem('任务',elapsed,'完成首次三选一后');
    if (entries.includes('daily')) {
        markSystem('签到',elapsed,'角落入口 · 今天可领');
        mark('第一次看到签到入口',elapsed,'不弹窗');
    }
    if (entries.includes('season')) markSystem('赛季',elapsed,'赛季手册');
    if (entries.includes('atlas') || entries.includes('cock')) markSystem('社交',elapsed,'村庄与斗鸡');
}
async function run() {
    Date.now = () => stamp;
    let seed = 11802;
    Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    const s = new Sim();
    s.rookie.first=firstRun();
    s.rookie.guided=true;
    const save = new FarmSave(s, 'first-ten-minutes-local');
    const village = new VillageClient(s, save);
    const initialHatched = s.farm.hatched;
    const initialSeen = s.journey.seen.length;

    let elapsed = 0, prepared = 0, socialDone = false, stolenDone = false;
    const ledger = { guards:0, farm:0, repairs:0, eggs:0, fed:0 };
    for (let tick = 0; tick < 45000 && s.wave <= 30 && s.coopHp > 0; tick++) {
        inspectSystems(s,elapsed);
        if (s.chestReady) s.openChests();
        if (s.journey.event >= 0) {
            const { resolveEvent } = load('./Adventure');
            resolveEvent(s, false);
        }
        if (s.choices.length && timeline.get('第一次三选一强化') === null)
            mark('第一次三选一强化', elapsed, `第 ${s.wave - 1} 波结算`);
        if (s.choices.length) s.choose(s.choices[0]);
        if (s.wave !== prepared) {
            prepared = s.wave;
            prepare(s, 'mixed', ledger);
        }
        if (!socialDone && elapsed >= FIRST_SOCIAL_SECONDS && s.wave >= FIRST_SOCIAL_WAVE) {
            socialDone = true;
            const old = Math.random;
            Math.random = () => 0;
            try {
                const steal = await village.play('steal', village.neighbors[0]);
                if (/得手/.test(steal)) mark('第一次偷鸡成功', elapsed, steal);
            } finally { Math.random = old; }
        }
        // Keep the first loss out of the opening minute cluster: advance to the next Beijing day.
        if (!stolenDone && elapsed >= 360) {
            stolenDone = true;
            const old = Math.random, day2 = stamp + DAY;
            Math.random = () => 0;
            Date.now = () => day2;
            try {
                tickAlbum(s.album, 480, day2, () => 0);
                if (s.album.mine.tracks && s.album.mine.tracks.length) {
                    const incident = s.album.mine.incidents?.at(-1);
                    mark('第一次被偷', DAY / 1000 + elapsed, '第 2 天 · ' + (incident?.thief || '邻居') + ' 偷走 1 只鸡');
                }
            } finally { Math.random = old; Date.now = () => stamp; }
        }
        s.update(.1);
        elapsed += .1;
        if (s.rookie.first) s.rookie.first.seconds=elapsed;
        if (s.farm.hatched > initialHatched)
            mark('第一次孵出小鸡', elapsed, `累计出壳 ${s.farm.hatched}`);
        if (s.journey.seen.length > initialSeen)
            mark('第一次出现变异鸡', elapsed, `变异图鉴 ${s.journey.seen[0]}`);
        if (s.nearDeathTriggered)
            mark('第一次濒死', elapsed, `第 ${s.nearDeathWave} 波 · 鸡舍最低 ${Math.round(s.nearDeathMinRatio * 100)}%`);
    }
    inspectSystems(s,elapsed);
    const early=[...systems.values()].filter(x=>x.seconds<120);
    assert.equal(early.length,1,'0–2 分钟只能出现塔防');
    const perMinute=new Map();
    for (const [name,hit] of systems) {
        const bucket=Math.floor(hit.seconds/60);
        perMinute.set(bucket,(perMinute.get(bucket)||0)+1);
        console.log(`系统：${name} · ${minute(hit.seconds)}${hit.detail ? ` · ${hit.detail}` : ''}`);
    }
    assert.ok([...perMinute.values()].every(n=>n<=1),'同一分钟不得出现两个新系统');
    const dailySystem=systems.get('签到');
    assert.ok(!dailySystem || (s.farm.bestWave>=5 && dailySystem.seconds>=144),'签到首次出现必须在第5波且2.4分钟之后');
    const firstSteal=timeline.get('第一次偷鸡成功');
    const firstMutation=timeline.get('第一次出现变异鸡');
    assert.ok(firstSteal && firstSteal.seconds>=FIRST_SOCIAL_SECONDS,'首次偷鸡必须在10分钟后且30波内发生');
    assert.ok(firstMutation && firstMutation.seconds>=FIRST_MUTATION_SECONDS,'首次变异必须在10分钟后且30波内发生');
    console.log(`新系统数量：${systems.size} · 0–2分钟：${early.length} · 每分钟上限：${Math.max(...perMinute.values())}`);
    console.log(`\n30 波运行结果：${s.wave > 30 || s.journey.settlement ? '完成' : `停在第 ${s.wave} 波`}`);
    for (const name of timeline.keys()) resultLine(name, timeline.get(name));
    const lines = [];
    for (const [name, hit] of timeline) lines.push(`${name}：${hit ? `${minute(hit.seconds)}${hit.detail ? ` · ${hit.detail}` : ''}` : '未发生'}`);
    fs.writeFileSync('temp/first-ten-minutes.log', lines.join('\n') + '\n', 'utf8');
    Date.now = realNow; Math.random = realRandom;
}
run().catch(error => { Date.now = realNow; Math.random = realRandom; console.error(error); process.exitCode = 1; });
