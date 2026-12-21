// node tools/test-return.cjs <Creator TypeScript module>
const {assert,Sim,load,reload,FarmSave,storage,enemy}=require('./test-workshop.cjs');
const {care,companion,reunionDue,promiseText}=load('./FarmLife');
const {openingSpot,waitingForFirstMove}=load('./Rookie');
const {validJournal}=load('./Journal');
const {CONFIG}=load('./Config');
const {dailyDrawerState}=load('./Nav');
assert.equal(dailyDrawerState(1,0),'今天先做');assert.equal(dailyDrawerState(0,1),'1/3');assert.equal(dailyDrawerState(0,3),'今日完成');
function clear(s) {
    s.journey.due=100;s.waveState='fighting';s.enemies=[];s.updateWave(.1);
    if(s.choices.length)s.choose(s.choices[0]);
}
{
    const s=new Sim();s.rookie.guided=true;s.rookie.accessFloor=1;
    assert.ok(waitingForFirstMove(s));s.startRaisingAllChicks();assert.ok(!waitingForFirstMove(s));
    const buy=type=>{const p=openingSpot(s);assert.equal(p.type,type);assert.ok(s.placeTower(p.x,p.y,type));};
    assert.ok(!s.placeTower(-100,30,'popcorn'));assert.equal(s.waveTimer,25);
    buy('popcorn');assert.equal(s.waveTimer,9);assert.equal(s.gold,45);assert.ok(!openingSpot(s));
    s.startNextWave();s.startNextWave();assert.equal(s.gold,55);clear(s);
    buy('slingshot');assert.ok(!openingSpot(s));clear(s);
    s.gold=74;assert.ok(!openingSpot(s));s.gold=150;buy('tesla');buy('tesla');assert.ok(!openingSpot(s));
    s.init();assert.ok(!openingSpot(s));s.rookie.guided=false;s.startRaisingAllChicks();s.placeTower(109,160,'popcorn');assert.equal(s.waveTimer,25);
}
{
    const s=new Sim();s.farm.level=2;s.gold=500;s.timeScale=10;
    assert.ok(s.placeTower(-315,20,'laser'));assert.ok(s.placeTower(-72,140,'laser'));const [a,b]=s.towers.slice(-2);
    const victim=enemy(s,'eagle',-210),hp=victim.hp;
    s.fireTower(a,victim);s.fireTower(b,victim);s.fireTower(a,victim);
    assert.equal(hp-victim.hp,3*Math.round(s.damageFor(a)*.78));assert.deepEqual(s.crystals.map(v=>v.side),[1,-1]);
    const copy=reload(s);assert.equal(copy.crystals.length,0);assert.equal(copy.enemies[0].hp,victim.hp);
    victim.x+=6;s.update(.04);assert.ok(s.crystals.every(v=>v.tx===victim.x && v.age<v.flight));
    victim.dead=true;const x=victim.x;victim.x=900;s.update(.06);assert.ok(s.crystals.every(v=>v.tx===x));
    s.update(.25);assert.equal(s.crystals.length,0);
    s.fireTower(b,enemy(s));s.init();assert.equal(s.crystals.length,0);
}
// The second burrow must survive a reload, be interruptible and never steal a boss slot.
const {cast,WINDUP}=load('./Adventure');
for (const wave of [6,8,10,13,15,18,23,25,28,30,35,48,60]) {
    const s=new Sim();s.wave=wave;s.waveState='spawning';s.timeScale=10;s.journey.scout=wave%5===3?'iron':'';
    s.setupWave(wave);
    const digs=s.spawnQueue.filter(p=>p.role==='siege');assert.equal(digs.length,wave>=13?2:1);
    if (wave<13) continue;
    assert.equal(s.spawnQueue.filter(p=>p.kind.endsWith('_boss')).length,wave%5?0:2);
    s.spawnQueue=s.spawnQueue.slice(s.spawnQueue.indexOf(digs[1]));s.spawnTimer=0;
    const mid=reload(s);mid.update(.05);const raider=mid.enemies[0];assert.ok(raider.windup>2.3);
    const copy=reload(mid);copy.journey.energy=100;assert.ok(cast(copy,0));assert.ok(!copy.enemies[0].markedGuards);
    mid.updateEnemies(WINDUP);assert.ok(mid.towers.some(t=>t.dazed && t.wear));
}
{
    const s=new Sim();s.wave=10;s.waveState='fighting';s.journey.energy=100;
    const e=enemy(s,'eagle_boss',-120);e.windup=2;
    s.applyDamage(e,100);assert.equal(e.hp,9955);
    s.applyDamage(e,100,true);assert.equal(e.hp,9855);
    e.fractured=1;s.applyDamage(e,100);assert.equal(e.hp,9755);
    e.fractured=0;assert.ok(cast(s,0));s.applyDamage(e,100);assert.equal(e.hp,9655);
}
const clock=Date.now,day=86400000;let now=Date.UTC(2026,11,17,15,59);
Date.now=()=>now;
try {
    let s=new Sim();s.farm.level=3;s.init();let c=s.chickens[1];
    assert.equal(care(s,c,c.trait),10);assert.equal(companion(s),c);s.selectBreeder(c);clear(s);
    assert.ok(!reunionDue(s));assert.equal(s.journal.stamps,0);assert.match(promiseText(s),/明天/);
    const f=new FarmSave(s,'reunion');f.suspend();now+=120000;f.resume();f.resume();
    assert.ok(reunionDue(s));assert.equal(s.journal.stamps,0);assert.match(promiseText(s),/今天/);
    s=reload(s);s.init();clear(s);assert.equal(s.journal.stamps,1);assert.equal(companion(s).love,20);
    s=reload(s);clear(s);assert.equal(s.journal.reunions,1);assert.equal(s.journal.stamps,1);
    now-=2*day;s.init();clear(s);assert.equal(s.journal.reunions,1);
    now+=8*day;s.selectBreeder(companion(s));s.init();clear(s);assert.equal(s.watch.ore,1);assert.equal(s.journal.reunions,2);
    s.farm.bestLove=companion(s).love=97;now+=day;clear(s);assert.equal(companion(s).love,100);assert.equal(s.watch.ore,3);
    now+=day;s=reload(s);s.init();clear(s);assert.equal(s.journal.reunions,3);assert.equal(s.watch.ore,3);assert.ok(!reunionDue(s));
    const snap=s.snapshot();delete snap.journal.reunionDay;delete snap.journal.reunions;
    storage.set('chicken_coop_v1_pre_return',JSON.stringify({version:1,run:snap}));const old=new Sim();
    assert.ok(new FarmSave(old,'pre_return').load());assert.ok(!reunionDue(old));assert.equal(old.journal.reunionDay,old.journal.day);
    for (const bad of [{reunions:-1},{reunions:4},{reunionDay:old.journal.day+1},{reunions:1,reunionDay:-1}])assert.ok(!validJournal({...old.journal,...bad}));
} finally {Date.now=clock;}
{
    const s=new Sim();
    s.wave=7;s.waveState='over';s.coopHp=0;s.gold=777;
    const best=s.farm.bestWave, before=s.snapshot();
    assert.ok(s.restartAfterDefeat());
    assert.equal(s.waveState,'prepare');assert.equal(s.wave,1);assert.equal(s.gold,CONFIG.INIT_GOLD+s.farm.goldBonus);
    assert.equal(s.farm.bestWave,best);assert.equal(s.chests,0);assert.equal(s.choices.length,0);
    const after=s.snapshot();
    assert.ok(!s.restartAfterDefeat());
    assert.equal(s.gold,after.gold);assert.equal(s.wave,after.wave);assert.equal(s.farm.bestWave,best);
    assert.notEqual(before.waveState,after.waveState);
}
console.log('Opening, two raids, boss armor counters, rabbit volley at 10x, save/load, midnight, skipped days, rebuild, cap and legacy migration passed');
