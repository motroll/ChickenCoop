// node tools/test-life.cjs <Creator TypeScript module>
const {assert,Sim,load,reload,enemy,FarmSave,storage}=require('./test-workshop.cjs');
const {HEROES,affection,appoint,care,captain,nextName,nickname,service,rankOf,prosperity,district}=load('./FarmLife');
const {VillageClient}=load('./VillageClient');
function farm(level) {const s=new Sim();s.farm.level=level;s.init();s.journey.due=100;return s;}
function finish(s) {s.enemies=[];s.waveState='fighting';s.updateWave(.1);if(s.choices.length)s.choose(s.choices[0]);}
{
    const s=farm(2),c=s.chickens[0];assert.equal(care(s,c,c.trait),0);assert.equal(appoint(s,s.towers[0]),false);
    s.farm.level=3;assert.equal(care(s,c,3),0);assert.equal(care(s,{...c},0),0);assert.equal(care(s,c,c.trait),10);
    assert.equal(care(s,s.chickens[1],0),0);assert.ok(!s.saleStock('adult').ids.includes(c.id));
    const copy=reload(s);assert.equal(care(copy,copy.chickens[0],1),0);
    finish(s);assert.equal(care(s,c,c.trait),10);assert.equal(affection(c),5);assert.equal(s.eggRate(c,1),1.05);
    finish(s);assert.equal(care(s,c,(c.trait+1)%3),4);
    const name=nickname(c);c.callSign=nextName(c,s.chickens);assert.notEqual(nickname(c),name);
    s.selectBreeder(c);s.init();assert.equal(s.chickens[0].callSign,c.callSign);assert.equal(s.chickens[0].love,24);
    s.farm.nestLevel=7;s.farm.pasture=3;s.farm.level=26;while(s.freeBeds)s.addChicken('chick');
    assert.equal(new Set(s.chickens.map(nickname)).size,72);assert.equal(reload(s).chickens.length,72);
}
for (const type of HEROES) {
    const s=farm(8);s.gold=1000;assert.ok(s.placeTower(-284,-35,type));const t=s.towers.at(-1);
    assert.ok(appoint(s,t));assert.equal(captain(reload(s)).id,t.id);s.waveState='fighting';assert.ok(!appoint(s,null));
    const a=enemy(s,'eagle'),b=enemy(s,'wolf');s.coopHp-=100;s.journey.energy=0;t.wear=30;t.cooldownTimer=2;
    assert.ok(s.rally());assert.ok(s.book.ordered);
    switch(type){
        case 'popcorn':assert.equal(t.wear,15);break;
        case 'slingshot':assert.equal(a.slowFactor,.5);assert.equal(b.slowTimer,0);break;
        case 'trap':assert.ok(b.stunTimer>0);assert.equal(a.stunTimer,0);break;
        case 'tesla':assert.equal(s.journey.energy,7);break;
        case 'laser':assert.equal(t.cooldownTimer,0);break;
        case 'frost':assert.ok(b.frozen && a.frozen);break;
        case 'bull':assert.equal(b.fractured,3);assert.ok(!a.fractured);break;
        case 'fox':assert.equal(s.coopMaxHp-s.coopHp,68);break;
    }
    const copy=reload(s);copy.rallySeconds=-1;const hp=copy.coopHp,energy=copy.journey.energy,wear=captain(copy).wear;
    assert.ok(copy.rally());assert.equal(copy.coopHp,hp);assert.equal(copy.journey.energy,energy);assert.equal(captain(copy).wear,wear);
    finish(copy);assert.equal(service(copy.farm,type),1);assert.ok(!copy.book.ordered);
    copy.wave=5;const bird=copy.chickens[0];copy.selectBreeder(bird);copy.farm.bestLove=bird.love=50;finish(copy);
    assert.equal(service(copy.farm,type),5);assert.equal(rankOf(copy.farm,type),2);
    copy.hitGuard(captain(copy),10000);assert.ok(!captain(copy));assert.equal(reload(copy).book.leader,0);
    copy.init();assert.equal(service(copy.farm,type),5);assert.ok(!captain(copy));
}
{
    const s=farm(8);const t=s.towers[0];appoint(s,t);s.waveState='fighting';enemy(s);t.dazed=1;s.rally();assert.ok(!s.book.ordered);
    s.sellTower(t.id);finish(s);assert.equal(service(s.farm,t.type),0);assert.equal(s.book.leader,0);
    s.farm.level=30;Object.assign(s.farm,{pasture:3,nursery:3,nestLevel:7,incubatorLevel:4});
    assert.equal(prosperity(s.farm),100);assert.equal(district(s.farm),5);s.towers[0].wear=12;s.wave=10;s.journey.energy=0;
    const before=s.watch.ore;finish(s);assert.equal(s.towers[0].wear,2);assert.equal(s.journey.energy,5);assert.equal(s.watch.ore,before+2);
    assert.equal(reload(s).watch.ore,s.watch.ore);s.init();assert.equal(district(s.farm),5);
    const client=new VillageClient(s,new FarmSave(s,'life'));s.farm.service[0]=10;
    client.mergeProgress({...s.farm,bestLove:80,service:[1,30,0,0,0,0,0,0]});
    assert.deepEqual(s.farm.service.slice(0,2),[10,30]);assert.equal(s.farm.bestLove,80);
    client.mergeProgress({...s.farm,bestLove:91,service:[99]});assert.equal(s.farm.bestLove,80);
}
{
    const run=farm(12).snapshot();delete run.farm.bestLove;delete run.farm.service;delete run.book.cared;delete run.book.ordered;delete run.book.leader;
    for (const c of run.chickens) {delete c.love;delete c.callSign;}
    const read=data=>{storage.set('chicken_coop_v1_life',JSON.stringify({version:1,run:data}));const s=new Sim();return new FarmSave(s,'life').load()?s:null;};
    const migrated=read(run);assert.ok(migrated);assert.equal(migrated.farm.level,12);assert.equal(migrated.chickens[0].love,0);
    const r=migrated.snapshot();r.book.leader=123456;assert.equal(read(r),null);r.book.leader=0;r.chickens[0].love=-1;assert.equal(read(r),null);
}
console.log('Life: 72 names, affection, breeder, 8 captains, command cooldown, benefits, village merge and migration passed');
