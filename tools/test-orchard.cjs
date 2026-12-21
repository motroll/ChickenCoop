const fs=require('fs');
// node tools/test-orchard.cjs [Creator TypeScript module]
const {assert, Sim, FarmSave, reload, storage, withRoll, enemy, load}=require('./test-workshop.cjs');
const {pair, crossOf, lightLamp, plumage, chance}=load('./Orchard');
const {moment}=load('./BattleReport');
assert.match(fs.readFileSync('assets/scripts/WorkshopView.ts','utf8'), /救援 \${rescues} 次/);
const {BREED_KEYS}=load('./Growth');
{
    const s=new Sim(),[a,b]=s.chickens;
    const key='chicken_coop_v1_test';
    const old=s.snapshot();delete old.book;old.chickens.forEach(c=>delete c.trait);
    storage.set(key,JSON.stringify({version:1,run:old}));
    const next=new Sim();assert.ok(new FarmSave(next,'test').load());
    assert.ok(next.chickens.every(c=>Number.isInteger(c.trait)));
    for(const bad of [{misses:[5,0,0]},{lamp:-.2},{grain:7},{seen:8}]){
        storage.set(key,JSON.stringify({version:1,run:{...next.snapshot(),book:{...next.book,...bad}}}));
        assert.ok(!new FarmSave(new Sim(),'test').load());
    }
}
{
    const s=new Sim(),[a,b]=s.chickens;
    assert.equal(pair(s,a,b),false);assert.equal(pair(s,a,a),false);
    const outcomes=[0,0,0];
    for(const [i,u] of BREED_KEYS.entries())for(const v of BREED_KEYS.slice(i+1)){
        a.breed=u;b.breed=v;const k=crossOf(a,b);assert.equal(k,crossOf(b,a));outcomes[k]++;
    }
    assert.deepEqual(outcomes,[2,2,2]);
    s.waveState='fighting';assert.equal(pair(s,a,b),false);s.waveState='prepare';
    s.hatchAllEggs();assert.equal(s.freeBeds,0);assert.equal(pair(s,a,b),false);
    s.farm.nestLevel=2;s.hatchAllEggs();s.layEgg(0,0);assert.equal(pair(s,a,b),false);
    s.eggs=[];assert.equal(pair(s,a,b),false);
}
for(const [k,breed] of ['gold','rainbow','diamond'].entries()) {
    const s=new Sim();s.farm.level=4;s.farm.nestLevel=2;const [a,b]=s.chickens;b.breed=breed;
    withRoll(.95,()=>{
        for(let i=0;i<4;i++) {assert.ok(pair(s,a,b));assert.equal(s.eggs[i].rare,false);}
        assert.equal(chance(s,k),100);assert.ok(pair(s,a,b));assert.equal(chance(s,k),20);
    });
    assert.equal(s.sellEgg(s.eggs[4].id),false);s.updateEggs(60);
    const next=reload(s);assert.equal(next.eggs.filter(e=>e.rare).length,1);
    withRoll(.99,()=>next.updateEggs(61));
    const rare=next.chickens.find(c=>c.line===k);
    assert.ok(rare.locked);assert.equal(next.book.seen,1<<k);assert.equal(next.farm.hatched,5);
    const mutant=next.chickens.find(c=>c.mutation);assert.ok(mutant?.locked && mutant!==rare);
    assert.equal(next.sellAllChicks(),60);assert.ok(next.chickens.includes(rare)&&next.chickens.includes(mutant));
    next.startRaisingAllChicks();next.updateChickens(121);assert.equal(rare.type,'adult');
    assert.match(plumage(rare),/^hen_(ink|reed|pearl)$/);next.selectBreeder(rare);next.init();
    assert.equal(next.chickens[0].line,k);assert.equal(next.book.seen,1<<k);
    next.waveState='fighting';assert.ok(lightLamp(next));assert.equal(next.book.lamp,k===1?5:4);
    const before=next.gold;next.updateWave(.01);assert.equal(next.gold-before,k===2?35:32);
}
{
    const s=new Sim();assert.ok(!lightLamp(s));s.waveState='fighting';
    const e=enemy(s,'weasel',-521);e.pathIndex=2;e.pathSide='left';
    const copy=reload(s);assert.ok(lightLamp(copy));assert.ok(!lightLamp(copy));
    s.updateEnemies(.05);copy.updateEnemies(.05);
    assert.ok(Math.abs((copy.enemies[0].x+521)/(e.x+521)-.65)<.001);
    copy.advance(4.1);const loaded=reload(copy);assert.equal(loaded.book.lamp,0);assert.ok(!lightLamp(loaded));
    loaded.enemies=[];const start=loaded.gold;loaded.updateWave(.01);loaded.updateWave(.01);
    assert.equal(loaded.gold-start,32);assert.equal(loaded.book.lamp,-1);
    s.enemies=[];const old=s.gold;s.updateWave(.01);assert.equal(s.gold-old,38);
}
{
    const s=new Sim(),[hen,eater,timid,young]=s.chickens;
    [hen,eater,timid,young].forEach((c,i)=>Object.assign(c,{x:[-90,-101,-120,-100][i],y:[-10,-66,-10,-5][i],trait:[1,2,0,1][i]}));
    const runner=s.addChicken('adult');assert.ok(runner);Object.assign(runner,{x:-95,y:-20,trait:0});
    s.startRaisingAllChicks();s.buyGrowthFeed();const before=eater.eggTimer;
    s.waveState='fighting';enemy(s,'weasel',-60);s.updateChickens(.01);
    assert.ok(timid.x< -120);assert.ok(hen.targetX>young.x && hen.targetX< -60);
    assert.equal(s.book.grain,0);assert.ok(eater.eggTimer-before>6);
    assert.ok(s.floatingTexts.some(f=>f.text.includes('胆小报信')));
    assert.ok(s.floatingTexts.some(f=>f.text.includes('贪吃捡到谷粒')));
    assert.ok(s.floatingTexts.some(f=>f.text.includes('胆小 · 躲避')));
    assert.ok(s.floatingTexts.some(f=>f.text.includes('护雏 · 守在小鸡身边')));
    assert.ok(s.floatingTexts.some(f=>f.text.includes('贪吃 · 追谷粒')));
    const intentCueCount=s.floatingTexts.filter(f=>/胆小 · 躲避|护雏 · 守在小鸡身边|贪吃 · 追谷粒/.test(f.text)).length;
    s.updateChickens(.01);
    assert.equal(s.floatingTexts.filter(f=>/胆小 · 躲避|护雏 · 守在小鸡身边|贪吃 · 追谷粒/.test(f.text)).length,intentCueCount);
    s.damageCoop(20);assert.equal(s.coopHp,592);assert.ok(s.book.hurt);
    assert.equal(hen.history.saves,1);assert.equal(s.reports.current.helper,hen.callSign);assert.equal(s.reports.current.assists,1);
    assert.match(moment(s.reports.current),/鸡群援护 1 次/);
    assert.ok(s.floatingTexts.some(f=>f.text.includes('护雏挡下')));s.damageCoop(20);assert.equal(s.coopHp,572);
    const copy=reload(s);assert.equal(copy.book.shield,false);
    copy.enemies=[];const g=copy.gold;copy.updateWave(.01);assert.equal(copy.gold-g,32);assert.ok(copy.book.shield);
}
console.log('Orchard: save migration, all 6 crosses, pity, capacity, inheritance, night payout, slow, personalities, shield, individual rescue history, report attribution and roster memory passed.');

