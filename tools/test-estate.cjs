// node tools/test-estate.cjs [Creator TypeScript module]
const {assert,Sim,load,reload,FarmSave,storage}=require('./test-workshop.cjs');
const {upgrade,train,breedRare,RECIPES}=load('./Estate');
const {nextUnlock}=load('./Rookie');
const {VillageClient}=load('./VillageClient');
const {KING_LIMIT,MUTATION_LIMIT}=load('./Adventure');
const {xpFor}=load('./Growth');
const farm=(n)=>{const s=new Sim();s.farm.level=n;s.init();s.gold=10000;return s};
function read(run){
    storage.set('chicken_coop_v1_estate',JSON.stringify({version:1,run}));
    const s=new Sim();return new FarmSave(s,'estate').load()?s:null;
}
{
    const old=farm(20).snapshot();delete old.farm.nursery;delete old.farm.pasture;delete old.book.training;
    const s=read(old);assert.ok(s);assert.equal(s.nestCapacity,8);assert.equal(s.farm.nursery,0);
    s.gainXP(xpFor(20));assert.equal(s.farm.level,21);s.gainXP(100000);
    assert.equal(s.farm.level,30);assert.equal(reload(s).farm.xp,0);assert.equal(nextUnlock(s),undefined);
    assert.equal(read({...s.snapshot(),farm:{...s.farm,level:31}}),null);
    const v=new VillageClient(s,new FarmSave(s,'estate'));
    v.mergeProgress({...s.farm,level:20,pasture:3});assert.equal(s.farm.pasture,0);
    v.mergeProgress({...s.farm,pasture:3,nursery:3});v.mergeProgress(old.farm);
    assert.equal(s.farm.pasture,3);assert.equal(s.farm.nursery,3);assert.equal(s.farm.level,30);
}
{
    const s=farm(5);assert.ok(!upgrade(s,'nursery',0));assert.equal(s.gold,10000);
    s.gainXP(xpFor(5));assert.ok(upgrade(s,'nursery',0));assert.equal(s.gold,9820);
    assert.ok(!upgrade(s,'nursery',0));assert.ok(Math.abs(s.growthRate-1.17)<1e-6); // 育雏房 + 成年鸡群照料
    s.hatchAllEggs();s.updateEggs(110);assert.equal(s.chickens.length,8);
    s.farm.level=10;assert.ok(upgrade(s,'pasture',0));assert.equal(s.freeBeds,4);
    assert.equal(s.nextNest.capacity,16);assert.ok(s.expandNest());assert.equal(s.nestCapacity,16);
    s.gainXP(100000);for(const k of ['nursery','pasture'])for(const i of [1,2])assert.ok(upgrade(s,k,i));
    assert.ok(!upgrade(s,'pasture',3));assert.ok(Math.abs(s.growthRate-1.37)<1e-6); // 三级育雏房 + 成年鸡群照料
    const copy=reload(s);copy.init();assert.equal(copy.nestCapacity,24);assert.ok(copy.yardBounds.maxX>100);
    copy.gold=20000;while(copy.nextNest)assert.ok(copy.expandNest());assert.equal(copy.nestCapacity,72);
    copy.farm.pasture=4;assert.equal(read(copy.snapshot()),null);
}
{
    const s=farm(8), t=s.towers[0], other=s.towers[1], base=s.damageFor(t), normal=s.damageFor(other);
    const v={type:t.type,job:'vanguard'}, w={type:t.type,job:'warden'};
    assert.ok(!train(s,v));s.farm.level=9;assert.ok(train(s,v));assert.equal(s.damageFor(t),Math.round(base*1.15));
    assert.equal(s.damageFor(other),normal);s.hitGuard(t,40);assert.equal(t.wear,48);
    assert.ok(train(s,w));assert.equal(s.damageFor(t),Math.round(base*.95));s.hitGuard(t,40);assert.equal(t.wear,78);
    s.farm.level=21;s.hitGuard(t,40);assert.equal(t.wear,104);s.waveState='fighting';
    assert.ok(!train(s,v) && !upgrade(s,'pasture',0) && !breedRare(s,0));
    const copy=reload(s);copy.init();assert.deepEqual(copy.book.training,w);assert.ok(train(copy,null));assert.equal(copy.damageFor(copy.towers[0]),base);
    copy.book.training={...w,job:'invalid'};assert.equal(read(copy.snapshot()),null);
}
for(const [i,r] of RECIPES.entries()) {
    const s=farm(r.level-1);s.journey.kingMisses=KING_LIMIT-1;s.journey.missed=MUTATION_LIMIT-1;
    for(let n=0;n<4;n++)s.layEgg(0,0);s.layEgg(1,1,'diamond');
    assert.ok(!breedRare(s,i));s.farm.level++;s.gold=r.cost-1;assert.ok(!breedRare(s,i));assert.equal(s.eggs.length,11);
    s.gold=10000;assert.ok(breedRare(s,i));assert.ok(!breedRare(s,i));const c=reload(s);
    assert.equal(c.gold,10000-r.cost);assert.equal(c.commonEggs.length,10-r.eggs);assert.ok(c.eggs.some(e=>e.breed==='diamond'));
    assert.ok(!c.sellEgg(c.eggs.find(e=>e.pedigree).id));c.updateEggs(121);
    const rare=c.chickens.find(b=>b.mutation===r.key);assert.ok(rare.locked);assert.ok(c.journey.seen.includes(r.key));
    assert.equal(c.journey.kingMisses,KING_LIMIT-1);assert.equal(c.journey.missed,MUTATION_LIMIT-1);
    assert.ok(!breedRare(c,i));c.eggs=c.eggs.slice(0,1);c.hatchAllEggs();c.updateEggs(121);
    assert.equal(c.chickens.at(-1).mutation,'king');assert.equal(c.journey.kingMisses,0);
}
{
    const s=farm(12);s.hatchAllEggs();assert.equal(s.freeBeds,0);s.layEgg(0,0);
    assert.ok(!breedRare(s,0));assert.equal(s.gold,10000);
    s.eggs[0].pedigree='king';assert.equal(read(s.snapshot()),null);
}
console.log('Estate: 30 levels, expansion, training, all six recipes, pity, save and village merge passed');
