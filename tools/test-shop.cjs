// node tools/test-shop.cjs [path to Creator TypeScript]
const {assert,Sim,load,reload}=require('./test-workshop.cjs');
const {CONFIG}=load('./Config');
{
    const s=new Sim();s.gold=134;s.coopHp=301;
    for(const n of [0,-1,1.5,NaN,Infinity,3]) assert.ok(!s.fortify(n));
    assert.equal(s.gold,134);assert.equal(s.coopHp,301);assert.equal(s.fortifyLimit,2);
    assert.ok(s.fortify(2));assert.equal(s.gold,44);assert.equal(s.coopHp,701);
    assert.equal(s.repairLimit,2);assert.ok(!s.repairCoop(3));assert.ok(s.repairCoop(2));
    assert.equal(s.coopHp,1000);assert.equal(s.gold,4);
    s.gold=1000;assert.ok(!s.repairCoop());assert.ok(!s.fortify(4));assert.ok(s.fortify(3));
    const restored=reload(s);assert.equal(restored.fortifications,5);assert.equal(restored.coopHp,1600);
    assert.equal(restored.gold,865);assert.ok(!restored.fortify());
}
{
    const s=new Sim();s.farm.nestLevel=6;s.gold=0;
    const [hen,other,locked,raising]=s.chickens;
    hen.mutation='king';locked.locked=true;raising.raising=true;
    for(let i=0;i<10;i++){s.addChicken('adult');s.addChicken('chick');}
    assert.equal(s.sellBatch('chick',11),0);assert.equal(s.sellBatch('chick',10),120);
    assert.ok(s.chickens.includes(locked) && s.chickens.includes(raising));
    assert.equal(s.sellBatch('adult',12),0);assert.equal(s.sellBatch('adult',10),450);
    assert.ok(s.chickens.includes(hen));assert.ok(!s.chickens.includes(other));
    assert.ok(s.sellOneAdult());assert.ok(!s.sellOneAdult());assert.ok(s.chickens.includes(hen));
    assert.equal(s.gold,615);assert.ok(!s.buyGrowthFeed(42));assert.ok(s.buyGrowthFeed(10));
    assert.equal(s.feedBoostTimer,600);assert.equal(s.gold,465);
}
{
    const s=new Sim(), [first,rare,fortune]=s.eggs;
    first.incubating=true;rare.breed='gold';fortune.parentTalent='fortune';
    const initial=s.gold,all=s.eggIncome;
    assert.equal(s.sellBatch('egg',6),0);assert.equal(s.sellBatch('egg',3),3*CONFIG.EGG_PRICE);
    assert.deepEqual(s.eggs,[first,rare,fortune]);assert.equal(s.sellBatch('egg',2),all-3*CONFIG.EGG_PRICE);
    assert.equal(s.gold,initial+all);assert.deepEqual(s.eggs,[first]);
}
console.log('Shop: batch affordability, invalid counts, repair ceiling, reload, rare/locked birds, final hen, feed and mixed egg prices passed.');
