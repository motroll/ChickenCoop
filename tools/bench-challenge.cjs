// node tools/bench-challenge.cjs [Creator TypeScript module] [samples=24] [--profiles combat,mixed,laser,farm]
// Compare the same campaign profiles in the 30-wave mainline, Night Watch, and one endless circuit.
const root = require('path').resolve(__dirname, '..');
const samples = Number(process.argv[3] || 24);
if (!Number.isSafeInteger(samples) || samples < 1) throw new Error('samples must be a positive integer');
const profileArg = process.argv.find(v => v.startsWith('--profiles='));
const profiles = (profileArg ? profileArg.slice('--profiles='.length) : 'combat,mixed,laser,farm')
    .split(',').map(v => v.trim()).filter(Boolean);
const allowed = new Set(['combat','mixed','laser','farm']);
if (!profiles.length || profiles.some(v => !allowed.has(v))) throw new Error('profiles must be combat,mixed,laser,farm');
const {Sim,assert,load} = require(root + '/tools/test-workshop.cjs');
const {play,prepare} = require(root + '/tools/bench-campaign.cjs');
const {cast,resolveEvent} = load('./Adventure');
const {chooseTrial} = load('./NightWatch');
const {lightLamp} = load('./Orchard');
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
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function stats(rows, clear) {
    const runs = rows.filter(Boolean);
    const runStats = runs.map(r => {
        const damaged = [...(r.tension || new Map()).entries()].filter(([, v]) => v.damaged);
        const waves = damaged.map(([w]) => w).sort((a,b) => a-b);
        return {
            cleared: !!clear(r),
            below60: damaged.some(([,v]) => v.minRatio <= .6),
            consecutive: waves.some((w,i) => i>0 && waves[i-1]===w-1),
            worstRatio: Math.min(...damaged.map(([,v]) => v.minRatio),1),
            damagedWaves: waves,
        };
    });
    const count = key => runStats.filter(r => r[key]).length;
    const waveMap = new Map();
    for (const r of runStats) for (const wave of r.damagedWaves) waveMap.set(wave,(waveMap.get(wave)||0)+1);
    return {
        eligible: runs.length,
        cleared: count('cleared'),
        failed: runs.length-count('cleared'),
        below60: count('below60'),
        consecutiveDamage: count('consecutive'),
        worstRatio: runs.length ? Math.round(Math.min(...runStats.map(r=>r.worstRatio))*1000)/1000 : null,
        meanWorstRatio: runs.length ? Math.round(runStats.reduce((n,r)=>n+r.worstRatio,0)/runs.length*1000)/1000 : null,
        damagedWaves: [...waveMap.entries()].sort((a,b)=>a[0]-b[0]),
    };
}
function runWatch(saved, respond=true) {
    if (!saved) return null;
    const s = new Sim(); s.restore(clone(saved));
    if (!chooseTrial(s,30,2)) throw new Error('unable to choose last-stand trial at wave 30');
    s.startNextWave();
    let frames=0;
    while (s.wave===30 && s.coopHp>0 && frames++<9000) {
        if (respond && s.book.lamp<0 && s.field.front && s.field.front.left<1) lightLamp(s);
        if (respond && s.enemies.some(e=>e.windup)) cast(s,0);
        if (respond && (s.threatened || s.enemies.some(e=>e.prepared && e.kind.endsWith('_boss')))) s.rally();
        s.update(.1);
    }
    assert(frames<9000,'watch trial stalled');
    return {tension:s.__tension || new Map(), clear:s.wave===31 && s.coopHp>0};
}
function runEndless(saved, profile, seed) {
    if (!saved) return null;
    const s = new Sim(); s.restore(clone(saved));
    if (!s.continueJourney(false)) throw new Error('unable to continue endless journey');
    let prepared=0, frames=0, circuitNo=1, firstBrokenCircuit=null;
    // Run six five-wave circuits so the benchmark reports a useful long-term ceiling,
    // while keeping the main 30-wave story and the守夜 snapshot unchanged.
    while (s.wave<=60 && s.coopHp>0 && frames++<60000) {
        if (s.journey.settlement && s.wave%5===1) {
            assert(s.continueJourney(false));
            circuitNo++;
            prepared=0;
        }
        if (s.chestReady) assert(s.openChests());
        if (s.journey.event>=0) assert.equal(resolveEvent(s,false),'');
        if (s.choices.length) assert(s.choose(['power','range','bounty','storm'].find(k=>s.choices.includes(k))||s.choices[0]));
        if (s.wave!==prepared) {
            prepared=s.wave;
            assert(s.arranging);
            prepare(s,profile,{});
        }
        if (s.enemies.some(e=>e.windup)) cast(s,0);
        if (s.threatened || s.enemies.some(e=>e.prepared && e.kind.endsWith('_boss'))) s.rally();
        s.update(.1);
    }
    if (s.coopHp<=0) firstBrokenCircuit=circuitNo;
    assert(frames<60000,'endless circuits stalled');
    return {
        tension:s.__tension || new Map(),
        clear:s.coopHp>0 && s.wave>60,
        circuits:circuitNo,
        firstBrokenCircuit,
    };
}
function measure(profile) {
    const main=[], watch=[], watchNoResponse=[], endless=[];
    for (let i=0;i<samples;i++) {
        const seed=11802+i*1321;
        let watchSnapshot;
        let randomState=seed;
        Math.random=()=>((randomState=(1664525*randomState+1013904223)>>>0)/4294967296);
        const s=new Sim(); s.rookie.guided=true;
        const originalStart=s.startNextWave.bind(s);
        s.startNextWave=function(){
            if (this.wave===30 && !watchSnapshot) watchSnapshot=clone(this.snapshot());
            return originalStart();
        };
        const result=play(s,profile,seed,false);
        main.push({tension:s.__tension || new Map(), clear:result.held===30});
        if (watchSnapshot && result.held===30) { watch.push(runWatch(watchSnapshot,true)); watchNoResponse.push(runWatch(watchSnapshot,false)); }
        if (result.held===30 && s.journey.settlement) endless.push(runEndless(clone(s.snapshot()),profile,seed));
    }
    const endlessStats=stats(endless,r=>r.clear);
    endlessStats.firstBrokenCircuit=endless.map(r=>r.firstBrokenCircuit).find(v=>v!=null) ?? null;
    endlessStats.maxCircuits=endless.length ? Math.max(...endless.map(r=>r.circuits)) : 0;
    return {profile, main:stats(main,r=>r.clear), watch:stats(watch,r=>r.clear), watchNoResponse:stats(watchNoResponse,r=>r.clear), endless:endlessStats};
}
try {
    for (const profile of profiles) console.log(JSON.stringify(measure(profile)));
} finally {
    Math.random=originalRandom;
    Sim.prototype.update=originalUpdate;
}
