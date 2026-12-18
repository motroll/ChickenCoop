// node tools/bench-watch.cjs [Creator TypeScript module path] [seeds per case] [--lamp] [--json]
// Compare a fixed build with and without timed interrupts and rally. Both start at full energy.
// No perks, equipped gear, repairs, fortifications or reinforcements.
const {assert,Sim,load}=require('./test-workshop.cjs');
const {formation,chooseTrial,TRIALS}=load('./NightWatch');
const {cast}=load('./Adventure');
const {lightLamp}=load('./Orchard');
const lamp=process.argv.includes('--lamp');
const coords=[[-284,-35],[73,-36],[-168,135],[-191,102],[-9,124],[65,124],[18,78],[141,47],[111,5],[-293,5],[-222,-51],[-256,-96],[-151,-96],[-70,-102],[10,-101],[81,-87],[-352,63],[-392,8],[180,4],[252,65],[-446,68]];
const types=['tesla','tesla','frost','fox','laser','frost','slingshot','fox','bull','bull','laser','laser','laser','popcorn','fox','laser','popcorn','bull','fox','tesla','laser'];
function run(wave,tier,i,level,n,active){
    let seed=1745+i*237;
    Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    const s=new Sim();s.journey.energy=100;s.wave=wave;s.farm.level=10;s.gold=500000;s.coopMaxHp=s.coopHp=870;s.waveTimer=16;s.timeScale=5;
    for(const [j,[x,y]] of coords.slice(0,n-3).entries())assert.ok(s.placeTower(x,y,types[j]));
    for(const t of s.towers)while(t.level<level)assert.ok(s.upgradeTower(t.id));
    s.watch.plan=formation(wave,s.towers);assert.ok(chooseTrial(s,wave,tier));s.startNextWave();
    let frames=0;
    while(s.wave===wave && s.coopHp>0 && frames++<6000) {
        if(lamp && active && s.book.lamp<0 && s.field.front && s.field.front.left<1)lightLamp(s);
        if(active && s.enemies.some(e=>e.windup))cast(s,0);
        if(active && s.enemies.some(e=>e.kind.endsWith('_boss') && e.prepared))s.rally();
        s.update(1/30);
    }
    assert.ok(frames<6000);return 870-s.coopHp;
}
const samples=Number(process.argv[3]||30), original=Math.random, rows=[];
assert.ok(Number.isSafeInteger(samples) && samples>0);
try {
    for(const [wave,level,n] of [[25,4,20],[30,5,24]]) for(const tier of [0,1,2]) for(const active of (lamp?[true]:[false,true])) {
        const losses=Array.from({length:samples},(_,i)=>run(wave,tier,i,level,n,active));
        rows.push({wave,level,n,trial:TRIALS[tier],active,lamp,samples,meanDamage:Math.round(losses.reduce((a,b)=>a+b,0)/samples),
            unhurt:losses.filter(d=>!d).length,defeated:losses.filter(d=>d===870).length});
    }
} finally {Math.random=original;}
if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
else console.table(rows);
