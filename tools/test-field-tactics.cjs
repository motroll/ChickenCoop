// node tools/test-field-tactics.cjs [Creator TypeScript module]
const {Sim,load,assert,FarmSave,storage,reload,enemy}=require('./test-workshop.cjs');
const {fieldOrders,scoutField,rescueChick,callFront,tickField,FRONT}=load('./FieldTactics');
const {bossAction,cast}=load('./Adventure');
const {lightLamp}=load('./Orchard');
const {startRaid,tunnel}=load('./Siege');
const {WEATHER}=load('./Weather');
{
    const s=new Sim();s.timeScale=10;s.waveTimer=.01;s.update(.1);s.update(.1);
    assert.ok(s.field.rescue>7.8);const c=reload(s),g=c.gold;
    assert.equal(s.field.rescue,c.field.rescue);assert.ok(rescueChick(c));assert.equal(c.gold,g+10);
    assert.ok(!rescueChick(reload(c)));tickField(s,9);assert.ok(!rescueChick(s));assert.equal(s.gold,g);
    c.init();assert.deepEqual(c.field,fieldOrders());
}
{
    const s=new Sim();s.wave=2;s.waveState='fighting';const g=s.gold;
    for(let i=0;i<6;i++)s.applyDamage(enemy(s),20000);
    assert.equal(s.gold-g,6*3+8);const c=reload(s);const after=c.gold;
    for(let i=0;i<3;i++)c.applyDamage(enemy(c),20000);
    assert.equal(c.gold-after,9);
    for(const hit of [true,false]){
        const n=new Sim();n.wave=3;n.waveState='fighting';const e=enemy(n);e.affix='iron';
        if(hit)n.damageCoop(30,e);const before=n.gold;
        n.applyDamage(e,30000);assert.equal(n.gold-before,hit?3:15);
    }
}
function group(wave) {
    const s=new Sim();s.wave=wave;s.farm.level=8;s.gold=6000;s.towers=[];
    for(const [x,y] of [[-190,-65],[-230,-65],[-150,-65],[-190,-105],[20,-65],[60,-65],[100,-65]])assert.ok(s.placeTower(x,y,'popcorn'));
    return s;
}
{
    const s=group(8);s.field=scoutField(s);assert.equal(s.field.plan,'cluster');
    const c=reload(s);assert.deepEqual(c.field,s.field);const t=c.towers[0];assert.ok(c.moveGuard(t,-500,76));
    const e=enemy(c);e.role='siege';startRaid(c,e,2.4);assert.equal(e.targetX,s.field.x);tunnel(c,e,2.4);
    assert.ok(!t.wear && c.towers[1].wear);
    const n=group(12);n.towers.forEach((t,i)=>Object.assign(t,{x:i<4?-410+i*40:210+(i-4)*40,y:0}));
    assert.ok(n.placeTower(100,199,'slingshot'));n.field=scoutField(n);assert.equal(n.field.plan,'rear');
    assert.ok(n.moveGuard(n.towers.at(-1),254,191));const dig=enemy(n);dig.role='siege';startRaid(n,dig,2.4);assert.ok(!dig.windup);
    const l=group(13);l.towers.forEach((t,i)=>{t.x=-450+45*i;t.y=50;});l.field=scoutField(l);
    assert.equal(l.field.plan,'right');l.journey.scout='heart';l.setupWave(13);
    assert.ok(l.spawnQueue.filter(p=>p.lane==='right'&&!p.role&&!p.affix&&!p.maneuver&&!p.escort).length>=5);
    l.waveState='spawning';assert.deepEqual(reload(l).spawnQueue,JSON.parse(JSON.stringify(l.spawnQueue)));
}
for(const wave of [13,18]) {
    const s=group(wave);assert.ok(s.placeTower(-500,76,'laser'));callFront(s);assert.equal(s.field.front,null);
    assert.ok(s.placeTower(100,199,'popcorn'));assert.ok(s.placeTower(254,191,'popcorn'));
    s.waveState='spawning';s.setupWave(wave);s.timeScale=10;
    const i=s.spawnQueue.findIndex(p=>p.rush);assert.ok(i>0);
    s.spawnTimer=s.spawnQueue[i-1].delay;s.spawnQueue=s.spawnQueue.slice(i);
    for(let j=0;j<12&&!s.field.front;j++)s.update(.1);
    assert.equal(s.field.front?.x,-500,`target wave ${wave}`);
    for(const fed of [0,3])for(const love of [49,50]){
        const c=reload(s),t=c.towers[7],hen=c.chickens.find(h=>h.type==='adult');
        const effect=FRONT[c.field.front.key],prev=c.reports.current.assists;
        t.fed=fed;c.farm.bestLove=hen.love=love;hen.locked=hen.breeder=true;hen.history.waves=5;
        const saves=hen.history.saves;if(wave===18){c.book.shield=false;c.book.answered=true;}tickField(c,4);
        const blocked=fed===3&&love===50;
        assert.equal(t.wear||0,blocked?0:Math.round(effect.damage*.75*(fed?.6:1)));
        assert.equal(hen.history.saves-saves,+blocked,`wave ${wave} fed ${fed} love ${love}`);assert.equal(c.reports.current.assists-prev,+blocked);
        assert.equal(!!t.dazed,!blocked);
    }
    const n=reload(s);if(wave===18){n.book.shield=false;n.book.answered=true;}assert.ok(n.moveGuard(n.towers[7],-320,140));tickField(n,4);assert.ok(!n.towers[7].wear);
}
// Trigger from real queue timings, including the two shortened high-flight gaps and trial variants.
for(const wave of [23,25,28,30])for(const trial of (wave%5?[0]:[0,1,2])){
    const s=group(wave);s.watch.trial=trial;s.waveState='spawning';s.setupWave(wave);s.timeScale=10;
    const index=s.spawnQueue.findIndex(p=>p.rush);s.spawnTimer=s.spawnQueue[index-1].delay;s.spawnQueue=s.spawnQueue.slice(index);
    for(let i=0;i<12&&!s.field.front;i++)s.update(.1);
    assert.ok(s.field.front && s.field.front.left>3.9,`wave ${wave}, tier ${trial}`);
    const c=reload(s);assert.deepEqual(c.field,s.field);const t=c.towers[0];
    assert.ok(!c.moveGuard(t,-190,-65));assert.ok(!c.moveGuard(t,-100,30));assert.ok(!c.field.front.moved);
    assert.ok(c.moveGuard(t,-470,135));const r=reload(c);assert.ok(!r.moveGuard(r.towers[1],-320,100));
    tickField(r,5);assert.ok(!r.field.front && !r.towers[0].wear && r.towers[1].wear);assert.ok(!r.moveGuard(r.towers[0],-380,120));
}
for(const counter of ['none','move','star','lamp']) {
    const s=group(23);s.waveState='fighting';s.journey.sky=0;s.journey.skyTime=20;
    assert.ok(s.placeTower(-150,-105,'popcorn'));assert.ok(s.placeTower(-230,-105,'popcorn'));
    callFront(s);const t=s.towers[0];
    if(counter==='move')assert.ok(s.moveGuard(t,-470,135));
    if(counter==='star'){
        t.fed=3;const hen=s.chickens.find(c=>c.type==='adult');s.farm.bestLove=hen.love=50;hen.locked=hen.breeder=true;hen.history.waves=5;
    }
    if(counter==='lamp')assert.ok(lightLamp(s));
    tickField(s,4);const c=reload(s),owl={range:280};
    assert.equal(c.rangeFor(owl),counter==='none'?115:counter==='lamp'?280:230);
    if(counter==='none'){
        assert.equal(c.field.haze,4);assert.ok(lightLamp(c));assert.equal(c.rangeFor(owl),280);
        tickField(c,.1);assert.ok(!c.field.dense);
    }
    tickField(s,4);assert.equal(s.rangeFor(owl),280);assert.ok(!s.field.dense);
}
for(const [i,{key}] of WEATHER.entries())for(const lit of [true,false]) {
    const s=group(25);s.waveState='fighting';s.journey.sky=i;s.journey.skyTime=15;
    const wolf=enemy(s,'wolf');callFront(s);assert.equal(s.field.front.key,key);
    s.journey.sky=(i+1)%4;if(lit)assert.ok(lightLamp(s));tickField(s,4);
    assert.equal(s.towers[0].wear,FRONT[key].damage);assert.equal(s.towers[0].dazed,FRONT[key].stun);
    assert.equal(!!wolf.sprint,!lit);assert.equal(s.field.front,null);
    if(!lit){
        const c=reload(s);const owl={range:280};assert.equal(c.rangeFor(owl),230);
        assert.ok(lightLamp(c));assert.equal(c.rangeFor(owl),280);
        tickField(c,.1);assert.equal(c.field.haze,0);
        tickField(s,2.5);assert.equal(s.rangeFor(owl),280);
    }else assert.equal(s.field.haze,0);
}
{
    const s=group(30);s.waveState='fighting';const king=enemy(s,'eagle_boss',360);
    s.applyDamage(king,5500,true);bossAction(s,king,.1);assert.ok(king.secondCast && king.windup);
    const c=reload(s);c.journey.energy=100;assert.ok(cast(c,0));assert.equal(c.enemies[0].windup,0);
    const data=JSON.parse(storage.get('chicken_coop_v1_test'));delete data.run.field;
    const read=()=>{storage.set('chicken_coop_v1_oldfield',JSON.stringify(data));return new FarmSave(new Sim(),'oldfield').load();};
    assert.ok(read());data.run.field={...fieldOrders(),rescue:4};assert.ok(!read());
    data.run.field={...fieldOrders(),front:{key:'bogus',left:2,x:10,y:40,moved:false}};assert.ok(!read());
}
for (const [wave, expected] of [[15,58],[17,72]]) {
    const make=()=>{const s=group(wave);assert.ok(s.placeTower(-500,76,'laser'));assert.ok(s.placeTower(-420,40,'laser'));assert.ok(s.placeTower(-340,20,'laser'));s.waveState='fighting';return s;};
    const raw=make();callFront(raw);assert.ok(raw.field.front);const before=raw.coopHp;tickField(raw,4);assert.equal(before-raw.coopHp,expected);
    const safe=make();callFront(safe);assert.ok(safe.field.front);assert.ok(lightLamp(safe));const safeBefore=safe.coopHp;tickField(safe,4);assert.equal(safeBefore-safe.coopHp,0);
    const exposed=make();callFront(exposed);const exposedCount=exposed.towers.length;tickField(exposed,4);
    assert.equal(exposed.towers.length,exposedCount-1,`wave ${wave} should lose one exposed guard`);
    assert.ok(exposed.reports.current.fallen>=1);
    const relocated=make();callFront(relocated);const marked=relocated.towers.find(t=>t.x===relocated.field.front.x&&t.y===relocated.field.front.y);assert.ok(marked);assert.ok(relocated.moveGuard(marked,-320,140));
    const relocatedCount=relocated.towers.length;tickField(relocated,4);
    assert.equal(relocated.towers.length,relocatedCount,`wave ${wave} relocation should prevent teardown`);
}console.log('Field tactics: rescue, bounties, scouting, counters, weather, relocation, storm breach teardown, boss phases and migration passed.');
