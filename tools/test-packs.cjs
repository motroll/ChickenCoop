// node tools/test-packs.cjs [path to Creator TypeScript]
const {Sim,assert,reload,load,withRoll,FarmSave,storage}=require('./test-workshop.cjs');
const {mainLane,packPlan,covered}=load('./WildPacks');
const {cast,afterWave,WINDUP}=load('./Adventure');
const {tunnel,raidDamage}=load('./Siege');
const {lessonStage,waitingForFirstMove}=load('./Rookie');
const {WAVE_BEATS}=load('./Sim');
{
    const s=new Sim();assert.equal(lessonStage(s),1); // No guide flag: wave gates still apply.
    s.rookie.guided=true;assert.ok(waitingForFirstMove(s));s.startNextWave();assert.ok(!waitingForFirstMove(s));
    afterWave(s,1);assert.equal(s.journey.event,-1);s.farm.bestWave=3;
    const copy=reload(s);copy.init();assert.equal(lessonStage(copy),4);
    copy.rookie.guided=false;assert.equal(lessonStage(reload(copy)),4);
}
function wave(n,raid=0) {
    const s=new Sim();s.wave=n;s.waveState='spawning';s.journey.scout='iron';s.journey.raid=raid;
    withRoll(.01,()=>s.setupWave(n));
    return s;
}
for(let n=1;n<=48;n++) {
    const s=wave(n,2), plan=packPlan(n);
    if (WAVE_BEATS[n]) { s.wave=n; assert.equal(s.waveTheme,WAVE_BEATS[n].name); }
    const q=s.spawnQueue;
    assert.ok(!q[0].lane && !q[1].lane && q.every(p=>p.delay>0));
    if(!plan){
        if(n>=15 && n%5===0){
            const i=q.findIndex(p=>p.kind==='weasel_boss');
            assert.deepEqual(q.slice(i+1,i+7).map(p=>p.lane),['left','right','left','right','left','right']);
            assert.ok(q.slice(i+1,q.findIndex(p=>p.kind==='eagle_boss')).some(p=>p.kind==='eagle'));
            assert.deepEqual(reload(s).spawnQueue,JSON.parse(JSON.stringify(q)));
        } else assert.ok(!q.some(p=>p.lane || p.escort || p.signal));
        continue;
    }
    const bosses=q.filter(p=>p.kind==='weasel_boss' || p.kind==='eagle_boss').length;
    assert.equal(q.length,2+4+2*n+Math.floor(n*1.5)+bosses);
    assert.deepEqual(reload(s).spawnQueue,JSON.parse(JSON.stringify(q)));
    if(plan==='escort') {
        const [v,d]=q.filter(p=>p.escort);assert.ok(v.affix && !v.role && d.role==='siege' && !d.affix);
        assert.equal(q.filter(p=>p.affix).length,2);assert.equal(v.lane,d.lane);continue;
    }
    const i=q.findIndex(p=>p.signal===plan);assert.ok(i>2);
    if(plan==='flank') {
        assert.notEqual(q[2].lane,q[i].lane);assert.equal(q[i].lane,mainLane(n));
        assert.ok(q.slice(i,i+6).every(t=>t.lane===q[i].lane));
    } else {
        assert.notEqual(q[i].lane,q[i+1].lane);assert.ok(q[i].delay<.1);
    }
    s.spawnQueue=q.slice(i);s.spawnTimer=3.05;s.timeScale=10;s.update(.1);
    assert.ok(s.packWarning && s.spawnTimer>2.97);const copy=reload(s);copy.update(.1);
    assert.ok(Math.abs(copy.spawnTimer-(s.spawnTimer-.1))<1e-6);
    copy.spawnTimer=.01;copy.updateWave(.02);assert.equal(copy.enemies[0].pathSide,q[i].lane);
}
for(const mode of ['intact','dead','stunTimer','fractured','frozen','roar']) {
    const s=wave(13);
    while(!s.enemies.some(t=>t.role==='siege') && s.spawnQueue.length){s.spawnTimer=0;s.updateWave(.01);}
    const copy=reload(s), dig=copy.enemies.find(e=>e.role==='siege'),lead=copy.enemies.find(e=>e.escort&&e.affix);
    assert.ok(covered(copy,dig));const t=copy.towers.find(t=>t.id===dig.markedGuards[0]);
    if(mode==='roar') {copy.journey.energy=100;assert.ok(cast(copy,0));assert.ok(!dig.markedGuards && !dig.windup && !t.wear);continue;}
    if(mode!=='intact') lead[mode]=mode==='dead'?true:1;
    tunnel(copy,dig,WINDUP);assert.equal(t.wear,mode==='intact'?78:raidDamage(13));
}
{
    const s=wave(9);reload(s);
    const key='chicken_coop_v1_test',raw=JSON.parse(storage.get(key));
    raw.run.spawnQueue[0].lane='invalid';storage.set(key,JSON.stringify(raw));
    assert.equal(new FarmSave(new Sim(),'test').load(),false);
}
console.log('Opening, old saves, 48 queues, signals at 10x, resumed flank, escort and all counters passed.');
