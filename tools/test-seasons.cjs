const {assert,Sim,FarmSave,reload,storage,enemy,load,withRoll}=require('./test-workshop.cjs');
const {BONDS,paired,scout}=load('./Seasons');
{
    const s=new Sim(), cash=s.gold, tower=s.towers[0], before=s.damageFor(tower);s.farm.level=2;
    assert.equal(s.eggIncome,18);assert.equal(s.hatchAllEggs(),4);
    const ids=s.eggs.filter(e=>e.incubating).map(e=>e.id);
    assert.ok(s.serveMeal());assert.equal(s.gold,cash);assert.deepEqual(s.eggs.map(e=>e.id),ids);
    assert.ok(s.damageFor(tower)>before);assert.equal(s.sellAllEggs(),0);
    const copy=reload(s);assert.ok(copy.journey.meal);assert.equal(copy.damageFor(copy.towers[0]),s.damageFor(tower));
    copy.layEgg(0,0);copy.layEgg(0,0);assert.equal(copy.serveMeal(),false);
    copy.waveState='fighting';copy.updateWave(.1);assert.equal(copy.journey.meal,false);assert.equal(copy.damageFor(copy.towers[0]),before);
    const a=s.journey.energy;s.updateEggs(121);assert.equal(s.journey.energy,a+12);assert.ok(s.floatingTexts.some(t=>t.text.includes('+12 能量')));s.updateEggs(121);assert.equal(s.journey.energy,a+12);
    const key='chicken_coop_v1_test', old=JSON.parse(storage.get(key));delete old.run.journey.meal;delete old.run.journey.scout;
    storage.set(key,JSON.stringify(old));const legacy=new Sim();assert.ok(new FarmSave(legacy,'test').load());assert.equal(legacy.journey.meal,false);
}
{
    const s=new Sim();s.farm.level=2;s.eggs[0].rare=true;s.eggs[1].cross=0;s.eggs[2].breed='gold';s.eggs[3].parentTalent='fortune';s.eggs[4].parentTalent='phoenix';
    assert.equal(s.mealEggs,1);assert.ok(!s.serveMeal());assert.equal(s.eggs.length,6);
    s.layEgg(0,0);assert.ok(s.serveMeal());assert.equal(s.eggs.length,5);s.init();assert.equal(s.journey.meal,false);
    s.journey.energy=99;s.hatchAllEggs();s.updateEggs(121);assert.equal(s.journey.energy,100);
}
{
    const s=new Sim();s.farm.level=2;s.towers=Array.from({length:20},()=>({...s.towers[0]}));
    assert.equal(s.mealCost,5);assert.ok(s.serveMeal());assert.equal(s.eggIncome,3);
}
{
    const s=new Sim(), t=s.towers[0], {takePrize}=load('./Rookie');
    s.farm.level=2;const before=s.damageFor(t);s.hatchAllEggs();s.autoHatch=true;
    assert.equal(s.feedEggs(t),2);assert.equal(s.eggs.filter(e=>e.incubating).length,4);
    assert.ok(takePrize(s,6));assert.ok(!takePrize(s,1));assert.ok(!takePrize(reload(s),6));
    s.autoHatch=false;s.layEgg(0,0);s.layEgg(0,0);const fed=s.damageFor(t);assert.ok(fed>before);
    assert.ok(s.serveMeal());assert.equal(s.damageFor(t),fed);
    const reloaded=reload(s);assert.equal(reloaded.towers[0].fed,2);assert.equal(reloaded.damageFor(reloaded.towers[0]),fed);
    reloaded.init();assert.ok(!reloaded.towers[0].fed);
}
for (const {pair:[a,b]} of BONDS) {
    const t={type:a,x:10,y:0},p={type:b,x:175,y:0};assert.ok(paired(t,[p]));p.y=1;assert.ok(!paired(t,[p]));assert.ok(!paired(t,[t]));
}
for(const w of [1,2,3,5,7,13,15,20,28]) {
    const s=new Sim();s.wave=w;s.journey.raid=2;withRoll(.1,()=>{s.journey.scout=scout(w);s.setupWave(w)});
    const marked=s.spawnQueue.filter(q=>q.affix);assert.equal(marked.length,w===3||w===7?1:w===13||w===28?2:0);
    if (marked.length) {
        s.waveState='spawning';const copy=reload(s);
        assert.equal(copy.journey.scout,s.journey.scout);assert.deepEqual(copy.spawnQueue.filter(q=>q.affix),marked);
    }
    assert.ok(!s.spawnQueue.slice(0,2).some(q=>q.affix));assert.ok(marked.every(q=>!q.role));
}
{
    const s=new Sim(), e=enemy(s);e.affix='iron';s.applyDamage(e,100);assert.equal(e.hp,9935);s.applyDamage(e,100,true);assert.equal(e.hp,9835);
    const h=enemy(s);h.affix='heart';s.applyDamage(h,5000);assert.equal(h.hp,7200);s.applyDamage(h,2200);assert.equal(h.hp,5000);
    const f=enemy(s);f.affix='heart';f.stunTimer=1;s.applyDamage(f,5000);assert.equal(f.hp,5000);
    const r=enemy(s);r.affix='rush';r.slowTimer=.5;s.updateEnemies(.016);assert.ok(r.spent);
    assert.equal(s.naturalChickRate,1.12);s.wave=2;s.waveState='fighting';const start=s.journey.energy;s.rally();assert.equal(s.journey.energy,start+5);
}
console.log('Season, elite counters, bonds, meal costs, hatching, migration, reset and duration passed');
