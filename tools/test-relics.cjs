// node tools/test-relics.cjs [Creator TypeScript module]
const {Sim,load,enemy,reload,FarmSave,storage,assert,withRoll}=require('./test-workshop.cjs');
const {GEAR,bonus,matchingGear,relicBook}=load('./Workshop');
const {refine,gearPercent}=load('./NightWatch');
const kings=[['wolf','leader'],['tiger','roar'],['lion','pack']];
function kill(s,i,roll=.99){
    const [kind,role]=kings[i];
    withRoll(roll,()=>{
        s.spawnEnemy(kind,role);
        const e=s.enemies.at(-1),before=s.watch.relics[i].kills;
        s.applyDamage(e,1e7,true);s.applyDamage(e,1e7,true);
        assert.equal(s.watch.relics[i].kills,before+1);
        assert.equal(s.relicNotice.index,i);
    });
    return s.relicNotice.id;
}
function read(run,pass=true){
    storage.set('chicken_coop_v1_relic',JSON.stringify({version:1,run}));
    const s=new Sim();assert.equal(new FarmSave(s,'relic').load(),pass);return s;
}
{
    let s=new Sim();s.farm.level=10;s.wave=19;s.waveState='fighting';
    for(const [k] of kings)s.applyDamage(enemy(s,k),1e7,true);
    assert.deepEqual(s.watch.relics,relicBook());assert.equal(s.relicNotice,null);
    for(let i=0;i<3;i++){
        const id=kill(s,i);assert.equal(id,69+18*i);assert.equal(s.bag[id],1);
        assert(s.highlights.some(h=>h.icon==='gear_'+GEAR[id-1].icon));
        assert(s.equip(s.towers[i],id));assert.equal(kill(s,i),0);
    }
    s=reload(s);assert(!s.relicNotice);assert.equal(kill(s,0),0);
    s.init();assert.deepEqual(s.watch.relics.map(r=>r.misses),[2,1,1]);
    assert(s.equip(s.towers[0],69));assert.equal(kill(s,0),63); // never duplicate a worn part while incomplete
    assert.equal(s.watch.relics[0].misses,0);assert.equal(kill(s,0,.39),57);
    assert.deepEqual(matchingGear(s.towers[0],s.bag,3),[57,63]);
    assert.equal(kill(s,1),0);assert.equal(kill(s,1),81);
    assert.equal(kill(s,2,.001),96);assert.equal(s.watch.relics[2].last,96);
    s.bag[57]=3;assert(s.merge(57));assert.equal(s.bag[58],1);
    s.gold=1000;s.watch.ore=10;assert(refine(s,9,0));assert(!refine(s,9,0));
    assert.equal(gearPercent(s.watch,58),GEAR[57].percent+1);
    assert(s.equip(s.towers[0],58));assert(s.equip(s.towers[0],63));
    assert.equal(bonus(s.towers[0]),'pursuit');s.sellTower(s.towers[0].id);
    for(const id of [58,63,69])assert.equal(s.bag[id],1);
    s.init();s=reload(s);assert.equal(s.watch.levels[9],1);
    for(const invalid of [{misses:3},{misses:-1},{last:81},{kills:0}]){
        const raw=JSON.parse(JSON.stringify(s.snapshot()));Object.assign(raw.watch.relics[0],invalid);read(raw,false);
    }
    const old=s.snapshot();old.bag=old.bag.slice(0,55);old.bag[54]=7;read(old,false);
    delete old.watch.relics;old.watch.levels=old.watch.levels.slice(0,9);old.watch.levels[8]=3;
    const migrated=read(old);assert.equal(migrated.bag[54],7);assert.equal(migrated.bag.length,109);
    assert.equal(migrated.watch.levels[8],3);assert.equal(migrated.watch.levels[9],0);
    assert.deepEqual(migrated.watch.relics,relicBook());
}
{
    const s=new Sim(),t=s.towers[0],e=enemy(s);e.hp=5000;e.affix='rush';e.sprint=2;
    t.gear=[57,63,0];s.guardHit('popcorn',e,100,bonus(t),false,false);
    assert.equal(e.hp,4888);assert.equal(e.sprint,2);
    assert.equal(s.relicCues[0].kind,'fang');assert(!s.relicCues[0].strong);
    t.gear[2]=69;s.fireTower(t,e);assert.equal(s.bullets[0].setBonus,'pursuit');s.takeOff(t,2);
    const c=reload(s);assert.equal(c.bullets[0].setBonus,'pursuit');assert.equal(c.relicCues.length,0);
    for(let i=0;i<120 && c.bullets.length;i++)c.updateBullets(1/60);
    assert(c.enemies[0].hp<4888);assert.equal(c.enemies[0].sprint,0);assert(c.enemies[0].spent);
    assert.equal(c.relicCues[0].kind,'fang');assert(c.relicCues[0].strong);
}
{
    const s=new Sim(),t=s.towers[0],e=enemy(s,'tiger');e.windup=1;e.affix='iron';
    t.gear=[75,81,0];s.guardHit('popcorn',e,100,bonus(t),false,false);assert(e.hp>9890);
    t.gear[2]=87;const hp=e.hp;s.guardHit('popcorn',e,100,bonus(t),false,false);assert.equal(hp-e.hp,110);
    assert.deepEqual(s.relicCues.map(c=>[c.kind,c.strong]),[['rend',true]]);
    t.gear=[93,99,0];t.dazed=2;s.hitGuard(t,20);assert.equal(t.wear,16);s.updateTowers(.25);assert.equal(t.dazed,1.75);
    assert.equal(s.relicCues[1].kind,'ward');assert(!s.relicCues[1].strong);
    t.gear[2]=105;s.updateTowers(.25);assert.equal(t.dazed,1.25);
    s.updateTowers(.625);assert.equal(t.dazed,0);assert(s.relicCues[1].strong);
}
{
    const s=new Sim(),t=s.towers[0],e=enemy(s);
    // No flash on a non-qualifying hit or a chip hit which rounding didn't reduce.
    s.guardHit('laser',e,10,'pursuit',false,false);s.guardHit('fox',e,10,'breach',false,false);
    t.gear=[93,99,105];s.hitGuard(t,1);assert.equal(s.relicCues.length,0);
    e.hp=5000;
    for(let i=0;i<20;i++)s.guardHit('laser',e,100,'pursuit',false,false);
    assert.equal(e.hp,2760);assert.equal(s.relicCues.length,1);
    for(let i=1;i<10;i++){
        const other=enemy(s,'wolf',-60*i);other.sprint=1;
        s.guardHit('laser',other,100,'pursuit',false,false);
        assert.equal(other.sprint,0);assert.equal(other.hp,9900);
    }
    assert.equal(s.relicCues.length,3);s.hitGuard(t,20);assert.equal(s.relicCues.length,4);
    s.timeScale=10;s.hitStopTimer=1;s.update(.1);assert.equal(s.relicCues.length,4);
    for(let i=0;i<4;i++)s.update(.1);assert.equal(s.relicCues.length,0);
    s.hitGuard(t,20);assert(s.relicCues.length);s.init();assert.equal(s.relicCues.length,0);
}
console.log('Relics: first kills, independent pity, duplicate protection, migration, forge, projectile snapshots all six effects, visual triggers, crowd limits and real-time expiry passed.');
