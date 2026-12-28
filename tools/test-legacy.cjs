// node tools/test-legacy.cjs [Creator TypeScript path]
const {Sim,assert,reload,load,withRoll,FarmSave,storage,enemy}=require('./test-workshop.cjs');
const {evolve,evolutionWave,evolutionSize,forecastPack,EVOLUTIONS}=load('./WildPacks');
const {VillageClient}=load('./VillageClient');
const {CONFIG}=load('./Config');
const {xpFor}=load('./Growth');
const squad=(...types)=>types.map(type=>({...CONFIG.TOWERS[type],type,level:1}));
const air=squad(...Array(8).fill('slingshot')), ground=squad(...Array(8).fill('popcorn'));
const mixed=squad('fox','bull','trap','tesla','slingshot','frost','popcorn','popcorn');
assert.equal(evolve(12,mixed),'');assert.equal(evolve(12,air),'shell');assert.equal(evolve(12,ground),'sky');
assert.equal(evolve(12,[...air.slice(1),mixed[0]]),'mend');assert.equal(evolve(12,ground.slice(1)),'');
assert.equal(evolve(12,[...mixed,...Array(4).fill({...ground[0],level:5})]),'sky');
for(let w=1;w<=80;w++) {
    if(!evolutionWave(w)){assert.equal(evolve(w,ground),'');continue;}
    for(const [key,v] of Object.entries(EVOLUTIONS)) {
        const setup=plan=>{
            const s=new Sim();s.wave=w;s.journey.raid=2;s.journey.scout='heart';s.watch.evolution=plan;
            withRoll(.01,()=>s.setupWave(w));return s.spawnQueue;
        };
        const orig=setup(''),changed=setup(key);
        const replacements=changed.filter((p,i)=>p.kind!==orig[i].kind);
        assert.equal(replacements.length,evolutionSize(w),`wave ${w}`);
        assert.ok(replacements.every(p=>p.kind===v.kind && p.affix===v.affix));
        assert.deepEqual(changed.map(p=>p.delay),orig.map(p=>p.delay));
        orig.forEach((p,i)=>{if(i<2 || p.affix || p.role || p.lane)assert.deepEqual(changed[i],p)});
    }
}
{
    const s=new Sim();s.wave=11;s.waveState='fighting';s.gold=5000;s.farm.level=12;
    for(const [x,y] of [[-284,-35],[73,-36],[-168,135],[-191,102],[-9,124]])assert.ok(s.placeTower(x,y,'popcorn'));
    s.updateWave(.1);assert.equal(s.watch.evolution,'sky');assert.match(forecastPack(s),/疾风鹰/);
    s.journey.scout='iron';s.towers.splice(3);const n=reload(s);assert.equal(n.watch.evolution,'sky');load('./Adventure').resolveEvent(n,false);n.waveTimer=0;n.updateWave(.1);
    assert.equal(n.spawnQueue.filter(p=>p.kind==='eagle' && p.affix==='rush').length,2);
    assert.deepEqual(reload(n).spawnQueue,JSON.parse(JSON.stringify(n.spawnQueue)));
    n.init();assert.equal(n.watch.evolution,'');
}
{
    const s=new Sim(), a=enemy(s,'wolf');a.affix='iron';s.applyDamage(a,100);assert.equal(a.hp,9935);
    a.fractured=1;s.applyDamage(a,100);assert.equal(a.hp,9835);
    for(const frozen of [0,1]) {const b=enemy(s,'wolf');b.affix='heart';b.frozen=frozen;s.applyDamage(b,5100);assert.equal(b.hp,frozen?4900:7100);}
    const c=enemy(s,'eagle');c.affix='rush';s.book.lamp=1;s.updateEnemies(.01);assert.ok(c.spent);
}
function ready() {
    const s=new Sim();s.farm.level=29;s.farm.nursery=2;s.init();s.wave=31;s.farm.bestWave=30;s.gainXP(xpFor(29)+899);
    assert.equal(s.farm.xp,0);assert.equal(s.farm.reputation,899);assert.ok(!s.inherit(1,0));s.gainXP(1);return s;
}
{
    const s=ready(),save=new FarmSave(s,'legacy');s.chickens[0].locked=s.chickens[0].breeder=true;s.chickens[0].breed='gold';
    s.perks.power=1;s.bag[1]=2;s.gold=11000;s.waveState='fighting';assert.ok(!s.inherit(1,0));s.waveState='prepare';
    assert.ok(!s.inherit(0,0) && !s.inherit(4,0) && !s.inherit(1,1));
    const set=load('cc').sys.localStorage,write=set.setItem;let attempts=0;
    set.setItem=(...args)=>{if(++attempts===2)throw Error('full');write(...args)};
    try {assert.ok(!save.inherit(1,0));} finally {set.setItem=write;}
    assert.equal(s.gold,11000);assert.equal(s.wave,31);assert.equal(s.farm.reputation,900);assert.equal(s.perks.power,1);
    assert.ok(save.inherit(1,0));assert.ok(!save.inherit(1,0));const n=reload(s);
    assert.equal(n.farm.reputation,0);assert.equal(n.farm.level,30);assert.equal(n.wave,1);assert.equal(n.production,1.08);
    assert.equal(n.chickens[0].breed,'gold');assert.equal(n.farm.nursery,2);assert.equal(n.bag[1],2);assert.deepEqual(n.perks,{});
    n.gainXP(4800);assert.ok(!n.inherit(2,1));n.wave=31;assert.ok(n.inherit(2,1));assert.equal(n.production,1);assert.ok(Math.abs(n.growthRate-1.39)<1e-6); // 传承成长 + 育雏房群体照料
    n.wave=31;assert.ok(n.inherit(3,2));n.coopHp-=90;n.waveState='fighting';n.updateWave(.1);assert.equal(n.coopMaxHp-n.coopHp,45);
    load('./Adventure').resolveEvent(n,false);n.wave=31;assert.ok(n.inherit(3,3));assert.equal(n.farm.benefit,45);assert.equal(reload(n).farm.generation,4);
    const client=new VillageClient(n,new FarmSave(n,'legacy'));
    client.mergeProgress({...n.farm,generation:2,path:1,legacyXP:1900});assert.equal(n.farm.generation,4);assert.equal(n.farm.legacyXP,5725);
    client.mergeProgress({...n.farm,generation:5,path:2,legacyXP:5900});assert.equal(n.farm.path,2);assert.equal(n.farm.reputation,1400);
    client.creditRaid({ore:2,cards:1});const copy=reload(n);new VillageClient(copy,save).creditRaid({ore:2,cards:1});
    assert.equal(copy.watch.ore,2);assert.equal(copy.album.bag.golden,1);assert.ok(copy.album.found.includes('golden'));
}
{
    const run=ready().snapshot(),key='chicken_coop_v1_legacy';
    const read=()=>{storage.set(key,JSON.stringify({version:1,run}));const s=new Sim();return new FarmSave(s,'legacy').load()?s:null};
    run.farm.generation=2;run.farm.path=1;assert.equal(read(),null);
    delete run.watch.evolution;delete run.farm.path;delete run.farm.legacyXP;delete run.farm.generation;delete run.album.raidOre;delete run.album.raidCards;
    const old=read();assert.equal(old.farm.level,30);assert.equal(old.farm.generation,0);assert.equal(old.album.raidCards,0);assert.equal(old.watch.evolution,'');
}
console.log('Legacy: wave 1–80 forecasts, counters, old saves, rollback, path switching, reward receipts passed');
