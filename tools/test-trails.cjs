// node tools/test-trails.cjs [Creator TypeScript module]
const {assert,Sim,load,enemy,reload,FarmSave}=require('./test-workshop.cjs');
const {onPad,PAD_RADIUS}=load('./Trails');
const {indoors,caretaker}=load('./Orchard');
const {roadGap}=load('./Siege');
function game(wave) {const s=new Sim();s.wave=wave;s.farm.level=2;s.gold=10000;s.towers=[];return s;}
for(let w=1;w<=60;w++) {
    const s=game(w);s.setupWave(w);
    const {trails,index}=s.region, batch=s.spawnQueue.filter(p=>p.fork);
    assert.equal(trails.all.length,[2,3,3,4,4,4][index]);
    assert.equal(!!batch.length,index>0);
    for(const p of batch) assert.ok(!p.kind.startsWith('eagle') && !p.kind.endsWith('_boss') && !p.signal && !p.role && !p.affix && !p.lane && !p.escort);
    for(const {side,path,pad} of trails.forks) {
        assert.ok(batch.some(p=>p.fork===side),`missing lane ${side} on wave ${w}`);
        assert.equal(roadGap(trails.all,path[2]),0);assert.ok(onPad(trails,pad));
        assert.ok(!onPad(trails,{x:pad.x+PAD_RADIUS+1,y:pad.y}));
    }
}
// On the desert switchback a long look-ahead used to leave wolves oscillating
// just beyond the first waypoint instead of ever advancing to the fork.
for (const offset of [-10,0,10]) {
    const s=game(16);s.waveState='fighting';s.spawnEnemy('wolf',undefined,undefined,{fork:'left'});
    const e=s.enemies[0];e.id+=((offset/10+1)-e.id%3+3)%3;
    Object.assign(e,{pathIndex:1,x:-531.8,y:41.72+offset});
    for (let i=0;i<90 && e.pathIndex===1;i++) s.updateEnemies(1/60);
    assert.ok(e.pathIndex>1,'desert turn must advance on every track');
}
for(const w of [6,11,16,21,26]) {
    const s=game(w);s.setupWave(w);s.waveState='spawning';
    const restored=reload(s);assert.deepEqual(restored.spawnQueue.map(a=>a.fork),s.spawnQueue.map(a=>a.fork));
    for (const {side,path,pad} of s.region.trails.forks) {
        let run=game(w);run.waveState='fighting';run.spawnEnemy('wolf',undefined,undefined,{fork:side});
        let e=run.enemies[0],closest=Infinity;
        for(let j=0;j<1500 && !e.atkTimer;j++) {
            run.updateEnemies(1/60);closest=Math.min(closest,Math.hypot(e.x-path[2].x,e.y-path[2].y));
            if(j===54){const copy=reload(run);assert.equal(copy.enemies[0].fork,true);assert.equal(copy.enemies[0].pathIndex,e.pathIndex);run=copy;e=copy.enemies[0];}
        }
        assert.ok(closest<32 && e.atkTimer>0,`fork ${w}:${side} reaches coop`);
        const r=game(w);assert.ok(r.placeTower(pad.x,pad.y,'laser'));const t=r.towers[0];
        assert.equal(r.rangeFor(t),278);assert.equal(r.rangeFor(t,{x:pad.x,y:pad.y+70}),240);
        const v=enemy(r,'weasel',pad.x+255);v.y=pad.y;r.updateTowers(.02);assert.ok(v.hp<10000);
        const hp=v.hp;assert.ok(r.moveGuard(t,pad.x,pad.y+70));r.updateTowers(.5);assert.equal(v.hp,hp);
    }
}
{
    const s=game(1);s.setupWave(1);s.spawnQueue[0].fork='left';const store=new FarmSave(s,'invalid_fork');store.flush();assert.equal(store.load(),false);
}
{
    let s=game(7);s.eggs=[];s.autoHatch=s.autoSell=false;const mother=s.chickens[0];s.layEgg(0,0,mother.breed,mother.talent,mother);s.hatchAllEggs();s.updateEggs(125);
    s=reload(s);const chick=s.chickens.at(-1),mom=s.chickens[0];assert.equal(chick.motherId,mom.id);mom.callSign=17;
    Object.assign(mom,{x:-205,y:-55,peckTimer:20,facingLeft:true});Object.assign(chick,{x:20,y:-20,raising:true});
    for(let i=0;i<260;i++)s.updateChickens(1/60);
    assert.equal(s.intents.get(chick.id),'follow');assert.ok(Math.abs(chick.x-mom.x)<55);
    s.waveState='fighting';enemy(s,'eagle',-94);for(let i=0;i<180;i++)s.updateChickens(1/60);
    assert.ok(s.chickens.filter(c=>c.type==='chick').every(indoors));
    const copy=reload(s),hidden=copy.chickens.at(-1);assert.ok(indoors(hidden));const age=hidden.age;
    copy.enemies=[];for(let i=0;i<180;i++)copy.updateChickens(1/60);
    assert.ok(!indoors(hidden) && hidden.age>age && copy.intents.get(hidden.id)==='follow');
    copy.chickens.shift();assert.equal(caretaker(hidden,copy.chickens.filter(c=>c.type==='adult')),copy.chickens[0]);
    copy.farm.nestLevel=7;copy.farm.pasture=3;copy.farm.level=26;
    while(copy.freeBeds)copy.addChicken('chick');enemy(copy,'wolf',-110);
    for(let i=0;i<230;i++)copy.updateChickens(1/60);
    assert.ok(copy.chickens.filter(c=>c.type==='chick').every(indoors));
}
console.log('Trails: 60 waves, all branches, high-ground hits, reload, chick following, 72-bird shelter passed.');
