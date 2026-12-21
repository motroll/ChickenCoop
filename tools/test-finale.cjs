// node tools/test-finale.cjs [Creator TypeScript module]
const {assert,Sim,FarmSave,reload,storage,withRoll,load,enemy}=require('./test-workshop.cjs');
const {mutate,resolveEvent,chapter,contract,circuitPrize}=load('./Adventure');

// The campaign clutch is deterministic, recoverable, and scoped to story wave 13.
{
    const s = new Sim();
    s.wave = 13; s.waveState = 'prepare'; s.waveTimer = 0;
    s.update(.1);
    const clutchSlot = s.spawnQueue.find(p => p.kind === 'lion' && p.clutch);
    assert.ok(clutchSlot, '第 13 波必须真实编入一只撞栏狮王');
    for (let i = 0; i < 120 && !s.enemies.some(e => e.kind === 'lion'); i++) s.update(.1);
    const lion = s.enemies.find(e => e.kind === 'lion');
    assert.ok(lion && lion.clutch, '第 13 波撞栏事件必须由真实狮王触发');
    lion.x = 0; lion.y = 0;
    s.bite(lion);
    assert.equal(s.nearDeathTriggered, true);
    assert.ok(s.highlights.some(h => h.type === 'clutch' && h.icon === 'lion'));
    assert.equal(s.wave, 13);
    assert.equal(s.nearDeathWave, 13);
    assert.equal(s.nearDeathLionId, lion.id);
    assert.ok(Math.hypot(lion.x, lion.y) < 45, `撞栏狮王位置应贴近鸡舍：${lion.x},${lion.y}`);
    console.log(`clutch-proof wave=13 kind=${lion.kind} id=${lion.id} pos=${lion.x.toFixed(1)},${lion.y.toFixed(1)}`);
    assert.ok(s.nearDeathMinRatio < .15);
    const hp = s.coopHp;
    s.damageCoop(99999); // protected while the danger cue is active
    assert.equal(s.coopHp, hp);
    for (let i = 0; i < 40; i++) s.update(.1);
    assert.equal(s.nearDeathRecovered, true);
    assert.ok(s.coopHp >= s.coopMaxHp * .4);
    s.init(); s.wave = 9; s.waveState = 'fighting'; s.damageCoop(1);
    assert.equal(s.nearDeathTriggered, false);
}
{
    const s=new Sim();
    // Neither an ordinary mutation nor an unfinished clutch resets the king track.
    withRoll(.5,()=>{for(let i=0;i<100;i++)mutate(s,s.chickens[0]);});
    assert.equal(s.journey.kingMisses,100);assert.equal(s.journey.missed,48); // mutations at 2 and 52; king counter is independent
    for(let i=0;i<19;i++)withRoll(.5,()=>mutate(s,s.chickens[0]));
    const c=reload(s);c.init();assert.equal(c.journey.kingMisses,119);
    c.hatchAllEggs();c.updateEggs(1);assert.equal(c.journey.kingMisses,119);
    withRoll(.5,()=>c.updateEggs(150));
    assert.equal(c.journey.kingMisses,3);assert.equal(c.journey.missed,3);
    assert.ok(c.chickens.some(h=>h.mutation==='king' && h.locked));
    const d=reload(c);d.init();assert.equal(d.journey.kingMisses,3);
    d.journey.kingMisses=119;d.journey.missed=49;d.journey.event=0;
    assert.equal(resolveEvent(d,true),'');assert.equal(d.chickens.at(-1).mutation,'king');
    assert.equal(d.journey.kingMisses,0);assert.equal(d.journey.missed,0);
}
{
    const old=new Sim().snapshot();delete old.journey.kingMisses;delete old.journey.settlement;
    const copy=()=>{storage.set('chicken_coop_v1_old',JSON.stringify({version:1,run:old}));const c=new Sim();assert.ok(new FarmSave(c,'old').load());return c;};
    old.farm.hatched=74;assert.equal(copy().journey.kingMisses,74);
    old.farm.hatched=530;assert.equal(copy().journey.kingMisses,119);
    old.journey.seen=['king'];old.journey.missed=16;assert.equal(copy().journey.kingMisses,16);
    old.journey.kingMisses=120;storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run:old}));
    assert.ok(!new FarmSave(new Sim(),'bad').load());
}
{
    const s=new Sim();s.wave=30;s.waveState='fighting';s.farm.bestWave=29;s.timeScale=10;s.journey.claimed=31;
    for(const kind of ['weasel_boss','eagle_boss']) { const b=enemy(s,kind);s.applyDamage(b,1e6); }
    assert.equal(s.chests,2);s.enemies=[];const start=s.gold, lion=s.bag[23];s.updateWave(.01);
    assert.equal(s.gold-start,175+8+120+90);assert.equal(s.bag[23],lion+1);assert.equal(s.journey.claimed,63);
    assert.ok(s.journey.settlement.first);assert.equal(s.farm.bestWave,30);assert.ok(s.awaitingReward);
    assert.equal(s.chests,0);assert.equal(s.choices.length,3);assert.equal(s.timeScale,1);
    assert.ok(!s.choose(s.choices[0]));s.update(99);s.startNextWave();assert.equal(s.waveTimer,20);
    const copy=reload(reload(s));assert.equal(copy.gold,s.gold);assert.deepEqual(copy.bag,s.bag);
    assert.ok(copy.continueJourney());assert.ok(!copy.continueJourney());assert.ok(copy.choose(copy.choices[0]));
    const c=reload(copy);assert.ok(!c.awaitingReward);assert.equal(c.wave,31);assert.equal(c.eggPrice('common'),6);
    c.init();c.wave=30;c.waveState='fighting';c.updateWave(.1);assert.ok(!c.journey.settlement.first);assert.equal(c.bag[23],lion+1);
}
{
    const s=new Sim();s.journey.claimed=63;
    for (let w=31;w<=90;w++) {
        s.wave=w;s.waveState='fighting';s.journey.event=-1;s.choices=[];
        const before=s.bag.slice(), n=s.circuit;
        assert.equal(s.region.index,Math.floor((w-31)/5)%6);assert.ok(s.contract);
        s.updateWave(.01);assert.equal(!!s.journey.settlement,w%5===0);
        if (w%5===0) {before[circuitPrize(n).id]++;assert.ok(s.continueJourney());}
        assert.deepEqual(s.bag,before);
    }
    assert.equal(s.farm.bestWave,90);assert.equal(chapter(30).index,5);assert.equal(contract(30),null);
    assert.equal(contract(31).key,contract(51).key);
}
for(const w of [31,36,41,46]) {
    const s=new Sim();s.wave=w;const plain=new Sim();plain.wave=w;Object.defineProperty(plain,'contract',{value:null});
    const kind=w===36?'eagle':'weasel';const spawn=sim=>{sim.spawnEnemy(kind);return sim.enemies[0]};
    const a=spawn(s),b=spawn(plain);
    if(w===31){assert.ok(a.maxHp>b.maxHp);assert.equal(s.sellAllEggs(),36);}
    if(w===36){s.applyDamage(a,100,true);assert.equal(a.maxHp-a.hp,120);assert.ok(a.speed>b.speed);}
    if(w===41){assert.ok(a.speed>b.speed);s.applyDamage(a,1e7);assert.equal(s.journey.energy,23);}
    if(w===46){assert.ok(a.damage>b.damage);const start=s.gold;s.applyDamage(a,1e7);assert.equal(s.gold-start,a.goldReward+3);}
}
console.log('Finale: king pity, legacy saves, 30th wave, claim idempotence, all four contracts and 12 endless circuits passed');
