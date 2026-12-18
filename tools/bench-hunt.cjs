// node tools/bench-hunt.cjs [Creator TypeScript module] [sample count=6]
// Branch one normal campaign save at the 30th wave, then again at the settlement.
const {Sim,load,assert}=require('./test-workshop.cjs');
const {play}=require('./bench-campaign.cjs');
const {cast,resolveEvent}=load('./Adventure');
const {chooseTrial}=load('./NightWatch');
const {lightLamp}=load('./Orchard');
const samples=Number(process.argv[3]||6),rows=[];
assert(Number.isSafeInteger(samples)&&samples>0);
const random=Math.random,now=Date.now;
let state,clock;
function snapshot(s){return {run:JSON.stringify(s.snapshot()),state,clock};}
function branch(saved,mode,tier,hunt,respond){
    const s=new Sim();s.restore(JSON.parse(saved.run));state=saved.state;clock=saved.clock;
    const end=s.wave===30?30:35;
    if(end===35)assert(s.continueJourney(hunt));
    const previousLoss=s.reports.current.loss.reduce((a,b)=>a+b,0);
    let wave=0,damage=0,lost=0;
    for(let i=0;i<10000 && s.wave<=end && s.coopHp>0;i++){
        if(s.chestReady)assert(s.openChests());
        if(s.journey.event>=0)assert.equal(resolveEvent(s,false),'');
        if(s.choices.length)assert(s.choose(['power','range','bounty','storm'].find(k=>s.choices.includes(k))||s.choices[0]));
        if(wave!==s.wave){
            wave=s.wave;assert(s.arranging);
            s.repairFormation();
            if(s.coopMaxHp-s.coopHp>=120)s.repairCoop(Math.min(3,s.repairLimit));
            if(wave%5===0)assert(chooseTrial(s,wave,tier));
            s.startNextWave();
        }
        if(respond && s.book.lamp<0 && s.field.front && s.field.front.left<1)lightLamp(s);
        if(s.enemies.some(e=>e.windup))cast(s,0);
        if(s.threatened || s.enemies.some(e=>e.prepared && e.kind.endsWith('_boss')))s.rally();
        const before=s.towers.length;clock+=100;s.update(.1);lost+=Math.max(0,before-s.towers.length);
    }
    assert(s.wave===end+1 || s.coopHp<=0);
    const clear=!!s.journey.settlement;
    damage=(clear?s.reports.previous:s.reports.current).loss.reduce((a,b)=>a+b,0)-previousLoss;
    return {mode,clear,damage,lost,bonus:s.watch.hunt.last};
}
try {
    Date.now=()=>clock;Math.random=()=>((state=(1664525*state+1013904223)>>>0)/4294967296);
    for(let i=0;i<samples;i++){
        const seed=11802+i*1321;state=seed;clock=1800000000000;
        const s=new Sim();s.rookie.guided=true;let thirty;
        const update=s.update.bind(s);
        s.update=dt=>{clock+=dt*1000;update(dt);if(s.wave===30&&!thirty)thirty=snapshot(s);};
        play(s,'mixed',seed);assert(thirty && s.journey.settlement,`Reference campaign did not clear: ${seed}`);
        const endless=snapshot(s);
        const cases=[['normal',0,false,true],['elite',1,false,true],['last-stand',2,false,true],['no-lamp',2,false,false],
            ['endless',0,false,true],['hunt',0,true,false],['hunt-lamp',0,true,true]];
        for(const c of cases)rows.push({seed,...branch(cases.indexOf(c)<4?thirty:endless,...c)});
    }
} finally {Math.random=random;Date.now=now;}
console.log(JSON.stringify(rows));
