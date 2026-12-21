// node tools/first-ten-minutes.cjs [Creator TypeScript path]
// Local-only first-session timeline. It writes no save or network data.
const fs = require('node:fs');
const { Sim, FarmSave, load, assert } = require('./test-workshop.cjs');
const { prepare } = require('./bench-campaign.cjs');
const Daily = load('./Daily');
const { VillageClient } = load('./VillageClient');
const { FIRST_SOCIAL_WAVE } = load('./Rookie');
const { tickAlbum } = load('./Album');
const { OPEN_DAY } = load('./HarvestPass');

const DAY = 86400000;
const realNow = Date.now;
const realRandom = Math.random;
const stamp = OPEN_DAY * DAY + 12 * 3600000;
const timeline = new Map([
    ['第一次领取每日奖励', null],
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
async function run() {
    Date.now = () => stamp;
    let seed = 11802;
    Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    const s = new Sim();
    const save = new FarmSave(s, 'first-ten-minutes-local');
    const village = new VillageClient(s, save);
    const initialHatched = s.farm.hatched;
    const initialSeen = s.journey.seen.length;
    const daily = Daily.claimDaily(s, s.daily.day, 'login', () => save.flush());
    assert.match(daily, /已放入卡册|已经领过/);
    mark('第一次领取每日奖励', 0, daily);

    let elapsed = 0, prepared = 0, socialDone = false, stolenDone = false;
    const ledger = { guards:0, farm:0, repairs:0, eggs:0, fed:0 };
    for (let tick = 0; tick < 45000 && s.wave <= 30 && s.coopHp > 0; tick++) {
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
        if (!socialDone && elapsed >= 270 && s.wave >= FIRST_SOCIAL_WAVE) {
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
        if (s.farm.hatched > initialHatched)
            mark('第一次孵出小鸡', elapsed, `累计出壳 ${s.farm.hatched}`);
        if (s.journey.seen.length > initialSeen)
            mark('第一次出现变异鸡', elapsed, `变异图鉴 ${s.journey.seen[0]}`);
        if (s.nearDeathTriggered)
            mark('第一次濒死', elapsed, `第 ${s.nearDeathWave} 波 · 鸡舍最低 ${Math.round(s.nearDeathMinRatio * 100)}%`);
    }
    console.log(`\n30 波运行结果：${s.wave > 30 || s.journey.settlement ? '完成' : `停在第 ${s.wave} 波`}`);
    for (const name of timeline.keys()) resultLine(name, timeline.get(name));
    const lines = [];
    for (const [name, hit] of timeline) lines.push(`${name}：${hit ? `${minute(hit.seconds)}${hit.detail ? ` · ${hit.detail}` : ''}` : '未发生'}`);
    fs.writeFileSync('temp/first-ten-minutes.log', lines.join('\n') + '\n', 'utf8');
    Date.now = realNow; Math.random = realRandom;
}
run().catch(error => { Date.now = realNow; Math.random = realRandom; console.error(error); process.exitCode = 1; });