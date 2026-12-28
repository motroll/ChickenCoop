// node tools/test-balance.cjs [Creator TypeScript module path]
const {assert,Sim,FarmSave,reload,storage,load,withRoll}=require('./test-workshop.cjs');
const {mutate,nextMutationRate,MUTATION_KEYS}=load('./Adventure');
const {CONFIG}=load('./Config');
{
    let s=new Sim();s.rookie.accessFloor=2;s.gold=510; // Migrated workshop access, no farm HP bonus.
    for (let i=2;i<=4;i++) { assert.ok(s.upgradeIncubator());assert.equal(s.incubatorLevel,i); }
    assert.equal(s.gold,0);assert.ok(!s.upgradeIncubator());
    assert.ok(!s.fortify());s.gold=100000;s.coopHp-=50;
    for(let i=1;i<=5;i++) {
        assert.ok(s.fortify());s=reload(s);assert.equal(s.fortifications,i);
        assert.equal(s.coopMaxHp,600+i*200);assert.equal(s.coopHp,s.coopMaxHp-50);
    }
    assert.ok(!s.fortify());assert.equal(s.gold,100000-225);assert.equal(s.coopMaxHp,1600);
    s.coopHp=0;s.waveState='over';s=reload(s);s.init();
    assert.equal(s.incubatorLevel,4);assert.equal(s.currentIncubator.hatchDuration,30);
    assert.equal(s.fortifications,0);assert.equal(s.coopMaxHp,600);
    s.hatchAllEggs();assert.ok(s.eggs.some(e=>e.incubating && e.incTotalTime===30));
    s.waveState='over';assert.ok(!s.fortify());s.init();assert.ok(s.fortify());
    assert.equal(reload(s).farm.incubatorLevel,4);
}
// Pre-migration saves store the incubator at the top level and only record aggregate HP.
for (const n of [0,1,4,5,12]) {
    const s=new Sim();s.album.fame=1900;s.farm.level=8;s.init();s.gold=1000;
    const run=s.snapshot();run.incubatorLevel=3;delete run.farm.incubatorLevel;delete run.fortifications;
    run.coopMaxHp+=n*200;run.coopHp=run.coopMaxHp-134;
    const save=new FarmSave(new Sim(),'legacy'), key='chicken_coop_v1_legacy';
    storage.set(key,JSON.stringify({version:1,run}));assert.ok(save.load());assert.ok(save.flush());
    const migrated=JSON.parse(storage.get(key)).run;
    assert.equal(migrated.incubatorLevel,undefined);assert.equal(migrated.farm.incubatorLevel,3);
    assert.equal(migrated.coopMaxHp,run.coopMaxHp);assert.equal(migrated.coopHp,run.coopHp);
    const c=new Sim();assert.ok(new FarmSave(c,'legacy').load());assert.equal(c.fortifications,Math.min(n,5));
    assert.equal(c.fortify(),n<5);c.init();assert.equal(c.incubatorLevel,3);assert.equal(c.fortifications,0);
    assert.equal(c.coopMaxHp,600+7*30+95);
}
for(const bad of [-1,6,1.5,'1',null]) {
    const run=new Sim().snapshot();run.fortifications=bad;
    storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run}));assert.ok(!new FarmSave(new Sim(),'bad').load());
    delete run.fortifications;delete run.farm.incubatorLevel;run.incubatorLevel=bad;
    storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run}));assert.ok(!new FarmSave(new Sim(),'bad').load());
}
// Test the live queue and a mid-wave save: delays apply AFTER the current spawn.
for(const wave of [1,2,3,5,10,15]) {
    const s=new Sim();s.wave=wave;s.waveTimer=0;s.update(.04);
    const q=reload(s).spawnQueue;let t=0;const bosses=[],birds=[];
    for(const e of q) {if(e.kind.endsWith('_boss'))bosses.push(t);if(e.kind==='eagle')birds.push(t);t+=e.delay;}
    if(wave<=3)assert.equal(birds.length,[0,1,2,4][wave]);
    if(wave===3)assert.ok(birds.every((v,i)=>!i||v-birds[i-1]>=1.19));
    if(wave===8)assert.equal(birds.length,14,'第 8 波空袭应逼出对空决策');
    if(wave%5===0)assert.equal(bosses.length,2);
    if(wave===10){assert.ok(Math.abs(bosses[1]-bosses[0]-6)<1e-6);assert.equal(q.length,41);}
    if(wave===2){
        s.spawnQueue=[];s.waveState='fighting';s.book.hurt=true;s.gold=0;s.update(.04);
        assert.equal(s.gold,35+8+2);assert.equal(s.wave,3);
    }
}
assert.equal(CONFIG.TOWERS.popcorn.canTargetAir,false);
// Frost should be a real mid-game control option, not a weaker Tesla copy:
// it now has enough reach/DPS to reward grouping enemies while its slow keeps the pack in the zone.
assert.ok(CONFIG.TOWERS.frost.range >= 220, '霜羽鸭范围应覆盖一整片敌群');
assert.ok(CONFIG.TOWERS.frost.damage / CONFIG.TOWERS.frost.fireRate >= 100, '霜羽鸭单目标基础DPS不应低于100');
// Laser remains the strongest ground breaker, but its economy and air penalty
// must make a pure-rabbit board pay for missing dedicated air/pack coverage.
{
    const laser = new Sim();
    assert.ok(CONFIG.TOWERS.laser.cost > CONFIG.TOWERS.popcorn.cost);
    const first = laser.guardCost('laser');
    laser.towers.push({type:'laser'});
    laser.towers.push({type:'laser'});
    laser.towers.push({type:'laser'});
    assert.ok(laser.guardCost('laser') > first, '激光重复堆叠应有递增成本');
    assert.ok(laser.guardCost('laser') >= Math.round(CONFIG.TOWERS.laser.cost * 1.28), '激光重复成本斜率应高于普通护卫');

    const makeEnemy = id => ({id, kind:'weasel', isAir:false, hp:1000, maxHp:1000, speed:1,
        x:id*10, y:0, pathIndex:0, pathSide:'left', targetX:0, targetY:0,
        damage:1, atkCooldown:1, atkTimer:1, dead:false});
    const isolated = new Sim();
    const lone = makeEnemy(1); isolated.enemies = [lone];
    isolated.applyDamage(lone,100,false,false,'laser');
    const crowded = new Sim();
    const target = makeEnemy(1); crowded.enemies = [target,makeEnemy(2),makeEnemy(3),makeEnemy(4)];
    crowded.applyDamage(target,100,false,false,'laser');
    assert.equal(1000-lone.hp,100,'孤立地面目标应吃满激光伤害');
    assert.equal(1000-target.hp,82,'地面兽群应触发激光单体效率折损');
}

// Nursery inheritance turns the number of grown chickens into a visible combat build.
{
    const light = new Sim(); light.farm.path = 2; light.farm.generation = 1;
    const heavy = new Sim(); heavy.farm.path = 2; heavy.farm.generation = 1;
    for (let i = 0; i < 4; i++) heavy.addChicken('adult');
    assert.ok(heavy.nurtureBonus > light.nurtureBonus);
    assert.ok(heavy.damageFor(heavy.towers[0]) > light.damageFor(light.towers[0]));
    assert.equal(new Sim().nurtureBonus, 0);
    assert.equal(heavy.farm.nurtureFocus, 'damage');
    const damage = heavy.damageFor(heavy.towers[0]);
    assert.ok(heavy.setNurtureFocus('tempo'));
    assert.equal(heavy.nurtureBonus, 0);
    assert.ok(heavy.nurtureSpeedBonus > 0);
    assert.ok(heavy.intervalFor(heavy.towers[0]) < light.intervalFor(light.towers[0]));
    assert.ok(heavy.damageFor(heavy.towers[0]) < damage);
    const restored = new Sim(); restored.restore(heavy.snapshot());
    assert.equal(restored.farm.nurtureFocus, 'tempo');

    const nurseryGrowth = new Sim();
    nurseryGrowth.farm.nursery = 1;
    const chick = nurseryGrowth.chickens.find(c => c.type === 'chick');
    assert.ok(chick);
    assert.ok(nurseryGrowth.flockGrowthSupport > 0);
    assert.equal(nurseryGrowth.chickGrowthPercent(chick), 0);
    const growthBeforeBond = nurseryGrowth.growthRate;
    nurseryGrowth.chickens.find(c => c.type === 'adult').love = 50;
    assert.ok(nurseryGrowth.growthRate > growthBeforeBond);

    const flock = new Sim();
    assert.equal(flock.flockUpkeep, 0, '基础鸡群不应产生照料成本');
    flock.addChicken('adult');
    flock.addChicken('adult');
    assert.ok(flock.flockUpkeep > 0, '超过基础鸡群后应产生照料成本');
    flock.farm.path = 1;
    assert.match(flock.farmRouteSummary, /照料 -/);
}
// Egg baskets and flock crowding turn the poultry route into a processing decision instead of an infinite bank.
{
    const s = new Sim();
    s.eggs = [];
    for (let i = 0; i < s.eggStorageCapacity; i++) assert.equal(s.layEgg(0, 0), true);
    assert.equal(s.eggs.length, s.eggStorageCapacity);
    assert.equal(s.layEgg(0, 0), false, '蛋仓满时不得继续无上限囤蛋');
    assert.equal(s.sellEgg(s.eggs[0].id), true);
    assert.equal(s.layEgg(0, 0), true, '处理一枚蛋后应立即恢复产蛋');
    s.eggSales = 40;
    assert.ok(s.eggPrice('common') < CONFIG.EGG_PRICE, '连续卖蛋后市场应降价，避免无脑卖蛋滚雪球');
    assert.equal(reload(s).eggSales, 40, '蛋价压力应随存档保留');
    const light = new Sim();
    light.eggs = [];
    const heavy = new Sim();
    heavy.farm.nestLevel = 4; heavy.eggs = [];
    for (let i = 0; i < 12; i++) assert.ok(heavy.addChicken('adult'));
    assert.ok(heavy.chickens.filter(c => c.type === 'adult').length > light.chickens.filter(c => c.type === 'adult').length);
    assert.ok(heavy.production < light.production, '拥挤鸡群应降低单位产蛋效率');
    assert.ok(heavy.flockUpkeep > light.flockUpkeep, '保留更多成年鸡应增加照料成本');
}
// The poultry perk no longer double-scales with a large flock.
{
    const s = new Sim(); s.farm.nestLevel = 4; s.perks = { flock: 1 };
    assert.equal(s.flockBonus, 4, 'starter flock keeps the original +2% per hen feel');
    for (let i = 0; i < 4; i++) assert.ok(s.addChicken('adult'));
    assert.equal(s.flockBonus, 12, 'the first six adults receive the full flock bonus');
    for (let i = 0; i < 3; i++) assert.ok(s.addChicken('adult'));
    assert.equal(s.flockBonus, 15, 'additional adults contribute at half the previous rate');
    for (let i = 0; i < 20; i++) s.addChicken('adult');
    assert.equal(s.flockBonus, 18, 'flock combat bonus has a hard cap');
    const hybrid = new Sim(); hybrid.farm.nestLevel = 4; hybrid.farm.path = 2; hybrid.farm.generation = 3; hybrid.perks = { flock: 1 };
    for (let i = 0; i < 10; i++) assert.ok(hybrid.addChicken('adult'));
    assert.equal(hybrid.flockBonus, 24, '众志与育雏叠加后仍受全队上限约束');
    assert.ok(hybrid.setNurtureFocus('tempo'));
    assert.equal(hybrid.nurtureBonus, 0, '攻速焦点不应继续叠加育雏伤害');
    assert.equal(hybrid.nurtureSpeedBonus, 12, '攻速焦点最多提供 +12%');
    assert.equal(hybrid.flockBonus, 18, '攻速焦点仍只保留众志伤害');
    assert.ok(hybrid.setNurtureFocus('damage'));
    assert.equal(hybrid.flockBonus, 24, '切回伤害焦点后仍受组合总上限约束');
    for (let i = 0; i < 10; i++) assert.ok(hybrid.addChicken('adult'));
    assert.equal(hybrid.flockBonus, 24, '超过组合上限后额外成年鸡不应继续放大伤害');
    assert.ok(hybrid.flockUpkeep > 0, '组合鸡群扩大后仍应承担照料成本');
}
// Harvest inheritance turns egg sales into a visible combat resource.
{
    const harvest = new Sim(); harvest.farm.path = 1; harvest.journey.energy = 0;
    const before = harvest.gold;
    assert.equal(harvest.sellBatch('egg', 3), 9);
    assert.equal(harvest.journey.energy, 3);
    assert.equal(harvest.gold, before + 9);
    const ordinary = new Sim(); ordinary.journey.energy = 0;
    ordinary.sellBatch('egg', 3);
    assert.equal(ordinary.journey.energy, 0);
    assert.match(harvest.farmRouteSummary, /丰收传承/);assert.match(harvest.farmRouteReceipt, /^经营路线 · 丰收传承/);
    const repair = new Sim(); repair.farm.path = 3; repair.farm.generation = 1;
    assert.match(repair.farmRouteSummary, /修缮传承/);assert.match(repair.farmRouteReceipt, /^经营路线 · 修缮传承/);
    const nursery = new Sim(); nursery.farm.path = 2; nursery.farm.generation = 1;
    assert.match(nursery.farmRouteSummary, /育雏传承/);assert.match(nursery.farmRouteReceipt, /^经营路线 · 育雏传承/);
}
{
    const s=new Sim(),a=s.journey;
    assert.equal(nextMutationRate(a,'king'),.0025);
    let rolls=[.001,.99];const prev=Math.random;
    try { Math.random=()=>rolls.shift()??.99;mutate(s,s.chickens[0]); } finally {Math.random=prev;}
    assert.equal(s.chickens[0].mutation,'king');assert.equal(a.kingMisses,0);
    a.missed=a.kingMisses=49;assert.equal(nextMutationRate(a,'king'),.15625);
    withRoll(.3,()=>mutate(s,s.chickens[1]));assert.equal(a.missed,0);assert.equal(a.kingMisses,50);
    a.kingMisses=119;assert.equal(nextMutationRate(a,'king'),1);
    assert.equal(MUTATION_KEYS.reduce((n,k)=>n+nextMutationRate(a,k),0),1);
    withRoll(0,()=>mutate(s,s.chickens[2]));assert.equal(s.chickens[2].mutation,'king');assert.equal(a.kingMisses,0);
}
console.log('Balance: permanent upgrades, legacy HP, fortification cap, wave pacing and hatch odds passed.');
