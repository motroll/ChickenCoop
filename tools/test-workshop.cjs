// node tools/test-workshop.cjs [path to the Creator TypeScript module]
// Use the actual simulation and save reader with an in-memory device store.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.argv[2] || 'typescript');
const storage = new Map();
const modules = { cc: { sys: { localStorage: {
    getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v),
} } } };
function load(key) {
    if (modules[key]) return modules[key];
    const file = path.join(__dirname, '../assets/scripts', key + '.ts');
    const source = fs.readFileSync(file, 'utf8');
    const result = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019,
    } });
    const obj = modules[key] = {};
    new Function('require', 'exports', result.outputText)(load, obj);
    return obj;
}
const { Sim } = load('./Sim');
const { FarmSave } = load('./FarmSave');
const { rollPerks } = load('./Growth');
const { CONFIG } = load('./Config');
const { loot } = load('./Workshop');
const { outfitProfile, outfitChangedSlots } = load('./HenOutfit');
// Tower growth is a shared-budget choice: caps unlock across farm milestones,
// and late upgrades cost materially more than the opening tutorial upgrades.
{
    const s = new Sim();
    assert.equal(s.guardCap, 3);
    s.farm.level = 5; assert.equal(s.guardCap, 4);
    s.farm.level = 8; assert.equal(s.guardCap, 5);
    s.farm.level = 12; assert.equal(s.guardCap, 6);
    s.farm.level = 16; assert.equal(s.guardCap, 7);
    const t = s.towers[0];
    const prices = [];
    for (let i = 0; i < 6; i++) { prices.push(s.towerUpgradeCost(t)); t.level++; }
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
    assert.ok(prices[3] > prices[2] * 1.5);
    t.level = 1; s.gold = 100000;
    for (let i = 0; i < 6; i++) assert.ok(s.upgradeTower(t.id));
    assert.equal(t.level, 7);
}
// Outfit profiles keep all four body silhouettes inside the same visual slots.
{
    const profiles = ['common','gold','rainbow','diamond'].map(b => outfitProfile(b));
    assert.equal(profiles.length, 4);
    for (const profile of profiles) for (const slot of ['crown','talons','cuirass','boots']) {
        assert.ok(Number.isFinite(profile[slot].x));
        assert.ok(Number.isFinite(profile[slot].y));
        assert.ok(profile[slot].scale > 0);
    }
    assert.notDeepEqual(profiles[0], profiles[1]);
    assert.notDeepEqual(outfitProfile('common','phoenix'), profiles[0]);
    assert.deepEqual(outfitChangedSlots([1,0,2,0],[1,3,2,1]), [1,3]);
    assert.deepEqual(outfitChangedSlots([1,0,0,0],[2,0,0,0]), [0]);
    assert.deepEqual(outfitChangedSlots([0,0,0,0],[0,0,0,0]), []);
}
// A forced lion-heart roll carries the critical marker through a delayed shot.
{
    const s = new Sim(), t = s.towers[0], e = enemy(s);
    e.x=t.x; e.y=t.y;
    t.gear = [19, 0, 0];
    withRoll(0, () => {
        s.fireTower(t, e);
        s.updateBullets(.1);
    });
    assert.ok(s.floatingTexts.some(v => v.critical && v.text.startsWith('-')));
}
function reload(s) {
    assert.ok(new FarmSave(s, 'test').flush());
    const copy = new Sim();
    assert.ok(new FarmSave(copy, 'test').load());
    return copy;
}
function enemy(s, kind = 'weasel', x = 0) {
    s.spawnEnemy(kind);
    const e = s.enemies[s.enemies.length - 1];
    Object.assign(e, {x, y: 0, hp: 10000, maxHp: 10000});
    return e;
}
function guard(type) { return {...CONFIG.TOWERS[type], type, x: 0, y: 0, level: 1}; }
function withRoll(n, fn) {
    const prev = Math.random;
    try { Math.random = () => n; fn(); } finally { Math.random = prev; }
}
{
    const s = new Sim(), t = s.towers[0];
    withRoll(.99, () => {
        const e = enemy(s);
        s.applyDamage(e, 11000); s.applyDamage(e, 11000);
        assert.equal(s.bag[1], 1);
        s.applyDamage(enemy(s, 'lion'), 11000);
        assert.equal(s.bag[21], 1);
    });
    const nearby = enemy(s, 'weasel', 25);
    const victim = enemy(s);
    const attacker = guard('popcorn'); attacker.gear = [21, 0, 0];
    victim.hp = 1;
    withRoll(.01, () => { s.fireTower(attacker, victim); s.updateBullets(.01); });
    assert.ok(victim.dead && nearby.stunTimer > 0);
    s.bag[1] = 3;
    assert.ok(!s.equip(t, 1)); // Workshop still locked at farm level 1.
    s.farm.level = 2;
    assert.ok(s.equip(t, 1)); assert.ok(!s.merge(1));
    assert.ok(s.equip(t, 21)); assert.ok(s.merge(1));
    assert.equal(s.bag[2], 1); assert.ok(!s.merge(6));
    s.bag[7] = s.bag[13] = 1;
    assert.ok(s.equip(t, 7) && s.equip(t, 13));
    assert.ok(s.intervalFor(t) < t.fireRate && s.damageFor(t) > t.damage && s.rangeFor(t) > t.range);
    const copy = reload(s);
    assert.deepEqual(copy.towers[0].gear, [21, 7, 13]);
    copy.sellTower(t.id); copy.init(); s.init();
    assert.deepEqual(s.bag, copy.bag);
    for (const id of [2, 7, 13, 21]) assert.equal(s.bag[id], 1);
    const raw = JSON.parse(storage.get('chicken_coop_v1_test'));
    raw.run.towers[0].gear = [7, 13, 21];
    storage.set('chicken_coop_v1_test', JSON.stringify(raw));
    assert.ok(!new FarmSave(s, 'test').load());
    for (const k of ['bag', 'foundGear', 'phoenixUsed']) delete raw.run[k];
    delete raw.run.towers[0].gear;
    storage.set('chicken_coop_v1_test', JSON.stringify(raw));
    assert.ok(new FarmSave(s, 'test').load());
    assert.ok(!s.bag.some(Boolean));
}
{
    const s = new Sim(); s.eggs = [];
    const [hen, mother, chick] = s.chickens;
    hen.talent = 'prolific'; mother.talent = 'mother'; hen.eggTimer = 0;
    s.updateChickens(1); assert.equal(hen.eggTimer, 1.3); assert.equal(s.chickRate, 1.2 * 1.12);
    s.wave = 2; assert.equal(s.chickRate, 1.2);
    chick.locked = true; assert.equal(s.sellAllChicks(), CONFIG.CHICK_PRICE);
    hen.talent = 'fortune'; hen.eggTimer = s.currentIncubator.eggInterval;
    s.updateChickens(.01); assert.equal(s.eggIncome, 5);
    assert.equal(s.hatchAllEggs(), 1);
    withRoll(.1, () => s.updateEggs(200));
    assert.equal(s.chickens[3].talent, 'fortune');
    hen.talent = 'brave'; hen.x = hen.y = 0;
    assert.equal(s.bravery({x: 0, y: 0}), 5); assert.equal(s.bravery({x: 220, y: 0}), 0);
    withRoll(.05, () => assert.equal(loot('weasel_boss', false, 1), loot('weasel_boss', false, 0) + 1));
    s.farm.level = 4; hen.talent = 'phoenix'; hen.breed = 'gold'; s.selectBreeder(hen);
    assert.ok(s.sellOneAdult()); assert.ok(s.chickens.includes(hen));
    s.damageCoop(10000); assert.equal(s.coopHp, Math.ceil(s.coopMaxHp * .35));
    const copy = reload(s); copy.damageCoop(10000); assert.equal(copy.waveState, 'over');
    copy.init(); assert.equal(copy.chickens.length, 4); assert.equal(copy.chickens[0].breed, 'gold');
    assert.equal(copy.chickens[0].talent, 'phoenix'); assert.ok(!copy.phoenixUsed);
}
{
    const s = new Sim(); const a = enemy(s), b = enemy(s, 'weasel', 24);
    s.perks = {glacier: 1, wildfire: 1};
    s.fireTower(guard('frost'), a); assert.ok(a.frozen);
    const hp = a.hp; s.fireTower(guard('bull'), a);
    assert.equal(hp - a.hp, 2 * CONFIG.TOWERS.bull.damage); assert.ok(!a.frozen);
    s.fireTower(guard('frost'), a); assert.ok(!a.frozen);
    a.hp = 1; s.fireTower(guard('fox'), a); assert.ok(a.dead && b.burn);
    const copy = reload(s); copy.updateEnemies(1.01); assert.ok(copy.enemies[0].hp < b.hp);
}
{
    const s = new Sim(); s.perks = {storm: 1}; s.weatherSeconds = 90;
    for (let i = 0; i < 6; i++) enemy(s, 'weasel', i * 5);
    withRoll(.99, () => s.fireTower(guard('tesla'), s.enemies[0]));
    assert.equal(s.enemies.filter(e => e.hp < 10000).length, 5);
    withRoll(.01, () => s.fireTower(guard('tesla'), s.enemies[0]));
    assert.ok(s.enemies[5].hp < 10000);
    for (let i = 0; i < 100; i++) {
        const draft = rollPerks(s.perks, ['tesla']);
        assert.equal(new Set(draft).size, 3);
        assert.ok(!draft.some(k => ['storm','wildfire','glacier'].includes(k)));
    }
    s.perks = {lastStand: 1, savings: 1, flock: 1}; s.gold = 5000; s.coopHp = 1;
    assert.equal(s.goldBonus, 20); assert.equal(s.flockBonus, 4);
    assert.ok(s.intervalFor(s.towers[0]) < s.towers[0].fireRate);
    s.enemies = []; s.waveState = 'fighting'; s.updateWave(.1); s.updateWave(.1);
    const control = new Sim(); control.gold = 5000; control.waveState = 'fighting'; control.updateWave(.1);
    assert.equal(s.gold - control.gold, 25);
}
console.log('Workshop: gear lifecycle, migration, talent effects, breeding and six builds passed.');
module.exports = {assert, Sim, FarmSave, reload, storage, withRoll, enemy, load};
