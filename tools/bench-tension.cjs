// node tools/bench-tension.cjs [Creator TypeScript module] [samples=24]
// Measures real HP loss, excluding max-HP changes caused by fortification.
const root = require('path').resolve(__dirname, '..');
const samples = Number(process.argv[3] || 24);
if (!Number.isSafeInteger(samples) || samples < 1) throw new Error('samples must be a positive integer');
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
    if (this.coopHp < before - 1e-6) row.damaged = true;
    this.__tension.set(wave, row);
    return out;
};
try {
    const runs = [];
    for (let i = 0; i < samples; i++) {
        let seed = 11802 + i * 1321;
        Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
        const sim = new Sim();
        sim.rookie.guided = true;
        const result = play(sim, 'mixed', 11802 + i * 1321, false);
        runs.push({result, tension: sim.__tension || new Map()});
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
        };
    });
    const count = key => runStats.filter(r => r[key]).length;
    console.log(JSON.stringify({
        samples,
        cleared: count('cleared'),
        below60: count('below60'),
        consecutiveDamage: count('consecutive'),
        worstRatio: Math.round(Math.min(...runStats.map(r => r.worstRatio)) * 1000) / 1000,
        meanWorstRatio: Math.round(runStats.reduce((n, r) => n + r.worstRatio, 0) / runStats.length * 1000) / 1000,
    }));
    console.log('wave\tdamagedRuns\tbelow60Runs\tmeanMinRatio');
    for (const row of waveRows) console.log(`${row.wave}\t${row.damagedRuns}\t${row.below60Runs}\t${row.meanMinRatio ?? '-'}`);
} finally {
    Math.random = originalRandom;
    Sim.prototype.update = originalUpdate;
}
