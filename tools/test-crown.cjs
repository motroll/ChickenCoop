// node tools/test-crown.cjs [Creator TypeScript module path]
const {assert,Sim,FarmSave,reload,storage,withRoll,enemy,load}=require('./test-workshop.cjs');
const {bossAction,cast,WINDUP}=load('./Adventure');
const {GEAR}=load('./Workshop');
function battle() {
    const s=new Sim();s.wave=5;s.waveState='fighting';s.timeScale=10;s.journey.energy=100;
    return s;
}
// Half HP during the first warning queues a distinct second skill without replacing the first.
{
    const s=battle(), e=enemy(s,'weasel_boss',-235);
    bossAction(s,e,.1);s.applyDamage(e,5100);assert.ok(e.enraged);
    bossAction(s,e,WINDUP);assert.ok(e.sprint);assert.equal(e.hp,4900);
    bossAction(s,e,.1);assert.ok(e.secondCast && e.windup>2);
    const copy=reload(s), king=copy.enemies[0];bossAction(copy,king,WINDUP);
    assert.equal(king.hp,6100);copy.applyDamage(king,1300);bossAction(copy,king,.1);
    assert.equal(king.windup,0);assert.equal(king.hp,4800);
}
// At 10x the second warning gets real time even after opening cast was interrupted.
{
    const s=battle(), e=enemy(s,'eagle_boss',50);s.towers.forEach(t=>t.cooldownTimer=10);
    bossAction(s,e,.05);assert.ok(cast(s,0));s.applyDamage(e,5200);e.stunTimer=0;
    s.update(.1);assert.ok(e.windup>2.35);assert.equal(e.markedGuards.length,2);
    const ids=[...e.markedGuards];e.frozen=.8;s.update(.1);assert.ok(e.windup>2.25 && e.windup<=2.3);
    const c=reload(s), bird=c.enemies[0];assert.deepEqual(bird.markedGuards,ids);
    c.journey.cooldown=0;assert.ok(cast(c,0));assert.equal(bird.windup,0);assert.equal(bird.markedGuards,undefined);
    bossAction(c,bird,3);assert.ok(c.towers.every(t=>!t.dazed));
    // Target IDs persist, even if a tower has been sold and the list is reordered.
    const d=reload(s);d.towers=d.towers.filter(t=>t.id!==ids[0]).reverse();
    bossAction(d,d.enemies[0],3);assert.deepEqual(d.towers.filter(t=>t.dazed).map(t=>t.id),ids.slice(1));
}
// A third drop grants exactly one matching epic in addition to ordinary loot, even across rebuilds.
for (const [kind,key,name] of [['eagle_boss','quills','冰鸾羽'],['weasel_boss','fangs','狮王之心']]) {
    let s=battle();const id=GEAR.find(g=>g.name===name && g.grade===3).id;
    for(let i=1;i<=4;i++) {
        const boss=enemy(s,kind);withRoll(.95,()=>{s.applyDamage(boss,20000);s.applyDamage(boss,20000)});
        assert.equal(s.journey[key],i);assert.equal(s.bag[id],Math.floor(i/3));
        assert.equal(s.chests,1);s=reload(s);s.init();assert.equal(s.journey[key],i);
    }
}
// No silent reset of corrupted counters; missing pre-feature fields migrate together.
{
    const s=battle();new FarmSave(s,'old').flush();const key='chicken_coop_v1_old';
    const snap=JSON.parse(storage.get(key));delete snap.run.journey.fangs;delete snap.run.journey.quills;
    storage.set(key,JSON.stringify(snap));const c=new Sim();assert.ok(new FarmSave(c,'old').load());assert.equal(c.journey.fangs,0);
    snap.run.journey.fangs=-1;snap.run.journey.quills=0;storage.set(key,JSON.stringify(snap));assert.ok(!new FarmSave(c,'old').load());
}
console.log('Crown: two phases, controls, 10x, target IDs, interrupts, rewards, rebuilds and migration passed.');
