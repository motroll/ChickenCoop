// node tools/test-tactics.cjs [Creator TypeScript module]
const {Sim,enemy,assert,reload,load,storage,FarmSave}=require('./test-workshop.cjs');
const {guardHP,roadGap}=load('./Siege');
const {tickField,STRIKE_TIME}=load('./FieldTactics');
const {HEROES}=load('./FarmLife');
function setup() {
    const s=new Sim();s.farm.level=9;s.init();s.gold=8000;s.towers=[];s.wave=6;
    return s;
}
function guard(s,type,x=-300,y=0,level=1,alt=false) {
    assert.ok(s.placeTower(x,y,type));const t=s.towers.at(-1);
    while(t.level<level) assert.ok(s.upgradeTower(t.id,alt));
    return t;
}
assert.equal(roadGap([[{x:0,y:0},{x:150,y:0}]],{x:75,y:-40}),40);
{
    // Wave 18's storm is a real manual response: leaving the marked guards in place breaches the coop,
    // while moving the formation avoids the coop shock and keeps the pressure on the towers only.
    const make=(moved)=>{
        const s=setup();
        const a=guard(s,'laser',-284,-35),b=guard(s,'frost',-210,-95);
        s.wave=18;s.waveState='fighting';s.book.lamp=-1;
        s.field.front={key:'cloudy',x:a.x,y:a.y,left:STRIKE_TIME,moved};
        const hp=s.coopHp;tickField(s,STRIKE_TIME+.01);
        return {s,hp,a,b};
    };
    const passive=make(false),responded=make(true);
    assert.ok(passive.s.coopHp<passive.hp,'unanswered wave 18 storm must breach the coop');
    assert.equal(responded.s.coopHp,responded.hp,'moving before wave 18 impact must prevent the coop breach');
    assert.ok(passive.s.towers.length<2,'unanswered wave 18 storm must tear down one exposed guard');
    assert.equal(responded.s.towers.length,2,'responding wave 18 storm must preserve the formation');
}
{
    // Five guards inside the wave 23 storm circle create a real late-midgame formation check.
    const make=(moved)=>{
        const s=setup();
        for (const [x,y,type] of [[-284,-35,'laser'],[-230,-65,'popcorn'],[-190,-65,'frost'],[-150,-65,'tesla'],[-190,-105,'bull']])
            guard(s,type,x,y);
        s.wave=23;s.waveState='fighting';s.book.lamp=-1;s.book.shield=false;s.book.answered=true;
        s.field.front={key:'cloudy',x:-190,y:-65,left:STRIKE_TIME,moved};
        const hp=s.coopHp;tickField(s,STRIKE_TIME+.01);
        return {s,hp};
    };
    const passive=make(false),responded=make(true);
    assert.ok(passive.s.field.dense,'unmoved five-tower cluster must trigger dense storm');
    assert.ok(passive.s.coopHp<passive.hp,'unmoved wave 23 cluster must breach the coop');
    assert.ok(!responded.s.field.dense,'moving out of the circle must avoid dense storm');
    assert.equal(responded.s.coopHp,responded.hp,'moving out of the circle must prevent the wave 23 coop breach');
}

{
    // Laser doctrine: prioritize ground targets, then let the branch decide whether to open or finish.
    const make=(alt)=>{
        const s=setup(),t=guard(s,'laser',-300,0,3,alt);
        const first=enemy(s,'weasel',-220),second=enemy(s,'weasel',-220),air=enemy(s,'eagle',-220);
        first.y=-40; second.y=40; air.y=80;
        first.hp=alt?10000:2500; second.hp=alt?7000:10000;
        s.waveState='fighting';s.updateTowers(.01);
        return {s,t,first,second,air};
    };
    const standard=make(false),alternate=make(true);
    assert.equal(standard.t.targetEnemyId,standard.first.id,'evolution laser must finish the weaker ground target before air');
    assert.equal(alternate.t.targetEnemyId,alternate.first.id,'alternate laser must open on the healthier ground target');
    assert.notEqual(standard.t.targetEnemyId,standard.air.id,'laser ground priority must suppress air waste');
    assert.notEqual(alternate.t.targetEnemyId,alternate.air.id,'alternate laser ground priority must suppress air waste');
}
for(const [gap,alt,dazed,loss] of [[90,false,0,18],[130,false,0,44],[130,true,0,7],[130,true,1,44],[166,true,0,44]]) {
    const s=setup(),r=guard(s,'laser'),b=guard(s,'bull',r.x,gap,3,alt);b.dazed=dazed;
    s.waveState='fighting';const e=enemy(s,'tiger',r.x);s.updateEnemies(.01);
    assert.equal(e.claw.id,r.id);const copy=reload(s);copy.updateEnemies(.31);
    const [rabbit,bull]=copy.towers;assert.equal(rabbit.wear,loss);assert.equal(bull.wear||0,44-loss);
    assert.equal(!!rabbit.dazed,loss===44);assert.ok(!copy.specialize(bull,!alt));
}
{
    const s=setup(),r=guard(s,'laser'),b=guard(s,'bull',-300,100);b.wear=guardHP(b)-3;
    enemy(s,'lion',r.x);s.updateEnemies(.02);s.updateEnemies(.31);
    assert.ok(!s.towers.includes(b));assert.equal(r.wear,51);
}
for (const type of HEROES) {
    const s=setup(),t=guard(s,type,-300,0,5,true),cost=s.gold;
    const stats=()=>[t.damage,t.range,t.fireRate];const original=stats();
    assert.ok(s.specialize(t,false));const standard=stats();assert.ok(s.specialize(t,true));
    assert.deepEqual(stats(),original);assert.equal(cost,s.gold);
    const copy=reload(s);assert.ok(copy.towers[0].alternate);assert.equal(copy.towers[0].range,t.range);
    const a=enemy(s,type==='slingshot'?'eagle':'weasel',-240),b=enemy(s,a.kind,-218);
    if (type==='fox') b.hp=1500;
    s.updateTowers(.02);s.updateBullets(.2);
    if(type==='fox'){assert.equal(a.hp,10000);assert.ok(b.hp<1500-t.damage);}
    if(type==='slingshot'){assert.ok(!a.slowTimer && t.damage>standard[0] && t.range>standard[1]);}
    if(type==='laser'){assert.ok(t.range>standard[1]);assert.equal(a.hp,10000-Math.round(s.damageFor(t)*1.60));}
    if(type==='popcorn'){assert.ok(t.fireRate<standard[2]);assert.ok(a.hp<10000);assert.equal(b.hp,10000);}
    if(type==='frost'){assert.ok(a.frozen && b.frozen);}
    if(type==='trap'){assert.ok(a.stunTimer && a.fractured);assert.equal(b.stunTimer,0);}
    if(type==='tesla'){assert.ok(a.stunTimer);assert.ok(b.hp<10000);}
    if(type==='bull'){assert.equal(a.fractured,3);assert.ok(a.stunTimer>0 && a.stunTimer<.35);}
}
for (const trait of [0,1,2]) {
    const s=setup(),c=s.chickens[0];s.selectBreeder(c);c.love=s.farm.bestLove=50;c.trait=trait;
    s.waveState='fighting';s.wave=5;c.history.waves=4;s.damageCoop(50);assert.ok(!s.book.answered);
    s.updateWave(.05);assert.equal(c.history.waves,5);assert.equal(c.history.bosses,1);
    s.waveState='fighting';s.journey.energy=1;const gold=s.gold,hp=s.coopHp;s.damageCoop(50);
    assert.equal(c.history.saves,1);assert.equal(s.motions.get(c.id).key,'bond');
    assert.equal(s.journey.energy,trait===0?9:1);assert.equal(s.gold-gold,trait===2?10:0);assert.equal(hp-s.coopHp,trait===1?26:50);
    const copy=reload(s);copy.damageCoop(50);assert.equal(copy.chickens[0].history.saves,1);
    copy.updateWave(.05);assert.equal(copy.book.answered,false);copy.init();assert.equal(copy.chickens[0].history.saves,1);
}
{
    const s=setup(),c=s.chickens[0];s.eggs=[];s.autoHatch=s.autoSell=false;
    s.layEgg(c.x,c.y,c.breed,c.talent,c);assert.equal(c.history.eggs,1);s.hatchAllEggs();
    const copy=reload(s);copy.updateEggs(200);assert.equal(copy.chickens.at(-1).history.parent,c.callSign);
    assert.equal(copy.chickens[0].history.chicks,1);assert.ok(reload(copy));
}
{
    const s=setup(),r=guard(s,'laser');r.wear=119;const run=s.snapshot();delete run.book.answered;
    for (const c of run.chickens) delete c.history;
    storage.set('chicken_coop_v1_legacy_roles',JSON.stringify({version:1,run}));const copy=new Sim();
    assert.ok(new FarmSave(copy,'legacy_roles').load());assert.equal(copy.towers[0].wear,79);assert.equal(copy.chickens[0].history.waves,0);
    copy.towers[0].alternate=true;assert.ok(new FarmSave(copy,'bad_branch').flush());assert.ok(!new FarmSave(new Sim(),'bad_branch').load());
}
console.log('Tactics: cover, overflow, both paths x8, breeder skills x3, lineage and legacy saves passed.');
