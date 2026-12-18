// node tools/test-gear-flight.cjs [Creator TypeScript module]
const {Sim,assert,enemy,withRoll,reload}=require('./test-workshop.cjs');
const drops=s=>s.highlights.filter(h=>h.type==='loot');
function setup() {
    const s=new Sim();s.wave=19;s.waveState='fighting';s.farm.level=10;s.foundGear=true;
    for(const c of s.chickens) delete c.talent;
    return s;
}
function defeat(s,kind,roll,role,x=-222) {
    const e=enemy(s,kind,x);if(role)e.role=role;
    withRoll(roll,()=>{s.applyDamage(e,20000,true);s.applyDamage(e,20000,true);});
}
{
    const s=setup();s.timeScale=10;
    defeat(s,'lion',.001,'pack');
    const [royal,normal]=drops(s);
    assert.deepEqual([royal.id,normal.id],[96,24]);
    assert(Math.abs(royal.spotX-normal.spotX)>150);assert(normal.life>normal.duration);
    const bag=s.bag.slice();assert.equal(bag[96],1);assert.equal(bag[24],1);
    s.hitStopTimer=5;s.update(.1);assert(Math.abs(royal.duration-royal.life-.1)<1e-6);
    const saved=reload(s);assert.equal(drops(saved).length,0);assert.deepEqual(saved.bag,bag);
    for(let i=0;i<24;i++)s.update(.1);
    assert.equal(drops(s).length,0);assert.deepEqual(s.bag,bag);
    defeat(s,'lion',.023);assert.equal(drops(s)[0].id,23);s.init();assert(!drops(s).length);assert.equal(s.bag[23],1);
}
{
    const s=setup();s.journey.fangs=2;
    defeat(s,'weasel_boss',.99);assert.equal(s.bag[22],1);assert.equal(drops(s)[0].id,22);
    defeat(s,'lion',.01);defeat(s,'lion',.01);assert.equal(s.bag[23],2);
    assert.equal(drops(s).find(d=>d.id===23).copies,2);
    defeat(s,'lion',.18,null,-480);defeat(s,'lion',.001,'pack',240);
    assert.equal(drops(s).length,3);assert(drops(s).some(d=>d.id===96));assert(drops(s).some(d=>d.id===24));
    assert.equal(s.bag[22],2);assert.equal(s.bag[23],2);
}
{
    const s=setup();defeat(s,'lion',.99);assert.equal(s.bag[21],1);assert.equal(drops(s).length,0);
    defeat(s,'wolf',.99,'leader');assert(drops(s).some(d=>d.id===10));assert(drops(s).some(d=>d.id===69));
    assert.equal(s.bag[10],1);assert.equal(s.bag[69],1);
}
console.log('Gear flight: double drops, unscaled timing, trophy, priority, merging, reload, reset and single credit passed.');
