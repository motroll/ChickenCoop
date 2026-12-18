// node tools/test-kings.cjs [Creator TypeScript module]
const {Sim,load,enemy,reload,FarmSave,storage,assert}=require('./test-workshop.cjs');
const {bossAction,cast,WINDUP}=load('./Adventure');
const {lightLamp}=load('./Orchard');
const {wolfSpots}=load('./BeastKings');
function field(wave){
    const s=new Sim();s.wave=wave;s.waveState='fighting';s.journey.energy=100;s.farm.level=10;s.gold=1000;s.journey.due=100;
    const [kind,role]={8:['wolf','leader'],12:['tiger','roar'],19:['lion','pack']}[wave];
    const e=enemy(s,kind,-365);e.role=role;e.angle=.2;
    return s;
}
for(const [w,role] of [[8,'leader'],[12,'roar'],[19,'pack']]){
    const s=field(w);s.setupWave(w);assert.equal(s.spawnQueue.filter(p=>p.role===role).length,1);
    s.spawnQueue=[];s.timeScale=10;s.update(.1);assert(s.enemies[0].windup>WINDUP-.15);
    const c=reload(s);assert(cast(c,0));const e=c.enemies[0];assert(!e.markedGuards && !e.windup);
    assert.equal(c.reports.current.interrupts,1);assert(!bossAction(c,e,3));reload(c);
}
for(const mode of ['none','frost','lamp']){
    const s=field(8);bossAction(s,s.enemies[0],.2);
    const c=reload(s),e=c.enemies[0],points=wolfSpots(e);
    if(mode==='frost')e.frozen=.5;
    if(mode==='lamp')assert(lightLamp(c));
    bossAction(c,e,3);bossAction(c,e,3);
    assert.equal(c.enemies.length,mode==='none'?3:mode==='lamp'?2:1);
    for(const [i,p] of c.enemies.slice(1).entries()){
        assert.equal(p.x,points[i].x);assert.equal(p.y,points[i].y);assert.equal(p.pathSide,e.pathSide);
    }
    assert.equal(c.reports.current.interrupts,Number(mode==='frost'));reload(c);
}
for(const mode of ['hit','move','sell','fracture','bull']){
    const s=field(12);const back=s.towers[2];back.x=-210;back.y=128;
    bossAction(s,s.enemies[0],.4);assert.deepEqual(s.enemies[0].markedGuards,[back.id]);
    const c=reload(s),e=c.enemies[0],t=c.towers[2];
    assert(c.canMove(t));assert(!c.canMove(c.towers[0]));
    if(mode==='move'){
        assert(!c.moveGuard(t,t.x+10,t.y));assert(c.moveGuard(t,254,147));assert(!c.canMove(t));
    }else if(mode==='sell'){
        assert(c.sellTower(t.id));assert(c.placeTower(t.x,t.y,'laser'));
    }else if(mode==='bull'){
        c.towers[0].type='bull';c.towers[0].x=-250;c.towers[0].y=125;
    }
    const start=e.x;bossAction(c,e,1.8);assert(e.x>start && e.x<e.targetX);
    const mid=reload(c),tiger=mid.enemies[0];
    if(mode==='fracture')tiger.fractured=.3;
    bossAction(mid,tiger,.3);assert(!tiger.windup && !tiger.markedGuards);
    const guard=mid.towers[2];
    if(mode==='hit'){assert.equal(guard.wear,48);assert(guard.dazed>1);}
    else if(mode==='bull'){assert(guard.wear<48 && mid.towers[0].wear>0);assert(!guard.dazed);}
    else assert(mid.towers.every(t=>!t.wear && !t.dazed));
    assert.equal(mid.reports.current.interrupts,Number(mode==='fracture'));reload(mid);
}
for(const mode of ['hit','lamp','bull']){
    const s=field(19);s.towers.forEach((t,i)=>{t.x=-240+i*40;t.y=0;});
    if(mode==='bull')s.towers[1].type='bull';
    const e=s.enemies[0];enemy(s,'wolf',-342);bossAction(s,e,.2);assert.equal(e.markedGuards.length,3);
    const c=reload(s);if(mode==='lamp')assert(lightLamp(c));bossAction(c,c.enemies[0],3);
    assert.equal(c.towers.filter(t=>t.dazed).length,mode==='hit'?3:0);
    assert.equal(!!c.enemies[1].sprint,mode!=='lamp');assert.equal(c.reports.current.interrupts,Number(mode==='lamp'));reload(c);
}
{
    const s=field(12);bossAction(s,s.enemies[0],.2);delete s.enemies[0].markedGuards;
    const c=reload(s);bossAction(c,c.enemies[0],.1);assert.equal(c.enemies[0].markedGuards.length,1);
    const raw=c.snapshot();raw.enemies[0].markedGuards=[1,2];
    storage.set('chicken_coop_v1_badking',JSON.stringify({version:1,run:raw}));assert(!new FarmSave(new Sim(),'badking').load());
}
console.log('Beast kings: scheduled roles, speed, lamp, frost, pounce, relocation, sale, armor break, protection, interrupts and saves passed');
