// node tools/test-maneuvers.cjs [Creator TypeScript module]
const {assert,Sim,load,reload,FarmSave,storage,withRoll}=require('./test-workshop.cjs');
const {hunter,planManeuver}=load('./Maneuvers');
const {cast,WINDUP}=load('./Adventure');
function yard(wave) {
    const s=new Sim();s.wave=wave;s.farm.level=10;s.towers=[];s.gold=5000;
    s.waveState='fighting';s.journey.energy=100;s.journey.due=1000;return s;
}
function post(s,type,x,y) {
    assert.ok(s.placeTower(x,y,type));return s.towers.at(-1);
}
function beast(s,kind,x,y,active=false) {
    s.spawnEnemy(kind,undefined,undefined,active?{maneuver:true}:undefined);
    const e=s.enemies.at(-1);Object.assign(e,{x,y,pathSide:'left',pathIndex:2,hp:99999,maxHp:99999});return e;
}
function advance(s,seconds) {for(let i=0;i<Math.round(60*seconds);i++)s.updateEnemies(1/60);}
for (let w=1;w<=90;w++) {
    const s=yard(w);s.journey.scout='iron';s.journey.raid=2;
    withRoll(.01,()=>s.setupWave(w));const q=s.spawnQueue, chosen=q.filter(p=>p.maneuver);
    assert.deepEqual(chosen.map(p=>p.kind),hunter(w)?[hunter(w)]:[]);
    assert.ok(chosen.every(p=>!p.role && !p.affix && !p.signal && !p.escort));
    assert.deepEqual(reload(s).spawnQueue,JSON.parse(JSON.stringify(q)));
}
{
    const q=['wolf','weasel','weasel','wolf'].map((kind,i)=>({kind,delay:.6+i/10}));
    const before=q.map(p=>p.delay);planManeuver(q,0,7);
    assert.deepEqual(q.map(p=>p.delay),before);assert.equal(q.filter(p=>p.kind==='wolf').length,2);
    assert.deepEqual(q.slice(0,2).map(p=>p.kind),['wolf','wolf']);
}
{
    const s=yard(7);post(s,'bull',-380,15);post(s,'laser',-370,85);const back=post(s,'fox',-285,-135);
    beast(s,'wolf',-478,15);const e=beast(s,'wolf',-500,10,true);
    advance(s,.65);assert.deepEqual(e.markedGuards,[back.id]);assert.equal(e.assault.allies.length,1);
    const r=reload(s);advance(r,1.9);assert.equal(r.towers[2].wear,52);assert.ok(!r.enemies[1].assault);
    assert.ok(cast(s,0));assert.ok(!e.windup && !e.assault && !e.markedGuards);advance(s,3);
    assert.ok(!back.wear);assert.ok(!e.maneuver);
}
{
    const s=yard(8),pad=s.region.trails.forks[0].pad;post(s,'laser',pad.x,pad.y);
    s.spawnEnemy('eagle',undefined,undefined,{maneuver:true});const e=s.enemies[0];
    e.hp=e.maxHp=99999;s.timeScale=10;advance(s,.1);assert.ok(!e.windup);
    for(let i=0;i<100 && !e.windup;i++)s.update(.04);
    assert.ok(e.x>=-570 && e.y<=188);s.update(.08);
    assert.ok(e.windup>WINDUP-.16);assert.equal(e.markedGuards.length,1);
    const r=reload(s);advance(r,2.5);assert.equal(r.towers[0].wear,52);assert.ok(r.towers[0].dazed);
    s.sellTower(s.towers[0].id);const replacement=post(s,'laser',pad.x,pad.y);
    advance(s,3);assert.ok(!replacement.wear && !e.assault);
    const empty=yard(8);post(empty,'fox',-253,8);const bird=beast(empty,'eagle',-250,150,true);
    advance(empty,1);assert.ok(!bird.windup && !empty.towers[0].wear);
}
for (const front of ['bull','trap']) {
    const s=yard(10);post(s,front,-410,40);post(s,'laser',-320,40);post(s,'fox',-320,-65);
    const e=beast(s,'tiger',-535,40,true);advance(s,.5);
    assert.equal(e.markedGuards.length,front==='bull'?1:2);
    const r=reload(s);advance(r,2);const copy=reload(r);
    assert.equal(copy.towers[0].wear,front==='bull'?26:48);assert.ok(!copy.towers[2].wear);
    assert.equal(copy.towers[1].wear||0,front==='bull'?0:48);
    assert.equal(!!copy.towers[1].shove,front!=='bull');copy.updateTowers(2);
    assert.ok(!copy.towers[1].dazed && !copy.towers[1].shove);assert.equal(copy.towers[1].x,-320);
    e.fractured=1;advance(s,2);assert.ok(!e.windup && !s.towers[0].wear);
}
{
    const s=yard(15);post(s,'trap',-320,40);const e=beast(s,'lion',-525,30,true);
    for (let i=0;i<5;i++) beast(s,'weasel',-495+i*10,10);
    advance(s,.5);assert.equal(e.assault.allies.length,3);
    const r=reload(s);advance(r,2);assert.equal(r.towers[0].wear,100);
    const thinned=reload(s),leader=thinned.enemies[0];advance(thinned,.9);
    for (const id of [...leader.assault.allies]) thinned.applyDamage(thinned.enemies.find(p=>p.id===id),1e7);
    assert.equal(leader.assault.allies.length,0);advance(thinned,1.2);assert.equal(thinned.towers[0].wear,46);
    const bad=s.snapshot();bad.enemies[0].assault.allies.push(e.id);
    storage.set('chicken_coop_v1_tamper',JSON.stringify({version:1,run:bad}));
    assert.ok(!new FarmSave(new Sim(),'tamper').load());
    const solo=yard(15);const t=post(solo,'trap',-320,40);beast(solo,'lion',-525,30,true);
    advance(solo,2.5);assert.equal(t.wear,46);
    const interrupted=yard(15);post(interrupted,'trap',-320,40);
    const lion=beast(interrupted,'lion',-525,30,true);beast(interrupted,'wolf',-501,30);
    advance(interrupted,.5);lion.frozen=1;advance(interrupted,2.1);assert.ok(!lion.assault && !interrupted.towers[0].wear);
}
console.log('Maneuvers: 90 queues, flanking, dive, line blocking, lion support, interrupts, saves and target replacement passed.');
