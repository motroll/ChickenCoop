// node tools/test-motion.cjs [path to Creator TypeScript]
const {assert,Sim,reload,enemy,load}=require('./test-workshop.cjs');
load('cc').Color=class {};
const {moveGuard,moveIntruder}=load('./ActorMotion');
const {CONFIG}=load('./Config');
const {Sfx}=load('./Sfx');
const {xpFor}=load('./Growth');
const stage=()=>{const s=new Sim();s.waveTimer=999;s.timeScale=10;return s;};
{
    const s=stage(), tones=[], prev=Sfx.playTone;
    Sfx.playTone=hz=>tones.push(hz);
    try {
        s.gold=89;assert.ok(!s.expandNest());assert.equal(s.construction,null);
        s.gold=90;assert.ok(s.expandNest());assert.equal(s.gold,0);assert.equal(s.freeBeds,8);
        for(let i=0;i<5;i++)s.update(.1);
        const restored=reload(s);assert.equal(restored.nestCapacity,12);assert.equal(restored.construction,null);
        assert.equal(restored.gold,0);
        for(let i=0;i<15;i++)s.update(.1);
        assert.equal(s.construction,null);assert.equal(tones.filter(hz=>hz===210).length,2);
        assert.equal(tones.filter(hz=>hz===784).length,1);
    } finally {Sfx.playTone=prev;}
    s.gold=10000;
    for(const def of CONFIG.NESTS.slice(2)) {
        const old=s.nestCapacity,gold=s.gold;assert.ok(s.expandNest());
        assert.equal(s.construction.from,old);assert.equal(s.construction.to,def.capacity);assert.equal(s.gold,gold-def.price);
    }
    assert.ok(!s.expandNest());s.init();assert.equal(s.nestCapacity,60);assert.equal(s.construction,null);
    s.gainXP(xpFor(1));assert.equal(s.construction,null);
    s.gainXP(xpFor(2));assert.equal(s.construction.tier,1);assert.equal(s.construction.from,s.construction.to);
}
const node={setPosition(x,y){this.x=x;this.y=y;},setScale(x,y){this.sx=x;this.sy=y;}},
    ink={moveTo(){},lineTo(){},stroke(){},close(){},fill(){},ellipse(){}};
{
    const s=stage();const t=s.towers[0];const e=enemy(s,'wolf',-300);
    const poses=new Set();
    for (const type of Object.keys(CONFIG.TOWERS)) {
        const a={...t,type,targetEnemyId:e.id,angle:0};s.fireTower(a,e);
        const before=JSON.stringify(a);moveGuard(node,ink,a,0,78,1);
        assert.equal(JSON.stringify(a),before);assert.ok(Number.isFinite(node.angle));
        poses.add([node.angle,node.sx,node.sy,node.x,node.y].join(','));
    }
    assert.equal(poses.size,8);
    s.fireTower(t,e);s.applyDamage(e,1);s.hitStopTimer=1;
    s.update(.1);assert.ok(t.recoilTimer>0 && e.hitFlashTimer>0);
    const hp=e.hp, pose=e.hitFlashTimer;s.applyDamage(e,1);assert.equal(e.hp,hp-1);assert.equal(e.hitFlashTimer,pose);
    const before=JSON.stringify(e);moveIntruder(node,ink,e,70,0,Infinity,false);assert.equal(JSON.stringify(e),before);
    s.update(.1);s.update(.1);assert.equal(t.recoilTimer,0);assert.equal(e.hitFlashTimer,0);
    const hen=s.chickens.find(c=>c.type==='adult'), chick=s.chickens.find(c=>c.type==='chick');
    s.book.shield=true;s.intents.set(hen.id,'guard');chick.x=hen.x;chick.y=hen.y;
    const full=s.coopHp;s.damageCoop(10);assert.equal(s.coopHp,full);assert.equal(s.coopStruck,-Infinity);
    s.damageCoop(10);assert.equal(s.coopHp,full-10);assert.equal(s.coopStruck,s.sceneTime);
    s.init();assert.equal(s.coopStruck,-Infinity);
}
console.log('Motion: 8 poses, unscaled hit recovery, shield, sounds, expansion cap, rebuild, level changes and reload passed.');
