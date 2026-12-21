// node tools/bench-tension.cjs [Creator TypeScript module] [samples=24] [--profiles combat,mixed,laser,farm]
// Measures real HP loss for comparable purchasing profiles. Farm is diagnostic only.
const root = require('path').resolve(__dirname, '..');
const samples = Number(process.argv[3] || 24);
if (!Number.isSafeInteger(samples) || samples < 1) throw new Error('samples must be a positive integer');
const profileArg = process.argv.find(v => v.startsWith('--profiles='));
const profiles = (profileArg ? profileArg.slice('--profiles='.length) : 'combat,mixed,laser,farm')
    .split(',').map(v => v.trim()).filter(Boolean);
const allowed = new Set(['combat','mixed','laser','farm']);
if (!profiles.length || profiles.some(v => !allowed.has(v))) throw new Error('profiles must be combat,mixed,laser,farm');
const {Sim} = require(root + '/tools/test-workshop.cjs');
const {play} = require(root + '/tools/bench-campaign.cjs');
const originalRandom = Math.random;
const originalUpdate = Sim.prototype.update;
Sim.prototype.update = function (dt) {
    const before = this.coopHp;
    const wave = this.wave;
    const out = originalUpdate.call(this, dt);
    if (!this.__tension) this.__tension = new Map();
    const row = this.__tension.get(wave) || {minRatio: before / Math.max(1, this.coopMaxHp), damaged: false};
    row.minRatio = Math.min(row.minRatio, this.coopHp / Math.max(1, this.coopMaxHp));
    if (this.nearDeathTriggered && this.nearDeathWave === wave) row.minRatio = Math.min(row.minRatio, this.nearDeathMinRatio);
    if (this.coopHp < before - 1e-6 || (this.nearDeathTriggered && this.nearDeathWave === wave)) row.damaged = true;
    this.__tension.set(wave, row);
    return out;
};
function measure(profile) {
    const runs = [];
    for (let i = 0; i < samples; i++) {
        let seed = 11802 + i * 1321;
        Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
        const sim = new Sim();
        sim.rookie.guided = true;
        const result = play(sim, profile, 11802 + i * 1321, false);
        runs.push({result, tension: sim.__tension || new Map(), nearDeath: {
            triggered: !!sim.nearDeathTriggered,
            recovered: !!sim.nearDeathRecovered,
            wave: sim.nearDeathWave || 0,
            minRatio: sim.nearDeathMinRatio ?? 1,
        }});
    }
    const waveRows = [];
    for (let wave = 1; wave <= 30; wave++) {
        const rows = runs.map(r => r.tension.get(wave)).filter(Boolean);
        const damaged = rows.filter(r => r.damaged);
        waveRows.push({
            wave,
            damagedRuns: damaged.length,
            below60Runs: damaged.filter(r => r.minRatio <= .6).length,
            meanMinRatio: rows.length ? Math.round(rows.reduce((n, r) => n + r.minRatio, 0) / rows.length * 1000) / 1000 : null,
        });
    }
    const runStats = runs.map(r => {
        const damaged = [...r.tension.entries()].filter(([, v]) => v.damaged);
        const waves = damaged.map(([w]) => w).sort((a, b) => a - b);
        return {
            cleared: r.result.held === 30,
            below60: damaged.some(([, v]) => v.minRatio <= .6),
            consecutive: waves.some((w, i) => i > 0 && waves[i - 1] === w - 1),
            worstRatio: Math.min(...damaged.map(([, v]) => v.minRatio), 1),
            nearDeathTriggered: r.nearDeath.triggered,
            nearDeathRecovered: r.nearDeath.recovered,
            nearDeathWave: r.nearDeath.wave,
            nearDeathMinRatio: r.nearDeath.minRatio,
        };
    });
    const count = key => runStats.filter(r => r[key]).length;
    return {
        profile,
        samples,
        cleared: count('cleared'),
        failed: samples - count('cleared'),
        below60: count('below60'),
        consecutiveDamage: count('consecutive'),
        worstRatio: Math.round(Math.min(...runStats.map(r => r.worstRatio)) * 1000) / 1000,
        meanWorstRatio: Math.round(runStats.reduce((n, r) => n + r.worstRatio, 0) / runStats.length * 1000) / 1000,
        damagedWaves: waveRows.filter(r => r.damagedRuns).map(r => [r.wave, r.damagedRuns]),
        nearDeathTriggered: count('nearDeathTriggered'),
        nearDeathRecovered: count('nearDeathRecovered'),
        nearDeathWaves: runStats.map(r => r.nearDeathWave),
        nearDeathMinRatio: Math.round(Math.min(...runStats.map(r => r.nearDeathMinRatio)) * 1000) / 1000,
        waveRows,
    };
}
try {
    for (const profile of profiles) {
        const report = measure(profile);
        console.log(JSON.stringify({
            profile: report.profile,
            samples: report.samples,
            cleared: report.cleared,
            failed: report.failed,
            below60: report.below60,
            consecutiveDamage: report.consecutiveDamage,
            worstRatio: report.worstRatio,
            meanWorstRatio: report.meanWorstRatio,
            damagedWaves: report.damagedWaves,
            nearDeathTriggered: report.nearDeathTriggered,
            nearDeathRecovered: report.nearDeathRecovered,
            nearDeathWaves: report.nearDeathWaves,
            nearDeathMinRatio: report.nearDeathMinRatio,
        }));
        console.log(`profile=${profile}\twave\tdamagedRuns\tbelow60Runs\tmeanMinRatio`);
        for (const row of report.waveRows) {
            console.log(`${profile}\t${row.wave}\t${row.damagedRuns}\t${row.below60Runs}\t${row.meanMinRatio ?? '-'}`);
        }
    }
} finally {
    Math.random = originalRandom;
    Sim.prototype.update = originalUpdate;
}
