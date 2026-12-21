// node tools/test-balance.cjs [Creator TypeScript module path]
const {assert,Sim,FarmSave,reload,storage,load,withRoll}=require('./test-workshop.cjs');
const {mutate,nextMutationRate,MUTATION_KEYS}=load('./Adventure');
const {CONFIG}=load('./Config');
{
    let s=new Sim();s.rookie.accessFloor=2;s.gold=510; // Migrated workshop access, no farm HP bonus.
    for (let i=2;i<=4;i++) { assert.ok(s.upgradeIncubator());assert.equal(s.incubatorLevel,i); }
    assert.equal(s.gold,0);assert.ok(!s.upgradeIncubator());
    assert.ok(!s.fortify());s.gold=100000;s.coopHp-=50;
    for(let i=1;i<=5;i++) {
        assert.ok(s.fortify());s=reload(s);assert.equal(s.fortifications,i);
        assert.equal(s.coopMaxHp,600+i*200);assert.equal(s.coopHp,s.coopMaxHp-50);
    }
    assert.ok(!s.fortify());assert.equal(s.gold,100000-225);assert.equal(s.coopMaxHp,1600);
    s.coopHp=0;s.waveState='over';s=reload(s);s.init();
    assert.equal(s.incubatorLevel,4);assert.equal(s.currentIncubator.hatchDuration,30);
    assert.equal(s.fortifications,0);assert.equal(s.coopMaxHp,600);
    s.hatchAllEggs();assert.ok(s.eggs.some(e=>e.incubating && e.incTotalTime===30));
    s.waveState='over';assert.ok(!s.fortify());s.init();assert.ok(s.fortify());
    assert.equal(reload(s).farm.incubatorLevel,4);
}
// Pre-migration saves store the incubator at the top level and only record aggregate HP.
for (const n of [0,1,4,5,12]) {
    const s=new Sim();s.album.fame=1900;s.farm.level=8;s.init();s.gold=1000;
    const run=s.snapshot();run.incubatorLevel=3;delete run.farm.incubatorLevel;delete run.fortifications;
    run.coopMaxHp+=n*200;run.coopHp=run.coopMaxHp-134;
    const save=new FarmSave(new Sim(),'legacy'), key='chicken_coop_v1_legacy';
    storage.set(key,JSON.stringify({version:1,run}));assert.ok(save.load());assert.ok(save.flush());
    const migrated=JSON.parse(storage.get(key)).run;
    assert.equal(migrated.incubatorLevel,undefined);assert.equal(migrated.farm.incubatorLevel,3);
    assert.equal(migrated.coopMaxHp,run.coopMaxHp);assert.equal(migrated.coopHp,run.coopHp);
    const c=new Sim();assert.ok(new FarmSave(c,'legacy').load());assert.equal(c.fortifications,Math.min(n,5));
    assert.equal(c.fortify(),n<5);c.init();assert.equal(c.incubatorLevel,3);assert.equal(c.fortifications,0);
    assert.equal(c.coopMaxHp,600+7*30+95);
}
for(const bad of [-1,6,1.5,'1',null]) {
    const run=new Sim().snapshot();run.fortifications=bad;
    storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run}));assert.ok(!new FarmSave(new Sim(),'bad').load());
    delete run.fortifications;delete run.farm.incubatorLevel;run.incubatorLevel=bad;
    storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run}));assert.ok(!new FarmSave(new Sim(),'bad').load());
}
// Test the live queue and a mid-wave save: delays apply AFTER the current spawn.
for(const wave of [1,2,3,5,10,15]) {
    const s=new Sim();s.wave=wave;s.waveTimer=0;s.update(.04);
    const q=reload(s).spawnQueue;let t=0;const bosses=[],birds=[];
    for(const e of q) {if(e.kind.endsWith('_boss'))bosses.push(t);if(e.kind==='eagle')birds.push(t);t+=e.delay;}
    if(wave<=3)assert.equal(birds.length,[0,1,2,4][wave]);
    if(wave===3)assert.ok(birds.every((v,i)=>!i||v-birds[i-1]>=1.19));
    if(wave===8)assert.equal(birds.length,14,'第 8 波空袭应逼出对空决策');
    if(wave%5===0)assert.equal(bosses.length,2);
    if(wave===10){assert.ok(Math.abs(bosses[1]-bosses[0]-6)<1e-6);assert.equal(q.length,41);}
    if(wave===2){
        s.spawnQueue=[];s.waveState='fighting';s.book.hurt=true;s.gold=0;s.update(.04);
        assert.equal(s.gold,35+8+2);assert.equal(s.wave,3);
    }
}
assert.equal(CONFIG.TOWERS.popcorn.canTargetAir,false);

// Nursery inheritance turns the number of grown chickens into a visible combat build.
{
    const light = new Sim(); light.farm.path = 2; light.farm.generation = 1;
    const heavy = new Sim(); heavy.farm.path = 2; heavy.farm.generation = 1;
    for (let i = 0; i < 4; i++) heavy.addChicken('adult');
    assert.ok(heavy.nurtureBonus > light.nurtureBonus);
    assert.ok(heavy.damageFor(heavy.towers[0]) > light.damageFor(light.towers[0]));
    assert.equal(new Sim().nurtureBonus, 0);
    assert.equal(heavy.farm.nurtureFocus, 'damage');
    const damage = heavy.damageFor(heavy.towers[0]);
    assert.ok(heavy.setNurtureFocus('tempo'));
    assert.equal(heavy.nurtureBonus, 0);
    assert.ok(heavy.nurtureSpeedBonus > 0);
    assert.ok(heavy.intervalFor(heavy.towers[0]) < light.intervalFor(light.towers[0]));
    assert.ok(heavy.damageFor(heavy.towers[0]) < damage);
    const restored = new Sim(); restored.restore(heavy.snapshot());
    assert.equal(restored.farm.nurtureFocus, 'tempo');
}
// Harvest inheritance turns egg sales into a visible combat resource.
{
    const harvest = new Sim(); harvest.farm.path = 1; harvest.journey.energy = 0;
    const before = harvest.gold;
    assert.equal(harvest.sellBatch('egg', 3), 9);
    assert.equal(harvest.journey.energy, 3);
    assert.equal(harvest.gold, before + 9);
    const ordinary = new Sim(); ordinary.journey.energy = 0;
    ordinary.sellBatch('egg', 3);
    assert.equal(ordinary.journey.energy, 0);
    assert.match(harvest.farmRouteSummary, /丰收传承/);assert.match(harvest.farmRouteReceipt, /^经营路线 · 丰收传承/);
    const repair = new Sim(); repair.farm.path = 3; repair.farm.generation = 1;
    assert.match(repair.farmRouteSummary, /修缮传承/);assert.match(repair.farmRouteReceipt, /^经营路线 · 修缮传承/);
    const nursery = new Sim(); nursery.farm.path = 2; nursery.farm.generation = 1;
    assert.match(nursery.farmRouteSummary, /育雏传承/);assert.match(nursery.farmRouteReceipt, /^经营路线 · 育雏传承/);
}
{
    const s=new Sim(),a=s.journey;
    assert.equal(nextMutationRate(a,'king'),.0025);
    let rolls=[.001,.99];const prev=Math.random;
    try { Math.random=()=>rolls.shift()??.99;mutate(s,s.chickens[0]); } finally {Math.random=prev;}
    assert.equal(s.chickens[0].mutation,'king');assert.equal(a.kingMisses,0);
    a.missed=a.kingMisses=49;assert.equal(nextMutationRate(a,'king'),.15625);
    withRoll(.3,()=>mutate(s,s.chickens[1]));assert.equal(a.missed,0);assert.equal(a.kingMisses,50);
    a.kingMisses=119;assert.equal(nextMutationRate(a,'king'),1);
    assert.equal(MUTATION_KEYS.reduce((n,k)=>n+nextMutationRate(a,k),0),1);
    withRoll(0,()=>mutate(s,s.chickens[2]));assert.equal(s.chickens[2].mutation,'king');assert.equal(a.kingMisses,0);
}
console.log('Balance: permanent upgrades, legacy HP, fortification cap, wave pacing and hatch odds passed.');
