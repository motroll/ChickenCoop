// node tools/test-siege.cjs [path to the Creator TypeScript module]
const {assert, Sim, reload, enemy, load, FarmSave, storage, withRoll} = require('./test-workshop.cjs');
const {guardHP,repairPrice,salvage,hasRaid,placementGroup,raidDamage} = load('./Siege');
const {cast,WINDUP} = load('./Adventure');
const {CONFIG} = load('./Config');
function formation(spacing) {
    const s = new Sim(); s.towers=[]; s.gold=5000; s.wave=6; s.waveState='fighting';
    for (let i=0;i<5;i++) assert.ok(s.placeTower(-520+i*spacing,-100,'popcorn'));
    return s;
}
function raid(s) {
    s.spawnEnemy('weasel','siege');
    return s.enemies.at(-1);
}
{
    const s = new Sim(); s.gold = 50000;
    for(let i=0;s.towers.length<CONFIG.GUARD_LIMIT;i++) assert.ok(s.placeTower(-560+(i%16)*50,-170+Math.floor(i/16)*50,'trap'));
    const gold = s.gold;
    assert.equal(s.towers.length,24);assert.ok(!s.placeTower(240,145,'trap'));assert.equal(s.gold,gold);
    assert.ok(s.moveGuard(s.towers[0],60,150));assert.equal(s.towers.length,24);assert.equal(s.gold,gold);
    s.towers.push({...s.towers[0],id:s.nextId++,x:300,y:100});
    assert.ok(s.moveGuard(s.towers[0],110,145));assert.equal(s.towers.length,25);assert.equal(s.gold,gold);
    const old = reload(s);assert.equal(old.towers.length,25);assert.ok(!old.placeTower(240,145,'trap'));
    for(let i=0;i<2;i++)old.sellTower(old.towers[0].id);
    assert.ok(old.placeTower(240,145,'trap'));
}
{
    const s = new Sim(); s.farm.level=2; s.gold=500; const t=s.towers[0];
    s.hitGuard(t,72);assert.ok(s.upgradeTower(t.id));assert.equal(guardHP(t)-t.wear,88);
    const fee=repairPrice(t);assert.ok(fee>0);assert.equal(salvage(t)+fee,Math.round(t.totalInvested*.7));
    s.gold=fee-1;assert.ok(!s.repairGuard(t));assert.equal(t.wear,72);
    s.gold=fee;assert.ok(s.repairGuard(t));assert.equal(s.gold,0);assert.ok(!s.repairGuard(t));
    s.hitGuard(t,61);const refund=salvage(t);s.sellTower(t.id);assert.equal(s.gold,refund);
    const u=s.towers[0];for (const id of [1,7,13]) { s.bag[id]=1;assert.ok(s.equip(u,id)); }
    s.hitGuard(u,guardHP(u));s.hitGuard(u,1);
    assert.ok(!s.towers.includes(u));assert.equal(s.gold,refund);
    for (const id of [1,7,13]) assert.equal(s.bag[id],1);
}
for (const spacing of [40,110]) {
    const s=formation(spacing);
    for (const w of [6,8,10]) {
        s.wave=w;s.enemies=[];
        // Always enter from the same side so separated targets do not alternate between lanes.
        withRoll(.8, () => assert.equal(raid(s).markedGuards.length,spacing===40?5:1));
        const e=s.enemies[0];
        s.updateEnemies(WINDUP);assert.ok(!e.dig && !e.markedGuards);
        if(w===6)assert.equal(s.towers.filter(t=>t.wear).length,spacing===40?5:1);
    }
    assert.equal(s.towers.length,spacing===40?0:4);
}
{
    const s=formation(40);s.timeScale=10;s.journey.energy=100;
    const e=raid(s);s.update(.1);assert.ok(Math.abs(e.windup-(WINDUP-.1))<.001);
    const copy=reload(s);assert.ok(cast(copy,0));assert.ok(!copy.enemies[0].dig && !copy.enemies[0].markedGuards);
    for(let i=0;i<40;i++)copy.updateEnemies(.1);
    assert.ok(copy.towers.every(t=>!t.wear));assert.ok(reload(copy));
    const t=s.towers[2];s.sellTower(t.id);assert.ok(s.placeTower(t.x,t.y,'trap'));
    const resumed=reload(s);resumed.updateEnemies(WINDUP);
    assert.equal(resumed.towers.filter(t=>t.wear).length,4);assert.ok(!resumed.towers.at(-1).wear);
    assert.equal(reload(resumed).towers[0].wear,48);
}
{
    const s=new Sim();s.wave=5;s.setupWave(5);assert.ok(!s.spawnQueue.some(e=>e.role==='siege'));
    s.wave=6;s.setupWave(6);assert.equal(reload(s).spawnQueue.filter(e=>e.role==='siege').length,1);
    const t=s.towers[0], wolf=enemy(s,'wolf',t.x);wolf.y=t.y;
    s.updateEnemies(.01);assert.equal(wolf.claw.id,t.id);const copy=reload(s);
    wolf.stunTimer=.25;s.updateEnemies(.05);assert.ok(wolf.swiped && !t.wear);
    copy.updateEnemies(.31);assert.equal(copy.towers[0].wear,22);
    copy.updateEnemies(.31);assert.equal(copy.towers[0].wear,22);
    const stored=JSON.parse(storage.get('chicken_coop_v1_test'));
    stored.run.towers[0].wear=120;storage.set('chicken_coop_v1_test',JSON.stringify(stored));
    assert.ok(!new FarmSave(new Sim(),'test').load());
}
{
    const s=new Sim(); s.farm.level=2; const [t,other]=s.towers;
    s.bag[1]=1;assert.ok(s.equip(t,1));assert.ok(s.upgradeTower(t.id));
    s.hitGuard(t,82);s.hitGuard(other,70);
    const old={...t};
    for (const pos of [[other.x,other.y],[-100,30],[NaN,15],[400,5]]) {
        assert.ok(!s.moveGuard(t,...pos));assert.deepEqual(t,old);
    }
    const gold=s.gold;assert.ok(s.moveGuard(t,-370,40));assert.equal(s.gold,gold);
    assert.deepEqual(t,{...old,x:-370,y:40});
    const copy=reload(s);assert.equal(copy.towers[0].x,-370);assert.equal(copy.towers[0].wear,82);
    assert.equal(copy.towers[0].gear[0],1);
    const cost=repairPrice(t)+repairPrice(other);assert.deepEqual(s.repairQuote(),{count:2,cost});
    s.gold=cost-1;assert.ok(!s.repairFormation());assert.equal(t.wear,82);assert.equal(other.wear,70);
    s.gold=cost;s.waveState='spawning';assert.ok(!s.moveGuard(t,-400,0));assert.ok(!s.repairFormation());
    s.waveState='prepare';assert.ok(s.repairFormation());assert.equal(s.gold,0);assert.ok(!s.repairFormation());
    assert.ok(s.towers.every(v=>!v.wear));
}
{
    const s=formation(82), t=s.towers[0];
    // Even an end point can be hit by a cluster centered on its neighbor.
    assert.equal(placementGroup(s.towers,t,t).hits,3);
    assert.equal(placementGroup(s.towers,{x:-520,y:40},t).hits,1);
    assert.equal(placementGroup(formation(40).towers,{x:-440,y:-60}).hits,5);
    for (let wave=1;wave<=40;wave++) {
        s.wave=wave;s.setupWave(wave);
        assert.equal(s.spawnQueue.some(e=>e.role==='siege'),hasRaid(wave));
    }
    assert.equal(raidDamage(8),52);assert.equal(raidDamage(100),110);
}
{
    const dense=formation(40); dense.wave=20;
    const denseHp=dense.coopHp; withRoll(.8,()=>raid(dense)); dense.updateEnemies(WINDUP);
    assert.ok(dense.coopHp<denseHp,'late dense raid should create a coop shock');
    const spread=formation(110); spread.wave=20;
    const spreadHp=spread.coopHp; withRoll(.8,()=>raid(spread)); spread.updateEnemies(WINDUP);
    assert.equal(spread.coopHp,spreadHp,'spread formation should avoid the coop shock');
}
console.log('Siege: limit, legacy overflow, gear, repairs, formation preview, moves, telegraphs and saves passed.');
