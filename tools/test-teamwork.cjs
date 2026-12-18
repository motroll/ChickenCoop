// node tools/test-teamwork.cjs [path to Creator TypeScript]
const {assert,Sim,load,reload,enemy,FarmSave,storage}=require('./test-workshop.cjs');
const {dawn}=load('./Orchard');
const {flockLeader,partners,shielded}=load('./Teamwork');
function yard(){
    const s=new Sim();s.towers=[];s.wave=8;s.farm.level=10;s.gold=5000;s.journey.due=1000;
    return s;
}
function post(s,type,x,y=0){assert.ok(s.placeTower(x,y,type),type+' '+s.placementError(x,y));return s.towers.at(-1);}
function read(snapshot){
    storage.set('chicken_coop_v1_team',JSON.stringify({version:1,run:snapshot}));
    const r=new Sim();return new FarmSave(r,'team').load()?r:null;
}
{
    const s=yard(),a=post(s,'bull',-515),b=post(s,'bull',-285),t=post(s,'laser',-400,45);
    assert.ok(!shielded(s,{x:-400,y:46}) && !shielded(s,{x:-516,y:0}));
    s.hitGuard(t,20);assert.equal(t.wear,13);
    const c=post(s,'bull',-340);s.hitGuard(t,20);assert.equal(t.wear,26);
    a.dazed=1;s.hitGuard(t,20);assert.equal(t.wear,46);a.dazed=0;
    s.sellTower(c.id);assert.ok(s.moveGuard(b,-284,0));s.hitGuard(t,20);assert.equal(t.wear,66);
    assert.ok(s.moveGuard(b,-285,0));s.hitGuard(b,999);assert.ok(!shielded(s,t));
}
for (const freeze of [false,true]) {
    const s=yard(),duck=post(s,'frost',-450),sheep=post(s,'tesla',-285);
    if (freeze) s.perks.glacier=1;
    const e=enemy(s,'weasel',-370),near=enemy(s,'weasel',-350),far=enemy(s,'weasel',-250);
    s.fireTower(duck,e);const before=[e.hp,near.hp,far.hp];
    const r=reload(s),t=r.towers[1],d=r.damageFor(t),surge=Math.round(d*(freeze?1.1:.55));
    r.fireTower(t,r.enemies[0]);assert.deepEqual(r.enemies.map((v,i)=>before[i]-v.hp),[d+surge,Math.round(d*.8)+surge,Math.round(d*.8)]);
    assert.equal(t.surgeWait,3);assert.ok(!r.enemies[0].rime);
    const saved=reload(r),v=saved.enemies[0];saved.fireTower(saved.towers[0],v);const hp=v.hp;
    saved.fireTower(saved.towers[1],v);assert.ok(v.shock>0);assert.equal(hp-v.hp,Math.round(d*1.12)); // second hit gets shock, not a second discharge
    e.slowTimer=8;s.updateEnemies(1.7);assert.ok(!e.rime);
    s.fireTower(duck,e);s.sellTower(duck.id);post(s,'frost',-450);s.fireTower(sheep,e);assert.ok(!sheep.surgeWait);
}
{
    const s=yard(),frog=post(s,'trap',-450),rabbit=post(s,'laser',-300),marked=enemy(s,'weasel',-418);
    enemy(s,'weasel',-305);s.fireTower(frog,marked);frog.cooldownTimer=9;const before=marked.hp;
    s.updateTowers(.01);assert.equal(rabbit.targetEnemyId,marked.id);assert.equal(before-marked.hp,Math.round(s.damageFor(rabbit)*1.25));
    const r=reload(s);r.enemies[0].stunTimer=8;r.updateEnemies(2.6);assert.ok(!r.enemies[0].snaredBy);
    assert.ok(s.moveGuard(frog,-495,0));s.updateTowers(.2);assert.equal(rabbit.targetEnemyId,s.enemies[1].id);
}
function dive(){
    const s=yard(),{x,y}=s.region.trails.forks[0].pad;
    post(s,'laser',x,y);post(s,'slingshot',x+60,y);post(s,'slingshot',x+120,y);
    s.waveState='fighting';s.spawnEnemy('eagle',undefined,undefined,{maneuver:true});
    const e=s.enemies[0];Object.assign(e,{x:x-60,y,hp:100000,maxHp:100000});s.updateEnemies(.01);assert.ok(e.assault);return s;
}
{
    const s=dive(),e=s.enemies[0],a=s.towers[1];
    s.fireTower(a,e);s.fireTower(a,e);s.updateBullets(.6);assert.ok(e.assault);assert.deepEqual(e.interceptedBy,[a.id]);
    s.fireTower(s.towers[2],e);const r=reload(s);r.updateBullets(.7);
    assert.ok(!r.enemies[0].assault && !r.enemies[0].interceptedBy && r.enemies[0].stunTimer);
    s.sellTower(a.id);s.updateBullets(.7);assert.ok(e.assault);
    // A third owl, in range of the eagle but too far from either teammate, hits in between.
    const three=dive(),bird=three.enemies[0],first=three.towers[1];
    const extra=post(three,'slingshot',first.x-250,first.y);
    for(const t of [first,extra,three.towers[2]]) {three.fireTower(t,bird);three.updateBullets(.7);}
    assert.ok(!bird.assault && bird.stunTimer);
    const active=dive();for(let j=0;j<155;j++){active.updateEnemies(1/60);active.updateTowers(1/60);active.updateBullets(1/60);}
    assert.ok(!active.enemies[0].assault && !active.towers[0].wear);
    active.farm.level=2;assert.equal(partners(active,'slingshot',active.towers[1],active.towers[1]).length,0);
}
{
    const s=yard(),[a,b]=s.chickens.filter(c=>c.type==='adult');a.love=19;b.love=18;s.farm.bestLove=35;
    const e=enemy(s,'weasel',-150),far=enemy(s,'wolf',-520);s.coopHp=s.coopMaxHp/4+1;
    s.damageCoop(1);assert.ok(!s.book.countered);a.love=20;b.love=35;assert.equal(flockLeader(s),b);
    s.damageCoop(1);assert.ok(s.book.countered && e.stunTimer && e.hp<10000);assert.equal(far.hp,10000);
    assert.equal(b.history.counters,1);assert.equal(b.history.saves,0);assert.equal(s.motions.get(b.id).key,'charge');
    const r=reload(s);dawn(r);const hp=r.enemies[0].hp;r.damageCoop(1);assert.equal(r.enemies[0].hp,hp);
    r.init();assert.ok(!r.book.countered);
    const old=s.snapshot();delete old.book.countered;assert.equal(read(old).book.countered,false);
    old.enemies[0].rime={id:old.nextId,left:1};assert.equal(read(old),null);
    const lethal=yard();lethal.chickens[0].love=30;enemy(lethal,'wolf',-100);lethal.damageCoop(9999);assert.ok(!lethal.book.countered);
}
console.log('Teamwork: walls, ice chain, snare, owl projectiles, counterattack and save boundaries passed.');
