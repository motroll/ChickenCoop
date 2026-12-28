// node tools/test-rookie.cjs [Creator TypeScript module]
const {assert, Sim, FarmSave, reload, storage, enemy, load, withRoll}=require('./test-workshop.cjs');
const {bonus,matchingGear,loot}=load('./Workshop');
const {takePrize,farmAccess,nextUnlock,lessonStage,FIRST_SOCIAL_WAVE,FIRST_SOCIAL_SECONDS,firstSocialLocked,onboardingStage,nextOnboardingUnlock,firstChoiceComplete,firstRun,openingSpot}=load('./Rookie');
const {advancePass,collectPass,period}=load('./HarvestPass');
const {claim}=load('./Journal');
const {pairProblem}=load('./Orchard');
const {nextDrawerUnlock,drawerEntriesFor}=load('./Nav');

{
    // The stage ladder is strict: unopened entries are absent from the allowed
    // node list, and each gap has exactly one next-step preview.
    const fresh=new Sim();
    assert.equal(onboardingStage(fresh),0);
    assert.deepEqual(drawerEntriesFor(fresh),[]);
    assert.equal(nextOnboardingUnlock(fresh).text,'Lv.2 开放升级');
    fresh.farm.level=2;
    assert.deepEqual(drawerEntriesFor(fresh),[]);
    fresh.towers[0].level=2;
    assert.deepEqual(drawerEntriesFor(fresh),['workshop']);
    assert.equal(drawerEntriesFor(fresh).includes('season'),false,'Lv.2 不创建赛季入口');
    assert.equal(drawerEntriesFor(fresh).includes('cock'),false,'Lv.2 不创建斗鸡入口');
    const guided=new Sim(); guided.rookie.first=firstRun(); guided.rookie.guided=true; guided.farm.level=2; guided.towers[0].level=2; guided.wave=6;
    assert.equal(drawerEntriesFor(guided).includes('workshop'),false,'首局第7波前不创建工坊');
    guided.wave=11; assert.equal(drawerEntriesFor(guided).includes('workshop'),true,'首局第7波创建工坊');
    assert.equal(nextOnboardingUnlock(fresh).text,'Lv.3 开放天赋、套装与流派手册');
    fresh.farm.level=3;
    assert.deepEqual(drawerEntriesFor(fresh),['workshop']);
    fresh.rookie.done|=8;
    assert.ok(firstChoiceComplete(fresh));
    fresh.wave=13; fresh.farm.bestWave=13;
    assert.deepEqual(drawerEntriesFor(fresh),['workshop','adventure','life','album']);
    assert.equal(onboardingStage(fresh),2);
    fresh.farm.level=4;
    assert.ok(drawerEntriesFor(fresh).includes('daily'));
    assert.ok(drawerEntriesFor(fresh).includes('season')===false,'赛季仍应等到 Lv.5');
    fresh.farm.level=5;
    assert.ok(drawerEntriesFor(fresh).includes('season'));
    assert.equal(drawerEntriesFor(fresh).includes('atlas'),false);
    fresh.farm.level=6;
    assert.equal(drawerEntriesFor(fresh).includes('atlas'),false,'村庄地图改由右上角定位入口承载');
    // A legacy save with an already completed first choice is promoted once,
    // never rolled back to the defense-only drawer.
    const legacy=reload(fresh); legacy.init();
    legacy.towers[0].level=2;
    assert.ok(drawerEntriesFor(legacy).includes('workshop'));
}
{
    assert.equal(nextDrawerUnlock(key=>['daily','album','errand','atlas'].includes(key)),'workshop');
    assert.equal(nextDrawerUnlock(key=>key!=='adventure'),'adventure');
    assert.equal(nextDrawerUnlock(()=>true),undefined);
}
{
    assert.ok(firstSocialLocked(FIRST_SOCIAL_WAVE,false,true,FIRST_SOCIAL_SECONDS-1),'首访体验应在10分钟内保持锁定');
    assert.ok(!firstSocialLocked(FIRST_SOCIAL_WAVE,true,true,0),'已有偷鸡卡时不应额外阻塞');
    assert.ok(!firstSocialLocked(FIRST_SOCIAL_WAVE,false,true,FIRST_SOCIAL_SECONDS),'10分钟后应开放首访体验');
    assert.ok(!firstSocialLocked(1,false,false),'非体验场景不应套用新手节奏门槛');
}
{
    // A skipped lesson must not grant access or consume items before the unlock.
    let s=new Sim();s.rookie.guided=false;s.rookie.accessFloor=1;s.bag[1]=3;
    s=reload(s);assert.equal(lessonStage(s),1);assert.equal(farmAccess(s),1);
    assert.ok(!s.upgradeIncubator() && !s.serveMeal() && !s.merge(1) && !s.equip(s.towers[0],1));
    assert.equal(s.bag[1],3);assert.equal(s.gold,80);assert.equal(s.eggs.length,6);
    s.gainXP(49);assert.equal(nextUnlock(s).level,2);s.gainXP(1);
    assert.ok(s.equip(s.towers[0],1) && s.upgradeIncubator() && s.serveMeal());
    s.init();assert.equal(farmAccess(s),2);assert.equal(nextUnlock(s).level,3);
    s.gainXP(65);s.journal.kills=100;
    assert.ok(!claim(s,0,s.journal.day));assert.match(pairProblem(s),/Lv.4/);
    for(let i=0;i<12;i++)advancePass(s,0);
    advancePass(s,1);advancePass(s,2);assert.equal(s.pass.points,35);
    const season=period(s.pass.day);s.gainXP(80);assert.ok(claim(s,0,s.journal.day));
    assert.doesNotMatch(pairProblem(s),/Lv.4/);assert.deepEqual(collectPass(s,season),[]);
    s=reload(s);s.init();assert.equal(s.pass.points,35);s.gainXP(95);
    assert.equal(collectPass(s,season).length,1);assert.deepEqual(collectPass(s,season),[]);
    assert.equal(nextUnlock(s).level,6);
}
{
    // Convert the previous wave gates only once. New low-level saves never inherit them.
    for (const [wave,expected] of [[1,1],[3,2],[5,2],[6,5]]) {
        const s=new Sim();s.rookie.guided=true;s.wave=wave;s.farm.bestWave=wave-1;
        const copy=reload(s);copy.init();assert.equal(farmAccess(copy),expected);
        copy.farm.bestWave=7;assert.equal(farmAccess(reload(copy)),expected);
    }
    const s=new Sim();assert.equal(farmAccess(reload(s)),1);
    s.rookie.guided=false;assert.equal(farmAccess(reload(s)),1);
    s.rookie.accessFloor=99;storage.set('chicken_coop_v1_floor',JSON.stringify({version:1,run:s.snapshot()}));
    assert.ok(!new FarmSave(new Sim(),'floor').load());
}
{
    const {recordFirst,firstRun,firstReport,firstVillageHint}=load('./Rookie');
    const s=new Sim();recordFirst(s,.5,true);assert.match(firstReport(s),/旧版本/);
    s.rookie.first=firstRun();assert.ok(firstVillageHint(s),'新存档应持续提示首次查看村庄');s.wave=30;assert.ok(firstVillageHint(s),'未查看前提示不应在第5波后消失');s.wave=1;
    recordFirst(s,.5);recordFirst(s,.5,true);assert.ok(s.rookie.first.at[5]>=0 && s.rookie.first.at[5]<5,'开局 3 分钟内首访村庄可被记录');assert.ok(!firstVillageHint(s),'打开村庄后提示应熄灭');recordFirst(s,.5,true,true);
    const c=reload(s);assert.deepEqual(c.rookie.first.at,[-1,-1,-1,-1,-1,1,1,-1]);
    c.damageCoop(99999);assert.equal(c.rookie.first.end,1);c.init();recordFirst(c,.5);
    assert.equal(reload(c).rookie.first.seconds,1.5);assert.match(firstReport(c),/第 1 波失守/);
}
const {tickAdventure}=load('./Adventure');
{
    const old=new Sim().snapshot();delete old.rookie;old.bag=Array(25).fill(0);old.bag[24]=5;
    old.towers[1].gear=[21,7,13];old.farm.bestWave=9;old.farm.hatched=1;
    storage.set('chicken_coop_v1_archive',JSON.stringify({version:1,run:old}));
    const s=new Sim();assert.ok(new FarmSave(s,'archive').load());
    assert.equal(s.bag.length,109);assert.equal(s.bag[24],5);assert.ok(s.bag.slice(25).every(n=>n===0));
    assert.equal(bonus(s.towers[1]),'watch');assert.ok(s.rookie.muted);assert.ok(takePrize(s,4));
    s.init();assert.equal(s.bag[21],1);assert.equal(s.bag[26],1);assert.ok(!takePrize(reload(s),4));
    const broken=s.snapshot();broken.rookie.claimed=64;
    storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run:broken}));
    assert.ok(!new FarmSave(new Sim(),'bad').load());
}
{
    const s=new Sim(), t=s.towers[0];s.farm.level=2;assert.ok(!takePrize(s,0));
    s.hatchAllEggs();assert.ok(takePrize(s,0));assert.ok(s.equip(t,7));assert.ok(takePrize(s,1));
    s.waveState='fighting';s.wave=3;const e=enemy(s);assert.ok(s.rally());assert.ok(takePrize(s,2));
    withRoll(.99,()=>s.applyDamage(e,20000));s.enemies=[];s.updateWave(.1);assert.equal(s.choices.length,0);
    s.journey.due=7;
    for(let wave=4;wave<=7;wave++){
        s.waveState='fighting';s.updateWave(.1);
        assert.equal(s.choices.length,wave===7?3:0);
        if(wave===5)assert.ok(takePrize(s,4));
    }
    s.journey.event=-1;assert.ok(s.choose(s.choices[0]));assert.ok(takePrize(s,3));
    s.journey.event=-1;s.playClock(599);assert.ok(!takePrize(s,5));s.playClock(1);assert.ok(takePrize(s,5));
    assert.equal(s.album.drops,2);assert.equal(reload(s).rookie.claimed,63);
    s.bag[5]=1;assert.deepEqual(matchingGear(t,s.bag,0),[5,13]);
    const base=s.intervalFor(t);s.equip(t,5);assert.ok(s.intervalFor(t)<base);assert.equal(s.intervalFor({...t,x:300}),base);
    s.equip(t,13);const normal=s.damageFor(t);s.rallySeconds=4;assert.ok(s.damageFor(t)>1.6*normal);
    s.takeOff(t,0);assert.equal(bonus(t),'watch');s.takeOff(t,1);assert.equal(bonus(t),undefined);
}
{
    const s=new Sim(),t=s.towers[0];s.towers=[t];t.x=t.y=0;t.gear=[19,25,31];
    const close=enemy(s,'weasel',15), boss=enemy(s,'weasel_boss',70);boss.windup=2;
    withRoll(.99,()=>s.updateTowers(.01));assert.equal(t.targetEnemyId,boss.id);
    const bullet=s.bullets.find(b=>b.targetEnemyId===boss.id);assert.equal(bullet.setBonus,'focus');
    const expected=Math.round(bullet.damage*1.18);s.takeOff(t,0);const copy=reload(s);copy.updateBullets(.24);
    assert.equal(copy.enemies[1].hp,10000-expected);assert.equal(close.hp,10000);
    const f={...t,type:'frost',gear:[37,43,49]};const victim=enemy(s,'weasel',220);
    s.fireTower(f,victim);assert.equal(10000-victim.hp,s.damageFor(f));assert.equal(victim.slowFactor,.50);
    const prev=victim.hp;s.fireTower(f,victim);assert.equal(prev-victim.hp,Math.round(1.12*s.damageFor(f)));
    const ordinary=enemy(s,'weasel',320);s.fireTower({...f,type:'laser'},ordinary);assert.equal(ordinary.slowFactor,.88);
    withRoll(.5,()=>assert.ok(loot('eagle_boss',false,0)>=37));
    s.farm.level=2;s.bag[53]=3;assert.ok(s.merge(53));assert.equal(s.bag[54],1);assert.ok(!s.merge(54));
}
for (const key of ['fighter','thunder','frost','fortune','king','phoenix']) {
    const s=new Sim(), c=s.chickens[0];c.mutation=key;c.x=c.y=0;c.paidOnce=true;
    s.weatherSeconds=90;enemy(s);tickAdventure(s,.1);
    if (key==='king') {c.eggTimer=120;s.updateChickens(.1);}
    if (key==='phoenix') s.damageCoop(9999);
    assert.equal(s.motions.get(c.id)?.key,key);assert.equal(reload(s).motions.size,0);
    s.init();assert.equal(s.motions.size,0);
}
{
    // The first three minutes have an explicit opening beat and one visible combat payoff.
    const {firstRun}=load('./Rookie');
    const s=new Sim();s.rookie.first=firstRun();s.rookie.guided=true;
    const price=s.guardCost('popcorn');
    assert.ok(s.placeTower(157,90,'popcorn'));
    assert.equal(s.waveTimer,9);
    assert.equal(s.gold,80-price+10);
    assert.equal(s.rookie.first.at[0],0);
    const first=enemy(s);first.hp=1;
    s.applyDamage(first,99999);
    assert.equal(s.journal.kills,1);
    const firstKillTexts=s.floatingTexts.filter(f=>f.text.includes('首杀补给')).length;
    assert.equal(firstKillTexts,1);
    const second=enemy(s);second.hp=1;
    s.applyDamage(second,99999);
    assert.equal(s.floatingTexts.filter(f=>f.text.includes('首杀补给')).length,firstKillTexts);
}
{
    const {firstRun, rookieTowerLock, openingDefenseOnly, openingGrowthLocked, openingSkillsLocked, SIMPLE_TOWERS}=load('./Rookie');
    const s=new Sim(); s.rookie.first=firstRun(); s.rookie.guided=true;
    assert.equal(rookieTowerLock(s,'popcorn'),'');
    assert.match(rookieTowerLock(s,'tesla'),/3分钟/);
    assert.ok(openingGrowthLocked(s)); assert.ok(openingSkillsLocked(s));
    assert.equal(openingDefenseOnly(s),true);
    assert.deepEqual(SIMPLE_TOWERS,['trap','popcorn','slingshot']);
    // The panel is hidden during the opening beat, but queued eggs may still incubate in the background.\n    assert.ok(s.hatchAllEggs()>0);
    s.rookie.first.seconds=180;
    s.wave=2; assert.equal(openingDefenseOnly(s),false);
    assert.equal(rookieTowerLock(s,'tesla'),'');
    assert.ok(!openingGrowthLocked(s) && openingSkillsLocked(s));
    s.farm.level=2; assert.ok(s.placeTower(300,180,'tesla'));
    s.rookie.first.seconds=300;
    assert.ok(!openingSkillsLocked(s));
}
{
    // The coach must never recommend an advanced guard while its card is hidden.
    const s=new Sim(); s.rookie.first=firstRun(); s.rookie.guided=true;
    s.wave=4; s.farm.level=2; s.gold=500;
    assert.equal(openingSpot(s).type,'slingshot','前三分钟应推荐当前可见的防空护卫');
    s.rookie.first.seconds=180;
    assert.equal(openingSpot(s).type,'tesla','进阶护卫开放后才推荐雷云羊');
}
console.log('Rookie: v1 equipment migration, six one-time prizes, hybrid sets, delayed damage, targeting, ice timing, staged opening and six hen gestures passed');
