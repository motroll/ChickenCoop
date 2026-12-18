// node tools/bench-kings.cjs [Creator TypeScript module] [samples=6]
// A fresh fixed formation using the same seed for each pair. No purchases/repairs mid-wave.
const {Sim,load,assert}=require('./test-workshop.cjs');
const {cast}=load('./Adventure'),{lightLamp}=load('./Orchard');
const spots=[[-284,-35,'tesla'],[73,-36,'tesla'],[-168,135,'frost'],[-191,102,'fox'],[-9,124,'laser'],[65,124,'frost'],[18,78,'slingshot'],[141,47,'fox'],[111,5,'bull'],[-293,5,'bull'],[-222,-51,'laser'],[-256,-96,'laser'],[-151,-96,'laser'],[-70,-102,'popcorn'],[10,-101,'fox'],[81,-87,'laser'],[-352,63,'popcorn']];
const samples=Number(process.argv[3]||6),rows=[],random=Math.random,now=Date.now;
assert(Number.isSafeInteger(samples)&&samples>0);
function run(wave,role,n,level,i,respond,replaceBulls=false){
    let seed=1745+i*237;
    Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    const s=new Sim();s.wave=wave;s.farm.level=10;s.waveTimer=16;s.gold=500000;s.coopMaxHp=s.coopHp=870;s.journey.energy=100;
    for(const [x,y,k] of spots.slice(0,n-3))assert(s.placeTower(x,y,replaceBulls && k==='bull'?'popcorn':k));
    for(const t of s.towers)while(t.level<level)assert(s.upgradeTower(t.id));
    s.startNextWave();let warned=false,acted=false,wear=0,dazed=0;
    const hit=s.hitGuard.bind(s);s.hitGuard=(t,d)=>{wear+=d;hit(t,d);};
    for(let frame=0;frame<6000 && s.wave===wave && s.coopHp>0;frame++){
        const king=s.enemies.find(e=>!e.dead && e.role===role);
        if(king?.windup){
            warned=true;
            if(respond && !acted){
                if(role==='roar'){
                    const t=s.towers.find(t=>t.id===king.markedGuards[0]);
                    if(t)acted=s.moveGuard(t,254,191)||s.moveGuard(t,-446,68);
                }else acted=lightLamp(s);
            }
        }
        if(s.enemies.some(e=>!e.dead && e.windup && !['leader','roar','pack'].includes(e.role)) && !king?.windup)cast(s,0);
        s.update(1/30);dazed=Math.max(dazed,s.towers.filter(t=>t.dazed).length);
    }
    assert(s.wave===wave+1 || s.coopHp<=0);
    return {wave,n,level,replaceBulls,seed:1745+i*237,respond,warned,acted,damage:870-s.coopHp,wear,dazed,fallen:s.reports.current.fallen};
}
try{
    Date.now=()=>1800000000000;
    for(const args of [[8,'leader',9,2],[12,'roar',12,3],[19,'pack',17,4]])for(let i=0;i<samples;i++)for(const respond of [false,true]){
        rows.push(run(...args,i,respond));
        if(args[0]===19)rows.push(run(...args,i,respond,true));
    }
}finally{Math.random=random;Date.now=now;}
console.log(JSON.stringify(rows));
