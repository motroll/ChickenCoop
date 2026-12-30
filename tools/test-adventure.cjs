// Run together with tools/test-workshop.cjs; share the same in-memory engine adapter.
const { assert, Sim, FarmSave, reload, storage, withRoll, enemy, load } = require('./test-workshop.cjs');
const { cast, mutate, nextMutationRate, resolveEvent, tickAdventure, afterWave, MUTATION_KEYS, CHAPTERS, bossAction } = load('./Adventure');
const { firstRun } = load('./Rookie');
{
    const s = new Sim();
    s.farm.bestWave=3;
    const run = s.snapshot();delete run.journey;delete run.album.friends;
    storage.set('chicken_coop_v1_legacy', JSON.stringify({version:1,run}));
    const migrated = new Sim();assert.ok(new FarmSave(migrated,'legacy').load());
    assert.equal(migrated.journey.energy,20);assert.deepEqual(migrated.album.friends,[]);
    migrated.waveState='fighting';migrated.update(.1);assert.ok(migrated.journey.event>=0);
    const copy=reload(migrated), start=copy.waveTimer;
    copy.update(.1);assert.equal(copy.waveTimer,start);assert.equal(copy.journey.event,migrated.journey.event);
    assert.equal(resolveEvent(copy,false),'');const balance=copy.gold;assert.ok(resolveEvent(copy,false));assert.equal(copy.gold,balance);
    const bad = copy.snapshot();bad.journey.corn.rounds = 999;
    storage.set('chicken_coop_v1_broken', JSON.stringify({version:1,run:bad}));
    assert.ok(!new FarmSave(new Sim(),'broken').load());
}
for(let id=0;id<7;id++) {
    const s=new Sim();s.gold=100;s.journey.event=id;s.journey.offer=3;s.journey.price=45;
    if(id===0 || id===6) {
        s.hatchAllEggs();assert.ok(resolveEvent(s,true));assert.equal(s.gold,100);s.eggs=[];
    }
    if(id===2) {s.gold=30;assert.ok(resolveEvent(s,true));assert.equal(s.bag[3],0);s.gold=100;}
    withRoll(.08,()=>assert.equal(resolveEvent(s,true),''));
    assert.equal(s.journey.event,-1);assert.ok(!reload(s).awaitingReward);
    if(id===0)assert.ok(s.chickens[4].mutation && s.chickens[4].locked);
    if(id===1) {const e=enemy(s);tickAdventure(s,.1);assert.ok(e.hp<10000);}
    if(id===2) {assert.equal(s.gold,55);assert.equal(s.bag[3],1);}
    if(id===3) {const c=s.chickens[0],rate=s.eggRate(c);c.eggTimer=0;s.updateChickens(1);assert.ok(Math.abs(c.eggTimer-rate)<1e-6);}
    if(id===4) {
        s.setupWave(2);assert.equal(s.spawnQueue.filter(e=>e.kind==='wolf').length,3);
        const copy=reload(s);assert.equal(copy.journey.raid,0);afterWave(copy,2);assert.equal(copy.gold,175);
        afterWave(copy,2);assert.equal(copy.gold,175);
    }
    if(id===5)assert.equal(s.bag[3],1);
    if(id===6)assert.equal(s.chickens[4].talent,'phoenix');
}
{
    const opening = new Sim();
    opening.rookie.first = firstRun(); opening.rookie.guided = true;
    opening.rookie.first.seconds = 599;
    const early = opening.chickens[0];
    withRoll(.9999,()=>mutate(opening,early));
    assert.ok(!early.mutation,'新手前10分钟不应出现变异鸡');
    assert.equal(opening.journey.missed,1);
    opening.rookie.first.seconds = 600;
    withRoll(.9999,()=>mutate(opening, early));
    assert.ok(early.mutation,'10分钟后下一次孵化应恢复变异保底');
}
{
    const s=new Sim();const c=s.chickens[0];
    const chance=a=>MUTATION_KEYS.reduce((n,k)=>n+nextMutationRate(a,k),0);
    assert.ok(Math.abs(chance(s.journey)-.016)<1e-8);
    withRoll(.9999,()=>mutate(s,c));assert.ok(!c.mutation);
    assert.ok(Math.abs(chance(s.journey)-1)<1e-8);
    const veteran=new Sim();veteran.journey.seen=['fortune'];
    withRoll(.9999,()=>{for(let i=0;i<49;i++)mutate(veteran,veteran.chickens[0]);});
    assert.ok(!veteran.chickens[0].mutation);assert.ok(Math.abs(chance(veteran.journey)-1)<1e-8);
    withRoll(.9999,()=>mutate(veteran,veteran.chickens[0]));assert.ok(veteran.chickens[0].mutation);
    const copy=reload(s);withRoll(.9999,()=>mutate(copy,copy.chickens[0]));
    assert.equal(copy.chickens[0].mutation,'king');assert.equal(copy.production,1.35);
    copy.selectBreeder(copy.chickens[0]);copy.init();assert.equal(copy.chickens[0].mutation,'king');
    assert.deepEqual(copy.journey.seen,['king']);assert.equal(copy.journey.missed,0);
    c.mutation='phoenix';s.damageCoop(9999);assert.equal(s.coopHp,300);
    const again=reload(s);again.damageCoop(9999);assert.equal(again.coopHp,0);
    for (const key of MUTATION_KEYS.slice(0,4)) {
        const sim=new Sim();sim.chickens[0].mutation=key;sim.chickens[0].x=0;sim.chickens[0].y=0;
        sim.weatherSeconds=90; const victim=enemy(sim); const start=sim.gold;
        tickAdventure(sim,.01);tickAdventure(sim,30);
        if (key==='fortune') assert.equal(sim.gold,start+8);
        else if (key==='frost') assert.equal(victim.slowFactor,.78);
        else assert.ok(victim.hp<10000);
    }
}
for (let i=0;i<5;i++) {
    const s=new Sim();s.waveState='fighting';const e=enemy(s,'weasel_boss',30);s.journey.energy=100;
    bossAction(s,e,.1);assert.ok(e.windup);const before=s.weather.key;
    if (i===3) assert.ok(!cast(s,3,{x:500,y:300}));
    assert.equal(s.journey.energy,100);assert.ok(cast(s,i,{x:30,y:0}));assert.ok(!cast(s,4));
    const copy=reload(s);for(let j=0;j<20;j++) tickAdventure(copy,.1);
    if(i===0)assert.ok(!copy.enemies[0].windup && copy.enemies[0].stunTimer>0);
    if(i===1 || i===3) assert.ok(copy.enemies[0].hp<10000);
    if(i===2)assert.ok(copy.intervalFor(copy.towers[0])<copy.towers[0].fireRate);
    if(i===4)assert.notEqual(copy.weather.key,before);
}
{
    const s=new Sim();
    for(let w=1;w<=30;w++) {
        s.wave=w;const c=CHAPTERS[Math.floor((w-1)/5)];assert.equal(s.region,c);
        s.setupWave(w);assert.ok(s.spawnQueue.length>0);afterWave(s,w);
        if(s.journey.event>=0) {assert.ok(w%3 && w%5);resolveEvent(s,false);}
    }
    assert.equal(s.journey.claimed,63);const loot=s.bag.slice();s.init();afterWave(s,5);assert.deepEqual(s.bag,loot);
    const bird=enemy(s,'eagle_boss');bossAction(s,bird,.1);const copy=reload(s);bossAction(copy,copy.enemies[0],2.4);
    assert.ok(copy.enemies[0].sprint);assert.ok(!copy.enemies[0].windup);
}
console.log('Adventure: old saves, seven encounters, six mutations, skill costs, boss casts and 30 wave transitions passed.');
