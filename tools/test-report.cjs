// node tools/test-report.cjs [path to Creator TypeScript]
const {Sim,load,assert,enemy,reload,storage,FarmSave}=require('./test-workshop.cjs');
const {bossAction,cast,WINDUP}=load('./Adventure');
const {ranking,advice,runInsight,watchStats}=load('./BattleReport');
const {reportLayout}=load('./ReportView');
{
    const short=reportLayout('本段战况','宝箱 ×1');
    assert.equal(short.titleSize,36);assert.equal(short.lootSize,20);assert.equal(short.lootHeight,28);
    const long=reportLayout('守夜挑战 · 这一局靠密集火力守住鸡舍','宝箱 ×2 · +120G\n经营路线 · 育雏传承 · 伤害 +12% · 成年鸡 8 只');
    assert.equal(long.titleSize,28);assert.equal(long.lootSize,18);assert.equal(long.lootLineHeight,27);assert.equal(long.lootHeight,54);
}
const {openingSpot,openingMove,airCover}=load('./Rookie');
function read(run){
    storage.set('chicken_coop_v1_report',JSON.stringify({version:1,run}));
    const s=new Sim();return new FarmSave(s,'report').load()?s:null;
}
function boss(wave=10){
    const s=new Sim();s.wave=wave;s.waveState='fighting';s.farm.level=10;s.gold=9999;s.journey.energy=100;
    const e=enemy(s,'eagle_boss',-170);bossAction(s,e,.02);
    return {s,e,owl:s.towers.find(t=>t.type==='slingshot')};
}
{
    assert.equal(boss(5).e.shadows,undefined);
    const {s,e,owl}=boss();assert.equal(e.shadows,3);
    s.fireTower(owl,e);s.fireTower(owl,e);
    const r=reload(s);r.updateBullets(.85);
    assert.equal(r.enemies.length,1);assert.equal(r.enemies[0].hp,e.hp);assert.equal(r.enemies[0].shadows,undefined);
    assert.equal(r.gold,s.gold);assert.equal(r.reports.current.kills,0);assert.equal(r.reports.current.decoys,2);
    r.fireTower(r.towers.find(t=>t.type==='slingshot'),r.enemies[0]);r.updateBullets(.85);
    assert.ok(r.enemies[0].hp<e.hp);
    const bad=s.snapshot();bad.enemies[0].shadows=4;assert.equal(read(bad),null);
}
for(const counter of ['partner','focus','roar','timeout']){
    const {s,e,owl}=boss();
    if(counter==='partner')assert.ok(s.placeTower(-185,132,'slingshot'));
    if(counter==='focus')owl.gear=[19,25,31];
    s.fireTower(owl,e);
    if(counter==='roar')assert.ok(cast(s,0));
    if(counter==='timeout')bossAction(s,e,WINDUP);
    const r=reload(s);r.updateBullets(.85);assert.ok(r.enemies[0].hp<e.hp,counter);
    assert.equal(r.reports.current.decoys,0);assert.equal(r.reports.current.interrupts,Number(counter==='roar'));
}
{
    const s=new Sim();s.wave=5;s.waveState='fighting';
    const e=enemy(s,'weasel',-245),corn=s.towers.find(t=>t.type==='popcorn');e.hp=3;
    s.fireTower(corn,e);s.updateBullets(.65);s.sellTower(corn.id);
    for(const [pathSide,isAir,amount] of [['right',false,15],['left',false,7],['left',true,12]])s.damageCoop(amount,{pathSide,isAir});
    s.enemies=[];s.updateWave(.01);
    const r=reload(s),v=r.reports.previous;
    assert.equal(v.kills,1);assert.equal(ranking(v)[0].damage,3);assert.equal(ranking(v)[0].type,'popcorn');
    assert.deepEqual(v.loss,[7,15,12]);assert.match(advice(v,1),/右路.*玉米仔/);
    assert.equal(r.reports.current.from,6);assert.deepEqual(ranking(r.reports.current),[]);
    const old=r.snapshot();delete old.reports;assert.equal(read(old).reports.current.from,6);
    const bad=r.snapshot();bad.reports.previous.loss[1]=-5;assert.equal(read(bad),null);
    r.init();assert.equal(r.reports.previous,null);assert.equal(r.reports.current.from,1);
}
{
    const s=new Sim();s.updateChickens(16.1);assert.equal(s.eggs.length,7);
    const r=reload(s);r.updateChickens(12.1);assert.equal(r.eggs.length,8);
    r.updateChickens(45);assert.equal(r.eggs.length,8);
    r.wave=2;r.rookie.guided=true;r.gold=200;assert.ok(r.placeTower(157,90,'slingshot'));
    const spot=openingSpot(r);assert.equal(spot.type,'popcorn');assert.ok(r.placeTower(spot.x,spot.y,spot.type));
}
for(const [type,x,y] of [['popcorn',-350,85],['slingshot',295,150]]){
    const s=new Sim();s.rookie.guided=true;s.wave=2;
    assert.ok(s.placeTower(x,y,type));s.gold=0;
    const r=reload(s),move=openingMove(r);assert.ok(move);assert.equal(move.guard.type,type);
    assert.equal(openingSpot(r),undefined);assert.equal(airCover(r),1);
    r.rookie.muted=true;assert.equal(openingMove(r),undefined);r.rookie.muted=false;
    assert.ok(r.moveGuard(move.guard,move.x,move.y));assert.equal(openingMove(r),undefined);
    assert.equal(r.gold,0);assert.equal(r.towers.length,4);
    if(type==='slingshot')assert.equal(airCover(r),2);
}
for(const n of [6,7,8,11,12,14,17,22,27,32]){
    const s=new Sim();s.wave=n-1;s.waveState='fighting';s.updateWave(.01);s.setupWave(n);
    assert.equal(s.spawnQueue.some(p=>p.affix),n%5!==1 && !s.watch.evolution,'elite wave '+n);
}
{
    const s=new Sim();s.wave=18;s.setupWave(18);
    const final=s.spawnQueue.findIndex(p=>p.rush);assert.equal(s.spawnQueue[final-1].delay,1.35);
    const e=enemy(s,'eagle',-410);
    const hit=(type,pierce=false)=>{const hp=e.hp;s.applyDamage(e,100,pierce,false,type);return hp-e.hp;};
    assert.equal(hit('laser'),78);assert.equal(hit('slingshot'),100);assert.equal(hit('fox',true),100);
    e.slowTimer=1;assert.equal(hit('laser'),78);e.slowTimer=0;
    s.book.lamp=1;assert.equal(hit('laser'),78);s.book.lamp=0;
    e.x=-140;assert.equal(hit('laser'),78);e.x=-410;s.wave=13;assert.equal(hit('laser'),78);
}
{
    const s=new Sim();const e=enemy(s);e.hp=10;e.pathSide='right';
    s.applyDamage(e,150,true,false,'fox');s.damageCoop(30,{pathSide:'left',isAir:false});
    const v=reload(s).reports.current;assert.deepEqual(v.overkill,[0,140,0]);
    assert.match(advice(v,5),/右路.*140.*左路/);
    const old=s.snapshot();delete old.reports.current.overkill;assert.ok(read(old));
    old.reports.current.overkill=[0,-1,0];assert.equal(read(old),null);
}


{
    const air=watchStats(5);air.kills=8;air.airKills=3;assert.match(runInsight(air),/空军拦截/);
    const dense=watchStats(5);dense.kills=10;dense.damage[0]=80;dense.damage[1]=20;assert.match(runInsight(dense),/密集火力/);
    const armor=watchStats(5);armor.kills=10;armor.armorBreaks=2;assert.match(runInsight(armor),/装备破甲/);
    const old=watchStats(5);delete old.airKills;delete old.armorBreaks;assert.match(runInsight(old),/稳健布防/);
}
console.log('Watch reports, save migration, eagle lures, opening eggs, fallback placement and elite waves passed.');
