const { assert, Sim, FarmSave, load } = require('./test-workshop.cjs');
const { VillageClient } = load('./VillageClient');
const { tickAlbum } = load('./Album');
const DAY = 86400000;
const SAMPLES = Number(process.argv[2] || 1000);

function random(seed) {
    let state = seed >>> 0;
    return () => {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}
function withRandom(fn, value = 0) {
    const old = Math.random;
    Math.random = () => value;
    try { return fn(); } finally { Math.random = old; }
}
async function run(seed) {
    const sim = new Sim();
    const save = new FarmSave(sim, 'social-bench-' + seed);
    const client = new VillageClient(sim, save);
    const bot = client.neighbors[0];
    let steal = false;
    let stolen = false;
    let revenge = false;
    const stealResult = await withRandom(() => client.play('steal', bot));
    steal = /得手/.test(stealResult) && sim.album.mine.heists > 0;
    const next = random(seed);
    const start = Date.now();
    for (let day = 0; day < 3; day++) {
        tickAlbum(sim.album, 600, start + day * DAY, next);
        if (!stolen && sim.album.mine.tracks?.length) {
            stolen = true;
            const target = client.neighbors.find(row => row.id === sim.album.mine.tracks[0]);
            assert.ok(target, '有脚印时必须能定位到偷家庄园');
            const result = await withRandom(() => client.play('revenge', target));
            revenge = /反击成功/.test(result) && !sim.album.mine.tracks.includes(target.id);
        }
    }
    return { steal, stolen, revenge };
}
(async () => {
    let steal = 0, stolen = 0, revenge = 0;
    for (let i = 0; i < SAMPLES; i++) {
        const row = await run(0xA1100000 + i * 104729);
        if (row.steal) steal++;
        if (row.stolen) stolen++;
        if (row.revenge) revenge++;
    }
    const report = {
        samples: SAMPLES,
        window: '3 天，每天 10 分钟；练习场首次来访在每天第 8 分钟',
        playerSteals: { count: steal, rate: +(steal / SAMPLES).toFixed(4) },
        playerGetsStolen: { count: stolen, rate: +(stolen / SAMPLES).toFixed(4) },
        playerRevenge: { count: revenge, rate: +(revenge / SAMPLES).toFixed(4), conditionalRate: stolen ? +(revenge / stolen).toFixed(4) : 0 },
        entry: 'VillageMap 追脚印按钮 → 事件详情 → 追踪反击',
    };
    console.log(JSON.stringify(report, null, 2));
    assert.equal(steal, SAMPLES, '新玩家首日应能完成一次偷鸡');
    assert.ok(stolen / SAMPLES >= 0.90, '三天内被偷发生率应至少 90%');
    assert.equal(revenge, stolen, '每次被偷都应能从入口完成反击');
})().catch(error => { console.error(error); process.exitCode = 1; });
