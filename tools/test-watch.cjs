// node tools/test-watch.cjs [Creator TypeScript module path]
const {assert,Sim,FarmSave,storage,reload,enemy,load}=require('./test-workshop.cjs');
const {chooseTrial,formation,prize,refine,gearPercent,watchBook}=load('./NightWatch');
const {bossAction,cast,WINDUP}=load('./Adventure');
const types=['popcorn','slingshot','trap','bull','fox'];
function formationAt(s,space=40) {
    s.towers=types.map((type,i)=>({...s.towers[0],type,id:s.nextId++,x:-150+(i-2)*space,y:65}));
}
{
    const s=new Sim();s.farm.level=2;s.gold=300;s.watch.ore=1;
    assert.ok(!refine(s,0,0));s.bag[1]=1;assert.ok(s.equip(s.towers[0],1));
    assert.ok(refine(s,0,0));assert.equal(s.gold,0);assert.equal(s.watch.ore,0);
    assert.equal(gearPercent(s.watch,1),6);assert.equal(gearPercent(s.watch,6),31);
    assert.equal(gearPercent(s.watch,19),5);assert.ok(!refine(s,0,1));
    s.gold=50000;s.watch.ore=20;assert.ok(!refine(s,0,0));
    for(let i=1;i<5;i++)assert.ok(refine(s,0,i));
    assert.ok(!refine(s,0,5));assert.equal(s.watch.ore,2);
    const r=reload(s);r.init();assert.equal(r.bag[1],1);assert.equal(r.watch.levels[0],5);
    const t=r.towers[0];r.equip(t,1);assert.equal(r.damageFor(t),Math.round(t.damage*1.10));
    r.bag[7]=r.bag[13]=1;r.equip(t,7);r.equip(t,13);r.gold=600;
    const range=r.rangeFor(t), interval=r.intervalFor(t);
    assert.ok(refine(r,1,0));assert.ok(refine(r,2,0));assert.ok(r.rangeFor(t)>range);assert.ok(r.intervalFor(t)<interval);
}
{
    const s=new Sim();formationAt(s);assert.equal(formation(10,s.towers),'');
    s.wave=14;s.waveState='fighting';s.journey.due=100;s.updateWave(.01);
    assert.equal(s.watch.plan,'spread');s.timeScale=10;s.update(.1);assert.ok(s.waveTimer>15.89);
    const c=reload(s);assert.equal(c.watch.plan,'spread');
    c.waveState='fighting';const eagle=enemy(c,'eagle_boss',-100);eagle.prepared=eagle.enraged=true;
    bossAction(c,eagle,.1);assert.equal(eagle.markedGuards.length,5);
    const d=reload(c);bossAction(d,d.enemies[0],WINDUP);assert.equal(d.towers.filter(t=>t.dazed).length,5);
    c.journey.energy=100;assert.ok(cast(c,0));assert.ok(!eagle.markedGuards);assert.ok(!c.towers.some(t=>t.dazed));
    formationAt(c,155);assert.equal(formation(15,c.towers),'');
    const next=enemy(c,'eagle_boss');next.prepared=next.enraged=true;bossAction(c,next,.1);assert.equal(next.markedGuards.length,2);
    for (const t of c.towers)t.type='popcorn';assert.equal(formation(15,c.towers),'wing');
    for (const t of c.towers)t.type='laser';assert.equal(formation(15,c.towers),'armor');
}
for (const wave of [5,10,15,25,30,35]) for(const tier of [0,1,2]) {
    const s=new Sim();s.wave=wave;s.waveTimer=16;s.journey.due=100;
    assert.ok(!chooseTrial(s,wave+5,tier));assert.ok(!chooseTrial(s,wave,3));
    assert.ok(chooseTrial(s,wave,tier));s.startNextWave();assert.ok(!chooseTrial(s,wave,1));s.updateWave(2);
    const q=s.spawnQueue;const p=prize(wave,tier);
    const gaps=q.filter(slot=>slot.delay>2);
    assert.ok(gaps.length>=2 && gaps.every(slot=>slot.delay===(tier===2?2.4:tier===1 && wave>=15?3.6:4.8)));
    assert.equal(q.filter(e=>e.affix).length,p.count);assert.equal(q.filter(e=>e.kind.endsWith('_boss')).length,2);
    const boss=q.findIndex(e=>e.kind==='weasel_boss'), bird=q.findIndex(e=>e.kind==='eagle_boss');
    if(wave===10)assert.ok(Math.abs(q.slice(boss,bird).reduce((n,e)=>n+e.delay,0)-6)<1e-6);
    const c=reload(s);assert.deepEqual(JSON.parse(JSON.stringify(q)),c.spawnQueue);assert.equal(c.watch.trial,tier);
    c.waveState='over';c.coopHp=0;const lost=reload(c);lost.init();assert.equal(lost.watch.ore,0);assert.equal(lost.watch.trial,0);
    s.spawnQueue=[];s.waveState='fighting';s.chests=2;s.updateWave(.1);
    assert.equal(s.watch.ore,[1,2,4][tier]);assert.equal(s.watch.clears,Number(tier>0));assert.equal(s.watch.trial,0);
    if (p.item)assert.ok(s.bag[p.item.id]>=1);
    const r=reload(s);r.openChests();r.continueJourney();r.update(.1);assert.equal(r.watch.ore,s.watch.ore);
    r.init();assert.equal(r.watch.ore,p.ore);assert.equal(r.watch.last,-1);
}
{
    // Play a complete trial, including a real save while the wave is spawning.
    const original=Math.random;
    let seed=1745;
    try {
        Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
        let s=new Sim();s.wave=15;s.waveTimer=16;s.journey.due=100;s.farm.level=10;s.gold=50000;
        for (const [x,y,type] of [[-284,-35,'tesla'],[73,-36,'tesla'],[-168,135,'frost'],[-191,102,'fox'],
            [-9,124,'laser'],[65,124,'frost'],[18,78,'slingshot'],[141,47,'fox'],[111,5,'bull'],[-293,5,'bull']])
            assert.ok(s.placeTower(x,y,type));
        for (const t of s.towers) while(t.level<5) assert.ok(s.upgradeTower(t.id));
        s.watch.plan=formation(15,s.towers);assert.equal(s.watch.plan,'spread');
        const p=prize(15,2), id=p.item.id, design=Math.floor((id-1)/6);
        assert.ok(chooseTrial(s,15,2));s.startNextWave();
        let restored=false;
        for(let i=0;i<6000 && s.wave===15;i++) {
            s.update(1/30);
            if (!restored && s.spawnQueue.length && s.enemies.length) {
                s=reload(s);restored=true;assert.equal(s.watch.trial,2);assert.equal(s.watch.plan,'spread');
            }
        }
        assert.ok(restored);assert.equal(s.wave,16);assert.equal(s.chests,2);assert.equal(s.watch.last,2);
        assert.equal(s.watch.ore,p.ore);assert.equal(s.watch.clears,1);assert.ok(s.bag[id]);
        const copies=s.bag[id];s=reload(s);assert.ok(s.openChests());assert.ok(!s.openChests());
        assert.ok(s.choose(s.choices[0]));s.update(.1);assert.equal(s.bag[id],copies);assert.equal(s.watch.ore,p.ore);
        assert.ok(refine(s,design,0));assert.ok(s.equip(s.towers[0],id));s=reload(s);s.init();
        assert.equal(s.watch.levels[design],1);assert.equal(s.watch.ore,p.ore-1);assert.equal(s.bag[id],copies);
    } finally {Math.random=original;}
}
{
    const s=new Sim(), key='chicken_coop_v1_watch';const run=s.snapshot();delete run.watch;
    const restore=()=>{storage.set(key,JSON.stringify({version:1,run}));return new FarmSave(s,'watch').load()};
    assert.ok(restore());assert.deepEqual(s.watch,watchBook());
    for(const bad of [{ore:-1},{levels:[1]},{levels:Array(9).fill(6)},{plan:'spread'},{trial:1},{clears:1.5},{last:9}]){
        run.watch={...watchBook(),...bad};assert.ok(!restore());assert.deepEqual(s.watch,watchBook());
    }
}
console.log('Watch: 18 trial scenarios, save recovery, formation counters, guaranteed loot and permanent refining passed.');
