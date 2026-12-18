// node tools/bench-awake.cjs [Creator TypeScript module] [sample count]
// Compare wave 30 from the same farm, with identical purchases and starting charge.
const {Sim,assert,load}=require('./test-workshop.cjs');
const {play}=require('./bench-campaign.cjs');
const {chooseTrial}=load('./NightWatch');
const {cast}=load('./Adventure');
const samples=Number(process.argv[3]||2);
const random=Math.random, now=Date.now;
let state,clock;
function trial(saved,auto,tier) {
    const s=new Sim();s.restore(JSON.parse(saved.run));state=saved.state;clock=saved.clock;
    for(const t of s.towers)t.manual=!auto;
    assert(chooseTrial(s,30,tier));s.startNextWave();
    let loss=0,casts=0,elapsed=0;const count=s.towers.length,add=s.addFloatText.bind(s);
    const names=Object.values(load('./Awakening').AWAKEN).map(d=>d.name);
    s.addFloatText=(name,...args)=>{if(names.includes(name))casts++;add(name,...args)};
    for(let i=0;i<9000 && s.wave===30 && s.coopHp>0;i++) {
        if (s.enemies.some(e=>e.windup))cast(s,0);
        if (s.threatened||s.enemies.some(e=>e.prepared && e.kind.endsWith('_boss')))s.rally();
        const before=s.coopHp;clock+=100;s.update(.1);loss+=Math.max(0,before-s.coopHp);elapsed++;
    }
    assert(s.wave===31 || s.coopHp===0);
    return {auto,tier,casts,loss,fallen:count-s.towers.length,seconds:elapsed/10,clear:s.wave===31};
}
try {
    Date.now=()=>clock;Math.random=()=>((state=(1664525*state+1013904223)>>>0)/4294967296);
    for(let i=0;i<samples;i++) {
        const seed=11802+i*1321;state=seed;clock=1800000000000;
        const s=new Sim();s.rookie.guided=true;let saved;
        const start=s.startNextWave.bind(s),update=s.update.bind(s);
        s.update=dt=>{clock+=dt*1000;update(dt)};
        s.startNextWave=()=>{if(s.wave===30)saved={run:JSON.stringify(s.snapshot()),state,clock};start()};
        play(s,'mixed',seed);assert(saved);
        for(const tier of [0,2])for(const auto of [false,true]) console.log(JSON.stringify({seed,...trial(saved,auto,tier)}));
    }
} finally {Math.random=random;Date.now=now;}
