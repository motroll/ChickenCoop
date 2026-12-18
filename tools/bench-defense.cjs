// node tools/bench-defense.cjs [Creator TypeScript module] [seed count=6] [first seed=11802] [--lamp]
// Read live TS through the test harness, not temp/smoke/out. No input or writes to the user's save.
const {Sim, load, assert}=require('./test-workshop.cjs');
const {play:campaign}=require('./bench-campaign.cjs');
const {CONFIG}=load('./Config');
const {lightLamp}=load('./Orchard');
const {resolveEvent, STORY_WAVES}=load('./Adventure');
const samples=Number(process.argv[3]||6), first=Number(process.argv[4]||11802);
assert(Number.isSafeInteger(samples) && samples>0 && Number.isSafeInteger(first));
const grid=[], lanes=[];
for(let x=-540;x<=320;x+=62) for(let y=-150;y<=200;y+=62) grid.push([x,y]);
for(const p of CONFIG.PATH_LEFT) lanes.push([p.x-55,p.y+55],[p.x+45,p.y-60]);
for(const p of CONFIG.PATH_RIGHT) lanes.push([p.x+55,p.y+55],[p.x-45,p.y-60]);
for(const p of CONFIG.PATH_LEFT) lanes.push([p.x,p.y+100],[p.x+90,p.y+20]);
const gridOrder=['fox','laser','tesla','frost','bull','popcorn','trap','slingshot'];
const laneOrder=['tesla','frost','popcorn','laser','trap','bull','fox','slingshot'];
// First two rows reproduce the placement rules of curve2/3. Last two fix composition and
// start at the first level allowing rank 5. The lane layout fills any missing seats from grid.
const plans=[['curve2',grid,gridOrder,1],['curve3',lanes,laneOrder,1],
    ['grid-max',grid,laneOrder,8],['lanes-max',lanes.concat(grid),laneOrder,8],['mixed',null,null,1]];
// Paired comparison: same formation and purchases, light only in the last second of a warning.
if(process.argv.includes('--lamp'))plans.push(['lanes-lamp',lanes.concat(grid),laneOrder,8]);
function play([mode,spots,order,level],seed){
    const random=Math.random, now=Date.now;
    let clock=1800000000000, state=seed;
    Math.random=()=>((state=(1664525*state+1013904223)>>>0)/4294967296);
    Date.now=()=>clock;
    try {
        const s=new Sim();
        if(level!==1){s.farm.level=level;s.init();}
        const initialHP=s.coopHp;
        assert.equal(s.farm.generation,0);
        // Count every reduction, including lethal damage immediately followed by recovery.
        let hp=s.coopHp, damage=0, firstHit=0, prepared=0, start, fallen=0;
        Object.defineProperty(s,'coopHp',{configurable:true,enumerable:true,get(){return hp},set(value){
            if(value<hp && hp>0){damage+=hp-Math.max(0,value);firstHit ||= s.wave;}
            hp=value;
        }});
        if(mode==='mixed'){
            // Same deck, inputs and economy as bench-campaign, with an independent HP counter.
            s.rookie.guided=true;
            const update=s.update.bind(s);
            s.update=(dt,...args)=>{clock+=dt*1000;return update(dt,...args);};
            const r=campaign(s,'mixed',seed);
            return {seed,held:r.held,clear:!!s.journey.settlement,firstHit,damage,frameLoss:r.damage,
                hp:s.coopHp,max:s.coopMaxHp,towers:s.towers.length,checkpoints:r.checkpoints};
        }
        for(let tick=0;tick<45000 && s.wave<=STORY_WAVES && s.waveState!=='over';tick++){
            s.gold=Math.max(99999,s.gold);
            if(s.chestReady)assert.ok(s.openChests());
            if(s.choices.length)assert.ok(s.choose(s.choices[0]));
            if(s.journey.event>=0)assert.equal(resolveEvent(s,false),'');
            if(s.arranging && prepared!==s.wave){
                prepared=s.wave;
                for(const [x,y] of spots){
                    if(s.towers.length>=CONFIG.GUARD_LIMIT)break;
                    if(s.placementError(x,y))continue;
                    for(let k=0;k<order.length;k++){
                        const type=order[(s.towers.length+k)%order.length];
                        if(s.farm.level>=(CONFIG.TOWERS[type].unlock||1) && s.placeTower(x,y,type))break;
                    }
                }
                for(const t of s.towers)while(s.upgradeTower(t.id)){}
                if(!start){
                    start={count:s.towers.length,ranks:[...new Set(s.towers.map(t=>t.level))],hp:initialHP};
                    if(level===8){assert.equal(start.count,24);assert.deepEqual(start.ranks,[5]);}
                }
                s.startNextWave();
            }
            if(mode==='lanes-lamp' && s.field.front && s.field.front.left<=1 && s.book.lamp<0) assert.ok(lightLamp(s));
            const count=s.towers.length;
            clock+=100;s.update(.1);fallen+=Math.max(0,count-s.towers.length);
        }
        const clear=s.wave===STORY_WAVES+1 && !!s.journey.settlement;
        assert(clear || s.waveState==='over',`stalled ${mode} ${seed} wave ${s.wave}`);
        return {seed,start,held:s.wave-1,clear,firstHit,damage,fallen,hp:s.coopHp,max:s.coopMaxHp};
    } finally {Math.random=random;Date.now=now;}
}
for(const plan of plans){
    const runs=Array.from({length:samples},(_,i)=>play(plan,first+i*1321));
    console.log(JSON.stringify({mode:plan[0],samples,clear:runs.filter(r=>r.clear).length,
        perfect:runs.filter(r=>r.clear && r.damage===0).length,runs}));
}
