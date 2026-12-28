// node tools/bench-campaign.cjs [Creator TypeScript path] [seeds] [strategy] [runs per farm] [--lamp]
// Play from a new save. Purchases only during preparation, no cards, retries or paid trial.
const {Sim,assert,load}=require('./test-workshop.cjs');
const {cast,resolveEvent}=load('./Adventure');
const {CONFIG}=load('./Config');
const {lightLamp}=load('./Orchard');
const {GEAR}=load('./Workshop');
const slots=[[157,90,'popcorn'],[-185,132,'slingshot'],[-284,-35,'tesla'],[73,-66,'tesla'],
    [-9,124,'laser'],[-191,65,'laser'],[18,78,'frost'],[-210,-95,'frost'],[111,5,'bull'],[-310,28,'bull'],
    [-75,-77,'laser'],[100,138,'fox'],[-342,-65,'fox'],[-405,86,'popcorn'],[244,100,'tesla'],[-143,-108,'fox'],
    [12,-122,'laser'],[-400,-55,'bull'],[232,-53,'frost'],[-89,184,'laser'],[78,62,'laser']];
const modes=['combat','farm','mixed','laser'];
function prepare(s,mode,ledger){
    const wave=s.wave, farm=mode==='farm',mixed=mode==='mixed';
    const spend=(kind,fn)=>{const gold=s.gold;fn();ledger[kind]+=gold-s.gold;};
    s.startRaisingAllChicks();
    if(farm||mixed){
        spend('farm',()=>{
            if(wave>=(farm?4:8) && s.gold>=100 && s.incubatorLevel<(farm?4:2))s.upgradeIncubator();
            if(wave>=5 && s.freeBeds<=1 && s.nestCapacity<(farm?36:12) && s.gold>=135)s.expandNest();
        });
        if(s.nestFull && s.nestCapacity>=(farm?36:12))s.sellOneAdult();
        if(s.freeBeds>1)s.hatchAllEggs();
    }
    if(wave>=2 && !farm){
        const main=s.towers.filter(t=>['laser','tesla','popcorn'].includes(t.type)).sort((a,b)=>b.level-a.level);
        if(main.length)ledger.fed+=s.feedEggs(main.find(t=>(t.fed||0)<5));
    }
    const before=s.gold;s.sellAllEggs();ledger.eggs+=s.gold-before;
    spend('repairs',()=>{
        if(wave>=5)s.repairFormation();
        if(wave>=2 && s.coopMaxHp-s.coopHp>=120)s.repairCoop(Math.min(3,s.repairLimit));
        if(wave>=5 && s.gold>=125 && wave%5===0)s.fortify();
    });
    spend('guards',()=>{
        // Same opening pair for all runs. The specialist buys only rabbits from wave 3.
        const plan=slots.slice(0,Math.min(slots.length,wave<3?wave:wave+1));
        for(const [x,y,base] of plan){
            // Laser doctrine: laser supplies the ground-breaking core, while the fixed slingshot/tesla slots keep the air-cover decision explicit.
            const type=mode==='laser' && !['slingshot','tesla'].includes(base) && x!==157?'laser':base;
            if(s.farm.level<(CONFIG.TOWERS[type].unlock||1) || s.placementError(x,y))continue;
            if(!s.placeTower(x,y,type))break;
        }
        const guards=s.towers.slice().sort((a,b)=>a.level-b.level || b.damage/b.fireRate-a.damage/a.fireRate);
        for(let i=1;i<s.guardCap;i++)for(const t of guards)if(t.level===i)s.upgradeTower(t.id);
        if(s.farm.level>=2)for(const t of guards)for(const gear of GEAR){
            if(s.bag[gear.id] && !t.gear?.[gear.slot])s.equip(t,gear.id);
        }
    });
    assert.ok(s.gold>=0);s.startNextWave();
}
function play(s,mode,seed,lamp=false){
    const ledger={guards:0,farm:0,repairs:0,eggs:0,fed:0,upkeep:0};
    const initial=s.farm.level,hatched=s.farm.hatched,checkpoints=[],loss=[];let prepared=0,damage=0;
    for(let tick=0;tick<45000 && s.wave<=30 && s.coopHp>0;tick++){
        if(s.chestReady)assert.ok(s.openChests());
        if(s.journey.event>=0)assert.equal(resolveEvent(s,false),'');
        if(s.choices.length){
            const order=mode==='farm'?['flock','harvest','warmth']:['power','range','bounty','storm'];
            assert.ok(s.choose(order.find(k=>s.choices.includes(k))||s.choices[0]));
        }
        if(s.wave!==prepared){
            assert.ok(s.arranging);prepared=s.wave;prepare(s,mode,ledger);
            if(prepared%5===0)checkpoints.push([prepared,s.farm.level,s.towers.length,s.gold,s.coopHp]);
        }
        if(lamp && s.field.front && s.field.front.left<=1 && s.book.lamp<0)assert.ok(lightLamp(s));
        if(s.wave>=4 && s.enemies.some(e=>e.windup))cast(s,0);
        if(s.threatened || s.enemies.some(e=>e.prepared && e.kind.endsWith('_boss')))s.rally();
        const hp=s.coopHp, waveBefore=s.wave, upkeep=s.flockUpkeep; s.update(.1);
        if(s.wave!==waveBefore) ledger.upkeep+=upkeep;
        const change=Math.max(0,hp-s.coopHp);damage+=change;
        if(change)loss[prepared]=(loss[prepared]||0)+change;
    }
    assert.ok(s.coopHp<=0 || (s.wave===31 && s.journey.settlement),`stalled ${mode} seed ${seed} wave ${s.wave}`);
    return {mode,seed,initial,hatches:s.farm.hatched-hatched,held:s.wave-1,hp:s.coopHp,damage,level:s.farm.level,towers:s.towers.length,towerLevels:s.towers.reduce((n,t)=>n+t.level,0),maxTowerLevel:s.towers.length?Math.max(...s.towers.map(t=>t.level)):0,gold:s.gold,...ledger,checkpoints,loss};
}
// Also allow bench-defense to audit this exact purchasing policy against passive placements.
module.exports={play,prepare};
if (require.main===module) {
    const lamp=process.argv.includes('--lamp'), args=process.argv.filter(a=>a!=='--lamp');
    const samples=Number(args[3]||4),mode=args[4],runs=Number(args[5]||1);
    assert.ok([samples,runs].every(x=>Number.isSafeInteger(x)&&x>0) && (!mode || modes.includes(mode)));
    const random=Math.random;
    try {
        for(const strategy of mode?[mode]:modes){
            const rows=Array.from({length:runs},()=>[]);
            for(let i=0;i<samples;i++){
                const start=11802+i*1321;let seed=start;
                Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
                const s=new Sim();s.rookie.guided=true;
                for(const row of rows){
                    if(row!==rows[0])s.init();
                    row.push(play(s,strategy,start,lamp));
                }
            }
            rows.forEach((row,i)=>{
                const avg=k=>Math.round(row.reduce((n,r)=>n+r[k],0)/samples*10)/10;
                console.log(JSON.stringify({strategy,lamp,run:i+1,samples,perfect:row.filter(r=>r.held===30 && !r.damage).length,cleared:row.filter(r=>r.held===30).length,
                    held:row.map(r=>r.held),means:Object.fromEntries(['initial','held','hp','damage','level','towers','gold','guards','farm','repairs','eggs','fed','upkeep','hatches'].map(k=>[k,avg(k)])),towerLevels:row.map(r=>r.towerLevels),maxTowerLevel:row.map(r=>r.maxTowerLevel),damagingWaves:Array.from({length:30},(_,j)=>[j+1,row.filter(r=>r.loss[j+1]).length]).filter(v=>v[1]),firstCheckpoints:row[0].checkpoints}));
            });
        }
    } finally {Math.random=random;}
}
