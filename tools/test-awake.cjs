// node tools/test-awake.cjs [Creator TypeScript module]
const {Sim,assert,load,enemy,reload,FarmSave,storage}=require('./test-workshop.cjs');
const {AWAKEN,castAwake,tickAwake,warded}=load('./Awakening');
const {CONFIG}=load('./Config');
function stage(type){
    const s=new Sim();s.wave=20;s.farm.level=10;s.waveState='fighting';s.journey.due=100;
    const t=s.towers[0];s.towers=[t];Object.assign(t,CONFIG.TOWERS[type],{type,level:5,manual:true,charge:100,x:-200,y:0});s.tune(t);
    return s;
}
for(const type of Object.keys(AWAKEN)){
    const s=stage(type),t=s.towers[0];assert(castAwake(s,t));assert.equal(t.charge,100);
    const kind=type==='slingshot'?'eagle':'weasel';
    const victim=enemy(s,kind,-210),near=enemy(s,kind,-230),far=enemy(s,kind,500);
    t.dazed=1;assert(castAwake(s,t));delete t.dazed;
    tickAwake(s,.1);assert(!t.volley);assert.equal(castAwake(s,t),'');assert.equal(t.charge,0);
    assert(victim.hp<10000);assert.equal(far.hp,10000);assert(castAwake(s,t));
    if(type==='trap')assert(near.stunTimer>3);
    if(type==='bull')assert(near.fractured && Math.hypot(near.knockbackVx,near.knockbackVy)>100);
    if(type==='frost')assert(near.frozen>1);
    if(type==='slingshot')assert(near.hp<10000);
    const c=reload(s);assert(!c.spells.length);assert(c.towers[0].manual);
    for(const k of [s,c]){
        if(type==='laser')k.enemies[0].dead=true;
        for(let i=0;i<180;i++)tickAwake(k,1/60);
        assert.equal(k.towers[0].volley.fired,AWAKEN[type].hits);assert(k.enemies[1].hp<10000);
        tickAwake(k,.3);assert(!k.towers[0].volley);
    }
    assert.deepEqual(c.enemies.map(v=>v.hp),s.enemies.map(v=>v.hp));
}
{
    const s=stage('laser'),t=s.towers[0];t.charge=0;t.manual=false;
    const e=enemy(s,'weasel',-230);t.cooldownTimer=0;s.updateTowers(.01);assert(t.charge>0);
    t.charge=100;tickAwake(s,.01);assert(!t.volley);
    e.affix='iron';tickAwake(s,.01);assert(t.volley);assert(warded(s,e));
    const c=reload(s);assert(warded(c,c.enemies[0]));c.book.lamp=1;assert(!warded(c,c.enemies[0]));
    const raw=s.snapshot();raw.towers[0].volley.fired=99;
    storage.set('chicken_coop_v1_badspell',JSON.stringify({version:1,run:raw}));assert(!new FarmSave(new Sim(),'badspell').load());
}
for(const resist of [false,true]) {
    const s=stage('trap'),e=enemy(s,'wolf',-222);e.affix='rush';e.resolve={id:e.id,left:4};
    if(!resist)s.book.lamp=1;
    const t=s.towers[0],normal=s.damageFor(t)*AWAKEN.trap.scale;
    assert.equal(castAwake(s,t),'');assert.equal(!!e.stunTimer,!resist);
    assert.equal(10000-e.hp,Math.round(normal*(resist?.45:1)));
}
console.log('Awakening: all eight skills, control resistance, smart auto, manual hold, range, save/resume and invalid state passed.');
