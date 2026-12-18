// node tools/test-hunt.cjs [Creator TypeScript module]
const {Sim,load,assert,storage,FarmSave,enemy,reload}=require('./test-workshop.cjs');
const {chooseTrial,flagCover,huntBook}=load('./NightWatch');
const {lightLamp}=load('./Orchard');
const {callFront,tickField}=load('./FieldTactics');
const {resolveEvent}=load('./Adventure');
function clear(s){
    s.journey.due=1000;s.enemies=[];s.spawnQueue=[];s.waveState='fighting';s.updateWave(.01);
    if(s.journey.event>=0)assert.equal(resolveEvent(s,false),'');
    if(s.choices.length && !s.journey.settlement)assert(s.choose(s.choices[0]));
}
function onward(s,opt){
    assert(s.continueJourney(opt));assert(!s.continueJourney(!opt));
    if(s.choices.length)assert(s.choose(s.choices[0]));
}
function story(){const s=new Sim();s.wave=30;clear(s);return s;}
for(const [tier,hit,lit,stars] of [[0,false,false,0],[1,false,false,1],[2,true,false,2],[2,false,true,2],[2,false,false,3]]){
    const s=new Sim();s.wave=10;s.waveTimer=16;assert(chooseTrial(s,10,tier));s.waveState='fighting';
    if(hit){s.damageCoop(123,enemy(s));s.coopHp=s.coopMaxHp;}
    if(lit){assert(lightLamp(s));s.book.lamp=0;}
    clear(s);assert.equal(s.watch.hunt.stars[1],stars);
    const c=reload(s);c.init();assert.equal(c.watch.hunt.stars[1],stars);
    c.wave=10;clear(c);assert.equal(c.watch.hunt.stars[1],stars);
}
{
    const s=new Sim();s.wave=30;s.waveTimer=16;assert(chooseTrial(s,30,2));s.waveState='fighting';
    const flag=enemy(s,'wolf',-460);flag.affix='iron';const mate=enemy(s,'weasel',-457);
    s.towers=s.towers.slice(0,1);const tower=s.towers[0];tower.x=-260;tower.y=0;tower.range=260;
    assert.equal(flagCover(s,flag),0);s.applyDamage(mate,100);assert.equal(mate.hp,9940);
    s.updateTowers(.1);assert.equal(tower.targetEnemyId,null);
    tower.x=-320;s.updateTowers(.1);assert.equal(tower.targetEnemyId,mate.id);
    tower.x=-260;flag.fractured=1;assert.equal(flagCover(s,mate),0);s.updateTowers(.1);assert.equal(tower.targetEnemyId,mate.id);
    flag.fractured=0;flag.frozen=.3;assert.equal(flagCover(s,mate),0);flag.frozen=0;
    assert(lightLamp(s));assert.equal(flagCover(s,mate),0);s.updateTowers(.1);assert.equal(tower.targetEnemyId,mate.id);
}
{
    let s=story();assert(!s.watch.hunt.active);const ordinary=reload(s);onward(ordinary,false);
    onward(s,true);assert(s.watch.hunt.active);
    for(let i=0;i<5;i++){
        for(const sim of [s,ordinary]){sim.waveState='spawning';sim.setupWave(sim.wave);}
        assert.equal(s.spawnQueue.length,ordinary.spawnQueue.length);
        assert.equal(s.spawnQueue.filter(p=>p.affix).length-ordinary.spawnQueue.filter(p=>p.affix).length,i?i+1:0);
        if(i===2||i===4){callFront(s);callFront(ordinary);assert(s.field.front && !ordinary.field.front);s=reload(s);tickField(s,5);}
        clear(s);clear(ordinary);s=reload(s);
    }
    assert.equal(s.watch.hunt.last,5);assert.equal(s.watch.ore-ordinary.watch.ore,5);
    const ore=s.watch.ore;s=reload(reload(s));assert.equal(s.watch.ore,ore);
    assert.equal(s.watch.hunt.streak,1);onward(s,true);s.reports.current.fallen=1;
    for(let i=0;i<5;i++)clear(s);
    assert.equal(s.watch.hunt.last,3);assert.equal(s.watch.hunt.longest,2);
    onward(s,true);s.reports.current.interrupts=3;for(let i=0;i<5;i++)clear(s);
    assert.equal(s.watch.hunt.last,5);assert.equal(s.watch.hunt.streak,3);onward(s,false);
    assert(!s.watch.hunt.active && !s.watch.hunt.streak);s.init();s=reload(s);
    assert.equal(s.watch.hunt.longest,3);assert.equal(s.watch.hunt.wins,3);assert.equal(s.watch.hunt.best,3);
}
{
    const s=story();onward(s,true);s.reports.current.loss[2]=1;
    for(let i=0;i<5;i++)clear(s);assert.equal(s.watch.hunt.last,3);
    onward(s,true);s.waveState='over';s.coopHp=0;const c=reload(s);c.init();
    assert.equal(c.watch.hunt.wins,1);assert.equal(c.watch.hunt.streak,0);assert(!c.watch.hunt.active);
}
{
    const raw=new Sim().snapshot();delete raw.watch.hunt;const s=new Sim();
    const read=()=>{storage.set('chicken_coop_v1_hunt',JSON.stringify({version:1,run:raw}));return new FarmSave(s,'hunt').load();};
    assert(read());assert.deepEqual(s.watch.hunt,huntBook());
    for(const bad of [{active:true},{stars:[1]},{stars:[1,0,0,0,0,4]},{best:-2},{last:3},{streak:1},{wins:1}]){
        raw.watch.hunt={...huntBook(),...bad};assert(!read());assert.deepEqual(s.watch.hunt,huntBook());
    }
}
console.log('Hunt: flag cover, range counters, medals, independent contracts, weather, streaks, receipts and migration passed');
