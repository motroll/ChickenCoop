const { assert, Sim, FarmSave, load } = require('./test-workshop.cjs');
const D = load('./Daily');
const V = load('./Village');
const { VillageClient } = load('./VillageClient');
const { tickAlbum } = load('./Album');
const { OPEN_DAY } = load('./HarvestPass');
const DAY = 86400000;

function withRandom(fn, value = 0) {
    const old = Math.random;
    Math.random = () => value;
    try { return fn(); } finally { Math.random = old; }
}
function stamp(day) { return OPEN_DAY * DAY + day * DAY + 12 * 3600000; }
async function run() {
    const realNow = Date.now;
    Date.now = () => stamp(0);
    const s = new Sim();
    const save = new FarmSave(s, 'return-path-bench');
    const village = new VillageClient(s, save);
    const rows = [];
    const mainActions = [
        '首日签到 · 守住 5 波',
        '守住 5 波 · 领第一份契约',
        '偷鸡 → 被偷 → 追踪反击',
        '孵出 1 只小鸡',
        '守住波次 · 继续赛季',
        '邻里互动 · 补齐丰收贡献',
        '领取丰收节 +12 米',
    ];
    let stole = false, stolen = false, revenge = false;
    try {
        Date.now = () => stamp(0);
        for (let day = 0; day < 7; day++) {
            Date.now = () => stamp(day);
            D.refreshDaily(s, Date.now());
            const login = D.claimDaily(s, s.daily.day, 'login', () => save.flush());
            assert.match(login, /已放入卡册|已经领过/);
            const festivalSurface = village.festivalProgress();
            const focus = D.focusTask(s.daily, day + 1, festivalSurface);
            if (day === 1) {
                const contract = D.dailyContracts(s.daily)[s.daily.got];
                assert.ok(contract && focus.includes(contract.name), '次日引导必须与实际契约顺序一致');
            }
            if (day <= 1 || day === 4) {
                for (let i = 0; i < 5; i++) D.noteWave(s);
                if (s.daily.waves >= 5) D.claimDaily(s, s.daily.day, 0, () => save.flush());
            } else if (day === 2) {
                const bot = village.neighbors[0];
                const stealResult = await withRandom(() => village.play('steal', bot));
                stole = /得手/.test(stealResult);
                tickAlbum(s.album, 600, Date.now(), () => 0);
                stolen = !!s.album.mine.tracks?.length;
                if (stolen) {
                    const target = village.neighbors.find(row => row.id === s.album.mine.tracks[0]);
                    const revengeResult = await withRandom(() => village.play('revenge', target));
                    revenge = /反击成功/.test(revengeResult);
                }
                const like = village.neighbors.find(row => row.id !== bot.id);
                await village.play('like', like);
            } else if (day === 3 || day === 5 || day === 6) {
                await village.play('like', village.neighbors[day % village.neighbors.length]);
                if (day === 3) { s.updateEggs(999); s.hatchAllEggs(); }
            }
            if (day === 6) {
                const progress = village.festivalProgress();
                assert.ok(progress.total >= progress.goal, `第 7 天丰收节未达成：${progress.total}/${progress.goal}`);
                assert.match(village.claimFestival(), /丰收节奖励.*已领取/);
                const festivalRice = village.mine.rice;
                assert.match(village.claimFestival(), /已领取/);
                assert.equal(village.mine.rice, festivalRice, '第 7 天重复领取不能重复发米');
            }
            rows.push({ day: day + 1, focus, main: mainActions[day], festival: day === 6 ? village.festivalProgress() : undefined });
            if (day === 6) assert.match(focus, /领取丰收节/);
        }
    } finally { Date.now = realNow; }
    assert.equal(rows.length, 7);
    assert.equal(new Set(rows.map(row => row.main)).size, 7, '每天必须只有一个主行动');
    assert.ok(stole && stolen && revenge, '第 3 天偷鸡闭环必须完成');
    return { rows, loop: { stole, stolen, revenge }, festival: village.festivalProgress() };
}
module.exports = { run };
if (require.main === module) run().then(report => console.log(JSON.stringify(report, null, 2))).catch(error => { console.error(error); process.exitCode = 1; });
